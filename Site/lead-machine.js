/* ============================================
   LEAD MACHINE + JEV — Copiloto de Triagem Instantânea
   Integra /api/jev-diagnostico (choice, score, noul)
   e registra o lead + veredito via /api/diagnostico
   ============================================ */

(function () {
  'use strict';

  const STORAGE_KEY = 'vocacao-lm-v4-jev';
  const JEV_API_URL = '/api/jev-diagnostico';
  const CLOUD_API_URL = '/api/diagnostico';
  const LOCAL_WEBHOOK_URL = 'http://localhost:5690/api/diagnostico-intake';

  const CENARIO_OPTIONS = [
    { key: 'sem_site', label: 'Não tenho site' },
    { key: 'site_legado', label: 'Tenho site antigo ou lento' },
    { key: 'so_instagram', label: 'Só uso Instagram / Linktree' },
    { key: 'site_ok', label: 'Já tenho site rápido e atualizado' }
  ];

  const MAPS_OPTIONS = [
    { key: 'sem_ficha', label: 'Não tenho ficha no Google Maps' },
    { key: 'ficha_abandonada', label: 'Ficha abandonada com poucas fotos' },
    { key: 'ficha_sem_site', label: 'Ficha com avaliações, mas sem site profissional' },
    { key: 'ficha_otimizada', label: 'Ficha bem otimizada e atualizada' }
  ];

  const STEPS = [
    {
      id: 'empresa_cidade',
      eyebrow: 'Copiloto Jev · Passo 01 de 04',
      title: 'Qual o nome do seu <em>negócio</em> e cidade?',
      help: 'Em menos de 1 minuto o Jev analisa seu cenário digital, mede a urgência comercial e indica o pacote exato da Vocação.',
      type: 'empresa_cidade'
    },
    {
      id: 'cenario_site',
      eyebrow: 'Cenário do Site · Passo 02 de 04',
      title: 'Como está o <em>site</em> da sua empresa hoje?',
      help: 'Escolha a situação que descreve melhor a sua vitrine atual na internet.',
      type: 'key_options',
      options: CENARIO_OPTIONS,
      labelField: 'site'
    },
    {
      id: 'status_maps',
      eyebrow: 'Google Maps · Passo 03 de 04',
      title: 'E como está sua ficha no <em>Google Maps</em>?',
      help: 'Buscas no mapa do celular decidem grande parte dos contatos locais no mesmo dia.',
      type: 'key_options',
      options: MAPS_OPTIONS,
      labelField: 'google'
    },
    {
      id: 'contato',
      eyebrow: 'Veredito Técnico · Passo 04 de 04',
      title: 'Onde enviamos o seu <em>veredito completo</em>?',
      help: 'Informe seu WhatsApp para liberar o resultado do Jev na tela e já deixar tudo pronto para os próximos passos.',
      type: 'contact'
    },
    {
      id: 'sucesso',
      type: 'success'
    }
  ];

  let answers = {};
  let stepIdx = 0;
  let dbSubmitted = false;
  let currentVerdict = null;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        answers = parsed.answers || {};
        stepIdx = Math.min(parsed.stepIdx || 0, STEPS.length - 1);
        if (stepIdx === STEPS.length - 1 && !parsed.verdict) {
          stepIdx = STEPS.length - 2;
        }
        currentVerdict = parsed.verdict || null;
      }
    }
  } catch (e) {}

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ answers, stepIdx, verdict: currentVerdict }));
    } catch (e) {}
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function clientSafetyVerdict(ans) {
    const cenario = ans.cenario_site || 'sem_site';
    const maps = ans.status_maps || 'ficha_abandonada';
    const empresa = (ans.empresa || 'Empresa').trim();

    let choice = 'vocacao_start';
    let package_name = 'Vocação Start';
    let package_price = 'R$ 850,00';
    let package_deadline = '7 dias úteis';
    let package_url = '/#investimento';
    let score = 2;
    let noul = 0.87;

    if (cenario === 'site_legado') {
      choice = 'vocacao_update';
      package_name = 'Vocação Update';
      package_price = 'R$ 980,00';
      package_deadline = '5 dias úteis';
      package_url = '/vocacao-update';
      score = maps === 'ficha_otimizada' ? 1 : 2;
      noul = maps === 'ficha_otimizada' ? 0.74 : 0.89;
    } else if (cenario === 'site_ok') {
      choice = 'presenca_maps';
      package_name = 'Presença Local no Maps';
      package_price = 'R$ 450,00';
      package_deadline = '48h a 7 dias';
      package_url = '/presenca-local';
      if (maps === 'sem_ficha' || maps === 'ficha_abandonada') {
        score = 2;
        noul = 0.82;
      } else if (maps === 'ficha_sem_site') {
        score = 1;
        noul = 0.61;
      } else {
        score = 0;
        noul = 0.28;
      }
    }

    const urgency_label = score >= 2 ? 'crítica (nível 2)' : (score === 1 ? 'moderada (nível 1)' : 'estável (nível 0)');
    const loss_pct = Math.round(noul * 100);
    const wa_text = `Olá Edu! O teste do Jev indicou que a ${empresa} tem urgência ${urgency_label} e o pacote ideal é o ${package_name}. Quero ver os próximos passos.`;

    return {
      ok: true,
      source: 'fallback-local',
      choice,
      package_name,
      package_price,
      package_deadline,
      package_url,
      package_summary: 'Pacote oficial Vocação com escopo fechado, entrega rápida e zero mensalidade.',
      upsell_tour: 'Opcional para presença física: Tour Virtual 360° GoPro Max (R$ 650,00 avulso ou R$ 950,00 no combo com Maps).',
      score,
      urgency_label,
      noul,
      loss_pct,
      findings: [
        'Análise baseada no cenário atual do seu site e na visibilidade local no Google Maps.',
        `Estimativa calibrada de ${loss_pct}% de perda em buscas locais no smartphone.`,
        `Recomendação direta: ${package_name} (${package_price} · ${package_deadline}).`
      ],
      wa_text,
      wa_url: `https://wa.me/5515981512083?text=${encodeURIComponent(wa_text)}`
    };
  }

  async function requestJevVerdict(ans) {
    const payload = {
      empresa: (ans.empresa || '').trim(),
      cidade: (ans.cidade || '').trim(),
      cenario_site: ans.cenario_site || 'sem_site',
      status_maps: ans.status_maps || 'ficha_abandonada',
      url_site: (ans.link_site || '').trim(),
      instagram: (ans.link_instagram || '').trim()
    };

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(JEV_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !data.ok) throw new Error('Invalid Jev response');
      return data;
    } catch (err) {
      return clientSafetyVerdict(ans);
    }
  }

  function submitLeadToDatabase(ans, verdict) {
    if (dbSubmitted) return;
    dbSubmitted = true;

    if (!ans.protocol_id) {
      ans.protocol_id = 'VOC-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Math.floor(1000 + Math.random() * 9000));
    }

    const diagCompat = {
      score: Math.max(0, 100 - (verdict.loss_pct || 50)),
      recTitle: `${verdict.package_name} (${verdict.package_price})`,
      recTime: verdict.package_deadline,
      recDesc: verdict.package_summary,
      recCode: String(verdict.choice || 'vocacao_start').toUpperCase(),
      findings: verdict.findings || []
    };

    const payload = {
      lead_id: ans.protocol_id,
      submitted_at: new Date().toISOString(),
      lgpd: {
        consent: Boolean(ans.lgpd_consent),
        timestamp: ans.lgpd_timestamp || new Date().toISOString(),
        law: 'Lei 13.709/2018 (LGPD)'
      },
      answers: ans,
      instant_diagnosis: diagCompat,
      jev_verdict: verdict
    };

    const statusBadge = document.getElementById('dbSyncStatus');

    const cloudPromise = fetch(CLOUD_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(r => r.ok).catch(() => false);

    const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const localPromise = isLocalHost
      ? fetch(LOCAL_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          mode: 'cors'
        }).then(r => r.ok).catch(() => false)
      : Promise.resolve(false);

    Promise.all([cloudPromise, localPromise]).then(([cloudOk, localOk]) => {
      if (cloudOk || localOk) {
        if (statusBadge) {
          statusBadge.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E5B910" stroke-width="2.5" style="vertical-align:-2px;margin-right:6px;"><polyline points="20 6 9 17 4 12"/></svg> Veredito Jev registrado com segurança · Protocolo ' + escapeHtml(ans.protocol_id);
        }
      } else if (statusBadge) {
        statusBadge.innerHTML = `<span style="color:#CBD5E1;">Diagnóstico pronto na tela · Protocolo ${escapeHtml(ans.protocol_id)} · Envie no botão amarelo abaixo</span>`;
      }
    });
  }

  const qArea = document.getElementById('questionArea');
  const progressBar = document.getElementById('progressBar');
  const stepCounter = document.getElementById('stepCounter');
  const prevBtn = document.getElementById('prevBtn');
  const nextBtn = document.getElementById('nextBtn');

  function pad(n) { return String(n).padStart(2, '0'); }

  function renderVerdict(verdict) {
    currentVerdict = verdict;
    answers.recommended_offer = `${verdict.package_name} (${verdict.package_price})`;
    answers.preliminary_score = verdict.score;
    if (!answers.protocol_id) {
      answers.protocol_id = 'VOC-' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(Math.floor(1000 + Math.random() * 9000));
    }
    persist();

    if (typeof window.trackDiagnosticConversion === 'function') {
      window.trackDiagnosticConversion(answers);
    }

    const lvlClass = verdict.score >= 2 ? 'lvl-2' : (verdict.score === 1 ? 'lvl-1' : 'lvl-0');
    const urgencyTitle = verdict.score >= 2
      ? 'Nível 2 · Urgência Crítica'
      : (verdict.score === 1 ? 'Nível 1 · Urgência Moderada' : 'Nível 0 · Base Estável');

    qArea.innerHTML = `
      <div class="lm-success">
        <div class="lm-eye" id="dbSyncStatus" style="color:#E5B910;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#E5B910" stroke-width="2.5" style="vertical-align:-2px;margin-right:6px;"><polyline points="20 6 9 17 4 12"/></svg>
          Veredito Técnico Jev · Protocolo ${escapeHtml(answers.protocol_id)}
        </div>
        <h2>Pronto, <em>${escapeHtml((answers.name || '').split(' ')[0] || 'tudo analisado')}</em>!</h2>
        <p style="font-size:clamp(16px, 2vw, 19px); color:var(--ink); max-width:620px; margin:12px auto 24px; line-height:1.55;">
          O Copiloto <b>Jev</b> cruzou o cenário da <b>${escapeHtml(answers.empresa || 'sua empresa')}</b>${answers.cidade ? ` (${escapeHtml(answers.cidade)})` : ''} e identificou a prioridade abaixo:
        </p>

        <div class="rx-card">
          <div class="rx-header">
            <div>
              <span style="font-family:var(--mono);font-size:11px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.1em;display:block;">Card de Veredito Técnico · ${escapeHtml(verdict.source)}</span>
              <strong style="font-family:var(--display);font-size:24px;color:#FFF;">${escapeHtml(answers.empresa || 'Empresa Auditada')}</strong>
            </div>
            <div class="rx-score-pill">
              <span>${escapeHtml(urgencyTitle)}</span>
            </div>
          </div>

          <div class="jev-metrics-grid">
            <div class="jev-metric-box">
              <span class="jev-metric-label">Grau de Urgência (0 a 2)</span>
              <div class="jev-metric-value">${escapeHtml(urgencyTitle)}</div>
              <div class="jev-urgency-track"><div class="jev-urgency-fill ${lvlClass}"></div></div>
            </div>
            <div class="jev-metric-box">
              <span class="jev-metric-label">Perda Estimada de Mercado Local</span>
              <div class="jev-metric-value" style="color:#E5B910;">${escapeHtml(verdict.loss_pct)}%</div>
              <div style="font-size:12.5px;color:#CBD5E1;margin-top:6px;">
                ${escapeHtml(verdict.loss_pct)}% de probabilidade de estar perdendo buscas locais no smartphone
              </div>
            </div>
          </div>

          <ul class="rx-findings">
            ${(verdict.findings || []).map(f => `<li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E5B910" stroke-width="2" style="flex-shrink:0;margin-top:2px;"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg><div>${escapeHtml(f)}</div></li>`).join('')}
          </ul>

          <div class="rx-rec-box">
            <span class="tag">Pacote Ideal Recomendado · Entrega em ${escapeHtml(verdict.package_deadline)}</span>
            <h5 style="font-family:var(--display);font-size:24px;">${escapeHtml(verdict.package_name)} — <span style="color:#E5B910;">${escapeHtml(verdict.package_price)}</span></h5>
            <p style="margin-bottom:10px;">${escapeHtml(verdict.package_summary)}</p>
            <p style="font-size:12px;color:#94A3B8;">${escapeHtml(verdict.upsell_tour || '')}</p>
          </div>
        </div>

        <div class="btn-row" style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:24px;">
          <a href="${escapeHtml(verdict.wa_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary magnet" style="background:#E5B910;color:#061B28;font-weight:700;">
            Ver Próximos Passos no WhatsApp
            <svg class="btn-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"></path></svg>
          </a>
          <a href="${escapeHtml(verdict.package_url)}" class="btn btn-ghost magnet">Detalhes do Pacote Recomendado</a>
        </div>

        <div class="lm-summary" style="margin-top:28px;">
          <h4>Resumo da Triagem (LGPD)</h4>
          ${renderSummaryRows()}
        </div>

        <p style="margin-top:20px; font-family: var(--mono); font-size: 11px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-3);">
          <a href="#" id="resetForm" style="text-decoration:underline">Avaliar outra empresa</a>
        </p>
      </div>
    `;

    submitLeadToDatabase(answers, verdict);

    const reset = document.getElementById('resetForm');
    if (reset) {
      reset.addEventListener('click', (e) => {
        e.preventDefault();
        answers = {};
        stepIdx = 0;
        dbSubmitted = false;
        currentVerdict = null;
        persist();
        render();
      });
    }
  }

  function render() {
    const step = STEPS[stepIdx];
    const total = STEPS.length - 1;
    const isSuccess = step.type === 'success';

    const pct = isSuccess ? 100 : ((stepIdx + 1) / total) * 100;
    progressBar.style.width = pct + '%';
    stepCounter.textContent = isSuccess
      ? 'Veredito Técnico Jev'
      : `Passo ${pad(stepIdx + 1)} de ${pad(total)}`;

    prevBtn.style.visibility = (stepIdx === 0 || isSuccess) ? 'hidden' : 'visible';

    if (isSuccess) {
      nextBtn.style.display = 'none';
    } else if (stepIdx === STEPS.length - 2) {
      nextBtn.innerHTML = 'Rodar Diagnóstico com Jev <svg class="btn-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"></path></svg>';
      nextBtn.style.display = '';
    } else {
      nextBtn.innerHTML = 'Continuar <svg class="btn-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"></path></svg>';
      nextBtn.style.display = '';
    }

    qArea.classList.remove('step-anim');
    void qArea.offsetWidth;
    qArea.classList.add('step-anim');

    if (step.type === 'success') {
      if (currentVerdict) {
        renderVerdict(currentVerdict);
        return;
      }
      qArea.innerHTML = `
        <div class="jev-loading-box">
          <div class="jev-spinner"></div>
          <div style="font-family:var(--mono);font-size:11.5px;color:#E5B910;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:8px;">TypeSafe System One · Jev</div>
          <h3 style="font-family:var(--display);font-size:28px;color:#fff;margin:0 0 8px;">Processando presença digital da ${escapeHtml(answers.empresa || 'sua empresa')}...</h3>
          <p style="font-size:14.5px;color:#CBD5E1;margin:0;">Calculando nível de urgência e probabilidade de perda em buscas locais.</p>
        </div>
      `;
      requestJevVerdict(answers).then((verdict) => {
        renderVerdict(verdict);
      });
      return;
    }

    if (step.type === 'empresa_cidade') {
      qArea.innerHTML = `
        <div class="lm-eye">${step.eyebrow}</div>
        <h2>${step.title}</h2>
        <p class="help">${step.help}</p>
        <div class="lm-options" style="gap:14px;">
          <input type="text" class="lm-input" id="empresaInput" placeholder="Nome da empresa (ex.: Clínica Piacitelli)" value="${escapeHtml(answers.empresa || '')}" autocomplete="organization" />
          <input type="text" class="lm-input" id="cidadeInput" placeholder="Bairro e Cidade (ex.: Campolim, Sorocaba/SP)" value="${escapeHtml(answers.cidade || '')}" />
        </div>
      `;
      const empEl = document.getElementById('empresaInput');
      const cidEl = document.getElementById('cidadeInput');
      empEl.focus();
      empEl.addEventListener('input', () => { answers.empresa = empEl.value; persist(); });
      cidEl.addEventListener('input', () => { answers.cidade = cidEl.value; persist(); });
      [empEl, cidEl].forEach(el => {
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
      });
      return;
    }

    if (step.type === 'key_options') {
      const value = answers[step.id];
      qArea.innerHTML = `
        <div class="lm-eye">${step.eyebrow}</div>
        <h2>${step.title}</h2>
        <p class="help">${step.help}</p>
        <div class="lm-options">
          ${step.options.map((opt) => `
            <button class="lm-option ${value === opt.key ? 'selected' : ''}" data-key="${escapeHtml(opt.key)}" data-label="${escapeHtml(opt.label)}" type="button">
              <span>${escapeHtml(opt.label)}</span>
              <span class="badge">${value === opt.key ? '✓' : ''}</span>
            </button>
          `).join('')}
        </div>
      `;
      qArea.querySelectorAll('.lm-option').forEach(btn => {
        btn.addEventListener('click', () => {
          answers[step.id] = btn.dataset.key;
          if (step.labelField) {
            answers[step.labelField] = btn.dataset.label;
          }
          persist();
          setTimeout(() => {
            stepIdx = Math.min(stepIdx + 1, STEPS.length - 1);
            persist();
            render();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }, 200);
        });
      });
      return;
    }

    if (step.type === 'contact') {
      const checked = answers.lgpd_consent === true;
      qArea.innerHTML = `
        <div class="lm-eye">${step.eyebrow}</div>
        <h2>${step.title}</h2>
        <p class="help">${step.help}</p>
        <div class="lm-options" style="gap:14px;">
          <input type="text" class="lm-input" id="contactName" placeholder="Seu nome" value="${escapeHtml(answers.name || '')}" autocomplete="name" />
          <input type="tel" class="lm-input" id="contactPhone" placeholder="WhatsApp com DDD (ex.: 15 99999-9999)" value="${escapeHtml(answers.phone || '')}" autocomplete="tel" />
          <input type="text" class="lm-input" id="linkSite" placeholder="Site atual ou @ do Instagram (opcional)" value="${escapeHtml(answers.link_site || '')}" />
          <label class="lgpd-consent-box" for="lgpdConsent">
            <input type="checkbox" id="lgpdConsent" ${checked ? 'checked' : ''} />
            <span><b>Permissão LGPD (Lei nº 13.709/2018):</b> Autorizo o processamento destes dados pela Vocação Comunicação &amp; Marketing exclusivamente para gerar o diagnóstico e continuar o atendimento pelo WhatsApp. Zero spam.</span>
          </label>
        </div>
      `;
      const name = document.getElementById('contactName');
      const phone = document.getElementById('contactPhone');
      const linkSite = document.getElementById('linkSite');
      const lgpd = document.getElementById('lgpdConsent');
      name.focus();
      [['name', name], ['phone', phone], ['link_site', linkSite]].forEach(([k, el]) => {
        el.addEventListener('input', () => { answers[k] = el.value; persist(); });
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
      });
      lgpd.addEventListener('change', () => {
        answers.lgpd_consent = lgpd.checked;
        answers.lgpd_timestamp = new Date().toISOString();
        persist();
      });
    }
  }

  function renderSummaryRows() {
    const map = {
      protocol_id: 'Protocolo',
      empresa: 'Empresa',
      cidade: 'Bairro / Cidade',
      site: 'Cenário do site',
      google: 'Google Maps',
      link_site: 'Site / Instagram informado',
      name: 'Responsável',
      phone: 'WhatsApp'
    };
    const rows = Object.keys(map)
      .filter(k => answers[k])
      .map(k => `<div class="row"><span>${map[k]}</span><b>${escapeHtml(answers[k])}</b></div>`);
    rows.push(`<div class="row"><span>Termo LGPD</span><b>Aceito em ${new Date(answers.lgpd_timestamp || Date.now()).toLocaleString('pt-BR')}</b></div>`);
    return rows.join('');
  }

  function validate() {
    const step = STEPS[stepIdx];
    if (step.type === 'success') return true;
    if (step.type === 'empresa_cidade') {
      if (!(answers.empresa || '').trim()) {
        flash('Digite o nome da sua empresa para continuar.');
        return false;
      }
      if (!(answers.cidade || '').trim()) {
        flash('Informe o bairro ou cidade do seu negócio.');
        return false;
      }
      return true;
    }
    if (step.type === 'key_options') {
      if (!answers[step.id]) {
        flash('Selecione uma opção para avançar.');
        return false;
      }
      return true;
    }
    if (step.type === 'contact') {
      const name = (answers.name || '').trim();
      const phone = (answers.phone || '').trim();
      if (!name) { flash('Informe seu nome para continuarmos.'); return false; }
      if (!phone || phone.replace(/\D/g, '').length < 10) {
        flash('Informe um WhatsApp válido com DDD.');
        return false;
      }
      if (!answers.lgpd_consent) {
        flash('Marque a autorização LGPD para rodar o diagnóstico.');
        return false;
      }
      answers.lgpd_timestamp = new Date().toISOString();
      return true;
    }
    return true;
  }

  function flash(msg) {
    const existing = document.querySelector('.lm-flash');
    if (existing) existing.remove();
    const el = document.createElement('div');
    el.className = 'lm-flash';
    el.textContent = msg;
    el.style.cssText = `
      position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%);
      background: #E5B910; color: #04121B; font-weight: 700;
      padding: 14px 22px; border-radius: 999px;
      font-size: 14px; z-index: 100;
      box-shadow: 0 10px 30px rgba(0,0,0,0.35);
      animation: fadeUp .3s var(--ease);
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function next() {
    if (!validate()) return;
    if (stepIdx === STEPS.length - 2) {
      currentVerdict = null;
      dbSubmitted = false;
    }
    stepIdx = Math.min(stepIdx + 1, STEPS.length - 1);
    persist();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function prev() {
    stepIdx = Math.max(stepIdx - 1, 0);
    persist();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);

  const styleEl = document.createElement('style');
  styleEl.textContent = `@keyframes fadeUp { from { opacity: 0; transform: translateX(-50%) translateY(10px); } to { opacity: 1; transform: translateX(-50%) translateY(0); } }`;
  document.head.appendChild(styleEl);

  render();
})();
