'use strict';

const core = require('./js/game-core.js');
const { WxAudioManager } = require('./js/wx-audio.js');
const { generateShareCardImage } = require('./js/share-card.js');
const {
  GAME_CONFIG,
  getTileStyle,
  GameState,
  GameManager,
  SaveManager,
  AdManager,
  SocialManager,
  TileRenderer,
  AnimationManager,
} = core;

const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
const W = sys.windowWidth;
const H = sys.windowHeight;
const DPR = Math.min(sys.pixelRatio || 2, 2);
if (wx.setPreferredFramesPerSecond) wx.setPreferredFramesPerSecond(60);
const SAFE_TOP = (sys.safeArea && sys.safeArea.top) ? sys.safeArea.top : 20;
const SAFE_BOTTOM = (sys.safeArea && sys.windowHeight - sys.safeArea.bottom) ? Math.max(0, sys.windowHeight - sys.safeArea.bottom) : 0;

const canvas = wx.createCanvas();
canvas.width = Math.round(W * DPR);
canvas.height = Math.round(H * DPR);
const ctx = canvas.getContext('2d');
ctx.scale(DPR, DPR);

const saved = SaveManager.load();
const adManager = new AdManager(GAME_CONFIG.ads);
adManager.init();

let soundEnabled = saved.soundEnabled !== false;
let musicEnabled = saved.musicEnabled !== false;
let settingsOpen = false;
const audio = new WxAudioManager(soundEnabled, musicEnabled);
const animations = new AnimationManager(audio);
animations.setReducedMotion(Boolean(saved.reducedMotion));

const gameManager = new GameManager({
  initialBestScore: saved.bestScore,
  initialBestTile: saved.bestTile,
  initialCoins: saved.coins,
  initialRewardedValues: saved.rewardedValues,
});

// Clean 1-step guide on first launch: [4] in col 1, [2] in col 2, current=2, next=4
let tutorialActive = false;
const savedRun = SaveManager.loadRunState();
if (savedRun && saved.tutorialSeen) {
  gameManager.restoreRunState(savedRun);
  if (gameManager.getState() === GameState.GAME_OVER) {
    SaveManager.clearRunState();
    gameManager.reset();
  }
} else {
  tutorialActive = true;
  gameManager.reset();
  gameManager.board.loadColumns([[], [4], [2], [], []]);
  gameManager.setQueueForTesting(2, 4);
}

// UI & interaction state
let isAiming = false;
let aimCol = 2;
let aimVisualCol = 2;
let toolMode = 'NONE'; // 'NONE' | 'DELETE' | 'SWAP'
let swapSelectedPos = null;
let toastText = '';
let toastUntil = 0;
let rewardDialog = null; // { tileValue, coinGain }
let leaderboardSyncedForRun = false;
let lastFrameAt = 0;
let bgCache = null;
let cachedScoreText = '';
let cachedBestText = '';
const hitRects = {};

SocialManager.enableShare(() => {
  const s = gameManager.getScoreSnapshot();
  const sc = s.bestScore || s.score;
  const bt = s.allTimeBiggestTile || s.biggestTile || 2;
  const lb = SocialManager.buildPreviewLeaderboard(sc, bt);
  const imageUrl = generateShareCardImage(TileRenderer, getTileStyle, sc, bt, lb.selfEntry.rank);
  return { score: sc, biggestTile: bt, rank: lb.selfEntry.rank, imageUrl };
});

// Layout calculation (reserves bottom Banner ad zone so nothing overlaps the board)
const BANNER_RESERVE = 64;
const sidePad = Math.max(12, Math.round(W * 0.035));
const frameW = Math.min(W - sidePad * 2, 430);
const frameX = (W - frameW) / 2;

const topHeaderY = SAFE_TOP + 8;
const topHeaderH = 38;
const statsY = topHeaderY + topHeaderH + 8;
const statsH = 48;
const boardTop = statsY + statsH + 10;

const footerH = 68;
const hintH = 18;
const bottomEdge = H - SAFE_BOTTOM - BANNER_RESERVE;
const launcherY = bottomEdge - hintH - footerH;
const railH = 42;
const maxBoardH = launcherY - boardTop - railH - 12;

const cols = GAME_CONFIG.board.cols;
const rows = GAME_CONFIG.board.maxRows;
const gap = 6;
const boardPad = 8;

const cellByW = (frameW - boardPad * 2 - gap * (cols - 1)) / cols;
const cellByH = (maxBoardH - boardPad * 2 - gap * (rows - 1)) / rows;
const cellSize = Math.floor(Math.max(32, Math.min(cellByW, cellByH)));
const boardW = cellSize * cols + gap * (cols - 1) + boardPad * 2;
const boardH = cellSize * rows + gap * (rows - 1) + boardPad * 2;
const boardX = (W - boardW) / 2;
const boardY = boardTop + Math.max(0, (maxBoardH - boardH) / 2);
const railY = boardY + boardH + 8;


