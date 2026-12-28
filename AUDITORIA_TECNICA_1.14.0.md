# Auditoria técnica — Grafia Questions 1.14.0

**Base revisada:** Grafia Questions 1.13.0 — Schema 3.0.0  
**Versão entregue:** 1.14.0  
**Schema de pacotes:** 3.0.0 (sem alteração da estrutura do IndexedDB)

## Alterações realizadas

1. **Banco:** “Pacotes e histórico” foi movido para a primeira posição, à esquerda de “Questões”. A tela do Banco sempre abre nessa primeira aba; atalhos de áreas continuam abrindo diretamente a lista de questões com o filtro correspondente.
2. **Desempenho:** a renderização detalhada ganhou recuperação por resumo. Se um gráfico ou análise falhar, o histórico básico, as métricas e uma mensagem explicativa continuam acessíveis, em vez de toda a área desaparecer. A falha na atualização direta do IndexedDB também aciona esse resumo.
3. **Troca de atividades:** antes de criar ou iniciar outra tarefa, a atividade em andamento é pausada. O mapa de respostas da sessão é gravado explicitamente no IndexedDB antes da alteração do status, preservando respostas, marcações, grifos e tempo. A sessão fica na lista “Atividades salvas” e pode ser retomada. A mesma troca automática ocorre ao retomar uma atividade salva enquanto outra está aberta.
4. **Importação e pacotes:** os caminhos de resolver uma importação, criar uma tarefa de pacote, iniciar uma tarefa pendente e montar prova ENEM usam o salvamento e a pausa automáticos.
5. **Contador de marcadas:** o total é calculado com IDs únicos dentro da atividade atual. Marcar/desmarcar atualiza o contador imediatamente e a contagem é reconstruída ao abrir ou retomar uma atividade.
6. **Compatibilidade de respostas antigas:** quando um registro antigo não possui `activityId` ou `questionId`, os identificadores são recuperados do formato já utilizado pelo aplicativo (`atividade::questão`). Essa leitura é utilizada no contador, no carregamento das sessões, no progresso das atividades salvas e no Desempenho. Não há migração destrutiva.
7. **Diálogos:** as chamadas nativas de `confirm()` foram removidas do aplicativo. Confirmações de descarte, exclusão, restauração e substituição de dados usam o modal do Grafia, com mensagens e botões específicos para cada operação.
8. **Versão e cache:** shell, CSS, módulos, importador, worker e cache do Service Worker estão alinhados em 1.14.0. O cache antigo do mesmo aplicativo é substituído durante a ativação do novo Service Worker.

## Preservação dos dados

- Schema de importação 3.0.0 mantido; compatibilidade com pacotes anteriores preservada.
- Stores e versão estrutural do IndexedDB não foram alteradas.
- Nenhuma limpeza automática de banco, exclusão de respostas ou reinicialização de histórico foi introduzida.
- As atividades pausadas continuam salvas no histórico local e podem ser retomadas individualmente.

## Verificações executadas

- **96/96 testes automatizados aprovados** (`node --test tests/*.test.mjs`), incluindo testes específicos de troca segura, persistência de respostas, contagem de marcações, compatibilidade de IDs legados e diálogos personalizados.
- `node --check` executado em todos os módulos JavaScript e no Service Worker, sem erros de sintaxe.
- HTML analisado: 152 IDs únicos; nenhuma referência local ausente nos recursos identificados.
- CSS analisado com `tinycss2`: 1.163 regras de topo e nenhum erro reportado.
- Manifesto PWA e modelo JSON de pacote validados.
- As 12 entradas do pré-cache do Service Worker existem no pacote; todas as referências versionadas de recursos usam 1.14.0.
- ZIP original de entrada verificado quanto à integridade antes da edição.

## Limitação da validação

Não foi possível executar uma conferência visual real em navegador neste ambiente. Portanto, a aprovação automatizada e as verificações estáticas não substituem um teste final de interface no Android e no computador. Recomenda-se instalar a atualização e conferir a navegação do Banco, abrir Desempenho com histórico real, alternar entre duas tarefas e confirmar/desfazer uma ação destrutiva sem efetivá-la.

A atualização não modifica o Schema 3.0.0 nem apaga o banco local. Ainda assim, mantenha um backup completo antes de atualizar, como precaução normal para qualquer alteração de aplicativo com dados locais.
