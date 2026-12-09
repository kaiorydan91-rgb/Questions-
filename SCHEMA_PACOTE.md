# Formato de importação do Grafia Questions — schema 3.0.0

O Grafia Questions aceita pacotes `3.0.0`, `2.0.0` e continua lendo pacotes legados `1.0.0`. O schema 3.0.0 evolui para representar uma questão como uma composição ordenada de elementos, sem obrigar que o enunciado seja um único parágrafo ou que as alternativas sejam apenas texto.

## Arquivos do pacote

1. `pacote-questoes.json` — obrigatório. Contém questões, estruturas, gabaritos, classificação e referências a recursos.
2. `pacote-imagens.zip` — opcional. Contém arquivos citados em `images[].file`.

Imagens não devem ser incorporadas em base64 no JSON. Use caminhos relativos únicos dentro do ZIP.

## Estrutura geral

```json
{
  "schemaVersion": "3.0.0",
  "packageId": "identificador-estavel-unico",
  "packageName": "Nome do pacote",
  "generatedAt": "2026-11-22T12:00:00.000Z",
  "source": { "name": "Instituição", "exam": "Prova", "year": 2026 },
  "textBases": [],
  "questions": []
}
```

`packageId` deve permanecer estável quando o mesmo conjunto for reanalisado ou reimportado. Cada questão também precisa de um `id` globalmente único e estável. Não use IDs genéricos como `1`, `2` ou `Q001` em pacotes diferentes.

## Conceito central: sequência de blocos

Nos schemas 2.0.0 e 3.0.0, `content` é uma lista ordenada de blocos. A ordem da lista é a ordem em que o aluno deve ler os elementos. Os blocos não criam cartões visuais separados: o Grafia os apresenta em uma composição contínua, respeitando a estrutura interna de cada um.

Cada bloco aceita `id` e `type`, além dos campos específicos do tipo. Campos adicionais são preservados no registro, mas tipos desconhecidos são sinalizados para revisão e recebem uma apresentação de fallback; não serão interpretados como HTML.

### Tipos de bloco disponíveis

| `type` | Campos principais | Uso |
|---|---|---|
| `paragraph` | `text` | Parágrafo normal; aceita quebras de linha, links Markdown e negrito/itálico simples |
| `heading` | `text` | Título ou subtítulo interno |
| `quote` | `text` | Citação ou trecho destacado |
| `poem` | `stanzas` | Poema com estrofes e versos preservados |
| `list` | `ordered`, `listType`, `items` | Lista ordenada ou não ordenada; itens podem ter `children` |
| `formula` | `latex`, `mathml`, `label` | Expressão matemática; MathML é preferível para renderização fiel e LaTeX é preservado como origem/fallback |
| `chemistry` | `formula`, `mathml`, `label`, `spec` | Fórmula textual/MathML ou estrutura molecular vetorial no schema 3.0.0 |
| `table` | `title`, `headers`, `rows`, `caption` | Tabela com células e suporte a `colSpan`/`rowSpan` |
| `image` | `assetId`, `alt`, `caption` | Imagem referenciada em `images[]` |
| `diagram` | `assetId`, `alt`, `caption`, `spec` | Imagem legada ou diagrama vetorial de nós e conexões no schema 3.0.0 |
| `chart` | `assetId`, `alt`, `caption`, `spec` | Imagem legada ou gráfico estatístico vetorial no schema 3.0.0 |
| `divider` | — | Separador visual discreto |
| `code` | `text` | Trecho monoespaçado ou código impresso no material |
| `callout` | `text` | Observação ou destaque lateral |
| `command` | `text` ou `children` | Comando da questão, com destaque editorial próprio |

### Exemplo de enunciado misto

