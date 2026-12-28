# Auditoria técnica — Grafia Questions 1.15.0

**Data:** 28 de dezembro de 2026  
**Base:** Grafia Questions 1.14.0  
**Schema de pacotes:** 3.0.0  
**Banco local:** IndexedDB, versão estrutural preservada (DB_VERSION 4)

## Objetivo da atualização

Adicionar uma função interna e silenciosa que identifique texto duplicado entre o enunciado e o comando de uma questão e remova do enunciado somente uma repetição longa e suficientemente equivalente. A rotina também faz uma varredura única no banco que já existia antes da atualização e verifica questões novas ou enriquecidas depois de importações concluídas.

## Critério de detecção

O novo módulo `js/command-deduplicator.js`:

- Lê texto do campo estruturado `commandBlocks` e compara com blocos textuais do enunciado (`contentBlocks`), usando `statement` como fallback legado.
- Combina parágrafos consecutivos do comando para reconhecer um comando que tenha sido dividido em vários blocos.
- Normaliza letras Unicode, ignorando diferenças de acentuação, caixa e pontuação; exige, porém, uma sequência contínua de palavras correspondentes.
- Exige pelo menos **7 palavras**, **42 caracteres normalizados**, correspondência de pelo menos **78% das palavras** e **72% dos caracteres** do comando.
- Ignora questões sem comando estruturado e instruções curtas/genéricas. Uma verificação com volume de comparação excessivo é ignorada para não monopolizar a thread principal.
- Não tenta corrigir erros de digitação nem usa similaridade difusa: a correspondência é sequencial e exata depois da normalização.

Esses limites foram escolhidos para reduzir falsos positivos. Ainda assim, qualquer limpeza automática de texto pode encontrar um caso editorial incomum; por isso, a versão anterior da questão é arquivada antes da gravação.

## Escopo preservado

A limpeza se limita ao texto do enunciado. Não altera:

- `commandBlocks` — o comando permanece intacto;
- alternativas e conteúdo visual das alternativas;
- figuras, imagens, tabelas, gráficos, fórmulas e diagramas;
- referências a texto-base e o conteúdo do próprio texto-base;
- metadados, gabarito, resolução, classificação ou identificadores de blocos.

São processados parágrafos, títulos, citações, avisos, comandos textuais embutidos no enunciado, poemas e itens de listas. IDs de blocos vinculados a imagens são preservados. Se os blocos estruturados forem completamente removidos, a cópia legada `statement` também é limpa para impedir que o renderizador volte a exibir a repetição.

## Execução em segundo plano

A rotina é acionada em quatro situações:

1. Ao abrir o aplicativo, inicia uma varredura do banco que já estava salvo no dispositivo.
2. Ao concluir uma importação, coloca na fila os IDs das questões adicionadas, enriquecidas, substituídas ou mantidas pelo processo de importação.
3. Após restauração ou mesclagem de backup, coloca as questões locais na fila para verificação independente do estado de outro dispositivo.
4. Ao pausar ou trocar de atividade, agenda a continuação da manutenção pendente.

O processamento ocorre em blocos de até **12 questões**, por `requestIdleCallback` quando disponível, com espera curta entre lotes. Em navegadores sem essa API, usa temporizador como fallback. A rotina não abre modal, não exibe notificação, não altera o DOM da atividade em andamento e não exige que o usuário pause para que a varredura continue.

A importação só aguarda a gravação da fila local de IDs pendentes; ela **não aguarda a análise nem a limpeza**. Assim, a nova atividade pode ser aberta enquanto a verificação ainda está em execução.

## Continuidade e integridade dos dados

- O ponto de avanço da varredura geral é salvo em `commandDedupScanV1`.
- Os IDs de importação/restauração ainda pendentes são guardados em `commandDedupPendingIdsV1`, de modo que a fila possa ser retomada após fechar e reabrir o aplicativo.
- Esses dois metadados são locais ao dispositivo e ficam fora de backups completos e incrementais. Isso impede que um backup faça outro aparelho pular a própria varredura.
- Antes de gravar, a transação do IndexedDB verifica se o `updatedAt` da questão continua igual ao valor lido na análise. Se a questão tiver sido modificada enquanto estava sendo verificada, a edição automática é descartada e o item volta à fila.
- A versão anterior é arquivada em `versionHistory`, com motivo identificável e respeitando o limite de cinco versões já usado pelo Grafia.
- A gravação da questão e o registro no diário de alterações ocorrem na mesma transação.

## Compatibilidade

- Schema de pacotes 3.0.0 preservado.
- Versão estrutural do IndexedDB permanece 4; não há migração destrutiva nem limpeza de dados.
- O novo módulo está referenciado na aplicação e no pré-cache do Service Worker da versão 1.15.0.
- A limpeza não é obrigatória como etapa prévia de importação.

## Testes e verificações

- `node --check` em `app.js`, `db.js`, `command-deduplicator.js`, `importer.js`, `import-worker.js` e `sw.js`.
- Testes específicos para repetição no fim, no começo e cobrindo todo o bloco; diferenças de acento/caixa/pontuação; comandos divididos em blocos; bloqueio de instruções curtas; poemas/listas; preservação de tabelas/figuras/IDs; fallback legado; versionamento; gravação condicional; execução ociosa; checkpoint; cache offline e exclusão dos metadados locais dos backups.
- Suíte completa: **108 testes aprovados, 0 falhas**.

## Limitações da validação

A suíte foi executada no ambiente de desenvolvimento. Não foi possível abrir o site publicado nem acessar o IndexedDB pessoal do navegador do usuário neste ambiente. Portanto, o pacote e os fluxos automatizados foram verificados, mas a execução efetiva sobre o banco local acontecerá quando a versão 1.15.0 for publicada e aberta nesse dispositivo.
