import { useEffect, useState } from 'react'
import { api, ApiError } from '../services/api'

export default function AlertSnapshot({ id, alertId }: { id: number; alertId: number }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [enlarged, setEnlarged] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl = ''

    void api.getSnapshotBlob(id, controller.signal).then(blob => {
      if (controller.signal.aborted) return
      objectUrl = URL.createObjectURL(blob)
      setUrl(objectUrl)
    }).catch(err => {
      if (controller.signal.aborted) return
      const status = err instanceof ApiError ? err.status : undefined
      if (status === 401) setError('Phiên đăng nhập đã hết hạn.')
      else if (status === 403) setError('Bạn không có quyền xem ảnh bằng chứng này.')
      else if (status === 404) setError('Không tìm thấy ảnh bằng chứng.')
      else setError('Không tải được ảnh bằng chứng. Hãy kiểm tra kết nối và thử lại.')
    })

    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, attempt])

  if (error) return (
    <>
      <p role="status">{error}</p>
      <button type="button" className="alert-detail-button" onClick={() => {
        setUrl('')
        setError('')
        setAttempt(value => value + 1)
      }}>Thử tải lại ảnh</button>
    </>
  )
  if (!url) return <p role="status">Đang tải ảnh bằng chứng...</p>

  return (
    <button type="button" className="alert-detail-button"
      style={{ display: 'block', maxWidth: '100%', padding: 0 }}
      aria-label={enlarged ? 'Thu nhỏ ảnh bằng chứng' : 'Xem ảnh bằng chứng lớn hơn'}
      aria-pressed={enlarged} onClick={() => setEnlarged(value => !value)}>
      <img src={url} alt={`Ảnh bằng chứng của cảnh báo ${alertId}`}
        style={{ display: 'block', maxWidth: '100%', maxHeight: enlarged ? 'none' : 360, height: 'auto', objectFit: 'contain', borderRadius: 8 }}
        onError={() => setError('Tệp ảnh bằng chứng không đọc được.')} />
    </button>
  )
}
