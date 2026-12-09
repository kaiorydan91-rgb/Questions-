import { getAll } from './db.js?v=1.13.0';
import { readZip, writeZip } from './zip.js?v=1.13.0';

const SUBJECT_AREA = {
  'Português': 'Linguagens', 'Literatura': 'Linguagens', 'Inglês': 'Linguagens', 'Espanhol': 'Linguagens', 'Artes': 'Linguagens', 'Educação Física': 'Linguagens',
  'História': 'Ciências Humanas', 'Geografia': 'Ciências Humanas', 'Filosofia': 'Ciências Humanas', 'Sociologia': 'Ciências Humanas',
  'Biologia': 'Ciências da Natureza', 'Química': 'Ciências da Natureza', 'Física': 'Ciências da Natureza', 'Matemática': 'Exatas'
};
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const str = value => typeof value === 'string' ? value.trim() : (value == null ? '' : String(value).trim());
const makeId = () => `q-${crypto.randomUUID()}`;
const toArray = value => Array.isArray(value) ? value : (value == null || value === '' ? [] : [value]);

const BLOCK_TYPES = new Set(['paragraph','heading','quote','poem','list','formula','chemistry','table','image','divider','code','callout','command','chart','diagram','plot','geometry']);
const MAX_CONTENT_DEPTH = 24;
const MAX_BLOCKS_PER_LEVEL = 500;
const MAX_TOTAL_BLOCKS = 2000;
function normalizeBlock(block, index = 0, depth = 0, budget = null) {
  budget ||= { count: 0 };
  if (++budget.count > MAX_TOTAL_BLOCKS) throw new Error(`Uma questão não pode conter mais de ${MAX_TOTAL_BLOCKS} blocos estruturados.`);
  if (depth > MAX_CONTENT_DEPTH) throw new Error(`O conteúdo ultrapassa o limite de ${MAX_CONTENT_DEPTH} níveis de blocos aninhados.`);
  if (typeof block === 'string') return { id: `block-${index + 1}`, type: 'paragraph', text: block };
  if (!block || typeof block !== 'object' || Array.isArray(block)) throw new Error(`O bloco de conteúdo ${index + 1} precisa ser um objeto ou texto.`);
  const type = str(block.type ?? block.kind ?? block.tipo).toLowerCase().replace(/[- ]/g, '_');
  const normalizedType = ({ text: 'paragraph', text_block: 'paragraph', p: 'paragraph', stanza: 'poem', quotation: 'quote', equation: 'formula', math: 'formula', inline_math: 'formula', reaction: 'chemistry', chemical_formula: 'chemistry', ul: 'list', ol: 'list', bullet_list: 'list', ordered_list: 'list', image: 'image', figure: 'image' })[type] || type || 'paragraph';
  if (type === 'ol' || type === 'ordered_list') block = { ...block, ordered: true };
  if (type === 'ul' || type === 'bullet_list') block = { ...block, ordered: false };
  const result = { ...block, id: str(block.id) || `block-${index + 1}`, type: normalizedType };
  if (result.text == null && result.content != null && typeof result.content === 'string') result.text = result.content;
  if (result.text != null) result.text = String(result.text);
  if (result.stanzas != null) {
    if (!Array.isArray(result.stanzas)) throw new Error(`As estrofes do bloco ${result.id} precisam ser uma lista.`);
    result.stanzas = result.stanzas.map(stanza => Array.isArray(stanza) ? stanza.map(String) : (Array.isArray(stanza?.verses) ? stanza.verses.map(String) : [String(stanza?.text ?? stanza?.content ?? '')]));
  }
  if (result.items != null && !Array.isArray(result.items)) throw new Error(`Os itens do bloco ${result.id} precisam ser uma lista.`);
  if (Array.isArray(result.items)) result.items = result.items.map(item => { const next = typeof item === 'object' && item ? { ...item, text: String(item.text ?? item.content ?? '') } : { text: String(item) }; if (next.children != null) next.children = normalizeBlocks(next.children, depth + 1, budget); return next; });
  if (result.headers != null && (!Array.isArray(result.headers) || result.headers.length > 30)) throw new Error(`Os cabeçalhos da tabela ${result.id} precisam ser uma lista com no máximo 30 colunas.`);
  if (result.headerRows != null && (!Array.isArray(result.headerRows) || result.headerRows.length > 5 || result.headerRows.some(row => !Array.isArray(row) || row.length > 30))) throw new Error(`As linhas de cabeçalho da tabela ${result.id} precisam ter até 5 linhas e 30 colunas.`);
  if (result.rows != null && (!Array.isArray(result.rows) || result.rows.length > 300 || result.rows.some(row => !Array.isArray(row) || row.length > 30))) throw new Error(`As linhas da tabela ${result.id} precisam ter até 300 linhas e 30 colunas.`);
  if (Array.isArray(result.headers)) result.headers = result.headers.map(cell => typeof cell === 'object' && cell ? { ...cell, text: String(cell.text ?? cell.content ?? '') } : { text: String(cell) });
  if (Array.isArray(result.headerRows)) result.headerRows = result.headerRows.map(row => row.map(cell => typeof cell === 'object' && cell ? { ...cell, header: true, text: String(cell.text ?? cell.content ?? '') } : { text: String(cell), header: true }));
  if (Array.isArray(result.rows)) result.rows = result.rows.map(row => row.map(cell => typeof cell === 'object' && cell ? { ...cell, text: String(cell.text ?? cell.content ?? '') } : { text: String(cell) }));
  if (result.children != null) { if (!Array.isArray(result.children)) throw new Error(`Os elementos filhos do bloco ${result.id} precisam ser uma lista.`); result.children = normalizeBlocks(result.children, depth + 1, budget); }
  if (['chart','plot','geometry','diagram','chemistry'].includes(result.type) && result.spec != null && (typeof result.spec !== 'object' || Array.isArray(result.spec))) throw new Error(`A especificação gráfica do bloco ${result.id} precisa ser um objeto.`);
  return result;
}
function normalizeBlocks(value, depth = 0, budget = { count: 0 }) {
  if (depth > MAX_CONTENT_DEPTH) throw new Error(`O conteúdo ultrapassa o limite de ${MAX_CONTENT_DEPTH} níveis de blocos aninhados.`);
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error('O conteúdo estruturado precisa ser uma lista de blocos.');
  if (value.length > MAX_BLOCKS_PER_LEVEL) throw new Error(`Uma seção de conteúdo não pode conter mais de ${MAX_BLOCKS_PER_LEVEL} blocos.`);
  return value.map((block, index) => normalizeBlock(block, index, depth, budget));
}
function blockPlainText(blocks) {
  return (blocks || []).map(block => [block.text, ...(block.stanzas || []).flat(), ...(block.items || []).map(item => item.text), ...(block.children ? [blockPlainText(block.children)] : [])].filter(Boolean).join(' ')).join(' ').trim();
}
function normalizeAlternativeBlocks(raw) {
  const source = raw?.alternatives ?? raw?.options ?? raw?.alternativas;
  const entries = Array.isArray(source) ? source.map((value, index) => [LETTERS[index] || `O${index + 1}`, value]) : Object.entries(source || {});
  return Object.fromEntries(entries.filter(([, value]) => value && typeof value === 'object' && !Array.isArray(value) && Array.isArray(value.content ?? value.blocks)).map(([key, value]) => [String(key).toUpperCase(), normalizeBlocks(value.content ?? value.blocks)]));
}

export function normalizeSearch(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ').trim();
}

const SUBJECT_ALIASES = {
  'lingua portuguesa': 'Português',
  'linguagem portuguesa': 'Português',
  'portugues brasileiro': 'Português',
  'portugues e literatura': 'Português',
  'lingua inglesa': 'Inglês',
  'ingles lingua estrangeira': 'Inglês',
  'lingua espanhola': 'Espanhol',
  'espanhol lingua estrangeira': 'Espanhol',
  'educacao fisica': 'Educação Física',
  'educacao fisica e esportes': 'Educação Física',
  'english': 'Inglês',
  'spanish': 'Espanhol',
  'historia geral': 'História',
  'historia do brasil': 'História',
  'matematica e suas tecnologias': 'Matemática'
};
const AREA_ALIASES = {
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
  'exatas': 'Exatas',
  'matematica': 'Exatas',
  'matematica e suas tecnologias': 'Exatas'
};
function normalizeSubjectName(value) {
  const key = normalizeSearch(value);
  return Object.keys(SUBJECT_AREA).find(name => normalizeSearch(name) === key) || SUBJECT_ALIASES[key] || '';
}
function normalizeAlternativeImagePosition(value) {
  const raw = str(value) || 'statement';
  const match = raw.match(/^(?:options?|alternatives?|alternativas?|alt|opcao|opção)(?:\s*[:_.-]\s*|\s+)([A-Z])(?:\b|$)/i);
  if (match) return `option:${match[1].toUpperCase()}`;
  return /^[A-Z]$/i.test(raw) ? `option:${raw.toUpperCase()}` : raw;
}

