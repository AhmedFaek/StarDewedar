import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'playwright-screenshots')
const VIEWPORTS = [
  { name: '1440', width: 1440, height: 900 },
  { name: '1024', width: 1024, height: 768 },
  { name: '768', width: 768, height: 1024 },
  { name: '375', width: 375, height: 812 },
]
const FAKE_PDF_BUFFER = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

async function setupApiMocks(page, { loggedIn = false } = {}) {
  await page.route('**/challenges.cloudflare.com/turnstile/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `
        window.turnstile = {
          render(el, opts) {
            if (el) {
              el.innerHTML = '<div data-testid="turnstile-stub" style="padding:8px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:12px;color:#0f172a;background:#f8fafc;">Security check verified</div>';
            }
            if (opts && typeof opts.callback === 'function') {
              setTimeout(() => opts.callback('e2e-test-token'), 20);
            }
            return 'widget-1';
          },
          reset() {},
          remove() {},
        };
        if (typeof window.onloadTurnstileCallback === 'function') {
          window.onloadTurnstileCallback();
        }
      `,
    })
  })

  await page.route('**/api/products**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: '11111111-1111-1111-1111-111111111111', name_en: 'Main Distribution Board', name_ar: 'لوحة توزيع رئيسية' },
      ]),
    })
  })

  await page.route('**/api/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjQxMDI0NDQ4MDB9.sig',
      }),
    })
  })

  await page.route('**/api/users/me**', async (route) => {
    if (!loggedIn) {
      await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Unauthorized' }) })
      return
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'user-e2e-1',
        name: 'Test Engineer',
        company_name: 'Example Industrial Co.',
        email: 'engineer.test@example.invalid',
        phone_number: '01000000000',
        whatsapp_number: '01000000000',
      }),
    })
  })

  await page.route('**/api/quotes', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'QT-E2E-001', success: true }),
    })
  })

  await page.route('**/api/boq', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'BOQ-E2E-001', success: true }),
    })
  })

  await page.route('**/api/visits', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'VST-E2E-001', success: true }),
    })
  })

  await page.route('**/api/analytics/**', async (route) => {
    await route.fulfill({ status: 204, body: '' })
  })
}

async function setLanguage(page, lang) {
  await page.addInitScript((targetLang) => {
    window.localStorage.setItem('i18nextLng', targetLang)
  }, lang)
}

test('Render checks: +20 prefix, From your account, valid check, 80% counter, Quote chips, stepper & SuccessState reset', async ({ page }) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })
  await setLanguage(page, 'en')
  await page.addInitScript(() => {
    window.sessionStorage.setItem('sd_access_token', 'eyJhbGciOiJIUzI1NiJ9.eyJleHAiOjQxMDI0NDQ4MDB9.sig')
    window.localStorage.setItem('sd_refresh_token', 'fake-e2e-refresh')
    window.localStorage.setItem('sd_user', JSON.stringify({
      id: 'user-e2e-1',
      name: 'Test Engineer',
      email: 'engineer.test@example.invalid',
    }))
  })
  await setupApiMocks(page, { loggedIn: true })

  await page.goto('/request?type=quote')
  await page.waitForSelector('#quote-first-name')

  // 1. +20 prefix, "From your account" helper, and valid-state check icon
  await expect(page.locator('#quote-phone').locator('..').getByText('EG +20')).toBeVisible()
  await expect(page.getByText('From your account').first()).toBeVisible()
  await expect(page.getByTestId('quote-email-valid-check')).toBeVisible()
  await expect(page.getByTestId('quote-phone-valid-check')).toBeVisible()

  // 2. Stepper shows Optional pill on Quote step 3 and clicking stepper scrolls
  await expect(page.getByRole('button', { name: /Documents/i })).toBeVisible()
  await expect(page.getByText('Optional', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: /Documents/i }).click()

  // 3. Quote scope hint chips do NOT duplicate when clicked twice
  const detailsArea = page.locator('#quote-details')
  const voltageChip = page.getByRole('button', { name: /\+ Voltage/i })
  await voltageChip.click()
  const afterFirstClick = await detailsArea.inputValue()
  await voltageChip.click()
  const afterSecondClick = await detailsArea.inputValue()
  expect(afterSecondClick).toBe(afterFirstClick)

  // 4. Character counter hidden below 80%, shown from 80% as "8,000 / 10,000"
  await detailsArea.fill('a'.repeat(500))
  await expect(page.getByTestId('quote-details-char-count')).toHaveCount(0)
  await detailsArea.fill('a'.repeat(8000))
  await expect(page.getByTestId('quote-details-char-count')).toBeVisible()
  await expect(page.getByTestId('quote-details-char-count')).toHaveText('8,000 / 10,000')

  // 5. Submit Quote -> SuccessState -> "Submit another request" clears form & draft
  await detailsArea.fill('Need 400A distribution board for test facility.')
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'quote-en-1440-filled.png'), fullPage: false })
  await page.getByRole('button', { name: /Save as draft/i }).click()
  const submitQuoteBtn = page.locator('form:visible button[type="submit"]').first()
  await submitQuoteBtn.click()
  await expect(page.getByText('Quote Request Received')).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'quote-en-1440-success.png'), fullPage: false })
  await page.getByRole('button', { name: /Submit another request/i }).click()
  await expect(page.locator('#quote-details')).toHaveValue('')
  const remainingQuoteDraft = await page.evaluate(() =>
    window.localStorage.getItem('sdc:request-draft:v1:user-e2e-1:quote')
  )
  expect(remainingQuoteDraft).toBeNull()

  // 6. BOQ SuccessState + reset
  await page.goto('/request?type=boq')
  await page.waitForSelector('#boq-project-name')
  await page.locator('#boq-project-name').fill('Test Substation')
  await page.locator('#boq-project-location').fill('10th of Ramadan City')
  await page.locator('#boq-project-type').click()
  await page.getByRole('option', { name: /Industrial/i }).click()
  await page.locator('#boq-primary-file').setInputFiles({
    name: 'sample-boq.pdf',
    mimeType: 'application/pdf',
    buffer: FAKE_PDF_BUFFER,
  })
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'boq-en-1440-filled.png'), fullPage: false })
  await page.locator('form:visible button[type="submit"]').click()
  await expect(page.getByText('BOQ Request Received')).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'boq-en-1440-success.png'), fullPage: false })
  await page.getByRole('button', { name: /Submit another request/i }).click()
  await expect(page.locator('#boq-project-name')).toHaveValue('')

  // 7. Visit SuccessState + reset (empty default date, optional time slot)
  await page.goto('/request?type=visit')
  await page.waitForSelector('#visit-factory-name')
  await expect(page.locator('#visit-preferred-date')).toContainText(/Select/i)
  await page.locator('#visit-factory-name').fill('Test Industrial Works')
  await page.locator('#visit-factory-activity').fill('Manufacturing')
  await page.locator('#visit-address').fill('Industrial Zone Plot 12')
  // Pick first enabled date in DatePickerField
  await page.locator('#visit-preferred-date').click()
  await page.locator('[role="dialog"] button:not([disabled])').filter({ hasText: /^\d+$/ }).first().click()
  await page.getByRole('radio', { name: /Morning/i }).click()
  await page.locator('#visit-details').fill('Inspect main switchgear and transformers.')
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'visit-en-1440-filled.png'), fullPage: false })
  await page.locator('form:visible button[type="submit"]').click()
  await expect(page.getByText('Site Visit Requested')).toBeVisible()
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'visit-en-1440-success.png'), fullPage: false })
  await page.getByRole('button', { name: /Submit another request/i }).click()
  await expect(page.locator('#visit-factory-name')).toHaveValue('')
})

test('Responsive LTR & RTL screenshots (1440/1024/768/375) across Quote, BOQ & Visit with zero horizontal overflow', async ({ page }) => {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true })
  await setupApiMocks(page, { loggedIn: false })

  for (const lang of ['en', 'ar']) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setLanguage(page, lang)

      for (const formType of ['quote', 'boq', 'visit']) {
        await page.goto(`/request?type=${formType}`)
        await page.waitForSelector('form:visible')
        await page.waitForTimeout(150)

        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `Horizontal overflow on ${formType} (${lang} ${vp.name}px)`).toBeLessThanOrEqual(1)

        await page.screenshot({
          path: path.join(SCREENSHOT_DIR, `${formType}-${lang}-${vp.name}-empty.png`),
          fullPage: false,
        })

        // Capture error state on 1440 & 375 (force click because button uses aria-disabled="true" so real users can click to trigger validation)
        if (vp.name === '1440' || vp.name === '375') {
          await page.locator('form:visible button[type="submit"]').click({ force: true })
          await page.waitForTimeout(150)
          await page.screenshot({
            path: path.join(SCREENSHOT_DIR, `${formType}-${lang}-${vp.name}-error.png`),
            fullPage: false,
          })
        }
      }
    }
  }
})

