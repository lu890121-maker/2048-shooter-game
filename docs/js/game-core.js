'use strict';
// --- src/config/GameConfig.ts ---




const GAME_CONFIG = {
  board: {
    cols: 5,
    maxRows: 7,
    capacity: 35,
    initialValues: [2, 4, 8, 16, 32],
    mergeMultiplier: 2,
    milestoneValue: 2048,
    celebrationMinValue: 128,
    maxSpawnValue: 32,
  },
  coins: {
    initial: 0,
    rewardMinValue: 128,
    rewardAmount: 10,
    deleteCost: 30,
    swapCost: 30,
    adRewardCoins: 50,
    adDailyCoinLimit: 3,
  },
  ads: {
    enabled: true,
    mockWhenUnavailable: false,
    rewardedVideoAdUnitId: 'adunit-ba602aa825291fbf',
    rewardedVideoAdUnitIds: {
      coins: 'adunit-ba602aa825291fbf',
      revive: 'adunit-0bb3b95d2585e2fd',
      double_reward: 'adunit-f68dd7d002b192ef',
    },
    bannerAdUnitId: 'adunit-182efefaff29ebf6',
    interstitialAdUnitId: 'adunit-f14b449fa71dd9bd',
    interstitialCooldownMs: 90000,
    interstitialFirstDelayMs: 60000,
    reviveRemoveCount: 3,
    maxRevivesPerRun: 1,
  },
  animation: {
    shootDurationMs: 360,
    mergeDurationMs: 380,
    gravityDurationMs: 280,
    chainStepPauseMs: 120,
    invalidShakeMs: 280,
    celebrationMs: 1900,
  },
  storageKeys: {
    bestScore: 'shooter2048_best_score',
    bestTile: 'shooter2048_best_tile',
    coins: 'shooter2048_coins_v3',
    soundEnabled: 'shooter2048_sound_enabled',
    musicEnabled: 'shooter2048_music_enabled',
    reducedMotion: 'shooter2048_reduced_motion',
    tutorialSeen: 'shooter2048_tutorial_seen',
    savedRun: 'shooter2048_saved_run_v3',
    adDaily: 'shooter2048_ad_daily_v1',
    rewardedValues: 'shooter2048_rewarded_values_v1',
  },
  spawnTable: [
    { value: 2, weight: 1, unlockAtBiggest: 0, enabled: true },
    { value: 4, weight: 1, unlockAtBiggest: 0, enabled: true },
    { value: 8, weight: 1, unlockAtBiggest: 0, enabled: true },
    { value: 16, weight: 1, unlockAtBiggest: 0, enabled: true },
    { value: 32, weight: 1, unlockAtBiggest: 0, enabled: true },
  ],
};

const TILE_COLORS = {
  2: '#F5B700',
  4: '#FF8C42',
  8: '#FF5D8F',
  16: '#2EC4B6',
  32: '#4E89FF',
  64: '#9B5DE5',
  128: '#F15BB5',
  256: '#00BBF9',
  512: '#FB5607',
  1024: '#06D6A0',
  2048: '#E63946',
  4096: '#7209B7',
  8192: '#118AB2',
  16384: '#D90429',
  32768: '#3A86FF',
  65536: '#FF006E',
};

function getTileStyle(value){
  const bg = TILE_COLORS[value] ?? '#334155';
  const text = '#FFFFFF';
  return {
    bg,
    bgDark: shadeHex(bg, -18),
    text,
    glow: value >= 2048 ? bg : undefined,
  };
}

function shadeHex(hex, percent){
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + Math.round((255 * percent) / 100)));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + Math.round((255 * percent) / 100)));
  const b = Math.max(0, Math.min(255, (num & 0xff) + Math.round((255 * percent) / 100)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}


// --- src/core/GameState.ts ---
const GameState = {

  READY: 'READY',
  SHOOTING: 'SHOOTING',
  RESOLVING: 'RESOLVING',
  GAME_OVER: 'GAME_OVER',

};


// --- src/core/BoardManager.ts ---


class BoardManager {
  cols;
  maxRows;
  board;
  nextTileId = 1;

  constructor(cols = GAME_CONFIG.board.cols, maxRows = GAME_CONFIG.board.maxRows) {
    this.cols = cols;
    this.maxRows = maxRows;
    this.board = {
      columns: Array.from({ length: cols }, () => []),
    };
  }

  createTile(value){
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`Invalid tile value: ${value}`);
    }
    return {
      id: this.nextTileId++,
      value,
    };
  }

  reset(){
    this.nextTileId = 1;
    this.board = {
      columns: Array.from({ length: this.cols }, () => []),
    };
  }

  loadColumns(columnsValues){
    if (columnsValues.length !== this.cols) {
      throw new Error(`Expected ${this.cols} columns, got ${columnsValues.length}`);
    }
    this.reset();
    for (let c = 0; c < this.cols; c++) {
      const colVals = columnsValues[c];
      if (colVals.length > this.maxRows) {
        throw new Error(`Column ${c} exceeds maxRows (${this.maxRows})`);
      }
      this.board.columns[c] = colVals.map((v) => this.createTile(v));
    }
  }

  getBoard(){
    return this.board;
  }

  cloneBoard(){
    return {
      columns: this.board.columns.map((col) => col.map((t) => ({ ...t }))),
    };
  }

  getColumn(col){
    if (!this.isValidCol(col)) return [];
    return this.board.columns[col];
  }

  getColumnLength(col){
    if (!this.isValidCol(col)) return 0;
    return this.board.columns[col].length;
  }

  isValidCol(col){
    return Number.isInteger(col) && col >= 0 && col < this.cols;
  }

  getTileAt(pos){
    if (!this.isValidCol(pos.col)) return null;
    const colTiles = this.board.columns[pos.col];
    if (pos.row < 0 || pos.row >= colTiles.length) return null;
    return colTiles[pos.row];
  }

  findTilePositionById(tileId){
    for (let c = 0; c < this.cols; c++) {
      const colTiles = this.board.columns[c];
      for (let r = 0; r < colTiles.length; r++) {
        if (colTiles[r].id === tileId) {
          return { col: c, row: r };
        }
      }
    }
    return null;
  }

  getOrthogonalNeighbors(pos) {
    const dirs = [
      { col: pos.col, row: pos.row - 1 },
      { col: pos.col, row: pos.row + 1 },
      { col: pos.col - 1, row: pos.row },
      { col: pos.col + 1, row: pos.row },
    ];
    const result = [];
    for (const d of dirs) {
      const tile = this.getTileAt(d);
      if (tile) {
        result.push({ pos: d, tile });
      }
    }
    return result;
  }

  canShootToColumn(col, value){
    if (!this.isValidCol(col)) return false;
    const colTiles = this.board.columns[col];
    if (colTiles.length < this.maxRows) {
      return true;
    }
    const bottomTile = colTiles[colTiles.length - 1];
    return bottomTile !== undefined && bottomTile.value === value;
  }

  getLandingRow(col){
    if (!this.isValidCol(col)) return -1;
    const len = this.board.columns[col].length;
    return len < this.maxRows ? len : this.maxRows - 1;
  }

  pushTileToColumn(col, tile){
    if (!this.isValidCol(col)) {
      throw new Error(`Invalid column: ${col}`);
    }
    const colTiles = this.board.columns[col];
    if (colTiles.length >= this.maxRows) {
      throw new Error(`Column ${col} is already full`);
    }
    const row = colTiles.length;
    colTiles.push(tile);
    return { col, row };
  }

  swapTilesAt(a, b){
    const tileA = this.getTileAt(a);
    const tileB = this.getTileAt(b);
    if (!tileA || !tileB) return false;
    if (a.col === b.col && a.row === b.row) return false;
    this.board.columns[a.col][a.row] = tileB;
    this.board.columns[b.col][b.row] = tileA;
    return true;
  }

  replaceTileAt(pos, newTile){
    if (!this.isValidCol(pos.col)) {
      throw new Error(`Invalid column: ${pos.col}`);
    }
    const colTiles = this.board.columns[pos.col];
    if (pos.row < 0 || pos.row >= colTiles.length) {
      throw new Error(`Invalid row ${pos.row} in column ${pos.col}`);
    }
    colTiles[pos.row] = newTile;
  }

  /**
   * Removes tiles by their IDs and compacts affected columns upward (no gaps).
   * Preserves tile identities and returns all vertical shifts that occurred.
   */
  removeTilesByIdsAndCompact(idsToRemove){
    const moves = [];
    for (let c = 0; c < this.cols; c++) {
      const oldCol = this.board.columns[c];
      let writeRow = 0;
      const newCol = [];
      let changed = false;

      for (let r = 0; r < oldCol.length; r++) {
        const tile = oldCol[r];
        if (idsToRemove.has(tile.id)) {
          changed = true;
          continue;
        }
        if (r !== writeRow) {
          moves.push({
            tileId: tile.id,
            value: tile.value,
            from: { col: c, row: r },
            to: { col: c, row: writeRow },
          });
        }
        newCol.push(tile);
        writeRow++;
      }

      if (changed) {
        this.board.columns[c] = newCol;
      }
    }
    return moves;
  }

  getActiveValues(){
    const values = new Set();
    for (let c = 0; c < this.cols; c++) {
      for (const tile of this.board.columns[c]) {
        values.add(tile.value);
      }
    }
    return values;
  }

  getBiggestTileValue(){
    let max = 0;
    for (let c = 0; c < this.cols; c++) {
      for (const tile of this.board.columns[c]) {
        if (tile.value > max) max = tile.value;
      }
    }
    return max;
  }

  getTotalTileCount(){
    let count = 0;
    for (let c = 0; c < this.cols; c++) {
      count += this.board.columns[c].length;
    }
    return count;
  }

  validateIntegrity() {
    const errors = [];
    const seenIds = new Set();

    if (this.board.columns.length !== this.cols) {
      errors.push(`Invalid column count: ${this.board.columns.length}`);
    }

    for (let c = 0; c < this.board.columns.length; c++) {
      const col = this.board.columns[c];
      if (col.length > this.maxRows) {
        errors.push(`Column ${c} exceeds maxRows (${col.length} > ${this.maxRows})`);
      }
      for (let r = 0; r < col.length; r++) {
        const tile = col[r];
        if (!tile) {
          errors.push(`Gap/undefined tile at (${c}, ${r})`);
          continue;
        }
        if (seenIds.has(tile.id)) {
          errors.push(`Duplicate tile ID ${tile.id} at (${c}, ${r})`);
        }
        seenIds.add(tile.id);
        if (!Number.isFinite(tile.value) || tile.value <= 0) {
          errors.push(`Invalid tile value ${tile.value} at (${c}, ${r})`);
        }
      }
    }

    return { valid: errors.length === 0, errors };
  }
}


