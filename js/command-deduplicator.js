const TOKEN_PATTERN = /[\p{L}\p{N}]+/gu;
const TEXT_BLOCK_TYPES = new Set(['paragraph', 'heading', 'quote', 'code', 'callout', 'command']);
const MIN_MATCH_TOKENS = 7;
const MIN_MATCH_CHARS = 42;
const COMMAND_COVERAGE = 0.78;
const COMMAND_CHAR_COVERAGE = 0.72;

function normalizeToken(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}

function tokenize(value) {
  const text = String(value || '');
  const tokens = [];
  TOKEN_PATTERN.lastIndex = 0;
  let match;
  while ((match = TOKEN_PATTERN.exec(text))) {
    const normalized = normalizeToken(match[0]);
    if (normalized) tokens.push({ value: normalized, start: match.index, end: match.index + match[0].length });
  }
  return tokens;
}

function collectBlockText(blocks, output = []) {
  if (!Array.isArray(blocks)) return output;
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    const type = String(block.type || 'paragraph').toLowerCase();
    if (type === 'poem' && Array.isArray(block.stanzas)) {
      for (const stanza of block.stanzas) {
        if (!Array.isArray(stanza)) continue;
        for (const verse of stanza) if (typeof verse === 'string' && verse.trim()) output.push(verse);
      }
    }
    if (type === 'list' && Array.isArray(block.items)) {
      for (const item of block.items) {
        if (typeof item?.text === 'string' && item.text.trim()) output.push(item.text);
        if (Array.isArray(item?.children)) collectBlockText(item.children, output);
      }
    }
    const text = typeof block.text === 'string' ? block.text : (typeof block.content === 'string' ? block.content : '');
    const commandUsesChildren = type === 'command' && Array.isArray(block.children) && block.children.length > 0;
    if (TEXT_BLOCK_TYPES.has(type) && !commandUsesChildren && text.trim()) output.push(text);
    if (Array.isArray(block.children)) collectBlockText(block.children, output);
  }
  return output;
}

function longestCommonTokenRun(commandTokens, stemTokens) {
  if (!commandTokens.length || !stemTokens.length) return null;
  // Keep pathological imported paragraphs from monopolizing the main thread.
  if (commandTokens.length * stemTokens.length > 600000) return null;
  let previous = new Uint32Array(stemTokens.length + 1);
  let bestLength = 0;
  let bestStemEnd = -1;
  let bestCommandEnd = -1;

  for (let i = 1; i <= commandTokens.length; i++) {
    const current = new Uint32Array(stemTokens.length + 1);
    for (let j = 1; j <= stemTokens.length; j++) {
      if (commandTokens[i - 1].value === stemTokens[j - 1].value) {
        current[j] = previous[j - 1] + 1;
        if (current[j] > bestLength) {
          bestLength = current[j];
          bestStemEnd = j - 1;
          bestCommandEnd = i - 1;
        }
      }
    }
    previous = current;
  }

  if (!bestLength) return null;
  const stemStart = bestStemEnd - bestLength + 1;
  const commandStart = bestCommandEnd - bestLength + 1;
  const matchedChars = commandTokens.slice(commandStart, bestCommandEnd + 1)
    .reduce((sum, token) => sum + token.value.length, 0);
  const commandChars = commandTokens.reduce((sum, token) => sum + token.value.length, 0);
  const requiredTokens = Math.max(MIN_MATCH_TOKENS, Math.ceil(commandTokens.length * COMMAND_COVERAGE));
  const requiredChars = Math.max(MIN_MATCH_CHARS, Math.ceil(commandChars * COMMAND_CHAR_COVERAGE));

  if (bestLength < requiredTokens || matchedChars < requiredChars) return null;
  return {
    start: stemTokens[stemStart].start,
    end: stemTokens[bestStemEnd].end,
    tokenCount: bestLength,
    charCount: matchedChars
  };
}

function removeMatchedText(text, start, end) {
  const left = String(text).slice(0, start).trimEnd();
  let right = String(text).slice(end).trimStart();
  // Punctuation attached to a duplicated command belongs to the removed copy,
  // especially when the repeated command starts or occupies the whole block.
  if (!left) right = right.replace(/^[,;:]+\s*/, '').replace(/^[.!?]+(?=\s|$)\s*/, '');
  let result = left && right ? `${left} ${right}` : (left || right);
  result = result
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])\s*([,;:])/g, '$1')
    .replace(/([.!?])\s*[.!?]+/g, '$1');
  return result.trim();
}

function cleanText(value, commandSegments) {
  let text = String(value || '');
  let removed = 0;
  if (!text.trim()) return { text, removed };

  for (const commandText of commandSegments) {
    const commandTokens = tokenize(commandText);
    if (commandTokens.length < MIN_MATCH_TOKENS) continue;
    // Re-check after each removal so genuinely repeated copies in one block are removed too.
    for (let attempt = 0; attempt < 6; attempt++) {
      const stemTokens = tokenize(text);
      const match = longestCommonTokenRun(commandTokens, stemTokens);
      if (!match) break;
      const next = removeMatchedText(text, match.start, match.end);
      if (next === text) break;
      text = next;
      removed += match.charCount;
    }
  }
  return { text, removed };
}

