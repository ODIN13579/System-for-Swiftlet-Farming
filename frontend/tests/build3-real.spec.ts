
import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const backend = process.env.BUILD3_E2E_BACKEND
test.skip(!backend, 'Requires an isolated backend with the local QA seed')

test('Admin account workflow and OWNER/VIEWER access use real Backend authorization', async ({ page, request, browser }) => {
  test.skip(process.env.BUILD3_E2E_ADMIN_SQL !== '1', 'Requires the isolated QA admin seed')
  const admin = 'admin-remediation@qa.invalid'
  const qaPassword = process.env.BUILD3_E2E_PASSWORD!
  const owner = process.env.BUILD3_E2E_EMAIL || 'local@example.test'
  const viewer = 'viewer-' + randomUUID() + '@qa.invalid'
  const initial = 'QA-once-' + randomUUID()
  const changed = 'QA-rotated-' + randomUUID()
  const loginApi = (email: string, password: string) =>
    request.post(backend + '/api/v1/auth/login', { data: { email, password } })
  const loginUi = async (target: typeof page, email: string, password: string) => {
    await target.goto('/')
    await target.getByLabel('Email').fill(email)
    await target.locator('#login-password').fill(password)
    await target.locator('button[type=submit]').click()
    await expect(target.getByRole('button', { name: 'Tổng quan', exact: true })).toBeVisible()
  }

  await loginUi(page, admin, qaPassword)
  await page.getByRole('button', { name: 'Quản lý tài khoản' }).click()
  await page.getByLabel(/Email đăng nhập/).fill(viewer)
  await page.getByLabel(/^Mật khẩu/).fill(initial)
  await page.getByLabel(/Nhà được gán/).selectOption({ label: 'Local test house' })
  await page.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click()
  await expect(page.getByText('Tạo tài khoản thành công.')).toBeVisible()
  const viewerRow = page.getByRole('row').filter({ hasText: viewer })
  await expect(viewerRow).toBeVisible()

  for (const [email, password] of [[owner, qaPassword], [viewer, initial]]) {
    const session = await loginApi(email, password)
    expect(session.ok()).toBeTruthy()
    const token = (await session.json()).accessToken
    expect((await request.get(backend + '/api/v1/admin/users', { headers: { Authorization: 'Bearer ' + token } })).status()).toBe(403)
  }

  const viewerContext = await browser.newContext()
  try {
    const viewerPage = await viewerContext.newPage()
    await loginUi(viewerPage, owner, qaPassword)
    await expect(viewerPage.getByRole('button', { name: 'Quản lý tài khoản' })).toHaveCount(0)
    await viewerPage.getByRole('button', { name: 'Đăng xuất' }).click()
    await loginUi(viewerPage, viewer, initial)
    await expect(viewerPage.getByRole('button', { name: 'Quản lý tài khoản' })).toHaveCount(0)
    await viewerPage.getByRole('button', { name: 'Hồ sơ cá nhân' }).click()
    await viewerPage.locator('#profile-current-password').fill(initial)
    await viewerPage.locator('#profile-new-password').fill(changed)
    await viewerPage.locator('#profile-confirm-password').fill(changed)
    await viewerPage.getByRole('button', { name: 'Đổi mật khẩu' }).click()
    await expect(viewerPage.locator('#login-password')).toBeVisible()
    expect((await loginApi(viewer, initial)).status()).toBe(401)
    expect((await loginApi(viewer, changed)).ok()).toBeTruthy()

    page.once('dialog', dialog => dialog.accept())
    await viewerRow.getByRole('button', { name: 'Vô hiệu hóa' }).click()
    await expect(viewerRow.getByText('Đã vô hiệu hóa')).toBeVisible()
    expect((await loginApi(viewer, changed)).status()).toBe(401)
  } finally {
    await viewerContext.close()
  }
})

