import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface QRCodeDisplayProps {
  value: string
  size?: number
  className?: string
  alt?: string
}

export function QRCodeDisplay({ value, size = 130, className = '', alt = 'Document Verification QR Code' }: QRCodeDisplayProps) {
  const [dataUrl, setDataUrl] = useState<string>('')
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!value) {
      setDataUrl('')
      return
    }

    let isMounted = true
    QRCode.toDataURL(value, {
      width: size,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (isMounted) {
          setDataUrl(url)
          setError(false)
        }
      })
      .catch(() => {
        if (isMounted) {
          setError(true)
        }
      })

    return () => {
      isMounted = false
    }
  }, [value, size])

  if (error || !dataUrl) {
    return (
      <div
        className={`qr-code-placeholder flex items-center justify-center bg-muted/20 border border-dashed rounded text-xs text-muted ${className}`}
        style={{ width: size, height: size }}
      >
        <span>QR Unavailable</span>
      </div>
    )
  }

  return (
    <div className={`qr-code-container inline-block p-1.5 bg-white rounded border shadow-sm ${className}`} data-testid="qr-code-display">
      <img
        src={dataUrl}
        alt={alt}
        width={size}
        height={size}
        className="block"
        loading="lazy"
      />
    </div>
  )
}
