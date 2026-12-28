# Grafia Questions — versão 1.15.0

## Atualização 1.15.0 — Limpeza silenciosa de comandos duplicados

A versão 1.15.0 adiciona uma rotina interna de manutenção que identifica trechos longos e quase integralmente repetidos entre o comando e o enunciado. A análise é feita por correspondência sequencial de palavras normalizadas (ignorando diferenças de acentos, maiúsculas e pontuação), com limites conservadores para evitar apagar instruções curtas ou coincidências genéricas.

A limpeza começa em segundo plano depois da inicialização, continua em lotes pequenos durante o uso normal, retoma de um ponto salvo quando o aplicativo é reaberto e também verifica questões novas/enriquecidas após uma importação concluída. Não bloqueia a abertura nem a resolução de atividades. Figuras, fórmulas, tabelas, alternativas, texto-base e o conteúdo do próprio comando são preservados. Antes de qualquer alteração, a versão anterior da questão é arquivada no histórico de versões (limite existente de cinco versões).

## Atualização 1.14.0 — Banco, desempenho, troca segura de atividades e diálogos integrados

- O Banco abre por padrão em “Pacotes e histórico”; a aba de Pacotes e histórico foi posicionada à esquerda e a aba Questões à direita.
- A tela de Desempenho agora possui recuperação resiliente: se uma análise/gráfico falhar, um resumo calculado diretamente do histórico local permanece visível e a falha fica indicada sem esconder todo o conteúdo. A atualização manual também recarrega os registros diretamente do IndexedDB.
- Ao resolver uma importação, criar uma tarefa a partir de pacote, montar uma prova ENEM ou iniciar/retomar outra tarefa, a atividade em andamento é pausada automaticamente. Respostas, marcações, grifos e tempo são persistidos antes da troca; a sessão anterior fica em “Atividades salvas” e pode ser retomada depois.
- O contador de questões marcadas considera IDs únicos da atividade aberta, combina o cache da sessão com os registros persistidos e inclui registros legados carregados na sessão atual. Marcar e desmarcar atualiza o número imediatamente.
- Confirmações nativas do navegador foram substituídas por diálogos do próprio Grafia, com textos revisados, ações claras e estilo integrado. Isso abrange descarte, exclusão, restauração e substituição de dados.
- Mantidos o Schema 3.0.0, a estrutura do IndexedDB e os dados locais existentes; a atualização não solicita limpeza nem migração destrutiva.
- Validação desta versão: suíte de testes de regressão, testes específicos de troca de atividades/contador/diálogos, sintaxe JavaScript, conferência de referências de cache e integridade do ZIP. A validação visual em navegador real/headless não está disponível neste ambiente.

## Atualização 1.13.0 — auditoria de regressões, validação de figuras e cache offline

- Corrigida a duplicidade de renderizadores químicos: a implementação completa preserva título, cargas, rótulos, cores e geometria de ligações.
- Preservada a leitura de blocos legados `chart` e `diagram` baseados em imagens, além de blocos químicos com fórmulas textuais/MathML.
- Fortalecida a validação de gráficos: séries categóricas precisam compartilhar categorias; dispersão verifica X e Y; gráficos circulares rejeitam valores negativos ou soma nula; escalas são verificadas.
- Figuras geométricas, diagramas e estruturas químicas vazias ou inconsistentes agora são sinalizados antes da importação.
- Tabelas com linhas malformadas não são convertidas silenciosamente em linhas vazias.
- Importações e renderizadores limitam a profundidade de blocos, o volume de pontos e séries e o tamanho de tabelas/diagramas, evitando pacotes que possam travar o navegador.
- O worker de importação fecha a conexão com o IndexedDB tanto após a análise bem-sucedida quanto após erros.
- Dispersão aceita pontos no formato `[x, y]` e expande automaticamente um eixo X constante quando não há escala informada.
- Dependências `db.js` e `zip.js` do importador usam URLs versionadas e incluídas no pré-cache do Service Worker. O fallback offline também fica restrito ao cache deste aplicativo.
- A estrutura do IndexedDB e o Schema 3.0.0 não foram alterados; pacotes 1.0.0 e 2.0.0 continuam aceitos.
- Validação desta versão: testes automatizados de regressão e de integração do importador, sintaxe dos módulos, verificação dos recursos locais e integridade do ZIP. A execução visual headless permanece indisponível neste ambiente, inclusive para uma página HTML de teste vazia.


## Atualização 1.12.0 — renderização vetorial ampliada, figuras em alternativas e navegação

- Mantido o Schema 3.0.0, com compatibilidade de leitura para pacotes 1.0.0 e 2.0.0 e exportação no formato mais recente.
- Gráficos estatísticos agora aceitam séries múltiplas para comparação, além do formato simples anterior; há suporte a barras agrupadas, linhas, área, dispersão e setores.
- O plano cartesiano pode desenhar curvas polinomiais diretamente dos coeficientes, além de ligar pontos experimentais. A amostragem é feita pelo próprio Grafia, sem executar código enviado pelo pacote.
- Figuras geométricas ampliadas com elipses e retângulos; diagramas aceitam conexões direcionadas e rótulos; estruturas químicas oferecem ajustes adicionais de ligações, cargas e rótulos.
- A validação antes da importação verifica tipos de gráfico, valores numéricos, séries, escalas, formas geométricas e referências de átomos/nós.
- Todos esses blocos podem ser usados tanto no enunciado e comando quanto nas alternativas por `alternativeContent`. Imagens continuam disponíveis para fotografias, charges, mapas e figuras originais que não possam ser reconstruídas com fidelidade.
- O contador de questões marcadas é recalculado pelos registros da atividade e pelo cache sincronizado; a navegação mantém estados visuais distintos para questões certas, erradas, pendentes e marcadas.
- O cache offline e as referências dos módulos foram atualizados para 1.12.0. Os dados locais e a estrutura do IndexedDB não são apagados nem migrados de forma destrutiva.
- Validação desta versão: testes automatizados de regressão, sintaxe JavaScript e conferência da estrutura do ZIP.


## Atualização 1.10.8 — filtro 2.0.0 corrigido e opções avançadas de prova ENEM

