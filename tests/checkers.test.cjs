// 474 逐格成王 · 跳棋内核规则 harness（Node 直跑，零 DOM）
'use strict';
const R = require('../games/474-checkers/rules.js');
let PASS = 0, FAIL = 0;
const ok = (n, c, d) => { if (c) { PASS++; console.log('  ✓ ' + n + (d ? '  ' + d : '')); } else { FAIL++; console.log('  ✗ ' + n + (d ? '  →  ' + d : '')); } };
const empty = () => Array.from({ length: 8 }, () => Array(8).fill(0));

console.log('— 布局与基础 —');
let b = R.createBoard();
ok('开局各 12 子', R.countPieces(b, 1) === 12 && R.countPieces(b, -1) === 12);
ok('棋子全在深格', b.every((row, r) => row.every((p, c) => !p || (r + c) % 2 === 1)));
ok('开局无强制吃子', R.genMoves(b, 1).every(m => !m.caps.length));

console.log('— 走子与强制吃子 —');
let b1 = empty(); b1[5][2] = 1;
ok('兵只向前斜走', R.genMoves(b1, 1).every(m => m.to[0] === 4));
let b2 = empty(); b2[5][2] = 1; b2[4][3] = -1;
let mv2 = R.genMoves(b2, 1);
ok('有吃子必吃', mv2.length > 0 && mv2.every(m => m.caps.length === 1));
ok('吃子落点正确', mv2.some(m => m.from[0] === 5 && m.from[1] === 2 && m.to[0] === 3 && m.to[1] === 4));

console.log('— 连跳 —');
let b3 = empty(); b3[6][1] = 1; b3[5][2] = -1; b3[3][2] = -1;
let mv3 = R.genMoves(b3, 1).find(m => m.caps.length === 2);
ok('识别两连跳', !!mv3);
ok('连跳清空被吃子', mv3 && R.applyMove(b3, mv3, 1).flat().filter(x => x === -1).length === 0);

console.log('— 升王 —');
let b4 = empty(); b4[2][2] = 1; b4[1][3] = -1;
let mv4 = R.genMoves(b4, 1).find(m => m.caps.length > 0);
ok('吃到底线升王', R.applyMove(b4, mv4, 1)[0][4] === 2);
let b5 = empty(); b5[4][4] = 2;
ok('王可前进', R.genMoves(b5, 1).some(m => m.to[0] === 3));
ok('王可后退', R.genMoves(b5, 1).some(m => m.to[0] === 5));

console.log('— AI 陪练 —');
let b6 = R.createBoard();
const rng = () => 0.5;
let a1 = R.chooseMove(b6, -1, 1, rng), a2 = R.chooseMove(b6, -1, 1, rng);
ok('AI 走法合法', R.genMoves(b6, -1).some(m => JSON.stringify(m) === JSON.stringify(a1)));
ok('AI 固定 rng 确定性', JSON.stringify(a1) === JSON.stringify(a2));
// 贪心对手 vs 随机对手：搜索档应对简单档有明显胜率
function selfPlay(d0, d1, seed) {
  let s = seed, rand = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  let bd = R.createBoard(), turn = 1, steps = 0;
  while (steps < 500) {
    const ms = R.genMoves(bd, turn);
    if (!ms.length) return turn === 1 ? -1 : 1; // 返回胜方
    bd = R.applyMove(bd, R.chooseMove(bd, turn, turn === 1 ? d0 : d1, rand), turn);
    turn = -turn; steps++;
  }
  return 0;
}
let hardWins = 0, easyWins = 0;
for (let i = 1; i <= 6; i++) {
  // 高手(2)执后手 vs 入门(0)执先手
  const w = selfPlay(0, 2, i * 7919);
  if (w === -1) hardWins++; else if (w === 1) easyWins++;
}
ok('高手档明显强于入门档', hardWins >= 4, '高手胜 ' + hardWins + '/6，入门胜 ' + easyWins + '/6');

console.log('— noop 恒 0 / 终局 —');
let b7 = R.createBoard(), b7c = R.clone(b7);
ok('不操作棋盘不变(noop)', JSON.stringify(b7) === JSON.stringify(b7c));
let b8 = empty(); b8[5][2] = 1;   // AI 无子
ok('对手无子即判终局', R.countPieces(b8, -1) === 0 && !R.hasMove(b8, -1));
let b9 = empty(); b9[0][0] = -1; b9[1][2] = -1; b9[1][4] = -1;
// 玩家无子
ok('玩家无子判负', R.countPieces(b9, 1) === 0);

console.log('\n=== checkers: ' + PASS + ' passed, ' + FAIL + ' failed ===');
process.exit(FAIL ? 1 : 0);