```json
{
  "id": "BIO-2026-001",
  "area": "Ciências da Natureza",
  "subject": "Biologia",
  "primaryTopic": "Bioquímica",
  "type": "multiple_choice",
  "content": [
    { "id": "p1", "type": "paragraph", "text": "A água participa de inúmeros processos biológicos." },
    {
      "id": "poema1",
      "type": "poem",
      "stanzas": [
        ["Primeiro verso", "Segundo verso"],
        ["Terceiro verso", "Quarto verso"]
      ]
    },
    { "id": "formula1", "type": "chemistry", "formula": "H2O" },
    { "id": "p2", "type": "paragraph", "text": "Sua geometria molecular influencia suas propriedades." }
  ],
  "command": {
    "content": [
      { "type": "paragraph", "text": "Considerando essas informações, assinale a alternativa correta." }
    ]
  },
  "alternatives": {
    "A": "Sua natureza polar.",
    "B": "Sua composição exclusivamente iônica.",
    "C": "Sua estrutura apolar."
  },
  "answer": "A"
}
```

`statement` continua aceito para questões simples e para compatibilidade com o schema anterior. Se `content` existir, ele é a sequência principal do corpo da questão. Questões podem usar `statement`, `content` ou ambos; quando ambos são fornecidos, `content` é a composição principal e `statement` fica como texto complementar legado, não é duplicado automaticamente.

## Poemas, listas e enumerações

Cada item de `stanzas` representa uma estrofe; cada string dentro da estrofe representa um verso. Não coloque quebras de estrofe apenas com espaços ou linhas vazias dentro de um parágrafo.

```json
{
  "type": "poem",
  "stanzas": [
    ["Verso 1", "Verso 2"],
    ["Verso 3", "Verso 4"]
  ]
}
```

Listas usam `ordered: true` para numeração e `ordered: false` para marcadores. Também aceitam `listType: "numbered"` ou `listType: "ordered"`. Cada item pode conter texto e blocos filhos.

```json
{
  "type": "list",
  "ordered": true,
  "items": [
    { "text": "Primeiro item" },
    { "text": "Segundo item", "children": [
      { "type": "paragraph", "text": "Detalhe do segundo item." }
    ]}
  ]
}
```

## Matemática e química

Blocos `formula` aceitam `latex` ou `mathml`. O MathML é renderizado pelo suporte nativo do navegador, com uma lista restrita de elementos e atributos permitidos. Para expressões complexas, forneça `mathml` e mantenha a expressão original em `latex` para portabilidade e edição.

```json
{
  "type": "formula",
  "label": "Expressão matemática",
  "latex": "\\frac{x^2+1}{2} = \\sqrt{9}",
  "mathml": "<math><mfrac><mrow><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></mrow><mn>2</mn></mfrac><mo>=</mo><msqrt><mn>9</mn></msqrt></math>"
}
```

Para química, `formula` aceita texto como `H2O`, `Ca(OH)2` ou `Fe^{3+}`. Índices e cargas simples são apresentados como subscritos e sobrescritos. Use MathML para estruturas que exijam ligações, alinhamentos ou notação mais complexa.

O renderizador LaTeX incluído é deliberadamente de compatibilidade e cobre notações comuns; ele não substitui um motor TeX completo. Não dependa da conversão automática de qualquer comando LaTeX arbitrário.

## Tabelas

`headers` contém as células do cabeçalho e `rows` contém arrays de células. Uma célula pode ser uma string ou objeto com `text`, `colSpan` e `rowSpan`. Isso permite cabeçalhos agrupados e células mescladas.

```json
{
  "type": "table",
  "title": "Resultados observados",
  "headerRows": [
    [
      { "text": "Amostra", "rowSpan": 2 },
      { "text": "Medições", "colSpan": 2 }
    ],
    ["Antes", "Depois"]
  ],
  "rows": [
    ["A", "12", "18"],
    ["B", "9", "14"]
  ],
  "caption": "Valores apresentados no experimento."
}
```

## Imagens e figuras legadas do schema 2.0.0

No schema 2.0.0, os blocos `image`, `diagram` e `chart` podem apontar para um recurso cadastrado em `images[]` pelo mesmo `assetId`. A imagem deve estar no ZIP, no caminho indicado em `images[].file`. No schema 3.0.0, gráficos e diagramas reconstruíveis devem preferencialmente usar `spec` vetorial; `image` continua disponível para fotografias, charges e outras fontes visuais originais.

