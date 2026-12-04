export const SIZE = 9;
export const ALL_DIGITS_MASK = 0b1111111110;

const FULL_DIGITS = Array.from({ length: SIZE }, (_, index) => index + 1);
const BOX_INDEX = Array.from({ length: SIZE }, (_, row) =>
  Array.from({ length: SIZE }, (_, column) => Math.floor(row / 3) * 3 + Math.floor(column / 3)),
);

function shuffle(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function makePeers() {
  return Array.from({ length: SIZE * SIZE }, (_, index) => {
    const row = Math.floor(index / SIZE);
    const column = index % SIZE;
    const peers = new Set();

    for (let peer = 0; peer < SIZE; peer += 1) {
      if (peer !== column) peers.add(row * SIZE + peer);
      if (peer !== row) peers.add(peer * SIZE + column);
    }

    const boxRow = Math.floor(row / 3) * 3;
    const boxColumn = Math.floor(column / 3) * 3;
    for (let boxR = boxRow; boxR < boxRow + 3; boxR += 1) {
      for (let boxC = boxColumn; boxC < boxColumn + 3; boxC += 1) {
        const peerIndex = boxR * SIZE + boxC;
        if (peerIndex !== index) peers.add(peerIndex);
      }
    }

    return [...peers];
  });
}

const PEERS = makePeers();

function popcount(mask) {
  let count = 0;
  let remaining = mask;
  while (remaining !== 0) {
    remaining &= remaining - 1;
    count += 1;
  }
  return count;
}

function bitToDigit(bit) {
  return 31 - Math.clz32(bit);
}

/** Gera uma grade completa usando permutações de uma solução-base válida. */
export function createSolvedGrid() {
  const rowOrder = shuffle([0, 1, 2]).flatMap((band) =>
    shuffle([0, 1, 2]).map((withinBand) => band * 3 + withinBand),
  );
  const columnOrder = shuffle([0, 1, 2]).flatMap((stack) =>
    shuffle([0, 1, 2]).map((withinStack) => stack * 3 + withinStack),
  );
  const symbols = shuffle(FULL_DIGITS);
  const transpose = Math.random() < 0.5;

  return rowOrder.map((row) =>
    columnOrder.map((column) => {
      const sourceRow = transpose ? column : row;
      const sourceColumn = transpose ? row : column;
      const pattern = (sourceRow * 3 + Math.floor(sourceRow / 3) + sourceColumn) % SIZE;
      return symbols[pattern];
    }),
  );
}

/** Remove células aleatórias de uma grade resolvida; assim, a solução é garantida. */
export function createPuzzle(clueCount = 30) {
  if (!Number.isInteger(clueCount) || clueCount < 17 || clueCount > 81) {
    throw new RangeError('A quantidade de pistas deve ser um número inteiro entre 17 e 81.');
  }

  const solution = createSolvedGrid();
  const puzzle = solution.map((row) => [...row]);
  const positions = shuffle(Array.from({ length: SIZE * SIZE }, (_, index) => index));
  const removedCount = SIZE * SIZE - clueCount;

  for (const position of positions.slice(0, removedCount)) {
    puzzle[Math.floor(position / SIZE)][position % SIZE] = 0;
  }

  const givenMask = puzzle.map((row) => row.map((value) => value !== 0));
  return { puzzle, solution, givenMask };
}

/**
 * Resolve por backtracking com MRV, DSATUR e grau residual, expondo os passos.
 * Cada evento expõe a grade corrente enquanto o iterador está pausado.
 */
export function* solveSudokuSteps(inputGrid) {
  const stats = { nodes: 0, backtracks: 0, deadEnds: 0 };
  const validationError = validateInputGrid(inputGrid);
  if (validationError) {
    return { solved: false, grid: cloneGrid(inputGrid), stats, error: validationError };
  }

  const grid = cloneGrid(inputGrid);
  const rowMasks = Array(SIZE).fill(0);
  const columnMasks = Array(SIZE).fill(0);
  const boxMasks = Array(SIZE).fill(0);

  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const digit = grid[row][column];
      if (digit === 0) continue;
      const bit = 1 << digit;
      const box = BOX_INDEX[row][column];
      if ((rowMasks[row] & bit) || (columnMasks[column] & bit) || (boxMasks[box] & bit)) {
        return { solved: false, grid, stats, error: 'As pistas contêm um conflito na linha, coluna ou região.' };
      }
      rowMasks[row] |= bit;
      columnMasks[column] |= bit;
      boxMasks[box] |= bit;
    }
  }

  function* search() {
    stats.nodes += 1;
    let bestIndex = -1;
    let bestMask = 0;
    let bestCount = SIZE + 1;
    let bestSaturation = -1;
    let bestDegree = -1;

    for (let row = 0; row < SIZE; row += 1) {
      for (let column = 0; column < SIZE; column += 1) {
        if (grid[row][column] !== 0) continue;

        const box = BOX_INDEX[row][column];
        const usedMask = rowMasks[row] | columnMasks[column] | boxMasks[box];
        const candidateMask = ALL_DIGITS_MASK & ~usedMask;
        const candidateCount = popcount(candidateMask);

        if (candidateCount === 0) {
          stats.deadEnds += 1;
          return false;
        }

        const index = row * SIZE + column;
        const saturation = popcount(usedMask);
        let residualDegree = 0;
        for (const peerIndex of PEERS[index]) {
          if (grid[Math.floor(peerIndex / SIZE)][peerIndex % SIZE] === 0) residualDegree += 1;
        }

        if (
          candidateCount < bestCount ||
          (candidateCount === bestCount && saturation > bestSaturation) ||
          (candidateCount === bestCount && saturation === bestSaturation && residualDegree > bestDegree)
        ) {
          bestIndex = index;
          bestMask = candidateMask;
          bestCount = candidateCount;
          bestSaturation = saturation;
          bestDegree = residualDegree;
        }
      }
    }

    if (bestIndex === -1) return true;

    const row = Math.floor(bestIndex / SIZE);
    const column = bestIndex % SIZE;
    const box = BOX_INDEX[row][column];
    let candidates = bestMask;

    while (candidates !== 0) {
      const bit = candidates & -candidates;
      candidates &= candidates - 1;
      const digit = bitToDigit(bit);

      grid[row][column] = digit;
      rowMasks[row] |= bit;
      columnMasks[column] |= bit;
      boxMasks[box] |= bit;
      yield { type: 'assign', index: bestIndex, digit, grid, stats: { ...stats } };

      if (yield* search()) return true;

      grid[row][column] = 0;
      rowMasks[row] &= ~bit;
      columnMasks[column] &= ~bit;
      boxMasks[box] &= ~bit;
      stats.backtracks += 1;
      yield { type: 'backtrack', index: bestIndex, digit, grid, stats: { ...stats } };
    }

    return false;
  }

  const solved = yield* search();
  return {
    solved,
    grid,
    stats,
    error: solved ? null : 'Este tabuleiro não possui solução válida.',
  };
}

