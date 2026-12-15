# B 部分 · 命令与树标签插件

基线为 A 的 `3dc121e`。在仓库根目录使用 Node 24，按项目约定安装锁定依赖后构建。三个插件均可单独装载，默认配置启用全部三个。原始 `main.js --code` 仍使用空集合。

## PowerShell 演示

```powershell
npm run build
$session = @'
dir
init
stats
create g team
create rect r 1 2 3 4 in team
create text t 0 0 "A" in team
stats
tree
undo
tree
'@
$session | node dist/src/host/b-cli.js
$session | node dist/src/main.js --config plugins.config.json
$session | node dist/src/main.js --config tests/fixtures/empty.json
```

前两次先显示启动目录，再输出空树统计，创建后输出 `rect: 1  text: 1  (total 2, containers 1)`。画布、组和两个子节点都带星。第三次禁用插件，stats 和 dir 分别报 unknown command，树恢复无标签格式。单独禁用时将根配置中对应条目增加 `"enabled": false`，重启后用 help 检查。配置路径相对于配置文件解析。

保存点演示使用独立临时目录，保留生成的 output.svg 供检查。

```powershell
$cli = (Resolve-Path dist/src/main.js).Path
$inputLines = Get-Content tests/fixtures/b/save.commands
$demo = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid().ToString()))
Push-Location $demo.FullName
try { $inputLines | node $cli } finally { Pop-Location }
$demo.FullName
```

首次 save 后修改填充，tree 显示星号。undo 回到保存点时星号消失。redo 后再次保存及读回，最终树无星号。

## 扩展点清单和调用关系

| 接口与类别 | 宿主调用位置 | 插件及职责 | 禁用和错误 |
|---|---|---|---|
| Command / commands | src/cli/CommandDispatcher.ts 的 dispatch，src/host/BuiltinCommands.ts 的 help | StatsCommand.run 查询快照，DirCommand.run 查询启动目录 | 禁用后 help 移除该项，调用返回 `error: unknown command: <name>`。多余参数由 args.count(0) 产生 usage，非字符串结果由分发器拒绝 |
| TreeDecorator / decorators | BuiltinCommands 中的 tree 调用 src/cli/TreeRenderer.ts 的 render，再逐行调用 label | ModifiedStar.label 比较当前与保存点子树 | 禁用后不输出星号，保留其他标签。宿主拒绝换行和非字符串标签，报 invalid tree label |

每包 index.ts 默认导出 Plugin，activate 调用 PluginContext.register。package.json 声明包名、ESM 入口和 contributes。静态入口 [b-cli.ts](../src/host/b-cli.ts) 与 [根配置](../plugins.config.json) 均按 stats、dir、modified-star 顺序加载，options 均为空。PluginLoader.loadCode 和 loadConfig 复用 Registry.install 的暂存、重复检查、清单校验、失败回滚和注销机制。命令仅返回正文，Repl 统一处理换行和错误前缀。

### ADR B1 · 统计顺序

`stats` 要求已打开文档。只访问一次 context.document，分发器返回副本。按 root.children 的顺序深度优先遍历。Group 含空组和派生容器仅计入 containers，并继续遍历内部叶子。画布不计。Map 记录叶子 tag 第一次出现的顺序，total 只累计叶子。各字段用两个空格分隔，空树为 `(total 0, containers 0)`。查询不调用 EditorSession.execute，不创建历史记录。C 的复合容器应继承 Group，克隆时保留子树。

### ADR B2 · 目录访问适配器

```text
DirCommand (Client) ──> DirectoryReader (Target)
                           ↑               ↑
          NodeDirectoryReader (Adapter)   FakeDirectoryReader
                    ↓
         node:fs/promises.readdir (Adaptee)
```

`dir` 允许无文档执行。入口通过构造函数注入适配器。DirectoryReader.read 接受启动时捕获的 cwd，返回只读名称及类别记录。NodeDirectoryReader 使用 withFileTypes 将 Dirent 转成 directory、file 或 other，避免命令直接依赖 Node 类型。没有递归、切换目录或跟随链接。FakeDirectoryReader 记录访问路径并提供可控列表或异常，便于复现权限失败和不同枚举顺序。

命令保留点文件，过滤 .、.. 及符号链接等 other 项。先目录后文件，组内按 UTF-16 码元升序，区分大小写，不依赖本机语言环境。按课程正文使用两个空格，例如 `[DIR]  docs`、`[FILE]  a.svg`。没有可显示项时返回 `(empty directory)`。读取失败输出 `error: cannot read directory: <path>`，后续命令仍可执行。read 和 save 不改变 cwd，成功和失败均不接触历史。

### ADR B3 · 保存点、祖先传播及标签顺序

init、成功 read/save 建立基线，失败保留旧基线。渲染器按 ID 查找保存点节点，画布使用保存点根。新节点立即显示 *。按 tag、text、无序属性键值及有序子树比较，包含画布尺寸、几何和变换。属性顺序无关，子节点顺序影响绘制。内容不同则对该行及祖先标星，包含画布。删除后只标仍存在的受影响祖先。换父但自身内容不变时，变化的父链标星。undo 或手动改回原值消星，redo 再次显示。无需维护独立历史。逐行比较子树实现简单，深链最坏有重复遍历。

