/**
 * 微信小游戏 -> H5 浏览器适配层
 * 将 wx.* API 映射到浏览器原生 API
 */

// 模拟 wx 全局对象
const wx = {
  // Canvas 创建
  createCanvas() {
    return document.createElement('canvas');
  },

  // 窗口信息
  getWindowInfo() {
    return {
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
      pixelRatio: window.devicePixelRatio || 1,
      safeArea: {
        top: 0,
        bottom: window.innerHeight,
        left: 0,
        right: window.innerWidth,
        width: window.innerWidth,
        height: window.innerHeight
      }
    };
  },

  getSystemInfoSync() {
    return this.getWindowInfo();
  },

  // 帧率控制（浏览器不需要）
  setPreferredFramesPerSecond() {},

  // 触摸事件 - 需要绑定到 canvas
  _touchStartHandlers: [],
  _touchMoveHandlers: [],
  _touchEndHandlers: [],

  onTouchStart(handler) {
    this._touchStartHandlers.push(handler);
  },

  onTouchMove(handler) {
    this._touchMoveHandlers.push(handler);
  },

  onTouchEnd(handler) {
    this._touchEndHandlers.push(handler);
  },

  // 音频
  createInnerAudioContext() {
    const audio = new Audio();
    audio.play = audio.play.bind(audio);
    audio.pause = audio.pause.bind(audio);
    audio.stop = () => {
      audio.pause();
      audio.currentTime = 0;
    };
    audio.seek = (pos) => {
      audio.currentTime = pos;
    };
    audio.onError = () => {}; // 忽略错误处理
    return audio;
  },

  setInnerAudioOption() {},

  // 开放数据域（H5不需要）
  getOpenDataContext() {
    return null;
  }
};

// 将 wx 设置为全局
window.wx = wx;

// 初始化事件绑定（等 canvas 创建后调用）
function initWxEvents(canvas) {
  // 触摸开始
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const event = {
      touches: [{
        clientX: touch.clientX,
        clientY: touch.clientY
      }]
    };
    for (const handler of wx._touchStartHandlers) {
      handler(event);
    }
  });

  // 触摸移动
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    const event = {
      touches: [{
        clientX: touch.clientX,
        clientY: touch.clientY
      }]
    };
    for (const handler of wx._touchMoveHandlers) {
      handler(event);
    }
  });

  // 触摸结束
  canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    for (const handler of wx._touchEndHandlers) {
      handler({});
    }
  });

  // 鼠标事件（PC端支持）
  let isMouseDown = false;
  canvas.addEventListener('mousedown', (e) => {
    isMouseDown = true;
    const event = {
      touches: [{
        clientX: e.clientX,
        clientY: e.clientY
      }]
    };
    for (const handler of wx._touchStartHandlers) {
      handler(event);
    }
  });

  canvas.addEventListener('mousemove', (e) => {
    if (!isMouseDown) return;
    const event = {
      touches: [{
        clientX: e.clientX,
        clientY: e.clientY
      }]
    };
    for (const handler of wx._touchMoveHandlers) {
      handler(event);
    }
  });

  canvas.addEventListener('mouseup', () => {
    isMouseDown = false;
    for (const handler of wx._touchEndHandlers) {
      handler({});
    }
  });

  canvas.addEventListener('mouseleave', () => {
    if (isMouseDown) {
      isMouseDown = false;
      for (const handler of wx._touchEndHandlers) {
        handler({});
      }
    }
  });
}

// 导出初始化函数
window.initWxEvents = initWxEvents;
