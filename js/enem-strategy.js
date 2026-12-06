/*
 * Strategic ENEM question selection.
 * Topic weights are historical/prioritization estimates, not predictions.
 * The source data are summarized in AUDITORIA_GRAFIA_QUESTIONS_v1.10.2.md.
 */

export const ENEM_STRATEGY_VERSION = '2026.1';

export function normalizeSelectedEnemAreas(selectedAreas, areaOrder) {
  const selected = new Set(Array.isArray(selectedAreas) ? selectedAreas : []);
  return (Array.isArray(areaOrder) ? areaOrder : []).filter(area => selected.has(area));
}

const SUBJECT_WEIGHTS = {
  Linguagens: { Português: 404, Literatura: 146, Artes: 88, Inglês: 68, 'Educação Física': 43 },
  'Ciências Humanas': { Geografia: 309, História: 242, Filosofia: 128, Sociologia: 126 },
  'Ciências da Natureza': { Biologia: 307, Física: 249, Química: 223 },
  Exatas: { Matemática: 1 }
};

// Values use the ENEM topic-priority estimates published in 2026 from
// historical items (2009–2025). Aliases connect those broad labels to Grafia's
// own fixed topic catalogue. Unmatched topics remain eligible in an "other"
// bucket and are not discarded.
const TOPIC_PROFILES = {
  Linguagens: [
    ['interpretacao', 'Português', 12.4, ['interpretacao de texto', 'compreensao e interpretacao de texto', 'leitura e interpretacao', 'estrategias de leitura']],
    ['variacao_linguistica', 'Português', 5.3, ['variacao linguistica', 'variedades linguisticas', 'linguagem formal e informal', 'preconceito linguistico']],
    ['generos_textuais', 'Português', 4.3, ['generos textuais', 'generos discursivos', 'tipologia textual', 'funcao social dos textos']],
    ['funcoes_linguagem', 'Português', 1.8, ['funcoes da linguagem']],
    ['gramatica', 'Português', 1.6, ['gramatica', 'norma padrao', 'norma culta', 'analise linguistica', 'morfossintaxe']],
    ['figuras_linguagem', 'Português', 1.2, ['figuras de linguagem', 'linguagem figurada']],
    ['semantica', 'Português', 0.6, ['semantica', 'sentido das palavras']],
    ['texto_literario', 'Literatura', 3.4, ['analise de texto literario', 'interpretacao literaria', 'texto literario', 'linguagem literaria']],
    ['literatura_brasileira', 'Literatura', 2.6, ['literatura brasileira', 'autores brasileiros']],
    ['escolas_literarias', 'Literatura', 0.3, ['escolas literarias', 'movimentos literarios', 'periodos literarios']],
    ['historia_arte', 'Artes', 3.3, ['historia da arte', 'movimentos artisticos', 'arte no enem', 'estilos artisticos']],
    ['artes_visuais', 'Artes', 1.3, ['artes visuais', 'artes plasticas']],
    ['danca', 'Artes', 0.8, ['danca', 'linguagem da danca']],
    ['musica', 'Artes', 0.6, ['musica', 'linguagem musical']],
    ['ingles', 'Inglês', 2.6, ['interpretacao em ingles', 'ingles', 'lingua inglesa', 'english']],
    ['saude_qualidade_vida', 'Educação Física', 1.8, ['saude e qualidade de vida', 'atividade fisica e saude']],
    ['esportes', 'Educação Física', 1.2, ['esportes', 'praticas esportivas']],
    ['cultura_corporal', 'Educação Física', 0.9, ['cultura corporal', 'praticas corporais', 'corpo e movimento', 'lazer e sociedade']]
  ],
  'Ciências Humanas': [
    ['cultura_identidade', 'Sociologia', 5.9, ['cultura e identidade', 'identidade cultural', 'cultura e sociedade', 'diversidade cultural', 'cidadania cultura e educacao']],
    ['cidadania_direitos', 'Sociologia', 5.8, ['cidadania e direitos', 'direitos humanos', 'cidadania', 'direitos sociais']],
    ['meio_ambiente', 'Geografia', 4.7, ['meio ambiente', 'questao ambiental', 'questoes ambientais', 'sustentabilidade', 'impactos ambientais', 'biomas', 'ecologia humana']],
    ['filosofia_contemporanea', 'Filosofia', 4.3, ['filosofia contemporanea', 'kant e nietzsche', 'nietzsche']],
    ['etica_moral', 'Filosofia', 3.2, ['etica e moral', 'etica', 'moralidade']],
    ['filosofia_antiga', 'Filosofia', 2.9, ['filosofia antiga', 'escola helenistica', 'escola sofistica', 'aristoteles', 'socrates', 'platao']],
    ['filosofia_moderna', 'Filosofia', 1.7, ['filosofia moderna', 'racionalismo moderno', 'filosofia medieval e moderna', 'iluminismo']],
    ['geopolitica', 'Geografia', 1.6, ['geopolitica', 'ordem mundial', 'conflitos mundiais', 'relacoes internacionais']],
    ['epistemologia', 'Filosofia', 1.6, ['epistemologia', 'teoria do conhecimento', 'conhecimento cientifico', 'ciencia e senso comum']],
    ['historia_contemporanea', 'História', 1.4, ['historia contemporanea', 'guerra fria', 'guerras mundiais', 'primeira guerra', 'segunda guerra', 'era vargas']],
    ['geografia_fisica', 'Geografia', 1.4, ['geografia fisica', 'estrutura da terra', 'relevo', 'geomorfologia']],
    ['filosofia_politica', 'Filosofia', 1.3, ['filosofia politica', 'politica e estado', 'poder e estado']],
    ['globalizacao', 'Geografia', 1.2, ['globalizacao', 'mundo globalizado']],
    ['brasil_republica', 'História', 1.1, ['brasil republica', 'republica brasileira', 'republica oligarquica', 'regime militar', 'ditadura militar', 'brasil atual']],
    ['urbanizacao', 'Geografia', 1.1, ['urbanizacao', 'geografia urbana']],
    ['desigualdade_social', 'Sociologia', 1.1, ['desigualdade social', 'estratificacao social']],
    ['trabalho_producao', 'Sociologia', 0.8, ['trabalho e producao', 'capitalismo', 'economia e sociedade', 'trabalho']],
    ['historia_moderna', 'História', 0.7, ['historia moderna', 'renascimento', 'mercantilismo', 'revolucao industrial', 'absolutismo']],
    ['midia_comunicacao', 'Sociologia', 0.7, ['midia e comunicacao', 'industria cultural', 'comunicacao de massa']],
    ['historia_antiga', 'História', 0.7, ['historia antiga', 'grecia antiga', 'civilizacao romana']],
    ['historia_medieval', 'História', 0.6, ['historia medieval', 'sistema feudal', 'baixa idade media']],
    ['agropecuaria', 'Geografia', 0.5, ['agropecuaria', 'agricultura', 'espaco agrario']],
    ['escravidao_abolicao', 'História', 0.5, ['escravidao e abolicao', 'escravidao', 'abolicao']],
    ['climatologia', 'Geografia', 0.5, ['climatologia', 'clima']],
    ['brasil_imperio', 'História', 0.4, ['brasil imperio', 'segundo reinado', 'processo de independencia', 'independencia do brasil']],
    ['brasil_colonia', 'História', 0.4, ['brasil colonia', 'sistema colonial', 'expansao territorial', 'economia mineradora', 'grandes navegacoes']],
    ['demografia', 'Geografia', 0.2, ['demografia', 'geografia populacional', 'populacao']],
    ['cartografia', 'Geografia', 0.1, ['cartografia', 'mapas', 'escala cartografica']],
    ['historia_brasil_ampla', 'História', 0.5, ['historia do brasil', 'historia brasileira']],
    ['historia_geral_ampla', 'História', 0.5, ['historia geral', 'historia mundial']]
  ],
  'Ciências da Natureza': [
    ['eletricidade', 'Física', 4.1, ['eletricidade', 'eletrodinamica', 'circuitos eletricos', 'corrente eletrica', 'tensao eletrica', 'resistencia eletrica', 'eletrostatica', 'magnetismo']],
    ['mecanica', 'Física', 3.5, ['mecanica', 'cinematica', 'dinamica', 'leis de newton', 'movimento e lancamentos', 'movimento', 'trabalho e energia', 'hidrostatica']],
    ['optica', 'Física', 2.1, ['optica', 'optica geometrica']],
    ['termologia', 'Física', 1.7, ['termologia', 'calor e temperatura', 'termometria', 'dilatacao termica', 'calorimetria', 'termodinamica', 'termoquimica']],
    ['ondulatoria', 'Física', 1.6, ['ondulatoria', 'ondas', 'fenomenos ondulatorios', 'som e ondas']],
    ['acustica', 'Física', 1.2, ['acustica', 'som']],
    ['fisica_moderna', 'Física', 0.4, ['fisica moderna', 'fisica nuclear', 'radioatividade']],
    ['quimica_organica', 'Química', 3.3, ['quimica organica', 'funcoes organicas', 'cadeias carbonicas', 'compostos organicos', 'isomeria', 'reacoes organicas']],
    ['quimica_ambiental', 'Química', 2.4, ['quimica ambiental', 'poluicao', 'impactos ambientais em quimica']],
    ['quimica_geral', 'Química', 2.0, ['quimica geral', 'estudo da materia', 'estrutura atomica', 'tabela periodica', 'funcoes inorganicas', 'separacao de misturas']],
    ['eletroquimica', 'Química', 1.3, ['eletroquimica', 'pilhas', 'eletrolise']],
    ['estequiometria', 'Química', 1.2, ['estequiometria', 'calculo estequiometrico', 'relacoes molares', 'balanceamento']],
    ['equilibrio_quimico', 'Química', 0.9, ['equilibrio quimico', 'cinética quimica', 'cinetica quimica']],
    ['solucoes', 'Química', 0.7, ['solucoes', 'solubilidade', 'concentracao de solucoes']],
    ['quimica_inorganica', 'Química', 0.7, ['quimica inorganica', 'acidos', 'bases', 'sais', 'oxidos']],
    ['fisico_quimica', 'Química', 0.4, ['fisico quimica']],
    ['saude_doencas', 'Biologia', 2.5, ['saude e doencas', 'saude', 'doencas', 'epidemiologia', 'parasitologia', 'microbiologia']],
    ['ecologia', 'Biologia', 2.4, ['ecologia', 'biomas', 'relacoes ecologicas', 'cadeias alimentares', 'ecossistemas', 'impactos ambientais em biologia']],
    ['fisiologia_humana', 'Biologia', 2.2, ['fisiologia humana', 'sistemas do corpo humano', 'metabolismo energetico']],
    ['biotecnologia', 'Biologia', 2.0, ['biotecnologia', 'engenharia genetica']],
    ['bioquimica', 'Biologia', 1.5, ['bioquimica', 'bioquimica celular']],
    ['evolucao', 'Biologia', 1.5, ['evolucao', 'selecao natural']],
    ['genetica', 'Biologia', 1.1, ['genetica', 'hereditariedade', 'leis de mendel', 'dna', 'genes']],
    ['zoologia', 'Biologia', 1.2, ['zoologia', 'animais', 'invertebrados', 'vertebrados']],
    ['citologia', 'Biologia', 0.9, ['citologia', 'biologia celular', 'celulas']],
    ['botanica', 'Biologia', 0.4, ['botanica', 'fisiologia vegetal', 'plantas']]
  ],
  Exatas: [
    ['razao_proporcao', 'Matemática', 7.5, ['razao e proporcao', 'razao', 'proporcao', 'regra de tres', 'grandezas proporcionais', 'escala']],
    ['estatistica_probabilidade', 'Matemática', 7.4, ['estatistica e probabilidade', 'estatistica', 'probabilidade', 'analise de dados', 'tratamento da informacao', 'media moda e mediana', 'interpretacao de graficos e tabelas']],
    ['geometria_espacial', 'Matemática', 5.0, ['geometria espacial', 'solidos geometricos', 'volumes', 'prismas', 'piramides']],
    ['funcoes', 'Matemática', 4.5, ['funcoes', 'funcao do 1 grau', 'funcao do 2 grau', 'funcao afim', 'funcao quadratica']],
    ['geometria_plana', 'Matemática', 3.7, ['geometria plana', 'figuras planas', 'areas e perimetros', 'poligonos']],
    ['aritmetica_numeros', 'Matemática', 2.6, ['aritmetica e numeros', 'matematica basica', 'operacoes basicas', 'conjuntos numericos', 'numeros racionais', 'numeros reais']],
    ['matematica_financeira', 'Matemática', 2.6, ['matematica financeira', 'juros simples', 'juros compostos', 'descontos', 'acrescimos']],
    ['analise_combinatoria', 'Matemática', 2.4, ['analise combinatoria', 'combinatoria', 'permutacao', 'arranjo', 'combinacao']],
    ['progressao', 'Matemática', 1.3, ['progressao', 'pa', 'pg', 'progressao aritmetica', 'progressao geometrica']],
    ['geometria_analitica', 'Matemática', 1.2, ['geometria analitica', 'plano cartesiano']],
    ['algebra', 'Matemática', 1.2, ['algebra', 'equacoes', 'inequacoes', 'sistemas lineares']],
    ['porcentagem', 'Matemática', 0.9, ['porcentagem', 'percentual']],
    ['trigonometria', 'Matemática', 0.8, ['trigonometria', 'seno', 'cosseno', 'tangente']]
  ]
};