/** Resolve de forma síncrona, consumindo os mesmos passos da busca animável. */
export function solveSudoku(inputGrid) {
  const steps = solveSudokuSteps(inputGrid);
  let state = steps.next();
  while (!state.done) state = steps.next();
  return state.value;
}

export function isValidCompleteGrid(grid) {
  if (!isGridShapeAndValuesValid(grid)) return false;
  const expected = ALL_DIGITS_MASK;

  for (let row = 0; row < SIZE; row += 1) {
    let rowMask = 0;
    let columnMask = 0;
    let boxMask = 0;
    for (let offset = 0; offset < SIZE; offset += 1) {
      rowMask |= 1 << grid[row][offset];
      columnMask |= 1 << grid[offset][row];
      const boxRow = Math.floor(row / 3) * 3 + Math.floor(offset / 3);
      const boxColumn = (row % 3) * 3 + (offset % 3);
      boxMask |= 1 << grid[boxRow][boxColumn];
    }
    if (rowMask !== expected || columnMask !== expected || boxMask !== expected) return false;
  }

  return true;
}

export function preservesClues(puzzle, solution) {
  if (!isGridShapeAndValuesValid(puzzle) || !isGridShapeAndValuesValid(solution)) return false;
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      if (puzzle[row][column] !== 0 && puzzle[row][column] !== solution[row][column]) return false;
    }
  }
  return true;
}

export function validateSolution(puzzle, solution) {
  return isValidCompleteGrid(solution) && preservesClues(puzzle, solution);
}

export function countClues(grid) {
  return grid.reduce((total, row) => total + row.filter((value) => value !== 0).length, 0);
}

function validateInputGrid(grid) {
  if (!isGridShapeAndValuesValid(grid)) {
    return 'O tabuleiro deve ser uma matriz 9 × 9 com valores inteiros de 0 a 9.';
  }
  for (let row = 0; row < SIZE; row += 1) {
    for (let column = 0; column < SIZE; column += 1) {
      const digit = grid[row][column];
      if (digit === 0) continue;
      for (const peerIndex of PEERS[row * SIZE + column]) {
        if (peerIndex <= row * SIZE + column) continue;
        if (grid[Math.floor(peerIndex / SIZE)][peerIndex % SIZE] === digit) {
          return 'As pistas contêm um conflito na linha, coluna ou região.';
        }
      }
    }
  }
  return null;
}

function isGridShapeAndValuesValid(grid) {
  return Array.isArray(grid) && grid.length === SIZE && grid.every((row) =>
    Array.isArray(row) && row.length === SIZE && row.every((value) =>
      Number.isInteger(value) && value >= 0 && value <= SIZE,
    ),
  );
}

function cloneGrid(grid) {
  return Array.isArray(grid) ? grid.map((row) => (Array.isArray(row) ? [...row] : row)) : grid;
}
