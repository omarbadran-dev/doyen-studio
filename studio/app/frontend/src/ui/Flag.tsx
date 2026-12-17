// The flag of Palestine: black, white and green, with the red triangle at the
// hoist. It is drawn the same way round in every language.
export function Flag({ width = 34, label }: { width?: number; label: string }) {
  return (
    <svg className="flag" width={width} height={width / 2} viewBox="0 0 60 30" role="img" aria-label={label} direction="ltr">
      <rect width="60" height="10" fill="#000000" />
      <rect y="10" width="60" height="10" fill="#ffffff" />
      <rect y="20" width="60" height="10" fill="#007a3d" />
      <path d="M0 0L22 15L0 30Z" fill="#ce1126" />
    </svg>
  )
}
