/**
 * Vercel Serverless Function — /api/diagnostico
 * Recebe os dados do formulário diagnostico 24/7 na nuvem,
 * registra o pacote estruturado [VOCACAO-DB-INTAKE] em contato@vocacao.digital (Zoho SMTP TLS)
 * para sincronização automática com o banco local (Twenty CRM Postgres + SQLite + DeepSeek).
 */

const tls = require('tls');

const ZOHO_HOST = 'smtp.zoho.com';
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

function sendSmtpPacket(subject, htmlBody, jsonPayload, zohoPass) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(ZOHO_PORT, ZOHO_HOST, {
      rejectUnauthorized: true,
      servername: ZOHO_HOST
    });
    let step = 0;
    const b64User = Buffer.from(ZOHO_USER).toString('base64');
    const b64Pass = Buffer.from(zohoPass).toString('base64');
    const b64Json = Buffer.from(JSON.stringify(jsonPayload), 'utf-8').toString('base64');
    const safeLeadId = sanitizeHeader(jsonPayload.lead_id || 'UNKNOWN');
    const safeSubject = sanitizeHeader(subject);

    const commands = [
      `EHLO vocacao.digital\r\n`,
      `AUTH LOGIN\r\n`,
      `${b64User}\r\n`,
      `${b64Pass}\r\n`,
      `MAIL FROM:<${ZOHO_USER}>\r\n`,
      `RCPT TO:<${ZOHO_USER}>\r\n`,
      `DATA\r\n`,
      [
        `From: "Vocacao Database Intake" <${ZOHO_USER}>`,
        `To: <${ZOHO_USER}>`,
        `Subject: =?UTF-8?B?${Buffer.from(safeSubject).toString('base64')}?=`,
        `MIME-Version: 1.0`,
        `Content-Type: text/html; charset=UTF-8`,
        `X-Vocacao-Lead-Id: ${safeLeadId}`,
        ``,
        htmlBody,
        `<hr/><pre id="vocacao-db-payload" style="display:none;">VOCACAO_PAYLOAD_B64:${b64Json}:END_PAYLOAD</pre>`,
        `.\r\n`
      ].join('\r\n'),
      `QUIT\r\n`
    ];

    socket.setTimeout(12000, () => {
      socket.destroy();
      reject(new Error('SMTP timeout'));
    });

    socket.on('data', (data) => {
      const resp = data.toString();
      if (resp.startsWith('4') || resp.startsWith('5')) {
        socket.destroy();
        return reject(new Error('SMTP Error'));
      }
      if (step < commands.length) {
        socket.write(commands[step]);
        step++;
      } else {
        socket.end();
        resolve(true);
      }
    });

    socket.on('error', (err) => reject(err));
  });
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
    return res.status(200).json({ status: 'queued_fallback' });
  }
};
