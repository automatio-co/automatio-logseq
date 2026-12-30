import assert from 'node:assert';

const TOOLS = { sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

export default async function steps({ page, shot, calls }) {
	const { sleep } = TOOLS;
	const api = (name, ...args) => page.evaluate(([fn, values]) => globalThis.logseq.api[fn](...values), [name, args]);
	const texts = (block, depth = 0) => [`${' '.repeat(depth)}${block.content ?? block.title}`, ...(block.children ?? []).flatMap((child) => texts(child, depth + 1))];

	const title = 'Heat pumps';
	await api('create_page', title, {}, { redirect: true });
	await sleep(2_000);
	const block = await api('append_block_in_page', title, 'How cold can it get for a heat pump?');
	await sleep(1_500);
	await shot('2-question');

	const run = async (uuid, label) => {
		await api('edit_block', uuid);
		await sleep(1_000);
		await page.keyboard.press('End');
		await page.keyboard.type(` /${label}`, { delay: 40 });
		await sleep(1_500);
		await shot(`menu-${label.replace(/\W+/g, '-')}`);
		await page.keyboard.press('Enter');
	};
	const read = async (uuid) => texts(await api('get_block', uuid, { includeChildren: true }));

	// Without a key the settings of the plugin open.
	await run(block.uuid, 'Automatio: Research');
	await sleep(2_000);
	const field = page.locator('.cp__plugins-settings-inner input, .cp__plugins-settings input').first();
	await field.fill('test-key');
	await field.blur();
	await sleep(1_500);
	await shot('settings');
	await page.keyboard.press('Escape');
	await sleep(1_000);

	await run(block.uuid, 'Automatio: Research');
	await sleep(3_000);
	await shot('3-working');
	console.log('while it works', await read(block.uuid));
	await sleep(16_000);
	await shot('4-result');
	const done = await read(block.uuid);
	console.log('result', done);
	assert.equal(calls[0].key, 'Bearer test-key');
	assert.match(calls[0].body.goal, /^How cold can it get for a heat pump\?\n\nResearch this on the web/);
	assert.ok(done.some((line) => line.includes('-25 °C')) && !done.some((line) => line.includes('is working on this')));
	assert.ok(done.some((line) => /^ {3}3\.5 kW/.test(line)), 'nested lists stay nested');

	const link = await api('append_block_in_page', title, 'https://example.com/');
	await run(link.uuid, 'Automatio: Read');
	await sleep(4_000);
	await shot('5-page');
	const pageBlocks = await read(link.uuid);
	console.log('page', pageBlocks);
	assert.ok(pageBlocks.some((line) => line.includes('Example Domain')) && pageBlocks.some((line) => line.trim() === 'two'));
}
