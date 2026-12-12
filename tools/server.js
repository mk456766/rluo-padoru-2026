import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
const types = {
  '.js': 'text/javascript',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}
export function server() {
  return createServer(async (req, res) => {
    try {
      let key = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(
        /^\/(demo\/)?/,
        '',
      )
      const lab = key === 'tools/lab/'
      if (!key || lab) key = 'index.html'
      if (
        !/^(index\.html|tools\/lab\.js|(?:js|vendor|assets|data|css)\/[\w./-]+)$/.test(key) ||
        key.includes('..')
      )
        throw Error()
      let file = await readFile(resolve(key))
      if (lab) file = file.toString().replace('<head>', '<head><base href="../../">')
      res.writeHead(200, {
        'Content-Type': (types[extname(key)] || 'text/plain') + '; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(file)
    } catch {
      res.writeHead(404)
      res.end()
    }
  })
}
if (process.argv[1] === new URL(import.meta.url).pathname)
  server().listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173/'))
