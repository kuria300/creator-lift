import { useState } from 'react'
import { ImageOff } from 'lucide-react'

// offer cover picture; falls back to a neutral placeholder (same box as the image) when the offer
// has no image or it fails to load, the same way ChatAvatar falls back to initials
const OfferImage = ({ src, alt, className = '' }) => {
  const [failedSrc, setFailedSrc] = useState(null)

  if (src && failedSrc !== src) {
    return <img src={src} alt={alt} onError={() => setFailedSrc(src)} className={`object-cover bg-gray-100 ${className}`} />
  }

  return (
    <div role="img" aria-label={alt ? `${alt} (no image)` : 'No image'} className={`flex items-center justify-center bg-gray-100 text-gray-300 ${className}`}>
      <ImageOff className="w-8 h-8" aria-hidden="true" />
    </div>
  )
}

export default OfferImage
