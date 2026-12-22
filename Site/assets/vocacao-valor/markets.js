(() => {
  'use strict';
  const field = document.querySelector('#enSiteUrlInput');
  const send = document.querySelector('#send-review');
  const emailSend = document.querySelector('#send-review-email');
  if (field && send) {
    const original = new URL(send.href);
    const message = original.searchParams.get('text') || '';
    // Keep the visitor's input out of DOM attributes and analytics until navigation.
    send.addEventListener('click', (event) => {
      const link = field.value.trim();
      if (!link) return;
      event.preventDefault();
      const destination = new URL(original);
      destination.searchParams.set('text', message + '\n' + link);
      window.open(destination.href, '_blank', 'noopener,noreferrer');
    });
    field.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        send.click();
      }
    });
  }
  if (field && emailSend) {
    const originalHref = emailSend.getAttribute('href') || '';
    const [baseAddr, rawQuery = ''] = originalHref.split('?');
    const baseParams = new URLSearchParams(rawQuery);
    const baseSubject = baseParams.get('subject') || '';
    const baseBody = baseParams.get('body') || '';
    emailSend.addEventListener('click', (event) => {
      const link = field.value.trim();
      if (!link) return;
      event.preventDefault();
      const bodyText = (baseBody ? baseBody + '\n\n' : '') + 'Website / Instagram: ' + link;
      const query = [];
      if (baseSubject) query.push('subject=' + encodeURIComponent(baseSubject));
      query.push('body=' + encodeURIComponent(bodyText));
      window.location.href = baseAddr + '?' + query.join('&');
    });
  }
  const privacy = document.querySelector('[data-cookie-settings]');
  if (window.VocacaoConsent?.showBanner && privacy) {
    privacy.hidden = false;
    privacy.addEventListener('click', () => window.VocacaoConsent.showBanner());
  }
})();
