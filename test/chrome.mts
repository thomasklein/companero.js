// Opens a sandbox page in headless Chrome, using only what Node.js has built in.
// Set CHROME_PATH to use another version of Chrome.
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Readable } from 'node:stream'

const root = join(import.meta.dirname, `..`)
export const chromePath = process.env.CHROME_PATH ?? [
  `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`,
  `/usr/bin/google-chrome`,
  `/usr/bin/chromium`
].find((path) => existsSync(path))

/** Waits for the output of a process, because both processes print their address when they are ready. */
function waitFor(output: Readable, pattern: RegExp) {
  return new Promise<string>((resolve, reject) => {
    let text = ``
    const timeout = setTimeout(() => { reject(new Error(`No '${pattern}' in: ${text}`)) }, 20000)

    output.on(`data`, (data) => {
      text += data

      const match = text.match(pattern)

      if (match) {
        clearTimeout(timeout)
        resolve(match[0])
      }
    })
  })
}

function stop(child: ChildProcess) {
  return new Promise<void>((resolve) => {
    child.once(`exit`, () => { resolve() })
    child.kill()
  })
}

export async function startServer() {
  const server = spawn(process.execPath, [`sandbox/serve.mts`], {
    cwd: root, env: { ...process.env, PORT: `${20000 + process.pid % 10000}` }, stdio: [`ignore`, `pipe`, `inherit`]
  })

  return { origin: await waitFor(server.stdout, /http:\/\/localhost:\d+/), stop: () => stop(server) }
}

export async function openPage(path: string) {
  if (!chromePath) {
    throw new Error(`Chrome was not found, set CHROME_PATH.`)
  }

  const profile = mkdtempSync(join(tmpdir(), `companero-`))
  const chrome = spawn(chromePath, [
    `--headless=new`,
    `--remote-debugging-port=0`,
    `--user-data-dir=${profile}`,
    `--no-first-run`,
    // on a Mac, a new version of Chrome otherwise waits for access to the keychain
    `--use-mock-keychain`,
    // both versions of WebMCP, browsers ignore names they don't know
    `--enable-features=WebMCP,WebMCPv2`,
    `about:blank`
  ], { stdio: [`ignore`, `ignore`, `pipe`] })
  const [server, debuggerUrl] = await Promise.all([startServer(), waitFor(chrome.stderr, /ws:\/\/\S+/)])
  const targets = await (await fetch(`http://${new URL(debuggerUrl).host}/json`)).json() as any[]
  const socket = new WebSocket(targets.find(({ type }) => type === `page`).webSocketDebuggerUrl)
  const pending = new Map<number, (message: any) => void>()
  const errors: string[] = []
  let onload = () => {}

  await new Promise((resolve) => { socket.onopen = resolve })
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data)

    pending.get(message.id)?.(message)

    if (message.method === `Page.loadEventFired`) {
      onload()
    }
    if (message.method === `Runtime.exceptionThrown`) {
      errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    }
  }

  function send(method: string, params = {}) {
    const id = pending.size + 1

    return new Promise<any>((resolve) => {
      pending.set(id, resolve)
      socket.send(JSON.stringify({ id, method, params }))
    })
  }

  await send(`Runtime.enable`)
  await send(`Page.enable`)

  const loaded = new Promise<void>((resolve) => { onload = resolve })

  await send(`Page.navigate`, { url: server.origin + path })
  await loaded

  return {
    /** Errors which were not caught on the page */
    errors,

    /** Runs the body of an async function on the page and returns its result. */
    async run(body: string) {
      const { result } = await send(`Runtime.evaluate`, {
        awaitPromise: true, expression: `(async () => { ${body} })()`, returnByValue: true
      })

      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
      }

      return result.result.value
    },

    async close() {
      socket.close()
      await Promise.all([server.stop(), stop(chrome)])
      rmSync(profile, { force: true, maxRetries: 5, recursive: true })
    }
  }
}
