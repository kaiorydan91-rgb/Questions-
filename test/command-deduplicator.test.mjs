import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deduplicateQuestionCommand } from '../js/command-deduplicator.js';

const appSource = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const dbSource = readFileSync(new URL('../js/db.js', import.meta.url), 'utf8');
const swSource = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

const duplicatedCommand = 'Considerando as informações apresentadas no texto, assinale a alternativa correta.';

test('remove uma repetição longa do comando no fim do enunciado e mantém o comando intacto', () => {
  const question = {
    id: 'q-duplicate',
    contentBlocks: [{ id: 'stem', type: 'paragraph', text: `A água participa de processos biológicos importantes. ${duplicatedCommand}` }],
    commandBlocks: [{ type: 'paragraph', text: duplicatedCommand }]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, true);
  assert.match(result.question.contentBlocks[0].text, /^A água participa de processos biológicos importantes\.$/);
  assert.equal(result.question.commandBlocks[0].text, duplicatedCommand);
  assert.equal(question.contentBlocks[0].text.endsWith(duplicatedCommand), true, 'input object remains immutable');
});

test('reconhece repetição apesar de diferenças de acento, caixa e pontuação', () => {
  const question = {
    contentBlocks: [{ type: 'paragraph', text: 'Observe os dados abaixo. CONSIDERANDO AS INFORMACOES APRESENTADAS NO TEXTO — ASSINALE A ALTERNATIVA CORRETA!' }],
    commandBlocks: [{ type: 'paragraph', text: duplicatedCommand }]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, true);
  assert.equal(result.question.contentBlocks[0].text, 'Observe os dados abaixo.');
});


test('combina parágrafos do comando quando a repetição atravessa mais de um bloco', () => {
  const first = 'Considere cuidadosamente as informações apresentadas no texto';
  const second = 'e, ao final, assinale a alternativa correta.';
  const question = {
    contentBlocks: [{ type: 'paragraph', text: `Contexto da questão. ${first} ${second}` }],
    commandBlocks: [
      { type: 'paragraph', text: first },
      { type: 'paragraph', text: second }
    ]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, true);
  assert.equal(result.question.contentBlocks[0].text, 'Contexto da questão.');
});

test('não apaga instruções curtas e genéricas', () => {
  const question = {
    contentBlocks: [{ type: 'paragraph', text: 'O texto apresenta diferentes argumentos. Assinale a alternativa correta.' }],
    commandBlocks: [{ type: 'paragraph', text: 'Assinale a alternativa correta.' }]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, false);
  assert.equal(result.question, question);
});

test('processa poema e itens de lista sem tocar em figuras ou tabelas', () => {
  const question = {
    contentBlocks: [
      { id: 'poem', type: 'poem', stanzas: [[`Um verso introdutório. ${duplicatedCommand}`]] },
      { id: 'list', type: 'list', items: [{ text: `Dados complementares. ${duplicatedCommand}` }] },
      { id: 'table', type: 'table', headers: ['A', 'B'], rows: [['1', '2']] },
      { id: 'figure', type: 'image', assetId: 'asset-1', alt: 'Figura' }
    ],
    commandBlocks: [{ type: 'paragraph', text: duplicatedCommand }],
    images: [{ assetId: 'asset-2', position: 'after_block:poem' }]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, true);
  assert.equal(result.question.contentBlocks[0].stanzas[0][0], 'Um verso introdutório.');
  assert.equal(result.question.contentBlocks[1].items[0].text, 'Dados complementares.');
  assert.deepEqual(result.question.contentBlocks[2], question.contentBlocks[2]);
  assert.deepEqual(result.question.contentBlocks[3], question.contentBlocks[3]);
  assert.equal(result.question.contentBlocks[0].id, 'poem', 'block IDs anchoring figures are preserved');
});

