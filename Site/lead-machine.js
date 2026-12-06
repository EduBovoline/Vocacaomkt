/* ============================================
   LEAD MACHINE — Diagnóstico Gratuito Vocação
   Recomendações coerentes com as respostas do questionário,
   sem probabilidades inventadas e sem vazamento de PII no analytics.
   ============================================ */

(function () {
  'use strict';

  const STORAGE_KEY = 'vocacao-lm-v6';
  const JEV_API_URL = '/api/jev-diagnostico';
  const CLOUD_API_URL = '/api/diagnostico';
  const LOCAL_WEBHOOK_URL = 'http://localhost:5690/api/diagnostico-intake';
  const MAPS_DEADLINE_OFICIAL = 'Confirmamos o prazo após avaliar sua ficha. Se for necessária, a verificação tem prazo próprio do Google.';
  const PAYMENT_TERMS_OFICIAL = 'Pix (50% entrada + 50% após validação no ar) ou Cartão parcelado na InfinitePay.';

  const CENARIO_OPTIONS = [
    { key: 'sem_site', label: 'Não tenho site' },
    { key: 'site_legado', label: 'Meu site é antigo ou não representa mais a empresa' },
    { key: 'so_instagram', label: 'Só uso Instagram / Linktree' },
    { key: 'site_ok', label: 'Já tenho site atualizado e funcional' }
  ];

  const MAPS_OPTIONS = [
    { key: 'sem_ficha', label: 'Não tenho ficha no Google Maps' },
    { key: 'ficha_abandonada', label: 'Ficha desatualizada ou com poucas fotos' },
    { key: 'ficha_sem_site', label: 'Ficha ativa no Google, mas com fotos ou informações incompletas' },
    { key: 'ficha_otimizada', label: 'Ficha organizada e atualizada' }
  ];

  const STEPS = [
    {
      id: 'empresa_cidade',
      eyebrow: 'Diagnóstico Gratuito · Passo 01 de 04',
      title: 'Descubra o que vale <em>melhorar primeiro</em> no seu site ou no Google Maps.',
      help: 'Informe o nome da sua empresa e cidade para receber recomendações conforme as suas respostas.',
      type: 'empresa_cidade'
    },
    {
      id: 'cenario_site',
      eyebrow: 'Cenário do Site · Passo 02 de 04',
      title: 'Como está o <em>site</em> da sua empresa hoje?',
      help: 'Escolha a situação que descreve melhor a sua presença atual.',
      type: 'key_options',
      options: CENARIO_OPTIONS,
      labelField: 'site'
    },
    {
      id: 'status_maps',
      eyebrow: 'Google Maps · Passo 03 de 04',
      title: 'E como está sua ficha no <em>Google Maps</em>?',
      help: 'Essas respostas definem se o foco principal deve ser site, ficha do Google ou nenhum pacote agora.',
      type: 'key_options',
      options: MAPS_OPTIONS,
      labelField: 'google'
    },
    {
      id: 'contato',
      eyebrow: 'Resultado do Diagnóstico · Passo 04 de 04',
      title: 'Onde enviamos o seu <em>resumo</em>?',
      help: 'Informe seu nome e WhatsApp para liberar a recomendação na tela e deixar o contato pronto caso queira conversar.',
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
  let diagnosticStartedSent = false;
  let diagnosticCompletedSent = false;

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
        diagnosticStartedSent = Boolean(parsed.diagnosticStartedSent);
        diagnosticCompletedSent = Boolean(parsed.diagnosticCompletedSent);
      }
    }
  } catch (e) {}

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        answers,
        stepIdx,
        verdict: currentVerdict,
        diagnosticStartedSent,
        diagnosticCompletedSent
      }));
    } catch (e) {}
  }

  function fireDiagnosticStartOnce() {
    if (diagnosticStartedSent) return;
    diagnosticStartedSent = true;
    persist();
    if (typeof window.trackDiagnosticStart === 'function') {
      window.trackDiagnosticStart();
    }
    if (typeof window.trackMetaDiagnosticStart === 'function') {
      window.trackMetaDiagnosticStart();
    }
  }

  function fireDiagnosticCompleteOnce(choice) {
    if (diagnosticCompletedSent) return;
    diagnosticCompletedSent = true;
    persist();
    if (typeof window.trackDiagnosticComplete === 'function') {
      window.trackDiagnosticComplete(choice);
    }
    if (typeof window.trackMetaDiagnosticComplete === 'function') {
      window.trackMetaDiagnosticComplete(choice);
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isMapsWeak(maps) {
    return maps === 'sem_ficha' || maps === 'ficha_abandonada' || maps === 'ficha_sem_site';
  }

  function clientSafetyVerdict(ans) {
    const cenario = ans.cenario_site || 'sem_site';
    const maps = ans.status_maps || 'ficha_abandonada';
    const cidade = (ans.cidade || '').trim();
    const cityText = cidade ? ` em ${cidade}` : '';
    const mapsWeak = isMapsWeak(maps);

    let choice = 'vocacao_start';
    let package_name = 'Vocação Start';
    let package_price = 'R$ 850,00';
    let package_deadline = '7 dias úteis';
    let package_payment = PAYMENT_TERMS_OFICIAL;
    let package_url = '/#investimento';
    let package_summary = 'Organização do perfil no Google Maps (acesso, categorias, fotos e informações) + Vitrine Digital One-Page em subdomínio cliente.vocacao.digital ou domínio próprio + botão direto WhatsApp.';
    let priority_label = mapsWeak ? 'Prioridade alta' : 'Prioridade média';
    let focus_title = mapsWeak ? 'Site novo + Google Maps' : 'Vitrine própria + integração ao Maps';
    let reason = mapsWeak
      ? 'Pelas suas respostas, ainda falta tanto uma página própria quanto a organização do perfil no Google. O Vocação Start resolve os dois pontos juntos em uma única entrega.'
      : 'Seu perfil no Google já está encaminhado, mas falta uma página própria para apresentar seus serviços com clareza e levar o visitante direto ao WhatsApp.';
    let complement = 'Complemento opcional: Tour Virtual 360° (R$ 650,00 avulso) se você tiver espaço físico em Sorocaba e região e quiser mostrá-lo por dentro.';
    let score = mapsWeak ? 2 : 1;
    let findings = [
      'Sem página própria, quem pesquisa sua empresa encontra menos detalhes sobre seus serviços e formas de contato.',
      mapsWeak
        ? `Incluímos a revisão completa da ficha no Google Maps${cityText} (acesso, categorias, fotos e informações) junto com a vitrine.`
        : `Conectamos a nova vitrine diretamente ao perfil já organizado no Google Maps${cityText} e ao seu WhatsApp.`,
      'Entrega principal recomendada: Vocação Start (R$ 850,00 · 7 dias úteis).'
    ];

    if (cenario === 'site_legado') {
      choice = 'vocacao_update';
      package_name = 'Vocação Update';
      package_price = 'R$ 980,00';
      package_deadline = '5 dias úteis';
      package_url = '/vocacao-update';
      package_summary = 'Reforma completa de site existente: resgate do conteúdo útil mantendo domínio e e-mails, novo visual pensado para o celular e caminho direto para contato no WhatsApp.';
      priority_label = mapsWeak ? 'Prioridade alta' : 'Prioridade média';
      focus_title = mapsWeak ? 'Reforma do site + revisão do Maps' : 'Reforma do site atual';
      reason = mapsWeak
        ? 'Como você já tem site, mas ele está desatualizado e a ficha do Google Maps também precisa de cuidado, o primeiro passo é reformar o site para representar bem a empresa e complementar com a organização do Maps.'
        : 'Sua ficha no Google Maps já está organizada, então o melhor primeiro passo é reformar o site atual para valorizar sua marca e facilitar o contato no celular.';
      complement = mapsWeak
        ? `Complemento sugerido: Presença Local no Maps (R$ 450,00) para revisar acesso, categorias, fotos e informações da ficha. ${MAPS_DEADLINE_OFICIAL}`
        : null;
      score = mapsWeak ? 2 : 1;
      findings = [
        'Resgatamos o conteúdo útil do site atual mantendo domínio e e-mails que você já utiliza.',
        mapsWeak
          ? `A ficha no Google Maps${cityText} também merece revisão de acesso, categorias, fotos e informações.`
          : `Sua base no Google Maps${cityText} já está organizada, permitindo focar direto na reforma do site.`,
        'Entrega principal recomendada: Vocação Update (R$ 980,00 · 5 dias úteis).'
      ];
    } else if (cenario === 'site_ok') {
      if (!mapsWeak) {
        choice = 'base_em_ordem';
        package_name = 'Base digital organizada';
        package_price = 'Sem pacote obrigatório';
        package_deadline = 'Não é preciso contratar agora';
        package_payment = 'Atendimento opcional apenas se quiser um complemento pontual.';
        package_url = '/#antes-e-depois';
        package_summary = 'Pelas suas respostas, seu site e seu perfil no Google Maps já estão organizados. Não indicamos contratar um pacote completo neste momento.';
        priority_label = 'Base em ordem';
        focus_title = 'Manutenção / Revisão opcional';
        reason = 'Pelas suas respostas, tanto o site quanto o perfil no Google Maps já estão organizados. Não faz sentido forçar a contratação de um pacote completo agora.';
        complement = 'Opcional: se você atende em espaço físico em Sorocaba e região e quiser mostrá-lo por dentro, o Tour Virtual 360° (R$ 650,00 avulso) é um complemento possível.';
        score = 0;
        findings = [
          'Seu site já cumpre o papel de apresentar a empresa e facilitar o contato.',
          `Sua ficha no Google Maps${cityText} já conta com informações e fotos organizadas.`,
          'Recomendação: mantenha fotos e horários atualizados e avalie um Tour 360° apenas se fizer sentido para o seu espaço.'
        ];
      } else {
        choice = 'presenca_maps';
        package_name = 'Presença Local no Maps';
        package_price = 'R$ 450,00';
        package_deadline = MAPS_DEADLINE_OFICIAL;
        package_url = '/presenca-local';
        package_summary = 'Revisão de acesso e propriedade da ficha, ajuste de categorias, fotos tratadas, atualização de informações e QR Code e link para clientes deixarem uma avaliação honesta.';
        priority_label = maps === 'ficha_sem_site' ? 'Prioridade média' : 'Prioridade alta';
        focus_title = 'Organização do Google Maps';
        reason = 'Seu site atual já atende bem, então o que vale melhorar primeiro é revisar acesso, categorias, fotos, informações da ficha no Google Maps e link de contato.';
        complement = 'Complemento opcional: Combo Presença Local no Maps + Tour Virtual 360° (R$ 950,00) para empresas com espaço físico em Sorocaba e região.';
        score = maps === 'ficha_sem_site' ? 1 : 2;
        findings = [
          'Como seu site já está em ordem, você não precisa pagar por uma reforma completa de site agora.',
          `Organizamos acesso e propriedade, categorias, fotos e dados da ficha${cityText}, além de QR Code e link para avaliações honestas.`,
          `Prazo: ${MAPS_DEADLINE_OFICIAL}`
        ];
      }
    }

    const wa_text = choice === 'base_em_ordem'
      ? 'Olá! Fiz o diagnóstico no site da Vocação. Meu site e Maps estão em ordem, mas gostaria de tirar uma dúvida.'
      : `Olá! Fiz o diagnóstico no site da Vocação e o pacote indicado foi o ${package_name} (${package_price}). Quero conversar.`;

    return {
      ok: true,
      source: 'regras-vocacao',
      choice,
      package_name,
      package_price,
      package_deadline,
      package_payment,
      package_url,
      package_summary,
      priority_label,
      focus_title,
      reason,
      complement,
      score,
      findings,
      wa_text,
      wa_url: `https://wa.me/5515981512083?text=${encodeURIComponent(wa_text)}`
    };
  }

  async function requestVerdict(ans) {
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
      if (!data || !data.ok || !data.choice) throw new Error('Invalid diagnostic response');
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
      score: verdict.score === 0 ? 100 : (verdict.score === 1 ? 65 : 35),
      recTitle: `${verdict.package_name} (${verdict.package_price})`,
      recTime: verdict.package_deadline,
      recDesc: verdict.reason || verdict.package_summary,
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
          statusBadge.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" style="vertical-align:-2px;margin-right:6px;"><polyline points="20 6 9 17 4 12"/></svg> Diagnóstico registrado com segurança · Protocolo ' + escapeHtml(ans.protocol_id);
        }
      } else if (statusBadge) {
        statusBadge.innerHTML = `<span style="color:#CBD5E1;">Recomendação pronta na tela · Protocolo ${escapeHtml(ans.protocol_id)}</span>`;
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

    // Dispara apenas o evento de conclusão sem nenhum dado pessoal ou de formulário
    fireDiagnosticCompleteOnce(verdict.choice);

    const lvlClass = verdict.score >= 2 ? 'lvl-2' : (verdict.score === 1 ? 'lvl-1' : 'lvl-0');
    const priorityTitle = verdict.priority_label || (verdict.score >= 2 ? 'Prioridade alta' : (verdict.score === 1 ? 'Prioridade média' : 'Base em ordem'));
    const isOrderOk = verdict.choice === 'base_em_ordem';
    const waBtnLabel = isOrderOk ? 'Tirar uma dúvida no WhatsApp' : 'Conversar sobre este pacote no WhatsApp';
    const secondaryBtnLabel = isOrderOk ? 'Ver antes e depois no site' : 'Ver detalhes do pacote';

    qArea.innerHTML = `
      <div class="lm-success">
        <div class="lm-eye" id="dbSyncStatus" style="color:#34D399;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="2.5" style="vertical-align:-2px;margin-right:6px;"><polyline points="20 6 9 17 4 12"/></svg>
          Diagnóstico concluído · Protocolo ${escapeHtml(answers.protocol_id)}
        </div>
        <h2>Pronto, <em>${escapeHtml((answers.name || '').split(' ')[0] || 'tudo analisado')}</em>!</h2>
        <p style="font-size:clamp(16px, 2vw, 19px); color:var(--ink); max-width:640px; margin:12px auto 24px; line-height:1.55;">
          Com base nas respostas da <b>${escapeHtml(answers.empresa || 'sua empresa')}</b>${answers.cidade ? ` (${escapeHtml(answers.cidade)})` : ''}, veja a recomendação abaixo:
        </p>

        <div class="rx-card">
          <div class="rx-header">
            <div>
              <span style="font-family:var(--mono);font-size:11px;color:#94A3B8;text-transform:uppercase;letter-spacing:0.1em;display:block;">Recomendação pelo questionário</span>
              <strong style="font-family:var(--display);font-size:24px;color:#FFF;">${escapeHtml(answers.empresa || 'Sua Empresa')}</strong>
            </div>
            <div class="rx-score-pill">
              <span>${escapeHtml(priorityTitle)}</span>
            </div>
          </div>

          <div class="jev-metrics-grid">
            <div class="jev-metric-box">
              <span class="jev-metric-label">Classificação pelas respostas</span>
              <div class="jev-metric-value">${escapeHtml(priorityTitle)}</div>
              <div class="jev-urgency-track"><div class="jev-urgency-fill ${lvlClass}"></div></div>
            </div>
            <div class="jev-metric-box">
              <span class="jev-metric-label">Por onde começar</span>
              <div class="jev-metric-value" style="color:#E5B910;font-size:clamp(19px, 2.2vw, 24px);">${escapeHtml(verdict.focus_title || verdict.package_name)}</div>
              <div style="font-size:12.5px;color:#CBD5E1;margin-top:6px;">
                Definido diretamente a partir das opções que você marcou.
              </div>
            </div>
          </div>

          ${verdict.reason ? `<p style="font-size:14.5px;line-height:1.6;color:#E2E8F0;margin:0 0 16px;"><b>Motivo:</b> ${escapeHtml(verdict.reason)}</p>` : ''}

          <ul class="rx-findings">
            ${(verdict.findings || []).map(f => `<li><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#E5B910" stroke-width="2" style="flex-shrink:0;margin-top:2px;"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg><div>${escapeHtml(f)}</div></li>`).join('')}
          </ul>

          <div class="rx-rec-box">
            <span class="tag">${isOrderOk ? 'Orientação para o seu cenário' : 'Pacote principal indicado'} · ${escapeHtml(verdict.package_deadline)}</span>
            <h5 style="font-family:var(--display);font-size:24px;">${escapeHtml(verdict.package_name)} — <span style="color:#E5B910;">${escapeHtml(verdict.package_price)}</span></h5>
            <p style="margin-bottom:8px;">${escapeHtml(verdict.package_summary)}</p>
            <p style="font-size:12.5px;color:#A7F3D0;margin-bottom:${verdict.complement ? '8px' : '0'};"><b>Pagamento:</b> ${escapeHtml(verdict.package_payment || PAYMENT_TERMS_OFICIAL)}</p>
            ${verdict.complement ? `<p style="font-size:12.5px;color:#E2E8F0;padding-top:8px;border-top:1px dashed rgba(184,191,195,0.25);">${escapeHtml(verdict.complement)}</p>` : ''}
          </div>
        </div>

        <div class="btn-row" style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:24px;">
          <a href="${escapeHtml(verdict.wa_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary magnet" style="background:#E5B910;color:#061B28;font-weight:700;" data-wa-package="${escapeHtml(verdict.choice === 'base_em_ordem' ? 'manutencao' : verdict.choice)}" data-wa-origin="diagnostico_resultado">
            ${escapeHtml(waBtnLabel)}
            <svg class="btn-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"></path></svg>
          </a>
          <a href="${escapeHtml(verdict.package_url)}" class="btn btn-ghost magnet">${escapeHtml(secondaryBtnLabel)}</a>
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
        diagnosticStartedSent = false;
        diagnosticCompletedSent = false;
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
      ? 'Diagnóstico Concluído'
      : `Passo ${pad(stepIdx + 1)} de ${pad(total)}`;

    prevBtn.style.visibility = (stepIdx === 0 || isSuccess) ? 'hidden' : 'visible';

    if (isSuccess) {
      nextBtn.style.display = 'none';
    } else if (stepIdx === STEPS.length - 2) {
      nextBtn.innerHTML = 'Ver Resultado do Diagnóstico <svg class="btn-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 5l7 7-7 7"></path></svg>';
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
          <div style="font-family:var(--mono);font-size:11.5px;color:#E5B910;letter-spacing:0.14em;text-transform:uppercase;margin-bottom:8px;">Diagnóstico Vocação</div>
          <h3 style="font-family:var(--display);font-size:28px;color:#fff;margin:0 0 8px;">Organizando a recomendação para ${escapeHtml(answers.empresa || 'sua empresa')}...</h3>
          <p style="font-size:14.5px;color:#CBD5E1;margin:0;">Montando a prioridade e os próximos passos com base nas suas respostas.</p>
        </div>
      `;
      requestVerdict(answers).then((verdict) => {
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
      empEl.addEventListener('input', () => {
        answers.empresa = empEl.value;
        persist();
        if (empEl.value.trim().length > 0) fireDiagnosticStartOnce();
      });
      cidEl.addEventListener('input', () => {
        answers.cidade = cidEl.value;
        persist();
        if (cidEl.value.trim().length > 0) fireDiagnosticStartOnce();
      });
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
      fireDiagnosticStartOnce();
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
        flash('Marque a autorização LGPD para ver o diagnóstico.');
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
      diagnosticCompletedSent = false;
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
