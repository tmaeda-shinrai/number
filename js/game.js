/* game.js — lógica pura do Number Match (sem DOM, fácil de testar)
 *
 * Modelo do estado:
 *   { cols, cells: [{ value: 1..9, cleared: bool }], score, addsUsed, rounds }
 *
 * Regras de par válido: dois números IGUAIS ou que SOMAM 10, conectados por
 * adjacência (horizontal/vertical/diagonal, ignorando células limpas no
 * caminho) ou consecutivos na ordem de leitura (pulando células limpas).
 */
const Game = (() => {
  const COLS = 9;

  // ---- Criação / estado -------------------------------------------------
  function rnd() { return 1 + Math.floor(Math.random() * 9); }

  // Níveis de dificuldade. A dificuldade vem de DOIS fatores:
  //  - rows: tamanho inicial do tabuleiro;
  //  - style: como os números são arranjados (densidade de matches prontos).
  const LEVELS = {
    facil:   { rows: 4, style: 'paired' },  // pares lado a lado → muitos matches
    medio:   { rows: 6, style: 'random' },  // aleatório uniforme
    dificil: { rows: 8, style: 'sparse' },  // aleatório + reduz pares adjacentes
  };
  const DEFAULT_LEVEL = 'medio';

  function shuffle(arr) {
    for (let k = arr.length - 1; k > 0; k--) {
      const m = Math.floor(Math.random() * (k + 1));
      [arr[k], arr[m]] = [arr[m], arr[k]];
    }
    return arr;
  }

  function match2(a, b) { return a === b || a + b === 10; }

  // Conta os pares "prontos" no início: vizinhos conectáveis com nada limpo
  // (sequencial na leitura, vertical e as duas diagonais).
  function countEasy(cells, C) {
    const n = cells.length;
    let m = 0;
    for (let i = 0; i < n; i++) {
      const v = cells[i].value, c = i % C;
      if (i + 1 < n && match2(v, cells[i + 1].value)) m++;                 // sequencial
      if (i + C < n && match2(v, cells[i + C].value)) m++;                 // vertical
      if (c < C - 1 && i + C + 1 < n && match2(v, cells[i + C + 1].value)) m++; // ↘
      if (c > 0     && i + C - 1 < n && match2(v, cells[i + C - 1].value)) m++; // ↙
    }
    return m;
  }

  // Embaralha por trocas gananciosas para REDUZIR os matches prontos (mais difícil).
  function deCluster(cells, C) {
    let best = countEasy(cells, C);
    for (let iter = 0; iter < 500 && best > 0; iter++) {
      const i = Math.floor(Math.random() * cells.length);
      const j = Math.floor(Math.random() * cells.length);
      if (i === j) continue;
      [cells[i], cells[j]] = [cells[j], cells[i]];
      const now = countEasy(cells, C);
      if (now < best) best = now;
      else [cells[i], cells[j]] = [cells[j], cells[i]]; // desfaz se não melhorou
    }
  }

  // Gera os valores iniciais conforme o estilo do nível.
  function generate(rows, style) {
    const total = rows * COLS;
    if (style === 'paired') {
      // Monta pares (iguais ou que somam 10) e os mantém lado a lado.
      const blocks = [];
      while (blocks.length * 2 + 2 <= total) {
        const a = rnd();
        const b = Math.random() < 0.5 ? a : 10 - a; // 10-a sempre 1..9
        blocks.push([a, b]);
      }
      const vals = [];
      shuffle(blocks).forEach(bk => vals.push(bk[0], bk[1]));
      while (vals.length < total) vals.push(rnd());
      return vals.map(v => ({ value: v, cleared: false }));
    }
    const cells = [];
    for (let i = 0; i < total; i++) cells.push({ value: rnd(), cleared: false });
    if (style === 'sparse') deCluster(cells, COLS);
    return cells;
  }

  function newGame(level = DEFAULT_LEVEL) {
    const key = LEVELS[level] ? level : DEFAULT_LEVEL;
    const cfg = LEVELS[key];
    return {
      cols: COLS,
      cells: generate(cfg.rows, cfg.style),
      score: 0, addsUsed: 0, rounds: 0,
      level: key,
    };
  }

  function cols(state) { return state.cols || COLS; }
  function rowCount(state) { return Math.ceil(state.cells.length / cols(state)); }

  // Quantidade de números ainda em jogo.
  function remaining(state) {
    return state.cells.reduce((n, c) => n + (c.cleared ? 0 : 1), 0);
  }

  function isWon(state) { return remaining(state) === 0; }

  // ---- Conexão / match --------------------------------------------------
  function valuesMatch(a, b) {
    return a.value === b.value || a.value + b.value === 10;
  }

  // Próxima célula NÃO limpa após o índice i (ordem de leitura).
  function nextCellInReading(state, i) {
    for (let j = i + 1; j < state.cells.length; j++) {
      if (!state.cells[j].cleared) return j;
    }
    return -1;
  }

  // Todas as células estritamente entre i e j (passo `step`) estão limpas?
  function pathClear(state, i, j, step) {
    for (let k = i + step; k < j; k += step) {
      if (!state.cells[k].cleared) return false;
    }
    return true;
  }

  // Os dois índices estão conectados por alguma das 4 regras?
  function canConnect(state, i, j) {
    if (i === j) return false;
    const a = Math.min(i, j), b = Math.max(i, j);
    const C = cols(state);
    const ra = Math.floor(a / C), ca = a % C;
    const rb = Math.floor(b / C), cb = b % C;

    // 1) Sequencial na ordem de leitura (pulando limpas).
    if (nextCellInReading(state, a) === b) return true;

    // 2) Horizontal: mesma linha.
    if (ra === rb) return pathClear(state, a, b, 1);

    // 3) Vertical: mesma coluna.
    if (ca === cb) return pathClear(state, a, b, C);

    // 4) Diagonal: |Δlinha| === |Δcoluna|.
    if (rb - ra === cb - ca) return pathClear(state, a, b, C + 1); // ↘
    if (rb - ra === ca - cb) return pathClear(state, a, b, C - 1); // ↙

    return false;
  }

  // Par é jogável? (existe, não limpo, valores casam e há conexão)
  function isValidMatch(state, i, j) {
    if (i === j) return false;
    const a = state.cells[i], b = state.cells[j];
    if (!a || !b || a.cleared || b.cleared) return false;
    return valuesMatch(a, b) && canConnect(state, i, j);
  }

  // Aplica o par: marca limpas, soma pontos. Retorna true se aplicou.
  function tryMatch(state, i, j) {
    if (!isValidMatch(state, i, j)) return false;
    state.cells[i].cleared = true;
    state.cells[j].cleared = true;
    state.score += 10;
    return true;
  }

  // ---- Limpeza de linhas completas -------------------------------------
  // Remove linhas 100% limpas; reindexa o tabuleiro. Retorna nº de linhas.
  function removeFullRows(state) {
    const C = cols(state);
    const kept = [];
    let removed = 0;
    for (let r = 0; r < rowCount(state); r++) {
      const row = state.cells.slice(r * C, r * C + C);
      const full = row.length > 0 && row.every(c => c.cleared);
      if (full) removed++;
      else kept.push(...row);
    }
    state.cells = kept;
    state.score += removed * 50; // bônus por linha
    return removed;
  }

  // ---- Adicionar números -----------------------------------------------
  // Copia todos os números restantes (ordem de leitura) para o fim.
  function addNumbers(state) {
    const extra = state.cells
      .filter(c => !c.cleared)
      .map(c => ({ value: c.value, cleared: false }));
    if (extra.length === 0) return false;
    state.cells.push(...extra);
    state.addsUsed++;
    state.rounds++;
    return true;
  }

  // ---- Dica -------------------------------------------------------------
  // Primeiro par jogável encontrado, ou null.
  function findHint(state) {
    const n = state.cells.length;
    for (let i = 0; i < n; i++) {
      if (state.cells[i].cleared) continue;
      for (let j = i + 1; j < n; j++) {
        if (state.cells[j].cleared) continue;
        if (isValidMatch(state, i, j)) return [i, j];
      }
    }
    return null;
  }

  function hasMoves(state) { return findHint(state) !== null; }

  // ---- Serialização -----------------------------------------------------
  function serialize(state) {
    return JSON.stringify({
      cols: cols(state),
      cells: state.cells.map(c => [c.value, c.cleared ? 1 : 0]),
      score: state.score,
      addsUsed: state.addsUsed,
      rounds: state.rounds,
      level: state.level || DEFAULT_LEVEL,
    });
  }

  function deserialize(str) {
    const o = JSON.parse(str);
    return {
      cols: o.cols || COLS,
      cells: (o.cells || []).map(([v, cl]) => ({ value: v, cleared: !!cl })),
      score: o.score || 0,
      addsUsed: o.addsUsed || 0,
      rounds: o.rounds || 0,
      level: LEVELS[o.level] ? o.level : DEFAULT_LEVEL,
    };
  }

  return {
    COLS, LEVELS, DEFAULT_LEVEL, newGame, cols, rowCount, remaining, isWon,
    valuesMatch, nextCellInReading, canConnect, isValidMatch,
    tryMatch, removeFullRows, addNumbers, findHint, hasMoves,
    serialize, deserialize,
  };
})();

// Permite reuso em testes Node, mantendo uso no navegador.
if (typeof module !== 'undefined' && module.exports) module.exports = Game;
