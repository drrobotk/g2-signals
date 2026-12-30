// Pool aiming from the phone's heading alone. The phone is laid along the ball-to-pocket line (zero),
// then turned to the cue ball's path. The angle between them is the cut angle.
export const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180
export type Aim = { cut: number; overlap: number; side: 'LEFT' | 'RIGHT' | 'CENTRE'; name: string; possible: boolean }
/** cut > 0 means the cue ball travels clockwise of the pocket line, so it strikes the RIGHT side of the object ball. */
export function aim(yaw: number, zero: number): Aim {
  const cut = wrap(yaw - zero), a = Math.abs(cut), possible = a < 85
  const overlap = possible ? 1 - Math.sin((a * Math.PI) / 180) : 0
  const name = !possible ? 'too wide' : overlap > 0.93 ? 'full ball' : overlap > 0.625 ? '3/4 ball' : overlap > 0.375 ? 'half ball' : overlap > 0.15 ? '1/4 ball' : 'thin edge'
  return { cut, overlap, side: a < 2 ? 'CENTRE' : cut > 0 ? 'RIGHT' : 'LEFT', name, possible }
}
