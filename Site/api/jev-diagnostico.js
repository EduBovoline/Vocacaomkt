/**
 * Vercel Serverless Function — /api/jev-diagnostico
 * Copiloto de Decisão Rápida com Jev (TypeSafe System One · model: "jev-latest").
 * Mantém fallback determinístico calibrado se TYPESAFE_API_KEY não estiver configurada
 * ou se o endpoint remoto oscilar, garantindo resposta 200 imediata em /diagnostico.
 */

const ALLOWED_ORIGINS = new Set([
  'https://vocacao.digital',
  'https://www.vocacao.digital'
]);

const CATALOG = {
  vocacao_start: {
    choice: 'vocacao_start',
    package_name: 'Vocação Start',
    package_price: 'R$ 850,00',
    package_deadline: '7 dias úteis',
    package_url: '/#investimento',
    package_summary: 'Ativação Digital Local Completa: Google Maps Otimizado e Blindado + Vitrine Digital One-Page (<0,5s) em subdomínio cliente.vocacao.digital + Botão direto WhatsApp. Zero mensalidade.'
  },
  vocacao_update: {
    choice: 'vocacao_update',
    package_name: 'Vocação Update',
    package_price: 'R$ 980,00',
    package_deadline: '5 dias úteis',
    package_url: '/vocacao-update',
    package_summary: 'Reforma & Aceleração de Site Legado: resgate do conteúdo útil atual, carregamento abaixo de 0,5s no celular, 100% mobile-first e fluxo direto de pedido no WhatsApp.'
  },
  presenca_maps: {
    choice: 'presenca_maps',
    package_name: 'Presença Local no Maps',
    package_price: 'R$ 450,00',
    package_deadline: '48h a 7 dias',
    package_url: '/presenca-local',
    package_summary: 'Reivindicação e Otimização do Perfil no Google Maps: categorias técnicas certas, blindagem contra alterações de terceiros, fotos tratadas e link de avaliações 5 estrelas.'
  }
};

const CENARIO_LABELS = {
  sem_site: 'Não tenho site',
  site_legado: 'Tenho site antigo ou lento',
  so_instagram: 'Só uso Instagram / Linktree',
  site_ok: 'Já tenho site rápido e atualizado'
};

