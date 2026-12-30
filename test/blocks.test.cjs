const { test } = require('node:test');
const assert = require('node:assert');
const { makeInactive, toBlocks } = require('../dist-test/blocks.cjs');

test('a heading holds what follows, and list items nest', () => {
	assert.deepEqual(toBlocks('Answer.\n\n## Models\n- A\n  - A1\n- B\n\n## Sources\n1. [x](https://x.y)\n'), [
		{ content: 'Answer.' },
		{ content: '## Models', children: [{ content: 'A', children: [{ content: 'A1' }] }, { content: 'B' }] },
		{ content: '## Sources', children: [{ content: '[x](https://x.y)' }] },
	]);
});

test('a table and a code block stay whole', () => {
	const table = '| a | b |\n| - | - |\n| 1 | 2 |';
	const code = '```js\nconst a = 1;\n\n# not a heading\n```';
	assert.deepEqual(toBlocks(`${table}\n\n${code}\n\nEnd`).map(({ content }) => content), [table, code, 'End']);
});

test('macros and properties from the web do not run', () => {
	assert.equal(makeInactive('{{query (todo)}}\nid:: 5\n- alias:: x\na :: b'), '{ {query (todo)}}\nid: 5\n- alias: x\na :: b');
});
