# Auditoria — Grafia Questions v1.10.1

## Escopo

Atualização incremental sobre a versão 1.10.0, focada na criação de provas ENEM a partir dos filtros do gerador de atividades.

## Alterações

- Quantidade dinâmica de 45 questões por área selecionada, com limite de 180 questões objetivas.
- Organização por dia: Linguagens + Ciências Humanas no primeiro; Ciências da Natureza + Exatas no segundo. Apenas os dias com áreas selecionadas geram tarefas pendentes.
- Filtros de áreas, matérias, assuntos e dificuldade mantidos. A semântica de área/matéria acompanha a seleção já usada no gerador comum.
- Inclusão da opção específica “Não repetir questões resolvidas”, que remove questões que já tenham uma resposta completa registrada, inclusive em atividades pausadas ou em andamento.
- Exclusão de questões que não sejam múltipla escolha A–E com gabarito válido, de Espanhol ou com indicadores de anulação/cancelamento.
- Na seleção integral da área de Linguagens, distribuição de cinco questões de Inglês e quarenta das demais matérias, mantendo Espanhol fora.
- Distribuição variada entre matérias; seleção exata por soma de unidades; preservação de grupos de texto-base. Unidades que atravessam áreas ou o corte Inglês/demais não entram na seleção, evitando divisão do texto compartilhado.
- Cronômetro alinhado aos tempos regulares de 2026: 330 minutos no primeiro dia e 300 no segundo, proporcional para uma única área do respectivo dia.
- Exibição do dia e das áreas na sessão, com separadores de 45 questões por área.

## Retrocompatibilidade

- Sem alteração de stores, versão estrutural do IndexedDB ou schema dos pacotes Grafia 2.0.0.
- Tarefas novas usam `activities`/`questionIds` e o fluxo de pendentes existente.
- Configurações `exam` adicionais são preservadas pelo normalizador atual; registros antigos continuam válidos.
- As atividades comuns e a opção “Incluir questões já resolvidas” do gerador comum permanecem independentes da nova opção de prova.

## Verificações

- Sintaxe dos módulos JavaScript verificada com `node --check`.
- Estrutura HTML analisada e IDs conferidos para evitar duplicidade.
- Links de versão/cache offline atualizados para 1.10.1.
- Seleção exata por unidades e distribuição por área verificadas com dados sintéticos.
- Teste end-to-end em navegador real não disponível neste ambiente; recomenda-se abrir o site atualizado, testar uma área, as duas áreas do primeiro dia, a prova completa e a exclusão de questões resolvidas com o banco local já existente.