建议 C 的类型标签先注册，随后注册 modified-star，渲染器以单个空格拼成 `(box) *`。两者无相互依赖。替身已验证顺序，真实 box 待联调。

## 任务追踪及文件清单

下表插件路径相对 src/plugins，插件测试相对 tests/plugins。三个包各有 index.ts 和 package.json，负责注册与清单。所有下列源码及测试均新增。

| 编号 | 要求 | 实现文件 | 测试及证据 | 状态 |
|---|---|---|---|---|
| B1 | §2.1 DFS | stats/StatsCommand.ts | StatsCommand.test.ts，空组、复合提供者、历史 | 3 项通过 |
| B2 | §2.2 目录命令 | dir/DirCommand.ts | DirCommand.test.ts，过滤、顺序、失败和历史 | 2 项通过 |
| B3 | §2.2 目标接口 | dir/DirectoryReader.ts | B2、B4 使用同一契约 | 已验证 |
| B4 | §2.3 真实适配器 | dir/NodeDirectoryReader.ts | NodeDirectoryReader.test.ts，临时目录 | 1 项通过 |
| B5 | §2.3 替身 | tests/support/FakeDirectoryReader.ts | B2 路径记录、乱序及异常 | 已验证 |
| B6 | §2.3、6 双装配 | src/host/b-cli.ts、根配置 | tests/integration/BPlugins.test.ts，启停、恢复、字节对比 | 5 项通过，真实 box 待联调 |
| B7 | §7 模式说明 | doc/B-PLUGINS.md | 上述角色及注入关系对照 B2–B5 | 已写 |
| B8 | §5 树标签 | modified-star/ModifiedStar.ts | ModifiedStar.test.ts，状态机及标签替身 | 4 项通过，真实标签待联调 |

tests/support/pluginSession.ts 复用内存会话。tests/fixtures/b/ 下 queries.commands、save.commands 只存命令，queries.stdout、queries.stderr 为独立预期，.gitattributes 保留原始字节。修改 plugins.config.json 以启用三包，修改 doc/README.md 增加索引。未修改现有运行源码、架构检查、依赖和锁文件。

## 验证与协作记录

2026-12-15，Windows，Node 24.22.3，npm 11.20.0。默认 Node 26 超出项目范围，验证时仅切换当前进程。与 .node-version 的 24.20.0 及声明的 npm 11.19.0 有小版本差异。

```powershell
npm run typecheck
npm run check:architecture
npm test
```

A 基线 66/66。加入 B 后类型检查通过，架构检查覆盖 59 个源码文件，npm test 含构建，81 通过、0 失败、0 跳过。新增 10 项插件测试和 5 项集成测试。原 Compatibility.test.ts 的 assignment-session、flowchart 在空插件两种宿主下与 final 的 stdout、stderr、SVG 保持一致。新增会话在相同 cwd、输入、初始文件、插件顺序和选项下比较进程状态与原始流。目录会话只含 folder 和 .hidden，输出在内存中。保存会话单独运行，每次恢复初始目录并核对 SVG 字节。

AI 建议复核记录：对照指南与架构检查发现 main.ts 不能直接导入插件清单，且空 --code 入口用于兼容测试。因此单独新增一个 host 组合根，保留原入口与检查器。对照课程示例与正文后采用两个空格。用实际 REPL 验证失败后仍可 undo/redo。未模拟团队确认。待 A 确认最终统一入口，待 C 提供真实 box 后验证嵌套、读回、内部叶子、双标签及 §6.1 B 版会话。

## Git 验收与提交建议

当前工作区同时保留两种装配成果，不能用同一个混合差异证明两个独立接入提交。建议经授权后以 3dc121e 为共同基线分别演示。代码方式只额外包含 src/host/b-cli.ts，配置方式只额外包含 plugins.config.json。两者均包含三包和适用的测试，跨入口对比测试放在最终集成提交。建议提交说明如下。

- `feat(plugins): add stats, dir and modified-star with code assembly`
- `feat(plugins): load stats, dir and modified-star by configuration`
- `test(plugins): compare CLI bytes and document B acceptance`

对每个演示提交将 C 替换为实际哈希，先检查全量清单，再核对两端路径及差异。

```powershell
git diff --name-status C^ C
git ls-tree -r --name-only C^ -- src
git ls-tree -r --name-only C -- src
git diff C^ C -- src/domain src/application src/cli src/infrastructure src/host/PluginLoader.ts src/plugins ':(exclude)src/plugins/stats/**' ':(exclude)src/plugins/dir/**' ':(exclude)src/plugins/modified-star/**'
```

不能只看空输出。核实新增包、既有 shapes、内核及加载器的实际路径，检查完整清单中有无其他运行源码变化。metrics 分类为 src/plugins 下三个插件包、src/host/b-cli.ts 装配处、内核无改动。由 A 在整合后使用仓库脚本从 final 与 p2 的真实 Git 历史生成指标。
