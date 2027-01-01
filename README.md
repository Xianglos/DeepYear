# 岁语 / DeepYear 工作区

这里原有的年度报告脚本，已经整理成一个**不用 AI、不用安装、双击即可运行的离线工具**——**岁语 / DeepYear**。

## 直接使用

- [岁语 / DeepYear 工具 HTML](./release/DeepYear.html)：主交付物。用电脑端 Edge / Chrome 打开。
- [使用说明.md](./release/使用说明.md)：给使用者的完整操作说明。
- [岁语 / DeepYear 分享包（ZIP）](./release/DeepYear-1.0.0.zip)：工具 + 使用说明，适合直接发给别人。
- 界面预览：[工具界面](./release/预览-工具界面.png) · [生成结果](./release/预览-生成结果.png) · [移动端](./release/预览-移动端.png)

> 发布 HTML 已统一命名为 `DeepYear.html`，分享包使用 `DeepYear-1.0.0.zip`。

对方只需要：

1. 直接选中从 DeepSeek 导出的 AI 使用记录 ZIP，无需解压；
2. 用浏览器打开工具，点击「选择 ZIP 文件」；也保留「选择文件夹」入口，供已解压的记录使用；
3. 先查看自动完成的初步分析：工具按消息时间归年，列出各年的会话、消息、提问与活跃天数；跨年对话不会拆丢，属于各年份的聊天分别进入对应年度报告；
4. 在年份下拉框中确认要生成的年份（默认当前年份的上一年），再点击生成；
5. 下载「完整个人版」或「对外分享版」。

岁语 / DeepYear 本身是一份约 500 KB 的自包含 HTML，不包含任何样例记录，也不会发起网络请求。ZIP 目录解析与按需解压都在浏览器内完成，只读取会话 JSON 与 manifest，不碰图片附件，不写临时文件。分析在 Web Worker 中完成，界面会显示已处理的会话数。

## 交付前已验证

此前使用 2026 年样例导出（4,314 个会话文件、126.0 MB）在真实 Edge 中验收过 ZIP 扫描、双版本生成、离线约束与移动端布局。样例不在当前工作区，原样例的完整回归需要在放回样例后重跑；本次使用合成跨年 ZIP 在真实 Edge 中已验证：

- 选择 ZIP 后自动完成初步分析，按每条消息的北京时间归属年份，展示各年会话、消息、提问与活跃天数；
- 年份下拉框默认当前年份的上一年，缺失该年记录时保留默认值、明确提示并禁止空生成；
- 同一场跨年对话在创建年份和后续年份内的消息都按年份正常统计，不重复计算；工具界面和报告都不再单独提示、列出或设置跨年章节；
- 只含跨年对话后续消息的年份也能正常生成报告；完整个人版保留摘录，对外分享版不写入摘录；
- 初步分析切换 ZIP 后不残留旧结果；
- 桌面与移动端均无横向溢出，无 HTTP(S) 请求、无未捕获脚本异常、无 console error。

真实样例上的完整分析约需几十秒到一分多钟（依电脑和浏览器性能而定）。内嵌内核在 Node 模拟环境中也执行过完整扫描和双版本生成。

## 源码与构建

浏览器的统计和排版没有另写一套，而是复用了原有生成器：

- 纯规则分析核心：[analyze-core.mjs](./skills/deepseek-annual-report/src/analyze-core.mjs)
- 纯排版核心：[render-core.mjs](./skills/deepseek-annual-report/src/render-core.mjs)
- Node 适配入口：[analyze.mjs](./skills/deepseek-annual-report/src/analyze.mjs)、[render.mjs](./skills/deepseek-annual-report/src/render.mjs)
- 浏览器界面与内核：[report-maker](./report-maker)
- 原有命令行入口仍可使用：[generate.mjs](./skills/deepseek-annual-report/scripts/generate.mjs)

重新构建：

```powershell
node .\report-maker\build.mjs
```

复验：

> 完整样例相关的验收脚本需要自备样例导出；成品工作区不保留原始记录，如需复跑，请先将样例放回 `2027/deepseek_data-2027-01-01`。`test-selection.mjs` 使用临时合成夹具，不需要真实数据。验收过程写入的测试 ZIP、截图、下载报告都放在 `report-maker/test-artifacts/`，其中含样例数据，交付前已清理，不应放进分享包。

```powershell
# 用样例目录生成验收 ZIP（仅在需要复跑浏览器测试时执行）
node .\report-maker\make-test-zip.mjs

# 在 Node 中验证 ZIP 读取器（约 2 秒）
node .\report-maker\test-zip-node.mjs

# 用内嵌内核直接读取 ZIP 并生成报告（约 80 秒）
node .\report-maker\test-worker-zip.mjs

# 内嵌内核完整生成（约 80 秒）
node .\report-maker\test-worker.mjs

# 真实 Edge 全流程（默认测试 ZIP 输入；设置 REPORT_TEST_SOURCE=folder 可测试文件夹输入）
node .\report-maker\test-browser.mjs

# 跨年对话分年统计、默认年份和指定年份生成（使用合成 ZIP，无需真实样例）
node .\report-maker\test-analysis.mjs

# 上一级目录选择、错误提示与移动端初始界面
node .\report-maker\test-selection.mjs
```

## 打包 Release

需要 Node.js 20+。在项目根目录依次执行：

### 1. 重新生成发布 HTML 和使用说明

```powershell
node .\report-maker\build.mjs
```

这一步会生成或更新：

- [DeepYear.html](./release/DeepYear.html)
- [使用说明.md](./release/使用说明.md)：由 [report-maker/USAGE.md](./report-maker/USAGE.md) 复制而来

### 2. 生成分享包 ZIP

```powershell
Compress-Archive -LiteralPath `
  .\release\DeepYear.html, `
  .\release\使用说明.md `
  -DestinationPath .\release\DeepYear-1.0.0.zip -Force
```

`build.mjs` 不会自动生成 ZIP，需要单独执行这一步。ZIP 根目录应只有两份文件：

```text
DeepYear.html
使用说明.md
```

不要为了省事把整个 `release` 目录或项目根目录一起打包；`report-maker/test-artifacts/`、`tools/` 等目录可能包含样例记录、生成报告或开发产物。分享包只应包含工具 HTML 和使用说明。

### 3. 核验压缩包内容

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path '.\release\DeepYear-1.0.0.zip').Path)
$zip.Entries | Select-Object FullName, Length
$zip.Dispose()
```

### 发布前检查

- `node .\report-maker\build.mjs` 执行成功，没有未替换的占位符或语法错误。
- ZIP 内只有工具 HTML 和 `使用说明.md` 两个文件。
- 如果修改了 [report-maker/USAGE.md](./report-maker/USAGE.md)，应先重新构建，再重新打包 ZIP；不要只在 `release/使用说明.md` 中单独修改。
- 工具 HTML 实际文件名为 `DeepYear.html`，分享包实际文件名为 `DeepYear-1.0.0.zip`。如果要改文件名，需要同步修改 README、使用说明、构建脚本和测试中的相关引用。
- 发布前不要包含原始导出、`output/` 生成的个人报告、`tools/` 验收截图或 `report-maker/test-artifacts/` 中的测试数据。

原始导出样例和测试产物属于本地开发数据，不进入发布包，也不随工具分发。
