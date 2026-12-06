/**
 * Vercel Serverless Function — /api/jev-diagnostico
 * Classificação de cenário digital com regras coerentes da Vocação (e suporte opcional a Jev / TypeSafe System One).
 */

const ALLOWED_ORIGINS = new Set([
  'https://vocacao.digital',
  'https://www.vocacao.digital'
]);

const MAPS_DEADLINE_OFICIAL = 'Confirmamos o prazo após avaliar sua ficha. Se for necessária, a verificação tem prazo próprio do Google.';
const PAYMENT_TERMS_OFICIAL = 'Pix (50% entrada + 50% após validação no ar) ou Cartão parcelado na InfinitePay.';

const CATALOG = {
  vocacao_start: {
    choice: 'vocacao_start',
    package_name: 'Vocação Start',
    package_price: 'R$ 850,00',
    package_deadline: '7 dias úteis',
    package_payment: PAYMENT_TERMS_OFICIAL,
    package_url: '/#investimento',
    package_summary: 'Para quem ainda não tem site: organização do perfil no Google Maps (acesso, categorias, fotos e informações) + Vitrine Digital One-Page em subdomínio cliente.vocacao.digital ou domínio próprio + botão direto WhatsApp.'
  },
  vocacao_update: {
    choice: 'vocacao_update',
    package_name: 'Vocação Update',
    package_price: 'R$ 980,00',
    package_deadline: '5 dias úteis',
    package_payment: PAYMENT_TERMS_OFICIAL,
    package_url: '/vocacao-update',
    package_summary: 'Para quem já tem site que não representa mais a empresa: resgate do conteúdo útil mantendo domínio e e-mails, novo visual pensado para o celular e contato direto no WhatsApp.'
  },
  presenca_maps: {
    choice: 'presenca_maps',
    package_name: 'Presença Local no Maps',
    package_price: 'R$ 450,00',
    package_deadline: MAPS_DEADLINE_OFICIAL,
    package_payment: PAYMENT_TERMS_OFICIAL,
    package_url: '/presenca-local',
    package_summary: 'Para organizar seu perfil no Google Maps: revisão de acesso e propriedade, categorias, fotos tratadas, informações da ficha e QR Code e link para clientes deixarem uma avaliação honesta.'
  },
  base_em_ordem: {
    choice: 'base_em_ordem',
    package_name: 'Base digital organizada',
    package_price: 'Sem pacote obrigatório',
    package_deadline: 'Não é preciso contratar agora',
    package_payment: 'Atendimento opcional apenas se quiser um complemento pontual.',
    package_url: '/#antes-e-depois',
    package_summary: 'Pelas suas respostas, seu site e seu perfil no Google Maps já estão organizados. Não indicamos contratar um pacote completo neste momento.'
  }
};

const CENARIO_LABELS = {
  sem_site: 'Não tenho site',
  site_legado: 'Meu site é antigo ou não representa mais a empresa',
  so_instagram: 'Só uso Instagram / Linktree',
  site_ok: 'Já tenho site atualizado e funcional'
};

const MAPS_LABELS = {
  sem_ficha: 'Não tenho ficha no Google Maps',
  ficha_abandonada: 'Ficha desatualizada ou com poucas fotos',
  ficha_sem_site: 'Ficha ativa no Google, mas com fotos ou informações incompletas',
  ficha_otimizada: 'Ficha organizada e atualizada'
};

