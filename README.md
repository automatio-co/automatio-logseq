# Automatio for Logseq

[Automatio](https://automatio.ai) is an AI agent for automation, coding and research. You describe a job in plain words; the agent opens a browser, does research, writes and runs code, and brings back the finished result. This plugin puts that result under your block.

![An answer with its sources under a question](images/result.png)

## What you need

- **An Automatio account.** It is free and starts with 1,000 credits, with no card.
- **Full use needs payment.** Tasks and page reading use credits. When the free ones are used up, paid plans start at $18 a month ([pricing](https://automatio.ai/pricing)).
- Logseq for desktop.

## Set up

1. In Logseq, open **Plugins, Marketplace**, search for **Automatio** and install it.
2. Sign in at [automatio.ai](https://automatio.ai) and open [Integrations, API Keys](https://automatio.ai/integrations?tab=api-keys).
3. Press **Generate Key**. Tick **Agent runs** for tasks and **Data tools** for reading pages, and copy the key.
4. Paste the key in the settings of the plugin. The command **Automatio: Test the API key** tells you whether it works.

To limit what the plugin can spend, set **Max credits per job** and a **Spend budget** on the key.

## Commands

Write your question in a block, type `/automatio` and choose one. They are also in the menu of a block's bullet and in the command palette.

| Command | What it does |
| --- | --- |
| Research this block | The block is the question. The answer comes below it, with links to its sources. |
| Run this block as a task | The block is the instruction, and the blocks below it are the text to work on. Example: "Make a table of these" with a list under it. |
| Read the page linked in this block | Puts the main text of the page below the block. |

![The command in the slash menu](images/menu.png)

A task takes from ten seconds to many minutes. Until it is done, one line stands below your block, and the result takes its place. You can close Logseq: the agent works in the cloud, and the result arrives when Logseq is open again. If you delete the line, the result goes on a new page. To stop a task, open it in Automatio.

## What the plugin sends, and where

- It talks to one service, `https://automatio.ai`, and only when you use a command or have a task that is still working. It sends your API key with the block you chose: for a task also the blocks below it. It never sends the rest of your graph.
- Automatio keeps your tasks and their results in your account, as described in the [privacy policy](https://automatio.ai/privacy). [Terms](https://automatio.ai/terms-of-service).
- Logseq keeps your key in the plugin's settings file on your computer, as plain text.
- The plugin collects no usage data.
- Text from the web can hold Logseq macros and properties. The plugin makes them inactive.

## Help

Write to [support@automatio.ai](mailto:support@automatio.ai) or open an issue here. The API is described at [automatio.ai/api-docs](https://automatio.ai/api-docs).

## Development

```
npm ci
npm test
npm run build
```

Then load the folder with **Load unpacked plugin**. On every push, GitHub Actions goes through the commands in the real Logseq 2.0.4 on Linux with a stand-in for the Automatio API (`e2e/`).
