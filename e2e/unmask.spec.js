import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test } from '@playwright/test'

const ALL = ['basket_sneaking', 'confirm_shaming', 'drip_pricing', 'false_urgency', 'forced_action', 'interface_interference', 'subscription_trap']

test('finds every kind of trick in the test shop, and none in the honest version', async ({ page }) => {
  await page.goto('/demo/')
  const bad = await page.evaluate(() => unmask.scan())
  expect([...new Set(bad.findings.map(f => f.pattern))].sort()).toEqual(ALL)
  expect(bad.findings.some(f => f.why.includes('live countdown'))).toBe(true)
  await page.click('#mode')
  await page.waitForSelector('body.fair')
  await page.waitForSelector('#mode:enabled')
  const fair = await page.evaluate(() => unmask.scan())
  expect(fair.findings).toEqual([])
})

test('remembers a countdown and catches it restarting', async ({ page }) => {
  await page.goto('/demo/')
  const first = await page.evaluate(() => unmask.scan())
  expect(first.findings.some(f => f.proof)).toBe(false)
  await page.waitForTimeout(17000)
  await page.reload()
  const second = await page.evaluate(() => unmask.scan())
  expect(second.findings[0].proof).toBe(true)
})

test('scan button shows cards that turn over', async ({ page }) => {
  await page.goto('/demo/')
  await page.click('#scan')
  await expect(page.locator('#deck li')).toHaveCount(14, { timeout: 15000 })
  await page.locator('#deck .front').first().click()
  await expect(page.locator('#deck .flip').first()).toHaveClass(/over/)
  await page.click('#mode')
  await expect(page.locator('#total')).toHaveText('₹1,299')
  await expect(page.locator('#scan')).toBeEnabled()
  await page.click('#scan')
  await expect(page.locator('#count')).toContainText('Nothing found', { timeout: 15000 })
})

test('home page explains the extension and links to the shop', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h2')).toHaveText(['How it works', 'Add it to Chrome'])
  await page.click('text=Try the test shop')
  await expect(page.locator('#head')).toHaveText('Test shop')
})

test('the Chrome extension scans, highlights and shares', async () => {
  // A click on the toolbar icon grants access to the tab. Tests can't click it,
  // so this copy of the extension is given access to the local server instead.
  const dir = mkdtempSync(join(tmpdir(), 'unmask-'))
  cpSync(import.meta.dirname + '/../extension/dist', dir, { recursive: true })
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json')))
  manifest.host_permissions = ['http://127.0.0.1/*']
  manifest.background = { service_worker: 'bg.js' }
  writeFileSync(join(dir, 'bg.js'), '')
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest))
  const context = await chromium.launchPersistentContext('', { channel: 'chromium', executablePath: process.env.CHROME_PATH, args: [`--disable-extensions-except=${dir}`, `--load-extension=${dir}`] })
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker')
  await worker.evaluate(() => chrome.storage.local.set({ api: 'http://127.0.0.1:8010' }))
  const popup = await context.newPage()
  await popup.setViewportSize({ width: 390, height: 600 })
  await popup.goto(`chrome-extension://${worker.url().split('/')[2]}/index.html`)
  const shop = await context.newPage()
  await shop.goto('http://127.0.0.1:8010/demo/')
  await shop.setViewportSize({ width: 1100, height: 800 })
  await shop.bringToFront()
  await popup.getByText('Scan again').evaluate(b => b.click())
  await expect(popup.locator('.big')).toContainText('possible tricks', { timeout: 15000 })
  expect(await popup.locator('li').count()).toBeGreaterThan(8)
  expect(await shop.locator('html > [data-unmask]').count()).toBe(1)
  await popup.getByText('Share result', { exact: true }).evaluate(b => b.click())
  await expect(popup.locator('[role=status]')).toHaveText('Shared. Thank you.')
  await popup.waitForTimeout(2500) // let the cards finish unfolding
  await popup.screenshot({ path: 'docs/extension.png' })
  await shop.screenshot({ path: 'docs/highlights.png' })
  await context.close()
})
