import { useEffect, useState } from 'react'
import { apiFetch } from './api.js'

export default function ReportPhoto({ src, ...props }) {
  const [photo, setPhoto] = useState(null)
  const local = src.startsWith('data:image/') || src.startsWith('blob:')

  useEffect(() => {
    if (local || !/^[/]api[/]reports[/][a-zA-Z0-9_-]+[/]photo$/.test(src)) return
    const controller = new AbortController()
    let url
    apiFetch(src.slice(4), { signal: controller.signal })
      .then(blob => {
        if (controller.signal.aborted) return
        url = URL.createObjectURL(blob)
        setPhoto({ src, url })
      })
      .catch(() => {
        if (!controller.signal.aborted) setPhoto({ src, failed: true })
      })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [src, local])

  const url = local ? src : photo?.src === src && photo.url
  if (url) return <img {...props} src={url} />
  return <span className={props.className} style={props.style}>{photo?.failed ? '-' : null}</span>
}
