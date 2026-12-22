import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'

// Lets a phone on the same Wi-Fi open the game. Only the finished page is
// served, nothing else in this folder can be read.
const port = Number(process.env.PORT) || 8080
const page = new URL('./index.html', import.meta.url)
const server = createServer(async (request, response) => {
  if (request.url.split('?')[0] !== '/') return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
  response.end(await readFile(page))
})
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE' ? port + ' kapısı dolu. Şunu dene: PORT=8090 npm run phone' : e.message,
  )
  process.exit(1)
})
server.listen(port, () => {
  const homes = Object.values(networkInterfaces())
    .flat()
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
  if (!homes.length) console.log('Wi-Fi bağlantısı bulunamadı. Bilgisayarı ağa bağlayıp tekrar dene.')
  else console.log('\nTelefonu aynı Wi-Fi ağına bağla ve tarayıcıda şu adresi aç:\n')
  for (const a of homes) console.log('   http://' + a.address + ':' + port)
  console.log('\nKapatmak için Ctrl + C.\n')
})
