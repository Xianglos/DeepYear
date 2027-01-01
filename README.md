# 岁语 / DeepYear 工作区

这里原有的年度报告脚本，已经整理成一个**不用 AI、不用安装、双击即可运行的离线工具**——**岁语 / DeepYear**。

## 直接使用

- [岁语 / DeepYear 工具 HTML](./release/DeepSeek年度报告制作工具.html)：主交付物。用电脑端 Edge / Chrome 打开。
- [使用说明.md](./release/使用说明.md)：给使用者的完整操作说明。
- [岁语 / DeepYear 分享包（ZIP）](./release/DeepSeek年度报告制作工具-分享包.zip)：工具 + 使用说明，适合直接发给别人。
- 界面预览：[工具界面](./release/预览-工具界面.png) · [生成结果](./release/预览-生成结果.png) · [移动端](./release/预览-移动端.png)

> 当前发布文件仍沿用 `DeepSeek年度报告制作工具.html`、`DeepSeek年度报告制作工具-分享包.zip` 等旧文件名；文档中的名称已统一为“岁语 / DeepYear”。

对方只需要：

1. 解压从 DeepSeek 导出的 AI 使用记录；
2. 用浏览器打开工具，点击选择解压后的 `deepseek_data-…` 文件夹（或只包含这一个导出的上一级目录）；
3. 选年份，点击生成，再下载「完整个人版」或「对外分享版」。

岁语 / DeepYear 本身是一份约 440 KB 的自包含 HTML，不包含任何样例记录，也不会发起网络请求。分析在 Web Worker 中完成，界面会显示已处理的会话数。

## 交付前已验证

使用 2026 年样例导出（4,314 个会话文件、126.0 MB）在真实 Edge 中验收：

- 识别年份 2025 / 2026 / 2027，默认推荐 2026；
- 生成 2,791 场会话、7,681 次提问、355 个在场日、7,020,435 字，与原 CLI 报告一致；
- 完整个人版与无原文分享版均成功生成、预览、下载；
- 上一级目录自动定位、无导出目录错误提示、移动端无横向溢出；
- 无 HTTP(S) 请求、无未捕获脚本异常、无 console error。

样例上完整分析约需几十秒到一分多钟（依电脑和浏览器性能而定）。内嵌内核在 Node 模拟环境中也执行过完整扫描和双版本生成，两份 HTML 的字节数与原有报告一致。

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

```powershell
# 内嵌内核完整生成（约 80 秒）
node .\report-maker\test-worker.mjs

# 真实 Edge 全流程（需要浏览器可启动的环境）
node .\report-maker\test-browser.mjs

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

- [DeepSeek年度报告制作工具.html](./release/DeepSeek年度报告制作工具.html)
- [使用说明.md](./release/使用说明.md)：由 [report-maker/USAGE.md](./report-maker/USAGE.md) 复制而来

### 2. 生成分享包 ZIP

```powershell
Compress-Archive -LiteralPath `
  .\release\DeepSeek年度报告制作工具.html, `
  .\release\使用说明.md `
  -DestinationPath .\release\DeepSeek年度报告制作工具-分享包.zip -Force
```

`build.mjs` 不会自动生成 ZIP，需要单独执行这一步。ZIP 根目录应只有两份文件：

```text
DeepSeek年度报告制作工具.html
使用说明.md
```

不要为了省事把整个 `release` 目录、项目根目录或 `output/`、`2027/`、`tools/` 一起打包；这些目录可能包含样例报告、原始记录或开发产物。分享包只应包含工具 HTML 和使用说明。

### 3. 核验压缩包内容

```powershell
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path '.\release\DeepSeek年度报告制作工具-分享包.zip').Path)
$zip.Entries | Select-Object FullName, Length
$zip.Dispose()
```

### 发布前检查

- `node .\report-maker\build.mjs` 执行成功，没有未替换的占位符或语法错误。
- ZIP 内只有工具 HTML 和 `使用说明.md` 两个文件。
- 如果修改了 [report-maker/USAGE.md](./report-maker/USAGE.md)，应先重新构建，再重新打包 ZIP；不要只在 `release/使用说明.md` 中单独修改。
- 当前文档和脚本仍使用 `DeepSeek年度报告制作工具.*` 作为实际文件名。如果要改文件名，需要同步修改 README、使用说明、构建脚本和测试中的相关引用。
- 发布前不要包含 `2027/` 原始导出、`output/` 生成的个人报告或 `tools/` 中的验收截图。

原有的 2026 年样例报告仍在 [output](./output) 中，说明见 [output/README.md](./output/README.md)。
