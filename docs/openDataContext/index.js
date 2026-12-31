'use strict';

/**
 * 微信小游戏开放数据域（Open Data Context）
 * 负责读取好友云托管成绩（score / biggestTile），按分数降序排序，
 * 在 sharedCanvas 上绘制「好友榜 Top 10」以及底部固定的「我的排名」。
 */
const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');

let lastSelfScore = 0;
let lastSelfTile = 0;

function parseScoreItem(kvList) {
  let score = 0;
  let biggestTile = 0;
  if (!Array.isArray(kvList)) return { score, biggestTile };
  for (let i = 0; i < kvList.length; i++) {
    const kv = kvList[i];
    if (kv.key === 'score') {
      try {
        const parsed = JSON.parse(kv.value);
        score = parsed && parsed.wxgame ? Number(parsed.wxgame.score) || 0 : Number(kv.value) || 0;
        if (parsed && parsed.biggestTile) {
          biggestTile = Number(parsed.biggestTile) || biggestTile;
        }
      } catch {
        score = Number(kv.value) || 0;
      }
    } else if (kv.key === 'biggestTile') {
      biggestTile = Math.max(biggestTile, Number(kv.value) || 0);
    }
  }
  return { score, biggestTile };
}

function drawLeaderboard(list, w, h) {
  sharedCanvas.width = w;
  sharedCanvas.height = h;
  ctx.clearRect(0, 0, w, h);

  // Header
  ctx.fillStyle = '#94A3B8';
  ctx.font = 'bold 11px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('排名', 8, 14);
  ctx.fillText('好友', 44, 14);
  ctx.textAlign = 'right';
  ctx.fillText('最大数字', w - 76, 14);
  ctx.fillText('分数', w - 8, 14);

  const rowH = Math.max(20, Math.floor((h - 60) / 10));
  const top10 = list.slice(0, 10);

  for (let i = 0; i < top10.length; i++) {
    const item = top10[i];
    const y = 26 + i * rowH;
    const isSelf = item.isSelf;

    ctx.fillStyle = isSelf ? 'rgba(56, 189, 248, 0.22)' : i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'transparent';
    ctx.fillRect(0, y, w, rowH - 2);

    const medal = item.rank === 1 ? '🥇' : item.rank === 2 ? '🥈' : item.rank === 3 ? '🥉' : String(item.rank);
    ctx.textAlign = 'left';
    ctx.fillStyle = item.rank <= 3 ? '#FBBF24' : '#CBD5E1';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(medal, 8, y + (rowH - 2) / 2);

    ctx.fillStyle = isSelf ? '#38BDF8' : '#F8FAFC';
    ctx.font = isSelf ? 'bold 12px sans-serif' : '11px sans-serif';
    const name = String(item.nickname || '好友').slice(0, 6);
    ctx.fillText(name, 44, y + (rowH - 2) / 2);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FCD34D';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(String(item.biggestTile || '—'), w - 76, y + (rowH - 2) / 2);

    ctx.fillStyle = isSelf ? '#38BDF8' : '#FFFFFF';
    ctx.fillText(Number(item.score || 0).toLocaleString(), w - 8, y + (rowH - 2) / 2);
  }

  // Pinned Self Rank bar
  const selfItem = list.find((r) => r.isSelf);
  const sy = h - 30;
  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.fillRect(0, sy, w, 28);
  ctx.fillStyle = '#FBBF24';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(
    selfItem ? `我的排名：第 ${selfItem.rank} 名` : `当前得分：${lastSelfScore.toLocaleString()}`,
    8,
    sy + 14
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(
    `${selfItem ? selfItem.biggestTile || '—' : lastSelfTile || '—'}  |  ${(selfItem ? selfItem.score : lastSelfScore).toLocaleString()}`,
    w - 8,
    sy + 14
  );
}

function loadAndRender(w, h) {
  wx.getFriendCloudStorage({
    keyList: ['score', 'biggestTile'],
    success: (res) => {
      const raw = (res && res.data) || [];
      const parsed = raw.map((u) => {
        const kv = parseScoreItem(u.KVDataList);
        return {
          nickname: u.nickname || '好友',
          avatarUrl: u.avatarUrl || '',
          score: kv.score,
          biggestTile: kv.biggestTile,
          isSelf: u.nickname === '我',
        };
      });

      // Ensure player's latest local score is represented even before cloud sync finishes
      const hasHigherOrEqualSelf = parsed.some((p) => p.score === lastSelfScore && p.biggestTile === lastSelfTile);
      if (!hasHigherOrEqualSelf && parsed.length === 0) {
        parsed.push({
          nickname: '我',
          avatarUrl: '',
          score: lastSelfScore,
          biggestTile: lastSelfTile,
          isSelf: true,
        });
      }

      parsed.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.biggestTile - a.biggestTile;
      });
      for (let i = 0; i < parsed.length; i++) {
        parsed[i].rank = i + 1;
      }
      drawLeaderboard(parsed, w, h);
    },
    fail: () => {
      drawLeaderboard(
        [{ rank: 1, nickname: '我', score: lastSelfScore, biggestTile: lastSelfTile, isSelf: true }],
        w,
        h
      );
    },
  });
}

wx.onMessage((msg) => {
  if (!msg || msg.type !== 'SHOW_LEADERBOARD') return;
  lastSelfScore = Number(msg.selfScore) || 0;
  lastSelfTile = Number(msg.selfTile) || 0;
  loadAndRender(Number(msg.width) || 280, Number(msg.height) || 260);
});
