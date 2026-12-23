export const Icon = ({ d, size = 20, dash }: { d: string; size?: number; dash?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} aria-hidden="true">
    <path d={d} />
  </svg>
)
