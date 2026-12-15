// GitHub Pages 404 页「旧游戏直达链接 → games/」重定向断言。
// 不启动浏览器：把 404.html 里的内联脚本放进 vm，用假 location 跑真断言。
//
//   node tests/404-redirect.test.cjs
//
// 背景：目录归位（73b26df）后，旧地址 …/434-windmill/ 全部 404。
// #/game/<file> 分享链接不受影响，这里只覆盖直接指向文件夹的旧链接。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, '404.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
let pass = 0, fail = 0;
function ok(name, cond) { if (cond) { pass++; } else { fail++; console.log('  ✗ ' + name); } }

ok('404.html 存在且有内联脚本', !!m);
ok('有回首页链接', html.includes('href="/wildcode-daily-games/"'));

function run(pathname, search, hash) {
  const box = { textContent: '' };
  const calls = [];
  const ctx = {
    location: { pathname, search: search || '', hash: hash || '', replace(u) { calls.push(u); } },
    document: { getElementById() { return box; } },
  };
  vm.runInNewContext(m[1], ctx);
  return { target: calls[0] || null, msg: box.textContent };
}

const base = '/wildcode-daily-games/';
const cases = [
  ['/wildcode-daily-games/434-windmill/', '', '', base + 'games/434-windmill/'],
  ['/wildcode-daily-games/434-windmill/index.html', '', '', base + 'games/434-windmill/index.html'],
  ['/wildcode-daily-games/434-windmill', '', '', base + 'games/434-windmill/'],
  ['/wildcode-daily-games/card-slap/', '', '', base + 'games/card-slap/'],
  ['/wildcode-daily-games/002.02-flowerlantern/', '', '', base + 'games/002.02-flowerlantern/'],
  ['/wildcode-daily-games/434-windmill/', '', '', base + 'games/434-windmill/'],
];
for (const [p, s, h, want] of cases) {
  const r = run(p, s, h);
  ok('跳转 ' + p + ' → ' + want, r.target === want);
  ok('跳转前给提示 ' + p, r.msg.includes('games/'));
}

const keep = run('/wildcode-daily-games/434-windmill/', '?lang=en', '#/game/434-windmill/index.html');
ok('保留 query 与 hash', keep.target === base + 'games/434-windmill/?lang=en#/game/434-windmill/index.html');

const noHop = [
  '/wildcode-daily-games/games/434-windmill/',
  '/wildcode-daily-games/docs/DEVELOPMENT.md',
  '/wildcode-daily-games/whatever/',
  '/',
  '/wildcode-daily-games/',
];
for (const p of noHop) {
  const r = run(p, '', '');
  ok('不误跳 ' + p, r.target === null);
  ok('不误改提示 ' + p, r.msg === '');
}
// 二次 404（跳到 games/ 后仍找不到）不能再跳一次，避免来回弹
ok('games/ 下的 404 不会二次跳转', run(base + 'games/434-windmill/', '', '').target === null);

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
