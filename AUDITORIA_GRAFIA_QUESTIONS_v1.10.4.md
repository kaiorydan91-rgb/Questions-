# Auditoria técnica — Grafia Questions v1.10.4

## Escopo

Auditoria estática do pacote completo v1.10.3 enviado nesta conversa, com foco em travamentos, uso crescente de memória/CPU, leituras repetidas do IndexedDB, renderização de provas longas, compatibilidade de cache e bugs funcionais aparentes no código.

## Problemas identificados e correções

1. **Limpeza histórica em toda abertura / inicialização bloqueada.** A rotina de recuperação consultava o diário de alterações inteiro. Como esse diário é append-only e cresce com importações e respostas, o custo aumentava conforme o uso do site. A limpeza agora é executada uma única vez por versão e começa durante o tempo ocioso, depois da primeira renderização. Se houver reparos, somente a seção atual compatível é atualizada; uma prova em andamento não tem seu DOM substituído.
2. **Migração de atividades antigas repetida.** O site relia e comparava todo o histórico de atividades em cada abertura. Agora registra um marcador de migração após a execução bem-sucedida.
3. **Carregamento duplicado de tarefa em andamento.** `renderAll()` e `initialize()` podiam carregar simultaneamente as mesmas respostas e gerar renderizações concorrentes. A tarefa agora é carregada uma vez antes da renderização inicial.
4. **Leitura redundante ao descartar atividade.** O descarte consultava novamente toda a store de respostas apesar de `state.data.answers` já estar carregado. A releitura foi removida.
5. **Desempenho com custo multiplicativo.** A lista de atividades pausadas e a página de desempenho filtravam o conjunto completo de respostas repetidamente para cada atividade. As respostas agora são agrupadas por atividade em uma única passagem e reutilizadas na análise.
6. **Navegação em provas extensas.** A sincronização da questão ativa media todos os cartões a cada quadro de rolagem. Navegadores modernos usam `IntersectionObserver`, mantendo o fallback para navegadores antigos.
7. **Renderização de resultados por texto-base.** A busca de todas as questões de um texto-base era repetida para cada questão. Os grupos agora são pré-indexados por `textBaseId`.
8. **Filtros de atividade comum.** A combinação de área e matéria podia funcionar como OU e liberar questões fora da área selecionada. Agora ambos os filtros são intersectados.
9. **Worker do importador com cache antigo.** As dependências do `import-worker.js` ainda apontavam para 1.10.3. Foram alinhadas à versão 1.10.4.
10. **Metadado de versão regravado.** A inicialização deixou de rebaixar o valor de `appVersion` para 1.9.2 antes de gravar a versão atual.
11. **Histórico incremental.** A leitura do diário passou a usar um intervalo de chave a partir do checkpoint salvo, sem carregar os registros anteriores à memória.

## Compatibilidade

- Schema do pacote: Grafia 2.0.0, sem alterações.
- IndexedDB: banco, versão 4 e stores preservados.
- Schema, respostas, atividades e pacotes atuais são preservados. A rotina de manutenção pode finalizar apenas a limpeza de registros órfãos de pacotes que já haviam sido excluídos em versões anteriores; ela não atua sobre tarefas pendentes, pausadas ou em andamento que ainda referenciem essas questões.
- Os novos marcadores de manutenção são tratados como metadados transitórios nos backups incrementais.
- O modo ENEM estratégico e o modo de atividades comuns foram mantidos.

## Validações executadas

- `node --check` em todos os módulos JavaScript e no Service Worker.
- `node --test tests/*.test.mjs`: 32/32 testes aprovados.
- Verificação das referências locais de CSS, JavaScript, manifesto e recursos de interface.
- Verificação de IDs duplicados no HTML: nenhum encontrado.
- Validação JSON do manifesto PWA.
- Verificação de alinhamento das referências do import worker com 1.10.4.
- ZIP final validado após a geração.

## Limitação

Não foi possível concluir uma execução ponta a ponta em navegador real neste ambiente: o Chromium headless travou durante a própria inicialização e não produziu o DOM, com erros de ambiente relacionados a DBus/zygote. Portanto, as verificações acima são automatizadas e estáticas; não afirmo que todos os cenários visuais e de interação foram testados em navegador. Recomenda-se validar a versão atualizada no navegador/dispositivo usado normalmente.
