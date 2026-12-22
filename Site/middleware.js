export const config = { matcher: '/' };

const BOT_UA_RE =
  /googlebot|google-inspectiontool|googleother|adsbot-google|mediapartners-google|bingbot|msnbot|bingpreview|slurp|duckduckbot|baiduspider|yandex|applebot|qwantify|oai-searchbot|gptbot|chatgpt-user|perplexitybot|perplexity-user|claudebot|claude-web|anthropic-ai|google-extended|ccbot|meta-externalagent|meta-externalfetcher|cohere-ai|facebookexternalhit|facebot|linkedinbot|twitterbot|whatsapp|telegrambot|slackbot|discordbot|pinterestbot|chrome-lighthouse|lighthouse|pagespeed|ptst|gtmetrix|pingdom|uptimerobot|ahrefsbot|semrushbot|screaming frog/i;

const UK_COUNTRIES = new Set(['GB', 'GG', 'JE', 'IM', 'GI']);

const EURO_COUNTRIES = new Set([
  // Euro area + EU non-Euro
  'IE', 'ES', 'FR', 'DE', 'IT', 'NL', 'BE', 'AT', 'FI', 'GR', 'LU', 'MT', 'CY',
  'EE', 'LV', 'LT', 'SK', 'SI', 'HR', 'BG', 'SE', 'DK', 'PL', 'CZ', 'RO', 'HU',
  // Microstates / euroised territories
  'AD', 'MC', 'SM', 'VA', 'ME', 'XK',
  // EFTA / EEA & European adjacency
  'CH', 'NO', 'IS', 'LI', 'RS', 'AL', 'BA', 'MK', 'MD',
]);

function getPrimaryLanguage(acceptLanguage) {
  if (!acceptLanguage || typeof acceptLanguage !== 'string') return '';
  let bestTag = '';
  let bestQ = 0;
  const parts = acceptLanguage.split(',');
  for (let i = 0; i < parts.length; i += 1) {
    const raw = parts[i].trim();
    if (!raw) continue;
    const segments = raw.split(';');
    const tag = (segments[0] || '').trim().toLowerCase();
    if (!tag || tag === '*') continue;
    let q = 1;
    for (let j = 1; j < segments.length; j += 1) {
      const param = segments[j].trim().toLowerCase();
      if (param.startsWith('q=')) {
        const parsed = Number.parseFloat(param.slice(2));
        q = Number.isFinite(parsed) ? parsed : 0;
        break;
      }
    }
    if (q > bestQ) {
      bestQ = q;
      bestTag = tag;
    }
  }
  return bestTag;
}

export function isPortuguesePrimary(acceptLanguage) {
  const primary = getPrimaryLanguage(acceptLanguage);
  return primary === 'pt' || primary.startsWith('pt-');
}

export function resolveMarketPath(country, acceptLanguage = '') {
  const code = String(country || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX' || code === 'T1' || code === 'BR') {
    return null;
  }
  if (code === 'PT') {
    return '/pt-pt';
  }

  const primary = getPrimaryLanguage(acceptLanguage);
  if (primary === 'pt-pt') {
    return '/pt-pt';
  }
  const isPt = isPortuguesePrimary(acceptLanguage);
  if (isPt) {
    return '/exterior';
  }
  if (UK_COUNTRIES.has(code)) {
    return '/en-gb';
  }
  if (EURO_COUNTRIES.has(code)) {
    return '/en-euro';
  }
  return '/en';
}

function isPreviewHost(hostname) {
  return (
    hostname.endsWith('.vercel.app') ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1'
  );
}

export default function middleware(request) {
  const method = (request.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    return undefined;
  }

  const url = new URL(request.url);
  if (url.pathname !== '/') {
    return undefined;
  }

  const ua = request.headers.get('user-agent') || '';
  if (BOT_UA_RE.test(ua)) {
    return undefined;
  }

  const preview = isPreviewHost(url.hostname);
  const rawCountry = preview && url.searchParams.has('geo')
    ? url.searchParams.get('geo')
    : request.headers.get('x-vercel-ip-country');
  const rawLang = preview && url.searchParams.has('geo_lang')
    ? url.searchParams.get('geo_lang')
    : request.headers.get('accept-language');

  const targetPath = resolveMarketPath(rawCountry, rawLang || '');
  if (!targetPath) {
    return undefined;
  }

  const dest = new URL(url.toString());
  dest.pathname = targetPath;
  if (preview) {
    dest.searchParams.delete('geo');
    dest.searchParams.delete('geo_lang');
  }

  return new Response(null, {
    status: 307,
    headers: {
      Location: dest.toString(),
      'Cache-Control': 'private, no-store, max-age=0',
      Vary: 'X-Vercel-IP-Country, Accept-Language, User-Agent',
    },
  });
}
