# Grafia Questions — atualização 1.10.5

## Escopo

Esta atualização implementa somente os ajustes solicitados para a correção de respostas, montagem de provas ENEM e seleção de questões na criação de atividades. O formato dos dados, o banco local e o schema dos pacotes não foram alterados.

## Alterações

1. **Resposta correta sem duplicação visual**
   - Quando a resposta escolhida está correta, o painel de correção mostra a alternativa correta uma única vez, em um cartão único e amplo.
   - Quando a resposta está incorreta, a comparação entre “Sua resposta” e “Gabarito” continua disponível.

2. **Personalização da prova ENEM no banco geral**
   - Opção para não incluir questões já resolvidas na plataforma; a verificação usa o histórico global de respostas.
   - Opção para ativar ou desativar o cronômetro.
   - Duração configurável para cada dia de prova.
   - Mantida a seleção estratégica de questões e a organização em dois dias.

3. **Prova ENEM a partir de pacote**
   - O construtor de atividades de pacote ganhou o modo “Criar como prova do ENEM”.
   - As áreas disponíveis são limitadas às áreas presentes no pacote selecionado.
   - Pode excluir questões já resolvidas na plataforma e configurar cronômetro e duração dos dois dias.
   - A seleção é restrita às questões do pacote ou conjunto de pacotes fornecido; não completa a prova com questões externas do banco geral.
   - A geração respeita os grupos de texto-base e a distribuição estratégica existente.

4. **Links de questões mais compactos**
   - Reduzidos padding, espaçamento e tipografia dos itens de questão na formação de atividades, preservando a identificação e a leitura das informações.

## Validações executadas

- Sintaxe JavaScript de `js/app.js`: aprovada.
- Sintaxe JavaScript de `js/import-worker.js`: aprovada.
- Sintaxe de `sw.js`: aprovada.
- Testes automatizados: **38 aprovados, 0 falhas**.
- Verificação estática do HTML: 134 IDs identificados, sem IDs duplicados; referências locais conferidas sem caminhos ausentes.
- Cache e referências de arquivos estáticos atualizados para a versão 1.10.5.

## Limites da auditoria

Os testes executados são testes automatizados e verificações estáticas. Não foi realizada uma sessão completa de teste manual em navegador ou dispositivo móvel. Recomenda-se testar no aparelho a abertura do modal de pacote, a seleção das áreas ENEM, a criação dos dois dias de prova e a apresentação do painel de correção após a importação.

## Compatibilidade e preservação

- Versão do aplicativo: **1.10.5**.
- Schema dos pacotes: inalterado.
- Banco local/IndexedDB: sem migração ou limpeza introduzida nesta atualização.
- Arquivos de dados e questões existentes: preservados.
