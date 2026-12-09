import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../js/import-worker.js', import.meta.url), 'utf8');

function block(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, `Bloco ausente: ${start}`);
  return source.slice(a, b);
}

test('filtro schema 2.0.0 não descarta questões por causa de irmãos de pacotes antigos', () => {
  const eligible = block(app, 'function eligibleQuestions()', '\nfunction buildActivityTopicCatalog');
  assert.match(eligible, /keepOnlyCompleteTextBaseGroups\(filtered, \[\.\.\.schemaV2Ids\]\)/);
  const applyFilter = block(app, 'function applyActivitySchemaFilter', '\nfunction eligibleQuestions');
  assert.match(applyFilter, /keepOnlyCompleteTextBaseGroups\(candidates, \[\.\.\.schemaV2QuestionIds\(\)\]\)/);
  const packageCandidates = block(app, 'function taskBuilderCandidates()', '\nfunction renderImportTaskBuilder');
  assert.match(packageCandidates, /const schemaUniverse = filterQuestionsBySchemaV2/);
  assert.match(packageCandidates, /draft\.schemaV2Only \? schemaUniverse\.map\(question => question\.id\) : draft\.ids/);
});


test('questão schema 2.0.0 continua elegível quando um irmão do texto-base é de pacote antigo', () => {
  const textBaseStart = app.indexOf('function textBaseGroups(');
  const textBaseEnd = app.indexOf('\nfunction sourceQuestionNumberValue', textBaseStart);
  const keepStart = app.indexOf('function keepOnlyCompleteTextBaseGroups(');
  const keepEnd = app.indexOf('\nfunction weightedRandomUnits', keepStart);
  assert.ok(textBaseStart >= 0 && textBaseEnd > textBaseStart && keepStart >= 0 && keepEnd > keepStart);
  const state = { data: { questions: [
    { id: 'legacy-q', textBaseId: 'shared-passage' },
    { id: 'schema2-q', textBaseId: 'shared-passage' }
  ] } };
  const keepOnlyCompleteTextBaseGroups = new Function('state', `${app.slice(textBaseStart, textBaseEnd)}\n${app.slice(keepStart, keepEnd)}\nreturn keepOnlyCompleteTextBaseGroups;`)(state);
  const schema2Candidates = [state.data.questions[1]];
  const eligible = keepOnlyCompleteTextBaseGroups(schema2Candidates, schema2Candidates.map(q => q.id));
  assert.deepEqual(eligible.map(q => q.id), ['schema2-q']);
  const oldBehavior = keepOnlyCompleteTextBaseGroups(schema2Candidates, state.data.questions.map(q => q.id));
  assert.deepEqual(oldBehavior, []);
});

test('o filtro de versão tem apresentação compacta na interface principal e no gerador de pacotes', () => {
  assert.match(html, /class="schema-filter-compact activity-schema-filter"/);
  assert.match(app, /class="schema-filter-compact"><input id="packageTaskSchemaV2Only"/);
  assert.match(css, /\.schema-filter-compact\s*\{/);
  assert.doesNotMatch(html, /class="check-row schema-filter-row activity-schema-filter"/);
});

test('filtro schema 2.0.0 explica quando não há importação compatível', () => {
  assert.match(app, /Nenhum pacote schema 2\.0\.0 ou 3\.0\.0 foi identificado/);
  assert.match(app, /Nenhuma questão 2\.0\.0\/3\.0\.0 corresponde aos filtros atuais/);
  assert.match(app, /id=\"packageTaskSchemaHint\"/);
  assert.match(app, /schemaHint\.classList\.toggle\('hidden', !noSchemaMatches\)/);
  assert.match(css, /\.schema-filter-hint\s*\{/);
});

test('prova ENEM permite configurar momento e intervalo de correção', () => {
  for (const id of ['enemCorrectionMode', 'enemCorrectionInterval', 'enemCorrectionIntervalRow']) {
    assert.ok(html.includes(`id="${id}"`), `Controle ausente: ${id}`);
  }
  assert.match(app, /correctionMode: \$\('#enemCorrectionMode'\)\?\.value \|\| 'end'/);
  assert.match(app, /correctionInterval: \$\('#enemCorrectionInterval'\)\?\.value \|\| 5/);
  assert.match(app, /correctionMode, correctionInterval, commentMode, navigationMode/);
});

test('prova ENEM oferece comentários, navegação e ordem configuráveis', () => {
  for (const id of ['enemCommentMode', 'enemNavigationMode', 'enemQuestionOrder']) {
    assert.ok(html.includes(`id="${id}"`), `Controle ausente: ${id}`);
  }
  assert.match(app, /commentMode: \$\('#enemCommentMode'\)\?\.value \|\| 'available'/);
  assert.match(app, /navigationMode: \$\('#enemNavigationMode'\)\?\.value \|\| 'free'/);
  assert.match(app, /questionOrder: \$\('#enemQuestionOrder'\)\?\.value \|\| 'strategic'/);
  assert.match(html, /Não representa uma nota TRI oficial/);
  assert.match(app, /questionOrder === 'random'[\s\S]*?randomize\(orderStrategicEnemUnits/);
});

test('gerador ENEM por pacotes usa as mesmas configurações adicionais', () => {
  for (const id of ['packageTaskEnemCorrectionMode', 'packageTaskEnemCorrectionInterval', 'packageTaskEnemCommentMode', 'packageTaskEnemNavigationMode', 'packageTaskEnemQuestionOrder']) {
    assert.ok(app.includes(`id="${id}"`), `Controle ausente: ${id}`);
  }
  assert.match(app, /correctionMode: \$\('#packageTaskEnemCorrectionMode'\)\?\.value \|\| 'end'/);
  assert.match(app, /questionOrder: \$\('#packageTaskEnemQuestionOrder'\)\?\.value \|\| 'strategic'/);
});

test('intervalo de correção só aparece quando o modo por intervalo é selecionado', () => {
  assert.match(app, /enemCorrectionIntervalRow'\)\?\.classList\.toggle\('hidden', \$\('#enemCorrectionMode'\)\?\.value !== 'interval'\)/);
  assert.match(app, /packageTaskEnemCorrectionIntervalRow'\)\?\.classList\.toggle\('hidden', \$\('#packageTaskEnemCorrectionMode'\)\?\.value !== 'interval'\)/);
});

test('service worker e módulos usam a versão de cache 1.13.0', () => {
  assert.match(html, /app\.js\?v=1\.13\.0/);
  assert.match(html, /app\.css\?v=1\.13\.0/);
  assert.match(sw, /v1\.13\.0/);
  assert.match(sw, /import-worker\.js\?v=1\.13\.0/);
  assert.match(worker, /db\.js\?v=1\.13\.0/);
  assert.match(worker, /importer\.js\?v=1\.13\.0/);
});
