import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

 test('opção de prova ENEM é compacta e fica ao lado da seleção de áreas', () => {
  const areaPosition = html.indexOf('id="activityAreaFilters"');
  const modePosition = html.indexOf('id="enemModeToggle"');
  assert.ok(modePosition >= 0 && areaPosition >= 0 && modePosition < areaPosition);
  assert.doesNotMatch(html, /enem-builder-option|createEnemExamTasks/);
});

test('botão principal de criação permanece fora do painel de preferências ocultável', () => {
  const buttonPosition = html.indexOf('id="createActivity"');
  const experiencePosition = html.indexOf('id="activityExperienceCard"');
  assert.ok(buttonPosition >= 0 && experiencePosition >= 0);
  assert.ok(buttonPosition < experiencePosition);
});

test('modo ENEM oculta filtros comuns e encaminha o botão principal ao criador de prova', () => {
  assert.match(app, /standardFields\.forEach\(selector => \$\(selector\)\?\.classList\.toggle\('hidden', enemMode\)\)/);
  assert.match(app, /if \(\$\('#enemModeToggle'\)\?\.checked\)\s*\{\s*createEnemExamTasks\(\{/);
});

test('clique nas áreas é tratado diretamente e redesenha o montador', () => {
  const start = app.indexOf('// Capture area-filter clicks');
  const end = app.indexOf('// Event delegation keeps the interface small', start);
  const listener = app.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(listener, /document\.addEventListener\('click'/);
  assert.match(listener, /#activityAreaFilters \[data-activity-area\]/);
  assert.match(listener, /state\.activityFilters\.areas = selected\.includes\(area\)/);
  assert.match(listener, /renderActivityBuilder\(\)/);
  assert.match(listener, /}, true\);/);
});

test('prova não herda filtros de matéria, assunto ou dificuldade da atividade comum', () => {
  const start = app.indexOf('function eligibleEnemQuestions(');
  const end = app.indexOf('\nfunction selectExactEnemUnits', start);
  const fn = app.slice(start, end);
  assert.match(fn, /selected\.has\(questionArea\(question\)\)/);
  assert.doesNotMatch(fn, /activityFilters\.subjects|activityFilters\.topics|activityDifficulty/);
});
