# Phase 2 CLI 三方联合验收

2026-12-15，Windows，Node 24.22.3，npm 11.20.0。第二轮复审基于 integration/phase2-final 的 67fc094，生产代码与 6a323a1 一致。以下保留复审时的历史记录，主线交付结果见末节。使用的 Node 符合 engines，和 .node-version 24.20.0 及 packageManager npm 11.19.0 存在小版本差异。

## 复现

在新检出的仓库根目录执行以下 PowerShell 命令。npm ci 按锁文件重建依赖。

```powershell
npm ci
npm run typecheck
npm run check:architecture
npm test
node --test dist/tests/integration/Phase2Integration.test.js
```

npm test 先构建再执行整个测试套件。下列命令在同一个临时目录分别执行静态和配置入口。把中文脚本通过 UTF-8 传给 Node，避免旧版 PowerShell 的默认管道编码替换中文。目录会话不写文件。

```powershell
$code = (Resolve-Path dist/src/host/b-cli.js).Path
$main = (Resolve-Path dist/src/main.js).Path
$config = (Resolve-Path plugins.config.json).Path
$cwd = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
$oldEncoding = $OutputEncoding
Push-Location $cwd.FullName
try {
  $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
  $lines = @('dir', 'init', 'create box n1 120 100 160 60 "开始"', 'stats', 'set n1 fill #f5a623', 'set n1 label "处理数据"', 'show n1', 'tree')
  $lines | node $code
  $lines | node $main --config $config
  $lines | node $code --disable=modified-star
  $lines | node $main --code
} finally {
  Pop-Location
  $OutputEncoding = $oldEncoding
}
```

前两组输出含以下行。第三组保留 (box) 并去掉星号。最后一组是空可选集合，用于验证未加载命令与图形的错误。只有 dir 会话使用固定目录，保存会话在独立临时目录中运行。

```text
(empty directory)
rect: 1  text: 1  (total 2, containers 1)
box#n1 fill propagated to n1-rect
box#n1 label updated: "处理数据"
svg (800x600) *
└── g#n1 (box) *
```

## 验证结果

| 阶段 | 测试 | 证据 |
|---|---:|---|
| A 框架 | 66 | 原框架交付基线，含加载器和兼容测试 |
| A+B | 81 | B 推送前复跑，新增 10 项插件和 5 项集成测试 |
| 主线+A+C，9dfef28 | 81 | 移出旧编译目录后运行，包含 C 的 15 项测试 |
| 合入 B，00f4e71 | 96 | 三方原有测试完整保留 |
| 四包联合，2b51991 | 102 | 新增 6 项，0 失败、0 跳过，类型检查与 64 个源码文件的架构检查通过 |
| Git 导出复现 | 102 | git archive 导出 2b51991，独立 npm ci，全部通过。npm run demo 保存 8 个元素 |
| P1，6a323a1 | 107 | 特殊抛出值、解组错误全文、ESM 条件导出和类型化错误分类 |
| 第二轮，67fc094 | 109 | 原 107 项按名保留，增加路径与降级编辑测试，强化 B 会话。0 失败、0 跳过，类型检查和 65 个源码文件的架构检查通过 |

各阶段为累计数。框架测试覆盖四种加载失败、清单不匹配、重复注册、回滚、卸载重载及异步激活竞争。Phase 1 的 assignment-session 和 flowchart 通过空代码集合与空配置对照 final 固定样本的 stdout、stderr 和保存文件。未重新执行 VS Code 图形界面验收，保留主线的原始证据。

[联合测试](../tests/integration/Phase2Integration.test.ts) 和 [命令测试](../tests/integration/BPlugins.test.ts) 分别覆盖以下场景。

