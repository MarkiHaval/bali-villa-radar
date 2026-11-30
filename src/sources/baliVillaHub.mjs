import * as cheerio from 'cheerio';
import { fetchText, firstNumber, sha1, sleep } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';
import { renderUrls } from '../rendered.mjs';

const CATEGORY_SLUGS = [
  'long-term-villa-rentals-uluwatu',
  'long-term-villa-rentals-ungasan',
  'long-term-villa-rentals-nusa-dua',
  'cheap-villa-in-uluwatu',
  'luxury-villa-in-uluwatu',
  '1-bedroom-villa-in-uluwatu',
  '2-bedroom-villa-in-uluwatu',
  '3-bedroom-villa-in-uluwatu',
  '4-bedroom-villa-in-uluwatu',
  'villa-with-ocean-view-in-uluwatu',
  'beachfront-villa-in-uluwatu',
];
const JINA = 'https://r.jina.ai/';
const BASE = 'https://www.balivillahub.com';

function directUrl(slug) {
  return `${BASE}/en/category/${slug}`;
}

function readerUrl(slug) {
  return `${JINA}${directUrl(slug)}`;
}

function cleanAvailability(text) {
  const lower = text.toLowerCase();
  if (lower.includes('available now')) return 'Available now';
  const match = text.match(/(?:Available from|From)\s+([A-Za-z]{3,9}\s+\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9})/i);
  return match ? `From ${match[1]}` : null;
}

function pickImage(segment) {
  const urls = [...segment.matchAll(/https?:\/\/[^\s)]+\.(?:webp|jpg|jpeg|png)(?:\?[^\s)]*)?/gi)].map((match) => match[0]);
  const useful = urls.filter((url) => {
    const lower = url.toLowerCase();
    if (lower.includes('wordmark') || lower.includes('/redesign/agencies/') || lower.includes('logo')) return false;
    return lower.includes('/images/') || lower.includes('muscache.com/im/pictures') || lower.includes('a0.muscache.com');
  });
  return useful[0] || null;
}

function stripTrailingUrlPunctuation(url) {
  return url.replace(/[)\],.;]+$/g, '');
}

export function parseBaliVillaHubMarkdown(markdown, categorySlug = 'unknown') {
  const matches = [...markdown.matchAll(/https:\/\/www\.balivillahub\.com\/en\/property-details\/[^)\s]+/g)];
  if (!matches.length) return [];
  const lastByUrl = new Map();
  for (const match of matches) lastByUrl.set(stripTrailingUrlPunctuation(match[0]), match);
  const entries = [...lastByUrl.entries()]
    .map(([url, match]) => ({ url, index: match.index }))
    .sort((a, b) => a.index - b.index);
  const listings = [];
  let previousEnd = 0;
  const titlePattern = /###\s+(.+?)\s+((?:Uluwatu|Ungasan|Nusa Dua|Kuta|Sanur|Jimbaran)(?:\s*\([^)]+\))?)\s*·\s*(\d+)\s+bedrooms?/gi;
  for (const entry of entries) {
    const segment = markdown.slice(previousEnd, entry.index);
    previousEnd = entry.index + entry.url.length;
    const flat = segment.replace(/\s+/g, ' ');
    const titleMatches = [...flat.matchAll(titlePattern)];
    const titleMatch = titleMatches.at(-1);
    const sourceId = entry.url.split('/').filter(Boolean).at(-1);
    const image = pickImage(segment);
    const priceMatch = [...flat.matchAll(/(\$\s?[\d,.]+|Rp\s?[\d,.]+\s*m?)\s*\/\s*month/gi)].at(-1);
    const priceText = priceMatch?.[1] || null;
    const price = priceText ? firstNumber(priceText) : null;
    const currency = priceText?.toLowerCase().startsWith('rp') ? 'IDR' : 'USD';
    const availability = cleanAvailability(flat);
    let title;
    let areaText;
    let bedrooms;
    if (titleMatch) {
      title = titleMatch[1].replace(/\s+in\s*$/i, '').trim();
      areaText = titleMatch[2];
      bedrooms = Number(titleMatch[3]);
    } else {
      title = sourceId.replace(/-\d+$/,'').replace(/-/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
      areaText = entry.url.includes('/nusa-dua/') ? 'Nusa Dua' : entry.url.includes('/ungasan/') ? 'Ungasan' : 'Uluwatu';
      bedrooms = null;
    }
    const subareaMatch = areaText.match(/\(([^)]+)\)/);
    const area = areaText.replace(/\s*\([^)]+\)/, '').trim();
    const subarea = subareaMatch?.[1] || area;
    const badges = [];
    for (const [needle, badge] of [
      ['Verified', 'verified'], ['Superhost', 'superhost'], ['Spotlight', 'spotlight'], ['Partner', 'partner agency'],
      ['Featured', 'featured'], ['Yearly', 'yearly'], ['Monthly', 'monthly'],
    ]) {
      if (flat.includes(needle)) badges.push(badge);
    }
    const description = '';
    listings.push(makeListing({
      source: 'bali-villa-hub',
      sourceName: 'Bali Villa Hub',
      sourceId,
      kind: 'villa',
      stay: 'monthly',
      title,
      area,
      subarea,
      bedrooms,
      price: price ? { amount: price, currency, period: 'month' } : {},
      priceNote: 'цена со страницы категории; финальную цену подтверждать у владельца',
      availableFrom: availability,
      images: image ? [image] : [],
      url: entry.url,
      contact: { website: entry.url },
      agency: flat.match(/Partner\s+(.+?)\s+Partner agency/)?.[1] || null,
      description,
      amenities: [],
      features: featureFlagsFromText(`${title} ${description}`),
      badges: [...badges, `category:${categorySlug}`],
    }));
  }
  return listings;
}

