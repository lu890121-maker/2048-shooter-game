'use strict';

/**
 * 动态生成符合游戏糖果视觉风格的 5:4 微信分享卡片（1000×800 -> 导出 500×400 PNG）
 * 替代微信默认截取的粗糙游戏画面。
 */
function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function generateShareCardImage(TileRenderer, getTileStyle, score, biggestTile, rank) {
  if (typeof wx === 'undefined' || !wx.createCanvas) return undefined;
  try {
    const W = 500;
    const H = 400;
    const DPR = 2;
    const c = wx.createCanvas();
    c.width = W * DPR;
    c.height = H * DPR;
    const ctx = c.getContext('2d');
    ctx.scale(DPR, DPR);

    const heroValue = biggestTile > 0 ? biggestTile : 2;
    const heroStyle = getTileStyle(heroValue);

    // 1. Rich navy-to-indigo background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#0B1120');
    bg.addColorStop(0.55, '#111C38');
    bg.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Soft radial spotlight behind hero tile
    const glow = ctx.createRadialGradient(132, 200, 12, 132, 200, 175);
    glow.addColorStop(0, heroStyle.bg + '66');
    glow.addColorStop(0.55, '#38BDF822');
    glow.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(420, 60, 8, 420, 60, 150);
    glow2.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    glow2.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    // 3. Subtle floating candy mini-tiles for depth
    const decos = [
      { v: 2, x: 24, y: 34, s: 38, rot: -0.22, a: 0.24 },
      { v: 4, x: 434, y: 36, s: 44, rot: 0.18, a: 0.22 },
      { v: 8, x: 442, y: 288, s: 40, rot: -0.18, a: 0.24 },
      { v: 16, x: 22, y: 306, s: 42, rot: 0.16, a: 0.22 },
      { v: 32, x: 205, y: 36, s: 32, rot: 0.25, a: 0.16 },
    ];
    for (let i = 0; i < decos.length; i++) {
      const d = decos[i];
      ctx.save();
      ctx.translate(d.x + d.s / 2, d.y + d.s / 2);
      ctx.rotate(d.rot);
      TileRenderer.drawTile(ctx, -d.s / 2, -d.s / 2, d.s, d.v, { alpha: d.a });
      ctx.restore();
    }

    // 4. Inner glass frame
    roundRectPath(ctx, 18, 18, W - 36, H - 36, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 5. Top brand pill
    const pillW = 196;
    const pillH = 34;
    const pillX = (W - pillW) / 2;
    const pillY = 34;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 17);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2048 射击 · 数字合成', W / 2, pillY + pillH / 2 + 1);

    // 6. Hero 3D candy tile on the left
    const tileSize = 148;
    const tileX = 56;
    const tileY = 122;
    ctx.save();
    ctx.shadowColor = heroStyle.bg;
    ctx.shadowBlur = 24;
    roundRectPath(ctx, tileX, tileY, tileSize, tileSize, 26);
    ctx.fillStyle = heroStyle.bgDark;
    ctx.fill();
    ctx.restore();
    TileRenderer.drawTile(ctx, tileX, tileY, tileSize, heroValue, { highlight: true });

    // Caption under hero tile
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('本次最大数字', tileX + tileSize / 2, tileY + tileSize + 20);

    // 7. Right stats panel
    const panelX = 232;
    const panelY = 114;
    const panelW = 216;
    const panelH = 164;
    roundRectPath(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#94A3B8';
    ctx.font = '700 13px sans-serif';
    ctx.fillText('本局得分', panelX + panelW / 2, panelY + 34);

    const scoreText = Math.max(0, Math.floor(score || 0)).toLocaleString();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = scoreText.length > 7 ? '900 30px sans-serif' : '900 38px sans-serif';
    ctx.fillText(scoreText, panelX + panelW / 2, panelY + 78);

    // Rank badge pill
    const rankLabel = rank && rank > 0 ? `🏆 好友榜 第 ${rank} 名` : '🔥 冲刺更高纪录！';
    const rbW = panelW - 36;
    const rbH = 34;
    const rbX = panelX + 18;
    const rbY = panelY + 112;
    roundRectPath(ctx, rbX, rbY, rbW, rbH, 17);
    const rbGrad = ctx.createLinearGradient(rbX, rbY, rbX + rbW, rbY);
    rbGrad.addColorStop(0, '#F59E0B');
    rbGrad.addColorStop(1, '#EA580C');
    ctx.fillStyle = rbGrad;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 14px sans-serif';
    ctx.fillText(rankLabel, panelX + panelW / 2, rbY + rbH / 2 + 1);

    // 8. Bottom call-to-action button bar
    const ctaW = 336;
    const ctaH = 44;
    const ctaX = (W - ctaW) / 2;
    const ctaY = H - 72;
    roundRectPath(ctx, ctaX, ctaY, ctaW, ctaH, 22);
    const ctaGrad = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
    ctaGrad.addColorStop(0, '#2563EB');
    ctaGrad.addColorStop(1, '#06B6D4');
    ctx.fillStyle = ctaGrad;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 16px sans-serif';
    ctx.fillText('▶ 来挑战我，看你能合到几！', W / 2, ctaY + ctaH / 2 + 1);

    if (typeof c.toTempFilePathSync === 'function') {
      return c.toTempFilePathSync({
        x: 0,
        y: 0,
        width: W * DPR,
        height: H * DPR,
        destWidth: W,
        destHeight: H,
        fileType: 'png',
      });
    }
    return undefined;
  } catch (e) {
    return undefined;
  }
}

module.exports = { generateShareCardImage };
