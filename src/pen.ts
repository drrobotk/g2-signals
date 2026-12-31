// Pens shared by every drawing. White on black; shown green. Brightness has a job: 15 live reading, 9 structure, 5 ticks, 3 trails.
export const W = 256, H = 144, SW = 256, SH = 40
export const HI = '#fff', MID = '#999', LOW = '#555', DIM = '#333', TAU = Math.PI * 2, CX = W / 2, CY = H / 2
export type C = CanvasRenderingContext2D
export const rad = (deg: number) => ((deg - 90) * Math.PI) / 180
export function text(c: C, s: string, x: number, y: number, size = 16, colour = HI, align: CanvasTextAlign = 'center') { c.font = `700 ${size}px sans-serif`; c.fillStyle = colour; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y) }
export function arc(c: C, r: number, a: number, b: number, colour: string, w = 1, x = CX, y = CY) { c.beginPath(); c.arc(x, y, r, a, b); c.strokeStyle = colour; c.lineWidth = w; c.stroke() }
export function line(c: C, x1: number, y1: number, x2: number, y2: number, colour: string, w = 1) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = colour; c.lineWidth = w; c.stroke() }
export function polar(c: C, deg: number, r1: number, r2: number, colour: string, w = 1) { const a = rad(deg), x = Math.cos(a), y = Math.sin(a); line(c, CX + x * r1, CY + y * r1, CX + x * r2, CY + y * r2, colour, w) }
export function dot(c: C, x: number, y: number, r: number, colour: string, hollow = false) { c.beginPath(); c.arc(x, y, r, 0, TAU); if (hollow) { c.strokeStyle = colour; c.lineWidth = 1; c.stroke() } else { c.fillStyle = colour; c.fill() } }
