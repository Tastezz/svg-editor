import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rect } from '../../../src/domain/model/Rect.js';
import { SvgDocument } from '../../../src/domain/model/SvgDocument.js';
import { Text } from '../../../src/domain/model/Text.js';
import { Box } from '../../../src/plugins/box/Box.js';

function box(id: string): Box {
  return new Box(id, [new Rect(id + '-rect', 1, 2, 30, 40), new Text(id + '-label', 3, 4, '标题')]);
}

test('box snapshots preserve nested types, order, presentation and independent parts', () => {
  const original = box('outer');
  original.insert(box('inner'), 1);
  original.set('stroke', 'blue');
  original.move(5, 6);
  const copy = original.clone();
  assert.deepEqual(copy.toElement(), original.toElement());
  assert.equal(copy.attributes['data-kind'], 'box');
  assert.equal(copy.summary, 'g#outer  stroke=blue  transform="matrix(1 0 0 1 5 6)"');
  assert.ok(copy.children[1] instanceof Box);
  assert.equal(copy.children[1].parent, copy);
  assert.equal(copy.rectangle.parent, copy);
  copy.caption.set('text', 'changed');
  assert.equal(original.caption.textContent, '标题');
  assert.notEqual(copy.rectangle, original.rectangle);
});

test('required components can change z-order but cannot leave their box', () => {
  const document = new SvgDocument();
  const outer = box('outer');
  document.add(outer);
  document.add(box('inner'), 'outer');
  document.front(outer.rectangle.id);
  document.back(outer.caption.id);
  assert.deepEqual(outer.children.map(child => child.id), ['outer-label', 'inner', 'outer-rect']);
  assert.throws(() => outer.insert(outer.caption, -1), /invalid child index/);
  assert.throws(() => document.delete(outer.caption.id), /cannot detach/);
  assert.throws(() => document.addTo('inner', outer.rectangle.id), /cannot detach/);
  assert.throws(() => document.ungroup('inner'), { message: 'cannot ungroup composite shape: inner' });
  document.delete('inner');
  assert.equal(document.size, 3);
  document.validate();
});
