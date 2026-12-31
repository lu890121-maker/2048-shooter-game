'use strict';

/**
 * 微信小游戏原生音效与背景音乐播放器
 * - 音效：44.1kHz 精确克隆的网页版波形/频率包络音效（连击升调 merge_1..merge_6）
 * - 音乐：舒缓轻音乐无缝循环（bgm_432hz.mp3）
 * - 合成时不触发屏幕/设备震动
 */
class WxAudioManager {
  constructor(enabled, musicEnabled) {
    this.enabled = enabled !== false;
    this.musicEnabled = musicEnabled !== false;
    this.paths = {
      shoot: 'audio/shoot.wav',
      merge_1: 'audio/merge_1.wav',
      merge_2: 'audio/merge_2.wav',
      merge_3: 'audio/merge_3.wav',
      merge_4: 'audio/merge_4.wav',
      merge_5: 'audio/merge_5.wav',
      merge_6: 'audio/merge_6.wav',
      swap: 'audio/swap.wav',
      invalid: 'audio/invalid.wav',
      milestone: 'audio/milestone.wav',
      gameover: 'audio/gameover.wav',
    };
    this.pool = {};
    this.bgm = null;
    if (typeof wx !== 'undefined' && wx.setInnerAudioOption) {
      try { wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true }); } catch (e) {}
    }
    this.initBgm();
    if (typeof setTimeout === 'function') {
      setTimeout(() => this.preloadAll(), 120);
    } else {
      this.preloadAll();
    }
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  isEnabled() {
    return this.enabled;
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = Boolean(enabled);
    if (this.musicEnabled) {
      this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  isMusicEnabled() {
    return this.musicEnabled;
  }

  initBgm() {
    if (typeof wx === 'undefined' || !wx.createInnerAudioContext) return;
    try {
      const ctx = wx.createInnerAudioContext();
      ctx.src = 'audio/bgm_432hz.mp3';
      ctx.loop = true;
      ctx.volume = 0.43;
      ctx.autoplay = false;
      ctx.obeyMuteSwitch = false;
      if (ctx.onError) ctx.onError(() => {});
      this.bgm = ctx;
      if (this.musicEnabled) {
        this.startMusic();
      }
    } catch (e) {
      // Ignore creation failures
    }
  }

  startMusic() {
    if (!this.musicEnabled) return;
    if (!this.bgm) this.initBgm();
    if (!this.bgm) return;
    try {
      this.bgm.play();
    } catch (e) {
      // Ignore autoplay restriction until first touch
    }
  }

  stopMusic() {
    if (!this.bgm) return;
    try {
      if (this.bgm.pause) this.bgm.pause();
      else if (this.bgm.stop) this.bgm.stop();
    } catch (e) {
      // Ignore
    }
  }

  preloadAll() {
    if (typeof wx === 'undefined' || !wx.createInnerAudioContext) return;
    const keys = Object.keys(this.paths);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      try {
        const ctx = wx.createInnerAudioContext();
        ctx.src = this.paths[k];
        ctx.volume = 1.0;
        ctx.autoplay = false;
        ctx.obeyMuteSwitch = false;
        if (ctx.onError) ctx.onError(() => {});
        this.pool[k] = ctx;
      } catch (e) {
        // Ignore creation failures
      }
    }
  }

  play(key) {
    if (!this.enabled) return;
    if (typeof wx === 'undefined' || !wx.createInnerAudioContext) return;
    const src = this.paths[key];
    if (!src) return;
    try {
      let ctx = this.pool[key];
      if (!ctx) {
        ctx = wx.createInnerAudioContext();
        ctx.src = src;
        ctx.obeyMuteSwitch = false;
        if (ctx.onError) ctx.onError(() => {});
        this.pool[key] = ctx;
      }
      if (ctx.stop) ctx.stop();
      if (ctx.seek) ctx.seek(0);
      ctx.play();
    } catch (e) {
      // Ignore playback errors
    }
  }

  playShoot() {
    this.play('shoot');
  }

  playMerge(chainIndex) {
    const idx = Math.max(1, Math.min(6, Math.floor(chainIndex || 1)));
    this.play(`merge_${idx}`);
  }

  playSwap() {
    this.play('swap');
  }

  playInvalid() {
    this.play('invalid');
  }

  playMilestone() {
    this.play('milestone');
  }

  playGameOver() {
    this.play('gameover');
  }
}

module.exports = { WxAudioManager };
