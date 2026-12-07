// Etiqueta de inventario para artículos con control de stock.
export default function StockBadge({ article, className = '' }) {
  if (!article?.track_stock) return null
  const stock = Number(article.stock ?? 0)
  const min = Number(article.min_stock ?? 0)
  const cls = stock <= 0
    ? 'bg-red-100 text-mv-red'
    : stock <= min ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${cls} ${className}`}>
      {stock <= 0 ? 'Agotado' : `${stock} pzs`}
    </span>
  )
}
