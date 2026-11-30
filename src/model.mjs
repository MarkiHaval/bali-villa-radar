import { cleanText, inferMicroArea, monthlyEquivalentIdr, normalizeArea, normalizeTitleKey, sha1, toIsoNow, uniq } from './util.mjs';

export function makeListing(input) {
  const title = cleanText(input.title || 'Без названия');
  const area = normalizeArea(input.area || '', input.subarea || '');
  const subarea = inferMicroArea(input.area || '', input.subarea || '', title);
  const price = input.price || {};
  const alternatePrices = Array.isArray(input.alternatePrices) ? input.alternatePrices : [];
  const monthlyIdr = monthlyEquivalentIdr(price) || alternatePrices.map(monthlyEquivalentIdr).find(Boolean) || null;
  const images = uniq(input.images).slice(0, 30);
  const sourceId = String(input.sourceId || input.id || sha1(`${input.source}|${input.url}|${title}`));
  const fingerprint = [normalizeTitleKey(title), input.bedrooms || 'x', normalizeTitleKey(subarea || area)].join('|');
  const listing = {
    id: `${input.source}:${sourceId}`,
    source: input.source,
    sourceName: input.sourceName || input.source,
    sourceId,
    kind: input.kind || 'villa',
    stay: input.stay || (price.period === 'night' ? 'nightly' : 'long-term'),
    title,
    area,
    subarea,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    bedrooms: input.bedrooms ?? null,
    bathrooms: input.bathrooms ?? null,
    guests: input.guests ?? null,
    landSize: input.landSize ?? null,
    buildingSize: input.buildingSize ?? null,
    price: {
      amount: price.amount ?? null,
      currency: price.currency || null,
      period: price.period || null,
      label: price.label || null,
    },
    alternatePrices,
    monthlyIdr,
    priceNote: input.priceNote || null,
    availableFrom: input.availableFrom || null,
    minimumStay: input.minimumStay || null,
    images,
    url: input.url,
    contact: input.contact || {},
    agency: input.agency || null,
    description: cleanText(input.description || ''),
    amenities: uniq(input.amenities || []).slice(0, 40),
    features: uniq(input.features || []).slice(0, 40),
    badges: uniq(input.badges || []).slice(0, 20),
    rating: input.rating ?? null,
    reviews: input.reviews ?? null,
    sourceUpdatedAt: input.sourceUpdatedAt || null,
    collectedAt: input.collectedAt || toIsoNow(),
    contentHash: sha1(JSON.stringify({ title, area, subarea, price, alternatePrices, images: images.slice(0, 3), url: input.url })),
    fingerprint,
  };
  listing.radarScore = scoreListing(listing);
  return listing;
}

export function scoreListing(item) {
  let score = 8;
  const images = item.images?.length || 0;
  score += Math.min(images, 10) * 1.8;
  if (images >= 5) score += 3;
  if (!images) score -= 12;
  if (item.contact?.whatsapp || item.contact?.email || item.contact?.phone) score += 8;
  else if (item.url) score += 3;
  if (item.availableFrom) {
    const text = String(item.availableFrom).toLowerCase();
    if (text.includes('now') || text.includes('сейчас')) score += 8;
    else score += 3;
  }
  if (item.bedrooms) score += Math.min(Number(item.bedrooms), 4) * 1.2;
  const text = `${item.title} ${item.description} ${(item.features || []).join(' ')}`.toLowerCase();
  let keywordScore = 0;
  for (const [needle, points] of [
    ['ocean view', 8], ['beachfront', 8], ['private pool', 6], ['pool', 4], ['rooftop', 4],
    ['luxury', 3], ['design', 3], ['brand new', 4], ['workspace', 3], ['pet friendly', 2],
    ['no construction', 3], ['walk', 2], ['beach', 2], ['furnished', 2], ['jungle view', 3],
  ]) {
    if (text.includes(needle)) keywordScore += points;
  }
  score += Math.min(keywordScore, 24);
  if (item.badges?.some((badge) => /verified|superhost|spotlight|chse/i.test(badge))) score += 5;
  if (item.rating) score += Math.min(Number(item.rating) || 0, 5) * 1.2;
  if (item.monthlyIdr && item.bedrooms) {
    const perBedroom = item.monthlyIdr / Math.max(1, item.bedrooms);
    if (item.stay === 'nightly') {
      if (perBedroom < 30_000_000) score += 8;
      else if (perBedroom < 55_000_000) score += 4;
    } else {
      if (perBedroom < 8_000_000) score += 14;
      else if (perBedroom < 14_000_000) score += 11;
      else if (perBedroom < 22_000_000) score += 7;
      else if (perBedroom < 32_000_000) score += 3;
      else if (perBedroom > 70_000_000) score -= 8;
    }
  }
  if (item.kind === 'guesthouse' && item.reviews) score += Math.min(10, Math.round(Math.log10(Number(item.reviews) + 1) * 3.5));
  if (item.crossSourceCount > 1) score += 4;
  if (item.stale) score -= 8;
  return Math.max(1, Math.min(98, Math.round(score)));
}

export function dedupeListings(listings) {
  const groups = new Map();
  for (const item of listings) {
    const key = item.fingerprint;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const output = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      output.push(group[0]);
      continue;
    }
    group.sort((a, b) => (b.images.length - a.images.length) || (b.radarScore - a.radarScore));
    const primary = group[0];
    const merged = {
      ...primary,
      images: uniq(group.flatMap((item) => item.images)).slice(0, 30),
      amenities: uniq(group.flatMap((item) => item.amenities)).slice(0, 40),
      features: uniq(group.flatMap((item) => item.features)).slice(0, 40),
      badges: uniq(group.flatMap((item) => item.badges)).slice(0, 20),
      duplicateCount: group.length - 1,
      alsoSources: group.slice(1).map((item) => ({ source: item.source, sourceName: item.sourceName, url: item.url, id: item.id })),
      priceVariants: uniq(group.map((item) => item.price?.amount && `${item.price.amount}|${item.price.currency}|${item.price.period}`)).length > 1
        ? group.map((item) => ({ source: item.sourceName, amount: item.price?.amount, currency: item.price?.currency, period: item.price?.period, monthlyIdr: item.monthlyIdr, url: item.url })).filter((item) => item.amount)
        : [],
      crossSourceCount: new Set(group.map((item) => item.source)).size,
    };
    merged.radarScore = scoreListing(merged);
    output.push(merged);
  }
  return output.sort((a, b) => b.radarScore - a.radarScore);
}

export function featureFlagsFromText(text) {
  const lower = String(text || '').toLowerCase();
  const flags = [];
  const mapping = [
    ['private pool', 'private pool'], ['pool', 'pool'], ['ocean view', 'ocean view'], ['beachfront', 'beachfront'],
    ['rooftop', 'rooftop'], ['pet friendly', 'pet friendly'], ['pets allowed', 'pet friendly'],
    ['no construction', 'no construction'], ['workspace', 'workspace'], ['working space', 'workspace'],
    ['furnished', 'furnished'], ['garden', 'garden'], ['parking', 'parking'], ['internet', 'internet'],
    ['wifi', 'internet'], ['breakfast', 'breakfast'], ['free cancellation', 'free cancellation'],
  ];
  for (const [needle, flag] of mapping) if (lower.includes(needle)) flags.push(flag);
  return uniq(flags);
}
