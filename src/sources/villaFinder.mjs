import { fetchText, firstNumber } from '../util.mjs';
import { featureFlagsFromText, makeListing } from '../model.mjs';

const SEARCH_URL = 'https://r.jina.ai/https://www.villa-bali.com/en/search/bukit-peninsula';

function stripMarkdownLink(text) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
}

function parseVillaFinderMarkdown(markdown) {
  const headings = [...markdown.matchAll(/^## \[([^\]]+)\]\((https:\/\/www\.villa-bali\.com\/en\/villa\/[^)\s]+)(?:\s+"[^"]*")?\)/gm)];
  const listings = [];
  for (let index = 0; index < headings.length; index += 1) {
    const heading = headings[index];
    const title = heading[1].trim();
    const url = heading[2];
    const before = markdown.slice(Math.max(0, heading.index - 3200), heading.index);
    const afterEnd = index + 1 < headings.length ? headings[index + 1].index : Math.min(markdown.length, heading.index + 3200);
    const after = markdown.slice(heading.index, afterEnd);
    const imageMatches = [...before.matchAll(/https:\/\/cf-img\.villa-finder\.com\/[^)\s]+\.(?:jpg|jpeg|webp|png)/gi)];
    const image = imageMatches.at(-1)?.[0] || null;
    const priceMatches = [...before.matchAll(/from\s+(?:<del[^>]*>.*?<\/del>\s*)?(?:USD|US\$|\$)\s*([\d,.]+)\s*\n?\s*per night/gi)];
    const price = priceMatches.at(-1) ? firstNumber(priceMatches.at(-1)[1]) : null;
    const specsMatch = after.match(/(\d+)\s+pers\. max\.\s+·\s+(\d+)\s+bedrooms?\s+·\s+(\d+)\s+bathrooms?/i);
    const ratingMatch = after.match(/\n\s*(\d+(?:\.\d+)?)\((\d+)\)\s*\n/);
    const lines = after.split(/\n+/).map((line) => stripMarkdownLink(line).trim()).filter(Boolean);
    const specsLineIndex = lines.findIndex((line) => /pers\. max\./i.test(line));
    const description = specsLineIndex >= 0 ? lines[specsLineIndex + 1] : '';
    const backwardLocationMatches = [...before.matchAll(/\[([A-Za-z &]+)\]\(https:\/\/www\.villa-bali\.com\/en\/search\/[^)]+\)/g)];
    const locationLine = backwardLocationMatches.at(-1)?.[1] || 'Bukit';
    const badges = [];
    if (/breakfast/i.test(after)) badges.push('breakfast');
    if (/free cancellation/i.test(after)) badges.push('free cancellation');
    if (/luxury/i.test(after)) badges.push('luxury');
    if (/discount/i.test(after)) badges.push('discount');
    const sourceId = url.split('/').filter(Boolean).at(-1);
    const urlArea = url.match(/\/villa\/([^/]+)\//)?.[1]?.replace(/-/g, ' ') || null;
    const canonicalArea = urlArea ? urlArea.replace(/\b\w/g, (letter) => letter.toUpperCase()) : locationLine.replace('Uluwatu & Bingin', 'Uluwatu');
    listings.push(makeListing({
      source: 'villa-finder',
      sourceName: 'Villa Finder',
      sourceId,
      kind: 'villa',
      stay: 'nightly',
      title,
      area: canonicalArea,
      subarea: canonicalArea,
      bedrooms: specsMatch ? Number(specsMatch[2]) : null,
      bathrooms: specsMatch ? Number(specsMatch[3]) : null,
      guests: specsMatch ? Number(specsMatch[1]) : null,
      price: price ? { amount: price, currency: 'USD', period: 'night' } : {},
      priceNote: 'цена за ночь, зависит от дат и доступности',
      images: image ? [image] : [],
      url,
      contact: { website: url },
      agency: 'Villa Finder',
      description,
      amenities: badges,
      features: featureFlagsFromText(`${title} ${description} ${after.slice(0, 1200)}`),
      badges,
      rating: ratingMatch ? Number(ratingMatch[1]) / 2 : null,
      reviews: ratingMatch ? Number(ratingMatch[2]) : null,
    }));
  }
  return listings;
}

export async function collectVillaFinder() {
  const errors = [];
  try {
    const markdown = await fetchText(SEARCH_URL, { timeout: 35000, retries: 2 });
    const listings = parseVillaFinderMarkdown(markdown);
    return { source: 'villa-finder', listings, errors };
  } catch (error) {
    errors.push({ source: 'villa-finder', message: error.message });
    return { source: 'villa-finder', listings: [], errors };
  }
}

export const __test = { parseVillaFinderMarkdown };