function transformBlocks(blocks, commandSegments, removedStats, anchoredIds) {
  if (!Array.isArray(blocks)) return blocks;
  const transformed = [];
  for (const original of blocks) {
    if (!original || typeof original !== 'object' || Array.isArray(original)) {
      transformed.push(original);
      continue;
    }
    const block = { ...original };
    const type = String(block.type || 'paragraph').toLowerCase();
    const anchored = block.id != null && anchoredIds.has(String(block.id));

    if (type === 'poem' && Array.isArray(block.stanzas)) {
      block.stanzas = block.stanzas.map(stanza => Array.isArray(stanza)
        ? stanza.map(verse => {
            if (typeof verse !== 'string') return verse;
            const result = cleanText(verse, commandSegments);
            removedStats.characters += result.removed;
            return result.text;
          })
        : stanza);
    }

    if (type === 'list' && Array.isArray(block.items)) {
      block.items = block.items.map(item => {
        if (!item || typeof item !== 'object') return item;
        const nextItem = { ...item };
        if (typeof nextItem.text === 'string') {
          const result = cleanText(nextItem.text, commandSegments);
          nextItem.text = result.text;
          removedStats.characters += result.removed;
        }
        if (Array.isArray(nextItem.children)) nextItem.children = transformBlocks(nextItem.children, commandSegments, removedStats, anchoredIds);
        return nextItem;
      }).filter(item => {
        if (!item || typeof item !== 'object') return true;
        return Boolean(String(item.text || '').trim() || (Array.isArray(item.children) && item.children.length));
      });
    }

    const textKey = typeof block.text === 'string' ? 'text' : (typeof block.content === 'string' ? 'content' : null);
    if (textKey && TEXT_BLOCK_TYPES.has(type)) {
      const result = cleanText(block[textKey], commandSegments);
      block[textKey] = result.text;
      removedStats.characters += result.removed;
    }
    if (Array.isArray(block.children)) block.children = transformBlocks(block.children, commandSegments, removedStats, anchoredIds);

    const isPlainTextBlock = ['paragraph', 'heading', 'quote', 'code', 'callout'].includes(type);
    const hasText = Boolean(String(block.text ?? block.content ?? '').trim());
    const hasPoemText = type === 'poem' && (block.stanzas || []).some(stanza => Array.isArray(stanza) && stanza.some(verse => String(verse || '').trim()));
    const hasListItems = type === 'list' && Array.isArray(block.items) && block.items.length > 0;
    const hasChildren = Array.isArray(block.children) && block.children.length > 0;
    if (isPlainTextBlock && !hasText && !hasChildren && !anchored) continue;
    if (type === 'poem' && !hasPoemText && !anchored) continue;
    if (type === 'list' && !hasListItems && !anchored) continue;
    transformed.push(block);
  }
  return transformed;
}

function anchoredBlockIds(question) {
  const ids = new Set();
  for (const image of Array.isArray(question?.images) ? question.images : []) {
    const match = String(image?.position || '').match(/^(?:before|after)[_-]block:([^:]+)$/i);
    if (match) ids.add(match[1]);
  }
  return ids;
}

/**
 * Remove only long, contiguous, near-complete copies of command text that are
 * repeated inside the visible question stem. Figures and non-text blocks are
 * left untouched. Returns a new question object only when something changed.
 */
export function deduplicateQuestionCommand(question) {
  if (!question || typeof question !== 'object') return { question, changed: false, removedCharacters: 0 };
  const commandSegments = collectBlockText(question.commandBlocks || []);
  if (!commandSegments.length) return { question, changed: false, removedCharacters: 0 };
  // A command split across multiple structured paragraphs is also one logical command.
  if (commandSegments.length > 1) commandSegments.unshift(commandSegments.join(' '));
  const stats = { characters: 0 };
  const next = { ...question };

  if (Array.isArray(question.contentBlocks) && question.contentBlocks.length) {
    next.contentBlocks = transformBlocks(question.contentBlocks, commandSegments, stats, anchoredBlockIds(question));
    // A fully removed structured stem makes the renderer fall back to the legacy
    // statement field. Keep that fallback clean too, or the duplicate would reappear.
    if (!next.contentBlocks.length && typeof question.statement === 'string' && question.statement) {
      next.statement = cleanText(question.statement, commandSegments).text;
    }
  } else if (typeof question.statement === 'string' && question.statement) {
    const result = cleanText(question.statement, commandSegments);
    next.statement = result.text;
    stats.characters += result.removed;
  }

  if (!stats.characters) return { question, changed: false, removedCharacters: 0 };
  return { question: next, changed: true, removedCharacters: stats.characters };
}
