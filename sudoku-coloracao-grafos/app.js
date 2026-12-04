import { countClues, createPuzzle, solveSudokuSteps, validateSolution } from './sudoku.js';

const boardBody = document.querySelector('#board-body');
const clueRange = document.querySelector('#clue-range');
const clueCountOutput = document.querySelector('#clue-count');
const generateButton = document.querySelector('#generate-btn');
const solveButton = document.querySelector('#solve-btn');
const statusBox = document.querySelector('#status-box');
const statusMessage = document.querySelector('#status-message');
const solveTime = document.querySelector('#solve-time');
const solveNodes = document.querySelector('#solve-nodes');
const puzzleNumber = document.querySelector('#puzzle-number');
const coloringProgressCount = document.querySelector('#coloring-progress-count');
const coloringProgressTrack = document.querySelector('#coloring-progress-track');
const coloringProgressFill = document.querySelector('#coloring-progress-fill');
const coloringStep = document.querySelector('#coloring-step');
const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

let currentPuzzle = null;
let currentGivenMask = null;
let puzzleSequence = 0;
let isSolving = false;

function renderBoard(grid, givenMask, solutionVisible = false, activeIndex = -1, stepType = 'assign') {
  boardBody.replaceChildren();

  for (let row = 0; row < 9; row += 1) {
    const tableRow = document.createElement('tr');
    for (let column = 0; column < 9; column += 1) {
      const cell = document.createElement('td');
      const value = grid[row][column];
      const isGiven = givenMask[row][column];
      cell.className = isGiven ? 'cell-given' : value === 0 ? 'cell-empty' : 'cell-solved';
      if (row * 9 + column === activeIndex) cell.classList.add(stepType === 'backtrack' ? 'cell-backtracked' : 'cell-active');
      const source = isGiven ? 'pista inicial' : value === 0 ? 'vazia' : 'cor atribuída pelo algoritmo';
      cell.setAttribute('aria-label', `Linha ${row + 1}, coluna ${column + 1}, ${value || 'sem valor'}, ${source}`);
      if (solutionVisible && !isGiven && value !== 0) cell.title = 'Número atribuído pelo algoritmo de coloração';
      cell.textContent = value === 0 ? '' : String(value);
      tableRow.append(cell);
    }
    boardBody.append(tableRow);
  }
}

function updateColoringProgress(grid, detail) {
  const colored = countClues(grid);
  const summary = `${colored} / 81`;
  coloringProgressCount.value = summary;
  coloringProgressCount.textContent = summary;
  coloringProgressTrack.setAttribute('aria-valuenow', String(colored));
  coloringProgressTrack.setAttribute('aria-valuetext', `${colored} de 81 vértices coloridos`);
  coloringProgressFill.style.width = `${(colored / 81) * 100}%`;
  if (detail) coloringStep.textContent = detail;
}

function setStatus(message, state = 'ready') {
  statusMessage.textContent = message;
  statusBox.classList.remove('is-success', 'is-error', 'is-busy');
  if (state === 'success') statusBox.classList.add('is-success');
  if (state === 'error') statusBox.classList.add('is-error');
  if (state === 'busy') statusBox.classList.add('is-busy');
}

function updateRangeDisplay() {
  const value = Number(clueRange.value);
  const percentage = ((value - 17) / (81 - 17)) * 100;
  clueCountOutput.value = String(value);
  clueCountOutput.textContent = String(value);
  clueRange.style.setProperty('--range-progress', `${percentage}%`);
}

function generateNewPuzzle() {
  const clueCount = Number(clueRange.value);
  const generated = createPuzzle(clueCount);
  currentPuzzle = generated.puzzle;
  currentGivenMask = generated.givenMask;
  puzzleSequence += 1;

  renderBoard(currentPuzzle, currentGivenMask);
  updateColoringProgress(currentPuzzle, `${countClues(currentPuzzle)} pistas pré-coloridas; vértices vazios aguardando o algoritmo.`);
  puzzleNumber.textContent = `SUDOKU Nº ${String(puzzleSequence).padStart(2, '0')}`;
  solveTime.textContent = '—';
  solveNodes.textContent = '—';
  setStatus(`Tabuleiro pronto · ${countClues(currentPuzzle)} pistas fixas`);
}