function sanitizeStr(val, maxLen = 180) {
  return String(val ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function isOriginAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.has(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function isMapsWeak(statusMaps) {
  return statusMaps === 'sem_ficha' || statusMaps === 'ficha_abandonada' || statusMaps === 'ficha_sem_site';
}

function normalizeChoice(rawChoice, cenarioSite, statusMaps) {
  const s = String(rawChoice || '').toLowerCase().trim();
  if (cenarioSite === 'site_ok' && statusMaps === 'ficha_otimizada') return 'base_em_ordem';
  if (s.includes('base') || s.includes('ordem')) return 'base_em_ordem';
  if (s.includes('update')) return 'vocacao_update';
  if (s.includes('maps') || s.includes('presenca')) return 'presenca_maps';
  if (s.includes('start')) return 'vocacao_start';

  if (cenarioSite === 'site_legado') return 'vocacao_update';
  if (cenarioSite === 'site_ok') return 'presenca_maps';
  return 'vocacao_start';
}

function computeDeterministicVerdict(input) {
  const { cenario_site, status_maps } = input;
  const mapsWeak = isMapsWeak(status_maps);

  if (cenario_site === 'site_legado') {
    return {
      choice: 'vocacao_update',
      score: mapsWeak ? 2 : 1,
      source: 'regras-vocacao'
    };
  }
  if (cenario_site === 'site_ok') {
    if (!mapsWeak) {
      return {
        choice: 'base_em_ordem',
        score: 0,
        source: 'regras-vocacao'
      };
    }
    return {
      choice: 'presenca_maps',
      score: status_maps === 'ficha_sem_site' ? 1 : 2,
      source: 'regras-vocacao'
    };
  }
  return {
    choice: 'vocacao_start',
    score: mapsWeak ? 2 : 1,
    source: 'regras-vocacao'
  };
}

function buildRecommendationDetails(choice, cenarioSite, statusMaps, cidade) {
  const mapsWeak = isMapsWeak(statusMaps);
  const cityText = cidade ? ` em ${cidade}` : '';

  if (choice === 'base_em_ordem') {
    return {
      priority_label: 'Base em ordem',
      focus_title: 'Manutenção / Revisão opcional',
      reason: 'Pelas suas respostas, tanto o site quanto o perfil no Google Maps já estão organizados. Não faz sentido forçar a contratação de um pacote completo agora.',
      complement: 'Opcional: se você atende em espaço físico em Sorocaba e região e quiser mostrá-lo por dentro, o Tour Virtual 360° (R$ 650,00 avulso) é um complemento possível.',
      findings: [
        'Seu site já cumpre o papel de apresentar a empresa e facilitar o contato.',
        `Sua ficha no Google Maps${cityText} já conta com informações e fotos organizadas.`,
        'Recomendação: mantenha fotos e horários atualizados e avalie um Tour 360° apenas se fizer sentido para o seu espaço.'
      ]
    };
  }

  if (choice === 'vocacao_update') {
    return {
      priority_label: mapsWeak ? 'Prioridade alta' : 'Prioridade média',
      focus_title: mapsWeak ? 'Reforma do site + revisão do Maps' : 'Reforma do site atual',
      reason: mapsWeak
        ? 'Como você já tem site, mas ele está desatualizado e a ficha do Google Maps também precisa de cuidado, o primeiro passo é reformar o site para representar bem a empresa e complementar com a organização do Maps.'
        : 'Sua ficha no Google Maps já está encaminhada, então o melhor primeiro passo é reformar o site atual para valorizar sua marca e facilitar o contato no celular.',
      complement: mapsWeak
        ? `Complemento sugerido: Presença Local no Maps (R$ 450,00) para revisar acesso, categorias, fotos e informações da ficha. ${MAPS_DEADLINE_OFICIAL}`
        : null,
      findings: [
        'Resgatamos o conteúdo útil do site atual mantendo domínio e e-mails que você já utiliza.',
        mapsWeak
          ? `A ficha no Google Maps${cityText} também merece revisão de acesso, categorias, fotos e informações.`
          : `Sua base no Google Maps${cityText} já está organizada, permitindo focar direto na reforma do site.`,
        'Entrega principal recomendada: Vocação Update (R$ 980,00 · 5 dias úteis).'
      ]
    };
  }

  if (choice === 'presenca_maps') {
    return {
      priority_label: statusMaps === 'ficha_sem_site' ? 'Prioridade média' : 'Prioridade alta',
      focus_title: 'Organização do Google Maps',
      reason: 'Seu site atual já atende bem, então o que vale melhorar primeiro é revisar acesso, categorias, fotos, informações da ficha no Google Maps e link de contato.',
      complement: 'Complemento opcional: Combo Presença Local no Maps + Tour Virtual 360° (R$ 950,00) para empresas com espaço físico em Sorocaba e região.',
      findings: [
        'Como seu site já está em ordem, você não precisa pagar por uma reforma completa de site agora.',
        `Organizamos acesso e propriedade, categorias, fotos e dados da ficha${cityText}, além de QR Code e link para avaliações honestas.`,
        `Prazo: ${MAPS_DEADLINE_OFICIAL}`
      ]
    };
  }

  // vocacao_start
  return {
    priority_label: mapsWeak ? 'Prioridade alta' : 'Prioridade média',
    focus_title: mapsWeak ? 'Site novo + Google Maps' : 'Vitrine própria + integração ao Maps',
    reason: mapsWeak
      ? 'Pelas suas respostas, ainda falta tanto uma página própria quanto a organização do perfil no Google. O Vocação Start resolve os dois pontos juntos em uma única entrega.'
      : 'Seu perfil no Google já está encaminhado, mas falta uma página própria para apresentar seus serviços com clareza e levar o visitante direto ao WhatsApp.',
    complement: 'Complemento opcional: Tour Virtual 360° (R$ 650,00 avulso) se você tiver espaço físico em Sorocaba e região e quiser mostrá-lo por dentro.',
    findings: [
      'Sem página própria, quem pesquisa sua empresa encontra menos detalhes sobre seus serviços e formas de contato.',
      mapsWeak
        ? `Incluímos a revisão completa da ficha no Google Maps${cityText} (acesso, categorias, fotos e informações) junto com a vitrine.`
        : `Conectamos a nova vitrine diretamente ao perfil já organizado no Google Maps${cityText} e ao seu WhatsApp.`,
      'Entrega principal recomendada: Vocação Start (R$ 850,00 · 7 dias úteis).'
    ]
  };
}

async function evaluateWithJev(input, apiKey) {
  if (input.cenario_site === 'site_ok' && input.status_maps === 'ficha_otimizada') {
    return { choice: 'base_em_ordem', score: 0, source: 'regras-vocacao' };
  }

  const endpoint = (process.env.TYPESAFE_API_URL || 'https://api.typesafe.ai/v1/systemone').trim();
  const state = {
    empresa: input.empresa,
    cidade_bairro: input.cidade,
    possui_site_existente: input.cenario_site === 'site_legado' || input.cenario_site === 'site_ok',
    situacao_do_site: CENARIO_LABELS[input.cenario_site] || input.cenario_site,
    situacao_google_maps: MAPS_LABELS[input.status_maps] || input.status_maps,
    tem_url_site: Boolean(input.url_site),
    tem_instagram: Boolean(input.instagram)
  };

  const body = {
    model: 'jev-latest',
    state,
    questions: {
      oferta_principal: {
        type: 'choice',
        instructions: 'Escolha a recomendação coerente da Vocação conforme possui_site_existente e situacao_do_site.',
        criteria: {
          vocacao_start: 'Vocação Start (R$ 850 · 7 dias úteis): quando não possui site próprio ou usa apenas Instagram/Linktree.',
          vocacao_update: 'Vocação Update (R$ 980 · 5 dias úteis): quando possui site existente antigo ou que não representa mais a empresa.',
          presenca_maps: 'Presença Local no Maps (R$ 450): quando o site já está em ordem e o que precisa melhorar é a ficha no Google Maps.',
          base_em_ordem: 'Base em ordem: somente quando o site e a ficha no Google Maps já estão organizados.'
        }
      },
      urgencia_presenca: {
        type: 'score',
        instructions: 'Classifique a prioridade com base nas respostas informadas.',
        criteria: [
          '0: site e ficha já estão organizados.',
          '1: apenas um dos canais precisa de ajuste.',
          '2: site ausente/desatualizado combinado com ficha incompleta ou ausente.'
        ]
      }
    }
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'User-Agent': 'Vocacao-Diagnostico/3.0'
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(6000)
  });

  if (!res.ok) {
    throw new Error(`TypeSafe HTTP ${res.status}`);
  }

  const data = await res.json();
  const answers = data && data.answers ? data.answers : {};
  const choice = normalizeChoice(
    answers.oferta_principal && answers.oferta_principal.choice,
    input.cenario_site,
    input.status_maps
  );

  const rawScore = Number(answers.urgencia_presenca && answers.urgencia_presenca.score);
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(2, Math.round(rawScore))) : 1;

  return { choice, score, source: 'jev-latest' };
}

function buildDiagnosticResponse(input, evalResult) {
  const pkg = CATALOG[evalResult.choice] || CATALOG.vocacao_start;
  const details = buildRecommendationDetails(pkg.choice, input.cenario_site, input.status_maps, input.cidade);
  const waText = pkg.choice === 'base_em_ordem'
    ? 'Olá! Fiz o diagnóstico no site da Vocação. Meu site e Maps estão em ordem, mas gostaria de tirar uma dúvida.'
    : `Olá! Fiz o diagnóstico no site da Vocação e o pacote indicado foi o ${pkg.package_name} (${pkg.package_price}). Quero conversar.`;
  const waUrl = `https://wa.me/5515981512083?text=${encodeURIComponent(waText)}`;

  return {
    ok: true,
    source: evalResult.source,
    choice: pkg.choice,
    package_name: pkg.package_name,
    package_price: pkg.package_price,
    package_deadline: pkg.package_deadline,
    package_payment: pkg.package_payment,
    package_url: pkg.package_url,
    package_summary: pkg.package_summary,
    priority_label: details.priority_label,
    focus_title: details.focus_title,
    reason: details.reason,
    complement: details.complement,
    score: evalResult.score,
    findings: details.findings,
    wa_text: waText,
    wa_url: waUrl
  };
}

async function handler(req, res) {
  const origin = req.headers && req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const raw = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const input = {
      empresa: sanitizeStr(raw.empresa || 'Empresa', 120) || 'Empresa',
      cidade: sanitizeStr(raw.cidade || '', 100),
      cenario_site: sanitizeStr(raw.cenario_site || 'sem_site', 40),
      status_maps: sanitizeStr(raw.status_maps || 'ficha_abandonada', 40),
      url_site: sanitizeStr(raw.url_site || '', 180),
      instagram: sanitizeStr(raw.instagram || '', 100)
    };

    const apiKey = (process.env.TYPESAFE_API_KEY || '').trim();
    let evalResult;
    if (apiKey) {
      try {
        evalResult = await evaluateWithJev(input, apiKey);
      } catch (err) {
        console.warn('[api/jev-diagnostico] Fallback to rules:', err && err.message ? err.message : err);
        evalResult = computeDeterministicVerdict(input);
      }
    } else {
      evalResult = computeDeterministicVerdict(input);
    }

    return res.status(200).json(buildDiagnosticResponse(input, evalResult));
  } catch (err) {
    console.error('[api/jev-diagnostico] Invalid request:', err && err.message ? err.message : err);
    return res.status(400).json({ ok: false, error: 'Payload inválido' });
  }
}

handler.evaluateRuleScenario = function evaluateRuleScenario(input) {
  const normalized = {
    empresa: sanitizeStr(input.empresa || 'Empresa', 120) || 'Empresa',
    cidade: sanitizeStr(input.cidade || '', 100),
    cenario_site: sanitizeStr(input.cenario_site || 'sem_site', 40),
    status_maps: sanitizeStr(input.status_maps || 'ficha_abandonada', 40)
  };
  const evalResult = computeDeterministicVerdict(normalized);
  return buildDiagnosticResponse(normalized, evalResult);
};

module.exports = handler;
