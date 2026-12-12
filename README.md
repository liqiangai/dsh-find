# dsh-find

为 DeepSeek Harness（DSH）桌面端 / Web 端提供的**会话内查找**插件：`Ctrl+F` 打开查找条，高亮全部命中，`Enter` / `Shift+Enter` 前后跳转，折叠区块自动展开，`Esc` 随时关闭。

[English](README.en.md)

## 功能

| 操作 | 按键 / 入口 |
| --- | --- |
| 打开查找条 | `Ctrl+F`（macOS `Cmd+F`），或点击会话标签行里的放大镜 |
| 下一个命中 | `Enter` |
| 上一个命中 | `Shift+Enter` |
| 重复跳转 | `F3` / `Shift+F3` |
| 关闭 | `Esc`（任意焦点位置都可以），或查找条右侧的 `×` |
| 区分大小写 | 查找条上的 `Aa` 开关 |
| 全字匹配 | 查找条上的 `ab` 开关 |

- 查找条出现在会话头部：放大镜紧跟在「对话 / 轨迹 / 统计」之后、「…」之前；打开后查找框接在「…」之后，整行读起来就是标签行的一部分。
- 全部命中用琥珀色高亮，当前命中用蓝色 + 白字高亮，并自动滚动到可见位置。
- 在会话里选中一段单行文字后打开查找，会把它作为初始关键词。
- 关闭后焦点回到打开前的元素。

## 搜索范围

- 只搜当前会话的**正文**：不包括输入框、侧栏、文件预览、终端。
- 默认不区分大小写；可以跨行内标记匹配（如 `**加粗**`、链接切开的一句话）。
- 不会跨两个渲染块匹配（两个段落、两个列表项、消息正文与页脚）。
- 折叠的思考行 / 过程组 / 工具调用只在**可见文本完全没有命中**时才展开搜索，每个查找会话最多展开 24 个折叠块；计数旁的 `+n` 表示本次展开了多少个。如果同一个词在正文里已经命中，就不会再去折叠块里补搜——这是为了性能做的取舍。

## 安装

这是一个 DSH 插件包（bundle），两种安装方式：

1. **插件页安装**：打开 **Plugins → Add plugin**，选择本目录（含 `package.json`、`cordis.patch.yml`、`client.js`）。
2. **命令行安装**（已安装 DSH CLI 时）：在插件管理里对本目录执行 `install_bundle`，或把目录加入 profile 的 bundle 列表。

安装后刷新 DSH 窗口（或用「重启应用与 Host」）即可生效。`Ctrl+F` 若与其它命令冲突，可在 **设置 → 通用 → 键盘快捷键** 里调整。

## 性能

长会话是查找最容易卡死的场景，本插件做了以下限制：

- 扫描只走**可见文本**，跳过 `hidden` / `inert` / `aria-hidden` 子树，不再重渲染所有折叠块。
- 单次扫描最多 400,000 字符，命中最多 2,000 条，折叠块最多展开 24 个。
- 流式回复期间按 700ms 防抖重扫，而不是每个 mutation 批次都扫。
- 每个命中的 DOM Range 只创建一次并缓存；`Enter` 只移动"当前命中"的高亮，不重建全部高亮。
- 测试中 2,500 段 / 约 145,000 字符的会话完整扫描约 3.4ms（上限 400ms，超出即测试失败）。

## 已知限制

- 高亮依赖 CSS Custom Highlight API（Chromium 105+）。不支持时仍可计数和跳转，但不会画高亮。
- 会话是懒渲染的：滚动到更远处才会加载更多消息，查找条会在内容增长时自动重扫。
- 放大镜在窗口过窄、标签行放不下时自动隐藏，此时仍可用 `Ctrl+F`。
- 拖动右侧边栏把中央列压窄时，查找框会从标签行移到正文右上角并占满可用宽度；列再窄则切换紧凑布局（更小的按钮和计数），优先保证输入框能显示内容。
- 「…」按钮的左边距会被临时借用（图标卸载/隐藏时还原）；这是给没有插件插槽的标签行让位的做法。

## 开发

```
client/flat.js               唯一源码（一个 factory，按 ==== 分区）
client.js                    生成物：__ModuleLoader__.load 经典脚本入口
tests/fixtures/engine.js     生成物：从 flat 源码抽出的引擎，供单元测试
tests/engine.test.mjs        DOM 引擎测试（自带轻量 DOM shim）
tests/wiring.test.mjs        按浏览器方式加载 client.js，装配插件并驱动 Ctrl+F / Esc
tests/parity.test.mjs        生成物与源码一致性
scripts/build.mjs            生成 client.js
scripts/extract-fixtures.mjs 生成 tests/fixtures/engine.js
scripts/validate.mjs         manifest / locale / 图标 / 打包检查
```

```sh
npm run build   # 修改 client/flat.js 后重新生成
npm run check   # 生成物一致性 + 36 个测试 + 静态校验
```

> DSH 客户端模块表按**包名**而不是文件路径解析 `require`，所以整个插件被打包成单个 factory（只 `require('react')`），由 `scripts/build.mjs` 生成经典脚本 `client.js`（不能含 `import` / `export`）。

## License

MIT
