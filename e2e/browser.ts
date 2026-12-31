import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test as base, chromium, type Browser } from '@playwright/test'

/**
 * Starts Chromium on a new profile that already says "this Windows account has a password".
 * With an empty profile, Chromium tries a blank Windows sign-in at every start, and ten of
 * those lock the account. On other systems the extra file does nothing.
 */
function seededProfile() {
  const dir = mkdtempSync(join(tmpdir(), 'pw-seeded-'))
  const now = String(Math.floor((Date.now() / 1000 + 11_644_473_600) * 1_000_000))
  writeFileSync(join(dir, 'Local State'), JSON.stringify({ password_manager: { os_password_blank: false, os_password_last_changed: now } }))
  return dir
}

export const test = base.extend<object, { browser: Browser }>({
  browser: [async ({}, run) => {
    const profile = seededProfile()
    const context = await chromium.launchPersistentContext(profile, {
      executablePath: process.env.CHROMIUM_PATH ?? chromium.executablePath(), headless: false, args: ['--headless=new'],
    })
    await run(context.browser()!)
    await context.close()
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  }, { scope: 'worker' }],
})
export { expect } from '@playwright/test'
