import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../js/import-worker.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

test('resposta correta aparece uma vez; respostas incorretas mantêm comparação', () => {
  assert.match(app, /correct\s*\?\s*`<div class="feedback-answer-comparison feedback-answer-comparison-single">/);
  assert.match(app, /RESPOSTA CORRETA/);
  assert.match(app, /SUA RESPOSTA/);
  assert.match(app, /GABARITO/);
  assert.match(css, /\.feedback-answer-comparison-single\s*\{/);
});

test('prova ENEM do banco permite configurar exclusão das resolvidas e cronômetro', () => {
  assert.match(html, /id="enemExcludeSolved"[^>]*checked/);
  assert.match(html, /id="enemTimerEnabled"[^>]*checked/);
  assert.match(html, /id="enemDay1Minutes"/);
  assert.match(html, /id="enemDay2Minutes"/);
  assert.match(app, /excludeSolved:\s*\$\('#enemExcludeSolved'\)\?\.checked !== false/);
  assert.match(app, /timerEnabled:\s*\$\('#enemTimerEnabled'\)\?\.checked !== false/);
});

test('montagem ENEM aceita universo limitado a um pacote e áreas explícitas', () => {
  assert.match(app, /function eligibleEnemQuestions\(areas = selectedEnemAreas\(\), excludeSolved = true, questionUniverse = state\.data\.questions \|\| \[\], schemaV2Only = false, packageKeys = null/);
  assert.match(app, /questionUniverse:\s*universe,\s*areas,\s*excludeSolved,\s*source,\s*sourceName/);
  assert.match(app, /orderQuestionIdsWithTextBaseGroups\(dayIds, universe\)/);
  assert.match(app, /data-package-enem-area/);
});

test('gerador de pacotes oferece prova ENEM com exclusão de resolvidas e cronômetro', () => {
  assert.match(app, /id="packageTaskEnemToggle"/);
  assert.match(app, /id="packageTaskEnemExcludeSolved"[^>]*checked/);
  assert.match(app, /id="packageTaskEnemTimerEnabled"[^>]*checked/);
  assert.match(app, /if \(state\.importTaskDraft\?\.enemMode\)/);
  assert.match(app, /createEnemExamTasks\(\{\s*questionUniverse:\s*universe,\s*areas/);
});

test('linhas selecionáveis de questões foram compactadas por CSS', () => {
  assert.match(css, /\.task-question-choice\s*\{[^}]*padding:6px 7px/s);
  assert.match(css, /\.task-question-choice small\s*\{[^}]*font-size:8px/s);
});

test('cache e referências da versão 1.10.7 estão alinhados', () => {
  assert.match(html, /app\.js\?v=1\.10\.7/);
  assert.match(html, /app\.css\?v=1\.10\.7/);
  assert.match(sw, /v1\.10\.7/);
  assert.match(worker, /\?v=1\.10\.7/);
});