```json
{
  "content": [
    { "type": "paragraph", "text": "Observe a representação a seguir." },
    { "type": "image", "assetId": "IMG-001", "alt": "Circuito elétrico" },
    { "type": "paragraph", "text": "Considere os componentes representados." }
  ],
  "images": [
    {
      "id": "IMG-001",
      "file": "imagens/IMG-001.webp",
      "position": "statement",
      "alt": "Circuito elétrico com bateria e resistores",
      "caption": "Esquema do circuito",
      "kind": "essential",
      "essential": true
    }
  ]
}
```

Para preservar a leitura de cadernos impressos, use um bloco `image` no ponto exato em que a figura aparece no fluxo de leitura. `images[].position` continua sendo aceito para pacotes legados e imagens auxiliares, como imagens de resolução ou comentários.

Para inserir uma imagem entre partes do enunciado sem depender apenas do início/final, use `position` com `before_block:<id>` ou `after_block:<id>`. O `<id>` deve corresponder ao `id` de um bloco de `content` (ou de `command.content`). O editor de importação também oferece essas posições no seletor de cada imagem. Uma imagem ancorada é renderizada exatamente antes/depois do bloco indicado; ela não é repetida na posição antiga do bloco visual. Para posicionar uma figura no meio de um parágrafo, divida o texto em dois blocos `paragraph` com IDs distintos e ancore a imagem entre eles.

```json
{
  "content": [
    { "id": "intro", "type": "paragraph", "text": "Texto que introduz a figura." },
    { "id": "followup", "type": "paragraph", "text": "Texto que continua após a figura." }
  ],
  "images": [
    { "id": "IMG-001", "file": "imagens/IMG-001.png", "position": "after_block:intro", "alt": "Tabela completa" }
  ]
}
```

Imagens aceitas: PNG, JPEG, WebP, GIF e SVG. O importador verifica o tipo real do arquivo, tamanho e CRC. Não reutilize o mesmo `assetId` para imagens diferentes.

## Alternativas multimodais

As alternativas também podem conter blocos. Use um array em `content` dentro de cada alternativa ou o mapa `alternativeContent`.

```json
{
  "alternatives": {
    "A": { "content": [ { "type": "formula", "latex": "x^2 + 2x + 1 = 0" } ] },
    "B": { "content": [ { "type": "image", "assetId": "ALT-B" } ] },
    "C": "Alternativa textual normal."
  },
  "alternativeContent": {
    "A": [ { "type": "formula", "latex": "x^2 + 2x + 1 = 0" } ],
    "B": [ { "type": "image", "assetId": "ALT-B" } ]
  },
  "images": [
    { "id": "ALT-B", "file": "imagens/ALT-B.webp", "position": "option:B", "alt": "Gráfico da alternativa B" }
  ],
  "answer": "B"
}
```

O formato `alternativeContent` é útil para exportação interna do Grafia; os dois modos são aceitos na importação. As chaves precisam corresponder às alternativas existentes. A imagem também deve constar em `images[]` e no ZIP. Para vincular uma figura diretamente à alternativa, use `position: "option:B"` (também são normalizados `alternative:B`, `alternative_B`, `alternative-B`, `alternative B`, `alternativa:B`, `alt B` e `option_B`).

### Referências automáticas de imagens nas alternativas

Além do formato canônico `images[]` com `position: "option:B"`, o importador também identifica referências declaradas diretamente dentro de cada alternativa. Por exemplo:

```json
{
  "alternatives": {
    "A": { "text": "Primeira opção", "image": "imagens/alt-a.png" },
    "B": { "text": "Segunda opção", "images": ["imagens/alt-b1.png", "imagens/alt-b2.png"] }
  }
}
```

Também são aceitos campos equivalentes como `imagem`, `figure`, `figura`, `imageFile`, `imagePath`, `arquivoImagem`, além de blocos `image`, `diagram` ou `chart` dentro do conteúdo estruturado da alternativa. O importador converte essas referências automaticamente para `images[]`, associa cada arquivo à letra correspondente e inclui as imagens na questão sem exigir edição manual na prévia.