- Corrigido o filtro schema 2.0.0/3.0.0: a integridade de textos-base compartilhados agora é validada dentro do conjunto compatível, sem excluir uma questão 2.0.0 por causa de uma questão irmã de pacote antigo.
- O filtro de schema foi redesenhado como opção compacta e discreta; quando não há importações 2.0.0 reconhecidas, a interface informa que é necessário reimportar um pacote compatível.
- A prova ENEM permite configurar o momento da correção (ao final, após cada questão ou em intervalos), a exibição de gabaritos/comentários, a navegação livre ou sequencial e a ordem estratégica ou aleatória das questões.
- As mesmas configurações estão disponíveis ao criar uma prova ENEM a partir de um ou mais pacotes.
- O embaralhamento mantém grupos de texto-base unidos.
- A estimativa oficial da TRI não é calculada: o resultado continua baseado no gabarito e nos dados disponíveis no banco.

## Atualização 1.10.7 — desempenho, navegação, biblioteca e pacotes 2.0.0

- A tela de desempenho ganhou atualização explícita dos dados locais, tratamento de falhas e leituras defensivas do histórico. O cálculo experimental inspirado na TRI limita o conjunto calibrado usado em cada estimativa para evitar processamento excessivo em históricos extensos.
- O painel de navegação agora permanece na revisão de atividades concluídas. É possível saltar entre questões, e o destaque acompanha a questão visível. O contador de marcações é um indicador numérico compacto e usa apenas as marcações da atividade aberta.
- A lista de atividades pendentes e as atividades pausadas deixam de ser ocultadas enquanto outra atividade está em andamento. Cada tarefa recebe identificador próprio antes de ser salva, sem limite artificial de quantidade na listagem.
- A Biblioteca foi reorganizada em Anotações, Favoritas e Coleções, com busca, filtro por matéria, ordenação de notas, contadores e criação de atividade a partir de favoritas ou coleções. Anotações aceitam categorias.
- O montador comum, o modo ENEM e o criador a partir de pacotes oferecem seleção exclusiva de questões de pacotes Grafia schema 2.0.0/3.0.0. A versão do schema agora é registrada nos metadados de importação.
- Importações antigas realizadas antes desta versão podem não conter o metadado da versão do schema. Elas são tratadas como “versão não identificada” e não entram no filtro 2.0.0 até serem reimportadas; não é feita classificação por suposição.
- A atualização não altera o schema do IndexedDB nem apaga atividades, respostas, notas, favoritas, coleções ou pacotes existentes.
- Validação local: testes automatizados de regressão, sintaxe dos módulos JavaScript e referências de cache/offline verificadas. A conferência visual em navegador headless não foi concluída neste ambiente.

---

## Atualização 1.10.6 — revisão pelo histórico e contador de questões marcadas

- As três atividades recentes da tela inicial agora são acionáveis. Ao tocar em uma delas, a plataforma reabre a revisão completa daquela tentativa, com respostas escolhidas, gabarito, comentários, imagens e correções já registradas.
- A revisão aberta pelo início ou pelo desempenho oferece um retorno direto para a tela de origem, sem iniciar uma nova atividade nem alterar a tentativa histórica.
- O mini-histórico também permanece acessível quando uma atividade concluída não contém respostas válidas; nesses casos, o aproveitamento geral aparece como indisponível (`—`).
- Durante uma atividade, o painel de navegação mostra a quantidade de questões marcadas para revisar. O total é carregado ao retomar uma atividade e atualizado imediatamente ao marcar ou desmarcar uma questão.
- Nenhuma estrutura de dados, schema Grafia 2.0.0 ou store do IndexedDB foi alterada. Os recursos usam as respostas e atividades já salvas.
- Validação: testes automatizados, sintaxe dos módulos, referências de cache e estrutura HTML.

---

# Histórico anterior — versão 1.10.5

## Atualização 1.10.5 — correção visual e personalização da prova ENEM

- Quando a resposta marcada está correta, o painel de correção mostra a alternativa uma única vez em um cartão único; quando está incorreta ou incompleta, a comparação entre resposta e gabarito continua disponível.
- A prova ENEM no montador de atividades permite escolher se questões já resolvidas em qualquer atividade do banco serão excluídas.
- A configuração da prova permite ativar/desativar o cronômetro e personalizar o tempo dos dois dias. O tempo é proporcional ao número de áreas selecionadas.
- O gerador de atividades a partir de pacote também permite montar uma prova ENEM, selecionando as áreas existentes no pacote. A seleção usa somente questões daquele pacote, respeita os grupos de texto-base, a distribuição estratégica e os critérios de elegibilidade já usados no modo ENEM.
- O gerador por pacote permite excluir questões já resolvidas em outras atividades do Grafia e personalizar o cronômetro da prova.
- As linhas selecionáveis de questões no montador de atividades ficaram mais compactas, reduzindo altura e tipografia sem remover informações.
- Schema Grafia 2.0.0, IndexedDB e dados locais preservados; atualização restrita aos comportamentos solicitados.
- Validação: sintaxe dos módulos, testes de regressão e integridade do pacote.

---

## Atualização 1.10.4 — auditoria de desempenho e correções gerais

- A limpeza de pacotes órfãos, que precisava consultar o histórico antigo de alterações, deixou de bloquear a primeira renderização: agora é executada uma única vez durante o tempo ocioso do navegador. A tela de uma prova em andamento não é substituída durante essa rotina.
- A migração de atividades antigas também passou a ser marcada como concluída, evitando reler e comparar todo o histórico de tarefas em cada abertura.
- Corrigido o carregamento duplicado das respostas quando o site reabre com uma atividade em andamento.
- O descarte de uma atividade usa as respostas já carregadas em memória, evitando reler toda a store de respostas.
- A tela de desempenho e a lista de atividades pausadas agora agrupam respostas por atividade em uma passagem, em vez de filtrar o histórico inteiro repetidamente para cada atividade.
- A navegação de provas longas usa `IntersectionObserver` em navegadores modernos; a pintura dos cartões fora da área visível é adiada com `content-visibility`.
- A revisão de resultados agrupa questões por texto-base antes de renderizar, evitando buscas repetidas dentro do laço de questões.
- A elegibilidade de atividades comuns combina filtros de área e matéria por interseção, impedindo que a seleção de uma matéria inclua questões de outra área.
- Corrigida a referência de versão das dependências do importador em segundo plano; o worker agora usa os módulos 1.10.4, alinhados ao restante do site.
- O histórico incremental do banco consulta apenas registros posteriores ao checkpoint salvo. A versão registrada no banco não é rebaixada durante a inicialização.
- Schema Grafia 2.0.0, versão do IndexedDB e dados existentes preservados.
- Validação automatizada: 32/32 testes aprovados; sintaxe JavaScript, referências locais, IDs HTML e manifesto verificados.

