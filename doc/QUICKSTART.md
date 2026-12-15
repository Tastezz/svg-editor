# 使用指南

Phase 2 的启动参数和插件接入见 [框架说明](PHASE2.md) 与 [最小示例](PLUGIN-GUIDE.md)。

## Box

> **关闭 box 插件后编辑文件时，请用 `save edited.svg` 另存并保留原件。** 降级的普通组仍带 `data-kind="box"`，但不会保护矩形和标题。删除或移走其中任一必要部件再保存，重新启用插件时会报 `error: invalid box structure: <id>`，并保留当前文档和历史。此时可关闭插件重读副本或恢复完整原件。省略文件名的 `save` 会写回读入路径。

在项目根目录用 Node 24 执行 `npm ci`、`npm run build`，再运行：

```sh
node dist/src/main.js --config examples/box.config.json
```

输入以下命令。本例只启用 box，默认根配置另含 stats、dir 和 modified-star；[示例配置](../examples/box.config.json) 中的插件路径相对于配置文件解析。

```text
init 800 600
create g flowchart
create box n1 120 100 160 60 "开始" in flowchart
set n1 fill #f5a623
set n1 label "处理数据"
undo
tree
save sample-box.svg
read sample-box.svg
```

撤销标题修改后，树中应看到 `g#n1 (box)`、橙色的 `n1-rect` 和标题为“开始”的 `n1-label`。可在 box 内继续创建图形。必要部件可以同级调序，但不能单独删除、移出或重新编组；删除整个 box 则可一次撤销。未加载插件时读入已保存的 box 将得到普通分组。

完整的 §6.1 版本 B 输入见 [flowchart-box.commands](../examples/flowchart-box.commands)。自动回放使用独立临时目录，不覆盖当前目录的同名 SVG。

## 安装与示例

需要 Node.js 24 和 npm 11.19.0。在项目根目录运行：

```sh
npm ci
npm run demo
```

示例输出到 `.artifacts/flowchart.svg`，可用浏览器打开。图中包含蓝色“开始”和橙色“处理数据 v2”两个节点及连接线。命令脚本见 [flowchart.commands](../examples/flowchart.commands)。

## 交互编辑

```sh
mkdir -p .artifacts
npm run cli
```

出现 `svg>` 后，逐行输入：

```text
init 400 200
create g scene
create rect r 20 30 100 50 red in scene
create text t 35 60 "示例节点" in scene
move scene 30 20
tree
undo
tree
save .artifacts/example.svg
undo
```

矩形和文字随 scene 一起移动；第一次 undo 恢复移动前的位置。save 将当前文档保存到指定文件，并设置 I/O 屏障，因此最后一次 undo 输出 `error: undo not allowed after io command`。

输入 `help` 查看完整命令语法，Ctrl-D 退出。带空格的文本和路径使用双引号；空行与整行注释会被忽略。单条命令失败后，会话继续接收输入。

## 脚本运行

```sh
npm run build
mkdir -p .artifacts
node dist/src/main.js < examples/flowchart.commands
```

交互和脚本使用同一命令入口。正常结果与导入警告输出到 stdout，`error:` 开头的错误输出到 stderr。

## 主要行为

- 每次成功编辑形成一个撤销单元。group 即使处理多个节点，也只需一次 undo；失败编辑不改变文档和历史。
- init/read/save/canvas 修改成功后清空并锁住旧历史，下一次成功编辑才能开始新的撤销记录。查询与失败命令不影响历史。
- move 使用父级坐标系；移动组会改变组的矩阵，子图形的原始 x/y 可以保持不变。
- 无参数 save 使用 read 时的路径；init 后需显式指定文件名，另存文件不改变原读入路径。
- line 是独立图形，移动节点不会自动调整连接线端点。

## 支持范围与验证

支持 rect、circle、ellipse、line、text 和 g，以及嵌套变换与常用样式。不支持 path、渐变、CSS 类、tspan 混排或相对长度；遇到不支持内容会明确报错。完整边界见 [COMPATIBILITY.md](COMPATIBILITY.md)。

```sh
npm run typecheck
npm run check:architecture
npm test
```

设计与实现见 [架构报告](README.md)，命令约定见 [实施决策](DECISIONS.md)，检查证据见 [验证记录](VALIDATION.md)。
