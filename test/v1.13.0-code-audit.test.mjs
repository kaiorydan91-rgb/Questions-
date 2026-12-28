import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
const importerSource = readFileSync(new URL('../js/importer.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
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

function fakeDb(records = {}) {
  return {
    transaction() {
      const tx = {
        objectStore(name) {
          return { getAll() {
            const request = { result: records[name] || [] };
            setTimeout(() => request.onsuccess?.(), 0);
            return request;
          } };
        }
      };
      setTimeout(() => tx.oncomplete?.(), 0);
      return tx;
    }
  };
}

function jsonFile(pkg) {
  const text = JSON.stringify(pkg);
  return { size: new TextEncoder().encode(text).length, name: 'audit.json', text: async () => text };
}

const baseQuestion = {
  id: 'Q-AUDIT-001', area: 'Exatas', subject: 'Matemática', primaryTopic: 'Leitura de gráficos',
  type: 'multiple_choice', statement: 'Analise a representação.',
  alternatives: { A: 'Primeira', B: 'Segunda', C: 'Terceira' }, answer: 'B'
};

async function prepare(question, db = fakeDb()) {
  const { prepareQuestionImport } = await import('../js/importer.js');
  return prepareQuestionImport(db, jsonFile({ schemaVersion: '3.0.0', packageId: 'package-audit', questions: [question] }));
}

test('não há declarações duplicadas de renderizadores que sobrescrevam implementações', () => {
  for (const name of ['renderNativeChemistry', 'renderLegacyFigure']) {
    const matches = app.match(new RegExp(`^function ${name}\\(`, 'gm')) || [];
    assert.equal(matches.length, 1, `${name} deve ter exatamente uma implementação`);
  }
});

test('estrutura química mantém título, carga e rótulo do átomo', () => {
  const renderers = getRenderers();
  const output = renderers.renderNativeChemistry({ spec: {
    title: 'Estrutura teste',
    atoms: [{ id: 'C1', element: 'C', x: 180, y: 170, label: 'carbono', charge: '+' }, { id: 'O1', element: 'O', x: 300, y: 170 }],
    bonds: [{ from: 'C1', to: 'O1', order: 2 }]
  } });
  assert.match(output, /Estrutura teste/);
  assert.match(output, /carbono/);
  assert.match(output, />\+<\/text>/);
  assert.match(output, /stroke-width="2.5"/);
});

test('importador mantém compatibilidade com blocos legados de gráfico e diagrama em imagem', async () => {
  const png = new Blob([new Uint8Array([0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A])], { type: 'image/png' });
  const db = fakeDb({
    assets: [{ id: 'legacy-asset', fileName: 'legacy.png', mimeType: 'image/png', size: png.size }],
    assetBlobs: [{ id: 'legacy-asset', blob: png, type: 'image/png' }]
  });
  const mixed = {
    ...baseQuestion,
    images: [{ id: 'legacy-asset', file: 'legacy.png' }],
    content: [{ type: 'chart', assetId: 'legacy-asset' }, { type: 'diagram', assetId: 'legacy-asset' }]
  };
  const draft = await prepare(mixed, db);
  assert.equal(draft.incomplete.length, 0, draft.incomplete[0]?.issues.join('; '));
});

test('blocos químicos textuais e MathML não são confundidos com estruturas moleculares', async () => {
  const formula = await prepare({ ...baseQuestion, content: [{ type: 'chemistry', formula: 'H_2O', label: 'Água' }] });
  assert.equal(formula.incomplete.length, 0, formula.incomplete[0]?.issues.join('; '));
  const mathml = await prepare({ ...baseQuestion, content: [{ type: 'chemistry', mathml: '<math><mi>H</mi><mn>2</mn><mi>O</mi></math>' }] });
  assert.equal(mathml.incomplete.length, 0, mathml.incomplete[0]?.issues.join('; '));
});

test('importador sinaliza figuras nativas vazias, séries incompatíveis e pizza negativa', async () => {
  const emptyGeometry = await prepare({ ...baseQuestion, content: [{ type: 'geometry', spec: { shapes: [] } }] });
  assert.ok(emptyGeometry.incomplete.length > 0);
  const emptyDiagram = await prepare({ ...baseQuestion, content: [{ type: 'diagram', spec: { nodes: [], edges: [] } }] });
  assert.ok(emptyDiagram.incomplete.length > 0);
  const mismatched = await prepare({ ...baseQuestion, content: [{ type: 'chart', spec: { chartType: 'bar', series: [
    { name: 'A', data: [{ label: 'Jan', value: 1 }, { label: 'Fev', value: 2 }] },
    { name: 'B', data: [{ label: 'Fev', value: 3 }] }
  ] } }] });
  assert.ok(mismatched.incomplete.length > 0);
  const negativePie = await prepare({ ...baseQuestion, content: [{ type: 'chart', spec: { chartType: 'pie', data: [{ label: 'A', value: -1 }, { label: 'B', value: 4 }] } }] });
  assert.ok(negativePie.incomplete.length > 0);
});

test('pontos de dispersão em tuplas são renderizados e tabela inválida é rejeitada', async () => {
  const renderers = getRenderers();
  const output = renderers.renderNativeChart({ spec: { chartType: 'scatter', data: [[2, 5], [2, 7]] } });
  assert.match(output, /<circle/);
  assert.doesNotMatch(output, /NaN|undefined/);
  await assert.rejects(
    () => prepare({ ...baseQuestion, content: [{ type: 'table', headers: ['A'], rows: ['linha inválida'] }] }),
    /300 linhas e 30 colunas/
  );
});

test('cache offline inclui todas as dependências versionadas do importador', () => {
  assert.match(index, /app\.js\?v=1\.15\.0/);
  assert.match(sw, /\.\/js\/db\.js\?v=1\.15\.0/);
  assert.match(sw, /\.\/js\/command-deduplicator\.js\?v=1\.15\.0/);
  assert.match(sw, /\.\/js\/zip\.js\?v=1\.15\.0/);
  assert.match(importerSource, /from '\.\/db\.js\?v=1\.15\.0'/);
  assert.match(importerSource, /from '\.\/zip\.js\?v=1\.15\.0'/);
  assert.match(sw, /cache\.match\('\.\/index\.html'\)/);
  assert.doesNotMatch(sw, /cached \|\| caches\.match\('\.\/index\.html'\)/);
});

test('documentação descreve o Schema 3.0.0 como formato principal atual', () => {
  assert.match(readme, /schemaVersion: \"3\.0\.0\"/);
  assert.match(readme, /versão 1\.15\.0/);
});


test('figuras têm limites de complexidade e conteúdo aninhado tem profundidade controlada', async () => {
  const largeChart = await prepare({ ...baseQuestion, content: [{ type: 'chart', spec: { chartType: 'line', data: Array.from({ length: 5001 }, (_, i) => ({ label: String(i), value: i })) } }] });
  assert.ok(largeChart.incomplete[0]?.issues.some(issue => issue.includes('5.000 pontos')));
  const tooManySeries = await prepare({ ...baseQuestion, content: [{ type: 'chart', spec: { chartType: 'bar', series: Array.from({ length: 13 }, (_, i) => ({ name: `S${i}`, data: [{ label: 'A', value: i + 1 }] })) } }] });
  assert.ok(tooManySeries.incomplete[0]?.issues.some(issue => issue.includes('12 séries')));
  const highDegree = await prepare({ ...baseQuestion, content: [{ type: 'plot', spec: { series: [{ coefficients: Array(13).fill(1) }] } }] });
  assert.ok(highDegree.incomplete[0]?.issues.some(issue => issue.includes('12 coeficientes')));
  let nested = { type: 'paragraph', text: 'fundo' };
  for (let i = 0; i < 30; i++) nested = { type: 'command', children: [nested] };
  await assert.rejects(() => prepare({ ...baseQuestion, content: [nested] }), /limite de 24 níveis/);
});

test('ZIP criado pelo exportador pode ser reaberto e caminhos perigosos são rejeitados', async () => {
  const { writeZip, readZip } = await import('../js/zip.js');
  const archive = await writeZip([
    { name: 'package.json', data: JSON.stringify({ schemaVersion: '3.0.0' }) },
    { name: 'images/chart.txt', data: 'gráfico com acentuação: função e área' }
  ]);
  const files = await readZip(archive);
  assert.equal(files.size, 2);
  assert.equal(await files.get('images/chart.txt').text(), 'gráfico com acentuação: função e área');
  await assert.rejects(() => writeZip([{ name: '../outside.txt', data: 'x' }]), /caminho que tenta sair/);
  const damaged = new Uint8Array(await archive.arrayBuffer());
  damaged[30 + 'package.json'.length] ^= 1;
  await assert.rejects(() => readZip(new Blob([damaged])), /integridade/);
});

test('gráfico circular inválido não transforma valores negativos em fatias zero silenciosamente', () => {
  const output = getRenderers().renderNativeChart({ spec: { chartType: 'pie', data: [{ label: 'A', value: -1 }, { label: 'B', value: 2 }] } });
  assert.match(output, /não aceitam valores negativos/);
});


test('leitor de ZIP aceita arquivos compactados pelo método DEFLATE', async () => {
  const { readZip } = await import('../js/zip.js');
  const compressedZipBase64 = 'UEsDBBQAAAAIAASFiV22BCjPKQAAACgAAAANAAAAbWFuaWZlc3QuanNvbqtWKk7OSM1NDEstKs7Mz1OyUjLWM9AzUNJRKixNLS4BChUrWUXH1gIAUEsDBBQAAAAIAASFiV2XZbqmIQAAAB8AAAARAAAAaW1hZ2VzL2ZpZ3VyZS50eHRLzs8rST28KyVfoSCxKFEhJbU4OT+3IDG5JPHw8sOL8wFQSwECFAMUAAAACAAEhYldtgQozykAAAAoAAAADQAAAAAAAAAAAAAAgAEAAAAAbWFuaWZlc3QuanNvblBLAQIUAxQAAAAIAASFiV2XZbqmIQAAAB8AAAARAAAAAAAAAAAAAACAAVQAAABpbWFnZXMvZmlndXJlLnR4dFBLBQYAAAAAAgACAHoAAACkAAAAAAA=';
  const bytes = Buffer.from(compressedZipBase64, 'base64');
  const files = await readZip(new Blob([bytes]));
  assert.equal(files.size, 2);
  assert.equal(await files.get('images/figure.txt').text(), 'conteúdo para descompactação');
});


test('Service Worker reserva o fallback HTML para navegação, não para JS ou CSS', () => {
  assert.match(sw, /if \(request\.mode === 'navigate'\)\s*\{\s*const fallback = await cache\.match\('\.\/index\.html'\)/);
  assert.match(sw, /return Response\.error\(\)/);
  assert.doesNotMatch(sw, /cached \|\| cache\.match\('\.\/index\.html'\)/);
});


test('geometria, diagramas, química e tabelas recusam estruturas acima dos limites', async () => {
  const geometry = await prepare({ ...baseQuestion, content: [{ type: 'geometry', spec: { shapes: Array.from({ length: 201 }, () => ({ type: 'circle', cx: 10, cy: 10, r: 5 })) } }] });
  assert.ok(geometry.incomplete[0]?.issues.some(issue => issue.includes('200 formas')));
  const diagram = await prepare({ ...baseQuestion, content: [{ type: 'diagram', spec: { nodes: Array.from({ length: 201 }, (_, i) => ({ id: `n${i}`, x: i, y: i })), edges: [] } }] });
  assert.ok(diagram.incomplete[0]?.issues.some(issue => issue.includes('200 nós')));
  const chemistry = await prepare({ ...baseQuestion, content: [{ type: 'chemistry', spec: { atoms: Array.from({ length: 201 }, (_, i) => ({ id: `C${i}`, element: 'C', x: i, y: i })), bonds: [] } }] });
  assert.ok(chemistry.incomplete[0]?.issues.some(issue => issue.includes('200 átomos')));
  await assert.rejects(() => prepare({ ...baseQuestion, content: [{ type: 'table', rows: Array.from({ length: 301 }, () => ['A']) }] }), /300 linhas/);
  await assert.rejects(() => prepare({ ...baseQuestion, content: Array.from({ length: 501 }, () => ({ type: 'paragraph', text: 'x' })) }), /500 blocos/);
});