const IMAGE_PATH_KEYS = ['file','fileName','filename','file_name','path','arquivo','arquivoImagem','imagemArquivo','imageFile','image_file','imagePath','image_path','imageUrl','image_url','url','src','href','name','filePath','file_path'];
const IMAGE_ID_KEYS = ['id','assetId','asset_id','imageId','image_id','imagemId','imagem_id','imageAssetId','image_asset_id'];
function imageDescriptor(value) {
  if (typeof value === 'string') {
    const fileName = str(value);
    if (!fileName || /^(?:https?:|data:|blob:)/i.test(fileName)) return null;
    // A bare identifier (without a path or extension) may refer to a ZIP file
    // named <assetId>.<ext>. Preserve it as both ID and lookup key.
    const looksLikeFile = /[\\/]/.test(fileName) || /\.(?:png|jpe?g|webp|gif|svg)$/i.test(fileName);
    return looksLikeFile ? { fileName } : { assetId: fileName, fileName };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let fileName = IMAGE_PATH_KEYS.map(key => str(value[key])).find(Boolean) || '';
  if (/^(?:https?:|data:|blob:)/i.test(fileName)) fileName = '';
  const assetId = IMAGE_ID_KEYS.map(key => str(value[key])).find(Boolean) || '';
  if (!fileName && !assetId) return null;
  return { assetId, fileName, alt: str(value.alt ?? value.description ?? value.descricao), caption: str(value.caption ?? value.legenda), kind: str(value.kind ?? value.tipo), essential: value.essential === true || value.essential === 'true' || value.essencial === true };
}
function alternativeEntries(raw) {
  const source = raw?.alternatives ?? raw?.options ?? raw?.alternativas;
  if (Array.isArray(source)) return source.map((value, index) => [LETTERS[index] || `O${index + 1}`, value]);
  return Object.entries(source || {});
}
function normalizeImagePositionFromRef(item) {
  const explicit = str(item.position ?? item.posicao);
  if (explicit) return normalizeAlternativeImagePosition(explicit);
  const option = str(item.option ?? item.alternative ?? item.alternativa ?? item.alternativeKey ?? item.alternative_key ?? item.letter ?? item.letra);
  if (option) {
    const normalized = normalizeAlternativeImagePosition(option);
    if (/^option:[A-Z]$/i.test(normalized)) return `option:${normalized.split(':')[1].toUpperCase()}`;
    const match = option.match(/^([A-Z])$/i);
    if (match) return `option:${match[1].toUpperCase()}`;
  }
  return 'statement';
}
function collectAlternativeImageReferences(raw, questionId, images, alternativeContent) {
  const safeId = String(questionId || 'NOID').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const normalizePath = value => String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').toLocaleLowerCase('en-US');
  const add = (descriptor, letter, index) => {
    const ref = imageDescriptor(descriptor);
    if (!ref) return;
    const assetId = ref.assetId || `ALT-${safeId}-${letter}-${index + 1}`;
    const image = {
      assetId, fileName: ref.fileName || assetId, position: `option:${letter}`,
      alt: ref.alt || `Imagem da alternativa ${letter}`, caption: ref.caption || '',
      sourceUrl: '', sourceLabel: '', kind: ref.kind || 'illustrative', essential: Boolean(ref.essential)
    };
    const prior = images.find(existing => existing.assetId === image.assetId || (image.fileName && existing.fileName && normalizePath(existing.fileName) === normalizePath(image.fileName)));
    if (prior) {
      if (prior.position === 'statement' || !prior.position) prior.position = image.position;
      if (!prior.fileName && image.fileName) prior.fileName = image.fileName;
      if (!prior.alt && image.alt) prior.alt = image.alt;
    } else {
      images.push(image);
    }
  };
  const imageKeys = ['image','images','imagem','imagens','figure','figures','figura','figuras','imageFile','image_file','imagePath','image_path','imageUrl','image_url','arquivoImagem','imagemArquivo','alternativeImage','alternative_image','picture','photo','foto','img','imgUrl','img_url','imgPath','img_path','imgFile','img_file','imageSrc','image_src','figureFile','figure_file','figurePath','figure_path','imagemUrl','imagem_url','src','file','filename','path','arquivo'];
  const visitBlocks = (blocks, letter, getIndex) => {
    for (const block of blocks || []) {
      if (['image','diagram','chart'].includes(String(block.type || '').toLowerCase())) {
        const descriptor = {
          assetId: block.assetId ?? block.asset_id ?? block.imageId ?? block.image_id ?? block.imageAssetId ?? block.image_asset_id,
          file: IMAGE_PATH_KEYS.map(key => str(block[key])).find(Boolean) || str(block.image)
        };
        if (descriptor.assetId || descriptor.file) {
          const ref = imageDescriptor(descriptor);
          if (ref) {
            const index = getIndex();
            const assetId = ref.assetId || `ALT-${safeId}-${letter}-${index + 1}`;
            block.assetId = assetId;
            add({ ...ref, assetId }, letter, index);
          }
        }
      }
      visitBlocks(block.children || [], letter, getIndex);
      for (const item of block.items || []) visitBlocks(item.children || [], letter, getIndex);
    }
  };

  for (const [rawKey, value] of alternativeEntries(raw)) {
    const letter = String(rawKey).toUpperCase();
    if (!/^[A-Z]$/.test(letter)) continue;
    let index = 0;
    const nextIndex = () => index++;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const key of imageKeys) {
        if (value[key] == null) continue;
        for (const descriptor of (Array.isArray(value[key]) ? value[key] : [value[key]])) add(descriptor, letter, nextIndex());
      }
      // Also accept an alternative whose own value is an image descriptor, not
      // only { text, image } or { content: [...] } objects.
      if (['image','diagram','chart','figure'].includes(String(value.type ?? value.kind ?? '').toLowerCase())) {
        const direct = imageDescriptor(value);
        if (direct) add(direct, letter, nextIndex());
      } else if (value.assetId || value.asset_id || value.imageId || value.image_id || value.imageAssetId || value.image_asset_id) {
        const direct = imageDescriptor(value);
        if (direct) add(direct, letter, nextIndex());
      }
    }
    // Inspect the normalized content even when the corresponding alternative
    // is plain text; some schema 2.0 packages keep alternativeContent separate.
    visitBlocks(alternativeContent[letter] || [], letter, nextIndex);
  }

  // Also accept explicit maps/arrays such as alternativeImages: { A: "figuras/a.png" }.
  const maps = [raw.alternativeImages, raw.alternative_images, raw.imagesByAlternative, raw.images_by_alternative, raw.imagensAlternativas, raw.imagens_alternativas];
  for (const map of maps) {
    if (!map || typeof map !== 'object') continue;
    const entries = Array.isArray(map) ? map.map((item, index) => [String(item?.option ?? item?.alternative ?? item?.letra ?? LETTERS[index] ?? ''), item]) : Object.entries(map);
    for (const [key, value] of entries) {
      const match = String(key).trim().match(/^(?:options?|alternatives?|alternativas?|alt)?\s*[:_.-]?\s*([A-Z])$/i);
      if (!match) continue;
      const letter = match[1].toUpperCase();
      for (const descriptor of (Array.isArray(value) ? value : [value])) add(descriptor, letter, images.length);
    }
  }
}
function normalizeAreaName(value) {
  const key = normalizeSearch(value);
  return AREA_ALIASES[key] || SUBJECT_AREA[normalizeSubjectName(value)] || '';
}

function normalizeOptions(raw) {
  if (Array.isArray(raw)) return Object.fromEntries(raw.map((item, index) => [LETTERS[index] || `O${index + 1}`, typeof item === 'string' ? item : str(item?.text ?? item?.statement ?? (Array.isArray(item?.content ?? item?.blocks) ? blockPlainText(normalizeBlocks(item.content ?? item.blocks)) : ''))]));
  if (raw && typeof raw === 'object') return Object.fromEntries(Object.entries(raw).map(([key, value]) => [String(key).toUpperCase(), typeof value === 'string' ? value : str(value?.text ?? value?.statement ?? (Array.isArray(value?.content ?? value?.blocks) ? blockPlainText(normalizeBlocks(value.content ?? value.blocks)) : ''))]));
  return {};
}

function normalizeExplanationMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  return Object.fromEntries(Object.entries(raw).map(([key, value]) => [String(key).toUpperCase(), str(typeof value === 'object' && value ? value.text ?? value.comment ?? value.explanation : value)]).filter(([, value]) => value));
}

function normalizeTextBaseReference(raw) {
  const value = raw?.textBaseId ?? raw?.text_base_id ?? raw?.textoBaseId ?? raw?.texto_base_id
    ?? raw?.sharedTextBaseId ?? raw?.shared_text_base_id ?? raw?.sharedTextId ?? raw?.shared_text_id
    ?? raw?.textBase ?? raw?.sharedTextBase ?? raw?.textoBase ?? '';
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return str(value.id ?? value.textBaseId ?? value.text_base_id ?? value.sharedTextBaseId);
  }
  return str(value);
}

function linkedQuestionIdsFromTextBase(item) {
  const raw = item?.questionIds ?? item?.question_ids ?? item?.linkedQuestionIds
    ?? item?.linked_question_ids ?? item?.questions ?? item?.questoes ?? [];
  return toArray(raw).map(value => {
    if (value && typeof value === 'object') return str(value.id ?? value.questionId ?? value.question_id);
    return str(value);
  }).filter(Boolean);
}