// --- src/core/MergeSystem.ts ---




class MergeSystem {
  /**
   * Finds the connected orthogonal component of tiles with the same value starting at triggerPos.
   * Returns null if no orthogonal neighbor matches.
   */
  static findMergeGroup(board, triggerPos){
    const triggerTile = board.getTileAt(triggerPos);
    if (!triggerTile) return null;

    const visited = new Set([triggerTile.id]);
    const queue = [{ tile: { ...triggerTile }, pos: { ...triggerPos } }];
    const consumed = [];

    while (queue.length > 0) {
      const current = queue.shift();
      consumed.push(current);

      const neighbors = board.getOrthogonalNeighbors(current.pos);
      for (const n of neighbors) {
        if (n.tile.value === triggerTile.value && !visited.has(n.tile.id)) {
          visited.add(n.tile.id);
          queue.push({ tile: { ...n.tile }, pos: { ...n.pos } });
        }
      }
    }

    if (consumed.length <= 1) {
      return null;
    }

    const newValue = triggerTile.value * Math.pow(2, consumed.length - 1);
    const targetPos = MergeSystem.selectTargetPosition(
      consumed.map((c) => c.pos),
      triggerPos
    );

    return {
      baseValue: triggerTile.value,
      newValue,
      consumed,
      targetPos,
    };
  }

  /**
   * Deterministic target position rule:
   * 1. Highest position (smallest row).
   * 2. If tied at smallest row, prefer triggerPos.col if triggerPos is at that row.
   * 3. Otherwise smallest col.
   */
  static selectTargetPosition(positions, triggerPos){
    let minRow = Infinity;
    for (const p of positions) {
      if (p.row < minRow) minRow = p.row;
    }

    const topCandidates = positions.filter((p) => p.row === minRow);
    const triggerMatch = topCandidates.find(
      (p) => p.col === triggerPos.col && p.row === triggerPos.row
    );
    if (triggerMatch) {
      return { ...triggerMatch };
    }

    topCandidates.sort((a, b) => a.col - b.col);
    return { ...topCandidates[0] };
  }
}


// --- src/core/ChainResolver.ts ---





class ChainResolver {
  static calculateMergeScore(newValue, chainIndex){
    const base = Math.max(2, (Math.round(Math.log2(newValue)) - 1) * 2);
    return chainIndex >= 2 ? base * chainIndex : base;
  }

  static resolveFromTileIds(
    board,
    initialTileIds,
    existingMerges = []
  ){
    const merges = [...existingMerges];
    const checkQueue = [];
    const queuedSet = new Set();

    const enqueue = (tileId) => {
      if (!queuedSet.has(tileId)) {
        queuedSet.add(tileId);
        checkQueue.push(tileId);
      }
    };

    for (const id of initialTileIds) {
      enqueue(id);
    }

    // Chain loop: only newly created, swapped, or gravity-shifted tiles are checked
    while (checkQueue.length > 0) {
      const tileId = checkQueue.shift();
      queuedSet.delete(tileId);

      const currentPos = board.findTilePositionById(tileId);
      if (!currentPos) continue;

      const group = MergeSystem.findMergeGroup(board, currentPos);
      if (!group) continue;

      const mergedTile = board.createTile(group.newValue);
      board.replaceTileAt(group.targetPos, mergedTile);

      const idsToRemove = new Set();
      for (const c of group.consumed) {
        if (c.pos.col === group.targetPos.col && c.pos.row === group.targetPos.row) continue;
        idsToRemove.add(c.tile.id);
      }

      const gravityMoves = board.removeTilesByIdsAndCompact(idsToRemove);
      const finalTargetPos = board.findTilePositionById(mergedTile.id) ?? group.targetPos;

      const chainIndex = merges.length + 1;
      merges.push({
        chainIndex,
        baseValue: group.baseValue,
        newValue: group.newValue,
        scoreGain: ChainResolver.calculateMergeScore(group.newValue, chainIndex),
        consumed: group.consumed,
        result: {
          tile: { ...mergedTile },
          pos: { ...finalTargetPos },
        },
        gravityMoves,
      });

      enqueue(mergedTile.id);
      for (const move of gravityMoves) {
        enqueue(move.tileId);
      }
    }

    return merges;
  }

  static resolveShot(
    board,
    col,
    shotTileId,
    shotValue){
    const colLen = board.getColumnLength(col);
    const initialMerges = [];
    const seedIds = [];

    let landingRow;
    let isFullColumnDirectMerge = false;
    let createdShotTile;

    if (colLen < board.maxRows) {
      const shotTile = board.createTile(shotValue);
      createdShotTile = { id: shotTile.id, value: shotTile.value };
      void shotTileId;
      const landedPos = board.pushTileToColumn(col, shotTile);
      landingRow = landedPos.row;
      seedIds.push(shotTile.id);
    } else {
      isFullColumnDirectMerge = true;
      landingRow = board.maxRows - 1;
      const anchorPos = { col, row: landingRow };
      const bottomTile = board.getTileAt(anchorPos);
      if (!bottomTile || bottomTile.value !== shotValue) {
        throw new Error(`Full column ${col} cannot accept value ${shotValue}`);
      }

      const matchingNeighbors = board
        .getOrthogonalNeighbors(anchorPos)
        .filter((n) => n.tile.value === shotValue);

      const consumedBoardTiles = [
        { tile: { ...bottomTile }, pos: { ...anchorPos } },
        ...matchingNeighbors.map((n) => ({
          tile: { ...n.tile },
          pos: { ...n.pos },
        })),
      ];

      const virtualShotTile = {
        tile: { id: shotTileId, value: shotValue },
        pos: { col, row: board.maxRows },
      };

      const totalCount = consumedBoardTiles.length + 1;
      const newValue = shotValue * Math.pow(2, totalCount - 1);
      const targetPos = MergeSystem.selectTargetPosition(
        consumedBoardTiles.map((c) => c.pos),
        anchorPos
      );

      const mergedTile = board.createTile(newValue);
      board.replaceTileAt(targetPos, mergedTile);

      const idsToRemove = new Set();
      for (const c of consumedBoardTiles) {
        if (c.pos.col === targetPos.col && c.pos.row === targetPos.row) continue;
        idsToRemove.add(c.tile.id);
      }

      const gravityMoves = board.removeTilesByIdsAndCompact(idsToRemove);
      const finalTargetPos = board.findTilePositionById(mergedTile.id) ?? targetPos;

      initialMerges.push({
        chainIndex: 1,
        baseValue: shotValue,
        newValue,
        scoreGain: ChainResolver.calculateMergeScore(newValue, 1),
        consumed: [virtualShotTile, ...consumedBoardTiles],
        result: {
          tile: { ...mergedTile },
          pos: { ...finalTargetPos },
        },
        gravityMoves,
      });

      seedIds.push(mergedTile.id);
      for (const move of gravityMoves) {
        seedIds.push(move.tileId);
      }
    }

    const merges = ChainResolver.resolveFromTileIds(board, seedIds, initialMerges);

    let totalScoreGain = 0;
    for (const m of merges) {
      totalScoreGain += m.scoreGain;
    }

    return {
      landingRow,
      isFullColumnDirectMerge,
      shotTile: createdShotTile,
      merges,
      totalScoreGain,
      chainCount: merges.length,
    };
  }
}


// --- src/core/NumberGenerator.ts ---

class NumberGenerator {
  spawnTable;
  rng;
  constructor(seed, spawnTable = GAME_CONFIG.spawnTable) {
    this.spawnTable = spawnTable.map((item) => ({ ...item }));
    this.rng = seed !== undefined ? NumberGenerator.createSeededRng(seed) : Math.random;
  }

