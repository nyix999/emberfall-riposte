export const W = 1120,
  H = 630
export const TAU = Math.PI * 2
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
export const point = (p) => ({ x: p.x, y: p.y })
export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)
export const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)
export const offset = (p, a, r) => ({ x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r })
export function keep(p, pad = 0) {
  p.x = clamp(p.x, 89 + pad, 1031 - pad)
  p.y = clamp(p.y, 132 + pad, 567 - pad)
  return p
}
export function fromLine(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}
export function ray(p, a, range = 1600) {
  const dx = Math.cos(a),
    dy = Math.sin(a)
  const tx = dx ? ((dx > 0 ? 1031 : 89) - p.x) / dx : Infinity
  const ty = dy ? ((dy > 0 ? 567 : 132) - p.y) / dy : Infinity
  return keep(offset(p, a, Math.min(tx, ty, range)))
}
export function dice(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
