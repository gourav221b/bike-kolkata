// Teaches the crowd to run, the men to ride, and the constable to do his job. Run after bake.mjs.
// Usage: node scripts/models/poses.mjs <Microsoft-Rocketbox folder>
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { half, save } from './pack.mjs'
import { fbx, film, motion, NEXT, pedalling, Q, reach, Rig, ROADSTER, THREE, V3 } from './rig.mjs'
const rb = process.argv[2], X = new V3(1, 0, 0), Y = new V3(0, 1, 0), tip = (a) => new Q().setFromAxisAngle(X, a), twist = (a) => new Q().setFromAxisAngle(Y, a)
/** saddle: [up, ahead]. foot: [up, ahead, out]. grip: [up, ahead, out]. Measured on each model, in metres. The game picks a frame by this order. */
export const SEATS = {
  jupiter: { saddle: [0.775, -0.2], foot: [0.3, 0.24, 0.12], grip: [0.995, 0.29, 0.295] }, vino: { saddle: [0.735, -0.22], foot: [0.29, 0.22, 0.115], grip: [1.043, 0.242, 0.288] }, vespa: { saddle: [0.85, -0.2], foot: [0.31, 0.24, 0.13], grip: [1.047, 0.25, 0.31] },
  ola: { saddle: [0.785, -0.22], foot: [0.29, 0.26, 0.13], grip: [1.06, 0.284, 0.323] }, motorbike: { saddle: [0.71, -0.3], foot: [0.3, -0.1, 0.19], grip: [1.085, 0.188, 0.246], lean: 0.1 }, scooter: { saddle: [0.84, -0.32], foot: [0.35, 0.14, 0.1], grip: [1.0, 0.16, 0.3] },
}
const joint = (rig, frame) => { const e = rig.pose(frame); return (key) => { const i = rig.key[key] * 12, p = rig.at(key); return new V3(e[i] * p.x + e[i + 1] * p.y + e[i + 2] * p.z + e[i + 3], e[i + 4] * p.x + e[i + 5] * p.y + e[i + 6] * p.z + e[i + 7], e[i + 8] * p.x + e[i + 9] * p.y + e[i + 10] * p.z + e[i + 11]) } }
const bone = (rig, a, b) => rig.at(a).distanceTo(rig.at(b)), arm = (rig, at, s, to, bend) => reach(at(s + 'Arm'), to, bone(rig, s + 'Arm', s + 'Fore'), bone(rig, s + 'Fore', s + 'Hand'), bend)
function riding(rig, B) {
  const l = B.lean ?? 0, turn = { hips: tip(0.02 + l), spine: tip(0.07 + l), spine1: tip(0.12 + l), spine2: tip(0.15 + l), neck: tip(0.06), head: tip(0.02) }, hips = new V3(0, B.saddle[0] + 0.09, B.saddle[1]), aim = {}, at = joint(rig, { hips, turn, aim })
  for (const [s, x] of [['l', 1], ['r', -1]]) {
    [aim[s + 'Up'], aim[s + 'Leg']] = reach(at(s + 'Up'), new V3(x * B.foot[2], B.foot[0] + 0.1, B.foot[1] - 0.08), bone(rig, s + 'Up', s + 'Leg'), bone(rig, s + 'Leg', s + 'Foot'), new V3(x * 0.25, 0.6, 1)); aim[s + 'Foot'] = new V3(x * 0.12, -0.42, 1).normalize()
    ;[aim[s + 'Arm'], aim[s + 'Fore']] = arm(rig, at, s, new V3(x * (B.grip[2] - 0.02), B.grip[0] + 0.045, B.grip[1] - 0.06), new V3(x * 0.7, -1, -0.2)); aim[s + 'Hand'] = undefined
  } for (const k in aim) if (!aim[k]) delete aim[k]
  return { hips, turn, aim }
}
const ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a.clone().lerp(b, t), REST = { l: new V3(0.24, 0.86, 0.1), r: new V3(-0.24, 0.86, 0.1) }
/** Arms given as places for the hands, in metres, over a standing body. */
function gesture(rig, still, l, r, body = 0) {
  const turn = { ...still.turn }; for (const k of ['spine1', 'spine2', 'neck', 'head']) turn[k] = twist(body * (k === 'head' ? 1.8 : 1)).multiply(turn[k]); const f = { hips: still.hips.clone().multiplyScalar(rig.at('hips').y), turn, aim: { ...still.aim } }, at = joint(rig, f)
  ;[f.aim.lArm, f.aim.lFore] = arm(rig, at, 'l', l, new V3(0.5, -1, -0.4)); [f.aim.rArm, f.aim.rFore] = arm(rig, at, 'r', r, new V3(-0.5, -1, -0.4)); return f
}
/** Waving one side through with the other held back, then changing over. */
function directing(rig, still, n) {
  const out = { l: new V3(0.72, 1.42, 0.12), r: new V3(-0.72, 1.42, 0.12) }, near = { l: new V3(0.24, 1.55, 0.3), r: new V3(-0.24, 1.55, 0.3) }
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), a = t < 0.46 ? 0 : t < 0.56 ? ease((t - 0.46) / 0.1) : 1, k = t < 0.46 ? t / 0.46 : t > 0.56 ? (t - 0.56) / 0.44 : 0, sweep = 0.5 - 0.5 * Math.cos(k * Math.PI * 2 * 3), beck = (s) => mix(out[s], near[s], sweep)
    return gesture(rig, still[i % still.length], mix(out.l, beck('l'), a), mix(beck('r'), out.r, a), (a - 0.5) * -0.5)
  })
}
/** One palm up to stop you, the other hand holding the whistle. */
const halting = (rig, still, n) => Array.from({ length: n }, (_, i) => { const w = Math.sin((i / n) * Math.PI); return gesture(rig, still[i % still.length], new V3(0.03, 1.52, 0.2), new V3(-0.2 + w * 0.04, 1.62 + w * 0.05, 0.6)) })