1. 单个真实 box 含一个矩形和一个标题。嵌套 box、空组和普通组按容器计数，改变绘制顺序后首次出现的叶子类型随之改变。SVG 读回保留 Box 和内部部件。
2. fill 只改变矩形，label 只改变标题。比较整个文档快照验证每次 set 恰好一次 undo/redo。额外测试处理器写草稿后主动抛错，旧内容和 redo 都保留。普通矩形及未知属性仍走原契约。
3. 新节点、编辑、删除、子节点重排、保存、撤销、重做和重新读取验证星号。祖先随子树变化，撤销回保存点消星，类型标签保留。禁用任一包时两入口得到相同的输出和错误。
4. 在固定真实目录中验证启动前后查询、隐藏项和顺序。保存读回测试用内存 SVG 存储保持目录不变。另用真实缺失路径验证 REPL 错误及后续 undo/redo。子进程输出捕获在内存，避免日志污染目录。
5. [课程 §6.1 B 会话](../examples/flowchart-box.commands) 以相同输入、cwd、顺序和空 options 分别运行。两次退出码为 0，stdout、stderr、flowchart-box.svg 原始字节相同。每轮读取输出后清除测试生成的 SVG，以恢复空目录。C 单包测试另行读回文件核对 8 个元素、标题和颜色。新命令会话有[独立输入及预期文件](../tests/fixtures/b/)。

## B 版会话的判据

Phase 1 §2 将成功反馈定义为结果摘要，§4.2 与 §4.4 则列明错误契约。Phase 2 §4 要求复现 §6.1 B，§6 明确要求两入口逐字节一致和关闭扩展后对照 final。我们按这些条款区分功能、错误全文及示例措辞，未找到要求所有成功摘要逐字复制示例的条款。这是项目的验收解释，未经教师另行确认。

移动时以 SVG 容器名 g#n2 和矩阵描述变换，undo move 显示恢复后的父组和位置，undo label 带 undone: 前缀。创建及属性处理使用 box#n2，树行显示 g#n2 (box)，未保存时再追加星号。两入口除互比外，各自对照[固定 stdout](../tests/fixtures/b/flowchart-box.stdout)、空 stderr 和[固定 SVG](../tests/fixtures/b/flowchart-box.svg)。固定文件是项目回归样本。另由单包测试读回检查节点顺序、矩形颜色、标题、位置及移动已撤销。

## Git 与开闭原则

从 origin/main 的 61b72a6 起步，先合入含 A 3dc121e 的 C 86f9762，再合入 B ac84230。两个合并保留各自父提交和 VS Code 实践。以下逐项查看父提交与提交本身的路径和完整文件清单。

| 提交 | 生产变更 | 证据边界 |
|---|---|---|
| 70498a2 | 新增 stats、dir、modified-star 三包，修改根配置 | 已有运行源码不变，三包同一次接入 |
| c81bf7b | 新增唯一静态组合根 src/host/b-cli.ts | 已有插件未改动，三包来自前一提交 |
| 2f2f0e9、ea55b88、70312a2 | box 包的模型、提供器、读回与校验 | C 分步开发，改动局限于新包和测试 |
| 9fad720、814771d | 同一 box 包内增加属性和标签，更新本包入口及清单 | 没有改其他包。若要求标签作为独立新包且 box 本身零修改，现有历史无法证明 |
| d4015a9 | 仅改 src/host/b-cli.ts 及测试 | 代码方式接入已存在的 box |
| 2b51991 | 仅改 plugins.config.json 并新增测试 | 配置方式接入已存在的 box |

上述九个提交的 src/domain、application、cli、infrastructure、plugins/shapes、main.ts 和 host/PluginLoader.ts 均已检查路径存在且无差异。比较 3dc121e 到 2b51991，src 只新增四包和一个组合根，共 18 个文件。测试、文档及指标生成器不参与运行。历史反映分步开发，没有重写成两个从同一父提交出发的演示分支。

第二轮区分了接入和后续修复。c55034d 到 6a323a1 的生产变更包括 a6d2885 的异常隔离、3a820fa 的通用解组消息、a87ee7c 的包解析和 6a323a1 的注册错误类型。它们确实修改了领域、应用及加载器，不能将 3dc121e 到当前 HEAD 描述为内核零差异。四包和公开扩展契约未随修复改变。

