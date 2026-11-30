import * as cheerio from 'cheerio';
import { fetchText, firstNumber } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';

const URL = 'https://www.balifamilyvillas.com/villa-listing/bali-villas-in-uluwatu-bukit/';

export function parseBaliFamilyVillas(html) {
  const $ = cheerio.load(html);
  const listings = [];
  $('.acf-map .marker').each((_, el) => {
    const root = $(el);
    const link = root.find('h3 a').first();
    const title = link.text().replace(/\s+/g, ' ').trim();
    const href = link.attr('href');
    if (!title || !href) return;
    const priceNode = root.find('.villa-price [data-base-amount]').first();
    const amount = Number(priceNode.attr('data-base-amount')) || firstNumber(priceNode.text());
    const currency = priceNode.attr('data-base-currency') || (priceNode.text().includes('Rp') ? 'IDR' : 'USD');
    const image = root.find('img').first().attr('data-src') || root.find('img').first().attr('src') || null;
    const bedrooms = firstNumber(root.find('.villa-bedrooms').first().text());
    listings.push(makeListing({
      source: 'bali-family-villas',
      sourceName: 'Bali Family Villas',
      sourceId: href.split('/').filter(Boolean).at(-1),
      kind: 'villa',
      stay: 'nightly',
      title,
      area: 'Uluwatu',
      subarea: title.toLowerCase().includes('bingin') ? 'Bingin' : 'Uluwatu',
      lat: root.attr('data-lat') ? Number(root.attr('data-lat')) : null,
      lng: root.attr('data-lng') ? Number(root.attr('data-lng')) : null,
      bedrooms,
      price: amount ? { amount, currency, period: 'night' } : {},
      priceNote: 'цена за ночь, точные даты запрашиваются у агентства',
      images: image ? [image] : [],
      url: href,
      contact: { website: href },
      agency: 'Bali Family Villas',
      description: 'handpicked family villa on the Bukit peninsula',
      amenities: [],
      features: featureFlagsFromText(title),
      badges: ['family villas', 'agency'],
    }));
  });
  return listings;
}

export async function collectBaliFamilyVillas() {
  try {
    const html = await fetchText(URL);
    return { source: 'bali-family-villas', listings: parseBaliFamilyVillas(html), errors: [] };
  } catch (error) {
    return { source: 'bali-family-villas', listings: [], errors: [{ source: 'bali-family-villas', message: error.message }] };
  }
}