function normalizeQuestion(raw, packageMeta = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Há um item de questão que não é um objeto válido.');
  const id = str(raw.id ?? raw.questionId) || makeId();
  const rawSubject = str(raw.subject) || str(raw.materia);
  const rawArea = str(raw.area) || str(raw.areaConhecimento) || str(raw.area_conhecimento);
  // Older package generators sometimes put the subject name in the area field
  // (or vice versa). Canonicalize both fields before validating the question.
  let subject = normalizeSubjectName(rawSubject) || normalizeSubjectName(rawArea) || rawSubject;
  const area = SUBJECT_AREA[subject] || normalizeAreaName(rawArea) || normalizeAreaName(rawSubject) || '';
  const rawType = str(raw.type ?? raw.questionType ?? raw.tipo).toLowerCase();
  const type = ['true_false', 'verdadeiro_falso', 'vf'].includes(rawType) ? 'true_false'
    : ['assertion_set', 'multiple_assertions', 'afirmacoes', 'assercoes'].includes(rawType) ? 'assertion_set'
      : 'multiple_choice';
  const options = normalizeOptions(raw.alternatives ?? raw.options ?? raw.alternativas);
  const contentBlocks = normalizeBlocks(raw.content ?? raw.contentBlocks ?? raw.blocks ?? raw.body);
  const commandRaw = raw.command ?? raw.comando ?? null;
  const commandPayload = typeof commandRaw === 'string'
    ? [{ type: 'paragraph', text: commandRaw }]
    : (Array.isArray(commandRaw) ? commandRaw
      : (typeof commandRaw?.content === 'string' ? [{ type: commandRaw.type || 'paragraph', text: commandRaw.content }]
        : (commandRaw?.content ?? commandRaw?.blocks ?? (commandRaw?.text ? [{ type: commandRaw.type || 'paragraph', text: commandRaw.text }] : []))));
  const commandBlocks = normalizeBlocks(commandPayload);
  const nestedAlternativeContent = normalizeAlternativeBlocks(raw);
  const explicitAlternativeContent = raw.alternativeContent && typeof raw.alternativeContent === 'object'
    ? Object.fromEntries(Object.entries(raw.alternativeContent).map(([key, blocks]) => [String(key).toUpperCase(), normalizeBlocks(blocks)]))
    : {};
  const alternativeContent = { ...nestedAlternativeContent, ...explicitAlternativeContent };
  const statements = Array.isArray(raw.statements ?? raw.assertions ?? raw.afirmacoes)
    ? (raw.statements ?? raw.assertions ?? raw.afirmacoes).map((item, index) => ({ id: str(item.id) || `S${index + 1}`, text: str(typeof item === 'string' ? item : item.text ?? item.statement), answer: str(item.answer ?? item.gabarito).toUpperCase() })) : [];
  let answer = raw.answer ?? raw.correctAnswer ?? raw.gabarito ?? raw.correct ?? '';
  if (type === 'assertion_set') {
    if (Array.isArray(answer)) answer = answer.map(value => String(value).trim().toUpperCase()[0] || '').join('');
    else if (answer && typeof answer === 'object') answer = statements.map((item, index) => String(answer[item.id] ?? answer[String(index + 1)] ?? answer[index] ?? '').trim().toUpperCase()[0] || '').join('');
    else answer = str(answer).toUpperCase().replace(/[\s,;]+/g, '');
  } else if (answer && typeof answer === 'object' && !Array.isArray(answer)) {
    answer = str(answer.value ?? answer.key ?? answer.answer ?? answer.gabarito).toUpperCase();
  } else answer = str(answer).toUpperCase();
  const imageRefsRaw = raw.images ?? raw.imagens ?? raw.assets ?? [];
  const imageRefs = Array.isArray(imageRefsRaw) ? imageRefsRaw : (imageRefsRaw && typeof imageRefsRaw === 'object'
    ? Object.entries(imageRefsRaw).map(([key, value]) => typeof value === 'string'
      ? { id: key, file: value, ...( /^[A-Z]$/i.test(key) ? { position: `option:${key}` } : {}) }
      : { ...(value || {}), id: value?.id ?? value?.assetId ?? key, ...(value?.position || value?.posicao ? {} : (/^[A-Z]$/i.test(key) ? { position: `option:${key}` } : {})) })
    : []);
  const images = imageRefs.filter(item => item && typeof item === 'object').map((item, index) => ({
    assetId: str(item.id ?? item.assetId ?? item.asset_id ?? item.imageId ?? item.image_id) || `ASSET-${id}-${index + 1}`,
    fileName: str(item.file ?? item.fileName ?? item.filename ?? item.file_name ?? item.path ?? item.arquivo ?? item.src),
    position: normalizeImagePositionFromRef(item),
    alt: str(item.alt ?? item.description ?? item.descricao),
    caption: str(item.caption ?? item.legenda),
    sourceUrl: str(item.sourceUrl ?? item.sourceURL ?? item.url ?? item.href),
    sourceLabel: str(item.sourceLabel ?? item.source_label ?? item.sourceTitle),
    kind: str(item.kind ?? item.tipo) || 'illustrative',
    essential: item.essential === true || item.essential === 'true' || item.essencial === true || str(item.kind ?? item.tipo).toLowerCase() === 'essential'
  }));
  collectAlternativeImageReferences(raw, id, images, alternativeContent);
  const topic = str(raw.primaryTopic ?? raw.topic ?? raw.assuntoPrincipal ?? raw.assunto);
  const difficulty = str(raw.difficulty ?? raw.dificuldade);
  const tri = raw.triParameters ?? raw.tri ?? null;
  const classificationRaw = raw.classificationConfidence ?? raw.classification_confidence;
  const classificationConfidence = classificationRaw === undefined || classificationRaw === null || classificationRaw === '' ? null : Number(classificationRaw);
  return {
    id, area, subject, primaryTopic: topic, sourceQuestionNumber: raw.sourceQuestionNumber ?? raw.originalNumber ?? raw.numeroOriginal ?? null,
    secondaryTopics: toArray(raw.secondaryTopics ?? raw.assuntosSecundarios).map(str).filter(Boolean),
    relatedSubjects: toArray(raw.relatedSubjects ?? raw.interdisciplinarySubjects ?? raw.materiasRelacionadas).map(str).filter(Boolean),
    classificationConfidence: Number.isFinite(classificationConfidence) ? Math.max(0, Math.min(1, classificationConfidence)) : null,
    classificationNote: str(raw.classificationNote ?? raw.classification_note),
    subtopics: toArray(raw.subtopics ?? raw.subassuntos).map(str).filter(Boolean),
    prerequisites: toArray(raw.prerequisites ?? raw.knowledgePrerequisites ?? raw.conhecimentosNecessarios).map(str).filter(Boolean),
    skills: toArray(raw.skills ?? raw.habilidades).map(str).filter(Boolean),
    difficulty: ['Fácil', 'Média', 'Difícil'].includes(difficulty) ? difficulty : (difficulty ? difficulty[0].toUpperCase() + difficulty.slice(1).toLowerCase() : ''),
    type, statement: str(raw.statement ?? raw.stem ?? raw.enunciado ?? raw.question),
    contentBlocks, commandBlocks, alternativeContent, alternatives: options, statements,
    answer,
    explanation: str(raw.explanation ?? raw.resolution ?? raw.resolucao ?? raw.resoluçãoComentada),
    alternativeExplanations: normalizeExplanationMap(raw.alternativeExplanations ?? raw.explanationsByAlternative ?? raw.comentariosAlternativas),
    tables: Array.isArray(raw.tables ?? raw.tabelas) ? (raw.tables ?? raw.tabelas).map(table => ({ title: str(table.title ?? table.titulo), caption: str(table.caption ?? table.legenda), headers: Array.isArray(table.headers ?? table.cabecalho) ? (table.headers ?? table.cabecalho).map(str) : [], rows: Array.isArray(table.rows ?? table.linhas) ? (table.rows ?? table.linhas).map(row => Array.isArray(row) ? row.map(str) : []) : [], position: str(table.position ?? table.posicao) || 'after_statement' })) : [],
    equations: Array.isArray(raw.equations ?? raw.formulas) ? (raw.equations ?? raw.formulas).map(item => ({ label: str(item.label ?? item.rotulo), expression: str(item.expression ?? item.latex ?? item.formula ?? item.expressao), position: str(item.position ?? item.posicao) || 'after_statement' })) : [],
    textBaseId: normalizeTextBaseReference(raw),
    images,
    links: toArray(raw.links ?? raw.references ?? raw.referencias).map(item => typeof item === 'string' ? item : ({ url: str(item?.url ?? item?.href ?? item?.link), label: str(item?.label ?? item?.title ?? item?.name) })).filter(item => typeof item === 'string' ? item : item.url),
    sourceUrl: str(raw.sourceUrl ?? raw.sourceURL ?? raw.sourceLink ?? raw.referenceUrl),
    source: raw.source ?? raw.provenance ?? packageMeta.source ?? {},
    errorCategories: toArray(raw.errorCategories ?? raw.categoriasDeErro).map(str).filter(Boolean),
    triParameters: tri && typeof tri === 'object' ? { a: Number(tri.a), b: Number(tri.b), c: Number(tri.c) } : null,
    favorite: raw.favorite === true,
    createdAt: str(raw.createdAt) || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    incomplete: false
  };
}

