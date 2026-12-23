# Próximas features

Lista em ordem sugerida. "Com chave" = só para quem tem a chave de acesso; "Aberta" = qualquer pessoa.

## Pedidas

### 1. Aba "Meus erros" (com chave)

Transforma em problema as posições das próprias partidas em que o jogador entregou material.

- [ ] API: rota protegida que sorteia uma posição de `games` com a tag `hung_piece`, que ainda não estivesse perdida e em que o erro custou caro
- [ ] Tela: mostra a posição antes do erro, sem dizer qual foi o lance; o jogador procura um melhor
- [ ] Aceitar qualquer lance bom, não só o melhor (o Stockfish do navegador confere, como no sandbox)
- [ ] Depois de responder: mostrar o que foi jogado, o melhor lance e o link para a partida
- [ ] Repetir: posição errada volta alguns dias depois; acertada volta cada vez mais tarde
- [ ] A aba não aparece no menu para quem não tem a chave

Pronto quando: quem tem a chave resolve posições das próprias partidas, e a API recusa quem não tem.

### 2. Aba "Desafio diário" (aberta)

Os mesmos problemas para todo mundo, trocados todo dia, tirados do banco de problemas que o site já tem.

- [ ] Três por dia: um médio, um difícil e um longo (temas `long` e `veryLong`)
- [ ] Escolha pela data (horário de Brasília), sem repetir por um bom tempo
- [ ] API: rota aberta, com o mesmo limite por IP dos problemas
- [ ] Uma tentativa valendo por problema; depois dá para treinar à vontade
- [ ] Sequência de dias guardada no navegador (e no banco para quem tem a chave)
- [ ] Botão de compartilhar o resultado sem entregar a solução

Pronto quando: duas pessoas em aparelhos diferentes, sem chave, veem os mesmos problemas no mesmo dia.

### 3. Neve de Natal (aberta)

Botão de floco de neve no canto: faz nevar, sempre atrás do tabuleiro, e troca o fundo marrom por verde de árvore.

- [x] Botão e animação (`apps/web/src/components/Snow.tsx`), só de 1º de dezembro a 10 de janeiro
- [x] Publicar no site

## Já começadas

### 4. Bots fracos que erram como gente

O código novo dos níveis 400 a 1000 está pronto em `apps/web/src/lib/engine.ts`, mas falta medir e publicar.

- [ ] Medir a força de cada nível contra o bot atual e contra o Stockfish com rating conhecido
- [ ] Ajustar para a dificuldade subir em degraus, com atenção à passagem de 1000 para 1200
- [ ] Publicar no site

### 5. Importar blitz e bullet do chess.com

- [ ] Testar a opção `TIME_CLASSES` de `import-chesscom.ts` com uma partida

## Ideias (a decidir)

- [ ] **Freio de mão no modo treino:** aviso opcional "tem peça sua atacada" antes de confirmar o lance, sem dizer qual
- [ ] **Painel de evolução (com chave):** peças entregues por partida ao longo do tempo, para ver se o treino funciona
- [ ] **Importação automática do chess.com (com chave):** buscar as partidas novas uma vez por dia
- [ ] **Aviso de análise parada:** mostrar no site quando o worker de casa está há muito tempo sem dar sinal
