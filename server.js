import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'

const types = { '.txt': 'text/plain', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png' }
createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const file = path === '/' ? '/index.html' : path
  if (/^\/(art\/)?[\w-]+\.(js|png|html|css|woff2|svg|txt)$/.test(file)) {
    try {
      const data = await readFile(new URL('./dist' + file, import.meta.url))
      res.writeHead(200, { 'Content-Type': types[extname(file)] })
      return res.end(data)
    } catch { /* Return the same 404 as an unknown route. */ }
  }
  res.writeHead(404).end()
}).listen(4186, '127.0.0.1', () => console.log('http://127.0.0.1:4186'))
