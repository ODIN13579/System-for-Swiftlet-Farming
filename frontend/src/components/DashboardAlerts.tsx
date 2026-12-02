import { useAlertSession } from './AlertSession'

import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowRight, Image as ImageIcon } from 'lucide-react'
import {
  api,
  type AlertLevel,
  type AlertRecord,
} from '../services/api'

type SnapshotItem = {
  alert: AlertRecord
  url: string
}

function formatTime(value: string) {
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function levelText(level: AlertLevel) {
  return level === 'CRITICAL' ? 'Nghiêm trọng' : 'Cảnh báo'
}

function DashboardSnapshots({ houseId, zoneId, revision, onOpenAlert }: {
  houseId: number
  zoneId: number
  revision: number
  onOpenAlert: (id: number) => void
}) {
  const [items, setItems] = useState<SnapshotItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const urls = new Set<string>()

    async function loadImage(alert: AlertRecord) {
      if (alert.snapshotId == null) return null
      let url = ''
      try {
        const blob = await api.getSnapshotBlob(alert.snapshotId, signal)
        if (signal.aborted) return null
        url = URL.createObjectURL(blob)
        urls.add(url)
        const image = new Image()
        image.src = url
        await image.decode()
        return signal.aborted ? null : { alert, url }
      } catch {
        if (urls.delete(url)) URL.revokeObjectURL(url)
        return null
      }
    }

    async function loadSnapshots() {
      setLoading(true)
      setItems([])
      setError('')
      const loaded: SnapshotItem[] = []
      try {
        for (let page = 0; loaded.length < 5; page++) {
          const result = await api.getAlerts(houseId, { zoneId, page, size: 20, hasSnapshot: true }, signal)
          if (signal.aborted) return
          for (let index = 0; index < result.items.length && loaded.length < 5;) {
            const batch = result.items.slice(index, index + 5 - loaded.length)
            index += batch.length
            const images = await Promise.all(batch.map(loadImage))
            if (signal.aborted) return
            loaded.push(...images.filter(image => image !== null))
          }
          if (page + 1 >= result.page.totalPages || result.items.length === 0) break
        }
      } catch {
        if (!signal.aborted) setError('Không tải được danh sách ảnh bằng chứng.')
      } finally {
        if (!signal.aborted) {
          setItems(loaded)
          setLoading(false)
        }
      }
    }

    void loadSnapshots()
    return () => {
      controller.abort()
      urls.forEach(url => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [houseId, zoneId, revision])

  return (
    <section style={{ marginTop: 20 }}>
      <div className="panel-heading">
        <h3>Ảnh bất thường gần đây</h3>
        <ImageIcon size={20} />
      </div>

      {loading && <p role="status">Đang tải ảnh bằng chứng...</p>}
      {error && <p role="status">{error}</p>}
      {!loading && !error && items.length === 0 && <p>Chưa có ảnh bằng chứng để hiển thị.</p>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 12 }}>
        {items.map(({ alert, url }) => (
          <button key={alert.id} type="button" className="alert-detail-button"
            onClick={() => onOpenAlert(alert.id)}
            style={{ display: 'block', textAlign: 'left', whiteSpace: 'normal', minWidth: 0 }}>
            <img src={url} alt={`Ảnh bất thường của cảnh báo ${alert.id}`}
              style={{ display: 'block', width: '100%', height: 130, objectFit: 'contain', borderRadius: 7 }} />
            <span style={{ display: 'block', marginBlock: 4, fontWeight: 600 }}>{alert.type} · {levelText(alert.level)}</span>
            <span style={{ display: 'block', marginBlock: 4, fontSize: 12 }}>{formatTime(alert.detectedAt ?? alert.createdAt)}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

export default function DashboardAlerts({
  zoneId,
  onOpenAlerts,
  onOpenAlert,
}: {
  zoneId: number
  onOpenAlerts: () => void
  onOpenAlert: (id: number) => void
}) {
  const { houseId, revision } = useAlertSession()
  const [alerts, setAlerts] = useState<AlertRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')

      try {
        if (houseId === '') return
        const result = await api.getAlerts(houseId, {
          zoneId,
          page: 0,
          size: 100,
        })

        if (!cancelled) {
          setAlerts(
            [...result.items].sort(
              (a, b) =>
                Date.parse(b.createdAt) - Date.parse(a.createdAt),
            ),
          )
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Không tải được cảnh báo từ Backend.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()

    return () => { cancelled = true }
  }, [houseId, zoneId, revision])

  const unresolved = alerts.filter(
    (alert) => alert.status !== 'RESOLVED',
  )
  const critical = unresolved.filter(
    (alert) => alert.level === 'CRITICAL',
  )
  const recent = unresolved.slice(0, 5)

  return (
    <article className="panel" style={{ padding: 20, marginTop: 20 }}>
      <div className="panel-heading">
        <div>
          <h2>Cảnh báo gần đây</h2>
          <p>Tự cập nhật theo cảnh báo mới</p>
        </div>

        <button
          type="button"
          className="alert-detail-button"
          onClick={onOpenAlerts}
        >
          Mở Alert Center <ArrowRight size={15} />
        </button>
      </div>

      <div className="metrics-grid" style={{ marginBottom: 16 }}>
        <div className="metric-card">
          <div className="metric-label">Chưa xử lý</div>
          <div className="metric-value">{unresolved.length}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Nghiêm trọng</div>
          <div className="metric-value">{critical.length}</div>
        </div>
      </div>

      {loading && <p role="status">Đang tải cảnh báo...</p>}

      {error && (
        <p role="alert">
          Không tải được cảnh báo: {error}
        </p>
      )}

      {!loading && !error && recent.length === 0 && (
        <p>Hiện không có cảnh báo chưa xử lý trong khu vực này.</p>
      )}

      <div className="alert-list">
        {recent.map((alert) => (
          <div className="alert-row" key={alert.id}>
            <div
              className={`alert-symbol ${
                alert.level === 'CRITICAL' ? 'critical' : 'warning'
              }`}
            >
              <AlertTriangle size={18} />
            </div>
            <div className="alert-info">
              <strong>
                {alert.level === 'CRITICAL'
                  ? 'Nghiêm trọng'
                  : 'Cảnh báo'}{' '}
                · {alert.message || alert.type}
              </strong>
              <span>
                {alert.status === 'NEW'
                  ? 'Mới'
                  : 'Đang xử lý'}{' '}
                · {formatTime(alert.createdAt)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {houseId !== '' && <DashboardSnapshots key={`${houseId}:${zoneId}`} houseId={houseId} zoneId={zoneId} revision={revision} onOpenAlert={onOpenAlert} />}
    </article>
  )
}
