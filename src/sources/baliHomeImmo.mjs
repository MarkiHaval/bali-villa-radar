import * as cheerio from 'cheerio';
import { fetchText, firstNumber, sleep } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';

const BASE = 'https://bali-home-immo.com';
const AREAS = ['uluwatu', 'jimbaran', 'nusa-dua', 'sanur'];

function parseInertiaPage(html) {
  const $ = cheerio.load(html);
  const encoded = $('#app').attr('data-page');
  if (!encoded) throw new Error('Bali Home Immo: не найден data-page');
  return JSON.parse(encoded);
}

function field(list, name) {
  return list?.find((item) => item.name === name || item.label === name)?.value ?? null;
}

function normalizeProperty(p) {
  const monthly = p.prices?.monthly ? Math.round(Number(p.prices.monthly)) : null;
  const yearly = p.prices?.yearly ? Math.round(Number(p.prices.yearly)) : null;
  const leasehold = p.prices?.leasehold ? Math.round(Number(p.prices.leasehold)) : null;
  const info = p.info_box_by_category?.monthly || p.info_box_by_category?.yearly || [];
  const thumb = p.list_thumb_by_category?.monthly || p.list_thumb_by_category?.yearly || [];
  const bedrooms = firstNumber(field(thumb, 'bedroom(s)') ?? field(info, 'Bedroom'));
  const features = featureFlagsFromText(`${p.name} ${JSON.stringify(info)} ${JSON.stringify(thumb)}`);
  const available = field(thumb, 'availability');
  const url = p.detail_urls?.monthly || p.detail_urls?.yearly || Object.values(p.detail_urls || {})[0] || null;
  return makeListing({
    source: 'bali-home-immo',
    sourceName: 'Bali Home Immo',
    sourceId: p.property_id || String(p.id),
    kind: p.category === 'Villa' ? 'villa' : 'home',
    stay: monthly ? 'monthly' : 'yearly',
    title: p.name,
    area: p.area,
    subarea: p.subarea,
    lat: p.latitude ? Number(p.latitude) : null,
    lng: p.longitude ? Number(p.longitude) : null,
    bedrooms,
    bathrooms: firstNumber(field(info, 'Bathroom')),
    landSize: firstNumber(field(info, 'Land Size')),
    buildingSize: firstNumber(field(info, 'Building Size')),
    price: monthly
      ? { amount: monthly, currency: p.currency || 'IDR', period: 'month' }
      : { amount: yearly, currency: p.currency || 'IDR', period: 'year' },
    alternatePrices: [
      monthly ? { amount: monthly, currency: p.currency || 'IDR', period: 'month' } : null,
      yearly ? { amount: yearly, currency: p.currency || 'IDR', period: 'year' } : null,
      leasehold ? { amount: leasehold, currency: p.currency || 'IDR', period: 'leasehold' } : null,
    ].filter(Boolean),
    availableFrom: available,
    images: p.images || [],
    url,
    contact: {
      whatsapp: 'https://wa.me/6282194359401',
      website: url,
    },
    agency: 'Bali Home Immo',
    description: [p.subarea, p.area].filter(Boolean).join(', '),
    amenities: info.map((item) => `${item.label}: ${item.value}${item.suffix || ''}`),
    features,
    badges: [p.is_new ? 'new' : null, 'agency', 'direct contact'].filter(Boolean),
    rating: p.rating || null,
    sourceUpdatedAt: p.updated_at || null,
  });
}

export async function collectBaliHomeImmo({ logger = console } = {}) {
  const listings = [];
  const errors = [];
  const seen = new Set();
  for (const area of AREAS) {
    let next = `${BASE}/realestate-property/for-rent/villa/monthly/${area}`;
    let page = 1;
    while (next && page <= 8) {
      try {
        const html = await fetchText(next);
        const data = parseInertiaPage(html);
        const props = data.props?.properties || [];
        for (const p of props) {
          if (p.is_archived) continue;
          const key = `${p.property_id || p.id}:${p.detail_urls?.monthly ? 'm' : 'y'}`;
          if (seen.has(key)) continue;
          seen.add(key);
          listings.push(normalizeProperty(p));
        }
        const pagination = data.props?.pagination || {};
        next = pagination.next_page_url;
        page += 1;
        await sleep(350);
      } catch (error) {
        if (error.status === 404) {
          logger.warn?.(`BHI ${area}: 404, пропускаю`);
          break;
        }
        errors.push({ source: 'bali-home-immo', area, page, message: error.message });
        break;
      }
    }
  }
  return { source: 'bali-home-immo', listings, errors };
}
