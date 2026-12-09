# Auditoria técnica — Grafia Questions 1.13.0

**Base revisada:** Grafia Questions 1.12.0 — Schema 3.0.0  
**Versão entregue:** 1.13.0  
**Schema de pacotes:** 3.0.0 (sem alteração da estrutura do IndexedDB)

## Correções realizadas

1. Removidas declarações duplicadas dos renderizadores de figuras que permitiam que uma versão incompleta substituísse a implementação mais completa, especialmente em estruturas químicas.
2. Restaurada a compatibilidade de blocos legados `chart` e `diagram` associados a imagens e de blocos `chemistry` que representam fórmulas textuais ou MathML.
3. Fortalecida a validação de gráficos: tipos, séries, pontos, categorias, escalas, pontos de dispersão, valores de gráficos circulares e coordenadas.
4. Corrigidos casos de dispersão com pontos em tuplas `[x, y]` e de tabelas malformadas que antes podiam ser normalizadas de forma silenciosa.
5. Adicionados limites defensivos para conteúdo aninhado, tabelas, gráficos, curvas, geometrias, diagramas e estruturas químicas, reduzindo o risco de travamento ao analisar pacotes muito grandes ou complexos.
6. Ajustado o renderizador de gráficos circulares para não converter valores negativos em fatias de valor zero silenciosamente.
7. Corrigido o pré-cache do Service Worker para incluir todas as dependências do importador com a mesma versão.
8. Corrigido o fallback offline: a página inicial só é usada como fallback para navegação, nunca para substituir uma resposta ausente de JavaScript ou CSS.
9. Garantido o fechamento da conexão com o IndexedDB no worker de importação tanto em sucesso quanto em erro.
10. Atualizada a documentação do formato atual para Schema 3.0.0.

## Limites defensivos de conteúdo

- Até 24 níveis de aninhamento; 500 blocos por lista e 2.000 blocos estruturados por chamada de normalização.
- Gráficos e curvas: até 12 séries e 5.000 pontos; funções polinomiais: até 12 coeficientes.
- Geometria: até 200 formas, 5.000 vértices totais e 200 rótulos.
- Diagramas: até 200 nós e 500 conexões.
- Estruturas químicas: até 200 átomos e 500 ligações.
- Tabelas: até 300 linhas, 5 linhas de cabeçalho e 30 colunas.
- JSON de importação: até 100 MB; ZIP: até 512 MB, com limite individual de 100 MB por arquivo.

Esses limites são salvaguardas para renderização no navegador; não são limites recomendados para o tamanho habitual de uma questão.

## Verificações executadas

- **87/87 testes automatizados aprovados** (`node --test tests/*.test.mjs`).
- Sintaxe de todos os módulos JavaScript e do Service Worker verificada com `node --check`.
- HTML analisado estruturalmente; nenhum ID duplicado.
- CSS analisado com parser; 1.005 regras e nenhum erro de sintaxe reportado.
- Manifesto e modelo JSON válidos.
- Nenhuma referência local ausente no HTML, nos imports JavaScript ou na lista de pré-cache do Service Worker.
- Nenhuma declaração de função duplicada identificada no escaneamento estático dos módulos JavaScript.
- ZIP do aplicativo testado no ciclo de exportar/ler; cobertura de arquivos armazenados e DEFLATE, integridade CRC e rejeição de caminhos que tentam sair da pasta do pacote.
- Compatibilidade de importação para pacotes Schema 1.0.0, 2.0.0 e 3.0.0 coberta pelos testes existentes.

## Limitação conhecida da auditoria

A execução visual em navegador real não pôde ser concluída neste ambiente. O Chromium disponível travou até ao abrir um HTML de teste vazio, por isso não foi possível validar o DOM renderizado, a experiência de toque ou o comportamento visual em Android. Essa limitação não foi contabilizada como teste aprovado.

A aprovação dos testes automatizados e das verificações estáticas reduz riscos conhecidos, mas não constitui prova de ausência absoluta de bugs. Recomenda-se validar a interface no dispositivo após instalar o pacote, especialmente a importação de um pacote de teste com figuras nativas nas alternativas.