test('Dashboard displays the five newest readable private snapshots on a real backend', async ({ page, request }) => {
  test.skip(process.env.BUILD3_E2E_GALLERY_SQL !== '1', 'Requires the isolated gallery SQL fixture')
  await page.goto('/')
  await page.getByLabel('Email').fill(process.env.BUILD3_E2E_EMAIL || 'local@example.test')
  await page.locator('#login-password').fill(process.env.BUILD3_E2E_PASSWORD!)
  await page.locator('button[type=submit]').click()
  const zonePicker = page.getByLabel('Khu vực')
  const zone = await zonePicker.getByRole('option', { name: 'Gallery acceptance QA' }).getAttribute('value')
  const reply = page.waitForResponse(response => response.request().method() === 'GET'
    && new URL(response.url()).searchParams.get('hasSnapshot') === 'true'
    && new URL(response.url()).searchParams.get('zoneId') === zone)
  await zonePicker.selectOption({ label: 'Gallery acceptance QA' })
  const response = await reply
  const token = await response.request().headerValue('authorization')
  expect(token).toBeTruthy()
  const source = await request.get(response.url(), { headers: { Authorization: token! } })
  expect(source.status()).toBe(200)
  const { items } = await source.json()
  expect(items.map((item: { message: string }) => item.message))
    .toEqual([7, 6, 5, 4, 3, 2, 1].map(number => 'QA gallery ' + number))
  const gallery = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Ảnh bất thường gần đây' }) })
  const images = gallery.getByRole('img')
  await expect(images).toHaveCount(5)
  expect(await images.evaluateAll(nodes => nodes.map(node => (node as HTMLImageElement).alt)))
    .toEqual(items.slice(1, 6).map((item: { id: number }) => 'Ảnh bất thường của cảnh báo ' + item.id))
  const anonymous = await request.get(backend + '/api/snapshots/' + items[1].snapshotId)
  expect(anonymous.status()).toBe(401)
  await gallery.getByRole('button', { name: new RegExp('Ảnh bất thường của cảnh báo ' + items[1].id) }).click()
  await expect(page.getByRole('dialog').getByText('QA gallery 6', { exact: true }).first()).toBeVisible()
})

