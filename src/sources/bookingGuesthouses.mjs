import * as cheerio from 'cheerio';
import { absoluteUrl, cleanText, fetchText, sleep } from '../util.mjs';
import { makeListing } from '../model.mjs';

const BASE = 'https://www.booking.com';
const DESTINATIONS = [
  ['ubud', 'Ubud'],
  ['canggu', 'Canggu'],
  ['uluwatu', 'Uluwatu'],
  ['nusa-penida', 'Nusa Penida'],
  ['sanur', 'Sanur'],
  ['seminyak', 'Seminyak'],
  ['jimbaran', 'Jimbaran'],
  ['nusa-lembongan', 'Nusa Lembongan'],
  ['amed', 'Amed'],
  ['sidemen', 'Sidemen'],
  ['nusa-dua', 'Nusa Dua'],
  ['kuta', 'Kuta'],
  ['lovina', 'Lovina'],
  ['munduk', 'Munduk'],
  ['kintamani', 'Kintamani'],
  ['legian', 'Legian'],
];

function canonicalBookingUrl(url) {
  try {
    const canonical = new URL(url);
    canonical.search = '';
    canonical.hash = '';
    return canonical.toString();
  } catch {
    return url;
  }
}

function highResolutionBookingImage(url) {
  if (!url) return null;
  return url.replace(/\/hotel\/(?:\d+x\d+|square\d+)\//, '/hotel/1280x900/');
}

function firstMatch(text, regex) {
  return text.match(regex)?.[1] || null;
}

function titleFromLink(link) {
  return cleanText(link.find('h3').first().text() || link.attr('title') || '').split(' - ')[0];
}

function locationParts(link, areaLabel) {
  const suffix = cleanText((link.attr('title') || '').split(' - ').slice(1).join(' - '));
  if (!suffix) return { area: areaLabel, subarea: areaLabel, exact: null };
  const guestMatch = suffix.match(/Guest House in (.+)$/i);
  if (guestMatch) return { area: guestMatch[1], subarea: guestMatch[1], exact: guestMatch[1] };
  if (suffix.includes(',')) {
    const parts = suffix.split(',').map((part) => cleanText(part)).filter(Boolean);
    return { area: parts.at(-1) || areaLabel, subarea: parts[0] || areaLabel, exact: suffix };
  }
  return { area: areaLabel, subarea: suffix, exact: suffix };
}

function cardForLink(link, title) {
  let card = link;
  for (let depth = 0; depth < 8; depth += 1) {
    card = card.parent();
    if (!card?.length) break;
    const html = card.html() || '';
    const hasHotelImage = card.find('img').filter((_, img) => {
      const node = img.attribs || {};
      return String(node.src || '').includes('/images/hotel/') && (!title || String(node.alt || '').includes(title) || depth < 3);
    }).length > 0;
    if (hasHotelImage && (/guest rating/i.test(html) || depth >= 3)) break;
  }
  return card;
}

function extractRating(htmlText) {
  return Number(firstMatch(htmlText, /guest rating\s*([\d.]+)/i)) || null;
}

function extractReviews(htmlText) {
  return Number((firstMatch(htmlText, /([\d,]+)\s+reviews/i) || '').replace(/,/g, '')) || null;
}

function buildListing({ link, card, areaLabel, exactPreferred = false }) {
  const rawHref = absoluteUrl(link.attr('href'), BASE);
  const href = canonicalBookingUrl(rawHref);
  const title = titleFromLink(link);
  if (!href || !title) return null;
  const htmlText = card?.html?.() || link.parent().parent().parent().html() || '';
  const rating10 = extractRating(htmlText);
  const reviews = extractReviews(htmlText);
  const location = locationParts(link, areaLabel);
  const image = highResolutionBookingImage(card.find('img').filter((_, img) => String(img.attribs?.src || '').includes('/images/hotel/')).first().attr('src'));
  const sourceId = new URL(href).pathname.split('/').filter(Boolean).at(-1)?.replace(/\.html$/, '') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const quality = rating10 >= 9 ? 'Wonderful' : rating10 >= 8.5 ? 'Excellent' : rating10 >= 8 ? 'Very good' : rating10 >= 7 ? 'Good' : null;
  const firstParagraph = cleanText(card.find('p').first().text() || '');
  const descriptionSeed = firstParagraph && !/^Popular with guests/i.test(firstParagraph) ? firstParagraph : `${quality ? `${quality} guest house` : 'Guest house'} в районе ${location.area || areaLabel}.`;
  return makeListing({
    source: 'booking-guesthouses',
    sourceName: 'Booking guest houses',
    sourceId,
    kind: 'guesthouse',
    stay: 'nightly',
    title,
    area: location.area,
    subarea: exactPreferred ? location.subarea : (location.exact && location.exact === location.area ? location.area : areaLabel),
    bedrooms: null,
    price: {},
    priceNote: 'цена зависит от дат — открыть Booking и выбрать даты',
    images: image ? [image] : [],
    url: href,
    contact: { website: href },
    agency: 'Booking.com',
    description: `${descriptionSeed} Booking selection: рейтинг ${rating10 || '—'}/10${reviews ? `, ${reviews} отзывов` : ''}. Цена показывается на Booking после выбора дат.`,
    amenities: ['booking link', 'reviewed stay'],
    features: ['guesthouse', quality?.toLowerCase(), 'reviewed', (location.area || areaLabel).toLowerCase()].filter(Boolean),
    badges: ['guesthouse', rating10 ? `★ ${rating10}/10` : null, reviews ? `${reviews} reviews` : null, 'Booking selection'].filter(Boolean),
    rating: rating10 ? rating10 / 2 : null,
    reviews,
  });
}

export function parseBookingGuesthouses(html, areaLabel) {
  const $ = cheerio.load(html);
  const byUrl = new Map();
  const add = (selector, exactPreferred) => {
    $(selector).each((_, el) => {
      const link = $(el);
      const href = canonicalBookingUrl(absoluteUrl(link.attr('href'), BASE));
      if (!href || byUrl.has(href)) return;
      const title = titleFromLink(link);
      const card = cardForLink(link, title);
      const item = buildListing({ link, card, areaLabel, exactPreferred });
      if (item) byUrl.set(href, item);
    });
  };
  add('a[data-testid="titleLink"]', true);
  add('a[data-testid="hotelLink"]', false);
  return [...byUrl.values()];
}

export async function collectBookingGuesthouses() {
  const listings = [];
  const errors = [];
  const seen = new Set();
  for (const [slug, label] of DESTINATIONS) {
    try {
      const url = `${BASE}/guest-house/city/id/${slug}.html`;
      const html = await fetchText(url, { timeout: 30000, retries: 2 });
      const parsed = parseBookingGuesthouses(html, label);
      for (const item of parsed) {
        if (seen.has(item.url)) continue;
        seen.add(item.url);
        listings.push(item);
      }
      if (!parsed.length) errors.push({ source: 'booking-guesthouses', area: label, message: 'parsed zero listings' });
      await sleep(450);
    } catch (error) {
      errors.push({ source: 'booking-guesthouses', area: label, message: error.message });
    }
  }
  return { source: 'booking-guesthouses', listings, errors };
}
