/**
 * The example's own pictures, drawn in code: a barn by night with a ewe, the same ewe with light round her and with her lamb, and a cabin under
 * northern light. Every tuft and straw is one stroke, coloured by how the lamp falls on it, so there is light and depth
 * without an outline. They are SVG in an address, so a screen gets them as it gets a picture from the camera.
 */

type Point = [x: number, y: number]
type Ball = { x: number; y: number; rx: number; ry: number }

/** The same picture every time: numbers from 0 to 1 that look random and are not. */
function dice(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const n = (value: number) => +value.toFixed(1)
/** A colour on a scale from dark to light, `at` from 0 to 1. */
function tone(scale: number[][], at: number) {
  const place = Math.min(0.9999, Math.max(0, at)) * (scale.length - 1)
  const i = Math.floor(place)
  return `#${scale[i].map((from, k) => Math.round(from + (scale[i + 1][k] - from) * (place - i)).toString(16).padStart(2, '0')).join('')}`
}
const WOOL = [[46, 36, 27], [78, 63, 48], [122, 101, 77], [170, 147, 113], [218, 198, 162], [247, 234, 206]]
const DAMP = [[62, 39, 20], [104, 68, 36], [150, 104, 58], [190, 141, 82], [226, 185, 124], [246, 219, 170]]
const STRAW = [[17, 12, 8], [44, 31, 18], [86, 62, 34], [136, 102, 56], [186, 147, 86], [228, 194, 128]]

/** The lamp hangs in front, up to the right. */
const LAMP = [0.5, -0.66, 0.56]
const pool = (x: number, y: number) => Math.max(0, 1 - Math.hypot((x - 610) / 560, (y - 250) / 400))

/** Wool on a body made of balls: base, then tufts from the back to the front, lit by the way each part of the body faces. */
function wool(roll: () => number, balls: Ball[], scale: number[][], { size = 1, gain = 1, count = 1500, belly = 0.34 } = {}) {
  const top = Math.min(...balls.map((b) => b.y - b.ry)), foot = Math.max(...balls.map((b) => b.y + b.ry))
  const left = Math.min(...balls.map((b) => b.x - b.rx)), right = Math.max(...balls.map((b) => b.x + b.rx))
  /** How the body faces at a point, or nothing outside it. The balls run into each other. */
  const facing = (x: number, y: number) => {
    let sx = 0, sy = 0, sz = 0
    for (const b of balls) {
      const dx = (x - b.x) / b.rx, dy = (y - b.y) / b.ry, inside = 1 - dx * dx - dy * dy
      if (inside <= 0) continue
      const weight = inside * inside * b.rx * b.ry
      sx += dx * weight; sy += dy * weight; sz += Math.sqrt(inside) * weight
    }
    const length = Math.hypot(sx, sy, sz)
    return length ? [sx / length, sy / length, sz / length] : undefined
  }
  const light = (x: number, y: number, f: number[]) => {
    const lamp = Math.max(0, f[0] * LAMP[0] + f[1] * LAMP[1] + f[2] * LAMP[2])
    const under = Math.max(0, (y - (top + (foot - top) * 0.5)) / (foot - top)) // the belly is in its own shadow
    return (0.1 + 0.86 * lamp ** 1.2 - under * belly) * (0.5 + 0.62 * pool(x, y)) * gain
  }
  let out = balls.map((b) => `<ellipse cx="${b.x}" cy="${b.y}" rx="${n(b.rx * 0.985)}" ry="${n(b.ry * 0.985)}" fill="${tone(scale, 0.2)}"/>`).join('')
  const tufts: { y: number; svg: string }[] = []
  for (let i = 0; i < count; i++) {
    const x = left + roll() * (right - left), y = top + roll() * (foot - top)
    const f = facing(x, y)
    if (!f) continue
    const r = (5.5 + roll() * 6) * size, turn = Math.atan2(f[1] + 0.9, f[0] * 0.8 - 0.3) + (roll() - 0.5) * 1.5
    const c = Math.cos(turn) * r, s = Math.sin(turn) * r, bend = (roll() < 0.5 ? -1 : 1) * 0.75
    const shade = light(x, y, f) + (roll() - 0.5) * 0.13
    tufts.push({
      y: y + roll() * 30,
      svg: `<path d="M${n(x - c)} ${n(y - s)}Q${n(x - s * bend)} ${n(y + c * bend)} ${n(x + c)} ${n(y + s)}" stroke="${tone(scale, shade)}" stroke-width="${n((4.2 + roll() * 3.6) * size)}"/>`,
    })
  }
  // The upper ones lie over the lower ones, as wool hangs.
  out += `<g fill="none" stroke-linecap="round">${tufts.sort((a, b) => b.y - a.y).map((t) => t.svg).join('')}</g>`
  return out
}

/** Straw over a stretch of floor. `heap` gives the height of the bed at each x. */
function straw(roll: () => number, count: number, from: number, to: number, heap: (x: number) => number, light = 1) {
  let out = '<g fill="none" stroke-linecap="round">'
  for (let i = 0; i < count; i++) {
    const depth = i / count // the far ones first, and shorter
    const x = roll() * 1000 - 20, y = heap(x) + from + (to - from) * depth + (roll() - 0.5) * 16
    const long = (16 + roll() * 34) * (0.55 + depth * 0.75), turn = (roll() - 0.5) * 1.5 + (roll() < 0.2 ? 1.2 : 0)
    const dx = Math.cos(turn) * long, dy = Math.sin(turn) * long * 0.55, sag = (roll() - 0.3) * 9
    const shade = (0.1 + 0.95 * pool(x, y - 40) ** 1.2 * (0.45 + roll() * 0.75)) * light * (1 - depth * 0.25)
    out += `<path d="M${n(x)} ${n(y)}q${n(dx / 2)} ${n(dy / 2 - sag)} ${n(dx)} ${n(dy)}" stroke="${tone(STRAW, shade)}" stroke-width="${n(1.1 + roll() * 1.5 + depth * 0.9)}"/>`
  }
  return `${out}</g>`
}

const DEFS = `<defs>
<radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="640" cy="130" r="620"><stop stop-color="#e0b878" stop-opacity=".62"/><stop offset=".35" stop-color="#a87f4b" stop-opacity=".4"/><stop offset=".75" stop-color="#3d2c1b" stop-opacity=".14"/><stop offset="1" stop-color="#120d09" stop-opacity="0"/></radialGradient>
<radialGradient id="dark" gradientUnits="userSpaceOnUse" cx="560" cy="250" r="640"><stop offset=".42" stop-color="#070504" stop-opacity="0"/><stop offset=".78" stop-color="#070504" stop-opacity=".55"/><stop offset="1" stop-color="#050403" stop-opacity=".92"/></radialGradient>
<linearGradient id="bed" x2="0" y2="1"><stop stop-color="#33241500"/><stop offset=".12" stop-color="#2c1f12"/><stop offset="1" stop-color="#140e08"/></linearGradient>
<linearGradient id="face" x1=".1" y1="0" x2=".62" y2="1"><stop stop-color="#e9d9ba"/><stop offset=".45" stop-color="#cdb58d"/><stop offset=".8" stop-color="#937655"/><stop offset="1" stop-color="#64503a"/></linearGradient>
<linearGradient id="ear" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#e6d3b0"/><stop offset="1" stop-color="#7d6246"/></linearGradient>
<linearGradient id="inner" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#c08f74"/><stop offset="1" stop-color="#79533f"/></linearGradient>
<linearGradient id="leg" x1="0" x2="1"><stop stop-color="#4a392a"/><stop offset=".65" stop-color="#a68d6b"/><stop offset="1" stop-color="#c9b18a"/></linearGradient>
<linearGradient id="farleg" x1="0" x2="1"><stop stop-color="#231a13"/><stop offset="1" stop-color="#54432f"/></linearGradient>
<linearGradient id="legfade" x2="0" y2="1"><stop stop-color="#1a130d" stop-opacity=".75"/><stop offset=".4" stop-color="#1a130d" stop-opacity="0"/></linearGradient>
<linearGradient id="damp" x1=".1" y1="0" x2=".7" y2="1"><stop stop-color="#f0d9ac"/><stop offset=".5" stop-color="#cf9f63"/><stop offset="1" stop-color="#865a30"/></linearGradient>
<linearGradient id="shank" x2="1"><stop stop-color="#6a4323"/><stop offset=".6" stop-color="#b98650"/><stop offset="1" stop-color="#8a5c33"/></linearGradient>
<filter id="b4" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4"/></filter>
<filter id="b9" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9"/></filter>
<filter id="b22" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="20"/></filter>
</defs>`

/** The wall of boards, the pen's rails in the dark behind, and the light of the lamp on them. */
function wall(roll: () => number) {
  let out = '<rect width="960" height="540" fill="#191109"/>'
  for (let x = -10; x < 960;) {
    const wide = 58 + roll() * 30, warm = roll()
    out += `<rect x="${n(x)}" width="${n(wide - 2.5)}" height="430" fill="${tone([[34, 24, 15], [62, 45, 29]], warm)}"/>`
    for (let i = 0; i < 7; i++) { // the grain
      const gx = x + 4 + roll() * (wide - 10), sway = (roll() - 0.5) * 9
      out += `<path d="M${n(gx)} 0C${n(gx + sway)} 140 ${n(gx - sway)} 280 ${n(gx + sway / 2)} 430" fill="none" stroke="${roll() < 0.5 ? '#0d0804' : '#8a6a45'}" stroke-opacity="${n(0.12 + roll() * 0.2)}" stroke-width="${n(0.8 + roll() * 1.6)}"/>`
    }
    if (roll() < 0.55) out += `<ellipse cx="${n(x + wide / 2)}" cy="${n(40 + roll() * 260)}" rx="4" ry="7" fill="#0d0804" fill-opacity=".5"/>`
    out += `<rect x="${n(x + wide - 2.5)}" width="2.5" height="430" fill="#080502"/>`
    x += wide
  }
  const rail = (y: number, high: number) => `<rect y="${y}" width="960" height="${high}" fill="#3a2919"/><rect y="${y}" width="960" height="2.5" fill="#a07a4c" fill-opacity=".55"/><rect y="${y + high}" width="960" height="12" fill="#050302" fill-opacity=".45"/>`
  out += rail(168, 26) + rail(292, 26)
  for (const x of [96, 868]) out += `<rect x="${x}" y="70" width="34" height="400" fill="#2e2013"/><rect x="${x + 30}" y="70" width="4" height="400" fill="#a07a4c" fill-opacity=".35"/><rect x="${x + 34}" y="70" width="14" height="400" fill="#050302" fill-opacity=".4"/>`
  return `${out}<rect width="960" height="540" fill="url(#lamp)"/>`
}

const FACE = 'M-34 -22C-20 -50 22 -52 40 -28C56 -6 92 36 101 60C107 78 94 96 74 94C48 92 22 70 0 52C-30 32 -48 6 -34 -22Z'
const FAR_EAR = 'M14 -34C30 -62 62 -78 92 -74C88 -52 62 -30 34 -20Z'
const NEAR_EAR = 'M-22 -26C-48 -40 -82 -36 -100 -14C-78 2 -44 6 -20 -6Z'
/** A ewe's head seen a little from the side, the nose to the right and down. The ears stand out to the sides. */
const eweHead = (roll: () => number, [x, y]: Point, turn: number, size = 1, flip = 1, calm = false) => {
  let fur = ''
  for (let i = 0; i < 150; i++) {
    const along = roll(), across = roll() - 0.5
    const px = -18 + along * 100, py = -20 + along * 84 + across * (62 - along * 26)
    fur += `<path d="M${n(px)} ${n(py)}q${n(4 + roll() * 3)} ${n(2 + roll() * 3)} ${n(8 + roll() * 4)} ${n(6 + roll() * 4)}" stroke="${roll() < 0.55 - across * 0.7 ? '#f6e9cd' : '#6b5338'}" stroke-opacity="${n(0.1 + roll() * 0.24)}"/>`
  }
  return `<g transform="translate(${x} ${y}) scale(${flip * size} ${size}) rotate(${turn})">
<path d="${FAR_EAR}" fill="url(#ear)" opacity=".8"/><path d="M30 -36C44 -54 64 -65 82 -67C74 -52 56 -38 38 -30Z" fill="url(#inner)" opacity=".75"/>
<path d="${FACE}" fill="url(#face)"/>
<path d="M-30 6C-10 40 34 74 74 92C50 92 22 72 0 54C-20 40 -34 26 -30 6Z" fill="#3b2b1c" opacity=".5" filter="url(#b4)"/>
<path d="M4 -34C28 -26 60 14 88 52" fill="none" stroke="#fff3d9" stroke-width="13" stroke-linecap="round" opacity=".34" filter="url(#b4)"/>
<g fill="none" stroke-width="1.7" stroke-linecap="round">${fur}</g>
<path d="M84 50C94 50 102 58 102 68C96 72 86 66 84 50Z" fill="#a8796a" opacity=".75"/>
<path d="M90 60C95 59 99 62 98 67C94 68 90 65 90 60Z" fill="#2a1814"/><path d="M80 57C83 57 85 60 84 63C81 62 79 60 80 57Z" fill="#2a1814" opacity=".7"/>
<path d="M100 76C92 82 80 80 66 70" fill="none" stroke="#3a261c" stroke-width="2.4" stroke-linecap="round" opacity=".75"/>
<ellipse cx="26" cy="4" rx="13" ry="10" transform="rotate(34 26 4)" fill="#5a4530" opacity=".55" filter="url(#b4)"/>
${calm
    ? '<path d="M15 1C22 10 31 14 38 12" fill="none" stroke="#1c120b" stroke-width="3.4" stroke-linecap="round"/><path d="M18 7l-3 5M25 11l-1 6M32 13l1 6" stroke="#1c120b" stroke-width="1.6" stroke-linecap="round"/>'
    : '<ellipse cx="27" cy="5" rx="8.6" ry="7.4" transform="rotate(34 27 5)" fill="#150d08"/><ellipse cx="27.6" cy="5.6" rx="5.6" ry="2" transform="rotate(18 27 5)" fill="#000"/><circle cx="29.6" cy="1.8" r="2.1" fill="#fff6e2"/><path d="M17 -2C22 -6 32 -4 37 4" fill="none" stroke="#2a1b10" stroke-width="2.6" stroke-linecap="round"/>'}
<path d="${NEAR_EAR}" fill="url(#ear)"/><path d="M-32 -22C-52 -30 -74 -26 -88 -13C-72 -3 -50 -2 -32 -9Z" fill="url(#inner)" opacity=".85"/>
</g>`
}

/** Her crown of wool, over the root of the ears. */
const crown = (roll: () => number, [x, y]: Point, flip = 1) => wool(roll, [{ x: x - 12 * flip, y: y - 26, rx: 35, ry: 25 }], WOOL, { size: 0.74, gain: 1.2, count: 260, belly: 0 })

function legs(xs: [x: number, far: boolean][], from: number, to: number) {
  return xs.map(([x, far]) => `<path d="M${x - 17} ${from}C${x - 15} ${from + 40} ${x - 9} ${from + 56} ${x - 10} ${from + 78}C${x - 11} ${to - 40} ${x - 9} ${to - 24} ${x - 13} ${to}L${x + 13} ${to}C${x + 9} ${to - 24} ${x + 10} ${to - 44} ${x + 9} ${from + 78}C${x + 10} ${from + 54} ${x + 19} ${from + 40} ${x + 21} ${from}Z" fill="url(#${far ? 'farleg' : 'leg'})"/><path d="M${x - 14} ${to - 2}L${x - 12} ${to - 20}L${x + 11} ${to - 20}L${x + 14} ${to - 2}Z" fill="#1a120c"/><rect x="${x - 20}" y="${from}" width="44" height="${to - from}" fill="url(#legfade)"/>`).join('')
}

const picture = (alt: string, drawn: string) => ({ alt, src: `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">${DEFS}${drawn}<rect width="960" height="540" fill="url(#dark)"/></svg>`)}` })
const once = <T>(make: () => T) => {
  let made: T | undefined
  return () => (made ??= make())
}
/** Motes in the light of the lamp. */
const dust = (roll: () => number) => Array.from({ length: 34 }, () => `<circle cx="${n(430 + roll() * 480)}" cy="${n(20 + roll() * 300)}" r="${n(0.7 + roll() * 1.5)}" fill="#ffe9bf" fill-opacity="${n(0.12 + roll() * 0.3)}"/>`).join('')

const lit = (from: number, to: number) => `<defs><linearGradient id="lit" gradientUnits="userSpaceOnUse" x1="${from}" y1="0" x2="${to}" y2="0"><stop stop-color="#7df2c6"/><stop offset=".6" stop-color="#7cc8ff"/><stop offset="1" stop-color="#a994ff"/></linearGradient></defs>`
/** Light round the ewe who looks to the right: the shape of her, drawn wider behind her. Only the example has it: the app gets no place from a picture. */
function halo(balls: Ball[], [x, y]: Point, legs: number[]) {
  const shape = (more: number) => `<g fill="none" stroke="url(#lit)" stroke-linecap="round" stroke-linejoin="round" stroke-width="${more * 2}">${balls.map((b) => `<ellipse cx="${b.x}" cy="${b.y}" rx="${b.rx}" ry="${b.ry}"/>`).join('')}`
    + `<path d="${legs.map((at) => `M${at} 340V474`).join('')}" stroke-width="${24 + more}"/>`
    + `<path d="${FACE}${FAR_EAR}${NEAR_EAR}" transform="translate(${x} ${y}) rotate(4)" stroke="#9aa8ff" stroke-width="${more}"/></g>`
  return `${lit(250, 720)}<g filter="url(#b9)" opacity=".8">${shape(20)}</g>${shape(12)}`
}
/** A ring of light round the lamb. */
const RING = `${lit(570, 900)}<g fill="none" stroke="url(#lit)"><ellipse cx="738" cy="400" rx="172" ry="104" stroke-width="16" opacity=".55" filter="url(#b9)"/><ellipse cx="738" cy="400" rx="172" ry="104" stroke-width="5"/></g>`

/** The ewe on her feet. `flip` turns her to the left; `at` moves her along the pen; `outlined` puts light round her. */
function standing(seed: number, at: number, flip: 1 | -1, outlined = false) {
  const roll = dice(seed)
  const x = (from: number) => at + from * flip
  const bed = (px: number) => 404 + Math.sin(px / 130) * 9 + Math.sin(px / 47) * 4
  const body: Ball[] = [
    { x: x(-128), y: 262, rx: 104, ry: 98 }, { x: x(-40), y: 262, rx: 132, ry: 100 }, { x: x(62), y: 264, rx: 112, ry: 98 },
    { x: x(120), y: 226, rx: 70, ry: 76 }, { x: x(152), y: 184, rx: 52, ry: 56 },
  ]
  const head: Point = [x(176), 158]
  return wall(roll)
    + `<ellipse cx="${x(10)}" cy="150" rx="250" ry="90" fill="#050302" opacity=".28" filter="url(#b22)"/>` // her shadow on the wall
    + '<rect y="388" width="960" height="152" fill="url(#bed)"/>' + straw(roll, 620, 0, 52, bed)
    + `<ellipse cx="${x(-20)}" cy="468" rx="250" ry="24" fill="#050302" opacity=".72" filter="url(#b9)"/>`
    + (outlined ? halo(body, head, [x(-132), x(-88), x(66), x(100)]) : '')
    + legs([[x(-88), true], [x(100), true]], 330, 466) + legs([[x(-132), false], [x(66), false]], 330, 482)
    + `<ellipse cx="${x(-218)}" cy="268" rx="17" ry="44" transform="rotate(${8 * flip} ${x(-218)} 268)" fill="#7d6547"/>`
    + wool(roll, body, WOOL, { count: 3300 })
    + eweHead(roll, head, 4, 1, flip) + crown(roll, head, flip)
    + straw(roll, 760, 58, 130, bed) + dust(roll)
}

/** A newborn on its belly, the head up, still damp. */
function lamb(roll: () => number, [x, y]: Point, size: number, flip = 1) {
  const p = (dx: number, dy: number): Point => [x + dx * size * flip, y + dy * size]
  const ball = (dx: number, dy: number, rx: number, ry: number): Ball => ({ x: p(dx, 0)[0], y: p(0, dy)[1], rx: rx * size, ry: ry * size })
  const paint = (body: string) => `<g transform="translate(${x} ${y}) scale(${flip * size} ${size})">${body}</g>`
  let fur = ''
  for (let i = 0; i < 60; i++) fur += `<path d="M${n(56 + roll() * 42)} ${n(-74 + roll() * 40)}q3 3 5 7" stroke="${roll() < 0.6 ? '#fff0cf' : '#7b5227'}" stroke-opacity=".28"/>`
  return `<ellipse cx="${x}" cy="${y + 34 * size}" rx="${112 * size}" ry="${15 * size}" fill="#050302" opacity=".7" filter="url(#b9)"/>`
    + paint('<path d="M30 22C62 14 92 20 112 32C120 36 128 38 130 42C126 48 116 46 108 43C84 36 60 38 34 42Z" fill="url(#shank)"/><path d="M114 34C122 36 132 39 132 44C128 49 118 47 109 44Z" fill="#2b1a0f"/><path d="M-66 22C-40 14 -8 24 10 38C12 44 4 47 -6 46C-34 44 -58 42 -70 38Z" fill="url(#shank)"/><path d="M-2 36C6 37 12 40 10 45C6 48 0 47 -4 46Z" fill="#2b1a0f"/>')
    + wool(roll, [ball(-52, 0, 50, 38), ball(-4, -2, 58, 38), ball(40, -10, 36, 36), ball(56, -36, 25, 32)], DAMP, { size: 0.68 * size, gain: 1.18, count: Math.round(1050 * size) })
    + paint(`<path d="M50 -66C32 -76 10 -70 2 -52C18 -44 38 -44 52 -52Z" fill="url(#damp)"/><path d="M44 -63C32 -68 18 -64 11 -54C22 -49 34 -50 45 -55Z" fill="#c98f78" opacity=".8"/>
<path d="M82 -72C96 -88 118 -88 128 -76C118 -62 100 -56 86 -58Z" fill="url(#damp)"/><path d="M88 -70C98 -80 112 -81 120 -75C112 -66 100 -62 90 -62Z" fill="#c98f78" opacity=".8"/>
<path d="M46 -70C52 -88 82 -90 92 -72C100 -56 106 -40 100 -28C94 -18 78 -18 70 -28C58 -36 42 -52 46 -70Z" fill="url(#damp)"/>
<path d="M66 -80C78 -78 88 -58 92 -40" fill="none" stroke="#fff3d6" stroke-width="9" stroke-linecap="round" opacity=".42" filter="url(#b4)"/>
<g fill="none" stroke-width="1.5" stroke-linecap="round">${fur}</g>
<ellipse cx="68" cy="-56" rx="5.8" ry="6.4" fill="#170d07"/><circle cx="70" cy="-58.6" r="1.9" fill="#fff8e8"/><ellipse cx="94" cy="-55" rx="3.6" ry="5.4" fill="#170d07"/><circle cx="95" cy="-57" r="1.3" fill="#fff8e8"/>
<path d="M82 -32C88 -36 98 -35 100 -31C98 -25 90 -24 86 -27Z" fill="#c4816f"/><path d="M91 -25C90 -20 85 -19 81 -22" fill="none" stroke="#4a2a1a" stroke-width="1.8" stroke-linecap="round"/>`)
}

/** The ewe lies in the straw with her nose down to the lamb. */
function lying(seed: number) {
  const roll = dice(seed)
  const bed = (px: number) => 330 + Math.sin(px / 150) * 10 + Math.sin(px / 52) * 4
  const body: Ball[] = [
    { x: 214, y: 326, rx: 126, ry: 104 }, { x: 330, y: 312, rx: 156, ry: 116 }, { x: 446, y: 306, rx: 110, ry: 102 },
    { x: 510, y: 250, rx: 66, ry: 72 }, { x: 546, y: 212, rx: 50, ry: 52 },
  ]
  const head: Point = [572, 196]
  return wall(roll) + `<ellipse cx="350" cy="200" rx="270" ry="80" fill="#050302" opacity=".3" filter="url(#b22)"/>`
    + '<rect y="316" width="960" height="224" fill="url(#bed)"/>' + straw(roll, 700, 0, 88, bed)
    + '<ellipse cx="350" cy="414" rx="300" ry="28" fill="#050302" opacity=".72" filter="url(#b9)"/>'
    + wool(roll, body, WOOL, { count: 3700 })
    + eweHead(roll, head, 14, 1.06, 1, true) + crown(roll, head)
    + lamb(roll, [726, 408], 1.12)
    + straw(roll, 760, 116, 214, bed) + dust(roll)
}

export const ewe = once(() => picture('Tegnet søye som står i halmen', standing(7, 470, 1)))
export const eweOutlined = once(() => picture('Tegnet søye med lys rundt seg', standing(7, 470, 1, true)))
export const eweTurned = once(() => picture('Tegnet søye som ser mot venstre', standing(11, 520, -1)))
export const eweWithLamb = once(() => picture('Tegnet søye med et nyfødt lam', lying(5)))
export const eweWithRing = once(() => picture('Tegnet søye med et nyfødt lam i en ring av lys', lying(5) + RING))

/** Curtains of northern light: rays that stand on a bent line, brightest at the foot. */
function curtain(roll: () => number, wide: number, foot: (x: number) => number, high: number, colours: [string, string]) {
  let out = ''
  for (let x = -40; x < wide + 40; x += 13) {
    const y = foot(x), tall = high * (0.62 + roll() * 0.5), strong = 0.2 + 0.55 * Math.abs(Math.sin(x / 96 + roll() * 0.7))
    out += `<rect x="${n(x)}" y="${n(y - tall)}" width="${n(16 + roll() * 14)}" height="${n(tall + 24)}" fill="url(#${roll() < 0.72 ? colours[0] : colours[1]})" opacity="${n(strong)}"/>`
  }
  return out
}
const RAYS = `<linearGradient id="mint" x2="0" y2="1"><stop stop-color="#a994ff" stop-opacity="0"/><stop offset=".45" stop-color="#7cc8ff" stop-opacity=".34"/><stop offset=".86" stop-color="#7df2c6" stop-opacity=".95"/><stop offset="1" stop-color="#7df2c6" stop-opacity="0"/></linearGradient>
<linearGradient id="violet" x2="0" y2="1"><stop stop-color="#a994ff" stop-opacity="0"/><stop offset=".6" stop-color="#a994ff" stop-opacity=".6"/><stop offset="1" stop-color="#7cc8ff" stop-opacity="0"/></linearGradient>
<filter id="soft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="11 5"/></filter><filter id="haze" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="46"/></filter>`

/** The welcome: a red cabin in the snow, with light in the window, under the northern light. */
export const cabin = once(() => {
  const roll = dice(23), wide = 1200, high = 1300
  let stars = ''
  for (let i = 0; i < 420; i++) {
    const y = roll() ** 1.4 * 860
    stars += `<circle cx="${n(roll() * wide)}" cy="${n(y)}" r="${n(0.5 + roll() ** 5 * 2.2)}" fill="#fff" fill-opacity="${n((0.25 + roll() * 0.7) * (1 - y / 1000))}"/>`
  }
  const ridge = (base: number, rough: number, seed: number) => {
    const r = dice(seed)
    let line = `M-10 ${high}L-10 ${base}`
    for (let x = 0; x <= wide + 20; x += 42) line += `L${x} ${n(base - Math.abs(Math.sin(x / 190 + seed)) * rough - r() * rough * 0.24)}`
    return `${line}V${high}Z`
  }
  const spruce = (x: number, y: number, s: number) => {
    let tree = `M${x} ${n(y - 118 * s)}`
    for (let i = 1; i <= 6; i++) tree += `L${n(x + (5 + i * 5.6) * s)} ${n(y - (118 - i * 17) * s)}L${n(x + (2 + i * 2.6) * s)} ${n(y - (120 - i * 17) * s)}`
    tree += `L${n(x + 5 * s)} ${y}H${n(x - 5 * s)}`
    for (let i = 6; i >= 1; i--) tree += `L${n(x - (2 + i * 2.6) * s)} ${n(y - (120 - i * 17) * s)}L${n(x - (5 + i * 5.6) * s)} ${n(y - (118 - i * 17) * s)}`
    return `<path d="${tree}Z" fill="#070d12"/>`
  }
  let trees = ''
  for (const [from, to, y] of [[0, 330, 842], [905, 1200, 838]]) for (let x = from; x < to; x += 24 + roll() * 26) trees += spruce(Math.round(x), Math.round(y + Math.sin(x / 90) * 10), 0.5 + roll() * 0.55)
  let boards = ''
  for (let x = 524; x < 690; x += 11) boards += `<path d="M${x} 792V872" stroke="#2a0d0a" stroke-width="1.6" opacity=".6"/>`
  const src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} ${high}" width="${wide}" height="${high}"><defs>${RAYS}
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#070a16"/><stop offset=".34" stop-color="#0c1628"/><stop offset=".6" stop-color="#123240"/><stop offset="1" stop-color="#0b1a20"/></linearGradient>
<linearGradient id="snow" x2="0" y2="1"><stop stop-color="#3f6f74"/><stop offset=".22" stop-color="#22424c"/><stop offset=".7" stop-color="#0d1a20"/><stop offset="1" stop-color="#0b0e10"/></linearGradient>
<linearGradient id="far" x2="0" y2="1"><stop stop-color="#1d3d49"/><stop offset="1" stop-color="#0f222b"/></linearGradient>
<linearGradient id="red" x1="0" x2="1"><stop stop-color="#5c1f19"/><stop offset="1" stop-color="#8a3126"/></linearGradient>
<linearGradient id="roof" x2="0" y2="1"><stop stop-color="#a5d5cf"/><stop offset="1" stop-color="#4f8589"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#ffd48a" stop-opacity=".85"/><stop offset=".35" stop-color="#ffb85c" stop-opacity=".3"/><stop offset="1" stop-color="#ffb85c" stop-opacity="0"/></radialGradient></defs>
<rect width="${wide}" height="${high}" fill="url(#sky)"/>${stars}
<g filter="url(#haze)" opacity=".85"><ellipse cx="480" cy="620" rx="560" ry="120" fill="#2fae8a"/><ellipse cx="900" cy="470" rx="330" ry="120" fill="#4b55b8" opacity=".55"/><ellipse cx="260" cy="380" rx="300" ry="90" fill="#2c8f86" opacity=".6"/></g>
<g filter="url(#soft)">${curtain(roll, wide, (x) => 520 + Math.sin(x / 210) * 74 + Math.sin(x / 71) * 14, 420, ['mint', 'violet'])}</g>
<g filter="url(#soft)" opacity=".8">${curtain(roll, wide, (x) => 690 + Math.sin(x / 260 + 2) * 46, 300, ['mint', 'mint'])}</g>
<path d="${ridge(800, 96, 3)}" fill="url(#far)"/><path d="${ridge(838, 40, 9)}" fill="#0d2029"/>${trees}
<path d="M-10 872C180 826 360 846 560 852C800 858 980 822 1210 858V${high}H-10Z" fill="url(#snow)"/>
<path d="M-10 874C180 828 360 848 560 854C800 860 980 824 1210 860" fill="none" stroke="#9fe6d2" stroke-opacity=".5" stroke-width="3"/>
<ellipse cx="606" cy="886" rx="150" ry="16" fill="#050a0d" opacity=".55" filter="url(#soft)"/>
<path d="M518 792H694V876H518Z" fill="url(#red)"/>${boards}<path d="M694 792L746 800V868L694 876Z" fill="#3c1512"/>
<path d="M694 792L720 742L746 800Z" fill="#33110f"/>
<path d="M502 798L540 738H722L696 798Z" fill="url(#roof)"/><path d="M502 798H696L693 804H504Z" fill="#17343a"/><path d="M722 738L752 802L744 805L716 750L696 798Z" fill="#7fb4b2"/>
<rect x="566" y="706" width="24" height="42" fill="#1c1413"/><rect x="562" y="700" width="32" height="9" fill="#8fc2bd"/>
<circle cx="561" cy="832" r="78" fill="url(#glow)"/><circle cx="651" cy="832" r="78" fill="url(#glow)"/>
<g fill="#ffdf9d" stroke="#e9e1d2" stroke-width="4"><rect x="542" y="814" width="38" height="36"/><rect x="632" y="814" width="38" height="36"/></g>
<path d="M561 814V850M542 832H580M651 814V850M632 832H670" stroke="#e9e1d2" stroke-width="3"/><rect x="594" y="812" width="26" height="64" fill="#2b0f0d"/>
<path d="M520 900C560 886 640 888 690 902C650 930 560 928 520 900Z" fill="#ffc774" opacity=".17" filter="url(#soft)"/></svg>`
  return { alt: '', src: `data:image/svg+xml;base64,${btoa(src)}` }
})