## Atualização 1.10.3 — correção do montador de tarefas e modo ENEM compacto

- Corrigido o clique nos filtros de área com tratamento de evento dedicado em fase de captura, atualizando seleção, disponibilidade e botão de criação imediatamente.
- A criação de atividade comum continua usando os filtros, quantidade e preferências já existentes.
- A prova ENEM agora é ativada por uma opção compacta ao lado de “Áreas de conhecimento”.
- No modo ENEM, matérias, assuntos, dificuldade, quantidade, correção e cronômetro deixam de ser requisitos; basta marcar uma ou mais áreas e usar o botão principal.
- A prova usa somente as áreas explicitamente marcadas, sem selecionar as quatro áreas quando nenhuma estiver selecionada.
- São montadas 45 questões por área escolhida; dias diferentes continuam como tarefas separadas.
- Questões já resolvidas ficam excluídas automaticamente no modo ENEM. O modo ignora filtros comuns de matéria/assunto/dificuldade para não reduzir a composição da prova.
- O botão principal permanece visível no modo ENEM; os controles de configuração da atividade comum ficam ocultos enquanto o modo estiver ativo.
- Schema 2.0.0/3.0.0, IndexedDB e dados locais mantidos.
- Testes automatizados: 16/16 aprovados; sintaxe dos módulos e referências de assets verificadas.

## Histórico da versão 1.10.2 — seleção estratégica de provas ENEM

- Substituído o preenchimento aleatório por seleção determinística orientada por uma matriz estratégica. Com o mesmo banco, filtros e respostas registradas, a montagem gera a mesma seleção.
- A composição por matéria usa pesos históricos de recorrência por área; dentro de cada matéria, os assuntos recebem metas proporcionais à frequência histórica e à prioridade temática disponível.
- A seleção considera variedade de habilidades e fontes, equilíbrio de dificuldade (meta heurística de 30% fácil, 50% média e 20% difícil) e variedade de questões com recursos visuais (meta flexível de 40%, limitada pelo acervo disponível).
- A ordenação intercala matérias, assuntos, níveis e formatos para reduzir blocos repetitivos, mantendo cada grupo de texto-base junto.
- Os alvos são adaptados automaticamente aos filtros, à classificação existente e à disponibilidade real do banco. Assuntos sem correspondência no perfil histórico continuam elegíveis em categorias residuais identificadas pelo próprio assunto; não são descartados.
- A distribuição de 45 questões por área, o modo de 45/90/135/180 questões, a separação por dia, o recorte 5 Inglês + 40 demais questões de Linguagens e a exclusão de questões resolvidas permanecem preservados.
- O plano de seleção fica registrado na configuração da tarefa para auditoria. O IndexedDB e o schema Grafia 2.0.0 não foram alterados.

### Compatibilidade e validação

- Atividades comuns e tarefas antigas continuam no mesmo fluxo. Nenhuma questão, resposta ou pacote existente é sobrescrito.
- O novo módulo estratégico foi adicionado ao cache offline e os identificadores de versão foram atualizados para 1.10.2.
- Testes automatizados: 10/10 aprovados, cobrindo proporções por matéria, prioridade de assuntos, Inglês, preservação de textos-base, alternância, determinismo e totais de 45 a 180 questões.
- Dificuldade e presença de recursos visuais são metas aproximadas, não estatísticas oficiais de distribuição do Inep. Sua realização depende da qualidade da classificação e da disponibilidade de questões no banco.

## Atualização 1.10.1 — montagem flexível de provas ENEM

- Adicionada a opção **Prova ENEM** em Montar atividades. A quantidade acompanha as áreas/matérias selecionadas: 45 por área, de 45 a 180 questões.
- Linguagens + Ciências Humanas formam a tarefa do primeiro dia; Ciências da Natureza + Exatas formam a tarefa do segundo. Uma seleção com áreas de dias diferentes gera uma tarefa pendente por dia correspondente.
- Quando a área completa de Linguagens é selecionada, a prova reserva cinco questões de Inglês e quarenta das demais matérias de Linguagens. Espanhol continua fora desta montagem.
- Incluída a opção **Não repetir questões resolvidas**; quando marcada, questões com resposta completa registrada são excluídas, inclusive as respondidas em atividades pausadas ou ainda em andamento.
- A montagem respeita os filtros atuais de áreas, matérias, assuntos e dificuldade. Questões discursivas, sem cinco alternativas válidas, sem gabarito válido ou com gabarito anulado ficam fora.
- O cronômetro acompanha a estrutura de dois dias e é proporcional quando apenas uma área daquele dia é selecionada.

## Atualização 1.10.0 — desempenho, correção e atividades integradas

- Reorganizada a correção: o painel aparece imediatamente abaixo das alternativas quando a correção é liberada, reúne comparação entre resposta e gabarito, comentário da alternativa selecionada, resolução geral e diagnóstico opcional do erro. Comentários deixaram de ficar fragmentados entre as alternativas. Respostas incompletas são diferenciadas de questões em branco.
- Reformulada a área de desempenho: estados vazios separados para ausência de atividades e ausência de resultados nos filtros; aproveitamento nas respostas separado do aproveitamento incluindo questões em branco; contagem de todas as tentativas em atividades concluídas, com quantidade de questões diferentes indicada separadamente.
- Incluídos indicadores por área, matéria, dificuldade e assunto, evolução semanal, padrões/motivos de erro, histórico com título identificável e recomendações automáticas configuráveis. Dificuldades com poucas respostas são sinalizadas como indícios iniciais. A estimativa inspirada na TRI permanece experimental e depende de parâmetros fornecidos pelas questões.
- Unificadas as opções de execução dos geradores normal e de pacotes: modo/intervalo de correção, comentários, navegação, cronômetro e pontuação negativa. O gerador de pacotes também permite incluir/excluir questões já resolvidas e escolher estratégia aleatória, equilibrada, por menor aproveitamento ou por revisões pendentes. A seleção continua preservando grupos de texto-base completos.
- Acrescentada a renomeação de atividades pendentes, salvas, em andamento e concluídas. O título é guardado no registro da atividade e aparece no histórico sem modificar IDs de questões, respostas ou dados do pacote original.
- Adicionada normalização retrocompatível das configurações e títulos de atividades antigas. A atualização não eleva a versão estrutural do IndexedDB, não apaga respostas e não altera o schema 2.0.0/3.0.0 dos pacotes de questões.
- Atualizados os arquivos versionados e o cache offline para 1.10.0.

