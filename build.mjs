import { build } from 'esbuild'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// probe is extra code appended to src/main.js. Only the browser tests use it,
// to read the running game. The published page is built without it.
export async function bundle(probe = '') {
  const plugins = []
  if (probe)
    plugins.push({
      name: 'probe',
      setup(b) {
        b.onLoad({ filter: /src[\\/]main\.js$/ }, async ({ path }) => ({
          contents: (await readFile(path, 'utf8')) + '\n' + probe,
          loader: 'js',
        }))
      },
    })
  const files = (
    await build({
      entryPoints: ['src/main.js'],
      bundle: true,
      minify: true,
      write: false,
      loader: { '.woff': 'dataurl', '.woff2': 'dataurl' },
      outdir: 'dist',
      target: 'es2020',
      plugins,
    })
  ).outputFiles
  const js = files.find((f) => f.path.endsWith('.js')).text
  const css = files.find((f) => f.path.endsWith('.css')).text
  return (await readFile('src/game.html', 'utf8'))
    .replace('/*styles*/', () => css)
    .replace('/*game*/', () => js.replace(/<\/script/gi, '<\\/script'))
}
if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const packages = [
    'three',
    '@fontsource/barlow',
    '@fontsource/barlow-condensed',
    '@fontsource/racing-sans-one',
    'peerjs',
    'peerjs-js-binarypack',
    '@msgpack/msgpack',
    'eventemitter3',
    'webrtc-adapter',
    'sdp',
  ]
  const licenses = await Promise.all(
    packages.map(async (name) => {
      const folder = 'node_modules/' + name + '/'
      const file = (await readdir(folder)).find((f) => /^licen[cs]e/i.test(f))
      return name + '\n' + (await readFile(folder + file, 'utf8'))
    }),
  )
  await writeFile('index.html', (await bundle()) + '\n<!--\n' + licenses.join('\n') + '\n-->\n')
}