function buildBgCache() {
  if (!wx.createCanvas) return;
  try {
    const oc = wx.createCanvas();
    oc.width = Math.round(W * DPR);
    oc.height = Math.round(H * DPR);
    const octx = oc.getContext('2d');
    octx.scale(DPR, DPR);

    const grad = octx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(1, '#1E293B');
    octx.fillStyle = grad;
    octx.fillRect(0, 0, W, H);

    // Header title
    octx.fillStyle = '#F8FAFC';
    octx.font = '900 19px sans-serif';
    octx.textAlign = 'left';
    octx.textBaseline = 'middle';
    octx.fillText('数合练金:2048', frameX + 78, topHeaderY + topHeaderH / 2, Math.max(100, frameW - 170));

    // Static board backdrop & 5x7 empty cell grid
    const rr = (c, x, y, w, h, r) => {
      const rad = Math.min(r, w / 2, h / 2);
      c.beginPath();
      c.moveTo(x + rad, y);
      c.arcTo(x + w, y, x + w, y + h, rad);
      c.arcTo(x + w, y + h, x, y + h, rad);
      c.arcTo(x, y + h, x, y, rad);
      c.arcTo(x, y, x + w, y, rad);
      c.closePath();
    };
    rr(octx, boardX, boardY, boardW, boardH, 16);
    octx.fillStyle = '#0B1120';
    octx.fill();

    octx.fillStyle = 'rgba(30, 41, 59, 0.55)';
    const cellR = Math.max(7, cellSize * 0.17);
    for (let c = 0; c < cols; c++) {
      const cx = colToX(c);
      for (let r = 0; r < rows; r++) {
        rr(octx, cx, rowToY(r), cellSize, cellSize, cellR);
        octx.fill();
      }
    }
    bgCache = oc;
  } catch (e) {
    bgCache = null;
  }
}
buildBgCache();

// Show Banner Ad safely below controls
adManager.showBanner({
  left: Math.round((W - Math.min(W, 320)) / 2),
  top: Math.round(H - SAFE_BOTTOM - BANNER_RESERVE + 4),
  width: Math.round(Math.min(W, 320)),
});

function showToast(msg, ms) {
  toastText = msg;
  toastUntil = Date.now() + (ms || 1800);
}

function openRewardDialog(merges, coinGain) {
  let best = GAME_CONFIG.coins.rewardMinValue;
  if (Array.isArray(merges)) {
    for (let i = 0; i < merges.length; i++) {
      if (merges[i].newValue > best) best = merges[i].newValue;
    }
  }
  const praises = [
    '🎉 太棒了，合成新数字！',
    '✨ 厉害啊，再接再厉！',
    '👏 哎哟不错哦，手感火热！',
    '🔥 漂亮！思路太清晰了！',
    '🌟 牛啊！解锁新纪录啦！',
    '😎 稳稳拿捏，继续冲高分！',
  ];
  rewardDialog = {
    tileValue: best,
    coinGain,
    praise: praises[Math.floor(Math.random() * praises.length)],
  };
  audio.playMilestone();
}

function persist() {
  const snap = gameManager.getScoreSnapshot();
  SaveManager.saveBestScore(snap.bestScore);
  SaveManager.saveBestTile(snap.allTimeBiggestTile);
  SaveManager.saveCoins(snap.coins);
  SaveManager.saveRewardedValues(gameManager.getRewardedValues());
  if (gameManager.getState() === GameState.GAME_OVER) {
    SaveManager.clearRunState();
    SocialManager.uploadScore(snap.bestScore, snap.allTimeBiggestTile);
    leaderboardSyncedForRun = false;
  } else {
    SaveManager.saveRunState(gameManager.exportRunState());
  }
}

