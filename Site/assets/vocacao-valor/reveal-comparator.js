/* ==========================================================================
   Vocacao Valor — Comparador reutilizavel Antes / Depois
   Ativado via [data-reveal-comparator]. Acessivel por clique, Enter e Espaco.
   ========================================================================== */

(function () {
  'use strict';

  var comparators = document.querySelectorAll('[data-reveal-comparator]');
  if (!comparators.length) return;

  function initComparator(root) {
    var stage = root.querySelector('.vv-comp-stage');
    var beforeImg = root.querySelector('[data-comp-before]');
    var afterImg = root.querySelector('[data-comp-after]');
    var toggleBtn = root.querySelector('.vv-comp-toggle');
    var phaseEl = root.querySelector('[data-comp-phase]');
    var statusEl = root.querySelector('[data-comp-status]');
    var fallbackEl = root.querySelector('[data-comp-fallback]');

    if (!stage || !beforeImg || !afterImg || !toggleBtn) return;

    var caseId = root.getAttribute('data-case-id') || 'case';
    var originX = root.getAttribute('data-origin-x') || '24%';
    var originY = root.getAttribute('data-origin-y') || '71%';
    var beforeLabel = root.getAttribute('data-before-label') || 'Antes';
    var afterLabel = root.getAttribute('data-after-label') || 'Depois';
    var btnBefore = root.getAttribute('data-btn-before') || 'Revelar o novo site';
    var btnAfter = root.getAttribute('data-btn-after') || 'Ver como era';
    var textBefore = root.getAttribute('data-text-before') || (statusEl ? statusEl.textContent : '');
    var textAfter = root.getAttribute('data-text-after') || '';
    var fallbackMsg = root.getAttribute('data-fallback-msg') || 'Confira o projeto completo na página de reforma de sites.';

    stage.style.setProperty('--origin-x', originX);
    stage.style.setProperty('--origin-y', originY);

    var isRevealed = false;
    var hasRevealedOnce = false;
    var hasFailed = false;
    var isReady = false;
    var decodeStarted = false;

    function updateUI() {
      stage.classList.toggle('is-revealed', isRevealed);
      toggleBtn.setAttribute('aria-pressed', isRevealed ? 'true' : 'false');
      toggleBtn.textContent = isRevealed ? btnAfter : btnBefore;
      beforeImg.setAttribute('aria-hidden', isRevealed ? 'true' : 'false');
      afterImg.setAttribute('aria-hidden', isRevealed ? 'false' : 'true');
      if (phaseEl) phaseEl.textContent = isRevealed ? afterLabel : beforeLabel;
      if (statusEl) statusEl.textContent = isRevealed ? textAfter : textBefore;
    }

    function handleError() {
      if (hasFailed) return;
      hasFailed = true;
      stage.classList.remove('is-ready', 'is-revealed');
      stage.classList.add('is-error');
      beforeImg.removeAttribute('aria-hidden');
      afterImg.removeAttribute('aria-hidden');
      toggleBtn.hidden = true;
      if (phaseEl) phaseEl.textContent = root.getAttribute('data-error-label') || 'Projeto';
      if (statusEl) statusEl.textContent = fallbackMsg;
      if (fallbackEl) fallbackEl.hidden = false;
    }

    function ensureDecoded(img) {
      if (img.complete) {
        if (!img.naturalWidth) return Promise.reject(new Error('Image failed'));
        if (typeof img.decode === 'function') {
          return img.decode().catch(function () {
            if (!img.naturalWidth) throw new Error('Image decode failed');
          });
        }
        return Promise.resolve();
      }
      return new Promise(function (resolve, reject) {
        var onLoad = function () {
          cleanup();
          if (typeof img.decode === 'function') {
            img.decode().then(resolve).catch(function () {
              if (img.naturalWidth) resolve();
              else reject(new Error('Image decode failed'));
            });
          } else {
            resolve();
          }
        };
        var onError = function () {
          cleanup();
          reject(new Error('Image load failed'));
        };
        var cleanup = function () {
          img.removeEventListener('load', onLoad);
          img.removeEventListener('error', onError);
        };
        img.addEventListener('load', onLoad);
        img.addEventListener('error', onError);
      });
    }

    function enableWhenReady() {
      if (isReady || hasFailed || decodeStarted) return;
      decodeStarted = true;

      if (beforeImg.getAttribute('loading') === 'lazy') beforeImg.setAttribute('loading', 'eager');
      if (afterImg.getAttribute('loading') === 'lazy') afterImg.setAttribute('loading', 'eager');

      Promise.all([ensureDecoded(beforeImg), ensureDecoded(afterImg)])
        .then(function () {
          if (hasFailed) return;
          isReady = true;
          stage.classList.add('is-ready');
          toggleBtn.disabled = false;
          updateUI();
        })
        .catch(function () {
          handleError();
        });
    }

    beforeImg.addEventListener('error', handleError);
    afterImg.addEventListener('error', handleError);

    if ((beforeImg.complete && !beforeImg.naturalWidth) || (afterImg.complete && !afterImg.naturalWidth)) {
      handleError();
      return;
    }

    toggleBtn.addEventListener('click', function () {
      if (!isReady || hasFailed) return;
      isRevealed = !isRevealed;
      updateUI();

      if (isRevealed && !hasRevealedOnce) {
        hasRevealedOnce = true;
        if (typeof window.trackCaseReveal === 'function') {
          window.trackCaseReveal(caseId);
        }
      }
      toggleBtn.focus();
    });

    if (beforeImg.complete && afterImg.complete && beforeImg.naturalWidth && afterImg.naturalWidth) {
      enableWhenReady();
    } else if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting) {
          obs.disconnect();
          enableWhenReady();
        }
      }, { rootMargin: '400px 0px' });
      obs.observe(root);
    } else {
      enableWhenReady();
    }
  }

  for (var i = 0; i < comparators.length; i++) {
    initComparator(comparators[i]);
  }
})();
