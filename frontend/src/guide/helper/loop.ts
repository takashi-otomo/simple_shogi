/** 画面に見えている案内役だけを、1 つの時計で動かす */
interface Actor {
  tick(dt: number): void
}

const active = new Set<Actor>()
let frame = 0
let last = 0

function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  for (const actor of active) actor.tick(dt)
  frame = active.size > 0 ? requestAnimationFrame(loop) : 0
}

export function start(actor: Actor) {
  active.add(actor)
  if (frame) return
  last = performance.now()
  frame = requestAnimationFrame(loop)
}

export const stop = (actor: Actor) => void active.delete(actor)
