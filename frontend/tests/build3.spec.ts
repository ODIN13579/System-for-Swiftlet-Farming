
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test'

const house = { id: 1, name: 'QA House', active: true }
const zone = { id: 2, houseId: 1, name: 'QA Zone', active: true }
const alert = { id: 42, houseId: 1, zoneId: 2, level: 'CRITICAL', type: 'TEMP_HIGH', status: 'NEW', message: 'QA alert 42', createdAt: '2026-11-27T00:00:00Z' }
const list = (items: unknown[]) => ({ items, page: { totalPages: 1, totalElements: items.length } })

async function setup(page: Page, permission = 'granted', enabled = true, role = 'OWNER', multipleHouses = false) {
  let alerts: typeof alert[] = []
  const sockets: ((message: unknown) => void)[] = []
  await page.addInitScript(({ permission, enabled }) => {
    localStorage.setItem('swiftletcare-notifications-enabled', String(enabled))
    const notices: Array<{ onclick?: () => void }> = []
    Object.assign(window, { notices, focus: () => {}, Notification: class {
      static permission = permission
      constructor() { notices.push(this) }
      close() {}
    } })
  }, { permission, enabled })
  const houseSockets: WebSocketRoute[] = []
  await page.routeWebSocket('**/ws/houses/*', socket => {
    houseSockets.push(socket)
    sockets.push(message => socket.send(JSON.stringify(message)))
  })
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 })
    if (path.endsWith('/login')) return route.fulfill({ json: { accessToken: 'browser-test-token' } })
    if (path.endsWith('/logout')) return route.fulfill({ status: 204 })
    if (path.endsWith('/me')) return route.fulfill({ json: { id: 1, role, email: 'qa@example.test', active: true } })
    if (path.endsWith('/houses')) return route.fulfill({ json: list(multipleHouses ? [house, { ...house, id: 3, name: 'Second House' }] : [house]) })
    if (path.endsWith('/zones')) return route.fulfill({ json: list([zone]) })
    if (path.endsWith('/alerts')) {
      const status = url.searchParams.get('status')
      return route.fulfill({ json: list(alerts.filter(entry => !status || entry.status === status)) })
    }
    if (path.endsWith('/alerts/42')) return route.fulfill({ json: alert })
    if (path.endsWith('/alerts/42/history')) return route.fulfill({ json: [] })
    if (path.endsWith('/environment')) return route.fulfill({ json: { points: [
      { timestamp: '2026-11-27T00:00:00+07:00', sampleCount: 2, avgTemperature: 25, minTemperature: 20, maxTemperature: 30 },
    ] } })
    if (path.endsWith('/environment.csv')) return route.fulfill({
      contentType: 'text/csv', body: 'timestamp_utc_plus_7,avg_temperature_celsius\n2026-11-27T00:00:00+07:00,25\n',
    })
    return route.fulfill({ json: list([]) })
  })
  await page.goto('/')
  await page.getByLabel('Email').fill('qa@example.test')
  await page.locator('#login-password').fill('test-password')
  await page.locator('button[type=submit]').click()
  await expect.poll(() => sockets.length).toBe(1)
  return {
    sockets,
    houseSockets,
    publish(houseId = 1) {
      if (houseId === 1) alerts = [alert]
      sockets.at(-1)?.({ type: 'alert.created', data: { ...alert, houseId } })
    },
  }
}

const noticeCount = (page: Page) => page.evaluate(() =>
  (window as unknown as { notices: unknown[] }).notices.length,
)

for (const status of [403, 404, 0, 401]) {
  test('Predator snapshot handles ' + (status || 'network failure'), async ({ page }) => {
    const qa = await setup(page)
    const predator = { ...alert, type: 'PREDATOR', snapshotId: 12 }
    await page.route('**/api/v1/alerts/42', route => route.fulfill({ json: predator }))
    let failure = status
    await page.route('**/api/snapshots/12', route => {
      expect(route.request().headers().authorization).toBe('Bearer browser-test-token')
      if (!failure) return route.abort()
      return route.fulfill({ status: failure, body: 'QA' })
    })
    qa.publish()
    await page.getByRole('button', { name: /Cảnh báo & AI Events/ }).click()
    await page.locator('[data-alert-id="42"]').getByRole('button').click()
    if (status === 401) {
      await expect(page.locator('#login-password')).toBeVisible()
      return
    }

    const dialog = page.getByRole('dialog')
    const message = status === 403 ? 'Bạn không có quyền xem ảnh bằng chứng này.'
      : status === 404 ? 'Không tìm thấy ảnh bằng chứng.'
        : 'Không tải được ảnh bằng chứng. Hãy kiểm tra kết nối và thử lại.'
    await expect(dialog.getByText(message)).toBeVisible()
    await expect(dialog.locator('img')).toHaveCount(0)
    await expect(dialog.getByText('Loài thiên địch')).toHaveCount(0)
    await expect(dialog.getByText('Độ tin cậy')).toHaveCount(0)
    if (status === 0) {
      failure = 404
      await dialog.getByRole('button', { name: 'Thử tải lại ảnh' }).click()
      await expect(dialog.getByText('Không tìm thấy ảnh bằng chứng.')).toBeVisible()
    }
  })
}

