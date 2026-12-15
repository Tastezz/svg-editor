# CLI 重构指标

基线 `7fa807626e99f497356d932814ba97c109051168` → 对照 `10dba6cd78658dfcee59be692543f03855644434`。
统计 Git 树中生产 TypeScript 非空物理行，含注释。排除测试、声明、依赖和构建产物。VSCode 单列。
圈复杂度按 TypeScript AST 累加。每个有函数体的函数、方法、访问器或构造器计 1，条件、循环、非默认 case、catch、三元、&&、|| 和 ?? 各加 1。

| 范围 | 基线行数 | 当前行数 | 基线复杂度 | 当前复杂度 | 复杂度增量 |
|---|---:|---:|---:|---:|---:|
| 内核 | 1266 | 1358 | 523 | 552 | 29 |
| 装配处 | 13 | 256 | 3 | 93 | 90 |
| 插件 | 0 | 284 | 0 | 104 | 104 |
| CLI 合计 | 1279 | 1898 | 526 | 749 | 223 |
| VSCode | 0 | 88 | 0 | 23 | 23 |

| 文件 | 职责 | 范围 | 行数 | 复杂度 |
|---|---|---|---:|---:|
| `src/application/EditorSession.ts` | 文档会话、保存点与历史管理 | 内核 | 61 | 21 |
| `src/application/RegistrationError.ts` | 标识重复注册和清单不匹配，供宿主区分插件异常 | 内核 | 6 | 1 |
| `src/application/Registry.ts` | 校验、提交和撤销插件注册 | 内核 | 82 | 45 |
| `src/application/commands/AddToCommand.ts` | AddTo 编辑命令 | 内核 | 9 | 2 |
| `src/application/commands/BackCommand.ts` | Back 编辑命令 | 内核 | 8 | 2 |
| `src/application/commands/CreateCommand.ts` | Create 编辑命令 | 内核 | 15 | 3 |
| `src/application/commands/DeleteCommand.ts` | Delete 编辑命令 | 内核 | 8 | 2 |
| `src/application/commands/EditCommand.ts` | Edit 编辑命令 | 内核 | 35 | 13 |
| `src/application/commands/FrontCommand.ts` | Front 编辑命令 | 内核 | 8 | 2 |
| `src/application/commands/GroupCommand.ts` | Group 编辑命令 | 内核 | 9 | 2 |
| `src/application/commands/MoveCommand.ts` | Move 编辑命令 | 内核 | 9 | 2 |
| `src/application/commands/ScaleCommand.ts` | Scale 编辑命令 | 内核 | 8 | 2 |
| `src/application/commands/SetCommand.ts` | Set 编辑命令 | 内核 | 27 | 10 |
| `src/application/commands/UngroupCommand.ts` | Ungroup 编辑命令 | 内核 | 8 | 2 |
| `src/application/factories/ShapeFactory.ts` | 按类型创建图形与读回 SVG | 内核 | 35 | 18 |
| `src/application/history/CommandHistory.ts` | 维护撤销重做栈 | 内核 | 32 | 9 |
| `src/application/ports/DocumentCodec.ts` | 文档编解码端口 | 内核 | 9 | 0 |
| `src/application/ports/DocumentStore.ts` | 文档存储端口 | 内核 | 4 | 0 |
| `src/application/ports/Extensions.ts` | 扩展接口与生命周期契约 | 内核 | 55 | 0 |
| `src/application/ports/ShapeInput.ts` | 图形输入结构 | 内核 | 9 | 0 |
| `src/application/ports/ShapeReader.ts` | 图形读回端口 | 内核 | 5 | 0 |
| `src/cli/CommandArguments.ts` | 命令参数校验 | 内核 | 17 | 11 |
| `src/cli/CommandDispatcher.ts` | 分词与命令分派 | 内核 | 24 | 7 |
| `src/cli/Repl.ts` | 交互与脚本输入输出 | 内核 | 24 | 8 |
| `src/cli/ShowRenderer.ts` | 格式化图形详情 | 内核 | 10 | 5 |
| `src/cli/Token.ts` | 保存词元和引号信息 | 内核 | 5 | 3 |
| `src/cli/Tokenizer.ts` | 解析命令行 | 内核 | 35 | 16 |
| `src/cli/TreeRenderer.ts` | 输出结构树与标签 | 内核 | 29 | 18 |
| `src/domain/contracts/ShapeElement.ts` | 图形输出结构 | 内核 | 7 | 0 |
| `src/domain/model/Circle.ts` | Circle 图形模型 | 内核 | 28 | 12 |
| `src/domain/model/DocumentSnapshot.ts` | 深拷贝与恢复 | 内核 | 6 | 2 |
| `src/domain/model/Ellipse.ts` | Ellipse 图形模型 | 内核 | 30 | 13 |
| `src/domain/model/Group.ts` | 组合容器 | 内核 | 45 | 26 |
| `src/domain/model/Line.ts` | Line 图形模型 | 内核 | 30 | 13 |
| `src/domain/model/Numeric.ts` | 数值约束 | 内核 | 26 | 10 |
| `src/domain/model/Rect.ts` | Rect 图形模型 | 内核 | 32 | 13 |
| `src/domain/model/Shape.ts` | 形状基类与公共属性 | 内核 | 115 | 53 |
| `src/domain/model/SvgDocument.ts` | 画布、索引与结构约束 | 内核 | 161 | 68 |
| `src/domain/model/Text.ts` | Text 图形模型 | 内核 | 30 | 12 |
| `src/domain/model/Transform.ts` | 仿射变换 | 内核 | 45 | 15 |
| `src/domain/model/XmlValue.ts` | XML 字符校验 | 内核 | 13 | 11 |
| `src/host/BuiltinCommands.ts` | 装配原有命令与帮助信息 | 装配处 | 67 | 35 |
| `src/host/PluginLoader.ts` | 解析配置、模块和清单 | 装配处 | 117 | 45 |
| `src/host/assemble.ts` | 连接默认实现与注册表 | 装配处 | 20 | 3 |
| `src/host/b-cli.ts` | 静态装配可选插件并启动 REPL | 装配处 | 29 | 3 |
| `src/infrastructure/fs/FileDocumentStore.ts` | 文件读取与原子保存 | 内核 | 29 | 9 |
| `src/infrastructure/svg/SvgCodec.ts` | SVG 与领域树转换 | 内核 | 131 | 70 |
| `src/infrastructure/svg/SvgNumbers.ts` | SVG 数值转换 | 内核 | 8 | 3 |
| `src/infrastructure/svg/SvgTransformParser.ts` | 解析 SVG 变换 | 内核 | 36 | 18 |
| `src/main.ts` | 启动 REPL 与选择装配方式 | 装配处 | 23 | 7 |
| `src/plugins/box/Box.ts` | 维护复合图形及必要部件 | 插件 | 47 | 24 |
| `src/plugins/box/BoxAttributeHandler.ts` | 转发矩形填充和标题修改 | 插件 | 28 | 8 |
| `src/plugins/box/BoxProvider.ts` | 构造和读回复合图形 | 插件 | 33 | 8 |
| `src/plugins/box/BoxTreeDecorator.ts` | 追加复合图形类型标签 | 插件 | 7 | 4 |
| `src/plugins/box/index.ts` | box 模块入口 | 插件 | 12 | 1 |
| `src/plugins/dir/DirCommand.ts` | 排序并格式化启动目录 | 插件 | 23 | 14 |
| `src/plugins/dir/DirectoryReader.ts` | 定义目录读取接口 | 插件 | 7 | 0 |
| `src/plugins/dir/NodeDirectoryReader.ts` | 适配 Node 目录项 | 插件 | 11 | 4 |
| `src/plugins/dir/index.ts` | dir 模块入口 | 插件 | 9 | 1 |
| `src/plugins/modified-star/ModifiedStar.ts` | 比较保存点子树并追加星号 | 插件 | 15 | 11 |
| `src/plugins/modified-star/index.ts` | modified-star 模块入口 | 插件 | 8 | 1 |
| `src/plugins/shapes/BuiltinShape.ts` | 原有图形参数及 SVG 读回 | 插件 | 28 | 15 |
| `src/plugins/shapes/index.ts` | shapes 模块入口 | 插件 | 24 | 7 |
| `src/plugins/stats/StatsCommand.ts` | 深度优先统计叶子和容器 | 插件 | 24 | 5 |
| `src/plugins/stats/index.ts` | stats 模块入口 | 插件 | 8 | 1 |
| `vscode-extension/src/SvgDocumentSymbolProvider.ts` | 提供 SVG 文档大纲 | VSCode | 18 | 7 |
| `vscode-extension/src/SvgFileDecorationProvider.ts` | 提供 SVG 文件标记 | VSCode | 15 | 5 |
| `vscode-extension/src/SvgOutlineParser.ts` | 解析 SVG 大纲层次 | VSCode | 43 | 10 |
| `vscode-extension/src/extension.ts` | 注册 VS Code 扩展能力 | VSCode | 12 | 1 |
