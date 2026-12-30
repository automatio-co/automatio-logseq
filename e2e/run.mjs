// Goes through the plugin in the real Logseq app on Linux, with a local stand-in for the Automatio API.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import { chromium } from 'playwright-core';

const [binary] = process.argv.slice(2);
const work = `${process.cwd()}/e2e-out`;
const home = `${work}/home`;
const plugin = `${home}/.logseq/plugins/logseq-automatio`;
mkdirSync(plugin, { recursive: true });
for (const file of ['package.json', 'index.html', 'icon.png', 'dist']) cpSync(file, `${plugin}/${file}`, { recursive: true });
mkdirSync(`${home}/.logseq/settings`, { recursive: true });
writeFileSync(`${home}/.logseq/settings/automatio.json`, JSON.stringify({ disabled: false, apiKey: 'test-key' }));

execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${work}/key.pem`, '-out', `${work}/cert.pem`, '-days', '2', '-subj', '/CN=automatio.ai'], { stdio: 'ignore' });
const answer = 'Heating works down to **-25 °C** ([maker](https://example.com/manual)).\n\n## Models\n\n- Small\n  - 3.5 kW\n- Large\n\n## Sources\n\n- [Manual](https://example.com/manual)';
const calls = [];
let looks = 0;
https.createServer({ key: readFileSync(`${work}/key.pem`), cert: readFileSync(`${work}/cert.pem`) }, (request, response) => {
	let body = '';
	request.on('data', (part) => (body += part));
	request.on('end', () => {
		const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
		if (request.method === 'OPTIONS') return response.writeHead(204, cors).end();
		calls.push({ method: request.method, url: request.url, key: request.headers.authorization, body: body && JSON.parse(body) });
		const send = (status, value) => response.writeHead(status, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(value));
		if (request.url.endsWith('/web_read_url')) return send(200, { success: true, data: { url: 'https://example.com/', title: 'Example Domain', content: 'A page.\n\n- one\n- two' } });
		if (request.method === 'POST') return send(202, { jobId: 'job-1', status: 'running' });
		return send(200, { jobId: 'job-1', status: ++looks < 3 ? 'running' : 'completed', result: answer });
	});
}).listen(8443, '127.0.0.1');

const app = spawn(binary, ['--no-sandbox', '--disable-gpu', '--remote-debugging-port=9222', '--ignore-certificate-errors', '--host-resolver-rules=MAP automatio.ai:443 127.0.0.1:8443'], { env: { ...process.env, HOME: home, XDG_CONFIG_HOME: `${home}/.config` }, stdio: 'inherit' });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let failed = false;
try {
	let browser;
	for (let tries = 0; !browser; tries++) {
		await sleep(2_000);
		browser = await chromium.connectOverCDP('http://127.0.0.1:9222').catch((error) => { if (tries > 30) throw error; });
	}
	await sleep(20_000);
	const pages = browser.contexts().flatMap((context) => context.pages());
	console.log(pages.map((page) => page.url()));
	const page = pages.find((one) => /index\.html|localhost|lsp|electron/.test(one.url())) ?? pages[0];
	const shot = (name) => page.screenshot({ path: `${work}/${name}.png` });
	await shot('1-start');
	console.log(await page.evaluate(() => ({ graph: globalThis.logseq?.api?.get_current_graph?.(), plugins: Object.keys(globalThis.LSPluginCore?._registeredPlugins ?? {}), size: [...(globalThis.LSPluginCore?.registeredPlugins?.keys?.() ?? [])] })));
	const { default: steps } = await import('./steps.mjs');
	await steps({ page, shot, sleep, calls });
} catch (error) {
	failed = true;
	console.error(error);
} finally {
	console.log(JSON.stringify(calls, null, 1).slice(0, 4_000));
	app.kill('SIGKILL');
	process.exit(failed ? 1 : 0);
}
