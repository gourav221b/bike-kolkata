// What can be seen, and what can throw a shadow on it. Anything else is not worth drawing.
import * as THREE from 'three'

const P = new THREE.Matrix4(), F = [new THREE.Frustum(), new THREE.Frustum()]
export const view = {
  /** Where the camera is, and which way it looks. */
  eye: new THREE.Vector3(), yaw: 0, two: false, mid: new THREE.Vector3(), X: new THREE.Vector3(1, 0, 0), Y: new THREE.Vector3(0, 1, 0), reach: 31,
  /** Takes the camera once it is in place. The mirror, when it is showing, sees too. */
  set(cam: THREE.PerspectiveCamera, mirror: THREE.PerspectiveCamera | null) {
    cam.updateMatrixWorld(); F[0].setFromProjectionMatrix(P.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.eye.copy(cam.position); const e = cam.matrixWorld.elements; this.yaw = Math.atan2(-e[8], e[10])
    this.two = !!mirror; if (mirror) { mirror.updateMatrixWorld(); F[1].setFromProjectionMatrix(P.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)) }
  },
  /** Is any of a ball of radius r at this spot in the picture? */
  sees(x: number, y: number, z: number, r: number) {
    for (let k = 0; k < (this.two ? 2 : 1); k++) { let inside = true; for (const p of F[k].planes) { const n = p.normal; if (n.x * x + n.y * y + n.z * z + p.constant < -r) { inside = false; break } } if (inside) return true } return false
  },
  /** Could it throw a shadow on the ground near the rider? */
  shades(x: number, y: number, z: number, r: number) { x -= this.mid.x; y -= this.mid.y; z -= this.mid.z; const R = this.reach + r; return Math.abs(x * this.X.x + y * this.X.y + z * this.X.z) < R && Math.abs(x * this.Y.x + y * this.Y.y + z * this.Y.z) < R },
}
/** Sends only the filled part of a buffer to the graphics chip. */
export function send(a: THREE.BufferAttribute, n: number) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true }
