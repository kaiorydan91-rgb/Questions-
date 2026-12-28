import { openDB, getAll, getAllStoresSnapshot, getChangesSnapshot, getOne, putRecord, deleteRecord, deleteRecords, writeBatch, writeQuestionMaintenanceBatch, replaceAllData, mergeAllData, getSetting, setSetting, countAll } from './db.js?v=1.15.0';
import { prepareQuestionImport, prepareQuestionImportFromArchive, mergeQuestion, normalizeSearch } from './importer.js?v=1.15.0';
import { readZip, writeZip, downloadBlob } from './zip.js?v=1.15.0';
import { ENEM_STRATEGY_VERSION, normalizeSelectedEnemAreas, selectStrategicEnemUnits, orderStrategicEnemUnits } from './enem-strategy.js?v=1.15.0';
import { deduplicateQuestionCommand } from './command-deduplicator.js?v=1.15.0';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
// Remove obsolete floating navigation markers left by older interface builds.
document.querySelectorAll('.nav-indicator, .nav-bubble, .nav-orb, .navigation-indicator, .floating-nav-indicator, .nav-active-indicator, .nav-marker, .active-nav-marker, .nav-active-marker, #navIndicator, #navBubble, #navMarker, [data-nav-indicator], [data-nav-bubble], [data-nav-marker]').forEach(element => element.remove());
const nowISO = () => new Date().toISOString();
const makeId = prefix => `${prefix}-${crypto.randomUUID()}`;
const STORES = ['questions', 'assets', 'assetBlobs', 'textBases', 'activities', 'answers', 'reviews', 'notes', 'collections', 'settings', 'imports', 'aliases', 'topics', 'changes'];
const DATA_STORES = STORES.filter(name => !['assetBlobs', 'changes'].includes(name));
const BANK_PAGE_SIZE = 30;
let sortedQuestionsSource = null;
let sortedQuestionsCache = [];
let activityTopicCache = { questions: null, topics: null, items: [], counts: new Map() };
let bankSearchTimer = null;
let librarySearchTimer = null;
let questionMapSource = null;
let questionByIdMap = new Map();
let textBaseMapSource = null;
let textBaseByIdMap = new Map();
let answerMapSource = null;
let answerByIdMap = new Map();
let assetImageObserver = null;
const assetLoadPromises = new Map();
const questionSearchCache = new WeakMap();
let activityNavigationFrame = null;
let activityNavigationScrollHandler = null;
let activityNavigationResizeHandler = null;
let activityQuestionObserver = null;
let activeNavigationQuestionId = null;
const SUBJECTS = {
  'Linguagens': ['Português', 'Literatura', 'Inglês', 'Espanhol', 'Artes', 'Educação Física'],
  'Ciências Humanas': ['História', 'Geografia', 'Filosofia', 'Sociologia'],
  'Ciências da Natureza': ['Biologia', 'Química', 'Física'],
  'Exatas': ['Matemática']
};
const TOPIC_CATALOG = {"Matemática":["Matemática Básica","Razão e Proporção","Porcentagem","Escala","Interpretação de Gráficos e Tabelas","Estatística","Média, Moda e Mediana","Função do 1º Grau","Função do 2º Grau","Geometria Plana","Geometria Espacial","Matemática Financeira","Probabilidade","Análise Combinatória","Trigonometria"],"Linguagens":["Interpretação de Texto","Gêneros Literários e Textuais","Estratégias Argumentativas","Variedades Linguísticas","Funções da Linguagem","Escolas Literárias","Linguagem Digital"],"Biologia":["Ecologia","Biomas","Fisiologia Humana","Metabolismo Energético","Citologia","Genética e Biotecnologia","Parasitologia","Bioquímica"],"Química":["Estudo da Matéria","Estrutura Atômica","Tabela Periódica","Funções Inorgânicas","Estequiometria","Solubilidade","Termoquímica","Cinética","Equilíbrio Químico","Eletroquímica","Química Orgânica","Isomeria","Reações Orgânicas","Química Ambiental","Separação de Misturas"],"Física":["Unidades de Medida","Movimento e Lançamentos","Dinâmica e Leis de Newton","Hidrostática","Trabalho e Energia","Termologia","Óptica Geométrica","Ondas","Eletrostática","Eletrodinâmica"],"Geografia":["Agricultura","Geografia Urbana","Geografia Populacional","Globalização","Cartografia","Estrutura da Terra","Fontes de Energia","Questão Ambiental","Atualidades"],"História do Brasil":["Expansão Mercantil","Grandes Navegações","Sistema Colonial","Expansão Territorial","Economia Mineradora","Processo de Independência","Segundo Reinado","República Oligárquica","Era Vargas","Regime Militar","Brasil Atual"],"História Geral":["Grécia Antiga","Civilização Romana","Sistema Feudal","Baixa Idade Média","Renascimento e Mercantilismo","Absolutismo e Revolução Industrial","Iluminismo e Independência dos EUA","Revolução Francesa","Era Napoleônica e Neocolonialismo","1ª e 2ª Guerra Mundial","Guerra Fria"],"Filosofia":["Escola Helenística","Escola Sofística","Aristóteles, Sócrates e Platão","Racionalismo Moderno","Kant e Nietzsche","Filosofia Medieval e Moderna"],"Sociologia":["Cidadania, Cultura e Educação","Política, Poder e Estado","Capitalismo","Economia e Sociedade","Indústria Cultural","Max Weber","Sociologia Contemporânea","O Mundo Globalizado"]};
const TOPIC_SUBJECTS = {
  'Matemática': ['Matemática'], 'Linguagens': ['Português','Literatura','Inglês','Espanhol','Artes','Educação Física'],
  'Biologia': ['Biologia'], 'Química': ['Química'], 'Física': ['Física'], 'Geografia': ['Geografia'],
  'História do Brasil': ['História'], 'História Geral': ['História'], 'Filosofia': ['Filosofia'], 'Sociologia': ['Sociologia']
};
const SUBJECT_AREAS = Object.fromEntries(Object.entries(SUBJECTS).flatMap(([area, subjects]) => subjects.map(subject => [subject, area])));
const ENEM_AREA_ORDER = ['Linguagens', 'Ciências Humanas', 'Ciências da Natureza', 'Exatas'];
const ENEM_DAY_PLANS = [
  { day: 1, areas: ['Linguagens', 'Ciências Humanas'], fullMinutes: 330 },
  { day: 2, areas: ['Ciências da Natureza', 'Exatas'], fullMinutes: 300 }
];
const SUBJECT_ALIASES = {
  'lingua portuguesa': 'Português', 'linguagem portuguesa': 'Português',
  'portugues brasileiro': 'Português', 'portugues e literatura': 'Português',
  'lingua inglesa': 'Inglês', 'english': 'Inglês', 'ingles lingua estrangeira': 'Inglês',
  'lingua espanhola': 'Espanhol', 'spanish': 'Espanhol', 'espanhol lingua estrangeira': 'Espanhol',
  'educacao fisica': 'Educação Física', 'educacao fisica e esportes': 'Educação Física',
  'historia geral': 'História', 'historia do brasil': 'História',
  'matematica e suas tecnologias': 'Matemática'
};
function canonicalSubject(value) {
  const key = normalizeSearch(value);
  if (!key) return '';
  const exact = Object.keys(SUBJECT_AREAS).find(subject => normalizeSearch(subject) === key);
  return exact || SUBJECT_ALIASES[key] || '';
}
function canonicalArea(value) {
  const key = normalizeSearch(value);
  const aliases = {
    'linguagens': 'Linguagens',
    'linguagens e suas tecnologias': 'Linguagens',
    'linguagens codigos e suas tecnologias': 'Linguagens',
    'linguagens e codigos e suas tecnologias': 'Linguagens',
    'linguagens, codigos e suas tecnologias': 'Linguagens',
    'linguagens e codigos': 'Linguagens',
    'ciencias humanas': 'Ciências Humanas',
    'ciencias humanas e suas tecnologias': 'Ciências Humanas',
    'ciencias humanas e sociais aplicadas': 'Ciências Humanas',
    'ciencias da natureza': 'Ciências da Natureza',
    'ciencias da natureza e suas tecnologias': 'Ciências da Natureza',
    'exatas': 'Exatas', 'matematica': 'Exatas',
    'matematica e suas tecnologias': 'Exatas'
  };
  return aliases[key] || SUBJECT_AREAS[canonicalSubject(value)] || '';
}
function questionSubject(question) {
  return canonicalSubject(question?.subject) || canonicalSubject(question?.area) || String(question?.subject || '');
}
function questionArea(question) {
  const subject = questionSubject(question);
  return SUBJECT_AREAS[subject] || canonicalArea(question?.area) || canonicalArea(question?.subject) || String(question?.area || '');
}
const HIGHLIGHT_PALETTE = [
  { id: 'gold', label: 'Dourado', hex: '#F0C96B' },
  { id: 'blue', label: 'Azul', hex: '#79B5E3' },
  { id: 'green', label: 'Verde', hex: '#83C9A1' },
  { id: 'violet', label: 'Violeta', hex: '#B9A0E5' },
  { id: 'pink', label: 'Rosa', hex: '#E7A2B7' },
  { id: 'orange', label: 'Laranja', hex: '#EBA66F' }
];
const AREA_HIGHLIGHT_DEFAULTS = {
  'Linguagens': '#F0C96B',
  'Ciências Humanas': '#79B5E3',
  'Ciências da Natureza': '#83C9A1',
  'Exatas': '#B9A0E5'
};
const DEFAULT_ACTIVITY_CONFIG = {
  correctionMode: 'end', correctionInterval: 5, showErrors: false,
  commentMode: 'available', navigationMode: 'free', timerEnabled: false,
  timerMinutes: 90, negativeScoring: false, questionOrder: 'strategic'
};
function normalizeActivityConfig(config = {}) {
  const mode = ['end', 'immediate', 'interval'].includes(config.correctionMode) ? config.correctionMode : 'end';
  return {
    ...DEFAULT_ACTIVITY_CONFIG,
    ...config,
    correctionMode: mode,
    correctionInterval: Math.min(100, Math.max(2, Number(config.correctionInterval) || 5)),
    commentMode: ['available', 'result', 'hidden'].includes(config.commentMode) ? config.commentMode : 'available',
    navigationMode: ['free', 'sequential'].includes(config.navigationMode) ? config.navigationMode : 'free',
    questionOrder: ['strategic', 'random'].includes(config.questionOrder) ? config.questionOrder : 'strategic'
  };
}
function readCorrectionConfig(modeId = 'correctionMode', intervalId = 'correctionInterval') {
  return normalizeActivityConfig({
    correctionMode: document.getElementById(modeId)?.value || 'end',
    correctionInterval: document.getElementById(intervalId)?.value || 5
  });
}
function activityConfigFromControls(prefix = '', strategy = 'saved-task') {
  const id = suffix => prefix ? `${prefix}${suffix}` : `${suffix[0].toLowerCase()}${suffix.slice(1)}`;
  const value = (suffix, fallback) => document.getElementById(id(suffix))?.value ?? fallback;
  const checked = (suffix, fallback = false) => document.getElementById(id(suffix))?.checked ?? fallback;
  return normalizeActivityConfig({
    ...DEFAULT_ACTIVITY_CONFIG,
    correctionMode: value('CorrectionMode', 'end'),
    correctionInterval: value('CorrectionInterval', 5),
    commentMode: value('CommentMode', 'available'),
    navigationMode: value('NavigationMode', 'free'),
    timerEnabled: Boolean(checked('TimerEnabled', false)),
    timerMinutes: Math.min(600, Math.max(1, Number(value('TimerMinutes', 90)) || 90)),
    negativeScoring: Boolean(checked('NegativeScoring', false)),
    strategy
  });
}
function activityConfigFromBuilder(strategy = 'saved-task') {
  return activityConfigFromControls('', strategy);
}
function renderTaskConfigFields(prefix = 'package', config = {}) {
  const value = { ...DEFAULT_ACTIVITY_CONFIG, ...config };
  return `<div class="task-correction-settings task-config-settings">
    <b>Correção</b>
    <label class="field-label">Momento da correção<select id="${prefix}CorrectionMode"><option value="end" ${value.correctionMode==='end'?'selected':''}>Somente ao final</option><option value="immediate" ${value.correctionMode==='immediate'?'selected':''}>Após cada questão</option><option value="interval" ${value.correctionMode==='interval'?'selected':''}>A cada X questões respondidas (automático)</option></select></label>
    <label class="field-label ${value.correctionMode==='interval'?'':'hidden'}" id="${prefix}CorrectionIntervalRow">Questões por correção<input id="${prefix}CorrectionInterval" type="number" min="2" max="100" value="${Math.min(100,Math.max(2,Number(value.correctionInterval)||5))}"/></label>
    <label class="field-label">Exibir comentários<select id="${prefix}CommentMode"><option value="available" ${value.commentMode==='available'?'selected':''}>Quando disponíveis</option><option value="result" ${value.commentMode==='result'?'selected':''}>Somente no resultado</option><option value="hidden" ${value.commentMode==='hidden'?'selected':''}>Não exibir comentários</option></select></label>
    <label class="field-label">Navegação<select id="${prefix}NavigationMode"><option value="free" ${value.navigationMode==='free'?'selected':''}>Livre</option><option value="sequential" ${value.navigationMode==='sequential'?'selected':''}>Sequencial</option></select></label>
    <label class="check-row"><input id="${prefix}TimerEnabled" type="checkbox" ${value.timerEnabled?'checked':''}/><span><b>Ativar cronômetro</b></span></label>
    <label class="field-label" id="${prefix}TimerDurationRow" style="opacity:${value.timerEnabled?'1':'.55'}">Tempo disponível (minutos)<input id="${prefix}TimerMinutes" type="number" min="1" max="600" value="${Math.min(600,Math.max(1,Number(value.timerMinutes)||90))}" ${value.timerEnabled?'':'disabled'}/></label>
    <label class="check-row"><input id="${prefix}NegativeScoring" type="checkbox" ${value.negativeScoring?'checked':''}/><span><b>Aplicar pontuação negativa</b></span></label>
  </div>`;
}
function getHighlightColorMap() {
  return state.data.settings?.find(item => item.key === 'highlightColors')?.value || {};
}
function getQuestionHighlightColor(question) {
  const subject = String(question?.subject || '').trim();
  const configured = getHighlightColorMap()[subject];
  if (configured && HIGHLIGHT_PALETTE.some(color => color.hex === configured)) return configured;
  const area = SUBJECT_AREAS[canonicalSubject(subject)] || canonicalArea(question?.area) || question?.area;
  return AREA_HIGHLIGHT_DEFAULTS[area] || '#F0C96B';
}
function answerCorrectionReleased(answer, config, final = false) {
  if (final) return true;
  const mode = config?.correctionMode || 'end';
  if (mode === 'immediate' || mode === 'interval') return Boolean(answer?.correctionReleased);
  return false;
}
function answerIsLocked(answer, config) {
  return Boolean(answerCorrectionReleased(answer, config));
}
const state = {
  db: null, data: {}, page: 'home', importDraft: null, currentActivity: null, activityResultReturnPage: null,
  activityAnswers: new Map(), activityTimer: null, activityStart: null, intervalCorrectionPromise: null, confirmationResolver: null,
  reviewFilter: 'due', assetUrls: new Map(), restoreDraft: null, restoreConflicts: [], restoreChoices: {}, bankPage: 1, pendingBackup: null, finishingActivityId: null,
  bankTab: 'packages', performancePeriod: 'all', performanceArea: '', performanceSubject: '', performanceTopic: '', importTaskDraft: null, selectedPackageKeys: new Set(),
  libraryTab: 'notes', librarySearch: '', librarySubject: '', librarySort: 'recent',
  activityFilters: { areas: [], subjects: [], topics: [], schemaV2Only: false },
  activityTopicPickerOpen: false, activityTopicSearch: '', longPressTimer: null, longPressFiredAt: 0, longPressPointerId: null
};

const COMMAND_DEDUP_SCAN_VERSION = 1;
const COMMAND_DEDUP_BATCH_SIZE = 12;
let commandDedupTaskHandle = null;
let commandDedupTaskRunning = false;
let commandDedupBulkLoaded = false;
let commandDedupBulkComplete = false;
let commandDedupBulkCursor = '';
let commandDedupBulkQueue = [];
const commandDedupTargetQueue = new Set();
let commandDedupPendingPersist = Promise.resolve();

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function safeAttr(value) { return escapeHTML(value).replace(/`/g, '&#96;'); }
function normalizeWebUrl(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
  } catch { return ''; }
}
function linkifyText(value) {
  const pattern = /(\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)|https?:\/\/[^\s<>"']+)/gi;
  return String(value ?? '').replace(pattern, (match, _all, markdownLabel, markdownUrl) => {
    const isMarkdownLink = Boolean(markdownUrl);
    const trailing = isMarkdownLink ? '' : (match.match(/[.,;:!?)}\]]+$/) || [''])[0];
    const rawUrl = isMarkdownLink ? markdownUrl : (trailing ? match.slice(0, -trailing.length) : match);
    const href = normalizeWebUrl(rawUrl);
    if (!href) return escapeHTML(match);
    let host = '';
    try { host = new URL(href).hostname.replace(/^www\./i, ''); } catch {}
    const label = markdownLabel ? escapeHTML(markdownLabel) : escapeHTML(host || 'link externo');
    return `<a class="content-link" href="${safeAttr(href)}" target="_blank" rel="noopener noreferrer" title="${safeAttr(href)}" aria-label="Abrir referência externa: ${safeAttr(host || 'link')}"><span aria-hidden="true">↗</span><span>${label}</span></a>${escapeHTML(trailing)}`;
  });
}
function richText(value) {
  return linkifyText(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\\\((.+?)\\\)/g, (_match, latex) => `<span class=\"inline-math\">${readableLatex(latex)}</span>`).replace(/\$([^$\n]+)\$/g, (_match, latex) => `<span class=\"inline-math\">${readableLatex(latex)}</span>`).replace(/\n/g, '<br>');
}
function questionStatementHTML(value) {
  // The label "Comando" should read as ordinary text, not as a highlighted heading.
  return richText(value).replace(/<strong>(\s*comando(?:\s+da\s+quest[aã]o)?\s*:?)<\/strong>/gi, '<span class="question-command">$1</span>');
}
function renderExternalReference(url, label = 'Abrir referência') {
  const href = normalizeWebUrl(url);
  if (!href) return '';
  let host = '';
  try { host = new URL(href).hostname.replace(/^www\./i, ''); } catch {}
  return `<a class="question-reference-link" href="${safeAttr(href)}" target="_blank" rel="noopener noreferrer"><span class="reference-link-icon" aria-hidden="true">↗</span><span class="reference-link-copy"><b>${escapeHTML(label)}</b><small>${escapeHTML(host || href)}</small></span></a>`;
}
function renderQuestionReferences(question) {
  const source = question.source && typeof question.source === 'object' ? question.source : {};
  const candidates = [
    { url: typeof question.source === 'string' ? question.source : '', label: 'Fonte da questão' },
    { url: source.url || source.link || source.href || source.sourceUrl || source.sourceURL, label: source.linkLabel || source.label || source.name || 'Fonte da questão' },
    { url: question.sourceUrl || question.sourceURL || question.sourceLink || question.referenceUrl, label: 'Fonte da questão' }
  ];
  for (const item of [...(Array.isArray(question.links) ? question.links : []), ...(Array.isArray(question.references) ? question.references : [])]) {
    if (typeof item === 'string') candidates.push({ url: item, label: 'Referência da questão' });
    else if (item && typeof item === 'object') candidates.push({ url: item.url || item.href || item.link, label: item.label || item.title || item.name || 'Referência da questão' });
  }
  const seen = new Set();
  const rendered = candidates.map(item => {
    const href = normalizeWebUrl(item.url);
    if (!href || seen.has(href)) return '';
    seen.add(href);
    return renderExternalReference(href, item.label);
  }).filter(Boolean);
  return rendered.length ? `<section class="question-references" aria-label="Fontes e links da questão"><div class="reference-section-label">FONTES E LINKS</div><div class="question-reference-list">${rendered.join('')}</div></section>` : '';
}
function formatDate(value, withTime = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pt-BR', withTime ? { dateStyle: 'short', timeStyle: 'short' } : { dateStyle: 'medium' }).format(date);
}
function timeAgoSeconds(start, end = Date.now()) { return Math.max(0, Math.floor((end - new Date(start).getTime()) / 1000)); }
function durationLabel(seconds) {
  const mins = Math.floor((seconds || 0) / 60);
  const hrs = Math.floor(mins / 60);
  return hrs ? `${hrs}h ${mins % 60}min` : `${mins}min`;
}
function toast(message, duration = 2800) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.remove('hidden');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => element.classList.add('hidden'), duration);
}
function openModal(title, body, footer = '', eyebrow = 'GRAFIA QUESTIONS') {
  $('#modalEyebrow').textContent = eyebrow;
  $('#modalTitle').textContent = title;
  $('#modalBody').innerHTML = body;
  $('#modalFooter').innerHTML = footer;
  $('#modalBackdrop').classList.remove('hidden');
  $('#modal').scrollTop = 0;
}
function closeModal() {
  $('#modal').classList.remove('task-builder-modal', 'confirmation-modal');
  $('#modalBackdrop').classList.add('hidden');
  unobserveAssetImages($('#modalBody'));
  $('#modalBody').innerHTML = '';
  $('#modalFooter').innerHTML = '';
  const pendingResolver = state.confirmationResolver;
  state.confirmationResolver = null;
  pendingResolver?.(false);
}
function resolveConfirmation(confirmed) {
  const resolver = state.confirmationResolver;
  state.confirmationResolver = null;
  closeModal();
  resolver?.(Boolean(confirmed));
}
function confirmDialog({
  title = 'Confirmar ação',
  message = 'Deseja continuar?',
  confirmLabel = 'Continuar',
  cancelLabel = 'Cancelar',
  danger = false,
  eyebrow = 'CONFIRMAÇÃO'
} = {}) {
  if (state.confirmationResolver) resolveConfirmation(false);
  return new Promise(resolve => {
    state.confirmationResolver = resolve;
    const safeMessage = escapeHTML(message).replace(/\n/g, '<br>');
    const icon = danger ? '!' : '?';
    const body = `<div class="confirmation-content"><span class="confirmation-icon ${danger ? 'danger' : ''}" aria-hidden="true">${icon}</span><div class="confirmation-copy"><p>${safeMessage}</p></div></div>`;
    const footer = `<button class="button secondary" type="button" data-action="resolve-confirmation" data-confirmed="false">${escapeHTML(cancelLabel)}</button><button class="button ${danger ? 'danger' : 'primary'}" type="button" data-action="resolve-confirmation" data-confirmed="true">${escapeHTML(confirmLabel)}</button>`;
    openModal(title, body, footer, eyebrow);
    $('#modal').classList.add('confirmation-modal');
    $('#modalFooter [data-confirmed="false"]')?.focus({ preventScroll: true });
  });
}

async function refreshData(render = true) {
  const pairs = await Promise.all(DATA_STORES.map(async name => [name, await getAll(state.db, name)]));
  state.data = Object.fromEntries(pairs);
  state.data.questions ||= [];
  state.data.assets ||= [];
  state.data.textBases ||= [];
  state.data.activities ||= [];
  state.data.answers ||= [];
  state.data.reviews ||= [];
  state.data.notes ||= [];
  state.data.collections ||= [];
  state.data.imports ||= [];
  state.data.aliases ||= [];
  state.data.topics ||= [];
  state.data.settings ||= [];
  // Repair classifications saved by earlier imports. The subject is authoritative,
  // so Portuguese and its aliases always resolve to Linguagens on existing devices too.
  const classificationRepairs = [];
  state.data.questions = state.data.questions.map(question => {
    const subject = questionSubject(question);
    const expectedArea = SUBJECT_AREAS[subject] || canonicalArea(question.area) || canonicalArea(question.subject);
    if (!expectedArea || (question.subject === subject && question.area === expectedArea)) return question;
    const corrected = { ...question, subject, area: expectedArea };
    classificationRepairs.push(corrected);
    return corrected;
  });
  if (classificationRepairs.length) {
    // Write in bounded batches so a large existing bank does not create one
    // oversized IndexedDB transaction during the first launch after updating.
    for (let index = 0; index < classificationRepairs.length; index += 250) {
      await writeBatch(state.db, { questions: classificationRepairs.slice(index, index + 250) });
    }
    questionMapSource = null;
    sortedQuestionsSource = null;
  }
  // The activity picker only exposes the fixed 100-topic catalog and topics
  // deliberately saved by the user. Legacy question-derived entries are purged.
  const savedTopics = state.data.topics.filter(isCustomTopic);
  const obsoleteTopicIds = state.data.topics.filter(topic => !isCustomTopic(topic)).map(topic => topic.id);
  if (obsoleteTopicIds.length) await deleteRecords(state.db, 'topics', obsoleteTopicIds);
  state.data.topics = savedTopics;
  activityTopicCache = { questions: null, topics: null, items: [], counts: new Map() };
  if (render) renderAll();
}
function questionById(id) {
  if (questionMapSource !== state.data.questions) {
    questionMapSource = state.data.questions;
    questionByIdMap = new Map(questionMapSource.map(question => [question.id, question]));
  }
  return questionByIdMap.get(id);
}
function textBaseById(id) {
  if (textBaseMapSource !== state.data.textBases) {
    textBaseMapSource = state.data.textBases;
    textBaseByIdMap = new Map(textBaseMapSource.map(item => [item.id, item]));
  }
  return textBaseByIdMap.get(id);
}
function answerById(id) {
  if (answerMapSource !== state.data.answers) {
    answerMapSource = state.data.answers;
    answerByIdMap = new Map(answerMapSource.map(answer => [answer.id, answer]));
  }
  return answerByIdMap.get(id);
}
function sortedQuestions() {
  if (sortedQuestionsSource !== state.data.questions) {
    sortedQuestionsSource = state.data.questions;
    sortedQuestionsCache = [...state.data.questions].sort((a, b) => (a.subject || '').localeCompare(b.subject || '') || (a.primaryTopic || '').localeCompare(b.primaryTopic || '') || a.id.localeCompare(b.id));
  }
  return sortedQuestionsCache;
}
function questionSearchText(question) {
  let value = questionSearchCache.get(question);
  if (value === undefined) {
    value = normalizeSearch([question.id, question.statement, question.primaryTopic, ...(question.secondaryTopics || []), ...(question.subtopics || []), question.subject, question.area, question.source?.name, question.source?.exam].join(' '));
    questionSearchCache.set(question, value);
  }
  return value;
}
function topicValues(question) {
  return [...new Set([question.primaryTopic, ...(question.secondaryTopics || []), ...(question.subtopics || [])]
    .map(value => String(value || '').trim()).filter(Boolean))];
}
function isCustomTopic(topic) {
  return Boolean(topic && (topic.custom === true || topic.source === 'custom') && String(topic.label || '').trim());
}

function answerActivityId(answer) {
  const explicit = String(answer?.activityId || '').trim();
  if (explicit) return explicit;
  const id = String(answer?.id || '');
  const separator = id.indexOf('::');
  return separator > 0 ? id.slice(0, separator) : '';
}
function answerQuestionId(answer) {
  const explicit = String(answer?.questionId ?? '').trim();
  if (explicit) return explicit;
  const id = String(answer?.id || '');
  const separator = id.indexOf('::');
  return separator > 0 ? id.slice(separator + 2) : '';
}
function completedAnswers() {
  const ids = new Set(state.data.activities.filter(item => item.status === 'completed').map(item => String(item.id)));
  return state.data.answers.filter(item => ids.has(answerActivityId(item)) && item.response !== '' && item.response != null && item.isCorrect != null);
}
function clearAssetUrlCache() {
  assetImageObserver?.disconnect();
  assetImageObserver = null;
  assetLoadPromises.clear();
  for (const url of state.assetUrls.values()) URL.revokeObjectURL(url);
  state.assetUrls.clear();
}

function pageNavigate(page) {
  if (!page) return;
  if (page !== 'activity' || state.currentActivity?.status !== 'running') unbindActivityNavigationSync();
  state.page = page;
  $$('.page').forEach(element => element.classList.toggle('active', element.dataset.pageId === page));
  $$('.nav-item[data-page]').forEach(element => element.classList.toggle('active', element.dataset.page === page));
  if (page === 'home') renderHome();
  if (page === 'bank') { state.bankTab = 'packages'; renderBank(); renderPackageHistory(); setBankTab('packages'); }
  if (page === 'activity') { if (state.currentActivity?.status === 'running') { renderSession(); startActivityTimer(); } else renderActivityBuilder(); }
  if (page === 'performance') { renderPerformance(); void refreshPerformanceSnapshot(); }
  if (page === 'reviews') renderReviews();
  if (page === 'library') renderLibrary();
  if (page === 'settings') renderSettings();
  $('#mainContent').focus({ preventScroll: true });
}

function renderAll() {
  $('#todayLabel').textContent = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date());
  // Only render the visible section. Other pages are rendered when opened.
  renderHome();
  if (state.page === 'bank') { renderBank(); renderPackageHistory(); setBankTab(state.bankTab); }
  if (state.page === 'activity') { if (state.currentActivity?.status === 'running') { renderSession(); startActivityTimer(); } else renderActivityBuilder(); }
  if (state.page === 'performance') renderPerformance();
  if (state.page === 'reviews') renderReviews();
  if (state.page === 'library') renderLibrary();
  if (state.page === 'settings') renderSettings();
  const running = state.data.activities.filter(item => item.status === 'running').sort((a,b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (running && !state.currentActivity) {
    state.currentActivity = running;
    loadActivityAnswers(running.id).then(() => {
      if (state.page === 'activity') { renderSession(); startActivityTimer(); }
    });
  }
}

function renderHome() {
  const questions = state.data.questions;
  const activities = state.data.activities.filter(item => item.status === 'completed');
  const answered = completedAnswers();
  const correct = answered.filter(item => item.isCorrect).length;
  const hasQuestions = questions.length > 0;
  $('#homeEmpty').classList.toggle('hidden', hasQuestions);
  $('#homePopulated').classList.toggle('hidden', !hasQuestions);
  $('#homeQuestionCount').textContent = questions.length.toLocaleString('pt-BR');
  $('#homeActivityCount').textContent = activities.length.toLocaleString('pt-BR');
  $('#homeAccuracy').textContent = answered.length ? `${Math.round(correct / answered.length * 100)}%` : '—';
  $('#areaQuestionTotal').textContent = `${questions.length} ${questions.length === 1 ? 'questão' : 'questões'}`;
  const areaCounts = new Map(ENEM_AREA_ORDER.map(area => [area, 0]));
  for (const question of questions) {
    const area = questionArea(question);
    if (areaCounts.has(area)) areaCounts.set(area, areaCounts.get(area) + 1);
  }
  $$('#homeAreas .area-card').forEach(card => {
    card.querySelector('strong').textContent = areaCounts.get(card.dataset.filterArea) || 0;
  });
  if (!answered.length && !activities.length) {
    $('#homePerformance').classList.remove('hidden');
    $('#homePerformanceData').classList.add('hidden');
  } else {
    $('#homePerformance').classList.add('hidden');
    $('#homePerformanceData').classList.remove('hidden');
    const recent = activities.slice().sort((a,b) => Date.parse(b.endedAt || b.createdAt) - Date.parse(a.endedAt || a.createdAt)).slice(0,3);
    const accuracyLabel = answered.length ? `${Math.round(correct / answered.length * 100)}%` : '—';
    const historyRows = recent.map(item => {
      const title = item.title || 'Atividade';
      return `<button class="compact-item compact-item-button" type="button" data-action="view-activity-result" data-id="${safeAttr(item.id)}" title="Abrir revisão da atividade" aria-label="Rever atividade ${safeAttr(title)}"><span><b>${escapeHTML(title)}</b><small>${formatDate(item.endedAt || item.createdAt)} · Abrir revisão ↗</small></span><strong>${item.result?.percentage ?? 0}%</strong></button>`;
    }).join('');
    $('#homePerformanceData').innerHTML = `<div class="metric-row"><div class="metric"><strong>${accuracyLabel}</strong><span>aproveitamento geral</span></div><div class="metric"><strong>${state.data.reviews.filter(r => r.status !== 'completed').length}</strong><span>revisões pendentes</span></div></div>${historyRows}`;
  }
}

function fillSubjectSelect(select, area = '') {
  if (!select) return;
  const selected = select.value;
  const available = area ? (SUBJECTS[area] || []) : Object.values(SUBJECTS).flat();
  select.innerHTML = `<option value="">Todas as matérias</option>${available.map(name => `<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('')}`;
  if (available.includes(selected)) select.value = selected;
}
function questionPreviewText(question) {
  if (question.contentBlocks?.length) {
    return escapeHTML(question.contentBlocks.map(block => block.text || (block.stanzas || []).flat().join(' ')).join(' ').slice(0, 220));
  }
  if (question.statement) return richText(question.statement);
  if (question.textBaseId) {
    const base = textBaseById(question.textBaseId);
    const preview = String(base?.content || (base?.blocks || []).map(block => [block.text, ...(block.stanzas || []).flat(), ...(block.items || []).map(item => item.text)].filter(Boolean).join(' ')).join(' ') || 'Material compartilhado').replace(/\s+/g, ' ').trim();
    return `<span class="shared-base-snippet">Texto-base compartilhado · ${escapeHTML(preview.slice(0, 180))}</span>`;
  }
  return '<span class="muted">Enunciado não informado</span>';
}

function renderBank() {
  fillSubjectSelect($('#filterSubject'), $('#filterArea').value);
  const search = normalizeSearch($('#bankSearch').value);
  const area = $('#filterArea').value;
  const subject = $('#filterSubject').value;
  const difficulty = $('#filterDifficulty').value;
  const type = $('#filterType').value;
  const onlyFavorites = $('#onlyFavorites').checked;
  const list = sortedQuestions().filter(q =>
    (!search || questionSearchText(q).includes(search)) && (!area || questionArea(q) === area) && (!subject || questionSubject(q) === subject) && (!difficulty || q.difficulty === difficulty) && (!type || q.type === type) && (!onlyFavorites || q.favorite)
  );
  const pageCount = Math.max(1, Math.ceil(list.length / BANK_PAGE_SIZE));
  state.bankPage = Math.min(state.bankPage, pageCount);
  const start = (state.bankPage - 1) * BANK_PAGE_SIZE;
  const visible = list.slice(start, start + BANK_PAGE_SIZE);
  $('#bankCount').textContent = `${list.length.toLocaleString('pt-BR')} ${list.length === 1 ? 'questão encontrada' : 'questões encontradas'}`;
  $('#bankEmpty').classList.toggle('hidden', state.data.questions.length > 0 || search || area || subject || difficulty || type || onlyFavorites);
  if (!list.length && state.data.questions.length) {
    $('#bankList').innerHTML = '<div class="glass-card empty-inline"><span class="empty-symbol">⌕</span><b>Nenhum resultado encontrado</b></div>';
    $('#bankPagination').innerHTML = '';
    return;
  }
  $('#bankList').innerHTML = visible.map(q => `<article class="question-row"><div class="question-number">${escapeHTML(String(q.sourceQuestionNumber || '•'))}</div><div><div class="question-meta"><span class="tag peach">${escapeHTML(questionSubject(q) || questionArea(q))}</span><span class="tag">${escapeHTML(q.primaryTopic || 'Sem assunto')}</span><span class="tag">${escapeHTML(q.difficulty || 'Sem nível')}</span>${hasExplanationContent(q) ? '<span class="tag">Comentada</span>' : '<span class="tag">Gabarito</span>'}${q.images?.length ? '<span class="tag">Imagem</span>' : ''}${(q.relatedSubjects||[]).map(item=>`<span class="tag">Interdisciplinar: ${escapeHTML(item)}</span>`).join('')}${q.classificationConfidence != null ? `<span class="tag">Classificação ${Math.round(q.classificationConfidence*100)}% confiança</span>` : ''}</div><h3>${escapeHTML(q.id)}</h3><p>${questionPreviewText(q)}</p>${renderQuestionReferences(q)}</div><div class="row-actions"><button class="icon-action ${q.favorite ? 'active' : ''}" data-action="favorite" data-id="${safeAttr(q.id)}" title="${q.favorite ? 'Remover favorita' : 'Favoritar'}">${q.favorite ? '★' : '☆'}</button><button class="icon-action" data-open-question="${safeAttr(q.id)}" title="Abrir questão">↗</button></div></article>`).join('');
  $('#bankPagination').innerHTML = pageCount > 1 ? `<span class="fine-print">Página ${state.bankPage} de ${pageCount}</span><div class="pagination-actions"><button class="button secondary" data-bank-page="${Math.max(1,state.bankPage-1)}" ${state.bankPage===1?'disabled':''}>Anterior</button><button class="button secondary" data-bank-page="${Math.min(pageCount,state.bankPage+1)}" ${state.bankPage===pageCount?'disabled':''}>Próxima</button></div>` : '';
}

function textBaseGroups(allQuestions = state.data.questions || []) {
  const groups = new Map();
  for (const question of allQuestions) {
    if (!question?.textBaseId) continue;
    if (!groups.has(question.textBaseId)) groups.set(question.textBaseId, []);
    groups.get(question.textBaseId).push(question);
  }
  return groups;
}
function sourceQuestionNumberValue(question) {
  const value = question?.sourceQuestionNumber;
  if (value == null || value === '') return null;
  const match = String(value).match(/\d+/);
  return match ? Number(match[0]) : null;
}
function sortQuestionsInsideTextBase(questions) {
  return [...questions].sort((a, b) => {
    const aNumber = sourceQuestionNumberValue(a), bNumber = sourceQuestionNumberValue(b);
    if (aNumber != null && bNumber != null && aNumber !== bNumber) return aNumber - bNumber;
    if (aNumber != null && bNumber == null) return -1;
    if (aNumber == null && bNumber != null) return 1;
    return 0;
  });
}
function textBaseDisplayContent(textBase, relatedQuestions = []) {
  const content = String(textBase?.content ?? '');
  const ordered = sortQuestionsInsideTextBase(relatedQuestions);
  const questionNumbers = ordered.map(sourceQuestionNumberValue);
  if (questionNumbers.length < 2 || questionNumbers.some(number => number == null)) return content;
  const lines = content.split(/\r?\n/);
  let end = lines.length;
  while (end > 0 && !lines[end - 1].trim()) end--;
  const start = end - questionNumbers.length;
  if (start < 0) return content;
  const markers = lines.slice(start, end).map(line => {
    const match = line.match(/^\s*(?:quest(?:ão|ao)\s*)?(\d+)\s*[.)\-:]?\s*$/i);
    return match ? Number(match[1]) : null;
  });
  // Remove only a trailing standalone number sequence that exactly duplicates the
  // original question numbers of this shared-text group. Never edit the stored text.
  if (markers.length !== questionNumbers.length || markers.some((number, index) => number !== questionNumbers[index])) return content;
  return lines.slice(0, start).join('\n').replace(/[\t \r\n]+$/, '');
}
function buildQuestionUnits(questions) {
  const units = [], byKey = new Map();
  for (const question of questions) {
    const key = question.textBaseId ? `text:${question.textBaseId}` : `question:${question.id}`;
    let unit = byKey.get(key);
    if (!unit) {
      unit = { key, textBaseId: question.textBaseId || null, questions: [], shared: false, weight: 1 };
      byKey.set(key, unit); units.push(unit);
    }
    unit.questions.push(question);
  }
  for (const unit of units) {
    if (unit.textBaseId) unit.questions = sortQuestionsInsideTextBase(unit.questions);
    unit.shared = Boolean(unit.textBaseId && unit.questions.length > 1);
    unit.weight = unit.shared ? 0.4 : 1;
  }
  return units;
}
function flattenQuestionUnits(units) { return units.flatMap(unit => unit.questions); }
function orderQuestionIdsWithTextBaseGroups(ids, universe = state.data.questions || []) {
  const universeById = new Map(universe.map(question => [question.id, question]));
  const requested = [...new Set((ids || []).map(String))].filter(id => universeById.has(id));
  if (!requested.length) return [];
  const selected = new Set(requested);
  const universeGroups = textBaseGroups(universe);
  for (const id of requested) {
    const question = universeById.get(id);
    if (!question?.textBaseId) continue;
    (universeGroups.get(question.textBaseId) || []).forEach(member => selected.add(member.id));
  }
  const selectedQuestions = requested.map(id => universeById.get(id)).filter(Boolean);
  // Add siblings before grouping; a text-base group is kept whole and internally ordered.
  for (const id of [...selected]) if (!requested.includes(id)) selectedQuestions.push(universeById.get(id));
  return flattenQuestionUnits(buildQuestionUnits(selectedQuestions)).map(question => question.id);
}
function keepOnlyCompleteTextBaseGroups(candidates, scopeIds = (state.data.questions || []).map(q => q.id)) {
  const candidateIds = new Set(candidates.map(question => String(question.id)));
  const scope = new Set((scopeIds || []).map(String));
  // Compare only with questions that belong to this task's source set. The old
  // implementation compared against the entire bank and discarded valid groups
  // whenever a sibling question lived in a different package.
  const scopedQuestions = (state.data.questions || []).filter(question => scope.has(String(question.id)));
  const groups = textBaseGroups(scopedQuestions);
  const blocked = new Set();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const memberIds = members.map(question => String(question.id));
    if (memberIds.some(id => !candidateIds.has(id))) memberIds.forEach(id => blocked.add(id));
  }
  return candidates.filter(question => !blocked.has(String(question.id)));
}
function weightedRandomUnits(units) {
  return units.map(unit => ({ unit, key: Math.pow(Math.random(), 1 / Math.max(.05, unit.weight || 1)) }))
    .sort((a, b) => b.key - a.key).map(item => item.unit);
}
function takeUnitsForQuestionCount(units, amount) {
  const selected = []; let count = 0;
  for (const unit of units) {
    if (count >= amount) break;
    selected.push(unit); count += unit.questions.length;
  }
  return selected;
}
function schemaV2QuestionIds(packageKeys = null) {
  const allowedKeys = Array.isArray(packageKeys) && packageKeys.length
    ? new Set(packageKeys.map(value => String(value)))
    : null;
  const ids = new Set();
  for (const record of state.data.imports || []) {
    if (!['2.0.0','3.0.0'].includes(String(record.packageSchemaVersion || ''))) continue;
    const recordKeys = [record.packageId, record.id].filter(Boolean).map(String);
    if (allowedKeys && !recordKeys.some(key => allowedKeys.has(key))) continue;
    for (const id of importRecordQuestionIds(record)) ids.add(String(id));
  }
  return ids;
}
function filterQuestionsBySchemaV2(questions, enabled = false, packageKeys = null) {
  if (!enabled) return Array.isArray(questions) ? questions : [];
  const ids = schemaV2QuestionIds(packageKeys);
  return (Array.isArray(questions) ? questions : []).filter(question => ids.has(String(question.id)));
}

function activitySchemaFilterEnabled(config = null) {
  return typeof config?.filters?.schemaV2Only === 'boolean'
    ? config.filters.schemaV2Only
    : Boolean(state.activityFilters.schemaV2Only);
}
function applyActivitySchemaFilter(ids, config = null) {
  const enabled = activitySchemaFilterEnabled(config);
  const sourceIds = (Array.isArray(ids) ? ids : []).map(String);
  if (!enabled) return sourceIds;
  const candidates = filterQuestionsBySchemaV2(sourceIds.map(id => questionById(id)).filter(Boolean), true);
  // Do not let a sibling from an unversioned/older package invalidate a valid
  // 2.0.0 group. The explicit schema-filtered set defines this task's universe.
  const completeGroups = keepOnlyCompleteTextBaseGroups(candidates, [...schemaV2QuestionIds()]);
  const allowed = new Set(completeGroups.map(question => String(question.id)));
  return sourceIds.filter(id => allowed.has(id));
}

function eligibleQuestions() {
  const { areas, subjects, topics } = state.activityFilters;
  const difficulty = $('#activityDifficulty').value;
  const includeSolved = $('#includeSolved').checked;
  const hasContentFilters = areas.length > 0 || subjects.length > 0;
  const normalizedTopics = topics.map(normalizeSearch).filter(Boolean);
  const completedActivityIds = new Set(state.data.activities.filter(item => item.status === 'completed').map(item => item.id));
  const answeredIds = new Set(state.data.answers.filter(a => completedActivityIds.has(a.activityId) && a.response !== '' && a.response != null && a.isCorrect != null).map(a => a.questionId));
  const dueIds = new Set(state.data.reviews.filter(r => r.status !== 'completed' && Date.parse(r.dueAt) <= Date.now()).map(r => r.questionId));
  const schemaV2Ids = state.activityFilters.schemaV2Only ? schemaV2QuestionIds() : null;
  const filtered = state.data.questions.filter(q => {
    const schemaMatch = !schemaV2Ids || schemaV2Ids.has(String(q.id));
    const areaMatch = !areas.length || areas.includes(questionArea(q));
    const subjectMatch = !subjects.length || subjects.includes(questionSubject(q));
    const contentMatch = !hasContentFilters || (areaMatch && subjectMatch);
    const questionTopics = topicValues(q).map(normalizeSearch);
    const topicMatch = !normalizedTopics.length || normalizedTopics.some(topic => questionTopics.some(value => value.includes(topic)));
    return schemaMatch && contentMatch && topicMatch && (!difficulty || q.difficulty === difficulty) && (includeSolved || !answeredIds.has(q.id));
  }).map(q => ({ ...q, isDue: dueIds.has(q.id) }));
  // When the schema filter is active, validate shared text-base groups only
  // against the schema-2.0.0 universe. Comparing with the entire bank used to
  // discard valid 2.0.0 questions whenever a sibling belonged to an older
  // package, which left the activity builder empty even though eligible items
  // existed.
  return state.activityFilters.schemaV2Only
    ? keepOnlyCompleteTextBaseGroups(filtered, [...schemaV2Ids])
    : filtered;
}
function buildActivityTopicCatalog() {
  const questions = state.data.questions || [];
  const topics = state.data.topics || [];
  if (activityTopicCache.questions === questions && activityTopicCache.topics === topics) return activityTopicCache.items;
  const catalog = new Map();
  const addCatalogTopic = (label, source, subjects = [], areas = []) => {
    const normalized = normalizeSearch(label);
    if (!normalized) return;
    const old = catalog.get(normalized) || { label, normalized, subjects: [], areas: [], source };
    old.subjects = [...new Set([...old.subjects, ...subjects])];
    old.areas = [...new Set([...old.areas, ...areas])];
    if (source === 'catalog' || old.source !== 'catalog') old.source = source;
    catalog.set(normalized, old);
  };
  // These are the 100 fixed topics supplied by the user. Imported questions
  // never add labels or subject/area associations to this list.
  for (const [discipline, labels] of Object.entries(TOPIC_CATALOG)) {
    const subjects = TOPIC_SUBJECTS[discipline] || [];
    const areas = [...new Set(subjects.map(subject => SUBJECT_AREAS[subject]).filter(Boolean))];
    for (const label of labels) addCatalogTopic(label, 'catalog', subjects, areas);
  }
  // Only explicitly saved custom topics are appended to the fixed catalog.
  for (const topic of topics) {
    if (!isCustomTopic(topic)) continue;
    const label = String(topic.label || '').trim();
    if (label) addCatalogTopic(label, 'custom', topic.subjects || [], topic.areas || []);
  }
  const counts = new Map();
  for (const question of questions) {
    for (const label of topicValues(question)) {
      const normalized = normalizeSearch(label);
      // Counts are metadata only: a question cannot create a catalog item.
      if (!catalog.has(normalized)) continue;
      let stat = counts.get(normalized);
      if (!stat) counts.set(normalized, stat = { total: 0, pairs: new Map() });
      stat.total++;
      const pair = `${questionArea(question) || ''}\u0000${questionSubject(question) || ''}`;
      stat.pairs.set(pair, (stat.pairs.get(pair) || 0) + 1);
    }
  }
  const items = [...catalog.values()].sort((a,b) => a.label.localeCompare(b.label, 'pt-BR'));
  activityTopicCache = { questions, topics, items, counts };
  return items;
}
function activityTopicOptions() {
  const selectedSubjects = state.activityFilters.subjects;
  const selectedAreas = state.activityFilters.areas;
  let options = buildActivityTopicCatalog();
  if (selectedSubjects.length) options = options.filter(item => !item.subjects.length || item.subjects.some(subject => selectedSubjects.includes(subject)));
  else if (selectedAreas.length) options = options.filter(item => !item.areas.length || item.areas.some(area => selectedAreas.includes(area)));
  const query = normalizeSearch(state.activityTopicSearch);
  if (query) options = options.filter(item => item.normalized.includes(query));
  return options;
}
function renderActivityTopicList() {
  const host = $('#activityTopicList');
  if (!host) return;
  const selected = new Set(state.activityFilters.topics.map(normalizeSearch));
  const options = activityTopicOptions();
  const rows = options.map(item => {
    const active = selected.has(item.normalized);
    const stats = activityTopicCache.counts.get(item.normalized);
    let matchCount = stats?.total || 0;
    const selectedSubjects = state.activityFilters.subjects;
    const selectedAreas = state.activityFilters.areas;
    if (stats && (selectedSubjects.length || selectedAreas.length)) {
      matchCount = 0;
      for (const [pair, amount] of stats.pairs) {
        const [pairArea, pairSubject] = pair.split('\u0000');
        if ((!selectedSubjects.length || selectedSubjects.includes(pairSubject)) && (!selectedAreas.length || selectedAreas.includes(pairArea))) matchCount += amount;
      }
    }
    const countLabel = matchCount ? `${matchCount} questões` : item.source === 'custom' ? 'personalizado' : 'catálogo';
    return `<label class="topic-choice ${active ? 'selected' : ''}"><input type="checkbox" data-toggle-activity-topic="${safeAttr(item.label)}" ${active ? 'checked' : ''}><span>${escapeHTML(item.label)}</span><small>${countLabel}</small></label>`;
  }).join('');
  const rawSearch = String(state.activityTopicSearch || '').trim();
  const normalizedSearch = normalizeSearch(rawSearch);
  const exactExists = normalizedSearch && buildActivityTopicCatalog().some(item => item.normalized === normalizedSearch);
  const saveAction = rawSearch && !exactExists
    ? `<button type="button" class="topic-save-custom" data-save-activity-topic="${safeAttr(rawSearch)}">＋ Salvar “${escapeHTML(rawSearch)}” como assunto personalizado</button>`
    : '';
  host.innerHTML = `${rows || (rawSearch ? '<div class="empty-inline topic-empty">Nenhum assunto correspondente.</div>' : '<div class="empty-inline topic-empty">Nenhum assunto disponível.</div>')}${saveAction}`;
  const count = state.activityFilters.topics.length;
  const summary = $('#activityTopicSummary');
  if (summary) summary.textContent = count ? `${count} assunto${count === 1 ? '' : 's'} selecionado${count === 1 ? '' : 's'}` : 'Nenhum assunto selecionado';
}

function renderSavedActivities() {
  const section = $('#savedActivitiesSection');
  if (!section) return;
  const saved = state.data.activities
    .filter(item => item.status === 'paused')
    .sort((a, b) => Date.parse(b.pausedAt || b.updatedAt || b.createdAt) - Date.parse(a.pausedAt || a.updatedAt || a.createdAt));
  section.classList.toggle('hidden', saved.length === 0);
  $('#savedActivitiesCount').textContent = String(saved.length);
  const answersByActivity = new Map();
  for (const answer of state.data.answers) {
    const activityId = answerActivityId(answer);
    const questionId = answerQuestionId(answer);
    if (!activityId || !questionId) continue;
    if (!answersByActivity.has(activityId)) answersByActivity.set(activityId, new Map());
    answersByActivity.get(activityId).set(questionId, answer);
  }
  $('#savedActivitiesList').innerHTML = saved.map(activity => {
    const questions = (activity.questionIds || []).map(questionById).filter(Boolean);
    const answersByQuestion = answersByActivity.get(activity.id) || new Map();
    const answered = questions.filter(question => responseIsComplete(question, answersByQuestion.get(question.id)?.response)).length;
    const partial = questions.filter(question => {
      const response = answersByQuestion.get(question.id)?.response;
      return response != null && String(response).trim() !== '' && !responseIsComplete(question, response);
    }).length;
    const total = questions.length;
    const started = answered + partial;
    const percentage = total ? Math.round(started / total * 100) : 0;
    const lastSaved = activity.pausedAt || activity.updatedAt || activity.createdAt;
    const progressLabel = `${answered} respondidas${partial ? ` · ${partial} parciais` : ''} · ${Math.max(0, total - started)} restantes`;
    return `<article class="saved-activity-item"><div class="saved-activity-main"><div class="saved-activity-heading"><b>${escapeHTML(activity.title || 'Atividade sem título')}</b><button class="icon-action activity-rename-button" data-action="edit-activity-title" data-id="${safeAttr(activity.id)}" title="Renomear atividade" aria-label="Renomear atividade">✎</button><span class="saved-activity-status">Salva</span></div><div class="saved-activity-meta"><span>${progressLabel} (${total} questões)</span><span>Salva em ${formatDate(lastSaved, true)}</span></div><div class="saved-activity-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage}"><i style="width:${percentage}%"></i></div></div><div class="saved-activity-actions"><button class="button small primary" data-action="resume-activity" data-id="${safeAttr(activity.id)}">Continuar</button><button class="button small secondary" data-action="delete-saved-activity" data-id="${safeAttr(activity.id)}">Excluir</button></div></article>`;
  }).join('');
}

let resolvedQuestionCache = { questions: null, answers: null, ids: new Set() };
function resolvedQuestionIds() {
  if (resolvedQuestionCache.questions === state.data.questions && resolvedQuestionCache.answers === state.data.answers) {
    return resolvedQuestionCache.ids;
  }
  const questionByIdMap = new Map((state.data.questions || []).map(question => [String(question.id), question]));
  const ids = new Set();
  for (const answer of state.data.answers || []) {
    const question = questionByIdMap.get(String(answer.questionId));
    if (question?.type === 'multiple_choice' && responseIsComplete(question, answer.response)) ids.add(String(answer.questionId));
  }
  resolvedQuestionCache = { questions: state.data.questions, answers: state.data.answers, ids };
  return ids;
}
function selectedEnemAreas() {
  // ENEM mode is area-driven: never infer areas from subjects or silently select all four.
  return normalizeSelectedEnemAreas(state.activityFilters.areas, ENEM_AREA_ORDER);
}
function isCancelledEnemQuestion(question) {
  const statusValues = [
    question?.status, question?.answerStatus, question?.gabaritoStatus,
    question?.answerState, question?.gabaritoState, question?.cancellationStatus
  ].filter(value => value != null).map(value => normalizeSearch(value));
  const cancelledStatus = statusValues.some(value => /anulad|cancelad|invalid/.test(value));
  const explicitFlag = [
    question?.cancelled, question?.canceled, question?.annulled,
    question?.isCancelled, question?.isCanceled, question?.isAnnulled,
    question?.answerCancelled, question?.gabaritoCancelled
  ].some(value => value === true || value === 1 || value === 'true');
  const answer = normalizeSearch(question?.answer);
  return cancelledStatus || explicitFlag || ['anulada', 'anulado', 'cancelada', 'cancelado', 'nula', 'nulo'].includes(answer);
}
function isEnemEligibleQuestion(question) {
  if (!question || question.type !== 'multiple_choice' || isCancelledEnemQuestion(question)) return false;
  if (normalizeSearch(questionSubject(question)) === normalizeSearch('Espanhol')) return false;
  const alternatives = question.alternatives && typeof question.alternatives === 'object' ? question.alternatives : {};
  const keys = Object.keys(alternatives).map(key => String(key).trim().toUpperCase());
  if (keys.length !== 5 || !['A', 'B', 'C', 'D', 'E'].every(key => keys.includes(key))) return false;
  const answer = String(question.answer || '').trim().toUpperCase();
  return keys.includes(answer);
}
function eligibleEnemQuestions(areas = selectedEnemAreas(), excludeSolved = true, questionUniverse = state.data.questions || [], schemaV2Only = false, packageKeys = null) {
  // ENEM mode uses only the selected areas. Subject, topic, difficulty, amount and
  // ordinary activity filters intentionally do not constrain a full exam. The
  // source universe can be restricted to an imported package without pulling in
  // sibling questions that are not part of that package.
  const selected = new Set((areas || []).filter(area => ENEM_AREA_ORDER.includes(area)));
  if (!selected.size) return [];
  const universe = filterQuestionsBySchemaV2(Array.isArray(questionUniverse) ? questionUniverse : [], schemaV2Only, packageKeys);
  const answeredIds = excludeSolved ? resolvedQuestionIds() : new Set();
  const candidates = universe.filter(question =>
    selected.has(questionArea(question)) &&
    isEnemEligibleQuestion(question) &&
    !answeredIds.has(String(question.id))
  );
  const eligible = keepOnlyCompleteTextBaseGroups(candidates, universe.map(question => question.id));
  const mixedAreaGroups = new Set();
  for (const members of textBaseGroups(eligible).values()) {
    const memberAreas = new Set(members.map(questionArea));
    const languageBuckets = new Set(members.filter(question => questionArea(question) === 'Linguagens').map(question => normalizeSearch(questionSubject(question)) === normalizeSearch('Inglês') ? 'ingles' : 'outras-linguagens'));
    if (memberAreas.size > 1 || languageBuckets.size > 1) members.forEach(question => mixedAreaGroups.add(String(question.id)));
  }
  return eligible.filter(question => !mixedAreaGroups.has(String(question.id)));
}
function selectExactEnemUnits(questions, target = 45) {
  const units = buildQuestionUnits(questions).filter(unit => unit.questions.every(question => questionArea(question) === questionArea(unit.questions[0])));
  const subjectBuckets = new Map();
  for (const unit of units) {
    const subject = questionSubject(unit.questions[0]) || questionArea(unit.questions[0]) || 'Outros';
    if (!subjectBuckets.has(subject)) subjectBuckets.set(subject, []);
    subjectBuckets.get(subject).push(unit);
  }
  const keys = randomize([...subjectBuckets.keys()]);
  for (const key of keys) subjectBuckets.set(key, randomize(subjectBuckets.get(key)));
  const orderedUnits = [];
  let hasItems = true;
  while (hasItems) {
    hasItems = false;
    for (const key of keys) {
      const bucket = subjectBuckets.get(key);
      if (bucket.length) { orderedUnits.push(bucket.shift()); hasItems = true; }
    }
  }
  const combinations = Array(target + 1).fill(null);
  combinations[0] = [];
  for (const unit of orderedUnits) {
    const size = unit.questions.length;
    if (size > target) continue;
    for (let total = target; total >= size; total--) {
      if (combinations[total] === null && combinations[total - size] !== null) {
        combinations[total] = [...combinations[total - size], unit];
      }
    }
  }
  return combinations[target];
}
function requiresEnemEnglishSplit(areas = selectedEnemAreas()) {
  // The full Linguagens area in the ENEM contains five foreign-language items.
  // Spanish is intentionally excluded in this personal bank, so the quota uses English.
  return (areas || []).includes('Linguagens');
}
function enemEnglishSplitCounts(questions) {
  const languageQuestions = questions.filter(question => questionArea(question) === 'Linguagens');
  return {
    english: languageQuestions.filter(question => normalizeSearch(questionSubject(question)) === normalizeSearch('Inglês')).length,
    other: languageQuestions.filter(question => normalizeSearch(questionSubject(question)) !== normalizeSearch('Inglês')).length
  };
}
function renderEnemBuilder(availableQuestions = null) {
  const button = $('#createActivity');
  const modeToggle = $('#enemModeToggle');
  if (!button || !modeToggle) return;
  const enemMode = modeToggle.checked;
  const standardFields = [
    '#activitySubjectsField', '#activityTopicsField', '#activityDifficultyField',
    '#activityStrategyField', '#activityAmountField', '#activityEligibilityField'
  ];
  standardFields.forEach(selector => $(selector)?.classList.toggle('hidden', enemMode));
  $('#activityExperienceCard')?.classList.toggle('hidden', enemMode);
  $('.activity-layout')?.classList.toggle('enem-mode-active', enemMode);
  $('#enemModeHint')?.classList.toggle('hidden', !enemMode);
  $('#enemCustomization')?.classList.toggle('hidden', !enemMode);
  const enemTimerEnabled = $('#enemTimerEnabled')?.checked !== false;
  ['#enemDay1Minutes', '#enemDay2Minutes'].forEach(selector => { const input = $(selector); if (input) input.disabled = !enemTimerEnabled; });
  $('#enemCorrectionIntervalRow')?.classList.toggle('hidden', $('#enemCorrectionMode')?.value !== 'interval');

  if (!enemMode) {
    const count = availableQuestions?.length ?? eligibleQuestions().length;
    button.textContent = 'Criar atividade ↗';
    button.disabled = count === 0;
    return;
  }

  const areas = selectedEnemAreas();
  const excludeSolved = $('#enemExcludeSolved')?.checked !== false;
  const pool = eligibleEnemQuestions(areas, excludeSolved, state.data.questions || [], state.activityFilters.schemaV2Only);
  const counts = Object.fromEntries(areas.map(area => [area, pool.filter(question => questionArea(question) === area).length]));
  const missing = areas.filter(area => counts[area] < 45);
  const languageSplit = requiresEnemEnglishSplit(areas) ? enemEnglishSplitCounts(pool) : null;
  const languageMissing = Boolean(languageSplit && (languageSplit.english < 5 || languageSplit.other < 40));
  const targetCount = areas.length * 45;
  $('#eligibleCount').textContent = areas.length
    ? `${targetCount} questões na prova · ${areas.length} ${areas.length === 1 ? 'área' : 'áreas'}`
    : 'Selecione ao menos uma área';
  const missingLabels = missing.map(area => `${area} ${counts[area] || 0}/45`);
  if (languageMissing) missingLabels.push(`Linguagens: Inglês ${languageSplit.english}/5 e demais ${languageSplit.other}/40`);
  $('#eligibleHint').textContent = !areas.length
    ? 'A prova será montada somente com as áreas marcadas.'
    : missingLabels.length
      ? `Banco insuficiente: ${missingLabels.join(' · ')}`
      : `Distribuição estratégica pronta · ${excludeSolved ? 'questões resolvidas excluídas' : 'questões resolvidas permitidas'}${state.activityFilters.schemaV2Only ? ' · somente schema 2.0.0/3.0.0' : ''}`;
  button.textContent = areas.length ? `Montar prova ENEM · ${targetCount} questões ↗` : 'Selecione as áreas';
  button.disabled = !areas.length || missing.length > 0 || languageMissing;
}

async function createEnemExamTasks({
  questionUniverse = state.data.questions || [],
  areas = selectedEnemAreas(),
  excludeSolved = $('#enemExcludeSolved')?.checked !== false,
  source = null,
  sourceName = '',
  schemaV2Only = state.activityFilters.schemaV2Only,
  sourcePackageKeys = null,
  timerEnabled = true,
  day1Minutes = 330,
  day2Minutes = 300,
  correctionMode = 'end',
  correctionInterval = 5,
  commentMode = 'available',
  navigationMode = 'free',
  questionOrder = 'strategic'
} = {}) {
  const selectedAreas = normalizeSelectedEnemAreas(areas, ENEM_AREA_ORDER);
  if (!selectedAreas.length) {
    toast('Selecione ao menos uma área para montar a prova ENEM.');
    return false;
  }
  const universe = Array.isArray(questionUniverse) ? questionUniverse : [];
  const pool = eligibleEnemQuestions(selectedAreas, excludeSolved, universe, schemaV2Only, sourcePackageKeys);
  const counts = Object.fromEntries(selectedAreas.map(area => [area, pool.filter(question => questionArea(question) === area).length]));
  const missing = selectedAreas.filter(area => counts[area] < 45);
  const languageSplit = requiresEnemEnglishSplit(selectedAreas) ? enemEnglishSplitCounts(pool) : null;
  const languageMissing = Boolean(languageSplit && (languageSplit.english < 5 || languageSplit.other < 40));
  if (missing.length || languageMissing) {
    const rows = selectedAreas.map(area => `<div class="enem-availability-row"><span>${escapeHTML(area)}</span><b>${counts[area]}/45</b></div>`).join('');
    const languageInfo = languageSplit ? `<p>Distribuição de Linguagens: Inglês ${languageSplit.english}/5 · demais matérias ${languageSplit.other}/40.</p>` : '';
    const solvedInfo = excludeSolved ? 'Questões já resolvidas foram excluídas.' : 'Questões já resolvidas podem ser reutilizadas.';
    openModal('Banco insuficiente para esta prova', `<p>São necessárias 45 questões elegíveis por área selecionada. Nenhuma tarefa foi criada.</p><div class="enem-availability-list">${rows}</div>${languageInfo}<p class="fine-print">${solvedInfo} Questões de Espanhol, discursivas, sem cinco alternativas válidas ou com gabarito anulado não entram. ${sourceName ? `Origem: ${escapeHTML(sourceName)}.` : ''}</p>`, '<button class="button primary" data-action="close-modal">Fechar</button>', 'PROVA ENEM');
    return false;
  }
  const selectedByArea = new Map();
  const strategyByArea = new Map();
  const impossible = [];
  const createStrategicPlan = (questions, target, area) => {
    const selection = selectStrategicEnemUnits(buildQuestionUnits(questions), target, {
      area, getSubject: questionSubject
    });
    if (!selection) return null;
    return {
      units: questionOrder === 'random'
        ? randomize(orderStrategicEnemUnits(selection.units, { area, getSubject: questionSubject }))
        : orderStrategicEnemUnits(selection.units, { area, getSubject: questionSubject }),
      report: selection.report
    };
  };
  for (const area of selectedAreas) {
    const areaQuestions = pool.filter(question => questionArea(question) === area);
    let selectedUnits = null;
    let reports = [];
    if (area === 'Linguagens' && requiresEnemEnglishSplit(selectedAreas)) {
      const english = areaQuestions.filter(question => normalizeSearch(questionSubject(question)) === normalizeSearch('Inglês'));
      const other = areaQuestions.filter(question => normalizeSearch(questionSubject(question)) !== normalizeSearch('Inglês'));
      const englishPlan = createStrategicPlan(english, 5, area);
      const otherPlan = createStrategicPlan(other, 40, area);
      if (englishPlan && otherPlan) {
        selectedUnits = [...englishPlan.units, ...otherPlan.units];
        reports = [englishPlan.report, otherPlan.report];
      }
    } else {
      const plan = createStrategicPlan(areaQuestions, 45, area);
      if (plan) {
        selectedUnits = plan.units;
        reports = [plan.report];
      }
    }
    if (!selectedUnits) impossible.push(area);
    else {
      selectedByArea.set(area, flattenQuestionUnits(selectedUnits).map(question => question.id));
      strategyByArea.set(area, reports);
    }
  }
  if (impossible.length) {
    openModal('Não foi possível fechar a distribuição', `<p>Há pelo menos 45 questões em algumas áreas, mas os grupos de texto-base compartilhado impedem fechar exatamente 45 em: <b>${impossible.map(escapeHTML).join(', ')}</b>.</p><p class="fine-print">Nenhuma tarefa foi criada. Os grupos de texto-base foram preservados sem divisão. ${sourceName ? `Origem: ${escapeHTML(sourceName)}.` : ''}</p>`, '<button class="button primary" data-action="close-modal">Fechar</button>', 'PROVA ENEM');
    return false;
  }
  const examId = makeId('enem');
  const stamp = nowISO();
  const tasks = [];
  for (const plan of ENEM_DAY_PLANS) {
    const dayAreas = plan.areas.filter(area => selectedAreas.includes(area));
    if (!dayAreas.length) continue;
    const dayIds = dayAreas.flatMap(area => selectedByArea.get(area) || []);
    const ids = orderQuestionIdsWithTextBaseGroups(dayIds, universe);
    const questionCount = dayAreas.length * 45;
    const fullDayMinutes = plan.day === 1 ? day1Minutes : day2Minutes;
    const timerMinutes = Math.min(600, Math.max(1, Math.round((Number(fullDayMinutes) || plan.fullMinutes) * dayAreas.length / 2)));
    const title = sourceName
      ? `Prova ENEM · ${sourceName} · ${plan.day}º dia`
      : `Prova ENEM · ${plan.day}º dia`;
    tasks.push({
      id: makeId('activity'), title: title.slice(0, 100), questionIds: ids,
      status: 'pending', createdAt: stamp,
      source: { type: 'enem', examId, day: plan.day, totalDays: 2, areas: dayAreas, ...(source ? { origin: source } : {}) },
      config: normalizeActivityConfig({
        ...DEFAULT_ACTIVITY_CONFIG,
        correctionMode, correctionInterval, commentMode, navigationMode,
        timerEnabled: Boolean(timerEnabled), timerMinutes, negativeScoring: false, strategy: 'enem-strategic',
        exam: { type: 'enem', examId, day: plan.day, totalDays: 2, areas: dayAreas, questionCount, excludeSolved, schemaV2Only: Boolean(schemaV2Only), questionOrder, strategyVersion: ENEM_STRATEGY_VERSION, strategyReport: dayAreas.map(area => ({ area, segments: strategyByArea.get(area) || [] })) }
      }),
      schemaVersion: 1
    });
  }
  await pauseRunningActivityForTaskSwitch();
  for (const task of tasks) await putRecord(state.db, 'activities', task);
  await refreshData();
  pageNavigate('activity');
  const total = selectedAreas.length * 45;
  toast(`Prova ENEM criada: ${total} questões em ${tasks.length} ${tasks.length === 1 ? 'dia' : 'dias'}.`);
  return true;
}

function renderActivityBuilder() {
  renderPendingTasks();
  renderSavedActivities();
  if (state.currentActivity?.status === 'running') {
    $('.activity-layout').classList.add('hidden');
    $('#activityNoQuestions').classList.add('hidden');
    $('#activitySession').classList.remove('hidden');
    return;
  }
  $('.activity-layout').classList.remove('hidden');
  $('#activitySession').classList.add('hidden');
  const available = eligibleQuestions();
  $('#eligibleCount').textContent = `${available.length} ${available.length === 1 ? 'questão elegível' : 'questões elegíveis'}`;
  const schemaEnabled = Boolean(state.activityFilters.schemaV2Only);
  const schemaIds = schemaEnabled ? schemaV2QuestionIds() : null;
  $('#eligibleHint').textContent = !available.length && schemaEnabled
    ? (!schemaIds.size
      ? 'Nenhum pacote schema 2.0.0 ou 3.0.0 foi identificado. Reimporte um pacote estruturado para usar este filtro.'
      : 'Nenhuma questão 2.0.0/3.0.0 corresponde aos filtros atuais ou aos critérios de texto-base.')
    : '';
  $('#createActivity').disabled = available.length === 0;
  $('#activityNoQuestions').classList.toggle('hidden', state.data.questions.length > 0);
  const schemaToggle = $('#activitySchemaV2Only');
  if (schemaToggle) schemaToggle.checked = Boolean(state.activityFilters.schemaV2Only);
  $('#activityAreaFilters').innerHTML = Object.keys(SUBJECTS).map(area => `<button type="button" class="filter-chip ${state.activityFilters.areas.includes(area) ? 'selected' : ''}" data-activity-area="${safeAttr(area)}" aria-pressed="${state.activityFilters.areas.includes(area)}">${escapeHTML(area)}</button>`).join('');
  $('#activitySubjectFilters').innerHTML = Object.values(SUBJECTS).flat().map(subject => `<button type="button" class="filter-chip ${state.activityFilters.subjects.includes(subject) ? 'selected' : ''}" data-activity-subject="${safeAttr(subject)}" aria-pressed="${state.activityFilters.subjects.includes(subject)}">${escapeHTML(subject)}</button>`).join('');
  const picker = $('#activityTopicPicker');
  if (picker) picker.classList.toggle('hidden', !state.activityTopicPickerOpen);
  const toggle = $('#toggleActivityTopicPicker');
  if (toggle) toggle.setAttribute('aria-expanded', String(state.activityTopicPickerOpen));
  const search = $('#activityTopicSearch');
  if (search && search.value !== state.activityTopicSearch) search.value = state.activityTopicSearch;
  $('#selectedActivityTopics').innerHTML = state.activityFilters.topics.map(topic => `<button type="button" class="selected-topic" data-remove-activity-topic="${safeAttr(topic)}"><span>${escapeHTML(topic)}</span><b aria-hidden="true">×</b></button>`).join('');
  renderActivityTopicList();
  const correctionMode = $('#correctionMode')?.value || 'end';
  $('#correctionIntervalRow')?.classList.toggle('hidden', correctionMode !== 'interval');
  $('#timerMinutes').disabled = !$('#timerEnabled').checked;
  $('#timerDurationRow').style.opacity = $('#timerEnabled').checked ? '1' : '.55';
  renderEnemBuilder(available);
}
function toggleActivityTopic(value, checked = null) {
  const topic = String(value || '').trim();
  if (!topic) return;
  const normalized = normalizeSearch(topic);
  const exists = state.activityFilters.topics.some(item => normalizeSearch(item) === normalized);
  const shouldAdd = checked == null ? !exists : Boolean(checked);
  if (shouldAdd && !exists) state.activityFilters.topics.push(topic);
  if (!shouldAdd && exists) state.activityFilters.topics = state.activityFilters.topics.filter(item => normalizeSearch(item) !== normalized);
  $('#selectedActivityTopics').innerHTML = state.activityFilters.topics.map(item => `<button type="button" class="selected-topic" data-remove-activity-topic="${safeAttr(item)}"><span>${escapeHTML(item)}</span><b aria-hidden="true">×</b></button>`).join('');
  renderActivityTopicList();
  renderEligibleActivityCount();
}
async function saveCustomActivityTopic(value) {
  const label = String(value || '').trim().replace(/\s+/g, ' ');
  if (!label) return;
  const normalized = normalizeSearch(label);
  if (!normalized) return;
  const existingCatalogItem = buildActivityTopicCatalog().find(item => item.normalized === normalized);
  if (existingCatalogItem) {
    state.activityTopicSearch = '';
    const search = $('#activityTopicSearch'); if (search) search.value = '';
    toggleActivityTopic(existingCatalogItem.label, true);
    renderActivityTopicList();
    return;
  }
  const existing = (state.data.topics || []).find(item => isCustomTopic(item) && item.normalized === normalized);
  const selectedSubjects = state.activityFilters.subjects;
  const selectedAreas = new Set(state.activityFilters.areas);
  for (const subject of selectedSubjects) if (SUBJECT_AREAS[subject]) selectedAreas.add(SUBJECT_AREAS[subject]);
  const subjects = [...new Set([...(existing?.subjects || []), ...selectedSubjects])];
  const areas = [...new Set([...(existing?.areas || []), ...selectedAreas])];
  const stamp = nowISO();
  const record = {
    ...(existing || {}),
    id: existing?.id || `custom-${normalized}`,
    normalized,
    label: existing?.label || label,
    custom: true,
    source: 'custom',
    subjects,
    areas,
    createdAt: existing?.createdAt || stamp,
    updatedAt: stamp
  };
  await putRecord(state.db, 'topics', record);
  state.data.topics = [...(state.data.topics || []).filter(item => item.id !== record.id), record];
  activityTopicCache = { questions: null, topics: null, items: [], counts: new Map() };
  state.activityTopicSearch = '';
  const search = $('#activityTopicSearch'); if (search) search.value = '';
  toggleActivityTopic(record.label, true);
  renderActivityTopicList();
  toast('Assunto personalizado salvo.');
}
function renderEligibleActivityCount() {
  const available = eligibleQuestions();
  $('#eligibleCount').textContent = `${available.length} ${available.length === 1 ? 'questão elegível' : 'questões elegíveis'}`;
  const schemaEnabled = Boolean(state.activityFilters.schemaV2Only);
  const schemaIds = schemaEnabled ? schemaV2QuestionIds() : null;
  $('#eligibleHint').textContent = !available.length && schemaEnabled
    ? (!schemaIds.size
      ? 'Nenhum pacote schema 2.0.0 ou 3.0.0 foi identificado. Reimporte um pacote estruturado para usar este filtro.'
      : 'Nenhuma questão 2.0.0/3.0.0 corresponde aos filtros atuais ou aos critérios de texto-base.')
    : '';
  $('#createActivity').disabled = available.length === 0;
  renderEnemBuilder(available);
}

function getQuestionAmount(availableCount) {
  const selected = $('.choice-pills button.selected')?.dataset.value || '10';
  if (selected === 'custom') return Math.min(500, Math.max(1, Number($('#customAmount').value) || 1));
  return Math.min(Number(selected), availableCount);
}
function randomize(items) { const list = [...items]; for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; }
async function makeActivity() {
  const storedActivities = await getAll(state.db, 'activities');
  state.data.activities = storedActivities;
  const alreadyRunning = storedActivities.filter(item => item.status === 'running').sort((a,b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];
  if (alreadyRunning) {
    closeModal();
    state.currentActivity = alreadyRunning;
    await loadActivityAnswers(alreadyRunning.id);
    pageNavigate('activity');
    startActivityTimer();
    toast('Há uma atividade em andamento. Retome-a antes de iniciar outra.');
    return;
  }
  const candidates = eligibleQuestions();
  if (!candidates.length) return toast('Não há questões elegíveis com esses filtros.');
  const amount = getQuestionAmount(candidates.length);
  if (amount > candidates.length) toast(`A quantidade foi ajustada para ${candidates.length} questões.`);
  let selected = [];
  const strategy = $('#activityStrategy').value;
  const units = buildQuestionUnits(candidates);
  let selectedUnits = [];
  if (strategy === 'balanced') {
    const buckets = new Map();
    weightedRandomUnits(units).forEach(unit => {
      const key = unit.questions[0]?.subject || unit.questions[0]?.area || 'Outros';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(unit);
    });
    while (selectedUnits.reduce((sum, unit) => sum + unit.questions.length, 0) < amount && [...buckets.values()].some(bucket => bucket.length)) {
      for (const bucket of buckets.values()) if (bucket.length && selectedUnits.reduce((sum, unit) => sum + unit.questions.length, 0) < amount) selectedUnits.push(bucket.shift());
    }
  } else if (strategy === 'weakness') {
    const scores = await computeQuestionAccuracy();
    const ranked = [...units].sort((a, b) => {
      const avg = unit => unit.questions.reduce((sum, q) => sum + (scores.get(q.id)?.accuracy ?? 1), 0) / unit.questions.length;
      const difference = avg(a) - avg(b);
      return difference || (b.weight - a.weight);
    });
    selectedUnits = ranked.every(unit => unit.questions.every(q => !scores.has(q.id)))
      ? takeUnitsForQuestionCount(weightedRandomUnits(units), amount)
      : takeUnitsForQuestionCount(ranked, amount);
  } else if (strategy === 'review') {
    const dueUnits = units.filter(unit => unit.questions.some(q => q.isDue)).sort((a,b) => Number(a.shared) - Number(b.shared));
    selectedUnits = takeUnitsForQuestionCount(dueUnits, amount);
    if (selectedUnits.reduce((sum, unit) => sum + unit.questions.length, 0) < amount) {
      const selectedKeys = new Set(selectedUnits.map(unit => unit.key));
      selectedUnits = [...selectedUnits, ...takeUnitsForQuestionCount(weightedRandomUnits(units.filter(unit => !selectedKeys.has(unit.key))), amount - selectedUnits.reduce((sum, unit) => sum + unit.questions.length, 0))];
    }
  } else selectedUnits = takeUnitsForQuestionCount(weightedRandomUnits(units), amount);
  selected = flattenQuestionUnits(selectedUnits);
  if (!selected.length) return toast('Não foi possível montar a atividade.');
  if (selected.length > amount) toast(`A atividade foi ajustada para ${selected.length} questões para preservar os textos compartilhados.`);
  const activity = {
    id: makeId('activity'), title: `Atividade · ${new Date().toLocaleDateString('pt-BR')}`,
    questionIds: selected.map(q => q.id), status: 'running', createdAt: nowISO(), startedAt: nowISO(), activeSince: nowISO(), elapsedSecs: 0,
    config: {
      ...activityConfigFromBuilder(strategy),
      filters: { areas: [...state.activityFilters.areas], subjects: [...state.activityFilters.subjects], topics: [...state.activityFilters.topics], difficulty: $('#activityDifficulty').value, schemaV2Only: Boolean(state.activityFilters.schemaV2Only) },
      includeSolved: Boolean($('#includeSolved')?.checked)
    }, schemaVersion: 1
  };
  await putRecord(state.db, 'activities', activity);
  state.data.activities = [...state.data.activities.filter(item => item.id !== activity.id), activity];
  state.currentActivity = activity;
  state.activityAnswers = new Map();
  state.activityStart = Date.now();
  pageNavigate('activity');
}

async function loadActivityAnswers(activityId) {
  const answers = state.data.answers.filter(answer => answerActivityId(answer) === String(activityId));
  state.activityAnswers = new Map(answers.map(answer => [answerQuestionId(answer), answer]).filter(([questionId]) => Boolean(questionId)));
}
function syncAnswerCache(record) {
  state.activityAnswers.set(record.questionId, record);
  resolvedQuestionCache.answers = null;
  if (answerMapSource !== state.data.answers) {
    answerMapSource = state.data.answers;
    answerByIdMap = new Map(answerMapSource.map(answer => [answer.id, answer]));
  }
  const old = answerByIdMap.get(record.id);
  if (old) Object.assign(old, record);
  else { state.data.answers.push(record); answerByIdMap.set(record.id, record); }
}
function getResponseFromQuestion(questionId, question) {
  const card = document.querySelector(`[data-question-card="${CSS.escape(questionId)}"]`);
  if (!card) return '';
  if (question.type === 'assertion_set') return $$('.statement-answer select', card).map(select => select.value || '-').join('');
  return $(`input[name="answer-${CSS.escape(questionId)}"]:checked`, card)?.value || '';
}
function responseIsComplete(question, response) {
  if (question.type === 'assertion_set') return Array.isArray(question.statements) && typeof response === 'string' && response.length === question.statements.length && /^[VF]+$/i.test(response);
  return typeof response === 'string' && response.trim() !== '';
}
function getExpectedAnswer(question) {
  if (question.type === 'true_false') {
    const value = typeof question.answer === 'string' ? question.answer.toUpperCase() : '';
    return ['TRUE', 'VERDADEIRO', 'V'].includes(value) ? 'V' : ['FALSE', 'FALSO', 'F'].includes(value) ? 'F' : value;
  }
  if (question.type === 'assertion_set') {
    if (Array.isArray(question.answer)) return question.answer.map(value => String(value).toUpperCase()[0]).join('');
    if (question.answer && typeof question.answer === 'object') return Object.values(question.answer).map(value => String(value).toUpperCase()[0]).join('');
    return String(question.answer || '').toUpperCase().replace(/[^VF]/g, '');
  }
  return String(question.answer || '').trim().toUpperCase();
}
function responseIsCorrect(question, response) {
  if (response == null || response === '') return false;
  const expected = getExpectedAnswer(question);
  return String(response).trim().toUpperCase() === expected;
}
function answerCount(questionId) { const answer = state.activityAnswers.get(questionId); const question = questionById(questionId); return question && responseIsComplete(question, answer?.response) ? 1 : 0; }
function renderSingleImage(question, image) {
  const metadata = state.data.assets.find(item => item.id === image.assetId);
  if (!metadata) return `<figure><div class="empty-inline"><b>Imagem indisponível</b><small>${escapeHTML(image.alt || image.assetId)}</small></div>${renderExternalReference(image.sourceUrl, image.sourceLabel || 'Abrir imagem original')}</figure>`;
  return `<figure><img data-asset-id="${safeAttr(image.assetId)}" alt="${safeAttr(image.alt || image.caption || 'Imagem da questão')}" loading="lazy">${image.caption ? `<figcaption>${escapeHTML(image.caption)}</figcaption>` : ''}${renderExternalReference(image.sourceUrl, image.sourceLabel || 'Ver origem da imagem')}</figure>`;
}
async function loadAssetImage(element) {
  const id = element.dataset.assetId;
  if (!id || !element.isConnected) return;
  if (state.assetUrls.has(id)) { element.src = state.assetUrls.get(id); return; }
  let pending = assetLoadPromises.get(id);
  if (!pending) {
    pending = (async () => {
      const stored = await getOne(state.db, 'assetBlobs', id);
      if (!stored?.blob) return null;
      const metadata = state.data.assets.find(item => item.id === id);
      const typed = stored.blob.type ? stored.blob : stored.blob.slice(0, stored.blob.size, stored.type || metadata?.mimeType || 'application/octet-stream');
      const url = URL.createObjectURL(typed);
      state.assetUrls.set(id, url);
      return url;
    })();
    assetLoadPromises.set(id, pending);
  }
  try {
    const url = await pending;
    if (url && element.isConnected) element.src = url;
    else if (!url && element.isConnected) element.alt = `${element.alt} (arquivo ausente)`;
  } finally { assetLoadPromises.delete(id); }
}
function unobserveAssetImages(root) {
  if (!assetImageObserver || !root) return;
  $$('img[data-asset-id]', root).forEach(element => assetImageObserver.unobserve(element));
}
async function hydrateAssetImages(root = document) {
  const images = $$('img[data-asset-id]', root);
  if (!images.length) return;
  if ('IntersectionObserver' in window) {
    assetImageObserver ||= new IntersectionObserver((entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        loadAssetImage(entry.target).catch(error => { console.error(error); entry.target.alt = `${entry.target.alt} (falha ao carregar)`; });
      }
    }, { rootMargin: '420px 0px', threshold: 0.01 });
    for (const element of images) {
      const url = state.assetUrls.get(element.dataset.assetId);
      if (url) element.src = url;
      else assetImageObserver.observe(element);
    }
    return;
  }
  await Promise.all(images.map(element => loadAssetImage(element)));
}
function optionImageLetter(position) {
  const raw = String(position || '').trim();
  const match = raw.match(/^(?:option|alternative|alternativa|alt)(?:\s*[:_-]\s*|\s+)([A-Z])(?:\b|$)/i);
  return match ? match[1].toUpperCase() : '';
}
function normalizeImagePosition(position, fallback = 'statement') {
  const optionLetter = optionImageLetter(position);
  if (optionLetter) return `option:${optionLetter}`;
  return String(position || fallback).trim().toLowerCase().replace(/\s*:\s*/g, ':');
}
function renderImagesAtBlock(question, side, blockId) {
  const target = `${String(side || '').toLowerCase()}_block:${String(blockId || '').trim().toLowerCase()}`;
  const selected = (question.images || []).filter(image => normalizeImagePosition(image.position) === target);
  if (!selected.length) return '';
  return `<div class="q-block q-inline-figure q-anchored-figure"><div class="question-assets">${selected.map(image => renderSingleImage(question, image)).join('')}</div></div>`;
}
function imagePositionIsBlockAnchor(position) {
  return /^(?:before|after)_block:.+$/i.test(String(position || '').trim());
}
function getImagePositionChoices(question, alternativeKeys = Object.keys(question.alternatives || {})) {
  const choices = [
    { value: 'statement', label: 'Na sequência original do enunciado' },
    { value: 'before_statement', label: 'Antes do enunciado' },
    { value: 'after_text_base', label: 'Após o texto-base' },
    { value: 'after_alternatives', label: 'Após as alternativas' },
    { value: 'explanation', label: 'Resolução geral' }
  ];
  const collect = (blocks, region) => (blocks || []).forEach((block, index) => {
    const blockId = String(block.id || `content-${index + 1}`);
    if (['image','diagram','chart'].includes(String(block.type || '').toLowerCase())) return;
    const blockText = String(block.text || block.caption || block.title || block.formula || block.expression || block.type || 'bloco').replace(/\s+/g, ' ').trim();
    const shortText = blockText.length > 46 ? `${blockText.slice(0, 43)}…` : blockText;
    choices.push({ value: `before_block:${blockId}`, label: `Antes de ${region}: ${shortText}` });
    choices.push({ value: `after_block:${blockId}`, label: `Depois de ${region}: ${shortText}` });
    collect(block.children, region);
    for (const item of block.items || []) collect(item.children, region);
  });
  collect(question.contentBlocks, 'enunciado');
  collect(question.commandBlocks, 'comando');
  for (const key of alternativeKeys) {
    choices.push({ value: `option:${key}`, label: `Alternativa ${key}` });
    choices.push({ value: `alternative_explanation:${key}`, label: `Comentário da alternativa ${key}` });
  }
  return choices;
}
function renderQuestionImages(question, positions = null) {
  if (!question.images?.length) return '';
  const allowed = positions ? new Set(positions.map(value => normalizeImagePosition(value))) : null;
  const selected = question.images.filter(image => !allowed || allowed.has(normalizeImagePosition(image.position)));
  if (!selected.length) return '';
  return `<div class="question-assets">${selected.map(image => renderSingleImage(question, image)).join('')}</div>`;
}
const GENERAL_EXPLANATION_IMAGE_POSITIONS = ['explanation', 'after_explanation', 'general_explanation', 'resolution', 'resolucao'];
function renderExplanationImages(question) {
  return renderQuestionImages(question, GENERAL_EXPLANATION_IMAGE_POSITIONS);
}
function renderAlternativeExplanationImages(question, key) {
  const letter = String(key || '').trim().toUpperCase();
  if (!letter) return '';
  return renderQuestionImages(question, [
    `alternative_explanation:${letter}`,
    `alternative-explanation:${letter}`,
    `alternative_comment:${letter}`,
    `alternative-comment:${letter}`
  ]);
}
function getAlternativeExplanationText(question, key) {
  const letter = String(key || '').trim().toUpperCase();
  const explanations = question.alternativeExplanations || {};
  return String(explanations[letter] ?? explanations[letter.toLowerCase()] ?? '').trim();
}
function hasExplanationContent(question) {
  return Boolean(question.explanation || renderExplanationImages(question) || Object.keys(question.alternativeExplanations || {}).length ||
    (question.images || []).some(image => /^(alternative[_-]explanation|alternative[_-]comment):/i.test(String(image.position || '').trim())));
}
function collectBlockImageAssetIds(blocks = []) {
  const ids = new Set();
  const visit = items => {
    for (const block of items || []) {
      if (['image','diagram','chart'].includes(String(block.type || '').toLowerCase())) {
        const id = String(block.assetId ?? block.imageId ?? '');
        if (id) ids.add(id);
      }
      visit(block.children || []);
      for (const item of block.items || []) visit(item.children || []);
    }
  };
  visit(blocks);
  return ids;
}
function renderOptionImages(question, key, excludedAssetIds = new Set()) {
  const letter = String(key || '').trim().toUpperCase();
  const items = question.images?.filter(image => optionImageLetter(image.position) === letter && !excludedAssetIds.has(image.assetId)) || [];
  return items.length ? `<div class="question-assets option-question-assets">${items.map(image => renderSingleImage(question, image)).join('')}</div>` : '';
}
function renderQuestionTables(question, positions = ['after_statement']) {
  const selected = (question.tables || []).filter(table => positions.includes(String(table.position || 'after_statement').toLowerCase()));
  return selected.map(table => `<div class="question-table-wrapper">${table.title ? `<b class="table-title">${escapeHTML(table.title)}</b>` : ''}<table class="question-table">${table.headers?.length ? `<thead><tr>${table.headers.map(cell=>`<th>${escapeHTML(cell)}</th>`).join('')}</tr></thead>` : ''}<tbody>${(table.rows || []).map(row=>`<tr>${row.map(cell=>`<td>${escapeHTML(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>${table.caption ? `<small>${escapeHTML(table.caption)}</small>` : ''}</div>`).join('');
}
function renderQuestionEquations(question, positions = ['after_statement']) {
  const selected = (question.equations || []).filter(item => positions.includes(String(item.position || 'after_statement').toLowerCase()));
  return selected.map(item => `<div class="formula-panel">${item.label ? `<small>${escapeHTML(item.label)}</small>` : ''}<div>${escapeHTML(item.expression)}</div></div>`).join('');
}

const MATHML_TAGS = new Set(['math','mrow','mi','mn','mo','msup','msub','msubsup','mfrac','msqrt','mroot','mtext','mtable','mtr','mtd','mover','munder','munderover','mspace','mfenced','semantics','annotation']);
const MATHML_ATTRS = new Set(['display','mathvariant','stretchy','fence','separator','accent','accentunder','width','height','depth','columnalign','rowalign','rowspan','columnspan','linethickness','notation','encoding','displaystyle','scriptlevel']);
function safeMathML(source) {
  try {
    const doc = new DOMParser().parseFromString(String(source || ''), 'application/xml');
    if (doc.querySelector('parsererror') || !doc.documentElement || doc.documentElement.localName !== 'math') return '';
    const clean = node => {
      if (node.nodeType === Node.TEXT_NODE) return escapeHTML(node.nodeValue || '');
      if (node.nodeType !== Node.ELEMENT_NODE || !MATHML_TAGS.has(node.localName)) return [...node.childNodes].map(clean).join('');
      const attrs = [...node.attributes].filter(attr => MATHML_ATTRS.has(attr.name.toLowerCase())).map(attr => ` ${attr.name.toLowerCase()}="${safeAttr(attr.value)}"`).join('');
      return `<${node.localName}${attrs}>${[...node.childNodes].map(clean).join('')}</${node.localName}>`;
    };
    return clean(doc.documentElement);
  } catch { return ''; }
}
function readableLatex(source) {
  let value = escapeHTML(String(source || ''));
  value = value.replace(/\\(?:mathrm|text|mathbf|operatorname)\{([^{}]*)\}/g, '$1').replace(/\\left|\\right/g, '');
  value = value.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '<span class="math-fraction"><span>$1</span><span>$2</span></span>');
  value = value.replace(/\\sqrt\{([^{}]+)\}/g, '√<span class="math-radicand">$1</span>');
  const symbols = { '\\times':'×','\\cdot':'·','\\div':'÷','\\pm':'±','\\leq':'≤','\\geq':'≥','\\neq':'≠','\\approx':'≈','\\pi':'π','\\theta':'θ','\\alpha':'α','\\beta':'β','\\Delta':'Δ','\\rightarrow':'→','\\infty':'∞','\\sum':'∑','\\int':'∫' };
  for (const [from,to] of Object.entries(symbols)) value = value.split(from).join(to);
  value = value.replace(/([_^])\{([^{}]+)\}/g, (_m, kind, content) => `<${kind === '_' ? 'sub' : 'sup'}>${content}</${kind === '_' ? 'sub' : 'sup'}>`).replace(/\^([0-9+-])/g,'<sup>$1</sup>').replace(/_([0-9])/g,'<sub>$1</sub>');
  return value;
}
function renderChemicalFormula(value) {
  let text = escapeHTML(String(value || ''));
  text = text.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>').replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>');
  text = text.replace(/([A-Za-z)])([0-9]+)/g, '$1<sub>$2</sub>');
  return text;
}
function renderBlockTable(block) {
  const cell = item => { const value = typeof item === 'object' && item ? item : { text: item }; const tag = value.header ? 'th' : 'td'; return `<${tag}${Number(value.colSpan || value.colspan) > 1 ? ` colspan="${Math.min(20, Number(value.colSpan || value.colspan))}"` : ''}${Number(value.rowSpan || value.rowspan) > 1 ? ` rowspan="${Math.min(20, Number(value.rowSpan || value.rowspan))}"` : ''}>${richText(value.text ?? value.content ?? '')}</${tag}>`; };
  const rows = Array.isArray(block.rows) ? block.rows : [];
  if (block.rows != null && !Array.isArray(block.rows)) return '<div class="q-missing-figure">A tabela possui linhas em formato inválido.</div>';
  const headRows = Array.isArray(block.headerRows) && block.headerRows.length ? block.headerRows : (Array.isArray(block.headers) && block.headers.length ? [block.headers] : []);
  if (rows.length > 300 || rows.some(row => !Array.isArray(row) || row.length > 30) || headRows.length > 5 || headRows.some(row => !Array.isArray(row) || row.length > 30)) return '<div class="q-missing-figure">A tabela ultrapassa os limites de linhas ou colunas.</div>';
  const headers = headRows.length ? `<thead>${headRows.map(row => `<tr>${row.map(item => cell({ ...(typeof item === 'object' ? item : { text: item }), header: true })).join('')}</tr>`).join('')}</thead>` : '';
  const renderedRows = rows.map(row => `<tr>${row.map(cell).join('')}</tr>`).join('');
  return `<figure class="question-table-block">${block.title ? `<figcaption class="table-title">${richText(block.title)}</figcaption>` : ''}<div class="question-table-scroll"><table class="question-table">${headers}<tbody>${renderedRows}</tbody></table></div>${block.caption ? `<figcaption>${richText(block.caption)}</figcaption>` : ''}</figure>`;
}
function svgText(value) { return escapeHTML(String(value ?? '')); }
function safeSvgColor(value, fallback = '#7BA9D4') { const color=String(value||'').trim(); return /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(color) ? color : fallback; }
function svgFrame(content, label = 'Figura') {
  return `<figure class="q-block q-native-figure" role="img" aria-label="${safeAttr(label)}"><svg viewBox="0 0 640 360" xmlns="http://www.w3.org/2000/svg" focusable="false">${content}</svg></figure>`;
}
function svgNumber(value, fallback = 0, min = -10000, max = 10000) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}
function svgTick(value) {
  const rounded = Math.abs(value) < 0.000001 ? 0 : Number(value.toFixed(3));
  return String(rounded);
}
function renderNativeChart(block) {
  const spec = block.spec || block;
  const type = String(spec.chartType || spec.kind || block.chartType || 'bar').toLowerCase();
  const supported = ['bar','column','line','area','scatter','pie','doughnut','donut'];
  if (!supported.includes(type)) return `<div class="q-missing-figure">Tipo de gráfico não reconhecido: ${escapeHTML(type)}.</div>`;
  const rawSeries = Array.isArray(spec.series) && spec.series.length
    ? spec.series
    : [{ name: spec.seriesName || '', data: Array.isArray(spec.data) ? spec.data : [] }];
  const series = rawSeries.map((item, index) => ({
    name: String(item?.name || item?.label || `Série ${index + 1}`),
    data: Array.isArray(item?.data) ? item.data : []
  }));
  if (!series.some(item => item.data.length)) return '<div class="q-missing-figure">Gráfico sem dados.</div>';
  if (series.length > 12 || series.reduce((total, item) => total + item.data.length, 0) > 5000) return '<div class="q-missing-figure">O gráfico ultrapassa os limites de séries ou pontos desta figura.</div>';
  if (['pie','doughnut','donut'].includes(type) && series.length > 1) return '<div class="q-missing-figure">Gráficos circulares aceitam uma única série de dados.</div>';
  const palette = ['#7BA9D4','#D99A64','#70B69A','#B18CCB','#D6BE68','#7CBFC4','#D17C94','#9EA7B4'];
  const numericValues = [];
  for (const item of series) for (const datum of item.data) {
    const rawValue = datum && typeof datum === 'object' ? (datum.value ?? datum.y ?? datum[1]) : datum;
    const value = Number(rawValue);
    if (!Number.isFinite(value)) return '<div class="q-missing-figure">O gráfico contém valores numéricos inválidos.</div>';
    numericValues.push(value);
  }
  const labels = (series[0].data || []).map((item, index) => String(item && typeof item === 'object' ? (item.label ?? item.x ?? index + 1) : index + 1));
  const title = String(spec.title || block.title || 'Gráfico');
  const legend = series.length > 1 || spec.showLegend === true
    ? `<g font-size="10" fill="currentColor">${series.map((item,index)=>`<rect x="${88 + (index%3)*180}" y="${333 + Math.floor(index/3)*14}" width="9" height="9" rx="2" fill="${palette[index%palette.length]}"/><text x="${101 + (index%3)*180}" y="${341 + Math.floor(index/3)*14}">${svgText(item.name)}</text>`).join('')}</g>` : '';
  if (['pie','doughnut','donut'].includes(type)) {
    if (numericValues.some(value => value < 0)) return '<div class="q-missing-figure">Gráficos circulares não aceitam valores negativos.</div>';
    const values = numericValues;
    const total = values.reduce((sum,value)=>sum+value,0);
    if (total <= 0) return '<div class="q-missing-figure">Os valores do gráfico circular precisam ser positivos.</div>';
    let angle=-Math.PI/2, body=''; const cx=320, cy=180, r=122;
    values.forEach((value,index)=>{
      if (!value) return;
      const next=angle+value/total*Math.PI*2, x1=cx+r*Math.cos(angle), y1=cy+r*Math.sin(angle), x2=cx+r*Math.cos(next), y2=cy+r*Math.sin(next), large=next-angle>Math.PI?1:0;
      body+=`<path d="M${cx} ${cy}L${x1} ${y1}A${r} ${r} 0 ${large} 1 ${x2} ${y2}Z" fill="${palette[index%palette.length]}" stroke="#172638" stroke-width="2"/>`;
      const mid=(angle+next)/2; if (value/total>=.045) body+=`<text x="${cx+r*.67*Math.cos(mid)}" y="${cy+r*.67*Math.sin(mid)}" text-anchor="middle" dominant-baseline="middle" fill="#14202D" font-size="12" font-weight="700">${(value/total*100).toFixed(0)}%</text>`;
      angle=next;
    });
    if (type!=='pie') body+=`<circle cx="${cx}" cy="${cy}" r="57" fill="#172638"/><text x="${cx}" y="${cy+4}" text-anchor="middle" fill="#F2F6FA" font-size="13">${svgText(spec.centerLabel || 'Total')}</text>`;
    const legendItems=series[0].data.map((item,index)=>`<g><rect x="${95+(index%3)*150}" y="${315+Math.floor(index/3)*17}" width="9" height="9" rx="2" fill="${palette[index%palette.length]}"/><text x="${108+(index%3)*150}" y="${324+Math.floor(index/3)*17}" fill="currentColor" font-size="10">${svgText(labels[index])}</text></g>`).join('');
    return svgFrame(`<text x="320" y="20" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(title)}</text>${body}${legendItems}`,title);
  }
  const yAxis=spec.yAxis||{};
  const dataMin=Math.min(0,...numericValues), dataMax=Math.max(1,...numericValues);
  const minValue=Number.isFinite(Number(yAxis.min))?Number(yAxis.min):dataMin;
  const maxValue=Number.isFinite(Number(yAxis.max))?Number(yAxis.max):dataMax;
  if (maxValue<=minValue) return '<div class="q-missing-figure">A escala vertical do gráfico é inválida.</div>';
  const left=78,right=604,top=48,bottom=292,range=maxValue-minValue;
  const yFor=value=>bottom-(value-minValue)/range*(bottom-top);
  const zeroY=yFor(Math.min(maxValue,Math.max(minValue,0)));
  let body=`<defs><clipPath id="chart-clip"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath></defs>`;
  for(let i=0;i<=5;i++){
    const value=minValue+range*i/5, y=yFor(value);
    body+=`<path d="M${left} ${y}H${right}" stroke="currentColor" opacity=".16"/><text x="${left-9}" y="${y+4}" text-anchor="end" fill="currentColor" opacity=".72" font-size="11">${svgTick(value)}</text>`;
  }
  body+=`<path d="M${left} ${top}V${bottom}H${right}" fill="none" stroke="currentColor" stroke-width="1.8"/>`;
  const xTitle=String(spec.xAxisLabel || spec.xAxis?.label || '');
  const yTitle=String(spec.yAxisLabel || yAxis.label || '');
  if (type==='scatter') {
    const points=series.flatMap((item,si)=>item.data.map(datum=>({
      x:Number(Array.isArray(datum)?datum[0]:datum?.x),
      y:Number(Array.isArray(datum)?datum[1]:(datum?.y??datum?.value)),
      si,
      label:String(Array.isArray(datum)?'':(datum?.label??''))
    })));
    if(points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y))) return '<div class="q-missing-figure">O gráfico de dispersão exige valores numéricos em x e y.</div>';
    const xAxis=spec.xAxis||{};
    let xmin=Number.isFinite(Number(xAxis.min))?Number(xAxis.min):Math.min(...points.map(p=>p.x));
    let xmax=Number.isFinite(Number(xAxis.max))?Number(xAxis.max):Math.max(...points.map(p=>p.x));
    if (xmax === xmin && xAxis.min == null && xAxis.max == null) { xmin -= 1; xmax += 1; }
    if(xmax<=xmin) return '<div class="q-missing-figure">A escala horizontal do gráfico de dispersão é inválida.</div>';
    const X=x=>left+(x-xmin)/(xmax-xmin)*(right-left);
    body+=`<g clip-path="url(#chart-clip)">${points.map(p=>`<circle cx="${X(p.x)}" cy="${yFor(p.y)}" r="5" fill="${palette[p.si%palette.length]}"/>`).join('')}</g>`;
    for(let i=0;i<=5;i++){const x=xmin+(xmax-xmin)*i/5;body+=`<text x="${X(x)}" y="${bottom+17}" text-anchor="middle" fill="currentColor" font-size="10">${svgTick(x)}</text>`;}
  } else if (type==='line' || type==='area') {
    const count=Math.max(...series.map(item=>item.data.length));
    if(count>0){
      const step=(right-left)/Math.max(1,count-1);
      body+=`<g clip-path="url(#chart-clip)">`;
      series.forEach((item,si)=>{
        const points=item.data.map((datum,i)=>({x:left+i*step,y:yFor(Number(datum && typeof datum === 'object' ? (datum.value??datum.y??datum[1]) : datum))}));
        const d=points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join(' ');
        if(type==='area'&&points.length>1) body+=`<path d="${d} L${points.at(-1).x} ${zeroY} L${points[0].x} ${zeroY}Z" fill="${palette[si%palette.length]}" opacity=".14"/>`;
        body+=`<path d="${d}" fill="none" stroke="${palette[si%palette.length]}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
        if(spec.showPoints!==false) body+=points.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="4" fill="${palette[si%palette.length]}"/>`).join('');
      });
      body+='</g>';
      labels.forEach((label,i)=>{const x=left+i*step;body+=`<text x="${x}" y="${bottom+17}" text-anchor="middle" fill="currentColor" font-size="10">${svgText(label)}</text>`;});
    }
  } else {
    const count=Math.max(...series.map(item=>item.data.length));
    const groupWidth=(right-left)/Math.max(1,count), seriesCount=series.length, barWidth=Math.min(48,groupWidth*.78/seriesCount);
    body+=`<g clip-path="url(#chart-clip)">`;
    series.forEach((item,si)=>item.data.forEach((datum,i)=>{
      const value=Number(datum && typeof datum === 'object' ? (datum.value??datum.y??datum[1]) : datum), center=left+groupWidth*(i+.5), x=center-(seriesCount*barWidth)/2+si*barWidth, valueY=yFor(value), y=Math.min(zeroY,valueY), h=Math.max(1,Math.abs(zeroY-valueY));
      body+=`<rect x="${x}" y="${y}" width="${barWidth-2}" height="${h}" rx="3" fill="${palette[si%palette.length]}"/>`;
      if(spec.showValues!==false) body+=`<text x="${x+(barWidth-2)/2}" y="${value>=0?Math.max(top+11,y-5):Math.min(bottom-1,y+h+12)}" text-anchor="middle" fill="currentColor" font-size="10">${svgTick(value)}</text>`;
    }));
    body+='</g>';
    labels.forEach((label,i)=>{const x=left+groupWidth*(i+.5);body+=`<text x="${x}" y="${bottom+17}" text-anchor="middle" fill="currentColor" font-size="10">${svgText(label)}</text>`;});
  }
  if (xTitle) body+=`<text x="340" y="${xTitle?323:350}" text-anchor="middle" fill="currentColor" font-size="11">${svgText(xTitle)}</text>`;
  if (yTitle) body+=`<text x="16" y="175" transform="rotate(-90 16 175)" text-anchor="middle" fill="currentColor" font-size="11">${svgText(yTitle)}</text>`;
  return svgFrame(`<text x="340" y="22" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(title)}</text>${body}${legend}`,title);
}
function renderNativePlot(block) {
  const spec=block.spec||block, xAxis=spec.xAxis||{}, yAxis=spec.yAxis||{};
  const xmin=svgNumber(xAxis.min,0), xmax=svgNumber(xAxis.max,10), ymin=svgNumber(yAxis.min,0), ymax=svgNumber(yAxis.max,10);
  if (![xmin,xmax,ymin,ymax].every(Number.isFinite)||xmax<=xmin||ymax<=ymin) return '<div class="q-missing-figure">Escalas inválidas no gráfico cartesiano.</div>';
  const left=78,right=598,top=48,bottom=300, X=x=>left+(Number(x)-xmin)/(xmax-xmin)*(right-left), Y=y=>bottom-(Number(y)-ymin)/(ymax-ymin)*(bottom-top);
  const gridSteps=Math.min(20,Math.max(2,Math.round(svgNumber(spec.gridSteps,10,2,20))));
  let body=`<defs><clipPath id="plot-clip"><rect x="${left}" y="${top}" width="${right-left}" height="${bottom-top}"/></clipPath></defs>`;
  if(spec.grid!==false){for(let i=0;i<=gridSteps;i++){const x=left+i*(right-left)/gridSteps,y=top+i*(bottom-top)/gridSteps;body+=`<path d="M${x} ${top}V${bottom} M${left} ${y}H${right}" stroke="currentColor" opacity=".15"/>`;}}
  const axisX=xmin<=0&&xmax>=0?X(0):left, axisY=ymin<=0&&ymax>=0?Y(0):bottom;
  body+=`<path d="M${axisX} ${top}V${bottom} M${left} ${axisY}H${right}" fill="none" stroke="currentColor" stroke-width="2"/>`;
  for(let i=0;i<=gridSteps;i++){
    const xv=xmin+(xmax-xmin)*i/gridSteps, yv=ymin+(ymax-ymin)*i/gridSteps;
    body+=`<text x="${left+i*(right-left)/gridSteps}" y="${Math.min(322,axisY+16)}" text-anchor="middle" fill="currentColor" opacity=".72" font-size="9">${svgTick(xv)}</text><text x="${left-8}" y="${Y(yv)+3}" text-anchor="end" fill="currentColor" opacity=".72" font-size="9">${svgTick(yv)}</text>`;
  }
  const series=Array.isArray(spec.series)?spec.series:[];
  if(series.length>12 || series.reduce((total,item)=>total+(Array.isArray(item?.points)?item.points.length:0),0)>5000 || series.some(item=>(Array.isArray(item?.coefficients)&&item.coefficients.length>12)||(Array.isArray(item?.function?.coefficients)&&item.function.coefficients.length>12))) return '<div class="q-missing-figure">O gráfico cartesiano ultrapassa os limites de séries, pontos ou coeficientes desta figura.</div>';
  const palette=['#7BA9D4','#D99A64','#70B69A','#B18CCB','#D6BE68','#7CBFC4','#D17C94'];
  const paths=[];
  series.filter(item=>item&&typeof item==='object').forEach((item,index)=>{
    let points=[];
    if(Array.isArray(item.points)) points=item.points.filter(p=>Array.isArray(p)&&p.length>=2&&p.every(v=>Number.isFinite(Number(v)))).map(p=>[Number(p[0]),Number(p[1])]);
    const polynomial = Array.isArray(item.coefficients) ? item.coefficients : (item.function?.type==='polynomial' && Array.isArray(item.function.coefficients) ? item.function.coefficients : null);
    if(polynomial?.length && polynomial.every(value=>Number.isFinite(Number(value)))){
      const domain=Array.isArray(item.function?.domain)?item.function.domain:(Array.isArray(item.domain)?item.domain:[xmin,xmax]);
      const from=svgNumber(domain[0],xmin), to=svgNumber(domain[1],xmax);
      if(to>from){const samples=Math.min(240,Math.max(20,Math.round(svgNumber(item.samples,120,20,240))));points=[];for(let i=0;i<=samples;i++){const x=from+(to-from)*i/samples;let y=0;for(const coefficient of polynomial)y=y*x+Number(coefficient);if(Number.isFinite(y))points.push([x,y]);}}
    }
    if(points.length){
      const color=safeSvgColor(item.color,palette[index%palette.length]); const width=svgNumber(item.width,3,1,7);
      const d=points.map((p,i)=>`${i?'L':'M'}${X(p[0])} ${Y(p[1])}`).join(' ');
      body+=`<g clip-path="url(#plot-clip)"><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if(spec.showPoints) body+=points.filter((_p,i)=>points.length<=40||i%(Math.ceil(points.length/40))===0).map(p=>`<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.5" fill="${color}"/>`).join('');
      body+='</g>';
      if(item.name) paths.push({name:String(item.name),color});
    }
  });
  if(paths.length) body+=`<g font-size="10" fill="currentColor">${paths.slice(0,5).map((item,index)=>`<path d="M${95+index*105} 340h14" stroke="${item.color}" stroke-width="3"/><text x="${113+index*105}" y="344">${svgText(item.name)}</text>`).join('')}</g>`;
  body+=`<text x="338" y="357" text-anchor="middle" fill="currentColor" font-size="12">${svgText(xAxis.label||'x')}${xAxis.unit?' ('+svgText(xAxis.unit)+')':''}</text><text x="17" y="175" transform="rotate(-90 17 175)" text-anchor="middle" fill="currentColor" font-size="12">${svgText(yAxis.label||'y')}${yAxis.unit?' ('+svgText(yAxis.unit)+')':''}</text>`;
  return svgFrame(`<text x="338" y="20" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(spec.title||'Gráfico cartesiano')}</text>${body}`,spec.title||'Gráfico cartesiano');
}
function renderNativeGeometry(block) {
  const spec=block.spec||block; let body='';
  const shapes=(Array.isArray(spec.shapes)?spec.shapes:[]).filter(item=>item&&typeof item==='object');
  const geometryPoints=shapes.reduce((total,shape)=>total+(shape.type==='polygon'&&Array.isArray(shape.points)?shape.points.length:0),0);
  if(shapes.length>200 || geometryPoints>5000 || shapes.some(shape=>shape.type==='polygon'&&Array.isArray(shape.points)&&shape.points.length>500)) return '<div class="q-missing-figure">A figura geométrica ultrapassa os limites de formas ou pontos.</div>';
  for(const shape of shapes){
    const color=safeSvgColor(shape.color), fill=safeSvgColor(shape.fill,'none'), strokeWidth=svgNumber(shape.strokeWidth,3,1,8);
    if(shape.type==='circle') body+=`<circle cx="${svgNumber(shape.cx,320)}" cy="${svgNumber(shape.cy,180)}" r="${svgNumber(shape.r,0,0,1000)}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    else if(shape.type==='ellipse') body+=`<ellipse cx="${svgNumber(shape.cx,320)}" cy="${svgNumber(shape.cy,180)}" rx="${svgNumber(shape.rx,60,0,1000)}" ry="${svgNumber(shape.ry,35,0,1000)}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    else if(shape.type==='rect') body+=`<rect x="${svgNumber(shape.x,100)}" y="${svgNumber(shape.y,100)}" width="${svgNumber(shape.width,120,0,1000)}" height="${svgNumber(shape.height,80,0,1000)}" rx="${svgNumber(shape.radius,0,0,100)}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    else if(shape.type==='polygon'&&Array.isArray(shape.points)) body+=`<polygon points="${shape.points.filter(p=>Array.isArray(p)&&p.length>=2&&p.every(v=>Number.isFinite(Number(v)))).map(p=>`${svgNumber(p[0])},${svgNumber(p[1])}`).join(' ')}" fill="${fill}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    else if(shape.type==='line'&&Array.isArray(shape.from)&&Array.isArray(shape.to)) body+=`<line x1="${svgNumber(shape.from[0])}" y1="${svgNumber(shape.from[1])}" x2="${svgNumber(shape.to[0])}" y2="${svgNumber(shape.to[1])}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
  }
  const labels=Array.isArray(spec.labels)?spec.labels.filter(item=>item&&typeof item==='object'):[];
  if(labels.length>200) return '<div class="q-missing-figure">A figura geométrica ultrapassa o limite de rótulos.</div>';
  for(const label of labels) body+=`<text x="${svgNumber(label.x)}" y="${svgNumber(label.y)}" fill="${safeSvgColor(label.color,'currentColor')}" font-size="${svgNumber(label.size,15,9,28)}" text-anchor="${['start','middle','end'].includes(label.anchor)?label.anchor:'start'}">${svgText(label.text)}</text>`;
  return svgFrame(`<text x="320" y="20" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(spec.title||'Figura geométrica')}</text>${body}`,spec.title||'Figura geométrica');
}
function renderNativeDiagram(block) {
  const spec=block.spec||block, nodes=(Array.isArray(spec.nodes)?spec.nodes:[]).filter(item=>item&&typeof item==='object'), edges=(Array.isArray(spec.edges)?spec.edges:[]).filter(item=>item&&typeof item==='object'); let body='';
  if(nodes.length>200 || edges.length>500) return '<div class="q-missing-figure">O diagrama ultrapassa os limites de nós ou conexões.</div>'; 
  body+='<defs><marker id="diagram-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="currentColor"/></marker></defs>';
  for(const edge of edges){
    const a=nodes.find(n=>n.id===edge.from),b=nodes.find(n=>n.id===edge.to); if(!a||!b)continue;
    const x1=svgNumber(a.x),y1=svgNumber(a.y),x2=svgNumber(b.x),y2=svgNumber(b.y),color=safeSvgColor(edge.color,'currentColor');
    body+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${svgNumber(edge.width,2.5,1,7)}" ${edge.directed?'marker-end="url(#diagram-arrow)"':''}/>`;
    if(edge.label) body+=`<text x="${(x1+x2)/2}" y="${(y1+y2)/2-7}" text-anchor="middle" fill="currentColor" font-size="11">${svgText(edge.label)}</text>`;
  }
  for(const node of nodes){
    const x=svgNumber(node.x),y=svgNumber(node.y),label=svgText(node.label||node.id||''),shape=node.shape||'rect';
    if(shape==='circle') body+=`<circle cx="${x}" cy="${y}" r="${svgNumber(node.radius,30,10,80)}" fill="${safeSvgColor(node.fill,'#263D55')}" stroke="${safeSvgColor(node.color,'#7BA9D4')}" stroke-width="2"/>`;
    else body+=`<rect x="${x-svgNumber(node.width,110,45,220)/2}" y="${y-svgNumber(node.height,46,30,120)/2}" width="${svgNumber(node.width,110,45,220)}" height="${svgNumber(node.height,46,30,120)}" rx="9" fill="${safeSvgColor(node.fill,'#263D55')}" stroke="${safeSvgColor(node.color,'#7BA9D4')}" stroke-width="2"/>`;
    body+=`<text x="${x}" y="${y+4}" text-anchor="middle" fill="#F2F6FA" font-size="${svgNumber(node.fontSize,12,8,18)}">${label}</text>`;
  }
  return svgFrame(`<text x="320" y="20" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(spec.title||'Diagrama')}</text>${body}`,spec.title||'Diagrama');
}
function renderLegacyFigure(question, block) { const ref=String(block.assetId??block.imageId??''); const image=(question.images||[]).find(item=>item.assetId===ref); return image ? `<div class="q-block q-inline-figure">${renderSingleImage(question,image)}</div>` : `<div class="q-block q-missing-figure">Imagem não vinculada: ${escapeHTML(ref||block.alt||'sem identificador')}</div>`; }
function renderNativeChemistry(block) {
  const spec=block.spec||block, atoms=(Array.isArray(spec.atoms)?spec.atoms:[]).filter(item=>item&&typeof item==='object'), bonds=(Array.isArray(spec.bonds)?spec.bonds:[]).filter(item=>item&&typeof item==='object'); let body='';
  if(atoms.length>200 || bonds.length>500) return '<div class="q-missing-figure">A estrutura química ultrapassa os limites de átomos ou ligações.</div>'; 
  const atomById=new Map(atoms.map(atom=>[String(atom.id),atom]));
  for(const bond of bonds){
    const a=atomById.get(String(bond.from)),b=atomById.get(String(bond.to)); if(!a||!b)continue;
    const x1=svgNumber(a.x),y1=svgNumber(a.y),x2=svgNumber(b.x),y2=svgNumber(b.y),order=Math.min(3,Math.max(1,Math.round(svgNumber(bond.order,1,1,3))));
    const dx=x2-x1,dy=y2-y1,len=Math.hypot(dx,dy)||1,ox=-dy/len*5,oy=dx/len*5;
    for(let i=0;i<order;i++){const shift=(i-(order-1)/2)*5;body+=`<line x1="${x1+ox*shift/5}" y1="${y1+oy*shift/5}" x2="${x2+ox*shift/5}" y2="${y2+oy*shift/5}" stroke="currentColor" stroke-width="2.5"/>`;}
  }
  for(const atom of atoms){
    const element=String(atom.element||'C').slice(0,3),x=svgNumber(atom.x),y=svgNumber(atom.y),r=svgNumber(atom.radius,17,10,28);
    const color=safeSvgColor(atom.color,element==='O'?'#E58B8B':element==='N'?'#82A9E8':element==='S'?'#E5C66E':element==='Cl'?'#73B987':'#F2F6FA');
    body+=`<circle cx="${x}" cy="${y}" r="${r}" fill="#172638" stroke="currentColor" stroke-opacity=".22"/><text x="${x}" y="${y+6}" text-anchor="middle" fill="${color}" font-size="${svgNumber(atom.fontSize,17,10,24)}" font-weight="700">${svgText(element)}</text>`;
    if(atom.charge)body+=`<text x="${x+r*.65}" y="${y-r*.62}" fill="currentColor" font-size="11">${svgText(atom.charge)}</text>`;
    if(atom.label)body+=`<text x="${x}" y="${y+r+13}" text-anchor="middle" fill="currentColor" font-size="10">${svgText(atom.label)}</text>`;
  }
  return svgFrame(`<text x="320" y="20" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">${svgText(spec.title||'Estrutura química')}</text>${body}`,spec.title||'Estrutura química');
}
function normalizeLocalContentBlocks(blocks) {
  if (!Array.isArray(blocks)) throw new Error('Cada alternativa precisa conter uma lista de blocos.');
  return blocks.map((block,index) => { if (!block || typeof block !== 'object' || Array.isArray(block)) throw new Error('Cada bloco precisa ser um objeto.'); const type=String(block.type||'paragraph').toLowerCase(); if (!['paragraph','heading','quote','poem','list','formula','chemistry','table','image','chart','plot','geometry','diagram','divider','code','callout'].includes(type)) throw new Error(`Tipo de bloco não suportado: ${type}`); if (['chart','plot','geometry','diagram','chemistry'].includes(type) && block.spec != null && (typeof block.spec !== 'object' || Array.isArray(block.spec))) throw new Error('A especificação da figura precisa ser um objeto.'); return { ...block, id:String(block.id||`alt-${index+1}`), type }; });
}
function renderContentBlocks(question, blocks = []) {
  return (blocks || []).map((block, index) => {
    const blockId = String(block.id || `content-${index + 1}`);
    const beforeImage = renderImagesAtBlock(question, 'before', blockId);
    const afterImage = renderImagesAtBlock(question, 'after', blockId);
    const type = String(block.type || 'paragraph').toLowerCase();
    const text = String(block.text ?? block.content ?? '');
    const id = safeAttr(blockId);
    const align = ['left','right','center','justify'].includes(String(block.align || '').toLowerCase()) ? ` q-align-${String(block.align).toLowerCase()}` : '';
    if (type === 'command') return `${beforeImage}<div class="q-command-flow">${renderContentBlocks(question, block.children?.length ? block.children : [{ type: 'paragraph', text }])}</div>${afterImage}`;
    let html = '';
    if (type === 'paragraph') html = `<p class="q-block q-paragraph${align}" data-block-id="${id}">${richText(text)}</p>`;
    else if (type === 'heading') html = `<h4 class="q-block q-heading${align}" data-block-id="${id}">${richText(text)}</h4>`;
    else if (type === 'quote') html = `<blockquote class="q-block q-quote${align}" data-block-id="${id}">${richText(text)}</blockquote>`;
    else if (type === 'poem') html = `<div class="q-block q-poem${align}" data-block-id="${id}">${(block.stanzas || []).map(stanza => `<p class="q-stanza">${stanza.map(verse => `<span>${richText(verse)}</span>`).join('')}</p>`).join('')}</div>`;
    else if (type === 'list') { const tag = block.ordered || block.listType === 'ordered' || block.listType === 'numbered' ? 'ol' : 'ul'; html = `<${tag} class="q-block q-list" data-block-id="${id}">${(block.items || []).map(item => `<li>${richText(item.text ?? '')}${item.children?.length ? renderContentBlocks(question, item.children) : ''}</li>`).join('')}</${tag}>`; }
    else if (type === 'formula') { const mathml = block.mathml ? safeMathML(block.mathml) : ''; const formula = mathml || `<span class="math-readable">${readableLatex(block.latex ?? block.expression ?? text)}</span>`; html = `<div class="q-block q-formula" data-block-id="${id}">${block.label ? `<small>${escapeHTML(block.label)}</small>` : ''}<div class="q-formula-content">${formula}</div></div>`; }
    else if (type === 'chemistry') {
      if (block.spec?.atoms) html = renderNativeChemistry(block);
      else {
        const chemistrySpec = block.spec && typeof block.spec === 'object' ? block.spec : {};
        const formula = block.formula ?? chemistrySpec.formula ?? text;
        const mathml = block.mathml ?? chemistrySpec.mathml;
        const label = block.label ?? chemistrySpec.label;
        html = `<div class="q-block q-chemistry" data-block-id="${id}">${label ? `<small>${escapeHTML(label)}</small>` : ''}<div>${mathml ? (safeMathML(mathml) || renderChemicalFormula(formula)) : renderChemicalFormula(formula)}</div></div>`;
      }
    }
    else if (type === 'table') html = renderBlockTable(block);
    else if (type === 'chart') html = block.assetId || block.imageId ? renderLegacyFigure(question, block) : renderNativeChart(block);
    else if (type === 'plot') html = renderNativePlot(block);
    else if (type === 'geometry') html = renderNativeGeometry(block);
    else if (type === 'diagram') html = block.assetId || block.imageId ? renderLegacyFigure(question, block) : renderNativeDiagram(block);
    else if (type === 'image') {
      const ref = String(block.assetId ?? block.imageId ?? '');
      const image = (question.images || []).find(item => item.assetId === ref);
      // The position selector can move a legacy image block to a precise point in the flow.
      // Once anchored, suppress its original block and render it at the selected anchor only.
      html = image && !imagePositionIsBlockAnchor(image.position) ? `<div class="q-block q-inline-figure">${renderSingleImage(question, image)}</div>` : '';
      if (!image) html = `<div class="q-block q-missing-figure">Imagem não vinculada: ${escapeHTML(ref || block.alt || 'sem identificador')}</div>`;
    }
    else if (type === 'divider') html = '<hr class="q-block q-divider">';
    else if (type === 'code') html = `<pre class="q-block q-code"><code>${escapeHTML(text)}</code></pre>`;
    else if (type === 'callout') html = `<aside class="q-block q-callout">${richText(text)}</aside>`;
    else html = `<p class="q-block q-unknown" data-block-id="${id}">${richText(text || JSON.stringify(block))}</p>`;
    return `${beforeImage}${html}${afterImage}`;
  }).join('');
}
function renderQuestionBodyContent(question) {
  const body = question.contentBlocks?.length ? renderContentBlocks(question, question.contentBlocks) : questionStatementHTML(question.statement);
  const command = question.commandBlocks?.length ? `<div class=\"q-command-flow\">${renderContentBlocks(question, question.commandBlocks)}</div>` : '';
  return `${body}${command}`;
}
function renderQuestionComposition(question) {
  if (question.contentBlocks?.length) {
    const allStructuredBlocks = [
      ...(question.contentBlocks || []),
      ...(question.commandBlocks || []),
      ...Object.values(question.alternativeContent || {}).flat()
    ];
    const usedAssets = new Set(allStructuredBlocks
      .filter(block => ['image','diagram','chart'].includes(String(block.type || '').toLowerCase()))
      .map(block => String(block.assetId ?? block.imageId ?? '')));
    const looseImages = (question.images || []).filter(image => {
      const position = String(image.position || '');
      const belongsToOtherRegion = Boolean(optionImageLetter(position)) || /^(?:before|after)[_-]block:|^(?:after[_-]alternatives|alternative[_-]explanation|alternative[_-]comment|option|alternative|alternativa)(?::|$)/i.test(position);
      return !usedAssets.has(String(image.assetId)) && !belongsToOtherRegion;
    });
    const legacyMedia = looseImages.map(image => renderSingleImage(question, image)).join('');
    const legacyTables = renderQuestionTables(question, ['after_statement','statement']);
    const legacyEquations = renderQuestionEquations(question, ['after_statement','statement']);
    return `<div class="exam-stem question-composition" data-statement-for="${safeAttr(question.id)}">${renderQuestionBodyContent(question)}${legacyMedia}${legacyTables}${legacyEquations}</div>${renderQuestionReferences(question)}`;
  }
  const before = `${renderQuestionImages(question,['after_text_base','after-text-base'])}${renderQuestionTables(question,['after_text_base','after-text-base'])}${renderQuestionEquations(question,['after_text_base','after-text-base'])}${renderQuestionImages(question,['before_statement','before-statement'])}`;
  const after = `${renderQuestionImages(question,['statement','enunciado','after_statement','after-statement'])}${renderQuestionTables(question,['statement','after_statement'])}${renderQuestionEquations(question,['statement','after_statement'])}`;
  const body = renderQuestionBodyContent(question);
  const stem = body ? `<div class="exam-stem" data-statement-for="${safeAttr(question.id)}">${body}</div>` : '';
  return `${before}${stem}${after}${renderQuestionReferences(question)}`;
}
function renderOptionContent(question, key, value) {
  const letter = String(key || '').trim().toUpperCase();
  const blocks = question.alternativeContent?.[letter] || [];
  const blockImageIds = collectBlockImageAssetIds(blocks);
  const attachedImages = (question.images || []).some(image => optionImageLetter(image.position) === letter);
  const hasVisual = blocks.length > 0 || blockImageIds.size > 0 || attachedImages;
  const rawText = String(value ?? '');
  const displayText = hasVisual
    ? rawText.replace(/^\s*(?:imagem|figura)\s+da\s+alternativa\s+[A-Z]\s*(?:\([^)]*\))?\.?\s*$/i, '')
    : rawText;
  const content = blocks.length ? renderContentBlocks(question, blocks) : richText(displayText);
  const linkedImages = renderOptionImages(question, letter, blockImageIds);
  return `${content}${linkedImages}`;
}
function getAlternativeAnswerLabel(question, key) {
  const letter = String(key || '').trim().toUpperCase();
  const hasVisual = (question.images || []).some(image => optionImageLetter(image.position) === letter) ||
    (question.alternativeContent?.[letter] || []).length > 0 || collectBlockImageAssetIds(question.alternativeContent?.[letter] || []).size > 0;
  const plain = String(question.alternatives?.[key] ?? '').trim();
  const readablePlain = hasVisual
    ? plain.replace(/^\s*(?:imagem|figura)\s+da\s+alternativa\s+[A-Z]\s*(?:\([^)]*\))?\.?\s*$/i, '').trim()
    : plain;
  if (readablePlain) return readablePlain;
  const blocks = question.alternativeContent?.[letter] || [];
  const fragments = blocks.map(block => {
    const type = String(block.type || '').toLowerCase();
    if (type === 'poem') return (block.stanzas || []).flat().join(' / ');
    if (type === 'list') return (block.items || []).map(item => item.text || '').filter(Boolean).join('; ');
    return block.text ?? block.content ?? block.latex ?? block.expression ?? block.formula ?? block.label ?? '';
  }).map(value => String(value).trim()).filter(Boolean);
  return fragments.join(' · ') || (blocks.length || hasVisual ? 'Conteúdo visual ou estruturado' : '');
}
function renderTextBaseContent(textBase, relatedQuestions = []) {
  if (textBase?.blocks?.length) return renderContentBlocks({ images: [] }, textBase.blocks);
  return richText(textBaseDisplayContent(textBase, relatedQuestions));
}

function renderResponseOptions(question, current = '', answerRecord = {}, config = null, final = false) {
  const locked = answerIsLocked(answerRecord, config);
  const disabled = locked ? 'disabled' : '';
  if (question.type === 'true_false') {
    return `<div class="answer-options" id="options-q-${safeAttr(question.id)}">${[['V','Verdadeiro'],['F','Falso']].map(([value,label]) => `<label class="answer-option"><input type="radio" name="answer-${safeAttr(question.id)}" value="${value}" ${current === value ? 'checked' : ''} ${disabled}><span><b>${value}</b> — ${label}</span></label>`).join('')}</div>`;
  }
  if (question.type === 'assertion_set') {
    const chars = String(current || '').split('');
    return `<div class="answer-options" id="options-q-${safeAttr(question.id)}">${question.statements.map((item,index) => `<label class="statement-answer"><span><b>${index + 1}.</b> ${richText(item.text)}</span><select data-statement-index="${index}" aria-label="Resposta da afirmação ${index + 1}" ${disabled}><option value="">Selecione</option><option value="V" ${chars[index] === 'V' ? 'selected' : ''}>Verdadeiro</option><option value="F" ${chars[index] === 'F' ? 'selected' : ''}>Falso</option></select></label>`).join('')}</div>`;
  }
  const dimmed = new Set(answerRecord?.dimmedOptions || answerRecord?.eliminatedOptions || []);
  const released = answerCorrectionReleased(answerRecord, config, final);
  const canShowComment = released && (final ? config?.commentMode !== 'hidden' : config?.commentMode === 'available');
  const selectedKey = String(current || '').trim().toUpperCase();
  const isComplete = responseIsComplete(question, current);
  const isCorrect = isComplete && responseIsCorrect(question, current);
  return `<div class="answer-options" id="options-q-${safeAttr(question.id)}">${Object.entries(question.alternatives || {}).map(([key,value]) => {
    const selected = selectedKey === key.toUpperCase();
    const isDimmed = dimmed.has(key) || dimmed.has(String(key).toUpperCase());
    return `<div class="answer-option-row"><label class="answer-option ${isDimmed ? 'dimmed' : ''}" data-hold-option="${safeAttr(key)}" data-question-option="${safeAttr(question.id)}" aria-label="Alternativa ${escapeHTML(key)}"><input type="radio" name="answer-${safeAttr(question.id)}" value="${safeAttr(key)}" ${selected ? 'checked' : ''} ${disabled}><span class="option-content"><b>${escapeHTML(key)})</b> ${renderOptionContent(question,key,value)}</span></label></div>`;
  }).join('')}</div>`;
}

function renderQuestionFeedback(question, answer, config, final = false) {
  if (!answer) return '';
  const complete = responseIsComplete(question, answer.response);
  const reveal = answerCorrectionReleased(answer, config, final);
  if (!reveal) return '';
  const correct = complete && responseIsCorrect(question, answer.response);
  const expected = getExpectedAnswer(question);
  const expectedLabel = question.type === 'multiple_choice' ? `${expected}) ${getAlternativeAnswerLabel(question, expected)}` : String(expected || '');
  const selected = String(answer.response || '').trim().toUpperCase();
  const userLabel = complete
    ? (question.type === 'multiple_choice' ? `${selected}) ${getAlternativeAnswerLabel(question, selected)}` : selected)
    : (answer.response ? `Resposta parcial: ${String(answer.response)}` : 'Não respondeu');
  const showComment = final ? config?.commentMode !== 'hidden' : config?.commentMode === 'available';
  const selectedComment = showComment && complete && question.type === 'multiple_choice' ? getAlternativeExplanationText(question, selected) : '';
  const selectedImages = showComment && complete && question.type === 'multiple_choice' ? renderAlternativeExplanationImages(question, selected) : '';
  const explanationImages = showComment ? renderExplanationImages(question) : '';
  const hasExplanation = Boolean(showComment && (question.explanation || explanationImages));
  const hasPartialResponse = !complete && String(answer.response || '').trim() !== '';
  const resultLabel = !complete ? (hasPartialResponse ? 'Resposta incompleta' : 'Em branco') : (correct ? 'Resposta correta' : 'Resposta incorreta');
  const stateClass = !complete ? (hasPartialResponse ? 'partial' : 'blank') : (correct ? 'correct' : 'wrong');
  const reasonControl = final && complete && !correct
    ? `<label class="feedback-error-reason"><span>O que melhor explica esse erro?</span><select data-error-reason data-answer-id="${safeAttr(answer.id)}"><option value="">Registrar motivo (opcional)</option><option value="content" ${answer.errorReason==='content'?'selected':''}>Falta de conteúdo</option><option value="interpretation" ${answer.errorReason==='interpretation'?'selected':''}>Interpretação do enunciado</option><option value="calculation" ${answer.errorReason==='calculation'?'selected':''}>Erro de cálculo</option><option value="confusion" ${answer.errorReason==='confusion'?'selected':''}>Confusão conceitual</option><option value="time" ${answer.errorReason==='time'?'selected':''}>Gestão do tempo</option><option value="insecurity" ${answer.errorReason==='insecurity'?'selected':''}>Insegurança na escolha</option><option value="other" ${answer.errorReason==='other'?'selected':''}>Outro motivo</option></select></label>` : '';
  return `<section class="answer-feedback-panel ${stateClass}" aria-live="polite">
    <div class="feedback-panel-heading"><div><span class="feedback-eyebrow">CORREÇÃO</span><h3>${resultLabel}</h3></div><span class="feedback-status-mark" aria-hidden="true">${!complete ? '—' : (correct ? '✓' : '×')}</span></div>
    ${correct
      ? `<div class="feedback-answer-comparison feedback-answer-comparison-single"><div class="feedback-answer-box correct-single-answer"><span>RESPOSTA CORRETA</span><b>${escapeHTML(userLabel)}</b></div></div>`
      : `<div class="feedback-answer-comparison"><div class="feedback-answer-box user-answer"><span>SUA RESPOSTA</span><b>${escapeHTML(userLabel)}</b></div><div class="feedback-answer-box expected-answer"><span>GABARITO</span><b>${escapeHTML(expectedLabel || 'Não informado')}</b></div></div>`}
    
    ${showComment && (selectedComment || selectedImages) ? `<div class="feedback-section feedback-selected-comment"><h4>${correct ? 'Comentário da alternativa marcada' : `Por que a alternativa ${escapeHTML(selected)} está incorreta`}</h4>${selectedComment ? `<p>${richText(selectedComment)}</p>` : ''}${selectedImages}</div>` : ''}
    ${hasExplanation ? `<div class="feedback-section feedback-full-explanation"><h4>Resolução comentada</h4>${question.explanation ? `<div class="feedback-explanation-copy">${richText(question.explanation)}</div>` : ''}${explanationImages}</div>` : ''}
    ${reasonControl}
  </section>`;
}

function navigationResponseLabel(question, response) {
  if (response == null || response === '') return '';
  const value = String(response).trim().toUpperCase();
  if (question?.type === 'assertion_set') {
    const cells = value.split('').map(letter => letter === 'V' || letter === 'F' ? letter : '·');
    return cells.every(letter => letter === '·') ? '' : cells.join('');
  }
  if (question?.type === 'true_false') return value === 'V' || value === 'F' ? value : '';
  return /^[A-Z]$/.test(value) ? value : '';
}
function updateNavigationAnswer(questionId) {
  const button = document.querySelector(`.exam-number[data-jump="${CSS.escape(questionId)}"]`);
  const question = questionById(questionId);
  if (!button || !question) return;
  const answer = state.activityAnswers.get(questionId);
  const label = navigationResponseLabel(question, answer?.response);
  const labelNode = button.querySelector('.exam-number-answer');
  if (label) {
    if (labelNode) labelNode.textContent = label;
    else button.insertAdjacentHTML('beforeend', `<span class="exam-number-answer">${escapeHTML(label)}</span>`);
    button.setAttribute('aria-label', `Questão ${button.querySelector('.exam-number-index')?.textContent || ''}, resposta marcada ${label}`);
  } else {
    labelNode?.remove();
    button.setAttribute('aria-label', `Questão ${button.querySelector('.exam-number-index')?.textContent || ''}`);
  }
  button.classList.toggle('answered', responseIsComplete(question, answer?.response));
  button.classList.toggle('correct-result', Boolean(answer?.correctionReleased && answer?.isCorrect === true));
  button.classList.toggle('wrong-result', Boolean(answer?.correctionReleased && answer?.isCorrect === false));
  button.classList.toggle('review-mark', Boolean(answer?.markedForReview));
}
function keepNavigationItemVisible(button, behavior = 'smooth') {
  const grid = $('#examNumberGrid');
  if (!button || !grid) return;
  const gridRect = grid.getBoundingClientRect();
  const buttonRect = button.getBoundingClientRect();
  const itemTop = buttonRect.top - gridRect.top + grid.scrollTop;
  const itemBottom = itemTop + buttonRect.height;
  const visibleTop = grid.scrollTop;
  const visibleBottom = visibleTop + grid.clientHeight;
  if (itemTop < visibleTop || itemBottom > visibleBottom) {
    const nextTop = Math.max(0, itemTop - Math.max(0, (grid.clientHeight - button.offsetHeight) / 2));
    grid.scrollTo({ top: nextTop, behavior });
  }
}
function setCurrentActivityNavigationQuestion(questionId) {
  if (!questionId || questionId === activeNavigationQuestionId) return;
  activeNavigationQuestionId = questionId;
  const previous = $('.exam-number.current');
  previous?.classList.remove('current');
  const button = document.querySelector(`.exam-number[data-jump="${CSS.escape(questionId)}"]`);
  if (button) {
    button.classList.add('current');
    keepNavigationItemVisible(button, 'auto');
  }
}
function syncActivityNavigationFromScroll() {
  activityNavigationFrame = null;
  if (!state.currentActivity || !['running', 'completed'].includes(state.currentActivity.status) || state.page !== 'activity') return;
  const cards = state.currentActivity.status === 'completed' ? $$('[data-result-question]') : $$('[data-question-card]');
  if (!cards.length) return;
  const anchor = Math.min(Math.max(110, window.innerHeight * .24), 230);
  let activeCard = null;
  let bestDistance = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom <= anchor || rect.top >= window.innerHeight) continue;
    const distance = Math.abs(rect.top - anchor);
    if (distance < bestDistance) { bestDistance = distance; activeCard = card; }
  }
  if (!activeCard) return;
  setCurrentActivityNavigationQuestion(activeCard.dataset.questionCard || activeCard.dataset.resultQuestion);
}
function scheduleActivityNavigationSync() {
  if (activityNavigationFrame != null) return;
  activityNavigationFrame = requestAnimationFrame(syncActivityNavigationFromScroll);
}
function unbindActivityNavigationSync() {
  if (activityQuestionObserver) activityQuestionObserver.disconnect();
  activityQuestionObserver = null;
  activeNavigationQuestionId = null;
  if (activityNavigationScrollHandler) window.removeEventListener('scroll', activityNavigationScrollHandler);
  if (activityNavigationResizeHandler) window.removeEventListener('resize', activityNavigationResizeHandler);
  activityNavigationScrollHandler = null;
  activityNavigationResizeHandler = null;
  if (activityNavigationFrame != null) cancelAnimationFrame(activityNavigationFrame);
  activityNavigationFrame = null;
}
function bindActivityNavigationSync() {
  unbindActivityNavigationSync();
  const resultMode = state.currentActivity?.status === 'completed';
  if (!state.currentActivity || !['running', 'completed'].includes(state.currentActivity.status) || state.page !== 'activity') return;
  const cards = resultMode ? $$('[data-result-question]') : $$('[data-question-card]');
  if (!cards.length) return;
  if ('IntersectionObserver' in window) {
    activityQuestionObserver = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting);
      if (!visible.length) return;
      const anchor = Math.min(Math.max(110, window.innerHeight * .24), 230);
      visible.sort((a, b) => Math.abs(a.boundingClientRect.top - anchor) - Math.abs(b.boundingClientRect.top - anchor));
      setCurrentActivityNavigationQuestion(visible[0].target.dataset.questionCard || visible[0].target.dataset.resultQuestion);
    }, { root: null, rootMargin: '-22% 0px -68% 0px', threshold: 0 });
    cards.forEach(card => activityQuestionObserver.observe(card));
    return;
  }
  // Fallback for older browsers only; modern browsers use the observer above.
  activityNavigationScrollHandler = scheduleActivityNavigationSync;
  activityNavigationResizeHandler = scheduleActivityNavigationSync;
  window.addEventListener('scroll', activityNavigationScrollHandler, { passive: true });
  window.addEventListener('resize', activityNavigationResizeHandler, { passive: true });
  scheduleActivityNavigationSync();
}

function renderConfidenceControl(questionId, answer = {}) {
  const choices = [
    ['unsure', 'Dúvida', 'Com dúvida'],
    ['guess', 'Chutei', 'Chutei'],
    ['confident', 'Confiante', 'Confiante']
  ];
  const selected = answer.confidence || 'unsure';
  const disabled = answer.correctionReleased ? 'disabled' : '';
  return `<div class="confidence-control" id="confidence-control-${safeAttr(questionId)}"><span>Como se sentiu?</span><div class="confidence-options" role="group" aria-label="Como se sentiu ao responder?">${choices.map(([value,label,full]) => `<button type="button" class="confidence-choice ${selected === value ? 'selected' : ''}" data-confidence-choice="${value}" data-confidence-question="${safeAttr(questionId)}" aria-pressed="${selected === value}" title="${full}" ${disabled}>${label}</button>`).join('')}</div></div>`;
}
function renderQuestionAnswerActions(q, answer, config) {
  const complete = responseIsComplete(q, answer?.response);
  const confirmed = Boolean(answer?.correctionReleased);
  const confirmAction = config.correctionMode === 'immediate' && complete && !confirmed
    ? `<button type="button" class="button primary small confirm-answer-button" data-action="confirm-answer" data-id="${safeAttr(q.id)}">Confirmar resposta</button>`
    : config.correctionMode === 'immediate' && confirmed ? '<span class="confirmed-answer-label">Resposta confirmada</span>' : '';
  const saveLabel = confirmed ? 'Resposta corrigida' : (answer?.response ? (complete ? 'Resposta salva · aguardando correção' : 'Resposta parcial salva') : 'Ainda não respondida');
  return `${confirmAction}<span class="save-indicator" id="saved-${safeAttr(q.id)}">${saveLabel}</span>`;
}

function renderActivityQuestionCard(q, index, options = {}) {
  const answer = state.activityAnswers.get(q.id);
  const config = normalizeActivityConfig(state.currentActivity.config || {});
  const textBase = options.textBase || null;
  const showBase = Boolean(options.showBase && textBase);
  const baseId = textBase?.id || '';
  const baseHtml = showBase ? `<div class="base-text" id="exam-base-${safeAttr(baseId)}"><b>${escapeHTML(textBase.title || 'Texto-base')}</b><div class="base-content" data-textbase-for="${safeAttr(q.id)}">${renderTextBaseContent(textBase, options.baseQuestions || [q])}</div></div>` : '';
  const returnToBase = textBase && !showBase ? `<button type="button" class="base-return" data-jump-textbase="${safeAttr(baseId)}">↩ Voltar ao texto-base</button>` : '';
  const questionHead = `<div class="exam-q-head"><b>Questão ${index + 1}</b><div class="question-meta"><span class="tag peach">${escapeHTML(questionSubject(q) || questionArea(q))}</span><span class="tag">${hasExplanationContent(q) ? 'Comentada' : 'Gabarito'}</span><button class="icon-action ${answer?.markedForReview ? 'active' : ''}" data-action="mark-review" data-id="${safeAttr(q.id)}" title="Marcar para revisar">⚑</button></div></div>`;
  const leadHtml = showBase ? `${baseHtml}${questionHead}` : `${questionHead}${returnToBase}`;
  return `<article class="glass-card exam-question ${showBase ? 'exam-question-base' : ''}" data-question-card="${safeAttr(q.id)}" id="exam-q-${safeAttr(q.id)}">${leadHtml}${renderQuestionComposition(q)}${renderResponseOptions(q, answer?.response || '', answer, config)}${renderQuestionImages(q,['after_alternatives','after-alternatives'])}${renderQuestionTables(q,['after_alternatives','after-alternatives'])}${renderQuestionEquations(q,['after_alternatives','after-alternatives'])}<div id="feedback-${safeAttr(q.id)}">${renderQuestionFeedback(q, answer, config)}</div><div class="question-tools">${renderConfidenceControl(q.id, answer || {})}<div class="question-answer-actions" id="question-answer-actions-${safeAttr(q.id)}">${renderQuestionAnswerActions(q, answer, config)}</div></div></article>`;
}

async function renderSession() {
  if (!state.currentActivity) return;
  renderPendingTasks();
  renderSavedActivities();
  let activity = state.currentActivity;
  await loadActivityAnswers(activity.id);
  await autoCorrectIntervalAnswers({ silent: true });
  const normalizedIds = orderQuestionIdsWithTextBaseGroups(activity.questionIds, state.data.questions);
  if (JSON.stringify(normalizedIds) !== JSON.stringify(activity.questionIds || [])) {
    activity = { ...activity, questionIds: normalizedIds, updatedAt: nowISO() };
    await putRecord(state.db, 'activities', activity);
    state.currentActivity = activity;
    state.data.activities = state.data.activities.map(item => item.id === activity.id ? activity : item);
  }
  const questions = (Array.isArray(activity.questionIds) ? activity.questionIds : []).map(questionById).filter(Boolean);
  const units = buildQuestionUnits(questions);
  const displayQuestions = flattenQuestionUnits(units);
  const questionIndex = new Map(displayQuestions.map((q,index)=>[q.id,index]));
  const config = normalizeActivityConfig(activity.config || {});
  const answered = displayQuestions.filter(q => answerCount(q.id)).length;
  let previousExamArea = '';
  const cardsHtml = units.map(unit => {
    const area = config.exam?.type === 'enem' ? questionArea(unit.questions[0]) : '';
    const areaHeading = area && area !== previousExamArea ? `<div class="enem-area-divider"><span>${escapeHTML(area)}</span><small>45 questões</small></div>` : '';
    if (area) previousExamArea = area;
    const cards = unit.questions.map((q,localIndex) => {
      const index = questionIndex.get(q.id) ?? 0;
      const base = unit.textBaseId ? textBaseById(unit.textBaseId) : null;
      return renderActivityQuestionCard(q, index, { textBase: base, baseQuestions: unit.questions, showBase: Boolean(base && localIndex === 0) });
    }).join('');
    return areaHeading + cards;
  }).join('');
  const examMeta = config.exam?.type === 'enem' ? ` · ${config.exam.day}º dia/2 · ${escapeHTML((config.exam.areas || []).join(' + '))}` : '';
  const numberGridHtml = displayQuestions.map((q,index) => {
    const answer = state.activityAnswers.get(q.id);
    const navAnswer = navigationResponseLabel(q, answer?.response);
    return `<button class="exam-number ${answerCount(q.id) ? 'answered' : ''} ${answer?.correctionReleased && answer?.isCorrect === true ? 'correct-result' : ''} ${answer?.correctionReleased && answer?.isCorrect === false ? 'wrong-result' : ''} ${answer?.markedForReview ? 'review-mark' : ''}" data-jump="${safeAttr(q.id)}" type="button" aria-label="Questão ${index + 1}${navAnswer ? `, resposta marcada ${safeAttr(navAnswer)}` : ''}"><span class="exam-number-index">${index + 1}</span>${navAnswer ? `<span class="exam-number-answer">${escapeHTML(navAnswer)}</span>` : ''}</button>`;
  }).join('');
  const initialMarkedCount = markedQuestionCount(activity);
  const html = `<div class="exam-shell"><div class="exam-top"><div><div class="eyebrow">ATIVIDADE EM ANDAMENTO</div><div class="activity-title-line"><div class="exam-title">${escapeHTML(activity.title || 'Atividade sem título')}</div><button class="icon-action activity-rename-button" type="button" data-action="edit-activity-title" data-id="${safeAttr(activity.id)}" title="Renomear atividade" aria-label="Renomear atividade">✎</button></div><div class="exam-meta">${displayQuestions.length} questões${examMeta} · Salvamento automático local</div></div><div class="exam-meta" id="activityTimerDisplay">${config.timerEnabled ? '⏱ 00:00' : 'Sem cronômetro'}</div></div><div class="exam-progress"><i id="examProgressBar" style="width:${displayQuestions.length ? answered / displayQuestions.length * 100 : 0}%"></i></div><div class="exam-layout"><div class="exam-questions">${cardsHtml}</div><aside class="exam-side"><section class="glass-card exam-nav-panel"><div class="exam-nav-heading"><h3>Navegação</h3><span class="exam-marked-count ${initialMarkedCount ? 'has-marks' : ''}" id="examMarkedCount" aria-live="polite" aria-label="${initialMarkedCount} questão(ões) marcada(s) para revisar">${initialMarkedCount}</span></div><div class="exam-number-grid" id="examNumberGrid">${numberGridHtml}</div></section><section class="glass-card exam-actions-panel"><button class="button primary" data-action="finish-activity">Entregar atividade</button><button class="button secondary" data-action="exit-activity">Salvar e sair</button><button class="button danger" data-action="discard-activity">Descartar e criar outra</button></section></aside></div><div class="exam-bottom"><span class="exam-meta" id="examAnsweredCount">${answered} de ${displayQuestions.length} respondidas</span><button class="text-button" data-action="finish-activity">Entregar atividade ↗</button></div></div>`;
  unobserveAssetImages($('#activitySession'));
  $('#activitySession').innerHTML = html;
  $('.activity-layout').classList.add('hidden');
  $('#activityNoQuestions').classList.add('hidden');
  $('#activitySession').classList.remove('hidden');
  await hydrateAssetImages($('#activitySession'));
  for (const question of displayQuestions) {
    const marks = state.activityAnswers.get(question.id)?.highlights || [];
    applyTextMarks($(`[data-statement-for="${CSS.escape(question.id)}"]`), marks, 'statement', getQuestionHighlightColor(question));
    applyTextMarks($(`[data-textbase-for="${CSS.escape(question.id)}"]`), marks, 'textBase', getQuestionHighlightColor(question));
  }
  bindActivityNavigationSync();
  if (activity.config.timerEnabled) updateTimerLabel();
}
async function saveQuestionResponse(questionId) {
  const question = questionById(questionId);
  if (!question || !state.currentActivity) return;
  const config = normalizeActivityConfig(state.currentActivity.config || {});
  const previous = state.activityAnswers.get(questionId) || {};
  if (answerIsLocked(previous, config)) {
    const options = $('#options-q-' + CSS.escape(questionId));
    if (options) options.outerHTML = renderResponseOptions(question, previous.response || '', previous, config);
    return;
  }
  const response = getResponseFromQuestion(questionId, question);
  const record = {
    ...previous, id: `${state.currentActivity.id}::${questionId}`, activityId: state.currentActivity.id,
    questionId, response, confidence: previous.confidence || 'unsure', markedForReview: previous.markedForReview || false,
    correctionReleased: false, isCorrect: null, answeredAt: null, updatedAt: nowISO()
  };
  await putRecord(state.db, 'answers', record);
  syncAnswerCache(record);
  refreshQuestionAnswerUI(questionId);
  const count = state.currentActivity.questionIds.reduce((total, id) => total + answerCount(id), 0);
  const answeredCount = $('#examAnsweredCount');
  if (answeredCount) answeredCount.textContent = `${count} de ${state.currentActivity.questionIds.length} respondidas`;
  const progress = $('#examProgressBar');
  if (progress) progress.style.width = `${count / state.currentActivity.questionIds.length * 100}%`;
  updateNavigationAnswer(questionId);
  await autoCorrectIntervalAnswers();
}
function refreshQuestionAnswerUI(questionId) {
  const question = questionById(questionId);
  const answer = state.activityAnswers.get(questionId);
  if (!question || !answer) return;
  const config = normalizeActivityConfig(state.currentActivity?.config || {});
  const options = $('#options-q-' + CSS.escape(questionId));
  if (options) options.outerHTML = renderResponseOptions(question, answer.response || '', answer, config);
  const feedback = $('#feedback-' + CSS.escape(questionId));
  if (feedback) feedback.innerHTML = renderQuestionFeedback(question, answer, config);
  const actions = $('#question-answer-actions-' + CSS.escape(questionId));
  if (actions) actions.innerHTML = renderQuestionAnswerActions(question, answer, config);
  const confidence = $('#confidence-control-' + CSS.escape(questionId));
  if (confidence) confidence.outerHTML = renderConfidenceControl(questionId, answer);
  updateNavigationAnswer(questionId);
}
async function confirmQuestionAnswer(questionId) {
  const question = questionById(questionId);
  if (!question || !state.currentActivity || state.currentActivity.config?.correctionMode !== 'immediate') return;
  const old = state.activityAnswers.get(questionId);
  if (!old || !responseIsComplete(question, old.response)) return toast('Marque uma resposta completa antes de confirmar.');
  if (old.correctionReleased) return;
  const updated = { ...old, correctionReleased: true, confirmedAt: nowISO(), answeredAt: nowISO(), isCorrect: responseIsCorrect(question, old.response), updatedAt: nowISO() };
  await putRecord(state.db, 'answers', updated);
  syncAnswerCache(updated);
  refreshQuestionAnswerUI(questionId);
  toast(updated.isCorrect ? 'Resposta correta.' : 'Resposta registrada. Confira o gabarito.');
}
async function autoCorrectIntervalAnswers({ silent = false } = {}) {
  const activity = state.currentActivity;
  if (!activity || activity.status !== 'running') return 0;
  const config = normalizeActivityConfig(activity.config || {});
  if (config.correctionMode !== 'interval') return 0;

  // Serialize threshold checks so two quick answer saves cannot release the same response twice.
  if (state.intervalCorrectionPromise) {
    await state.intervalCorrectionPromise;
    return autoCorrectIntervalAnswers({ silent });
  }

  const runCorrection = async () => {
    const interval = config.correctionInterval;
    let totalReleased = 0;
    let totalCorrect = 0;

    while (true) {
      const pending = activity.questionIds
        .map(id => questionById(id))
        .filter(Boolean)
        .map(question => ({ question, answer: state.activityAnswers.get(question.id) }))
        .filter(({ question, answer }) => answer && !answer.correctionReleased && responseIsComplete(question, answer.response));

      if (pending.length < interval) break;

      // Each set is formed only from responses actually completed, never from fixed question numbers.
      const selected = pending.slice(0, interval);
      const stamp = nowISO();
      const updates = selected.map(({ question, answer }) => ({
        ...answer,
        correctionReleased: true,
        confirmedAt: stamp,
        answeredAt: stamp,
        isCorrect: responseIsCorrect(question, answer.response),
        updatedAt: stamp
      }));

      await writeBatch(state.db, { answers: updates });
      updates.forEach(update => syncAnswerCache(update));
      updates.forEach(update => refreshQuestionAnswerUI(update.questionId));
      totalReleased += updates.length;
      totalCorrect += updates.filter(update => update.isCorrect).length;
    }

    if (totalReleased && !silent) toast(`Correção automática: ${totalCorrect}/${totalReleased} acertos.`);
    return totalReleased;
  };

  state.intervalCorrectionPromise = runCorrection();
  try {
    return await state.intervalCorrectionPromise;
  } finally {
    state.intervalCorrectionPromise = null;
  }
}
async function setConfidence(questionId, confidence) {
  if (!state.currentActivity) return;
  const old = state.activityAnswers.get(questionId) || answerById(`${state.currentActivity.id}::${questionId}`) || { id: `${state.currentActivity.id}::${questionId}`, activityId: state.currentActivity.id, questionId, response: '' };
  if (answerIsLocked(old, normalizeActivityConfig(state.currentActivity?.config || {}))) return;
  const next = { ...old, confidence, updatedAt: nowISO() };
  await putRecord(state.db, 'answers', next);
  syncAnswerCache(next);
  const group = document.querySelector(`[data-confidence-question="${CSS.escape(questionId)}"]`)?.closest('.confidence-control');
  if (group) group.querySelectorAll('[data-confidence-choice]').forEach(button => {
    const selected = button.dataset.confidenceChoice === confidence;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function markedQuestionCount(activity = state.currentActivity) {
  if (!activity?.id || !Array.isArray(activity.questionIds)) return 0;
  const allowedIds = new Set(activity.questionIds.map(id => String(id)));
  const markedIds = new Set();
  for (const answer of state.data.answers || []) {
    const questionId = answerQuestionId(answer);
    if (answerActivityId(answer) === String(activity.id) && answer?.markedForReview === true && allowedIds.has(questionId)) {
      markedIds.add(questionId);
    }
  }
  // loadActivityAnswers also resolves the canonical activity::question ID used by
  // older records, so this session-scoped cache safely covers legacy answers too.
  if (state.currentActivity?.id === activity.id) {
    for (const [questionId, answer] of state.activityAnswers || []) {
      const key = String(questionId);
      if (allowedIds.has(key) && answer?.markedForReview === true) markedIds.add(key);
    }
  }
  return markedIds.size;
}
function updateMarkedQuestionCounter() {
  const counter = $('#examMarkedCount');
  if (!counter) return;
  const count = markedQuestionCount();
  counter.textContent = String(count);
  counter.classList.toggle('has-marks', count > 0);
  counter.setAttribute('aria-label', `${count} questão(ões) marcada(s) para revisar`);
}
async function toggleReviewMark(questionId) {
  if (!state.currentActivity) return;
  const old = state.activityAnswers.get(questionId) || answerById(`${state.currentActivity.id}::${questionId}`) || { id: `${state.currentActivity.id}::${questionId}`, activityId: state.currentActivity.id, questionId, response: '' };
  const next = { ...old, id: old.id || `${state.currentActivity.id}::${questionId}`, activityId: state.currentActivity.id, questionId: String(questionId), markedForReview: !old.markedForReview, updatedAt: nowISO() };
  await putRecord(state.db, 'answers', next);
  syncAnswerCache(next);
  const button = document.querySelector(`[data-action="mark-review"][data-id="${CSS.escape(questionId)}"]`);
  if (button) button.classList.toggle('active', next.markedForReview);
  const navButton = document.querySelector(`.exam-number[data-jump="${CSS.escape(questionId)}"]`);
  if (navButton) navButton.classList.toggle('review-mark', next.markedForReview);
  updateMarkedQuestionCounter();
}
function activityElapsedSeconds(activity, now = Date.now()) {
  if (!activity) return 0;
  const hasStoredElapsed = Number.isFinite(Number(activity.elapsedSecs));
  const accumulated = hasStoredElapsed ? Math.max(0, Number(activity.elapsedSecs)) : 0;
  const activeSince = activity.activeSince || (!hasStoredElapsed && activity.status === 'running' ? activity.startedAt : null);
  return accumulated + (activeSince ? timeAgoSeconds(activeSince, now) : 0);
}
function startActivityTimer() {
  clearInterval(state.activityTimer);
  if (!state.currentActivity?.config.timerEnabled) return;
  state.activityStart = Date.parse(state.currentActivity.activeSince || state.currentActivity.startedAt) || Date.now();
  const tick = () => {
    if (!state.currentActivity || state.currentActivity.status !== 'running') { clearInterval(state.activityTimer); return; }
    const limit = Math.max(1, Number(state.currentActivity.config.timerMinutes) || 90) * 60;
    const remaining = limit - activityElapsedSeconds(state.currentActivity);
    updateTimerLabel(remaining);
    if (remaining <= 0) { clearInterval(state.activityTimer); finishActivity(true).catch(error => { state.finishingActivityId = null; console.error(error); toast('Não foi possível concluir a atividade automaticamente. Suas respostas continuam salvas.', 6000); }); }
  };
  tick();
  state.activityTimer = setInterval(tick, 1000);
}
function updateTimerLabel(remaining = null) {
  const element = $('#activityTimerDisplay');
  if (!element || !state.currentActivity?.config.timerEnabled) return;
  const total = Math.max(1, Number(state.currentActivity.config.timerMinutes) || 90) * 60;
  const left = remaining == null ? Math.max(0, total - activityElapsedSeconds(state.currentActivity)) : remaining;
  const h = Math.floor(left / 3600); const m = Math.floor(left % 3600 / 60); const s = Math.floor(left % 60);
  element.textContent = `⏱ ${h ? `${String(h).padStart(2,'0')}:` : ''}${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}
async function finishActivity(timeExpired = false) {
  if (!state.currentActivity || state.currentActivity.status !== 'running') return;
  const finishingId = state.currentActivity.id;
  state.activityResultReturnPage = null;
  if (state.finishingActivityId === finishingId) return;
  if (!timeExpired && !(await confirmDialog({ title: 'Entregar atividade?', message: 'As respostas salvas serão corrigidas e o resultado ficará disponível no histórico.', confirmLabel: 'Entregar atividade', cancelLabel: 'Continuar resolvendo' }))) return;
  state.finishingActivityId = finishingId;
  clearInterval(state.activityTimer);
  const activity = { ...state.currentActivity, config: normalizeActivityConfig(state.currentActivity.config || {}) };
  state.currentActivity = activity;
  const questions = activity.questionIds.map(questionById).filter(Boolean);
  await loadActivityAnswers(activity.id);
  const responseRecords = [];
  const answerUpdates = [];
  const reviewUpdates = [];
  const pendingReviewsByQuestion = new Map(state.data.reviews.filter(item => item.status !== 'completed').map(item => [item.questionId, item]));
  let correct = 0; let wrong = 0; let blank = 0; let netScore = 0;
  for (const question of questions) {
    const answer = state.activityAnswers.get(question.id) || { response: '', confidence: 'unsure', markedForReview: false };
    const hasResponse = responseIsComplete(question, answer.response);
    const isCorrect = hasResponse && responseIsCorrect(question, answer.response);
    if (!hasResponse) blank++;
    else if (isCorrect) correct++;
    else wrong++;
    if (isCorrect) netScore += 1;
    else if (hasResponse && activity.config.negativeScoring && question.type === 'multiple_choice') {
      const count = Object.keys(question.alternatives || {}).length;
      if (count > 1) netScore -= 1 / (count - 1);
    }
    const updated = { ...answer, id: `${activity.id}::${question.id}`, activityId: activity.id, questionId: question.id, isCorrect: hasResponse ? isCorrect : null, correctionReleased: true, completedAt: nowISO(), updatedAt: nowISO() };
    answerUpdates.push(updated);
    state.activityAnswers.set(question.id, updated);
    const oldReview = pendingReviewsByQuestion.get(question.id);
    if (hasResponse && isCorrect && answer.confidence === 'confident' && !answer.markedForReview && oldReview) {
      reviewUpdates.push({ ...oldReview, status: 'completed', completedAt: nowISO(), updatedAt: nowISO() });
    } else if ((hasResponse && (!isCorrect || answer.confidence !== 'confident')) || answer.markedForReview) {
      const days = !hasResponse ? 1 : !isCorrect ? 1 : answer.confidence === 'guess' ? 2 : 4;
      const reason = !hasResponse ? 'Marcada durante a atividade' : !isCorrect ? 'Resposta incorreta' : answer.markedForReview ? 'Marcada durante a atividade' : 'Resposta com baixa confiança';
      const review = { id: oldReview?.id || makeId('review'), questionId: question.id, sourceActivityId: activity.id, status: 'pending', reason, dueAt: new Date(Date.now() + days * 86400000).toISOString(), createdAt: oldReview?.createdAt || nowISO(), updatedAt: nowISO() };
      reviewUpdates.push(review);
    }
    responseRecords.push({ question, answer: updated, isCorrect, hasResponse });
  }
  await writeBatch(state.db, { answers: answerUpdates, ...(reviewUpdates.length ? { reviews: reviewUpdates } : {}) });
  const durationSecs = activityElapsedSeconds(activity);
  const resultRecords = responseRecords.map(item => ({ question: item.question, hasResponse: item.hasResponse, isCorrect: item.isCorrect }));
  const triEstimate = estimateTriTheta(resultRecords);
  const difficultyConsistency = calculateDifficultyConsistency(resultRecords);
  const result = {
    total: questions.length, answered: correct + wrong, correct, wrong, blank,
    percentage: questions.length ? Math.round(correct / questions.length * 100) : 0,
    netScore: Number(netScore.toFixed(3)), rawScore: correct,
    triEstimate, difficultyConsistency, durationSecs, timeExpired, finishedAt: nowISO()
  };
  const completed = { ...activity, status: 'completed', activeSince: null, elapsedSecs: durationSecs, endedAt: nowISO(), durationSecs, result, updatedAt: nowISO() };
  await putRecord(state.db, 'activities', completed);
  state.currentActivity = completed;
  await refreshData();
  state.finishingActivityId = null;
  await renderResult(completed);
}
async function renderResult(activity) {
  unbindActivityNavigationSync();
  const questions = (Array.isArray(activity.questionIds) ? activity.questionIds : []).map(questionById).filter(Boolean);
  await loadActivityAnswers(activity.id);
  const result = activity.result || {};
  const activityRecords = activityPerformanceRecords(activity);
  const renderResultBreakdown = keyGetter => {
    const map = new Map();
    activityRecords.forEach(record => {
      const key = keyGetter(record.question) || 'Não informada';
      const item = map.get(key) || { total: 0, answered: 0, correct: 0, blank: 0 };
      item.total++;
      if (record.hasResponse) { item.answered++; if (record.isCorrect) item.correct++; }
      else item.blank++;
      map.set(key,item);
    });
    return [...map.entries()].sort((a,b)=>b[1].total-a[1].total || a[0].localeCompare(b[0],'pt-BR')).map(([name,item]) => `<div class="result-breakdown-row"><span><b>${escapeHTML(name)}</b><small>${item.correct}/${item.answered} acertos · ${item.blank} em branco · ${item.total} questões</small></span><strong>${item.answered ? `${Math.round(item.correct/item.answered*100)}%` : '—'}</strong></div>`).join('');
  };
  const resultBreakdown = `<section class="glass-card result-breakdown"><div class="eyebrow">DIAGNÓSTICO DA ATIVIDADE</div><div class="result-breakdown-grid"><div><h3>Por matéria</h3>${renderResultBreakdown(question=>questionSubject(question)||questionArea(question))}</div><div><h3>Por dificuldade</h3>${renderResultBreakdown(question=>question.difficulty||'Sem nível')}</div></div></section>`;
  const resultConfig = normalizeActivityConfig({ ...(activity.config || {}), correctionMode: 'end' });
  const resultNavHtml = questions.map((question,index) => {
    const answer = state.activityAnswers.get(question.id) || {};
    const navAnswer = navigationResponseLabel(question, answer.response);
    return `<button class="exam-number ${responseIsComplete(question, answer.response) ? 'answered' : ''} ${answer.markedForReview ? 'review-mark' : ''} ${answer.correctionReleased && answer.isCorrect === true ? 'correct-result' : ''} ${answer.correctionReleased && answer.isCorrect === false ? 'wrong-result' : ''}" data-jump="${safeAttr(question.id)}" type="button" aria-label="Questão ${index + 1}${navAnswer ? `, resposta marcada ${safeAttr(navAnswer)}` : ''}"><span class="exam-number-index">${index + 1}</span>${navAnswer ? `<span class="exam-number-answer">${escapeHTML(navAnswer)}</span>` : ''}</button>`;
  }).join('');
  const resultMarkedCount = markedQuestionCount(activity);
  const renderedResultTextBases = new Set();
  const questionsByTextBase = new Map();
  for (const question of questions) {
    if (!question.textBaseId) continue;
    if (!questionsByTextBase.has(question.textBaseId)) questionsByTextBase.set(question.textBaseId, []);
    questionsByTextBase.get(question.textBaseId).push(question);
  }
  const returnPage = state.activityResultReturnPage;
  const returnLabel = returnPage === 'home' ? 'Voltar ao início' : returnPage === 'performance' ? 'Voltar ao desempenho' : 'Nova atividade';
  const returnButton = returnPage
    ? `<button class="button secondary" data-page="${safeAttr(returnPage)}">${returnLabel}</button>`
    : '<button class="button secondary" data-action="new-activity">Nova atividade</button>';
  $('#activitySession').innerHTML = `<div class="exam-shell"><div class="exam-top"><div><div class="eyebrow">RESULTADO DA ATIVIDADE</div><div class="activity-title-line"><div class="exam-title">${escapeHTML(activity.title || 'Atividade sem título')}</div><button class="icon-action activity-rename-button" type="button" data-action="edit-activity-title" data-id="${safeAttr(activity.id)}" title="Renomear atividade" aria-label="Renomear atividade">✎</button></div><div class="exam-meta">Concluída em ${formatDate(activity.endedAt, true)} · ${durationLabel(result.durationSecs)}</div></div>${returnButton}</div><article class="glass-card result-hero"><div class="eyebrow">APROVEITAMENTO</div><div class="result-score"><strong>${result.percentage ?? 0}%</strong><span>${result.correct ?? 0} acertos em ${result.total ?? 0} questões</span></div><div class="metric-row"><div class="metric"><strong>${result.correct ?? 0}</strong><span>acertos</span></div><div class="metric"><strong>${result.wrong ?? 0}</strong><span>erros</span></div><div class="metric"><strong>${result.blank ?? 0}</strong><span>em branco</span></div><div class="metric"><strong>${durationLabel(result.durationSecs)}</strong><span>tempo</span></div></div>${activity.config?.negativeScoring ? `<div class="result-score-note">Pontuação líquida: ${Number(result.netScore ?? 0).toFixed(2).replace('.', ',')}</div>` : ''}</article>${resultBreakdown}<div class="result-review-heading"><div class="eyebrow">REVISÃO DAS RESPOSTAS</div><h2>Questões e correções</h2></div><div class="exam-layout result-exam-layout"><div class="exam-questions result-questions">${questions.map((q,index) => {
    const answer = state.activityAnswers.get(q.id) || { id: `${activity.id}::${q.id}`, response: '', correctionReleased: true };
    const textBase = textBaseById(q.textBaseId);
    const showTextBase = Boolean(textBase && !renderedResultTextBases.has(q.textBaseId));
    if (showTextBase) renderedResultTextBases.add(q.textBaseId);
    const finalAnswer = { ...answer, correctionReleased: true, isCorrect: responseIsComplete(q, answer.response) ? responseIsCorrect(q, answer.response) : null };
    const readonlyConfig = { ...resultConfig, correctionMode: 'immediate' };
    return `<article class="result-question" data-result-question="${safeAttr(q.id)}" id="exam-q-${safeAttr(q.id)}">${showTextBase ? `<div class="base-text" id="result-base-${safeAttr(q.textBaseId)}"><b>${escapeHTML(textBase.title || 'Texto-base')}</b><div class="base-content" data-result-textbase-for="${safeAttr(q.id)}">${renderTextBaseContent(textBase, questionsByTextBase.get(q.textBaseId) || [q])}</div></div>` : ''}<h3><span>Questão ${index+1} · ${escapeHTML(questionSubject(q) || questionArea(q) || '')}</span></h3>${!showTextBase && textBase ? `<a class="base-return" href="#result-base-${safeAttr(q.textBaseId)}">↩ Ver texto-base</a>` : ''}<div class="result-statement" data-result-statement-for="${safeAttr(q.id)}">${renderQuestionComposition(q)}</div>${renderResponseOptions(q, answer.response || '', finalAnswer, readonlyConfig, true)}${renderQuestionImages(q,['after_alternatives','after-alternatives'])}${renderQuestionTables(q,['after_alternatives','after-alternatives'])}${renderQuestionEquations(q,['after_alternatives','after-alternatives'])}${renderQuestionFeedback(q, finalAnswer, resultConfig, true)}<button class="text-button result-open-question" data-open-question="${safeAttr(q.id)}">Abrir questão completa ↗</button></article>`;
  }).join('')}</div><aside class="exam-side"><section class="glass-card exam-nav-panel"><div class="exam-nav-heading"><h3>Navegação</h3><span class="exam-marked-count ${resultMarkedCount ? 'has-marks' : ''}" id="examMarkedCount" aria-live="polite" aria-label="${resultMarkedCount} questão(ões) marcada(s) para revisar">${resultMarkedCount}</span></div><div class="exam-number-grid" id="examNumberGrid">${resultNavHtml}</div></section></aside></div><div class="exam-bottom"><button class="button secondary" data-page="performance">Ver desempenho</button><button class="button primary" data-action="new-activity">Voltar ao gerador</button></div></div>`;
  unobserveAssetImages($('#activitySession'));
  $('.activity-layout').classList.add('hidden');
  renderPendingTasks();
  renderSavedActivities();
  $('#activityNoQuestions').classList.add('hidden');
  $('#activitySession').classList.remove('hidden');
  await hydrateAssetImages($('#activitySession'));
  for (const question of questions) {
    const marks = state.activityAnswers.get(question.id)?.highlights || [];
    applyTextMarks($(`[data-result-statement-for="${CSS.escape(question.id)}"]`), marks, 'statement', getQuestionHighlightColor(question));
    applyTextMarks($(`[data-result-textbase-for="${CSS.escape(question.id)}"]`), marks, 'textBase', getQuestionHighlightColor(question));
  }
  bindActivityNavigationSync();
}

async function computeQuestionAccuracy() {
  const map = new Map();
  for (const answer of completedAnswers()) {
    const current = map.get(answer.questionId) || { attempts: 0, correct: 0 };
    current.attempts++; if (answer.isCorrect) current.correct++;
    current.accuracy = current.correct / current.attempts;
    map.set(answer.questionId, current);
  }
  return map;
}
function renderPerformance() {
  try {
  // A successful render must clear a warning left by an earlier failed refresh.
  $('#performanceError')?.classList.add('hidden');
  const allCompleted = (state.data.activities || []).filter(activity => activity.status === 'completed')
    .sort((a,b) => Date.parse(a.endedAt || a.createdAt) - Date.parse(b.endedAt || b.createdAt));
  const period = state.performancePeriod || 'all';
  const cutoff = period === 'all' ? 0 : Date.now() - Number(period) * 86400000;
  const completedActivities = allCompleted.filter(activity => Date.parse(activity.endedAt || activity.createdAt) >= cutoff);
  const uniqueSorted = values => [...new Set(values.filter(Boolean))].sort((a,b) => String(a).localeCompare(String(b),'pt-BR'));
  const filterOptions = [
    { id: 'performanceAreaFilter', stateKey: 'performanceArea', values: uniqueSorted((state.data.questions || []).map(questionArea)), placeholder: 'Todas as áreas' },
    { id: 'performanceSubjectFilter', stateKey: 'performanceSubject', values: uniqueSorted((state.data.questions || []).map(questionSubject)), placeholder: 'Todas as matérias' },
    { id: 'performanceTopicFilter', stateKey: 'performanceTopic', values: uniqueSorted((state.data.questions || []).flatMap(question => topicValues(question))), placeholder: 'Todos os assuntos' }
  ];
  for (const item of filterOptions) {
    const select = $(`#${item.id}`);
    if (!select) continue;
    const selected = state[item.stateKey] || '';
    select.innerHTML = `<option value="">${item.placeholder}</option>${item.values.map(value => `<option value="${safeAttr(value)}">${escapeHTML(value)}</option>`).join('')}`;
    select.value = item.values.includes(selected) ? selected : '';
    state[item.stateKey] = select.value;
  }
  const filters = { area: state.performanceArea, subject: state.performanceSubject, topic: state.performanceTopic };
  const answersByActivity = new Map();
  for (const answer of state.data.answers || []) {
    const activityId = answerActivityId(answer);
    const questionId = answerQuestionId(answer);
    if (!activityId || !questionId) continue;
    if (!answersByActivity.has(activityId)) answersByActivity.set(activityId, new Map());
    answersByActivity.get(activityId).set(questionId, answer);
  }
  const matchesQuestion = question => Boolean(question) && (!filters.area || questionArea(question) === filters.area) && (!filters.subject || questionSubject(question) === filters.subject) && (!filters.topic || topicValues(question).some(value => normalizeSearch(value) === normalizeSearch(filters.topic)));
  const buildActivityData = activities => activities.map(activity => ({ activity, records: activityPerformanceRecords(activity, answersByActivity).filter(record => matchesQuestion(record.question)) })).filter(item => item.records.length);
  const activityData = buildActivityData(completedActivities);
  const allRecords = activityData.flatMap(item => item.records); // Each completed activity is a separate attempt, including repeats.
  const answeredRecords = allRecords.filter(record => record.hasResponse);
  const unanswered = Math.max(0, allRecords.length - answeredRecords.length);
  const correct = answeredRecords.filter(record => record.isCorrect).length;
  const wrong = answeredRecords.length - correct;
  const precision = answeredRecords.length ? Math.round(correct / answeredRecords.length * 100) : 0;
  const overall = allRecords.length ? Math.round(correct / allRecords.length * 100) : 0;
  const distinctQuestions = new Set(answeredRecords.map(record => record.question.id)).size;
  const pending = (state.data.reviews || []).filter(review => review.status !== 'completed').length;
  const totalStudySeconds = activityData.reduce((sum, item) => sum + (Number(item.activity.durationSecs) || 0), 0);
  const hasPerformance = allRecords.length > 0;
  const hasCompleted = allCompleted.length > 0;
  $('#performanceEmpty')?.classList.toggle('hidden', hasCompleted);
  $('#performanceNoResults')?.classList.toggle('hidden', !hasCompleted || hasPerformance);
  $('#performanceData')?.classList.toggle('hidden', !hasPerformance);
  const periodControl = $('#performancePeriod');
  if (periodControl && periodControl.value !== period) periodControl.value = period;
  const periodLabel = period === 'all' ? 'todo o histórico' : `os últimos ${period} dias`;
  const activeFilters = [filters.area,filters.subject,filters.topic].filter(Boolean);
  const periodNote = $('#performancePeriodNote');
  if (periodNote) periodNote.textContent = `${activityData.length} atividades com questões correspondentes em ${periodLabel}.${activeFilters.length ? ` Filtros ativos: ${activeFilters.join(' · ')}.` : ''}`;
  if (!hasPerformance) {
    const placeholders = {
      performanceMetrics: '<div class="empty-inline">Nenhuma resposta para os filtros atuais.</div>',
      performanceOverview: '', confidenceStats: '<div class="empty-inline">Sem respostas registradas.</div>',
      areaBars: '<div class="empty-inline">Sem dados por área.</div>', subjectBars: '<div class="empty-inline">Sem dados por matéria.</div>',
      difficultyBars: '<div class="empty-inline">Sem dados por dificuldade.</div>', weakTopics: '<div class="empty-inline">Ainda não há assuntos analisáveis.</div>',
      errorPatternList: '<div class="empty-inline">Sem categorias de erro.</div>', errorReasonList: '<div class="empty-inline">Nenhum motivo registrado.</div>',
      performanceTrend: '<div class="empty-inline">Sem histórico suficiente.</div>', studyRecommendations: '<div class="empty-inline">Sem recomendações.</div>',
      activityHistory: '<div class="empty-inline">Nenhuma atividade neste filtro.</div>', triPanel: '<div class="empty-inline">Estimativa experimental indisponível.</div>'
    };
    for (const [id,html] of Object.entries(placeholders)) { const node=$(`#${id}`); if(node) node.innerHTML=html; }
    return;
  }

  const sampleLabel = answeredRecords.length < 10 ? 'Amostra pequena' : answeredRecords.length < 30 ? 'Amostra em formação' : 'Amostra mais consistente';
  const overview = $('#performanceOverview');
  if (overview) overview.innerHTML = `<section class="performance-overview-card"><div class="performance-overview-main"><span class="performance-overview-label">APROVEITAMENTO NAS RESPOSTAS</span><strong>${precision}%</strong><small>${correct} acertos em ${answeredRecords.length} respostas · ${sampleLabel.toLowerCase()}</small><div class="performance-progress-track"><i style="width:${precision}%"></i></div></div><div class="performance-overview-counts"><div><b class="good">${correct}</b><span>Acertos</span></div><div><b class="bad">${wrong}</b><span>Erros</span></div><div><b>${unanswered}</b><span>Em branco</span></div></div></section>`;
  $('#performanceMetrics').innerHTML = `<div class="metric-card"><strong>${allRecords.length}</strong><span>Tentativas de questão</span><small>${distinctQuestions} questões diferentes</small></div><div class="metric-card"><strong>${activityData.length}</strong><span>Atividades concluídas</span></div><div class="metric-card"><strong>${durationLabel(totalStudySeconds)}</strong><span>Tempo registrado</span></div><div class="metric-card"><strong>${pending}</strong><span>Revisões pendentes</span></div><div class="metric-card"><strong>${overall}%</strong><span>Aproveitamento incluindo brancos</span></div>`;

  const confidenceNames = { unsure: 'Com dúvida', guess: 'Chutei', confident: 'Confiante' };
  $('#confidenceStats').innerHTML = ['unsure','guess','confident'].map(level => {
    const subset = answeredRecords.filter(record => (record.answer.confidence || 'unsure') === level);
    const hits = subset.filter(record => record.isCorrect).length;
    return `<div class="confidence-stat"><span>${confidenceNames[level]}</span><b>${subset.length ? `${Math.round(hits / subset.length * 100)}%` : '—'}</b><small>${hits}/${subset.length} acertos</small></div>`;
  }).join('');

  const renderDistribution = (records, keyGetter, targetId, emptyText) => {
    const map = new Map();
    records.forEach(record => {
      const key = keyGetter(record.question) || 'Não informada';
      const item = map.get(key) || { total: 0, correct: 0 };
      item.total++; if (record.isCorrect) item.correct++; map.set(key,item);
    });
    const stats = [...map.entries()].map(([name,item]) => ({ name,...item, percentage: Math.round(item.correct / item.total * 100) })).sort((a,b) => b.total - a.total || a.name.localeCompare(b.name,'pt-BR'));
    const node = $(`#${targetId}`);
    if (node) node.innerHTML = stats.length ? stats.map(item => `<div class="bar-item"><div class="bar-label"><span>${escapeHTML(item.name)}</span><b>${item.percentage}% · ${item.total} tentativas</b></div><div class="bar-track"><i style="width:${item.percentage}%"></i></div></div>`).join('') : `<div class="empty-inline">${emptyText}</div>`;
  };
  renderDistribution(answeredRecords, question => questionArea(question), 'areaBars', 'Sem respostas por área.');
  renderDistribution(answeredRecords, question => questionSubject(question), 'subjectBars', 'Sem respostas por matéria.');
  renderDistribution(answeredRecords, question => question.difficulty, 'difficultyBars', 'Sem respostas classificadas por dificuldade.');

  const topicMap = new Map();
  answeredRecords.forEach(record => {
    const question = record.question;
    const topics = topicValues(question);
    for (const topic of topics.length ? topics : ['Sem assunto']) {
      const key = `${questionSubject(question) || questionArea(question) || 'Conteúdo'} · ${topic}`;
      const item = topicMap.get(key) || { subject: questionSubject(question) || questionArea(question) || 'Conteúdo', topic, total: 0, correct: 0, wrong: 0 };
      item.total++; if (record.isCorrect) item.correct++; else item.wrong++;
      topicMap.set(key,item);
    }
  });
  const topicStats = [...topicMap.entries()].map(([name,item]) => ({ name,...item, accuracy: item.correct / item.total })).sort((a,b) => a.accuracy - b.accuracy || b.total - a.total);
  $('#weakTopics').innerHTML = topicStats.length ? topicStats.slice(0,10).map(item => {
    const tag = item.total === 1 ? 'Indício inicial' : item.accuracy < .5 ? 'Atenção' : item.accuracy < .75 ? 'Reforçar' : 'Consistente';
    const statusClass = item.total === 1 ? 'warning-tag' : item.accuracy < .5 ? 'danger-tag' : item.accuracy < .75 ? 'warning-tag' : 'peach';
    return `<div class="compact-item performance-topic-row"><span><b>${escapeHTML(item.name)}</b><small>${item.correct}/${item.total} acertos · ${item.wrong} erros · ${item.total === 1 ? 'uma tentativa; sinal ainda inicial' : `${item.total} tentativas`}</small><em class="tag ${statusClass}">${tag}</em></span><strong>${Math.round(item.accuracy * 100)}%</strong></div>`;
  }).join('') : '<div class="empty-inline">Sem assuntos classificados.</div>';

  const errorPatterns = new Map();
  answeredRecords.filter(record => !record.isCorrect).forEach(record => {
    const rawCategories = record.question?.errorCategories;
    const categories = Array.isArray(rawCategories) ? rawCategories : (typeof rawCategories === 'string' ? [rawCategories] : []);
    for (const category of categories) { const label = String(category).trim(); if (label) errorPatterns.set(label,(errorPatterns.get(label) || 0) + 1); }
  });
  const rankedErrors = [...errorPatterns.entries()].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0,8);
  $('#errorPatternList').innerHTML = rankedErrors.length ? rankedErrors.map(([name,count]) => `<div class="compact-item"><span><b>${escapeHTML(name)}</b></span><strong>${count}</strong></div>`).join('') : '<div class="empty-inline">O banco não possui categorias de erro suficientes.</div>';
  const errorReasons = new Map();
  answeredRecords.filter(record => !record.isCorrect && record.answer.errorReason).forEach(record => { const reason=errorReasonLabel(record.answer.errorReason); errorReasons.set(reason,(errorReasons.get(reason)||0)+1); });
  const reasonEntries = [...errorReasons.entries()].sort((a,b)=>b[1]-a[1]);
  $('#errorReasonList').innerHTML = reasonEntries.length ? reasonEntries.map(([name,count])=>`<div class="compact-item"><span><b>${escapeHTML(name)}</b></span><strong>${count}</strong></div>`).join('') : '<div class="empty-inline">Nenhum motivo de erro informado.</div>';

  // Aggregate completed attempts by calendar week rather than by individual activity.
  const weekly = new Map();
  for (const item of activityData) {
    const date = new Date(item.activity.endedAt || item.activity.createdAt);
    if (!Number.isFinite(date.getTime())) continue;
    const weekday = (date.getDay() + 6) % 7;
    const start = new Date(date); start.setDate(date.getDate() - weekday); start.setHours(0,0,0,0);
    const key = start.toISOString().slice(0,10);
    const bucket = weekly.get(key) || { start, total: 0, correct: 0, answered: 0 };
    bucket.total += item.records.length;
    for (const record of item.records) if (record.hasResponse) { bucket.answered++; if (record.isCorrect) bucket.correct++; }
    weekly.set(key,bucket);
  }
  const trend = [...weekly.values()].sort((a,b)=>a.start-b.start).slice(-12);
  if (trend.length) {
    const w=560,h=164,pad=28;
    const coords=trend.map((item,index)=>{const percentage=item.answered?Math.round(item.correct/item.answered*100):0;return{x:trend.length===1?w/2:pad+index*(w-2*pad)/(trend.length-1),y:h-pad-(percentage/100)*(h-2*pad),value:percentage,label:item.start.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}),count:item.total};});
    const points=coords.map(point=>`${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
    $('#performanceTrend').innerHTML=`<div class="trend-summary"><b>${coords.at(-1).value}%</b><span>precisão na última semana com atividade · ${coords.at(-1).count} questões tentadas</span></div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Evolução semanal da precisão"><line x1="${pad}" y1="${pad}" x2="${w-pad}" y2="${pad}" class="trend-grid-line"/><line x1="${pad}" y1="${h/2}" x2="${w-pad}" y2="${h/2}" class="trend-grid-line"/><line x1="${pad}" y1="${h-pad}" x2="${w-pad}" y2="${h-pad}" class="trend-grid-line"/><polyline points="${points}" class="trend-line"/>${coords.map(point=>`<circle cx="${point.x}" cy="${point.y}" r="4" class="trend-point"><title>Semana de ${escapeHTML(point.label)}: ${point.value}% · ${point.count} questões</title></circle>`).join('')}</svg><div class="trend-axis"><span>0%</span><span>50%</span><span>100%</span></div>`;
  } else $('#performanceTrend').innerHTML='<div class="empty-inline">Ainda não há histórico semanal.</div>';

  const recommendationsEnabled = state.data.settings?.find(item=>item.key==='performanceRecommendationsEnabled')?.value !== false;
  const recommendations = topicStats.filter(item => item.accuracy < .8).slice(0,6);
  const recommendationToggle = $('#togglePerformanceRecommendations');
  if (recommendationToggle) recommendationToggle.textContent = recommendationsEnabled ? 'Pausar recomendações' : 'Ativar recomendações';
  $('#studyRecommendations').innerHTML = !recommendationsEnabled
    ? '<div class="empty-inline">Recomendações automáticas pausadas. A análise de desempenho continua disponível.</div>'
    : recommendations.map(item => {
      const early = item.total < 3;
      const priority = !early && item.total >= 3 && item.accuracy < .5;
      const label = early ? 'Sinal inicial' : priority ? 'Prioridade alta' : 'Reforçar';
      const ids = (state.data.questions || []).filter(question => (questionSubject(question) || questionArea(question) || 'Conteúdo') === item.subject && topicValues(question).some(value => normalizeSearch(value) === normalizeSearch(item.topic))).map(question => question.id);
      return `<article class="recommendation-item"><div><span class="tag ${early?'warning-tag':priority?'danger-tag':'warning-tag'}">${label}</span><b>${escapeHTML(item.name)}</b><small>${Math.round(item.accuracy*100)}% de precisão · ${item.total} tentativas${early?' · conclusão ainda preliminar':''}</small></div><button class="button small secondary" data-action="create-pending-topic-task" data-subject="${safeAttr(item.subject)}" data-topic="${safeAttr(item.topic)}" ${ids.length?'':'disabled'}>Criar tarefa</button></article>`;
    }).join('') || '<div class="empty-inline">Nenhuma prioridade identificada nos filtros atuais.</div>';

  $('#activityHistory').innerHTML = activityData.slice().reverse().map(item => {
    const records=item.records; const answered=records.filter(record=>record.hasResponse).length; const hits=records.filter(record=>record.hasResponse&&record.isCorrect).length; const errors=records.filter(record=>record.hasResponse&&!record.isCorrect).length; const blanks=records.length-answered; const score=answered?Math.round(hits/answered*100):0;
    return `<div class="history-row"><span><b>${escapeHTML(item.activity.title || 'Atividade sem título')}</b><small>${formatDate(item.activity.endedAt || item.activity.createdAt)} · ${hits} acertos · ${errors} erros · ${blanks} em branco · ${records.length} questões no filtro · ${durationLabel(item.activity.durationSecs)}</small></span><span class="activity-history-actions"><strong class="history-score">${score}%</strong><button class="text-button" data-action="edit-activity-title" data-id="${safeAttr(item.activity.id)}">Renomear</button><button class="text-button" data-action="view-activity-result" data-id="${safeAttr(item.activity.id)}">Ver resultado</button></span></div>`;
  }).join('') || '<div class="empty-inline">Nenhuma atividade concluída no período.</div>';
  renderTriEstimate(answeredRecords.map(record => record.answer), activityData.map(item=>item.activity), filters, answersByActivity);
  } catch (error) {
    console.error('Falha ao calcular o desempenho:', error);
    renderPerformanceFallback(error);
  }
}
function renderPerformanceFallback(error) {
  const activities = Array.isArray(state.data?.activities) ? state.data.activities : [];
  const answers = Array.isArray(state.data?.answers) ? state.data.answers : [];
  const completed = activities.filter(activity => activity?.status === 'completed');
  const completedIds = new Set(completed.map(activity => activity.id));
  const records = answers.filter(answer => answer && completedIds.has(answerActivityId(answer)) && answer.response !== '' && answer.response != null);
  const correct = records.filter(answer => answer.isCorrect === true).length;
  const wrong = records.filter(answer => answer.isCorrect === false).length;
  const totalQuestions = completed.reduce((sum, activity) => sum + (Array.isArray(activity.questionIds) ? activity.questionIds.length : 0), 0);
  const duration = completed.reduce((sum, activity) => sum + Math.max(0, Number(activity.durationSecs) || 0), 0);
  const precision = records.length ? Math.round(correct / records.length * 100) : 0;

  $('#performanceEmpty')?.classList.toggle('hidden', completed.length > 0);
  $('#performanceNoResults')?.classList.add('hidden');
  $('#performanceData')?.classList.toggle('hidden', completed.length === 0);
  const overview = $('#performanceOverview');
  if (overview && completed.length) {
    overview.innerHTML = `<section class="performance-overview-card"><div class="performance-overview-main"><span class="performance-overview-label">RESUMO DO HISTÓRICO</span><strong>${precision}%</strong><small>${correct} acertos em ${records.length} respostas registradas</small><div class="performance-progress-track"><i style="width:${precision}%"></i></div></div><div class="performance-overview-counts"><div><b class="good">${correct}</b><span>Acertos</span></div><div><b class="bad">${wrong}</b><span>Erros</span></div><div><b>${Math.max(0, totalQuestions - records.length)}</b><span>Sem resposta</span></div></div></section>`;
  }
  const metrics = $('#performanceMetrics');
  if (metrics && completed.length) {
    metrics.innerHTML = `<div class="metric-card"><strong>${totalQuestions}</strong><span>Questões em atividades concluídas</span></div><div class="metric-card"><strong>${completed.length}</strong><span>Atividades concluídas</span></div><div class="metric-card"><strong>${durationLabel(duration)}</strong><span>Tempo registrado</span></div><div class="metric-card"><strong>${records.length}</strong><span>Respostas registradas</span></div><div class="metric-card"><strong>${precision}%</strong><span>Aproveitamento nas respostas</span></div>`;
  }
  const errorPanel = $('#performanceError');
  if (errorPanel) {
    errorPanel.classList.remove('hidden');
    errorPanel.textContent = completed.length
      ? 'Não foi possível montar todos os indicadores com os dados atuais. Um resumo do histórico foi carregado; os registros continuam preservados.'
      : 'Não há atividades concluídas para analisar. Assim que uma atividade for entregue, o histórico aparecerá aqui.';
    if (error?.message) errorPanel.dataset.reason = String(error.message).slice(0, 180);
  }
  if (completed.length) {
    for (const id of ['confidenceStats','areaBars','subjectBars','difficultyBars','weakTopics','errorPatternList','errorReasonList','performanceTrend','studyRecommendations','activityHistory','triPanel']) {
      const node = $(`#${id}`);
      if (node) node.innerHTML = '<div class="empty-inline">Análise detalhada indisponível; o resumo e os registros continuam acessíveis.</div>';
    }
  }
}

let performanceRefreshSequence = 0;
async function refreshPerformanceSnapshot() {
  const sequence = ++performanceRefreshSequence;
  const db = state.db;
  if (!db) return;
  const status = $('#performanceSync');
  if (status) status.textContent = 'Atualizando dados registrados…';
  try {
    const [activities, answers, questions, reviews, settings] = await Promise.all([
      getAll(db, 'activities'), getAll(db, 'answers'), getAll(db, 'questions'), getAll(db, 'reviews'), getAll(db, 'settings')
    ]);
    if (sequence !== performanceRefreshSequence || db !== state.db) return;
    Object.assign(state.data, { activities, answers, questions, reviews, settings });
    questionMapSource = null; sortedQuestionsSource = null; answerMapSource = null;
    resolvedQuestionCache = { questions: null, answers: null, ids: new Set() };
    if (state.page === 'performance') renderPerformance();
    if (status && state.page === 'performance') status.textContent = 'Dados atualizados com o histórico local.';
  } catch (error) {
    console.error('Falha ao atualizar dados de desempenho:', error);
    if (status && state.page === 'performance') status.textContent = 'Não foi possível atualizar automaticamente. Seus dados locais não foram alterados.';
    if (state.page === 'performance') renderPerformanceFallback(error);
  }
}

function errorReasonLabel(value) {
  return ({ content:'Falta de conteúdo', interpretation:'Interpretação do enunciado', calculation:'Erro de cálculo', confusion:'Confusão conceitual', time:'Gestão do tempo', insecurity:'Insegurança na escolha', other:'Outro motivo' })[value] || 'Não informado';
}

function validTriParameters(question) {
  const tri = question?.triParameters;
  return Boolean(tri && ['a','b','c'].every(key => tri[key] !== null && tri[key] !== undefined && tri[key] !== '') && Number.isFinite(Number(tri.a)) && Number.isFinite(Number(tri.b)) && Number.isFinite(Number(tri.c)) && Number(tri.a) > 0 && Number(tri.c) >= 0 && Number(tri.c) < 1);
}
function estimateTriTheta(records) {
  const items = records.filter(record => record.hasResponse && validTriParameters(record.question)).slice(-300).map(record => ({
    a: Number(record.question.triParameters.a), b: Number(record.question.triParameters.b), c: Number(record.question.triParameters.c), correct: Boolean(record.isCorrect)
  }));
  if (items.length < 5) return null;
  let bestTheta = 0, bestPosterior = -Infinity;
  // MAP estimate with a standard-normal prior: regularizes small samples and avoids unstable extremes.
  for (let theta = -4; theta <= 4.001; theta += .01) {
    let logPosterior = -.5 * theta * theta;
    for (const item of items) {
      const z = Math.max(-40, Math.min(40, -1.7 * item.a * (theta - item.b)));
      const probability = Math.min(1 - 1e-9, Math.max(1e-9, item.c + (1-item.c)/(1+Math.exp(z))));
      logPosterior += item.correct ? Math.log(probability) : Math.log(1-probability);
    }
    if (logPosterior > bestPosterior) { bestPosterior = logPosterior; bestTheta = theta; }
  }
  return { theta: bestTheta, count: items.length, method: '3PL-MAP' };
}
function calculateDifficultyConsistency(records) {
  const levels = { 'facil': 1, 'facil ': 1, 'media': 2, 'medio': 2, 'dificil': 3 };
  const counts = { easy: { total: 0, wrong: 0 }, medium: { total: 0, wrong: 0 }, hard: { total: 0, wrong: 0 } };
  const keys = { 1: 'easy', 2: 'medium', 3: 'hard' };
  for (const record of records) {
    if (!record.hasResponse || !record.question?.difficulty) continue;
    const level = levels[normalizeSearch(record.question.difficulty)];
    const key = keys[level];
    if (!key) continue;
    counts[key].total++;
    if (!record.isCorrect) counts[key].wrong++;
  }
  const easy = counts.easy, medium = counts.medium, hard = counts.hard;
  const comparisons = easy.total * (medium.total + hard.total) + medium.total * hard.total;
  const inversions = easy.wrong * ((medium.total - medium.wrong) + (hard.total - hard.wrong)) + medium.wrong * (hard.total - hard.wrong);
  return comparisons ? { percentage: Math.round((1 - inversions / comparisons) * 100), inversions, comparisons } : null;
}
function activityPerformanceRecords(activity, answersByActivity = null) {
  const answers = answersByActivity
    ? (answersByActivity.get(activity.id) || new Map())
    : new Map((state.data.answers || []).filter(answer => answerActivityId(answer) === String(activity.id)).map(answer => [answerQuestionId(answer), answer]).filter(([questionId]) => Boolean(questionId)));
  const questionIds = Array.isArray(activity?.questionIds) ? activity.questionIds : [];
  return questionIds.map(id => {
    const question = questionById(id);
    const answer = answers.get(String(id)) || {};
    const hasResponse = responseIsComplete(question || {}, answer.response);
    return { question, answer, hasResponse, isCorrect: hasResponse && responseIsCorrect(question, answer.response) };
  }).filter(item => item.question);
}
function renderTriEstimate(_answers, selectedActivities = null, filters = {}, answersByActivity = null) {
  const completedActivities = Array.isArray(selectedActivities) ? selectedActivities.slice().sort((a,b) => Date.parse(b.endedAt || b.createdAt) - Date.parse(a.endedAt || a.createdAt)) : state.data.activities.filter(item => item.status === 'completed').sort((a,b) => Date.parse(b.endedAt || b.createdAt) - Date.parse(a.endedAt || a.createdAt));
  const matchesQuestion = question => Boolean(question) && (!filters.area || questionArea(question) === filters.area) && (!filters.subject || questionSubject(question) === filters.subject) && (!filters.topic || topicValues(question).some(value => normalizeSearch(value) === normalizeSearch(filters.topic)));
  const recordsByActivity = new Map(completedActivities.map(activity => [
    activity.id,
    activityPerformanceRecords(activity, answersByActivity).filter(record => matchesQuestion(record.question))
  ]));
  const relevantActivities = completedActivities.filter(activity => (recordsByActivity.get(activity.id) || []).length);
  const latestActivity = relevantActivities[0];
  const latestRecords = latestActivity ? recordsByActivity.get(latestActivity.id) : [];
  let calibrated = null;
  for (const activity of relevantActivities) {
    const estimate = estimateTriTheta(recordsByActivity.get(activity.id) || []);
    if (estimate) { calibrated = { ...estimate, activity }; break; }
  }
  const consistency = calculateDifficultyConsistency(latestRecords);
  const triHtml = calibrated
    ? `<div class="metric"><strong>θ ${calibrated.theta.toFixed(2).replace('.',',')}</strong><span>${calibrated.count} itens calibrados · ${formatDate(calibrated.activity.endedAt || calibrated.activity.createdAt)}</span></div>`
    : `<div class="metric"><strong>—</strong><span>Sem parâmetros calibrados</span></div>`;
  const consistencyHtml = consistency
    ? `<div class="metric"><strong>${consistency.percentage}%</strong><span>coerência entre níveis de dificuldade</span></div>`
    : `<div class="metric"><strong>—</strong><span>Sem dados</span></div>`;
  $('#triPanel').innerHTML = `<div class="metric-row">${triHtml}${consistencyHtml}</div>`;
}

function renderReviews() {
  const all = [...state.data.reviews].sort((a,b)=>Date.parse(a.dueAt)-Date.parse(b.dueAt));
  const due = all.filter(r => r.status !== 'completed' && Date.parse(r.dueAt) <= Date.now());
  const pending = all.filter(r => r.status !== 'completed');
  const completed = all.filter(r => r.status === 'completed');
  $('#reviewSummary').innerHTML = `<div class="metric-card"><strong>${due.length}</strong><span>para hoje ou atrasadas</span></div><div class="metric-card"><strong>${pending.length}</strong><span>pendentes</span></div><div class="metric-card"><strong>${completed.length}</strong><span>concluídas</span></div>`;
  let list = state.reviewFilter === 'all' ? all : state.reviewFilter === 'completed' ? completed : pending;
  $('#reviewEmpty').classList.toggle('hidden', list.length > 0);
  $('#reviewList').innerHTML = list.map(review => {
    const question = questionById(review.questionId);
    return `<article class="review-item"><div><div class="question-meta"><span class="tag peach">${escapeHTML(question?.subject || 'Questão removida')}</span><span class="tag">${review.status === 'completed' ? 'Concluída' : formatDate(review.dueAt)}</span></div><h3>${escapeHTML(question?.id || review.questionId)} · ${escapeHTML(question?.primaryTopic || 'Sem assunto')}</h3><p>${escapeHTML(review.reason || 'Revisão pessoal')}${question ? ` · ${escapeHTML(question.statement.slice(0,170))}` : ''}</p></div><div class="review-actions">${review.status !== 'completed' ? `<button class="button small secondary" data-action="review-now" data-id="${safeAttr(review.questionId)}">Resolver</button><button class="button small primary" data-action="complete-review" data-id="${safeAttr(review.id)}">Concluir</button>` : '<span class="tag peach">Concluída</span>'}</div></article>`;
  }).join('');
  $$('[data-review-filter]').forEach(button => button.classList.toggle('active', button.dataset.reviewFilter === state.reviewFilter));
}

function renderLibrary() {
  const search = normalizeSearch(state.librarySearch || '');
  const subject = state.librarySubject || '';
  const matches = (text) => !search || normalizeSearch(text).includes(search);
  const dateValue = value => { const parsed = Date.parse(value || ''); return Number.isFinite(parsed) ? parsed : 0; };
  const notes = [...(state.data.notes || [])].filter(note =>
    (!subject || note.subject === subject) && matches([note.title, note.content, note.subject, note.category].join(' '))
  ).sort((a,b) => state.librarySort === 'oldest'
    ? dateValue(a.updatedAt || a.createdAt) - dateValue(b.updatedAt || b.createdAt)
    : dateValue(b.updatedAt || b.createdAt) - dateValue(a.updatedAt || a.createdAt));
  const favorites = (state.data.questions || []).filter(question => question.favorite)
    .filter(question => (!subject || questionSubject(question) === subject) && matches([question.id, question.statement, question.primaryTopic, questionSubject(question), questionArea(question)].join(' ')))
    .sort((a,b) => questionSubject(a).localeCompare(questionSubject(b),'pt-BR') || String(a.id).localeCompare(String(b.id),'pt-BR'));
  const collections = (state.data.collections || []).filter(collection => collection.type !== 'sourceExam')
    .filter(collection => !subject || (collection.questionIds || []).some(id => questionSubject(questionById(id)) === subject))
    .filter(collection => matches([collection.title, collection.description, ...(collection.questionIds || []).map(id => { const q=questionById(id); return [q?.id, q?.primaryTopic, questionSubject(q)].join(' '); })].join(' ')))
    .sort((a,b) => dateValue(b.updatedAt || b.createdAt) - dateValue(a.updatedAt || a.createdAt));
  const notesList = $('#notesList');
  if (notesList) notesList.innerHTML = notes.map(note => `<article class="note-card library-note-card"><div class="library-item-top"><span class="library-category">${escapeHTML(note.category || 'Anotação')}</span><small>${escapeHTML(note.subject || 'Geral')}</small></div><h3>${escapeHTML(note.title || 'Anotação sem título')}</h3><p>${escapeHTML(note.content || '')}</p><div class="note-actions"><small>Atualizada ${formatDate(note.updatedAt || note.createdAt, true)}</small><span><button class="text-button" data-action="edit-note" data-id="${safeAttr(note.id)}">Editar</button><button class="text-button" data-action="delete-note" data-id="${safeAttr(note.id)}">Excluir</button></span></div></article>`).join('');
  $('#notesEmpty').classList.toggle('hidden', notes.length > 0);
  $('#notesEmpty').innerHTML = search || subject ? '<span class="empty-symbol">⌕</span><b>Nenhuma anotação corresponde à busca.</b>' : '<span class="empty-symbol">✎</span><b>Nenhuma anotação ainda</b><small>Guarde resumos, fórmulas, repertórios e dúvidas aqui.</small>';
  const favoriteList = $('#favoriteList');
  if (favoriteList) favoriteList.innerHTML = favorites.map(question => `<div class="compact-item library-favorite-item"><span><b>${escapeHTML(question.id)} · ${escapeHTML(question.primaryTopic || questionSubject(question) || questionArea(question))}</b><small>${escapeHTML(questionSubject(question) || questionArea(question))}</small></span><button class="text-button" data-open-question="${safeAttr(question.id)}">Abrir</button></div>`).join('');
  $('#favoritesEmpty').classList.toggle('hidden', favorites.length > 0);
  $('#favoritesEmpty').textContent = search || subject ? 'Nenhuma questão favorita corresponde à busca.' : 'Favorite questões no Banco para encontrá-las rapidamente aqui.';
  const collectionsList = $('#collectionsList');
  if (collectionsList) collectionsList.innerHTML = collections.map(collection => `<article class="library-collection-card"><div><b>${escapeHTML(collection.title || 'Coleção sem título')}</b><small>${escapeHTML(collection.description || 'Coleção pessoal')} · ${(collection.questionIds || []).length} questões</small></div><button class="button small secondary" data-action="open-collection" data-id="${safeAttr(collection.id)}">Abrir</button></article>`).join('');
  $('#collectionsEmpty').classList.toggle('hidden', collections.length > 0);
  $('#collectionsEmpty').textContent = search ? 'Nenhuma coleção corresponde à busca.' : 'Crie coleções para agrupar questões por tema, revisão ou objetivo.';
  const subjectSelect = $('#librarySubjectFilter');
  if (subjectSelect) {
    const values = [...new Set([...(state.data.questions || []).map(questionSubject), ...(state.data.notes || []).map(note => note.subject)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    subjectSelect.innerHTML = '<option value="">Todas as matérias</option>' + values.map(value=>`<option value="${safeAttr(value)}">${escapeHTML(value)}</option>`).join('');
    subjectSelect.value = values.includes(subject) ? subject : '';
    state.librarySubject = subjectSelect.value;
  }
  const searchInput = $('#librarySearch');
  if (searchInput && searchInput.value !== state.librarySearch) searchInput.value = state.librarySearch;
  const sortSelect = $('#librarySort');
  if (sortSelect) sortSelect.value = state.librarySort;
  $('#libraryNotesCount').textContent = String(notes.length);
  $('#libraryFavoritesCount').textContent = String(favorites.length);
  $('#libraryCollectionsCount').textContent = String(collections.length);
  $$('[data-library-tab]').forEach(button => {
    const active = button.dataset.libraryTab === state.libraryTab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  ['notes','favorites','collections'].forEach(tab => $(`#library-${tab}-panel`)?.classList.toggle('hidden', state.libraryTab !== tab));
}


async function renderSettings() {
  const counts = await countAll(state.db);
  const estimate = await navigator.storage?.estimate?.().catch(() => null);
  const persisted = await navigator.storage?.persisted?.().catch(() => false);
  const usage = estimate?.usage ?? null; const quota = estimate?.quota ?? null;
  $('#storageDiagnostics').innerHTML = `<div class="diagnostic-row"><span>Questões</span><b>${counts.questions}</b></div><div class="diagnostic-row"><span>Imagens e arquivos</span><b>${counts.assets}</b></div><div class="diagnostic-row"><span>Atividades</span><b>${counts.activities}</b></div><div class="diagnostic-row"><span>Respostas registradas</span><b>${counts.answers}</b></div><div class="diagnostic-row"><span>Revisões</span><b>${counts.reviews}</b></div><div class="diagnostic-row"><span>Espaço utilizado pelo navegador</span><b>${usage == null ? 'Não informado' : formatBytes(usage)}</b></div><div class="diagnostic-row"><span>Limite estimado</span><b>${quota == null ? 'Não informado' : formatBytes(quota)}</b></div><div class="diagnostic-row"><span>Armazenamento persistente</span><b>${persisted ? 'Concedido' : 'Não concedido'}</b></div>`;
  const colorMap = getHighlightColorMap();
  const paletteMarkup = Object.entries(SUBJECTS).map(([area, subjects]) => `<section class="highlight-area-group"><div class="highlight-area-heading"><b>${escapeHTML(area)}</b><span>Cor padrão: <i style="--area-color:${AREA_HIGHLIGHT_DEFAULTS[area]}"></i></span></div>${subjects.map(subject => {
    const custom = HIGHLIGHT_PALETTE.find(color => color.hex === colorMap[subject]);
    const active = custom?.hex || AREA_HIGHLIGHT_DEFAULTS[area];
    return `<div class="highlight-subject-row"><span>${escapeHTML(subject)}</span><div class="highlight-swatches"><button type="button" class="highlight-swatch area-swatch ${!custom ? 'selected' : ''}" style="--swatch-color:${AREA_HIGHLIGHT_DEFAULTS[area]}" data-highlight-subject="${safeAttr(subject)}" data-highlight-color="area" aria-label="${escapeHTML(subject)}: cor padrão da área" title="Cor padrão da área">A</button>${HIGHLIGHT_PALETTE.map(color => `<button type="button" class="highlight-swatch ${active === color.hex && Boolean(custom) ? 'selected' : ''}" style="--swatch-color:${color.hex}" data-highlight-subject="${safeAttr(subject)}" data-highlight-color="${color.hex}" aria-label="${escapeHTML(subject)}: ${color.label}" title="${color.label}"></button>`).join('')}</div></div>`;
  }).join('')}</section>`).join('');
  const highlightSettings = $('#highlightColorSettings');
  if (highlightSettings) highlightSettings.innerHTML = paletteMarkup;
  const imports = [...state.data.imports].sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)).slice(0,20);
  $('#importHistoryEmpty').classList.toggle('hidden', imports.length > 0);
  $('#importHistory').innerHTML = imports.map(item => {
    const ids = importRecordQuestionIds(item);
    const total = Number.isFinite(Number(item.packageQuestionCount)) ? Number(item.packageQuestionCount) : (ids.length || Number(item.importedCount) || 0);
    const canCreate = ids.length > 0 && ['Concluída', 'Parcial'].includes(item.status || 'Concluída');
    const unavailable = '';
    return `<div class="history-row import-history-row"><div class="import-history-main"><b>${escapeHTML(item.packageName || item.fileName || 'Operação')}</b><small>${formatDate(item.createdAt, true)} · ${escapeHTML(item.operation || 'Importação')} · ${total} questões no pacote</small>${unavailable}</div><div class="import-history-actions"><span class="tag peach">${escapeHTML(item.status || 'Concluída')}</span>${canCreate ? `<button class="button primary" type="button" data-action="create-task-from-record" data-id="${safeAttr(item.id)}">Criar tarefa ↗</button>` : ''}<button class="button small danger" type="button" data-action="delete-import-package-from-record" data-id="${safeAttr(item.id)}">Excluir pacote e questões</button></div></div>`;
  }).join('');
}
async function saveHighlightColor(subject, color) {
  const map = { ...getHighlightColorMap() };
  if (color === 'area') delete map[subject];
  else if (HIGHLIGHT_PALETTE.some(item => item.hex === color)) map[subject] = color;
  await setSetting(state.db, 'highlightColors', map);
  const existing = state.data.settings.find(item => item.key === 'highlightColors');
  if (existing) { existing.value = map; existing.updatedAt = nowISO(); }
  else state.data.settings.push({ key: 'highlightColors', value: map, updatedAt: nowISO() });
  await renderSettings();
  toast(`Cor do grifo de ${subject} atualizada.`);
}
function getImportGroups() {
  const groups = new Map();
  for (const record of state.data.imports || []) {
    const key = String(record.packageId || record.id);
    const group = groups.get(key) || { key, packageId: record.packageId || null, name: record.packageName || record.fileName || 'Pacote importado', records: [], ids: new Set(), createdAt: record.createdAt || '', status: record.status || 'Concluída', fileNames: new Set() };
    group.records.push(record);
    group.name = record.packageName || group.name;
    if (record.fileName) group.fileNames.add(record.fileName);
    if (!group.createdAt || Date.parse(record.createdAt) < Date.parse(group.createdAt)) group.createdAt = record.createdAt;
    if (Date.parse(record.createdAt || 0) >= Date.parse(group.latestAt || 0)) { group.latestAt = record.createdAt; group.status = record.status || 'Concluída'; }
    importRecordQuestionIds(record).forEach(id => group.ids.add(id));
    (Array.isArray(record.questionIds) ? record.questionIds : []).forEach(id => { if (questionById(id)) group.ids.add(id); });
    groups.set(key,group);
  }
  return [...groups.values()].map(group => ({ ...group, ids: [...group.ids], records: group.records.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)) }));
}
function setBankTab(tab) {
  state.bankTab = tab === 'packages' ? 'packages' : 'questions';
  const questions = $('#bankQuestionsView'); const packages = $('#bankPackagesView');
  if (questions) questions.classList.toggle('hidden',state.bankTab !== 'questions');
  if (packages) packages.classList.toggle('hidden',state.bankTab !== 'packages');
  $$('[data-bank-tab]').forEach(button => {
    const active = button.dataset.bankTab === state.bankTab;
    button.classList.toggle('active',active); button.setAttribute('aria-selected',String(active));
  });
}
function renderPackageHistory() {
  const host = $('#packageHistory'); if (!host) return;
  let groups = getImportGroups();
  const query = normalizeSearch($('#packageSearch')?.value || '');
  const status = $('#packageStatusFilter')?.value || '';
  const sort = $('#packageSort')?.value || 'recent';
  groups = groups.filter(group => (!query || normalizeSearch([group.name,group.packageId,...group.fileNames,...group.records.map(item=>item.operation)].join(' ')).includes(query)) && (!status || group.status === status));
  groups.sort((a,b)=> sort === 'oldest' ? Date.parse(a.createdAt)-Date.parse(b.createdAt) : sort === 'largest' ? b.ids.length-a.ids.length : sort === 'name' ? a.name.localeCompare(b.name,'pt-BR') : Date.parse(b.latestAt || b.createdAt)-Date.parse(a.latestAt || a.createdAt));
  const allGroups = getImportGroups();
  const totalQuestions = new Set(allGroups.flatMap(group=>group.ids)).size;
  $('#packageOverview').innerHTML = `<div class="metric-card"><strong>${allGroups.length}</strong><span>pacotes registrados</span></div><div class="metric-card"><strong>${totalQuestions.toLocaleString('pt-BR')}</strong><span>questões vinculadas a pacotes</span></div><div class="metric-card"><strong>${state.data.imports.length}</strong><span>operações no histórico</span></div>`;
  $('#packageCount').textContent = `${groups.length} ${groups.length===1?'pacote encontrado':'pacotes encontrados'}`;
  $('#packageHistoryEmpty').classList.toggle('hidden',groups.length>0);
  const selectedCount=state.selectedPackageKeys.size; const combineButton=$('#combineSelectedPackages'); if(combineButton){combineButton.disabled=!selectedCount;combineButton.textContent=selectedCount?`Montar tarefa (${selectedCount})`:'Montar tarefa com selecionados';}
  host.innerHTML = groups.map(group => {
    const shared = group.ids.filter(id => allGroups.some(other=>other.key!==group.key && other.ids.includes(id))).length;
    const files = [...group.fileNames].join(' · ');
    const packageQuestions=group.ids.map(id=>questionById(id)).filter(Boolean);
    const imageQuestions=packageQuestions.filter(question=>(question.images||[]).length>0).length;
    const areaLabels=[...new Set(packageQuestions.map(question=>questionArea(question)).filter(Boolean))];
    const subjectLabels=[...new Set(packageQuestions.map(questionSubject).filter(Boolean))];
    return `<article class="package-card"><div class="package-card-heading"><div class="package-card-title-wrap"><label class="package-select"><input type="checkbox" data-package-select="${safeAttr(group.key)}" ${state.selectedPackageKeys.has(group.key)?'checked':''}/><span>Incluir na seleção</span></label><span class="tag peach">${escapeHTML(group.status)}</span><h3>${escapeHTML(group.name)}</h3><p>${formatDate(group.latestAt || group.createdAt,true)} · ${group.ids.length} questões · ${imageQuestions} com imagens · ${group.records.length} ${group.records.length===1?'importação':'operações'}</p>${areaLabels.length?`<small>Áreas: ${escapeHTML(areaLabels.slice(0,3).join(', '))}${areaLabels.length>3?` +${areaLabels.length-3}`:''}</small>`:''}${subjectLabels.length?`<small>Matérias: ${escapeHTML(subjectLabels.slice(0,4).join(', '))}${subjectLabels.length>4?` +${subjectLabels.length-4}`:''}</small>`:''}${files?`<small>Arquivos: ${escapeHTML(files)}</small>`:''}<small>${shared?`${shared} questões compartilhadas com outros pacotes`:'Sem compartilhamento identificado entre pacotes'}</small></div><span class="package-icon">▤</span></div><div class="package-actions"><button class="button small secondary" data-action="package-details" data-package-key="${safeAttr(group.key)}">Ver questões</button><button class="button small primary" data-action="create-task-from-package" data-package-key="${safeAttr(group.key)}" ${group.ids.length?'':'disabled'}>Criar tarefa</button><button class="button small danger" data-action="delete-package" data-package-key="${safeAttr(group.key)}">Excluir pacote e questões</button></div></article>`;
  }).join('');
}
function findImportGroup(key) {
  const value=String(key);
  return getImportGroups().find(group=>group.key===value || group.records.some(record=>String(record.id)===value));
}
function openPackageDetails(key) {
  const group=findImportGroup(key); if(!group) return toast('Pacote não encontrado.');
  const rows=group.ids.map(id=>questionById(id)).filter(Boolean).map((question,index)=>`<article class="package-question-row"><span class="question-number">${index+1}</span><div><div class="question-meta"><span class="tag peach">${escapeHTML(questionSubject(question)||questionArea(question))}</span><span class="tag">${escapeHTML(question.difficulty||'Sem nível')}</span></div><b>${escapeHTML(question.id)}</b><p>${escapeHTML(String(question.statement||'').slice(0,220))}${String(question.statement||'').length>220?'…':''}</p><small>${escapeHTML(question.primaryTopic||'Sem assunto')} · ${question.images?.length||0} imagens</small></div><button class="button small secondary" data-open-question="${safeAttr(question.id)}">Abrir</button></article>`).join('');
  openModal(group.name,`<div class="package-detail-summary"><b>${group.ids.length} questões</b><span>${group.records.length} registros de importação · ${formatDate(group.latestAt||group.createdAt,true)}</span></div><div class="package-question-list">${rows||'<div class="empty-inline">Nenhuma questão deste pacote está disponível.</div>'}</div>`,`<button class="button secondary" data-action="close-modal">Fechar</button><button class="button primary" data-action="create-task-from-package" data-package-key="${safeAttr(group.key)}">Criar tarefa ↗</button>`,'DETALHES DO PACOTE');
}
async function deletePackageContents(key, { records: suppliedRecords = null, packageId: suppliedPackageId = null, questionIds: suppliedQuestionIds = [], confirmUser = true, quiet = false } = {}) {
  const normalizedKey = String(key);
  const group = findImportGroup(normalizedKey);
  const targetRecords = group?.records || suppliedRecords || [];
  const targetRecordIds = new Set(targetRecords.map(record => record.id));
  const packageId = group?.packageId || suppliedPackageId || targetRecords.find(record => record.packageId)?.packageId || null;
  const targetCollections = state.data.collections.filter(collection => collection.type === 'sourceExam' && (
    packageId ? collection.packageId === packageId : targetRecordIds.has(collection.packageId)
  ));
  const targetCollectionIds = new Set(targetCollections.map(collection => collection.id));
  const allQuestionIds = new Set([
    ...(group?.ids || []),
    ...suppliedQuestionIds,
    ...targetRecords.flatMap(record => Array.isArray(record.questionIds) ? record.questionIds : []),
    ...targetCollections.flatMap(collection => [...(collection.questionIds || []), ...(collection.originalOrder || [])])
  ].filter(id => id != null).map(String));
  if (!targetRecords.length && !allQuestionIds.size && !targetCollectionIds.size) {
    if (!quiet) toast('Pacote não encontrado ou sem conteúdo vinculado.');
    return false;
  }

  const questionMap = new Map(state.data.questions.map(question => [String(question.id), question]));
  const removedQuestions = [...allQuestionIds].map(id => questionMap.get(id)).filter(Boolean);
  const remainingQuestions = state.data.questions.filter(question => !allQuestionIds.has(String(question.id)));
  const collectQuestionAssets = question => [
    ...(question.images || []),
    ...((question.versionHistory || []).flatMap(version => version.images || []))
  ].map(image => image.assetId).filter(Boolean);
  const collectQuestionTextBases = question => [
    question.textBaseId,
    ...((question.versionHistory || []).map(version => version.textBaseId))
  ].filter(Boolean);
  const remainingAssetIds = new Set(remainingQuestions.flatMap(collectQuestionAssets));
  const candidateAssetIds = new Set(removedQuestions.flatMap(collectQuestionAssets));
  const removableAssetIds = [...candidateAssetIds].filter(id => !remainingAssetIds.has(id));
  const remainingTextBaseIds = new Set(remainingQuestions.flatMap(collectQuestionTextBases));
  const candidateTextBaseIds = new Set(removedQuestions.flatMap(collectQuestionTextBases));
  const removableTextBaseIds = [...candidateTextBaseIds].filter(id => !remainingTextBaseIds.has(id));

  const updatedImports = [];
  for (const record of state.data.imports) {
    if (targetRecordIds.has(record.id) || !Array.isArray(record.questionIds)) continue;
    const filteredIds = record.questionIds.filter(id => !allQuestionIds.has(String(id)));
    if (filteredIds.length !== record.questionIds.length) {
      updatedImports.push({ ...record, questionIds: filteredIds, packageQuestionCount: filteredIds.length, updatedAt: nowISO() });
    }
  }
  const updatedCollections = [];
  for (const collection of state.data.collections) {
    if (targetCollectionIds.has(collection.id)) continue;
    const nextQuestionIds = Array.isArray(collection.questionIds) ? collection.questionIds.filter(id => !allQuestionIds.has(String(id))) : collection.questionIds;
    const nextOriginalOrder = Array.isArray(collection.originalOrder) ? collection.originalOrder.filter(id => !allQuestionIds.has(String(id))) : collection.originalOrder;
    const changed = (Array.isArray(collection.questionIds) && nextQuestionIds.length !== collection.questionIds.length) || (Array.isArray(collection.originalOrder) && nextOriginalOrder.length !== collection.originalOrder.length);
    if (changed) updatedCollections.push({ ...collection, ...(Array.isArray(collection.questionIds) ? { questionIds: nextQuestionIds } : {}), ...(Array.isArray(collection.originalOrder) ? { originalOrder: nextOriginalOrder } : {}), updatedAt: nowISO() });
  }

  const updatedActivities = [];
  const deletedActivityIds = new Set();
  for (const activity of state.data.activities) {
    if (!['pending', 'running', 'paused'].includes(activity.status) || !Array.isArray(activity.questionIds)) continue;
    const filteredIds = activity.questionIds.filter(id => !allQuestionIds.has(String(id)));
    if (filteredIds.length === activity.questionIds.length) continue;
    if (!filteredIds.length) deletedActivityIds.add(activity.id);
    else updatedActivities.push({ ...activity, questionIds: filteredIds, updatedAt: nowISO() });
  }
  const answerIdsToDelete = state.data.answers.filter(answer =>
    deletedActivityIds.has(answerActivityId(answer)) || (allQuestionIds.has(answerQuestionId(answer)) && state.data.activities.some(activity => String(activity.id) === answerActivityId(answer) && ['pending', 'running', 'paused'].includes(activity.status)))
  ).map(answer => answer.id);
  const reviewIdsToDelete = state.data.reviews.filter(review => allQuestionIds.has(String(review.questionId))).map(review => review.id);
  const aliasIdsToDelete = state.data.aliases.filter(alias => allQuestionIds.has(String(alias.questionId))).map(alias => alias.alias);

  if (confirmUser) {
    const name = group?.name || targetRecords[0]?.packageName || targetRecords[0]?.fileName || 'Pacote importado';
    const summary = `${name}\n\nRegistros de importação: ${targetRecords.length}\nQuestões que serão apagadas: ${allQuestionIds.size}\nQuestões encontradas no banco: ${removedQuestions.length}\nImagens sem outros vínculos: ${removableAssetIds.length}\nTextos-base sem outros vínculos: ${removableTextBaseIds.length}\n\nAs questões serão excluídas mesmo que estejam compartilhadas com outros pacotes, coleções ou favoritos. Atividades concluídas e seus resultados anteriores serão mantidos; tarefas e atividades em andamento serão ajustadas.`;
    if (!(await confirmDialog({ title: 'Excluir pacote e questões?', message: `${summary}\n\nEssa ação não pode ser desfeita. Faça um backup antes de continuar.`, confirmLabel: 'Excluir pacote', cancelLabel: 'Manter pacote', danger: true }))) return false;
  }

  state.selectedPackageKeys.delete(normalizedKey);
  if (updatedImports.length || updatedCollections.length || updatedActivities.length) {
    await writeBatch(state.db, {
      ...(updatedImports.length ? { imports: updatedImports } : {}),
      ...(updatedCollections.length ? { collections: updatedCollections } : {}),
      ...(updatedActivities.length ? { activities: updatedActivities } : {})
    });
  }
  if (targetRecordIds.size) await deleteRecords(state.db, 'imports', [...targetRecordIds]);
  if (targetCollectionIds.size) await deleteRecords(state.db, 'collections', [...targetCollectionIds]);
  if (allQuestionIds.size) await deleteRecords(state.db, 'questions', [...allQuestionIds]);
  if (removableAssetIds.length) {
    await deleteRecords(state.db, 'assets', removableAssetIds);
    await deleteRecords(state.db, 'assetBlobs', removableAssetIds);
  }
  if (removableTextBaseIds.length) await deleteRecords(state.db, 'textBases', removableTextBaseIds);
  if (aliasIdsToDelete.length) await deleteRecords(state.db, 'aliases', aliasIdsToDelete);
  if (reviewIdsToDelete.length) await deleteRecords(state.db, 'reviews', reviewIdsToDelete);
  if (answerIdsToDelete.length) await deleteRecords(state.db, 'answers', answerIdsToDelete);
  if (deletedActivityIds.size) await deleteRecords(state.db, 'activities', [...deletedActivityIds]);
  if (state.currentActivity && deletedActivityIds.has(state.currentActivity.id)) {
    state.currentActivity = null;
    state.activityAnswers.clear();
    clearInterval(state.activityTimer);
  } else if (state.currentActivity && updatedActivities.some(activity => activity.id === state.currentActivity.id)) {
    state.currentActivity = updatedActivities.find(activity => activity.id === state.currentActivity.id);
    for (const id of allQuestionIds) state.activityAnswers.delete(id);
  }
  clearAssetUrlCache();
  await refreshData(!quiet);
  if (!quiet && state.page === 'bank') renderPackageHistory();
  if (!quiet && state.page === 'settings') await renderSettings();
  if (!quiet) toast(`Pacote excluído. ${removedQuestions.length} questões removidas do banco.`);
  return true;
}

async function deleteImportPackage(key) {
  return deletePackageContents(key);
}

async function deleteImportPackageFromRecord(id) {
  const record = state.data.imports.find(item => item.id === id);
  if (!record) return toast('Registro de importação não encontrado.');
  return deleteImportPackage(String(record.packageId || record.id));
}

// Remove orphaned questions left by older versions when a package history was
// deleted without deleting its questions. The local change journal retains the
// original import records, so this also handles packages removed previously.
async function cleanupPreviouslyDeletedPackages() {
  const cleanupKey = 'deletedPackagesCleanupVersion';
  if (await getSetting(state.db, cleanupKey, '') === '1.10.4') return 0;
  const { changes } = await getChangesSnapshot(state.db, 0);
  const importStates = new Map();
  const collectionRecords = new Map();
  for (const change of changes) {
    if (change.table === 'imports') {
      const current = importStates.get(String(change.id)) || { action: null, record: null };
      current.action = change.action;
      if (change.action === 'upsert' && change.record) current.record = change.record;
      importStates.set(String(change.id), current);
    } else if (change.table === 'collections') {
      const current = collectionRecords.get(String(change.id)) || { action: null, record: null };
      current.action = change.action;
      if (change.action === 'upsert' && change.record) current.record = change.record;
      collectionRecords.set(String(change.id), current);
    }
  }

  const activePackageKeys = new Set(state.data.imports.map(record => String(record.packageId || record.id)));
  const deletedPackages = new Map();
  for (const [recordId, entry] of importStates) {
    if (entry.action !== 'delete' || !entry.record) continue;
    const record = entry.record;
    const key = String(record.packageId || record.id || recordId);
    if (activePackageKeys.has(key)) continue;
    const group = deletedPackages.get(key) || { packageId: record.packageId || null, records: [], questionIds: new Set() };
    group.records.push(record);
    (Array.isArray(record.questionIds) ? record.questionIds : []).forEach(id => group.questionIds.add(String(id)));
    deletedPackages.set(key, group);
  }
  for (const entry of collectionRecords.values()) {
    const collection = entry.record;
    if (!collection || collection.type !== 'sourceExam' || !collection.packageId) continue;
    const group = deletedPackages.get(String(collection.packageId));
    if (!group) continue;
    [...(collection.questionIds || []), ...(collection.originalOrder || [])].forEach(id => group.questionIds.add(String(id)));
  }

  let removed = 0;
  for (const [key, group] of deletedPackages) {
    const ids = group.questionIds;
    const hasQuestion = [...ids].some(id => Boolean(questionById(id)));
    const hasImportReference = state.data.imports.some(record => Array.isArray(record.questionIds) && record.questionIds.some(id => ids.has(String(id))));
    const hasCollectionReference = state.data.collections.some(collection =>
      (collection.type === 'sourceExam' && String(collection.packageId || '') === key) ||
      [...(collection.questionIds || []), ...(collection.originalOrder || [])].some(id => ids.has(String(id)))
    );
    const hasActiveTaskReference = state.data.activities.some(activity => ['pending', 'running', 'paused'].includes(activity.status) && (activity.questionIds || []).some(id => ids.has(String(id))));
    const hasReviewReference = state.data.reviews.some(review => ids.has(String(review.questionId)));
    const hasAliasReference = state.data.aliases.some(alias => ids.has(String(alias.questionId)));
    if (!hasQuestion && !hasImportReference && !hasCollectionReference && !hasActiveTaskReference && !hasReviewReference && !hasAliasReference) continue;
    const didRemove = await deletePackageContents(key, {
      records: group.records,
      packageId: group.packageId,
      questionIds: [...ids],
      confirmUser: false,
      quiet: true
    });
    if (didRemove) removed += group.questionIds.size;
  }
  // This recovery pass is intentionally one-time. Re-reading every historical
  // journal record on every visit caused startup work to grow with app usage.
  await setSetting(state.db, cleanupKey, '1.10.4');
  return removed;
}
function renderAfterLegacyPackageCleanup() {
  renderHome();
  if (state.page === 'bank') { renderBank(); renderPackageHistory(); setBankTab(state.bankTab); }
  else if (state.page === 'activity') {
    // Never replace a live exam DOM while the user is answering questions.
    if (state.currentActivity?.status !== 'running') renderActivityBuilder();
  } else if (state.page === 'performance') renderPerformance();
  else if (state.page === 'reviews') renderReviews();
  else if (state.page === 'library') renderLibrary();
}
function scheduleLegacyPackageCleanup() {
  const run = async () => {
    try {
      const removed = await cleanupPreviouslyDeletedPackages();
      // Only redraw after a real repair; keep a running exam DOM and scroll
      // position intact while the one-time legacy journal scan runs at idle.
      if (removed > 0) renderAfterLegacyPackageCleanup();
    } catch (error) {
      console.warn('Não foi possível concluir a limpeza de pacotes antigos:', error);
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(() => { void run(); }, { timeout: 8000 });
  else setTimeout(() => { void run(); }, 1500);
}
function openImportTaskBuilder(key) {
  const group=findImportGroup(key); if(!group) return toast('Pacote não encontrado.');
  openTaskBuilderForIds(group.name,group.ids,{type:'package',packageKey:group.key});
}
function openCombinedPackageTaskBuilder() {
  const groups=getImportGroups().filter(group=>state.selectedPackageKeys.has(group.key));
  const ids=[...new Set(groups.flatMap(group=>group.ids))];
  if(!ids.length) return toast('Selecione ao menos um pacote com questões disponíveis.');
  openTaskBuilderForIds(`${groups.length} pacotes selecionados`,ids,{type:'packages',packageKeys:groups.map(group=>group.key)});
}
function buildTaskFilterGroup(title,key,values) {
  const countId = `packageTask${key[0].toUpperCase()+key.slice(1)}Count`;
  const choices = values.map(value => `<button type="button" class="task-filter-choice" data-task-filter-toggle="${key}" data-task-filter-value="${safeAttr(value)}" aria-pressed="false"><span class="task-filter-check" aria-hidden="true">✓</span><span class="task-filter-choice-label">${escapeHTML(value)}</span></button>`).join('');
  return `<section class="task-filter-panel task-filter-panel-${key}"><header class="task-filter-panel-heading"><div><b>${title}</b><small id="${countId}">Todas</small></div><div class="task-filter-panel-actions"><button type="button" data-task-filter-bulk="${key}" data-task-filter-bulk-action="all">Todas</button><button type="button" data-task-filter-bulk="${key}" data-task-filter-bulk-action="clear">Limpar</button></div></header><div class="task-filter-options task-filter-options-${key}">${choices || '<small class="task-filter-empty">Nenhuma opção disponível neste pacote.</small>'}</div></section>`;
}
function openTaskBuilderForIds(packageName,allIds,source) {
  const ids=allIds.filter(id=>questionById(id)); if(!ids.length) return toast('Não há questões disponíveis nesta seleção.');
  state.importTaskDraft={packageKey:source.packageKey||null,packageName,source,ids,selectedIds:new Set(),filters:{areas:[],subjects:[],topics:[]},manualPage:0,enemMode:false,enemAreas:[],schemaV2Only:Boolean(state.activityFilters.schemaV2Only)};
  const questions=ids.map(id=>questionById(id)).filter(Boolean);
  const areas=[...new Set(questions.map(questionArea).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const subjects=[...new Set(questions.map(questionSubject).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const topics=[...new Set(questions.flatMap(q=>topicValues(q)))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const body=`<div class="task-builder-body"><div class="task-builder-intro"><div class="task-builder-intro-icon" aria-hidden="true">▤</div><div class="task-builder-intro-copy"><b>${ids.length} questões disponíveis</b><span>${escapeHTML(packageName)}</span></div><span class="task-builder-version">v1.15.0</span></div>
  <label class="field-label task-builder-name">Nome da tarefa<input id="packageTaskTitle" maxlength="100" value="${safeAttr(`Pacote · ${packageName}`)}"/></label>
  <label class="check-row package-enem-toggle"><input id="packageTaskEnemToggle" type="checkbox"/><span><b>Criar como prova do ENEM</b></span></label>
  <label class="schema-filter-compact"><input id="packageTaskSchemaV2Only" type="checkbox"/><span>Limitar aos pacotes schema 2.0.0 e 3.0.0</span><small>Filtro opcional</small></label>
  <small class="schema-filter-hint hidden" id="packageTaskSchemaHint"></small>
  <section class="package-enem-panel hidden" id="packageTaskEnemPanel"><div class="task-builder-section-title"><div><b>Áreas da prova</b><small>Selecione ao menos uma área disponível neste pacote.</small></div></div><div class="package-enem-area-grid" id="packageTaskEnemAreas"></div>
  <div class="enem-preferences-grid package-enem-preferences">
  <label><span>Momento da correção</span><select id="packageTaskEnemCorrectionMode"><option value="end">Somente ao final</option><option value="immediate">Após cada questão</option><option value="interval">A cada X respostas</option></select></label>
  <label class="hidden" id="packageTaskEnemCorrectionIntervalRow"><span>Questões por correção</span><input id="packageTaskEnemCorrectionInterval" type="number" min="2" max="100" value="5"/></label>
  <label><span>Gabarito e comentários</span><select id="packageTaskEnemCommentMode"><option value="available">Quando disponíveis</option><option value="result">Somente no resultado</option><option value="hidden">Não exibir comentários</option></select></label>
  <label><span>Navegação entre questões</span><select id="packageTaskEnemNavigationMode"><option value="free">Livre</option><option value="sequential">Sequencial</option></select></label>
  <label><span>Ordem das questões</span><select id="packageTaskEnemQuestionOrder"><option value="strategic">Organizada por matéria</option><option value="random">Aleatória (preserva textos-base)</option></select></label>
  </div>
  <p class="fine-print enem-score-note">O resultado mostra acertos, percentual e diagnóstico por matéria. Não representa uma nota TRI oficial.</p>
  <div class="enem-settings-divider"></div>
  <label class="check-row"><input id="packageTaskEnemExcludeSolved" type="checkbox" checked/><span><b>Não repetir questões já resolvidas na plataforma</b></span></label><label class="check-row"><input id="packageTaskEnemTimerEnabled" type="checkbox" checked/><span><b>Usar cronômetro</b></span></label><div class="enem-time-grid"><label>1º dia · minutos<input id="packageTaskEnemDay1Minutes" type="number" min="1" max="600" value="330"/></label><label>2º dia · minutos<input id="packageTaskEnemDay2Minutes" type="number" min="1" max="600" value="300"/></label></div><div class="package-enem-availability" id="packageTaskEnemAvailability">Selecione as áreas para verificar a disponibilidade.</div></section>
  <div id="packageTaskStandardControls">
  <section class="task-builder-section"><div class="task-builder-section-title"><div><b>Filtrar questões</b><small></small></div><button class="text-button" type="button" data-action="clear-task-filters">Limpar todos</button></div><div class="task-builder-filter-grid">${buildTaskFilterGroup('Área','areas',areas)}${buildTaskFilterGroup('Matéria','subjects',subjects)}${buildTaskFilterGroup('Assunto / subassunto','topics',topics)}</div></section>
  <div class="task-builder-controls"><label class="field-label"><span>Modo de seleção</span><select id="packageTaskMode"><option value="all">Todas as questões disponíveis</option><option value="random">Quantidade personalizada</option><option value="manual">Selecionar manualmente</option></select></label><label class="field-label"><span>Dificuldade</span><select id="packageTaskDifficulty"><option value="">Todas</option><option>Fácil</option><option>Média</option><option>Difícil</option></select></label></div>
  <label class="field-label hidden" id="packageTaskQuantityWrap"><span>Quantidade de questões</span><input id="packageTaskQuantity" type="number" min="1" max="${ids.length}" value="${Math.min(20,ids.length)}"/></label>
  <label class="field-label hidden" id="packageTaskStrategyWrap"><span>Estratégia de seleção</span><select id="packageTaskStrategy"><option value="random">Aleatória</option><option value="balanced">Distribuição equilibrada por matéria</option><option value="weakness">Priorizar questões com menor aproveitamento</option><option value="review">Priorizar revisões pendentes</option></select></label>
  <div class="task-manual-controls hidden" id="packageTaskManualControls"><div class="task-manual-heading"><div><b>Seleção manual</b><small id="packageTaskSelectionCount">0 selecionadas</small></div><div class="inline-actions"><button class="text-button" type="button" data-action="task-select-visible">Selecionar página</button><button class="text-button" type="button" data-action="task-clear-selection">Limpar seleção</button></div></div><div id="packageTaskQuestionList" class="task-question-list"></div><div class="task-list-pagination" id="packageTaskPagination"></div></div>
  <label class="check-row task-builder-shuffle"><input id="packageTaskShuffle" type="checkbox"/><span><b>Embaralhar a ordem das questões</b></span></label>
  <label class="check-row task-builder-include-solved"><input id="packageTaskIncludeSolved" type="checkbox" checked/><span><b>Incluir questões já resolvidas</b></span></label>
  <div class="task-selection-summary" id="packageTaskSummary">Todas incluídas.</div>
  ${renderTaskConfigFields('package', DEFAULT_ACTIVITY_CONFIG)}
  </div></div>`;
  openModal('Criar tarefa a partir do pacote',body,`<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button secondary" data-action="resolve-import-task">Resolver agora ↗</button><button class="button primary" data-action="save-import-task">Adicionar às tarefas</button>`,'GERADOR DE TAREFAS');
  $('#modal').classList.add('task-builder-modal');
  renderImportTaskBuilder();
}

function packageEnemAvailableAreas() {
  const draft = state.importTaskDraft;
  if (!draft) return [];
  const available = new Set(draft.ids.map(id => questionById(id)).filter(Boolean).map(questionArea));
  return ENEM_AREA_ORDER.filter(area => available.has(area));
}
function packageEnemCandidates() {
  const draft = state.importTaskDraft; if (!draft) return [];
  const universe = filterQuestionsBySchemaV2(draft.ids.map(id => questionById(id)).filter(Boolean), draft.schemaV2Only, draft.source?.packageKeys || (draft.source?.packageKey ? [draft.source.packageKey] : null));
  const areas = (draft.enemAreas || []).filter(area => packageEnemAvailableAreas().includes(area));
  return eligibleEnemQuestions(areas, $('#packageTaskEnemExcludeSolved')?.checked !== false, universe);
}
function taskBuilderCandidates() {
  const draft=state.importTaskDraft; if(!draft) return [];
  if (draft.enemMode) return packageEnemCandidates();
  const filters=draft.filters || {areas:[],subjects:[],topics:[]};
  const selectedSet=key=>new Set((filters[key]||[]).map(normalizeSearch));
  const areas=selectedSet('areas'),subjects=selectedSet('subjects'),topics=selectedSet('topics');
  const difficulty=$('#packageTaskDifficulty')?.value||'';
  const includeSolved = $('#packageTaskIncludeSolved')?.checked !== false;
  const completedIds = new Set((state.data.activities || []).filter(item=>item.status==='completed').map(item=>item.id));
  const answeredIds = new Set((state.data.answers || []).filter(answer=>completedIds.has(answerActivityId(answer)) && answer.response != null && answer.response !== '' && answer.isCorrect != null).map(answer=>answerQuestionId(answer)));
  const schemaUniverse = filterQuestionsBySchemaV2(
    draft.ids.map(id => questionById(id)).filter(Boolean),
    draft.schemaV2Only,
    draft.source?.packageKeys || (draft.source?.packageKey ? [draft.source.packageKey] : null)
  );
  const filtered = schemaUniverse.filter(q=>(!areas.size||areas.has(normalizeSearch(questionArea(q))))&&(!subjects.size||subjects.has(normalizeSearch(questionSubject(q))))&&(!topics.size||topicValues(q).some(value=>topics.has(normalizeSearch(value))))&&(!difficulty||normalizeSearch(q.difficulty)===normalizeSearch(difficulty))&&(includeSolved||!answeredIds.has(String(q.id))));
  return keepOnlyCompleteTextBaseGroups(filtered, draft.schemaV2Only ? schemaUniverse.map(question => question.id) : draft.ids);
}
function renderImportTaskBuilder() {
  const draft=state.importTaskDraft; if(!draft||!$('#packageTaskMode')) return;
  const enemMode = Boolean(draft.enemMode);
  $('#packageTaskEnemToggle').checked = enemMode;
  const schemaOnlyToggle = $('#packageTaskSchemaV2Only');
  if (schemaOnlyToggle) schemaOnlyToggle.checked = Boolean(draft.schemaV2Only);
  const schemaHint = $('#packageTaskSchemaHint');
  if (schemaHint) {
    const schemaPackageKeys = draft.source?.packageKeys || (draft.source?.packageKey ? [draft.source.packageKey] : null);
    const schemaCandidates = draft.schemaV2Only
      ? filterQuestionsBySchemaV2(draft.ids.map(id => questionById(id)).filter(Boolean), true, schemaPackageKeys)
      : [];
    const noSchemaMatches = draft.schemaV2Only && schemaCandidates.length === 0;
    schemaHint.classList.toggle('hidden', !noSchemaMatches);
    schemaHint.textContent = noSchemaMatches
      ? 'Este pacote não possui questões identificadas como schema 2.0.0 ou 3.0.0. Reimporte um pacote estruturado para habilitar o filtro.'
      : '';
  }
  $('#packageTaskEnemPanel').classList.toggle('hidden', !enemMode);
  $('#packageTaskStandardControls').classList.toggle('hidden', enemMode);
  const resolveButton = $('#modalFooter button[data-action="resolve-import-task"]');
  if (resolveButton) resolveButton.classList.toggle('hidden', enemMode);
  const saveButton = $('#modalFooter button[data-action="save-import-task"]');
  if (saveButton) saveButton.textContent = enemMode ? 'Criar prova ENEM' : 'Adicionar às tarefas';
  if (enemMode) {
    const packageTimerEnabled = $('#packageTaskEnemTimerEnabled')?.checked !== false;
    ['#packageTaskEnemDay1Minutes', '#packageTaskEnemDay2Minutes'].forEach(selector => { const input = $(selector); if (input) input.disabled = !packageTimerEnabled; });
    $('#packageTaskEnemCorrectionIntervalRow')?.classList.toggle('hidden', $('#packageTaskEnemCorrectionMode')?.value !== 'interval');
    const availableAreas = packageEnemAvailableAreas();
    draft.enemAreas = (draft.enemAreas || []).filter(area => availableAreas.includes(area));
    $('#packageTaskEnemAreas').innerHTML = availableAreas.map(area => `<button type="button" class="filter-chip ${draft.enemAreas.includes(area) ? 'selected' : ''}" data-package-enem-area="${safeAttr(area)}" aria-pressed="${draft.enemAreas.includes(area)}">${escapeHTML(area)}</button>`).join('') || '<span class="empty-inline">Este pacote não contém áreas reconhecidas para uma prova ENEM.</span>';
    const pool = packageEnemCandidates();
    const counts = Object.fromEntries(draft.enemAreas.map(area => [area, pool.filter(question => questionArea(question) === area).length]));
    const missing = draft.enemAreas.filter(area => (counts[area] || 0) < 45);
    const split = requiresEnemEnglishSplit(draft.enemAreas) ? enemEnglishSplitCounts(pool) : null;
    const languageMissing = Boolean(split && (split.english < 5 || split.other < 40));
    const details = draft.enemAreas.map(area => `${area}: ${counts[area] || 0}/45`);
    if (languageMissing) details.push(`Inglês ${split.english}/5 · demais Linguagens ${split.other}/40`);
    $('#packageTaskEnemAvailability').textContent = !draft.enemAreas.length
      ? 'Selecione ao menos uma área.'
      : `${draft.enemAreas.length * 45} questões necessárias · ${details.join(' · ')}${missing.length || languageMissing ? ' · Banco insuficiente' : ' · Distribuição disponível'}`;
    const ready = draft.enemAreas.length > 0 && !missing.length && !languageMissing;
    $('#packageTaskSummary').textContent = ready ? `Prova ENEM pronta · ${draft.enemAreas.length * 45} questões` : 'Selecione áreas com 45 questões elegíveis cada.';
    $('#modalFooter button[data-action="save-import-task"]').disabled = !ready;
    return;
  }
  const candidates=taskBuilderCandidates();
  const filters=draft.filters || {areas:[],subjects:[],topics:[]};
  for (const [key,plural] of [['areas','áreas'],['subjects','matérias'],['topics','assuntos']]) {
    const selected = filters[key] || [];
    const count=$(`#packageTask${key[0].toUpperCase()+key.slice(1)}Count`);
    if (count) count.textContent=selected.length ? `${selected.length} ${plural} selecionados` : 'Todas';
    $$(`[data-task-filter-toggle="${key}"]`).forEach(button=>{
      const active=selected.some(value=>normalizeSearch(value)===normalizeSearch(button.dataset.taskFilterValue));
      button.classList.toggle('is-selected',active);
      button.setAttribute('aria-pressed',String(active));
    });
  }
  const mode=$('#packageTaskMode').value;
  $('#packageTaskQuantityWrap').classList.toggle('hidden',mode!=='random');
  $('#packageTaskStrategyWrap')?.classList.toggle('hidden',mode!=='random');
  $('#packageTaskManualControls').classList.toggle('hidden',mode!=='manual');
  const max=candidates.length;
  const quantity=$('#packageTaskQuantity'); if(quantity){quantity.max=String(max);quantity.value=String(Math.min(Math.max(1,Number(quantity.value)||1),Math.max(1,max)));}
  const candidateIds=new Set(candidates.map(question=>question.id));
  const selected=[...draft.selectedIds].filter(id=>candidateIds.has(id));
  $('#packageTaskSelectionCount').textContent=`${selected.length} questões selecionadas`;
  const units=buildQuestionUnits(candidates);
  const pageSize=30; const pageCount=Math.max(1,Math.ceil(units.length/pageSize)); draft.manualPage=Math.min(draft.manualPage,pageCount-1);
  const visible=units.slice(draft.manualPage*pageSize,(draft.manualPage+1)*pageSize); draft.visibleUnits=visible;
  $('#packageTaskQuestionList').innerHTML=visible.map((unit,index)=>{const ids=unit.questions.map(q=>q.id);const checked=ids.every(id=>draft.selectedIds.has(id));const first=unit.questions[0];const numbers=unit.questions.map(q=>q.sourceQuestionNumber||q.id).join(' · ');const base=textBaseById(unit.textBaseId);return `<label class="task-question-choice ${unit.shared?'task-question-choice-group':''}"><input type="checkbox" data-package-task-unit="${index}" ${checked?'checked':''}/><span><b>${unit.shared?`Bloco de texto · ${unit.questions.length} questões`:`${escapeHTML(first.id)} · ${escapeHTML(questionSubject(first)||questionArea(first))}`}</b>${unit.shared?`<small>${escapeHTML(base?.title||'Texto-base compartilhado')} · questões ${escapeHTML(numbers)}</small>`:''}<small>${escapeHTML(questionSubject(first)||questionArea(first))} · ${escapeHTML(first.primaryTopic||'Sem assunto')} · ${escapeHTML(first.difficulty||'Sem nível')}</small><small>${escapeHTML(String(first.statement||'').slice(0,120))}${String(first.statement||'').length>120?'…':''}</small></span></label>`;}).join('')||'<div class="empty-inline">Nenhuma questão corresponde aos filtros ou os filtros dividem um texto compartilhado.</div>';
  $('#packageTaskPagination').innerHTML=pageCount>1?`<button class="button small secondary" data-task-manual-page="${Math.max(0,draft.manualPage-1)}" ${draft.manualPage===0?'disabled':''}>Anterior</button><span>Página ${draft.manualPage+1} de ${pageCount}</span><button class="button small secondary" data-task-manual-page="${Math.min(pageCount-1,draft.manualPage+1)}" ${draft.manualPage===pageCount-1?'disabled':''}>Próxima</button>`:'';
  const count=mode==='manual'?selected.length:mode==='random'?Math.min(Number(quantity?.value)||1,max):max;
  $('#packageTaskSummary').textContent=mode==='manual'?`${count}/${max} selecionadas`:mode==='random'?`${count}/${max} questões · ${$('#packageTaskStrategy')?.selectedOptions?.[0]?.textContent || 'Aleatória'}`:`${count} questões incluídas`;
  $('#modalFooter button[data-action="save-import-task"],#modalFooter button[data-action="resolve-import-task"]').forEach(button=>button.disabled=count===0);
  const intervalRow=$('#packageCorrectionIntervalRow'); if(intervalRow) intervalRow.classList.toggle('hidden',$('#packageCorrectionMode')?.value!=='interval');
  const timerEnabled=$('#packageTimerEnabled')?.checked===true; const timerInput=$('#packageTimerMinutes'); if(timerInput) timerInput.disabled=!timerEnabled;
  const timerRow=$('#packageTimerDurationRow'); if(timerRow) timerRow.style.opacity=timerEnabled?'1':'.55';
}
async function resolveImportTaskIds() {
  const draft=state.importTaskDraft; if(!draft) return [];
  const candidates=taskBuilderCandidates(); const mode=$('#packageTaskMode').value;
  let units=buildQuestionUnits(candidates);
  if(mode==='manual') units=units.filter(unit=>unit.questions.every(q=>draft.selectedIds.has(q.id)));
  if(mode==='random') {
    const amount=Math.min(Number($('#packageTaskQuantity').value)||1,candidates.length);
    const strategy=$('#packageTaskStrategy')?.value||'random';
    if(strategy==='balanced') {
      const buckets=new Map();
      weightedRandomUnits(units).forEach(unit=>{const key=questionSubject(unit.questions[0])||questionArea(unit.questions[0])||'Outros';if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(unit);});
      const selected=[];let count=0;
      while(count<amount && [...buckets.values()].some(bucket=>bucket.length)){for(const bucket of buckets.values())if(bucket.length&&count<amount){const unit=bucket.shift();selected.push(unit);count+=unit.questions.length;}}
      units=selected;
    } else if(strategy==='weakness') {
      const scores=await computeQuestionAccuracy();
      const ranked=[...units].sort((a,b)=>{const avg=unit=>unit.questions.reduce((sum,q)=>sum+(scores.get(q.id)?.accuracy??1),0)/unit.questions.length;return avg(a)-avg(b)||b.weight-a.weight;});
      units=takeUnitsForQuestionCount(ranked.every(unit=>unit.questions.every(q=>!scores.has(q.id)))?weightedRandomUnits(units):ranked,amount);
    } else if(strategy==='review') {
      const dueIds=new Set((state.data.reviews||[]).filter(review=>review.status!=='completed'&&Date.parse(review.dueAt)<=Date.now()).map(review=>review.questionId));
      const due=units.filter(unit=>unit.questions.some(q=>dueIds.has(q.id))).sort((a,b)=>Number(a.shared)-Number(b.shared));
      units=takeUnitsForQuestionCount([...due,...weightedRandomUnits(units.filter(unit=>!due.includes(unit)))],amount);
    } else units=takeUnitsForQuestionCount(weightedRandomUnits(units),amount);
  }
  if($('#packageTaskShuffle').checked) units=randomize(units);
  // orderQuestionIdsWithTextBaseGroups expects question objects as its universe,
  // not a list of IDs. Passing draft.ids (strings) made every lookup fail and
  // left both "Adicionar às tarefas" and "Resolver agora" with an empty list.
  const packageQuestions = draft.ids.map(id => questionById(id)).filter(Boolean);
  return orderQuestionIdsWithTextBaseGroups(flattenQuestionUnits(units).map(q=>q.id), packageQuestions);
}
async function saveImportTask(resolveNow=false) {
  if (state.importTaskDraft?.enemMode) {
    const draft = state.importTaskDraft;
    const areas = [...(draft.enemAreas || [])];
    const universe = draft.ids.map(id => questionById(id)).filter(Boolean);
    const source = draft.source || { type: 'package', packageKey: draft.packageKey };
    const sourceName = String($('#packageTaskTitle')?.value || draft.packageName || 'Pacote importado').trim().slice(0, 100);
    const excludeSolved = $('#packageTaskEnemExcludeSolved')?.checked !== false;
    const created = await createEnemExamTasks({
      questionUniverse: universe, areas, excludeSolved, source, sourceName, schemaV2Only: draft.schemaV2Only, sourcePackageKeys: source.packageKeys || (source.packageKey ? [source.packageKey] : null),
      timerEnabled: $('#packageTaskEnemTimerEnabled')?.checked !== false,
      day1Minutes: $('#packageTaskEnemDay1Minutes')?.value || 330,
      day2Minutes: $('#packageTaskEnemDay2Minutes')?.value || 300,
      correctionMode: $('#packageTaskEnemCorrectionMode')?.value || 'end',
      correctionInterval: $('#packageTaskEnemCorrectionInterval')?.value || 5,
      commentMode: $('#packageTaskEnemCommentMode')?.value || 'available',
      navigationMode: $('#packageTaskEnemNavigationMode')?.value || 'free',
      questionOrder: $('#packageTaskEnemQuestionOrder')?.value || 'strategic'
    });
    if (created) { state.importTaskDraft = null; closeModal(); }
    return;
  }
  const ids=await resolveImportTaskIds(); if(!ids.length) return toast('Selecione ao menos uma questão para a tarefa.');
  const title=String($('#packageTaskTitle').value||'Tarefa de questões importadas').trim().slice(0,100)||'Tarefa de questões importadas';
  const source=state.importTaskDraft.source || {type:'package',packageKey:state.importTaskDraft.packageKey};
  const strategy=$('#packageTaskMode')?.value==='random' ? ($('#packageTaskStrategy')?.value||'random') : ($('#packageTaskMode')?.value||'all');
  const config=activityConfigFromControls('package',strategy);
  config.filters = { ...(config.filters || {}), schemaV2Only: Boolean(state.importTaskDraft.schemaV2Only) };
  state.importTaskDraft=null; closeModal();
  if(resolveNow) return createActivityFromIds(ids,title,{...config,strategy:`package-${strategy}`},source);
  await createPendingTaskFromIds(ids,title,source,{...config,strategy:`package-${strategy}`});
}
function renderPendingTasks() {
  const pending = state.data.activities.filter(item => item.status === 'pending').sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const section = $('#pendingTaskSection');
  if (!section) return;
  section.classList.toggle('hidden', pending.length === 0);
  $('#pendingTaskCount').textContent = String(pending.length);
  $('#pendingTaskEmpty').classList.toggle('hidden', pending.length > 0);
  $('#pendingTaskList').innerHTML = pending.map(task => {
    const sourceLabel = task.source?.type === 'enem'
      ? `Origem: prova ENEM · ${task.source.day}º dia${(task.source.areas || []).length ? ` · ${(task.source.areas || []).join(' + ')}` : ''}`
      : task.source?.type === 'package' ? 'Origem: pacote importado'
      : task.source?.type === 'packages' ? 'Origem: seleção de pacotes'
      : task.source?.type === 'collection' ? 'Origem: coleção da Biblioteca'
      : task.source?.type === 'favorites' ? 'Origem: questões favoritas'
      : 'Origem: recomendações de estudo';
    return `<article class="pending-task-item"><div><div class="activity-title-line"><b>${escapeHTML(task.title || 'Tarefa sem título')}</b><button class="icon-action activity-rename-button" data-action="edit-activity-title" data-id="${safeAttr(task.id)}" title="Renomear atividade" aria-label="Renomear atividade">✎</button></div><small>${(Array.isArray(task.questionIds) ? task.questionIds.length : 0)} questões · Criada em ${formatDate(task.createdAt, true)}</small><small>${escapeHTML(sourceLabel)}</small></div><div class="inline-actions"><button class="button small primary" data-action="start-pending-task" data-id="${safeAttr(task.id)}">Resolver</button><button class="button small secondary" data-action="delete-pending-task" data-id="${safeAttr(task.id)}">Excluir</button></div></article>`;
  }).join('');
}
async function createPendingTaskFromIds(ids,title,source={type:'manual'}, config=null) {
  const filteredIds = applyActivitySchemaFilter(ids, config);
  const validIds=orderQuestionIdsWithTextBaseGroups(filteredIds, state.data.questions); if(!validIds.length) return toast(activitySchemaFilterEnabled(config) ? 'Não há questões elegíveis do schema 2.0.0/3.0.0 para esta tarefa.' : 'Nenhuma questão disponível para criar a tarefa.');
  let taskId = makeId('activity');
  while (await getOne(state.db, 'activities', taskId)) taskId = makeId('activity');
  await pauseRunningActivityForTaskSwitch();
  const task={id:taskId,title:String(title||'Tarefa').trim().slice(0,100)||'Tarefa',questionIds:validIds,status:'pending',createdAt:nowISO(),source,config:normalizeActivityConfig(config || activityConfigFromBuilder('saved-task')),schemaVersion:1};
  await putRecord(state.db,'activities',task); await refreshData(); pageNavigate('activity'); toast(`Tarefa adicionada com ${validIds.length} questões.`);
}
async function startPendingTask(id) {
  const pending=state.data.activities.find(item=>item.id===id&&item.status==='pending'); if(!pending) return;
  await pauseRunningActivityForTaskSwitch();
  const latestPending=state.data.activities.find(item=>item.id===id&&item.status==='pending'); if(!latestPending) return toast('Esta tarefa não está mais disponível.');
  const started={...latestPending,title:String(latestPending.title||'Tarefa sem título'),config:normalizeActivityConfig(latestPending.config||{}),status:'running',startedAt:nowISO(),activeSince:nowISO(),elapsedSecs:0,updatedAt:nowISO()};
  await putRecord(state.db,'activities',started); state.currentActivity=started; state.activityStart=Date.now();
  await refreshData(); await loadActivityAnswers(started.id); pageNavigate('activity'); renderSession(); startActivityTimer();
}
async function deletePendingTask(id) {
  const task=state.data.activities.find(item=>item.id===id&&item.status==='pending'); if(!task) return;
  if (!(await confirmDialog({ title: 'Excluir tarefa?', message: `A tarefa “${task.title}” será removida. As questões continuarão no Banco.`, confirmLabel: 'Excluir tarefa', cancelLabel: 'Manter tarefa', danger: true }))) return;
  await deleteRecord(state.db,'activities',id); await refreshData(); toast('Tarefa removida; as questões continuam no banco.');
}
async function createPendingTopicTask(subject,topic) {
  const ids=state.data.questions.filter(question=>(questionSubject(question)||questionArea(question)||'Conteúdo')===subject&&topicValues(question).some(value=>normalizeSearch(value)===normalizeSearch(topic))).map(question=>question.id);
  if(!ids.length) return toast('Não há questões disponíveis para esse assunto.');
  await createPendingTaskFromIds(ids,`Reforço · ${topic}`,{type:'recommendation',subject,topic});
}
function importRecordQuestionIds(item) {
  const direct = Array.isArray(item?.questionIds) ? item.questionIds : [];
  const sourceExam = item?.packageId ? state.data.collections.find(collection => collection.type === 'sourceExam' && collection.packageId === item.packageId) : null;
  const fallback = sourceExam?.originalOrder?.length ? sourceExam.originalOrder : (sourceExam?.questionIds || []);
  const aliasMap = new Map((state.data.aliases || []).map(alias => [String(alias.alias), String(alias.questionId)]));
  const resolveIds = values => [...new Set((values || []).map(value => {
    if (value && typeof value === 'object') return String(value.id ?? value.questionId ?? value.question_id ?? '');
    return String(value ?? '');
  }).map(id => id.trim()).filter(Boolean).map(id => questionById(id) ? id : (aliasMap.get(id) || '')).filter(id => Boolean(questionById(id))))];
  const resolvedDirect = resolveIds(direct);
  return resolvedDirect.length ? resolvedDirect : resolveIds(fallback);
}
function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  const units = ['B','KB','MB','GB']; let value = bytes; let index = 0;
  while (value >= 1024 && index < units.length-1) { value /= 1024; index++; }
  return `${value.toFixed(index ? 1 : 0)} ${units[index]}`;
}

async function openQuestionDetail(id) {
  const question = questionById(id); if (!question) return toast('Questão não encontrada.');
  const textBase = textBaseById(question.textBaseId);
  const textBaseQuestions = question.textBaseId ? state.data.questions.filter(item => item.textBaseId === question.textBaseId) : [question];
  let expected = getExpectedAnswer(question);
  const answerLabel = question.type === 'multiple_choice' ? `${expected}) ${getAlternativeAnswerLabel(question, expected)}` : expected;
  const alternatives = question.type === 'multiple_choice' ? Object.entries(question.alternatives || {}).map(([key,value]) => `<div class="answer-option"><div class="option-content"><b>${escapeHTML(key)})</b> ${renderOptionContent(question,key,value)}</div></div>`).join('') : question.type === 'assertion_set' ? question.statements.map((item,index) => `<p><b>${index+1}.</b> ${richText(item.text)}</p>`).join('') : question.type === 'true_false' ? '<div class="answer-options"><div class="answer-option"><span><b>V</b> — Verdadeiro</span></div><div class="answer-option"><span><b>F</b> — Falso</span></div></div>' : '';
  const versionHistory = Array.isArray(question.versionHistory) ? question.versionHistory : [];
  const versionHistoryHtml = versionHistory.length ? `<details class="fine-print" style="margin-top:16px"><summary>Versões anteriores salvas (${versionHistory.length})</summary><div class="issue-list" style="margin-top:10px">${versionHistory.map((version,index)=>`<div class="preview-q"><b>Versão ${index+1} · ${escapeHTML(formatDate(version.archivedAt || version.updatedAt || version.createdAt,true))}</b><p>${escapeHTML(String(version.statement || '').slice(0,220))}${String(version.statement || '').length>220?'…':''}</p><small>${escapeHTML(version.archiveReason || 'Versão anterior')} ${version.replacedByPackage ? `· Pacote: ${escapeHTML(version.replacedByPackage)}` : ''}</small><div class="note-actions"><button class="text-button" data-action="restore-question-version" data-id="${safeAttr(id)}" data-version-index="${index}">Restaurar esta versão</button></div></div>`).join('')}</div></details>` : '';
  const alternativeCommentKeys = new Set([
    ...Object.keys(question.alternativeExplanations || {}),
    ...(question.images || []).map(image => String(image.position || '').trim().match(/^(?:alternative[_-]explanation|alternative[_-]comment):(.+)$/i)?.[1]).filter(Boolean)
  ].map(key => String(key).trim().toUpperCase()));
  const alternativeCommentsHtml = [...alternativeCommentKeys].sort().map(key => {
    const comment = getAlternativeExplanationText(question, key);
    const images = renderAlternativeExplanationImages(question, key);
    if (!comment && !images) return '';
    return `<div class="alternative-comment"><b>Alternativa ${escapeHTML(key)}</b>${comment ? `<p>${richText(comment)}</p>` : ''}${images}</div>`;
  }).join('');
  const generalExplanationHtml = question.explanation || renderExplanationImages(question)
    ? `<div class="answer-feedback correct"><b>Resolução completa</b>${question.explanation ? `<p>${richText(question.explanation)}</p>` : ''}${renderExplanationImages(question)}</div>`
    : `<div class="answer-feedback correct"><b>Gabarito: ${escapeHTML(answerLabel)}</b></div>`;
  openModal(question.id, `<div class="question-meta"><span class="tag peach">${escapeHTML(questionArea(question))}</span><span class="tag">${escapeHTML(questionSubject(question))}</span><span class="tag">${escapeHTML(question.primaryTopic)}</span><span class="tag">${escapeHTML(question.difficulty || 'Sem nível')}</span>${(question.relatedSubjects||[]).map(subject=>`<span class="tag">Interdisciplinar: ${escapeHTML(subject)}</span>`).join('')}${question.classificationConfidence != null ? `<span class="tag">Classificação ${Math.round(question.classificationConfidence*100)}% confiança</span>` : ''}</div>${textBase ? `<div class="base-text"><b>${escapeHTML(textBase.title || 'Texto-base')}</b><br>${renderTextBaseContent(textBase, textBaseQuestions)}</div>` : ''}${renderQuestionComposition(question)}<div class="answer-options">${alternatives}</div>${renderQuestionImages(question,['after_alternatives'])}${renderQuestionTables(question,['after_alternatives'])}${renderQuestionEquations(question,['after_alternatives'])}${generalExplanationHtml}${alternativeCommentsHtml ? `<h3>Comentários das alternativas</h3>${alternativeCommentsHtml}` : ''}${versionHistoryHtml}<div class="fine-print">Origem: ${escapeHTML(question.source?.name || question.source?.exam || 'Não informada')} · Identificador: ${escapeHTML(question.id)}</div>`, `<button class="button secondary" data-action="question-review" data-id="${safeAttr(id)}">Adicionar revisão</button><button class="button secondary" data-action="edit-question-images" data-id="${safeAttr(id)}">Organizar imagens</button><button class="button secondary" data-action="edit-question" data-id="${safeAttr(id)}">Editar classificação</button><button class="button primary" data-action="favorite" data-id="${safeAttr(id)}">${question.favorite ? '★ Favorita' : '☆ Favoritar'}</button>`, 'BANCO DE QUESTÕES');
  await hydrateAssetImages($('#modalBody'));
}

function editSavedQuestionImages(id) {
  const question = questionById(id);
  if (!question) return toast('Questão não encontrada.');
  const keys = Object.keys(question.alternatives || {});
  state.questionImageDraft = { questionId: id, additions: [] };
  const choices = getImagePositionChoices(question, question.type === 'multiple_choice' ? keys : []);
  const rows = (question.images || []).map(image => {
    const current = normalizeImagePosition(image.position || 'statement');
    const options = [...choices];
    if (!options.some(item => item.value === current)) options.push({ value: current, label: `Manter posição atual (${image.position})` });
    return `<label class="import-image-row saved-image-row"><span><b>${escapeHTML(image.fileName || image.assetId)}</b><small>${escapeHTML(image.alt || image.assetId)}</small></span><span class="import-image-position"><span>Exibir em</span><select data-saved-image-position="${safeAttr(image.assetId)}">${options.map(item => `<option value="${safeAttr(item.value)}" ${item.value===current?'selected':''}>${escapeHTML(item.label)}</option>`).join('')}</select></span></label>`;
  }).join('');
  const uploads = question.type === 'multiple_choice' ? keys.map(key => `<label class="option-image-upload"><span><b>Alternativa ${escapeHTML(key)}</b></span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple data-add-saved-option-images="${safeAttr(key)}" data-question-id="${safeAttr(id)}"></label>`).join('') : '';
  const genericUpload = `<section class="import-image-editor"><div><b>Anexar imagens ao enunciado/comando</b></div><label class="field-label">Posição da nova imagem<select data-saved-new-image-position>${choices.map(item => `<option value="${safeAttr(item.value)}">${escapeHTML(item.label)}</option>`).join('')}</select></label><label class="option-image-upload"><span><b>Escolher imagem(ns)</b><small>PNG, JPEG, WebP, GIF ou SVG · até 20 MB por arquivo</small></span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple data-add-saved-question-images data-question-id="${safeAttr(id)}"></label></section>`;
  openModal('Organizar imagens da questão', `<form id="savedQuestionImagesForm" class="modal-form"><section class="import-image-editor"><div><b>Imagens já vinculadas</b></div>${rows || ''}</section>${genericUpload}${question.type === 'multiple_choice' ? `<section class="import-image-editor"><div><b>Anexar novas imagens às alternativas</b></div><div class="option-image-upload-grid">${uploads}</div></section>` : ''}<div id="pendingSavedOptionImages" class="pending-option-image-list"></div></form>`, `<button class="button secondary" data-action="cancel-question-images" data-id="${safeAttr(id)}">Cancelar</button><button class="button primary" data-action="save-question-images" data-id="${safeAttr(id)}">Salvar imagens</button>`, 'EDIÇÃO DA QUESTÃO');
}
function renderPendingSavedOptionImages() {
  const root = $('#pendingSavedOptionImages');
  if (!root) return;
  const additions = state.questionImageDraft?.additions || [];
  root.innerHTML = additions.length ? `<b>Novas imagens prontas para salvar</b>${additions.map(item => `<div class="pending-option-image"><span>${escapeHTML(item.fileName)}</span><small>${escapeHTML(item.optionKey ? `Alternativa ${item.optionKey}` : item.position || 'Enunciado')}</small></div>`).join('')}` : '';
}
async function saveSavedQuestionImages(id) {
  const question = questionById(id);
  const draft = state.questionImageDraft;
  const form = $('#savedQuestionImagesForm');
  if (!question || !draft || draft.questionId !== id || !form) return;
  const positions = new Map($$('[data-saved-image-position]', form).map(el => [el.dataset.savedImagePosition, el.value]));
  const additions = draft.additions || [];
  const updated = {
    ...question,
    images: [
      ...(question.images || []).map(image => positions.has(image.assetId) ? { ...image, position: positions.get(image.assetId) } : image),
      ...additions.map(item => ({ assetId: item.assetId, fileName: item.fileName, position: item.position || `option:${item.optionKey}`, alt: item.optionKey ? `Imagem da alternativa ${item.optionKey}` : (item.alt || 'Imagem da questão'), caption: '', kind: 'illustrative', essential: false }))
    ],
    updatedAt: nowISO()
  };
  const saveButton = $('#modalFooter button.primary');
  if (saveButton) { saveButton.disabled = true; saveButton.textContent = 'Salvando…'; }
  try {
    await writeBatch(state.db, {
      questions: [updated],
      assets: additions.map(item => item.asset),
      assetBlobs: additions.map(item => item.assetBlob)
    });
  } catch (error) {
    if (saveButton) { saveButton.disabled = false; saveButton.textContent = 'Salvar imagens'; }
    throw error;
  }
  const qIndex = state.data.questions.findIndex(item => item.id === id);
  if (qIndex >= 0) state.data.questions[qIndex] = updated;
  else state.data.questions.push(updated);
  for (const item of additions) state.data.assets.push(item.asset);
  state.questionImageDraft = null;
  closeModal();
  toast('Imagens da questão atualizadas.');
  await openQuestionDetail(id);
}

async function restoreQuestionVersion(id, versionIndex) {
  const current = questionById(id);
  const archived = current?.versionHistory?.[versionIndex];
  if (!current || !archived) return toast('Esta versão anterior não está mais disponível.');
  if (!(await confirmDialog({ title: 'Restaurar versão da questão?', message: 'A versão selecionada substituirá o conteúdo atual. A versão atual será preservada no histórico.', confirmLabel: 'Restaurar versão', cancelLabel: 'Cancelar' }))) return;
  const stamp = nowISO();
  const { versionHistory: currentHistory = [], ...currentSnapshot } = current;
  const { archivedAt, archiveReason, replacedByPackage, ...restoredContent } = archived;
  const historyEntry = { ...currentSnapshot, archivedAt: stamp, archiveReason: 'Versão atual arquivada ao restaurar uma versão anterior' };
  const updated = {
    ...restoredContent,
    id: current.id,
    createdAt: current.createdAt || restoredContent.createdAt || stamp,
    updatedAt: stamp,
    favorite: Boolean(current.favorite || restoredContent.favorite),
    answerHistory: [...(current.answerHistory || [])],
    versionHistory: [...currentHistory, historyEntry].slice(-5)
  };
  await putRecord(state.db, 'questions', updated);
  await refreshData();
  await openQuestionDetail(id);
  toast('Versão anterior restaurada.');
}
async function toggleFavorite(id) {
  const question = questionById(id); if (!question) return;
  await putRecord(state.db, 'questions', { ...question, favorite: !question.favorite, updatedAt: nowISO() });
  await refreshData();
  toast(question.favorite ? 'Questão removida das favoritas.' : 'Questão adicionada às favoritas.');
}
async function addReview(questionId, reason = 'Revisão adicionada manualmente') {
  const existing = state.data.reviews.find(item => item.questionId === questionId && item.status !== 'completed');
  const review = { id: existing?.id || makeId('review'), questionId, status: 'pending', reason, dueAt: nowISO(), createdAt: existing?.createdAt || nowISO(), updatedAt: nowISO() };
  await putRecord(state.db, 'reviews', review);
  await refreshData(); toast('Questão adicionada às revisões.');
}
function openEditQuestion(id) {
  const q = questionById(id); if (!q) return;
  openModal('Editar classificação', `<form id="editQuestionForm" class="modal-form"><label>Área<select name="area">${Object.keys(SUBJECTS).map(area=>`<option ${questionArea(q)===area?'selected':''}>${escapeHTML(area)}</option>`).join('')}</select></label><label>Matéria<select name="subject">${Object.values(SUBJECTS).flat().map(subject=>`<option ${questionSubject(q)===subject?'selected':''}>${escapeHTML(subject)}</option>`).join('')}</select></label><label>Assunto principal<input name="primaryTopic" value="${safeAttr(q.primaryTopic)}"></label><label>Assuntos secundários (separados por vírgula)<input name="secondaryTopics" value="${safeAttr((q.secondaryTopics||[]).join(', '))}"></label><label>Matérias relacionadas (interdisciplinaridade)<input name="relatedSubjects" value="${safeAttr((q.relatedSubjects||[]).join(', '))}"></label><label>Confiança da classificação (0 a 1)<input name="classificationConfidence" type="number" min="0" max="1" step="0.01" value="${safeAttr(q.classificationConfidence ?? '')}"></label><label>Subassuntos (separados por vírgula)<input name="subtopics" value="${safeAttr((q.subtopics||[]).join(', '))}"></label><label>Conhecimentos necessários (separados por vírgula)<input name="prerequisites" value="${safeAttr((q.prerequisites||[]).join(', '))}"></label><label>Habilidades (separadas por vírgula)<input name="skills" value="${safeAttr((q.skills||[]).join(', '))}"></label><label>Observação sobre a classificação<textarea name="classificationNote">${escapeHTML(q.classificationNote||'')}</textarea></label><label>Dificuldade<select name="difficulty"><option value="" ${!q.difficulty?'selected':''}>Não informada</option><option value="Fácil" ${q.difficulty==='Fácil'?'selected':''}>Fácil</option><option value="Média" ${q.difficulty==='Média'?'selected':''}>Média</option><option value="Difícil" ${q.difficulty==='Difícil'?'selected':''}>Difícil</option></select></label></form>`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="save-question-edit" data-id="${safeAttr(id)}">Salvar classificação</button>`);
}
async function saveQuestionEdit(id) {
  const q = questionById(id); const form = $('#editQuestionForm'); if (!q || !form) return;
  const formData = new FormData(form);
  const area = String(formData.get('area') || '');
  const subject = String(formData.get('subject') || '');
  if (!(SUBJECTS[area] || []).includes(subject)) return toast('A matéria selecionada não pertence à área escolhida.');
  const confidenceRaw = String(formData.get('classificationConfidence') || '').trim();
  const confidence = confidenceRaw ? Number(confidenceRaw) : null;
  if (confidence !== null && !Number.isFinite(confidence)) return toast('Informe uma confiança entre 0 e 1.');
  const record = { ...q, area, subject, primaryTopic: String(formData.get('primaryTopic') || '').trim(), secondaryTopics: String(formData.get('secondaryTopics') || '').split(',').map(v=>v.trim()).filter(Boolean), relatedSubjects: String(formData.get('relatedSubjects') || '').split(',').map(v=>v.trim()).filter(Boolean), classificationConfidence: confidence === null ? null : Math.max(0,Math.min(1,confidence)), subtopics: String(formData.get('subtopics') || '').split(',').map(v=>v.trim()).filter(Boolean), prerequisites: String(formData.get('prerequisites') || '').split(',').map(v=>v.trim()).filter(Boolean), skills: String(formData.get('skills') || '').split(',').map(v=>v.trim()).filter(Boolean), classificationNote: String(formData.get('classificationNote') || '').trim(), difficulty: formData.get('difficulty'), updatedAt: nowISO() };
  await putRecord(state.db, 'questions', record); closeModal(); await refreshData(); toast('Classificação atualizada.');
}

function openImportModal() {
  state.importDraft = null;
  openModal('Importar pacote de questões', `<div class="modal-form"><div class="import-drop import-drop-primary"><span class="empty-symbol">▣</span><b>Pacote completo · um único ZIP</b><input type="file" id="importPackageFile" accept=".zip,application/zip"></div><details class="legacy-import"><summary>Usar arquivos separados de versões antigas</summary><div class="modal-form"><div class="import-drop"><b>JSON de questões</b><input type="file" id="importJsonFile" accept=".json,application/json"></div><div class="import-drop"><b>ZIP de imagens</b><input type="file" id="importZipFile" accept=".zip,application/zip"></div></div></details><label>Após importar<select id="importMode"><option value="bank">Adicionar ao banco</option><option value="solve">Importar e resolver agora</option></select></label><button class="button secondary" type="button" data-action="download-template">Baixar modelo JSON vazio</button><div id="importPreview"></div></div>`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" id="analyzeImport" type="button">Analisar pacote</button>`, 'IMPORTAÇÃO E VALIDAÇÃO');
}
async function analyzeImport() {
  const archive = $('#importPackageFile')?.files?.[0] || null;
  const json = $('#importJsonFile')?.files?.[0] || null;
  const zip = $('#importZipFile')?.files?.[0] || null;
  if (archive && (json || zip)) return toast('Escolha o ZIP completo ou os arquivos separados; não misture os dois formatos.');
  if (!archive && !json) return toast('Selecione o ZIP completo do pacote.');
  const analyze = $('#analyzeImport'); analyze.disabled = true; analyze.textContent = 'Analisando…';
  try {
    // Large packages are processed in a Worker to keep the interface responsive.
    if (typeof Worker !== 'undefined') {
      state.importWorker?.terminate?.();
      const worker = new Worker('./js/import-worker.js?v=1.15.0', { type: 'module' });
      state.importWorker = worker;
      const draft = await new Promise((resolve, reject) => {
        worker.onmessage = event => event.data?.ok ? resolve(event.data.draft) : reject(new Error(event.data?.error || 'Falha ao analisar o pacote.'));
        worker.onerror = event => reject(new Error(event.message || 'Falha no processamento em segundo plano.'));
        worker.postMessage(archive ? { archiveFile: archive } : { jsonFile: json, zipFile: zip });
      });
      worker.terminate(); state.importWorker = null;
      state.importDraft = draft;
    } else {
      state.importDraft = archive
        ? await prepareQuestionImportFromArchive(state.db, archive)
        : await prepareQuestionImport(state.db, json, zip);
    }
    state.importDraft.mode = $('#importMode').value;
    renderImportPreview();
    analyze.disabled = false; analyze.textContent = 'Analisar novamente';
  } catch (error) {
    state.importWorker?.terminate?.(); state.importWorker = null;
    toast(error.message || 'Não foi possível analisar o pacote.', 6500);
    analyze.disabled = false; analyze.textContent = 'Tentar novamente';
  }
}
function hasValidSharedTextBase(q, draft) {
  if (!q?.textBaseId) return false;
  const base = (draft?.textBases || []).find(item => item.id === q.textBaseId)
    || (draft?.textBasesToWrite || []).find(item => item.id === q.textBaseId)
    || (state.data.textBases || []).find(item => item.id === q.textBaseId);
  return Boolean(base && (String(base.content || '').trim() || (Array.isArray(base.blocks) && base.blocks.length)));
}
function validateDraftQuestion(q, draft) {
  const issues = [];
  if (!(SUBJECTS[q.area] || []).length) issues.push('Área de conhecimento não reconhecida');
  if (!(SUBJECTS[q.area] || []).includes(q.subject)) issues.push('A matéria não corresponde à área selecionada');
  if (!q.primaryTopic) issues.push('Assunto principal não informado');
  if (!q.statement && !(q.contentBlocks || []).length && !hasValidSharedTextBase(q, draft)) issues.push('Enunciado vazio: informe statement, blocos de conteúdo ou um texto-base compartilhado válido');
  if (!q.answer || (typeof q.answer === 'string' && !q.answer.trim())) issues.push('Gabarito ausente');
  if (q.type === 'multiple_choice') {
    const keys = Object.keys(q.alternatives || {});
    if (keys.length < 2) issues.push('Alternativas insuficientes');
    if (typeof q.answer !== 'string' || !keys.includes(q.answer)) issues.push('Gabarito não corresponde às alternativas');
  }
  if (q.type === 'assertion_set') {
    const expected = Array.isArray(q.answer) ? q.answer.join('') : (typeof q.answer === 'object' && q.answer ? Object.values(q.answer).join('') : String(q.answer || ''));
    if ((q.statements || []).length < 2) issues.push('Afirmações insuficientes');
    if (!/^[VF]+$/i.test(expected) || expected.length !== (q.statements || []).length) issues.push('Gabarito das afirmações incompleto');
  }
  if (q.type === 'true_false' && !['V','F','TRUE','FALSE','VERDADEIRO','FALSO'].includes(String(q.answer).toUpperCase())) issues.push('Gabarito V/F inválido');
  if (q.textBaseId && !hasValidSharedTextBase(q, draft)) issues.push(`Texto-base ausente ou sem conteúdo: ${q.textBaseId}`);
  if (q._textBaseLinkConflict) issues.push('A questão foi vinculada a mais de um texto-base. Revise a relação antes de importar.');
  for (const image of q.images || []) {
    if (draft.invalidAssetIds?.includes(image.assetId)) issues.push(`Imagem inválida ou corrompida: ${image.fileName || image.assetId}`);
    else if (!draft.assets.some(item => item.id === image.assetId) && !state.data.assets.some(item => item.id === image.assetId)) issues.push(`Imagem ausente: ${image.fileName || image.assetId}`);
    const optionTarget = String(image.position || '').trim().match(/^(?:option|alternative|alternativa|alt)(?:\s*[:_-]\s*|\s+)([A-Z])(?:\b|$)/i);
    if (optionTarget) {
      const letter = optionTarget[1].toUpperCase();
      if (q.type !== 'multiple_choice' || !Object.prototype.hasOwnProperty.call(q.alternatives || {}, letter)) issues.push(`Imagem associada a uma alternativa inexistente: ${letter}`);
    }
    const alternativeTarget = String(image.position || '').trim().match(/^(?:alternative[_-]explanation|alternative[_-]comment):(.+)$/i);
    if (alternativeTarget) {
      const letter = alternativeTarget[1].trim().toUpperCase();
      if (q.type !== 'multiple_choice' || !Object.prototype.hasOwnProperty.call(q.alternatives || {}, letter)) {
        issues.push(`Imagem associada a uma alternativa inexistente: ${letter}`);
      }
    }
  }
  return issues;
}
function renderImportPreview() {
  const draft = state.importDraft; if (!draft) return;
  const issues = draft.questions.map(q => ({ q, issues: validateDraftQuestion(q, draft) })).filter(item => item.issues.length);
  const cleanCount = draft.questions.length - issues.length;
  const duplicateCount = draft.duplicates.length;
  const unresolvedDuplicates = draft.duplicates.some(item => item.resolution === 'unresolved');
  const blockCounts = new Map();
  for (const question of draft.questions) for (const block of [...(question.contentBlocks || []), ...(question.commandBlocks || []), ...Object.values(question.alternativeContent || {}).flat()]) blockCounts.set(block.type, (blockCounts.get(block.type) || 0) + 1);
  const blockSummary = [...blockCounts.entries()].map(([type,count]) => `${count} ${type}`).join(' · ');
  const duplicateRows = draft.duplicates.map(item => {
    const identityNote = item.matchType === 'content'
      ? 'Correspondência de conteúdo'
      : item.conflict ? 'Gabaritos divergentes'
      : 'Questão existente';
    const informationNote = item.incomingHasLessInfo
      ? `<p class="fine-print">Importada menos completa · ${item.incomingInfoCount}/${item.existingInfoCount}</p>`
      : `<p class="fine-print">Informações · atual ${item.existingInfoCount} · importada ${item.incomingInfoCount}</p>`;
    return `<div class="preview-q"><b>${escapeHTML(item.incomingId)} → ${escapeHTML(item.existingId)}</b><p>${identityNote}</p>${informationNote}<label class="field-label">Como tratar esta questão?<select data-duplicate-choice="${safeAttr(item.incomingId)}">${item.resolution === 'unresolved' ? `<option value="unresolved" selected>Escolha uma ação…</option>` : ''}<option value="enrich" ${item.resolution==='enrich'?'selected':''}>Enriquecer e preservar os dados atuais</option><option value="replace" ${item.resolution==='replace'?'selected':''}>Substituir pela importada, mesmo com menos informações</option><option value="keep" ${item.resolution==='keep'?'selected':''}>Manter a versão atual sem alterações</option></select></label></div>`;
  }).join('');
  const lessInfoDuplicates = draft.duplicates.filter(item => item.incomingHasLessInfo).length;
  const batchReplacementAction = duplicateCount ? `<div class="preview-q duplicate-bulk-control"><b>Alteração em lote</b><div class="field-grid"><label class="field-label">Aplicar a todas<select id="duplicateBulkChoice"><option value="">Selecione uma ação…</option><option value="enrich">Enriquecer e preservar os dados atuais</option><option value="replace">Substituir pela versão importada</option><option value="keep">Manter as versões atuais</option></select></label><button class="button small secondary" type="button" data-action="apply-duplicate-bulk">Aplicar a todas</button></div>${lessInfoDuplicates ? `<div class="note-actions"><button class="text-button" data-action="replace-less-complete-duplicates">Substituir em lote somente as ${lessInfoDuplicates} versões importadas com menos informações</button></div>` : ''}</div>` : '';
  const imageManagerQuestions = draft.questions.filter(q => q.type === 'multiple_choice');
  const imageManager = imageManagerQuestions.length ? `<details class="import-image-manager"><summary>Organizar imagens das alternativas <span>${imageManagerQuestions.length} questões</span></summary><div class="issue-list">${imageManagerQuestions.map(q => `<div class="preview-q import-image-manager-row"><div><b>${escapeHTML(q.id)} · ${escapeHTML(q.subject || 'Matéria não informada')}</b><small>${(q.images || []).length} imagem(ns) vinculada(s)</small></div><button class="button small secondary" type="button" data-action="edit-import-question" data-id="${safeAttr(q.id)}">Organizar imagens</button></div>`).join('')}</div></details>` : '';
  const html = `<div class="import-summary"><div><strong>${draft.questions.length}</strong><span>questões lidas</span></div><div><strong>${cleanCount}</strong><span>sem pendências</span></div><div><strong>${draft.assets.length}</strong><span>imagens localizadas</span></div></div><p class="fine-print">Pacote: ${escapeHTML(draft.packageName)} · schema ${escapeHTML(draft.schemaVersion)} · ${draft.filesFound} arquivos no ZIP. ${duplicateCount} duplicatas identificadas.</p>${issues.length ? `<h3>Questões incompletas (${issues.length})</h3><div class="issue-list">${issues.map(({q,issues: qIssues}) => `<div class="preview-q"><b>${escapeHTML(q.id)} · ${escapeHTML(q.subject || 'Matéria pendente')}</b><p>${escapeHTML(qIssues.join(' · '))}</p><div class="note-actions"><button class="text-button" data-action="edit-import-question" data-id="${safeAttr(q.id)}">Completar / imagens</button><button class="text-button" data-action="remove-import-question" data-id="${safeAttr(q.id)}">Excluir do pacote</button></div></div>`).join('')}</div>` : '<div class="issue-item">Todas as questões passaram na verificação básica.</div>'}${imageManager}${duplicateCount ? `<h3>Questões já existentes (${duplicateCount})</h3>${batchReplacementAction}<div class="issue-list">${duplicateRows}</div>` : ''}<div class="field-label" style="margin-top:13px">${draft.sourceExam ? `Prova de origem identificada: ${escapeHTML(draft.sourceExam.title || draft.sourceExam.name || 'Simulado / prova')}` : 'Sem prova de origem declarada.'}</div>`;
  $('#importPreview').innerHTML = html;
  $('#modalFooter').innerHTML = `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="commit-import" ${issues.length || unresolvedDuplicates ? 'disabled' : ''}>${draft.mode === 'solve' ? 'Importar e resolver' : 'Adicionar ao banco'} (${cleanCount})</button>`;
}
function editImportQuestion(id) {
  const draft = state.importDraft; const q = draft?.questions.find(item => item.id === id); if (!q) return;
  const alternativeKeys = Object.keys(q.alternatives || {});
  const positionChoices = getImagePositionChoices(q, alternativeKeys);
  const imageRows = (q.images || []).map(image => {
    const locked = image.essential || image.kind === 'essential';
    const current = normalizeImagePosition(image.position || 'statement');
    const choices = [...positionChoices];
    if (!choices.some(item => item.value === current)) choices.push({ value: current, label: `Manter posição atual (${image.position})` });
    return `<div class="import-image-row"><label class="check-row"><input type="checkbox" data-keep-image="${safeAttr(image.assetId)}" checked ${locked ? 'disabled' : ''}><span><b>${escapeHTML(image.fileName || image.assetId)}</b><small>${locked ? 'Imagem essencial' : 'Manter no pacote'}</small></span></label><label class="import-image-position"><span>Exibir em</span><select data-image-position="${safeAttr(image.assetId)}">${choices.map(item => `<option value="${safeAttr(item.value)}" ${item.value===current?'selected':''}>${escapeHTML(item.label)}</option>`).join('')}</select></label></div>`;
  }).join('');
  const uploadRows = q.type === 'multiple_choice' ? alternativeKeys.map(key => `<label class="option-image-upload"><span><b>Alternativa ${escapeHTML(key)}</b></span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple data-add-option-images="${safeAttr(key)}" data-question-id="${safeAttr(q.id)}"></label>`).join('') : '';
  const alternatives = JSON.stringify(q.alternatives || {}, null, 2);
  const bodyImageUpload = `<section class="import-image-editor"><div><b>Anexar imagens ao enunciado/comando</b></div><label class="field-label">Posição da nova imagem<select data-new-image-position>${positionChoices.map(item => `<option value="${safeAttr(item.value)}">${escapeHTML(item.label)}</option>`).join('')}</select></label><label class="option-image-upload"><span><b>Adicionar imagens à posição escolhida</b><small>PNG, JPEG, WebP, GIF ou SVG · até 20 MB por arquivo</small></span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple data-add-question-images data-question-id="${safeAttr(q.id)}"></label></section>`;
  const statements = (q.statements || []).map(item => item.text).join('\n');
  openModal(`Revisar ${q.id}`, `<form id="editImportForm" class="modal-form"><label>Área<select name="area">${Object.keys(SUBJECTS).map(area=>`<option ${questionArea(q)===area?'selected':''}>${escapeHTML(area)}</option>`).join('')}</select></label><label>Matéria<select name="subject">${Object.values(SUBJECTS).flat().map(subject=>`<option ${questionSubject(q)===subject?'selected':''}>${escapeHTML(subject)}</option>`).join('')}</select></label><label>Assunto principal<input name="primaryTopic" value="${safeAttr(q.primaryTopic)}"></label><label>Texto corrido complementar (opcional)<textarea name="statement">${escapeHTML(q.statement)}</textarea></label>${q.type === 'multiple_choice' ? `<label>Alternativas em JSON<textarea name="alternatives" spellcheck="false">${escapeHTML(alternatives)}</textarea></label><label>Figuras e conteúdo estruturado das alternativas (JSON)<textarea name="alternativeContent" spellcheck="false" rows="8">${escapeHTML(JSON.stringify(q.alternativeContent || {}, null, 2))}</textarea><small class="fine-print">Use blocos chart, plot, geometry, diagram, chemistry ou table. Cada letra recebe uma lista de blocos. Imagens ficam reservadas a fotografias, charges e materiais que precisam ser preservados.</small></label>` : ''}${q.type === 'assertion_set' ? `<label>Afirmações (uma por linha)<textarea name="statements">${escapeHTML(statements)}</textarea></label>` : ''}<label>Gabarito${q.type === 'assertion_set' ? ' (sequência V/F, por exemplo VFV)' : q.type === 'true_false' ? ' (V ou F)' : ' (letra da alternativa)'}<input name="answer" value="${safeAttr(typeof q.answer==='string'?q.answer:JSON.stringify(q.answer))}"></label><label>Resolução geral (opcional)<textarea name="explanation">${escapeHTML(q.explanation || '')}</textarea></label><section class="import-image-editor"><div><b>Imagens da questão</b></div>${imageRows || '<p class="fine-print">Nenhuma imagem vinculada a esta questão.</p>'}</section>${bodyImageUpload}${q.type === 'multiple_choice' ? `<section class="import-image-editor"><div><b>Imagens originais das alternativas</b><small>Use somente quando a figura não puder ser reconstruída como gráfico, diagrama ou estrutura nativa.</small></div><div class="option-image-upload-grid">${uploadRows}</div></section>` : ''}</form>`, `<button class="button secondary" data-action="back-import-preview">Voltar</button><button class="button primary" data-action="save-import-question" data-id="${safeAttr(id)}">Salvar alterações</button>`, 'REVISÃO DO PACOTE');
}
function applyImportQuestionForm(q, form) {
  const draft = state.importDraft; if (!draft || !q || !form) return false;
  const fd = new FormData(form);
  q.subject = String(fd.get('subject') || ''); q.area = SUBJECT_AREAS[q.subject] || String(fd.get('area') || ''); q.primaryTopic = String(fd.get('primaryTopic') || '').trim(); q.statement = String(fd.get('statement') || '').trim();
  q.answer = String(fd.get('answer') || '').trim().toUpperCase();
  q.explanation = String(fd.get('explanation') || '').trim();
  if (q.type === 'multiple_choice' && fd.has('alternatives')) {
    try { const parsed = JSON.parse(String(fd.get('alternatives') || '{}')); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(); q.alternatives = Object.fromEntries(Object.entries(parsed).map(([key,value])=>[String(key).toUpperCase(), typeof value === 'string' ? value : String(value?.text ?? '')])); }
    catch { toast('As alternativas precisam ser um objeto JSON válido.'); return false; }
  }
  if (q.type === 'multiple_choice' && fd.has('alternativeContent')) {
    try { const parsed = JSON.parse(String(fd.get('alternativeContent') || '{}')); if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error(); q.alternativeContent = Object.fromEntries(Object.entries(parsed).map(([key, blocks]) => [String(key).toUpperCase(), normalizeLocalContentBlocks(blocks)])); }
    catch { toast('O conteúdo estruturado das alternativas precisa ser um JSON válido com listas de blocos.'); return false; }
  }
  if (q.type === 'assertion_set' && fd.has('statements')) q.statements = String(fd.get('statements') || '').split('\n').map((text,index)=>({id:q.statements?.[index]?.id || `S${index+1}`,text:text.trim()})).filter(item=>item.text);
  const keep = new Set($$('[data-keep-image]:checked', form).map(el => el.dataset.keepImage));
  q.images = (q.images || []).filter(image => (image.essential || image.kind === 'essential') || keep.has(image.assetId)).map(image => {
    const selector = $$('[data-image-position]', form).find(el => el.dataset.imagePosition === image.assetId);
    return selector ? { ...image, position: selector.value } : image;
  });
  q.importIssues = validateDraftQuestion(q, draft); q.incomplete = q.importIssues.length > 0;
  return true;
}
function saveImportQuestion(id) {
  const draft = state.importDraft; const q = draft?.questions.find(item => item.id === id); const form = $('#editImportForm'); if (!q || !form) return;
  if (!applyImportQuestionForm(q, form)) return;
  closeModal();
  openImportModalShellForDraft();
  renderImportPreview();
}
function openImportModalShellForDraft() {
  const draft = state.importDraft;
  openModal('Importar pacote de questões', `<div class="modal-form"><div class="import-drop"><b>${escapeHTML(draft.fileName)}</b><small>${escapeHTML(draft.imageFileName || 'Pacote sem imagens')}</small></div><label>Após importar<select id="importMode"><option value="bank" ${draft.mode==='bank'?'selected':''}>Adicionar ao banco</option><option value="solve" ${draft.mode==='solve'?'selected':''}>Importar e resolver agora</option></select></label><div id="importPreview"></div></div>`, '', 'IMPORTAÇÃO E VALIDAÇÃO');
}
function buildReplacementQuestion(existing, incoming, packageName) {
  const stamp = nowISO();
  const { versionHistory = [], ...previousSnapshot } = existing;
  const archivedVersion = {
    ...previousSnapshot,
    archivedAt: stamp,
    archiveReason: 'Substituída pela versão importada',
    replacedByPackage: packageName || ''
  };
  const answerHistory = [...(existing.answerHistory || [])];
  if (existing.answer && incoming.answer && JSON.stringify(existing.answer) !== JSON.stringify(incoming.answer)) {
    answerHistory.push({ answer: existing.answer, source: existing.source || {}, changedAt: stamp, reason: 'Gabarito anterior à substituição' });
  }
  return {
    ...incoming,
    id: existing.id,
    createdAt: existing.createdAt || incoming.createdAt || stamp,
    updatedAt: stamp,
    favorite: Boolean(existing.favorite || incoming.favorite),
    answerHistory,
    versionHistory: [...versionHistory, archivedVersion].slice(-5)
  };
}

async function commitImport() {
  const draft = state.importDraft; if (!draft) return;
  draft.mode = $('#importMode')?.value || draft.mode;
  const issues = draft.questions.map(q=>validateDraftQuestion(q,draft)).filter(items=>items.length);
  if (issues.length) return toast('Ainda existem questões incompletas. Complete ou exclua os itens sinalizados.');
  if (draft.duplicates.some(item=>item.resolution==='unresolved')) return toast('Escolha como tratar todas as questões que já existem no banco.');
  const currentById = new Map(state.data.questions.map(q=>[q.id,q]));
  const aliases = [];
  const questionsToWrite = [];
  const newQuestionIds = [];
  const incomingToFinalId = new Map();
  let addedCount = 0;
  let enrichedCount = 0;
  let replacedCount = 0;
  let keptCount = 0;
  for (const incoming of draft.questions) {
    const duplicate = draft.duplicates.find(item=>item.incomingId===incoming.id);
    if (!duplicate) {
      questionsToWrite.push(incoming); newQuestionIds.push(incoming.id); incomingToFinalId.set(incoming.id, incoming.id); addedCount++;
      continue;
    }
    const existing = currentById.get(duplicate.existingId);
    if (!existing) {
      questionsToWrite.push(incoming); newQuestionIds.push(incoming.id); incomingToFinalId.set(incoming.id, incoming.id); addedCount++;
      continue;
    }
    if (duplicate.resolution === 'keep') {
      if (incoming.id !== existing.id) aliases.push({ alias: incoming.id, questionId: existing.id, updatedAt: nowISO() });
      newQuestionIds.push(existing.id);
      incomingToFinalId.set(incoming.id, existing.id);
      keptCount++;
      continue;
    }
    const updatedQuestion = duplicate.resolution === 'replace'
      ? buildReplacementQuestion(existing, incoming, draft.packageName)
      : mergeQuestion(existing, incoming);
    if (duplicate.resolution === 'replace') replacedCount++;
    else enrichedCount++;
    questionsToWrite.push(updatedQuestion);
    if (incoming.id !== existing.id) aliases.push({ alias: incoming.id, questionId: existing.id, updatedAt: nowISO() });
    newQuestionIds.push(existing.id);
    incomingToFinalId.set(incoming.id, existing.id);
  }
  const packageQuestionIds = [...new Set(newQuestionIds)];
  const importRecord = { id: makeId('import'), packageId: draft.packageId, packageSchemaVersion: String(draft.schemaVersion || ''), packageName: draft.packageName, fileName: draft.fileName, imageFileName: draft.imageFileName, operation: draft.mode === 'solve' ? 'Importar e resolver' : (replacedCount ? 'Importação com substituições' : 'Importação de questões'), importedCount: questionsToWrite.length, addedCount, enrichedCount, replacedCount, keptCount, packageQuestionCount: packageQuestionIds.length, questionIds: packageQuestionIds, status: 'Concluída', createdAt: nowISO(), updatedAt: nowISO() };
  const usedAssetIds = new Set(draft.questions.flatMap(q => (q.images || []).map(image => image.assetId)));
  const usedAssets = draft.assets.filter(asset => usedAssetIds.has(asset.id));
  const usedAssetIdsForBlobs = new Set(usedAssets.map(asset => asset.id));
  const records = { questions: questionsToWrite, assets: usedAssets, assetBlobs: (draft.assetBlobs || []).filter(asset => usedAssetIdsForBlobs.has(asset.id)), textBases: draft.textBasesToWrite || draft.textBases, imports: [importRecord] };
  if (draft.sourceExam) {
    const exam = draft.sourceExam;
    const requestedOrder = Array.isArray(exam.originalOrder) ? exam.originalOrder : (Array.isArray(exam.questionIds) ? exam.questionIds : draft.questions.map(q=>q.id));
    const originalOrder = [...new Set(requestedOrder.map(value => String(value)).map(id => incomingToFinalId.get(id) || (questionById(id) ? id : null)).filter(Boolean))];
    const orderedQuestions = [...new Set([...originalOrder, ...newQuestionIds])];
    const existingExam = state.data.collections.find(item => item.type === 'sourceExam' && item.packageId === draft.packageId);
    records.collections = [{ id: existingExam?.id || makeId('exam'), packageId: draft.packageId, type: 'sourceExam', title: String(exam.title || exam.name || existingExam?.title || 'Prova importada'), description: String(exam.description || exam.source || existingExam?.description || ''), questionIds: orderedQuestions, originalOrder: originalOrder.length ? originalOrder : orderedQuestions, source: exam, createdAt: existingExam?.createdAt || nowISO(), updatedAt: nowISO() }];
  }
  const button = $('#modalFooter button.primary'); if (button) { button.disabled = true; button.textContent = 'Salvando em lotes…'; }
  try {
    const importStarted = { ...importRecord, status: 'Em andamento', importedCount: 0 };
    await writeBatch(state.db, { textBases: records.textBases, imports: [importStarted], ...(records.collections ? { collections: records.collections } : {}) }, aliases);
    const batchSize = 200;
    for (let offset = 0; offset < questionsToWrite.length; offset += batchSize) {
      const batch = questionsToWrite.slice(offset, offset + batchSize);
      await writeBatch(state.db, { questions: batch });
      importStarted.importedCount = Math.min(offset + batch.length, questionsToWrite.length);
      importStarted.status = 'Parcial';
      importStarted.updatedAt = nowISO();
      await writeBatch(state.db, { imports: [importStarted] });
    }
    const assetBatchSize = 100;
    for (let offset = 0; offset < usedAssets.length; offset += assetBatchSize) {
      const assetBatch = usedAssets.slice(offset, offset + assetBatchSize);
      const ids = new Set(assetBatch.map(asset => asset.id));
      await writeBatch(state.db, { assets: assetBatch, assetBlobs: (draft.assetBlobs || []).filter(asset => ids.has(asset.id)) });
    }
    importStarted.importedCount = questionsToWrite.length;
    importStarted.status = 'Concluída';
    importStarted.updatedAt = nowISO();
    await writeBatch(state.db, { imports: [importStarted] });
    const mode = draft.mode; state.importDraft = null; closeModal(); if ((draft.assetBlobs || []).length) clearAssetUrlCache(); await refreshData();
    // Imported and enriched questions join the hidden cleanup queue only after the package is fully committed.
    await scheduleCommandDedupCleanup([...new Set(newQuestionIds)]);
    toast(`Importação concluída: ${addedCount} novas · ${enrichedCount} enriquecidas · ${replacedCount} substituídas · ${keptCount} mantidas.`);
    if (mode === 'solve' && newQuestionIds.length) await createActivityFromIds([...new Set(newQuestionIds)], `Atividade de importação · ${draft.packageName}`);
    else pageNavigate('bank');
  } catch (error) {
    if (button) { button.disabled = false; button.textContent = 'Tentar novamente'; }
    toast(`Importação interrompida após uma gravação parcial: ${error.message}. Reanalise o mesmo pacote; os identificadores e duplicatas permitem continuar sem criar cópias desnecessárias.`, 8000);
    await refreshData();
  }
}

function scheduleCommandDedupIdle(callback) {
  if (typeof window.requestIdleCallback === 'function') {
    return { kind: 'idle', id: window.requestIdleCallback(callback, { timeout: 1800 }) };
  }
  return { kind: 'timeout', id: window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 8 }), 90) };
}

async function initializeCommandDedupQueue() {
  if (commandDedupBulkLoaded || !state.db) return;
  const pendingIds = await getSetting(state.db, 'commandDedupPendingIdsV1', []);
  for (const id of Array.isArray(pendingIds) ? pendingIds : []) if (id != null && String(id)) commandDedupTargetQueue.add(String(id));
  const saved = await getSetting(state.db, 'commandDedupScanV1', null);
  if (saved?.version === COMMAND_DEDUP_SCAN_VERSION && saved.complete === true) {
    commandDedupBulkComplete = true;
    commandDedupBulkLoaded = true;
    return;
  }
  commandDedupBulkCursor = saved?.version === COMMAND_DEDUP_SCAN_VERSION ? String(saved.cursor || '') : '';
  commandDedupBulkQueue = [...(state.data.questions || [])]
    .filter(question => String(question.id || '').localeCompare(commandDedupBulkCursor) > 0)
    .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')))
    .map(question => String(question.id));
  commandDedupBulkLoaded = true;
  if (!commandDedupBulkQueue.length) {
    commandDedupBulkComplete = true;
    await setSetting(state.db, 'commandDedupScanV1', { version: COMMAND_DEDUP_SCAN_VERSION, cursor: commandDedupBulkCursor, complete: true, completedAt: nowISO() });
  }
}

function persistCommandDedupPendingIds({ add = [], remove = [] } = {}) {
  const operation = commandDedupPendingPersist.then(async () => {
    if (!state.db) return;
    const current = await getSetting(state.db, 'commandDedupPendingIdsV1', []);
    const pending = new Set((Array.isArray(current) ? current : []).map(String));
    for (const id of add) if (id != null && String(id)) pending.add(String(id));
    for (const id of remove) pending.delete(String(id));
    await setSetting(state.db, 'commandDedupPendingIdsV1', [...pending].sort((a, b) => a.localeCompare(b)));
  });
  commandDedupPendingPersist = operation.catch(error => {
    console.warn('Não foi possível atualizar a fila local da limpeza silenciosa:', error);
  });
  return commandDedupPendingPersist;
}

function scheduleCommandDedupCleanup(questionIds = null) {
  if (!state.db) return Promise.resolve();
  const addedIds = [];
  if (Array.isArray(questionIds)) {
    for (const id of questionIds) {
      if (id == null || !String(id)) continue;
      const normalizedId = String(id);
      if (!commandDedupTargetQueue.has(normalizedId)) addedIds.push(normalizedId);
      commandDedupTargetQueue.add(normalizedId);
    }
  }
  const persisted = addedIds.length ? persistCommandDedupPendingIds({ add: addedIds }) : Promise.resolve();
  if (!commandDedupTaskHandle && !commandDedupTaskRunning) {
    commandDedupTaskHandle = scheduleCommandDedupIdle(() => {
      commandDedupTaskHandle = null;
      void runCommandDedupCleanupBatch();
    });
  }
  return persisted;
}

function archiveQuestionBeforeCommandCleanup(question, cleaned, removedCharacters) {
  const stamp = nowISO();
  const { versionHistory = [], ...snapshot } = question;
  const archived = {
    ...snapshot,
    archivedAt: stamp,
    archiveReason: `Antes da remoção automática de comando duplicado (${removedCharacters} caracteres)`
  };
  return {
    ...cleaned,
    updatedAt: stamp,
    versionHistory: [...(Array.isArray(versionHistory) ? versionHistory : []), archived].slice(-5)
  };
}

async function runCommandDedupCleanupBatch() {
  if (!state.db || commandDedupTaskRunning) return;
  commandDedupTaskRunning = true;
  let shouldContinue = false;
  let retryDelay = 160;
  let targetIds = [];
  let bulkIds = [];
  try {
    await initializeCommandDedupQueue();
    targetIds = [...commandDedupTargetQueue].slice(0, Math.ceil(COMMAND_DEDUP_BATCH_SIZE / 2));
    targetIds.forEach(id => commandDedupTargetQueue.delete(id));
    bulkIds = commandDedupBulkQueue.splice(0, Math.max(0, COMMAND_DEDUP_BATCH_SIZE - targetIds.length));
    const batchIds = [...new Set([...targetIds, ...bulkIds])];
    const candidates = [];

    for (const id of batchIds) {
      const question = await getOne(state.db, 'questions', id);
      if (!question) continue;
      const result = deduplicateQuestionCommand(question);
      if (!result.changed) continue;
      const record = archiveQuestionBeforeCommandCleanup(question, result.question, result.removedCharacters);
      candidates.push({ id, expectedUpdatedAt: question.updatedAt || '', record });
    }

    let staleTargetIds = [];
    if (candidates.length) {
      const written = await writeQuestionMaintenanceBatch(state.db, candidates);
      staleTargetIds = (written.stale || []).map(String);
      for (const id of staleTargetIds) commandDedupTargetQueue.add(id);
      if (written.changed?.length) {
        const changedById = new Map(written.changed.map(question => [question.id, question]));
        state.data.questions = (state.data.questions || []).map(question => changedById.get(question.id) || question);
        questionMapSource = null;
        sortedQuestionsSource = null;
      }
    }

    if (bulkIds.length) {
      commandDedupBulkCursor = bulkIds[bulkIds.length - 1];
      const complete = commandDedupBulkQueue.length === 0;
      commandDedupBulkComplete = complete;
      await setSetting(state.db, 'commandDedupScanV1', {
        version: COMMAND_DEDUP_SCAN_VERSION,
        cursor: commandDedupBulkCursor,
        complete,
        ...(complete ? { completedAt: nowISO() } : {})
      });
    }

    const completedTargets = targetIds.filter(id => !staleTargetIds.includes(id));
    if (completedTargets.length) await persistCommandDedupPendingIds({ remove: completedTargets });
    shouldContinue = commandDedupTargetQueue.size > 0 || commandDedupBulkQueue.length > 0;
  } catch (error) {
    // Requeue the batch. The last persisted checkpoint is intentionally left unchanged
    // when any part of the batch fails, so the operation is safe to retry after reload.
    targetIds.forEach(id => commandDedupTargetQueue.add(id));
    if (bulkIds.length) commandDedupBulkQueue = [...bulkIds, ...commandDedupBulkQueue];
    console.warn('Verificação silenciosa de comandos duplicados será retomada depois:', error);
    retryDelay = 5000;
    shouldContinue = true;
  } finally {
    commandDedupTaskRunning = false;
  }
  if (shouldContinue) {
    // Yield between small batches so imports, answering, scrolling and timers stay responsive.
    window.setTimeout(() => scheduleCommandDedupCleanup(), retryDelay);
  }
}

async function pauseRunningActivityForTaskSwitch() {
  if (!state.db) return null;
  const activities = await getAll(state.db, 'activities');
  const running = activities.filter(item => item.status === 'running')
    .sort((a,b) => Date.parse(b.startedAt || b.createdAt) - Date.parse(a.startedAt || a.createdAt))[0];
  if (!running) {
    state.data.activities = activities;
    return null;
  }
  if (state.intervalCorrectionPromise) {
    try { await state.intervalCorrectionPromise; } catch (error) { console.warn('Correção automática pendente ao salvar a atividade:', error); }
  }
  const isLoadedSession = state.currentActivity?.id === running.id;
  const active = isLoadedSession ? state.currentActivity : running;
  clearInterval(state.activityTimer);

  // Flush the complete in-memory answer map before changing the activity status.
  // This protects the last response/highlights/marks even if a task switch happens
  // immediately after the learner's most recent interaction.
  if (isLoadedSession && state.activityAnswers && typeof state.activityAnswers.entries === 'function' && state.activityAnswers.size) {
    const answerSnapshot = [...state.activityAnswers.entries()].map(([questionId, answer]) => ({
      ...answer,
      id: answer?.id || `${running.id}::${questionId}`,
      activityId: running.id,
      questionId: String(questionId),
      updatedAt: answer?.updatedAt || nowISO()
    }));
    await writeBatch(state.db, { answers: answerSnapshot });
    answerSnapshot.forEach(syncAnswerCache);
  }

  const paused = {
    ...active,
    status: 'paused',
    activeSince: null,
    elapsedSecs: activityElapsedSeconds(active),
    pausedAt: nowISO(),
    updatedAt: nowISO()
  };
  await putRecord(state.db, 'activities', paused);
  state.data.activities = activities.map(item => item.id === paused.id ? paused : item);
  if (state.currentActivity?.id === paused.id) {
    unbindActivityNavigationSync();
    state.currentActivity = null;
    state.activityAnswers.clear();
    state.activityStart = null;
  }
  scheduleCommandDedupCleanup();
  toast('Atividade anterior salva. Você poderá continuar de onde parou.');
  return paused;
}

async function createActivityFromIds(ids, title, config = null, source = null) {
  const filteredIds = applyActivitySchemaFilter(ids, config);
  const validIds = orderQuestionIdsWithTextBaseGroups(filteredIds, state.data.questions);
  if (!validIds.length) return toast(activitySchemaFilterEnabled(config) ? 'Não há questões elegíveis do schema 2.0.0/3.0.0 para esta atividade.' : 'Nenhuma questão disponível para criar a atividade.');
  await pauseRunningActivityForTaskSwitch();
  const stamp=nowISO();
  const activity = { id: makeId('activity'), title: String(title||'Atividade').trim().slice(0,100)||'Atividade', questionIds: validIds, status: 'running', createdAt: stamp, startedAt: stamp, activeSince: stamp, elapsedSecs: 0, config: normalizeActivityConfig(config || activityConfigFromBuilder('import')), ...(source?{source}:{}), schemaVersion: 1 };
  await putRecord(state.db, 'activities', activity); state.currentActivity = activity; state.activityAnswers = new Map(); state.activityStart = Date.now(); await refreshData(); pageNavigate('activity');
}

async function createReviewActivity() {
  const ids = state.data.reviews.filter(item=>item.status!=='completed' && Date.parse(item.dueAt)<=Date.now()).map(item=>item.questionId).filter(id=>questionById(id));
  if (!ids.length) return toast('Não há revisões vencidas para resolver.');
  await createActivityFromIds([...new Set(ids)], 'Sessão de revisão');
}

function openActivityRenameModal(id) {
  const activity=state.data.activities.find(item=>item.id===id);
  if(!activity) return toast('Atividade não encontrada.');
  openModal('Renomear atividade',`<form id="activityRenameForm" class="modal-form"><label>Novo título<input id="activityRenameTitle" maxlength="100" required value="${safeAttr(activity.title||'Atividade sem título')}"/></label></form>`,`<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="save-activity-title" data-id="${safeAttr(id)}">Salvar nome</button>`,'IDENTIFICAÇÃO');
  $('#activityRenameTitle')?.focus();
  $('#activityRenameTitle')?.select();
}
async function saveActivityTitle(id) {
  const activity=state.data.activities.find(item=>item.id===id);
  if(!activity) return toast('Atividade não encontrada.');
  const title=String($('#activityRenameTitle')?.value||'').trim().replace(/\s+/g,' ').slice(0,100);
  if(!title) return toast('Informe um título para a atividade.');
  const updated={...activity,title,updatedAt:nowISO()};
  await putRecord(state.db,'activities',updated);
  if(state.currentActivity?.id===id) state.currentActivity=updated;
  await refreshData(false);
  closeModal();
  if(state.currentActivity?.id===id && updated.status==='running') await renderSession();
  else if(state.currentActivity?.id===id && updated.status==='completed') await renderResult(updated);
  else if(state.page==='activity') renderActivityBuilder();
  if(state.page==='performance') renderPerformance();
  toast('Título atualizado e salvo no histórico.');
}

function openNoteEditor(note = null) {
  openModal(note ? 'Editar anotação' : 'Nova anotação', `<form id="noteForm" class="modal-form"><label>Título<input name="title" value="${safeAttr(note?.title || '')}" required placeholder="Nome da anotação"></label><label>Matéria (opcional)<select name="subject"><option value="">Sem matéria específica</option>${Object.values(SUBJECTS).flat().map(subject=>`<option ${note?.subject===subject?'selected':''}>${escapeHTML(subject)}</option>`).join('')}</select></label><label>Tipo de material<select name="category">${['Resumo','Fórmula','Repertório','Dúvida','Outro'].map(category=>`<option ${note?.category===category?'selected':''}>${category}</option>`).join('')}</select></label><label>Conteúdo<textarea name="content" required placeholder="">${escapeHTML(note?.content || '')}</textarea></label></form>`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="save-note" data-id="${safeAttr(note?.id || '')}">Salvar anotação</button>`);
}
async function saveNote(id = '') {
  const form = $('#noteForm'); if (!form) return;
  const fd = new FormData(form); const existing = id ? state.data.notes.find(item=>item.id===id) : null;
  const record = { id: existing?.id || makeId('note'), title: String(fd.get('title')||'').trim(), subject: String(fd.get('subject')||''), category: String(fd.get('category')||'Outro'), content: String(fd.get('content')||'').trim(), createdAt: existing?.createdAt || nowISO(), updatedAt: nowISO() };
  if (!record.title || !record.content) return toast('Preencha o título e o conteúdo da anotação.');
  await putRecord(state.db, 'notes', record); closeModal(); await refreshData(); toast('Anotação salva.');
}
function openCollectionEditor() {
  openModal('Criar coleção', `<form id="collectionForm" class="modal-form"><label>Nome da coleção<input name="title" required placeholder="Ex.: Questões para revisar"></label><label>Descrição (opcional)<textarea name="description" placeholder=""></textarea></label></form>`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="save-collection">Criar coleção</button>`);
}
async function saveCollection() {
  const form = $('#collectionForm'); const fd = new FormData(form);
  const title = String(fd.get('title')||'').trim(); if (!title) return toast('Informe um nome para a coleção.');
  await putRecord(state.db, 'collections', { id: makeId('collection'), title, description: String(fd.get('description')||''), questionIds: [], createdAt: nowISO(), updatedAt: nowISO() });
  closeModal(); await refreshData(); toast('Coleção criada.');
}
function openCollection(id) {
  const collection = state.data.collections.find(item=>item.id===id); if (!collection) return;
  const orderedIds = collection.type === 'sourceExam' && Array.isArray(collection.originalOrder) && collection.originalOrder.length ? collection.originalOrder : (collection.questionIds || []);
  const items = orderedIds.map(questionId=>questionById(questionId)).filter(Boolean);
  const solveAction = collection.type === 'sourceExam' && items.length ? `<button class="button primary" data-action="solve-collection" data-id="${safeAttr(id)}">Resolver prova na ordem original ↗</button>` : '';
  const taskAction = items.length ? `<button class="button secondary" data-action="create-task-from-collection" data-id="${safeAttr(id)}">Criar atividade com esta coleção</button>` : '';
  openModal(collection.title, `${collection.description ? `<p class="lead">${escapeHTML(collection.description)}</p>` : ''}<div class="compact-list">${items.map(q=>`<div class="compact-item"><span><b>${escapeHTML(q.id)} · ${escapeHTML(q.primaryTopic)}</b><small>${escapeHTML(questionSubject(q) || questionArea(q))}</small></span><button class="text-button" data-open-question="${safeAttr(q.id)}">Abrir</button></div>`).join('') || '<div class="empty-inline">Esta coleção ainda não possui questões.</div>'}</div>${solveAction}${taskAction}<button class="button secondary" data-action="add-to-collection" data-id="${safeAttr(id)}">Adicionar questões do banco</button>`, `<button class="button secondary" data-action="close-modal">Fechar</button>`);
}
function openAddToCollection(id) {
  const collection = state.data.collections.find(item=>item.id===id); if (!collection) return;
  openModal('Adicionar questões', `<div class="modal-form"><div class="compact-list">${state.data.questions.map(q=>`<label class="check-row"><input type="checkbox" data-collection-question="${safeAttr(q.id)}" ${(collection.questionIds||[]).includes(q.id)?'checked':''}><span><b>${escapeHTML(q.id)} · ${escapeHTML(q.primaryTopic)}</b><small>${escapeHTML(questionSubject(q) || questionArea(q))}</small></span></label>`).join('') || '<div class="empty-inline">O banco está vazio.</div>'}</div></div>`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="save-collection-questions" data-id="${safeAttr(id)}">Salvar seleção</button>`);
}
async function saveCollectionQuestions(id) {
  const collection = state.data.collections.find(item=>item.id===id); if (!collection) return;
  const ids = $$('[data-collection-question]:checked').map(item=>item.dataset.collectionQuestion);
  const record = { ...collection, questionIds: ids, updatedAt: nowISO() };
  if (collection.type === 'sourceExam') {
    const previousOrder = collection.originalOrder?.length ? collection.originalOrder : (collection.questionIds || []);
    record.originalOrder = [...previousOrder.filter(id => ids.includes(id)), ...ids.filter(id => !previousOrder.includes(id))];
  }
  await putRecord(state.db, 'collections', record); closeModal(); await refreshData(); toast('Coleção atualizada.');
}

function buildBackupRecord(record, table, assetEntries, index) {
  if (table !== 'assetBlobs') return record;
  const path = `assets/${String(index).padStart(6,'0')}-${String(record.id).replace(/[^a-zA-Z0-9_-]/g,'_')}.bin`;
  assetEntries.push({ name: path, data: record.blob });
  const { blob, ...metadata } = record;
  return { ...metadata, blobPath: path };
}
async function buildFullBackup() {
  const records = await getAllStoresSnapshot(state.db, STORES);
  // Maintenance checkpoints are device-local and must never travel with backups.
  records.settings = (records.settings || []).filter(item => item.key !== 'commandDedupScanV1' && item.key !== 'commandDedupPendingIdsV1');
  const assets = [];
  records.assetBlobs = records.assetBlobs.map((record,index)=>buildBackupRecord(record,'assetBlobs',assets,index));
  const databaseId = records.settings.find(item => item.key === 'databaseId')?.value;
  if (!databaseId) throw new Error('Não foi possível identificar o banco de origem deste backup.');
  const createdAt = nowISO();
  const checkpointSeq = records.changes.reduce((max, item) => Math.max(max, Number(item.seq) || 0), 0);
  const backup = { format: 'grafia-questoes-backup', backupVersion: '1.0.0', backupType: 'full', backupId: makeId('backup'), databaseId, createdAt, checkpointSeq, records };
  const entries = [{ name: 'grafia-backup/manifest.json', data: JSON.stringify({ format: backup.format, backupVersion: backup.backupVersion, backupType: backup.backupType, databaseId, backupId: backup.backupId, createdAt, checkpointSeq, files: assets.map(item=>item.name) }, null, 2) }, { name: 'grafia-backup/data.json', data: JSON.stringify(backup) }, ...assets.map(item=>({ name: `grafia-backup/${item.name}`, data: item.data }))];
  const blob = await writeZip(entries);
  return { blob, backup };
}
async function buildIncrementalBackup() {
  const databaseIdBefore = await getSetting(state.db, 'databaseId');
  const savedCheckpoint = await getSetting(state.db, 'backupCheckpoint', null);
  if (savedCheckpoint == null || !Number.isSafeInteger(Number(savedCheckpoint)) || Number(savedCheckpoint) < 0) throw new Error('Faça um backup completo antes do primeiro backup incremental.');
  const checkpointSeq = Number(savedCheckpoint);
  const snapshot = await getChangesSnapshot(state.db, checkpointSeq);
  const changes = snapshot.changes;
  if (!changes.length) throw new Error('Não há alterações desde o último backup.');
  const nextCheckpointSeq = snapshot.checkpointSeq;
  const latest = new Map();
  for (const change of changes) latest.set(`${change.table}:${change.id}`, change);
  const assets = []; const incremental = [];
  let assetIndex = 0;
  for (const change of latest.values()) {
    if (change.table === 'changes' || change.table === '__checkpoint__') continue;
    if (change.table === 'settings' && ['backupCheckpoint','lastBackupType','appVersion','databaseId','deletedPackagesCleanupVersion','legacyActivitiesMigrationVersion','commandDedupScanV1','commandDedupPendingIdsV1'].includes(change.id)) continue;
    if (change.action === 'delete') { incremental.push({ table: change.table, id: change.id, action: 'delete' }); continue; }
    let record = change.record;
    if (change.table === 'assetBlobs') record = await getOne(state.db, 'assetBlobs', change.id);
    if (!record) { incremental.push({ table: change.table, id: change.id, action: 'delete' }); continue; }
    const serialized = buildBackupRecord(record, change.table, assets, assetIndex++);
    incremental.push({ table: change.table, id: change.id, action: 'upsert', record: serialized });
  }
  const databaseId = await getSetting(state.db, 'databaseId');
  if (!databaseId || databaseId !== databaseIdBefore) throw new Error('O banco foi reiniciado durante a preparação do backup. Gere o incremental novamente.');
  const createdAt = nowISO();
  const backup = { format: 'grafia-questoes-backup', backupVersion: '1.0.0', backupType: 'incremental', databaseId, baseCheckpointSeq: checkpointSeq, checkpointSeq: nextCheckpointSeq, createdAt, changes: incremental };
  const entries = [{ name: 'grafia-backup/manifest.json', data: JSON.stringify({ format: backup.format, backupVersion: backup.backupVersion, backupType: backup.backupType, databaseId, baseCheckpointSeq: checkpointSeq, checkpointSeq: nextCheckpointSeq, createdAt }, null, 2) }, { name: 'grafia-backup/data.json', data: JSON.stringify(backup) }, ...assets.map(item=>({ name: `grafia-backup/${item.name}`, data: item.data }))];
  const blob = await writeZip(entries);
  return { blob, backup };
}
async function exportQuestionPackage() {
  const referenced = new Set(state.data.questions.flatMap(q => (q.images || []).map(img=>img.assetId)));
  const assets = state.data.assets.filter(asset => referenced.has(asset.id));
  const missingMetadata = [...referenced].filter(id => !assets.some(asset => asset.id === id));
  if (missingMetadata.length) throw new Error(`Não foi possível exportar: faltam metadados para ${missingMetadata.length} imagem(ns).`);
  const entries = [];
  const fileByAssetId = new Map();
  for (const asset of assets) {
    const stored = await getOne(state.db, 'assetBlobs', asset.id);
    if (!stored?.blob) throw new Error(`Não foi possível exportar o pacote: o arquivo da imagem ${asset.id} está ausente no banco local.`);
    const rawExt = String(asset.fileName || '').split('.').pop().toLowerCase();
    const mimeExt = ({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/svg+xml':'svg','image/gif':'gif'})[asset.mimeType] || '';
    const ext = ['png','jpg','jpeg','webp','svg','gif'].includes(rawExt) ? rawExt : (mimeExt || 'webp');
    const safeAssetId = String(asset.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const path = `imagens/${safeAssetId}.${ext}`;
    fileByAssetId.set(asset.id, path);
    entries.push({ name: path, data: stored.blob });
  }
  const questions = state.data.questions.map(q => {
    const { incomplete, importIssues, createdAt, updatedAt, favorite, contentBlocks, commandBlocks, alternativeContent, ...exportable } = q;
    return {
      ...exportable,
      ...(contentBlocks?.length ? { content: contentBlocks } : {}),
      ...(commandBlocks?.length ? { command: { content: commandBlocks } } : {}),
      ...(alternativeContent && Object.keys(alternativeContent).length ? { alternativeContent } : {}),
      id: q.id,
      area: q.area,
      subject: q.subject,
      primaryTopic: q.primaryTopic,
      images: (q.images || []).map(image => ({
        id: image.assetId,
        file: fileByAssetId.get(image.assetId) || image.fileName || '',
        position: image.position,
        alt: image.alt,
        caption: image.caption,
        sourceUrl: image.sourceUrl || '',
        sourceLabel: image.sourceLabel || '',
        kind: image.kind,
        essential: image.essential
      }))
    };
  });
  const relatedExams = state.data.collections.filter(collection => collection.type === 'sourceExam' && (collection.questionIds || []).some(id => questions.some(q => q.id === id)));
  const pkg = { schemaVersion: '3.0.0', packageId: makeId('package'), packageName: 'Pacote exportado do Grafia Questions', generatedAt: nowISO(), source: { name: 'Grafia Questions', exportedAt: nowISO() }, ...(relatedExams.length === 1 ? { sourceExam: { title: relatedExams[0].title, description: relatedExams[0].description, questionIds: relatedExams[0].questionIds, originalOrder: relatedExams[0].originalOrder } } : {}), questions, textBases: state.data.textBases };
  entries.unshift({ name: 'pacote.json', data: JSON.stringify(pkg,null,2) });
  const packageBlob = await writeZip(entries);
  const stamp = Date.now();
  downloadBlob(packageBlob, `grafia-questions-pacote-${stamp}.zip`);
  toast(`Pacote único preparado: dados e ${assets.length} imagens.`);
}
async function downloadBackup(type) {
  try {
    const { blob, backup } = type === 'full' ? await buildFullBackup() : await buildIncrementalBackup();
    downloadBlob(blob, `grafia-backup-${type}-${Date.now()}.zip`);
    state.pendingBackup = { checkpointSeq: backup.checkpointSeq, type, databaseId: backup.databaseId };
    openModal('Confirme o arquivo de backup', `<div class="empty-inline"><span class="empty-symbol">⇧</span><b>O arquivo foi preparado para download.</b><p>Confirme que o ZIP foi salvo antes de continuar.</p><span class="tag peach">${type === 'full' ? 'Backup completo' : 'Backup incremental'}</span></div>`, `<button class="button secondary" data-action="close-modal">Ainda não salvei</button><button class="button primary" data-action="confirm-backup-checkpoint">Confirmei que salvei</button>`, 'PROTEÇÃO DOS DADOS');
  } catch (error) { toast(error.message || 'Não foi possível criar o backup.', 5000); }
}
async function confirmBackupCheckpoint() {
  const pending = state.pendingBackup;
  if (!pending) return;
  const currentId = await getSetting(state.db, 'databaseId');
  if (currentId !== pending.databaseId) throw new Error('O banco mudou desde a preparação do backup. Gere outro arquivo antes de atualizar o checkpoint.');
  const tx = state.db.transaction('settings', 'readwrite');
  tx.objectStore('settings').put({ key: 'backupCheckpoint', value: pending.checkpointSeq, updatedAt: nowISO() });
  tx.objectStore('settings').put({ key: 'lastBackupType', value: pending.type, updatedAt: nowISO() });
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onabort = () => reject(tx.error); tx.onerror = () => reject(tx.error); });
  state.pendingBackup = null;
  closeModal(); await refreshData();
  toast('Checkpoint atualizado. O próximo backup incremental partirá deste arquivo.');
}
async function parseBackup(file) {
  const files = await readZip(file);
  const dataBlob = files.get('grafia-backup/data.json');
  if (!dataBlob) throw new Error('O arquivo não contém grafia-backup/data.json.');
  const backup = JSON.parse(await dataBlob.text());
  if (backup.format !== 'grafia-questoes-backup' || backup.backupVersion !== '1.0.0') throw new Error('Formato ou versão de backup não reconhecidos.');
  if (typeof backup.databaseId !== 'string' || !backup.databaseId) throw new Error('O backup não identifica o banco de origem.');
  if (backup.backupType === 'full') {
    if (!Number.isSafeInteger(backup.checkpointSeq) || backup.checkpointSeq < 0) throw new Error('O backup completo não contém um checkpoint de integridade válido.');
    if (!backup.records || typeof backup.records !== 'object' || Array.isArray(backup.records)) throw new Error('A estrutura de dados do backup completo está inválida.');
    if (!Array.isArray(backup.records.topics)) backup.records.topics = [];
    for (const table of STORES) if (!Array.isArray(backup.records[table])) throw new Error(`O backup completo não contém uma lista válida para ${table}.`);
    const blobIds = new Set();
    for (const asset of backup.records.assetBlobs) {
      if (!asset.id || !asset.blobPath || blobIds.has(asset.id)) throw new Error('O backup contém uma referência de imagem inválida ou duplicada.');
      blobIds.add(asset.id);
      const blob = files.get(`grafia-backup/${asset.blobPath}`);
      if (!blob) throw new Error(`Arquivo de imagem do backup ausente: ${asset.blobPath}`);
      asset.blob = blob.slice(0, blob.size, asset.type || 'application/octet-stream');
      delete asset.blobPath;
    }
  } else if (backup.backupType === 'incremental') {
    if (!Number.isSafeInteger(backup.baseCheckpointSeq) || !Number.isSafeInteger(backup.checkpointSeq) || backup.baseCheckpointSeq < 0 || backup.checkpointSeq < backup.baseCheckpointSeq) throw new Error('Os checkpoints do backup incremental são inválidos.');
    if (!Array.isArray(backup.changes) || backup.changes.length > 1000000) throw new Error('A lista de alterações do backup incremental é inválida ou excede o limite.');
    for (const change of backup.changes) {
      if (!change || !STORES.includes(change.table) || change.table === 'changes' || change.id == null || !['upsert','delete'].includes(change.action)) throw new Error('O backup incremental contém uma alteração inválida.');
      if (change.action === 'upsert' && (!change.record || typeof change.record !== 'object')) throw new Error('Uma alteração do backup incremental não contém registro válido.');
      if (change.table === 'assetBlobs' && change.action === 'upsert') {
        if (!change.record.blobPath) throw new Error('Uma imagem do backup incremental não contém referência ao arquivo binário.');
        const blob = files.get(`grafia-backup/${change.record.blobPath}`);
        if (!blob) throw new Error(`Imagem ausente no backup incremental: ${change.record.blobPath}`);
        change.record.blob = blob.slice(0, blob.size, change.record.type || 'application/octet-stream');
        delete change.record.blobPath;
      }
    }
  } else throw new Error('Tipo de backup desconhecido.');
  return backup;
}
function restoreConflictKey(table, id) { return `${table}:${id}`; }
function restoreCompare(record, table) {
  if (!record) return '';
  const copy = { ...record };
  delete copy.updatedAt;
  if (table === 'assetBlobs') {
    delete copy.blob;
    copy.blobSize = record.blob?.size ?? null;
    copy.blobType = record.type || record.blob?.type || null;
    copy.blobUpdatedAt = record.updatedAt || null;
  }
  return JSON.stringify(copy);
}
async function findRestoreConflicts(backup) {
  const results = [];
  for (const table of STORES.filter(name => name !== 'changes')) {
    const incomingItems = backup.records?.[table] || [];
    if (!incomingItems.length) continue;
    const currentItems = await getAll(state.db, table);
    const currentMap = new Map(currentItems.map(item => [item.id ?? item.key ?? item.alias, item]));
    for (const incoming of incomingItems) {
      const id = incoming.id ?? incoming.key ?? incoming.alias;
      const existing = currentMap.get(id);
      if (existing && restoreCompare(existing, table) !== restoreCompare(incoming, table)) {
        results.push({ table, id, existingUpdatedAt: existing.updatedAt || '', incomingUpdatedAt: incoming.updatedAt || '' });
      }
    }
  }
  return results;
}
function renderRestoreConflicts() {
  const container = $('#restoreConflictList');
  if (!container) return;
  const isMerge = $('#restoreMode')?.value === 'merge';
  container.classList.toggle('hidden', !isMerge || !state.restoreConflicts.length);
  if (!isMerge || !state.restoreConflicts.length) { container.innerHTML = ''; return; }
  container.innerHTML = `<h3>Registros com identificadores iguais (${state.restoreConflicts.length})</h3><div class="issue-list">${state.restoreConflicts.slice(0,100).map(conflict => {
    const key = restoreConflictKey(conflict.table, conflict.id);
    const choice = state.restoreChoices[key] || 'newer';
    return `<label class="issue-item"><b>${escapeHTML(conflict.table)} · ${escapeHTML(conflict.id)}</b><select data-restore-conflict="${safeAttr(key)}"><option value="newer" ${choice==='newer'?'selected':''}>Manter o mais recente</option><option value="keep" ${choice==='keep'?'selected':''}>Manter o existente neste dispositivo</option><option value="backup" ${choice==='backup'?'selected':''}>Usar a versão do backup</option></select></label>`;
  }).join('')}</div>${state.restoreConflicts.length>100 ? `` : ''}`;
}

async function beginRestore(file) {
  try {
    const backup = await parseBackup(file);
    if (backup.backupType === 'incremental') {
      const localId = await getSetting(state.db, 'databaseId');
      const savedLocalCheckpoint = await getSetting(state.db, 'backupCheckpoint', null);
      const localCheckpoint = Number(savedLocalCheckpoint);
      if (backup.databaseId !== localId) throw new Error('Este backup incremental pertence a outro banco. Restaure primeiro o backup completo correspondente.');
      if (savedLocalCheckpoint == null || !Number.isSafeInteger(localCheckpoint) || localCheckpoint < 0 || backup.baseCheckpointSeq !== localCheckpoint) throw new Error('Este backup incremental não parte do último checkpoint deste dispositivo. Restaure os incrementais na sequência correta.');
      const localJournal = await getChangesSnapshot(state.db, 0);
      const localChangesAfterCheckpoint = localJournal.changes.filter(change => (Number(change.seq) || 0) > localCheckpoint && !(change.table === 'settings' && ['backupCheckpoint','lastBackupType','appVersion','databaseId','deletedPackagesCleanupVersion','legacyActivitiesMigrationVersion','commandDedupScanV1','commandDedupPendingIdsV1'].includes(change.id)));
      if (localChangesAfterCheckpoint.length) throw new Error('Este dispositivo tem alterações locais depois do último checkpoint. Gere um novo backup completo antes de continuar.');
    }
    state.restoreDraft = backup;
    state.restoreChoices = {};
    const full = backup.backupType === 'full';
    state.restoreConflicts = full ? await findRestoreConflicts(backup) : [];
    const records = full ? backup.records : null;
    const currentCounts = await countAll(state.db);
    const incomingQuestions = full ? (records.questions || []).length : (backup.changes || []).filter(c=>c.table==='questions' && c.action==='upsert').length;
    openModal('Conferir restauração', `<div class="import-summary"><div><strong>${full ? 'Completo' : 'Incremental'}</strong><span>tipo de backup</span></div><div><strong>${incomingQuestions}</strong><span>questões afetadas</span></div><div><strong>${full ? (records.assets||[]).length : backup.changes.filter(c=>c.table==='assets').length}</strong><span>imagens afetadas</span></div></div><p class="fine-print">${formatDate(backup.createdAt, true)} · Banco local: ${currentCounts.questions} questões</p>${full ? `<label class="field-label">Modo de restauração<select id="restoreMode"><option value="merge">Mesclar com o banco atual</option><option value="replace">Substituir o banco atual</option></select></label><div id="restoreConflictList"></div>` : '<div class="issue-item">Backup incremental: requer o backup completo correspondente.</div>'}`, `<button class="button secondary" data-action="close-modal">Cancelar</button><button class="button primary" data-action="confirm-restore">Continuar restauração</button>`, 'BACKUP E RESTAURAÇÃO');
    renderRestoreConflicts();
  } catch (error) { toast(error.message || 'Falha ao ler o backup.', 6000); }
}
async function restoreBackup() {
  const backup = state.restoreDraft; if (!backup) return;
  const mode = $('#restoreMode')?.value || 'merge';
  try {
    if (backup.backupType === 'full' && mode === 'replace') {
      const safety = await buildFullBackup();
      downloadBlob(safety.blob, `grafia-backup-seguranca-antes-da-restauracao-${Date.now()}.zip`);
      if (!(await confirmDialog({ title: 'Substituir banco local?', message: 'O backup de segurança foi solicitado. Confirme que o arquivo ZIP foi salvo antes de substituir os dados deste dispositivo.', confirmLabel: 'Substituir banco', cancelLabel: 'Manter banco atual', danger: true }))) return;
      const records = { ...backup.records };
      records.settings = (records.settings || []).filter(item => item.key !== 'backupCheckpoint' && item.key !== 'databaseId' && item.key !== 'commandDedupScanV1' && item.key !== 'commandDedupPendingIdsV1');
      records.settings.push({ key: 'databaseId', value: backup.databaseId, updatedAt: nowISO() });
      records.settings.push({ key: 'backupCheckpoint', value: backup.checkpointSeq, updatedAt: nowISO() });
      await replaceAllData(state.db, records);
      toast('Banco substituído. O backup de segurança foi baixado.');
    } else if (backup.backupType === 'full') {
      const records = { ...backup.records, settings: (backup.records.settings || []).filter(item => !['databaseId','backupCheckpoint','commandDedupScanV1','commandDedupPendingIdsV1'].includes(item.key)) };
      const report = await mergeAllData(state.db, records, state.restoreChoices);
      await setSetting(state.db, 'lastRestoreReport', report);
      if (backup.databaseId === await getSetting(state.db, 'databaseId') && (await getSetting(state.db, 'backupCheckpoint', null)) == null) await setSetting(state.db, 'backupCheckpoint', backup.checkpointSeq);
      toast(`Mesclagem concluída: ${report.inserted} novos, ${report.updated} atualizados, ${report.kept} mantidos. ${report.conflicts.length} conflitos identificados.`);
    } else {
      const txTables = [...new Set((backup.changes || []).map(change=>change.table).filter(name=>STORES.includes(name) && name !== 'changes'))];
      const tx = state.db.transaction([...new Set([...txTables, 'changes', 'settings'])], 'readwrite');
      const changeStore = tx.objectStore('changes');
      for (const change of backup.changes || []) {
        if (!STORES.includes(change.table) || change.table === 'changes') continue;
        const store = tx.objectStore(change.table);
        if (change.action === 'delete') store.delete(change.id);
        else store.put(change.record);
      }
      // Preserve the source sequence instead of creating a second local journal lineage.
      changeStore.put({ seq: backup.checkpointSeq, table: '__checkpoint__', id: 'incremental-restore', action: 'checkpoint', changedAt: nowISO() });
      tx.objectStore('settings').put({ key: 'backupCheckpoint', value: backup.checkpointSeq, updatedAt: nowISO() });
      await new Promise((resolve,reject)=>{ tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error); tx.onerror=()=>reject(tx.error); });
      toast('Backup incremental aplicado.');
    }
    state.restoreDraft = null; closeModal(); clearAssetUrlCache(); await refreshData();
    // Restored or merged question banks are checked independently of another device's maintenance checkpoint.
    await scheduleCommandDedupCleanup((state.data.questions || []).map(question => question.id));
    pageNavigate('home');
  } catch (error) { toast(`A restauração não foi concluída: ${error.message}`, 6500); }
}

async function downloadTemplate() {
  const template = {
    schemaVersion: '3.0.0', packageId: 'pacote-identificador-unico', packageName: 'Nome do pacote', generatedAt: nowISO(),
    source: { name: '', exam: '', year: null },
    textBases: [],
    questions: []
  };
  downloadBlob(new Blob([JSON.stringify(template,null,2)], {type:'application/json'}), 'modelo-pacote-grafia-questions.json');
}
async function requestPersistentStorage() {
  if (!navigator.storage?.persist) return toast('Este navegador não oferece solicitação de armazenamento persistente.');
  const granted = await navigator.storage.persist();
  await renderSettings();
  toast(granted ? 'O navegador concedeu armazenamento persistente.' : 'O navegador não concedeu armazenamento persistente. Continue fazendo backups.');
}
async function clearDatabase() {
  if (!(await confirmDialog({ title: 'Apagar dados deste dispositivo?', message: 'Todas as questões, imagens, atividades, respostas, revisões, notas e configurações locais serão apagadas. Essa ação não pode ser desfeita. Exporte um backup antes.', confirmLabel: 'Apagar todos os dados', cancelLabel: 'Manter meus dados', danger: true }))) return;
  const tx = state.db.transaction(STORES, 'readwrite');
  for (const store of STORES) tx.objectStore(store).clear();
  await new Promise((resolve,reject)=>{ tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error); tx.onerror=()=>reject(tx.error); });
  await setSetting(state.db, 'databaseId', crypto.randomUUID());
  commandDedupBulkLoaded = false; commandDedupBulkComplete = false; commandDedupBulkCursor = ''; commandDedupBulkQueue = []; commandDedupTargetQueue.clear();
  if (await getSetting(state.db, 'appVersion', '') !== '1.15.0') await setSetting(state.db, 'appVersion', '1.15.0');
  state.currentActivity = null; state.activityAnswers.clear();
  clearAssetUrlCache();
  await refreshData(); pageNavigate('home'); toast('Dados locais removidos.');
}

function showSettings() { pageNavigate('settings'); }
function newActivityFromBuilder() { state.currentActivity = null; state.activityResultReturnPage = null; clearInterval(state.activityTimer); pageNavigate('activity'); renderActivityBuilder(); }
async function pauseCurrentActivity() {
  const activity = state.currentActivity;
  if (!activity || activity.status !== 'running') return;
  clearInterval(state.activityTimer);
  const elapsedSecs = activityElapsedSeconds(activity);
  const paused = { ...activity, status: 'paused', activeSince: null, elapsedSecs, pausedAt: nowISO(), updatedAt: nowISO() };
  await putRecord(state.db, 'activities', paused);
  state.data.activities = state.data.activities.map(item => item.id === paused.id ? paused : item);
  state.currentActivity = null;
  state.activityAnswers.clear();
  state.activityStart = null;
  await refreshData(false);
  scheduleCommandDedupCleanup();
  pageNavigate('activity');
  toast('Atividade salva.');
}
async function resumeSavedActivity(id) {
  await pauseRunningActivityForTaskSwitch();
  const activity = state.data.activities.find(item => item.id === id && item.status === 'paused');
  if (!activity) return toast('Esta atividade salva não está mais disponível.');
  const resumed = { ...activity, title:String(activity.title||'Atividade sem título'), config:normalizeActivityConfig(activity.config||{}), status: 'running', activeSince: nowISO(), resumedAt: nowISO(), updatedAt: nowISO() };
  await putRecord(state.db, 'activities', resumed);
  state.currentActivity = resumed;
  await refreshData(false);
  await loadActivityAnswers(resumed.id);
  pageNavigate('activity');
  startActivityTimer();
}
async function deleteSavedActivity(id) {
  const activity = state.data.activities.find(item => item.id === id && item.status === 'paused');
  if (!activity) return;
  if (!(await confirmDialog({ title: 'Excluir atividade salva?', message: `As respostas e marcações de “${activity.title || 'Atividade'}” serão apagadas. As questões continuarão no Banco.`, confirmLabel: 'Excluir atividade', cancelLabel: 'Manter atividade', danger: true }))) return;
  const relatedAnswers = state.data.answers.filter(item => answerActivityId(item) === String(id)).map(item => item.id);
  if (relatedAnswers.length) await deleteRecords(state.db, 'answers', relatedAnswers);
  await deleteRecord(state.db, 'activities', id);
  await refreshData(false);
  renderActivityBuilder();
  toast('Atividade salva excluída. As questões continuam no banco.');
}
async function discardCurrentActivity() {
  const activity = state.currentActivity;
  if (!activity || activity.status !== 'running') return;
  if (!(await confirmDialog({ title: 'Descartar atividade?', message: 'As respostas, os grifos e as marcações desta sessão serão apagados. A atividade não entrará nas estatísticas nem no histórico de atividades concluídas.', confirmLabel: 'Descartar atividade', cancelLabel: 'Continuar resolvendo', danger: true }))) return;
  clearInterval(state.activityTimer);
  const relatedIds = state.data.answers.filter(item => answerActivityId(item) === String(activity.id)).map(item => item.id);
  if (relatedIds.length) await deleteRecords(state.db, 'answers', relatedIds);
  await putRecord(state.db, 'activities', { ...activity, status: 'discarded', discardedAt: nowISO(), updatedAt: nowISO() });
  state.currentActivity = null;
  state.activityAnswers.clear();
  state.activityStart = null;
  await refreshData();
  pageNavigate('activity');
  toast('Atividade descartada.');
}
function getTextPoint(root, offset) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node; let consumed = 0;
  while ((node = walker.nextNode())) {
    const end = consumed + node.nodeValue.length;
    if (offset <= end) return { node, offset: Math.max(0, offset - consumed) };
    consumed = end;
  }
  return null;
}
function wrapTextRange(root, start, end, color = '#F0C96B') {
  const startPoint = getTextPoint(root, start);
  const endPoint = getTextPoint(root, end);
  if (!startPoint || !endPoint || end <= start) return;
  const range = document.createRange();
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);
  const mark = document.createElement('mark');
  mark.className = 'text-highlight';
  mark.style.setProperty('--highlight-color', color);
  mark.appendChild(range.extractContents());
  range.insertNode(mark);
}
function applyTextMarks(root, marks = [], target = 'statement', color = '#F0C96B') {
  if (!root || !marks?.length) return;
  [...marks].filter(mark => (mark.target || 'statement') === target && Number.isFinite(mark.start) && Number.isFinite(mark.end) && mark.end > mark.start)
    .sort((a,b) => b.start - a.start).forEach(mark => wrapTextRange(root, mark.start, mark.end, color));
}
function toggleHighlightMarks(targetMarks, selected, target) {
  const overlapsExisting = targetMarks.some(mark => selected.start < mark.end && selected.end > mark.start);
  if (overlapsExisting) {
    // A selection that touches an existing mark toggles that selected span off.
    // Split a larger mark when necessary, so selecting the original passage again
    // still removes it even if earlier overlapping marks were merged together.
    const remaining = [];
    for (const mark of targetMarks) {
      if (selected.start >= mark.end || selected.end <= mark.start) {
        remaining.push(mark);
        continue;
      }
      if (mark.start < selected.start) remaining.push({ ...mark, end: selected.start, text: '' });
      if (mark.end > selected.end) remaining.push({ ...mark, start: selected.end, text: '' });
    }
    return remaining;
  }
  // Merge adjacent/overlapping new marks so rendering never creates nested marks.
  const ordered = [...targetMarks, { target, start: selected.start, end: selected.end, text: selected.text }]
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const mark of ordered) {
    const previous = merged[merged.length - 1];
    if (previous && mark.start <= previous.end) {
      previous.end = Math.max(previous.end, mark.end);
      if (mark.text) previous.text = mark.text;
    } else {
      merged.push({ ...mark, target });
    }
  }
  return merged;
}
let pendingTextSelection = null;
let autoTextHighlightTimer = null;
let applyingTextHighlight = false;
function clearPendingTextSelection() {
  if (autoTextHighlightTimer) {
    clearTimeout(autoTextHighlightTimer);
    autoTextHighlightTimer = null;
  }
  pendingTextSelection = null;
}
function captureTextSelection() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount || !state.currentActivity || state.currentActivity.status !== 'running') {
    clearPendingTextSelection();
    return;
  }
  const range = selection.getRangeAt(0);
  const ancestor = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement;
  const root = ancestor?.closest?.('.exam-stem, .base-content');
  if (!root || !root.contains(range.startContainer) || !root.contains(range.endContainer)) {
    clearPendingTextSelection();
    return;
  }
  const rawText = selection.toString();
  const selectedText = rawText.trim();
  if (!selectedText) {
    clearPendingTextSelection();
    return;
  }
  const prefix = range.cloneRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset);
  const throughEnd = range.cloneRange();
  throughEnd.selectNodeContents(root);
  throughEnd.setEnd(range.endContainer, range.endOffset);
  const leadingTrim = rawText.length - rawText.trimStart().length;
  const trailingTrim = rawText.length - rawText.trimEnd().length;
  const start = prefix.toString().length + leadingTrim;
  const end = throughEnd.toString().length - trailingTrim;
  if (end <= start) {
    clearPendingTextSelection();
    return;
  }
  const card = root.closest('[data-question-card]');
  const questionId = card?.dataset.questionCard;
  if (!questionId) {
    clearPendingTextSelection();
    return;
  }
  const target = root.matches('.base-content') ? 'textBase' : 'statement';
  pendingTextSelection = { questionId, target, start, end, text: selectedText };
}
function scheduleAutomaticTextHighlight() {
  if (autoTextHighlightTimer) clearTimeout(autoTextHighlightTimer);
  autoTextHighlightTimer = setTimeout(async () => {
    autoTextHighlightTimer = null;
    captureTextSelection();
    if (!pendingTextSelection || applyingTextHighlight || !state.currentActivity || state.currentActivity.status !== 'running') return;
    applyingTextHighlight = true;
    try {
      await toggleTextHighlight();
    } catch (error) {
      console.error('Falha ao salvar grifo automático:', error);
      toast('Não foi possível salvar o grifo.');
    } finally {
      applyingTextHighlight = false;
    }
  }, 90);
}
async function toggleTextHighlight() {
  const selected = pendingTextSelection;
  if (!selected || !state.currentActivity) return;
  const question = questionById(selected.questionId);
  if (!question) return clearPendingTextSelection();
  const old = state.activityAnswers.get(selected.questionId) || { id: `${state.currentActivity.id}::${selected.questionId}`, activityId: state.currentActivity.id, questionId: selected.questionId, response: '' };
  const marks = [...(old.highlights || [])];
  const target = selected.target || 'statement';
  const targetMarks = marks.filter(mark => (mark.target || 'statement') === target);
  const updatedTargetMarks = toggleHighlightMarks(targetMarks, selected, target);
  const otherMarks = marks.filter(mark => (mark.target || 'statement') !== target);
  const nextMarks = [...otherMarks, ...updatedTargetMarks].sort((a, b) => {
    const targetOrder = String(a.target || 'statement').localeCompare(String(b.target || 'statement'));
    return targetOrder || a.start - b.start;
  });
  const next = { ...old, highlights: nextMarks, updatedAt: nowISO() };
  await putRecord(state.db, 'answers', next);
  syncAnswerCache(next);
  const selector = target === 'textBase' ? `[data-textbase-for="${CSS.escape(selected.questionId)}"]` : `[data-statement-for="${CSS.escape(selected.questionId)}"]`;
  const root = $(selector);
  if (root) {
    unobserveAssetImages(root);
    if (target === 'textBase') {
      const relatedQuestions = (state.currentActivity.questionIds || []).map(questionById)
        .filter(item => item && item.textBaseId === question.textBaseId);
      root.innerHTML = renderTextBaseContent(textBaseById(question.textBaseId), relatedQuestions.length ? relatedQuestions : [question]);
    } else {
      const holder = document.createElement('div');
      holder.innerHTML = renderQuestionComposition(question);
      const replacement = holder.querySelector(`[data-statement-for="${CSS.escape(selected.questionId)}"]`);
      root.innerHTML = replacement?.innerHTML ?? renderQuestionBodyContent(question);
    }
    applyTextMarks(root, nextMarks, target, getQuestionHighlightColor(question));
    hydrateAssetImages(root).catch(error => console.error('Falha ao recarregar imagens do enunciado:', error));
  }
  clearPendingTextSelection();
  window.getSelection()?.removeAllRanges();
}
async function toggleDimmedOption(questionId, option) {
  if (!state.currentActivity || state.currentActivity.status !== 'running') return;
  const old = state.activityAnswers.get(questionId) || answerById(`${state.currentActivity.id}::${questionId}`) || { id: `${state.currentActivity.id}::${questionId}`, activityId: state.currentActivity.id, questionId, response: '' };
  if (answerIsLocked(old, normalizeActivityConfig(state.currentActivity.config || {}))) return;
  const options = new Set(old.dimmedOptions || old.eliminatedOptions || []);
  const canonical = String(option).toUpperCase();
  if (options.has(canonical)) options.delete(canonical); else options.add(canonical);
  const next = { ...old, dimmedOptions: [...options], eliminatedOptions: undefined, updatedAt: nowISO() };
  await putRecord(state.db, 'answers', next);
  syncAnswerCache(next);
  const question = questionById(questionId);
  const container = $(`#options-q-${CSS.escape(questionId)}`);
  if (container && question) {
    container.outerHTML = renderResponseOptions(question, next.response || '', next, state.currentActivity.config);
    const card = document.querySelector(`[data-question-card="${CSS.escape(questionId)}"]`);
    if (card) await hydrateAssetImages(card);
  }
}

// Capture area-filter clicks before any page-level handler can swallow them.
document.addEventListener('click', event => {
  const chip = event.target.closest?.('#activityAreaFilters [data-activity-area]');
  if (!chip) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const area = chip.dataset.activityArea;
  const selected = state.activityFilters.areas || [];
  state.activityFilters.areas = selected.includes(area)
    ? selected.filter(item => item !== area)
    : [...selected, area];
  renderActivityBuilder();
}, true);

// Event delegation keeps the interface small and allows pages to be redrawn safely.
document.addEventListener('click', async event => {
  const packageEnemArea = event.target.closest('[data-package-enem-area]');
  if (packageEnemArea && state.importTaskDraft) {
    const area = packageEnemArea.dataset.packageEnemArea;
    const selected = state.importTaskDraft.enemAreas || [];
    state.importTaskDraft.enemAreas = selected.includes(area) ? selected.filter(item => item !== area) : [...selected, area];
    renderImportTaskBuilder();
    return;
  }
  if (event.target.closest('#toggleActivityTopicPicker')) { state.activityTopicPickerOpen = !state.activityTopicPickerOpen; renderActivityBuilder(); return; }
  const libraryTabButton = event.target.closest('[data-library-tab]');
  if (libraryTabButton) { state.libraryTab = libraryTabButton.dataset.libraryTab; renderLibrary(); return; }
  const saveTopicButton = event.target.closest('[data-save-activity-topic]');
  if (saveTopicButton) { saveCustomActivityTopic(saveTopicButton.dataset.saveActivityTopic).catch(error => { console.error(error); toast('Não foi possível salvar o assunto.'); }); return; }
  const subjectChip = event.target.closest('[data-activity-subject]');
  if (subjectChip) { const value = subjectChip.dataset.activitySubject; state.activityFilters.subjects = state.activityFilters.subjects.includes(value) ? state.activityFilters.subjects.filter(item => item !== value) : [...state.activityFilters.subjects, value]; renderActivityBuilder(); return; }
  const removeTopic = event.target.closest('[data-remove-activity-topic]');
  if (removeTopic) { const value = removeTopic.dataset.removeActivityTopic; state.activityFilters.topics = state.activityFilters.topics.filter(item => normalizeSearch(item) !== normalizeSearch(value)); renderActivityBuilder(); return; }
  if (!event.target.closest('.exam-stem, .base-content')) clearPendingTextSelection();
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) { event.preventDefault(); pageNavigate(pageButton.dataset.page); return; }
  const bankTabButton = event.target.closest('[data-bank-tab]');
  if (bankTabButton) { setBankTab(bankTabButton.dataset.bankTab); if(state.bankTab==='packages') renderPackageHistory(); return; }
  const manualPageButton = event.target.closest('[data-task-manual-page]');
  if (manualPageButton && state.importTaskDraft) { state.importTaskDraft.manualPage=Number(manualPageButton.dataset.taskManualPage)||0; renderImportTaskBuilder(); return; }
  const areaButton = event.target.closest('[data-filter-area]');
  if (areaButton) { pageNavigate('bank'); setBankTab('questions'); $('#filterArea').value = areaButton.dataset.filterArea; renderBank(); return; }
  const openQuestion = event.target.closest('[data-open-question]');
  if (openQuestion) { await openQuestionDetail(openQuestion.dataset.openQuestion); return; }
  const resultBaseLink = event.target.closest('a.base-return[href^="#result-base-"]');
  if (resultBaseLink) {
    event.preventDefault();
    document.querySelector(resultBaseLink.getAttribute('href'))?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    return;
  }
  const baseJump = event.target.closest('[data-jump-textbase]');
  if (baseJump) {
    const targetBase = document.getElementById(`exam-base-${baseJump.dataset.jumpTextbase}`);
    if (targetBase) targetBase.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    return;
  }
  const jump = event.target.closest('[data-jump]');
  if (jump) {
    const ids = state.currentActivity?.questionIds || [];
    const targetIndex = ids.indexOf(jump.dataset.jump);
    if (state.currentActivity?.status === 'running' && state.currentActivity?.config.navigationMode === 'sequential' && targetIndex > 0) {
      const previous = ids.slice(0,targetIndex).find(id=>!answerCount(id));
      if (previous) return toast('Responda às questões anteriores para seguir a navegação sequencial.');
    }
    const targetQuestion = document.getElementById(`exam-q-${CSS.escape(jump.dataset.jump)}`);
    if (targetQuestion) {
      $$('.exam-number.current').forEach(button => button.classList.remove('current'));
      jump.classList.add('current');
      keepNavigationItemVisible(jump);
      targetQuestion.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
      window.setTimeout(scheduleActivityNavigationSync, 360);
    }
    return;
  }
  const reviewFilter = event.target.closest('[data-review-filter]');
  if (reviewFilter) { state.reviewFilter = reviewFilter.dataset.reviewFilter; renderReviews(); return; }
  const bankPageButton = event.target.closest('[data-bank-page]');
  if (bankPageButton) { state.bankPage = Number(bankPageButton.dataset.bankPage) || 1; renderBank(); return; }
  const confidenceButton = event.target.closest('[data-confidence-choice]');
  if (confidenceButton) { await setConfidence(confidenceButton.dataset.confidenceQuestion, confidenceButton.dataset.confidenceChoice); return; }
  const highlightColorButton = event.target.closest('[data-highlight-subject][data-highlight-color]');
  if (highlightColorButton) { await saveHighlightColor(highlightColorButton.dataset.highlightSubject, highlightColorButton.dataset.highlightColor); return; }
  const taskFilterToggle = event.target.closest('[data-task-filter-toggle]');
  if (taskFilterToggle) {
    const key=taskFilterToggle.dataset.taskFilterToggle;
    const value=taskFilterToggle.dataset.taskFilterValue;
    const filters=state.importTaskDraft?.filters;
    if(filters && ['areas','subjects','topics'].includes(key) && value) {
      const current=new Map((filters[key]||[]).map(item=>[normalizeSearch(item),item]));
      const normalized=normalizeSearch(value);
      if(current.has(normalized)) current.delete(normalized); else current.set(normalized,value);
      filters[key]=[...current.values()];
      state.importTaskDraft.manualPage=0;
      renderImportTaskBuilder();
    }
    return;
  }
  const taskFilterBulk = event.target.closest('[data-task-filter-bulk]');
  if (taskFilterBulk) {
    const key=taskFilterBulk.dataset.taskFilterBulk;
    const operation=taskFilterBulk.dataset.taskFilterBulkAction;
    const draft=state.importTaskDraft;
    if(draft && ['areas','subjects','topics'].includes(key)) {
      if(operation==='all') draft.filters[key]=[...new Set(draft.ids.map(id=>questionById(id)).filter(Boolean).flatMap(q=>key==='areas'?[questionArea(q)]:key==='subjects'?[questionSubject(q)]:topicValues(q)).filter(Boolean))];
      else if(operation==='clear') draft.filters[key]=[];
      draft.manualPage=0;
      renderImportTaskBuilder();
    }
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const action = actionButton.dataset.action;
  try {
    if (action === 'open-settings') showSettings();
    else if (action === 'open-import') openImportModal();
    else if (action === 'close-modal') closeModal();
    else if (action === 'resolve-confirmation') resolveConfirmation(actionButton.dataset.confirmed === 'true');
    else if (action === 'analyze-import') await analyzeImport();
    else if (action === 'download-template') await downloadTemplate();
    else if (action === 'edit-import-question') editImportQuestion(actionButton.dataset.id);
    else if (action === 'remove-import-question') {
      state.importDraft.questions = state.importDraft.questions.filter(q=>q.id!==actionButton.dataset.id);
      state.importDraft.duplicates = state.importDraft.duplicates.filter(item=>item.incomingId!==actionButton.dataset.id);
      renderImportPreview();
    }
    else if (action === 'apply-duplicate-bulk') {
      const choice = $('#duplicateBulkChoice')?.value;
      if (!choice) return toast('Escolha uma ação para aplicar às duplicatas.');
      const targets = state.importDraft?.duplicates || [];
      targets.forEach(item => { item.resolution = choice; });
      renderImportPreview();
      toast(`Ação aplicada a ${targets.length} duplicatas.`);
    }
    else if (action === 'replace-less-complete-duplicates') {
      const targets = state.importDraft?.duplicates.filter(item=>item.incomingHasLessInfo) || [];
      targets.forEach(item => { item.resolution = 'replace'; });
      renderImportPreview();
      toast(`${targets.length} duplicatas marcadas para substituição. Revise a lista antes de importar.`);
    }
    else if (action === 'back-import-preview') { closeModal(); openImportModalShellForDraft(); renderImportPreview(); }
    else if (action === 'save-import-question') saveImportQuestion(actionButton.dataset.id);
    else if (action === 'commit-import') await commitImport();
    else if (action === 'create-activity-from-import' || action === 'create-task-from-record') {
      const importedPackage = state.data.imports.find(item => item.id === actionButton.dataset.id);
      if(importedPackage) openImportTaskBuilder(importedPackage.packageId || importedPackage.id);
    }
    else if (action === 'create-task-from-package') openImportTaskBuilder(actionButton.dataset.packageKey);
    else if (action === 'create-combined-package-task') openCombinedPackageTaskBuilder();
    else if (action === 'print-performance') window.print();
    else if (action === 'refresh-performance') { await refreshPerformanceSnapshot(); toast('Análise de desempenho atualizada.'); }
    else if (action === 'edit-activity-title') openActivityRenameModal(actionButton.dataset.id);
    else if (action === 'save-activity-title') await saveActivityTitle(actionButton.dataset.id);
    else if (action === 'toggle-performance-recommendations') {
      const current=state.data.settings?.find(item=>item.key==='performanceRecommendationsEnabled')?.value !== false;
      await setSetting(state.db,'performanceRecommendationsEnabled',!current);
      await refreshData(false);
      renderPerformance();
    }
    else if (action === 'clear-performance-filters') { state.performancePeriod='all'; state.performanceArea=''; state.performanceSubject=''; state.performanceTopic=''; renderPerformance(); }
    else if (action === 'clear-library-filters') { state.librarySearch=''; state.librarySubject=''; state.librarySort='recent'; if ($('#librarySearch')) $('#librarySearch').value=''; if ($('#librarySubjectFilter')) $('#librarySubjectFilter').value=''; if ($('#librarySort')) $('#librarySort').value='recent'; renderLibrary(); }
    else if (action === 'package-details') openPackageDetails(actionButton.dataset.packageKey);
    else if (action === 'delete-import-package-from-record') await deleteImportPackageFromRecord(actionButton.dataset.id);
    else if (action === 'delete-package') await deleteImportPackage(actionButton.dataset.packageKey);
    else if (action === 'save-import-task') await saveImportTask(false);
    else if (action === 'resolve-import-task') await saveImportTask(true);
    else if (action === 'task-select-visible') {
      const draft=state.importTaskDraft;
      (draft?.visibleUnits || []).forEach(unit => unit.questions.forEach(question => draft.selectedIds.add(question.id)));
      renderImportTaskBuilder();
    }
    else if (action === 'task-clear-selection') { state.importTaskDraft?.selectedIds.clear(); renderImportTaskBuilder(); }
    else if (action === 'clear-task-filters') {
      if (state.importTaskDraft) { state.importTaskDraft.filters={areas:[],subjects:[],topics:[]}; state.importTaskDraft.manualPage=0; renderImportTaskBuilder(); }
    }
    else if (action === 'start-pending-task') await startPendingTask(actionButton.dataset.id);
    else if (action === 'view-activity-result') { const activity=state.data.activities.find(item=>item.id===actionButton.dataset.id&&item.status==='completed'); if(activity){state.activityResultReturnPage=state.page==='home'?'home':'performance';state.currentActivity=activity;pageNavigate('activity');await renderResult(activity);} }
    else if (action === 'delete-pending-task') await deletePendingTask(actionButton.dataset.id);
    else if (action === 'create-pending-topic-task') await createPendingTopicTask(actionButton.dataset.subject,actionButton.dataset.topic);
    else if (action === 'clear-package-filters') { $('#packageSearch').value=''; $('#packageStatusFilter').value=''; $('#packageSort').value='recent'; renderPackageHistory(); }
    else if (action === 'open-package-history') { pageNavigate('bank'); setBankTab('packages'); renderPackageHistory(); }
    else if (action === 'favorite') { closeModal(); await toggleFavorite(actionButton.dataset.id); }
    else if (action === 'question-review') { closeModal(); await addReview(actionButton.dataset.id); }
    else if (action === 'edit-question') openEditQuestion(actionButton.dataset.id);
    else if (action === 'edit-question-images') editSavedQuestionImages(actionButton.dataset.id);
    else if (action === 'cancel-question-images') { state.questionImageDraft = null; closeModal(); openQuestionDetail(actionButton.dataset.id); }
    else if (action === 'save-question-images') await saveSavedQuestionImages(actionButton.dataset.id);
    else if (action === 'restore-question-version') await restoreQuestionVersion(actionButton.dataset.id, Number(actionButton.dataset.versionIndex));
    else if (action === 'save-question-edit') await saveQuestionEdit(actionButton.dataset.id);
    else if (action === 'finish-activity') await finishActivity(false);
    else if (action === 'confirm-answer') await confirmQuestionAnswer(actionButton.dataset.id);
    else if (action === 'discard-activity') await discardCurrentActivity();
    else if (action === 'resume-activity') await resumeSavedActivity(actionButton.dataset.id);
    else if (action === 'delete-saved-activity') await deleteSavedActivity(actionButton.dataset.id);
    else if (action === 'exit-activity') await pauseCurrentActivity();
    else if (action === 'mark-review') await toggleReviewMark(actionButton.dataset.id);
    else if (action === 'new-activity') newActivityFromBuilder();
    else if (action === 'review-now') await createActivityFromIds([actionButton.dataset.id], 'Revisão de questão');
    else if (action === 'complete-review') { const review = state.data.reviews.find(r=>r.id===actionButton.dataset.id); if (review) { await putRecord(state.db,'reviews',{...review,status:'completed',completedAt:nowISO(),updatedAt:nowISO()}); await refreshData(); toast('Revisão concluída.'); } }
    else if (action === 'create-task-from-favorites') { const ids=(state.data.questions || []).filter(question=>question.favorite).map(question=>question.id); await createPendingTaskFromIds(ids, 'Questões favoritas', {type:'favorites'}); }
    else if (action === 'new-note') openNoteEditor();
    else if (action === 'edit-note') openNoteEditor(state.data.notes.find(note=>note.id===actionButton.dataset.id));
    else if (action === 'save-note') await saveNote(actionButton.dataset.id);
    else if (action === 'delete-note') { if (await confirmDialog({ title: 'Excluir anotação?', message: 'Esta anotação será removida permanentemente da Biblioteca.', confirmLabel: 'Excluir anotação', cancelLabel: 'Manter anotação', danger: true })) { await deleteRecord(state.db,'notes',actionButton.dataset.id); await refreshData(); } }
    else if (action === 'new-collection') openCollectionEditor();
    else if (action === 'save-collection') await saveCollection();
    else if (action === 'open-collection') openCollection(actionButton.dataset.id);
    else if (action === 'create-task-from-collection') { const collection=state.data.collections.find(item=>item.id===actionButton.dataset.id); if (!collection) return toast('Esta coleção não está mais disponível.'); const ids=collection.questionIds || []; closeModal(); await createPendingTaskFromIds(ids, `Coleção · ${collection.title || 'Estudo'}`, {type:'collection', collectionId:collection.id}); }
    else if (action === 'solve-collection') { const collection = state.data.collections.find(item=>item.id===actionButton.dataset.id); const ids = collection?.originalOrder?.length ? collection.originalOrder : (collection?.questionIds || []); closeModal(); await createActivityFromIds(ids, collection?.title || 'Prova importada'); }
    else if (action === 'add-to-collection') openAddToCollection(actionButton.dataset.id);
    else if (action === 'save-collection-questions') await saveCollectionQuestions(actionButton.dataset.id);
    else if (action === 'export-full') await downloadBackup('full');
    else if (action === 'export-incremental') await downloadBackup('incremental');
    else if (action === 'export-package') await exportQuestionPackage();
    else if (action === 'confirm-backup-checkpoint') await confirmBackupCheckpoint();
    else if (action === 'confirm-restore') await restoreBackup();
    else if (action === 'clear-database') await clearDatabase();
  } catch (error) { if (action === 'finish-activity') state.finishingActivityId = null; console.error(error); toast(error.message || 'A operação não pôde ser concluída.', 5500); }
});

// A second tap on an already selected answer clears it; no separate clear button is needed.
const answerRadioWasChecked = new WeakMap();
function findAnswerRadio(target) {
  const direct = target?.closest?.('input[type="radio"][name^="answer-"]');
  if (direct) return direct;
  return target?.closest?.('label')?.querySelector?.('input[type="radio"][name^="answer-"]') || null;
}
document.addEventListener('pointerdown', event => {
  const radio = findAnswerRadio(event.target);
  if (radio) answerRadioWasChecked.set(radio, radio.checked);
}, true);
document.addEventListener('keydown', event => {
  if (event.key !== ' ' && event.key !== 'Spacebar') return;
  const radio = findAnswerRadio(event.target);
  if (radio) answerRadioWasChecked.set(radio, radio.checked);
}, true);
document.addEventListener('click', event => {
  const radio = event.target.closest?.('input[type="radio"][name^="answer-"]');
  if (!radio) return;
  const wasAlreadyChecked = answerRadioWasChecked.get(radio) === true;
  answerRadioWasChecked.delete(radio);
  if (!wasAlreadyChecked || (state.longPressFiredAt && Date.now() - state.longPressFiredAt < 1500)) return;
  const card = radio.closest('[data-question-card]');
  if (!card || !state.currentActivity || state.currentActivity.status !== 'running') return;
  event.preventDefault();
  const questionId = card.dataset.questionCard;
  // Wait until the browser completes radio-button activation/cancellation.
  setTimeout(() => {
    if (!radio.isConnected) return;
    radio.checked = false;
    saveQuestionResponse(questionId).catch(error => {
      console.error(error);
      toast('Não foi possível limpar a resposta.');
    });
  }, 0);
}, true);

document.addEventListener('change', async event => {
  const target = event.target;
  if (target.matches('[data-add-saved-question-images]')) {
    const draft = state.questionImageDraft;
    const questionId = target.dataset.questionId;
    const question = questionById(questionId);
    const files = [...(target.files || [])];
    const position = $('#savedQuestionImagesForm [data-saved-new-image-position]')?.value || 'statement';
    if (!draft || draft.questionId !== questionId || !question || !files.length) { target.value = ''; return; }
    const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
    const allowedMimes = new Set(Object.values(mimeByExtension));
    for (const file of files) {
      const extension = String(file.name.split('.').pop() || '').toLowerCase();
      const mimeType = file.type || mimeByExtension[extension] || '';
      if (!allowedMimes.has(mimeType)) { toast(`Formato não aceito: ${file.name}. Use PNG, JPEG, WebP, GIF ou SVG.`); continue; }
      if (!file.size || file.size > 20 * 1024 * 1024) { toast(`A imagem ${file.name} está vazia ou ultrapassa 20 MB.`); continue; }
      const assetId = makeId('question-image');
      const stamp = nowISO();
      draft.additions.push({ assetId, fileName: file.name, position, alt: file.name.replace(/\.[^.]+$/, ''), asset: { id: assetId, fileName: file.name, mimeType, size: file.size, updatedAt: stamp }, assetBlob: { id: assetId, blob: file.slice(0, file.size, mimeType), type: mimeType, updatedAt: stamp } });
    }
    target.value = '';
    renderPendingSavedOptionImages();
    return;
  }
  if (target.matches('[data-add-saved-option-images]')) {
    const draft = state.questionImageDraft;
    const questionId = target.dataset.questionId;
    const key = String(target.dataset.addSavedOptionImages || '').toUpperCase();
    const question = questionById(questionId);
    const files = [...(target.files || [])];
    if (!draft || draft.questionId !== questionId || !question || !Object.prototype.hasOwnProperty.call(question.alternatives || {}, key) || !files.length) { target.value = ''; return; }
    const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
    const allowedMimes = new Set(Object.values(mimeByExtension));
    for (const file of files) {
      const extension = String(file.name.split('.').pop() || '').toLowerCase();
      const mimeType = file.type || mimeByExtension[extension] || '';
      if (!allowedMimes.has(mimeType)) { toast(`Formato não aceito: ${file.name}. Use PNG, JPEG, WebP, GIF ou SVG.`); continue; }
      if (!file.size || file.size > 20 * 1024 * 1024) { toast(`A imagem ${file.name} está vazia ou ultrapassa 20 MB.`); continue; }
      const assetId = makeId(`alt-${key.toLowerCase()}`);
      const blob = file.slice(0, file.size, mimeType);
      const stamp = nowISO();
      draft.additions.push({
        assetId, optionKey: key, fileName: file.name,
        asset: { id: assetId, fileName: file.name, mimeType, size: file.size, updatedAt: stamp },
        assetBlob: { id: assetId, blob, type: mimeType, updatedAt: stamp }
      });
    }
    target.value = '';
    renderPendingSavedOptionImages();
    return;
  }
  if (target.matches('[data-add-question-images]')) {
    const draft = state.importDraft;
    const questionId = target.dataset.questionId;
    const q = draft?.questions.find(item => item.id === questionId);
    const form = $('#editImportForm');
    const files = [...(target.files || [])];
    const position = form?.querySelector('[data-new-image-position]')?.value || 'statement';
    if (!q || !files.length) { target.value = ''; return; }
    if (form && !applyImportQuestionForm(q, form)) { target.value = ''; return; }
    const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
    const allowedMimes = new Set(Object.values(mimeByExtension));
    let added = 0;
    for (const file of files) {
      const extension = String(file.name.split('.').pop() || '').toLowerCase();
      const mimeType = file.type || mimeByExtension[extension] || '';
      if (!allowedMimes.has(mimeType)) { toast(`Formato não aceito: ${file.name}. Use PNG, JPEG, WebP, GIF ou SVG.`); continue; }
      if (!file.size || file.size > 20 * 1024 * 1024) { toast(`A imagem ${file.name} está vazia ou ultrapassa 20 MB.`); continue; }
      const assetId = makeId('question-image');
      const blob = file.slice(0, file.size, mimeType);
      const stamp = nowISO();
      draft.assets.push({ id: assetId, fileName: file.name, mimeType, size: file.size, updatedAt: stamp });
      draft.assetBlobs.push({ id: assetId, blob, type: mimeType, updatedAt: stamp });
      q.images = [...(q.images || []), { assetId, fileName: file.name, position, alt: file.name.replace(/\.[^.]+$/, ''), caption: '', kind: 'illustrative', essential: false }];
      added++;
    }
    target.value = '';
    if (added) {
      q.importIssues = validateDraftQuestion(q, draft); q.incomplete = q.importIssues.length > 0;
      editImportQuestion(questionId);
      toast(`${added} imagem(ns) adicionada(s) à questão na posição escolhida.`);
    }
    return;
  }
  if (target.matches('[data-add-option-images]')) {
    const draft = state.importDraft;
    const questionId = target.dataset.questionId;
    const key = String(target.dataset.addOptionImages || '').toUpperCase();
    const q = draft?.questions.find(item => item.id === questionId);
    const form = $('#editImportForm');
    const files = [...(target.files || [])];
    if (!q || q.type !== 'multiple_choice' || !Object.prototype.hasOwnProperty.call(q.alternatives || {}, key) || !files.length) { target.value = ''; return; }
    if (form && !applyImportQuestionForm(q, form)) { target.value = ''; return; }
    const mimeByExtension = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml' };
    const allowedMimes = new Set(Object.values(mimeByExtension));
    let added = 0;
    for (const file of files) {
      const extension = String(file.name.split('.').pop() || '').toLowerCase();
      const mimeType = file.type || mimeByExtension[extension] || '';
      if (!allowedMimes.has(mimeType)) { toast(`Formato não aceito: ${file.name}. Use PNG, JPEG, WebP, GIF ou SVG.`); continue; }
      if (!file.size || file.size > 20 * 1024 * 1024) { toast(`A imagem ${file.name} está vazia ou ultrapassa 20 MB.`); continue; }
      const assetId = makeId(`alt-${key.toLowerCase()}`);
      const blob = file.slice(0, file.size, mimeType);
      const stamp = nowISO();
      draft.assets.push({ id: assetId, fileName: file.name, mimeType, size: file.size, updatedAt: stamp });
      draft.assetBlobs.push({ id: assetId, blob, type: mimeType, updatedAt: stamp });
      q.images = [...(q.images || []), { assetId, fileName: file.name, position: `option:${key}`, alt: `Imagem da alternativa ${key}`, caption: '', kind: 'illustrative', essential: false }];
      added++;
    }
    target.value = '';
    if (added) {
      q.importIssues = validateDraftQuestion(q, draft); q.incomplete = q.importIssues.length > 0;
      editImportQuestion(questionId);
      toast(`${added} imagem(ns) associada(s) à alternativa ${key}.`);
    }
    return;
  }
  if(target.matches('[data-package-select]')) {
    if(target.checked) state.selectedPackageKeys.add(target.dataset.packageSelect); else state.selectedPackageKeys.delete(target.dataset.packageSelect);
    renderPackageHistory(); return;
  }
  if (target.matches('[data-package-task-unit]')) {
    const unit=state.importTaskDraft?.visibleUnits?.[Number(target.dataset.packageTaskUnit)];
    if(unit) for(const question of unit.questions){if(target.checked) state.importTaskDraft.selectedIds.add(question.id);else state.importTaskDraft.selectedIds.delete(question.id);}
    renderImportTaskBuilder(); return;
  }
  if (target.matches('[data-error-reason]')) {
    const record=state.data.answers.find(answer=>answer.id===target.dataset.answerId);
    if(record){const updated={...record,errorReason:target.value||null,updatedAt:nowISO()};await putRecord(state.db,'answers',updated);const index=state.data.answers.findIndex(item=>item.id===updated.id);if(index>=0)state.data.answers[index]=updated;if(state.page==='performance')renderPerformance();}
    return;
  }
  if (target.id === 'packageTaskEnemToggle' && state.importTaskDraft) { state.importTaskDraft.enemMode = target.checked; renderImportTaskBuilder(); return; }
  if (target.id === 'enemCorrectionMode') $('#enemCorrectionIntervalRow')?.classList.toggle('hidden', target.value !== 'interval');
  if (target.id === 'packageTaskEnemCorrectionMode') $('#packageTaskEnemCorrectionIntervalRow')?.classList.toggle('hidden', target.value !== 'interval');
  if (target.id === 'packageTaskSchemaV2Only' && state.importTaskDraft) { state.importTaskDraft.schemaV2Only = target.checked; state.importTaskDraft.selectedIds.clear(); state.importTaskDraft.manualPage = 0; renderImportTaskBuilder(); return; }
  if ((target.id === 'packageTaskEnemExcludeSolved' || target.id === 'packageTaskEnemTimerEnabled') && state.importTaskDraft) { renderImportTaskBuilder(); return; }
  if (target.id==='packageTaskMode' || target.id==='packageTaskDifficulty' || target.id==='packageTaskQuantity' || target.id==='packageTaskStrategy' || target.id==='packageTaskIncludeSolved' || target.id==='packageTimerEnabled') { if(state.importTaskDraft) { state.importTaskDraft.manualPage=0; renderImportTaskBuilder(); } return; }
  if (target.id==='packageStatusFilter' || target.id==='packageSort') { renderPackageHistory(); return; }
  if (target.id==='performancePeriod') { state.performancePeriod=target.value; renderPerformance(); return; }
  if (target.id==='performanceAreaFilter') { state.performanceArea=target.value; renderPerformance(); return; }
  if (target.id==='performanceSubjectFilter') { state.performanceSubject=target.value; renderPerformance(); return; }
  if (target.id==='performanceTopicFilter') { state.performanceTopic=target.value; renderPerformance(); return; }
  if (target.matches('[data-toggle-activity-topic]')) { toggleActivityTopic(target.dataset.toggleActivityTopic, target.checked); return; }
  if (target.id === 'importJsonFile' || target.id === 'importZipFile') return;
  if (target.matches('[data-restore-conflict]')) { state.restoreChoices[target.dataset.restoreConflict] = target.value; return; }
  if (target.id === 'restoreMode') { renderRestoreConflicts(); return; }
  if (target.matches('[data-duplicate-choice]')) {
    const item = state.importDraft?.duplicates.find(d=>d.incomingId===target.dataset.duplicateChoice);
    if (item) { item.resolution = target.value; renderImportPreview(); }
    return;
  }

  if (target.matches('[data-statement-index]')) {
    const card = target.closest('[data-question-card]'); if (card) await saveQuestionResponse(card.dataset.questionCard); return;
  }
  if (target.matches('input[name^="answer-"]')) {
    const card = target.closest('[data-question-card]'); if (card) await saveQuestionResponse(card.dataset.questionCard); return;
  }
  if (target.id === 'importMode' && state.importDraft) { state.importDraft.mode = target.value; return; }
  if (target.id === 'restoreFile' && target.files?.[0]) { await beginRestore(target.files[0]); target.value = ''; return; }
  if (target.id === 'filterArea') { state.bankPage=1; fillSubjectSelect($('#filterSubject'), target.value); renderBank(); }
  if (target.id === 'filterSubject' || target.id === 'filterDifficulty' || target.id === 'filterType' || target.id === 'onlyFavorites') { state.bankPage=1; renderBank(); }
  if (target.id === 'activitySchemaV2Only') { state.activityFilters.schemaV2Only = target.checked; renderActivityBuilder(); return; }
  if (target.id === 'librarySubjectFilter') { state.librarySubject = target.value; renderLibrary(); return; }
  if (target.id === 'librarySort') { state.librarySort = target.value; renderLibrary(); return; }
  if (target.id === 'activityDifficulty' || target.id === 'includeSolved' || target.id === 'enemModeToggle' || target.id === 'enemExcludeSolved' || target.id === 'enemTimerEnabled') renderActivityBuilder();
  if (target.id === 'timerEnabled') renderActivityBuilder();
  if (target.id === 'correctionMode') {
    $('#correctionIntervalRow')?.classList.toggle('hidden', target.value !== 'interval');
  }
  if (target.id === 'packageCorrectionMode') {
    $('#packageCorrectionIntervalRow')?.classList.toggle('hidden', target.value !== 'interval');
  }
});

document.addEventListener('input', event => {
  if (event.target.id === 'librarySearch') { state.librarySearch = event.target.value; clearTimeout(librarySearchTimer); librarySearchTimer = setTimeout(() => { if (state.page === 'library') renderLibrary(); }, 120); }
  if(event.target.id==='packageSearch') { clearTimeout(bankSearchTimer); bankSearchTimer=setTimeout(()=>{if(state.page==='bank')renderPackageHistory();},110); }
  if(event.target.id==='packageTaskTitle' && state.importTaskDraft) return;
  if(['packageTaskQuantity','packageCorrectionInterval','packageTimerMinutes','packageTaskEnemDay1Minutes','packageTaskEnemDay2Minutes'].includes(event.target.id) && state.importTaskDraft) renderImportTaskBuilder();
  if (['enemDay1Minutes','enemDay2Minutes'].includes(event.target.id)) renderEnemBuilder();
  if (event.target.id === 'bankSearch') { state.bankPage=1; clearTimeout(bankSearchTimer); bankSearchTimer = setTimeout(() => { if (state.page === 'bank') renderBank(); }, 110); }
  if (event.target.id === 'activityTopicSearch') { state.activityTopicSearch = event.target.value; renderActivityTopicList(); renderEnemBuilder(); }
});
document.addEventListener('keydown', event => {
  if (event.target.id === 'activityTopicSearch' && event.key === 'Enter') {
    event.preventDefault();
    const query = event.target.value.trim();
    if (!query) return;
    const normalized = normalizeSearch(query);
    const exact = buildActivityTopicCatalog().find(item => item.normalized === normalized);
    if (exact) toggleActivityTopic(exact.label, true);
    else saveCustomActivityTopic(query).catch(error => { console.error(error); toast('Não foi possível salvar o assunto.'); });
  }
});
document.addEventListener('pointerdown', event => {
  const option = event.target.closest?.('[data-hold-option][data-question-option]');
  if (!option || !state.currentActivity || state.currentActivity.status !== 'running') return;
  clearTimeout(state.longPressTimer);
  state.longPressPointerId = event.pointerId;
  const questionId = option.dataset.questionOption;
  const key = option.dataset.holdOption;
  state.longPressTimer = setTimeout(() => {
    state.longPressFiredAt = Date.now();
    toggleDimmedOption(questionId, key).catch(error => { console.error(error); toast('Não foi possível marcar a alternativa.'); });
  }, 1000);
});
document.addEventListener('pointerup', event => {
  if (state.longPressPointerId === event.pointerId) { clearTimeout(state.longPressTimer); state.longPressTimer = null; state.longPressPointerId = null; }
  if (event.target.closest?.('.exam-stem, .base-content')) scheduleAutomaticTextHighlight();
});
document.addEventListener('pointercancel', () => { clearTimeout(state.longPressTimer); state.longPressTimer = null; state.longPressPointerId = null; });
document.addEventListener('pointerleave', event => { if (state.longPressPointerId === event.pointerId) { clearTimeout(state.longPressTimer); state.longPressTimer = null; state.longPressPointerId = null; } });
document.addEventListener('click', event => {
  if (state.longPressFiredAt && Date.now() - state.longPressFiredAt < 1500 && event.target.closest?.('[data-hold-option]')) {
    event.preventDefault(); event.stopImmediatePropagation(); state.longPressFiredAt = 0;
  }
}, true);
document.addEventListener('selectionchange', () => { if (state.currentActivity?.status === 'running') setTimeout(captureTextSelection, 25); });
document.addEventListener('touchend', event => { if (event.target.closest?.('.exam-stem, .base-content')) scheduleAutomaticTextHighlight(); }, { passive: true });
document.addEventListener('keyup', event => { if (event.target.closest?.('.exam-stem, .base-content') && !window.getSelection()?.isCollapsed) scheduleAutomaticTextHighlight(); });

document.addEventListener('click', event => {
  const amount = event.target.closest('#questionAmount button');
  if (amount) {
    $$('#questionAmount button').forEach(button=>button.classList.toggle('selected',button===amount));
    $('#customAmountWrap').classList.toggle('hidden',amount.dataset.value!=='custom');
    return;
  }
  if (event.target.id === 'clearFilters') {
    state.bankPage=1; $('#bankSearch').value=''; $('#filterArea').value=''; fillSubjectSelect($('#filterSubject')); $('#filterSubject').value=''; $('#filterDifficulty').value=''; $('#filterType').value=''; $('#onlyFavorites').checked=false; renderBank();
  }
  if (event.target.closest?.('#createActivity')) {
    if ($('#enemModeToggle')?.checked) {
      createEnemExamTasks({
        excludeSolved: $('#enemExcludeSolved')?.checked !== false,
        timerEnabled: $('#enemTimerEnabled')?.checked !== false,
        day1Minutes: $('#enemDay1Minutes')?.value || 330,
        day2Minutes: $('#enemDay2Minutes')?.value || 300,
        correctionMode: $('#enemCorrectionMode')?.value || 'end',
        correctionInterval: $('#enemCorrectionInterval')?.value || 5,
        commentMode: $('#enemCommentMode')?.value || 'available',
        navigationMode: $('#enemNavigationMode')?.value || 'free',
        questionOrder: $('#enemQuestionOrder')?.value || 'strategic'
      }).catch(error => { console.error('Falha ao montar prova ENEM:', error); toast('Não foi possível montar a prova ENEM.'); });
    } else {
      makeActivity().catch(error => { console.error('Falha ao criar atividade:', error); toast('Não foi possível criar a atividade.'); });
    }
  }
  if (event.target.id === 'analyzeImport') analyzeImport();
  if (event.target.id === 'persistStorage') requestPersistentStorage();
});

async function migrateLegacyActivities() {
  const migrationKey = 'legacyActivitiesMigrationVersion';
  if (await getSetting(state.db, migrationKey, '') === '1.10.4') return 0;
  const activities = await getAll(state.db, 'activities');
  const repairs = [];
  for (const activity of activities) {
    const title = String(activity.title || (activity.status === 'pending' ? 'Tarefa sem título' : 'Atividade sem título')).trim();
    const questionIds = Array.isArray(activity.questionIds) ? activity.questionIds.filter(value => value != null && String(value).trim() !== '').map(String) : [];
    const config = normalizeActivityConfig(activity.config || {});
    const repaired = { ...activity, title, questionIds, config, schemaVersion: activity.schemaVersion || 1 };
    if (JSON.stringify(repaired) !== JSON.stringify(activity)) repairs.push(repaired);
  }
  for (let offset=0; offset<repairs.length; offset+=250) await writeBatch(state.db, { activities: repairs.slice(offset, offset+250) });
  await setSetting(state.db, migrationKey, '1.10.4');
  return repairs.length;
}

async function initialize() {
  try {
    if (!('indexedDB' in window)) throw new Error('Este navegador não oferece IndexedDB, necessário para armazenar seu banco local.');
    state.db = await openDB();
    await migrateLegacyActivities();
    if (await getSetting(state.db, 'appVersion', '') !== '1.15.0') await setSetting(state.db, 'appVersion', '1.15.0');
    await refreshData(false);
    // Load a previously running activity before renderAll(). renderAll() can
    // auto-resume one itself; doing both here used to query the same answers
    // twice and race two independent renders during startup.
    const running = state.data.activities.filter(item=>item.status==='running').sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))[0];
    if (running) {
      state.currentActivity = running;
      await loadActivityAnswers(running.id);
    }
    renderAll();
    scheduleLegacyPackageCleanup();
    // Run the one-time legacy-bank scan in idle chunks; it never blocks an activity.
    scheduleCommandDedupCleanup();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js?v=1.15.0',{updateViaCache:'none'}).then(registration=>registration.update()).catch(error=>console.warn('Service Worker não registrado:',error));
    }
  } catch (error) {
    console.error(error);
    openModal('Não foi possível iniciar o banco local', `<p>${escapeHTML(error.message)}</p>`, '', 'INICIALIZAÇÃO');
  }
}

initialize();
