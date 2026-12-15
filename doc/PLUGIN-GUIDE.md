# B、C 接入说明

公共接口以 [Extensions.ts](../src/application/ports/Extensions.ts) 为准。完整接入示例见[联合验收](INTEGRATION.md)。插件可以使用 application/ports 和 domain 的公开接口。插件包放在 src/plugins/<包名>/，每个类独立一个文件，默认导出具有 activate 方法的对象。编译后配置指向 dist/src/plugins/<包名>。新增插件只在本包内实现逻辑。

## 先跑一个最小命令

配置中的路径相对配置文件解析，也支持绝对文件路径和 file URL。包名使用 ESM 条件，支持 `exports.import` 及带作用域的导出子路径。配置引用尚未安装的包与已加载插件缺少内部依赖使用不同错误消息。见[解析决策](PHASE2.md#adr-5--配置目录与-esm-包名)。

以 src/plugins/count-demo/ 为例，下面的 index.ts 和 package.json 可以验证注册、help 和查询文档。示例只返回元素总数。B 的 stats 还要按深度优先顺序分类计数。

```ts
import type { Arguments, Command, CommandContext, Plugin } from '../../application/ports/Extensions.js';

class Count implements Command {
  readonly syntax = 'count';
  readonly document = true;
  run(args: Arguments, context: CommandContext) {
    args.count(0);
    return String(context.document.size);
  }
}
const plugin: Plugin = {
  activate(ctx) {
    ctx.register('commands','count',new Count());
  }
};
export default plugin;
```

```json
{ "name": "count-demo", "type": "module", "main": "index.js", "contributes": { "commands": ["count"] } }
```

在仓库根目录的 plugins.config.json 中加入该包，运行 npm run build 和 node dist/src/main.js。输入 help、init、create g a、count，最后一条应输出 1。

```json
{ "plugins": [{ "module": "./dist/src/plugins/count-demo" }] }
```

代码装配在 src/host/b-cli.ts 顶部导入实现与清单，并在 plugins 数组中加入下列条目。重新构建后运行 node dist/src/host/b-cli.js。

```ts
import count from '../plugins/count-demo/index.js';
import countManifest from '../plugins/count-demo/package.json' with { type: 'json' };
// 在 plugins 数组中加入
// { manifest: countManifest, plugin: count },
```

## B 的三个接入点

- stats 用 commands 类别，document 为 true。run 先调用 args.count(0)，再读取一次 context.document。它是会话文档的副本。由 root.children 开始遍历，用 Group 识别空容器和复合容器。返回字符串，由 REPL 统一换行。
- dir 独立成包，document 为 false。把 context.cwd 交给自己注入的 DirectoryReader。该路径在启动时捕获。命令抛错时不带 error 前缀，REPL 会补上。
- modified-star 用 decorators 类别。label(node,saved,isRoot) 收到当前子树、按 id 匹配的保存点子树、是否为画布。新节点没有 saved。按内容比较时注意对象属性顺序和子节点顺序的区别。返回 '*' 或空串。插件额外状态放在实例字段。

## C 的图形、属性和标签

- shapes 类别注册 box，声明 svgTag 为 g。create 返回完整子树，created 可返回创建提示。read(input,children) 收到已经读回的子节点，检查必要子部件的类型和 ID，插入容器后返回。若结构损坏则抛错。框架负责安装 transform 和非几何展示属性。序列化通过公开的 importPresentation('data-kind','box') 写入标记。
- 继承 Group 时覆盖 clone 保留派生类型、样式、变换及子树。覆盖 canUngroup 返回 false。覆盖 remove 可阻止必要部件被删除、移出或重新分组。用测试确认直接编辑不会破坏结构。SvgDocument.add 已检查新增子树内部与现有文档的 ID 冲突。
- attributes 类别注册 box-attributes。handles 只判断目标实例与属性，apply 在草稿中通过 children 和 set 改内部部件。可返回 {summary,restored}，其中 restored 写入编辑前的描述。撤销时不重跑处理器。失败直接抛错。
- decorators 类别注册 box-type-label。在已装包且通过校验的节点上根据 node.attributes['data-kind'] 返回 '(box)'。同一插件包的 contributes 应同时声明 shapes、attributes、decorators。

## 合并前验证

执行 npm run typecheck、npm run check:architecture、npm test。各插件独立测试可以用假的 PluginContext 捕获实例。联调时给代码和配置使用同一组包、顺序、options、输入和目录，分别比较 stdout、stderr 和保存文件。dir 的输出日志放在被测目录之外。用 git diff 检查接入提交仅改变新包及允许的装配处或配置，并核对所查目录确实存在。