function roundRect(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function colToX(col) {
  return boardX + boardPad + col * (cellSize + gap);
}

function rowToY(row) {
  return boardY + boardPad + row * (cellSize + gap);
}

function xToCol(x) {
  const rel = x - (boardX + boardPad);
  const col = Math.floor(rel / (cellSize + gap));
  return Math.max(0, Math.min(cols - 1, col));
}

function pixelToCell(x, y) {
  if (x < boardX + boardPad || x > boardX + boardW - boardPad) return null;
  if (y < boardY + boardPad || y > boardY + boardH - boardPad) return null;
  const col = Math.floor((x - (boardX + boardPad)) / (cellSize + gap));
  const row = Math.floor((y - (boardY + boardPad)) / (cellSize + gap));
  if (col < 0 || col >= cols || row < 0 || row >= rows) return null;
  return { col, row };
}

function hitTest(rect, x, y) {
  return rect && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function drawButton(key, x, y, w, h, title, sub, bg, border, alpha) {
  hitRects[key] = { x, y, w, h };
  ctx.save();
  ctx.globalAlpha = alpha !== undefined ? alpha : 1;
  roundRect(x, y, w, h, 11);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (sub) {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 13px sans-serif';
    ctx.fillText(title, x + w / 2, y + h * 0.36);
    ctx.fillStyle = '#FCD34D';
    ctx.font = '700 10px sans-serif';
    ctx.fillText(sub, x + w / 2, y + h * 0.72);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14px sans-serif';
    ctx.fillText(title, x + w / 2, y + h / 2 + 1);
  }
  ctx.restore();
}

function render(rafTs) {
  const now = Date.now();
  const ts = typeof rafTs === 'number' && rafTs > 0 ? rafTs : now;
  const rawDt = lastFrameAt > 0 ? ts - lastFrameAt : 16.67;
  const dtMs = Math.min(34, Math.max(1, rawDt));
  lastFrameAt = ts;
  // Silky exponential smoothing for launcher preview glide
  aimVisualCol += (aimCol - aimVisualCol) * Math.min(1, dtMs * 0.028);

  // Step the exact same AnimationManager used on Web
  animations.update(dtMs);

  const snap = gameManager.getScoreSnapshot();
  const isGameOver = gameManager.getState() === GameState.GAME_OVER;
  const isReady = gameManager.getState() === GameState.READY && !animations.isAnimating();

  // Fast cached static background & board grid
  if (bgCache) {
    ctx.drawImage(bgCache, 0, 0, W, H);
  } else {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('数合练金:2048', frameX + 78, topHeaderY + topHeaderH / 2, Math.max(100, frameW - 170));
  }

  drawButton(
    'settings',
    frameX,
    topHeaderY + 5,
    68,
    28,
    '⚙️ 设置',
    null,
    settingsOpen ? 'rgba(56,189,248,0.34)' : 'rgba(51,65,85,0.68)',
    settingsOpen ? 'rgba(56,189,248,0.75)' : 'rgba(148,163,184,0.45)'
  );

  // 4 Stat cards
  const cardGap = 6;
  const cardW = (frameW - cardGap * 3) / 4;
  const stats = [
    { label: '得分', value: snap.score.toLocaleString(), color: '#F8FAFC' },
    { label: '最高', value: snap.bestScore.toLocaleString(), color: '#F8FAFC' },
    { label: '最大', value: snap.biggestTile > 0 ? String(snap.biggestTile) : '—', color: '#38BDF8' },
    { label: '金币', value: `🪙${snap.coins}`, color: '#FBBF24' },
  ];
  for (let i = 0; i < stats.length; i++) {
    const cx = frameX + i * (cardW + cardGap);
    roundRect(cx, statsY, cardW, statsH, 11);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 10px sans-serif';
    ctx.fillText(stats[i].label, cx + cardW / 2, statsY + 14);
    ctx.fillStyle = stats[i].color;
    ctx.font = '900 14px sans-serif';
    ctx.fillText(stats[i].value, cx + cardW / 2, statsY + 33);
  }

  // Board border + active column highlight (static grid comes from bgCache)
  roundRect(boardX, boardY, boardW, boardH, 16);
  ctx.strokeStyle =
    toolMode === 'DELETE'
      ? '#F87171'
      : toolMode === 'SWAP'
      ? '#38BDF8'
      : 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = toolMode === 'NONE' ? 2 : 3;
  ctx.stroke();

  if (toolMode === 'NONE') {
    for (let c = 0; c < cols; c++) {
      if ((isAiming && c === aimCol) || (tutorialActive && c === 2)) {
        const cx = colToX(c) + animations.getColumnShakeOffset(c);
        roundRect(cx - 2, boardY + 4, cellSize + 4, boardH - 8, 10);
        ctx.fillStyle = tutorialActive && c === 2 ? 'rgba(56, 189, 248, 0.16)' : 'rgba(56, 189, 248, 0.12)';
        ctx.fill();
      }
    }
  }

  // Ghost landing preview while aiming
  if (isReady && isAiming && toolMode === 'NONE') {
    const colLen = gameManager.board.getColumnLength(aimCol);
    const canShoot = gameManager.canShootToColumn(aimCol);
    if (canShoot) {
      const targetRow = colLen < rows ? colLen : rows - 1;
      TileRenderer.drawTile(ctx, colToX(aimCol), rowToY(targetRow), cellSize, gameManager.getCurrentNumber(), {
        ghost: true,
        alpha: 0.9,
      });
    }
  }

  // Render tiles using AnimationManager frame (exact same SHOOT/MERGE/GRAVITY animations as Web!)
  const animTiles = animations.getFrameTiles();
  if (animTiles) {
    for (let i = 0; i < animTiles.length; i++) {
      const t = animTiles[i];
      const tx = colToX(t.col) + animations.getColumnShakeOffset(Math.round(t.col));
      const ty = rowToY(t.row);
      TileRenderer.drawTile(ctx, tx, ty, cellSize, t.value, {
        scale: t.scale,
        alpha: t.alpha,
        highlight: t.highlight,
      });
    }
  } else {
    const board = gameManager.board.getBoard();
    for (let c = 0; c < cols; c++) {
      const shakeX = animations.getColumnShakeOffset(c);
      for (let r = 0; r < board.columns[c].length; r++) {
        const tile = board.columns[c][r];
        const isSwapSel =
          toolMode === 'SWAP' && swapSelectedPos && swapSelectedPos.col === c && swapSelectedPos.row === r;
        TileRenderer.drawTile(ctx, colToX(c) + shakeX, rowToY(r), cellSize, tile.value, {
          highlight: isSwapSel || toolMode === 'DELETE',
        });
      }
    }
  }

  // Sleek expanding rounded-square luminous halo on merge/delete
  for (let i = 0; i < animations.mergeDrips.length; i++) {
    const drip = animations.mergeDrips[i];
    const progress = Math.min(1, drip.elapsedMs / Math.max(1, drip.durationMs));
    const eased = 1 - Math.pow(1 - progress, 3);
    const cx = colToX(drip.pos.col) + cellSize / 2;
    const cy = rowToY(drip.pos.row) + cellSize / 2;
    const size = cellSize * (0.94 + eased * 0.46);
    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - progress) * 0.78);
    ctx.strokeStyle = drip.color;
    ctx.lineWidth = Math.max(1.5, (1 - progress) * 5.5);
    roundRect(cx - size / 2, cy - size / 2, size, size, size * 0.2);
    ctx.stroke();

    ctx.globalAlpha = Math.max(0, (1 - progress) * 0.42);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1, (1 - progress) * 2.5);
    const inner = cellSize * (0.86 + eased * 0.34);
    roundRect(cx - inner / 2, cy - inner / 2, inner, inner, inner * 0.2);
    ctx.stroke();
    ctx.restore();
  }

  // Render floating score & chain popups
  for (let i = 0; i < animations.floatingTexts.length; i++) {
    const ft = animations.floatingTexts[i];
    const progress = Math.min(1, ft.elapsedMs / Math.max(1, ft.durationMs));
    const alpha = progress < 0.62 ? 1 : Math.max(0, (1 - progress) / 0.38);
    const popScale = progress < 0.16 ? 0.72 + (progress / 0.16) * 0.46 : progress < 0.32 ? 1.18 - ((progress - 0.16) / 0.16) * 0.18 : 1;
    const fx = colToX(ft.pos.col) + cellSize / 2;
    const fy = rowToY(ft.pos.row) + cellSize * 0.42 - progress * 44;
    const isCombo = Boolean(ft.subtext);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(fx, fy);
    ctx.scale(popScale, popScale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = isCombo ? '900 22px sans-serif' : '900 19px sans-serif';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.lineWidth = isCombo ? 5 : 4;
    ctx.strokeText(ft.text, 0, 0);
    ctx.fillStyle = ft.color || (isCombo ? '#FBBF24' : '#F8FAFC');
    ctx.fillText(ft.text, 0, 0);
    if (ft.subtext) {
      ctx.font = '900 14px sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeText(ft.subtext, 0, -21);
      ctx.fillStyle = '#FDE047';
      ctx.fillText(ft.subtext, 0, -21);
    }
    ctx.restore();
  }

  // Clean 1-step aiming guide pointing straight at the 2 in column 2
  if (tutorialActive && isReady && toolMode === 'NONE') {
    const colX = colToX(2);
    const centerX = colX + cellSize / 2;
    const pulse = 0.5 + 0.5 * Math.sin(now / 240);
    const bounceY = Math.sin(now / 200) * 6;

    ctx.save();
    ctx.strokeStyle = `rgba(56, 189, 248, ${0.5 + pulse * 0.45})`;
    ctx.lineWidth = 3;
    roundRect(colX - 2, boardY + 2, cellSize + 4, boardH - 4, 12);
    ctx.stroke();

    // Pulsing target ring on row 1 (right below the 2 tile at row 0)
    const targetY = rowToY(1) + cellSize / 2;
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.45})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(centerX, targetY, cellSize * (0.28 + pulse * 0.1), 0, Math.PI * 2);
    ctx.stroke();

    // Bouncing guide pill
    const pillY = boardY + boardH * 0.52 + bounceY;
    const pillW = 166;
    const pillH = 34;
    roundRect(centerX - pillW / 2, pillY - pillH / 2, pillW, pillH, 17);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👆 发射到 2 上面合成！', centerX, pillY);
    ctx.restore();
  }

  // Launcher rail (press-drag-release aiming area)
  if (toolMode === 'NONE') {
    roundRect(boardX, railY, boardW, railH, 12);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.fill();
    const previewSize = Math.min(cellSize * 0.72, railH - 8);
    const px = boardX + boardPad + aimVisualCol * (cellSize + gap) + (cellSize - previewSize) / 2;
    const py = railY + (railH - previewSize) / 2;
    TileRenderer.drawTile(ctx, px, py, previewSize, gameManager.getCurrentNumber(), {
      highlight: isAiming,
    });
  } else {
    roundRect(boardX, railY, boardW, railH, 12);
    ctx.fillStyle = toolMode === 'DELETE' ? 'rgba(239,68,68,0.18)' : 'rgba(56,189,248,0.18)';
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      toolMode === 'DELETE'
        ? '点击棋盘上任意方块消除'
        : swapSelectedPos
        ? '请点击第 2 个方块完成交换'
        : '依次点击 2 个方块交换位置',
      boardX + boardW / 2,
      railY + railH / 2
    );
  }

  // Bottom bar: [Current] [Delete] [Swap] [Ad +60] [Next]
  const badgeSize = 42;
  TileRenderer.drawTile(ctx, frameX + 4, launcherY + 18, badgeSize, gameManager.getCurrentNumber());
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('即将发射', frameX + 4 + badgeSize / 2, launcherY + 9);

  TileRenderer.drawTile(ctx, frameX + frameW - badgeSize - 4, launcherY + 18, badgeSize, gameManager.getNextNumber());
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('下一个', frameX + frameW - badgeSize / 2 - 4, launcherY + 9);

  const midX = frameX + badgeSize + 12;
  const midW = frameW - (badgeSize + 12) * 2;
  const btnGap = 6;
  const btnW = (midW - btnGap * 2) / 3;
  const btnY = launcherY + 16;
  const btnH = 44;

  const remAds = adManager.getRemainingCoinAds();
  drawButton(
    'tool_delete',
    midX,
    btnY,
    btnW,
    btnH,
    '🔨 消除',
    `🪙${GAME_CONFIG.coins.deleteCost}`,
    toolMode === 'DELETE' ? 'rgba(248,113,113,0.35)' : 'rgba(30,41,59,0.95)',
    toolMode === 'DELETE' ? '#F87171' : 'rgba(148,163,184,0.3)',
    snap.coins >= GAME_CONFIG.coins.deleteCost || toolMode === 'DELETE' ? 1 : 0.55
  );
  drawButton(
    'tool_swap',
    midX + btnW + btnGap,
    btnY,
    btnW,
    btnH,
    '⇄ 换位',
    `🪙${GAME_CONFIG.coins.swapCost}`,
    toolMode === 'SWAP' ? 'rgba(56,189,248,0.35)' : 'rgba(30,41,59,0.95)',
    toolMode === 'SWAP' ? '#38BDF8' : 'rgba(148,163,184,0.3)',
    snap.coins >= GAME_CONFIG.coins.swapCost || toolMode === 'SWAP' ? 1 : 0.55
  );
  drawButton(
    'ad_coins',
    midX + (btnW + btnGap) * 2,
    btnY,
    btnW,
    btnH,
    `🎬 +${GAME_CONFIG.coins.adRewardCoins}🪙`,
    remAds > 0 ? `剩${remAds}次` : '已领完',
    'rgba(245,158,11,0.28)',
    'rgba(251,191,36,0.7)',
    remAds > 0 ? 1 : 0.45
  );

  // Hint
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `按住选列松手发射 · 首次合成 128+ 各奖励 ${GAME_CONFIG.coins.rewardAmount} 金币`,
    W / 2,
    launcherY + footerH + 8
  );

  // Toast
  if (now < toastUntil && toastText) {
    ctx.font = '700 12px sans-serif';
    const tw = Math.min(W - 40, ctx.measureText(toastText).width + 28);
    roundRect((W - tw) / 2, boardY + boardH - 44, tw, 32, 16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(toastText, W / 2, boardY + boardH - 28);
  }

  // Settings Submenu Dialog
  if (settingsOpen) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, W, H);
    const sw = Math.min(W - 56, 276);
    const sh = 278;
    const sx = (W - sw) / 2;
    const sy = (H - sh) / 2;
    hitRects.settings_card = { x: sx, y: sy, w: sw, h: sh };

    roundRect(sx, sy, sw, sh, 20);
    ctx.fillStyle = '#0F172A';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚙️ 设置', W / 2, sy + 30);

    drawButton(
      'setting_sound',
      sx + 22,
      sy + 62,
      sw - 44,
      42,
      soundEnabled ? '🔊 音效：开启' : '🔇 音效：关闭',
      null,
      soundEnabled ? 'rgba(56,189,248,0.24)' : 'rgba(71,85,105,0.35)',
      soundEnabled ? 'rgba(56,189,248,0.65)' : 'rgba(148,163,184,0.4)'
    );

    drawButton(
      'setting_music',
      sx + 22,
      sy + 114,
      sw - 44,
      42,
      musicEnabled ? '🎵 音乐：开启' : '🔇 音乐：关闭',
      null,
      musicEnabled ? 'rgba(16,185,129,0.24)' : 'rgba(71,85,105,0.35)',
      musicEnabled ? 'rgba(52,211,153,0.65)' : 'rgba(148,163,184,0.4)'
    );

    drawButton(
      'setting_restart',
      sx + 22,
      sy + 166,
      sw - 44,
      42,
      '↻ 重开游戏',
      null,
      'rgba(239,68,68,0.24)',
      'rgba(248,113,113,0.65)'
    );

    drawButton(
      'setting_close',
      sx + 22,
      sy + 218,
      sw - 44,
      38,
      '关闭',
      null,
      'rgba(51,65,85,0.6)',
      'rgba(148,163,184,0.35)'
    );
  }

  // Reward Dialog (congratulations on >= 128 merge)
  if (rewardDialog) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(0, 0, W, H);
    const rw = Math.min(W - 48, 290);
    const rh = 248;
    const rx = (W - rw) / 2;
    const ry = (H - rh) / 2 - 20;
    roundRect(rx, ry, rw, rh, 18);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 20px sans-serif';
    ctx.fillText(rewardDialog.praise || '🎉 太棒了，合成新数字！', W / 2, ry + 34);

    TileRenderer.drawTile(ctx, W / 2 - 36, ry + 56, 72, rewardDialog.tileValue, { highlight: true });

    ctx.fillStyle = '#FBBF24';
    ctx.font = '900 18px sans-serif';
    ctx.fillText(`获得 +${rewardDialog.coinGain} 🪙 金币`, W / 2, ry + 158);

    drawButton('reward_confirm', rx + 24, ry + 184, rw - 48, 44, '确认继续', null, '#3B82F6', '#60A5FA');
    requestAnimationFrame(render);
    return;
  }

  // Game Over modal with Top-10 Friend Leaderboard, My Rank & Share
  if (isGameOver && !animations.isAnimating()) {
    ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
    ctx.fillRect(0, 0, W, H);
    const mw = Math.min(W - 28, 344);
    const lbH = 224;
    const mh = Math.min(H - SAFE_TOP - SAFE_BOTTOM - 24, 515);
    const mx = (W - mw) / 2;
    const my = Math.max(SAFE_TOP + 10, (H - mh) / 2 - 8);
    roundRect(mx, my, mw, mh, 18);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const previewLb = SocialManager.buildPreviewLeaderboard(snap.score, snap.biggestTile);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 20px sans-serif';
    ctx.fillText('游戏结束', W / 2, my + 26);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 12px sans-serif';
    ctx.fillText(
      `本局 ${snap.score.toLocaleString()} · 最大 ${snap.biggestTile} · 最高 ${snap.bestScore.toLocaleString()}`,
      W / 2,
      my + 50
    );

    // Leaderboard Box
    const lbX = mx + 12;
    const lbY = my + 66;
    const lbW = mw - 24;
    roundRect(lbX, lbY, lbW, lbH, 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const odCanvas = SocialManager.getOpenDataCanvas();
    if (odCanvas) {
      if (!leaderboardSyncedForRun) {
        leaderboardSyncedForRun = true;
        SocialManager.postOpenDataLeaderboard(lbW - 8, lbH - 8, snap.score, snap.biggestTile);
      }
      try {
        ctx.drawImage(odCanvas, lbX + 4, lbY + 4, lbW - 8, lbH - 8);
      } catch (err) {
        // Fallback if sharedCanvas not ready
      }
    } else {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 10px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText('排名', lbX + 8, lbY + 14);
      ctx.fillText('好友', lbX + 42, lbY + 14);
      ctx.textAlign = 'right';
      ctx.fillText('数字', lbX + lbW - 70, lbY + 14);
      ctx.fillText('分数', lbX + lbW - 8, lbY + 14);

      const rowH = 17;
      for (let i = 0; i < previewLb.top10.length; i++) {
        const item = previewLb.top10[i];
        const ry = lbY + 24 + i * rowH;
        if (item.isSelf) {
          roundRect(lbX + 4, ry, lbW - 8, rowH - 1, 5);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.fill();
        }
        const medal = item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : String(item.rank);
        ctx.textAlign = 'left';
        ctx.fillStyle = item.rank <= 3 ? '#FBBF24' : '#CBD5E1';
        ctx.font = '700 11px sans-serif';
        ctx.fillText(medal, lbX + 8, ry + (rowH - 1) / 2);

        ctx.fillStyle = item.isSelf ? '#38BDF8' : '#F8FAFC';
        ctx.font = item.isSelf ? '800 11px sans-serif' : '600 11px sans-serif';
        ctx.fillText(item.name, lbX + 42, ry + (rowH - 1) / 2);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#FCD34D';
        ctx.fillText(String(item.biggestTile), lbX + lbW - 70, ry + (rowH - 1) / 2);

        ctx.fillStyle = item.isSelf ? '#38BDF8' : '#FFFFFF';
        ctx.fillText(item.score.toLocaleString(), lbX + lbW - 8, ry + (rowH - 1) / 2);
      }

      const sy = lbY + lbH - 28;
      roundRect(lbX + 4, sy, lbW - 8, 24, 6);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      ctx.font = '800 11px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`我的排名：第 ${previewLb.selfEntry.rank} 名`, lbX + 10, sy + 12);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(
        `${previewLb.selfEntry.biggestTile} · ${previewLb.selfEntry.score.toLocaleString()}`,
        lbX + lbW - 10,
        sy + 12
      );
    }

    let by = lbY + lbH + 10;
    const btnH2 = 38;
    const gap2 = 8;
    drawButton('go_share', mx + 14, by, mw - 28, btnH2, '📤 分享给好友，炫耀战绩', null, '#2563EB', '#60A5FA');
    by += btnH2 + gap2;

    if (gameManager.canRevive()) {
      drawButton(
        'go_revive',
        mx + 14,
        by,
        mw - 28,
        btnH2,
        `🎬 看视频复活（消${GAME_CONFIG.ads.reviveRemoveCount}格）`,
        null,
        '#059669',
        '#34D399'
      );
      by += btnH2 + gap2;
    }
    if (remAds > 0) {
      drawButton(
        'go_bonus',
        mx + 14,
        by,
        mw - 28,
        btnH2,
        `🎬 额外领取 +${GAME_CONFIG.coins.adRewardCoins} 金币`,
        null,
        '#D97706',
        '#FBBF24'
      );
      by += btnH2 + gap2;
    }
    drawButton('go_restart', mx + 14, by, mw - 28, btnH2, '再来一局', null, '#334155', '#64748B');
  }

  requestAnimationFrame(render);
}

