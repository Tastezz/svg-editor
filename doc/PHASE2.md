# Phase 2 CLI 插件框架

本阶段从 final 开始，把六种图形的构造移入 src/plugins/shapes，把命令表移入 src/host/BuiltinCommands.ts。运行时内核按注册表调用。前后依赖图见 [Phase 1](architecture.puml) 和 [Phase 2](phase2.puml)。[组员接入指南](PLUGIN-GUIDE.md) 提供可以复制验证的最小包。

## 运行与装配

Node 24 下先执行 npm ci 和 npm run build。默认启用原有命令和图形。根配置依次启用 stats、dir、box、modified-star。

| 命令 | 行为 |
|---|---|
| node dist/src/main.js | 读取项目根目录 plugins.config.json，与启动目录无关 |
| node dist/src/main.js --config path/to/config.json | 指定另一份配置，路径相对于启动目录 |
| node dist/src/host/b-cli.js | 静态注册四个可选包，支持 --disable=box 等开关 |
| node dist/src/main.js --code | 保留空代码集合，用于 final 回归 |
| npm run metrics -- final HEAD | 从两个 Git 提交生成 [文件职责、行数和圈复杂度](../docs/metrics/README.md) |

配置示例适用于已经安装下述包的工作区。

```json
{
  "plugins": [
    { "module": "./dist/src/plugins/count-demo", "options": {} },
    { "module": "@svgframe/optional", "enabled": false }
  ]
}
```

plugins 必须是数组。module 是非空字符串，enabled 可省略且默认启用，options 是传入 activate 第二个参数的对象，默认值为 {}。PluginLoader 先检查完整结构，结构或 JSON 无效时输出 `error: invalid plugin config`，仅保留默认能力。按数组顺序逐项执行，禁用项跳过解析。相对路径以配置文件所在目录为基准，路径入口通过 createRequire 保留文件、目录及 main 解析。包名与子路径使用 import-meta-resolve 的 moduleResolve，以配置文件 URL 为父级，按 ESM import 条件解析 exports。仅入口解析阶段的模块缺失报告 plugin not found，插件内部依赖失败报告 plugin failed to activate。推荐 ESM 包使用 type=module 和 main=index.js。运行时动态导入解析出的文件，取最近的 package.json 作为清单。代码装配由组合根直接传入实现与同一份清单。两种方式均经 PluginLoader.activate 和 Registry.install。

## 扩展点清单

接口均在 src/application/ports/Extensions.ts。实现缺少必要方法、注册名为空或含空白时拒绝本次激活。下表中用例见 tests/plugins/Extensions.test.ts，实现按职责归属列出。

| 接口与类别 | 调用位置与职责 | 已有实现和禁用行为 | 失败处理 |
|---|---|---|---|
| ShapeProvider / shapes | src/application/factories/ShapeFactory.ts 的 create、fromSvg、created 负责创建、读回与创建提示 | BuiltinShape 提供 rect、circle、ellipse、line、text、g。BoxProvider 创建并读回 box。缺少特化插件时按 SVG 原标签读回 | 未注册类型报 unknown shape type。提供器改变 ID、读回失败或重复 ID 都拒绝提交 |
| Command / commands | src/cli/CommandDispatcher.ts 的 dispatch 按名字查找并调用 run。src/host/BuiltinCommands.ts 的 help 读取 syntax | 原有命令表、StatsCommand、DirCommand。注销后 help 移除该项 | unknown command 或 invalid command output。run 抛错由 REPL 报告后继续 |
| TreeDecorator / decorators | src/cli/TreeRenderer.ts 的 render 对画布、子树根及后代调用 label | BoxTreeDecorator 和 ModifiedStar。无装饰器时保持 Phase 1 字节输出 | 返回非字符串或多行则报 invalid tree label |
| AttributeHandler / attributes | src/application/commands/SetCommand.ts 的 apply 查询 handles 并在编辑草稿调用 apply | BoxAttributeHandler 转发 fill 和 label。无命中时 Shape.set 使用已有白名单 | 多个命中报 ambiguous attribute，处理失败丢弃草稿。未支持属性报 unknown attribute |

## 架构决策

### ADR 1 · 注册时机与撤销

清单 name 标识插件，contributes 按 commands、shapes、attributes、decorators 描述名称数组，缺省类别为空集。PluginContext.register 只写入本次激活的暂存表。同步或异步 activate 完成后关闭上下文，再校验类别和名称集合。异步等待后复查重名，避免覆盖并发提交。校验通过后一次提交，Registry.install 返回的注销函数仅移除这批条目，可以重复调用。PluginLoader.unload 按逆序注销该加载器装入的可选包。保证范围限于注册表，插件自行引起的外部副作用须由插件管理。

| 失败 | 标准错误输出 |
|---|---|
| 入口解析失败 | `error: plugin not found: <module>` |
| 缺少默认导出 | `error: plugin has no default export: <module>` |
| 声明与实际不符 | `error: plugin manifest mismatch: <name> (declared: …, registered: …)` |
| 激活、模块求值或内部依赖失败 | `error: plugin failed to activate: <name> (<reason>)` |
| 同类重名 | `error: duplicate registration: <category>/<name>` |

出错包的全部暂存项丢弃，先前成功的包保留，继续处理后续项。

### ADR 2 · 属性修改和历史

handles 是同步只读判断，多个命中直接拒绝，避免依赖安装顺序。唯一命中者获得草稿中的目标 Shape，使用公开方法修改子部件。EditCommand.execute 在快照副本执行、验证并记录修改前后状态。只有成功后 CommandHistory.execute 才追加一条记录并清空 redo。抛错不走默认处理。撤销和重做直接恢复快照。