### Compatibilidade e validação

- A migração é aditiva: preserva campos desconhecidos existentes no registro da atividade e completa apenas valores ausentes/inválidos com padrões seguros.
- Os registros de respostas continuam vinculados ao mesmo `activityId`/`questionId`; renomear altera somente `activities.title`.
- A estrutura de importação/exportação Grafia 2.0.0 permanece inalterada.
- Verificadas sintaxe dos módulos JavaScript, referências de arquivos locais, IDs HTML e integridade do ZIP. O teste automatizado em navegador headless não foi concluído neste ambiente; recomenda-se conferir no aparelho a retomada de uma atividade existente, correção por intervalo, criação de tarefa a partir de pacote e histórico após entrega.


## Atualização 1.9.2 — correção automática livre por quantidade de respostas

- A modalidade por intervalo não separa mais a atividade em blocos fixos de questões nem exige o botão “Corrigir bloco”.
- A cada X respostas completas, o sistema corrige automaticamente as X questões que o usuário efetivamente respondeu, independentemente da numeração ou posição delas na atividade.
- As respostas corrigidas exibem o gabarito e a resolução/comentários disponíveis e ficam bloqueadas para evitar alterações acidentais. Questões ainda não respondidas permanecem abertas.
- A atividade continua em uma única sequência; textos-base compartilhados e a ordem de navegação são preservados.
- Ao retomar uma atividade salva, respostas pendentes que já atingiram o limite configurado também são corrigidas automaticamente.
- A opção continua configurável no gerador de atividades e em tarefas criadas a partir de pacotes.
- Atualizado o cache offline e a versão registrada no banco local para 1.9.2. O schema 2.0.0/3.0.0 e os dados já armazenados não mudam.

## Atualização 1.9.1 — interface compacta

- Removidos textos de orientação redundantes e microexplicações da interface. Rótulos de controles, estados, avisos de erro e confirmações importantes foram mantidos.
- Simplificadas as mensagens de estados vazios, importação de imagens, filtros de tarefas, desempenho e restauração.
- Removidos filtros de desfoque em superfícies de vidro, animações de entrada de páginas e movimentos de hover em telas sensíveis ao toque para reduzir o custo de renderização.
- Não houve alteração no schema 2.0.0/3.0.0 nem na estrutura do IndexedDB.

## Atualização 1.8.9 — Importação automática de imagens nas alternativas

- O importador lê referências de figuras diretamente nos objetos de `alternatives`/`options`/`alternativas`, como `image`, `imagem`, `images`, `imagens`, `figure`, `figura`, `imageFile`, `imagePath`, `imageUrl`, `img`, `src`, `file`, `path`, `arquivoImagem` e campos equivalentes.
- Também reconhece imagens em blocos `image`, `diagram` e `chart` dentro de `alternativeContent` ou do conteúdo de cada alternativa, inclusive quando o bloco fornece apenas `assetId` e o arquivo correspondente está no ZIP. O conteúdo estruturado embutido nas alternativas é combinado com o mapa `alternativeContent`, sem descartar um formato quando os dois aparecem juntos.
- Aceita referências por `position`, `option`, `alternative`, `alternativa`, `letter` e `letra`, além de mapas/arrays como `alternativeImages` e `imagesByAlternative`. Um identificador simples de imagem também pode localizar automaticamente um arquivo ZIP chamado `<assetId>.<ext>`.
- Localiza os arquivos automaticamente dentro do ZIP, sem exigir edição manual na prévia; nomes de arquivo com diferença apenas de maiúsculas/minúsculas também são resolvidos.
- Mantém suporte ao formato canônico `images[]` + `position: "option:A"`. A organização manual permanece disponível apenas para corrigir casos especiais.
- Não altera o schema do banco IndexedDB nem apaga questões ou imagens já armazenadas.

## Complemento 1.8.8 — Imagens nas alternativas

- Imagens vinculadas por `images[].position` são exibidas dentro da alternativa correspondente, inclusive quando a alternativa também usa blocos estruturados em `alternativeContent`.
- O importador normaliza formatos equivalentes como `option:A`, `alternative:A`, `alternative_A`, `alternative-A`, `alternativa:A` e `alt A`.
- O texto-placeholder “Imagem da alternativa A (ver figura associada acima)” é ocultado quando a imagem já está anexada à alternativa, evitando referências sem figura no local correto.
- Durante a revisão de um pacote, **Organizar imagens das alternativas** permite mover imagens já presentes no ZIP e anexar arquivos diretamente em cada alternativa.
- Para questões que já estão no banco, abra a questão e use **Organizar imagens** para anexar novas figuras ou reposicionar as existentes.
- As imagens usam o armazenamento local já existente (`assets` e `assetBlobs`) e acompanham a exportação normal de pacotes. Não há migração nem remoção de dados.

## Atualização 1.8.8 — Revisão dos filtros e classificação da importação

- Substitui as listas nativas de seleção múltipla do gerador por filtros com caixas de seleção independentes, mais fáceis de usar em computador e celular.
- Áreas, matérias e assuntos/subassuntos aceitam várias marcações simultâneas; cada grupo funciona como união e os grupos combinados funcionam como filtros conjuntos. Sem marcações em um grupo, todas as opções desse grupo são aceitas.
- Inclui ação para limpar todos os filtros e indicadores da quantidade de opções selecionadas.
- Mantém a seleção manual de questões, a regra de manter textos-base compartilhados completos e as opções de adicionar tarefa ou resolver imediatamente.
- Amplia a normalização de matérias e áreas do ENEM: reconhece variações comuns de Português/Língua Portuguesa, História e nomes oficiais das áreas, e sempre associa Português a Linguagens.
- Corrige também questões que já estavam salvas no banco local na primeira abertura da versão atualizada, propagando a classificação corrigida para filtros, pacotes, tarefas, grifos e indicadores de desempenho.
- Atualiza a versão registrada no banco local e o nome do cache offline para 1.8.8, evitando que a PWA mantenha os arquivos antigos da 1.8.4/1.8.5. O formato do banco e os dados existentes não são apagados.

## Atualização 1.8.5 — Tarefas e duplicatas na importação

