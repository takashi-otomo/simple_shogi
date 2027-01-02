/* 太ももに巻いたベルトが、脚を動かしても肌に埋まらないようにする。
   ベルトの点を、いちばん近い肌と同じ骨・同じ重みで動かし、肌から少しだけ浮かせる。太ももに近い点だけを変える */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]

/** 三角形の上の、いちばん近い点の割合 */
function closest(p, a, b, c) {
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(p, a)]
  const [d1, d2] = [dot(ab, ap), dot(ac, ap)]
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0]
  const bp = sub(p, b)
  const [d3, d4] = [dot(ab, bp), dot(ac, bp)]
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0]
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [1 - d1 / (d1 - d3), d1 / (d1 - d3), 0]
  const cp = sub(p, c)
  const [d5, d6] = [dot(ab, cp), dot(ac, cp)]
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1]
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [1 - d2 / (d2 - d6), 0, d2 / (d2 - d6)]
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 >= d3 && d5 >= d6) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6))
    return [0, 1 - w, w]
  }
  const sum = va + vb + vc
  return [va / sum, vb / sum, vc / sum]
}

/** near: 肌からこの距離までの点を変える。lift: 浮かせる量（どちらも m） */
export function snug(model, { near = 0.025, lift = 0.0035 } = {}) {
  const nodes = model.getRoot().listNodes()
  const partsOf = (name) =>
    nodes
      .find((node) => node.getName() === name)
      ?.getMesh()
      ?.listPrimitives() ?? []
  const skin = partsOf('body').find((part) => part.getMaterial().getName() === 'skin')
  const joints = nodes
    .find((node) => node.getName() === 'body')
    ?.getSkin()
    ?.listJoints()
    .map((bone) => bone.getName())
  if (!skin || !joints) return 0

  const read = (part, name) => part.getAttribute(name)
  const weightsAt = (part, i) => {
    const bones = read(part, 'JOINTS_0').getElement(i, [])
    return read(part, 'WEIGHTS_0')
      .getElement(i, [])
      .map((weight, k) => [bones[k], weight])
  }
  const spot = read(skin, 'POSITION')
  const index = skin.getIndices().getArray()
  // 太ももの肌だけを相手にする
  const isThigh = (i) =>
    /UpperLeg$/.test(joints[weightsAt(skin, i).reduce((a, b) => (b[1] > a[1] ? b : a))[0]])
  const faces = []
  for (let f = 0; f < index.length; f += 3) {
    const at = [index[f], index[f + 1], index[f + 2]]
    if (at.some(isThigh)) faces.push({ at, corners: at.map((i) => spot.getElement(i, [])) })
  }

  let moved = 0
  for (const part of partsOf('belts')) {
    const places = read(part, 'POSITION').clone()
    const bones = read(part, 'JOINTS_0').clone()
    const weights = read(part, 'WEIGHTS_0').clone()
    const before = moved
    for (let i = 0; i < places.getCount(); i++) {
      const p = places.getElement(i, [])
      let best = { far: near * near }
      for (const { at, corners } of faces) {
        const [a, b, c] = corners
        // 遠い三角形は、高さだけで飛ばす
        if (Math.min(a[1], b[1], c[1]) > p[1] + near || Math.max(a[1], b[1], c[1]) < p[1] - near)
          continue
        const share = closest(p, a, b, c)
        const q = [0, 1, 2].map((k) => a[k] * share[0] + b[k] * share[1] + c[k] * share[2])
        const gap = sub(p, q)
        const far = dot(gap, gap)
        if (far < best.far) best = { far, at, share, normal: cross(sub(b, a), sub(c, a)) }
      }
      if (!best.at) continue
      const size = Math.hypot(...best.normal)
      places.setElement(
        i,
        p.map((value, k) => value + (best.normal[k] / size) * lift)
      )
      const total = new Map()
      best.at.forEach((corner, k) => {
        for (const [bone, weight] of weightsAt(skin, corner))
          total.set(bone, (total.get(bone) ?? 0) + weight * best.share[k])
      })
      const top = [...total].sort((a, b) => b[1] - a[1]).slice(0, 4)
      while (top.length < 4) top.push([0, 0])
      const sum = top.reduce((all, [, weight]) => all + weight, 0)
      bones.setElement(
        i,
        top.map(([bone]) => bone)
      )
      weights.setElement(
        i,
        top.map(([, weight]) => weight / sum)
      )
      moved++
    }
    if (moved > before)
      part
        .setAttribute('POSITION', places)
        .setAttribute('JOINTS_0', bones)
        .setAttribute('WEIGHTS_0', weights)
  }
  return moved
}
