import * as cheerio from 'cheerio';
import { absoluteUrl, fetchText, firstNumber, sleep } from '../util.mjs';
import { makeListing } from '../model.mjs';

const BASE = 'https://www.balihotelsassociation.com';
const LOCATIONS = [
  ['uluwatu', 'Uluwatu'],
  ['jimbaran', 'Jimbaran'],
  ['nusadua', 'Nusa Dua'],
  ['sanur', 'Sanur'],
  ['kuta', 'Kuta'],
];

function parseHotels(html, areaLabel) {
  const $ = cheerio.load(html);
  const hotels = [];
  $('.hotel-item').each((_, el) => {
    const root = $(el);
    const title = root.find('h6').first().text().replace(/\s+/g, ' ').trim();
    if (!title) return;
    const id = root.attr('id') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const priceText = root.find('.hotel-item-price .price').first().text().replace(/\s+/g, ' ').trim();
    const price = firstNumber(priceText);
    const images = root.find('.hotel-item-banner img').map((_, img) => absoluteUrl($(img).attr('src'), BASE)).get();
    const links = {};
    root.find('.hotel-item-reservation a').each((_, a) => {
      const label = $(a).text().replace(/\s+/g, ' ').trim().toLowerCase();
      const href = $(a).attr('href');
      if (!href) return;
      if (label.includes('whatsapp')) links.whatsapp = href;
      else if (label.includes('phone')) links.phone = href;
      else if (label.includes('email')) links.email = href;
      else if (label.includes('website')) links.website = href;
      else if (label.includes('location')) links.map = href;
    });
    const stars = root.find('.hotel-rate .imoon-star').length || null;
    hotels.push(makeListing({
      source: 'bali-hotels-association',
      sourceName: 'Bali Hotels Association',
      sourceId: id,
      kind: 'hotel',
      stay: 'nightly',
      title,
      area: areaLabel,
      subarea: areaLabel,
      bedrooms: null,
      price: price ? { amount: price, currency: 'IDR', period: 'night' } : {},
      priceNote: 'стартовая цена за ночь, зависит от дат',
      images,
      url: links.website || `${BASE}/our-hotel-and-resorts/?location=${areaLabel.toLowerCase()}`,
      contact: links,
      agency: title,
      description: `${stars ? `${stars}★ ` : ''}лицензированный отель из Bali Hotels Association`,
      amenities: ['CHSE verified', 'official hotel contact'],
      features: ['hotel', 'licensed', 'official contact'],
      badges: ['CHSE verified', 'hotel', stars ? `${stars}★` : null].filter(Boolean),
      rating: stars,
    }));
  });
  return hotels;
}

export async function collectBaliHotelsAssociation() {
  const listings = [];
  const errors = [];
  const seen = new Set();
  for (const [slug, label] of LOCATIONS) {
    try {
      const url = `${BASE}/our-hotel-and-resorts/?location=${slug}`;
      const html = await fetchText(url);
      const hotels = parseHotels(html, label);
      for (const item of hotels) {
        if (seen.has(item.sourceId)) continue;
        seen.add(item.sourceId);
        listings.push(item);
      }
      await sleep(350);
    } catch (error) {
      errors.push({ source: 'bali-hotels-association', area: label, message: error.message });
    }
  }
  return { source: 'bali-hotels-association', listings, errors };
}
