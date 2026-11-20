import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Serve the production build inside the test runner; no orphan preview process.
export default async function serveApp() {
  const root = fileURLToPath(new URL('../dist/', import.meta.url))
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
  const server = http.createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
      if (pathname.startsWith('/api/')) { res.writeHead(404); res.end(); return }
      const target = path.resolve(root, `.${pathname}`)
      if (!target.startsWith(path.resolve(root) + path.sep) && target !== path.resolve(root)) {
        res.writeHead(403); res.end(); return
      }
      const file = path.extname(target) ? target : path.join(root, 'index.html')
      const data = await readFile(file)
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' })
      res.end(data)
    } catch { res.writeHead(404); res.end() }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(4174, '127.0.0.1', resolve)
  })
  return async () => {
    server.closeAllConnections()
    await new Promise(resolve => server.close(resolve))
  }
}
