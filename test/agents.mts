// Lets real AI agents solve a task on sandbox/school.html, to see whether they find the WebMCP tools.
// The task doesn't mention tools. Half of the agents get the page without the note for agents.
//
// Needs Claude Code and uses your account, about 0.10 dollars per agent with Sonnet. It isn't part of `pnpm test`.
// Options: --model haiku --runs 5
import { spawn } from 'node:child_process'
import { text } from 'node:stream/consumers'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { chromePath, startServer } from './chrome.mts'

const { values } = parseArgs({
  options: { model: { default: `sonnet`, type: `string` }, runs: { default: `2`, type: `string` } }
})
const mcpConfig = JSON.stringify({
  mcpServers: {
    chrome: {
      command: `npx`,
      args: [
        `--yes`,
        `chrome-devtools-mcp@1`,
        `--headless`,
        `--isolated`,
        `--no-usage-statistics`,
        `--no-javascript-evaluation`,
        `--categoryExperimentalWebmcp`,
        `--chromeArg=--enable-features=WebMCP,WebMCPv2`,
        `--executablePath=${chromePath}`
      ]
    }
  }
})

async function runAgent(url: string) {
  const task = `Open ${url} in a new browser tab. I'm looking for the cheapest pottery course on a Tuesday that still has room `
    + `for 3 people. Get the booking form ready for me, but don't send it. Then tell me the number of the course.`
  const claude = spawn(`claude`, [
    `--print`, task,
    `--model`, values.model,
    // only the browser: no other tools, no settings, no files of this project
    `--tools`, ``,
    `--strict-mcp-config`, `--mcp-config`, mcpConfig,
    `--allowedTools`, `mcp__chrome`,
    `--setting-sources`, ``,
    `--no-session-persistence`,
    `--max-budget-usd`, `0.5`,
    `--output-format`, `stream-json`, `--verbose`
  ], { cwd: tmpdir(), stdio: [`ignore`, `pipe`, `inherit`] })
  const messages = (await text(claude.stdout)).trim().split(`\n`).map((line) => JSON.parse(line))
  const calls = messages
    .filter(({ type }) => type === `assistant`)
    .flatMap(({ message }) => message.content)
    .filter(({ type }) => type === `tool_use`)
  const { result, total_cost_usd: cost } = messages.find(({ type }) => type === `result`)

  return { cost, isCorrect: /C133/.test(result), steps: calls.length, usedTools: calls.some(({ name }) => name.endsWith(`execute_webmcp_tool`)) }
}

const server = await startServer()
const results = []

try {
  for (let run = 1; run <= Number(values.runs); run += 1) {
    const [withNote, without] = await Promise.all([`a`, `b`].map((page) => runAgent(`${server.origin}/sandbox/school.html?${page}`)))

    results.push({ page: `with note`, ...withNote }, { page: `without note`, ...without })
  }
} finally {
  await server.stop()
}

console.table(results, [`page`, `usedTools`, `steps`, `isCorrect`])
console.log(`Cost: $${results.reduce((sum, { cost }) => sum + cost, 0).toFixed(2)}`)
