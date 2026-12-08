// 构建脚本（纯离线版）：index.html 已零外链依赖，直接复制到 web/ 并做离线完整性自检
const fs = require('fs'), path = require('path');
const root = __dirname;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

// ── 自检 ──
const verMatch = html.match(/var APP_VER = '([\d.]+)'/);
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const checks = [
  ['无任何外链 CDN 引用', !html.includes('cdn.tailwindcss.com') && !/<script[^>]+src=["']https?:/.test(html)],
  ['显式 .hidden 规则', html.includes('.hidden{ display:none !important; }')],
  ['弹窗默认隐藏 + .open 显示', html.includes('.modal-ov.open{ display:flex; }')],
  ['统一版本号 APP_VER 存在', !!verMatch],
  ['package.json 版本与 APP_VER 一致', verMatch && pkg.version === verMatch[1]],
  ['核心模块标记（计算/方案/训练课/图片导出）',
    html.includes('allocSplits') && html.includes('PLANS_KEY') && html.includes('computeWorkout') && html.includes('paintCard')],
  ['含主题预置脚本', html.includes('pacelab.theme')]
];

// 完整性校验：静态 class="..." 用到的每个类必须能在 <style> 中找到定义。
// 只取纯字面量属性（含 ' 或 + 的为 JS 拼接片段，跳过以免误报）。
const used = new Set();
for (const m of html.matchAll(/class="([^"'\\+]*)"/g)) {
  m[1].split(/\s+/).forEach(c => {
    if (/^[A-Za-z][A-Za-z0-9_\-\[\]\/\.]*$/.test(c)) used.add(c);
  });
}
// JS 模板动态注入的关键类（回归防线，必须都有定义）
['row-fin','bfin','ptrack','bg-emerald-500','bg-orange-400','gpill','vpill','lane-btn','bcell',
 'pln','pname','pmeta','pact','warn','fchip','wmini','wnum','wtext','stat','tacc','t1','t3','block'
].forEach(c => used.add(c));
const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
const css = styleMatch ? styleMatch[1].replace(/\/\*[\s\S]*?\*\//g, '') : '';
const defined = new Set();
for (const m of css.matchAll(/\.((?:[A-Za-z0-9_-]|\\.)+)/g)) {
  defined.add(m[1].replace(/\\(.)/g, '$1'));   // 还原 \. \/ \[ 等转义
}
// 仅作 JS 选择器钩子、无需样式的类 + 动态切换状态类
const dynamic = new Set(['tab-panel', 'tab-ind', 'pred-jump', 'seg', 'open', 'show', 'tab-on', 'on', 'target', 'ro']);
const missing = [...used].filter(c => !defined.has(c) && !dynamic.has(c));
checks.push(['所有用到的工具类均已内联定义（缺失: ' + (missing.join(',') || '无') + ')', missing.length === 0]);

let fail = false;
checks.forEach(([name, ok]) => { console.log((ok ? 'PASS' : 'FAIL') + '  ' + name); if (!ok) fail = true; });
if (fail) process.exit(1);

fs.mkdirSync(path.join(root, 'web'), { recursive: true });
fs.writeFileSync(path.join(root, 'web', 'index.html'), html);
console.log('OK  web/index.html · v' + (verMatch ? verMatch[1] : '?') + ' · ' + html.length + ' bytes · 与源文件逐字节一致');