const MAPS_LABELS = {
  sem_ficha: 'Não tenho ficha no Google Maps',
  ficha_abandonada: 'Ficha abandonada ou com poucas fotos',
  ficha_sem_site: 'Ficha com avaliações, mas sem site profissional',
  ficha_otimizada: 'Ficha bem otimizada e atualizada'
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

function normalizeChoice(rawChoice, cenarioSite, statusMaps) {
  const s = String(rawChoice || '').toLowerCase().trim();
  if (s.includes('update')) return 'vocacao_update';
  if (s.includes('maps') || s.includes('presenca')) return 'presenca_maps';
  if (s.includes('start')) return 'vocacao_start';

  if (cenarioSite === 'site_legado') return 'vocacao_update';
  if (cenarioSite === 'site_ok') return 'presenca_maps';
  return 'vocacao_start';
}

function computeDeterministicVerdict(input) {
  const { cenario_site, status_maps } = input;
  let choice = 'vocacao_start';
  let score = 2;
  let noul = 0.87;

  if (cenario_site === 'site_legado') {
    choice = 'vocacao_update';
    score = status_maps === 'ficha_otimizada' ? 1 : 2;
    noul = status_maps === 'ficha_otimizada' ? 0.74 : 0.89;
  } else if (cenario_site === 'site_ok') {
    choice = 'presenca_maps';
    if (status_maps === 'sem_ficha' || status_maps === 'ficha_abandonada') {
      score = 2;
      noul = 0.82;
    } else if (status_maps === 'ficha_sem_site') {
      score = 1;
      noul = 0.61;
    } else {
      score = 0;
      noul = 0.28;
    }
  } else {
    choice = 'vocacao_start';
    if (status_maps === 'sem_ficha' || status_maps === 'ficha_abandonada') {
      score = 2;
      noul = 0.91;
    } else if (status_maps === 'ficha_sem_site') {
      score = 2;
      noul = 0.84;
    } else {
      score = 1;
      noul = 0.68;
    }
  }

  return {
    choice,
    score,
    noul,
    confidence: 0.9,
    source: 'fallback-calibrado'
  };
}

function buildFindings(choice, cenarioSite, statusMaps, cidade) {
  const findings = [];
  const cityText = cidade ? ` em ${cidade}` : ' na sua região';

  if (cenarioSite === 'sem_site' || cenarioSite === 'so_instagram') {
    findings.push('Sem vitrine web própria, quem pesquisa seu serviço no Google encontra concorrentes antes de ver sua empresa.');
  } else if (cenarioSite === 'site_legado') {
    findings.push('Site antigo ou lento derruba a conversão no 4G/5G do celular antes mesmo de o cliente clicar no WhatsApp.');
  } else {
    findings.push('Sua base web atual já está rápida; o ganho imediato está na captação local via Google Maps e Street View.');
  }

  if (statusMaps === 'sem_ficha' || statusMaps === 'ficha_abandonada') {
    findings.push(`Alta vulnerabilidade nas buscas locais${cityText}: ficha ausente ou desatualizada entrega chamadas e rotas para o concorrente do lado.`);
  } else if (statusMaps === 'ficha_sem_site') {
    findings.push(`Sua ficha no Google Maps já gera interesse${cityText}, mas falta um site veloz conectado para fechar mais orçamentos no WhatsApp.`);
  } else {
    findings.push(`Ficha no Google Maps com boa base${cityText}; blindagem contínua e Tour 360° ampliam a taxa de cliques.`);
  }

  if (choice === 'vocacao_start') {
    findings.push('Ação recomendada: ativar Google Maps blindado + Vitrine Digital One-Page em 7 dias úteis pelo Vocação Start (R$ 850,00).');
  } else if (choice === 'vocacao_update') {
    findings.push('Ação recomendada: reconstruir e acelerar seu site abaixo de 0,5s em 5 dias úteis pelo Vocação Update (R$ 980,00), mantendo domínio e e-mails.');
  } else {
    findings.push('Ação recomendada: blindar e otimizar seu perfil no Google Maps em 48h a 7 dias pela Presença Local no Maps (R$ 450,00).');
  }

  return findings;
}

function formatUrgencyLabel(score) {
  if (score >= 2) return 'crítica (nível 2)';
  if (score === 1) return 'moderada (nível 1)';
  return 'estável (nível 0)';
}

async function evaluateWithJev(input, apiKey) {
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
        instructions: 'Escolha a oferta oficial exata da Vocação conforme possui_site_existente e situacao_do_site.',
        criteria: {
          vocacao_start: 'Vocação Start (R$ 850 · 7 dias úteis): SOMENTE quando possui_site_existente for false (negócio sem site próprio ou usa apenas Instagram/Linktree).',
          vocacao_update: 'Vocação Update (R$ 980 · 5 dias úteis): QUANDO possui_site_existente for true e o site atual for antigo, legado ou lento (reforma e aceleração <0,5s).',
          presenca_maps: 'Presença Local no Maps (R$ 450 · 48h a 7 dias): QUANDO possui_site_existente for true, o site já estiver rápido e atualizado, e o foco for apenas Google Maps.'
        }
      },
      urgencia_presenca: {
        type: 'score',
        instructions: 'Qual o grau de urgência comercial da presença digital local deste negócio?',
        criteria: [
          'Estável (nível 0): já possui site rápido e ficha do Google Maps bem estruturada.',
          'Moderada (nível 1): possui presença parcial com oportunidades claras de melhoria no Maps ou no site.',
          'Crítica (nível 2): sem site funcional, site antigo/lento ou ficha do Maps ausente/abandonada perdendo clientes no bairro.'
        ]
      },
      perda_mercado_local: {
        type: 'noul',
        instructions: 'Este negócio apresenta forte probabilidade de estar perdendo buscas locais no Google/Maps no celular para concorrentes da região?'
      }
    }
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'User-Agent': 'Vocacao-JevDiagnostico/2.0'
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
  const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(2, Math.round(rawScore))) : 2;

  const rawNoul = Number(answers.perda_mercado_local && answers.perda_mercado_local.noul);
  const noul = Number.isFinite(rawNoul) ? Math.max(0.05, Math.min(0.99, rawNoul)) : 0.85;

  const rawConf = Number(answers.oferta_principal && answers.oferta_principal.confidence);
  const confidence = Number.isFinite(rawConf) ? Math.max(0.5, Math.min(0.99, rawConf)) : 0.9;

  return { choice, score, noul, confidence, source: 'jev-latest' };
}

module.exports = async (req, res) => {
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
        console.warn('[api/jev-diagnostico] TypeSafe fallback activated:', err && err.message ? err.message : err);
        evalResult = computeDeterministicVerdict(input);
      }
    } else {
      evalResult = computeDeterministicVerdict(input);
    }

    const pkg = CATALOG[evalResult.choice] || CATALOG.vocacao_start;
    const urgencyLabel = formatUrgencyLabel(evalResult.score);
    const lossPct = Math.round(evalResult.noul * 100);
    const findings = buildFindings(pkg.choice, input.cenario_site, input.status_maps, input.cidade);
    const waText = `Olá Edu! Fiz o diagnóstico gratuito no site da Vocação para a ${input.empresa} (${urgencyLabel}) e o pacote indicado foi o ${pkg.package_name}. Quero ver os próximos passos.`;
    const waUrl = `https://wa.me/5515981512083?text=${encodeURIComponent(waText)}`;

    return res.status(200).json({
      ok: true,
      source: evalResult.source,
      choice: pkg.choice,
      package_name: pkg.package_name,
      package_price: pkg.package_price,
      package_deadline: pkg.package_deadline,
      package_url: pkg.package_url,
      package_summary: pkg.package_summary,
      upsell_tour: 'Opcional para presença física: Tour Virtual 360° GoPro Max (R$ 650,00 avulso ou R$ 950,00 no combo com Maps).',
      score: evalResult.score,
      urgency_label: urgencyLabel,
      noul: Number(evalResult.noul.toFixed(2)),
      loss_pct: lossPct,
      confidence: Number(evalResult.confidence.toFixed(2)),
      findings,
      wa_text: waText,
      wa_url: waUrl
    });
  } catch (err) {
    console.error('[api/jev-diagnostico] Invalid request:', err && err.message ? err.message : err);
    return res.status(400).json({ ok: false, error: 'Payload inválido' });
  }
};