const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+WjFcAAAAASUVORK5CYII='

test('Dashboard fills five slots with readable snapshots after a failed newest image', async ({ page }) => {
  const qa = await setup(page)
  await expect(page.getByText('Chưa có ảnh bằng chứng để hiển thị.')).toBeVisible()
  await page.route('**/api/v1/alerts?*', async route => {
    const query = new URL(route.request().url()).searchParams
    if (!query.has('hasSnapshot')) return route.fallback()
    const items = query.get('page') === '0' ? [48] : [47, 46, 45, 44, 43, 42]
    return route.fulfill({ json: {
      items: items.map(id => ({ ...alert, id, type: 'PREDATOR', snapshotId: id })),
      page: { totalPages: 2 },
    } })
  })
  await page.route('**/api/snapshots/*', route => route.request().url().endsWith('/48')
    ? route.fulfill({ status: 404 })
    : route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }))
  qa.publish()
  const gallery = page.getByRole('heading', { name: 'Ảnh bất thường gần đây' }).locator('xpath=../..')
  await expect(gallery.locator('img')).toHaveCount(5)
  await expect(gallery.locator('img').first()).toHaveAttribute('alt', 'Ảnh bất thường của cảnh báo 47')
  await expect(gallery.locator('img').last()).toHaveAttribute('alt', 'Ảnh bất thường của cảnh báo 43')
})

test('Changing predator evidence revokes the previous object URL', async ({ page }) => {
  const qa = await setup(page)
  await page.evaluate(() => {
    const revoked: string[] = []
    const original = URL.revokeObjectURL.bind(URL)
    URL.revokeObjectURL = url => { revoked.push(url); original(url) }
    Object.assign(window, { revoked })
  })
  let snapshotId = 12
  await page.route('**/api/v1/alerts/42', route => route.fulfill({ json: { ...alert, type: 'PREDATOR', snapshotId } }))
  await page.route('**/api/snapshots/*', route =>
    route.fulfill({ contentType: 'image/png', body: Buffer.from(pixel, 'base64') }))
  qa.publish()
  await page.getByRole('button', { name: /Cảnh báo & AI Events/ }).click()
  const row = page.locator('[data-alert-id="42"]').getByRole('button')
  await row.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('img')).toBeVisible()
  const previous = await dialog.locator('img').getAttribute('src')
  await dialog.locator('.alert-modal-close').click()
  await expect.poll(() => page.evaluate(() =>
    (window as unknown as { revoked: string[] }).revoked,
  )).toContain(previous)
  snapshotId = 13
  await row.click()
  await expect(dialog.locator('img')).toBeVisible()
  await expect(dialog.locator('img')).not.toHaveAttribute('src', previous!)
})

test('Zone configuration distinguishes an uninitialized zone from a routing 404', async ({ page }) => {
  await setup(page)
  let missingCode = 'RESOURCE_NOT_FOUND'
  await page.route('**/api/v1/zones/2/config', async route => {
    if (route.request().method() === 'PUT') {
      const input = route.request().postDataJSON()
      expect(input).toMatchObject({ version: 0, telemetryIntervalSec: 5, heartbeatIntervalSec: 2 })
      return route.fulfill({ json: { ...input, id: 1, zoneId: 2, version: 1, updatedAt: '2026-11-27T00:00:00Z' } })
    }
    return route.fulfill({ status: 404, json: { code: missingCode, message: 'Resource not found' } })
  })
  await page.getByRole('button', { name: 'Cấu hình ngưỡng' }).click()
  await expect(page.getByText('API 404: Resource not found')).toBeVisible()
  await expect(page.getByLabel('Nhà yến')).toBeEnabled()
  await expect(page.getByLabel('Khu vực')).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'Độ ẩm', exact: true })).toBeVisible()
  const save = page.getByRole('button', { name: 'Lưu cấu hình' })
  await expect(save).toBeDisabled()

  missingCode = 'ZONE_CONFIG_NOT_INITIALIZED'
  await page.getByRole('button', { name: 'Tải lại' }).click()
  await expect(page.getByText(/Khu vực chưa có cấu hình/)).toBeVisible()
  await save.click()
  await expect(page.getByText('Đã lưu cấu hình.')).toBeVisible()
  await expect(page.getByText(/Phiên bản: 1/)).toBeVisible()
})

