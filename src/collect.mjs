#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs/promises';
import { collectBaliHomeImmo } from './sources/baliHomeImmo.mjs';
import { collectBaliCoconutLiving, parseBaliCoconutDetail } from './sources/baliCoconutLiving.mjs';
import { collectBaliVillaHub, parseBaliVillaHubDetail, parseBaliVillaHubDom } from './sources/baliVillaHub.mjs';
import { renderUrls } from './rendered.mjs';
import { collectVillaFinder } from './sources/villaFinder.mjs';
import { collectBaliHotelsAssociation } from './sources/baliHotelsAssociation.mjs';
import { collectBaliFamilyVillas } from './sources/baliFamilyVillas.mjs';
import { collectBaliLuxuryVillas } from './sources/baliLuxuryVillas.mjs';
import { collectBookingGuesthouses } from './sources/bookingGuesthouses.mjs';
import { dedupeListings, scoreListing } from './model.mjs';
import { openDb, startRun, finishRun, upsertListings, readActiveListings, getEnrichment, setEnrichment } from './db.mjs';
import { DATA_DIR, PUBLIC_DIR, fetchText, monthlyEquivalentIdr, sha1, sleep, toIsoNow, uniq, writeJson } from './util.mjs';

const ENRICH_DEFAULT = Number(process.env.BVH_ENRICH || process.argv.find((arg) => arg.startsWith('--enrich='))?.split('=')[1] || 12);
const DETAIL_TTL_HOURS = 24 * 7;

function argEnabled(name) {
  return !process.argv.includes(`--no-${name}`);
}

function mergeBvhDetail(base = {}, dom = {}) {
  const merged = { ...base, ...dom };
  for (const key of ['title', 'price', 'bedrooms', 'bathrooms', 'guests', 'minimumStay', 'availableFrom', 'rating', 'reviews', 'agency', 'description']) {
    if (dom[key] == null || dom[key] === '') merged[key] = base?.[key] ?? null;
  }
  merged.contact = { ...(base?.contact || {}), ...(dom.contact || {}) };
  if (!Object.keys(merged.contact).length) delete merged.contact;
  merged.images = uniq([...(dom.images || []), ...(base?.images || [])]).slice(0, 18);
  merged.features = uniq([...(base?.features || []), ...(dom.features || [])]).slice(0, 40);
  merged.extractor = dom.images?.length ? 'dom+jina' : (base?.extractor || 'jina');
  merged.hash = dom.hash || base?.hash;
  return merged;
}

function applyBvhDetail(item, detail) {
  if (detail.images?.length) item.images = uniq([...detail.images, ...item.images]).slice(0, 20);
  if (detail.description) item.description = detail.description;
  if (detail.features?.length) item.features = uniq([...item.features, ...detail.features]).slice(0, 40);
  if (detail.bathrooms && !item.bathrooms) item.bathrooms = detail.bathrooms;
  if (detail.bedrooms && !item.bedrooms) item.bedrooms = detail.bedrooms;
  if (detail.guests && !item.guests) item.guests = detail.guests;
  if (detail.minimumStay) item.minimumStay = detail.minimumStay;
  if (detail.availableFrom) item.availableFrom = detail.availableFrom;
  if (detail.agency) item.agency = detail.agency;
  if (detail.rating) item.rating = detail.rating;
  if (detail.reviews) item.reviews = detail.reviews;
  if (detail.contact?.email && !item.contact?.email) item.contact = { ...item.contact, email: detail.contact.email };
  if (detail.price && !item.price?.amount) item.price = detail.price;
  item.badges = uniq([...item.badges, detail.images?.length >= 5 ? 'multi-photo' : null, detail.contactOnPage ? 'contact-on-page' : null].filter(Boolean)).slice(0, 20);
  item.radarScore = scoreListing(item);
}

