# Sudoku Lab — Coloração de Grafos

Aplicação interativa da Atividade 4 de Matemática Discreta.

## Executar
Abra `index.html` em um navegador moderno. Não é necessário instalar dependências ou iniciar servidor.

## Modelo matemático
- 81 vértices: uma casa por célula do Sudoku.
- 810 arestas: ligam células que compartilham linha, coluna ou bloco 3 × 3.
- 9 cores: os valores de 1 a 9.
- Resolução por backtracking com heurísticas MRV e DSATUR.

O algoritmo mantém as pistas originais e valida a solução encontrada. O gerador garante ao menos uma solução válida; não afirma unicidade para todo tabuleiro.

