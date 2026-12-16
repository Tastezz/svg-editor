# Lab1 SVG 编辑器

## Phase 2 CLI 插件与联合验收

在仓库根目录使用 Node 24，执行 `npm ci`、`npm run build`。运行 `node dist/src/host/b-cli.js` 使用代码装配，或运行 `node dist/src/main.js --config plugins.config.json` 使用配置装配。两者都加载 stats、dir、box、modified-star。执行 `npm run typecheck`、`npm run check:architecture`、`npm test` 复核。见[联合验收、示例和提交差异](INTEGRATION.md)。

| 扩展接口 | 调用点 | 实现 |
|---|---|---|
| ShapeProvider | ShapeFactory.create / fromSvg | 六种内置图形和 BoxProvider |
| Command | CommandDispatcher.dispatch | 原有命令、StatsCommand、DirCommand |
| AttributeHandler | SetCommand.apply | BoxAttributeHandler 将 fill、label 转发给子部件 |
| TreeDecorator | TreeRenderer.render | BoxTreeDecorator 和 ModifiedStar 依次追加标签 |

根配置示例为 `{"plugins":[{"module":"./dist/src/plugins/box","enabled":true,"options":{}}]}`。模块路径相对配置文件，按数组顺序加载。清单与实际注册不符时回滚本包。属性编辑在草稿中执行，成功才写入一次历史。缺少 box 提供器时按普通组读回，已安装但结构损坏则拒绝读入。新节点和发生变化的祖先标星，撤销回保存点消星。同一行按注册顺序显示 `(box) *`。

目录适配器中，客户端 DirCommand 依赖目标接口 DirectoryReader。NodeDirectoryReader 将被适配者 Node.js readdir 返回的目录项转换为只读记录。测试用 FakeDirectoryReader 替换真实适配器。输入 `dir` 可在初始化前查看启动目录。执行 `init`、`create box n1 120 100 160 60 "开始"`、`stats` 会输出 `rect: 1  text: 1  (total 2, containers 1)`。

[B 部分命令与树标签插件、适配器设计和验收证据](B-PLUGINS.md)

[扩展点清单、装配、配置、ADR 和验证记录](PHASE2.md) · [B、C 接入指南](PLUGIN-GUIDE.md) · [集成候选提交指标](../docs/metrics/README.md)

[重构前 PlantUML](architecture.puml) · [重构后 PlantUML](phase2.puml)

