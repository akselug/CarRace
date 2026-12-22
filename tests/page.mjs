import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { bundle } from '../build.mjs'

// A copy of the page that also lets the test read the running game. The
// published index.html has no such handle.
const probe = `globalThis.apex = {
  get race() { return race },
  get state() { return state },
  get view() { return view },
}`
export async function browse(test) {
  const folder = await mkdtemp(join(tmpdir(), 'apex-test-'))
  const file = join(folder, 'index.html')
  await writeFile(file, await bundle(probe))
  const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  const errors = []
  const open = async (options, prepare) => {
    const page = await browser.newPage(options)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 800))
    })
    await prepare?.(page)
    await page.goto(pathToFileURL(file).href)
    return page
  }
  try {
    await test({ browser, open, errors })
    if (errors.length) throw new Error('Page errors:\n' + errors.join('\n'))
  } finally {
    await browser.close()
    await rm(folder, { recursive: true, force: true })
  }
}
