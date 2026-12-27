export function SkeletonCard() {
  return (
    <article className="paper-card skeleton-card" aria-hidden>
      <div className="skeleton-top">
        <span className="skeleton skeleton-pill" />
        <span className="skeleton skeleton-line w-40" />
        <span className="skeleton skeleton-pill ml-auto" />
      </div>
      <div className="skeleton-title">
        <span className="skeleton skeleton-line w-95" />
        <span className="skeleton skeleton-line w-80" />
        <span className="skeleton skeleton-line w-55" />
      </div>
      <div className="skeleton-summary">
        <span className="skeleton skeleton-line w-25" />
        <span className="skeleton skeleton-line w-100" />
        <span className="skeleton skeleton-line w-95" />
        <span className="skeleton skeleton-line w-70" />
      </div>
      <div className="skeleton-actions">
        {Array.from({ length: 4 }).map((_, i) => (
          <span key={i} className="skeleton skeleton-pill w-20" />
        ))}
      </div>
    </article>
  )
}