Para imagens declaradas no nível da questão, também são aceitos `option`, `alternative`, `alternativa`, `letter` ou `letra` como substitutos de `position`. Caminhos são resolvidos sem diferenciar maiúsculas e minúsculas; quando houver nomes de arquivo ambíguos, a importação informa o conflito em vez de associar a figura errada.

## Texto-base compartilhado

`textBases` continua permitindo compartilhar um mesmo material entre várias questões. Um texto-base aceita `content` como texto corrido ou `blocks` como lista estruturada. Questões vinculadas usam `textBaseId`.

```json
{
  "textBases": [
    {
      "id": "TB-001",
      "title": "Texto I",
      "blocks": [
        { "type": "heading", "text": "A cidade contemporânea" },
        { "type": "paragraph", "text": "Primeiro parágrafo..." },
        { "type": "quote", "text": "Trecho citado..." }
      ]
    }
  ]
}
```

Para compartilhar um material, crie um único objeto e informe o mesmo `textBaseId` nas questões vinculadas. O Grafia preserva a ordem original das questões e apresenta o material compartilhado uma vez por grupo na atividade. Esse é o formato canônico. Para compatibilidade, a importação também consegue recuperar vínculos declarados no próprio texto-base por `questionIds` ou `questions`; após a leitura, as relações são normalizadas para `question.textBaseId`. A prévia mantém disponíveis os textos-base já armazenados no banco, mesmo quando eles não precisam ser gravados novamente.

## Imagens auxiliares e posições legadas

Além dos blocos de imagem, o array `images` aceita posições antigas:

- `before_statement`
- `statement` ou `after_statement`
- `after_text_base`
- `option:A`, `option:B` etc.
- `after_alternatives`
- `explanation`
- `alternative_explanation:A`, `alternative_comment:A` etc.

Imagens de resolução geral e comentários individuais podem coexistir com imagens do enunciado e das alternativas no mesmo array `images` e no mesmo ZIP.

## Tipos de questão e classificação

O Grafia Questions continua aceitando:

- `multiple_choice`: resposta única por alternativas; `answer` deve corresponder à chave da alternativa.
- `true_false`: `answer` deve ser `V` ou `F`.
- `assertion_set`: múltiplas afirmações; `statements` recebe objetos `{ "id": "S1", "text": "..." }` e `answer` contém a sequência V/F, por exemplo `"VFV"`.

Questões discursivas continuam fora do escopo do banco objetivo atual. Não as converta automaticamente para múltipla escolha.

`area` deve ser `Linguagens`, `Ciências Humanas`, `Ciências da Natureza` ou `Exatas`. Matérias reconhecidas: Português, Literatura, Inglês, Espanhol, Artes, Educação Física, História, Geografia, Filosofia, Sociologia, Biologia, Química, Física e Matemática.

`primaryTopic` é o assunto principal. `secondaryTopics`, `subtopics`, `relatedSubjects`, `prerequisites` e `skills` são listas opcionais. `difficulty` aceita `Fácil`, `Média` ou `Difícil`.

`triParameters` aceita `a`, `b` e `c`. Não invente parâmetros; omita o objeto quando não houver calibração empírica confiável. A estimativa do aplicativo é experimental e não representa a TRI oficial do ENEM.

## Compatibilidade com schema 1.0.0

O importador continua aceitando o formato anterior com `statement`, `alternatives` textuais e arrays posicionais `images`, `tables` e `equations`. Questões antigas não precisam ser reimportadas para continuarem funcionando. Ao exportar um pacote do banco, o Grafia gera `schemaVersion: "3.0.0"` e mantém os campos legados necessários, acrescentando `content`, `command` e `alternativeContent` quando existirem.

## Integridade e limites

