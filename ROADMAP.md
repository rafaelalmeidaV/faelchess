# Próximas features

Lista em ordem sugerida. "Com chave" = só para quem tem a chave de acesso; "Aberta" = qualquer pessoa.

## Pedidas

### 1. Aba "Meus erros" (com chave)

Transforma em problema as posições das próprias partidas em que o jogador entregou material.

- [x] API: posições com a tag `hung_piece` em que ainda dava para jogar e o erro custou caro; recusa quem não tem a chave
- [x] Tela: o jogador procura um lance melhor, e qualquer lance bom vale (o Stockfish do navegador confere)
- [x] Depois de responder: o que foi jogado, o melhor lance e o link para a partida naquele lance
- [x] Repetição: errada volta em 2 dias; acertada, em 7, 21, 60 e 180
- [x] A aba não aparece para quem não tem a chave
- [x] Publicar no site

### 2. Aba "Desafio diário" (aberta)

Três problemas longos por dia, iguais para todo mundo, trocados à meia-noite de Brasília.

- [x] Difícil (1800+), Mestre (2100+) e Insano (2400+), todos com 4 lances ou mais; sem repetir por 1000 dias
- [x] Pontos: 10, 20 e 30; metade para quem resolve depois de errar
- [x] Calendário com os pontos de cada dia e os dias pulados, sequência atual e melhor sequência
- [x] Histórico no banco para quem tem a chave, no navegador para os outros
- [x] Compartilhar o resultado sem entregar a solução
- [x] Publicar no site

### 3. Neve de Natal (aberta)

Botão de floco de neve no canto: faz nevar, sempre atrás do tabuleiro, e troca o fundo marrom por verde de árvore.

- [x] Botão e animação (`apps/web/src/components/Snow.tsx`), só de 1º de dezembro a 10 de janeiro
- [x] Publicar no site
- [x] Neve acumulando embaixo da tela, com limite
- [x] Publicar a neve acumulada

## Já começadas

### 4. Importar blitz e bullet do chess.com

- [ ] Testar a opção `TIME_CLASSES` de `import-chesscom.ts` com uma partida

## Ideias (a decidir)

- [ ] **Freio de mão no modo treino:** aviso opcional "tem peça sua atacada" antes de confirmar o lance, sem dizer qual
- [ ] **Painel de evolução (com chave):** peças entregues por partida ao longo do tempo, para ver se o treino funciona
- [ ] **Importação automática do chess.com (com chave):** buscar as partidas novas uma vez por dia
- [ ] **Aviso de análise parada:** mostrar no site quando o worker de casa está há muito tempo sem dar sinal
