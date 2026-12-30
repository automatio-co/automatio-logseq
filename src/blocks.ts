export interface Block {
	content: string;
	children?: Block[];
}

const TOP = -1;

/**
 * Logseq keeps a note as blocks. This turns Markdown into them: a heading holds what follows it,
 * list items nest by their indent, and a table, a quote or a code block stays in one piece.
 */
export function toBlocks(markdown: string): Block[] {
	const root: Block = { content: '', children: [] };
	/** The open blocks from outside to inside. A heading has level 1 to 6, text 10, a list item 20 and more. */
	const open: { level: number; block: Block }[] = [{ level: TOP, block: root }];
	const add = (level: number, content: string) => {
		while (open[open.length - 1].level >= level) open.pop();
		const block: Block = { content };
		(open[open.length - 1].block.children ??= []).push(block);
		open.push({ level, block });
	};

	let fence = '';
	let isJoining = false;
	const join = (line: string) => {
		const { block } = open[open.length - 1];
		block.content += `\n${line}`;
	};
	for (const line of markdown.replace(/\r\n/g, '\n').split('\n')) {
		const mark = line.trim().match(/^(`{3,}|~{3,})/)?.[1];
		if (fence) {
			join(line);
			if (mark && mark[0] === fence[0] && mark.length >= fence.length && line.trim() === mark) {
				fence = '';
				isJoining = false;
			}
			continue;
		}
		if (mark) {
			add(10, line.trim());
			fence = mark;
			continue;
		}
		if (!line.trim()) {
			isJoining = false;
			continue;
		}
		const heading = line.match(/^(#{1,6})\s+\S/);
		const item = line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/);
		if (heading) {
			add(heading[1].length, line.trim());
			isJoining = false;
		} else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
			isJoining = false;
		} else if (item) {
			add(20 + item[1].replace(/\t/g, '    ').length, item[2].trim());
			isJoining = true;
		} else if (isJoining) {
			join(line.trim());
		} else {
			add(10, line.trim());
			isJoining = true;
		}
	}
	return root.children ?? [];
}

/** Logseq runs `{{…}}` macros and reads `key:: value` lines. Text from the web must do neither. */
export const makeInactive = (markdown: string) =>
	markdown.replace(/\{\{/g, '{ {').replace(/^(\s*(?:[-*+]\s+)?[\w-]+)::(?=\s)/gm, '$1:');