- IDs de questão devem ser únicos e estáveis.
- `assetId` deve identificar um arquivo de imagem único.
- Blocos de imagem precisam apontar para `images[]`.
- Links externos aceitam apenas HTTP e HTTPS.
- Tipos de bloco não reconhecidos são sinalizados para revisão e não são executados como HTML.
- Blocos aninhados aceitam até 24 níveis; uma questão pode conter até 2.000 blocos estruturados, com até 500 por lista.
- Figuras vetoriais têm limites para evitar arquivos que travem o navegador: gráficos e curvas aceitam até 12 séries e 5.000 pontos; funções polinomiais aceitam até 12 coeficientes.
- Geometria aceita até 200 formas, 5.000 vértices totais e 200 rótulos; diagramas aceitam até 200 nós e 500 conexões; estruturas químicas aceitam até 200 átomos e 500 ligações.
- Tabelas aceitam até 300 linhas, 5 linhas de cabeçalho e 30 colunas.
- Questões incompletas podem ser corrigidas ou removidas antes da importação.
- O pacote pode ser distribuído em um único ZIP contendo um único JSON de pacote e os arquivos de imagem referenciados. O JSON pode ficar na raiz ou dentro de uma pasta; os caminhos relativos das imagens são preservados. Para compatibilidade, o importador também lê arquivos antigos com JSON e ZIP de imagens separados, além de pacotes únicos que contenham o ZIP de imagens aninhado. ZIP64 e ZIPs criptografados não são aceitos nesta versão.

## Limite desta atualização

O schema 3.0.0 e seu renderizador permitem representar blocos estruturados e figuras vetoriais nativas. O reconhecimento automático de PDFs, OCR, interpretação de layout e reconstrução por IA ainda não estão implementados dentro do site. Para importar um PDF com alta fidelidade, o processo de digitalização externo deve produzir o JSON 3.0.0 e os arquivos de imagem, reunidos em um único ZIP para importação no Grafia. O formato 2.0.0 continua aceito para pacotes legados sem figuras vetoriais nativas.


## Schema 3.0.0 — figuras vetoriais nativas

O schema 3.0.0 mantém a composição ordenada do 2.0.0 e acrescenta figuras declarativas desenhadas pelo próprio Grafia. Os blocos podem aparecer no `content` (enunciado), `command.content`, `alternativeContent.A` (alternativas), resoluções e comentários. Não é necessário criar PNG/SVG para gráficos e esquemas que possam ser descritos por dados.

### Blocos gráficos

| `type` | Campos | Uso |
|---|---|---|
| `chart` | `spec.chartType`, `spec.data` ou `spec.series`, `spec.title` | Gráficos de barras agrupadas, linhas, área, dispersão e setores; pode ter mais de uma série |
| `plot` | `spec.xAxis`, `spec.yAxis`, `spec.series[].points` ou `coefficients` | Plano cartesiano quadriculado, múltiplas curvas, funções polinomiais e dados experimentais |
| `geometry` | `spec.shapes`, `spec.labels` | Polígonos, círculos, elipses, retângulos, segmentos e marcações geométricas |
| `diagram` | `spec.nodes`, `spec.edges` | Fluxogramas e diagramas com nós, conexões, setas e rótulos |
| `chemistry` | `spec.atoms`, `spec.bonds` | Estruturas moleculares 2D com átomos, cargas e ligações simples, duplas ou triplas |

As coordenadas das figuras usam uma área vetorial de referência 640 × 360. O SVG final é produzido pelo aplicativo; pacotes não podem fornecer JavaScript nem SVG arbitrário para execução. Os campos são declarativos: os dados descrevem o que desenhar e o Grafia monta a figura. Valores não reconhecidos ou escalas inconsistentes são sinalizados na revisão de importação.

#### Gráficos estatísticos com mais de uma série

O formato simples `spec.data` continua aceito. Para comparar grupos, use `spec.series`, em que cada série contém seu nome e os seus próprios dados. Os valores podem ser positivos, negativos ou zero. Os gráficos circulares aceitam uma única série.

```json
{
  "type": "chart",
  "spec": {
    "chartType": "bar",
    "title": "Comparação entre períodos",
    "yAxis": { "min": 0, "max": 30, "label": "Quantidade" },
    "series": [
      { "name": "2025", "data": [
        { "label": "Janeiro", "value": 12 },
        { "label": "Fevereiro", "value": 18 }
      ]},
      { "name": "2026", "data": [
        { "label": "Janeiro", "value": 20 },
        { "label": "Fevereiro", "value": 24 }
      ]}
    ]
  }
}
```

