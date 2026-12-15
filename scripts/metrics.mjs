import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { API } from 'typescript/unstable/sync';
import { SyntaxKind as K } from 'typescript/unstable/ast';

const git = (...args) => execFileSync('git', args, {encoding:'utf8',maxBuffer:64*1024*1024});
const functions = new Set([K.MethodDeclaration,K.FunctionDeclaration,K.FunctionExpression,
  K.ArrowFunction,K.Constructor,K.GetAccessor,K.SetAccessor]);
const decisions = new Set([K.IfStatement,K.ForStatement,K.ForInStatement,K.ForOfStatement,
  K.WhileStatement,K.DoStatement,K.CatchClause,K.CaseClause,K.ConditionalExpression]);
const shortCircuit = new Set([K.AmpersandAmpersandToken,K.BarBarToken,K.QuestionQuestionToken]);

function complexity(source) {
  let score = 0;
  function visit(node) {
    if (functions.has(node.kind) && node.body) score++;
    if (decisions.has(node.kind)) score++;
    if (node.kind === K.BinaryExpression && shortCircuit.has(node.operatorToken.kind)) score++;
    node.forEachChild(visit);
  }
  visit(source);
  return score;
}

function category(file) {
  if (/^(vscode|extensions?\/vscode|src\/vscode)[/-]/i.test(file)) return 'VSCode';
  if (/^(src\/)?plugins\//.test(file)) return '插件';
  if (file === 'src/main.ts' || file.startsWith('src/host/')) return '装配处';
  if (file.startsWith('src/')) return '内核';
}

const roles = {
  RegistrationError:'标识重复注册和清单不匹配，供宿主区分插件异常',
  'b-cli':'静态装配可选插件并启动 REPL', StatsCommand:'深度优先统计叶子和容器',
  DirCommand:'排序并格式化启动目录', DirectoryReader:'定义目录读取接口', NodeDirectoryReader:'适配 Node 目录项',
  ModifiedStar:'比较保存点子树并追加星号', Box:'维护复合图形及必要部件', BoxProvider:'构造和读回复合图形',
  BoxAttributeHandler:'转发矩形填充和标题修改', BoxTreeDecorator:'追加复合图形类型标签',
  SvgDocumentSymbolProvider:'提供 SVG 文档大纲', SvgFileDecorationProvider:'提供 SVG 文件标记',
  SvgOutlineParser:'解析 SVG 大纲层次', extension:'注册 VS Code 扩展能力',
  main:'启动 REPL 与选择装配方式', assemble:'连接默认实现与注册表', BuiltinCommands:'装配原有命令与帮助信息',
  Registry:'校验、提交和撤销插件注册', Extensions:'扩展接口与生命周期契约', PluginLoader:'解析配置、模块和清单',
  BuiltinShape:'原有图形参数及 SVG 读回', EditorSession:'文档会话、保存点与历史管理',
  ShapeFactory:'按类型创建图形与读回 SVG', CommandDispatcher:'分词与命令分派', CommandHistory:'维护撤销重做栈',
  TreeRenderer:'输出结构树与标签', ShowRenderer:'格式化图形详情', CommandArguments:'命令参数校验',
  Tokenizer:'解析命令行', Token:'保存词元和引号信息', Repl:'交互与脚本输入输出',
  SvgDocument:'画布、索引与结构约束', DocumentSnapshot:'深拷贝与恢复', Shape:'形状基类与公共属性',
  Group:'组合容器', Transform:'仿射变换', Numeric:'数值约束', XmlValue:'XML 字符校验',
  FileDocumentStore:'文件读取与原子保存', SvgCodec:'SVG 与领域树转换', SvgNumbers:'SVG 数值转换',
  SvgTransformParser:'解析 SVG 变换', ShapeElement:'图形输出结构', ShapeInput:'图形输入结构',
  ShapeReader:'图形读回端口', DocumentStore:'文档存储端口', DocumentCodec:'文档编解码端口'
};

function role(file) {
  const name = basename(file,'.ts');
  if (file.startsWith('src/application/commands/')) return name.replace(/Command$/,'') + ' 编辑命令';
  if (name === 'index') return basename(dirname(file)) + ' 模块入口';
  return roles[name] ?? name + (file.startsWith('src/domain/model/') ? ' 图形模型' : ' 模块');
}

function snapshot(ref) {
  const commit = git('rev-parse','--verify','--end-of-options',ref+'^{commit}').trim();
  const paths = git('ls-tree','-r','--name-only','-z',commit).split('\0').filter(file =>
    /\.ts$/.test(file) && !/\.d\.ts$|(^|\/)(dist|node_modules|tests?|coverage|out)\//.test(file) && category(file));
  if (!paths.length) throw new Error('No CLI files in ' + ref);
  // Use a single Git process for all blobs, including non-ASCII paths and contents.
  const blobs = execFileSync('git',['cat-file','--batch','-Z'], {
    input:paths.map(path => commit + ':' + path + '\0').join(''), maxBuffer:64*1024*1024
  });
  let offset = 0;
  const root = mkdtempSync(join(tmpdir(),'svg-metrics-'));
  const api = new API();
  try {
    const files = paths.map(path => {
      const end = blobs.indexOf(0,offset);
      const match = /^\w+ blob (\d+)$/.exec(blobs.toString('ascii',offset,end));
      if (!match) throw new Error('Cannot read Git blob for ' + path);
      const start = end + 1;
      const size = Number(match[1]);
      const source = blobs.toString('utf8',start,start + size);
      offset = start + size + 1;
      const filename = join(root,path);
      mkdirSync(dirname(filename),{recursive:true});
      writeFileSync(filename,source);
      return {path,category:category(path),lines:source.split('\n').filter(line=>line.trim()).length};
    });
    const config = join(root,'tsconfig.json');
    writeFileSync(config,JSON.stringify({files:paths,compilerOptions:{noLib:true,noResolve:true,types:[]}}));
    const snapshot = api.updateSnapshot({openProjects:[config]});
    const program = snapshot.getProjects()[0].program;
    for (const file of files) file.cc = complexity(program.getSourceFile(join(root,file.path)));
    return {commit,files};
  } finally {
    api.close();
    rmSync(root,{recursive:true,force:true});
  }
}

const before = snapshot(process.argv[2] ?? 'final');
const after = snapshot(process.argv[3] ?? 'HEAD');
const rows = [
  '# CLI 重构指标','',
  '基线 `'+before.commit+'` → 对照 `'+after.commit+'`。',
  '统计 Git 树中生产 TypeScript 非空物理行，含注释。排除测试、声明、依赖和构建产物。VSCode 单列。',
  '圈复杂度按 TypeScript AST 累加。每个有函数体的函数、方法、访问器或构造器计 1，条件、循环、非默认 case、catch、三元、&&、|| 和 ?? 各加 1。','',
  '| 范围 | 基线行数 | 当前行数 | 基线复杂度 | 当前复杂度 | 复杂度增量 |',
  '|---|---:|---:|---:|---:|---:|'
];
for (const group of ['内核','装配处','插件','CLI 合计','VSCode']) {
  const sum = (data,key) => data.files.filter(file => group === 'CLI 合计' ? file.category !== 'VSCode' : file.category === group)
    .reduce((total,file)=>total+file[key],0);
  const a = sum(before,'cc'), b = sum(after,'cc');
  rows.push(`| ${group} | ${sum(before,'lines')} | ${sum(after,'lines')} | ${a} | ${b} | ${b-a} |`);
}
rows.push('','| 文件 | 职责 | 范围 | 行数 | 复杂度 |','|---|---|---|---:|---:|');
for (const file of after.files) {
  rows.push(`| \`${file.path}\` | ${role(file.path)} | ${file.category} | ${file.lines} | ${file.cc} |`);
}
mkdirSync('docs/metrics',{recursive:true});
writeFileSync('docs/metrics/README.md',rows.join('\n')+'\n');
console.log(rows.slice(8,13).join('\n'));
