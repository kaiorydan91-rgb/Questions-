import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const importer = readFileSync(new URL('../js/importer.js', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../SCHEMA_PACOTE.md', import.meta.url), 'utf8');
const model = JSON.parse(readFileSync(new URL('../MODELO_PACOTE.json', import.meta.url), 'utf8'));

test('schema 3.0.0 é exportado e aceito em JSON e ZIP', () => {
  assert.equal(model.schemaVersion, '3.0.0');
  assert.match(importer, /'3\.0', '3\.0\.0'/);
  assert.match(importer, /jsonCandidates[\s\S]*3\.0\.0/);
  assert.match(app, /schemaVersion: '3\.0\.0'/);
});

test('figuras nativas possuem renderizadores sem aceitar SVG ou JavaScript arbitrário', () => {
  for (const fn of ['renderNativeChart','renderNativePlot','renderNativeGeometry','renderNativeDiagram','renderNativeChemistry']) assert.ok(app.includes(`function ${fn}(`));
  assert.match(app, /type === 'plot'.*renderNativePlot/);
  assert.match(app, /type === 'geometry'.*renderNativeGeometry/);
  assert.match(app, /type === 'chemistry'[\s\S]*?renderNativeChemistry/);
  assert.doesNotMatch(app, /innerHTML\s*=\s*block\.spec/);
});

test('alternativas aceitam blocos nativos e o editor permite editar alternativeContent', () => {
  assert.match(importer, /normalizeAlternativeBlocks/);
  assert.match(app, /question\.alternativeContent\?\.\[letter\]/);
  assert.match(app, /name="alternativeContent"/);
  assert.match(app, /normalizeLocalContentBlocks/);
  assert.match(app, /Imagens originais das alternativas/);
});

test('validação confere os dados mínimos das figuras', () => {
  assert.match(importer, /O gráfico .* precisa de spec\.data/);
  assert.match(importer, /gráfico cartesiano .* até 12 séries/);
  assert.match(importer, /estrutura química .* precisa conter até 200 átomos/);
});

test('documentação descreve figuras vetoriais nas alternativas', () => {
  assert.match(schema, /Schema 3\.0\.0/);
  assert.match(schema, /Figuras dentro das alternativas/);
  assert.match(schema, /alternativeContent/);
});

test('renderizadores vetoriais produzem SVG para gráficos, curvas, geometria, diagramas e química', async () => {
  const { runInNewContext } = await import('node:vm');
  const start = app.indexOf('function svgText(');
  const end = app.indexOf('function normalizeLocalContentBlocks', start);
  assert.ok(start >= 0 && end > start);
  const context = {
    escapeHTML: value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    safeAttr: value => String(value ?? '').replaceAll('&','&amp;').replaceAll('"','&quot;')
  };
  runInNewContext(app.slice(start, end) + '\nglobalThis.renderers = { renderNativeChart, renderNativePlot, renderNativeGeometry, renderNativeDiagram, renderNativeChemistry };', context);
  const examples = [
    ['renderNativeChart', { spec: { chartType: 'bar', data: [{ label: 'A', value: -2 }, { label: 'B', value: 4 }] } }],
    ['renderNativeChart', { spec: { chartType: 'pie', data: [{ label: 'A', value: 3 }, { label: 'B', value: 7 }] } }],
    ['renderNativePlot', { spec: { xAxis: { min: -2, max: 2 }, yAxis: { min: -2, max: 2 }, series: [{ points: [[-2,-1],[0,0],[2,1]] }] } }],
    ['renderNativeGeometry', { spec: { shapes: [{ type: 'polygon', points: [[100,100],[200,100],[150,200]] }] } }],
    ['renderNativeDiagram', { spec: { nodes: [{ id: 'a', x: 100, y: 100 }, { id: 'b', x: 300, y: 100 }], edges: [{ from: 'a', to: 'b' }] } }],
    ['renderNativeChemistry', { spec: { atoms: [{ id: 'c', element: 'C', x: 100, y: 100 }, { id: 'o', element: 'O', x: 200, y: 100 }], bonds: [{ from: 'c', to: 'o', order: 2 }] } }]
  ];
  for (const [name, block] of examples) {
    const output = context.renderers[name](block);
    assert.match(output, /<svg[\s\S]*<\/svg>/);
    assert.doesNotMatch(output, /undefined|NaN/);
  }
});
