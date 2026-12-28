import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/app.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function extractBetween(source, start, end) {
  const from = source.indexOf(start);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  const to = source.indexOf(end, from);
  assert.notEqual(to, -1, `missing source end marker: ${end}`);
  return source.slice(from, to).trim();
}

test('Banco coloca Pacotes e histórico à esquerda e seleciona essa aba por padrão', () => {
  const packagesIndex = html.indexOf('data-bank-tab="packages"');
  const questionsIndex = html.indexOf('data-bank-tab="questions"');
  assert.ok(packagesIndex >= 0 && questionsIndex > packagesIndex);
  assert.match(html, /class="bank-tab active"[^>]*data-bank-tab="packages"/);
  assert.match(app, /bankTab: 'packages'/);
  assert.match(app, /if \(page === 'bank'\) \{ state\.bankTab = 'packages';/);
});

test('Desempenho possui fallback visível quando uma análise falha', () => {
  assert.match(app, /renderPerformanceFallback\(error\)/);
  const fallback = extractBetween(app, 'function renderPerformanceFallback(error)', 'let performanceRefreshSequence');
  assert.match(fallback, /performanceOverview/);
  assert.match(fallback, /performanceMetrics/);
  assert.match(fallback, /classList\.remove\('hidden'\)/);
  assert.match(fallback, /resumo do histórico foi carregado/i);
  assert.match(html, /id="performanceError"/);
});

test('troca de atividade grava respostas da sessão antes de pausar', async () => {
  const helper = extractBetween(app, 'async function pauseRunningActivityForTaskSwitch()', 'async function createActivityFromIds');
  const events = [];
  const storedAnswers = [];
  const storedActivities = [];
  const active = {
    id: 'activity-a', status: 'running', title: 'Sessão aberta',
    questionIds: ['q1', 'q2'], startedAt: '2026-12-28T12:00:00.000Z',
    activeSince: '2026-12-28T12:00:00.000Z', elapsedSecs: 20
  };
  const state = {
    db: {}, currentActivity: { ...active }, activityTimer: 123,
    intervalCorrectionPromise: null,
    activityAnswers: new Map([
      ['q1', { response: 'B', markedForReview: true, highlights: [{ start: 2, end: 6, color: 'gold' }] }],
      ['q2', { response: 'C', highlights: [{ start: 0, end: 3, color: 'blue' }] }]
    ]),
    data: { activities: [{ ...active }], answers: [] }
  };
  const context = {
    state,
    console,
    getAll: async () => [{ ...active }],
    activityElapsedSeconds: () => 77,
    clearInterval: () => events.push('clear-interval'),
    writeBatch: async (_db, payload) => {
      events.push('write-answers');
      storedAnswers.push(...payload.answers.map(item => ({ ...item })));
    },
    syncAnswerCache: record => {
      const old = state.data.answers.find(item => item.id === record.id);
      if (old) Object.assign(old, record); else state.data.answers.push(record);
    },
    nowISO: () => '2026-12-28T15:00:00.000Z',
    putRecord: async (_db, store, record) => {
      events.push(`write-${store}`);
      if (store === 'activities') storedActivities.push({ ...record });
    },
    unbindActivityNavigationSync: () => events.push('unbind-navigation'),
    scheduleCommandDedupCleanup: () => events.push('schedule-command-cleanup'),
    toast: message => events.push(`toast:${message}`)
  };
  vm.runInNewContext(`${helper}\nglobalThis.pauseIt = pauseRunningActivityForTaskSwitch;`, context);
  const paused = await context.pauseIt();
  assert.equal(paused.status, 'paused');
  assert.equal(paused.elapsedSecs, 77);
  assert.equal(storedAnswers.length, 2);
  assert.deepEqual(storedAnswers.map(item => item.questionId).sort(), ['q1', 'q2']);
  assert.equal(storedAnswers.find(item => item.questionId === 'q1').markedForReview, true);
  assert.equal(storedAnswers.find(item => item.questionId === 'q1').highlights[0].color, 'gold');
  assert.ok(events.indexOf('write-answers') < events.indexOf('write-activities'));
  assert.equal(state.currentActivity, null);
  assert.equal(state.activityAnswers.size, 0);
  assert.equal(state.data.activities[0].status, 'paused');
});

test('contador considera marcações únicas da atividade atual e não mistura outras sessões', () => {
  const fn = extractBetween(app, 'function markedQuestionCount(activity = state.currentActivity)', 'function updateMarkedQuestionCounter');
  const state = {
    currentActivity: { id: 'activity-a', questionIds: ['q1', 'q2', 'q3'] },
    data: { answers: [
      { id: 'activity-a::q1', markedForReview: true },
      { activityId: 'activity-a', questionId: 'q2', markedForReview: false },
      { activityId: 'activity-b', questionId: 'q3', markedForReview: true },
      { activityId: 'activity-a', questionId: 'outside', markedForReview: true }
    ] },
    activityAnswers: new Map([
      ['q1', { markedForReview: true }],
      ['q2', { markedForReview: true }],
      ['q3', { markedForReview: true }]
    ])
  };
  const helpers = extractBetween(app, 'function answerActivityId(', 'function completedAnswers');
  const context = { state };
  vm.runInNewContext(`${helpers}\n${fn}\nglobalThis.countMarks = markedQuestionCount;`, context);
  assert.equal(context.countMarks(), 3);
  assert.equal(context.countMarks({ id: 'activity-b', questionIds: ['q3'] }), 1);
});

test('sessões e desempenho reconhecem respostas legadas sem activityId', async () => {
  const helpers = extractBetween(app, 'function answerActivityId(', 'function completedAnswers');
  const loader = extractBetween(app, 'async function loadActivityAnswers(activityId)', 'function syncAnswerCache');
  const state = { data: { answers: [
    { id: 'activity-a::q1', response: 'B', markedForReview: true },
    { id: 'activity-b::q2', response: 'C', markedForReview: true }
  ] }, activityAnswers: new Map() };
  const context = { state };
  vm.runInNewContext(`${helpers}\n${loader}\nglobalThis.loadAnswers = loadActivityAnswers;`, context);
  await context.loadAnswers('activity-a');
  assert.equal(state.activityAnswers.size, 1);
  assert.equal(state.activityAnswers.get('q1').markedForReview, true);
  assert.match(app, /const activityId = answerActivityId\(answer\)/);
  assert.match(app, /completedIds\.has\(answerActivityId\(answer\)\)/);
});

test('retomar atividade salva também pausa automaticamente a sessão aberta', () => {
  const resume = extractBetween(app, 'async function resumeSavedActivity(id)', 'async function deleteSavedActivity');
  assert.match(resume, /await pauseRunningActivityForTaskSwitch\(\)/);
  assert.doesNotMatch(resume, /Salve ou conclua a atividade aberta/);
});

test('criação de tarefas de pacote e prova ENEM passa pelo salvamento automático', () => {
  const pending = extractBetween(app, 'async function createPendingTaskFromIds', 'async function startPendingTask');
  const create = extractBetween(app, 'async function createActivityFromIds', 'async function createReviewActivity');
  const enem = extractBetween(app, 'async function createEnemExamTasks', 'function renderActivityBuilder');
  const start = extractBetween(app, 'async function startPendingTask', 'async function deletePendingTask');
  assert.match(pending, /await pauseRunningActivityForTaskSwitch\(\)/);
  assert.match(create, /await pauseRunningActivityForTaskSwitch\(\)/);
  assert.match(enem, /await pauseRunningActivityForTaskSwitch\(\)/);
  assert.match(start, /await pauseRunningActivityForTaskSwitch\(\)/);
});

test('confirmações deixaram de usar prompts nativos do navegador', () => {
  assert.doesNotMatch(app, /\b(?:confirm|alert|prompt)\s*\(/);
  assert.match(app, /function confirmDialog\(/);
  assert.match(app, /classList\.add\('confirmation-modal'\)/);
  assert.match(css, /\.confirmation-modal/);
  assert.match(css, /\.confirmation-content/);
  assert.match(app, /data-action="resolve-confirmation"/);
});

test('versão 1.15.0 está alinhada no shell e no service worker', () => {
  assert.match(html, /app\.js\?v=1\.15\.0/);
  assert.match(html, /app\.css\?v=1\.15\.0/);
  assert.match(sw, /v1\.15\.0/);
});
