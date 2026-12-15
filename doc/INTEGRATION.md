# Phase 2 CLI 三方联合验收

2026-12-15，Windows，Node 24.22.3，npm 11.20.0。验证对象为集成分支 integration/phase2-final 的运行代码 2b51991。这里报告本地候选结果，尚未创建 p2。使用的 Node 符合 engines，和 .node-version 24.20.0 及 packageManager npm 11.19.0 存在小版本差异。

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

各阶段为累计数。框架测试覆盖四种加载失败、清单不匹配、重复注册、回滚、卸载重载及异步激活竞争。Phase 1 的 assignment-session 和 flowchart 通过空代码集合与空配置对照 final 固定样本的 stdout、stderr 和保存文件。未重新执行 VS Code 图形界面验收，保留主线的原始证据。

[联合测试](../tests/integration/Phase2Integration.test.ts) 和 [命令测试](../tests/integration/BPlugins.test.ts) 分别覆盖以下场景。

1. 单个真实 box 含一个矩形和一个标题。嵌套 box、空组和普通组按容器计数，改变绘制顺序后首次出现的叶子类型随之改变。SVG 读回保留 Box 和内部部件。
2. fill 只改变矩形，label 只改变标题。比较整个文档快照验证每次 set 恰好一次 undo/redo。额外测试处理器写草稿后主动抛错，旧内容和 redo 都保留。普通矩形及未知属性仍走原契约。
3. 新节点、编辑、删除、子节点重排、保存、撤销、重做和重新读取验证星号。祖先随子树变化，撤销回保存点消星，类型标签保留。禁用任一包时两入口得到相同的输出和错误。
4. 在固定真实目录中验证启动前后查询、隐藏项和顺序。保存读回测试用内存 SVG 存储保持目录不变。另用真实缺失路径验证 REPL 错误及后续 undo/redo。子进程输出捕获在内存，避免日志污染目录。
5. [课程 §6.1 B 会话](../examples/flowchart-box.commands) 以相同输入、cwd、顺序和空 options 分别运行。两次退出码为 0，stdout、stderr、flowchart-box.svg 原始字节相同。每轮读取输出后清除测试生成的 SVG，以恢复空目录。C 单包测试另行读回文件核对 8 个元素、标题和颜色。新命令会话有[独立输入及预期文件](../tests/fixtures/b/)。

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

上述九个提交的 src/domain、application、cli、infrastructure、plugins/shapes、main.ts 和 host/PluginLoader.ts 均已检查路径存在且无差异。相对于 A 的 3dc121e，src 下只新增四包和一个组合根。测试、文档及指标生成器不参与运行。历史反映分步开发，没有重写成两个从同一父提交出发的演示分支。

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

[指标表](../docs/metrics/README.md) 由 [脚本](../scripts/metrics.mjs) 执行 `npm run metrics -- final 2b51991` 生成。脚本从 Git 对象读取源码，按 TypeScript AST 计算复杂度。本次补全新增模块职责，不改变计算口径。候选结果不能冒充已打标结果，发布后以 `npm run metrics -- final p2` 复核。

AI 审查发现 B 尚未提交，用户确认提交身份及推送范围后先分步推送并核对远端哈希。核查历史发现 C 已含 A，因此无需重复应用框架。比对指南与架构检查后，将静态导入放在 host 组合根，保留 main --code 的空集合。用真实 Box、故障注入、字节对比和独立导出复跑检查建议。未声称完成人工评审、主线发布或最终标签。

后续 P1 复核发现本报告原先遗漏了 Phase 2 §4 引用的 Phase 1 §4.4。复合图形必须输出 `error: cannot ungroup composite shape: <id>`。修正位于 SvgDocument.ungroup 的通用 canUngroup 分支，独立于此前的插件接入提交。上表 102 项和指标仍对应原候选版本，修复后需重新验收。