function handleCoinAd(scene) {
  if (!adManager.canWatchCoinAd()) {
    showToast('今日广告领金币次数已用完');
    return;
  }
  adManager.showRewardedVideo(scene).then((res) => {
    if (res.completed) {
      gameManager.addCoins(GAME_CONFIG.coins.adRewardCoins);
      persist();
      showToast(`获得 +${GAME_CONFIG.coins.adRewardCoins} 🪙 金币！`);
    } else if (res.reason === 'NOT_ENDED') {
      showToast('未完整观看视频，无法领取');
    } else {
      showToast('广告暂时无法加载，请稍后再试');
    }
  });
}

function restartGame() {
  adManager.showInterstitialIfReady();
  toolMode = 'NONE';
  swapSelectedPos = null;
  rewardDialog = null;
  tutorialActive = false;
  animations.reset();
  gameManager.reset();
  SaveManager.clearRunState();
}

function onTouchStart(e) {
  const t = e.touches && e.touches[0];
  if (!t) return;
  const x = t.clientX;
  const y = t.clientY;

  if (musicEnabled && audio && typeof audio.startMusic === 'function') {
    audio.startMusic();
  }

  if (settingsOpen) {
    if (hitTest(hitRects.setting_sound, x, y)) {
      soundEnabled = !soundEnabled;
      audio.setEnabled(soundEnabled);
      SaveManager.saveSoundEnabled(soundEnabled);
      if (soundEnabled) audio.playSwap();
    } else if (hitTest(hitRects.setting_music, x, y)) {
      musicEnabled = !musicEnabled;
      audio.setMusicEnabled(musicEnabled);
      SaveManager.saveMusicEnabled(musicEnabled);
      if (soundEnabled) audio.playSwap();
    } else if (hitTest(hitRects.setting_restart, x, y)) {
      settingsOpen = false;
      restartGame();
    } else if (hitTest(hitRects.setting_close, x, y) || !hitTest(hitRects.settings_card, x, y)) {
      settingsOpen = false;
    }
    return;
  }

  if (rewardDialog) {
    if (hitTest(hitRects.reward_confirm, x, y)) {
      rewardDialog = null;
    }
    return;
  }

  if (animations.isAnimating()) return;

  if (gameManager.getState() === GameState.GAME_OVER) {
    if (hitTest(hitRects.go_share, x, y)) {
      const snap = gameManager.getScoreSnapshot();
      const lb = SocialManager.buildPreviewLeaderboard(snap.score, snap.biggestTile);
      const shareImg = generateShareCardImage(TileRenderer, getTileStyle, snap.score, snap.biggestTile, lb.selfEntry.rank);
      SocialManager.shareScore(snap.score, snap.biggestTile, lb.selfEntry.rank, shareImg);
      showToast('正在打开好友分享...');
      return;
    }
    if (gameManager.canRevive() && hitTest(hitRects.go_revive, x, y)) {
      adManager.showRewardedVideo('revive').then((res) => {
        if (!res.completed) {
          showToast('未完整观看视频，复活已取消');
          return;
        }
        const rr = gameManager.reviveByRemovingTiles(GAME_CONFIG.ads.reviveRemoveCount);
        if (rr.ok) {
          persist();
          if (rr.coinGain > 0) {
            openRewardDialog(rr.merges, rr.coinGain);
          } else {
            showToast(`已复活！清除 ${GAME_CONFIG.ads.reviveRemoveCount} 个方块`);
          }
        }
      });
    } else if (adManager.canWatchCoinAd() && hitTest(hitRects.go_bonus, x, y)) {
      handleCoinAd('double_reward');
    } else if (hitTest(hitRects.go_restart, x, y)) {
      restartGame();
    }
    return;
  }

  if (hitTest(hitRects.settings, x, y)) {
    settingsOpen = !settingsOpen;
    if (soundEnabled) audio.playSwap();
    return;
  }

  if (hitTest(hitRects.tool_delete, x, y)) {
    if (toolMode === 'DELETE') {
      toolMode = 'NONE';
      swapSelectedPos = null;
      return;
    }
    if (!gameManager.canUseDeleteTool()) {
      showToast(`金币不足！需要 ${GAME_CONFIG.coins.deleteCost} 🪙，可点「🎬 +50🪙」`);
      return;
    }
    toolMode = 'DELETE';
    swapSelectedPos = null;
    showToast('请点击要消除的方块');
    return;
  }

  if (hitTest(hitRects.tool_swap, x, y)) {
    if (toolMode === 'SWAP') {
      toolMode = 'NONE';
      swapSelectedPos = null;
      return;
    }
    if (!gameManager.canUseSwapTool()) {
      showToast(`金币不足！需要 ${GAME_CONFIG.coins.swapCost} 🪙，可点「🎬 +50🪙」`);
      return;
    }
    toolMode = 'SWAP';
    swapSelectedPos = null;
    showToast('依次点击 2 个方块换位');
    return;
  }

  if (hitTest(hitRects.ad_coins, x, y)) {
    handleCoinAd('coins');
    return;
  }

  if (toolMode !== 'NONE') {
    const pos = pixelToCell(x, y);
    if (!pos) return;
    const tile = gameManager.board.getTileAt(pos);
    if (!tile) {
      showToast('请点击有数字的方块');
      return;
    }
    if (toolMode === 'DELETE') {
      const boardBefore = gameManager.getBoardSnapshot();
      const deletedTile = { ...tile };
      const res = gameManager.useDeleteTileTool(pos);
      toolMode = 'NONE';
      swapSelectedPos = null;
      if (res.ok) {
        audio.playSwap();
        animations.startDeleteTimeline(boardBefore, pos, deletedTile, res, () => {
          if (res.coinGain > 0) {
            openRewardDialog(res.merges, res.coinGain);
          } else {
            showToast(`已消除（-${GAME_CONFIG.coins.deleteCost} 🪙）`);
          }
          if (res.newMilestoneValue !== null) {
            audio.playMilestone();
          }
          if (gameManager.getState() === GameState.GAME_OVER) {
            audio.playGameOver();
          }
          persist();
        });
      } else {
        audio.playInvalid();
        showToast('金币不足，无法消除');
      }
      return;
    }
    if (toolMode === 'SWAP') {
      if (!swapSelectedPos) {
        swapSelectedPos = pos;
        showToast('请再点击第 2 个方块');
        return;
      }
      if (swapSelectedPos.col === pos.col && swapSelectedPos.row === pos.row) {
        swapSelectedPos = null;
        return;
      }
      const firstPos = swapSelectedPos;
      const boardBefore = gameManager.getBoardSnapshot();
      const tileA = gameManager.board.getTileAt(firstPos);
      const tileB = { ...tile };
      const res = gameManager.useSwapTilesTool(firstPos, pos);
      toolMode = 'NONE';
      swapSelectedPos = null;
      if (res.ok && tileA) {
        audio.playSwap();
        animations.startSwapTimeline(boardBefore, firstPos, { ...tileA }, pos, tileB, res, () => {
          if (res.coinGain > 0) {
            openRewardDialog(res.merges, res.coinGain);
          } else {
            showToast(`已交换（-${GAME_CONFIG.coins.swapCost} 🪙）`);
          }
          if (res.newMilestoneValue !== null) {
            audio.playMilestone();
          }
          if (gameManager.getState() === GameState.GAME_OVER) {
            audio.playGameOver();
          }
          persist();
        });
      } else {
        audio.playInvalid();
        showToast('金币不足，无法换位');
      }
      return;
    }
  }

  if (y >= boardY && y <= railY + railH) {
    isAiming = true;
    aimCol = xToCol(x);
  }
}