function formatDuration(milliseconds) {
  if (milliseconds < 1) return `${milliseconds.toFixed(3).replace('.', ',')} ms`;
  if (milliseconds < 1000) return `${milliseconds.toFixed(2).replace('.', ',')} ms`;
  return `${(milliseconds / 1000).toFixed(2).replace('.', ',')} s`;
}

async function solveCurrentPuzzle() {
  if (!currentPuzzle || isSolving) return;

  isSolving = true;
  generateButton.disabled = true;
  solveButton.disabled = true;
  clueRange.disabled = true;
  setStatus('Colorindo os vértices…', 'busy');
  solveTime.textContent = '…';
  solveNodes.textContent = '…';

  // Deixa o navegador renderizar o estado de atividade antes da sequência animada.
  await new Promise((resolve) => requestAnimationFrame(resolve));
  const steps = solveSudokuSteps(currentPuzzle);
  let computeMilliseconds = 0;
  const advance = () => {
    const started = performance.now();
    const state = steps.next();
    computeMilliseconds += performance.now() - started;
    return state;
  };
  let state = advance();
  let frameSteps = 0;
  let lastStep = null;

  while (!state.done) {
    const event = state.value;
    lastStep = { ...event, grid: event.grid.map((row) => [...row]) };
    frameSteps += 1;
    state = advance();

    if (frameSteps >= 4 || state.done) {
      const row = Math.floor(lastStep.index / 9) + 1;
      const column = (lastStep.index % 9) + 1;
      const colored = countClues(lastStep.grid);
      const detail = lastStep.type === 'assign'
        ? `Vértice (${row}, ${column}) recebe a cor ${lastStep.digit} · ${colored} de 81 coloridos.`
        : `Retrocesso em (${row}, ${column}): a cor ${lastStep.digit} foi removida · ${colored} de 81 coloridos.`;
      renderBoard(lastStep.grid, currentGivenMask, false, lastStep.index, lastStep.type);
      updateColoringProgress(lastStep.grid, detail);
      solveNodes.textContent = lastStep.stats.nodes.toLocaleString('pt-BR');
      setStatus(detail, 'busy');
      frameSteps = 0;
      if (!state.done) await new Promise((resolve) => setTimeout(resolve, prefersReducedMotion ? 0 : 28));
    }
  }

  const result = state.value;
  const elapsed = computeMilliseconds;

  solveTime.textContent = formatDuration(elapsed);
  solveNodes.textContent = result.stats.nodes.toLocaleString('pt-BR');

  if (!result.solved) {
    setStatus(result.error || 'Não foi possível encontrar uma solução.', 'error');
  } else if (!validateSolution(currentPuzzle, result.grid)) {
    setStatus('A solução encontrada não passou pela validação.', 'error');
  } else {
    renderBoard(result.grid, currentGivenMask, true);
    updateColoringProgress(result.grid, 'Coloração completa: os 81 vértices estão preenchidos sem conflitos.');
    setStatus(`Solução válida · ${result.stats.backtracks.toLocaleString('pt-BR')} retrocessos`, 'success');
  }

  isSolving = false;
  generateButton.disabled = false;
  solveButton.disabled = false;
  clueRange.disabled = false;
}

generateButton.addEventListener('click', generateNewPuzzle);
solveButton.addEventListener('click', solveCurrentPuzzle);
clueRange.addEventListener('input', updateRangeDisplay);
clueRange.addEventListener('change', generateNewPuzzle);

updateRangeDisplay();
generateNewPuzzle();
