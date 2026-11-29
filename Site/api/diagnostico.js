/**
 * Vercel Serverless Function — /api/diagnostico
 * Recebe os dados do formulário /diagnostico 24/7 na nuvem,
 * registra o pacote estruturado [VOCACAO-DB-INTAKE] em contato@vocacao.digital (Zoho SMTP TLS)
 * para sincronização automática com o banco local (Twenty CRM Postgres + SQLite + DeepSeek).
 */

const tls = require('tls');

const ZOHO_PORT = 465;
const ZOHO_USER = process.env.ZOHO_USER || 'contato@vocacao.digital';
const ALLOWED_ORIGINS = new Set([
  'https://vocacao.digital',
  'https://www.vocacao.digital'
]);

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHeader(val) {
  return String(val ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function sendSmtpToHost(host, subject, htmlBody, jsonPayload, zohoPass) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(ZOHO_PORT, host, {
      rejectUnauthorized: true,
      servername: host
    });

    let settled = false;
    let step = 0;
    let buffer = '';

    const b64User = Buffer.from(ZOHO_USER, 'utf-8').toString('base64');
    const b64Pass = Buffer.from(zohoPass, 'utf-8').toString('base64');
    const b64Json = Buffer.from(JSON.stringify(jsonPayload), 'utf-8').toString('base64');
    const safeLeadId = sanitizeHeader(jsonPayload.lead_id || 'UNKNOWN');
    const safeSubject = sanitizeHeader(subject);

    const rawBody = [
      `From: "Vocacao Database Intake" <${ZOHO_USER}>`,
      `To: <${ZOHO_USER}>`,
      `Subject: =?UTF-8?B?${Buffer.from(safeSubject, 'utf-8').toString('base64')}?=`,
      `MIME-Version: 1.0`,
      `Content-Type: text/html; charset=UTF-8`,
      `X-Vocacao-Lead-Id: ${safeLeadId}`,
      ``,
      htmlBody,
      `<hr/><pre id="vocacao-db-payload" style="display:none;">VOCACAO_PAYLOAD_B64:${b64Json}:END_PAYLOAD</pre>`
    ].join('\r\n');

    // Dot-stuffing conforme RFC 5321
    const stuffedData = rawBody.replace(/^\./gm, '..') + '\r\n.\r\n';

    const commands = [
      `EHLO vocacao.digital\r\n`,
      `AUTH LOGIN\r\n`,
      `${b64User}\r\n`,
      `${b64Pass}\r\n`,
      `MAIL FROM:<${ZOHO_USER}>\r\n`,
      `RCPT TO:<${ZOHO_USER}>\r\n`,
      `DATA\r\n`,
      stuffedData,
      `QUIT\r\n`
    ];

    function fail(err) {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(err);
    }

    socket.setTimeout(12000, () => {
      fail(new Error(`SMTP timeout (${host})`));
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop(); // preserva linha incompleta

      for (const line of lines) {
        if (!line) continue;
        // Resposta intermediária multiline (ex: "250-SIZE ...") -> aguarda linha final "250 "
        if (/^\d{3}-/.test(line)) continue;
        if (!/^\d{3}(?: |$)/.test(line)) continue;

        if (line.startsWith('4') || line.startsWith('5')) {
          return fail(new Error(`SMTP ${host} -> ${line}`));
        }

        if (step < commands.length) {
          socket.write(commands[step]);
          step++;
        } else if (!settled) {
          settled = true;
          socket.end();
          resolve(true);
        }
      }
    });

    socket.on('error', (err) => fail(err));
  });
}

async function sendSmtpPacket(subject, htmlBody, jsonPayload, zohoPass) {
  const hosts = Array.from(new Set([
    (process.env.ZOHO_HOST || '').trim(),
    'smtppro.zoho.com',
    'smtp.zoho.com'
  ].filter(Boolean)));

  let lastErr = null;
  for (const host of hosts) {
    try {
      await sendSmtpToHost(host, subject, htmlBody, jsonPayload, zohoPass);
      return true;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('SMTP delivery failed');
}

module.exports = async (req, res) => {
  const origin = req.headers && req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'error', message: 'Method not allowed' });
  }

  const zohoPass = (process.env.ZOHO_PASSWORD || '').trim();
  if (!zohoPass) {
    console.error('[api/diagnostico] Missing ZOHO_PASSWORD env var');
    return res.status(503).json({ status: 'error', message: 'Service temporarily unavailable' });
  }

  try {
    const payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const ans = payload.answers || {};
    const diag = payload.instant_diagnosis || {};
    const empresa = ans.empresa || 'Empresa Sem Nome';
    const leadId = payload.lead_id || ('VOC-' + Date.now());
    const submittedAt = payload.submitted_at || new Date().toISOString();

    const subject = sanitizeHeader(`[VOCACAO-DB-INTAKE] ${empresa} (${ans.phone || 'Sem WhatsApp'}) — ${leadId}`);
    const htmlBody = `
      <div style="font-family:sans-serif;max-width:640px;color:#0f172a;">
        <h2 style="color:#061B28;margin-bottom:4px;">Novo Diagnóstico Solicitado no Site</h2>
        <p style="margin-top:0;color:#475569;">Protocolo: <b>${escapeHtml(leadId)}</b> · Recebido em ${escapeHtml(submittedAt)}</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;">
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Empresa</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;"><b>${escapeHtml(empresa)}</b></td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Responsável</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;"><b>${escapeHtml(ans.name || '-')}</b></td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">WhatsApp</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;"><b>${escapeHtml(ans.phone || '-')}</b></td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">E-mail</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(ans.email || '-')}</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Setor / Tempo</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(ans.segmento || '-')} (${escapeHtml(ans.tempo || '-')})</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Site Atual</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(ans.site || '-')} (${escapeHtml(ans.link_site || 'não informado')})</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Google Maps</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(ans.google || '-')} (${escapeHtml(ans.link_google || 'não informado')})</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Instagram</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">${escapeHtml(ans.link_instagram || '-')} (${escapeHtml(ans.redes || '-')})</td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Gargalo Principal</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;"><b>${escapeHtml(ans.gargalo || '-')}</b></td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Oferta Recomendada</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;"><b>${escapeHtml(diag.recTitle || '-')} (Score: ${escapeHtml(diag.score ?? '-')}/100)</b></td></tr>
          <tr><td style="padding:8px;border-bottom:1px solid #e2e8f0;color:#64748b;">Consentimento LGPD</td><td style="padding:8px;border-bottom:1px solid #e2e8f0;">Confirmado em ${escapeHtml(payload.lgpd && payload.lgpd.timestamp ? payload.lgpd.timestamp : '-')}</td></tr>
        </table>
      </div>
    `;

    await sendSmtpPacket(subject, htmlBody, payload, zohoPass);
    return res.status(200).json({ status: 'ok', lead_id: leadId });
  } catch (err) {
    console.error('[api/diagnostico] SMTP error:', err && err.message ? err.message : err);
    return res.status(502).json({ status: 'error', message: 'Delivery failed' });
  }
};
