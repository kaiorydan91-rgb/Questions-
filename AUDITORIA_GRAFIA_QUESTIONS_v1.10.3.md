# Auditoria técnica — Grafia Questions v1.10.3

## Escopo
Correção do fluxo de seleção de áreas no montador de atividades e redução visual da opção de prova ENEM.

## Correções realizadas
- O clique nos chips de área agora é tratado em um listener dedicado de captura. A seleção é atualizada e o montador é redesenhado imediatamente.
- O botão principal de criação usa `closest('#createActivity')`, inclusive quando o clique atinge eventual conteúdo interno do botão.
- O botão de criação foi mantido no cartão de conteúdo para permanecer visível quando o painel de preferências comuns é ocultado no modo ENEM.
- O modo ENEM foi reduzido a uma opção compacta ao lado das áreas.
- No modo ENEM ficam ocultos os filtros e configurações comuns que não devem limitar a prova: matérias, assuntos, dificuldade, estratégia, quantidade, inclusão de resolvidas e preferências de correção/tempo.
- O usuário só precisa selecionar as áreas. Cada área exige 45 questões elegíveis; Linguagens mantém 5 questões de Inglês e 40 de outras matérias, sem Espanhol.
- Questões resolvidas são excluídas automaticamente no modo ENEM.
- `selectedEnemAreas()` não infere áreas por matérias e não seleciona as quatro áreas quando a seleção está vazia.
- A seleção ENEM usa apenas as áreas marcadas e ignora filtros de matéria, assunto e dificuldade da atividade comum.
- Os dois dias são separados de acordo com as áreas selecionadas. Áreas do mesmo dia formam uma tarefa daquele dia; áreas de dias diferentes formam tarefas separadas.

## Compatibilidade
- Schema do pacote: 2.0.0, sem alterações.
- IndexedDB: versão e stores sem alterações.
- Atividades comuns continuam usando o fluxo e os filtros anteriores.
- Atividades já criadas e dados locais não são migrados nem removidos.
- Service Worker, arquivos estáticos e referências de módulos atualizados para 1.10.3.

## Testes executados
- `node --check` em todos os módulos JavaScript.
- `node --test tests/*.test.mjs`: 16 testes aprovados, incluindo regressões do montador e da opção ENEM compacta.
- Testes de estratégia de 45 questões por área, divisão de Linguagens 5+40, preservação de grupos de texto-base, ordenação, repetibilidade e seleção explícita de áreas.
- HTML verificado estruturalmente: opção ENEM compacta, botão de criação fora do painel que é ocultado, IDs únicos e todos os recursos locais referenciados presentes.

## Limitação de validação
O navegador de teste disponível bloqueou a origem local por política de organização (`127.0.0.1 is blocked`), portanto não foi possível concluir a simulação de ponta a ponta em navegador real nesta execução. Os testes automatizados e as verificações estáticas foram concluídos.
