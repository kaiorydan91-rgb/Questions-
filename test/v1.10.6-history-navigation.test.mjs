import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../js/import-worker.js', import.meta.url), 'utf8');

test('mini-histórico da tela inicial abre a revisão completa da tentativa', () => {
  assert.match(app, /class="compact-item compact-item-button"[^>]*data-action="view-activity-result"/);
  assert.match(app, /aria-label="Rever atividade/);
  assert.match(app, /const historyRows = recent\.map/);
  assert.match(app, /if \(!answered\.length && !activities\.length\)/);
});

test('revisão histórica retorna à tela de origem', () => {
  assert.match(app, /activityResultReturnPage: null/);
  assert.match(app, /activityResultReturnPage=state\.page==='home'\?'home':'performance'/);
  assert.match(app, /data-page="\$\{safeAttr\(returnPage\)\}"/);
  assert.match(app, /returnPage === 'home' \? 'Voltar ao início'/);
});

test('contador de marcadas usa somente as questões da atividade atual', () => {
  assert.match(app, /function markedQuestionCount\(activity = state\.currentActivity\)/);
  assert.match(app, /const markedIds = new Set\(\)/);
  assert.match(app, /state\.activityAnswers \|\| \[\]/);
  assert.match(app, /markedIds\.add\(key\)/);
  assert.match(app, /counter\.textContent = String\(count\)/);
  assert.match(app, /id="examMarkedCount" aria-live="polite"/);
  assert.match(app, /updateMarkedQuestionCounter\(\);/);
});

test('contador de marcadas tem apresentação compacta e responsiva', () => {
  assert.match(css, /\.exam-nav-heading\s*\{/);
  assert.match(css, /\.exam-marked-count\s*\{/);
  assert.match(css, /\.compact-item-button:focus-visible\s*\{/);
});

test('app shell, service worker e worker usam a versão 1.15.0', () => {
  assert.match(html, /app\.js\?v=1\.15\.0/);
  assert.match(html, /app\.css\?v=1\.15\.0/);
  assert.match(sw, /v1\.15\.0/);
  assert.match(sw, /import-worker\.js\?v=1\.15\.0/);
  assert.match(worker, /db\.js\?v=1\.15\.0/);
  assert.match(worker, /importer\.js\?v=1\.15\.0/);
});
