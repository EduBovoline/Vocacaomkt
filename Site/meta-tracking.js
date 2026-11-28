/* ============================================
   VOCAÇÃO — Meta Pixel (Facebook/Instagram Ads) Tracking Central
   Segue o mesmo padrão do google-tracking.js:
   enquanto o ID for o de exemplo, NADA é carregado nem enviado.
   ============================================ */

(function () {
  'use strict';

  window.VOCACAO_META_CONFIG = window.VOCACAO_META_CONFIG || {
    // ID do Pixel da Meta (Vocação Pixel PLANO)
    pixelId: '1055819192507297'
  };

  var config = window.VOCACAO_META_CONFIG;
  var ativo = config.pixelId && config.pixelId !== 'XXXXXXXXXXXXXXX';

  if (!ativo) {
    return; // Pixel ainda não configurado: não carrega nada.
  }

  // Inicialização diferida do Meta Pixel após load/idle para proteger FCP/LCP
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
    if (metaLoaded) return;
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

  // Parâmetros de campanha (reaproveita o que o google-tracking.js já salvou)
  function getCampaignData() {
    try {
      var stored = sessionStorage.getItem('vocacao_utm_data');
      return stored ? JSON.parse(stored) : {};
    } catch (e) {
      return {};
    }
  }

  // Clique em qualquer botão de WhatsApp = evento "Contact" (padrão da Meta para conversa)
  document.addEventListener('click', function (e) {
    var alvo = e.target.closest('a[href*="wa.me"], a[href*="whatsapp.com"]');
    if (!alvo) return;

    var secao = alvo.closest('section') ? alvo.closest('section').id : 'global';
    var dados = getCampaignData();
    dados.content_name = window.location.pathname;
    dados.button_location = secao || 'global';

    fbq('track', 'Contact', dados);
  });

  // Conclusão do diagnóstico (formulário) = evento "Lead"
  window.trackMetaLead = function (leadData) {
    var dados = getCampaignData();
    if (leadData && leadData.segmento) dados.content_category = leadData.segmento;
    fbq('track', 'Lead', dados);
  };
})();
