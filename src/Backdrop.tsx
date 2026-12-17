import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as T from 'three'
import { s } from './session'

// A stationary Lord camera on a struggling GPU can reuse the landscape
// between frames. Keep depth so arrows and soldiers still disappear behind
// walls. Water, effects, ships, previews and all moving actors stay live.
function createBackdrop() {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const material = new T.ShaderMaterial({
    uniforms: { image: { value: target.texture }, depthMap: { value: target.depthTexture } },
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform sampler2D depthMap;
      varying vec2 vUv;
      void main(){
        gl_FragDepth=texture2D(depthMap,vUv).x;
        gl_FragColor=texture2D(image,vUv);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  plane.frustumCulled = false
  plane.renderOrder = -10000
  plane.visible = false
  return {
    plane,
    target,
    size: new T.Vector2(),
    projection: new T.Matrix4(),
    view: new T.Matrix4(),
    lastMove: 0,
    valid: false,
    slow: false,
  }
}

export function Backdrop({
  landscape,
  clearing,
}: {
  landscape: T.Group
  clearing: (x: number, z: number) => string
}) {
  const cache = useMemo(createBackdrop, [])
  const { target, plane } = cache
  useEffect(
    () => () => {
      target.dispose()
      plane.geometry.dispose()
      plane.material.dispose()
    },
    [cache],
  )
  useLayoutEffect(() => {
    cache.valid = false
  }, [cache, landscape, clearing])
  useFrame(({ camera, gl, scene, clock, viewport }) => {
    const mask = camera.layers.mask
    camera.layers.enable(1)
    camera.updateMatrixWorld()
    const projection = cache.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const size = gl.getDrawingBufferSize(cache.size)
    if (!projection.elements.every((v, i) => Math.abs(v - cache.view.elements[i]) < 0.00001)) {
      cache.lastMove = clock.elapsedTime
      cache.view.copy(projection)
      cache.valid = false
    }
    if (s.hero || s.w.units.length < 180) cache.slow = false
    else if (viewport.dpr < 0.94) cache.slow = true
    if (
      !cache.slow ||
      clock.elapsedTime - cache.lastMove < 0.2 ||
      size.x * size.y > 3000000 ||
      !gl.extensions.has('EXT_color_buffer_float')
    ) {
      cache.valid = false
      gl.render(scene, camera)
    } else {
      if (!cache.valid || size.x !== target.width || size.y !== target.height) {
        target.setSize(size.x, size.y)
        camera.layers.set(1)
        gl.setRenderTarget(target)
        gl.render(scene, camera)
        gl.setRenderTarget(null)
        cache.valid = true
      }
      camera.layers.set(0)
      plane.visible = true
      gl.render(scene, camera)
      plane.visible = false
    }
    camera.layers.mask = mask
  }, 1)
  return <primitive object={plane} />
}