async function enrichBaliVillaHub(listings, db, limit = ENRICH_DEFAULT) {
  const items = listings
    .filter((item) => item.source === 'bali-villa-hub' && item.url)
    .sort((a, b) => b.radarScore - a.radarScore);
  let enriched = 0;
  let cacheHits = 0;
  const errors = [];
  const cachedByUrl = new Map();
  const refreshQueue = [];
  for (const item of items) {
    const key = sha1(item.url);
    const cached = getEnrichment(db, key);
    const detail = cached?.payload || null;
    const ageHours = cached ? (Date.now() - Date.parse(cached.fetchedAt)) / 36e5 : Infinity;
    cachedByUrl.set(item.url, { key, detail, fetchedAt: cached?.fetchedAt || null });
    if (detail) cacheHits += 1;
    if (!detail || ageHours > DETAIL_TTL_HOURS) refreshQueue.push(item);
  }
  const needBrowser = refreshQueue.slice(0, limit);
  const refreshSet = new Set(needBrowser.map((item) => item.url));
  let rendered = new Map();
  if (needBrowser.length && !process.argv.includes('--no-browser-detail')) {
    try {
      rendered = await renderUrls(needBrowser.map((item) => item.url), {
        concurrency: Number(process.env.BVH_BROWSER_CONCURRENCY || 3),
        readyExpression: 'document.querySelectorAll(\'img[alt^="Photo"]\').length>=3 || document.readyState==="complete"',
        timeoutMs: 11000,
        stableMs: 350,
      });
    } catch (error) {
      errors.push({ source: 'bali-villa-hub-browser', message: error.message });
    }
  }
  for (const item of items) {
    const { key, detail: cachedDetail } = cachedByUrl.get(item.url) || {};
    try {
      const renderedPage = rendered.get(item.url);
      let detail = cachedDetail;
      if (renderedPage?.html?.length > 20000) {
        const domDetail = parseBaliVillaHubDom(renderedPage.html, item.url);
        detail = mergeBvhDetail(cachedDetail || {}, domDetail);
        setEnrichment(db, key, item.url, detail);
        cachedByUrl.set(item.url, { key, detail, fetchedAt: toIsoNow() });
      } else if (renderedPage?.error) {
        errors.push({ source: 'bali-villa-hub-browser', url: item.url, message: renderedPage.error });
      }
      if (!detail && refreshSet.has(item.url)) {
        const markdown = await fetchText(`https://r.jina.ai/${item.url}`, { timeout: 40000, retries: 2 });
        detail = parseBaliVillaHubDetail(markdown, item.url);
        setEnrichment(db, key, item.url, detail);
        cachedByUrl.set(item.url, { key, detail, fetchedAt: toIsoNow() });
        await sleep(350);
      }
      if (!detail) continue;
      applyBvhDetail(item, detail);
      enriched += 1;
    } catch (error) {
      errors.push({ source: 'bali-villa-hub-detail', url: item.url, message: error.message });
    }
  }
  return {
    enriched,
    errors,
    candidates: items.length,
    cacheHits,
    refreshCandidates: refreshQueue.length,
    refreshLimit: limit,
    browserRendered: rendered.size,
  };
}

function applyBclDetail(item, detail) {
  const price = detail.monthly
    ? { amount: detail.monthly, currency: 'IDR', period: 'month' }
    : detail.yearly
      ? { amount: detail.yearly, currency: 'IDR', period: 'year' }
      : null;
  if (price && !item.price?.amount) {
    item.price = price;
    item.alternatePrices = [
      detail.monthly ? { amount: detail.monthly, currency: 'IDR', period: 'month' } : null,
      detail.yearly ? { amount: detail.yearly, currency: 'IDR', period: 'year' } : null,
    ].filter(Boolean);
    item.monthlyIdr = monthlyEquivalentIdr(price);
  }
  if (detail.bedrooms && !item.bedrooms) item.bedrooms = detail.bedrooms;
  if (detail.bathrooms && !item.bathrooms) item.bathrooms = detail.bathrooms;
  if (detail.images?.length) item.images = uniq([...item.images, ...detail.images]).slice(0, 24);
  item.badges = uniq([...item.badges, 'detail-enriched']).slice(0, 20);
  item.radarScore = scoreListing(item);
}