Phase 2 §6 的清单示例将 shapes/box、attributes/box-attributes、decorators/box-type-label 放在一个包中。这里按包界定“既有插件”，类型标签和星号互不依赖，但类型标签随 box 包启停。§5 要求的渲染器与内核零差异已核实。若另要求两个提交各自新增同一个包和装配，现有分步历史不能单独证明。可另做从同一基线出发的补充演示，标明演示日期和用途，不替代原提交。

```powershell
git diff --name-status 3dc121e 2b51991 -- src
foreach ($c in '70498a2','c81bf7b','2f2f0e9','ea55b88','70312a2','9fad720','814771d','d4015a9','2b51991') {
  git diff --name-status "$c^" $c
  foreach ($rev in "$c^",$c) {
    foreach ($path in 'src/domain','src/application','src/cli','src/infrastructure','src/plugins/shapes','src/main.ts','src/host/PluginLoader.ts') {
      if (!(git ls-tree $rev -- $path)) { throw "Missing $rev $path" }
    }
  }
  git diff --exit-code "$c^" $c -- src/domain src/application src/cli src/infrastructure src/plugins/shapes src/main.ts src/host/PluginLoader.ts
  if ($LASTEXITCODE) { throw "Protected change in $c" }
}
```

## 指标、AI 协作及发布边界

复审阶段的候选指标 由[脚本](../scripts/metrics.mjs)执行 `npm run metrics -- final 67fc094b6df39e26d81ad43d2a5b8766591a93fc` 生成。脚本从 Git 对象读取源码，按 TypeScript AST 计算复杂度。此次补全 RegistrationError 的职责，未改变计算口径。

发布时先在合并后的 main 确认三方历史、回归和所有交付材料。以冻结源码提交 S 重算 final → S，将结果和文档提交为 R，再检查 R 与 S 的全部计量源码相同，并在 R 上复跑测试。只有获授权且远端已含 R 和交付材料后，才在 R 创建 p2。用独立副本执行 `npm run metrics -- final p2`，核对各文件和汇总，保留含正式标签哈希的复核结果作为发布附件。生成文件无法预写包含它自身的提交哈希。若计量源码发生变化，先重新冻结、生成和验证，不移动发布标签。

AI 审查发现 B 尚未提交，用户确认提交身份及推送范围后先分步推送并核对远端哈希。核查历史发现 C 已含 A，因此无需重复应用框架。比对指南与架构检查后，将静态导入放在 host 组合根，保留 main --code 的空集合。用真实 Box、故障注入、字节对比和独立导出复跑检查建议。未声称完成人工评审、主线发布或最终标签。

后续 P1 复核发现本报告原先遗漏了 Phase 2 §4 引用的 Phase 1 §4.4。复合图形必须输出 `error: cannot ungroup composite shape: <id>`。修正位于 SvgDocument.ungroup 的通用 canUngroup 分支，独立于此前的插件接入提交。第二轮用两个入口复核全文及历史保护，见[验证记录](VALIDATION.md)。

## 主线交付

[PR #2](https://github.com/Tastezz/svg-editor/pull/2) 以合并提交进入 main。冻结版本 10dba6cd78658dfcee59be692543f03855644434 与 c86e4c3 的文件树相同。GitHub 合并时未报告 CI 检查。主线本地重新运行 npm ci、类型检查、架构检查和完整测试，65 个源码文件符合架构约束，109 项测试全部通过。

[正式交付指标](../docs/metrics/README.md) 由 `npm run metrics -- final 10dba6cd78658dfcee59be692543f03855644434` 两次生成，结果一致。指标记录冻结提交，交付提交只更新文档。按课程第二部分 §7，p2 对应本仓库 VSCode 实践和 CLI 重构。第三部分 dsh 插件需单独核验，不能据此标签推断已完成。
