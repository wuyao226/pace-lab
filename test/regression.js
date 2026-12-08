// 配速实验室 v2.0.1 回归套件
// 运行：node test/regression.js
// 原则：通过源码导出的真实函数测试行为，不在测试里重新实现公式。
const fs = require('fs'), os = require('os'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
const src = blocks[blocks.length - 1][1];
const tmp = path.join(os.tmpdir(), 'pacelab-reg.cjs');
fs.writeFileSync(tmp, src);
const t = require(tmp);
let fails = 0, total = 0;
const ok = (name, cond) => { total++; console.log((cond ? 'PASS' : 'FAIL') + '  ' + name); if (!cond) fails++; };

/* ══ A. 分段取整（累计取整法） ══ */
{
  const r0 = t.allocSplits(14400, 42.195, 0);            // 全马 4:00:00 匀速
  const halfRow = r0.segs.find(s => Math.abs(s.to - 21.0975) < 1e-6);
  ok('A1 全马4h匀速：半程点累计 = 2:00:00 整', halfRow.cum === 7200);
  ok('A2 Σ分段 = T / 终点累计 = T', r0.segs.reduce((s, g) => s + g.ti, 0) === 14400 && r0.segs[r0.segs.length - 1].cum === 14400);
  ok('A3 统计卡与表格一致（halfCum）', t.halfCum(r0, 42.195) === 7200);
  const r1 = t.allocSplits(14401, 42.195, 0);            // 奇数秒
  const h1 = t.halfCum(r1, 42.195);
  ok('A4 奇数总秒两半最多差 1s', Math.abs((14401 - h1) - h1) <= 1 && r1.segs[r1.segs.length - 1].cum === 14401);
  const r2 = t.allocSplits(14400, 42.195, -3.5);
  ok('A5 策略下分段时间自洽（Σti=cum）',
    r2.segs.every((g, i) => g.cum === r2.segs.slice(0, i + 1).reduce((s, x) => s + x.ti, 0)));
  ok('A6 区间配速仍为未取整浮点', r2.segs.every(g => Math.abs(g.pace - g.t / g.len) < 1e-12));
}

/* ══ B. 区间位置与快照一致性 ══ */
{
  const zres = t.zoneResolverFrom({ ok:true, E:{ slow:420, fast:360 }, M:{ v:300 } });
  ok('B1 pos=0 → 420（慢端，不再被误判缺省）', zres('E', 0).sec === 420);
  ok('B2 pos=0.5 → 390', zres('E', 0.5).sec === 390);
  ok('B3 pos=1 → 360', zres('E', 1).sec === 360);
  ok('B4 缺省 pos → 390', zres('E').sec === 390);
  ok('B5 单点区间（M）不受 pos 影响', zres('M', 0).sec === 300 && zres('M', 1).sec === 300);

  // 同一训练课引用 E 区三个位置；快照保存完整边界 → 载入后各自配速不变
  const w = t.defaultWorkout();
  w.phases[0].pace = { type:'zone', zone:'E', pos:0 };     // 热身 慢端 420
  w.phases[2].pace = { type:'zone', zone:'E', pos:1 };     // 放松 快端 360
  w.phases[1].rpace.pos = 0.5; w.phases[1].cpace.pos = 0;  // I 中值 / E 慢端
  const snap = { vdot:50, zones:{ E:{ slow:420, fast:360 }, I:{ slow:250, fast:230 } } };
  const before = t.computeWorkout(w, t.zoneResolverFrom({ ok:true, E:snap.zones.E, I:snap.zones.I }));
  const saved = t.sanitizeWorkout(Object.assign({}, w, { snapshot:snap }));
  ok('B6 快照（完整边界）经消毒后保留', JSON.stringify(saved.snapshot.zones) === JSON.stringify(snap.zones));
  const after = t.computeWorkout(saved, t.snapshotResolver(saved.snapshot));
  ok('B7 保存→载入后各段配速一致',
    before.rows.every((r, i) => Math.abs((r.paceSec || 0) - (after.rows[i].paceSec || 0)) < 1e-9));
  ok('B8 保存→载入后总用时一致', before.totals.totalTime === after.totals.totalTime);
  // 热身 2km@420=840 + 6×400m@240 + 5×200m@420=420 + 放松 1km@360=360
  ok('B9 三位置各自生效（总用时=2400）', after.totals.totalTime === 840 + 6 * 96 + 5 * 84 + 360);
  // 旧版单点快照迁移：保留历史值，不用当前 VDOT 重算
  const legacy = t.sanitizeWorkout(Object.assign({}, w, { snapshot:{ vdot:40, paces:{ E:433.3, I:251.9 } } }));
  const legRes = t.snapshotResolver(legacy.snapshot);
  ok('B10 旧版单点快照原样保留', Math.abs(legRes('E', 0).sec - 433.3) < 0.05 && Math.abs(legRes('E', 1).sec - 433.3) < 0.05);
}

/* ══ C. 纯休息 / 未解析 / 数据清洗语义 ══ */
{
  // 6×400m + 组间纯休息2分钟 + 末组不恢复
  const w = t.defaultWorkout();
  const m = w.phases[1];
  m.cmode = 'time'; m.cval = 2; m.cpace = null; m.cLast = false;
  const saved = t.sanitizeWorkout(w);
  ok('C1 纯休息 cpace=null 消毒后保留', saved.phases[1].cpace === null && saved.phases[1].cmode === 'time');
  const c = t.computeWorkout(saved, t.zoneResolverFrom({ ok:true, E:{ slow:420, fast:420 }, I:{ slow:240, fast:240 } }));
  const rests = c.rows.filter(r => r.kind === 'rest');
  ok('C2 休息段 5 个', rests.length === 5);
  ok('C3 恢复时间合计 10 分钟', c.totals.recTime === 600);
  ok('C4 恢复跑动距离 0', c.totals.recDist === 0);
  ok('C5 阶段类型/长度/配速状态不变', saved.phases[1].reps === 6 && saved.phases[1].rval === 0.4 && saved.phases[1].cLast === false);
  // 区间引用暂无法解析 ≠ 纯休息
  const w2 = t.defaultWorkout();
  w2.phases[1].cmode = 'time'; w2.phases[1].cval = 2;      // cpace 为 zone 引用
  const c2 = t.computeWorkout(w2, null);                   // 无解析器
  ok('C6 未解析区间不冒充休息（无 rest 行）', c2.rows.filter(r => r.kind === 'rest').length === 0);
  ok('C7 未解析恢复段计入未知（5 段距离未知）', c2.totals.unknownDist === 5 && c2.rows.some(r => r.paceLabel === '区间未解析'));
  ok('C8 损坏配速对象消毒为 null（不填默认值）',
    t.sanitizeWorkout({ name:'x', phases:[{ kind:'main', reps:3, rmode:'dist', rval:1, rpace:{ type:'zone', zone:'X' } }] }).phases[0].rpace === null);
  // 距离段无配速：距离已知时间未知
  const w3 = t.defaultWorkout();
  w3.phases[0].pace = null;
  const c3 = t.computeWorkout(w3, null);
  ok('C9 距离段无配速 → 距离已知/时间未知', c3.rows[0].dist === 2 && c3.rows[0].time === null && c3.totals.unknownTime >= 1);
}

/* ══ D. 主训练块：新增/多块/无块/空课 ══ */
{
  const w = t.defaultWorkout();
  const zres = z => ({ E:420, I:240 }[z] ? { sec:{ E:420, I:240 }[z] } : null);
  const c0 = t.computeWorkout(w, zres);
  ok('D1 默认示例 6.4km', Math.abs(c0.totals.runDist - 6.4) < 1e-9);
  const w1 = t.defaultWorkout(); w1.phases[1].cLast = true;
  ok('D2 末组保留恢复 6.6km', Math.abs(t.computeWorkout(w1, zres).totals.runDist - 6.6) < 1e-9);
  const w2 = t.defaultWorkout();
  w2.phases.splice(2, 0, JSON.parse(JSON.stringify(w2.phases[1])));   // 复制主训练块
  const c2 = t.computeWorkout(w2, zres);
  ok('D3 双主训练块跑量累加 4.8km', Math.abs(c2.totals.mainRunDist - 4.8) < 1e-9);
  ok('D4 双块主训练用时累加', c2.totals.mainRunTime === 2 * 6 * 96);
  const w3 = t.defaultWorkout(); w3.phases = [w3.phases[0]];
  ok('D5 无主训练 → 主训练量 —', t.computeWorkout(w3, zres).totals.mainRunDist === null);
  const c6 = t.computeWorkout({ name:'空', phases:[] }, zres);
  ok('D6 空训练课无 NaN', [c6.totals.runDist, c6.totals.totalTime, c6.totals.recDist].every(v => isFinite(v)));
  ok('D7 非法长度不产生 NaN/负数', (() => {
    const bad = { name:'x', phases:[{ kind:'warmup', mode:'dist', val:-5, pace:null }] };
    const cb = t.computeWorkout(bad, zres);
    return isFinite(cb.totals.runDist) && cb.rows[0].dist === null;
  })());
  ok('D8 保存校验：负长度被定位', t.workoutDefects({ phases:[{ kind:'warmup', mode:'dist', val:-5 }] }).length === 1);
  ok('D9 保存校验：正常课无问题', t.workoutDefects(t.defaultWorkout()).length === 0);
}

/* ══ E. 总量语义（已知/预计/未知） ══ */
{
  const zres = z => ({ E:420, I:240 }[z] ? { sec:{ E:420, I:240 }[z] } : null);
  const full = t.woTotalsText(t.computeWorkout(t.defaultWorkout(), zres).totals);
  ok('E1 完整已知 → 总跑动距离/预计总时长', full.distLabel === '总跑动距离' && full.timeLabel === '预计总时长' && full.full);
  const w = t.defaultWorkout(); w.phases[0].pace = null;
  const part = t.woTotalsText(t.computeWorkout(w, zres).totals);
  ok('E2 含未知 → 已知用时合计 + 注记（距离段缺配速→用时未知）',
    part.timeLabel === '已知用时合计' && part.note.includes('1 段用时未知') && !part.full);
  const w2 = t.defaultWorkout(); w2.phases[1].rmode = 'time'; w2.phases[1].rval = 5;
  const est = t.woTotalsText(t.computeWorkout(w2, zres).totals);
  ok('E3 时间制跑量标预计', est.mainVal.includes('预计'));
}

/* ══ F. 导入校验（版本/数量/损坏） ══ */
{
  ok('F1 ver=2 通过', t.validateImportPayload({ app:'pacelab', ver:2, plans:[] }).ok);
  ok('F2 ver=999 整体拒绝', !t.validateImportPayload({ app:'pacelab', ver:999, plans:[] }).ok);
  ok('F3 非 pacelab 拒绝', !t.validateImportPayload({ app:'other', ver:2, plans:[] }).ok);
  ok('F4 缺 plans 拒绝', !t.validateImportPayload({ app:'pacelab', ver:2 }).ok);
  ok('F5 >200 条整体拒绝', !t.validateImportPayload({ app:'pacelab', ver:2, plans:new Array(201).fill({}) }).ok);
  ok('F6 裸数组（剪贴板）通过', t.validateImportPayload([]).ok);
  ok('F7 null 输入拒绝', !t.validateImportPayload(null).ok);
}

/* ══ G. 方案消毒 / 保存-载入一致性 ══ */
{
  const plan = t.sanitizePlan({ type:'workout', name:'测试课', data:t.defaultWorkout() });
  const again = t.sanitizePlan(JSON.parse(JSON.stringify(plan)));
  ok('G1 workout 方案消毒幂等（导出→导入语义一致）', JSON.stringify(plan.data) === JSON.stringify(again.data));
  const race = t.sanitizePlan({ type:'race', data:{ race:'full', gH:3, gM:59, gS:59, strat:-3.5 } });
  ok('G2 race 字段完整往返', race.data.race === 'full' && race.data.strat === -3.5 && race.data.gS === 59);
  ok('G3 名称长度约束', t.sanitizePlan({ type:'race', name:'x'.repeat(99), data:{} }).name.length === 40);
}

/* ══ H. 旧回归保持（舍入/状态消毒/T模型/VDOT） ══ */
{
  ok('H1 splitPace 299.97→5′0.0″', t.splitPace(3000 / 10.001).m === 5 && t.splitPace(3000 / 10.001).s === 0);
  ok('H2 formatTime 59.99/3599.99', t.formatTime(59.99, 1) === '1:00.0' && t.formatTime(3599.99) === '1:00:00');
  const bad = t.sanitizeState({ lane:99, mode:'xx', distKm:'5', pSec:75, strat:3.3 });
  ok('H3 状态消毒', bad.lane === 1 && bad.mode === 'pace' && bad.distKm === 5 && bad.pSec === 0 && bad.strat === 3.5);
  const pct60 = 0.8 + 0.1894393 * Math.exp(-0.012778 * 60) + 0.2989558 * Math.exp(-0.1932605 * 60);
  let chain = true;
  for (const vd of [32, 40, 50, 60, 70, 80]) {
    const pf = f => 60000 / t.vo2ToV(vd * f);
    const p60 = 60000 / t.vo2ToV(vd * pct60);
    const p10 = t.vdotTime(10000, vd) * 6;
    if (!(pf(0.88) >= p60 - 1e-9 && pf(0.86) > pf(0.88) && (pf(0.88) + pf(0.86)) / 2 > p10 && pf(0.88) < pf(0.78))) chain = false;
  }
  ok('H4 T 区 86–88% 模型链（VDOT32–80）', chain);
  ok('H5 VDOT/跑道锚点', Math.abs(t.calcVDOT(10000, 50) - 40) < 0.5 && t.LANES[7].len.toFixed(1) === '453.0');
  ok('H6 源码无 15k 钳制残留', !/vdotTime\(15000/.test(src));
}

/* ══ I. DOM/构建完整性 ══ */
{
  const ids = [...new Set([...src.matchAll(/\$\('([\w-]+)'\)/g)].map(x => x[1]))].filter(id => id !== 'renameInput');
  const missing = ids.filter(id => !html.includes(`id="${id}"`));
  ok('I1 DOM id 完整（缺:' + (missing.join(',') || '无') + '）', missing.length === 0);
  const pkgVer = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).version;
  const srcVer = (src.match(/var APP_VER = '([\d.]+)'/) || [])[1];
  ok('I2 APP_VER 与 package.json 版本一致（' + pkgVer + '）', srcVer === pkgVer);
  ok('I3 旧持久化包装已移除', !src.includes('persistPlansOrToast'));
}

/* ══ J. 双场地规格（400m 标准场 / 300m 操场） ══ */
{
  const l400 = t.getLanes(400), l300 = t.getLanes(300);
  ok('J1 400m 场 8 道周长', l400.length === 8 && l400.map(l => l.len.toFixed(1)).join('/') === '400.0/407.0/414.7/422.4/430.0/437.7/445.4/453.0');
  ok('J2 300m 场 6 道周长', l300.length === 6 && l300.map(l => l.len.toFixed(1)).join('/') === '300.0/307.0/314.7/322.4/330.0/337.7');
  ok('J3 增量与直道无关（同公式：第6道差恒为 100）', Math.abs(l300[5].len - (l400[5].len - 100)) < 1e-9);
  ok('J4 状态消毒 trackBase', t.sanitizeState({ trackBase:'300' }).trackBase === 300
    && t.sanitizeState({ trackBase:999 }).trackBase === 400
    && t.sanitizeState({}).trackBase === 400);
  const tp = t.sanitizePlan({ type:'track', data:{ lane:7, trackBase:300, tm:'dist', pMin:4, pSec:30 } });
  ok('J5 刷圈方案携带规格', tp.data.trackBase === 300 && tp.data.lane === 7 && tp.data.tm === 'dist');
  ok('J6 方案非法规格回退 400m 场', t.sanitizePlan({ type:'track', data:{ trackBase:'x' } }).data.trackBase === 400);
}

console.log(fails ? `\n${fails}/${total} FAILED` : `\nALL ${total} CHECKS PASSED`);
process.exit(fails ? 1 : 0);
