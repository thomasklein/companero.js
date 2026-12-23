// Minimal static file server for the sandbox: browsers don't load ES modules from file:// urls.
import { createServer } from 'node:http'
import { readFile } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL(`..`, import.meta.url))
const port = Number(process.env.PORT ?? 9000)
const contentTypes: Record<string, string> = {
  '.html': `text/html; charset=utf-8`,
  '.js': `text/javascript; charset=utf-8`,
  '.mjs': `text/javascript; charset=utf-8`
}

createServer((request, response) => {
  const { pathname } = new URL(request.url ?? `/`, `http://localhost`)

  if (pathname === `/`) {
    response.writeHead(302, { Location: `/sandbox/index.html` }).end()

    return
  }

  const contentType = contentTypes[extname(pathname)]

  // the URL parser already resolved any '..' segments, only html and js files are served
  readFile(join(root, normalize(pathname)), (error, content) => {
    if (error || !contentType) {
      response.writeHead(404).end(`Not found`)

      return
    }

    response.writeHead(200, { 'Content-Type': contentType }).end(content)
  })
}).listen(port, `127.0.0.1`, () => {
  console.log(`Sandbox running on http://localhost:${port}`)
})
