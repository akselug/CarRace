import * as T from 'three'
import { V } from './util.js'

// The scene as seen from below the road, for wet asphalt.
export class Mirror {
  constructor() {
    this.target = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.LinearFilter })
    this.eye = new T.PerspectiveCamera()
    this.matrix = new T.Matrix4()
    this.plane = new T.Plane()
    this.texture = this.target.texture
    this.on = V(0, 0, 0)
    this.up = V(0, 1, 0)
  }
  // Where the surface lies: a point on it and the direction it faces.
  lay(point, up) {
    this.on.copy(point)
    this.up.copy(up)
  }
  take(renderer, scene, camera, size, scale, road) {
    const { eye, plane, on, up, matrix } = this
    this.target.setSize(Math.ceil(size.x * scale), Math.ceil(size.y * scale))
    plane.setFromNormalAndCoplanarPoint(up, on)
    if (plane.distanceToPoint(camera.position) < 0.05) return
    const flip = (v) => v.addScaledVector(up, -2 * plane.distanceToPoint(v))
    const at = V().setFromMatrixPosition(camera.matrixWorld),
      ahead = V(0, 0, -1).applyQuaternion(camera.quaternion).add(at),
      top = V(0, 1, 0).applyQuaternion(camera.quaternion).add(at)
    flip(at)
    flip(ahead)
    flip(top)
    eye.position.copy(at)
    eye.up.copy(top.sub(at))
    eye.lookAt(ahead)
    eye.near = camera.near
    eye.far = 900
    eye.updateMatrixWorld()
    eye.projectionMatrix.copy(camera.projectionMatrix)
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    matrix.multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
    // Cut off everything under the surface with an oblique near plane.
    const local = plane.clone().applyMatrix4(eye.matrixWorldInverse),
      clip = new T.Vector4(local.normal.x, local.normal.y, local.normal.z, local.constant),
      p = eye.projectionMatrix.elements,
      q = new T.Vector4(
        (Math.sign(clip.x) + p[8]) / p[0],
        (Math.sign(clip.y) + p[9]) / p[5],
        -1,
        (1 + p[10]) / p[14],
      )
    clip.multiplyScalar(2 / clip.dot(q))
    p[2] = clip.x
    p[6] = clip.y
    p[10] = clip.z + 1
    p[14] = clip.w
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
    const shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    road.visible = false
    renderer.setRenderTarget(this.target)
    renderer.render(scene, eye)
    renderer.setRenderTarget(null)
    road.visible = true
    renderer.shadowMap.autoUpdate = shadows
  }
}
