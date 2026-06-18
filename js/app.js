/* app.js — UI, interação, persistência e undo do Number Match */
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const boardEl = $('board');
  const scoreEl = $('score');
  const remainingEl = $('remaining');
  const overlayEl = $('overlay');
  const finalScoreEl = $('final-score');
  const toastEl = $('toast');
  const STORE_KEY = 'number-match-state';

  let state = null;
  let selected = -1;          // índice da 1ª célula selecionada (-1 = nenhuma)
  let undoStack = [];         // pilha de snapshots (strings)
  const UNDO_LIMIT = 30;
  const POP_MS = 260;        // duração do efeito visual de remoção (≈ CSS .25s)
  let hintTimer = null;

  // ---- Persistência ----------------------------------------------------
  function save() {
    try { localStorage.setItem(STORE_KEY, Game.serialize(state)); } catch (_) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return Game.deserialize(raw);
    } catch (_) {}
    return null;
  }

  function pushUndo() {
    undoStack.push(Game.serialize(state));
    if (undoStack.length > UNDO_LIMIT) undoStack.shift();
    refreshButtons();
  }

  // ---- Render ----------------------------------------------------------
  function render() {
    const frag = document.createDocumentFragment();
    state.cells.forEach((c, i) => {
      const el = document.createElement('div');
      el.className = 'cell' + (c.cleared ? ' cleared' : '');
      el.dataset.i = i;
      el.textContent = c.cleared ? '' : c.value;
      frag.appendChild(el);
    });
    // Completa a última linha parcial com células vazias (só visual: fecha a
    // grade até o fim da linha; não fazem parte do jogo nem são clicáveis).
    const C = Game.cols(state);
    const fillers = (C - state.cells.length % C) % C;
    for (let f = 0; f < fillers; f++) {
      const el = document.createElement('div');
      el.className = 'cell filler';
      frag.appendChild(el);
    }
    boardEl.replaceChildren(frag);
    if (selected >= 0) {
      const sel = boardEl.querySelector(`.cell[data-i="${selected}"]`);
      if (sel) sel.classList.add('selected');
    }
    updateStats();
  }

  function updateStats() {
    scoreEl.textContent = state.score;
    remainingEl.textContent = Game.remaining(state);
  }

  function refreshButtons() {
    $('btn-undo').disabled = undoStack.length === 0;
  }

  // ---- Toast -----------------------------------------------------------
  let toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
      setTimeout(() => { toastEl.hidden = true; }, 200);
    }, 1500);
  }

  // ---- Seleção / jogada ------------------------------------------------
  function clearSelection() {
    selected = -1;
    boardEl.querySelectorAll('.cell.selected').forEach(el => el.classList.remove('selected'));
  }
  function clearHint() {
    boardEl.querySelectorAll('.cell.hint').forEach(el => el.classList.remove('hint'));
    clearTimeout(hintTimer);
  }

  function onCellTap(i) {
    clearHint();
    const cell = state.cells[i];
    if (!cell || cell.cleared) return;

    if (selected === -1) {
      selected = i;
      markSelected(i, true);
      return;
    }
    if (selected === i) { // toque na mesma célula = desmarca
      clearSelection();
      return;
    }

    const a = selected;
    if (Game.isValidMatch(state, a, i)) {
      // A lógica é aplicada JÁ (não depende da animação terminar — animationend
      // pode nunca disparar com aba em segundo plano ou prefers-reduced-motion).
      pushUndo();
      Game.tryMatch(state, a, i);
      clearSelection();
      animatePop(a, i);            // efeito visual cosmético sobre o DOM atual
      const finish = () => {
        const removed = Game.removeFullRows(state);
        render();
        save();
        if (removed > 0) toast(`Linha eliminada! +${removed * 50}`);
        if (Game.isWon(state)) win();
      };
      setTimeout(finish, POP_MS);  // timer é confiável; animação é só enfeite
    } else {
      // par inválido → seleciona a nova célula
      clearSelection();
      selected = i;
      markSelected(i, true);
    }
  }

  function markSelected(i, on) {
    const el = boardEl.querySelector(`.cell[data-i="${i}"]`);
    if (el) el.classList.toggle('selected', on);
  }

  // Marca as células recém-casadas para o "pop" visual (sem gatear a lógica).
  function animatePop(i, j) {
    [i, j].forEach(k => {
      const el = boardEl.querySelector(`.cell[data-i="${k}"]`);
      if (el) { el.classList.remove('selected'); el.classList.add('clearing'); }
    });
  }

  // ---- Botões ----------------------------------------------------------
  function doAdd() {
    clearHint(); clearSelection();
    const snapshot = Game.serialize(state); // captura ANTES de mutar
    if (Game.addNumbers(state)) {
      undoStack.push(snapshot);
      if (undoStack.length > UNDO_LIMIT) undoStack.shift();
      refreshButtons();
      render(); save();
    }
  }

  function doHint() {
    clearHint(); clearSelection();
    const pair = Game.findHint(state);
    if (!pair) { toast('Sem jogadas — use Adicionar'); return; }
    pair.forEach(k => {
      const el = boardEl.querySelector(`.cell[data-i="${k}"]`);
      if (el) el.classList.add('hint');
    });
    hintTimer = setTimeout(clearHint, 2500);
  }

  function doUndo() {
    if (undoStack.length === 0) return;
    clearHint(); clearSelection();
    state = Game.deserialize(undoStack.pop());
    render(); save(); refreshButtons();
  }

  function startGame(level) {
    clearHint(); clearSelection();
    state = Game.newGame(level);
    undoStack = [];
    overlayEl.hidden = true;
    render(); save(); refreshButtons(); syncLevels();
  }

  function doNew() { startGame(state.level); } // recomeça no nível atual

  // Reflete o nível ativo nos botões do seletor.
  function syncLevels() {
    document.querySelectorAll('#levels .lvl').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.level === state.level);
    });
  }

  function win() {
    finalScoreEl.textContent = state.score;
    overlayEl.hidden = false;
    try { localStorage.removeItem(STORE_KEY); } catch (_) {}
  }

  // ---- Eventos ---------------------------------------------------------
  boardEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || cell.classList.contains('cleared')) return;
    onCellTap(Number(cell.dataset.i));
  });
  $('btn-add').addEventListener('click', doAdd);
  $('btn-hint').addEventListener('click', doHint);
  $('btn-undo').addEventListener('click', doUndo);
  $('btn-new').addEventListener('click', doNew);
  $('btn-overlay-new').addEventListener('click', doNew);

  // Seletor de dificuldade: trocar de nível inicia um novo jogo nesse nível.
  $('levels').addEventListener('click', (e) => {
    const btn = e.target.closest('.lvl');
    if (!btn || btn.dataset.level === state.level) return; // ignora o nível já ativo
    startGame(btn.dataset.level);
  });

  // ---- Boot ------------------------------------------------------------
  state = load() || Game.newGame(Game.DEFAULT_LEVEL);
  render();
  refreshButtons();
  syncLevels();

  // Service worker (PWA / offline)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').catch(() => {});
    });
  }
})();