- Incluiu filtros múltiplos por área, matéria e assunto no gerador de tarefas a partir de pacotes.
- Incluiu ação em lote para decidir como tratar duplicatas, preservando a edição individual.
- Corrigiu parte do reconhecimento de matérias e áreas durante a importação. Esta revisão amplia e consolida essa correção na 1.8.8.


## Atualização 1.8.4 — Posicionamento de figuras após alternativas

- Corrige o posicionamento de imagens com `position: "after_alternatives"` para que elas apareçam somente depois das alternativas, sem serem repetidas também junto ao enunciado.
- Preserva o comportamento de imagens do enunciado, tabelas, fórmulas e figuras vinculadas a alternativas específicas.
- Atualiza a identificação da versão e o cache da PWA para 1.8.4.

## Atualização 1.8.3 — Grifos por matéria e correção personalizada

- Os grifos usam uma cor padrão por área do conhecimento: Linguagens (dourado), Ciências Humanas (azul), Ciências da Natureza (verde) e Exatas (violeta).
- Em **Configurações → Cores dos grifos por matéria**, cada matéria pode receber uma cor própria da paleta. A opção **A** restaura a cor padrão da área.
- Selecionar um trecho já grifado remove a marcação daquela seleção. Quando uma seleção atravessa uma marcação maior, o grifo é dividido para retirar somente o trecho selecionado.
- “Como se sentiu?” usa três opções compactas lado a lado: **Dúvida**, **Chutei** e **Confiante**.
- Na implementação 1.8.3, a correção por intervalo era manual e agrupada por posições fixas. A partir da 1.9.2, esse modo funciona por quantidade de respostas concluídas, com correção automática livre.
- O último bloco pode ter menos questões do que o intervalo escolhido e ainda pode ser corrigido separadamente.
- Questões corrigidas corretamente recebem destaque verde discreto na navegação. Respostas incorretas e ainda não corrigidas não recebem esse destaque.
- As configurações de correção são gravadas na atividade/tarefa e preservadas ao sair e retomar.
- Atualizado o identificador de versão e o cache offline para 1.8.3. O formato do banco local não mudou.

## Atualização 1.8.2 — Grifo automático e navegação compacta

- Selecionar texto no enunciado ou no texto-base durante uma atividade grifa o trecho automaticamente, sem botão flutuante.
- Selecionar novamente exatamente o mesmo trecho remove o grifo correspondente.
- Grifos sobrepostos são mesclados para evitar marcações duplicadas ou aninhadas.
- A atualização do grifo preserva os blocos estruturados, imagens, tabelas e equações do enunciado/texto-base.
- Os botões numéricos da navegação usam dimensões uniformes e espaçamento fixo para evitar colisões em telas estreitas ou largas.
- A versão do cache offline foi atualizada para 1.8.2.


Aplicação web progressiva (PWA) para banco pessoal de questões e atividades, com armazenamento local no navegador. O projeto não contém questões de demonstração: o acervo começa vazio e é preenchido por importação.


## Atualização 1.8.1 — Correção das ações do gerador de tarefas

- Corrigido o universo de questões passado à função de ordenação do gerador: agora recebe os objetos completos do pacote em vez de IDs, permitindo que “Adicionar às tarefas” e “Resolver agora” recuperem as questões selecionadas.
- Atualizados o identificador do aplicativo e o cache do Service Worker para garantir a entrega do JavaScript corrigido.

## Atualização 1.8.0 — Pacote único e correções de atividades

- Exportação de questões em um único ZIP com `pacote.json` e imagens referenciadas em `imagens/`.
- Importação de ZIP único com JSON na raiz ou em subpasta, imagens diretas e ZIP de imagens aninhado de pacotes anteriores.
- Compatibilidade mantida com a importação antiga de JSON e ZIP separados, agora em uma área recolhida para evitar confusão.
- Corrigida a verificação de textos-base na seleção de tarefas: agora considera apenas as questões pertencentes ao pacote/conjunto selecionado, não todo o banco.
- Reforçada a recuperação de questões do histórico por IDs diretos, aliases e coleção de prova vinculada.
- Atualizada a versão do banco e o cache do Service Worker para forçar a instalação dos arquivos novos.

## Publicar no GitHub Pages

1. Extraia o conteúdo do ZIP para a raiz do repositório (mantenha `index.html`, `css/`, `js/`, `icons/`, `manifest.webmanifest` e `sw.js` juntos).
2. Envie os arquivos para o GitHub.
3. No repositório, abra **Settings → Pages**.
4. Em **Build and deployment**, selecione a branch principal e a pasta `/ (root)`; salve.
5. Abra o endereço HTTPS publicado. Na primeira visita, o navegador cria o banco local e registra o Service Worker.
6. Em navegadores compatíveis, use a opção do próprio navegador para instalar/adicionar à tela inicial.

Não abra o `index.html` diretamente pelo gerenciador de arquivos para uso permanente. Use HTTPS (GitHub Pages) ou um servidor local. O IndexedDB e o Service Worker dependem de uma origem compatível.

## Armazenamento e privacidade

- Questões, imagens, respostas, atividades, revisões, anotações e configurações são armazenadas no IndexedDB deste navegador/dispositivo.
- Não existe servidor de dados nem sincronização automática entre dispositivos.
- O site publicado contém apenas o aplicativo; o conteúdo pessoal permanece no armazenamento local do navegador.
- O navegador pode limpar dados locais em algumas situações. A solicitação de persistência é apenas um pedido ao navegador, não uma garantia. Faça backups periódicos.
- Os backups não são criptografados nesta versão. Proteja os arquivos exportados.

## Importar questões

O fluxo principal utiliza um único ZIP, contendo um arquivo JSON de pacote (com `schemaVersion: "3.0.0"`; pacotes `1.0.0` e `2.0.0` antigos continuam aceitos) e os arquivos de imagem referenciados pelo JSON. A pasta e os caminhos das imagens são preservados dentro do ZIP. O importador também lê pacotes antigos que colocam o ZIP de imagens dentro do pacote principal, além de manter uma opção recolhida para importar JSON e ZIP separados.

Consulte `SCHEMA_PACOTE.md` e `MODELO_PACOTE.json`. O schema 3.0.0 introduz blocos ordenados de conteúdo, comando estruturado e alternativas multimodais, mantendo a leitura de pacotes 1.0.0. O modelo começa com `questions: []`; não é um conjunto de questões fictícias. As imagens de resoluções gerais e de comentários individuais das alternativas usam o mesmo array `images` e o mesmo ZIP da importação; consulte as posições `explanation` e `alternative_explanation:A` no schema.

