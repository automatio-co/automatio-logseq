import '@logseq/libs';
import type { BlockEntity, SettingSchemaDesc } from '@logseq/libs/dist/LSPlugin.user';
import { type Block, makeInactive, toBlocks } from './blocks';
import {
	AutomatioApi, type Host, KEYS_URL, LONGEST_TEXT, TaskKeeper, type WaitingTask,
	messageOf, newTask, researchGoal, textGoal, toWebAddress, workingText,
} from './core';

const WAITING = 'waitingTasks';

const settings: SettingSchemaDesc[] = [
	{
		key: 'apiKey',
		type: 'string',
		inputAs: 'password' as never,
		default: '',
		title: 'API key',
		description: `Make a key at ${KEYS_URL}, with agent runs ticked for tasks and data tools ticked for reading pages. Logseq keeps it in this plugin's settings file on this computer, as plain text.`,
	},
];

const api = new AutomatioApi(async () => String(logseq.settings?.apiKey ?? ''));

const tell = async (message: string, status: 'success' | 'warning' | 'error' = 'success') => {
	await logseq.UI.showMsg(message, status, { timeout: 8_000 });
};

async function insertUnder(uuid: string, blocks: Block[]): Promise<void> {
	if (blocks.length) await logseq.Editor.insertBatchBlock(uuid, blocks as never, { sibling: false });
}

const host: Host = {
	load: async () => (Array.isArray(logseq.settings?.[WAITING]) ? (logseq.settings[WAITING] as WaitingTask[]) : []),
	// An empty list is written as null: Logseq merges settings, and would keep the old entries.
	save: async (tasks) => logseq.updateSettings({ [WAITING]: tasks.length ? tasks : null }),
	async deliver(task, text) {
		const line = await logseq.Editor.getBlock(task.place);
		if (!line) {
			// The line is gone: a result that was paid for goes on a page of its own.
			if (!text) return;
			const page = await logseq.Editor.createPage(task.title, {}, { redirect: false, createFirstBlock: false });
			if (page) await logseq.Editor.insertBatchBlock(page.uuid, toBlocks(makeInactive(text)) as never, { sibling: false });
			return;
		}
		const parent = line.parent?.id ? await logseq.Editor.getBlock(line.parent.id) : null;
		if (parent) await insertUnder(parent.uuid, toBlocks(makeInactive(text)));
		await logseq.Editor.removeBlock(line.uuid);
	},
	tell: (message) => tell(message),
};

const tasks = new TaskKeeper(api, host);

function hasKey(): boolean {
	if (String(logseq.settings?.apiKey ?? '').trim()) return true;
	void tell('Add your API key in the settings of the Automatio plugin first.', 'warning');
	logseq.showSettingsUI();
	return false;
}

/** The words of a block and of the blocks below it, without Logseq's own property lines. */
function textOf(block: BlockEntity, depth = 0): string {
	const own = (block.content ?? '').replace(/^[\w-]+:: .*$/gm, '').trim();
	const below = (block.children ?? [])
		.map((child) => (typeof child === 'object' && 'uuid' in child ? textOf(child as BlockEntity, depth + 1) : ''))
		.filter(Boolean);
	return [depth ? `${'  '.repeat(depth - 1)}- ${own}` : own, ...below].filter((line) => line.trim()).join('\n');
}

async function blockOf(uuid?: string, withChildren = false): Promise<BlockEntity | null> {
	if (uuid) {
		// Takes over what was typed a moment ago, for example the rest of a slash command.
		const typed = await logseq.Editor.getEditingBlockContent();
		if (typed) await logseq.Editor.exitEditingMode();
	}
	const block = uuid
		? await logseq.Editor.getBlock(uuid, { includeChildren: withChildren })
		: await logseq.Editor.getCurrentBlock();
	return block && withChildren ? logseq.Editor.getBlock(block.uuid, { includeChildren: true }) : block;
}

async function start(uuid: string | undefined, isResearch: boolean): Promise<void> {
	if (!hasKey()) return;
	const block = await blockOf(uuid, !isResearch);
	const words = block ? textOf(isResearch ? { ...block, children: [] } : block) : '';
	if (!block || !words) return tell('Write your question or task in a block first.', 'warning');
	if (words.length > LONGEST_TEXT) {
		return tell(`This is too long: at most ${LONGEST_TEXT} characters fit in one task.`, 'warning');
	}
	const [first, ...rest] = words.split('\n');
	const goal = isResearch
		? researchGoal(words)
		: rest.length
			? textGoal(first, rest.join('\n'))
			: `${words}\n\nGive only the result, in Markdown, without a title or remarks about how you worked.`;
	const task = newTask(words, goal, '');
	const line = await logseq.Editor.insertBlock(block.uuid, `*${workingText(task)}*`, { sibling: false, focus: false });
	if (!line) throw new Error('Logseq could not add a block here.');
	task.place = line.uuid;
	await tasks.add(task);
}

async function readPage(uuid?: string): Promise<void> {
	if (!hasKey()) return;
	const block = await blockOf(uuid);
	const words = block?.content ?? '';
	const url = words.match(/https?:\/\/[^\s)\]>]+/)?.[0] ?? toWebAddress(words);
	if (!block || !url) return tell('Write a web address in a block first, for example example.com/article.', 'warning');
	await tell('Reading the page');
	const page = await api.readPage(url);
	const title = page.title?.trim();
	await insertUnder(block.uuid, [
		{ content: makeInactive(title || new URL(url).hostname), children: toBlocks(makeInactive(page.content)) },
	]);
}

async function testKey(): Promise<void> {
	if (!hasKey()) return;
	await api.testKey();
	await tell('The key works.');
}

async function main(): Promise<void> {
	logseq.useSettingsSchema(settings);
	const safely = (work: (uuid?: string) => Promise<void>) => async (event?: { uuid?: string }) => {
		try {
			await work(event?.uuid);
		} catch (error) {
			await tell(messageOf(error), 'error');
		}
	};
	const actions: [string, string, (uuid?: string) => Promise<void>][] = [
		['research', 'Research this block', (uuid) => start(uuid, true)],
		['task', 'Run this block as a task', (uuid) => start(uuid, false)],
		['page', 'Read the page linked in this block', readPage],
	];
	for (const [key, label, work] of actions) {
		const run = safely(work);
		logseq.Editor.registerSlashCommand(`Automatio: ${label}`, run);
		logseq.Editor.registerBlockContextMenuItem(`Automatio: ${label}`, run);
		logseq.App.registerCommandPalette({ key: `automatio-${key}`, label: `Automatio: ${label}` }, () => run());
	}
	const runTest = safely(testKey);
	logseq.App.registerCommandPalette({ key: 'automatio-test-key', label: 'Automatio: Test the API key' }, () => runTest());
	await tasks.resume();
}

logseq.ready(main).catch(console.error);