function questionSignature(question) {
  const opts = Object.entries(question.alternatives || {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${normalizeSearch(v)}`).join('|');
  const images = (question.images || []).map(image => image.assetId).sort().join('|');
  const statements = (question.statements || []).map(item => normalizeSearch(item.text)).join('|');
  return `${question.type}::${normalizeSearch(question.statement)}::${JSON.stringify(question.contentBlocks || [])}::${opts}::${JSON.stringify(question.alternativeContent || {})}::${statements}::${normalizeSearch(question.textBaseId)}::${images}`;
}

function questionCoreSignature(question) {
  const opts = Object.entries(question.alternatives || {}).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${normalizeSearch(v)}`).join('|');
  const statements = (question.statements || []).map(item => normalizeSearch(item.text)).join('|');
  return `${question.type}::${normalizeSearch(question.statement)}::${JSON.stringify(question.contentBlocks || [])}::${opts}::${JSON.stringify(question.alternativeContent || {})}::${statements}`;
}

function countQuestionInformation(question) {
  const scalarFields = ['area', 'subject', 'primaryTopic', 'difficulty', 'statement', 'answer', 'explanation', 'textBaseId', 'sourceUrl', 'classificationNote'];
  let count = scalarFields.filter(field => {
    const value = question[field];
    return value !== null && value !== undefined && String(value).trim() !== '';
  }).length;
  for (const field of ['secondaryTopics', 'relatedSubjects', 'subtopics', 'prerequisites', 'skills', 'errorCategories', 'statements', 'images', 'tables', 'equations', 'links']) {
    count += Array.isArray(question[field]) ? question[field].length : 0;
  }
  count += (question.contentBlocks || []).length + (question.commandBlocks || []).length + Object.keys(question.alternativeContent || {}).length;
  count += Object.keys(question.alternatives || {}).length;
  count += Object.keys(question.alternativeExplanations || {}).length;
  return count;
}

async function sameBlobContent(left, right) {
  if (!left || !right || left.size !== right.size) return false;
  if (globalThis.crypto?.subtle?.digest) {
    const digest = async blob => new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
    const [a, b] = await Promise.all([digest(left), digest(right)]);
    return a.length === b.length && a.every((value, index) => value === b[index]);
  }
  // Fallback for older secure-context implementations without SubtleCrypto.
  const [a, b] = await Promise.all([left.arrayBuffer(), right.arrayBuffer()]);
  if (a.byteLength !== b.byteLength) return false;
  const aa = new Uint8Array(a); const bb = new Uint8Array(b);
  for (let index = 0; index < aa.length; index++) if (aa[index] !== bb[index]) return false;
  return true;
}

async function detectImageMime(blob) {
  if (!blob || typeof blob.slice !== 'function') return '';
  const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  const starts = (...values) => values.every((value, index) => bytes[index] === value);
  if (starts(0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A)) return 'image/png';
  if (starts(0xFF,0xD8,0xFF)) return 'image/jpeg';
  if (starts(0x47,0x49,0x46,0x38,0x37,0x61) || starts(0x47,0x49,0x46,0x38,0x39,0x61)) return 'image/gif';
  if (starts(0x52,0x49,0x46,0x46) && bytes[8]===0x57 && bytes[9]===0x45 && bytes[10]===0x42 && bytes[11]===0x50) return 'image/webp';
  const text = (await blob.slice(0, 4096).text()).replace(/^\uFEFF/, '').trimStart();
  if (/<svg[\s>]/i.test(text) || (/^<\?xml[\s>]/i.test(text) && /<svg[\s>]/i.test(text))) return 'image/svg+xml';
  return '';
}

function validateQuestion(question, index, textBaseIds, assetMap, invalidAssetIds = new Set()) {
  const issues = [];
  const validAreas = new Set(['Linguagens', 'Ciências Humanas', 'Ciências da Natureza', 'Exatas']);
  if (!question.area) issues.push('Área de conhecimento não identificada.');
  else if (!validAreas.has(question.area)) issues.push(`Área não reconhecida: ${question.area}.`);
  if (!question.subject) issues.push('Matéria não identificada.');
  else if (!SUBJECT_AREA[question.subject]) issues.push(`Matéria não reconhecida: ${question.subject}.`);
  else if (question.area && SUBJECT_AREA[question.subject] !== question.area) issues.push(`A matéria ${question.subject} pertence à área ${SUBJECT_AREA[question.subject]}, não a ${question.area}.`);
  if (!question.primaryTopic) issues.push('Assunto principal não informado.');
  if (!question.statement && !(question.contentBlocks || []).length && !(question.textBaseId && textBaseIds.has(question.textBaseId))) issues.push('Enunciado vazio: informe statement, content com blocos ou um textBaseId válido.');
  const isNumeric = value => (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && Number.isFinite(Number(value));
  const chartValue = datum => datum && typeof datum === 'object'
    ? (Array.isArray(datum) ? datum[1] : (datum.value ?? datum.y))
    : datum;
  const chartCategory = (datum, index) => String(datum && typeof datum === 'object' && !Array.isArray(datum)
    ? (datum.label ?? datum.x ?? index + 1)
    : index + 1);
  const validateAxis = (axis, label, blockId, location) => {
    if (axis == null) return;
    if (typeof axis !== 'object' || Array.isArray(axis)) {
      issues.push(`O eixo ${label} do gráfico ${blockId} em ${location} precisa ser um objeto.`);
      return;
    }
    if (axis.min != null && !isNumeric(axis.min)) issues.push(`O limite mínimo do eixo ${label} do gráfico ${blockId} em ${location} não é numérico.`);
    if (axis.max != null && !isNumeric(axis.max)) issues.push(`O limite máximo do eixo ${label} do gráfico ${blockId} em ${location} não é numérico.`);
    if (axis.min != null && axis.max != null && isNumeric(axis.min) && isNumeric(axis.max) && Number(axis.max) <= Number(axis.min)) {
      issues.push(`A escala ${label} do gráfico ${blockId} em ${location} é inválida.`);
    }
  };
  const validateBlocks = (blocks, location) => {
    for (const block of blocks || []) {
      if (!BLOCK_TYPES.has(block.type)) issues.push(`Tipo de bloco não reconhecido em ${location}: ${block.type} (${block.id}). O conteúdo original foi preservado, mas precisa de revisão.`);
      const isLegacyImage = ['chart','diagram'].includes(block.type) && Boolean(block.assetId || block.imageId);
      if (block.type === 'chart' && !isLegacyImage) {
        const spec = block.spec && typeof block.spec === 'object' ? block.spec : block;
        const series = Array.isArray(spec.series) && spec.series.length ? spec.series : [{ name: spec.seriesName || '', data: spec.data }];
        const chartType = String(spec.chartType || spec.kind || 'bar').toLowerCase();
        const supported = ['bar','column','line','area','scatter','pie','doughnut','donut'];
        const validSeries = Array.isArray(series) && series.length > 0 && series.length <= 12 && series.every(item => item && typeof item === 'object' && Array.isArray(item.data) && item.data.length > 0);
        const totalPoints = Array.isArray(series) ? series.reduce((total, item) => total + (Array.isArray(item?.data) ? item.data.length : 0), 0) : 0;
        if (Array.isArray(series) && series.length > 12) issues.push(`O gráfico ${block.id} em ${location} ultrapassa o limite de 12 séries.`);
        if (totalPoints > 5000) issues.push(`O gráfico ${block.id} em ${location} ultrapassa o limite de 5.000 pontos.`);
        if (!validSeries) issues.push(`O gráfico ${block.id} em ${location} precisa de spec.data ou spec.series[].data com pelo menos um registro em cada série.`);
        if (!supported.includes(chartType)) issues.push(`O gráfico ${block.id} em ${location} usa um tipo não reconhecido: ${chartType}.`);
        if (validSeries) {
          if (chartType === 'scatter') {
            const validScatter = series.every(item => item.data.every(datum => {
              const x = Array.isArray(datum) ? datum[0] : datum?.x;
              const y = Array.isArray(datum) ? datum[1] : (datum?.y ?? datum?.value);
              return isNumeric(x) && isNumeric(y);
            }));
            if (!validScatter) issues.push(`O gráfico de dispersão ${block.id} em ${location} exige valores numéricos x e y em todos os pontos.`);
          } else if (series.some(item => item.data.some(datum => !isNumeric(chartValue(datum))))) {
            issues.push(`O gráfico ${block.id} em ${location} contém valores numéricos inválidos.`);
          }
          if (['bar','column','line','area'].includes(chartType)) {
            const first = series[0].data.map(chartCategory);
            if (series.some(item => item.data.length !== first.length || item.data.some((datum,index) => chartCategory(datum,index) !== first[index]))) {
              issues.push(`As séries do gráfico ${block.id} em ${location} precisam usar a mesma quantidade e ordem de categorias.`);
            }
          }
          if (['pie','doughnut','donut'].includes(chartType)) {
            if (series.length !== 1) issues.push(`O gráfico circular ${block.id} em ${location} deve ter apenas uma série.`);
            const values = series.flatMap(item => item.data.map(chartValue));
            if (values.some(value => isNumeric(value) && Number(value) < 0)) issues.push(`O gráfico circular ${block.id} em ${location} não aceita valores negativos.`);
            if (values.length && values.every(isNumeric) && values.every(value => Number(value) === 0)) issues.push(`O gráfico circular ${block.id} em ${location} precisa ter pelo menos um valor maior que zero.`);
          }
        }
        validateAxis(spec.yAxis, 'vertical', block.id, location);
        if (chartType === 'scatter') validateAxis(spec.xAxis, 'horizontal', block.id, location);
      }
      if (block.type === 'plot') {
        const spec = block.spec && typeof block.spec === 'object' ? block.spec : block;
        const validPoints = points => Array.isArray(points) && points.length > 0 && points.every(point => Array.isArray(point) && point.length >= 2 && point.slice(0,2).every(isNumeric));
        const validCoefficients = values => Array.isArray(values) && values.length > 0 && values.every(isNumeric);
        if (!Array.isArray(spec.series) || !spec.series.length || spec.series.length > 12 || spec.series.some(series => !series || typeof series !== 'object' || !(validPoints(series.points) || validCoefficients(series.coefficients) || (series.function?.type === 'polynomial' && validCoefficients(series.function.coefficients))))) {
          issues.push(`O gráfico cartesiano ${block.id} em ${location} precisa de até 12 séries com pontos ou coeficientes polinomiais válidos.`);
        }
        const plotPoints = Array.isArray(spec.series) ? spec.series.reduce((total, item) => total + (Array.isArray(item?.points) ? item.points.length : 0), 0) : 0;
        const oversizedPolynomial = Array.isArray(spec.series) && spec.series.some(item => (Array.isArray(item?.coefficients) && item.coefficients.length > 12) || (Array.isArray(item?.function?.coefficients) && item.function.coefficients.length > 12));
        if (plotPoints > 5000 || oversizedPolynomial) issues.push(`O gráfico cartesiano ${block.id} em ${location} excede o limite de 5.000 pontos ou 12 coeficientes por função.`);
        validateAxis(spec.xAxis, 'horizontal', block.id, location);
        validateAxis(spec.yAxis, 'vertical', block.id, location);
        if (Array.isArray(spec.series)) for (const series of spec.series.filter(item => item && typeof item === 'object')) {
          const domain = series.function?.domain || series.domain;
          if (Array.isArray(domain) && domain.length >= 2 && (!isNumeric(domain[0]) || !isNumeric(domain[1]) || Number(domain[1]) <= Number(domain[0]))) issues.push(`O domínio da função no gráfico ${block.id} em ${location} é inválido.`);
        }
      }
      if (block.type === 'geometry') {
        const spec = block.spec && typeof block.spec === 'object' ? block.spec : block;
        const shapes = Array.isArray(spec.shapes) ? spec.shapes : [];
        const validArray = values => Array.isArray(values) && values.every(isNumeric);
        const invalidShape = shape => {
          if (!shape || typeof shape !== 'object' || !['circle','ellipse','rect','polygon','line'].includes(shape.type)) return true;
          if (shape.type === 'circle') return !validArray([shape.cx,shape.cy,shape.r]) || Number(shape.r) <= 0;
          if (shape.type === 'ellipse') return !validArray([shape.cx,shape.cy,shape.rx,shape.ry]) || Number(shape.rx) <= 0 || Number(shape.ry) <= 0;
          if (shape.type === 'rect') return !validArray([shape.x,shape.y,shape.width,shape.height]) || Number(shape.width) <= 0 || Number(shape.height) <= 0;
          if (shape.type === 'line') return !validArray(shape.from) || !validArray(shape.to) || shape.from.length < 2 || shape.to.length < 2;
          return !Array.isArray(shape.points) || shape.points.length < 3 || shape.points.some(point => !validArray(point) || point.length < 2);
        };
        const geometryPoints = shapes.reduce((total, shape) => total + (shape?.type === 'polygon' && Array.isArray(shape.points) ? shape.points.length : 0), 0);
        if (!shapes.length || shapes.length > 200 || geometryPoints > 5000 || shapes.some(invalidShape) || shapes.some(shape => shape.type === 'polygon' && shape.points.length > 500)) issues.push(`A figura geométrica ${block.id} em ${location} precisa conter até 200 formas reconhecidas, com no máximo 500 pontos por polígono.`);
      }
      if (block.type === 'diagram' && !isLegacyImage) {
        const spec = block.spec && typeof block.spec === 'object' ? block.spec : block;
        const nodeList = Array.isArray(spec.nodes) ? spec.nodes : [];
        const nodeIds = new Set(nodeList.filter(node => node && typeof node === 'object').map(node => String(node.id)));
        const invalidNodes = nodeList.some(node => !node || typeof node !== 'object' || !String(node.id ?? '').trim() || !isNumeric(node.x) || !isNumeric(node.y) || !['rect','circle'].includes(String(node.shape || 'rect')));
        const invalidEdges = !Array.isArray(spec.edges) || spec.edges.some(edge => !edge || typeof edge !== 'object' || !nodeIds.has(String(edge.from)) || !nodeIds.has(String(edge.to)));
        if (!nodeList.length || nodeList.length > 200 || (Array.isArray(spec.edges) && spec.edges.length > 500) || nodeIds.size !== nodeList.length || invalidNodes || invalidEdges) issues.push(`O diagrama ${block.id} em ${location} precisa conter até 200 nós e 500 conexões válidas.`);
      }
      if (block.type === 'chemistry') {
        const spec = block.spec && typeof block.spec === 'object' ? block.spec : block;
        const hasNativeStructure = Array.isArray(spec.atoms) || Array.isArray(spec.bonds);
        if (hasNativeStructure) {
          const atomList = Array.isArray(spec.atoms) ? spec.atoms : [];
          const bondList = Array.isArray(spec.bonds) ? spec.bonds : [];
          const atomIds = new Set(atomList.filter(atom => atom && typeof atom === 'object').map(atom => String(atom.id)));
          const elements = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '));
          const invalidAtoms = atomList.some(atom => !atom || typeof atom !== 'object' || !String(atom.id ?? '').trim() || !elements.has(String(atom.element ?? '')) || !isNumeric(atom.x) || !isNumeric(atom.y));
          const invalidBonds = bondList.some(bond => !bond || typeof bond !== 'object' || !atomIds.has(String(bond.from)) || !atomIds.has(String(bond.to)) || String(bond.from) === String(bond.to) || ![1,2,3].includes(Number(bond.order ?? 1)));
          if (!atomList.length || atomList.length > 200 || bondList.length > 500 || atomIds.size !== atomList.length || invalidAtoms || invalidBonds) issues.push(`A estrutura química ${block.id} em ${location} precisa conter até 200 átomos e 500 ligações válidas entre átomos existentes.`);
        } else if (!str(block.formula ?? spec.formula ?? block.mathml ?? spec.mathml ?? block.text ?? block.content)) {
          issues.push(`O bloco químico ${block.id} em ${location} precisa informar uma fórmula, MathML ou uma estrutura nativa de átomos e ligações.`);
        }
      }
      if (block.type === 'table' && (!Array.isArray(block.rows) || block.rows.length > 300 || block.rows.some(row => !Array.isArray(row) || row.length > 30) || (Array.isArray(block.headers) && block.headers.length > 30) || (Array.isArray(block.headerRows) && (block.headerRows.length > 5 || block.headerRows.some(row => !Array.isArray(row) || row.length > 30))))) issues.push(`A tabela ${block.id} em ${location} precisa conter até 300 linhas, 5 linhas de cabeçalho e 30 colunas.`);
      if ((block.type === 'image' || (isLegacyImage)) && !(question.images || []).some(image => image.assetId === String(block.assetId ?? block.imageId ?? ''))) issues.push(`O bloco de imagem ${block.id} em ${location} não aponta para uma imagem declarada em images[].`);
      validateBlocks(block.children || [], location);
      for (const item of block.items || []) validateBlocks(item.children || [], location);
    }
  };
  validateBlocks(question.contentBlocks, 'enunciado');
  validateBlocks(question.commandBlocks, 'comando');
  const blockIds = new Set();
  const collectBlockIds = blocks => (blocks || []).forEach((block, index) => {
    blockIds.add((str(block.id) || `block-${index + 1}`).toLowerCase());
    collectBlockIds(block.children || []);
    for (const item of block.items || []) collectBlockIds(item.children || []);
  });
  collectBlockIds(question.contentBlocks);
  collectBlockIds(question.commandBlocks);
  for (const image of question.images || []) {
    const anchor = String(image.position || '').trim().match(/^(?:before|after)_block:(.+)$/i);
    if (anchor && !blockIds.has(anchor[1].toLowerCase())) issues.push(`A imagem ${image.assetId} aponta para o bloco \"${anchor[1]}\", que não existe no enunciado/comando desta questão.`);
  }
  for (const [key, blocks] of Object.entries(question.alternativeContent || {})) {
    if (!Object.prototype.hasOwnProperty.call(question.alternatives || {}, key)) issues.push(`Há conteúdo estruturado associado à alternativa ${key}, mas essa alternativa não existe.`);
    validateBlocks(blocks, `alternativa ${key}`);
  }
  if (!question.answer || (typeof question.answer === 'string' && !question.answer.trim())) issues.push('Gabarito não informado.');
  if (question.type === 'multiple_choice') {
    const keys = Object.keys(question.alternatives);
    if (keys.length < 2) issues.push('A questão precisa de pelo menos duas alternativas.');
    if (typeof question.answer !== 'string') issues.push('O gabarito de múltipla escolha precisa ser uma letra de alternativa.');
    else if (keys.length && !keys.includes(question.answer)) issues.push('O gabarito não corresponde às alternativas.');
  }
  if (question.type === 'assertion_set') {
    if (question.statements.length < 2) issues.push('A questão de múltiplas afirmações precisa conter pelo menos duas afirmações.');
    const expected = Array.isArray(question.answer) ? question.answer.join('') : (typeof question.answer === 'object' && question.answer ? Object.values(question.answer).join('') : String(question.answer || ''));
    if (!/^[VF]+$/i.test(expected) || expected.length !== question.statements.length) issues.push('O gabarito das afirmações precisa informar V/F para cada afirmação.');
  }
  if (question.type === 'true_false' && !['V','F','TRUE','FALSE','VERDADEIRO','FALSO'].includes(String(question.answer).toUpperCase())) issues.push('O gabarito de verdadeiro ou falso precisa ser V ou F.');
  if (question.textBaseId && !textBaseIds.has(question.textBaseId)) issues.push(`Texto-base ${question.textBaseId} não encontrado ou sem conteúdo no pacote/banco.`);
  if (question._textBaseLinkConflict) issues.push('A questão foi vinculada a mais de um texto-base. Revise a relação antes de importar.');
  for (const image of question.images) {
    if (invalidAssetIds.has(image.assetId)) issues.push(`O arquivo vinculado à imagem ${image.assetId} não é uma imagem compatível ou está corrompido.`);
    else if (!image.fileName && !assetMap.has(image.assetId)) issues.push(`A imagem ${image.assetId} não possui arquivo identificado.`);
    else if (!assetMap.has(image.assetId)) issues.push(`Arquivo de imagem ausente: ${image.fileName || image.assetId}.`);
    const optionTarget = String(image.position || '').trim().match(/^option:([A-Z])$/i);
    if (optionTarget) {
      const letter = optionTarget[1].toUpperCase();
      if (question.type !== 'multiple_choice' || !Object.prototype.hasOwnProperty.call(question.alternatives || {}, letter)) {
        issues.push(`A imagem ${image.assetId} está associada à alternativa ${letter}, mas essa alternativa não existe nesta questão.`);
      }
    }
    const alternativeTarget = String(image.position || '').trim().match(/^(?:alternative[_-]explanation|alternative[_-]comment):(.+)$/i);
    if (alternativeTarget) {
      const letter = alternativeTarget[1].trim().toUpperCase();
      if (question.type !== 'multiple_choice' || !Object.prototype.hasOwnProperty.call(question.alternatives || {}, letter)) {
        issues.push(`A imagem ${image.assetId} aponta para a explicação da alternativa ${letter}, mas essa alternativa não existe nesta questão.`);
      }
    }
  }
  question.incomplete = issues.length > 0;
  question.importIssues = issues;
  question._importIndex = index;
  return issues;
}

function findAssetFile(files, ref) {
  if (!files?.size) return null;
  const normalize = value => String(value || '').replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/{2,}/g, '/').trim();
  const requested = normalize(ref.fileName);
  const entries = [...files.entries()];
  const byPath = new Map(entries.map(([path, blob]) => [normalize(path).toLocaleLowerCase('en-US'), { path, blob }]));
  if (requested && byPath.has(requested.toLocaleLowerCase('en-US'))) return byPath.get(requested.toLocaleLowerCase('en-US'));
  const basename = requested.split('/').pop();
  const byBasename = basename ? entries.filter(([path]) => normalize(path).split('/').pop().toLocaleLowerCase('en-US') === basename.toLocaleLowerCase('en-US')) : [];
  if (byBasename.length > 1) throw new Error(`Há mais de um arquivo chamado "${basename}" no ZIP. Use caminhos completos e únicos nas referências das imagens.`);
  if (byBasename.length === 1) return { path: byBasename[0][0], blob: byBasename[0][1] };
  const idPrefix = `${ref.assetId}.`.toLocaleLowerCase('en-US');
  const byAssetId = entries.filter(([path]) => normalize(path).split('/').pop().toLocaleLowerCase('en-US').startsWith(idPrefix));
  if (byAssetId.length > 1) throw new Error(`Há mais de um arquivo associado ao identificador de imagem ${ref.assetId}. Informe o caminho completo no JSON.`);
  if (byAssetId.length === 1) return { path: byAssetId[0][0], blob: byAssetId[0][1] };
  return null;
}

export async function prepareQuestionImport(db, jsonFile, zipFile = null) {
  if (Number(jsonFile?.size || 0) > 100 * 1024 * 1024) throw new Error('O JSON ultrapassa o limite de 100 MB. Divida o pacote em lotes menores.');
  const rawText = await jsonFile.text();
  let pkg;
  try { pkg = JSON.parse(rawText); } catch { throw new Error('O arquivo de questões não contém JSON válido.'); }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw new Error('A estrutura do arquivo precisa ser um objeto JSON.');
  if (!['1.0', '1.0.0', '2.0', '2.0.0', '3.0', '3.0.0'].includes(String(pkg.schemaVersion ?? pkg.schema_version ?? ''))) throw new Error('Versão de pacote não suportada. Use schemaVersion "1.0.0", "2.0.0" ou "3.0.0".');
  if (!str(pkg.packageId ?? pkg.package_id)) throw new Error('O pacote precisa de um packageId estável para permitir identificação e retomada da importação.');
  if (!Array.isArray(pkg.questions)) throw new Error('O pacote precisa conter uma lista "questions".');
  if (pkg.questions.length === 0) throw new Error('O pacote não contém questões. Adicione pelo menos uma questão antes de importar.');
  if (pkg.questions.length > 100000) throw new Error('O pacote excede o limite de 100.000 questões por arquivo. Divida em lotes menores.');
  const packageMeta = { source: pkg.source ?? pkg.provenance ?? pkg.sourceExam ?? pkg.exam ?? {} };
  if (!packageMeta.source || typeof packageMeta.source !== 'object' || !Object.keys(packageMeta.source).length) {
    packageMeta.source = { packageId: str(pkg.packageId ?? pkg.package_id) };
  }
  const supportedTypes = new Set(['multiple_choice','multiple-choice','mcq','multipla_escolha','múltipla escolha','true_false','verdadeiro_falso','vf','assertion_set','multiple_assertions','afirmacoes','assercoes']);
  const unsupported = pkg.questions.find(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
    const type = str(raw.type ?? raw.questionType ?? raw.tipo).toLowerCase();
    return type && !supportedTypes.has(type);
  });
  pkg.questions.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`A questão na posição ${index + 1} não é um objeto válido.`);
    if (!str(raw.id ?? raw.questionId)) throw new Error(`A questão na posição ${index + 1} não possui um ID estável. Cada questão precisa de um identificador único para evitar cópias ou substituições indevidas.`);
    const listFields = [
      ['images', raw.images ?? raw.imagens ?? raw.assets, false],
      ['statements', raw.statements ?? raw.assertions ?? raw.afirmacoes, true],
      ['tables', raw.tables ?? raw.tabelas, false],
      ['equations', raw.equations ?? raw.formulas, false],
      ['content', raw.content ?? raw.contentBlocks ?? raw.blocks ?? raw.body, false]
    ];
    for (const [field, value, allowText] of listFields) {
      if (value == null) continue;
      if (!Array.isArray(value)) throw new Error(`O campo ${field} da questão ${str(raw.id) || index + 1} precisa ser uma lista.`);
      if (value.some(item => allowText ? (item == null || !['string','object'].includes(typeof item) || Array.isArray(item)) : (!item || typeof item !== 'object' || Array.isArray(item)))) {
        throw new Error(`O campo ${field} da questão ${str(raw.id) || index + 1} contém um item inválido.`);
      }
    }
  });
  if (unsupported) {
    const type = str(unsupported.type ?? unsupported.questionType ?? unsupported.tipo);
    throw new Error(`O pacote contém o tipo de questão "${type}" (ID ${str(unsupported.id) || 'sem ID'}), que não é aceito nesta versão. Questões discursivas não são convertidas automaticamente.`);
  }
  const questions = pkg.questions.map(raw => normalizeQuestion(raw, packageMeta));
  const seenIds = new Set();
  for (const q of questions) {
    if (seenIds.has(q.id)) throw new Error(`O identificador ${q.id} aparece mais de uma vez no pacote.`);
    seenIds.add(q.id);
  }
  const textBasesRaw = pkg.textBases ?? pkg.text_bases ?? pkg.textosBase ?? [];
  if (!Array.isArray(textBasesRaw)) throw new Error('A lista textBases precisa ser um array.');
  if (textBasesRaw.some(item => !item || typeof item !== 'object' || Array.isArray(item))) throw new Error('Há um texto-base que não está em um formato de objeto válido.');
  let textBases = textBasesRaw.map(item => ({
    id: str(item.id ?? item.textBaseId ?? item.text_base_id),
    title: str(item.title ?? item.titulo ?? item.label),
    content: str(typeof item.content === 'string' ? item.content : item.text ?? item.conteudo),
    blocks: normalizeBlocks(item.blocks ?? item.contentBlocks ?? (Array.isArray(item.content) ? item.content : null)),
    source: item.source && typeof item.source === 'object' && Object.keys(item.source).length ? item.source : packageMeta.source,
    updatedAt: new Date().toISOString()
  }));
  if (textBases.some(item => !item.id || (!item.content && !item.blocks.length))) throw new Error('Há um texto-base sem identificador ou conteúdo.');
  const initialTextBaseIds = new Set(textBases.map(item => item.id));
  if (initialTextBaseIds.size !== textBases.length) throw new Error('Há identificadores repetidos na lista de textos-base do pacote.');
  // The relationship may be expressed on either side of the schema: questions can
  // point to textBaseId, or a text-base can enumerate questionIds. Normalize both
  // forms into the same question.textBaseId relation before validating anything.
  const questionsById = new Map(questions.map(question => [question.id, question]));
  for (const rawBase of textBasesRaw) {
    const baseId = str(rawBase.id ?? rawBase.textBaseId ?? rawBase.text_base_id);
    if (!baseId) continue;
    for (const questionId of linkedQuestionIdsFromTextBase(rawBase)) {
      const linkedQuestion = questionsById.get(questionId);
      if (!linkedQuestion) continue;
      if (!linkedQuestion.textBaseId) linkedQuestion.textBaseId = baseId;
      else if (linkedQuestion.textBaseId !== baseId) linkedQuestion._textBaseLinkConflict = true;
    }
  }
  const existingTextBases = await getAll(db, 'textBases');
  const existingTextBaseMap = new Map(existingTextBases.map(item => [item.id, item]));
  for (const item of textBases) {
    const existing = existingTextBaseMap.get(item.id);
    if (existing && (normalizeSearch(existing.content) !== normalizeSearch(item.content) || JSON.stringify(existing.blocks || []) !== JSON.stringify(item.blocks || []) || normalizeSearch(existing.title) !== normalizeSearch(item.title))) {
      throw new Error(`O texto-base ${item.id} já existe com conteúdo diferente. Use outro ID ou resolva o conflito antes de importar, para evitar sobrescrever o texto existente.`);
    }
  }
  // Canonicalize identical shared texts from the same exam/source even when the incoming
  // package assigned them different IDs. This prevents the same long prompt from being
  // duplicated into separate groups merely because of inconsistent textBaseId values.
  const sourceIdentity = source => {
    const value = source && typeof source === 'object' ? source : {};
    const institution = value.institution ?? value.instituicao ?? value.organization ?? value.org ?? '';
    const exam = value.exam ?? value.title ?? value.prova ?? value.name ?? '';
    const packageId = value.packageId ?? value.package_id ?? '';
    const year = value.year ?? value.examYear ?? value.ano ?? '';
    return normalizeSearch([institution, exam, year, packageId].join('|'));
  };
  const sharedTextSignature = (item, fallbackSource = null) => {
    const plain = item.content || blockPlainText(item.blocks || []);
    const content = normalizeSearch(plain).replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
    const itemSource = item.source && typeof item.source === 'object' && Object.keys(item.source).length ? item.source : fallbackSource;
    const sourceKey = sourceIdentity(itemSource) || (fallbackSource ? `package:${normalizeSearch(pkg.packageId || pkg.id || 'incoming')}` : '');
    return content && sourceKey ? `${sourceKey}::${content}` : '';
  };
  const textBaseAliases = new Map();
  const canonicalBySignature = new Map();
  // Older records may not have source metadata on the textBase itself. Infer it from
  // a linked question when possible, so the next import can reuse the existing base.
  const existingQuestionsForTextBases = textBases.length ? await getAll(db, 'questions') : [];
  const existingSourceByTextBaseId = new Map();
  for (const question of existingQuestionsForTextBases) {
    if (question.textBaseId && !existingSourceByTextBaseId.has(question.textBaseId) && sourceIdentity(question.source)) {
      existingSourceByTextBaseId.set(question.textBaseId, question.source);
    }
  }
  // Existing canonical records are preferred so reimports link to the text already stored.
  for (const item of existingTextBases) {
    const source = sourceIdentity(item.source) ? item.source : (existingSourceByTextBaseId.get(item.id) || item.source);
    const signature = sharedTextSignature({ ...item, source });
    if (signature && !canonicalBySignature.has(signature)) canonicalBySignature.set(signature, item.id);
  }
  const canonicalTextBases = [];
  for (const item of textBases) {
    const signature = sharedTextSignature(item, packageMeta.source);
    const canonicalId = signature ? canonicalBySignature.get(signature) : null;
    if (canonicalId) textBaseAliases.set(item.id, canonicalId);
    else {
      canonicalBySignature.set(signature || `id:${item.id}`, item.id);
      canonicalTextBases.push(item);
    }
  }
  for (const question of questions) if (textBaseAliases.has(question.textBaseId)) question.textBaseId = textBaseAliases.get(question.textBaseId);
  textBases = canonicalTextBases;
  for (const item of textBases) {
    const existing = existingTextBaseMap.get(item.id);
    if (existing && (normalizeSearch(existing.content) !== normalizeSearch(item.content) || JSON.stringify(existing.blocks || []) !== JSON.stringify(item.blocks || []) || normalizeSearch(existing.title) !== normalizeSearch(item.title))) {
      throw new Error(`O texto-base ${item.id} já existe com conteúdo diferente. Use outro ID ou resolva o conflito antes de importar, para evitar sobrescrever o texto existente.`);
    }
  }
  const textBasesToWrite = textBases.filter(item => !existingTextBaseMap.has(item.id));
  const effectiveTextBaseMap = new Map(existingTextBaseMap);
  for (const item of textBases) effectiveTextBaseMap.set(item.id, item);
  const referencedTextBaseIds = new Set(questions.map(question => question.textBaseId).filter(Boolean));
  const resolvedTextBases = [...referencedTextBaseIds].map(id => effectiveTextBaseMap.get(id)).filter(Boolean);
  const textBaseIds = new Set(resolvedTextBases
    .filter(item => Boolean(String(item.content || '').trim() || (Array.isArray(item.blocks) && item.blocks.length)))
    .map(item => item.id));

  let zipFiles = new Map();
  if (zipFile) zipFiles = await readZip(zipFile);
  const assets = [];
  const assetBlobs = [];
  const assetMap = new Map();
  const invalidAssetIds = new Set();
  const usedZipPaths = new Set();
  const storedAssets = await getAll(db, 'assets');
  const storedAssetBlobs = await getAll(db, 'assetBlobs');
  const storedAssetMap = new Map(storedAssets.map(asset => [asset.id, asset]));
  const storedBlobMap = new Map(storedAssetBlobs.map(asset => [asset.id, asset]));
  for (const q of questions) {
    for (const ref of q.images) {
      if (assetMap.has(ref.assetId)) continue;
      const zipMatch = findAssetFile(zipFiles, ref);
      const incomingBlob = zipMatch?.blob || null;
      if (zipMatch) usedZipPaths.add(zipMatch.path);
      const storedMeta = storedAssetMap.get(ref.assetId);
      const storedBlob = storedBlobMap.get(ref.assetId);
      if (incomingBlob && storedBlob?.blob && !(await sameBlobContent(incomingBlob, storedBlob.blob))) {
        throw new Error(`O identificador de imagem ${ref.assetId} já existe no banco com outro conteúdo. Use um novo assetId para não substituir imagens usadas por questões existentes.`);
      }
      const blob = incomingBlob || storedBlob?.blob || null;
      if (blob) {
        const mimeType = await detectImageMime(blob);
        if (!mimeType) { invalidAssetIds.add(ref.assetId); continue; }
        const ext = (ref.fileName.split('.').pop() || '').toLowerCase();
        const preferredExt = ({ 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp', 'image/gif':'gif', 'image/svg+xml':'svg' })[mimeType] || ext;
        const asset = { id: ref.assetId, fileName: ref.fileName.split('/').pop() || storedMeta?.fileName || `${ref.assetId}.${preferredExt}`, mimeType, size: blob?.size ?? storedMeta?.size ?? 0, updatedAt: new Date().toISOString() };
        if (!storedMeta || incomingBlob) assets.push(asset);
        if (incomingBlob) assetBlobs.push({ id: ref.assetId, blob: incomingBlob.slice(0, incomingBlob.size, mimeType), type: mimeType, updatedAt: new Date().toISOString() });
        assetMap.set(ref.assetId, asset);
      }
    }
  }
  const extraZipFiles = [...zipFiles.keys()].filter(path => !usedZipPaths.has(path));
  if (extraZipFiles.length) {
    const preview = extraZipFiles.slice(0, 8).join(', ');
    throw new Error(`O ZIP contém ${extraZipFiles.length} arquivo(s) que não são referenciados por nenhuma imagem do JSON: ${preview}${extraZipFiles.length > 8 ? ', …' : ''}. Remova os arquivos extras ou vincule-os a uma questão.`);
  }

  const incomplete = [];
  questions.forEach((question, index) => {
    const issues = validateQuestion(question, index, textBaseIds, assetMap, invalidAssetIds);
    if (issues.length) incomplete.push({ id: question.id, subject: question.subject, index, issues });
  });

  const currentQuestions = await getAll(db, 'questions');
  const currentAliases = await getAll(db, 'aliases');
  const aliasMap = new Map(currentAliases.map(item => [item.alias, item.questionId]));
  const currentById = new Map(currentQuestions.map(item => [item.id, item]));
  const signatureMap = new Map();
  const coreSignatureMap = new Map();
  const addCandidate = (map, signature, question) => {
    const matches = map.get(signature) || [];
    matches.push(question);
    map.set(signature, matches);
  };
  const uniqueCandidate = (map, signature) => {
    const matches = map.get(signature) || [];
    return matches.length === 1 ? matches[0] : null;
  };
  for (const existing of currentQuestions) {
    if (!existing.statement && !(existing.contentBlocks || []).length) continue;
    addCandidate(signatureMap, questionSignature(existing), existing);
    addCandidate(coreSignatureMap, questionCoreSignature(existing), existing);
  }
  const duplicates = [];
  for (const question of questions) {
    const aliasTarget = aliasMap.get(question.id);
    const directMatch = currentById.get(aliasTarget || question.id);
    if (directMatch && questionCoreSignature(directMatch) !== questionCoreSignature(question)) {
      throw new Error(`O ID ${question.id} já existe no banco, mas o enunciado ou as alternativas são diferentes. Para evitar mesclar questões distintas, gere um ID globalmente único para esta questão e tente novamente.`);
    }
    const hasIncomingContent = Boolean(question.statement || question.contentBlocks?.length);
    const exactMatch = hasIncomingContent ? uniqueCandidate(signatureMap, questionSignature(question)) : null;
    const contentMatch = hasIncomingContent ? uniqueCandidate(coreSignatureMap, questionCoreSignature(question)) : null;
    const match = directMatch || exactMatch || contentMatch;
    if (match) {
      const matchType = directMatch ? 'id' : exactMatch ? 'exact' : 'content';
      const conflict = match.answer && question.answer && JSON.stringify(match.answer) !== JSON.stringify(question.answer);
      // A content-only match means the question body is identical but its images/text base
      // may differ. Require an explicit choice instead of silently merging two variants.
      const resolution = (conflict || matchType === 'content') ? 'unresolved' : 'enrich';
      duplicates.push({
        incomingId: question.id, existingId: match.id, conflict: Boolean(conflict), matchType,
        existingInfoCount: countQuestionInformation(match), incomingInfoCount: countQuestionInformation(question),
        incomingHasLessInfo: countQuestionInformation(question) < countQuestionInformation(match),
        incoming: question, existing: match, resolution
      });
    }
  }
  const sourceExam = pkg.sourceExam ?? pkg.exam ?? pkg.prova ?? null;
  return {
    packageId: str(pkg.packageId ?? pkg.package_id) || crypto.randomUUID(),
    packageName: str(pkg.packageName ?? pkg.name ?? pkg.nome) || jsonFile.name,
    schemaVersion: String(pkg.schemaVersion),
    questions,
    // textBases contains every referenced, resolved base (including records already
    // present in IndexedDB) for preview/rendering. Only textBasesToWrite is persisted.
    textBases: resolvedTextBases,
    textBasesToWrite,
    assets, assetBlobs, incomplete, duplicates, sourceExam,
    sharedTextBaseCount: questions.filter(question => question.textBaseId && textBaseIds.has(question.textBaseId)).length,
    filesFound: zipFiles.size,
    invalidAssetIds: [...invalidAssetIds],
    fileName: jsonFile.name,
    imageFileName: zipFile?.name || '',
    packageSource: packageMeta.source,
    totalQuestions: questions.length
  };
}


/**
 * Reads a complete question package from one ZIP. The archive contains one
 * schema JSON file and its referenced image files (or, for compatibility, a
 * nested legacy images ZIP). Paths are made relative to the JSON's directory.
 */
export async function prepareQuestionImportFromArchive(db, archiveFile) {
  if (!archiveFile || typeof archiveFile.arrayBuffer !== 'function') {
    throw new Error('Selecione o ZIP completo do pacote.');
  }
  const archiveFiles = await readZip(archiveFile);
  const jsonCandidates = [];
  for (const [path, blob] of archiveFiles) {
    if (!/\.json$/i.test(path)) continue;
    let parsed;
    try { parsed = JSON.parse(await blob.text()); } catch { continue; }
    const version = String(parsed?.schemaVersion ?? parsed?.schema_version ?? '');
    if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.questions)
      && ['1.0', '1.0.0', '2.0', '2.0.0', '3.0', '3.0.0'].includes(version)
      && str(parsed.packageId ?? parsed.package_id)) {
      jsonCandidates.push({ path, blob, parsed });
    }
  }
  if (jsonCandidates.length !== 1) {
    if (!jsonCandidates.length) throw new Error('O ZIP não contém um JSON de pacote Grafia válido. Inclua o arquivo JSON com schemaVersion, packageId e questions.');
    throw new Error(`O ZIP contém ${jsonCandidates.length} JSONs de pacote válidos. Deixe apenas um arquivo de dados no ZIP.`);
  }

  const manifest = jsonCandidates[0];
  const rootPrefix = manifest.path.includes('/') ? manifest.path.slice(0, manifest.path.lastIndexOf('/') + 1) : '';
  const imageEntries = new Map();
  const imageExt = /\.(?:png|jpe?g|webp|gif|svg)$/i;
  const addImage = (path, blob) => {
    let relative = String(path).replace(/\\/g, '/').replace(/^\.\//, '');
    if (rootPrefix && relative.startsWith(rootPrefix)) relative = relative.slice(rootPrefix.length);
    if (!relative || !imageExt.test(relative)) return;
    if (imageEntries.has(relative)) throw new Error(`O ZIP contém duas imagens com o mesmo caminho: ${relative}`);
    imageEntries.set(relative, blob);
  };

  for (const [path, blob] of archiveFiles) {
    if (path === manifest.path || /\.json$/i.test(path)) continue;
    if (/\.zip$/i.test(path)) {
      const nested = await readZip(blob);
      for (const [nestedPath, nestedBlob] of nested) addImage(nestedPath, nestedBlob);
      continue;
    }
    addImage(path, blob);
  }

  const imagesZip = imageEntries.size
    ? await writeZip([...imageEntries.entries()].map(([name, data]) => ({ name, data })))
    : null;
  const jsonName = manifest.path.split('/').pop() || 'pacote.json';
  const jsonFile = new File([manifest.blob], jsonName, { type: 'application/json' });
  const draft = await prepareQuestionImport(db, jsonFile, imagesZip);
  draft.fileName = archiveFile.name || jsonName;
  draft.imageFileName = imageEntries.size ? `${imageEntries.size} imagens incluídas no ZIP` : '';
  draft.archiveFileName = archiveFile.name || jsonName;
  return draft;
}