const DIFFICULTY_WEIGHTS = { facil: 0.30, media: 0.50, dificil: 0.20 };
// Recent editions show substantial visual material; this is a soft target, not a quota mandated by INEP.
const VISUAL_TARGET_RATIO = 0.40;

function stableHash(value) {
  // Stable tie-breaker: identical bank snapshots always produce the same plan.
  const text = String(value ?? '');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function normalize(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

function difficultyKey(value) {
  const key = normalize(value);
  if (['facil', 'easy', 'baixa'].includes(key)) return 'facil';
  if (['media', 'medio', 'medium', 'moderada'].includes(key)) return 'media';
  if (['dificil', 'dificuldade alta', 'hard', 'alta'].includes(key)) return 'dificil';
  return 'sem_classificacao';
}

function questionTopics(question) {
  return [question?.primaryTopic, ...(question?.secondaryTopics || []), ...(question?.subtopics || [])]
    .map(value => String(value || '').trim()).filter(Boolean);
}

function aliasMatches(value, alias) {
  const text = normalize(value), needle = normalize(alias);
  if (!text || !needle) return false;
  return text === needle || (needle.length >= 5 && text.includes(needle));
}

function topicForQuestion(question, area, subject) {
  const profiles = TOPIC_PROFILES[area] || [];
  const topics = questionTopics(question);
  for (const value of topics) {
    const matches = profiles.filter(profile => profile[1] === subject && profile[3].some(alias => aliasMatches(value, alias)));
    if (matches.length) {
      matches.sort((a, b) => b[2] - a[2]);
      return { id: matches[0][0], label: value, weight: matches[0][2], known: true };
    }
  }
  const fallbackLabel = topics[0] || 'Sem assunto reconhecido';
  return { id: `other:${normalize(subject) || 'sem-materia'}:${normalize(fallbackLabel) || 'sem-assunto'}`, label: fallbackLabel, weight: 0, known: false };
}

function hasVisualMaterial(question) {
  const usefulImages = (question?.images || []).filter(image => {
    const position = normalize(image?.position || '');
    return !/(solution|resolution|explanation|comment|feedback)/.test(position);
  });
  if (usefulImages.length) return true;
  if (['tables', 'equations', 'figures', 'charts', 'diagrams'].some(key => Array.isArray(question?.[key]) && question[key].length)) return true;
  const alternativeMap = question?.alternativeContent;
  const alternativeBlocks = Array.isArray(alternativeMap)
    ? alternativeMap.flatMap(item => Array.isArray(item?.content) ? item.content : [])
    : alternativeMap && typeof alternativeMap === 'object'
      ? Object.values(alternativeMap).flatMap(item => Array.isArray(item) ? item : Array.isArray(item?.content) ? item.content : [])
      : [];
  const embeddedAlternatives = Object.values(question?.alternatives || {}).flatMap(item => Array.isArray(item?.content) ? item.content : []);
  const blocks = [
    ...(Array.isArray(question?.content) ? question.content : []),
    ...(Array.isArray(question?.command?.content) ? question.command.content : []),
    ...alternativeBlocks,
    ...embeddedAlternatives
  ];
  return blocks.some(block => ['image', 'diagram', 'chart', 'table', 'formula', 'chemistry'].includes(normalize(block?.type)));
}

function unitMeta(unit, area, getSubject) {
  const questions = unit.questions || [];
  const subjectCounts = new Map();
  const topicCounts = new Map();
  const diffCounts = new Map();
  const skills = new Set();
  let visualCount = 0;
  const sources = new Set();
  for (const question of questions) {
    const subject = String(getSubject(question) || question.subject || 'Outros');
    subjectCounts.set(subject, (subjectCounts.get(subject) || 0) + 1);
    const topic = topicForQuestion(question, area, subject);
    const topicKey = `${subject}\u0000${topic.id}`;
    const oldTopic = topicCounts.get(topicKey) || { ...topic, subject, count: 0 };
    oldTopic.count++;
    topicCounts.set(topicKey, oldTopic);
    const diff = difficultyKey(question.difficulty);
    diffCounts.set(diff, (diffCounts.get(diff) || 0) + 1);
    if (hasVisualMaterial(question)) visualCount++;
    for (const skill of Array.isArray(question.skills) ? question.skills : []) {
      const key = normalize(skill);
      if (key) skills.add(key);
    }
    const source = [question.source?.name, question.source?.exam, question.source?.year].filter(Boolean).join(' · ');
    if (source) sources.add(normalize(source));
  }
  const subjectNames = [...subjectCounts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const subject = subjectNames.length > 1 ? 'Interdisciplinar' : subjectNames[0] || 'Outros';
  const topic = [...topicCounts.values()].sort((a, b) => b.count - a.count)[0] || { id: `other:${normalize(subject)}`, label: 'Outros assuntos classificados no banco', weight: 0, known: false, subject };
  const difficulty = [...diffCounts].filter(([key]) => key !== 'sem_classificacao').sort((a, b) => b[1] - a[1])[0]?.[0] || 'sem_classificacao';
  return {
    unit,
    size: questions.length,
    subject,
    topicId: topic.id,
    topicLabel: topic.label,
    topicWeight: topic.weight,
    topicKnown: topic.known,
    difficulty,
    visual: visualCount > 0,
    skills,
    sources,
    shared: Boolean(unit.shared),
    tie: stableHash(`${unit.key || questions.map(question => question.id).join('|')}|tie`),
    rankSubject: stableHash(`${unit.key || questions.map(question => question.id).join('|')}|subject`),
    rankTopic: stableHash(`${unit.key || questions.map(question => question.id).join('|')}|topic`),
    rankDifficulty: stableHash(`${unit.key || questions.map(question => question.id).join('|')}|difficulty`),
    rankVisual: stableHash(`${unit.key || questions.map(question => question.id).join('|')}|visual`)
  };
}

function weightedApportion(total, entries) {
  const result = new Map(entries.map(entry => [entry.id, 0]));
  let remaining = Math.max(0, Math.floor(total));
  let active = entries.map(entry => ({ ...entry, capacity: Math.max(0, Math.floor(entry.capacity || 0)), weight: Math.max(0.0001, Number(entry.weight) || 0.0001) }))
    .filter(entry => entry.capacity > 0);
  while (remaining > 0 && active.length) {
    const weightSum = active.reduce((sum, entry) => sum + entry.weight, 0);
    const shares = active.map(entry => ({ ...entry, share: remaining * entry.weight / weightSum }));
    const capped = shares.filter(entry => entry.share >= entry.capacity);
    if (capped.length) {
      for (const entry of capped) {
        const add = Math.min(entry.capacity, remaining);
        result.set(entry.id, (result.get(entry.id) || 0) + add);
        remaining -= add;
      }
      const cappedIds = new Set(capped.map(entry => entry.id));
      active = active.filter(entry => !cappedIds.has(entry.id));
      continue;
    }
    let assigned = 0;
    for (const entry of shares) {
      const whole = Math.min(entry.capacity, Math.floor(entry.share));
      result.set(entry.id, (result.get(entry.id) || 0) + whole);
      entry.capacity -= whole;
      assigned += whole;
    }
    remaining -= assigned;
    if (remaining <= 0) break;
    const fractions = shares.map(entry => ({ id: entry.id, fraction: entry.share - Math.floor(entry.share) }))
      .sort((a, b) => b.fraction - a.fraction || a.id.localeCompare(b.id));
    let progress = false;
    for (const fraction of fractions) {
      if (!remaining) break;
      const entry = active.find(item => item.id === fraction.id);
      if (!entry || entry.capacity <= 0) continue;
      result.set(entry.id, (result.get(entry.id) || 0) + 1);
      entry.capacity--;
      remaining--;
      progress = true;
    }
    active = active.filter(entry => entry.capacity > 0);
    if (!progress && assigned === 0) break;
  }
  return result;
}

function addMarginalScores(scores, groups, targetCounts, coefficient, rankScore = () => 0) {
  if (groups.size <= 1) return;
  for (const [id, items] of groups) {
    const quota = targetCounts.get(id) || 0;
    if (!quota || !items.length) continue;
    const ordered = [...items].sort((a, b) => rankScore(b) - rankScore(a) || a.tie - b.tie);
    let position = 0;
    for (const item of ordered) {
      let marginal = 0;
      for (let slot = 0; slot < item.size; slot++) {
        marginal += (quota - position - slot - 0.5) / Math.max(1, quota);
      }
      scores.set(item, (scores.get(item) || 0) + coefficient * marginal);
      position += item.size;
    }
  }
}

function summarizeSelection(selected, target, area, getSubject) {
  const subjectCounts = {};
  const topicCounts = {};
  const difficultyCounts = { Fácil: 0, Média: 0, Difícil: 0, 'Sem classificação': 0 };
  let visualCount = 0;
  const skills = new Set();
  const sources = new Set();
  for (const meta of selected) {
    for (const question of meta.unit.questions || []) {
      const subject = String(getSubject(question) || question.subject || 'Outros');
      subjectCounts[subject] = (subjectCounts[subject] || 0) + 1;
      const topic = topicForQuestion(question, area, subject);
      topicCounts[topic.label] = (topicCounts[topic.label] || 0) + 1;
      const diff = difficultyKey(question.difficulty);
      const label = diff === 'facil' ? 'Fácil' : diff === 'media' ? 'Média' : diff === 'dificil' ? 'Difícil' : 'Sem classificação';
      difficultyCounts[label]++;
      if (hasVisualMaterial(question)) visualCount++;
      for (const skill of Array.isArray(question.skills) ? question.skills : []) if (normalize(skill)) skills.add(String(skill).trim());
      const source = [question.source?.name, question.source?.exam, question.source?.year].filter(Boolean).join(' · ');
      if (source) sources.add(source);
    }
  }
  return {
    target,
    selected: selected.reduce((sum, meta) => sum + meta.size, 0),
    subjects: subjectCounts,
    topics: topicCounts,
    difficulty: difficultyCounts,
    visual: visualCount,
    visualRatio: target ? Number((visualCount / target).toFixed(3)) : 0,
    distinctSkills: skills.size,
    distinctSources: sources.size,
    classifiedDifficulty: difficultyCounts['Fácil'] + difficultyCounts['Média'] + difficultyCounts['Difícil']
  };
}

function buildKnapsack(items, target, scores) {
  const dp = Array(target + 1).fill(null);
  dp[0] = { score: 0, items: [] };
  for (const meta of items) {
    for (let count = target; count >= meta.size; count--) {
      const previous = dp[count - meta.size];
      if (!previous) continue;
      const score = previous.score + (scores.get(meta) || 0);
      if (!dp[count] || score > dp[count].score) dp[count] = { score, items: [...previous.items, meta] };
    }
  }
  return dp;
}

/**
 * Selects exactly `target` questions while balancing the historical subject/topic
 * profile, labeled difficulty, visual material, skills and source variety.
 * Input units must already preserve shared text-base groups.
 */
export function selectStrategicEnemUnits(units, target, { area, getSubject }) {
  const metas = (units || []).filter(unit => Array.isArray(unit.questions) && unit.questions.length > 0)
    .map(unit => unitMeta(unit, area, getSubject))
    .filter(meta => meta.size <= target);
  const totalAvailable = metas.reduce((sum, meta) => sum + meta.size, 0);
  if (totalAvailable < target) return null;

  const skillFrequency = new Map();
  const sourceFrequency = new Map();
  for (const meta of metas) {
    for (const skill of meta.skills) skillFrequency.set(skill, (skillFrequency.get(skill) || 0) + 1);
    for (const source of meta.sources) sourceFrequency.set(source, (sourceFrequency.get(source) || 0) + 1);
  }
  const rarityScore = (set, frequency) => [...set].reduce((sum, value) => sum + 1 / Math.sqrt(Math.max(1, frequency.get(value) || 1)), 0);

  const subjectGroups = new Map();
  for (const meta of metas) {
    if (!subjectGroups.has(meta.subject)) subjectGroups.set(meta.subject, []);
    subjectGroups.get(meta.subject).push(meta);
  }
  const areaWeights = SUBJECT_WEIGHTS[area] || {};
  const subjectTargets = weightedApportion(target, [...subjectGroups].map(([id, items]) => ({
    id,
    weight: areaWeights[id] || 1,
    capacity: items.reduce((sum, item) => sum + item.size, 0)
  })));

  // Each subject is optimized separately, then a small outer dynamic program
  // combines them. This keeps the subject proportions close to the plan while
  // still finding an exact total if a shared-text group makes an ideal quota
  // mathematically unreachable.
  const subjectPlans = [];
  const difficultyTargetTotals = { facil: 0, media: 0, dificil: 0 };
  let visualTargetTotal = 0;
  for (const [subject, subjectUnits] of subjectGroups) {
    const desiredSubjectCount = subjectTargets.get(subject) || 0;
    const scores = new Map(subjectUnits.map(meta => [meta, 0]));

    const topicGroups = new Map();
    for (const meta of subjectUnits) {
      if (!topicGroups.has(meta.topicId)) topicGroups.set(meta.topicId, []);
      topicGroups.get(meta.topicId).push(meta);
    }
    const knownWeightSum = (TOPIC_PROFILES[area] || []).filter(profile => profile[1] === subject).reduce((sum, profile) => sum + profile[2], 0);
    const unknownTopicCount = [...topicGroups.values()].filter(items => !items[0].topicKnown).length;
    const unknownWeight = Math.max(0.05, knownWeightSum * 0.08 / Math.max(1, unknownTopicCount));
    const topicEntries = [...topicGroups].map(([id, items]) => ({
      id,
      weight: items[0].topicKnown ? items[0].topicWeight : unknownWeight,
      capacity: items.reduce((sum, item) => sum + item.size, 0)
    }));
    const topicTargets = weightedApportion(desiredSubjectCount, topicEntries);
    addMarginalScores(scores, topicGroups, topicTargets, 1.15, meta => meta.rankTopic);

    const difficultyGroups = new Map(['facil', 'media', 'dificil'].map(key => [key, subjectUnits.filter(meta => meta.difficulty === key)]));
    const knownDifficultyCapacity = [...difficultyGroups.values()].flat().reduce((sum, meta) => sum + meta.size, 0);
    let difficultyTargets = new Map();
    if (knownDifficultyCapacity) {
      const knownTarget = Math.min(desiredSubjectCount, knownDifficultyCapacity);
      difficultyTargets = weightedApportion(knownTarget, Object.entries(DIFFICULTY_WEIGHTS).map(([id, weight]) => ({
        id, weight, capacity: difficultyGroups.get(id).reduce((sum, item) => sum + item.size, 0)
      })));
      for (const key of ['facil', 'media', 'dificil']) difficultyTargetTotals[key] += difficultyTargets.get(key) || 0;
      addMarginalScores(scores, difficultyGroups, difficultyTargets, 0.95, meta => meta.rankDifficulty);
    }

    const visualGroups = new Map([
      ['visual', subjectUnits.filter(meta => meta.visual)],
      ['text', subjectUnits.filter(meta => !meta.visual)]
    ]);
    const visualTargets = weightedApportion(desiredSubjectCount, [
      { id: 'visual', weight: VISUAL_TARGET_RATIO, capacity: visualGroups.get('visual').reduce((sum, item) => sum + item.size, 0) },
      { id: 'text', weight: 1 - VISUAL_TARGET_RATIO, capacity: visualGroups.get('text').reduce((sum, item) => sum + item.size, 0) }
    ]);
    visualTargetTotal += visualTargets.get('visual') || 0;
    addMarginalScores(scores, visualGroups, visualTargets, 0.72, meta => meta.rankVisual);

    for (const meta of subjectUnits) {
      const skills = rarityScore(meta.skills, skillFrequency);
      const sources = rarityScore(meta.sources, sourceFrequency);
      scores.set(meta, (scores.get(meta) || 0) + skills * 0.12 + sources * 0.06 + meta.tie * 0.0001);
    }
    subjectPlans.push({
      subject,
      desired: desiredSubjectCount,
      dp: buildKnapsack(subjectUnits, target, scores)
    });
  }

  let combined = new Map([[0, { score: 0, items: [] }]]);
  for (const plan of subjectPlans) {
    const next = new Map();
    for (const [used, previous] of combined) {
      for (let count = 0; count <= target - used; count++) {
        const choice = plan.dp[count];
        if (!choice) continue;
        const subjectDeviationPenalty = Math.abs(count - plan.desired) * 24;
        const score = previous.score + choice.score - subjectDeviationPenalty;
        const total = used + count;
        const current = next.get(total);
        if (!current || score > current.score) next.set(total, { score, items: [...previous.items, ...choice.items] });
      }
    }
    combined = next;
  }
  const selectedMeta = combined.get(target)?.items;
  if (!selectedMeta) return null;
  const report = summarizeSelection(selectedMeta, target, area, getSubject);
  report.strategyVersion = ENEM_STRATEGY_VERSION;
  report.subjectTargets = Object.fromEntries(subjectTargets);
  report.targets = {
    difficulty: {
      Fácil: difficultyTargetTotals.facil,
      Média: difficultyTargetTotals.media,
      Difícil: difficultyTargetTotals.dificil
    },
    visual: visualTargetTotal
  };
  return { units: selectedMeta.map(meta => meta.unit), report };
}

/**
 * Interleaves the selected units inside an area. Shared text-base units stay
 * contiguous; subjects/topics/formats/difficulty levels are spread throughout.
 */
export function orderStrategicEnemUnits(units, { area, getSubject }) {
  const remaining = (units || []).map(unit => unitMeta(unit, area || unit.questions?.[0]?.area || '', getSubject));
  const ordered = [];
  const counts = { subject: new Map(), topic: new Map(), difficulty: new Map(), visual: new Map() };
  const lastSubjects = [], lastTopics = [], lastFormats = [];
  while (remaining.length) {
    let bestIndex = 0;
    let bestScore = -Infinity;
    for (let index = 0; index < remaining.length; index++) {
      const meta = remaining[index];
      let score = meta.tie * 0.00001;
      const subjectCount = counts.subject.get(meta.subject) || 0;
      const topicCount = counts.topic.get(meta.topicId) || 0;
      const diffCount = counts.difficulty.get(meta.difficulty) || 0;
      const format = meta.visual ? 'visual' : 'text';
      const formatCount = counts.visual.get(format) || 0;
      score -= subjectCount * 0.055;
      score -= topicCount * 0.10;
      score -= diffCount * 0.012;
      score -= formatCount * 0.008;
      if (lastSubjects[0] === meta.subject) score -= 0.65;
      if (lastSubjects[1] === meta.subject) score -= 0.25;
      if (lastTopics[0] === meta.topicId) score -= 0.90;
      if (lastFormats[0] === format) score -= 0.08;
      if (meta.shared) score += 0.025;
      if (score > bestScore) { bestScore = score; bestIndex = index; }
    }
    const [chosen] = remaining.splice(bestIndex, 1);
    ordered.push(chosen.unit);
    counts.subject.set(chosen.subject, (counts.subject.get(chosen.subject) || 0) + chosen.size);
    counts.topic.set(chosen.topicId, (counts.topic.get(chosen.topicId) || 0) + chosen.size);
    counts.difficulty.set(chosen.difficulty, (counts.difficulty.get(chosen.difficulty) || 0) + chosen.size);
    const format = chosen.visual ? 'visual' : 'text';
    counts.visual.set(format, (counts.visual.get(format) || 0) + chosen.size);
    lastSubjects.unshift(chosen.subject); lastSubjects.length = Math.min(2, lastSubjects.length);
    lastTopics.unshift(chosen.topicId); lastTopics.length = Math.min(1, lastTopics.length);
    lastFormats.unshift(format); lastFormats.length = Math.min(1, lastFormats.length);
  }
  return ordered;
}

export function getEnemTopicProfile(area) {
  return (TOPIC_PROFILES[area] || []).map(([id, subject, weight]) => ({ id, subject, weight }));
}
