/* ============================================
   VOCAÇÃO — Meta Pixel (Facebook/Instagram Ads) Tracking Central
   Medição limpa: sem PII, sem dados de formulário/conversa e sem tratar clique como Lead.
   ============================================ */

(function () {
  'use strict';

  window.VOCACAO_META_CONFIG = window.VOCACAO_META_CONFIG || {
    pixelId: '1055819192507297'
  };

  var config = window.VOCACAO_META_CONFIG;
  var ativo = config.pixelId && config.pixelId !== 'XXXXXXXXXXXXXXX';
  if (!ativo) return;

  function canLoadMeta() {
    if (window.VocacaoConsent && typeof window.VocacaoConsent.isAnalyticsAllowed === 'function') {
      return window.VocacaoConsent.isAnalyticsAllowed();
    }
    try {
      return localStorage.getItem('vocacao_consent') !== 'essential';
    } catch (e) {
      return true;
    }
  }

  window.fbq = window.fbq || function () {
    window.fbq.callMethod ? window.fbq.callMethod.apply(window.fbq, arguments) : window.fbq.queue.push(arguments);
  };
  if (!window._fbq) window._fbq = window.fbq;
  window.fbq.push = window.fbq;
  window.fbq.loaded = !0;
  window.fbq.version = '2.0';
  window.fbq.queue = window.fbq.queue || [];

  var metaLoaded = false;
  function loadMetaPixel() {
    if (metaLoaded || !canLoadMeta()) return;
    metaLoaded = true;
    var t = document.createElement('script');
    t.async = !0;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    var s = document.getElementsByTagName('script')[0];
    if (s && s.parentNode) s.parentNode.insertBefore(t, s);
    else document.head.appendChild(t);
    fbq('init', config.pixelId);
    fbq('track', 'PageView');
  }

  function scheduleMeta() {
    if (!canLoadMeta()) return;
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(loadMetaPixel, { timeout: 2500 });
    } else {
      window.setTimeout(loadMetaPixel, 1500);
    }
  }

  if (document.readyState === 'complete') {
    scheduleMeta();
  } else {
    window.addEventListener('load', scheduleMeta, { once: true });
  }
  window.addEventListener('vocacao:consent-granted', loadMetaPixel);

  function getCampaignData() {
    try {
      var stored = sessionStorage.getItem('vocacao_utm_data');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      return {};
    }
  }

  function sanitizeSlug(val, fallback) {
    var cleaned = String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    return cleaned || fallback;
  }

  function inferWhatsAppContext(alvo) {
    var explicitPkg = alvo && alvo.getAttribute('data-wa-package');
    var explicitOrigin = alvo && alvo.getAttribute('data-wa-origin');
    var path = (window.location.pathname || '/').toLowerCase();

    var pkg = explicitPkg;
    if (!pkg) {
      if (path.indexOf('vocacao-update') !== -1) pkg = 'vocacao_update';
      else if (path.indexOf('presenca-local') !== -1) pkg = 'presenca_maps';
      else pkg = 'geral';
    }

    var origin = explicitOrigin;
    if (!origin && alvo) {
      if (alvo.classList.contains('wa-float')) origin = 'wa_float';
      else if (alvo.classList.contains('sw-topcta')) origin = 'scrollworld_topbar';
      else if (alvo.classList.contains('sw-cta')) origin = 'scrollworld_scene';
      else if (alvo.closest('header')) origin = 'header';
      else if (alvo.closest('footer')) origin = 'footer';
      else if (alvo.closest('section') && alvo.closest('section').id) origin = alvo.closest('section').id;
      else origin = 'page_cta';
    }

    return {
      packageName: sanitizeSlug(pkg, 'geral'),
      buttonOrigin: sanitizeSlug(origin, 'page_cta')
    };
  }

  var lastMetaWaStamp = 0;
  var lastMetaWaKey = '';

  window.trackMetaWhatsAppClick = function (meta) {
    if (!metaLoaded || !canLoadMeta()) return;
    var packageName = sanitizeSlug(meta && (meta.packageName || meta.package_name), 'geral');
    var buttonOrigin = sanitizeSlug(meta && (meta.buttonOrigin || meta.button_origin), 'page_cta');
    var now = Date.now();
    var dedupKey = packageName + '|' + buttonOrigin;
    if (dedupKey === lastMetaWaKey && now - lastMetaWaStamp < 500) return;
    lastMetaWaKey = dedupKey;
    lastMetaWaStamp = now;

    var dados = getCampaignData();
    dados.page_path = window.location.pathname || '/';
    dados.package_name = packageName;
    dados.button_origin = buttonOrigin;
    // Evento customizado não-lead (clique não é Lead)
    fbq('trackCustom', 'WhatsAppClick', dados);
  };

  window.trackMetaDiagnosticStart = function () {
    if (!metaLoaded || !canLoadMeta()) return;
    var dados = getCampaignData();
    dados.page_path = window.location.pathname || '/';
    fbq('trackCustom', 'DiagnosticStart', dados);
  };

  window.trackMetaDiagnosticComplete = function (recommendedPackage) {
    if (!metaLoaded || !canLoadMeta()) return;
    var dados = getCampaignData();
    dados.page_path = window.location.pathname || '/';
    dados.recommended_package = sanitizeSlug(recommendedPackage, 'vocacao_start');
    fbq('trackCustom', 'DiagnosticComplete', dados);
  };

  document.addEventListener('click', function (e) {
    if (!metaLoaded || !canLoadMeta()) return;
    var alvo = e.target && e.target.closest ? e.target.closest('a[href*="wa.me"], a[href*="whatsapp.com"]') : null;
    if (!alvo) return;
    window.trackMetaWhatsAppClick(inferWhatsAppContext(alvo));
  });
})();
