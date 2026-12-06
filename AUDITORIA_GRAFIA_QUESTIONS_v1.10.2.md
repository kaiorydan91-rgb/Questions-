# Auditoria técnica — Grafia Questions v1.10.2

## Objetivo

Corrigir a montagem da opção **Prova ENEM** para que a escolha das questões não seja aleatória. O gerador passa a selecionar por metas de composição, construídas a partir de recorrência histórica de matérias e assuntos, com controles adicionais de dificuldade, recursos visuais, habilidades, fontes e ordem da prova.

## Como a seleção funciona

1. **Elegibilidade.** O código principal aplica os filtros selecionados de áreas, matérias, assuntos e dificuldade; remove Espanhol, questões discursivas, anuladas, sem alternativas A–E válidas ou sem gabarito válido. Quando solicitado, exclui questões que já tenham resposta completa registrada em qualquer atividade.
2. **Integridade de texto-base.** As questões ligadas ao mesmo texto-base entram como uma unidade indivisível. A seleção usa programação dinâmica para atingir exatamente o alvo de 45 sem dividir esses grupos.
3. **Distribuição entre matérias.** Metas de quantidade são calculadas com pesos históricos por matéria, recalculados conforme as matérias que realmente existem no conjunto elegível. Exemplo para Ciências Humanas: Geografia 309, História 242, Filosofia 128 e Sociologia 126 ocorrências na base de referência (805 no total). Em um conjunto completo de 45, isso resulta em metas próximas de 17, 14, 7 e 7.
4. **Distribuição temática.** Dentro de cada matéria, assuntos reconhecidos recebem pesos de recorrência/prioridade histórica. Questões com assunto não reconhecido continuam elegíveis, em categorias residuais identificadas pelo próprio assunto e com peso coletivo menor; nunca são eliminadas só por não corresponderem a um rótulo do perfil.
5. **Dificuldade.** Como alvo orientador, o algoritmo tenta aproximar 30% Fácil, 50% Média e 20% Difícil, utilizando os rótulos cadastrados nas próprias questões. A meta é flexível e é ajustada quando o banco tem poucos itens classificados em algum nível.
6. **Recursos visuais.** O algoritmo busca aproximadamente 40% de questões com imagens, gráficos, tabelas, diagramas ou fórmulas estruturadas. O alvo é limitado pelo acervo e não pressupõe que toda edição do ENEM tenha exatamente essa proporção.
7. **Habilidades e fontes.** Há bônus de variedade para habilidades e fontes menos representadas no conjunto candidato, favorecendo cobertura mais ampla sem substituir os pesos de matéria/assunto.
8. **Ordenação.** Após selecionar, a prova intercala matérias, assuntos, dificuldade e formatos para evitar blocos longos e repetitivos. Um grupo de texto-base permanece contíguo e na ordem interna correta.
9. **Determinismo.** Os desempates usam hash estável dos identificadores. O mesmo banco e os mesmos filtros produzem a mesma seleção; não há sorteio no módulo estratégico.

## Distribuição do exame preservada

- 45 questões por área; de 45 a 180 questões conforme a seleção.
- Linguagens + Humanas formam o primeiro dia; Natureza + Exatas formam o segundo.
- Quando a área integral de Linguagens é selecionada, o gerador reserva 5 questões de Inglês e 40 das demais matérias de Linguagens. Espanhol permanece excluído conforme a configuração solicitada.
- A opção de não repetir questões resolvidas continua usando as respostas completas registradas em todo o banco de atividades.
- Cada dia é criado como tarefa pendente. O cronômetro e o fluxo normal de atividades foram mantidos.

## Limites importantes

- A Matriz de Referência do Inep estabelece eixos cognitivos, competências, habilidades e objetos de conhecimento; ela não publica uma quota fixa oficial de questões por assunto nem uma divisão obrigatória de Fácil/Média/Difícil. Portanto, os pesos temáticos e as metas de dificuldade deste montador são estimativas de planejamento, não a matriz interna de elaboração do Inep.
- As metas de dificuldade dependem do preenchimento correto de `difficulty` nas questões. Questões sem classificação continuam elegíveis, mas não entram na meta por nível.
- A identificação visual depende dos campos estruturados do schema (`images`, `tables`, `charts`, `figures`, `equations`, `diagrams`, `content` e `command.content`). Imagens não cadastradas como recurso estruturado podem não ser contabilizadas.
- Assuntos fora dos aliases reconhecidos permanecem no grupo residual. Melhorar a classificação do banco melhora a precisão temática.
- O gerador não calcula TRI, não calibra parâmetros psicométricos e não reproduz o processo sigiloso de elaboração do Inep. Ele produz um simulado estratégico com base no banco pessoal do usuário.
- Se os filtros reduzirem o conjunto elegível ou se grupos de texto-base impedirem o total exato, o aplicativo informa a insuficiência e não cria uma prova incompleta.

## Fontes de referência usadas para a estratégia

- Inep, **Matrizes de Referência | Enem** (publicação de 17 jul. 2026): https://www.gov.br/inep/pt-br/centrais-de-conteudo/acervo-linha-editorial/publicacoes-institucionais/avaliacoes-e-exames-da-educacao-basica/matrizes-de-referencia-enem
- Inep, **Enem 2026: participantes iniciam segundo dia de provas** (15 nov. 2026): https://www.gov.br/inep/pt-br/centrais-de-conteudo/noticias/enem/enem-2026-participantes-iniciam-segundo-dia-de-provas
- Passo ENEM, **Padrões estatísticos do ENEM 2009–2025** (base declarada de 34 provas e 3.060 questões catalogadas): https://passoenem.com.br/dicas/padroes-estatisticos-enem-2009-2025/
- Passo ENEM, **Prova do ENEM 2025: o que caiu por área e assunto** (180 questões; distribuição temática e proporção de recursos visuais): https://passoenem.com.br/dados/provas/enem-2025/

As fontes estatísticas externas são usadas como referência de recorrência e planejamento, não como garantia de previsão de questões futuras.

## Testes executados

Arquivo: `tests/enem-strategy.test.mjs` (Node.js test runner).

1. Proporção de matérias em Ciências Humanas e total exato de 45.
2. Distribuição de Biologia, Física e Química em Ciências da Natureza.
3. Prioridade de assuntos recorrentes em Matemática, mantendo variedade.
4. Segmentação de 5 Inglês + 40 demais questões de Linguagens.
5. Preservação integral de grupos de texto-base.
6. Alternância de matérias e assuntos na ordenação.
7. Seleção determinística com banco e filtros idênticos.
8. Fechamento de totais de 45, 90, 135 e 180 questões.
9. Identificação de gráficos e imagens estruturados dentro das alternativas.
10. Inclusão e identificação individual de assuntos fora dos perfis conhecidos.

**Resultado:** 10 testes aprovados, 0 falhas. Também foram verificadas a sintaxe dos módulos JavaScript e a inclusão do novo módulo no cache offline.

## Compatibilidade

- Sem alteração na versão estrutural do IndexedDB.
- Sem alteração do schema Grafia 2.0.0 ou do formato de importação/exportação.
- Sem migração destrutiva; configurações antigas e atividades comuns permanecem no mesmo fluxo.