  static createSeededRng(seed) {
    let state = seed >>> 0;
    return () => {
      state += 0x6d2b79f5;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  getEligibleConfigs(_biggestTile = 0, _boardValues){
    const eligible = this.spawnTable.filter((cfg) => cfg.enabled && cfg.weight > 0);
    if (eligible.length === 0) {
      return GAME_CONFIG.spawnTable.map((cfg) => ({ ...cfg }));
    }
    return eligible;
  }

  generateNext(biggestTile = 0, boardValues){
    const eligible = this.getEligibleConfigs(biggestTile, boardValues);
    const totalWeight = eligible.reduce((sum, cfg) => sum + cfg.weight, 0);
    let roll = this.rng() * totalWeight;

    for (const cfg of eligible) {
      roll -= cfg.weight;
      if (roll <= 0) {
        return cfg.value;
      }
    }
    return eligible[eligible.length - 1].value;
  }
}


// --- src/core/ScoreManager.ts ---



class ScoreManager {
  score = 0;
  bestScore = 0;
  biggestTile = 0;
  allTimeBiggestTile = 0;
  reached2048 = false;
  mergeCount = 0;
  maxChainCount = 0;
  coins = 0;

  constructor(initialBestScore = 0, initialBestTile = 0, initialCoins = GAME_CONFIG.coins.initial) {
    this.bestScore = Math.max(0, initialBestScore);
    this.allTimeBiggestTile = Math.max(0, initialBestTile);
    this.coins = Math.max(0, initialCoins);
  }

  restoreRun(data){
    this.score = Math.max(0, data.score);
    if (this.score > this.bestScore) this.bestScore = this.score;
    this.biggestTile = Math.max(0, data.biggestTile);
    if (this.biggestTile > this.allTimeBiggestTile) this.allTimeBiggestTile = this.biggestTile;
    this.reached2048 = Boolean(data.reached2048);
    this.mergeCount = Math.max(0, data.mergeCount);
    this.maxChainCount = Math.max(0, data.maxChainCount);
  }

  addCoins(amount){
    if (amount > 0) {
      this.coins += Math.floor(amount);
    }
  }

  spendCoins(amount){
    const cost = Math.max(0, Math.floor(amount));
    if (this.coins < cost) return false;
    this.coins -= cost;
    return true;
  }

  getCoins(){
    return this.coins;
  }

  setCoins(amount){
    this.coins = Math.max(0, Math.floor(amount));
  }

  resetRun(){
    this.score = 0;
    this.biggestTile = 0;
    this.reached2048 = false;
    this.mergeCount = 0;
    this.maxChainCount = 0;
  }

  recordResolution(
    scoreGain,
    chainCount,
    boardBiggestTile) {
    const prevBiggest = this.biggestTile;
    this.score += scoreGain;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    this.mergeCount += chainCount;
    if (chainCount > this.maxChainCount) {
      this.maxChainCount = chainCount;
    }

    if (boardBiggestTile > this.biggestTile) {
      this.biggestTile = boardBiggestTile;
    }
    if (this.biggestTile > this.allTimeBiggestTile) {
      this.allTimeBiggestTile = this.biggestTile;
    }

    let reached2048Now = false;
    if (!this.reached2048 && this.biggestTile >= GAME_CONFIG.board.milestoneValue) {
      this.reached2048 = true;
      reached2048Now = true;
    }

    let newMilestoneValue = null;
    if (
      chainCount > 0 &&
      boardBiggestTile > prevBiggest &&
      boardBiggestTile >= GAME_CONFIG.board.celebrationMinValue
    ) {
      newMilestoneValue = boardBiggestTile;
    }

    return { reached2048Now, newMilestoneValue };
  }

  syncBoardBiggestTile(boardBiggestTile){
    if (boardBiggestTile > this.biggestTile) {
      this.biggestTile = boardBiggestTile;
    }
    if (this.biggestTile > this.allTimeBiggestTile) {
      this.allTimeBiggestTile = this.biggestTile;
    }
    if (this.biggestTile >= GAME_CONFIG.board.milestoneValue) {
      this.reached2048 = true;
    }
  }

  getSnapshot(){
    return {
      score: this.score,
      bestScore: this.bestScore,
      biggestTile: this.biggestTile,
      allTimeBiggestTile: this.allTimeBiggestTile,
      reached2048: this.reached2048,
      mergeCount: this.mergeCount,
      maxChainCount: this.maxChainCount,
      coins: this.coins,
    };
  }
}


// --- src/core/GameOverChecker.ts ---

class GameOverChecker {
  static canShoot(board, value){
    for (let c = 0; c < board.cols; c++) {
      if (board.canShootToColumn(c, value)) {
        return true;
      }
    }
    return false;
  }

  static isGameOver(board, current, next){
    return !GameOverChecker.canShoot(board, current) && !GameOverChecker.canShoot(board, next);
  }

  static isSwapRecommended(board, current, next){
    return !GameOverChecker.canShoot(board, current) && GameOverChecker.canShoot(board, next);
  }
}


// --- src/core/GameManager.ts ---










class GameManager {
  board;
  generator;
  scoreManager;
  state = GameState.READY;
  currentNumber = 2;
  nextNumber = 4;
  virtualShotCounter = -1;
  revivesUsed = 0;
  rewardedValues = new Set();

  constructor(options = {}) {
    this.board = new BoardManager();
    this.generator = new NumberGenerator(options.seed);
    this.scoreManager = new ScoreManager(
      options.initialBestScore,
      options.initialBestTile,
      options.initialCoins ?? GAME_CONFIG.coins.initial
    );
    if (Array.isArray(options.initialRewardedValues)) {
      for (const v of options.initialRewardedValues) {
        if (Number.isFinite(v) && v > 0) this.rewardedValues.add(v);
      }
    }
    this.initQueue();
  }

  initQueue(){
    const biggest = this.board.getBiggestTileValue();
    const active = this.board.getActiveValues();
    this.currentNumber = this.generator.generateNext(biggest, active);
    this.nextNumber = this.generator.generateNext(biggest, active);
  }

  reset(){
    this.board.reset();
    this.scoreManager.resetRun();
    this.state = GameState.READY;
    this.revivesUsed = 0;
    this.initQueue();
  }

  getState(){
    return this.state;
  }

  setState(newState){
    this.state = newState;
  }

  getBoardSnapshot(){
    return this.board.cloneBoard();
  }

  getCurrentNumber(){
    return this.currentNumber;
  }

  getNextNumber(){
    return this.nextNumber;
  }

  getRewardedValues(){
    return Array.from(this.rewardedValues);
  }

  getCoins(){
    return this.scoreManager.getCoins();
  }

  addCoins(amount){
    this.scoreManager.addCoins(amount);
    if (this.state === GameState.GAME_OVER && this.hasAnyToolRescue()) {
      this.state = GameState.READY;
    }
  }

  setCoinsForTesting(amount){
    this.scoreManager.setCoins(amount);
  }

  canRevive(){
    return (
      this.state === GameState.GAME_OVER &&
      this.revivesUsed < GAME_CONFIG.ads.maxRevivesPerRun &&
      this.board.getTotalTileCount() > 0
    );
  }

  getRevivesUsed(){
    return this.revivesUsed;
  }

  reviveByRemovingTiles(count = GAME_CONFIG.ads.reviveRemoveCount){
    const targetCount = Math.max(1, Math.floor(count));
    const boardCols = this.board.getBoard().columns;
    const candidates = [];

    for (let col = 0; col < boardCols.length; col++) {
      const column = boardCols[col];
      for (let row = 0; row < column.length; row++) {
        candidates.push({ id: column[row].id, col, row, colLen: column.length });
      }
    }

    // Prioritize bottom-most tiles in the fullest columns so blocked shots open up cleanly
    candidates.sort((a, b) => {
      if (b.colLen !== a.colLen) return b.colLen - a.colLen;
      if (b.row !== a.row) return b.row - a.row;
      return a.col - b.col;
    });

    const removeIds = new Set();
    const chosenCols = new Set();
    // First pass: one tile per fullest column
    for (const c of candidates) {
      if (removeIds.size >= targetCount) break;
      if (!chosenCols.has(c.col)) {
        removeIds.add(c.id);
        chosenCols.add(c.col);
      }
    }
    // Fill remaining quota if fewer columns than targetCount
    for (const c of candidates) {
      if (removeIds.size >= targetCount) break;
      if (!removeIds.has(c.id)) {
        removeIds.add(c.id);
      }
    }

    if (removeIds.size === 0) {
      return {
        ok: false,
        reason: 'INVALID_TILE',
        col: -1,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: this.state === GameState.GAME_OVER,
        swapRecommended: false,
      };
    }

    this.revivesUsed += 1;
    const moves = this.board.removeTilesByIdsAndCompact(removeIds);
    const merges = ChainResolver.resolveFromTileIds(
      this.board,
      moves.map((m) => m.tileId)
    );

    let totalScoreGain = 0;
    for (const m of merges) totalScoreGain += m.scoreGain;

    const coinGain = this.calculateCoinReward(merges);
    if (coinGain > 0) {
      this.scoreManager.addCoins(coinGain);
    }

    const { reached2048Now, newMilestoneValue } = this.scoreManager.recordResolution(
      totalScoreGain,
      merges.length,
      this.board.getBiggestTileValue()
    );

    this.state = GameState.READY;
    return {
      ok: true,
      col: 0,
      landingRow: 0,
      isFullColumnDirectMerge: false,
      merges,
      totalScoreGain,
      coinGain,
      chainCount: merges.length,
      reached2048Now,
      newMilestoneValue,
      gameOver: false,
      swapRecommended: false,
    };
  }

  setQueueForTesting(current, next){
    this.currentNumber = current;
    this.nextNumber = next;
    this.evaluateStateAfterBoardChange();
  }

  exportRunState() {
    const snap = this.scoreManager.getSnapshot();
    return {
      columns: this.board.getBoard().columns.map((c) => c.map((t) => t.value)),
      current: this.currentNumber,
      next: this.nextNumber,
      score: snap.score,
      biggestTile: snap.biggestTile,
      reached2048: snap.reached2048,
      mergeCount: snap.mergeCount,
      maxChainCount: snap.maxChainCount,
    };
  }

  restoreRunState(data){
    this.board.loadColumns(data.columns);
    this.currentNumber = data.current;
    this.nextNumber = data.next;
    this.scoreManager.restoreRun(data);
    this.evaluateStateAfterBoardChange();
  }

  getScoreSnapshot(){
    return this.scoreManager.getSnapshot();
  }

  canShootToColumn(col){
    if (this.state !== GameState.READY) return false;
    return this.board.canShootToColumn(col, this.currentNumber);
  }

  canUseDeleteTool(){
    return (
      this.state === GameState.READY &&
      this.board.getTotalTileCount() > 0 &&
      this.scoreManager.getCoins() >= GAME_CONFIG.coins.deleteCost
    );
  }

  canUseSwapTool(){
    return (
      this.state === GameState.READY &&
      this.board.getTotalTileCount() >= 2 &&
      this.scoreManager.getCoins() >= GAME_CONFIG.coins.swapCost
    );
  }

  isSwapRecommended(){
    if (this.state === GameState.GAME_OVER) return false;
    return GameOverChecker.isSwapRecommended(this.board, this.currentNumber, this.nextNumber);
  }

  swap(){
    if (this.state !== GameState.READY) {
      return false;
    }
    const prevCurrent = this.currentNumber;
    this.currentNumber = this.nextNumber;
    this.nextNumber = prevCurrent;
    return true;
  }

  calculateCoinReward(merges){
    let reward = 0;
    for (const m of merges) {
      if (
        m.newValue >= GAME_CONFIG.coins.rewardMinValue &&
        !this.rewardedValues.has(m.newValue)
      ) {
        this.rewardedValues.add(m.newValue);
        reward += GAME_CONFIG.coins.rewardAmount;
      }
    }
    return reward;
  }

  hasAnyToolRescue(){
    const coins = this.scoreManager.getCoins();
    const count = this.board.getTotalTileCount();
    const canDelete = count > 0 && coins >= GAME_CONFIG.coins.deleteCost;
    const canSwap = count >= 2 && coins >= GAME_CONFIG.coins.swapCost;
    return canDelete || canSwap;
  }

  computeGameOver(){
    return !GameOverChecker.canShoot(this.board, this.currentNumber);
  }

  shoot(col, deferReadyState = false){
    if (this.state !== GameState.READY) {
      return {
        ok: false,
        reason: 'NOT_READY',
        col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: this.state === GameState.GAME_OVER,
        swapRecommended: false,
      };
    }

    if (!this.board.isValidCol(col)) {
      return {
        ok: false,
        reason: 'INVALID_COLUMN',
        col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    if (!this.board.canShootToColumn(col, this.currentNumber)) {
      return {
        ok: false,
        reason: 'COLUMN_FULL',
        col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    this.state = GameState.SHOOTING;
    const shotValue = this.currentNumber;
    const virtualShotId = this.virtualShotCounter--;

    this.state = GameState.RESOLVING;
    const resolution = ChainResolver.resolveShot(this.board, col, virtualShotId, shotValue);

    const coinGain = this.calculateCoinReward(resolution.merges);
    if (coinGain > 0) {
      this.scoreManager.addCoins(coinGain);
    }

    const biggestOnBoard = this.board.getBiggestTileValue();
    const { reached2048Now, newMilestoneValue } = this.scoreManager.recordResolution(
      resolution.totalScoreGain,
      resolution.chainCount,
      biggestOnBoard
    );

    this.currentNumber = this.nextNumber;
    this.nextNumber = this.generator.generateNext(
      this.scoreManager.getSnapshot().biggestTile,
      this.board.getActiveValues()
    );

    const gameOver = this.computeGameOver();

    if (!deferReadyState) {
      this.state = gameOver ? GameState.GAME_OVER : GameState.READY;
    }

    return {
      ok: true,
      col,
      shotTile: resolution.shotTile ?? { id: virtualShotId, value: shotValue },
      landingRow: resolution.landingRow,
      isFullColumnDirectMerge: resolution.isFullColumnDirectMerge,
      merges: resolution.merges,
      totalScoreGain: resolution.totalScoreGain,
      coinGain,
      chainCount: resolution.chainCount,
      reached2048Now,
      newMilestoneValue,
      gameOver,
      swapRecommended: false,
    };
  }

  useDeleteTileTool(pos){
    if (this.state !== GameState.READY) {
      return {
        ok: false,
        reason: 'NOT_READY',
        col: pos.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: this.state === GameState.GAME_OVER,
        swapRecommended: false,
      };
    }

    const tile = this.board.getTileAt(pos);
    if (!tile) {
      return {
        ok: false,
        reason: 'INVALID_TILE',
        col: pos.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    if (!this.scoreManager.spendCoins(GAME_CONFIG.coins.deleteCost)) {
      return {
        ok: false,
        reason: 'INSUFFICIENT_COINS',
        col: pos.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    const moves = this.board.removeTilesByIdsAndCompact(new Set([tile.id]));
    const merges = ChainResolver.resolveFromTileIds(
      this.board,
      moves.map((m) => m.tileId)
    );

    let totalScoreGain = 0;
    for (const m of merges) totalScoreGain += m.scoreGain;

    const coinGain = this.calculateCoinReward(merges);
    if (coinGain > 0) {
      this.scoreManager.addCoins(coinGain);
    }

    const { reached2048Now, newMilestoneValue } = this.scoreManager.recordResolution(
      totalScoreGain,
      merges.length,
      this.board.getBiggestTileValue()
    );

    const gameOver = this.computeGameOver();
    this.state = gameOver ? GameState.GAME_OVER : GameState.READY;

    return {
      ok: true,
      col: pos.col,
      landingRow: pos.row,
      isFullColumnDirectMerge: false,
      merges,
      totalScoreGain,
      coinGain,
      chainCount: merges.length,
      reached2048Now,
      newMilestoneValue,
      gameOver,
      swapRecommended: false,
    };
  }

  useSwapTilesTool(posA, posB){
    if (this.state !== GameState.READY) {
      return {
        ok: false,
        reason: 'NOT_READY',
        col: posA.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: this.state === GameState.GAME_OVER,
        swapRecommended: false,
      };
    }

    const tileA = this.board.getTileAt(posA);
    const tileB = this.board.getTileAt(posB);
    if (!tileA || !tileB || (posA.col === posB.col && posA.row === posB.row)) {
      return {
        ok: false,
        reason: 'INVALID_TILE',
        col: posA.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    if (!this.scoreManager.spendCoins(GAME_CONFIG.coins.swapCost)) {
      return {
        ok: false,
        reason: 'INSUFFICIENT_COINS',
        col: posA.col,
        landingRow: -1,
        isFullColumnDirectMerge: false,
        merges: [],
        totalScoreGain: 0,
        coinGain: 0,
        chainCount: 0,
        reached2048Now: false,
        newMilestoneValue: null,
        gameOver: false,
        swapRecommended: false,
      };
    }

    this.board.swapTilesAt(posA, posB);
    const merges = ChainResolver.resolveFromTileIds(this.board, [tileA.id, tileB.id]);

    let totalScoreGain = 0;
    for (const m of merges) totalScoreGain += m.scoreGain;

    const coinGain = this.calculateCoinReward(merges);
    if (coinGain > 0) {
      this.scoreManager.addCoins(coinGain);
    }

    const { reached2048Now, newMilestoneValue } = this.scoreManager.recordResolution(
      totalScoreGain,
      merges.length,
      this.board.getBiggestTileValue()
    );

    const gameOver = this.computeGameOver();
    this.state = gameOver ? GameState.GAME_OVER : GameState.READY;

    return {
      ok: true,
      col: posB.col,
      landingRow: posB.row,
      isFullColumnDirectMerge: false,
      merges,
      totalScoreGain,
      coinGain,
      chainCount: merges.length,
      reached2048Now,
      newMilestoneValue,
      gameOver,
      swapRecommended: false,
    };
  }

  finishAnimation(){
    if (this.state === GameState.GAME_OVER) return;
    const gameOver = this.computeGameOver();
    this.state = gameOver ? GameState.GAME_OVER : GameState.READY;
  }

  evaluateStateAfterBoardChange(){
    this.scoreManager.syncBoardBiggestTile(this.board.getBiggestTileValue());
    const gameOver = this.computeGameOver();
    this.state = gameOver ? GameState.GAME_OVER : GameState.READY;
  }
}


// --- src/systems/SaveManager.ts ---









class SaveManager {
  static getWxStorage(){
    const g = globalThis;
    return g && g.wx && typeof g.wx.getStorageSync === 'function' ? g.wx : null;
  }

  static readRaw(key){
    try {
      const wx = SaveManager.getWxStorage();
      if (wx && wx.getStorageSync) {
        const val = wx.getStorageSync(key);
        return val === '' || val === undefined || val === null ? null : String(val);
      }
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  static write(key, value){
    try {
      const wx = SaveManager.getWxStorage();
      if (wx && wx.setStorageSync) {
        wx.setStorageSync(key, value);
        return;
      }
      localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }

  static remove(key){
    try {
      const wx = SaveManager.getWxStorage();
      if (wx && wx.removeStorageSync) {
        wx.removeStorageSync(key);
        return;
      }
      localStorage.removeItem(key);
    } catch {
      // Ignore
    }
  }

  static readInt(key, fallback){
    const raw = SaveManager.readRaw(key);
    if (raw === null) return fallback;
    const val = parseInt(raw, 10);
    return Number.isFinite(val) && val >= 0 ? val : fallback;
  }

  static readBool(key, fallback){
    const raw = SaveManager.readRaw(key);
    if (raw === null) return fallback;
    return raw === 'true';
  }

  static todayKey(){
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  static load(){
    const keys = GAME_CONFIG.storageKeys;
    return {
      bestScore: SaveManager.readInt(keys.bestScore, 0),
      bestTile: SaveManager.readInt(keys.bestTile, 0),
      soundEnabled: SaveManager.readBool(keys.soundEnabled, true),
      musicEnabled: SaveManager.readBool(keys.musicEnabled, true),
      reducedMotion: SaveManager.readBool(keys.reducedMotion, false),
      tutorialSeen: SaveManager.readBool(keys.tutorialSeen, false),
      coins: SaveManager.readInt(keys.coins, GAME_CONFIG.coins.initial),
      rewardedValues: SaveManager.loadRewardedValues(),
    };
  }

  static saveBestScore(score){
    SaveManager.write(GAME_CONFIG.storageKeys.bestScore, String(Math.max(0, Math.floor(score))));
  }

  static saveBestTile(tileValue){
    SaveManager.write(GAME_CONFIG.storageKeys.bestTile, String(Math.max(0, Math.floor(tileValue))));
  }

  static saveSoundEnabled(enabled){
    SaveManager.write(GAME_CONFIG.storageKeys.soundEnabled, String(enabled));
  }

  static saveMusicEnabled(enabled){
    SaveManager.write(GAME_CONFIG.storageKeys.musicEnabled, String(Boolean(enabled)));
  }


  static saveReducedMotion(enabled){
    SaveManager.write(GAME_CONFIG.storageKeys.reducedMotion, String(enabled));
  }

  static loadRewardedValues(){
    try {
      const raw = SaveManager.readRaw(GAME_CONFIG.storageKeys.rewardedValues);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0) : [];
    } catch {
      return [];
    }
  }

  static saveRewardedValues(values){
    SaveManager.write(GAME_CONFIG.storageKeys.rewardedValues, JSON.stringify(values));
  }

  static saveCoins(coins){
    SaveManager.write(GAME_CONFIG.storageKeys.coins, String(Math.max(0, Math.floor(coins))));
  }

  static saveTutorialSeen(seen){
    SaveManager.write(GAME_CONFIG.storageKeys.tutorialSeen, String(seen));
  }

  static loadAdDailyState(){
    const today = SaveManager.todayKey();
    try {
      const raw = SaveManager.readRaw(GAME_CONFIG.storageKeys.adDaily);
      if (!raw) return { date: today, coinAdsWatched: 0 };
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.date !== today) {
        return { date: today, coinAdsWatched: 0 };
      }
      return {
        date: today,
        coinAdsWatched: Math.max(0, Math.floor(parsed.coinAdsWatched || 0)),
      };
    } catch {
      return { date: today, coinAdsWatched: 0 };
    }
  }

  static incrementCoinAdsWatched(){
    const state = SaveManager.loadAdDailyState();
    state.coinAdsWatched += 1;
    SaveManager.write(GAME_CONFIG.storageKeys.adDaily, JSON.stringify(state));
    return state.coinAdsWatched;
  }

  static saveRunState(run){
    SaveManager.write(GAME_CONFIG.storageKeys.savedRun, JSON.stringify(run));
  }

  static loadRunState(){
    try {
      const raw = SaveManager.readRaw(GAME_CONFIG.storageKeys.savedRun);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.columns) || parsed.columns.length !== GAME_CONFIG.board.cols) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  static clearRunState(){
    SaveManager.remove(GAME_CONFIG.storageKeys.savedRun);
  }
}


// --- src/systems/AdManager.ts ---



/**
 * WeChat Mini Game Traffic Master (微信流量主 / IAA) 广告管理器。
 * 支持：
 * 1. 分场景激励视频（免费领金币 / 复活消除阻碍方块 / 结算额外奖励）
 * 2. 插屏广告（启动保护期 + 冷却间隔，低频克制）
 * 3. Banner 广告（安全区底部横幅，不遮挡棋盘操作）
 */
class AdManager {
  rewardedAds = {
    coins: null,
    revive: null,
    double_reward: null,
  };
  bannerAd = null;
  interstitialAd = null;
  lastInterstitialAt = 0;
  sessionStartAt = Date.now();
  pendingResolve = null;
  pendingScene = 'coins';
  initialized = false;
  boundRewardedAds = new Set();
  bannerErrorBound = false;

  constructor(config = GAME_CONFIG.ads) {
    this.config = config;}

  get wxApi() {
    return (globalThis).wx;
  }

  isRealAdUnit(id){
    return Boolean(id) && !id.includes('REPLACE_');
  }

  getRewardedAdUnitId(scene){
    return this.config.rewardedVideoAdUnitIds?.[scene] || this.config.rewardedVideoAdUnitId;
  }

  init(){
    if (this.initialized) return;
    this.initialized = true;
    this.sessionStartAt = Date.now();
    if (!this.config.enabled) return;
    const wx = this.wxApi;
    if (!wx) return;

    if (wx.createRewardedVideoAd) {
      const scenes = ['coins', 'revive', 'double_reward'];
      for (const scene of scenes) {
        const unitId = this.getRewardedAdUnitId(scene);
        if (!this.isRealAdUnit(unitId)) continue;
        const ad = wx.createRewardedVideoAd({ adUnitId: unitId });
        if (!this.boundRewardedAds.has(ad)) {
          this.boundRewardedAds.add(ad);
          ad.onError(() => {});
          ad.onClose((res) => {
            const resolve = this.pendingResolve;
            this.pendingResolve = null;
            if (!resolve) return;
            const completed = Boolean(res && res.isEnded);
            if (completed && this.pendingScene === 'coins') {
              SaveManager.incrementCoinAdsWatched();
            }
            resolve({
              completed,
              usedMock: false,
              reason: completed ? undefined : 'NOT_ENDED',
            });
          });
        }
        this.rewardedAds[scene] = ad;
      }
    }

    if (wx.createInterstitialAd && this.isRealAdUnit(this.config.interstitialAdUnitId)) {
      this.interstitialAd = wx.createInterstitialAd({ adUnitId: this.config.interstitialAdUnitId });
      this.interstitialAd.onError(() => {});
    }
  }

  getRemainingCoinAds(){
    const state = SaveManager.loadAdDailyState();
    return Math.max(0, GAME_CONFIG.coins.adDailyCoinLimit - state.coinAdsWatched);
  }

  canWatchCoinAd(){
    return this.config.enabled && this.getRemainingCoinAds() > 0;
  }

  showRewardedVideo(scene){
    if (!this.config.enabled) {
      return Promise.resolve({ completed: false, usedMock: false, reason: 'DISABLED' });
    }
    if (scene === 'coins' && !this.canWatchCoinAd()) {
      return Promise.resolve({ completed: false, usedMock: false, reason: 'LIMIT_REACHED' });
    }

    // Real WeChat Rewarded Video Ad for the requested scene
    const ad = this.rewardedAds[scene];
    if (ad) {
      this.pendingScene = scene;
      return new Promise((resolve) => {
        this.pendingResolve = resolve;
        ad.show().catch(() => {
          ad.load()
            .then(() => ad.show())
            .catch(() => {
              if (this.pendingResolve === resolve) {
                this.pendingResolve = null;
              }
              resolve({ completed: false, usedMock: false, reason: 'ERROR' });
            });
        });
      });
    }

    // Fallback mock flow for non-WeChat preview when explicitly enabled
    if (!this.config.mockWhenUnavailable) {
      return Promise.resolve({ completed: false, usedMock: false, reason: 'ERROR' });
    }

    return new Promise((resolve) => {
      const done = (ok) => {
        if (ok && scene === 'coins') {
          SaveManager.incrementCoinAdsWatched();
        }
        resolve({
          completed: ok,
          usedMock: true,
          reason: ok ? undefined : 'NOT_ENDED',
        });
      };

      const labelMap = {
        coins: `模拟激励视频：观看完成即可领取 +${GAME_CONFIG.coins.adRewardCoins} 金币`,
        revive: `模拟激励视频：观看完成即可消除 ${GAME_CONFIG.ads.reviveRemoveCount} 个方块并复活`,
        double_reward: `模拟激励视频：观看完成即可领取额外 +${GAME_CONFIG.coins.adRewardCoins} 金币`,
      };

      const wx = this.wxApi;
      if (wx && wx.showModal) {
        wx.showModal({
          title: '激励视频预览（测试模式）',
          content: labelMap[scene],
          confirmText: '完成观看',
          cancelText: '取消',
          success: (res) => done(Boolean(res && res.confirm)),
        });
        return;
      }

      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        done(window.confirm(labelMap[scene]));
        return;
      }

      done(true);
    });
  }

  showInterstitialIfReady(){
    if (!this.config.enabled || !this.interstitialAd) return false;
    const now = Date.now();
    if (now - this.sessionStartAt < this.config.interstitialFirstDelayMs) {
      return false;
    }
    if (now - this.lastInterstitialAt < this.config.interstitialCooldownMs) {
      return false;
    }
    this.lastInterstitialAt = now;
    this.interstitialAd.show().catch(() => {});
    return true;
  }

  showBanner(style){
    if (!this.config.enabled) return;
    const wx = this.wxApi;
    if (!wx?.createBannerAd || !this.isRealAdUnit(this.config.bannerAdUnitId)) return;
    if (!this.bannerAd) {
      this.bannerAd = wx.createBannerAd({
        adUnitId: this.config.bannerAdUnitId,
        style,
      });
      if (this.bannerAd.onError && !this.bannerErrorBound) {
        this.bannerErrorBound = true;
        this.bannerAd.onError(() => {});
      }
    }
    this.bannerAd.show().catch(() => {});
  }

  hideBanner(){
    if (this.bannerAd) {
      this.bannerAd.hide();
    }
  }
}


// --- src/systems/SocialManager.ts ---






const SAMPLE_FRIENDS = [
  { name: '小明', score: 28640, biggestTile: 2048 },
  { name: '阿杰', score: 21400, biggestTile: 1024 },
  { name: '糖糖', score: 17820, biggestTile: 1024 },
  { name: '林晨', score: 13250, biggestTile: 512 },
  { name: '可乐', score: 9840, biggestTile: 512 },
  { name: '阿泽', score: 7420, biggestTile: 256 },
  { name: '小七', score: 5160, biggestTile: 256 },
  { name: '大白', score: 3480, biggestTile: 128 },
  { name: '木子', score: 1920, biggestTile: 128 },
  { name: '乐乐', score: 860, biggestTile: 64 },
  { name: '星辰', score: 420, biggestTile: 32 },
];

/**
 * 微信小游戏社交能力封装：
 * 1. 上报最高分/最大数字到微信好友云托管（wx.setUserCloudStorage）
 * 2. 驱动开放数据域（openDataContext）绘制好友排行榜 Top 10 与我的排名
 * 3. 转发分享炫耀战绩（wx.shareAppMessage）
 * 4. 在 Web 预览 / 游客模式下提供本地模拟 Top 10 好友榜与剪贴板分享兜底
 */
class SocialManager {
  static get wxApi() {
    return (globalThis).wx;
  }

  static enableShare(getSnapshot){
    const wx = SocialManager.wxApi;
    if (!wx) return;
    if (wx.showShareMenu) {
      wx.showShareMenu({
        withShareTicket: true,
        menus: ['shareAppMessage', 'shareTimeline'],
      });
    }
    if (wx.onShareAppMessage) {
      wx.onShareAppMessage(() => {
        const snap = getSnapshot();
        return {
          title: SocialManager.buildShareTitle(snap.score, snap.biggestTile, snap.rank),
          query: `from=share&score=${snap.score}&tile=${snap.biggestTile}`,
          imageUrl: snap.imageUrl,
        };
      });
    }
  }

  static uploadScore(bestScore, biggestTile){
    const wx = SocialManager.wxApi;
    if (!wx?.setUserCloudStorage) return;
    const payload = JSON.stringify({
      wxgame: {
        score: Math.max(0, Math.floor(bestScore)),
        update_time: Math.floor(Date.now() / 1000),
      },
      biggestTile: Math.max(0, Math.floor(biggestTile)),
    });
    wx.setUserCloudStorage({
      KVDataList: [
        { key: 'score', value: payload },
        { key: 'biggestTile', value: String(Math.max(0, Math.floor(biggestTile))) },
      ],
      fail: () => {},
    });
  }

  static hasOpenDataContext(){
    const wx = SocialManager.wxApi;
    return Boolean(wx && typeof wx.getOpenDataContext === 'function');
  }

  static getOpenDataCanvas(){
    const wx = SocialManager.wxApi;
    if (!wx?.getOpenDataContext) return null;
    try {
      return wx.getOpenDataContext().canvas ?? null;
    } catch {
      return null;
    }
  }

  static postOpenDataLeaderboard(
    width,
    height,
    selfScore,
    selfTile){
    const wx = SocialManager.wxApi;
    if (!wx?.getOpenDataContext) return;
    try {
      wx.getOpenDataContext().postMessage({
        type: 'SHOW_LEADERBOARD',
        width,
        height,
        selfScore,
        selfTile,
      });
    } catch {
      // Ignore in unsupported environments
    }
  }

  static buildShareTitle(score, biggestTile, rank){
    const tileLabel = biggestTile > 0 ? biggestTile : 2;
    const scoreLabel = Math.max(0, Math.floor(score)).toLocaleString();
    if (rank && rank > 0) {
      return `我在《2048 射击》合出 ${tileLabel}，得分 ${scoreLabel}（好友榜第 ${rank} 名）！来超越我吧`;
    }
    return `我在《2048 射击》合出 ${tileLabel}，得分 ${scoreLabel}！敢来挑战吗？`;
  }

  static shareScore(
    score,
    biggestTile,
    rank,
    imageUrl){
    const title = SocialManager.buildShareTitle(score, biggestTile, rank);
    const wx = SocialManager.wxApi;
    if (wx?.shareAppMessage) {
      wx.shareAppMessage({
        title,
        query: `from=gameover&score=${Math.max(0, Math.floor(score))}&tile=${biggestTile}`,
        imageUrl,
      });
      return 'wx';
    }
    if (typeof navigator !== 'undefined') {
      if (typeof navigator.share === 'function') {
        void navigator.share({ title, text: title }).catch(() => {});
        return 'native';
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        void navigator.clipboard.writeText(title).catch(() => {});
        return 'copied';
      }
    }
    return 'text';
  }

  /**
   * 预览/游客模式本地模拟好友排行榜 Top 10（包含当前玩家真实分数与排名）
   */
  static buildPreviewLeaderboard(selfScore, selfTile){
    const rows = [
      ...SAMPLE_FRIENDS.map((f) => ({ ...f, isSelf: false })),
      {
        name: '我',
        score: Math.max(0, Math.floor(selfScore)),
        biggestTile: Math.max(0, Math.floor(selfTile)),
        isSelf: true,
      },
    ];

    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.biggestTile !== a.biggestTile) return b.biggestTile - a.biggestTile;
      return a.isSelf ? -1 : 1;
    });

    const ranked = rows.map((r, i) => ({
      rank: i + 1,
      name: r.name,
      score: r.score,
      biggestTile: r.biggestTile,
      isSelf: r.isSelf,
    }));

    const selfEntry = ranked.find((r) => r.isSelf) || ranked[ranked.length - 1];
    return {
      top10: ranked.slice(0, 10),
      selfEntry,
      totalCount: ranked.length,
    };
  }
}


// --- src/renderer/TileRenderer.ts ---



class TileRenderer {
  static drawTile(
    ctx,
    x,
    y,
    size,
    value,
    options = {}
  ){
    const scale = options.scale ?? 1;
    const alpha = options.alpha ?? 1;
    const style = getTileStyle(value);
    const radius = Math.max(9, Math.round(size * 0.18));

    ctx.save();
    ctx.globalAlpha = alpha;

    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-size / 2, -size / 2);

    if (options.ghost) {
      ctx.strokeStyle = style.bg;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      TileRenderer.roundRectPath(ctx, 2, 2, size - 4, size - 4, radius);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = style.bg;
      ctx.globalAlpha = alpha * 0.18;
      ctx.fill();
      ctx.restore();
      return;
    }

    // Optional outer glow for 2048+
    if (style.glow) {
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = 16;
    }

    const bevel = Math.max(3, Math.round(size * 0.08));
    const faceH = size - bevel;

    // Clip to outer rounded rect for razor-sharp anti-aliased edges
    ctx.save();
    TileRenderer.roundRectPath(ctx, 0.5, 0.5, size - 1, size - 1, radius);
    ctx.clip();

    // Bottom 3D lip
    ctx.fillStyle = style.bgDark;
    ctx.fillRect(0, 0, size, size);

    ctx.shadowBlur = 0;

    // Main candy face with subtle vertical gradient
    const grad = ctx.createLinearGradient(0, 0, 0, faceH);
    grad.addColorStop(0, style.bg);
    grad.addColorStop(1, style.bgDark);
    ctx.fillStyle = style.bg;
    TileRenderer.roundRectPath(ctx, 0.5, 0.5, size - 1, faceH, radius);
    ctx.fill();

    // Soft glossy top sheen
    const sheenGrad = ctx.createLinearGradient(0, 1, 0, faceH * 0.45);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = sheenGrad;
    TileRenderer.roundRectPath(ctx, 1.5, 1.5, size - 3, faceH * 0.45, Math.max(6, radius - 2));
    ctx.fill();

    // Crisp inner top-edge highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1.5;
    TileRenderer.roundRectPath(ctx, 1.25, 1.25, size - 2.5, faceH - 1.5, Math.max(6, radius - 1));
    ctx.stroke();

    ctx.restore(); // End clip

    // Clean outer edge stroke for crisp tile separation
    ctx.strokeStyle = options.highlight ? 'rgba(255, 255, 255, 0.9)' : 'rgba(15, 23, 42, 0.24)';
    ctx.lineWidth = options.highlight ? 2.5 : 1.25;
    TileRenderer.roundRectPath(ctx, 0.5, 0.5, size - 1, size - 1, radius);
    ctx.stroke();

    // Pure white number with subtle drop shadow for crisp legibility
    const text = String(value);
    const len = text.length;
    const fontScale = len <= 2 ? 0.43 : len === 3 ? 0.35 : len === 4 ? 0.28 : 0.23;
    const fontSize = Math.max(12, Math.round(size * fontScale));
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${fontSize}px "Inter", "SF Pro Display", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1.5;
    ctx.fillText(text, size / 2, faceH / 2 + 1, size * 0.86);

    ctx.restore();
  }

  static roundRectPath(
    ctx,
    x,
    y,
    w,
    h,
    r){
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}


// --- src/renderer/AnimationManager.ts ---







/**
 * 糖果融滴特效：参照参考视频，在合并/消除方块底部生成圆润的液态融滴，
 * 随融合过程柔和拉伸并渐隐消失，零粒子杂乱感。
 */





class AnimationManager {
  phases = [];
  phaseElapsedMs = 0;
  onTimelineComplete = null;
  onPhaseMergeAudio = null;

  shakeCol = -1;
  shakeElapsedMs = 0;
  celebrationElapsedMs = -1;
  celebrationValue = 0;

  floatingTexts = [];
  particles = [];
  mergeDrips = [];
  reducedMotion = false;

  constructor(audio) {
    this.audio = audio;}

  setReducedMotion(reduced){
    this.reducedMotion = reduced;
  }

  isAnimating(){
    return this.phases.length > 0;
  }

  hasActiveEffects(){
    return (
      this.phases.length > 0 ||
      this.shakeCol !== -1 ||
      this.celebrationElapsedMs >= 0 ||
      this.mergeDrips.length > 0 ||
      this.floatingTexts.length > 0
    );
  }

  reset(){
    this.phases = [];
    this.phaseElapsedMs = 0;
    this.onTimelineComplete = null;
    this.shakeCol = -1;
    this.shakeElapsedMs = 0;
    this.celebrationElapsedMs = -1;
    this.floatingTexts.length = 0;
    this.particles.length = 0;
    this.mergeDrips.length = 0;
  }

  triggerInvalidShake(col){
    this.shakeCol = col;
    this.shakeElapsedMs = 0;
  }

  getColumnShakeOffset(col){
    if (this.shakeCol !== col || this.reducedMotion) return 0;
    const t = this.shakeElapsedMs / GAME_CONFIG.animation.invalidShakeMs;
    if (t >= 1) return 0;
    return Math.sin(t * Math.PI * 5) * 6 * (1 - t);
  }

  triggerMilestoneCelebration(value){
    this.celebrationElapsedMs = 0;
    this.celebrationValue = value;
  }

  getCelebrationState() {
    if (this.celebrationElapsedMs < 0) return null;
    return {
      progress: Math.min(1, this.celebrationElapsedMs / GAME_CONFIG.animation.celebrationMs),
      value: this.celebrationValue,
    };
  }

  spawnLiquidDrip(pos, color, durationMs = 420){
    if (this.reducedMotion) return;
    this.mergeDrips.push({
      pos: { ...pos },
      color,
      elapsedMs: 0,
      durationMs,
      drops: [
        { offsetX: -0.28, widthRatio: 0.22, lengthRatio: 0.32, phase: 0.0 },
        { offsetX: 0.02, widthRatio: 0.26, lengthRatio: 0.44, phase: 0.12 },
        { offsetX: 0.29, widthRatio: 0.18, lengthRatio: 0.24, phase: 0.2 },
      ],
    });
  }

  pushMergePhases(
    working,
    merges,
    mergeMs,
    gravityMs,
    isFullColumnDirectMerge){
    for (const ev of merges) {
      const boardBeforeMerge = {
        columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
      };

      // 被融合/吸收的旧方块立即隐藏，绝不残留在屏幕上
      const hiddenIds = new Set(ev.consumed.map((c) => c.tile.id));
      hiddenIds.add(ev.result.tile.id);

      this.phases.push({
        kind: 'MERGE',
        event: ev,
        durationMs: mergeMs,
        boardBeforeMerge,
        hiddenIds,
      });

      const consumedIds = new Set(ev.consumed.map((c) => c.tile.id));
      for (let c = 0; c < working.columns.length; c++) {
        working.columns[c] = working.columns[c]
          .map((t) => {
            if (
              ev.chainIndex === 1 &&
              isFullColumnDirectMerge &&
              c === ev.result.pos.col &&
              working.columns[c].indexOf(t) === ev.result.pos.row
            ) {
              return { ...ev.result.tile };
            }
            if (t.id === ev.result.tile.id) return { ...ev.result.tile };
            return t;
          })
          .filter((t) => {
            if (t.id === ev.result.tile.id) return true;
            return !consumedIds.has(t.id);
          });
      }

      const colArr = working.columns[ev.result.pos.col];
      if (!colArr.some((t) => t.id === ev.result.tile.id)) {
        colArr.splice(ev.result.pos.row, 0, { ...ev.result.tile });
      }

      if (ev.gravityMoves.length > 0) {
        const movedIds = new Set(ev.gravityMoves.map((m) => m.tileId));
        this.phases.push({
          kind: 'GRAVITY',
          event: ev,
          durationMs: gravityMs,
          boardAfterMerge: {
            columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
          },
          movedIds,
        });
      }
    }
  }

  startShotTimeline(
    boardBeforeShot,
    result,
    onComplete){
    const scale = this.reducedMotion ? 0.35 : 1;
    const shootMs = Math.round(GAME_CONFIG.animation.shootDurationMs * scale);
    const mergeMs = Math.round(GAME_CONFIG.animation.mergeDurationMs * scale);
    const gravityMs = Math.round(GAME_CONFIG.animation.gravityDurationMs * scale);

    this.phases = [];
    this.phaseElapsedMs = 0;
    this.onTimelineComplete = onComplete;
    this.onPhaseMergeAudio = (chainIdx) => this.audio?.playMerge(chainIdx);

    const working = {
      columns: boardBeforeShot.columns.map((c) => c.map((t) => ({ ...t }))),
    };

    const shotValue = result.shotTile?.value ?? 2;
    const targetFlightRow = result.isFullColumnDirectMerge
      ? GAME_CONFIG.board.maxRows - 1
      : result.landingRow;

    this.phases.push({
      kind: 'SHOOT',
      col: result.col,
      toRow: targetFlightRow,
      value: shotValue,
      durationMs: shootMs,
      boardSnapshot: {
        columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
      },
    });

    if (!result.isFullColumnDirectMerge && result.shotTile) {
      working.columns[result.col].push({ ...result.shotTile });
    }

    this.pushMergePhases(
      working,
      result.merges,
      mergeMs,
      gravityMs,
      result.isFullColumnDirectMerge
    );

  }

  startDeleteTimeline(
    boardBeforeDelete,
    deletedPos,
    deletedTile,
    result,
    onComplete){
    const scale = this.reducedMotion ? 0.35 : 1;
    const deleteMs = Math.round(320 * scale);
    const mergeMs = Math.round(GAME_CONFIG.animation.mergeDurationMs * scale);
    const gravityMs = Math.round(GAME_CONFIG.animation.gravityDurationMs * scale);

    this.phases = [];
    this.phaseElapsedMs = 0;
    this.onTimelineComplete = onComplete;
    this.onPhaseMergeAudio = (chainIdx) => this.audio?.playMerge(chainIdx);

    const working = {
      columns: boardBeforeDelete.columns.map((c) => c.map((t) => ({ ...t }))),
    };

    // 消除时也用柔和的液态融滴特效替代粒子
    this.spawnLiquidDrip(deletedPos, getTileStyle(deletedTile.value).bg, Math.round(380 * scale));

    this.phases.push({
      kind: 'DELETE',
      pos: { ...deletedPos },
      tile: { ...deletedTile },
      durationMs: deleteMs,
      boardBeforeDelete: {
        columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
      },
      skipIds: new Set([deletedTile.id]),
    });

    const colArr = working.columns[deletedPos.col];
    const movedIds = new Set();
    for (let r = deletedPos.row + 1; r < colArr.length; r++) {
      movedIds.add(colArr[r].id);
    }
    colArr.splice(deletedPos.row, 1);

    if (movedIds.size > 0) {
      this.phases.push({
        kind: 'DELETE_GRAVITY',
        col: deletedPos.col,
        fromRow: deletedPos.row,
        durationMs: gravityMs,
        boardAfterDelete: {
          columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
        },
        movedIds,
      });
    }

    this.pushMergePhases(working, result.merges, mergeMs, gravityMs, false);

  }

  startSwapTimeline(
    boardBeforeSwap,
    posA,
    tileA,
    posB,
    tileB,
    result,
    onComplete){
    const scale = this.reducedMotion ? 0.35 : 1;
    const swapMs = Math.round(340 * scale);
    const mergeMs = Math.round(GAME_CONFIG.animation.mergeDurationMs * scale);
    const gravityMs = Math.round(GAME_CONFIG.animation.gravityDurationMs * scale);

    this.phases = [];
    this.phaseElapsedMs = 0;
    this.onTimelineComplete = onComplete;
    this.onPhaseMergeAudio = (chainIdx) => this.audio?.playMerge(chainIdx);

    const working = {
      columns: boardBeforeSwap.columns.map((c) => c.map((t) => ({ ...t }))),
    };

    this.phases.push({
      kind: 'SWAP',
      posA: { ...posA },
      tileA: { ...tileA },
      posB: { ...posB },
      tileB: { ...tileB },
      durationMs: swapMs,
      boardBeforeSwap: {
        columns: working.columns.map((c) => c.map((t) => ({ ...t }))),
      },
      skipIds: new Set([tileA.id, tileB.id]),
    });

    working.columns[posA.col][posA.row] = { ...tileB };
    working.columns[posB.col][posB.row] = { ...tileA };

    this.pushMergePhases(working, result.merges, mergeMs, gravityMs, false);

  }

  update(dtMs){
    if (this.shakeCol !== -1) {
      this.shakeElapsedMs += dtMs;
      if (this.shakeElapsedMs >= GAME_CONFIG.animation.invalidShakeMs) {
        this.shakeCol = -1;
      }
    }

    if (this.celebrationElapsedMs >= 0) {
      this.celebrationElapsedMs += dtMs;
      if (this.celebrationElapsedMs >= GAME_CONFIG.animation.celebrationMs) {
        this.celebrationElapsedMs = -1;
      }
    }

    for (let i = this.mergeDrips.length - 1; i >= 0; i--) {
      this.mergeDrips[i].elapsedMs += dtMs;
      if (this.mergeDrips[i].elapsedMs >= this.mergeDrips[i].durationMs) {
        this.mergeDrips.splice(i, 1);
      }
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].elapsedMs += dtMs;
      if (this.floatingTexts[i].elapsedMs >= this.floatingTexts[i].durationMs) {
        this.floatingTexts.splice(i, 1);
      }
    }

    if (this.phases.length === 0) return;

    this.phaseElapsedMs += dtMs;
    while (this.phases.length > 0 && this.phaseElapsedMs >= this.phases[0].durationMs) {
      const finished = this.phases.shift();
      this.phaseElapsedMs -= finished.durationMs;

      if (this.phases[0]?.kind === 'MERGE') {
        this.spawnMergeEffects(this.phases[0].event);
      }
    }

    if (this.phases.length === 0) {
      this.phaseElapsedMs = 0;
      const cb = this.onTimelineComplete;
      this.onTimelineComplete = null;
      cb?.();
    }
  }

  spawnMergeEffects(ev){
    this.onPhaseMergeAudio?.(ev.chainIndex);
    const style = getTileStyle(ev.newValue);
    this.spawnLiquidDrip(ev.result.pos, style.bg, 440);
    const isCombo = ev.chainIndex >= 2;
    this.floatingTexts.push({
      text: `+${ev.scoreGain}`,
      subtext: isCombo ? `${ev.chainIndex}连消!` : undefined,
      pos: { ...ev.result.pos },
      color: isCombo ? '#FBBF24' : '#F8FAFC',
      elapsedMs: 0,
      durationMs: isCombo ? 980 : 780,
    });
  }

  getFrameTiles(){
    if (this.phases.length === 0) return null;

    const phase = this.phases[0];
    const t = Math.min(1, this.phaseElapsedMs / Math.max(1, phase.durationMs));
    const eased = 1 - Math.pow(1 - t, 3);
    const draws = [];

    if (phase.kind === 'SHOOT') {
      this.pushBoardTiles(phase.boardSnapshot, draws);
      const startRow = GAME_CONFIG.board.maxRows + 0.5;
      const curRow = startRow + (phase.toRow - startRow) * eased;
      draws.push({
        id: -9999,
        value: phase.value,
        col: phase.col,
        row: curRow,
        scale: 1,
        alpha: 1,
      });
    } else if (phase.kind === 'MERGE') {
      // 隐藏所有被融合的旧方块（含发射方块真实 ID），杜绝融合期间残留
      this.pushBoardTiles(phase.boardBeforeMerge, draws, phase.hiddenIds);

      const targetCol = phase.event.result.pos.col;
      const targetRow = phase.event.result.pos.row;

      if (t < 0.42 && !this.reducedMotion) {
        // 阶段1：被融合的数字磁吸汇聚向目标格并同步缩小淡出
        const p = t / 0.42;
        const easeIn = p * p;
        for (const c of phase.event.consumed) {
          draws.push({
            id: c.tile.id,
            value: c.tile.value,
            col: c.pos.col + (targetCol - c.pos.col) * easeIn,
            row: c.pos.row + (targetRow - c.pos.row) * easeIn,
            scale: 1 - easeIn * 0.48,
            alpha: Math.max(0.05, 1 - easeIn * 0.92),
            highlight: true,
          });
        }
      } else {
        // 阶段2：旧方块彻底消失，新合成数字弹性弹出高光定格
        const p = this.reducedMotion ? 1 : (t - 0.42) / 0.58;
        const bounce = Math.sin(p * Math.PI);
        const popScale = this.reducedMotion ? 1 : 0.88 + p * 0.12 + bounce * 0.2;
        draws.push({
          id: phase.event.result.tile.id,
          value: phase.event.newValue,
          col: targetCol,
          row: targetRow,
          scale: popScale,
          alpha: 1,
          highlight: p < 0.65,
        });
      }
    } else if (phase.kind === 'DELETE') {
      this.pushBoardTiles(phase.boardBeforeDelete, draws, phase.skipIds);
      draws.push({
        id: phase.tile.id,
        value: phase.tile.value,
        col: phase.pos.col,
        row: phase.pos.row,
        scale: Math.max(0.1, 1 - eased * 0.85),
        alpha: Math.max(0, 1 - t),
        highlight: true,
      });
    } else if (phase.kind === 'DELETE_GRAVITY') {
      this.pushBoardTiles(phase.boardAfterDelete, draws, phase.movedIds);
      const colArr = phase.boardAfterDelete.columns[phase.col];
      for (let r = phase.fromRow; r < colArr.length; r++) {
        const tile = colArr[r];
        const curRow = r + 1 + (r - (r + 1)) * eased;
        draws.push({
          id: tile.id,
          value: tile.value,
          col: phase.col,
          row: curRow,
          scale: 1,
          alpha: 1,
        });
      }
    } else if (phase.kind === 'SWAP') {
      this.pushBoardTiles(phase.boardBeforeSwap, draws, phase.skipIds);
      const arc = Math.sin(t * Math.PI);
      draws.push({
        id: phase.tileA.id,
        value: phase.tileA.value,
        col: phase.posA.col + (phase.posB.col - phase.posA.col) * eased,
        row: phase.posA.row + (phase.posB.row - phase.posA.row) * eased - arc * 0.22,
        scale: 1 + arc * 0.12,
        alpha: 1,
        highlight: true,
      });
      draws.push({
        id: phase.tileB.id,
        value: phase.tileB.value,
        col: phase.posB.col + (phase.posA.col - phase.posB.col) * eased,
        row: phase.posB.row + (phase.posA.row - phase.posB.row) * eased + arc * 0.22,
        scale: 1 + arc * 0.12,
        alpha: 1,
        highlight: true,
      });
    } else if (phase.kind === 'GRAVITY') {
      this.pushBoardTiles(phase.boardAfterMerge, draws, phase.movedIds);
      for (const m of phase.event.gravityMoves) {
        const curRow = m.from.row + (m.to.row - m.from.row) * eased;
        draws.push({
          id: m.tileId,
          value: m.value,
          col: m.to.col,
          row: curRow,
          scale: 1,
          alpha: 1,
        });
      }
    }

    return draws;
  }

  pushBoardTiles(
    board,
    out,
    skipIds){
    for (let c = 0; c < board.columns.length; c++) {
      const col = board.columns[c];
      for (let r = 0; r < col.length; r++) {
        const tile = col[r];
        if (skipIds?.has(tile.id)) continue;
        out.push({
          id: tile.id,
          value: tile.value,
          col: c,
          row: r,
          scale: 1,
          alpha: 1,
        });
      }
    }
  }
}


module.exports = {
  GAME_CONFIG,
  getTileStyle,
  GameState,
  BoardManager,
  MergeSystem,
  ChainResolver,
  NumberGenerator,
  ScoreManager,
  GameOverChecker,
  GameManager,
  SaveManager,
  AdManager,
  SocialManager,
  TileRenderer,
  AnimationManager,
};
