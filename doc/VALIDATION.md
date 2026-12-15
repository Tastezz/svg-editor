# 验证记录

## 2026-12-15 第二轮 CLI 复审

在 Windows、Node 24.22.3、npm 11.20.0 下对 67fc094 执行 `npm run typecheck`、`npm run check:architecture`、`npm test` 和 `git diff --check`。65 个生产源码文件通过架构检查，109 项测试全部通过，原 107 项逐名保留。重新编译 final 后，两个基础会话的 stdout、stderr、SVG 六份字节均与固定样本一致。

重新运行第一轮探针，无法转成字符串的异常不再中断激活，伪造前缀的普通异常按激活失败报告，import-only 包可用，两个入口精确拒绝复合图形解组。新增带空格、中文、井号和百分号的绝对路径及 file URL 验证。另测降级另存后严格读入失败，检查当前树、保存点、路径和撤重历史均未受损。B 版双入口分别对照固定字节与单包语义断言。见[判据和提交记录](INTEGRATION.md)。

根项目 npm audit 返回 0 条已知漏洞，仅代表本次查询范围与时间。未复跑 VS Code 图形宿主；第一部分的两张截图、异常输入和恢复过程沿用[原始验证记录](README.md#vscode-practice)。深链上逐行比较子树有重复工作，普通课程会话未见功能异常，暂不改变算法。

本轮完整结果见[三方联合验收](INTEGRATION.md)。以下分阶段保留各成员当时的环境与结果。

## Box

2026-12-15，Windows，Node 24.20.0、npm 11.19.0。框架基线 `3dc121e` 有 66 项通过，C-6 后 81 项全部通过、无跳过；类型检查和 55 个生产源文件的架构检查通过。复核命令：

```sh
npm run typecheck
npm run check:architecture
npm test
node --test "dist/tests/plugins/box/*.test.js"
```

[15 项 Box 测试](../tests/plugins/box/) 覆盖部件保护和调序、深拷贝、嵌套、派生 ID 冲突、SVG 往返与降级、属性事务与历史、标签注册与卸载。集成测试用真实 CLI 和单独配置回放 §6.1 B，检查标准错误为空、进程退出码、属性反馈和标签，再读回 8 个元素的 SVG 核对顺序、变换、颜色和标题。

AI 辅助开发中的修正：首次失败读入测试误将 save 路径视为 read 来源，改为先读回原文件再检查失败后的文档、来源和 redo。属性测试改用完整撤销反馈断言，兼容分派器的可空返回类型。

C 独立阶段以替身验证顺序，后续联合测试已覆盖真实标签和双装配。move/undo 沿用框架反馈，不宣称与示例逐字一致。Phase 2 §4 引用的 [Phase 1 §4.4](requirements/phase_cli_1.md) 明确规定复合图形解组错误。P1 修正后，两种入口执行 `ungroup n1` 时均输出 `error: cannot ungroup composite shape: n1`。测试核对完整 stderr、文档与历史不变以及普通嵌套组仍可解组。以下 Phase 1 记录不作为本轮浏览器或交互终端复验。

## Phase 1

检查日期：2026-10-26。记录自动测试、真实终端、浏览器显示与独立检出复现的结果。

## 检查结果

| 检查 | 结果 | 证据 |
| --- | --- | --- |
| 严格类型检查 | 通过 | npm run typecheck |
| 生产代码架构检查 | 通过，43 个源文件 | npm run check:architecture；检查层次、ports 边界、运行时循环、类文件名和 tag/type switch |
| 自动测试 | 55 项通过 | npm test，包含真实 Node 子进程和真实临时文件 |
| 作业第 6 节会话 | 通过 | CliProcess.test.ts；包括两条预期错误、缺 id 警告和保存/读入 |
| 作业第 6.1 节版本 A | 通过 | CliProcess.test.ts；8 个元素，节点内容与 move/undo 正确 |
| 交互终端 | 通过 | 实际 PTY 启动 npm run cli；见 svg>，创建/移动/撤销/显示后 Ctrl-D 正常退出 |
| SVG 浏览器显示 | 通过样例检查 | 流程图、下移节点、嵌套变换原图与读写后图 |
| PlantUML 图 | 本地渲染并浏览器检查通过 | architecture.puml → architecture.svg；中文、模块和依赖箭头显示完整 |
| 干净检出复现 | 通过 | 独立临时检出执行 npm ci、typecheck、架构检查、55 项测试与 demo；工作区干净、示例逐字一致 |

## 自动测试覆盖的关键约束

- [EditorSession.test.ts](../tests/application/EditorSession.test.ts)：编辑单元、快照撤销、失败原子性、redo 分支、I/O 屏障、路径与历史。
- [StatefulHistory.test.ts](../tests/application/StatefulHistory.test.ts)：180 次确定性混合编辑，每步检验不变量、SVG 往返，再逐次完整 undo/redo。
- [SvgDocument.test.ts](../tests/domain/SvgDocument.test.ts)：id、顺序、跨父级分组、循环拒绝、解组、重排与快照。
- [ErrorContract.test.ts](../tests/cli/ErrorContract.test.ts)：逐字检查 Phase 1 指定错误；box 被明确排除。
- [CliProcess.test.ts](../tests/integration/CliProcess.test.ts)：运行真实入口并回放作业会话。
- [SvgCodec.test.ts](../tests/integration/SvgCodec.test.ts)：缺 id 与冲突、变换、Unicode/XML 字符、样式、viewBox、往返和不支持内容。
- [FileDocumentStore.test.ts](../tests/integration/FileDocumentStore.test.ts)：实际文件替换、不可写/不存在目录、符号链接、临时文件清理与失败保留。

自动架构脚本只覆盖当前静态 import 与类声明，不代替设计评审。另外阅读了 Shape/Group 的多态、Command 的副本文档事务、ShapeFactory 的单一类型表，以及 SvgCodec 对 ShapeReader 端口的依赖。

独立检出验证提交：`0e89c6da1229a4f086388466e26b74090eb26fb1`；生产源码树：`09cdd79a692c511be513ff7f102e55e2000a7d55`。安装命令为 `npm ci --no-audit --no-fund`，其余检查均为上表命令；所有退出码为 0。该记录对应上述源码版本；文档整理未改变生产源码。

## 浏览器看到的结果

1. 两节点流程图的蓝色/橙色矩形、中文文字和连线均可见，文字未溢出。
2. `move node2 0 100` 后矩形与文字一起下移；连线是独立图形，保持原坐标，未实现自动吸附端点。
3. 嵌套 translate/scale 的原图和读写后图在样例检查中外观一致，包括白色 End 文字。
4. 本地 PlantUML 图的中文说明、模块和依赖箭头可读，无裁切。

生成示例：[flowchart.svg](../examples/flowchart.svg)。

## 关键修正

- XML 库默认可序列化并重新读入 NUL，但浏览器要求合法 XML；增加字符规则与严格序列化，CR 用字符引用保持往返。
- 直接依赖具体工厂违反了 ports 边界；改为 ShapeReader 接口。
- 直接求世界矩阵的逆会不必要地拒绝共享奇异祖先的分组；改为相对祖先矩阵。
- 实际终端检查发现 undo 的反馈还显示旧操作后的坐标；现改为显示恢复后的属性、父级与顺序。
