import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const db = readFileSync(new URL('../js/db.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');

function bodyOf(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(start >= 0 && end > start, `Não localizei bloco ${startMarker}`);
  return source.slice(start, end);
}

test('limpeza histórica de pacotes é executada uma única vez por versão', () => {
  const cleanup = bodyOf(app, 'async function cleanupPreviouslyDeletedPackages()', '\nfunction openImportTaskBuilder');
  assert.match(cleanup, /getSetting\(state\.db, cleanupKey, ''\) === '1\.10\.4'/);
  assert.match(cleanup, /await setSetting\(state\.db, cleanupKey, '1\.10\.4'\)/);
});

test('inicialização não relê todo o banco após a rotina de limpeza', () => {
  const initialize = bodyOf(app, 'async function initialize()', '\n\ninitialize();');
  assert.match(initialize, /await refreshData\(false\);[\s\S]*?renderAll\(\);\s*scheduleLegacyPackageCleanup\(\);/);
  assert.doesNotMatch(initialize, /await cleanupPreviouslyDeletedPackages\(\)/);
  assert.doesNotMatch(initialize, /await refreshData\(\);\s*const running/);
});

test('histórico incremental consulta somente registros posteriores ao checkpoint', () => {
  const snapshot = bodyOf(db, 'export async function getChangesSnapshot', '\nexport async function getOne');
  assert.match(snapshot, /IDBKeyRange\.lowerBound\(after, true\)/);
  assert.match(snapshot, /store\.getAll\(range\)/);
  assert.match(snapshot, /store\.openCursor\(null, 'prev'\)/);
  assert.doesNotMatch(snapshot, /store\.getAll\(\);\s*await done;\s*const checkpointSeq = changes\.reduce/);
});

test('metadados de versão não são rebaixados para 1.9.2 em cada abertura', () => {
  assert.doesNotMatch(db, /value !== '1\.9\.2'/);
  assert.match(app, /getSetting\(state\.db, 'appVersion', ''\) !== '1\.15\.0'/);
});

test('desempenho usa índice agrupado de respostas por atividade', () => {
  const renderPerformance = bodyOf(app, 'function renderPerformance()', '\nfunction errorReasonLabel');
  assert.match(renderPerformance, /const answersByActivity = new Map\(\)/);
  assert.match(renderPerformance, /activityPerformanceRecords\(activity, answersByActivity\)/);
  assert.match(renderPerformance, /renderTriEstimate\([^;]+answersByActivity\)/);
  const tri = bodyOf(app, 'function renderTriEstimate(', '\nfunction renderReviews');
  assert.match(tri, /recordsByActivity = new Map/);
  assert.match(tri, /recordsByActivity\.get\(activity\.id\)/);
});

test('atividades pausadas agrupam respostas em uma passagem', () => {
  const saved = bodyOf(app, 'function renderSavedActivities()', '\nlet resolvedQuestionCache');
  assert.match(saved, /for \(const answer of state\.data\.answers\)/);
  assert.match(saved, /answersByActivity\.get\(activity\.id\)/);
  assert.doesNotMatch(saved, /state\.data\.answers\.filter\(answer => answer\.activityId === activity\.id\)/);
});

test('navegação de questões usa IntersectionObserver em navegadores modernos', () => {
  const nav = bodyOf(app, 'function bindActivityNavigationSync()', '\nfunction renderConfidenceControl');
  assert.match(nav, /new IntersectionObserver/);
  assert.match(nav, /cards\.forEach\(card => activityQuestionObserver\.observe\(card\)\)/);
  assert.match(nav, /rootMargin: '-22% 0px -68% 0px'/);
});

test('páginas longas adiam o trabalho de pintura dos cartões fora da tela', () => {
  assert.match(css, /#activitySession \.exam-question,[\s\S]*?content-visibility: auto/);
  assert.match(css, /contain-intrinsic-size: auto 640px/);
});

test('visualização do resultado pré-agrupa perguntas de texto-base', () => {
  const result = bodyOf(app, 'async function renderResult(activity)', '\nasync function computeQuestionAccuracy');
  assert.match(result, /const questionsByTextBase = new Map\(\)/);
  assert.match(result, /questionsByTextBase\.get\(q\.textBaseId\)/);
  assert.doesNotMatch(result, /questions\.filter\(item => item\.textBaseId === q\.textBaseId\)/);
});

test('filtros de área e matéria são combinados por interseção', () => {
  const eligible = bodyOf(app, 'function eligibleQuestions()', '\nfunction buildActivityTopicCatalog');
  assert.match(eligible, /const areaMatch = !areas\.length \|\| areas\.includes\(questionArea\(q\)\)/);
  assert.match(eligible, /const subjectMatch = !subjects\.length \|\| subjects\.includes\(questionSubject\(q\)\)/);
  assert.match(eligible, /areaMatch && subjectMatch/);
});

test('migração de atividades antigas não percorre o histórico completo em toda abertura', () => {
  const migration = bodyOf(app, 'async function migrateLegacyActivities()', '\n\nasync function initialize()');
  assert.match(migration, /getSetting\(state\.db, migrationKey, ''\) === '1\.10\.4'/);
  assert.match(migration, /await setSetting\(state\.db, migrationKey, '1\.10\.4'\)/);
});

test('atividade em andamento é carregada uma única vez antes da renderização inicial', () => {
  const initialize = bodyOf(app, 'async function initialize()', '\n\ninitialize();');
  assert.match(initialize, /if \(running\) \{\s*state\.currentActivity = running;\s*await loadActivityAnswers\(running\.id\);\s*\}\s*renderAll\(\);/);
  assert.doesNotMatch(initialize, /renderAll\(\);[\s\S]*?loadActivityAnswers\(running\.id\)/);
});

test('descarte de atividade usa respostas já carregadas em vez de reler toda a store', () => {
  const discard = bodyOf(app, 'async function discardCurrentActivity()', '\nfunction getTextPoint');
  assert.match(discard, /state\.data\.answers\.filter\(item => answerActivityId\(item\) === String\(activity\.id\)\)/);
  assert.doesNotMatch(discard, /getAll\(state\.db, 'answers'\)/);
});

test('marcador de migração é ignorado no backup incremental como metadado transitório', () => {
  assert.match(app, /'commandDedupScanV1','commandDedupPendingIdsV1'\]\.includes\(change\.id\)/);
});


test('reparo histórico de pacotes é adiado para o tempo ocioso após a primeira renderização', () => {
  const scheduler = bodyOf(app, 'function scheduleLegacyPackageCleanup()', '\nfunction openImportTaskBuilder');
  assert.match(scheduler, /requestIdleCallback\(\(\) => \{ void run\(\); \}, \{ timeout: 8000 \}\)/);
  assert.match(scheduler, /setTimeout\(\(\) => \{ void run\(\); \}, 1500\)/);
  assert.match(scheduler, /if \(removed > 0\) renderAfterLegacyPackageCleanup\(\)/);
});

test('limpeza em segundo plano não substitui o DOM de uma prova em andamento', () => {
  const redraw = bodyOf(app, 'function renderAfterLegacyPackageCleanup()', '\nfunction scheduleLegacyPackageCleanup');
  assert.match(redraw, /if \(state\.currentActivity\?\.status !== 'running'\) renderActivityBuilder\(\)/);
  assert.doesNotMatch(redraw, /renderSession\(\)/);
});
