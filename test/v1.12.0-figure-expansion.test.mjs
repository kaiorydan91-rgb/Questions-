import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const importer = readFileSync(new URL('../js/importer.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../SCHEMA_PACOTE.md', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

function getRenderers() {
  const start = app.indexOf('function svgText(');
  const end = app.indexOf('function normalizeLocalContentBlocks', start);
  assert.ok(start >= 0 && end > start);
  const context = {
    escapeHTML: value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),
    safeAttr: value => String(value ?? '').replaceAll('&','&amp;').replaceAll('"','&quot;')
  };
  runInNewContext(app.slice(start, end) + '\nglobalThis.renderers = { renderNativeChart, renderNativePlot, renderNativeGeometry, renderNativeDiagram, renderNativeChemistry };', context);
  return context.renderers;
}

test('gráficos estatísticos aceitam múltiplas séries e preservam o formato simples', () => {
  const renderers = getRenderers();
  const grouped = renderers.renderNativeChart({ spec: {
    chartType: 'bar', title: 'Comparação',
    series: [
      { name: '2025', data: [{ label: 'A', value: 10 }, { label: 'B', value: 12 }] },
      { name: '2026', data: [{ label: 'A', value: 14 }, { label: 'B', value: 9 }] }
    ]
  } });
  assert.match(grouped, /Comparação/);
  assert.match(grouped, /2025/);
  assert.match(grouped, /2026/);
  assert.match(grouped, /<rect/);
  const legacy = renderers.renderNativeChart({ spec: { chartType: 'line', data: [{ label: 'A', value: 2 }, { label: 'B', value: 4 }] } });
  assert.match(legacy, /<path/);
  assert.doesNotMatch(`${grouped}${legacy}`, /NaN|undefined/);
});

test('plano cartesiano gera curva polinomial sem executar expressões externas', () => {
  const renderers = getRenderers();
  const output = renderers.renderNativePlot({ spec: {
    title: 'Parábola', xAxis: { min: -4, max: 4 }, yAxis: { min: -2, max: 18 },
    series: [{ name: 'f(x)', coefficients: [1, 0, 0], samples: 80 }]
  } });
  assert.match(output, /<svg/);
  assert.match(output, /<path[^>]+d="M[^\"]+L/);
  assert.match(output, /f\(x\)/);
  assert.doesNotMatch(output, /NaN|undefined|javascript:/i);
});

test('geometria ampliada e diagramas com setas são renderizados', () => {
  const renderers = getRenderers();
  const geometry = renderers.renderNativeGeometry({ spec: { shapes: [
    { type: 'ellipse', cx: 200, cy: 180, rx: 60, ry: 30 },
    { type: 'rect', x: 300, y: 100, width: 120, height: 80 }
  ] } });
  assert.match(geometry, /<ellipse/);
  assert.match(geometry, /<rect/);
  const diagram = renderers.renderNativeDiagram({ spec: {
    nodes: [{ id: 'a', x: 100, y: 160, label: 'Entrada' }, { id: 'b', x: 350, y: 160, label: 'Saída' }],
    edges: [{ from: 'a', to: 'b', directed: true, label: 'processo' }]
  } });
  assert.match(diagram, /marker-end="url\(#diagram-arrow\)"/);
  assert.match(diagram, /processo/);
});

test('validação e documentação descrevem os novos formatos e os limites seguros', () => {
  assert.match(importer, /spec\.data ou spec\.series\[\]\.data/);
  assert.match(importer, /coeficientes polinomiais válidos/);
  assert.match(importer, /usa um tipo não reconhecido/);
  assert.match(schema, /coefficients/);
  assert.match(schema, /mais de uma série/);
  assert.match(schema, /sem executar código/);
  assert.match(readme, /1\.15\.0/);
});

test('importador aceita figuras vetoriais completas nas alternativas e sinaliza dados inválidos', async () => {
  const { prepareQuestionImport } = await import('../js/importer.js');
  const fakeDb = {
    transaction() {
      const tx = {
        objectStore() {
          return { getAll() {
            const request = { result: [] };
            setTimeout(() => request.onsuccess?.(), 0);
            return request;
          } };
        }
      };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    }
  };
  const prepare = async question => prepareQuestionImport(fakeDb, {
    size: 0,
    name: 'figuras.json',
    text: async () => JSON.stringify({ schemaVersion: '3.0.0', packageId: 'package-figures', questions: [question] })
  });
  const base = {
    id: 'MAT-3-001', area: 'Exatas', subject: 'Matemática', primaryTopic: 'Funções',
    type: 'multiple_choice', statement: 'Analise as representações.',
    alternatives: { A: 'Primeira', B: 'Segunda', C: 'Terceira' }, answer: 'B'
  };
  const valid = await prepare({
    ...base,
    alternativeContent: {
      A: [{ type: 'chart', spec: { chartType: 'bar', series: [{ name: 'A', data: [{ label: 'x', value: 2 }] }, { name: 'B', data: [{ label: 'x', value: 3 }] }] } }],
      B: [{ type: 'plot', spec: { xAxis: { min: -2, max: 2 }, yAxis: { min: -1, max: 5 }, series: [{ name: 'f(x)', coefficients: [1, 0, 1] }] } }]
    }
  });
  assert.equal(valid.incomplete.length, 0);
  assert.equal(valid.questions[0].alternativeContent.B[0].type, 'plot');

  const invalid = await prepare({
    ...base,
    alternativeContent: {
      A: [{ type: 'chart', spec: { chartType: 'unknown', series: [{ name: 'Sem dados', data: [] }] } }],
      B: [{ type: 'chemistry', spec: { atoms: [{ id: 'C1', element: 'C', x: 10, y: 10 }], bonds: [{ from: 'C1', to: 'H1', order: 5 }] } }]
    }
  });
  assert.ok(invalid.incomplete.length > 0);
  const issues = invalid.incomplete[0].issues.join(' ');
  assert.match(issues, /precisa de spec.data ou spec.series/);
  assert.match(issues, /tipo não reconhecido/);
  assert.match(issues, /precisa conter até 200 átomos/);
});

test('contador de questões marcadas combina o banco e a sessão atual sem contar outras atividades', () => {
  const start = app.indexOf('function markedQuestionCount(');
  const end = app.indexOf('\nfunction updateMarkedQuestionCounter', start);
  assert.ok(start >= 0 && end > start);
  const state = {
    currentActivity: { id: 'activity-A', questionIds: ['q1','q2','q3','q4'] },
    data: { answers: [
      { activityId: 'activity-A', questionId: 'q1', markedForReview: true },
      { activityId: 'activity-A', questionId: 'q2', markedForReview: false },
      { activityId: 'activity-B', questionId: 'q3', markedForReview: true }
    ] },
    activityAnswers: new Map([
      ['q2', { activityId: 'activity-A', questionId: 'q2', markedForReview: true }],
      ['q4', { activityId: 'activity-A', questionId: 'q4', markedForReview: true }]
    ])
  };
  const helpersStart = app.indexOf('function answerActivityId(');
  const helpersEnd = app.indexOf('\nfunction completedAnswers', helpersStart);
  assert.ok(helpersStart >= 0 && helpersEnd > helpersStart);
  const count = new Function('state', `${app.slice(helpersStart, helpersEnd)}\n${app.slice(start, end)}\nreturn markedQuestionCount;`)(state);
  assert.equal(count(), 3);
  assert.equal(count({ id: 'activity-B', questionIds: ['q3'] }), 1);
});
