import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chromium } from 'playwright-core'
import { loadClientBundle, makeStatefulReact } from '../stateful-react.js'

test('Inbox leaves the hidden sidebar switch clickable and out of the caption drag band (#4117)', async (t) => {
  const code = await loadClientBundle(`
    export { SHELL_CSS, botOwnCss } from './src/client/styles.js'
    export { UI_CSS } from './src/client/ui/index.js'
    export { INBOX_CSS } from './src/client/inbox.js'
  `)
  const mod = { exports: {} }
  const { React } = makeStatefulReact()
  new Function('module', 'exports', 'require', code)(mod, mod.exports, () => React)
  const { SHELL_CSS, UI_CSS, INBOX_CSS, botOwnCss } = mod.exports
  let browser
  try {
    browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE_PATH })
  } catch (error) {
    if (process.env.CI || process.env.BROWSER_EXECUTABLE_PATH || !/not found|doesn't exist|not installed/i.test(error.message)) throw error
    browser = await chromium.launch({ channel: 'chrome' }).catch(() => null)
    if (!browser) return t.skip('Chromium or Chrome is required for the Inbox layout regression')
  }
  t.after(() => browser.close())
  const page = await browser.newPage()
  for (const frame of ['windows', 'mac', 'fullscreen', 'web', 'darwin']) {
    const titlebar = frame !== 'web' && frame !== 'darwin'
    await page.setViewportSize({ width: frame === 'web' ? 375 : 769, height: 640 })
    // Two body portals, with the sidebar collapsed and Inbox filling the window.
    await page.setContent(`<!doctype html><html ${frame === 'darwin' ? 'data-platform="darwin"' : ''} ${titlebar ? 'data-windows-titlebar' : ''} ${frame === 'fullscreen' ? 'data-fullscreen' : ''}>
      <style>${botOwnCss(UI_CSS + SHELL_CSS + INBOX_CSS)}
        html[data-platform=darwin]{--bt-top-clearance:48px}
        :root{--bt-font:Arial,sans-serif;--bt-titlebar-h:52px;--bt-caption-start:${frame === 'mac' ? 76 : 0}px}
      </style>
      <button class="bt-title-toggle ${titlebar ? '' : 'bt-round'}" data-left="hidden">☰</button>
      <div class="bt-pane bt-ib-pane" style="left:0"><div class="bt-ib-page">
        <header class="bt-ib-top" data-window-drag><div class="bt-ib-top-in"><div class="bt-ib-head-row">
          <div class="bt-ib-head-left"><h1>Inbox</h1><div class="bt-seg bt-ib-seg">
            <button>Waiting for you <span class="bt-ib-tab-n">12</span></button>
            <button>New replies <span class="bt-ib-tab-n">13</span></button>
          </div></div><button class="bt-icon-btn bt-ib-close">×</button>
        </div></div></header>
      </div></div>`)
    const toggle = page.locator('.bt-title-toggle')
    const box = await toggle.boundingBox()
    const target = () => toggle.evaluate(el => {
      const r = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
    })
    assert.equal(await target(), true, frame)
    if (frame === 'windows' || frame === 'mac') {
      const dragStart = await page.locator('.bt-ib-pane').evaluate(pane => parseFloat(getComputedStyle(pane, '::before').left))
      assert.ok(dragStart >= box.x + box.width, frame)
    } else {
      const heading = await page.locator('h1').boundingBox()
      assert.ok(heading.x >= box.x + box.width || heading.y >= box.y + box.height, frame)
    }
    if (frame === 'darwin') {
      const drag = await page.locator('.bt-ib-top').boundingBox()
      assert.ok(drag.x >= box.x + box.width || drag.y >= box.y + box.height, frame)
    }
    const tab = await page.locator('.bt-ib-seg button').last().boundingBox()
    const close = await page.locator('.bt-ib-close').boundingBox()
    assert.ok(tab.x + tab.width <= close.x || tab.y >= close.y + close.height, frame)
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div class="bt-ui-dialog-mask" data-layer="CONSOLE"></div>'))
    assert.equal(await target(), false, 'Settings still blocks the switch')
    await page.evaluate(() => {
      document.querySelector('.bt-ui-dialog-mask').remove()
      document.body.insertAdjacentHTML('afterbegin', '<div class="bt-pane bt-voice-pane" style="left:0"></div>')
    })
    assert.equal(await target(), false, 'another pane blocks the switch even if mounted first')
  }
})
