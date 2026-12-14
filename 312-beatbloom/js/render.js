/*
 * render.js — 312-beatbloom Canvas 绘制（浏览器端）
 * 世界用 Canvas 画（夜空·双轨·下落音符·判定线辉光·绽放花园·花瓣粒子）。
 * 坐标系统一为逻辑 960×600，由 ui.js 通过设置 ctx 变换适配缩放。
 */
(function (global) {
  'use strict';
  var W = 960, H = 600;
  var HIT_Y = H - 110;          // 判定线
  var LANE_LX = W / 2 - 100;    // 左轨中心
  var LANE_RX = W / 2 + 100;    // 右轨中心
  var LANE_W = 150;
  var TOP_Y = -50;
  var TAU = Math.PI * 2;

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var R = {
    W: W, H: H, HIT_Y: HIT_Y, LANE_LX: LANE_LX, LANE_RX: LANE_RX,
    bg: null, tree: null, parts: [], rings: [], budCursor: 0,

    init: function () {
      if (typeof BloomTree === 'undefined') { this.tree = null; }
      else { this.tree = new BloomTree(); this.tree.resize(W, H); }
      this._bake();
    },
    resetLevel: function () {
      if (this.tree) { this.tree = new BloomTree(); this.tree.resize(W, H); }
      this.parts.length = 0; this.rings.length = 0; this.budCursor = 0;
    },
    _bake: function () {
      var c = (typeof OffscreenCanvas !== 'undefined')
        ? new OffscreenCanvas(W, H) : document.createElement('canvas');
      c.width = W; c.height = H;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, '#0c1024');
      grd.addColorStop(0.55, '#121634');
      grd.addColorStop(1, '#1a2046');
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      // 星点
      var rng = mulberry32(7321);
      for (var i = 0; i < 90; i++) {
        var x = rng() * W, y = rng() * H * 0.8, r = rng() * 1.3 + 0.3;
        g.globalAlpha = 0.25 + rng() * 0.5;
        g.fillStyle = rng() < 0.2 ? '#ffe7c4' : '#cfd8ff';
        g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      }
      g.globalAlpha = 1;
      // 地平线暖辉（唯一暖点的底）
      var gl = g.createRadialGradient(W / 2, HIT_Y + 30, 10, W / 2, HIT_Y + 30, 360);
      gl.addColorStop(0, 'rgba(255,210,170,0.10)');
      gl.addColorStop(1, 'rgba(255,210,170,0)');
      g.fillStyle = gl; g.fillRect(0, 0, W, H);
      this.bg = c;
    },

    _onBloom: function (pop) {
      var x = pop.lane === 0 ? LANE_LX : LANE_RX;
      // 花园树开一朵
      if (this.tree) { this.tree.bloomIndex(this.budCursor % 11); this.budCursor++; }
      // 判定线扩散环
      this.rings.push({ x: x, y: HIT_Y, r: 18, life: 1, kind: pop.kind });
      // 花瓣粒子
      var n = pop.kind === 'perfect' ? 12 : 8;
      var col = pop.kind === 'perfect' ? [255, 214, 222] : [200, 222, 255];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * TAU + Math.random() * 0.4;
        var sp = 60 + Math.random() * 90;
        this.parts.push({
          x: x, y: HIT_Y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 1, col: col, sz: 2 + Math.random() * 2.5
        });
      }
    },

    draw: function (ctx, st, timeSec, dt) {
      ctx.clearRect(0, 0, W, H);
      if (this.bg) ctx.drawImage(this.bg, 0, 0, W, H);

      // 消费绽放事件
      while (st.bloomPops.length) this._onBloom(st.bloomPops.shift());

      // 背景花园树
      if (this.tree) {
        ctx.save(); ctx.globalAlpha = 0.5;
        this.tree.update(dt); this.tree.draw(ctx, timeSec, 0.35);
        ctx.restore();
      }

      // 双轨（半透明通道）
      this._lane(ctx, LANE_LX);
      this._lane(ctx, LANE_RX);

      // 判定线 + 暖点辉光
      var pulse = 0.5 + 0.5 * Math.sin(timeSec * 3);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,222,190,' + (0.45 + 0.25 * pulse) + ')';
      ctx.lineWidth = 3; ctx.shadowColor = 'rgba(255,200,150,0.8)'; ctx.shadowBlur = 18;
      ctx.beginPath(); ctx.moveTo(60, HIT_Y); ctx.lineTo(W - 60, HIT_Y); ctx.stroke();
      ctx.restore();
      this._target(ctx, LANE_LX, timeSec);
      this._target(ctx, LANE_RX, timeSec);

      // 下落音符
      for (var i = 0; i < st.notes.length; i++) {
        var n = st.notes[i];
        if (n.judged) continue;
        var prog = (st.time - (n.hitTime - st.travel)) / st.travel; // 0..1 at line
        var y = TOP_Y + (HIT_Y - TOP_Y) * prog;
        if (y < -30 || y > H + 30) continue;
        var x = n.lane === 0 ? LANE_LX : LANE_RX;
        this._note(ctx, x, y, n.lane);
      }

      // 扩散环
      for (var r = this.rings.length - 1; r >= 0; r--) {
        var rg = this.rings[r];
        rg.r += dt * 140; rg.life -= dt * 1.8;
        if (rg.life <= 0) { this.rings.splice(r, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, rg.life) * 0.6;
        ctx.strokeStyle = rg.kind === 'perfect' ? '#ffd6de' : '#cfe0ff';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r, 0, TAU); ctx.stroke();
        ctx.restore();
      }

      // 花瓣粒子
      for (var p = this.parts.length - 1; p >= 0; p--) {
        var q = this.parts[p];
        q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 120 * dt; q.life -= dt * 1.3;
        if (q.life <= 0) { this.parts.splice(p, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, q.life);
        ctx.fillStyle = 'rgb(' + q.col[0] + ',' + q.col[1] + ',' + q.col[2] + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, q.sz, 0, TAU); ctx.fill();
        ctx.restore();
      }
    },

    _lane: function (ctx, cx) {
      ctx.save();
      ctx.fillStyle = 'rgba(140,150,215,0.05)';
      this._round(ctx, cx - LANE_W / 2, 0, LANE_W, H, 18); ctx.fill();
      ctx.strokeStyle = 'rgba(160,170,235,0.16)'; ctx.lineWidth = 1.5;
      this._round(ctx, cx - LANE_W / 2, 0, LANE_W, H, 18); ctx.stroke();
      ctx.restore();
    },
    _target: function (ctx, x, t) {
      var pr = 26 + 3 * Math.sin(t * 3);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,222,190,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, HIT_Y, pr, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,222,190,0.10)';
      ctx.beginPath(); ctx.arc(x, HIT_Y, 14, 0, TAU); ctx.fill();
      ctx.restore();
    },
    _note: function (ctx, x, y, lane) {
      var w = 88, h = 30, rad = 15;
      var col = lane === 0 ? '186,196,255' : '150,205,255';
      ctx.save();
      ctx.shadowColor = 'rgba(' + col + ',0.9)'; ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(' + col + ',0.96)';
      this._round(ctx, x - w / 2, y - h / 2, w, h, rad); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      this._round(ctx, x - w / 2 + 6, y - h / 2 + 4, w - 12, 6, 3); ctx.fill();
      ctx.restore();
    },
    _round: function (ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
  };

  global.BBRender = R;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