Tipos disponíveis: `bar`/`column`, `line`, `area`, `scatter`, `pie`, `doughnut` e `donut`. Para `scatter`, cada registro precisa de `x` e `y`. `showValues` e `showPoints` podem controlar rótulos e pontos; `xAxisLabel` e `yAxisLabel` nomeiam os eixos.

#### Curvas de funções no plano cartesiano

Além de listas de pontos, uma série pode ser criada a partir de um polinômio. `coefficients` usa a ordem decrescente dos expoentes: `[a, b, c]` representa `a·x² + b·x + c`. A amostragem é calculada no próprio Grafia, sem executar código recebido no pacote. O domínio pode ser definido em `domain` ou em `function.domain`; quando omitido, usa os limites do eixo x.

```json
{
  "type": "plot",
  "spec": {
    "title": "Funções quadráticas",
    "xAxis": { "label": "x", "min": -5, "max": 5 },
    "yAxis": { "label": "f(x)", "min": -2, "max": 12 },
    "grid": true,
    "series": [
      { "name": "f(x) = x² - 4", "coefficients": [1, 0, -4], "samples": 120 },
      { "name": "g(x) = -x² + 8", "function": { "type": "polynomial", "coefficients": [-1, 0, 8], "domain": [-4, 4] }}
    ]
  }
}
```

Séries experimentais continuam usando `points: [[x, y], ...]`. `showPoints` marca os pontos discretos. Não inclua expressões JavaScript ou funções executáveis.

### Exemplo: gráfico de barras em uma alternativa

```json
{
  "alternativeContent": {
    "B": [
      { "type": "paragraph", "text": "A representação correta é:" },
      {
        "type": "chart",
        "id": "grafico-alternativa-b",
        "spec": {
          "chartType": "bar",
          "title": "Consumo por período",
          "data": [
            { "label": "Manhã", "value": 12 },
            { "label": "Tarde", "value": 18 },
            { "label": "Noite", "value": 9 }
          ]
        }
      }
    ]
  }
}
```

### Exemplo: curvas no plano cartesiano

```json
{
  "type": "plot",
  "id": "curvas-comparadas",
  "spec": {
    "title": "Relação entre duas grandezas",
    "xAxis": { "label": "Tempo", "unit": "s", "min": 0, "max": 10 },
    "yAxis": { "label": "Posição", "unit": "m", "min": 0, "max": 100 },
    "grid": true,
    "showPoints": true,
    "series": [
      { "name": "Experimento A", "points": [[0,0],[2,15],[4,35],[6,60],[8,78],[10,90]] },
      { "name": "Experimento B", "points": [[0,0],[2,20],[4,40],[6,55],[8,68],[10,80]] }
    ]
  }
}
```

### Exemplo: estrutura química 2D

```json
{
  "type": "chemistry",
  "id": "estrutura-quimica",
  "spec": {
    "title": "Estrutura molecular",
    "atoms": [
      { "id": "C1", "element": "C", "x": 230, "y": 180 },
      { "id": "C2", "element": "C", "x": 320, "y": 180 },
      { "id": "O1", "element": "O", "x": 410, "y": 180 }
    ],
    "bonds": [
      { "from": "C1", "to": "C2", "order": 1 },
      { "from": "C2", "to": "O1", "order": 2 }
    ]
  }
}
```

### Figuras dentro das alternativas

`alternativeContent` é um objeto cujas chaves são as letras das alternativas e cujos valores são listas de blocos. Os mesmos tipos de bloco aceitos no enunciado podem ser usados nas alternativas. A imagem anexada a uma alternativa permanece disponível apenas para fotografias, charges, pinturas, mapas/imagens originais e figuras cuja reprodução vetorial não preserve a informação. Gráficos, tabelas, esquemas e estruturas químicas devem preferencialmente usar blocos nativos.

### Compatibilidade

O importador aceita `1.0.0`, `2.0.0` e `3.0.0`. O Grafia exporta novos pacotes como `3.0.0`. Questões antigas permanecem armazenadas e renderizáveis; não é necessário reimportá-las. O filtro de pacotes estruturados considera as versões `2.0.0` e `3.0.0`.
