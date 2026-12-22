/* ==========================================================================
   Vocacao Valor — Header, menu mobile, consent banner, WA float e video hero
   Carregamento diferido apos load + double rAF + 420ms.
   Respeita pausa manual, prefers-reduced-motion, saveData e conexao lenta.
   ========================================================================== */

(function () {
  'use strict';

  var header = document.querySelector('.vv-header');
  var menuBtn = document.querySelector('.vv-menu-toggle');
  var mobileNav = document.querySelector('.vv-mobile-nav');
  var waFloat = document.querySelector('.vv-wa-float');
  var heroSection = document.querySelector('.vv-hero, .vv-service-hero');
  var videoEl = document.querySelector('[data-hero-video]');
  var videoBtn = document.querySelector('.vv-video-toggle');
  var mainEl = document.querySelector('main');

  // 1. Header scroll state
  function updateHeaderScroll() {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 36);
  }
  updateHeaderScroll();
  window.addEventListener('scroll', updateHeaderScroll, { passive: true });

  // 2. Menu mobile
  function setMobileMenu(open) {
    if (!menuBtn || !mobileNav) return;
    mobileNav.hidden = !open;
    mobileNav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? (menuBtn.getAttribute('data-close') || 'Fechar menu') : (menuBtn.getAttribute('data-open') || 'Abrir menu'));
  }

  if (menuBtn && mobileNav) {
    setMobileMenu(false);

    menuBtn.addEventListener('click', function () {
      var isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
      setMobileMenu(!isOpen);
    });

    mobileNav.addEventListener('click', function (e) {
      var link = e.target && e.target.closest ? e.target.closest('a') : null;
      if (link) setMobileMenu(false);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menuBtn.getAttribute('aria-expanded') === 'true') {
        setMobileMenu(false);
        menuBtn.focus();
      }
    });

    var desktopMq = window.matchMedia('(min-width: 769px)');
    var onDesktopChange = function (mq) {
      if (mq.matches) setMobileMenu(false);
    };
    if (desktopMq.addEventListener) desktopMq.addEventListener('change', onDesktopChange);
    else if (desktopMq.addListener) desktopMq.addListener(onDesktopChange);
  }

  // 3. Awareness do banner de cookies (#voc-consent-banner)
  function syncConsentBannerClass() {
    if (!document.body) return;
    var hasBanner = Boolean(document.getElementById('voc-consent-banner'));
    document.body.classList.toggle('has-consent-banner', hasBanner);
  }

  syncConsentBannerClass();
  if ('MutationObserver' in window && document.body) {
    var consentObserver = new MutationObserver(syncConsentBannerClass);
    consentObserver.observe(document.body, { childList: true });
  }

  // 4. WhatsApp flutuante visivel somente fora do hero
  if (waFloat && heroSection && 'IntersectionObserver' in window) {
    var floatObserver = new IntersectionObserver(function (entries) {
      var entry = entries[0];
      waFloat.classList.toggle('is-visible', !entry.isIntersecting);
    }, { threshold: 0.08 });
    floatObserver.observe(heroSection);
  } else if (waFloat && !heroSection) {
    waFloat.classList.add('is-visible');
  }

  // 5. Video de fundo da Home (apenas se [data-hero-video] existir)
  if (!videoEl) return;

  var queryStatic = false;
  try {
    queryStatic = new URLSearchParams(window.location.search).get('static') === '1';
  } catch (e) {
    queryStatic = false;
  }

  var disabledByAttr = Boolean(mainEl && mainEl.getAttribute('data-disable-hero-video') === 'true');
  if (disabledByAttr || queryStatic) {
    if (videoBtn) videoBtn.hidden = true;
    return;
  }

  var mobileMq = window.matchMedia('(max-aspect-ratio: 1/1)');
  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;

  function isLimitedEnvironment() {
    if (reduceMq.matches) return true;
    if (conn) {
      if (conn.saveData) return true;
      var eff = conn.effectiveType;
      if (eff === 'slow-2g' || eff === '2g' || eff === '3g') return true;
    }
    return false;
  }

  var canWebm = Boolean(videoEl.canPlayType && videoEl.canPlayType('video/webm; codecs="vp9"'));
  var mediaBase = videoEl.getAttribute('data-video-base') || 'assets/vocacao-valor/Vocacao-Loop-';
  var isVisible = true;
  var isReady = false;
  var manualPause = false;
  var wantsPlay = !isLimitedEnvironment();

  function setButtonState(isPlaying) {
    if (!videoBtn) return;
    videoBtn.textContent = isPlaying ? '\u2161' : '\u25B6';
    videoBtn.setAttribute('aria-label', isPlaying ? (videoBtn.getAttribute('data-pause') || 'Pausar vídeo de fundo') : (videoBtn.getAttribute('data-play') || 'Reproduzir vídeo de fundo'));
    videoBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
  }

  function getTargetSrc() {
    return mediaBase + (mobileMq.matches ? 'Celular' : 'Desktop') + (canWebm ? '.webm' : '.mp4');
  }

  function applyVideoState() {
    var targetSrc = getTargetSrc();
    var currentSrc = videoEl.getAttribute('src');
    var srcChanged = currentSrc !== targetSrc;

    if (srcChanged) {
      videoEl.classList.remove('is-active');
    }

    if (!isVisible || !isReady || !wantsPlay || manualPause || document.hidden) {
      videoEl.pause();
      return;
    }

    if (srcChanged) {
      videoEl.src = targetSrc;
    }

    videoEl.muted = true;
    var playPromise = videoEl.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(function () {
        if (videoEl.paused) setButtonState(false);
      });
    }
  }

  setButtonState(false);

  videoEl.addEventListener('playing', function () {
    setButtonState(true);
    videoEl.classList.add('is-active');
  });

  videoEl.addEventListener('pause', function () {
    setButtonState(false);
  });

  videoEl.addEventListener('error', function () {
    videoEl.classList.remove('is-active');
    if (canWebm) {
      canWebm = false;
      applyVideoState();
    } else {
      wantsPlay = false;
      if (videoBtn) videoBtn.hidden = true;
    }
  });

  if (videoBtn) {
    videoBtn.addEventListener('click', function () {
      isReady = true;
      if (videoEl.paused) {
        manualPause = false;
        wantsPlay = true;
      } else {
        manualPause = true;
        wantsPlay = false;
      }
      applyVideoState();
    });
  }

  if ('IntersectionObserver' in window) {
    var heroVideoObserver = new IntersectionObserver(function (entries) {
      isVisible = entries[0].isIntersecting;
      applyVideoState();
    }, { threshold: 0.05 });
    heroVideoObserver.observe(heroSection || videoEl);
  }

  function handleEnvironmentChange() {
    if (isLimitedEnvironment() && !manualPause) {
      wantsPlay = false;
      applyVideoState();
      videoEl.classList.remove('is-active');
      videoEl.removeAttribute('src');
      videoEl.load();
    }
  }

  if (mobileMq.addEventListener) mobileMq.addEventListener('change', applyVideoState);
  else if (mobileMq.addListener) mobileMq.addListener(applyVideoState);

  if (reduceMq.addEventListener) reduceMq.addEventListener('change', handleEnvironmentChange);
  else if (reduceMq.addListener) reduceMq.addListener(handleEnvironmentChange);

  if (conn && conn.addEventListener) {
    conn.addEventListener('change', handleEnvironmentChange);
  }

  document.addEventListener('visibilitychange', applyVideoState);

  function scheduleInitialVideo() {
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        window.setTimeout(function () {
          isReady = true;
          applyVideoState();
        }, 420);
      });
    });
  }

  if (document.readyState === 'complete') {
    scheduleInitialVideo();
  } else {
    window.addEventListener('load', scheduleInitialVideo, { once: true });
  }
})();