async function enrichBaliCoconutLiving(listings, db, limit = Number(process.env.BCL_ENRICH || 120)) {
  const items = listings
    .filter((item) => item.source === 'bali-coconut-living' && item.url)
    .sort((a, b) => b.radarScore - a.radarScore);
  if (!items.length) return { enriched: 0, errors: [], candidates: 0 };
  const errors = [];
  const ttlHours = 48;
  const cachedByUrl = new Map();
  const refreshQueue = [];
  let cacheHits = 0;
  for (const item of items) {
    const key = `bcl:${sha1(item.url)}`;
    const cached = getEnrichment(db, key);
    const detail = cached?.payload || null;
    const ageHours = cached ? (Date.now() - Date.parse(cached.fetchedAt)) / 36e5 : Infinity;
    cachedByUrl.set(item.url, { key, detail, fetchedAt: cached?.fetchedAt || null });
    if (detail) cacheHits += 1;
    if (!detail || ageHours > ttlHours) refreshQueue.push(item);
  }
  const fetchItems = refreshQueue.slice(0, limit);
  let cursor = 0;
  async function worker() {
    while (cursor < fetchItems.length) {
      const item = fetchItems[cursor++];
      const key = `bcl:${sha1(item.url)}`;
      try {
        const html = await fetchText(item.url, { timeout: 25000, retries: 2 });
        const detail = parseBaliCoconutDetail(html);
        setEnrichment(db, key, item.url, detail);
        cachedByUrl.set(item.url, { key, detail, fetchedAt: toIsoNow() });
      } catch (error) {
        errors.push({ source: 'bali-coconut-living-detail', url: item.url, message: error.message });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, fetchItems.length) }, worker));
  let enriched = 0;
  for (const item of items) {
    const detail = cachedByUrl.get(item.url)?.detail;
    if (!detail) continue;
    applyBclDetail(item, detail);
    enriched += 1;
  }
  return {
    enriched,
    errors,
    candidates: items.length,
    cacheHits,
    refreshCandidates: refreshQueue.length,
    refreshLimit: limit,
    refreshed: fetchItems.length,
  };
}

function summarize(listings, sourceResults, enrichStats, startedAt, errors) {
  const activeVillas = listings.filter((item) => item.kind === 'villa' || item.kind === 'home');
  const hotels = listings.filter((item) => item.kind === 'hotel');
  const guesthouses = listings.filter((item) => item.kind === 'guesthouse');
  const monthly = listings.filter((item) => item.price?.period === 'month');
  const nightly = listings.filter((item) => item.price?.period === 'night');
  const images = listings.reduce((sum, item) => sum + (item.images?.length || 0), 0);
  const areas = [...new Set(listings.map((item) => item.subarea || item.area).filter(Boolean))].sort();
  return {
    generatedAt: toIsoNow(),
    startedAt,
    durationMs: Date.now() - Date.parse(startedAt),
    nextRunHint: 'hourly via launchd',
    counts: {
      total: listings.length,
      villas: activeVillas.length,
      hotels: hotels.length,
      guesthouses: guesthouses.length,
      monthly: monthly.length,
      nightly: nightly.length,
      images,
      areas: areas.length,
    },
    areas,
    sources: sourceResults.map((result) => ({
      source: result.source,
      count: result.listings.length,
      errors: result.errors,
      ok: result.errors.length === 0,
    })),
    enrichment: enrichStats,
    errors,
  };
}