export async function collectBaliVillaHub({ concurrency = 3 } = {}) {
  const listings = [];
  const errors = [];
  const seen = new Set();
  const urls = CATEGORY_SLUGS.map((slug) => directUrl(slug));
  let rendered = new Map();
  try {
    rendered = await renderUrls(urls, {
      concurrency,
      readyExpression: 'document.querySelectorAll(\'a.bvh-card-link[href*="property-details"]\').length>20 || document.readyState==="complete"',
      timeoutMs: 12000,
      stableMs: 350,
    });
  } catch (error) {
    errors.push({ source: 'bali-villa-hub-browser-categories', message: error.message });
  }
  for (const slug of CATEGORY_SLUGS) {
    const url = directUrl(slug);
    let parsed = [];
    const page = rendered.get(url);
    if (page?.html?.length > 50000) parsed = parseBaliVillaHubCategoryDom(page.html, slug);
    if (parsed.length < 10) {
      try {
        const markdown = await fetchText(readerUrl(slug), { timeout: 40000, retries: 1 });
        parsed = parseBaliVillaHubMarkdown(markdown, slug);
      } catch (error) {
        errors.push({ source: 'bali-villa-hub', category: slug, message: error.message });
      }
    }
    for (const item of parsed) {
      if (seen.has(item.sourceId)) continue;
      seen.add(item.sourceId);
      listings.push(item);
    }
  }
  return { source: 'bali-villa-hub', listings, errors };
}


function parseCardPrice(text) {
  const match = String(text || '').match(/(Rp|€|\$)\s*([\d,.]+)\s*(m)?\s*\/\s*month/i);
  if (!match) return null;
  let amount = firstNumber(match[2]);
  if (!amount) return null;
  if (match[3] || /m\s*\/\s*month/i.test(match[0])) amount *= 1_000_000;
  const currency = match[1].toLowerCase() === 'rp' ? 'IDR' : match[1] === '€' ? 'EUR' : 'USD';
  return { amount, currency, period: 'month' };
}

