import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function block(source, start, end) {
  const a = source.indexOf(start);
  const b = source.indexOf(end, a + start.length);
  assert.ok(a >= 0 && b > a, `Bloco ausente: ${start}`);
  return source.slice(a, b);
}

test('versão do schema é salva no histórico de importações', () => {
  assert.match(app, /packageSchemaVersion:\s*String\(draft\.schemaVersion\s*\|\|\s*''\)/);
  assert.match(app, /String\(record\.packageSchemaVersion\s*\|\|\s*''\) !== '2\.0\.0'/);
});

test('filtro schema 2.0.0 alcança o gerador comum e o modo ENEM', () => {
  const eligible = block(app, 'function eligibleQuestions()', '\nfunction buildActivityTopicCatalog');
  assert.match(eligible, /state\.activityFilters\.schemaV2Only/);
  assert.match(eligible, /schemaV2Ids\.has\(String\(q\.id\)\)/);
  assert.match(app, /eligibleEnemQuestions\(areas, excludeSolved, state\.data\.questions \|\| \[\], state\.activityFilters\.schemaV2Only\)/);
  assert.match(app, /schemaV2Only = state\.activityFilters\.schemaV2Only/);
  assert.match(app, /function applyActivitySchemaFilter\(ids, config = null\)/);
  assert.match(app, /const filteredIds = applyActivitySchemaFilter\(ids, config\)/);
  assert.match(html, /id="activitySchemaV2Only"/);
});

test('filtro schema 2.0.0 também aparece no gerador de pacotes, inclusive ENEM', () => {
  assert.match(app, /id="packageTaskSchemaV2Only"/);
  assert.match(app, /filterQuestionsBySchemaV2\(draft\.ids\.map\(id=>questionById\(id\)\)\.filter\(Boolean\), draft\.schemaV2Only/);
  assert.match(app, /schemaV2Only: draft\.schemaV2Only, sourcePackageKeys:/);
});

test('contador é apenas numérico e a navegação permanece no resultado concluído', () => {
  assert.match(app, /counter\.textContent = String\(count\)/);
  assert.match(app, /data-result-question="\$\{safeAttr\(q\.id\)\}"/);
  assert.match(app, /result-exam-layout/);
  assert.match(app, /const resultMode = state\.currentActivity\?\.status === 'completed'/);
  assert.match(app, /const cards = resultMode \?/);
  assert.match(app, /\$\$\('\[data-result-question\]'\)/);
  assert.match(css, /\.exam-marked-count\.has-marks/);
});

test('tarefas pendentes e pausadas não são ocultadas por haver uma sessão ativa', () => {
  const pending = block(app, 'function renderPendingTasks()', '\nasync function createPendingTaskFromIds');
  const saved = block(app, 'function renderSavedActivities()', '\nlet resolvedQuestionCache');
  assert.doesNotMatch(pending, /state\.currentActivity[\s\S]*?classList\.add\('hidden'\)/);
  assert.match(app, /while \(await getOne\(state\.db, 'activities', taskId\)\) taskId = makeId\('activity'\)/);
  assert.match(saved, /status === 'paused'/);
});

test('biblioteca oferece busca, filtros, abas e ações rápidas', () => {
  assert.match(html, /id="librarySearch"/);
  assert.match(html, /id="librarySubjectFilter"/);
  assert.match(html, /data-library-tab="favorites"/);
  assert.match(html, /data-action="create-task-from-favorites"/);
  assert.match(app, /data-action="create-task-from-collection"/);
  assert.match(app, /state\.librarySearch = event\.target\.value/);
  assert.match(app, /state\.librarySubject = target\.value/);
  assert.match(css, /\.library-overview-grid/);
});

test('desempenho pode recarregar os dados e apresenta falha sem apagar registros', () => {
  assert.match(html, /data-action="refresh-performance"/);
  assert.match(html, /id="performanceError"/);
  assert.match(app, /async function refreshPerformanceSnapshot\(\)/);
  assert.match(app, /getAll\(db, 'activities'\), getAll\(db, 'answers'\), getAll\(db, 'questions'\)/);
  assert.match(app, /Não foi possível montar os indicadores com os dados atuais/);
});

test('painel de erro do desempenho é removido após uma renderização bem-sucedida', () => {
  const render = block(app, 'function renderPerformance()', '\nfunction errorReasonLabel');
  assert.match(render, /performanceError.*classList\.add\('hidden'\)/);
  assert.match(render, /Falha ao calcular o desempenho/);
});

test('service worker não mistura versão nova com arquivos antigos', () => {
  assert.match(sw, /v1\.10\.7/);
  assert.doesNotMatch(sw, /\?v=1\.10\.6/);
});
