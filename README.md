<p align="center">
  <img src="docs/screenshots/app-dark.png" width="300" alt="配速实验室 · 主界面">
</p>

<h1 align="center">配速实验室 · Pace Lab</h1>

<p align="center">单文件、纯离线、零运行时依赖的跑步配速与训练策略计算器</p>

<p align="center">
  <img alt="version" src="https://img.shields.io/badge/version-2.1.0-10b981">
  <img alt="license" src="https://img.shields.io/badge/license-MIT-blue">
  <img alt="runtime deps" src="https://img.shields.io/badge/runtime%20deps-0-10b981">
  <img alt="tests" src="https://img.shields.io/badge/tests-62%20passed-10b981">
</p>

## 这是什么

整个应用就是一个 `index.html`：没有框架、没有 CDN、没有任何网络请求，双击即用，也可以直接扔进手机浏览器，或用 Capacitor 打包成 Android App。

它不只算配速，还覆盖跑者实际会遇到的场景：

- **三向换算**：距离 / 时间 / 配速，任意两项求第三项；同时给出时速、英里配速、100m 与 400m 用时。
- **田径场刷圈**：400m 标准场（8 道）与 300m 操场（6 道），按 WA 道宽公式计算每道实际周长；支持「按整圈卡表」与「按标准距离折算」。
- **分段策略**：-5% ~ +5% 负/正分割滑块，自动生成 5km 分段表与半程点；可导出比赛卡图片、生成配速手环、一键复制纯文本配速表。
- **训练区间**：基于 VDOT 计算 E/M/T/I/R 配速区间，并提供训练课编辑器（热身 / 恢复 / 主训练 / 放松），可保存为方案、导入导出 JSON。
- **我的方案**：方案保存在本地，可改名、复制、导出；支持浅色 / 深色两套主题。

## 截图

| 换算 | 田径场 | 分段策略 |
| --- | --- | --- |
| ![](docs/screenshots/app-dark.png) | ![](docs/screenshots/track.png) | ![](docs/screenshots/splits.png) |

## 快速开始

```bash
# 方式一：直接双击 index.html（Chrome / Edge / Safari 均可）

# 方式二：本地静态服务
python -m http.server 8000
# 浏览器打开 http://localhost:8000

# 方式三：生成 Capacitor 需要的 web/ 目录
node build-web.js
```

> 想在网页上直接体验：在仓库 Settings → Pages 里选择 `main` 分支根目录即可，无需构建（根目录的 `index.html` 就是完整应用）。

## 开发

```bash
npm test        # 62 项回归检查（纯 Node，不需要浏览器）
npm run build   # 校验离线完整性，并把 index.html 复制到 web/
```

测试会直接执行 `index.html` 里的真实函数，不在测试中重写公式；覆盖累计取整、快照迁移、旧数据消毒、双场地规格等边界。

## Android

项目使用 Capacitor 8，`android/` 是标准 Android 工程：

```bash
npm install
node build-web.js
npx cap sync android
cd android && ./gradlew assembleDebug
```

- 包名：`com.pacelab.runner`
- minSdk 24 / targetSdk 36
- 构建好的 APK 见 [Releases](../../releases)

## 隐私

- 无网络请求、无统计、无账号
- 数据只写入浏览器 `localStorage`（主题与个人方案）
- 完全离线可用，适合比赛/训练现场没网，或不想把训练数据交给第三方

## 公式与免责声明

- 训练区间基于 Jack Daniels 的 VDOT 模型，属于训练参考值。
- 跑道周长采用 WA 道宽 1.22m、实测线偏移 0.20m 的公式；同一公式适配 400m 标准场与 300m 操场。
- 本项目是训练辅助工具，不构成医疗建议或官方计时依据；训练请量力而行。

## 项目结构

```text
pace-calculator/
├── index.html            # 完整应用（HTML + CSS + JS，无外链）
├── build-web.js          # 离线完整性校验 + 生成 web/
├── test/regression.js    # 62 项回归检查
├── capacitor.config.json
├── android/              # Capacitor Android 工程
└── docs/screenshots/     # README 截图
```

## 贡献

欢迎 Issue / PR。修改计算逻辑时，请先在 `test/regression.js` 补用例，并保持「测试直接调用真实函数」的原则。

## License

[MIT](LICENSE) © Pace Lab contributors