export async function collectAll() {
  const db = openDb();
  const run = startRun(db);
  const startedAt = run.started;
  const jobs = [];
  if (argEnabled('bhi')) jobs.push(collectBaliHomeImmo());
  if (argEnabled('bcl')) jobs.push(collectBaliCoconutLiving());
  if (argEnabled('bvh')) jobs.push(collectBaliVillaHub());
  if (argEnabled('vf')) jobs.push(collectVillaFinder());
  if (argEnabled('bha')) jobs.push(collectBaliHotelsAssociation());
  if (argEnabled('bfv')) jobs.push(collectBaliFamilyVillas());
  if (argEnabled('blv')) jobs.push(collectBaliLuxuryVillas());
  if (argEnabled('booking')) jobs.push(collectBookingGuesthouses());
  const sourceResults = await Promise.all(jobs);
  const collectedAt = toIsoNow();
  const freshListings = sourceResults.flatMap((result) => result.listings).map((item) => ({ ...item, collectedAt }));
  let listings = [...freshListings];
  const previousActive = readActiveListings(db);
  const freshCounts = new Map();
  for (const item of freshListings) freshCounts.set(item.source, (freshCounts.get(item.source) || 0) + 1);
  for (const result of sourceResults) {
    if (!result.errors.length && freshCounts.get(result.source)) continue;
    for (const oldItem of previousActive.filter((item) => item.source === result.source)) {
      listings.push({
        ...oldItem,
        stale: true,
        badges: uniq([...(oldItem.badges || []), 'stale-cache']).slice(0, 20),
      });
    }
  }
  let enrichStats = { enriched: 0, errors: [], candidates: 0 };
  let bclEnrichStats = { enriched: 0, errors: [], candidates: 0 };
  if (!process.argv.includes('--no-enrich')) {
    enrichStats = await enrichBaliVillaHub(listings, db, ENRICH_DEFAULT);
    bclEnrichStats = await enrichBaliCoconutLiving(listings, db);
  }
  enrichStats.baliCoconutLiving = bclEnrichStats;
  listings = dedupeListings(listings);
  const sourceErrors = sourceResults.flatMap((result) => result.errors);
  const errors = [...sourceErrors, ...enrichStats.errors, ...bclEnrichStats.errors];
  let storedCount = 0;
  if (freshListings.length) {
    storedCount = upsertListings(db, freshListings).count;
  }
  const status = summarize(listings, sourceResults, enrichStats, startedAt, errors);
  status.storedCount = storedCount;
  status.runId = Number(run.id);
  await fs.mkdir(path.join(PUBLIC_DIR, 'data'), { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });
  const payload = { generatedAt: status.generatedAt, status, listings };
  await writeJson(path.join(PUBLIC_DIR, 'data', 'listings.json'), payload);
  await writeJson(path.join(PUBLIC_DIR, 'data', 'status.json'), status);
  await fs.writeFile(path.join(PUBLIC_DIR, 'data', 'listings.js'), `window.BVR_DATA=${JSON.stringify(payload)};\nwindow.BVR_STATUS=${JSON.stringify(status)};\n`);
  const snapshotFile = path.join(DATA_DIR, `snapshot-${status.generatedAt.slice(0, 10)}.json`);
  await writeJson(snapshotFile, { status, listings });
  const finalStatus = errors.length && !listings.length ? 'failed' : errors.length ? 'partial' : 'ok';
  finishRun(db, run.id, finalStatus, status.counts, errors);
  db.close();
  return { status, listings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  collectAll()
    .then(({ status }) => {
      console.log(JSON.stringify({
        status: status.errors.length ? 'partial' : 'ok',
        total: status.counts.total,
        villas: status.counts.villas,
        hotels: status.counts.hotels,
        guesthouses: status.counts.guesthouses,
        sources: status.sources.map((source) => `${source.source}:${source.count}${source.errors.length ? '!' : ''}`),
        enriched: status.enrichment.enriched,
        durationMs: status.durationMs,
      }, null, 2));
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}