[Box 复合图形插件](PHASE2.md#box) 已加入两种完整装配。[使用示例](QUICKSTART.md#box) · [专项验证](VALIDATION.md#box)

以下为 final 标签对应的 Phase 1 报告。

# Lab1 Phase 1：SVG 编辑器（CLI）

仓库：[Tastezz/svg-editor](https://github.com/Tastezz/svg-editor)。

第二次作业的扩展安装、运行演示、设计分析与验证见[第一部分 · VS Code 插件实践](#vscode-practice)。

实现范围：Phase 1 的六种图形、命令行编辑、撤销重做与 SVG 文件读写。

原始需求：[phase_cli_1.md](requirements/phase_cli_1.md)。运行方法见 [使用指南](QUICKSTART.md)，检查结果见 [验证记录](VALIDATION.md)。

## 架构方案

### 1. 模块划分与职责

图形模型不依赖终端、文件系统或 XML 库。命令组织编辑行为，外部适配器负责读写。main 只组装依赖。

```text
src/
  domain/
    model/          Shape、五种叶子、Group、SvgDocument、快照与值对象
    contracts/      只读图形输出描述
  application/
    commands/       编辑命令：一类一文件
    history/        历史分支、撤销重做与 I/O 屏障
    factories/      唯一图形类型构造入口
    ports/          文件/编码/图形读取接口和输入契约
    EditorSession.ts
  cli/              Tokenizer、分发、REPL、tree/show
  infrastructure/
    svg/            XML 与 SVG 数字/变换语法适配
    fs/             原子文件读写
  main.ts
tests/              domain、application、cli、integration、fixtures、support
examples/           作业会话脚本和 SVG
scripts/            检查与演示等开发工具
```

| 模块 | 职责及实际入口 |
| --- | --- |
| domain | [Shape](../src/domain/model/Shape.ts) 封装公共行为；[Group](../src/domain/model/Group.ts) 管子节点；[SvgDocument](../src/domain/model/SvgDocument.ts) 管画布、树与 id 索引；[DocumentSnapshot](../src/domain/model/DocumentSnapshot.ts) 深拷贝恢复 |
| application | [EditCommand](../src/application/commands/EditCommand.ts) 包装事务；[CommandHistory](../src/application/history/CommandHistory.ts) 管历史；[EditorSession](../src/application/EditorSession.ts) 协调用例与文档路径；[ShapeFactory](../src/application/factories/ShapeFactory.ts) 创建图形 |
| cli | [CommandDispatcher](../src/cli/CommandDispatcher.ts) 解析命令入口；Tokenizer 处理引号；REPL 逐行执行；TreeRenderer/ShowRenderer 排版，不实现图形算法 |
| infrastructure | [SvgCodec](../src/infrastructure/svg/SvgCodec.ts) 经端口构造/读取模型；[FileDocumentStore](../src/infrastructure/fs/FileDocumentStore.ts) 处理文件与替换 |
| main | 创建具体工厂和适配器，注入 Session 与 REPL |

PlantUML 组件图（[源文件](architecture.puml)）：

![架构组件图](architecture.svg)

### 2. 设计模式如何落地

**Command 是编辑入口。** create/delete/move/scale/set/group/ungroup/addto/front/back 各有一个命令类。基类在副本文档上执行具体操作，通过验证后才提交结果；历史只在成功后入栈。一次 group 涉及多个节点，仍只有一个命令对象和一个撤销单元。

**Composite 统一图形和容器。** Rect/Circle/Ellipse/Line/Text 与 Group 共享 Shape 接口，几何操作由对象多态完成。Group 用自身矩阵整体移动；缩放递归处理后代的几何与矩阵平移量。公共样式保存在相应元素上，不把组的 fill 强行写进每个子图形。

**Memento 辅助精确撤销。** 每条成功命令保存前后模型深拷贝，undo/redo 恢复类实例、父链、id 索引和顺序。没有用 JSON 丢掉原型，也没有用反向浮点运算猜原值。代价是每条历史 O(n) 内存，适合本阶段的小文档，未来大图可改差量历史。

**工厂与适配器隔离变化。** CLI create 和 SVG 导入复用同一图形工厂。SvgCodec 只依赖 ShapeReader 端口，不导入具体工厂；文件系统也通过端口注入。序列化消费对象产生的只读描述，不再复制一份 switch(tag)。这些描述是传输契约，真正可编辑的模型仍由封装字段与行为的类构成。

仅保留两处命令/图形名称分派，并明确登记后续重构：

| 位置 | 当前实现 | 后续待重构 |
| --- | --- | --- |
| D1 CommandDispatcher | 命令名到入口的内置注册表 | 从命令提供者收集定义 |
| D2 ShapeFactory | 六种类型的内置构造与导入 schema | 改为 ShapeProvider 提供能力 |

本阶段未实现动态插件或 box。SVG 数字、变换、引号属于语法解析，不承担图形类型分派。

### 3. 依赖方向规则

| 发起模块 | 可以依赖 | 原因 |
| --- | --- | --- |
| domain | domain 与语言标准能力 | 模型不受交互和存储影响 |
| application | application、domain | 组织用例，对外部能力只声明端口 |
| cli | cli、application、domain 公开查询、终端标准库 | 负责交互，不能访问具体 fs/XML 适配器 |
| infrastructure | infrastructure、application/ports、domain、外部库 | 外部实现朝内核接口适配 |
| main | 各模块公开入口 | 唯一组装位置 |

禁止领域层反向依赖外层，禁止 application 导入 cli/infrastructure，禁止 cli 直接操作文件；不允许运行时循环依赖。Composite 中父子类型的相互引用不产生运行时循环。

`npm run check:architecture` 检查静态导入、ports 边界、运行时循环、类文件名及 tag/type switch；类职责与多态实现另外通过代码审查确认。

### 4. 变化点假设

| 可能的变化 | 已留出的部分 | 暂不实现的部分及原因 |
| --- | --- | --- |
| 新增图形/box | Shape 多态、唯一工厂、统一容器语义 | 插件加载和提供者发现不属于 Phase 1 |
| 新交互入口 | Command/Session 不依赖终端 | 没有 GUI 或 agent 服务需求 |
| 换存储或文件编码 | DocumentStore/DocumentCodec/ShapeReader 端口 | 不加数据库与云存储 |
| 图形/历史变大 | 快照封装在命令和模型之间 | 小文档优先保证恢复正确，暂不做差量历史 |
| 外部 SVG 更复杂 | XML/变换语法集中在适配器 | 不声称实现完整 SVG 标准，未知内容明确失败 |

### 5. 已确定的实现语义与边界

- id 全局唯一、区分大小写；导入补号前先收集全文件显式 id。
- 失败编辑、失败读取/保存不改文档、路径、历史和 I/O 屏障；保存先写同目录临时文件再替换。
- 成功 init/read/save/canvas 修改清空并锁住历史；查询与失败命令不影响历史，下一条成功编辑才解禁。
- 保留变换矩阵；换父级时用相对矩阵补偿，不能默默丢掉 transform。
- 默认样式保持省略；文本是子文本；XML 字符和 CR 的往返另有校验。
- front/back 仅调整同级顺序，front 对应后绘制的末尾。

跨父级 group、init/canvas 单参数、默认保存路径及无文档 help 的实现约定见 [DECISIONS.md](DECISIONS.md)，均有对应测试。支持范围和限制见 [COMPATIBILITY.md](COMPATIBILITY.md)。

## 过程记录

开发过程中对方案与代码的主要检查和修正如下。

| 阶段 | 问题或讨论 | 如何确认与处理 |
| --- | --- | --- |
| 需求 | box 虽有完整示例，但明确是后续阶段 | 从本阶段排除，create box 保持 unknown shape type |
| 工具链 | 需要保证本地可复现，避免依赖全局 TypeScript | 使用已有 Node 24、项目依赖与锁文件，先编译后运行 |
| SVG 变换 | 直接把 transform 烘焙进坐标还会涉及字形、描边与样式继承 | 先做矩阵/XML 实验，选择保留矩阵；浏览器对照样例验证 |
| 图形树 | 仅改变父引用会使图形在带变换的容器中跳位 | 加相对矩阵补偿，测试跨父级 group/addto/ungroup；共享奇异祖先也不必求世界逆矩阵 |
| 原子性 | 只预检参数无法覆盖递归过程中途溢出 | Command 在副本中执行；溢出测试确认原文档与历史完全不变 |
| 依赖自查 | SvgCodec 最初直接依赖具体 ShapeFactory，违反 ports 规则 | 抽出 ShapeReader 与中立输入契约，自动和人工复查依赖 |
| XML 边界 | XML 库默认接受 NUL，库自身 round-trip 成功不代表浏览器可读 | 依据 XML 1.0 补字符校验、严格序列化和 CR 引用，加入回归测试 |
| 终端试用 | undo 状态已恢复，反馈却还显示旧操作后的坐标 | 改为显示恢复后的属性、父级和索引，并补断言 |
| 完整验收 | 单测不足以证明用户入口可用 | 真实进程回放两段作业会话，真实文件读写，实际 PTY、浏览器及独立检出复现 |

上述开发阶段与修正保留在仓库的分步 Git 提交中。

## 一致性自查

**模块划分。** 生产代码按 domain/application/cli/infrastructure/main 落地。相对初始草案，增加了 `tests/cli` 与 `tests/support` 以放分词/REPL 测试和端口替身；增加 scripts 放开发检查工具。ShapeInput 最初放在 factories，依赖复核后移到 ports。这些修订已记录。

**依赖方向。** 当前 43 个源文件检查通过。抽样看 CreateCommand 只调用模型/工厂；Shape/Group 不依赖终端和 XML DOM；SvgCodec 只导入 application/ports；具体对象都在 main 组装。当前未发现违反已声明方向的依赖。

检查脚本覆盖静态导入与结构规则，不能自动证明所有设计合理；还另外检查了两处分派及类职责。文件中可编辑实体是有行为的类，传输接口不承担领域操作。

## 质量保证手段

实际验证记录见 [VALIDATION.md](VALIDATION.md)，逐项证据见 [ACCEPTANCE.md](ACCEPTANCE.md)。

1. **55 项自动测试**覆盖六种图形、树结构、全部编辑的撤销粒度、失败原子性、redo 分支、I/O 屏障、错误措辞与文件往返。
2. **180 次确定性混合编辑**逐步验证不变量与 SVG 往返，再完整 undo/redo，补充单条命令用例。
3. **真实 CLI 与文件系统**回放作业第 6 节和 6.1 节版本 A；文件失败场景检查原文件、当前文档和历史。
4. **浏览器可见效果**检查流程图、容器移动、嵌套变换前后和本地渲染的 PlantUML 图。
5. **独立干净检出**运行安装、类型检查、架构检查、测试和 demo；生成示例与提交的 SVG 一致，检出工作区仍干净。

以上验证覆盖 Phase 1 功能和文档列出的 SVG 子集；未支持的 SVG 内容会明确报错。

### 复现命令

```sh
npm ci
npm run typecheck
npm run check:architecture
npm test
npm run demo
npm run cli
```

架构图由本地 PlantUML 1.2026.9 渲染，已提交 SVG。核心编辑器只依赖 Node；重新渲染图时可设置本地 `PLANTUML_JAR`、`JAVA_BIN` 后运行 `npm run render:architecture`。

<a id="vscode-practice"></a>

## Phase 2 第一部分 · VS Code 插件实践

本部分以 `final`（`7fa8076`）为基准。扩展、示例和测试都在 [vscode-extension/](../vscode-extension/)，扩展有独立的 npm 锁文件。CLI 的源码与统计范围沿用 Phase 1。

**实现前的观察。** 在没有加载本扩展的 VS Code 1.149.1 中，用首期的 `TreeRenderer.ts` 副本打开原生大纲，能看到类和它的 `render`、`append` 方法。点击 `render` 后，状态栏显示第 5 行、第 3 列。将方法改为 `renderOutlineProbe`，保存前大纲与面包屑便已更新。同一窗口以文本方式打开首期的 `flowchart.svg`，语言模式是 XML，大纲提示 `No symbols found in document 'flowchart.svg'`。

### 安装与启动

1. 准备桌面版 VS Code 1.96 或更高的 1.x 版本、Node.js 24 和 npm。在仓库根目录运行以下命令。

   ```sh
   cd vscode-extension
   npm ci
   npm run build
   ```

2. 在 VS Code 选择「文件 → 打开文件夹」，打开 **vscode-extension** 这一级目录。若显示「Restricted Mode」，核实目录后通过「Manage → Trust」信任当前项目。按 **F5** 或选择「Run → Start Debugging」，运行「SVG Lab · 启动示例」。修改 TypeScript 源码后，重新编译并重启调试会话。
3. 切换到标题含 **[Extension Development Host]** 和 **demo** 的新窗口。在 macOS 上可从「Window」菜单选择它。若左边没有文件列表，按 **⇧⌘E** 显示 Explorer。对照 `example.svg`、`notes.txt` 和目录 `folder.svg`，确认「Explorer: Decorations: Badges」已开启。
   打开 `example.svg`，再展开左下角的「Outline」。[示例工作区设置](../vscode-extension/demo/.vscode/settings.json)让此目录中的 SVG 默认以源码打开，避免点击大纲时切回图片预览。若之前已打开图片预览，关闭该标签页并重新打开文件。
4. 依次展开 `svg → g#flow → g#step`，点击 `rect#start`。光标应跳到示例第 4 行的 `rect`；下一行的 `text` 没有 id。将 `start` 改为 `end`，暂不保存，观察名称更新。删去最后的 `</svg>`，再撤销这次删除，观察大纲清空、恢复。关闭示例时可放弃这几次试改。

### 宿主如何调用扩展

VS Code 负责打开工作区、维护文本缓冲区、渲染 Explorer 与 Outline，并根据符号范围移动光标。扩展在 `onStartupFinished` 激活，在 [activate](../vscode-extension/src/extension.ts) 中分别调用 `window.registerFileDecorationProvider` 和 `languages.registerDocumentSymbolProvider`；两项注册的返回值放入 `context.subscriptions`，由宿主在扩展停用时清理。

| 使用动作 | 宿主请求 | 扩展返回 |
| --- | --- | --- |
| 展开示例目录 | Explorer 以条目的 URI 调用 `provideFileDecoration` | 文件提供器检查扩展名与文件类型，仅为 SVG 文件提供 `[]`。宿主把徽标绘制在名称旁。 |
| 打开或编辑 SVG 源码 | 语言服务用当前 `TextDocument` 调用 `provideDocumentSymbols` | 提供器读取缓冲区并返回 `DocumentSymbol[]`；每个符号的 `children` 保留直接子元素的源码顺序。 |
| 点击大纲节点 | Outline 使用选中符号的范围 | `range` 覆盖元素，`selectionRange` 指向起始标签名。编辑器已有导航所需的数据。 |

### Decorator 与 Adapter

Explorer 文件项在增加徽标后仍表示同一个资源，这是与经典 Decorator 相似的地方。经典对象装饰器实现与被装饰组件相同的接口，持有组件对象，并在转发调用时附加行为。本例中，[文件装饰提供器](../vscode-extension/src/SvgFileDecorationProvider.ts) 实现 `FileDecorationProvider`，收到的是资源 URI。宿主持有已注册的提供器，把返回的装饰数据与原文件项组合显示。整个过程中没有包装文件对象或向它转发读取调用。

大纲更直接地体现对象适配器。VS Code 是调用方，要求 `DocumentSymbolProvider` 接口。[符号提供器](../vscode-extension/src/SvgDocumentSymbolProvider.ts) 实现该接口，组合[源码解析器](../vscode-extension/src/SvgOutlineParser.ts)，把解析结果中的树和字符偏移转为 VS Code 的符号、行列范围和选区。文件提供器也做了从文件类型到装饰描述的小型转换；视觉上出现装饰与接口上发生适配是两件可分别验证的事。

### 第一次作业的复用评估

| Phase 1 代码 | 能复用的部分与本次取舍 |
| --- | --- |
| [SvgCodec.decode](../src/infrastructure/svg/SvgCodec.ts) | XML 解析后按元素的父子关系读取这一思路可沿用。CLI 导入会校验命名空间、规范化属性并给匿名元素补 id，再交给形状工厂。源码大纲必须把示例中的匿名元素显示为 `text`。扩展使用 `sax` 严格模式直接解析当前文本，并保留源码偏移。 |
| [ShapeElement](../src/domain/contracts/ShapeElement.ts) 与 [Group](../src/domain/model/Group.ts) | 有序 children 适合表达层级，但已有描述未记录起止位置。画布里某个图形的几何坐标也无法定位到文本第 4 行。扩展单独保存元素及标签名的文本范围。 |
| [TreeRenderer.append](../src/cli/TreeRenderer.ts) | 遍历兄弟节点时保留顺序、逐层访问子节点的结构可以沿用。CLI 输出带树枝的终端字符串。大纲需要一棵宿主可点击的符号树，因此扩展构造嵌套符号，并覆盖 CLI 六种内置形状以外的 SVG 标签。 |

### AI 建议的核查与修正

| 核查项 | 对照与取舍 |
| --- | --- |
| 能否直接从首期模型生成大纲 | 对照 `SvgCodec.decode` 的补 id 逻辑和 `ShapeElement` 的字段，确认模型会丢失匿名状态与位置。用示例的匿名 `text` 和带 id 的 `rect` 检验独立源码解析方案。 |
| 如何识别 SVG 文档 | 在干净的开发宿主中实际打开首期 SVG，状态栏显示 XML。注册选择器改按本地文件名匹配，以兼容默认 XML 模式和自定义语言关联。 |
| 解析库的位置能否直接用作标签起点 | 用注释、emoji、CRLF 和跨行标签检验 `sax` 偏移。它报告的 `startTagPosition` 已越过左尖括号一个 UTF-16 码元。用偏移减一作元素起点，标签名从下一位开始；测试再用这些范围截取原文核对。 |
| 空大纲的宿主测试应该断言什么 | 首轮集成测试要求命令结果严格等于 `[]`，在损坏 XML 时失败。解析器确实返回空数组，但 VS Code 1.149.1 将无符号的命令结果返回为 `undefined`。保留解析单测对空数组的断言，在宿主层验证“没有符号”，随后修复 XML 并再次检查完整层级。 |

### 如何复验

在 `vscode-extension` 目录运行 `npm run typecheck` 和 `npm test`。后者依次编译、运行解析单测，并打开隔离的桌面开发宿主做集成测试。宿主测试使用示例目录的临时副本；它在 macOS 优先使用已安装的标准路径 VS Code，也可用环境变量 `VSCODE_EXECUTABLE_PATH` 指定本机可执行文件。没有指定且找不到本机版本时，测试工具会下载 VS Code 至扩展子目录的 `.vscode-test/`。仅运行解析测试可用 `npm run test:unit`。

复核首期 CLI 时，回到仓库根目录执行 `npm ci`、`npm run typecheck`、`npm run check:architecture` 和 `npm test`。

### 验收结果与真实截图

2026-12-10，在 macOS、Node.js 24.22.1、npm 11.19.1、VS Code 1.149.1 上完成以下验证。

| 检查 | 实测结果 |
| --- | --- |
| 扩展类型与解析 | 类型检查通过。[3 项解析测试](../vscode-extension/test/parser.test.cjs)通过，覆盖有序嵌套、匿名节点、源码范围、未完成的 XML 及修复；含自闭合标签、CRLF、emoji、注释和 CDATA。 |
| 真实扩展宿主 | [4 组集成验证](../vscode-extension/test/host.cjs)通过。仅 SVG 文件获得徽标；原生符号命令返回正确层级和源代码范围；未保存的 id 改动可见；缺失闭合标签末尾时无符号，修复后恢复。操作前后，磁盘上的示例字节相同。 |
| 首期 CLI 回归 | 类型检查通过；架构检查通过，覆盖 43 个源文件；55 项自动测试全部通过。 |
| 干净副本 | 在临时目录仅复制扩展的版本控制文件，用锁文件和本机包缓存执行 `npm ci --offline`，随后类型检查、构建和 3 项解析测试再次通过。 |

**A.1 文件标记。** 开发宿主中打开的是 `notes.txt`。Explorer 的 `example.svg` 右侧已有 `[]`，同后缀目录 `folder.svg` 和普通文件均无徽标。

![开发宿主 Explorer 中只有 example.svg 带方括号徽标](images/vscode-svg-badge.png)

**A.2 大纲定位。** 在原生 Outline 点击 `rect#start` 后，编辑器定位到第 4 行第 8 列。左侧可见两级分组和匿名的 `text`，面包屑也显示当前路径。在此窗口将 id 改名后，保存前便可看到 `rect#end`。撤销改名后，删去第 9 行闭合标签末尾的 `>`，大纲提示 `No symbols found in document 'example.svg'`。撤销删除后 `rect#start` 自动恢复。

![原生大纲选中 rect#start，编辑器定位到第 4 行第 8 列](images/vscode-svg-outline.png)

## Phase 2 第三部分 · dsh 项目便签与待办管理

在多个项目和智能体会话之间切换时，开发者可以在 DeepSeek Harness 的便签面板中按项目记录设计决策、跟踪待办，并通过搜索找回已完成的任务。

- [独立源码仓库与测试](https://github.com/miaomeng1/dsh-sticky-notes) · [npm 安装包](https://www.npmjs.com/package/@miaomeng1/dsh-sticky-notes) · [面板截图](https://github.com/miaomeng1/dsh-sticky-notes/blob/main/demo/board.png)
- 课程版基于 [Saiful Pantho 的 Sticky Notes](https://github.com/Saifulpantho/deepseek-harness-sticky-notes) 0.3.1 二次开发，沿用 GPL-2.0-only 许可。改进包括快捷筛选、搜索折叠的已完成任务、中文输入法兼容和防重复提交。

### 安装与启动（任选一种）

**日常使用 · DSH 桌面端**

1. 打开 DeepSeek Harness，进入「插件」页面，选择安装插件。
2. 在 npm 包名输入框粘贴 `@miaomeng1/dsh-sticky-notes`。务必保留 `@miaomeng1/`，否则会匹配到其他作者的同名插件。输入框只填包名。
3. 确认安装并启用，按提示重启 DSH，在侧栏打开「便签」。可新建一条便签再重启，验证入口和内容是否保留。

macOS 的 DSH 0.3.0-rc.2 已确认安装记录。Windows 可尝试相同步骤，桌面端重启恢复及 Windows 真机效果尚待验证。

**临时演示 · Web 面板**

先安装带 npm 的 Node.js 和 DeepSeek Harness。macOS 在终端运行已发布版本，首次提示安装时输入 `y`。

```sh
npx @miaomeng1/dsh-sticky-notes@0.4.0-lab.4
```

Windows 上的 lab.4 依赖 Bash。可下载 [新版启动器源码 ZIP](https://github.com/miaomeng1/dsh-sticky-notes/archive/be1115dfd8300f24e859bff33bf201bc793c03db.zip) 并解压，在包含 `package.json` 的目录打开 PowerShell，运行 `node cli.js`。若找不到 DSH，请按 [安装说明](https://github.com/miaomeng1/dsh-sticky-notes/blob/be1115dfd8300f24e859bff33bf201bc793c03db/README.md) 设置 `DSH_BIN`。该源码版本 lab.5 尚未发布到 npm。

浏览器未自动打开时，访问终端显示的本机地址。演示期间保持终端运行，结束时按 Ctrl+C。此方式仅在当前 Web 进程中加载插件。

### 演示步骤

1. 打开「便签」，在「SVG 编辑器」项目中记录一条设计决策，并添加待办「验证大纲定位」。
2. 勾选该任务并折叠「已完成」，搜索「大纲」，确认仍能找到这条任务。
3. 清除筛选并刷新页面，重新打开便签面板，确认记录和完成状态已保存。
