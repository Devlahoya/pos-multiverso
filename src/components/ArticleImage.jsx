import { useBusiness } from '../context/BusinessContext'

export default function ArticleImage({ src, alt, className = '' }) {
  const { biz } = useBusiness()
  if (!src) {
    return (
      <div className={`flex items-center justify-center bg-gray-100 text-gray-300 text-lg ${className}`}>
        {biz.emoji}
      </div>
    )
  }
  return <img src={src} alt={alt} className={`object-cover ${className}`} />
}