test('usa statement legado quando não existe contentBlocks', () => {
  const question = {
    statement: `A situação descrita exige uma análise. ${duplicatedCommand}`,
    commandBlocks: [{ type: 'paragraph', text: duplicatedCommand }]
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, true);
  assert.equal(result.question.statement, 'A situação descrita exige uma análise.');
});

test('não altera questões sem um comando estruturado', () => {
  const question = {
    contentBlocks: [{ type: 'paragraph', text: duplicatedCommand }],
    commandBlocks: []
  };
  const result = deduplicateQuestionCommand(question);
  assert.equal(result.changed, false);
  assert.equal(result.question, question);
});


test('varredura roda em lotes ociosos, persiste checkpoint e não exige pausa da atividade', () => {
  assert.match(appSource, /requestIdleCallback\(callback, \{ timeout: 1800 \}\)/);
  assert.match(appSource, /const COMMAND_DEDUP_BATCH_SIZE = 12/);
  assert.match(appSource, /commandDedupScanV1/);
  assert.match(appSource, /scheduleCommandDedupCleanup\(\[\.\.\.new Set\(newQuestionIds\)\]\)/);
  assert.match(appSource, /Run the one-time legacy-bank scan in idle chunks[\s\S]{0,100}scheduleCommandDedupCleanup\(\)/);
  assert.match(appSource, /window\.setTimeout\(\(\) => scheduleCommandDedupCleanup\(\), retryDelay\)/);
  assert.match(appSource, /scheduleCommandDedupCleanup\(\);/);
});

test('edição automática só grava quando a questão não mudou desde a análise', () => {
  assert.match(dbSource, /export async function writeQuestionMaintenanceBatch/);
  assert.match(dbSource, /current\.updatedAt \|\| ''\) !== String\(candidate\.expectedUpdatedAt \|\| ''\)/);
  assert.match(dbSource, /reason: 'command-dedup-maintenance'/);
  assert.match(appSource, /archiveReason: `Antes da remoção automática de comando duplicado/);
  assert.match(appSource, /versionHistory: \[\.\.\.\(Array\.isArray\(versionHistory\) \? versionHistory : \[\]\), archived\]\.slice\(-5\)/);
});

test('módulo de limpeza está incluído no cache offline da versão atual', () => {
  assert.match(swSource, /command-deduplicator\.js\?v=1\.15\.0/);
  assert.match(appSource, /command-deduplicator\.js\?v=1\.15\.0/);
});


test('checkpoint da limpeza é local e não é copiado entre dispositivos em backups', () => {
  assert.match(appSource, /records\.settings = \(records\.settings \|\| \[\]\)\.filter\(item => item\.key !== 'commandDedupScanV1' && item\.key !== 'commandDedupPendingIdsV1'\)/);
  assert.match(appSource, /'commandDedupScanV1','commandDedupPendingIdsV1'\]\.includes\(change\.id\)/);
  assert.match(appSource, /scheduleCommandDedupCleanup\(\(state\.data\.questions \|\| \[\]\)\.map\(question => question\.id\)\)/);
});

test('remove repetição que ocupa o começo ou todo o bloco sem deixar pontuação órfã', () => {
  const command = 'Com base nas informações apresentadas, analise cuidadosamente os dados e assinale a alternativa correta.';
  const atStart = deduplicateQuestionCommand({
    contentBlocks: [{ type: 'paragraph', text: `${command} O contexto adicional vem depois.` }],
    commandBlocks: [{ type: 'paragraph', text: command }]
  });
  assert.equal(atStart.changed, true);
  assert.equal(atStart.question.contentBlocks[0].text, 'O contexto adicional vem depois.');

  const wholeBlock = deduplicateQuestionCommand({
    statement: command,
    contentBlocks: [{ type: 'paragraph', text: command }],
    commandBlocks: [{ type: 'paragraph', text: command }]
  });
  assert.equal(wholeBlock.changed, true);
  assert.equal(wholeBlock.question.contentBlocks.length, 0);
  assert.equal(wholeBlock.question.statement, '', 'the legacy renderer fallback must not reintroduce the duplicate');
});
