import test from 'node:test';
import assert from 'node:assert/strict';
import { selectStrategicEnemUnits, orderStrategicEnemUnits, normalizeSelectedEnemAreas } from '../js/enem-strategy.js';

const subjectFor = question => question.subject;
let sequence = 0;
function q(area, subject, primaryTopic, difficulty = 'Média', visual = false, extra = {}) {
  const id = `T-${++sequence}`;
  return {
    id, area, subject, primaryTopic, difficulty,
    ...(visual ? { images: [{ assetId: `img-${id}` }] } : {}),
    skills: [`H${(sequence % 8) + 1}`],
    source: { name: `Prova ${sequence % 4}`, exam: `Caderno ${sequence % 4}`, year: 2023 + (sequence % 3) },
    ...extra
  };
}
function makePool(area, entries, perTopic = 15) {
  const result = [];
  for (const [subject, topic] of entries) {
    for (let i = 0; i < perTopic; i++) {
      const phase = i % 10;
      const difficulty = phase < 3 ? 'Fácil' : phase < 8 ? 'Média' : 'Difícil';
      result.push(q(area, subject, topic, difficulty, i % 3 === 0));
    }
  }
  return result;
}
function units(questions) {
  const map = new Map();
  for (const question of questions) {
    const key = question.textBaseId ? `base:${question.textBaseId}` : `q:${question.id}`;
    if (!map.has(key)) map.set(key, { key, questions: [], shared: Boolean(question.textBaseId) });
    map.get(key).questions.push(question);
  }
  return [...map.values()];
}
function actualSubjectCounts(selected) {
  const counts = {};
  for (const item of selected) for (const question of item.questions) counts[question.subject] = (counts[question.subject] || 0) + 1;
  return counts;
}

test('Humanas segue pesos históricos de matérias e fecha exatamente 45', () => {
  const pool = makePool('Ciências Humanas', [
    ['Geografia', 'Meio Ambiente'], ['História', 'História Contemporânea'],
    ['Filosofia', 'Filosofia Antiga'], ['Sociologia', 'Cultura e Identidade']
  ], 35);
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  assert.ok(plan);
  const count = plan.units.reduce((sum, unit) => sum + unit.questions.length, 0);
  assert.equal(count, 45);
  const subjects = actualSubjectCounts(plan.units);
  assert.equal(subjects.Geografia, 17);
  assert.equal(subjects.História, 14);
  assert.equal(subjects.Filosofia, 7);
  assert.equal(subjects.Sociologia, 7);
});

test('Natureza usa distribuição planejada entre Biologia, Física e Química', () => {
  const pool = makePool('Ciências da Natureza', [
    ['Biologia', 'Ecologia'], ['Física', 'Eletricidade'], ['Química', 'Química Orgânica']
  ], 35);
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências da Natureza', getSubject: subjectFor });
  assert.ok(plan);
  const subjects = actualSubjectCounts(plan.units);
  assert.equal(plan.report.selected, 45);
  assert.equal(subjects.Biologia, 18);
  assert.equal(subjects.Física, 14);
  assert.equal(subjects.Química, 13);
});

test('Matemática prioriza assuntos recorrentes sem abandonar os demais', () => {
  const pool = makePool('Exatas', [
    ['Matemática', 'Razão e Proporção'], ['Matemática', 'Estatística'],
    ['Matemática', 'Geometria Espacial'], ['Matemática', 'Função do 1º Grau'],
    ['Matemática', 'Trigonometria'], ['Matemática', 'Matemática Básica']
  ], 18);
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Exatas', getSubject: subjectFor });
  assert.ok(plan);
  assert.equal(plan.report.selected, 45);
  assert.ok((plan.report.topics['Razão e Proporção'] || 0) > (plan.report.topics.Trigonometria || 0));
  assert.ok((plan.report.topics.Estatística || 0) > (plan.report.topics.Trigonometria || 0));
  assert.ok(Object.keys(plan.report.topics).length >= 4);
});

test('Linguagens pode montar os segmentos de 5 Inglês e 40 demais matérias', () => {
  const english = makePool('Linguagens', [['Inglês', 'Interpretação em Inglês']], 10);
  const other = makePool('Linguagens', [
    ['Português', 'Interpretação de Texto'], ['Literatura', 'Análise de Texto Literário'],
    ['Artes', 'História da Arte'], ['Educação Física', 'Saúde e Qualidade de Vida']
  ], 20);
  const englishPlan = selectStrategicEnemUnits(units(english), 5, { area: 'Linguagens', getSubject: subjectFor });
  const otherPlan = selectStrategicEnemUnits(units(other), 40, { area: 'Linguagens', getSubject: subjectFor });
  assert.ok(englishPlan && otherPlan);
  assert.equal(englishPlan.report.selected, 5);
  assert.equal(otherPlan.report.selected, 40);
  assert.equal(actualSubjectCounts(englishPlan.units).Inglês, 5);
  assert.equal(actualSubjectCounts(otherPlan.units).Inglês || 0, 0);
});

test('mantém grupos de texto-base completos e não ultrapassa nem reduz o alvo', () => {
  const pool = makePool('Exatas', [['Matemática', 'Razão e Proporção']], 50);
  const grouped = pool.slice(0, 3).map((question, index) => ({ ...question, textBaseId: 'BASE-1', sourceQuestionNumber: index + 1 }));
  const candidates = [...grouped, ...pool.slice(3)];
  const plan = selectStrategicEnemUnits(units(candidates), 45, { area: 'Exatas', getSubject: subjectFor });
  assert.ok(plan);
  assert.equal(plan.report.selected, 45);
  const selectedIds = new Set(plan.units.flatMap(unit => unit.questions.map(question => question.id)));
  const groupCount = grouped.filter(question => selectedIds.has(question.id)).length;
  assert.ok(groupCount === 0 || groupCount === 3);
});

