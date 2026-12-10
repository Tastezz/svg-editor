const assert = require("node:assert/strict");
const test = require("node:test");
const { SvgOutlineParser } = require("../out/SvgOutlineParser");

function labels(element) {
  return [element.label, ...element.children.map(labels)];
}

test("preserves the root, group nesting, sibling order, and source ids", () => {
  const source = '<svg><g id="flow"><g><rect id="start"/><text>开始</text></g></g><path/></svg>';
  const [root] = new SvgOutlineParser().parse(source);
  assert.deepEqual(labels(root), ["svg", ["g#flow", ["g", ["rect#start"], ["text"]]], ["path"]]);
  assert.equal(root.start, 0);
  assert.equal(root.end, source.length);
});

test("offsets address the original UTF-16 source including CRLF, astral characters and multiline tags", () => {
  const source = [
    '<?xml version="1.0"?>',
    '<s:svg xmlns:s="http://www.w3.org/2000/svg">',
    '  <!-- 🌱 <s:path/> --><s:g>',
    '    <s:text><![CDATA[<leaf/>🌿]]></s:text><s:path',
    '       id="a&amp;b" label="1 > 0"/>',
    '  </s:g>',
    '</s:svg>',
  ].join("\r\n");
  const [root] = new SvgOutlineParser().parse(source);
  const [group] = root.children;
  const [text, path] = group.children;
  assert.deepEqual(labels(root), ["s:svg", ["s:g", ["s:text"], ["s:path#a&b"]]]);
  assert.equal(source.slice(group.start, group.end), source.slice(source.indexOf("<s:g>"), source.indexOf("</s:g>") + 6));
  assert.equal(source.slice(text.start, text.end), "<s:text><![CDATA[<leaf/>🌿]]></s:text>");
  assert.equal(source.slice(path.start, path.end), '<s:path\r\n       id="a&amp;b" label="1 > 0"/>');
  assert.equal(source.slice(path.start + 1, path.start + 1 + path.name.length), "s:path");
});

test("discards malformed versions and reflects subsequent edits", () => {
  const parser = new SvgOutlineParser();
  const original = '<svg><circle id="one"/></svg>';
  const edited = original.replace("one", "two");
  assert.equal(parser.parse(original)[0].children[0].label, "circle#one");
  for (const invalid of ["", "<svg><", "<svg><g></svg>", "<svg/> <g/>", edited.slice(0, -1)]) {
    assert.deepEqual(parser.parse(invalid), []);
  }
  assert.equal(parser.parse(edited)[0].children[0].label, "circle#two");
});
