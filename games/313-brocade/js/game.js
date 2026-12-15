/* 312 《织锦 · 一经一纬》—— 纯逻辑层（零 DOM / 零 Canvas，可 Node require 跑冒烟）
 *
 * 核心机制：提花织机 + 隐藏穿综 + 精确覆盖推理
 *   - 每根经线被穿进某一片综（shaft[c]），玩家看不见这个映射
 *   - 抬起一片综 = 它名下所有经线一起抬起；抬起处显经色，未抬起处显纬色
 *   - 只有「单独抬起某片」时才能把它的经线记进综谱（侦测 = 探明）
 *   - 每行要：① 抬起集合正确 ② 纬色正确，才算织对
 *   - 打纬有回位时间常数；抢投 = 松纬（密度低），等回位 = 匀密
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SC312 = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var W = 900, H = 620;

  // 调色板：0 = 经色（靛蓝），1.. = 纬色
  var PAL = ['#2E4A62', '#C4553B', '#D9A441', '#EFE7D6', '#33302C'];
  var WARP = 0;

  var T_BEAT = 0.42;      // 打纬回位时间常数（秒）
  var REFUND_OK = 0.35;   // 织对一行回收的线（充电宝）
  var REFUND_UN = 0.60;   // 拆线回收（试菜）
  var PT_ROW = 120;       // 每行织对
  var PT_WIN = 300;
  var PT_DENS = 200;      // 匀密（等打纬回位）
  var PT_SAVE = 220;      // 省线
  var PT_EFF = 260;       // 省提综（少瞎试）
  var VAR_CAP = PT_DENS + PT_SAVE + PT_EFF;

  var LEVELS = [
    { name: '平纹', cols: 12, rows: 6,  K: 2, weftN: 2, slack: 2.00, pat: 'plain',    seq: [1, 2] },
    { name: '水波', cols: 14, rows: 8,  K: 3, weftN: 2, slack: 1.80, pat: 'wave',     seq: [1, 1, 2, 2] },
    { name: '回纹', cols: 14, rows: 9,  K: 4, weftN: 3, slack: 1.62, pat: 'meander',  seq: [1, 2, 3, 2] },
    { name: '方胜', cols: 16, rows: 10, K: 4, weftN: 3, slack: 1.50, pat: 'diamond',  seq: [1, 1, 2, 3, 3] },
    { name: '缠枝', cols: 16, rows: 12, K: 5, weftN: 3, slack: 1.42, pat: 'vine',     seq: [1, 2, 2, 3] },
    { name: '龟背', cols: 18, rows: 13, K: 5, weftN: 4, slack: 1.34, pat: 'tortoise', seq: [1, 2, 3, 4, 2] },
    { name: '团花', cols: 18, rows: 15, K: 6, weftN: 4, slack: 1.26, pat: 'rosette',  seq: [1, 1, 2, 3, 4, 4] },
    { name: '锦地', cols: 20, rows: 16, K: 6, weftN: 4, slack: 1.18, pat: 'brocade',  seq: [1, 2, 1, 3, 4, 2] }
  ];

  var POEM = [
    '第一梭下去，线还认生。',
    '水知道该往哪儿走，你只要别拦它。',
    '回纹要转角，转角要等。',
    '两个菱形叠在一起，就有了方胜。',
    '藤不急着开花，它先把手伸过去。',
    '龟背的六边形，是一格一格数出来的。',
    '花从心里开起，也是从心里开完。',
    '一匹锦到头，回头看全是经纬。'
  ];

  // —— 随机数 ——
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // —— 纹样：返回理想 0/1 矩阵（1 = 该处经线抬起）——
  function pattern(pat, rows, cols, rnd) {
    var V = [], r, c;
    var cx = (cols - 1) / 2, cy = (rows - 1) / 2;
    var ph = Math.floor(rnd() * 1000);
    for (r = 0; r < rows; r++) {
      V.push([]);
      for (c = 0; c < cols; c++) {
        var v = 0, d, a, b;
        switch (pat) {
          case 'plain':
            v = ((r + c + ph) % 2 === 0) ? 1 : 0;
            break;
          case 'wave':
            a = c + Math.round(2.2 * Math.sin((r + ph) * 0.62));
            v = (((a % 4) + 4) % 4 < 2) ? 1 : 0;
            break;
          case 'meander':
            a = ((r + ph) % 4 + 4) % 4; b = ((c + ph) % 4 + 4) % 4;
            v = (a === 0 || a === 3) ? (b < 3 ? 1 : 0) : ((b === 0 || b === 3) ? 1 : 0);
            break;
          case 'diamond':
            d = Math.abs(c - cx) * 0.78 + Math.abs(r - cy) * 1.05;
            v = (Math.floor(d / 2.1 + ph) % 2 === 0) ? 1 : 0;
            break;
          case 'vine':
            a = Math.floor(c * 0.92 + r * 0.86 + ph);
            v = (((a % 5) + 5) % 5 < 2) ? 1 : 0;
            break;
          case 'tortoise':
            a = (((c + r * 2 + ph) % 6) + 6) % 6;
            b = (((c - r * 2 + ph) % 6) + 6) % 6;
            v = (a < 2 || b < 2) ? 1 : 0;
            break;
          case 'rosette':
            d = Math.sqrt(Math.pow((c - cx) * 1.0, 2) + Math.pow((r - cy) * 1.55, 2));
            v = (d < Math.min(cols, rows) * 0.62 && Math.floor(d / 1.9 + ph) % 2 === 0) ? 1 : 0;
            break;
          default: // brocade
            a = ((c + ph) % 3 + 3) % 3;
            b = (((r + c + ph) % 4) + 4) % 4;
            v = (a === 0 ? 1 : 0) ^ (b < 2 ? 1 : 0);
            break;
        }
        V[r].push(v);
      }
    }
    return V;
  }

  // —— 把列按「列向量」聚成 K 簇（不足则拆分最大簇），使目标每行都可被整片综精确织出 ——
  function clusterCols(V, rows, cols, K, rnd) {
    var c, r, i, j;
    var vecs = [];
    for (c = 0; c < cols; c++) {
      var v = new Uint8Array(rows);
      for (r = 0; r < rows; r++) v[r] = V[r][c];
      vecs.push(v);
    }
    // 注意：内部循环一律用独立变量名（ii/rr），绝不能复用外层的 i/j/r —— 否则会把外层索引写坏形成死循环
    function repOf(members) {
      var rep = new Uint8Array(rows);
      for (var rr = 0; rr < rows; rr++) {
        var s = 0;
        for (var ii = 0; ii < members.length; ii++) s += vecs[members[ii]][rr];
        rep[rr] = (s * 2 >= members.length) ? 1 : 0;
      }
      return rep;
    }
    function cost(members, rep) {
      var s = 0;
      for (var ii = 0; ii < members.length; ii++) {
        for (var rr = 0; rr < rows; rr++) if (vecs[members[ii]][rr] !== rep[rr]) s++;
      }
      return s;
    }
    var clusters = [];
    for (c = 0; c < cols; c++) clusters.push([c]);

    // 合并到 K 簇
    var guard = 0;
    while (clusters.length > K && guard++ < 4000) {
      var bestI = -1, bestJ = -1, bestD = Infinity;
      for (i = 0; i < clusters.length; i++) {
        for (j = i + 1; j < clusters.length; j++) {
          var m = clusters[i].concat(clusters[j]);
          var d = cost(m, repOf(m)) - cost(clusters[i], repOf(clusters[i])) - cost(clusters[j], repOf(clusters[j]));
          if (bestI < 0 || d < bestD - 1e-9 || (Math.abs(d - bestD) < 1e-9 && rnd() < 0.1)) { bestD = d; bestI = i; bestJ = j; }
        }
      }
      if (bestI < 0) break;
      clusters[bestI] = clusters[bestI].concat(clusters[bestJ]);
      clusters.splice(bestJ, 1);
    }
    // 不足 K 簇则拆分最大的簇（保证每片综都非空）
    while (clusters.length < K) {
      var bi = 0;
      for (i = 1; i < clusters.length; i++) if (clusters[i].length > clusters[bi].length) bi = i;
      var src = clusters[bi];
      if (src.length < 2) break;
      var half = Math.floor(src.length / 2);
      var a1 = src.slice(0, half), a2 = src.slice(half);
      clusters.splice(bi, 1, a1, a2);
    }

    // 簇号随机置换（玩家看不出编号规律）
    var order = [], k;
    for (k = 0; k < clusters.length; k++) order.push(k);
    for (k = order.length - 1; k > 0; k--) {
      var t = Math.floor(rnd() * (k + 1)); var tmp = order[k]; order[k] = order[t]; order[t] = tmp;
    }
    var shaft = new Int16Array(cols);
    var K2 = clusters.length;
    for (k = 0; k < K2; k++) {
      var members = clusters[order[k]];
      for (i = 0; i < members.length; i++) shaft[members[i]] = k;
    }
    // 目标矩阵 = 簇代表
    var reps = [];
    for (k = 0; k < K2; k++) reps.push(repOf(clusters[order[k]]));
    var target = new Uint8Array(rows * cols);
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) target[r * cols + c] = reps[shaft[c]][r];
    }
    return { shaft: shaft, target: target, K: K2 };
  }

  function buildLevel(lv, seed) {
    var L = LEVELS[lv];
    var rnd = mulberry32(0x9E3779B9 ^ (lv * 7919) ^ (seed * 104729));
    var V = pattern(L.pat, L.rows, L.cols, rnd);
    var cl = clusterCols(V, L.rows, L.cols, L.K, rnd);
    var K = cl.K, rows = L.rows, cols = L.cols;

    // 纬色序列：按 seq 循环，从随机相位起
    var weft = new Int16Array(rows);
    var off = Math.floor(rnd() * L.seq.length);
    for (var r = 0; r < rows; r++) weft[r] = L.seq[(r + off) % L.seq.length];

    var need = new Float32Array(5);
    for (r = 0; r < rows; r++) need[weft[r]] += 1;
    var q0 = new Float32Array(5);
    for (var k = 1; k <= L.weftN; k++) q0[k] = Math.ceil(need[k] * L.slack) + 1;

    // 每行的正解抬起集合 + 理论最少提综次数（探明 2K + 行间切换）
    var sols = [], par = 2 * K + 2, prev = new Uint8Array(K), k2;
    for (r = 0; r < rows; r++) {
      var S = new Uint8Array(K);
      for (var c2 = 0; c2 < cols; c2++) if (cl.target[r * cols + c2] === 1) S[cl.shaft[c2]] = 1;
      for (k2 = 0; k2 < K; k2++) if (S[k2] !== prev[k2]) par++;
      prev = S;
      sols.push(S);
    }

    return {
      lv: lv, seed: seed, cols: cols, rows: rows, K: K, weftN: L.weftN,
      name: L.name, poem: POEM[lv],
      shaft: cl.shaft, target: cl.target, weft: weft, sols: sols, par: par,
      q0: q0, need: need, slack: L.slack
    };
  }

  function newState(lv, seed) {
    var L = buildLevel(lv, seed);
    var st = {
      lv: lv, seed: seed, par: L.par,
      cols: L.cols, rows: L.rows, K: L.K, weftN: L.weftN,
      name: L.name, poem: L.poem,
      shaft: L.shaft, target: L.target, weft: L.weft,
      q0: L.q0, quota: Float32Array.from(L.q0),
      known: new Int16Array(L.cols).fill(-1),   // 综谱：列 c 已知属于哪片综（-1 未知）
      up: new Uint8Array(L.K),                   // 当前抬起
      upAnim: new Float32Array(L.K),             // 渲染用弹簧
      woven: [],                                 // {cells, ok, dens, weft}
      weftSel: 1,
      beat: 1,                                   // 打纬回位进度 0..1
      shuttle: -1,                               // 梭子动画进度（-1 静止）
      flash: 0,
      toggles: 0, shots: 0, time: 0,
      score: 0, finalScore: 0, win: false, over: false,
      stars: 0, events: [], meta: L
    };
    return st;
  }

  function push(st, e) { if (st.events.length < 64) st.events.push(e); }

  function okRows(st) {
    var n = 0;
    for (var i = 0; i < st.woven.length; i++) if (st.woven[i].ok) n++;
    return n;
  }

  function remainQ(st) {
    var s = 0;
    for (var k = 1; k <= st.weftN; k++) s += st.quota[k];
    return s;
  }
  function totalQ(st) {
    var s = 0;
    for (var k = 1; k <= st.weftN; k++) s += st.q0[k];
    return s;
  }

  function scoreOf(st) {
    var ok = 0, dens = 0, i;
    for (i = 0; i < st.woven.length; i++) if (st.woven[i].ok) { ok++; dens += st.woven[i].dens; }
    var s = ok * PT_ROW;
    if (st.win) {
      s += PT_WIN;
      s += Math.round(PT_DENS * (ok > 0 ? dens / ok : 0));
      var tq = totalQ(st);
      s += Math.round(PT_SAVE * (tq > 0 ? remainQ(st) / tq : 0));
      var par = st.par || 1;
      s += Math.round(PT_EFF * Math.max(0, Math.min(1, par / Math.max(1, st.toggles))));
    }
    return s;
  }

  function starThresholds(st) {
    var floor = st.rows * PT_ROW + PT_WIN;
    return [Math.round(floor + VAR_CAP * 0.08), Math.round(floor + VAR_CAP * 0.30), Math.round(floor + VAR_CAP * 0.48)];
  }

  // —— 动作：提综 / 放综 ——
  function toggle(st, j) {
    if (st.over) return false;
    if (j < 0 || j >= st.K) return false;
    st.up[j] = st.up[j] ? 0 : 1;
    st.toggles++;
    // 侦测：只有「单独抬起这一片」时，才能把它的经线记进综谱
    var solo = -1, cnt = 0, k;
    for (k = 0; k < st.K; k++) if (st.up[k]) { cnt++; solo = k; }
    if (cnt === 1) {
      for (var c = 0; c < st.cols; c++) if (st.shaft[c] === solo) st.known[c] = solo;
      push(st, { t: 'learn', j: solo });
    }
    push(st, { t: 'toggle', j: j, on: st.up[j] });
    return true;
  }

  function setWeft(st, k) {
    if (st.over) return false;
    if (k < 1 || k > st.weftN) return false;
    if (st.weftSel === k) return false;
    st.weftSel = k;
    push(st, { t: 'weft', k: k });
    return true;
  }

  function checkEnd(st) {
    if (st.woven.length < st.rows) return;
    var all = true;
    for (var i = 0; i < st.woven.length; i++) if (!st.woven[i].ok) all = false;
    if (all) {
      st.win = true;
      st.score = scoreOf(st);          // 先置 win → 算分
      st.finalScore = st.score;
      var th = starThresholds(st);
      st.stars = st.score >= th[2] ? 3 : (st.score >= th[1] ? 2 : (st.score >= th[0] ? 1 : 1));
      st.over = true;                  // 再冻结
      push(st, { t: 'win' });
      return;
    }
    // 线尽：再也投不出一梭
    var any = false;
    for (var k = 1; k <= st.weftN; k++) if (st.quota[k] >= 1) any = true;
    if (!any) { st.over = true; push(st, { t: 'over' }); }
  }

  function shoot(st) {
    if (st.over) return false;
    if (st.woven.length >= st.rows) return false;
    if (st.quota[st.weftSel] < 1) { push(st, { t: 'noline' }); return false; }
    var r = st.woven.length, c;
    var cells = new Uint8Array(st.cols);
    var ok = true;
    // target 存的是「该格经线是否抬起」(1=显经色 / 0=显纬色)，纬色匹配另行比较 weft[r]
    for (c = 0; c < st.cols; c++) {
      var lifted = st.up[st.shaft[c]] ? 1 : 0;
      cells[c] = lifted ? WARP : st.weftSel;
      var up1 = st.target[r * st.cols + c];
      if (up1) { if (!lifted) ok = false; }
      else { if (lifted) ok = false; else if (st.weft[r] !== st.weftSel) ok = false; }
    }
    var dens = Math.max(0.12, Math.min(1, st.beat));
    st.woven.push({ cells: cells, ok: ok, dens: dens, weft: st.weftSel });
    st.quota[st.weftSel] -= 1;
    st.shots++;
    if (ok) {
      st.quota[st.weftSel] = Math.min(st.q0[st.weftSel], st.quota[st.weftSel] + REFUND_OK);
    }
    st.beat = 0;
    st.shuttle = 0;
    st.flash = 1;
    push(st, { t: 'shoot', ok: ok, row: r, dens: dens });
    st.score = scoreOf(st);
    checkEnd(st);
    return true;
  }

  function unweave(st) {
    if (st.over) return false;
    if (st.woven.length === 0) return false;
    var w = st.woven.pop();
    st.quota[w.weft] = Math.min(st.q0[w.weft], st.quota[w.weft] + REFUND_UN);
    push(st, { t: 'unweave', row: st.woven.length });
    st.score = scoreOf(st);
    return true;
  }

  function update(st, dt) {
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    if (!isFinite(dt)) dt = 0;
    st.time += dt;
    if (st.beat < 1) st.beat = Math.min(1, st.beat + dt / T_BEAT);
    if (st.shuttle >= 0) { st.shuttle += dt / 0.30; if (st.shuttle > 1) st.shuttle = -1; }
    if (st.flash > 0) st.flash = Math.max(0, st.flash - dt * 3.2);
    for (var k = 0; k < st.K; k++) {
      var target = st.up[k] ? 1 : 0;
      st.upAnim[k] += (target - st.upAnim[k]) * Math.min(1, dt * 14);
    }
    st.score = st.over ? st.finalScore : scoreOf(st);
  }

  // —— 抬起集合求解（给定已知映射；AI 与「对照参考解」共用）——
  function solveRow(st, r) {
    var need = {};
    var okKnown = true, c;
    for (c = 0; c < st.cols; c++) {
      if (st.target[r * st.cols + c] === 1) {          // 1 = 该格经线抬起
        if (st.known[c] < 0) { okKnown = false; break; }
        need[st.known[c]] = 1;
      }
    }
    if (!okKnown) return null;
    var S = [];
    for (var k = 0; k < st.K; k++) if (need[k]) S.push(k);
    return S;
  }

  // ————————————————— AI 对照 —————————————————
  function aiFrame(st, mode, mem, rnd) {
    // 返回 true 表示本帧已发出一个动作
    if (st.over) return false;
    var k, c;
    if (mem === undefined) mem = {};
    if (!mem.probed) mem.probed = false;

    // 生手习惯：每织完一梭就把综全放掉（保险但费手）
    if (mem.dropAll) {
      for (k = 0; k < st.K; k++) if (st.up[k]) { toggle(st, k); return true; }
      mem.dropAll = false;
      return true;
    }

    // ① 探明阶段：依次单独抬起每一片综
    if (!mem.probed) {
      var cnt = 0, solo = -1;
      for (k = 0; k < st.K; k++) if (st.up[k]) { cnt++; solo = k; }
      if (mem.pi === undefined) mem.pi = 0;
      if (mem.pi < st.K) {
        if (cnt === 1 && solo === mem.pi) {
          mem.pi++;
          if (mem.pi < st.K) { toggle(st, mem.pi - 1); toggle(st, mem.pi); }
          return true;
        }
        // 清成只剩 mem.pi
        if (cnt === 0) { toggle(st, mem.pi); return true; }
        for (k = 0; k < st.K; k++) if (st.up[k] && k !== mem.pi) { toggle(st, k); return true; }
        if (!st.up[mem.pi]) { toggle(st, mem.pi); return true; }
        return true;
      }
      // 探明完毕：全部放下
      if (cnt > 0) { for (k = 0; k < st.K; k++) if (st.up[k]) { toggle(st, k); return true; } }
      mem.probed = true;
      mem.row = 0;
      return true;
    }

    if (st.woven.length >= st.rows) {
      // 织满了但没赢：把错行拆掉重织
      var bad = -1;
      for (var i = st.woven.length - 1; i >= 0; i--) if (!st.woven[i].ok) { bad = i; break; }
      if (bad < 0) return false;
      if (mode === 'strong' || mode === 'mid') {
        // 拆到错行为止（只拆最后一行，逐层退）
        if (st.woven.length - 1 >= bad) { unweave(st); return true; }
      }
      return false;
    }

    var r = st.woven.length;
    // 纬色
    var want = st.weft[r];
    if (st.weftSel !== want) {
      if (mode === 'naive' && rnd && rnd() < 0.22) { /* 不换色，将错就错 */ }
      else { setWeft(st, want); return true; }
    }
    if (st.quota[want] < 1) {
      // 该色线不够：拆掉上面的错行腾线，否则放弃
      var bad2 = -1;
      for (var i2 = st.woven.length - 1; i2 >= 0; i2--) if (!st.woven[i2].ok) { bad2 = i2; break; }
      if (bad2 >= 0 && st.woven.length - 1 >= bad2) { unweave(st); return true; }
      return false;
    }

    var S = solveRow(st, r);
    if (!S) return false;
    // naive：会看漏一片（多抬 / 少抬），并且织错了不回头拆
    if (mode === 'naive' && rnd && rnd() < 0.25) {
      var kk = Math.floor(rnd() * st.K), at = S.indexOf(kk);
      if (at >= 0) S.splice(at, 1); else S.push(kk);
    }
    var inS = function (k) { return S.indexOf(k) >= 0; };
    // strong：增量切换（只动该动的）；mid / naive：先关掉不要的再抬起要的
    if (mode === 'strong') {
      for (k = 0; k < st.K; k++) if (st.up[k] !== (inS(k) ? 1 : 0)) { toggle(st, k); return true; }
    } else {
      var anyOff = false, anyOn = false;
      for (k = 0; k < st.K; k++) { if (!inS(k) && st.up[k]) anyOff = true; if (inS(k) && !st.up[k]) anyOn = true; }
      if (anyOff) { for (k = 0; k < st.K; k++) if (!inS(k) && st.up[k]) { toggle(st, k); return true; } }
      if (anyOn) { for (k = 0; k < st.K; k++) if (inS(k) && !st.up[k]) { toggle(st, k); return true; } }
    }
    // 状态就位 → 看打纬回位：抢投 = 松纬
    var gate = mode === 'strong' ? 0.995 : (mode === 'mid' ? 0.62 : 0.05);
    if (st.beat >= gate) {
      shoot(st);
      if (mode !== 'strong') mem.dropAll = true;
      return true;
    }
    return false;
  }

  function runAI(lv, seed, mode, maxFrames) {
    var st = newState(lv, seed);
    var mem = {};
    var rnd = mulberry32(seed * 977 + 13);
    var n = maxFrames || 4000;
    var actGap = mode === 'strong' ? 0 : 0;
    for (var f = 0; f < n && !st.over; f++) {
      var guard = 0;
      while (guard++ < 4 && aiFrame(st, mode, mem, rnd)) { if (actGap) break; }
      update(st, 1 / 60);
    }
    return { score: st.score, win: st.win, rows: okRows(st), toggles: st.toggles, shots: st.shots, frames: n, st: st };
  }

  var G = {
    W: W, H: H, PAL: PAL, WARP: WARP, LEVELS: LEVELS, POEM: POEM,
    T_BEAT: T_BEAT, PT_ROW: PT_ROW, PT_WIN: PT_WIN, PT_DENS: PT_DENS, PT_SAVE: PT_SAVE, VAR_CAP: VAR_CAP,
    REFUND_OK: REFUND_OK, REFUND_UN: REFUND_UN,
    mulberry32: mulberry32, pattern: pattern, clusterCols: clusterCols,
    buildLevel: buildLevel, newState: newState,
    toggle: toggle, setWeft: setWeft, shoot: shoot, unweave: unweave,
    update: update, scoreOf: scoreOf, starThresholds: starThresholds,
    okRows: okRows, remainQ: remainQ, totalQ: totalQ, solveRow: solveRow,
    aiFrame: aiFrame, runAI: runAI
  };
  return G;
});
