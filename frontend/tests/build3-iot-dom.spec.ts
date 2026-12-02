import { expect, test } from '@playwright/test'
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { promisify } from 'node:util'

const backend = process.env.BUILD3_E2E_BACKEND
const mosquitto = process.env.BUILD3_E2E_QA_MOSQUITTO_PUB
const exec = promisify(execFile)
test.skip(!backend || !mosquitto, 'Requires the isolated MQTT, database and browser QA fixture')

test('MQTT-triggered IoT alerts reach the real House WebSocket and React DOM', async ({ page, request }) => {
  test.setTimeout(90000)
  expect(backend).toBe('http://localhost:18094')
  const email = process.env.BUILD3_E2E_EMAIL || 'local@example.test'
  const password = process.env.BUILD3_E2E_PASSWORD!
  const auth = await request.post(backend + '/api/v1/auth/login', { data: { email, password } })
  expect(auth.ok()).toBeTruthy()
  const headers = { Authorization: 'Bearer ' + (await auth.json()).accessToken }
  const houses = await request.get(backend + '/api/v1/houses', { headers })
  const house = (await houses.json()).items.find((item: { name: string }) => item.name === 'Local test house')
  const types = ['ENV_THRESHOLD', 'DEVICE_OFFLINE', 'SENSOR_FAULT'] as const
  const targets = await Promise.all(types.map(async type => {
    const zoneResponse = await request.post(backend + '/api/v1/houses/' + house.id + '/zones',
      { headers, data: { name: type + ' ' + randomUUID() } })
    expect(zoneResponse.status()).toBe(201)
    const { id } = await zoneResponse.json()
    const deviceId = 'IOT-DOM-' + randomUUID()
    const device = await request.post(backend + '/api/v1/zones/' + id + '/devices',
      { headers, data: { deviceId, name: type, type: 'ESP32' } })
    expect(device.status()).toBe(201)
    return { id, deviceId, type }
  }))
  const config = await request.put(backend + '/api/v1/zones/' + targets[0].id + '/config', {
    headers, data: { version: 1, humidityOn: 75, humidityOff: 80, telemetryIntervalSec: 5, heartbeatIntervalSec: 2 },
  })
  expect(config.status(), await config.text()).toBe(200)
  const send = (target: typeof targets[number], suffix: string, payload = {}) =>
    exec(mosquitto!, ['-h', '127.0.0.1', '-p', '51889', '-q', '1',
      '-t', 'swiftletcare/' + house.id + '/' + target.id + '/' + target.deviceId + '/' + suffix,
      '-m', JSON.stringify({ device_id: target.deviceId, timestamp: new Date().toISOString(), ...payload })])

  await page.goto('/')
  const connected = page.waitForEvent('websocket', socket => socket.url().endsWith('/ws/houses/' + house.id))
  await page.getByLabel('Email').fill(email)
  await page.locator('#login-password').fill(password)
  await page.locator('button[type=submit]').click()
  const socket = await connected
  await page.getByRole('button', { name: /Cảnh báo & AI Events/ }).click()
  await expect(page.getByText('Realtime đang kết nối')).toBeVisible()
  await page.evaluate(() => {
    const seen = new Map<string, number>()
    new MutationObserver(() => {
      document.querySelectorAll<HTMLElement>('[data-alert-id]').forEach(row => {
        if (!seen.has(row.dataset.alertId!)) seen.set(row.dataset.alertId!, Date.now())
      })
    }).observe(document.body, { childList: true, subtree: true })
    Object.assign(window, { iotAlertTimes: seen })
  })
  const observed = targets.map(target => socket.waitForEvent('framereceived', frame => {
    const message = JSON.parse(String(frame.payload))
    return message.type === 'alert.created' && message.data.zoneId === target.id && message.data.type === target.type
  }))
  await send(targets[1], 'heartbeat')
  await send(targets[2], 'events', { event_type: 'SENSOR_FAULT', sensor: 'DHT22', reason: 'isolated MQTT fixture' })
  for (let count = 0; count < 3; count++) {
    await send(targets[0], 'telemetry', {
      event_id: randomUUID(), temperature: 28, humidity: 65, co2: 450, light: 40, sensor_status: 'OK',
    })
  }
  for (const event of observed) {
    const { data } = JSON.parse(String((await event).payload))
    await expect(page.locator('[data-alert-id="' + data.id + '"]')).toBeVisible({ timeout: 5000 })
    const dom = await page.evaluate(id =>
      (window as unknown as { iotAlertTimes: Map<string, number> }).iotAlertTimes.get(String(id))!, data.id)
    const verified = await request.get(backend + '/api/v1/alerts/' + data.id, { headers })
    expect(verified.ok()).toBeTruthy()
    expect(await verified.json()).toMatchObject({ id: data.id, type: data.type, zoneId: data.zoneId, createdAt: data.createdAt })
    const elapsedMs = dom - Date.parse(data.createdAt)
    console.log(JSON.stringify({ type: data.type, alertId: data.id, zoneId: data.zoneId,
      createdAt: data.createdAt, domAt: new Date(dom).toISOString(), elapsedMs }))
    expect(elapsedMs).toBeGreaterThanOrEqual(0)
    expect(elapsedMs).toBeLessThanOrEqual(5000)
  }
})