export function parseBaliVillaHubCategoryDom(html, categorySlug = 'unknown') {
  const $ = cheerio.load(html);
  const listings = [];
  $('a.bvh-card-link[href*="property-details"]').each((_, el) => {
    const card = $(el);
    const href = card.attr('href');
    const url = href?.startsWith('http') ? href : `${BASE}${href}`;
    const title = card.find('h3').first().text().replace(/\s+/g, ' ').trim();
    if (!url || !title) return;
    const meta = card.find('.bvh-card-meta').first().text().replace(/\s+/g, ' ').trim();
    const metaMatch = meta.match(/([^·]+?)\s*·\s*(\d+)\s+bedrooms?/i);
    const areaText = (metaMatch?.[1] || 'Uluwatu').trim();
    const subareaMatch = areaText.match(/\(([^)]+)\)/);
    const area = areaText.replace(/\s*\([^)]+\)/, '').trim();
    const subarea = subareaMatch?.[1] || area;
    const availability = card.find('.bvh-card-w-long').first().text().replace(/\s+/g, ' ').trim() || null;
    const price = parseCardPrice(card.find('.bvh-card-price').first().text());
    const images = card.find('img').map((index, img) => {
      const alt = $(img).attr('alt') || '';
      const src = $(img).attr('src') || '';
      if (index === 0) return src;
      if (!/photo|villa|house|room|ocean|pool|bedroom/i.test(alt)) return null;
      return src;
    }).get().filter((value, index, arr) => value && arr.indexOf(value) === index).slice(0, 4);
    const text = card.text().replace(/\s+/g, ' ');
    const badges = [];
    for (const [needle, badge] of [['Verified','verified'],['Superhost','superhost'],['Spotlight','spotlight'],['Partner','partner agency'],['Yearly','yearly'],['Monthly','monthly']]) {
      if (text.includes(needle)) badges.push(badge);
    }
    const sourceId = url.split('/').filter(Boolean).at(-1);
    listings.push(makeListing({
      source: 'bali-villa-hub',
      sourceName: 'Bali Villa Hub',
      sourceId,
      kind: 'villa',
      stay: 'monthly',
      title,
      area,
      subarea,
      bedrooms: metaMatch ? Number(metaMatch[2]) : null,
      price: price || {},
      priceNote: 'цена со страницы категории; финальную цену подтверждать у владельца',
      availableFrom: availability,
      images,
      url,
      contact: { website: url },
      description: '',
      amenities: [],
      features: featureFlagsFromText(title),
      badges: [...badges, `category:${categorySlug}`],
    }));
  });
  return listings;
}

export function parseBaliVillaHubDom(html, url) {
  const $ = cheerio.load(html);
  const images = $('img').map((_, img) => {
    const alt = $(img).attr('alt') || '';
    if (!/^Featured photo$|^Photo\s+\d+$/i.test(alt.trim())) return null;
    return $(img).attr('src') || null;
  }).get().filter((value, index, arr) => value && value.includes('cloudfront') && arr.indexOf(value) === index).slice(0, 18);
  const text = $('body').text().replace(/\s+/g, ' ');
  const title = $('h1').first().text().replace(/\s+/g, ' ').trim() || null;
  const priceMatch = text.match(/(€|\$|Rp)\s?([\d,.]+)\s*\/\s*month/i);
  const facts = text.match(/Bedrooms\s*(\d+)\s*Bathrooms\s*(\d+)\s*Sleeps\s*(\d+)\s*guests?/i);
  const bedrooms = firstNumber(facts?.[1] || text.match(/(\d+)\s+bedrooms?\b/i)?.[1]);
  const bathrooms = firstNumber(facts?.[2] || text.match(/(\d+)\s+bathrooms?\b/i)?.[1]);
  const guests = firstNumber(facts?.[3] || text.match(/Sleeps\s*(\d+)\s*guests?/i)?.[1]);
  const available = text.match(/Available\s*from\s*([A-Z][a-z]{2,8}\s+\d{1,2},?\s+\d{4})/i)?.[1]
    || text.match(/\bFrom\s+([A-Z][a-z]{2,8}\s+\d{1,2},?\s+\d{4})/)?.[1]
    || (text.includes('Available now') ? 'Now' : null);
  const minimumStay = text.match(/(\d+\+?\s+months?|month)\s+minimum/i)?.[0] || null;
  const ratingMatch = text.match(/([45]\.\d{1,2})\s*·\s*(\d+)\s*reviews?\b/);
  const aboutIndex = text.indexOf('About this villa');
  const whereIndex = text.indexOf("Where you'll live", aboutIndex);
  const description = aboutIndex >= 0
    ? text.slice(aboutIndex + 'About this villa'.length, whereIndex > aboutIndex ? whereIndex : aboutIndex + 1800).trim().slice(0, 1600)
    : '';
  const ownerEmail = html.match(/\\"ownerEmail\\":\\"([^\\"]+)\\"/)?.[1] || null;
  const ownerName = html.match(/\\"ownerName\\":\\"([^\\"]+)\\"/)?.[1] || null;
  return {
    extractor: 'dom',
    title,
    images,
    price: priceMatch ? { amount: firstNumber(priceMatch[2]), currency: priceMatch[1] === '€' ? 'EUR' : priceMatch[1] === 'Rp' ? 'IDR' : 'USD', period: 'month' } : null,
    bedrooms,
    bathrooms,
    guests,
    minimumStay,
    availableFrom: available,
    rating: ratingMatch ? Number(ratingMatch[1]) : null,
    reviews: ratingMatch ? Number(ratingMatch[2]) : null,
    contactOnPage: /Contact the listing owner/i.test(text),
    contact: ownerEmail ? { email: ownerEmail } : {},
    agency: ownerName,
    description,
    features: featureFlagsFromText(text.slice(0, 8000)),
    hash: sha1(`${url}|${images.join(',')}`),
  };
}