A importação verifica a estrutura, IDs estáveis e únicos, referências de imagens, textos-base, correspondência entre área e matéria, questões incompletas e duplicatas. Um `assetId` já existente não pode ser reutilizado para outro arquivo de imagem: o conteúdo é comparado para impedir que questões antigas passem a apontar silenciosamente para uma imagem diferente. Um ID já existente com enunciado/alternativas diferentes bloqueia a importação para evitar mesclagem acidental. Para detectar questões iguais com IDs de imagens ou textos-base diferentes, a comparação também considera o conteúdo do enunciado e das alternativas; quando essa correspondência textual é usada, a importação exige uma decisão manual para evitar unir questões com figuras diferentes. Em cada duplicata, escolha enriquecer, manter a versão atual ou substituir pela versão importada, mesmo que ela tenha menos informações. A substituição preserva os IDs usados por atividades e respostas, mantém favoritos e histórico de respostas, guarda até cinco versões anteriores e permite restaurá-las na tela de detalhes da questão. Questões incompletas podem ser editadas ou removidas da importação. A análise do ZIP único, do JSON e das imagens roda em um Web Worker quando o navegador oferece suporte, reduzindo o bloqueio da interface. A gravação ocorre em lotes de até 200 questões e 100 imagens. Se o navegador interromper a operação, reanalise o mesmo ZIP completo (ou o par antigo JSON/ZIP) para retomar por identificadores e deduplicação; esta versão ainda não usa um cursor de retomada formal. O ZIP é verificado por tamanho e CRC antes de os arquivos serem armazenados.

## Backups

- **Completo:** exporta banco, histórico, respostas, revisões, notas, coleções, configurações e imagens em um ZIP.
- **Incremental:** exporta alterações posteriores ao último checkpoint. O checkpoint usa a sequência monotônica do diário interno do IndexedDB, não horário de relógio, para evitar perder alterações que ocorram no mesmo milissegundo. Faça um backup completo antes do primeiro incremental; o incremental só pode ser aplicado ao banco de origem correspondente e na sequência correta.
- **Pacote de questões:** exporta um único ZIP com `pacote.json` e todas as imagens referenciadas em `imagens/`.
- **Restauração completa:** permite mesclar ou substituir. A substituição dispara antes o download de um backup de segurança e grava os dados em uma transação IndexedDB. Depois de criar qualquer backup, confirme que o arquivo foi salvo antes de avançar o checkpoint incremental; sem essa confirmação, as alterações continuam incluídas no próximo backup.

## Limites conhecidos das versões 1.5.x

- A estimativa de proficiência inspirada na TRI é experimental e só aparece com parâmetros `a`, `b` e `c` fornecidos no pacote; não é uma nota oficial do ENEM.
- A estimativa não deve ser interpretada sem calibração empírica dos parâmetros.
- Fórmulas podem ser representadas em MathML nativo ou em LaTeX com apresentação de compatibilidade para expressões comuns. Para expressões complexas, prefira fornecer MathML junto ao LaTeX original.
- O diagnóstico de desempenho usa os registros das atividades concluídas, com filtros por período, área, matéria e assunto/subassunto. As recomendações são heurísticas e exigem ao menos três respostas no assunto; as categorias associadas à questão são metadados, enquanto os motivos de erro são autodeclarados pelo estudante. As revisões continuam usando intervalos heurísticos, não um algoritmo adaptativo avançado.
- O importador de ZIP usa recursos nativos do navegador (DecompressionStream para entradas compactadas), aceita ZIP32 sem senha e possui limites de tamanho/quantidade para reduzir riscos de arquivos excessivos. ZIP64 e arquivos criptografados não são aceitos. O JSON de questões tem limite de 100 MB; o ZIP tem limite de 512 MB, cada arquivo individual até 100 MB e 20.000 entradas. Navegadores antigos podem exigir ZIPs sem compressão ou atualização.
- A interface mantém os registros textuais carregados em memória para alimentar filtros, painéis e relatórios; a lista visual é paginada, mas a consulta ainda não usa paginação por cursor diretamente no IndexedDB. Por isso, antes de importar acervos muito grandes (dezenas ou centenas de milhares de questões), é recomendável validar o desempenho no dispositivo e planejar uma otimização de consultas sob demanda. A importação já é dividida em lotes e a preparação do pacote usa Web Worker quando disponível.
- Não há sincronização entre dispositivos, contas, servidor, IA interna, criptografia dos backups ou recuperação de senha: os arquivos de backup são o meio de transferência.

## Estrutura do projeto

```text
index.html
.nojekyll
manifest.webmanifest
sw.js
css/app.css
js/app.js
js/db.js
js/importer.js
js/zip.js
js/import-worker.js
icons/icon-192.png
icons/icon-512.png
MODELO_PACOTE.json
SCHEMA_PACOTE.md
AUDITORIA_GRAFIA_QUESTIONS_v1.0.1.md
README.md
```

## Evolução das versões anteriores

A versão 1.1.0 introduziu filtros combináveis por área/matéria, catálogo derivado das questões, seleção de trechos, marcação visual de alternativas e comentários individuais. Na versão 1.3.0, o seletor de assuntos foi ampliado com a lista de 100 tópicos do Grafia Study, a marcação de alternativas passou a funcionar por pressão longa e os grifos foram estendidos ao texto-base. A versão 1.4.0 mantém o seletor limitado aos 100 assuntos fixos e aos assuntos personalizados salvos manualmente. A versão 1.5.0 acrescenta histórico completo e gestão segura de pacotes, tarefas pendentes, seleção de questões de vários pacotes, desempenho com filtros combinados por período/área/matéria/assunto, análise por dificuldade, autodiagnóstico dos erros e recomendações de estudo. A versão 1.5.1 permite substituir duplicatas por uma versão importada menos completa, com histórico e restauração das versões anteriores. A versão 1.5.2 faz a exclusão de pacotes remover também todas as questões vinculadas e limpa questões órfãs deixadas por exclusões feitas em versões anteriores. A versão 1.5.3 permite pausar várias atividades, sair para criar novas tarefas e retomar cada uma com respostas e tempo preservados. A versão 1.5.4 permite limpar uma resposta tocando novamente na alternativa marcada, mantém a tipografia ao grifar e suaviza o rótulo “Comando”. A versão 1.5.5 permite inserir imagens na resolução geral e nos comentários individuais das alternativas, usando o mesmo JSON + ZIP. A versão 1.5.6 aplica a paleta Forest, amplia a tela de resolução em computadores, sincroniza a navegação lateral com a rolagem e registra a alternativa escolhida abaixo do número da questão. A versão 1.6.0 adota a paleta Cool Steel, amplia a navegação e separa as ações da atividade; apresenta textos-base compartilhados uma única vez e trata suas questões como blocos indivisíveis na seleção e no sorteio.