export function mergeQuestion(existing, incoming) {
  const merged = { ...existing };
  const scalarFields = ['area', 'subject', 'primaryTopic', 'difficulty', 'statement', 'explanation', 'textBaseId'];
  for (const field of scalarFields) if (!merged[field] && incoming[field]) merged[field] = incoming[field];
  // Repair old records whose area was saved independently of the subject, as
  // well as records that stored a subject/area in the opposite field.
  const canonicalSubject = normalizeSubjectName(existing.subject)
    || normalizeSubjectName(incoming.subject)
    || normalizeSubjectName(existing.area)
    || normalizeSubjectName(incoming.area);
  if (canonicalSubject) {
    merged.subject = canonicalSubject;
    merged.area = SUBJECT_AREA[canonicalSubject];
  } else if (!merged.area) {
    merged.area = normalizeAreaName(existing.area) || normalizeAreaName(incoming.area) || merged.area || '';
  }
  for (const field of ['secondaryTopics', 'relatedSubjects', 'subtopics', 'prerequisites', 'skills', 'errorCategories']) merged[field] = [...new Set([...(merged[field] || []), ...(incoming[field] || [])])];
  if ((!merged.contentBlocks || !merged.contentBlocks.length) && incoming.contentBlocks?.length) merged.contentBlocks = incoming.contentBlocks;
  if ((!merged.commandBlocks || !merged.commandBlocks.length) && incoming.commandBlocks?.length) merged.commandBlocks = incoming.commandBlocks;
  merged.alternativeContent = { ...(existing.alternativeContent || {}) };
  for (const [key, blocks] of Object.entries(incoming.alternativeContent || {})) if (!merged.alternativeContent[key]?.length) merged.alternativeContent[key] = blocks;
  merged.alternatives = { ...(existing.alternatives || {}) };
  for (const [key, value] of Object.entries(incoming.alternatives || {})) if (!merged.alternatives[key]) merged.alternatives[key] = value;
  merged.alternativeExplanations = { ...(existing.alternativeExplanations || {}) };
  for (const [key, value] of Object.entries(incoming.alternativeExplanations || {})) if (!merged.alternativeExplanations[key]) merged.alternativeExplanations[key] = value;
  const imageMap = new Map((existing.images || []).map(image => [image.assetId, { ...image }]));
  for (const image of (incoming.images || [])) {
    const previous = imageMap.get(image.assetId) || {};
    imageMap.set(image.assetId, {
      ...previous, ...image,
      alt: image.alt || previous.alt || '',
      caption: image.caption || previous.caption || '',
      sourceUrl: image.sourceUrl || previous.sourceUrl || '',
      sourceLabel: image.sourceLabel || previous.sourceLabel || '',
      fileName: image.fileName || previous.fileName || ''
    });
  }
  merged.images = [...imageMap.values()];
  for (const field of ['tables', 'equations']) {
    const keyFn = item => JSON.stringify(item);
    merged[field] = [...new Map([...(existing[field] || []), ...(incoming[field] || [])].map(item => [keyFn(item), item])).values()];
  }
  if (!merged.answer && incoming.answer) merged.answer = incoming.answer;
  if (!merged.triParameters && incoming.triParameters) merged.triParameters = incoming.triParameters;
  if (incoming.sourceQuestionNumber != null && merged.sourceQuestionNumber == null) merged.sourceQuestionNumber = incoming.sourceQuestionNumber;
  if (incoming.classificationConfidence != null && (merged.classificationConfidence == null || incoming.classificationConfidence > merged.classificationConfidence)) {
    merged.classificationConfidence = incoming.classificationConfidence;
    if (incoming.classificationNote) merged.classificationNote = incoming.classificationNote;
  } else if (!merged.classificationNote && incoming.classificationNote) merged.classificationNote = incoming.classificationNote;
  if (incoming.explanation && incoming.explanation.length > String(merged.explanation || '').length) merged.explanation = incoming.explanation;
  merged.alternatives = Object.fromEntries(Object.entries(merged.alternatives).map(([key, value]) => [key, incoming.alternatives?.[key] && incoming.alternatives[key].length > String(value || '').length ? incoming.alternatives[key] : value]));
  merged.alternativeExplanations = Object.fromEntries(Object.entries(merged.alternativeExplanations).map(([key, value]) => [key, incoming.alternativeExplanations?.[key] && incoming.alternativeExplanations[key].length > String(value || '').length ? incoming.alternativeExplanations[key] : value]));
  if (existing.source || incoming.source) {
    const existingSource = typeof existing.source === 'string' ? { url: existing.source } : (existing.source && typeof existing.source === 'object' && !Array.isArray(existing.source) ? existing.source : {});
    const incomingSource = typeof incoming.source === 'string' ? { url: incoming.source } : (incoming.source && typeof incoming.source === 'object' && !Array.isArray(incoming.source) ? incoming.source : {});
    merged.source = { ...existingSource, ...incomingSource };
  }
  merged.links = [...new Map([...(existing.links || []), ...(incoming.links || [])].map(item => [JSON.stringify(item), item])).values()];
  if (!merged.sourceUrl && incoming.sourceUrl) merged.sourceUrl = incoming.sourceUrl;
  merged.updatedAt = new Date().toISOString();
  const sourceHistory = [...(existing.sourceHistory || [existing.source || {}]), ...(incoming.sourceHistory || [incoming.source || {}])];
  merged.sourceHistory = [...new Map(sourceHistory.map(item => [JSON.stringify(item), item])).values()];
  return merged;
}
