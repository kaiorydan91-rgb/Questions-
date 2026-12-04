# Auditoria — Grafia Questions v1.10.0

## Escopo

Atualização construída sobre o pacote v1.9.2. Preserva a estrutura do aplicativo, o armazenamento local IndexedDB, os pacotes Grafia schema 2.0.0 e a correção automática livre por quantidade de respostas.

## Mudanças incluídas

- Painel de correção único logo abaixo das alternativas, com estado correta/incorreta/em branco/incompleta, comparação da resposta com o gabarito, comentário da alternativa escolhida, resolução e motivo opcional do erro.
- Remoção da exibição fragmentada de comentários dentro de cada alternativa.
- Desempenho refeito com estados explícitos para histórico vazio, filtros sem resultados e dados disponíveis.
- Todas as tentativas concluídas são contabilizadas, inclusive quando uma questão reaparece em outra atividade. A quantidade de questões distintas é informada separadamente.
- Indicadores por área, matéria, dificuldade e assunto; tendência semanal; histórico identificável; padrões e motivos de erro; recomendações automáticas com controle para pausar/reativar.
- Sinalização imediata de resultados com amostra pequena como indício inicial. A estimativa inspirada na TRI continua separada e explicitamente experimental.
- Gerador de tarefas por pacote alinhado às opções do gerador normal: modo de correção, intervalo automático, comentários, navegação, cronômetro, pontuação negativa, filtros, dificuldade, quantidade, seleção manual, embaralhamento e inclusão/exclusão de questões resolvidas.
- Estratégias aleatória, equilibrada por matéria, prioridade por menor aproveitamento e revisões pendentes.
- Preservação de unidades de texto-base compartilhado durante seleção por filtros, seleção manual e montagem da atividade.
- Renomeação de atividades pendentes, salvas, em andamento e concluídas; o título é persistido em `activities.title` e reutilizado no histórico.
- Normalização retrocompatível de atividades antigas, sem alterar respostas, identificadores das questões, resultados, origens ou campos personalizados.

## Retrocompatibilidade

- IndexedDB permanece na versão estrutural 4; não foi introduzida migração de stores nem alteração de schema.
- Migração de atividade é aditiva: normaliza títulos, IDs de questão e configurações ausentes, preservando propriedades existentes.
- Respostas continuam ligadas aos mesmos `activityId` e `questionId`.
- `MODELO_PACOTE.json` segue declarando `schemaVersion: "2.0.0"`; os módulos de importação/compactação não tiveram seu contrato alterado.
- Cache do Service Worker, URLs locais e versão gravada na configuração atualizados para 1.10.0.

## Testes executados

- `node --check` em todos os módulos JavaScript e no Service Worker.
- Verificação de 120 IDs HTML, sem duplicatas.
- Verificação de referências locais e de todos os 11 recursos listados no precache do Service Worker.
- Testes isolados da extração de configurações do gerador normal, do gerador de pacotes e da normalização de configuração antiga.
- Teste isolado da migração de atividades antigas: título, IDs válidos, configuração personalizada, resultado e campos extras preservados.
- Teste isolado da correção automática livre: com respostas registradas nas questões 2, 4 e 5 e intervalo 2, corrigiu as questões 2 e 4, deixando a questão 5 pendente.
- Inspeção do manifesto de pacote para confirmar schema 2.0.0.

## Limitação da validação

A tentativa de executar o aplicativo em Chromium headless não produziu DOM utilizável neste ambiente. Portanto, não foi possível declarar teste ponta a ponta de interface/navegador. A validação entregue é estática e por testes isolados das rotinas principais; recomenda-se verificar no dispositivo a abertura de atividades antigas, criação por pacote, renomeação, correção e histórico após a atualização.