const MEN = ['Male_Adult_02', 'Male_Adult_03', 'Male_Adult_08', 'Male_Adult_10', 'Male_Adult_13', 'Male_Adult_14', 'Male_Adult_15', 'Male_Adult_20'], WOMEN = ['Female_Adult_03', 'Female_Adult_05', 'Female_Adult_06', 'Female_Adult_09', 'Female_Adult_10', 'Female_Adult_14'], S = 'all_animations_max_motextr_'
const runs = { m: motion(rb, 'm', [[S + 'xy/m_run_neutral.max.fbx', 14]])[0], f: motion(rb, 'f', [[S + 'xy/f_run_neutral.max.fbx', 14]])[0] }, [stand, scold] = motion(rb, 'm', [[S + 'static/m_idle_breathe_01.max.fbx', 16], [S + 'xyz/m_gestic_talk_angry_01.max.fbx', 44]])
const start = scold.frames[0].hips.clone(); for (const f of scold.frames) { f.hips.x -= start.x; f.hips.z -= start.z } // argue on the spot
for (const who of [...MEN, ...WOMEN]) {
  const root = fbx(`${rb}/Assets/Avatars/Adults/${who}/Export/${who}.fbx`); let sk; root.traverse((o) => { if (o.isSkinnedMesh) sk = o }); root.updateMatrixWorld(true)
  const rest = new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).multiply(sk.matrixWorld).multiply(sk.bindMatrixInverse), bones = sk.skeleton.bones, rig = new Rig(bones.map((b, i) => ({ name: b.name, parent: bones.indexOf(b.parent), p: new V3().setFromMatrixPosition(rest.clone().multiply(sk.skeleton.boneInverses[i].clone().invert())) })), false)
  const f = `public/models/${who.toLowerCase()}.binz`, buf = gunzipSync(readFileSync(f)), l = buf.readUInt32LE(0), h = JSON.parse(buf.subarray(4, 4 + l)), at = (4 + l + 3) & ~3, T = { Int16Array, Int8Array, Uint16Array, Uint8Array, Uint32Array }, a = Object.fromEntries(Object.entries(h.arrays).map(([k, [t, o, n]]) => [k, new T[t](Uint8Array.from(buf.subarray(at + o, at + o + n * T[t].BYTES_PER_ELEMENT)).buffer)]))
  if (h.clips.length > 4) { h.frames = h.clips[4].at; h.clips.length = 4; a.pose = a.pose.slice(0, h.frames * h.bones * 12) }
  const add = (name, clip, scale) => { const P = film(rig, [clip], scale), extra = half(P.pose), pose = new Uint16Array(a.pose.length + extra.length); pose.set(a.pose); pose.set(extra, a.pose.length); a.pose = pose; h.clips.push({ ...P.info[0], at: h.frames, name }); h.frames += P.frames }
  add('run', runs[who[0].toLowerCase()], true)
  if (MEN.includes(who)) add('ride', { n: Object.keys(SEATS).length, time: 1, frames: Object.values(SEATS).map((B) => riding(rig, B)) })
  if (who === 'Male_Adult_13') add('pedal', { n: 24, time: 1, frames: pedalling(rig, 24, ROADSTER) })
  if (who === 'Male_Adult_15') { add('direct', { n: 60, time: 9, frames: directing(rig, stand.frames, 60) }); add('halt', { n: 10, time: 1.2, frames: halting(rig, stand.frames, 10) }); add('scold', scold, true); h.head = rig.key.head }
  delete h.arrays; save(who.toLowerCase(), h, a)
}
