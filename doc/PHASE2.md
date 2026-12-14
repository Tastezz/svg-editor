# Phase 2 CLI 插件框架

本阶段从 final 开始，把六种图形的构造移入 src/plugins/shapes，把命令表移入 src/host/BuiltinCommands.ts。运行时内核按注册表调用。前后依赖图见 [Phase 1](architecture.puml) 和 [Phase 2](phase2.puml)。[组员接入指南](PLUGIN-GUIDE.md) 提供可以复制验证的最小包。

## 运行与装配

Node 24 下先执行 npm ci 和 npm run build。默认启用原有命令和图形。默认的可选插件列表为空。

| 命令 | 行为 |
|---|---|
| node dist/src/main.js | 读取项目根目录 plugins.config.json，与启动目录无关 |
| node dist/src/main.js --config path/to/config.json | 指定另一份配置，路径相对于启动目录 |
| node dist/src/main.js --code | 使用 src/main.ts 的 codePlugins 数组 |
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

plugins 必须是数组。module 是非空字符串，enabled 可省略且默认启用，options 是传入 activate 第二个参数的对象，默认值为 {}。PluginLoader 先检查完整结构，结构或 JSON 无效时输出 `error: invalid plugin config`，仅保留默认能力。按数组顺序逐项执行，禁用项跳过解析。配置路径传给 Node createRequire，按其 resolve 规则解析目录、文件和包，相对路径基于配置所在目录。推荐 ESM 包使用 type=module 和 main=index.js。运行时动态导入解析出的文件，取最近的 package.json 作为清单。代码装配由组合根直接传入实现与同一份清单。两种方式均经 PluginLoader.activate 和 Registry.install。

## 扩展点清单

接口均在 src/application/ports/Extensions.ts。实现缺少必要方法、注册名为空或含空白时拒绝本次激活。下表中用例见 tests/plugins/Extensions.test.ts，实现按职责归属列出。

| 接口与类别 | 调用位置与职责 | 已有实现和禁用行为 | 失败处理 |
|---|---|---|---|
| ShapeProvider / shapes | src/application/factories/ShapeFactory.ts 的 create、fromSvg、created 负责创建、读回与创建提示 | BuiltinShape 提供 rect、circle、ellipse、line、text、g。测试 SpecialGroup 验证复合图形。缺少特化插件时按 SVG 原标签读回 | 未注册类型报 unknown shape type。提供器改变 ID、读回失败或重复 ID 都拒绝提交 |
| Command / commands | src/cli/CommandDispatcher.ts 的 dispatch 按名字查找并调用 run。src/host/BuiltinCommands.ts 的 help 读取 syntax | 原有命令表和测试 Echo。注销后 help 移除该项 | unknown command 或 invalid command output。run 抛错由 REPL 报告后继续 |
| TreeDecorator / decorators | src/cli/TreeRenderer.ts 的 render 对画布、子树根及后代调用 label | 测试 Marker 和固定标签。无装饰器时保持 Phase 1 字节输出 | 返回非字符串或多行则报 invalid tree label |
| AttributeHandler / attributes | src/application/commands/SetCommand.ts 的 apply 查询 handles 并在编辑草稿调用 apply | 测试 Pair。无命中时 Shape.set 使用已有白名单 | 多个命中报 ambiguous attribute，处理失败丢弃草稿。未支持属性报 unknown attribute |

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

建议 B 按内容相对最近一次成功保存或读入判断变化。init 建立空画布基准。新节点立即标记，祖先随子树内容变化，撤销回保存点后消失。EditorSession 仅保存通用基准，标签状态由各装饰器实例维护。渲染器按实际注册顺序拼接非空结果，每项前一个空格。标签策略已用测试装饰器验证，实际插件由 B、C 接入。

## 验证与 AI 协作记录

- Windows、Node 24.24.0。基线 55 项中 54 项通过，一项创建文件符号链接被系统拒绝。检查后将普通文件替换拆为独立用例，仅在 Windows 创建链接返回 EPERM 时跳过链接测试。重构后 npm test 共 66 项，65 项通过、1 项跳过。类型检查、50 个源文件的架构检查与流程图 demo 通过。
- tests/fixtures/final 的标准输出、标准错误和 SVG 从原始 final 编译结果生成。tests/integration/Compatibility.test.ts 在独立临时目录用两种装配重放基础会话和流程图 A，逐字节比较三类输出。tests/plugins/Loader.test.ts 验证包名、相对路径、四类失败、重复、回滚、重载和并发。
- 在独立工作目录从接入指南提取 count 示例并编译。未在源码中导入示例时通过配置加载，随后按指南静态导入并重新编译。两次 help、init、create g a、count 输出完全一致，最后一行都是 1。
- AI 参与接口草拟、代码、测试和文档。检查 Phase 1 的 EditCommand 后复用原有草稿事务。核对课程 §6.1 后补上复合图形创建提示与属性撤销反馈。用真实依赖导入失败用例区分入口不存在和模块内部错误。以上为自动检查记录，组员审阅与正式联调待完成。
- 本次指标只覆盖框架节点，按 Git 中的实际代码计算。最终合并后对约定的目标提交重跑指标，打标后可用 npm run metrics -- final p2 复核。B、C 的实际插件、流程图 B、新命令双装配和最终 p2 留在小组验收阶段。