function onTouchMove(e) {
  if (!isAiming || toolMode !== 'NONE') return;
  const t = e.touches && e.touches[0];
  if (!t) return;
  aimCol = xToCol(t.clientX);
}

function onTouchEnd() {
  if (!isAiming || toolMode !== 'NONE') return;
  isAiming = false;
  if (gameManager.getState() !== GameState.READY || animations.isAnimating()) return;

  if (tutorialActive && aimCol !== 2) {
    showToast('请拖到中间高亮列（2 上面）松手合成！');
    return;
  }

  const col = aimCol;
  const boardBefore = gameManager.getBoardSnapshot();
  const result = gameManager.shoot(col, true);

  if (!result.ok) {
    if (result.reason === 'COLUMN_FULL') {
      audio.playInvalid();
      animations.triggerInvalidShake(col);
      showToast('该列已满！请匹配底部数字或使用道具');
    }
    return;
  }

  if (tutorialActive) {
    tutorialActive = false;
    SaveManager.saveTutorialSeen(true);
  }

  audio.playShoot();
  persist();

  animations.startShotTimeline(boardBefore, result, () => {
    gameManager.finishAnimation();
    if (result.coinGain > 0) {
      openRewardDialog(result.merges, result.coinGain);
    }
    if (gameManager.getState() === GameState.GAME_OVER) {
      audio.playGameOver();
    }
    persist();
  });
}

wx.onTouchStart(onTouchStart);
wx.onTouchMove(onTouchMove);
wx.onTouchEnd(onTouchEnd);

render();
