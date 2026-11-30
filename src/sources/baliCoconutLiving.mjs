import * as cheerio from 'cheerio';
import { absoluteUrl, fetchText, firstNumber, sleep } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';

const BASE = 'https://balicoconutliving.com';
const AREA_IDS = [
  ['14', 'Uluwatu'],
  ['13', 'Jimbaran'],
  ['3', 'Nusa Dua'],
  ['20', 'Denpasar'],
  ['12', 'Sanur'],
];

function postBody(ref, areaId) {
  const params = new URLSearchParams();
  params.set('type', 'villa');
  params.set('ref', ref);
  params.append('subarea[]', `area_${areaId}`);
  params.set('min_land', '');
  params.set('max_land', '');
  params.set('min_price', '');
  params.set('max_price', '');
  return params.toString();
}

function unescapeJsPath(value) {
  return (value || '').replace(/\\\//g, '/');
}

function parseCards(html, areaLabel, ref) {
  const $ = cheerio.load(html);
  const cards = [];
  $('div.property-thumb.box-shadow').each((_, el) => {
    const root = $(el);
    const firstLink = root.find('.property-title a').first();
    const onclick = firstLink.attr('onclick') || root.find('a[onclick*="openDetail"]').first().attr('onclick') || '';
    const pathMatch = onclick.match(/openDetail\(["']([^"']+)["']\)/);
    const path = unescapeJsPath(pathMatch?.[1]);
    const title = firstLink.text().trim();
    const meta = root.find('.property-thumb-meta').first().text().replace(/\s+/g, ' ').trim();
    const idMatch = meta.match(/ID\s+([A-Z0-9-]+)/i) || path.match(/\/(\d+)-([A-Z0-9-]+)\//i);
    const propertyId = typeof idMatch?.[1] === 'string' && idMatch[1].startsWith('V') ? idMatch[1] : (idMatch?.[2] || idMatch?.[1] || path);
    const internalId = path.match(/\/(\d+)-[A-Z0-9-]+\//i)?.[1] || propertyId;
    const images = root.find('.property-thumb-carousel img').map((_, img) => absoluteUrl($(img).attr('src'), BASE)).get();
    const monthlyText = root.find(`[id="monthly-thumb-${internalId}"] .price-icon`).first().text() || root.find('[id^="monthly-thumb-"] .price-icon').first().text();
    const yearlyText = root.find(`[id="yearly-thumb-${internalId}"] .price-icon`).first().text() || root.find('[id^="yearly-thumb-"] .price-icon').first().text();
    const monthly = firstNumber(monthlyText);
    const yearly = firstNumber(yearlyText);
    const icons = {};
    root.find('.icon-thumb').each((_, icon) => {
      const label = $(icon).attr('title') || '';
      icons[label] = $(icon).find('.icon-text').text().replace(/\s+/g, ' ').trim();
    });
    const rawLocation = (meta.split('|')[1] || meta).replace(/^\s*VILLA\s*-\s*/i, '').trim();
    const locationText = rawLocation || areaLabel;
    const locationParts = locationText.split(',').map((part) => part.trim()).filter(Boolean);
    const subarea = locationParts[0] || areaLabel;
    const area = locationParts[1] || areaLabel;
    const featureText = `${title} ${JSON.stringify(icons)}`;
    const bedrooms = firstNumber(icons['Bedroom(s)']);
    const listing = makeListing({
      source: 'bali-coconut-living',
      sourceName: 'Bali Coconut Living',
      sourceId: String(propertyId || internalId),
      kind: 'villa',
      stay: monthly ? 'monthly' : ref,
      title,
      area,
      subarea,
      bedrooms,
      landSize: firstNumber(icons['Land Size']),
      buildingSize: firstNumber(icons['Building Size']),
      price: monthly
        ? { amount: monthly, currency: 'IDR', period: 'month' }
        : { amount: yearly, currency: 'IDR', period: 'year' },
      alternatePrices: [
        monthly ? { amount: monthly, currency: 'IDR', period: 'month' } : null,
        yearly ? { amount: yearly, currency: 'IDR', period: 'year' } : null,
      ].filter(Boolean),
      images,
      url: absoluteUrl(path, BASE),
      contact: { website: absoluteUrl(path, BASE) },
      agency: 'Bali Coconut Living',
      description: meta,
      amenities: Object.entries(icons).map(([key, value]) => `${key}: ${value}`),
      features: featureFlagsFromText(featureText),
      badges: ['agency', ref === 'monthly' ? 'monthly' : 'yearly'],
    });
    cards.push(listing);
  });
  return cards;
}

async function fetchSearchPage(ref, areaId, page) {
  const body = postBody(ref, areaId);
  return fetchText(`${BASE}/property/search/?page=${page}`, {
    method: 'POST',
    body,
    headers: {
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'x-requested-with': 'XMLHttpRequest',
      'referer': `${BASE}/property/villa-for-long-term-rental`,
    },
  });
}

export async function collectBaliCoconutLiving() {
  const listings = [];
  const errors = [];
  const seen = new Set();
  for (const [areaId, areaLabel] of AREA_IDS) {
    for (const ref of ['monthly', 'yearly']) {
      let previousFirst = null;
      for (let page = 1; page <= 6; page += 1) {
        try {
          const html = await fetchSearchPage(ref, areaId, page);
          const cards = parseCards(html, areaLabel, ref);
          if (!cards.length) break;
          const first = cards[0]?.sourceId;
          if (page > 1 && first === previousFirst) break;
          previousFirst = first;
          for (const item of cards) {
            const key = item.sourceId;
            if (!seen.has(key)) {
              seen.add(key);
              listings.push(item);
            }
          }
          const hasNext = /page=(\d+)/.test(html) && cards.length >= 7;
          if (!hasNext) break;
          await sleep(300);
        } catch (error) {
          errors.push({ source: 'bali-coconut-living', area: areaLabel, ref, page, message: error.message });
          break;
        }
      }
    }
  }
  return { source: 'bali-coconut-living', listings, errors };
}

export function parseBaliCoconutDetail(html) {
  const escapedField = (key) => {
    const match = html.match(new RegExp(`"${key}":("?)([^",}]+)\\1`));
    if (!match || match[2] === 'null') return null;
    return match[2];
  };
  const monthly = firstNumber(escapedField('monthly_price'));
  const yearly = firstNumber(escapedField('yearly_price'));
  const bedrooms = firstNumber(escapedField('bedroom'));
  const bathrooms = firstNumber(escapedField('bathroom'));
  const images = [...html.matchAll(/\/upload\/image\/property\/[^"'\\\s]+\.(?:jpeg|jpg|webp|png)/gi)]
    .map((match) => absoluteUrl(match[0], BASE))
    .filter((value, index, arr) => arr.indexOf(value) === index)
    .filter((value) => !value.includes('/_thumb/'))
    .slice(0, 24);
  return {
    extractor: 'detail-html',
    monthly,
    yearly,
    bedrooms,
    bathrooms,
    images,
  };
}
