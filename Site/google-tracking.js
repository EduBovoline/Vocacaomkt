/* ============================================
   VOCAÇÃO — Google Analytics 4, Clarity & Consentimento LGPD/GDPR
   Medição limpa: sem PII, sem dados de formulário/conversa e sem tratar clique como Lead.
   ============================================ */

(function () {
  'use strict';

  const CONSENT_KEY = 'vocacao_consent';
  const EU_UK_TZ = new Set([
    'Europe/London', 'Europe/Belfast', 'Europe/Guernsey', 'Europe/Isle_of_Man', 'Europe/Jersey', 'Europe/Gibraltar',
    'Europe/Amsterdam', 'Europe/Andorra', 'Europe/Athens', 'Europe/Berlin', 'Europe/Bratislava', 'Europe/Brussels',
    'Europe/Bucharest', 'Europe/Budapest', 'Europe/Busingen', 'Europe/Copenhagen', 'Europe/Dublin', 'Europe/Helsinki',
    'Europe/Lisbon', 'Europe/Ljubljana', 'Europe/Luxembourg', 'Europe/Madrid', 'Europe/Malta', 'Europe/Monaco',
    'Europe/Nicosia', 'Europe/Oslo', 'Europe/Paris', 'Europe/Prague', 'Europe/Riga', 'Europe/Rome', 'Europe/San_Marino',
    'Europe/Sofia', 'Europe/Stockholm', 'Europe/Tallinn', 'Europe/Vaduz', 'Europe/Vatican', 'Europe/Vienna',
    'Europe/Vilnius', 'Europe/Warsaw', 'Europe/Zagreb', 'Europe/Zurich',
    'Atlantic/Azores', 'Atlantic/Madeira', 'Atlantic/Canary', 'Atlantic/Reykjavik',
    'Africa/Ceuta', 'Asia/Nicosia'
  ]);

  function getConsentStatus() {
    try {
      const v = localStorage.getItem(CONSENT_KEY);
      return (v === 'granted' || v === 'essential') ? v : null;
    } catch (e) {
      return null;
    }
  }

  function isEUorUK() {
    try {
      const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').trim();
      return EU_UK_TZ.has(tz);
    } catch (e) {
      return false;
    }
  }

  function isAnalyticsAllowed() {
    const status = getConsentStatus();
    if (status === 'essential') return false;
    if (isEUorUK()) return status === 'granted';
    return true;
  }

  // Configurações do Google e Clarity (GA4 e Ads permanecem pendentes enquanto forem placeholders)
  window.VOCACAO_TRACKING_CONFIG = window.VOCACAO_TRACKING_CONFIG || {
    ga4Id: 'G-XXXXXXXXXX',
    googleAdsId: 'AW-XXXXXXXXXX',
    whatsappConversionLabel: '',
    leadConversionLabel: '',
    clarityId: 'zjfc5dj13o'
  };

  const config = window.VOCACAO_TRACKING_CONFIG;

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }
  window.gtag = gtag;
  gtag('js', new Date());

  const hasValidGA4 = Boolean(config.ga4Id && config.ga4Id !== 'G-XXXXXXXXXX');
  const hasValidAds = Boolean(config.googleAdsId && config.googleAdsId !== 'AW-XXXXXXXXXX');

  if (hasValidGA4 && isAnalyticsAllowed()) {
    const scriptGA4 = document.createElement('script');
    scriptGA4.async = true;
    scriptGA4.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.ga4Id);
    document.head.appendChild(scriptGA4);
    gtag('config', config.ga4Id, { send_page_view: true, anonymize_ip: true });
  }

  if (hasValidAds && isAnalyticsAllowed()) {
    if (!hasValidGA4) {
      const scriptAds = document.createElement('script');
      scriptAds.async = true;
      scriptAds.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.googleAdsId);
      document.head.appendChild(scriptAds);
    }
    gtag('config', config.googleAdsId);
  }

  // Microsoft Clarity (Heatmaps & Gravações) diferido e condicionado a consentimento
  const clarityId = config.clarityId || 'zjfc5dj13o';
  function loadClarity() {
    if (!clarityId || window.clarity || !isAnalyticsAllowed()) return;
    (function (c, l, a, r, i, t, y) {
      c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
      t = l.createElement(r);
      t.async = 1;
      t.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(i);
      y = l.getElementsByTagName(r)[0];
      if (y && y.parentNode) y.parentNode.insertBefore(t, y);
      else l.head.appendChild(t);
    })(window, document, 'clarity', 'script', clarityId);
  }

  function scheduleClarity() {
    if (!isAnalyticsAllowed()) return;
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(loadClarity, { timeout: 2500 });
    } else {
      window.setTimeout(loadClarity, 1500);
    }
  }

  if (document.readyState === 'complete') {
    scheduleClarity();
  } else {
    window.addEventListener('load', scheduleClarity, { once: true });
  }

  // Banner discreto de consentimento LGPD/GDPR
  function removeBanner() {
    const existing = document.getElementById('voc-consent-banner');
    if (existing) existing.remove();
  }

  function grantConsent() {
    try { localStorage.setItem(CONSENT_KEY, 'granted'); } catch (e) {}
    removeBanner();
    loadClarity();
    if (typeof window.clarity === 'function') {
      try { window.clarity('consent', true); } catch (e) {}
    }
    window.dispatchEvent(new CustomEvent('vocacao:consent-granted'));
  }

  function denyConsent() {
    try { localStorage.setItem(CONSENT_KEY, 'essential'); } catch (e) {}
    removeBanner();
    if (typeof window.clarity === 'function') {
      try { window.clarity('consent', false); } catch (e) {}
    }
  }

  function showBanner() {
    if (!document.body || document.getElementById('voc-consent-banner')) return;
    const isEn = (document.documentElement.lang || '').toLowerCase().startsWith('en');

    const wrap = document.createElement('aside');
    wrap.id = 'voc-consent-banner';
    wrap.setAttribute('aria-label', isEn ? 'Cookie preferences' : 'Preferências de cookies');
    wrap.style.cssText = [
      'position:fixed', 'bottom:16px', 'left:16px', 'z-index:9999',
      'max-width:410px', 'width:calc(100% - 32px)',
      'background:rgba(4,18,27,0.96)', 'color:#F8F9F9',
      'border:1px solid rgba(229,185,16,0.38)', 'border-radius:14px',
      'padding:14px 16px', 'box-shadow:0 14px 36px rgba(0,0,0,0.45)',
      'font-family:system-ui,-apple-system,sans-serif', 'font-size:12.5px', 'line-height:1.5'
    ].join(';');

    const msg = document.createElement('p');
    msg.style.cssText = 'margin:0 0 10px;color:#cbd5e1;';
    msg.innerHTML = isEn
      ? 'We use analytics and heatmap cookies to improve conversion. See our <a href="/privacidade#en-summary" style="color:#E5B910;text-decoration:underline;">Privacy Policy</a>.'
      : 'Usamos cookies de análise e mapa de calor para melhorar sua navegação. Veja a <a href="/privacidade" style="color:#E5B910;text-decoration:underline;">Política de Privacidade</a>.';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;';

    const btnEssential = document.createElement('button');
    btnEssential.type = 'button';
    btnEssential.textContent = isEn ? 'Essential only' : 'Apenas essenciais';
    btnEssential.style.cssText = 'background:transparent;color:#cbd5e1;border:1px solid rgba(255,255,255,0.22);border-radius:8px;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;';
    btnEssential.addEventListener('click', denyConsent);

    const btnAccept = document.createElement('button');
    btnAccept.type = 'button';
    btnAccept.textContent = isEn ? 'Accept' : 'Aceitar';
    btnAccept.style.cssText = 'background:#E5B910;color:#04121b;border:none;border-radius:8px;padding:7px 14px;font-size:12px;font-weight:800;cursor:pointer;';
    btnAccept.addEventListener('click', grantConsent);

    row.appendChild(btnEssential);
    row.appendChild(btnAccept);
    wrap.appendChild(msg);
    wrap.appendChild(row);
    document.body.appendChild(wrap);
  }

  window.VocacaoConsent = {
    getStatus: getConsentStatus,
    isEUorUK: isEUorUK,
    isAnalyticsAllowed: isAnalyticsAllowed,
    grant: grantConsent,
    deny: denyConsent,
    showBanner: showBanner
  };

  function initBanner() {
    if (getConsentStatus() === null) {
      window.setTimeout(showBanner, 900);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBanner);
  } else {
    initBanner();
  }

  // Captura apenas parâmetros de campanha UTM/GCLID (nunca dados de formulário)
  function captureCampaignParams() {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const paramsToSave = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'wbraid', 'gbraid'];
      const campaignData = {};
      paramsToSave.forEach(param => {
        if (urlParams.has(param)) campaignData[param] = urlParams.get(param);
      });
      if (Object.keys(campaignData).length > 0) {
        sessionStorage.setItem('vocacao_utm_data', JSON.stringify(campaignData));
      }
    } catch (e) {}
  }
  captureCampaignParams();

  function getCampaignData() {
    try {
      const stored = sessionStorage.getItem('vocacao_utm_data');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      return {};
    }
  }

  function sanitizeSlug(val, fallback) {
    const cleaned = String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    return cleaned || fallback;
  }

  function inferWhatsAppContext(target) {
    const explicitPkg = target && target.getAttribute('data-wa-package');
    const explicitOrigin = target && target.getAttribute('data-wa-origin');
    const path = (window.location.pathname || '/').toLowerCase();

    let pkg = explicitPkg;
    if (!pkg) {
      if (path.includes('vocacao-update')) pkg = 'vocacao_update';
      else if (path.includes('presenca-local')) pkg = 'presenca_maps';
      else pkg = 'geral';
    }

    let origin = explicitOrigin;
    if (!origin && target) {
      if (target.classList.contains('wa-float')) origin = 'wa_float';
      else if (target.classList.contains('sw-topcta')) origin = 'scrollworld_topbar';
      else if (target.classList.contains('sw-cta')) origin = 'scrollworld_scene';
      else if (target.closest('header')) origin = 'header';
      else if (target.closest('footer')) origin = 'footer';
      else if (target.closest('section') && target.closest('section').id) origin = target.closest('section').id;
      else origin = 'page_cta';
    }

    return {
      packageName: sanitizeSlug(pkg, 'geral'),
      buttonOrigin: sanitizeSlug(origin, 'page_cta')
    };
  }

  function pushAnalyticsEvent(eventName, params) {
    if (!isAnalyticsAllowed()) return;
    const payload = Object.assign({
      page_path: window.location.pathname || '/'
    }, getCampaignData(), params || {});

    gtag('event', eventName, payload);

    if (typeof window.clarity === 'function') {
      try {
        const suffix = payload.package_name ? ':' + payload.package_name : (payload.recommended_package ? ':' + payload.recommended_package : '');
        window.clarity('event', eventName + suffix);
      } catch (e) {}
    }
  }

  let lastWhatsAppStamp = 0;
  let lastWhatsAppKey = '';

  window.trackWhatsAppClick = function (meta) {
    if (!isAnalyticsAllowed()) return;
    let packageName = 'geral';
    let buttonOrigin = 'page_cta';

    if (meta && typeof meta === 'object') {
      packageName = sanitizeSlug(meta.packageName || meta.package_name, 'geral');
      buttonOrigin = sanitizeSlug(meta.buttonOrigin || meta.button_origin, 'page_cta');
    } else if (typeof meta === 'string' && meta.trim()) {
      buttonOrigin = sanitizeSlug(meta, 'page_cta');
    }

    const now = Date.now();
    const dedupKey = packageName + '|' + buttonOrigin;
    if (dedupKey === lastWhatsAppKey && now - lastWhatsAppStamp < 500) {
      return;
    }
    lastWhatsAppKey = dedupKey;
    lastWhatsAppStamp = now;

    // Clique em WhatsApp é registrado como engajamento, nunca como Lead ou conversão de campanha
    pushAnalyticsEvent('whatsapp_click', {
      package_name: packageName,
      button_origin: buttonOrigin
    });
  };

  window.trackDiagnosticStart = function () {
    pushAnalyticsEvent('diagnostic_start', {});
  };

  window.trackDiagnosticComplete = function (recommendedPackage) {
    pushAnalyticsEvent('diagnostic_complete', {
      recommended_package: sanitizeSlug(recommendedPackage, 'vocacao_start')
    });
  };

  const revealedCases = new Set();
  window.trackCaseReveal = function (caseId) {
    if (!isAnalyticsAllowed()) return;
    const cleanId = sanitizeSlug(caseId, 'maca');
    if (revealedCases.has(cleanId)) return;
    revealedCases.add(cleanId);
    pushAnalyticsEvent('case_reveal', {
      case_id: cleanId
    });
  };

  document.addEventListener('click', function (e) {
    const target = e.target && e.target.closest ? e.target.closest('a[href*="wa.me"], a[href*="whatsapp.com"]') : null;
    if (!target) return;
    const ctx = inferWhatsAppContext(target);
    window.trackWhatsAppClick(ctx);
  });
})();
