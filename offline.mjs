// Produce one playable file with no module loader and no network dependencies.
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs'
import { Script } from 'node:vm'
const text = (file) => read('dist/' + file, 'utf8')
const embed = (file) => {
  const type = { woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png' }[file.split('.').pop()]
  return 'data:' + type + ';base64,' + read('dist/' + file).toString('base64')
}
const order = [
  'math',
  'World',
  'Player',
  'Hazard',
  'Item',
  'Game',
  'Sound',
  'words',
  'Controls',
  'Painter',
  'main'
]
let js = order
  .map((name) =>
    text(name + '.js')
      .replace(/^import .*$/gm, '')
      .replace(/^export /gm, '')
  )
  .join('\n')
const assets = ['keep', 'cast', 'sprites', 'bridge', 'well', 'throne']
let css = text('game.css').replace(/url\((art\/[\w-]+\.woff2)\)/g, (_, f) => 'url(' + embed(f) + ')')
const data = {}
for (const id of assets) {
  const path = 'art/' + id + '.png'
  data[id] = embed(path)
  css = css.replaceAll('url(' + path + ')', 'var(--art-' + id + ')')
  js = js.replaceAll("'" + path + "'", 'inlineImages.' + id)
}
const setup =
  'const inlineImages=' +
  JSON.stringify(data) +
  '\n' +
  `for(const [name,url] of Object.entries(inlineImages)){
    const raw=atob(url.split(',')[1])
    const bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++) bytes[i]=raw.charCodeAt(i)
    const img=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
    inlineImages[name]=img
    document.documentElement.style.setProperty('--art-'+name,'url("'+img+'")')
  }\n`
const script = "(()=>{\n'use strict'\n" + setup + js + '\n})()'
new Script(script)
const licenses = ['cinzel', 'ibm-plex-sans'].map((font) => text('art/' + font + '-LICENSE.txt')).join('\n')
const page = text('index.html')
  .replace('<link rel="stylesheet" href="game.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="main.js"></script>', '')
  .replace('art/wordmark.svg', () => embed('art/wordmark.svg'))
  .replace('</body>', () => '<script>' + script + '</script>\n<!--' + licenses + '-->\n</body>')
if (/\b(?:src|href)="(?!#|data:)|\burl\(art\/|[\x27"]art\//.test(page)) throw new Error('Unbundled asset')
mkdirSync('offline', { recursive: true })
write('offline/Emberfall-Riposte.html', page)