## Atualização 1.0.4

- Os seis itens da navegação voltaram a exibir ícones vetoriais próprios.
- O marcador flutuante separado da barra de navegação foi removido; a área ativa é sinalizada no próprio item.
- O histórico registra os IDs das questões de cada pacote importado e oferece **Criar atividade** para resolver esse conjunto posteriormente.
- A atividade usa os IDs já existentes no banco, sem importar ou duplicar questões novamente.
- Registros antigos sem associação de IDs informam que é necessário reimportar o pacote para habilitar a ação.

## Publicar em outra conta do GitHub

Este ZIP é um pacote independente para um repositório novo. Extraia os arquivos diretamente para a raiz do novo repositório (onde ficará o `index.html`) e publique pelo GitHub Pages. Nenhum arquivo é enviado automaticamente para o repositório antigo.

## Atualização 1.0.3

- As fontes e referências da questão também aparecem separadas do enunciado na prévia do banco, durante a resolução e nos resultados.
- A origem externa das imagens continua visível junto à imagem; ao mesclar uma questão já existente, os metadados de origem da imagem são preservados quando o novo pacote não os informa.
- A limpeza do cache offline agora é limitada ao caminho desta instalação do Grafia Questions, sem apagar caches de outros aplicativos publicados sob o mesmo domínio.


## Histórico de importações e atividades

As importações feitas nesta versão guardam a relação de IDs das questões que vieram em cada pacote. Em **Configurações → Histórico → Criar atividade**, você pode transformar novamente aquele pacote em uma atividade de resolução, inclusive dias depois, sem importar as questões outra vez. O botão não aparece para registros antigos que não tenham essa relação salva; nesses casos, reimporte o mesmo pacote uma vez para habilitar a função. Só pode haver uma atividade em andamento por vez; uma sessão em andamento pode ser descartada no próprio painel de resolução.

## Navegação 1.0.4

A barra inferior voltou a exibir ícones próprios para as seis áreas. O indicador flutuante que aparecia separado da barra foi eliminado; o estado ativo é indicado dentro do próprio item.


## v1.3.0

- Seletor de assuntos usa a lista-base de 100 tópicos do Grafia Study, filtrada pelas matérias escolhidas, com busca e entrada personalizada.
- Alternativas podem ser escurecidas por pressão longa de 1 segundo; não há mais botão de riscar nem texto tachado.
- Comentário da alternativa selecionada aparece antes da resolução completa.
- Grifos abrangem enunciado e texto-base e continuam salvos na atividade e no resultado.
- A estimativa de proficiência usa MAP regularizado com parâmetros `a`, `b` e `c` calibrados. O diagnóstico separado de coerência por dificuldade não é uma nota TRI.


## v1.4.0

- O catálogo do seletor de atividades passa a exibir exclusivamente os 100 assuntos fixos do Grafia Study e assuntos personalizados que o usuário salvou manualmente.
- Questões importadas deixam de cadastrar ou acrescentar assuntos ao catálogo.
- A busca permite salvar uma expressão nova como assunto personalizado, mantendo-a no armazenamento local e nos backups.
- Registros antigos gerados automaticamente a partir das questões são removidos na primeira atualização, sem apagar questões, respostas ou atividades.


## v1.5.0

- Banco: a aba **Pacotes e histórico** agrupa registros pelo identificador do pacote, permite busca, filtro e ordenação e mostra questões vinculadas, datas, arquivos e compartilhamento entre pacotes.
- Histórico: cada pacote pode ter seus registros de histórico removidos sem apagar questões; a exclusão do pacote mostra uma confirmação com contagens e remove somente questões sem outros vínculos.
- Integridade: questões referenciadas por outro pacote, coleção, atividade, resposta, revisão ou anotação são preservadas; imagens, blobs e textos-base só são eliminados quando não há questões remanescentes que os utilizem.
- Tarefas: pacotes podem ser transformados em tarefas pendentes, resolvidos imediatamente ou combinados com outros pacotes. O gerador permite filtros por área, matéria, assunto/subassunto e dificuldade, seleção de todas, sorteio por quantidade ou seleção manual paginada, além de ordem embaralhada.
- Atividades: tarefas pendentes podem ser iniciadas ou excluídas sem remover as questões do banco. As tarefas usam o armazenamento de atividades já existente e entram nos backups.
- Desempenho: filtros de 7, 30, 90 dias ou todo o histórico; comparação com o período anterior; precisão nas respondidas separada do aproveitamento total; contagem de acertos, erros, questões em branco, questões únicas, atividades, tempo e revisões.
- Diagnóstico: análises por área, matéria e todos os assuntos/subassuntos informados nas questões; evolução visual; histórico de atividades com acesso ao resultado detalhado; aviso sobre amostras pequenas; motivos de erro autodeclarados; recomendações que criam tarefas.
- Relatório: botão para imprimir ou salvar o painel de desempenho como PDF pelo diálogo de impressão do navegador.
- Compatibilidade: não há alteração de estrutura do IndexedDB. A versão 1.5.0 atualiza o identificador do aplicativo e o cache do Service Worker, preservando os bancos locais e backups anteriores.
- A estimativa inspirada na TRI continua experimental e só usa itens com parâmetros calibrados; não representa uma nota oficial.


## v1.5.1

- A detecção de duplicatas agora reconhece questões com enunciado e alternativas idênticos mesmo quando os IDs das imagens ou do texto-base diferem. Correspondências somente pelo conteúdo exigem escolha manual.
- Cada duplicata pode ser enriquecida, mantida como está ou substituída integralmente pela versão importada, independentemente da quantidade de informações.
- A prévia compara a quantidade de informações da versão atual e da importada, destacando quando a importada contém menos dados e oferecendo uma ação em lote para marcar essas substituições; cada questão ainda pode ser ajustada individualmente.
- A substituição mantém o ID original da questão, a data de criação, favoritos e histórico de respostas, além de preservar até cinco versões anteriores.
- A tela de detalhes da questão permite restaurar uma das versões anteriores; a versão que estava ativa também é arquivada.
- Não há alteração estrutural no IndexedDB. A atualização preserva os bancos locais e backups da versão 1.5.0. O cache offline foi atualizado para 1.5.1.