test('Dashboard notification, House filter, deduplication, deep link and logout', async ({ page }) => {
  const qa = await setup(page)
  await expect(page.getByRole('button', { name: /Quản lý tài khoản/ })).toHaveCount(0)
  qa.publish(99)
  qa.publish()
  qa.publish()
  await expect.poll(() => noticeCount(page)).toBe(1)
  await expect(page.locator('.alert-nav-count')).toHaveText('1')
  await page.evaluate(() =>
    (window as unknown as { notices: { onclick: () => void }[] }).notices[0].onclick(),
  )
  await expect(page).toHaveURL(/\?alertId=42$/)
  await expect(page.locator('[data-alert-id="42"]')).toBeVisible()
  await expect(page.getByRole('dialog')).toContainText('QA alert 42')
  expect(qa.sockets).toHaveLength(1)
  await page.getByRole('dialog').locator('.alert-modal-close').click()
  await page.getByRole('button', { name: 'Đăng xuất' }).click()
  await expect(page.locator('#login-password')).toBeVisible()
})

for (const [permission, enabled] of [['denied', true], ['granted', false]] as const) {
  test('updates alerts without notification when ' + permission + '/' + enabled, async ({ page }) => {
    const qa = await setup(page, permission, enabled)
    qa.publish()
    await expect(page.locator('.alert-nav-count')).toHaveText('1')
    expect(await noticeCount(page)).toBe(0)
  })
}

test('report and CSV share a UTC+7 aggregate query with a UTC browser', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: /Thống kê & Báo cáo/ }).click()
  const response = page.waitForResponse(url => url.url().includes('/reports/environment?'))
  await page.locator('select').filter({ has: page.locator('option[value="1"]', { hasText: 'QA House' }) }).selectOption('1')
  await page.locator('select').filter({ has: page.locator('option[value="2"]', { hasText: 'QA Zone' }) }).selectOption('2')
  const aggregate = new URL((await response).url())
  expect(aggregate.searchParams.get('from')).toMatch(/T00:00:00\+07:00$/)
  expect(aggregate.searchParams.get('granularity')).toBe('HOURLY')
  const csv = page.waitForResponse(url => url.url().includes('/reports/environment.csv?'))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  expect(new URL((await csv).url()).search).toBe(aggregate.search)
  expect((await download).suggestedFilename()).toBe('swiftletcare-environment.csv')
})

test('Dashboard, Alerts, Reports and Admin fit the supported viewport widths', async ({ page }) => {
  await setup(page, 'denied', false, 'ADMIN')
  for (const width of [360, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const title of ['Tổng quan', 'Cảnh báo & AI Events', 'Thống kê & Báo cáo', 'Quản lý tài khoản']) {
      await page.locator('nav button').filter({ has: page.getByText(title, { exact: true }) }).click()
      const dimensions = await page.evaluate(() => ({
        documentWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      }))
      expect(dimensions.documentWidth, title + ' at ' + width).toBeLessThanOrEqual(dimensions.viewportWidth)
    }
  }
})

test('401 on authenticated data routes returns the user to login', async ({ page }) => {
  await setup(page)
  await page.route('**/api/v1/houses?*', route => route.fulfill({ status: 401 }))
  await page.getByRole('button', { name: /Thống kê & Báo cáo/ }).click()
  await expect(page.locator('#login-password')).toBeVisible()
})

test('switching House closes the old alert socket and reconnects only the new scope', async ({ page }) => {
  const qa = await setup(page, 'granted', true, 'OWNER', true)
  const previous = qa.houseSockets[0]
  let previousClosed = false
  previous.onClose(() => { previousClosed = true })
  await page.getByLabel('Nhà yến', { exact: true }).selectOption('3')
  await expect.poll(() => previousClosed).toBe(true)
  await expect.poll(() => qa.houseSockets.length).toBe(2)
  const current = qa.houseSockets[1]
  expect(current.url()).toMatch(/\/3$/)
  current.send(JSON.stringify({ type: 'alert.created', data: alert }))
  current.send(JSON.stringify({ type: 'alert.created', data: { ...alert, id: 45, houseId: 3 } }))
  await expect.poll(() => noticeCount(page)).toBe(1)
  current.close({ code: 1011 })
  await expect.poll(() => qa.houseSockets.length).toBe(3)
  expect(qa.houseSockets[2].url()).toMatch(/\/3$/)
  qa.houseSockets[2].send(JSON.stringify({ type: 'alert.created', data: { ...alert, id: 46, houseId: 3 } }))
  await expect.poll(() => noticeCount(page)).toBe(2)
})