test('ordena com alternância de matérias e tópicos quando há opções', () => {
  const pool = makePool('Ciências Humanas', [
    ['Geografia', 'Meio Ambiente'], ['Geografia', 'Geopolítica'],
    ['História', 'História Contemporânea'], ['História', 'História Moderna'],
    ['Filosofia', 'Filosofia Antiga'], ['Sociologia', 'Cidadania e Direitos']
  ], 12);
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  const ordered = orderStrategicEnemUnits(plan.units, { area: 'Ciências Humanas', getSubject: subjectFor });
  let sameTopicAdjacent = 0;
  for (let i = 1; i < ordered.length; i++) {
    const current = ordered[i].questions[0].primaryTopic;
    const previous = ordered[i - 1].questions[0].primaryTopic;
    if (current === previous) sameTopicAdjacent++;
  }
  assert.ok(sameTopicAdjacent < ordered.length / 3);
});

test('o mesmo banco e os mesmos filtros geram a mesma seleção, sem sorteio', () => {
  const pool = makePool('Ciências Humanas', [
    ['Geografia', 'Meio Ambiente'], ['História', 'História Contemporânea'],
    ['Filosofia', 'Ética e Moral'], ['Sociologia', 'Cidadania e Direitos']
  ], 40);
  const first = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  const second = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  const ids = plan => plan.units.flatMap(unit => unit.questions.map(question => question.id)).sort();
  assert.deepEqual(ids(first), ids(second));
});

test('mantém 45 por área e fecha provas reduzidas ou completas em múltiplos de 45', () => {
  const areaPools = [
    ['Linguagens', [['Português', 'Interpretação de Texto'], ['Literatura', 'Literatura Brasileira'], ['Artes', 'História da Arte'], ['Educação Física', 'Saúde e Qualidade de Vida'], ['Inglês', 'Interpretação em Inglês']]],
    ['Ciências Humanas', [['Geografia', 'Meio Ambiente'], ['História', 'História Contemporânea'], ['Filosofia', 'Filosofia Antiga'], ['Sociologia', 'Cultura e Identidade']]],
    ['Ciências da Natureza', [['Biologia', 'Ecologia'], ['Física', 'Eletricidade'], ['Química', 'Química Orgânica']]],
    ['Exatas', [['Matemática', 'Razão e Proporção'], ['Matemática', 'Estatística'], ['Matemática', 'Geometria Espacial']]]
  ];
  const selectedAreas = areaPools.map(([area, entries]) => {
    const pool = makePool(area, entries, 20);
    const plan = selectStrategicEnemUnits(units(pool), 45, { area, getSubject: subjectFor });
    assert.ok(plan, `${area} precisa fechar 45 questões`);
    assert.equal(plan.report.selected, 45);
    return plan.report.selected;
  });
  for (const areaCount of [1, 2, 3, 4]) {
    assert.equal(selectedAreas.slice(0, areaCount).reduce((sum, count) => sum + count, 0), areaCount * 45);
  }
});

test('reconhece gráficos e imagens estruturados dentro das alternativas', () => {
  const pool = [];
  for (let i = 0; i < 80; i++) {
    const question = q('Ciências Humanas', 'Geografia', 'Meio Ambiente', i % 10 < 3 ? 'Fácil' : i % 10 < 8 ? 'Média' : 'Difícil');
    if (i % 2 === 0) question.alternativeContent = { A: [{ type: 'chart', title: 'Gráfico' }] };
    pool.push(question);
  }
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  assert.ok(plan);
  assert.equal(plan.report.targets.visual, 18);
  assert.ok(plan.report.visual >= 18 && plan.report.visual <= 20);
});

test('assuntos fora do perfil continuam elegíveis e aparecem individualmente no relatório', () => {
  const pool = makePool('Ciências Humanas', [
    ['Geografia', 'Cartografia Avançada'], ['Geografia', 'Geografia Regional'],
    ['História', 'Historiografia'], ['História', 'História Local'],
    ['Filosofia', 'Filosofia da Linguagem'], ['Sociologia', 'Movimentos Sociais']
  ], 12);
  const plan = selectStrategicEnemUnits(units(pool), 45, { area: 'Ciências Humanas', getSubject: subjectFor });
  assert.ok(plan);
  assert.equal(plan.report.selected, 45);
  assert.ok(Object.keys(plan.report.topics).some(topic => topic === 'Cartografia Avançada'));
  assert.ok(Object.keys(plan.report.topics).some(topic => topic === 'Movimentos Sociais'));
});


test('prova ENEM usa somente as áreas marcadas e não seleciona todas automaticamente', () => {
  const order = ['Linguagens', 'Ciências Humanas', 'Ciências da Natureza', 'Exatas'];
  assert.deepEqual(normalizeSelectedEnemAreas([], order), []);
  assert.deepEqual(normalizeSelectedEnemAreas(['Ciências Humanas'], order), ['Ciências Humanas']);
  assert.deepEqual(normalizeSelectedEnemAreas(['Exatas', 'Linguagens'], order), ['Linguagens', 'Exatas']);
});
