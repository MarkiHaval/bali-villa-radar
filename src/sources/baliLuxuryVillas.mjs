import * as cheerio from 'cheerio';
import { absoluteUrl, fetchText, firstNumber } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';

const URL = 'https://www.baliluxuryvillas.com/rent/uluwatu';
const BASE = 'https://www.baliluxuryvillas.com';

export function parseBaliLuxuryVillas(html) {
  const $ = cheerio.load(html);
  const listings = [];
  $('.villa-list .villa').each((_, el) => {
    const root = $(el);
    const link = root.find('.v-hd-name a').first();
    const title = link.text().replace(/\s+/g, ' ').trim();
    const href = absoluteUrl(link.attr('href'), BASE);
    if (!title || !href) return;
    const bedText = root.find('.v-hd-bed').first().text().replace(/\s+/g, ' ').trim();
    const region = root.find('.v-hd-region').first().text().replace(/\s+/g, ' ').trim() || 'Uluwatu';
    const priceText = root.find('.v-hd-pce').first().text().replace(/\s+/g, ' ').trim();
    const price = firstNumber(priceText);
    const img = absoluteUrl(root.find('.v-desc-left img').first().attr('src'), BASE);
    const description = root.find('.v-desc-text').first().text().replace(/\s+/g, ' ').trim();
    const bedrooms = firstNumber(bedText);
    listings.push(makeListing({
      source: 'bali-luxury-villas',
      sourceName: 'Bali Luxury Villas',
      sourceId: href.split('/').filter(Boolean).at(-1),
      kind: 'villa',
      stay: 'nightly',
      title,
      area: region,
      subarea: region,
      bedrooms,
      price: price ? { amount: price, currency: 'USD', period: 'night' } : {},
      priceNote: 'стартовая цена за ночь по витрине агентства',
      images: img ? [img] : [],
      url: href,
      contact: { website: href, email: 'mailto:info@baliluxuryvillas.com' },
      agency: 'Bali Luxury Villas',
      description,
      amenities: [],
      features: featureFlagsFromText(`${title} ${description}`),
      badges: ['luxury agency', bedText].filter(Boolean),
    }));
  });
  return listings;
}

export async function collectBaliLuxuryVillas() {
  try {
    const html = await fetchText(URL);
    return { source: 'bali-luxury-villas', listings: parseBaliLuxuryVillas(html), errors: [] };
  } catch (error) {
    return { source: 'bali-luxury-villas', listings: [], errors: [{ source: 'bali-luxury-villas', message: error.message }] };
  }
}
