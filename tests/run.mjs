import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
// The files do not depend on each other. Simulations run together, then the
// browser tests side by side, but only as many as the processor can feed at
// realistic frame rates.
const run = (name) =>
  new Promise((done) => {
    const began = Date.now()
    let out = ''
    const child = spawn(process.execPath, ['tests/' + name + '.mjs'])
    child.stdout.on('data', (b) => (out += b))
    child.stderr.on('data', (b) => (out += b))
    child.on('close', (code) => {
      const time = ((Date.now() - began) / 1000).toFixed(1)
      console.log(
        (code ? 'FAIL ' : 'ok   ') + name + '  ' + time + ' s\n' + out.trim().replace(/^/gm, '     '),
      )
      done(code)
    })
  })
const wanted = process.argv.slice(2)
const pick = (names) => names.filter((n) => !wanted.length || wanted.includes(n))
const codes = await Promise.all(
  pick(['handling', 'contact', 'courses', 'chase', 'street', 'steal', 'online']).map(run),
)
const queue = pick(['city', 'smoke', 'room', 'phone', 'finish', 'graphics'])
const worker = async () => {
  while (queue.length) codes.push(await run(queue.shift()))
}
await Promise.all(Array.from({ length: availableParallelism() >= 8 ? 3 : 2 }, worker))
if (codes.some(Boolean)) process.exit(1)
