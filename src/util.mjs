import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const DATA_DIR = path.join(ROOT, 'data');

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function sha1(value) {
  return crypto.createHash('sha1').update(String(value)).digest('hex');
}

export function cleanText(value = '') {
  return String(value)
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function absoluteUrl(url, base) {
  if (!url) return null;
  try {
    return new URL(url, base).toString();
  } catch {
    return null;
  }
}

export function parseNumber(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  if (!text) return null;
  const compact = text.replace(/\s+/g, '');
  const millionSuffix = /m$/i.test(compact) && /rp/i.test(text) ? 1_000_000 : 1;
  const numeric = compact.replace(/[^0-9.,-]/g, '');
  if (!numeric) return null;
  let normalized;
  const groupedThousands = /^-?\d{1,3}([,.]\d{3})+(\.\d+|,\d+)?$/.test(numeric);
  if (groupedThousands) {
    normalized = numeric.replace(/[,.](?=\d{3}(\D|$))/g, '');
  } else if (numeric.includes(',') && !numeric.includes('.')) {
    normalized = numeric.replace(',', '.');
  } else {
    normalized = numeric.replace(/,/g, '');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? Math.round(n * millionSuffix) : null;
}

export function firstNumber(value) {
  const match = String(value || '').match(/-?\d[\d\s.,]*/);
  return match ? parseNumber(match[0]) : null;
}

export function normalizeTitleKey(title = '') {
  return cleanText(title)
    .toLowerCase()
    .replace(/\s*[-–—]?\s*(?:ad|rf|ra|pr|v)?\d{3,}[a-z]?\s*$/i, ' ')
    .replace(/\b(villa|the|for|rent|rental|monthly|yearly|bali|in|and|with|bedroom|bedrooms|br)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 48);
}

export function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function uniq(values) {
  return [...new Set(asArray(values).filter(Boolean))];
}

export function toIsoNow() {
  return new Date().toISOString();
}

export function safeJson(value) {
  return JSON.parse(JSON.stringify(value));
}

export async function fetchText(url, options = {}) {
  const {
    method = 'GET',
    body,
    headers = {},
    timeout = 25000,
    retries = 2,
    retryDelay = 900,
  } = options;
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, {
        method,
        body,
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131 Safari/537.36 BaliVillaRadar/0.1 personal-use',
          'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
          'accept-language': 'en-US,en;q=0.9',
          ...headers,
        },
      });
      clearTimeout(timer);
      const text = await response.text();
      if (!response.ok) {
        const error = new Error(`${response.status} ${response.statusText} for ${url}`);
        error.status = response.status;
        error.bodyPreview = text.slice(0, 300);
        throw error;
      }
      return text;
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt < retries) await sleep(retryDelay * (attempt + 1));
    }
  }
  throw lastError;
}

export async function writeJson(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, file);
}

export function extractNumbersAround(text, labels = {}) {
  const result = {};
  for (const [key, label] of Object.entries(labels)) {
    const match = String(text).match(new RegExp(`${label}[^0-9]{0,16}([0-9]+)`, 'i'));
    if (match) result[key] = Number(match[1]);
  }
  return result;
}

export function priceAmountToIdr(amount, currency) {
  if (!amount) return null;
  const cur = String(currency || '').toUpperCase();
  if (cur === 'IDR' || cur === 'RP') return amount;
  if (cur === 'USD' || cur === 'US$' || cur === '$') return Math.round(amount * 16600);
  if (cur === 'EUR') return Math.round(amount * 18000);
  if (cur === 'AUD') return Math.round(amount * 10800);
  return null;
}

export function monthlyEquivalentIdr(price) {
  if (!price || !price.amount) return null;
  const amountIdr = priceAmountToIdr(price.amount, price.currency);
  if (!amountIdr) return null;
  if (price.period === 'month') return amountIdr;
  if (price.period === 'year') return Math.round(amountIdr / 12);
  if (price.period === 'night') return Math.round(amountIdr * 30);
  return null;
}

export function formatCompactIdr(value) {
  if (!value) return null;
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} млрд`;
  if (value >= 1_000_000) return `${Math.round(value / 1_000_000)} млн`;
  return `${Math.round(value / 1000)} тыс`;
}

export function normalizeArea(area = '', subarea = '') {
  const raw = cleanText(`${subarea || ''} ${area || ''}`).toLowerCase();
  const rules = [
    ['bingin', 'Bingin'], ['padang', 'Padang Padang'], ['pecatu', 'Pecatu'],
    ['ungasan', 'Ungasan'], ['balangan', 'Balangan'], ['jimbaran', 'Jimbaran'],
    ['melasti', 'Melasti'], ['nyang', 'Nyang Nyang'], ['dreamland', 'Dreamland'],
    ['nusa penida', 'Nusa Penida'], ['nusa lembongan', 'Nusa Lembongan'], ['nusa dua', 'Nusa Dua'],
    ['denpasar', 'Denpasar'], ['sanur', 'Sanur'], ['ubud', 'Ubud'], ['canggu', 'Canggu'],
    ['seminyak', 'Seminyak'], ['legian', 'Legian'], ['amed', 'Amed'], ['lovina', 'Lovina'],
    ['sidemen', 'Sidemen'], ['munduk', 'Munduk'], ['kintamani', 'Kintamani'],
    ['kuta', 'Kuta'], ['uluwatu', 'Uluwatu'],
  ];
  for (const [needle, label] of rules) if (raw.includes(needle)) return label;
  return cleanText(subarea || area || 'Bali');
}

export function inferMicroArea(area = '', subarea = '', title = '') {
  const detailed = ['bingin', 'padang padang', 'melasti', 'nyang nyang', 'dreamland', 'kartika plaza', 'tuban', 'legian city center', 'umalas', 'petitenget', 'berawa', 'batu bolong', 'echo beach', 'pererenan', 'penestanan', 'nyuh kuning', 'sanur beach', 'tanjung benoa'];
  const broad = ['pecatu', 'ungasan', 'balangan', 'jimbaran', 'nusa penida', 'nusa lembongan', 'nusa dua', 'denpasar', 'sanur', 'ubud', 'canggu', 'seminyak', 'legian', 'amed', 'lovina', 'sidemen', 'munduk', 'kintamani', 'kuta', 'uluwatu'];
  const needles = [...detailed, ...broad];
  const label = (needle) => needle.split(' ').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
  const titleText = String(title || '').toLowerCase();
  const subText = String(subarea || '').toLowerCase();
  const areaText = String(area || '').toLowerCase();
  for (const needle of detailed) if (subText.includes(needle)) return label(needle);
  for (const needle of needles) if (titleText.includes(needle)) return label(needle);
  for (const needle of needles) if (subText.includes(needle)) return label(needle);
  const explicit = cleanText(subarea || '');
  if (explicit && explicit.toLowerCase() !== cleanText(area || '').toLowerCase() && !/^bali$/i.test(explicit)) return explicit;
  for (const needle of needles) if (areaText.includes(needle)) return label(needle);
  return cleanText(subarea || area || 'Uluwatu');
}