### ADR 3 · 读回与降级

ShapeFactory.fromSvg 以 data-kind 查找特化提供器，同时要求 svgTag 匹配。缺少特化提供器时按普通标签构造并保留元数据。已匹配但结构无效时由提供器抛错，EditorSession.read 在完整解码验证通过后才更换文档。SvgCodec 先对整份 SVG 查重。创建时 SvgDocument.add 预检整棵新子树。

### ADR 4 · 标签与保存点

ModifiedStar 按内容相对最近一次成功保存或读入判断变化。init 建立空画布基准。新节点立即标记，祖先随子树内容变化，撤销回保存点后消失。EditorSession 仅保存通用基准，标签状态由各装饰器实例维护。渲染器按实际注册顺序拼接非空结果，每项前一个空格。先注册 box 后注册 modified-star，实际组合输出 `(box) *`。

### ADR 5 · 配置目录与 ESM 包名

Node 24.22.3 默认运行方式下，原生 import.meta.resolve 的第二个父 URL 参数未生效。createRequire 能从配置文件解析目录入口，却按 require 条件选择包导出。保留现有路径行为，宿主仅在 PluginLoader 引入 MIT 许可的 import-meta-resolve 4.2.0，以配置文件 URL 解析包名和导出子路径，使用 node、import 默认条件。未另写 exports 算法，未承诺复现自定义条件或加载钩子。锁文件固定版本和完整性；该包无生产传递依赖。

## Box

[插件包](../src/plugins/box/) 在一次激活中声明和注册三个扩展，不更改共享入口、内核或既有插件：

| 注册项 | 行为 |
|---|---|
| shapes / box | BoxProvider 接收四个数值和标题，构造完整子树。矩形默认填充 #4a90d9，标题起点为 (x+20, y+h/2+5)，是创建模板而非字体测量或持续布局。 |
| attributes / box-attributes | BoxAttributeHandler 只匹配 Box 的 fill 和 label，分别调用矩形的 fill 和文本的 text setter，并返回执行与恢复摘要。按 ADR 2 在草稿中执行，每条 set 只记一次历史；未命中走原属性路径。 |
| decorators / box-type-label | BoxTreeDecorator 只给非根的带 box 标记的 g 返回 (box)。Box 摘要不展示 data-kind，但保留样式与变换。标签由渲染器按注册顺序拼接，先注册 box 再注册星号时显示 (box) *。 |

### ADR C1 · 必要部件与克隆

Box 继承 Group。用直接子节点的派生 ID 和类型确定 `<id>-rect`（Rect）与 `<id>-label`（Text），不依赖数组下标。保留额外子树。文档挂接前检查整棵子树的 ID 冲突。禁止解组和拆走必要部件；同一容器内 insert 仅在重排对应节点期间允许 remove，结束或抛错都解除该例外。整棵删除不拆分子树。

历史快照调用 clone，不能继承返回普通 Group 的实现。Box 逐个深拷贝子节点，按原顺序重建并重新绑定必要部件，再复制样式和变换。撤销、重做后的属性处理仍能识别 Box。

### ADR C2 · 读回边界

跨模式编辑时仍保留 data-kind。未装插件的普通组没有部件保护；删除标题或矩形再保存会使该文件不满足严格读回条件。再次启用插件后拒绝整个读入，保留编辑中的文档、保存点、来源及历史。不删除元数据，不自动补件。见[另存建议](QUICKSTART.md#box)。

沿用 ADR 3。保存为带 `data-kind="box"` 的 g。已安装时接收递归解码的子节点，不用创建模板覆盖用户数据；缺件、错名、错类型或容器含直接非空文本均拒绝整个读入。重复 ID 由 SVG 解码器拒绝。没有插件则按 g 保留元数据及子树，不提供部件保护或属性转发。注销只移除注册项，不转换已打开文档的实例。

见 [Box 专项验证](VALIDATION.md#box) 和[联合验收](INTEGRATION.md)。

## 框架节点验证与 AI 协作记录

以下保留 A 交付时的历史记录。最新状态见[联合验收](INTEGRATION.md)。

- Windows、Node 24.24.0。基线 55 项中 54 项通过，一项创建文件符号链接被系统拒绝。检查后将普通文件替换拆为独立用例，仅在 Windows 创建链接返回 EPERM 时跳过链接测试。重构后 npm test 共 66 项，65 项通过、1 项跳过。类型检查、50 个源文件的架构检查与流程图 demo 通过。
- tests/fixtures/final 的标准输出、标准错误和 SVG 从原始 final 编译结果生成。tests/integration/Compatibility.test.ts 在独立临时目录用两种装配重放基础会话和流程图 A，逐字节比较三类输出。tests/plugins/Loader.test.ts 验证包名、相对路径、四类失败、重复、回滚、重载和并发。
- 在独立工作目录从接入指南提取 count 示例并编译。未在源码中导入示例时通过配置加载，随后按指南静态导入并重新编译。两次 help、init、create g a、count 输出完全一致，最后一行都是 1。
- AI 参与接口草拟、代码、测试和文档。检查 Phase 1 的 EditCommand 后复用原有草稿事务。核对课程 §6.1 后补上复合图形创建提示与属性撤销反馈。用真实依赖导入失败用例区分入口不存在和模块内部错误。以上为自动检查记录，组员审阅与正式联调待完成。
- 本次指标只覆盖框架节点，按 Git 中的实际代码计算。最终合并后对约定的目标提交重跑指标，打标后可用 npm run metrics -- final p2 复核。B、C 的实际插件、流程图 B、新命令双装配和最终 p2 留在小组验收阶段。