export function parseBaliVillaHubDetail(markdown, url) {
  const imageUrls = [...markdown.matchAll(/!\[Image\s+\d+:\s+(?:Featured photo|Photo\s+\d+)[^\]]*\]\((https?:\/\/[^)]+)\)/gi)]
    .map((match) => match[1])
    .filter((value, index, arr) => arr.indexOf(value) === index)
    .slice(0, 12);
  const title = markdown.match(/^#\s+(.+)$/m)?.[1]?.trim() || null;
  const priceMatch = markdown.match(/(\$\s?[\d,.]+|Rp\s?[\d,.]+\s*m?)\s*\/\s*month/i);
  const bedrooms = firstNumber(markdown.match(/Bedrooms\s+(\d+)/i)?.[1] || markdown.match(/(\d+)\s+\1 bedrooms/i)?.[1]);
  const bathrooms = firstNumber(markdown.match(/Bathrooms\s+(\d+)/i)?.[1]);
  const minimumStay = markdown.match(/Minimum stay\s+([^\n]+)/i)?.[1]?.trim() || null;
  const available = markdown.match(/Available from\s+([^\n]+)/i)?.[1]?.trim() || (markdown.includes('Available now') ? 'Now' : null);
  const host = markdown.match(/Your host\s+##\s+([^\n]+)/i)?.[1]?.trim() || null;
  const aboutIndex = markdown.indexOf('## About this villa');
  const whereIndex = markdown.indexOf('## Where');
  const description = aboutIndex >= 0
    ? markdown.slice(aboutIndex, whereIndex > aboutIndex ? whereIndex : aboutIndex + 3000).replace(/^## About this villa\s*/i, '').replace(/\s+/g, ' ').trim().slice(0, 1600)
    : '';
  const featuresText = markdown.slice(Math.max(0, aboutIndex), Math.min(markdown.length, whereIndex > 0 ? whereIndex : markdown.length));
  return {
    title,
    images: imageUrls,
    price: priceMatch ? { amount: firstNumber(priceMatch[1]), currency: priceMatch[1].toLowerCase().startsWith('rp') ? 'IDR' : 'USD', period: 'month' } : null,
    bedrooms,
    bathrooms,
    minimumStay,
    availableFrom: available,
    agency: host,
    description,
    features: featureFlagsFromText(featuresText),
    hash: sha1(`${url}|${imageUrls.join(',')}`),
  };
}