## v1.5.2

- Excluir um pacote agora remove todas as questões vinculadas a ele, mesmo quando também aparecem em outros pacotes, coleções ou favoritos. Referências de tarefas pendentes, atividades em andamento, revisões, coleções e outros registros de importação são atualizadas para não deixar vínculos quebrados.
- A ação de histórico passou a ser explícita: **Excluir pacote e questões**. Não existe mais uma opção de apagar apenas o histórico e deixar as questões importadas soltas no banco.
- Na primeira abertura, o Grafia consulta o diário local de alterações para identificar pacotes apagados em versões anteriores e remover as questões órfãs que ficaram para trás.
- Atividades concluídas e resultados anteriores são preservados. A exclusão de um pacote não apaga o histórico de desempenho já concluído.
- Não há alteração estrutural no IndexedDB. O cache offline foi atualizado para 1.5.2.


## v1.5.3

- Atividades em execução podem ser pausadas por **Salvar e sair**, voltando à tela de criação.
- A área **Atividades salvas** lista tarefas pausadas, mostra o progresso e permite continuar ou excluir cada uma.
- É possível acumular várias atividades pausadas e criar novas sem substituir as anteriores.
- O cronômetro acumula apenas o tempo de execução e mantém o tempo restante quando a atividade é pausada.
- As respostas, grifos, marcações de revisão e alternativas eliminadas continuam vinculadas à atividade salva.
- A exclusão de questões de um pacote agora também atualiza atividades pausadas.
- Nenhuma mudança estrutural no IndexedDB; a nova versão preserva os dados locais existentes. O cache offline foi atualizado para 1.5.3.



A versão 1.6.1 substitui a paleta Cool Steel pela paleta Holst (Deep Navy, Slate Blue, Sage, Beige e Ivory) em toda a interface, atualiza as cores do PWA e renova o cache para garantir a entrega dos novos estilos.


A versão 1.6.2 adota a identidade monocromática Royal Charcoal em toda a interface e nos ícones do PWA. A atualização não altera o banco local nem os formatos de importação.

## Identidade visual

A versão 1.7.0 restaura a identidade Classic Red Glass: fundos bordô e vinho, superfícies translúcidas em vermelho profundo, acentos crimson e tipografia clara. O tema é aplicado à interface, aos estados de interação e às cores do PWA; os ícones clássicos em vermelho são preservados.


A versão 1.6.4 adota a identidade visual Forest Glass aprovada: fundos verde-profundo, superfícies de vidro verde, acentos sálvia e texto menta. Foram renovados o fundo atmosférico, os cartões, a barra superior, a navegação, os botões, os estados das alternativas, os indicadores, os ícones do PWA e a cor do navegador. O banco local, a estrutura de dados e os formatos JSON + ZIP permanecem inalterados.


## Atualização 1.7.0 — Modelo universal de questões

- Introduz o schema de importação 2.0.0 com blocos ordenados para parágrafos, títulos, citações, poemas/estrofes/versos, listas, fórmulas, estruturas químicas, tabelas, imagens, diagramas, gráficos como imagem, divisores, código e destaques.
- Adiciona comando estruturado e alternativas compostas por blocos, incluindo fórmulas e imagens.
- Mantém a compatibilidade de leitura e exportação de conteúdo legado do schema 1.0.0.
- Separa estrutura de dados e apresentação: os blocos são renderizados em uma composição editorial contínua, sem cartões individuais obrigatórios.
- Restaura a identidade Classic Red Glass, substituindo o tema Forest/Cool Steel por fundos bordô e vermelho profundo com acentos crimson.
- O reconhecimento de PDFs/OCR por IA não faz parte desta atualização: o importador continua recebendo pacotes estruturados em ZIP único (ou JSON com ZIP de imagens separado, para compatibilidade).


## Atualização 1.7.1 — Textos-base compartilhados

Corrige a validação de questões cujo enunciado é fornecido por um `textBaseId` válido: o importador deixa de marcá-las como incompletas quando o conteúdo compartilhado existe no pacote. Nenhuma alteração no banco de dados é necessária.


## Atualização 1.7.2 — Validação de textos-base compartilhados

A prévia de importação agora reconhece um texto-base compartilhado válido como parte do enunciado da questão. Questões vinculadas por `textBaseId` deixam de ser marcadas incorretamente como incompletas. A validação também confirma que o texto-base possui conteúdo textual ou blocos estruturados.


## Atualização 1.7.3 — Relações de texto-base e identidade visual

- A prévia mantém disponíveis os textos-base já existentes no banco, separando os registros resolvidos daqueles que precisam ser gravados.
- O importador reconhece vínculos declarados tanto em `question.textBaseId` quanto em `textBase.questionIds`/`textBase.questions`, além de aliases comuns do campo de vínculo.
- A validação verifica se o texto-base referenciado realmente existe e contém texto ou blocos estruturados.
- Questões sem enunciado próprio exibem uma prévia explícita do texto-base compartilhado no banco de questões.
- A paleta mantém o vermelho clássico como acento, mas reduz sua saturação, brilho e presença nos fundos, painéis e botões.


## v1.8.9 — associação automática de imagens nas alternativas

O importador agora extrai referências de figuras diretamente dos objetos das alternativas (image/imagem/images/imagens, figure/figura, imageFile/imagePath e campos equivalentes), associa blocos visuais estruturados e resolve caminhos do ZIP sem diferenciar maiúsculas e minúsculas. A organização manual continua opcional, apenas para correções pontuais.


## Atualização 1.9.0 — imagens em posições específicas

- O editor de imagens da importação agora oferece posições imediatamente antes/depois de cada bloco de enunciado ou comando.
- Imagens ancoradas não são renderizadas novamente no bloco original nem agrupadas no fim do enunciado.
- A ordem é preservada também na exportação do pacote; não houve alteração do schema 2.0.0/3.0.0 nem migração destrutiva do banco local.
- Para inserir uma imagem no meio de um parágrafo, divida o parágrafo em dois blocos e escolha `after_block:<id>` no primeiro bloco.
