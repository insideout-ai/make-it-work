// Card data and secrets never leave a helper unmasked. Applied to everything a bin/
// script prints and to everything it writes to work/.
//
// Keys are compared in a normalized form (lower case, letters and digits only), so
// `track_2_data`, `Track2Data` and `TRACK2DATA` are one key.

export const MASKED = '***';

// The exact list from the design (section 5.4), kept for reference and for the tests.
export const MASKED_KEYS = [
  'pan', 'card_number', 'cardNumber', 'track2', 'track2_data', 'cvv', 'cvv2', 'cvv2_number', 'cvc',
  'cavv', 'cavv_ucaf', 'cryptogram', 'expiration', 'expiration_month', 'expiration_year', 'expMonth',
  'expYear', 'expiry', 'pin', 'pin_block', 'icc_data',
  'primary_account_number', 'card_no',
];

const EXACT = new Set([
  'pan', 'cvv', 'cvv2', 'cvc', 'cvc2', 'cavv', 'cavvucaf', 'cryptogram', 'pin', 'iccdata',
  'iccsystemrelateddata', 'cardno', 'rawdata', 'authorization', 'cookie',
  // Request-signing values (webhooks and API calls carry them in their headers).
  'signature', 'salt',
]);
const CONTAINS = [
  'cvv', 'cvc', 'securitycode', 'pinblock', 'pindata', 'cardnumber', 'cardnum', 'primaryaccountnumber',
  'secretkey', 'password', 'passwd', 'apikey', 'accesskey',
];
// expiration*, expiry*, expMonth, expYear, expDate (optionally prefixed "card"); track1/2/3 [data]
const PATTERNS = [/^(card)?exp(ir|month|year|date)/, /^track[123]?(data)?$/, /track[123]data/];

// `number` is card data only under these parents (invoice.number, file_number etc. are not).
const NUMBER_PARENTS = new Set(['fields', 'card', 'payment_method']);

const normalize = (key) => String(key).toLowerCase().replace(/[^a-z0-9]/g, '');

const SECRET_PARTS = ['secretkey', 'password', 'passwd', 'apikey'];
// A flag or a result *about* a card field (cvv_check, must_cvv, maskedCardNumber) is
// what an investigation reads, and is not card data. Secrets are never exempted.
const ABOUT_A_FIELD = /check$|result$|status$|required$|indicator$|^masked|^is|^has|^must|^flag/;

function isSensitiveKey(key) {
  const n = normalize(key);
  if (n === '') return false;
  if (SECRET_PARTS.some((part) => n.includes(part))) return true;
  if (EXACT.has(n)) return true;
  if (ABOUT_A_FIELD.test(n)) return false;
  return CONTAINS.some((part) => n.includes(part)) || PATTERNS.some((re) => re.test(n));
}

// key <sep> value, in JSON, escaped JSON, util.inspect, Python repr and form encoding.
const KEY_VALUE = new RegExp(
  '(?<![A-Za-z0-9_])(\\\\?["\'])?([A-Za-z_][A-Za-z0-9_]*)(\\\\?["\'])?(\\s*[:=]\\s*)(' +
    '\\{[^{}]*\\}|\\[[^\\[\\]]*\\]|' + // a one-level object or list
    '\\\\"[^"]*?\\\\"|' + // \"escaped\"
    '"(?:[^"\\\\]|\\\\.)*"|' +
    "'(?:[^'\\\\]|\\\\.)*'|" +
    '[^\\s,}\\]&<{\\["\'\\\\]+' + // a bare scalar
    ')',
  'g',
);
const XML_ELEMENT = /<([A-Za-z_][A-Za-z0-9_]*)>([^<]*)<\/\1>/g;
// Track 2: PAN, separator, expiry, service code, discretionary data.
const TRACK2 = /(?<!\d)\d{13,19}[=D]\d{7,}/g;
// A standalone 15-19 digit run, or one written in groups of four, that passes the Luhn
// check is treated as a card number. Longer ids and shorter terminal numbers are out of range.
const DIGIT_RUN = /(?<!\d)\d{15,19}(?!\d)/g;
const GROUPED_RUN = /(?<!\d)\d{4}([ -])\d{4}\1\d{4}\1\d{1,7}(?!\d)/g;
// An API secret key written out in full: sk_ (or one letter before it), then the key.
const SECRET_KEY = /\b([a-z]?sk)_(?:(?:live|test)_)?[0-9a-z]{16,}/gi;

function passesLuhn(digits) {
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = digits.charCodeAt(i) - 48;
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

const looksLikePan = (digits) => digits.length >= 15 && digits.length <= 19 && passesLuhn(digits);

function maskValue(value) {
  if (value.startsWith('{') || value.startsWith('[')) return MASKED;
  if (value.startsWith('\\"')) return `\\"${MASKED}\\"`;
  if (value.startsWith('"')) return `"${MASKED}"`;
  if (value.startsWith("'")) return `'${MASKED}'`;
  return MASKED;
}

// The value of an ordinary key was consumed whole by KEY_VALUE; look inside it.
function maskInside(value) {
  for (const [open, close] of [['{', '}'], ['[', ']'], ['\\"', '\\"'], ['"', '"'], ["'", "'"]]) {
    if (value.startsWith(open) && value.endsWith(close) && value.length >= open.length + close.length) {
      return `${open}${maskKeyValues(value.slice(open.length, value.length - close.length))}${close}`;
    }
  }
  return value;
}

function maskKeyValues(text) {
  return text
    .replace(KEY_VALUE, (_match, open, key, close, sep, value) =>
      `${open ?? ''}${key}${close ?? ''}${sep}${isSensitiveKey(key) ? maskValue(value) : maskInside(value)}`)
    .replace(XML_ELEMENT, (match, key) => (isSensitiveKey(key) ? `<${key}>${MASKED}</${key}>` : match));
}

export function maskText(text) {
  if (typeof text !== 'string' || text === '') return text;
  return maskKeyValues(text)
    .replace(TRACK2, MASKED)
    .replace(GROUPED_RUN, (run) => (looksLikePan(run.replace(/[ -]/g, '')) ? MASKED : run))
    .replace(DIGIT_RUN, (run) => (looksLikePan(run) ? MASKED : run))
    .replace(SECRET_KEY, (_, prefix) => `${prefix}_${MASKED}`);
}

function isMaskedKey(key, parent_key) {
  return isSensitiveKey(key) || (key === 'number' && NUMBER_PARENTS.has(parent_key));
}

/** Deep copy with card data and secrets replaced. Never mutates the input. */
export function mask(value, parent_key = null) {
  if (typeof value === 'string') return maskText(value);
  if (typeof value === 'number') {
    const is_time = normalize(parent_key ?? '').startsWith('timestamp');
    return !is_time && Number.isInteger(value) && looksLikePan(String(value)) ? MASKED : value;
  }
  if (Array.isArray(value)) return value.map((item) => mask(item, parent_key));
  if (value && typeof value === 'object') {
    if (value instanceof Date) return value;
    if (Buffer.isBuffer(value)) return value.toString('hex');
    const out = {};
    for (const [key, child] of Object.entries(value)) {
      out[key] = isMaskedKey(key, parent_key) ? MASKED : mask(child, key);
    }
    return out;
  }
  return value;
}