test('Reports matches the QA PostgreSQL aggregate in the DOM, JSON and CSV', async ({ page, request }) => {
  test.skip(process.env.BUILD3_E2E_REPORT_SQL !== '1', 'Requires the isolated two-row Reports SQL fixture')
  await page.goto('/')
  await page.getByLabel('Email').fill(process.env.BUILD3_E2E_EMAIL || 'local@example.test')
  await page.locator('#login-password').fill(process.env.BUILD3_E2E_PASSWORD!)
  await page.locator('button[type=submit]').click()
  await page.getByRole('button', { name: /Thống kê & Báo cáo/ }).click()
  await page.locator('input[type="datetime-local"]').first().fill('2026-11-29T08:00')
  await page.locator('input[type="datetime-local"]').last().fill('2026-11-29T10:00')
  const aggregate = page.waitForResponse(response => {
    const url = new URL(response.url())
    return response.request().method() === 'GET'
      && url.pathname.endsWith('/reports/environment')
      && url.searchParams.get('from') === '2026-11-29T08:00:00+07:00'
  })
  await page.locator('select').filter({ has: page.getByRole('option', { name: 'Local test house', exact: true }) })
    .selectOption({ label: 'Local test house' })
  const uiResponse = await aggregate
  await expect(page.getByText(/1 nhóm dữ liệu/)).toBeVisible()
  const authorization = await uiResponse.request().headerValue('authorization')
  expect(authorization).toBeTruthy()
  const json = await request.get(uiResponse.url(), { headers: { Authorization: authorization! } })
  expect(json.ok()).toBeTruthy()
  const { points } = await json.json()
  expect(points).toEqual([expect.objectContaining({
    sampleCount: 2, avgTemperature: 25, minTemperature: 20, maxTemperature: 30,
  })])
  expect(points[0].timestamp).toMatch(/\+07:00$/)
  expect(Date.parse(points[0].timestamp)).toBe(Date.parse('2026-11-29T08:00:00+07:00'))
  await expect(page.locator('.recharts-wrapper').first()).toBeVisible()
  await expect(page.getByText(/^25\s+°C$/).first()).toBeVisible()
  await expect(page.getByText('08:00:00 29/11/2026 – 10:00:00 29/11/2026')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Xuất CSV' }).click()
  const path = await (await download).path()
  expect(path).not.toBeNull()
  const [header, row] = (await readFile(path!, 'utf8')).trim().split(/\r?\n/)
  expect(header).toBe('timestamp_utc_plus_7,sample_count,avg_temperature_celsius,min_temperature_celsius,max_temperature_celsius')
  const [timestamp, ...numbers] = row.split(',')
  expect(timestamp).toMatch(/\+07:00$/)
  expect(Date.parse(timestamp)).toBe(Date.parse(points[0].timestamp))
  expect(numbers.map(Number)).toEqual([2, 25, 20, 30])
})

test('Persisted CountLog refreshes the open camera dashboard via WebSocket', async ({ page, request }) => {
  test.setTimeout(60000)
  const email = process.env.BUILD3_E2E_EMAIL || 'local@example.test'
  const password = process.env.BUILD3_E2E_PASSWORD!
  const auth = await request.post(backend + '/api/v1/auth/login', { data: { email, password } })
  expect(auth.ok()).toBeTruthy()
  const headers = { Authorization: 'Bearer ' + (await auth.json()).accessToken }
  const houses = await request.get(backend + '/api/v1/houses', { headers })
  const house = (await houses.json()).items.find((item: { name: string }) => item.name === 'Local test house')
  const zone = await request.post(backend + '/api/v1/houses/' + house.id + '/zones', {
    headers, data: { name: 'CountLog QA ' + randomUUID() },
  })
  expect(zone.status()).toBe(201)
  const { id: zoneId } = await zone.json()
  const camera = await request.post(backend + '/api/v1/zones/' + zoneId + '/devices', {
    headers, data: { deviceId: 'CAM-' + randomUUID(), name: 'CountLog QA Camera', type: 'CAMERA' },
  })
  expect(camera.status()).toBe(201)
  const { id: deviceId } = await camera.json()

  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.locator('button[type=submit]').click()
  const connecting = page.waitForEvent('websocket', socket => socket.url().endsWith('/ws/devices/' + deviceId))
  await page.getByLabel('Khu vực').selectOption(String(zoneId))
  const socket = await connecting
  await expect(page.getByText('Realtime đã kết nối', { exact: true })).toBeVisible()
  await expect(page.getByText('Chưa có dữ liệu trong khoảng thời gian tìm kiếm.')).toBeVisible()
  const pushed = socket.waitForEvent('framereceived', frame => JSON.parse(String(frame.payload)).type === 'ai.count.updated')

  // Replay inference output from sample-02 under a current QA period.
  const { values } = JSON.parse(await readFile(new URL(
    '../../docs/tests/evidence/build3-ai-fix-20261128/countlog-exact-dom.json', import.meta.url,
  ), 'utf8'))
  const hour = 3600000
  const periodEnd = Math.floor(Date.now() / hour) * hour
  const payload = {
    ...values, deviceId, aggregationType: 'HOURLY',
    periodStart: new Date(periodEnd - hour).toISOString(),
    periodEnd: new Date(periodEnd).toISOString(),
    processedAt: new Date().toISOString(),
  }
  const ingest = () => request.post(backend + '/api/v1/internal/ai/count-logs', {
    headers: { 'X-Service-Key': process.env.BUILD3_E2E_AI_KEY! }, data: payload,
  })
  const stored = await ingest()
  expect(stored.status(), await stored.text()).toBe(201)
  const { id } = await stored.json()
  expect(JSON.parse(String((await pushed).payload)).data).toMatchObject({ id, deviceId, ...values })
  const rows = page.getByRole('table').filter({ hasText: 'Thời gian bắt đầu' }).getByRole('row')
  await expect(rows.nth(1).getByRole('cell').last()).toHaveText(String(values.detectCount))
  const cells = await rows.nth(1).getByRole('cell').allTextContents()
  expect(cells.slice(-3)).toEqual([values.entryCount, values.exitCount, values.detectCount].map(String))

  const replay = await ingest()
  expect(replay.status()).toBe(200)
  expect(await replay.json()).toMatchObject({ id, ...values })
  const read = await request.get(backend + '/api/v1/devices/' + deviceId + '/count-logs', {
    headers, params: { from: payload.periodStart, to: payload.processedAt },
  })
  expect(read.status()).toBe(200)
  const { items } = await read.json()
  expect(items).toHaveLength(1)
  expect(items[0]).toMatchObject({ id, deviceId, ...values })
  await expect(rows).toHaveCount(2)
  console.log(JSON.stringify({ countLogId: id, deviceId, periodStart: payload.periodStart, ...values }))
})

test('Backend predator Alert reaches React DOM and authenticated snapshot', async ({ page, request }) => {
  // Allow QA fixture setup and image checks without diluting the 5s alert measurement.
  test.setTimeout(60000)
  const password = process.env.BUILD3_E2E_PASSWORD!
  const key = process.env.BUILD3_E2E_AI_KEY!
  const email = process.env.BUILD3_E2E_EMAIL || 'local@example.test'
  const auth = await request.post(backend + '/api/v1/auth/login', { data: { email, password } })
  expect(auth.ok()).toBeTruthy()
  const headers = { Authorization: 'Bearer ' + (await auth.json()).accessToken }
  const houses = await request.get(backend + '/api/v1/houses', { headers })
  const house = (await houses.json()).items.find((item: {name: string}) => item.name === 'Local test house')
  const fixture = randomUUID()
  const zoneResponse = await request.post(backend + '/api/v1/houses/' + house.id + '/zones', {
    headers, data: { name: 'QA Browser ' + fixture },
  })
  expect(zoneResponse.status(), await zoneResponse.text()).toBe(201)
  const zone = await zoneResponse.json()
  const cameraResponse = await request.post(backend + '/api/v1/zones/' + zone.id + '/devices', {
    headers, data: { deviceId: 'CAM-' + fixture, name: 'QA Camera', type: 'CAMERA', enabled: true },
  })
  expect(cameraResponse.status(), await cameraResponse.text()).toBe(201)
  const camera = await cameraResponse.json()
  const serviceHeaders = { 'X-Service-Key': key }

  await page.goto('/')
  const socketReady = page.waitForEvent('websocket', socket => socket.url().endsWith('/ws/houses/' + house.id))
  await page.getByLabel('Email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.locator('button[type=submit]').click()
  const socket = await socketReady
  await page.getByRole('button', { name: /Cảnh báo & AI Events/ }).click()
  await expect(page.getByText('Realtime đang kết nối')).toBeVisible()

  const dashboard = await page.context().newPage()
  await dashboard.goto('/')
  await dashboard.getByLabel('Email').fill(email)
  await dashboard.locator('#login-password').fill(password)
  await dashboard.locator('button[type=submit]').click()
  await dashboard.getByLabel('Khu vực').selectOption(String(zone.id))
  await expect(dashboard.getByText('Chưa có ảnh bằng chứng để hiển thị.')).toBeVisible()

  const evidencePath = process.env.BUILD3_E2E_SNAPSHOT
  const evidence = evidencePath ? {
    name: 'qa.jpg', mimeType: 'image/jpeg', buffer: await readFile(evidencePath),
  } : {
    name: 'qa.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+WjFcAAAAASUVORK5CYII=', 'base64'),
  }
  const upload = await request.post(backend + '/api/ai/snapshots', {
    headers: serviceHeaders,
    multipart: { camera_id: String(camera.id), file: evidence },
  })
  expect(upload.status(), await upload.text()).toBe(201)
  const snapshot = (await upload.json()).snapshot_id
  await page.evaluate(() => {
    const observed = new Map<string, number>()
    new MutationObserver(() => {
      for (const row of document.querySelectorAll<HTMLElement>('[data-alert-id]')) {
        const id = row.dataset.alertId!
        if (!observed.has(id)) observed.set(id, Date.now())
      }
    }).observe(document.body, { childList: true, subtree: true })
    Object.assign(window, { observedAlertTimes: observed })
  })
  const websocketAlert = socket.waitForEvent('framereceived', frame => {
    const message = JSON.parse(String(frame.payload))
    return message.type === 'alert.created' && message.data.zoneId === zone.id
  })
  const published = await request.post(backend + '/api/ai/events', {
    headers: serviceHeaders,
    data: { event_id: randomUUID(), camera_id: camera.id, snapshot_id: snapshot, species: 'OWL', confidence: 0.98 },
  })
  expect(published.status(), await published.text()).toBe(201)
  const { alert_id: id } = await published.json()
  const tile = dashboard.getByRole('button', { name: new RegExp('Ảnh bất thường của cảnh báo ' + id) })
  const row = page.locator('[data-alert-id="' + id + '"]')
  await expect(row).toBeVisible({ timeout: 5000 })
  expect(JSON.parse(String((await websocketAlert).payload)).data.id).toBe(id)
  const dom = await page.evaluate(id =>
    (window as unknown as {observedAlertTimes: Map<string, number>}).observedAlertTimes.get(String(id))!, id,
  )
  const detail = await request.get(backend + '/api/v1/alerts/' + id, { headers })
  expect(detail.ok()).toBeTruthy()
  const metadata = await detail.json()
  expect(metadata).toMatchObject({ type: 'PREDATOR', level: 'CRITICAL', status: 'NEW',
    snapshotId: snapshot, species: 'OWL', confidence: 0.98, cameraName: 'QA Camera' })
  expect(Number.isFinite(Date.parse(metadata.detectedAt))).toBeTruthy()
  const created = metadata.createdAt as string
  const elapsed = dom - Date.parse(created)
  console.log(JSON.stringify({ alertId: id, createdAt: created, domAt: new Date(dom).toISOString(), elapsedMs: elapsed }))
  expect(elapsed).toBeGreaterThanOrEqual(0)
  expect(elapsed).toBeLessThanOrEqual(5000)
  await row.getByRole('button').click()
  const dialog = page.getByRole('dialog')
  const image = dialog.locator('img')
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await expect(dialog.getByText('OWL', { exact: true })).toBeVisible()
  await expect(dialog.getByText('98%', { exact: true })).toBeVisible()
  await dialog.getByRole('button', { name: 'Xem ảnh bằng chứng lớn hơn' }).click()
  await expect(image).toHaveCSS('max-height', 'none')

  await expect(tile).toBeVisible()
  await expect(tile.locator('img')).toHaveCSS('object-fit', 'contain')
  await tile.click()
  await expect(dashboard.getByRole('dialog').locator('img')).toBeVisible()

  await dialog.getByRole('button', { name: 'Tiếp nhận xử lý' }).click()
  await dialog.getByRole('button', { name: 'Đánh dấu đã xử lý' }).click()
  await expect(dialog.getByRole('button', { name: 'Đánh dấu đã xử lý' })).toHaveCount(0)
  const finalAlert = await request.get(backend + '/api/v1/alerts/' + id, { headers })
  expect(await finalAlert.json()).toMatchObject({ status: 'RESOLVED' })
  const history = await request.get(backend + '/api/v1/alerts/' + id + '/history', { headers })
  expect(history.ok()).toBeTruthy()
  expect(await history.json()).toEqual(expect.arrayContaining([
    expect.objectContaining({ fromStatus: 'NEW', toStatus: 'IN_PROGRESS' }),
    expect.objectContaining({ fromStatus: 'IN_PROGRESS', toStatus: 'RESOLVED' }),
  ]))

  const authenticatedImage = await request.get(backend + '/api/snapshots/' + snapshot, { headers })
  expect(authenticatedImage.status()).toBe(200)
  expect(authenticatedImage.headers()['content-type']).toContain(evidence.mimeType)
  expect((await authenticatedImage.body()).equals(evidence.buffer)).toBeTruthy()
  const denied = await page.request.get(backend + '/api/snapshots/' + snapshot, { headers: { Authorization: 'Bearer invalid-token' } })
  expect(denied.status()).toBe(401)
})
