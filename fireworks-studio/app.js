/* ============================================================================
 * app.js — 烟花工坊 · 配方师 交互层
 * 工作台（弹壳+星体配方）→ 实时预览 → 试射场（选场景点放）→ 配方画廊（预设/自定义/导入导出）
 * 依赖：engine.js (FW) / data.js (PALETTES/MATERIALS/PRESETS/…)
 * ==========================================================================*/
(function () {
  'use strict';
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function $(id) { return document.getElementById(id); }
  function rand(a, b) { return a + Math.random() * (b - a); }

  var COLORS = Object.keys(PALETTES);
  var STORE_KEY = 'fw_my_recipes';

  var state = {
    mode: 'work',
    scene: 'night',
    alt: 0.22,
    sound: false,
    layerIdx: 0,
    recipe: null
  };

  // 发射队列状态
  var queue = {
    items: [],       // [{recipe, name, col}] 按顺序排列
    playing: false,
    paused: false,
    idx: 0,
    interval: 1300,  // 连发间隔 ms
    timer: null,
    shuffle: false   // true=随机模式（从池里随机取，无视队列顺序）
  };

  var fw = null, canvas = null, ctx = null;
  var previewTimer = null, lastPreview = 0, autoTimer = null;

  /* ---------- 配方工具 ---------- */
  function rgbToName(c) {
    if (!c) return null;
    var s = JSON.stringify(c);
    for (var k in PALETTES) if (JSON.stringify(PALETTES[k]) === s) return k;
    return null;
  }
  function defaultLayer() {
    return { color: '金', color2: null, spread: 'radial', trail: 50, glitter: 15, droop: 8, persist: 50, power: 55, shift: false };
  }
  function loadRecipe(src) {
    return {
      size: src.size, delay: src.delay || 0, lift: src.lift || 1, noBurst: !!src.noBurst,
      layers: src.layers.map(function (l) {
        return {
          color: rgbToName(l.col) || '金',
          color2: l.col2 ? rgbToName(l.col2) : null,
          spread: l.spread, trail: l.trail, glitter: l.glitter,
          droop: l.droop, persist: l.persist, power: l.power, shift: !!l.shift
        };
      })
    };
  }
  function buildLayer(l) {
    return {
      col: PALETTES[l.color] || PALETTES['金'],
      col2: l.color2 ? PALETTES[l.color2] : null,
      spread: l.spread, trail: l.trail, glitter: l.glitter,
      droop: l.droop, persist: l.persist, power: l.power, shift: !!l.shift
    };
  }
  function buildRecipe() {
    return {
      size: state.recipe.size, delay: state.recipe.delay,
      lift: state.recipe.lift || 1, noBurst: !!state.recipe.noBurst,
      layers: state.recipe.layers.map(buildLayer)
    };
  }
  function launchAt(xFrac, altFrac) { fw.launch(buildRecipe(), xFrac, altFrac); }

  function clampLayers(n) {
    var L = state.recipe.layers;
    while (L.length < n) L.push(defaultLayer());
    if (L.length > n) L.length = n;
    if (state.layerIdx > n - 1) state.layerIdx = n - 1;
  }

  /* ---------- 工作台渲染 ---------- */
  function renderShell() {
    var box = $('wbShell');
    var sizes = ['2', '3', '4', '6'];
    var html = '';
    html += '<label class="slider">弹壳尺寸 <span>' + SIZE_NAMES[state.recipe.size] + '</span></label><div class="row" data-k="size">';
    sizes.forEach(function (s) { html += '<button class="chip' + (state.recipe.size === s ? ' on' : '') + '" data-size="' + s + '">' + SIZE_NAMES[s].split('·')[1] + '</button>'; });
    html += '</div>';
    html += '<label class="slider">层数 <span>' + state.recipe.layers.length + ' 层</span></label><div class="row" data-k="ln">';
    [1, 2, 3].forEach(function (n) { html += '<button class="chip' + (state.recipe.layers.length === n ? ' on' : '') + '" data-ln="' + n + '">' + n + '层</button>'; });
    html += '</div>';
    html += '<label class="slider">升空高度 <span id="altV">' + Math.round(state.alt * 100) + '%</span></label>';
    html += '<input type="range" id="altS" min="12" max="55" value="' + Math.round(state.alt * 100) + '">';
    html += '<label class="slider">层间延时 <span id="delayV">' + state.recipe.delay.toFixed(2) + 's</span></label>';
    html += '<input type="range" id="delayS" min="0" max="60" value="' + Math.round(state.recipe.delay * 100) + '">';
    box.innerHTML = html;

    box.querySelector('[data-k=size]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-size]'); if (!b) return;
      state.recipe.size = b.getAttribute('data-size'); syncShell();
      renderShell(); schedulePreview(); fillFor(0);
    });
    box.querySelector('[data-k=ln]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ln]'); if (!b) return;
      clampLayers(parseInt(b.getAttribute('data-ln'), 10));
      renderShell(); renderLayers(); schedulePreview();
    });
    $('altS').addEventListener('input', function () {
      state.alt = parseInt(this.value, 10) / 100; $('altV').textContent = this.value + '%'; schedulePreview();
    });
    $('delayS').addEventListener('input', function () {
      state.recipe.delay = parseInt(this.value, 10) / 100; $('delayV').textContent = state.recipe.delay.toFixed(2) + 's'; schedulePreview();
    });
  }

  function renderLayers() {
    var box = $('wbLayers');
    var n = state.recipe.layers.length;
    var tabs = '<div class="layertabs">';
    for (var i = 0; i < n; i++) tabs += '<button class="chip' + (i === state.layerIdx ? ' on' : '') + '" data-tab="' + i + '">第' + (i + 1) + '层</button>';
    tabs += '</div>';

    var l = state.recipe.layers[state.layerIdx];
    var sw = '<div class="row" data-k="color">';
    COLORS.forEach(function (c) {
      var rgb = PALETTES[c];
      sw += '<button class="swatch' + (l.color === c ? ' on' : '') + '" data-color="' + c + '" title="' + c + '" style="background:rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')"></button>';
    });
    sw += '</div>';
    sw += '<div class="row" data-k="color2" style="margin-top:6px">';
    sw += '<button class="chip' + (l.color2 == null ? ' on' : '') + '" data-color2="__none">单色</button>';
    COLORS.forEach(function (c) {
      var rgb = PALETTES[c];
      sw += '<button class="swatch' + (l.color2 === c ? ' on' : '') + '" data-color2="' + c + '" title="' + c + '" style="background:rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')"></button>';
    });
    sw += '</div>';

    var sp = '<label class="slider">形态</label><div class="row" data-k="spread">';
    SPREAD_LIST.forEach(function (s) { sp += '<button class="chip' + (l.spread === s ? ' on' : '') + '" data-spread="' + s + '">' + SPREAD_NAMES[s] + '</button>'; });
    sp += '</div>';

    function slider(key, label) {
      return '<label class="slider">' + label + ' <span id="' + key + 'V">' + l[key] + '</span></label>' +
        '<input type="range" data-sl="' + key + '" min="0" max="100" value="' + l[key] + '">';
    }
    var sl = slider('trail', '拖尾长度') + slider('glitter', '闪烁') + slider('droop', '下垂（柳）') + slider('persist', '持久') + slider('power', '力度（半径）');

    var shiftBtn = '<label class="slider">变色（燃烧中渐变）</label><div class="row"><button class="chip' + (l.shift ? ' on' : '') + '" data-shift="1">开启变色</button></div>';

    box.innerHTML = tabs + sw + sp + sl + shiftBtn;

    box.querySelector('[data-k=color]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-color]'); if (!b) return;
      l.color = b.getAttribute('data-color'); syncShell(); renderLayers(); schedulePreview(); fillFor(2);
    });
    box.querySelector('[data-k=color2]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-color2]'); if (!b) return;
      var v = b.getAttribute('data-color2'); l.color2 = (v === '__none') ? null : v; renderLayers(); schedulePreview();
    });
    box.querySelector('[data-k=spread]').addEventListener('click', function (e) {
      var b = e.target.closest('[data-spread]'); if (!b) return;
      l.spread = b.getAttribute('data-spread'); renderLayers(); schedulePreview(); fillFor(1);
    });
    box.querySelectorAll('input[data-sl]').forEach(function (inp) {
      inp.addEventListener('input', function () {
        var k = this.getAttribute('data-sl'); l[k] = parseInt(this.value, 10); $(k + 'V').textContent = this.value; schedulePreview();
        var m = { trail: 1, glitter: 3, droop: 3, persist: 4, power: 0 };
        if (m[k] != null) fillFor(m[k]);
      });
    });
    box.querySelector('[data-shift]').addEventListener('click', function () {
      l.shift = !l.shift; renderLayers(); schedulePreview(); fillFor(2);
    });
    box.querySelectorAll('[data-tab]').forEach(function (t) {
      t.addEventListener('click', function () { state.layerIdx = parseInt(t.getAttribute('data-tab'), 10); renderLayers(); });
    });
  }

  function renderMatLib() {
    var box = $('matLib');
    var cats = Object.keys(MATERIALS);
    var html = '';
    cats.forEach(function (cat, ci) {
      html += '<div class="matcat"><div class="cat">' + cat + '</div>';
      MATERIALS[cat].forEach(function (m) {
        html += '<div class="matcard" data-cat="' + ci + '" title="点一下，看它流进弹壳"><b>' + m.name + '</b><span class="chem">' + m.chem + '</span>' +
          '<span class="eff">' + m.eff + '</span><span class="map">' + m.map + '</span></div>';
      });
      html += '</div>';
    });
    box.innerHTML = html;
    box.querySelectorAll('.matcard').forEach(function (c) {
      c.addEventListener('click', function () {
        var idx = parseInt(c.getAttribute('data-cat'), 10);
        var l = state.recipe.layers[state.layerIdx] || state.recipe.layers[0];
        fw.addFill(PALETTES[l.color] || PALETTES['金'], idx);
        c.classList.add('pour'); setTimeout(function () { c.classList.remove('pour'); }, 420);
      });
    });
  }

  /* ---------- 配方画廊 ---------- */
  function summary(r) {
    var cols = r.layers.map(function (l) { return l.color + (l.spread === 'willow' ? '垂柳' : l.spread === 'ring' ? '环' : ''); }).join('/');
    return SIZE_NAMES[r.size] + ' · ' + r.layers.length + '层 · ' + cols;
  }
  function renderGallery() {
    var pbox = $('presets'); pbox.innerHTML = '';
    PRESETS.forEach(function (p) {
      var d = document.createElement('div'); d.className = 'recipe';
      d.innerHTML = '<div class="nm">' + p.name + '<small>' + p.desc + '</small></div><button>装填</button>';
      d.querySelector('button').onclick = function () { state.recipe = loadRecipe(p.recipe); state.layerIdx = 0; renderShell(); renderLayers(); syncShell(); updateArmed(); schedulePreview(); cascadeFill(); };
      pbox.appendChild(d);
    });

    var list = loadMine();
    var mbox = $('mine'); mbox.innerHTML = '';
    if (!list.length) { mbox.innerHTML = '<div style="font-size:12px;color:#6f7790;padding:4px 2px">还没有保存的配方。调好一朵，起个名字存下来吧。</div>'; return; }
    list.forEach(function (it, idx) {
      var d = document.createElement('div'); d.className = 'recipe';
      d.innerHTML = '<div class="nm">' + escapeHtml(it.name) + '<small>' + summary(it.recipe) + '</small></div>' +
        '<button class="ld">装填</button><button class="del">删</button>';
      d.querySelector('.ld').onclick = function () { state.recipe = loadRecipe(it.recipe); state.layerIdx = 0; renderShell(); renderLayers(); syncShell(); updateArmed(); schedulePreview(); cascadeFill(); };
      d.querySelector('.del').onclick = function () { var a = loadMine(); a.splice(idx, 1); saveMine(a); renderGallery(); };
      mbox.appendChild(d);
    });
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function loadMine() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '[]'); } catch (e) { return []; } }
  function saveMine(a) { localStorage.setItem(STORE_KEY, JSON.stringify(a.slice(-16))); }

  /* ---------- 预览 / 试射场 ---------- */
  function schedulePreview() {
    if (state.mode !== 'work') return;
    clearTimeout(previewTimer);
    previewTimer = setTimeout(function () { launchAt(0.5, state.alt); }, 320);
  }
  function updateArmed() {
    var r = state.recipe;
    $('armedName').textContent = '已装填：' + summary(r);
  }

  function setMode(m) {
    state.mode = m;
    document.querySelectorAll('#modeSeg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === m); });
    $('main').classList.toggle('range', m === 'range');
    $('floatbar').style.display = (m === 'range') ? 'flex' : 'none';
    $('hint').textContent = (m === 'range') ? '点夜空任意处，放一发' : '随手调一调，烟花会自己从工桌上升起来给你看';
    // 切模式时清空所有粒子/弹体（避免工作台预览残留飘到试射场）
    fw.clear();
    if (m === 'range') { fw.setWorkshop(false); updateArmed(); }
    else { fw.setWorkshop(true); syncShell(); }
    if (fw.resize) fw.resize();
    lastPreview = 0;
  }

  // 把当前配方第一层颜色 / 弹壳尺寸同步给工坊引擎
  function syncShell() {
    var l0 = state.recipe.layers[0];
    fw.setShell(PALETTES[l0.color] || PALETTES['金'], state.recipe.size);
  }
  // 往弹壳加一种材料：bucketIdx = 材料类别(0氧化1燃料2发色3特效4粘合)
  function fillFor(bucketIdx) {
    var l = state.recipe.layers[state.layerIdx] || state.recipe.layers[0];
    fw.addFill(PALETTES[l.color] || PALETTES['金'], bucketIdx);
  }
  // 装填配方时，几种材料依次流进弹壳
  function cascadeFill() {
    [0, 1, 2, 3, 4].forEach(function (b, i) { setTimeout(function () { fillFor(b); }, i * 90); });
  }

  function buildSceneSeg() {
    var seg = $('sceneSeg'); seg.innerHTML = '';
    SCENES.forEach(function (s, i) {
      var b = document.createElement('button'); b.textContent = s.name;
      b.className = (i === 0) ? 'on' : '';
      b.onclick = function () {
        state.scene = s.id; fw.setScene(s.id);
        seg.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
      seg.appendChild(b);
    });
  }

  /* ---------- 导入 / 导出 ---------- */
  function openIO() {
    $('modalTitle').textContent = '导入 / 导出配方';
    var ta = '<textarea id="ioText" placeholder="导出：下方会自动填入当前配方编码；导入：把别人的编码粘进来，点「导入」即可。"></textarea>';
    $('modalBody').innerHTML = ta;
    $('ioText').value = JSON.stringify({ name: '我的烟花', recipe: buildRecipe() }, null, 2);
    $('modalActs').innerHTML = '<button id="mCancel">关闭</button><button id="mImport">导入这段</button>';
    $('mCancel').onclick = closeModal;
    $('mImport').onclick = function () {
      try {
        var o = JSON.parse($('ioText').value);
        if (!o.recipe || !o.recipe.layers) throw 0;
        // 还原成可编辑结构
        var rec = { size: o.recipe.size || '3', delay: o.recipe.delay || 0, lift: o.recipe.lift || 1, noBurst: !!o.recipe.noBurst, layers: [] };
        o.recipe.layers.forEach(function (l) {
          rec.layers.push({ color: rgbToName(l.col) || '金', color2: l.col2 ? rgbToName(l.col2) : null, spread: l.spread || 'radial', trail: l.trail || 50, glitter: l.glitter || 15, droop: l.droop || 8, persist: l.persist || 50, power: l.power || 55, shift: !!l.shift });
        });
        state.recipe = rec; state.layerIdx = 0; renderShell(); renderLayers(); updateArmed(); schedulePreview();
        closeModal();
      } catch (e) { alert('这段编码读不出来，确认是完整的配方 JSON 吗？'); }
    };
    $('modal').classList.add('show');
  }
  function closeModal() { $('modal').classList.remove('show'); }

  function openHelp() {
    $('modalTitle').textContent = '关于烟花工坊';
    $('modalBody').innerHTML = '<div style="font-size:13px;line-height:1.7;color:#c2c8d8">' +
      '你不必只是看烟花——你可以，亲手造一朵。<br><br>' +
      '现实里一支烟花，是<b>氧化剂</b>让火药烧起来、<b>发色剂</b>（锶红/钡绿/铜蓝/钠黄…）决定颜色、' +
      '<b>燃料</b>与<b>特效粉</b>决定拖尾与闪烁、<b>粘合剂</b>决定烧多久；星体被装进<b>弹壳</b>，' +
      '升空药把它送到天上，引信延时让内外层错开绽放。<br><br>' +
      '这里把这些简化成好上手的旋钮：选弹壳尺寸、定层数、给每一层挑颜色与形态，再拨拖尾/闪烁/下垂/持久/力度。' +
      '右边实时预览，满意了去「试射场」在不同夜空里放出来，给配方起个名字存好，也能导出编码分享给朋友。<br><br>' +
      '没有失败，只有你亲手点亮的那一下。</div>';
    $('modalActs').innerHTML = '<button id="mOk">好</button>';
    $('mOk').onclick = closeModal;
    $('modal').classList.add('show');
  }

  /* ---------- 发射队列系统 ---------- */
  function getPoolRecipes() {
    // 合并预设 + 自定义配方作为"池"
    var list = [];
    PRESETS.forEach(function (p) {
      list.push({ name: p.name, desc: p.desc, recipe: loadRecipe(p.recipe), isPreset: true });
    });
    loadMine().forEach(function (it) {
      list.push({ name: it.name, recipe: loadRecipe(it.recipe), isPreset: false });
    });
    return list;
  }

  function qColor(rec) {
    var c = rec.recipe.layers[0].color || '金';
    return PALETTES[c] || PALETTES['金'];
  }

  function openQueue() {
    $('queuePanel').classList.add('show');
    renderQueuePool();
    renderQueueList();
  }
  function closeQueue() { $('queuePanel').classList.remove('show'); }

  function renderQueuePool() {
    var box = $('qPool'); box.innerHTML = '';
    var list = getPoolRecipes();
    list.forEach(function (it, i) {
      var d = document.createElement('div'); d.className = 'qitem';
      var col = qColor(it);
      d.innerHTML = '<span class="qdot" style="background:rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')"></span>' +
        '<span class="qname">' + escapeHtml(it.name) + '</span><small>' + summary(it.recipe) + '</small>' +
        '<button class="qadd" data-qi="' + i + '">＋</button>';
      d.querySelector('.qadd').onclick = function () {
        queue.items.push({ recipe: it.recipe, name: it.name, col: col });
        renderQueueList();
      };
      box.appendChild(d);
    });
    // 随机填入按钮
    var rb = document.createElement('button'); rb.className = 'chip qrandpool'; rb.textContent = '🎲 随机选 5 发入队';
    rb.onclick = function () {
      var pool = getPoolRecipes();
      for (var k = 0; k < 5; k++) {
        var it = pool[Math.floor(Math.random() * pool.length)];
        queue.items.push({ recipe: it.recipe, name: it.name, col: qColor(it) });
      }
      renderQueueList();
    };
    box.appendChild(rb);
  }

  function renderQueueList() {
    var box = $('qList'); box.innerHTML = '';
    $('qCount').textContent = queue.items.length + ' 发';
    if (!queue.items.length) { box.innerHTML = '<div class="qempty">队列空空。从左边选配方点「＋」加进来，或点「随机选」。</div>'; return; }
    queue.items.forEach(function (it, i) {
      var d = document.createElement('div'); d.className = 'qitem qqueued';
      d.innerHTML = '<span class="num">' + (i + 1) + '</span>' +
        '<span class="qdot" style="background:rgb(' + it.col[0] + ',' + it.col[1] + ',' + it.col[2] + ')"></span>' +
        '<span class="qname">' + escapeHtml(it.name) + '</span>' +
        '<div class="qctrls"><button class="qmv" data-i="' + i + '" data-d="-1" title="上移">▲</button>' +
        '<button class="qmv" data-i="' + i + '" data-d="1" title="下移">▼</button>' +
        '<button class="qrm" data-i="' + i + '" title="移除">✕</button></div>';
      d.querySelector('.qmv[data-d="-1"]').onclick = function () { if (i > 0) { var t = queue.items[i]; queue.items[i] = queue.items[i - 1]; queue.items[i - 1] = t; renderQueueList(); } };
      d.querySelector('.qmv[data-d="1"]').onclick = function () { if (i < queue.items.length - 1) { var t = queue.items[i]; queue.items[i] = queue.items[i + 1]; queue.items[i + 1] = t; renderQueueList(); } };
      d.querySelector('.qrm').onclick = function () { queue.items.splice(i, 1); if (queue.idx >= queue.items.length) queue.idx = 0; renderQueueList(); };
      box.appendChild(d);
    });
  }

  function queueLaunchOne() {
    if (document.hidden) return; // 后台不发射，避免弹体堆积、回来一次性引爆
    if (queue.shuffle) {
      // 随机模式：从池里随机取一个配方
      var pool = getPoolRecipes();
      if (!pool.length) return;
      var it = pool[Math.floor(Math.random() * pool.length)];
      var rec = buildLayerRecipe(it.recipe);
      fw.launch(rec, rand(0.15, 0.85), rand(0.10, 0.38));
    } else {
      if (!queue.items.length) { stopQueue(); return; }
      var item = queue.items[queue.idx];
      var rec = buildLayerRecipe(item.recipe);
      fw.launch(rec, rand(0.15, 0.85), rand(0.10, 0.38));
      queue.idx++;
      if (queue.idx >= queue.items.length) {
        if (!$('qLoop').checked) { stopQueue(); return; }
        queue.idx = 0;
      }
    }
    // 高亮当前项
    var els = $('qList').querySelectorAll('.qqueued');
    els.forEach(function (e, i) { e.classList.toggle('qactive', !queue.shuffle && i === queue.idx - 1); });
  }

  function buildLayerRecipe(src) {
    // 把 app 层面的 editable recipe 转成 engine 需要的带 col/col2 数组的格式
    return {
      size: src.size, delay: src.delay || 0, lift: src.lift || 1, noBurst: !!src.noBurst,
      layers: src.layers.map(function (l) {
        return {
          col: PALETTES[l.color] || PALETTES['金'],
          col2: l.color2 ? PALETTES[l.color2] : null,
          spread: l.spread, trail: l.trail, glitter: l.glitter,
          droop: l.droop, persist: l.persist, power: l.power, shift: !!l.shift
        };
      })
    };
  }

  function playQueue() {
    if (queue.playing && !queue.paused) return;
    if (!queue.playing) { queue.idx = 0; queue.playing = true; queue.paused = false; }
    queue.paused = false;
    queue.timer = setInterval(queueLaunchOne, queue.interval);
    queueLaunchOne(); // 第一发立即放
    updateQControls();
  }
  function pauseQueue() {
    queue.paused = true;
    clearInterval(queue.timer); queue.timer = null;
    updateQControls();
  }
  function stopQueue() {
    queue.playing = false; queue.paused = false; queue.idx = 0;
    clearInterval(queue.timer); queue.timer = null;
    updateQControls();
    var els = $('qList').querySelectorAll('.qactive');
    els.forEach(function (e) { e.classList.remove('qactive'); });
  }
  function toggleShuffle() {
    queue.shuffle = !queue.shuffle;
    updateQControls();
  }
  function updateQControls() {
    var pb = $('qPlay'), ps = $('qPause'), st = $('qStop'), sh = $('qShuffle');
    if (pb) pb.textContent = (queue.playing && !queue.paused) ? '⏸ 暂停' : '▶ 播放';
    if (ps) ps.disabled = !queue.playing;
    if (st) st.disabled = !queue.playing;
    if (sh) sh.classList.toggle('on', queue.shuffle);
    $('qStatus').textContent = queue.playing
      ? (queue.paused ? '已暂停' : (queue.shuffle ? '随机连放中…' : '播放中 · 第' + Math.max(1, queue.idx) + '/' + queue.items.length))
      : (queue.items.length ? '就绪 · 共' + queue.items.length + '发' : '队列空');
  }

  /* ---------- 主循环 ---------- */
  var last = 0;
  function loop(ts) {
    var dt = last ? (ts - last) / 1000 : 1 / 60; last = ts;
    fw.update(dt);
    fw.draw();
    if (state.mode === 'work' && (ts - lastPreview > 4200)) { launchAt(0.5, state.alt); lastPreview = ts; }
    requestAnimationFrame(loop);
  }

  /* ---------- 初始化 ---------- */
  function init() {
    canvas = $('cv'); ctx = canvas.getContext('2d');
    fw = new FW(canvas);
    fw.muted = true;
    state.recipe = loadRecipe(PRESETS[0].recipe);
    renderShell(); renderLayers(); renderMatLib(); renderGallery(); buildSceneSeg();
    setMode('work');

    window.addEventListener('resize', function () { fw.resize(); });
    // 切到后台：浏览器会暂停 rAF。这里确保回来时时间基线重置（dt 由 1/60 重新计），
    // 配合下方发射器的 document.hidden 守卫，避免弹体在后台堆积、回来同帧引爆卡死浏览器。
    document.addEventListener('visibilitychange', function () { if (!document.hidden) last = 0; });

    // 模式切换
    document.querySelectorAll('#modeSeg button').forEach(function (b) {
      b.onclick = function () { setMode(b.getAttribute('data-mode')); };
    });
    // 声音
    $('soundBtn').onclick = function () {
      state.sound = !state.sound; fw.muted = !state.sound;
      this.textContent = state.sound ? '🔊' : '🔇';
      if (state.sound) { var ac = fw._audioCtx(); if (ac && ac.state === 'suspended') ac.resume(); fw.loadAudioSamples('sfx'); }
    };
    $('helpBtn').onclick = openHelp;
    $('ioBtn').onclick = openIO;
    // 保存
    $('saveBtn').onclick = function () {
      var name = $('saveName').value.trim() || ('我的烟花 ' + (loadMine().length + 1));
      var a = loadMine(); a.push({ name: name, recipe: JSON.parse(JSON.stringify(state.recipe)) });
      saveMine(a); $('saveName').value = ''; renderGallery();
    };
    // 试射场交互
    canvas.addEventListener('pointerdown', function (e) {
      if (state.mode !== 'range') return;
      var rect = canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width;
      var y = (e.clientY - rect.top) / rect.height;
      launchAt(x, clamp(y, 0.08, 0.48));
    });
    $('quickBtn').onclick = function () {
      if (autoTimer) { clearInterval(autoTimer); autoTimer = null; this.textContent = '连放'; return; }
      this.textContent = '停';
      autoTimer = setInterval(function () { if (document.hidden) return; launchAt(Math.random() * 0.8 + 0.1, Math.random() * 0.28 + 0.08); }, 620);
    };
    $('randBtn').onclick = function () {
      var p = PRESETS[Math.floor(Math.random() * PRESETS.length)];
      state.recipe = loadRecipe(p.recipe); state.layerIdx = 0; renderShell(); renderLayers(); syncShell(); updateArmed(); cascadeFill();
    };
    // 队列面板
    $('queueBtn').onclick = openQueue;
    $('qCloseBtn').onclick = closeQueue;
    $('qPlay').onclick = function () { if (queue.playing && !queue.paused) pauseQueue(); else playQueue(); };
    $('qPause').onclick = pauseQueue;
    $('qStop').onclick = stopQueue;
    $('qShuffle').onclick = toggleShuffle;
    $('qClear').onclick = function () { stopQueue(); queue.items = []; queue.idx = 0; renderQueueList(); updateQControls(); };
    $('qIntS').addEventListener('input', function () {
      queue.interval = parseInt(this.value, 10);
      $('qIntV').textContent = this.value + 'ms';
      // 如果正在播放，重启定时器以应用新间隔
      if (queue.playing && !queue.paused) { clearInterval(queue.timer); queue.timer = setInterval(queueLaunchOne, queue.interval); }
    });

    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 暴露给无头测试
  window.__FW = {
    get state() { return state; },
    get fw() { return fw; },
    get queue() { return queue; },
    launch: launchAt,
    buildRecipe: buildRecipe,
    loadPreset: function (i) { state.recipe = loadRecipe(PRESETS[i].recipe); renderShell(); renderLayers(); },
    setMode: setMode
  };
})();
