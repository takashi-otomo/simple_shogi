/** だれなのか、まだ分からない相手の影。飾りなので読み上げない */
export function PersonShadow({ faint = false }: { faint?: boolean }) {
  return (
    <svg
      className={`person-shadow${faint ? ' person-shadow--faint' : ''}`}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <circle cx="24" cy="14" r="10" />
      <path d="M4 46C4 34 12 27 24 27S44 34 44 46Z" />
    </svg>
  )
}
