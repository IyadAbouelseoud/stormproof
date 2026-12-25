// The forecast's satellite: not a thing but a drawing in light. Its edges are thin lines, its faces hardly there, and fine
// level lines climb slowly through it. The shapes are the satellite's own; only what they are made of is set here.
import { AdditiveBlending, Color, BufferGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute, LineSegments, Mesh, ShaderMaterial, type Object3D } from 'three';

/** The edges of the frame, the wings and the big boxes. Screws and single cells would fill it up to a solid blue. */
function longOnes(g: BufferGeometry, least = 0.055): BufferGeometry {
  const all = new EdgesGeometry(g, 32), p = all.getAttribute('position').array, out: number[] = [];
  for (let i = 0; i < p.length; i += 6) if (Math.hypot(p[i]! - p[i + 3]!, p[i + 1]! - p[i + 4]!, p[i + 2]! - p[i + 5]!) > least) for (let k = 0; k < 6; k++) out.push(p[i + k]!);
  all.dispose();
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(out, 3));
}
export interface Hologram { dress: (o: Object3D) => void; set: (light: number, time: number) => void; drop: () => void }
export function hologram(): Hologram {
  const uniforms = { uColor: { value: new Color('#93A6FF') }, uTime: { value: 0 } };
  const faces = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide, uniforms,
    vertexShader: `varying vec3 vN, vV; varying float vY; void main(){ vec4 p = modelViewMatrix * vec4( position, 1.0 ); vN = normalize( normalMatrix * normal ); vV = normalize( - p.xyz ); vY = position.y; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec3 vN, vV; varying float vY;
      void main(){ float rim = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 3.0 );
        float l = abs( fract( vY * 46.0 - uTime * 0.12 ) - 0.5 ), w = fwidth( vY * 46.0 ); float level = ( 1.0 - smoothstep( 0.5 * w, 1.6 * w, l ) ) * ( 1.0 - smoothstep( 0.25, 0.6, w ) );
        float sweep = exp( - pow( ( fract( uTime * 0.09 ) * 1.6 - 0.8 - vY ) * 9.0, 2.0 ) );
        gl_FragColor = vec4( uColor * ( 0.004 + 0.045 * rim + 0.018 * level + 0.03 * sweep ), 1.0 ); }`,
  });
  const lines = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms,
    vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform vec3 uColor; uniform float uTime; varying float vY;
      void main(){ float sweep = exp( - pow( ( fract( uTime * 0.09 ) * 1.6 - 0.8 - vY ) * 9.0, 2.0 ) ); gl_FragColor = vec4( uColor * ( 0.30 + 0.7 * sweep ), 1.0 ); }`,
  });
  const cut = new Map<BufferGeometry, BufferGeometry>();
  return {
    /** New parts arrive as they load: only what is not dressed yet is touched. */
    dress(o) {
      const bare: Mesh[] = [];
      o.traverse((x) => { const m = x as Mesh; if (m.isMesh && m.material !== faces) bare.push(m); });
      for (const m of bare) {
        m.material = faces;
        let e = cut.get(m.geometry);
        if (!e) { e = longOnes(m.geometry); cut.set(m.geometry, e); }
        const l = new LineSegments(e, lines);
        l.name = 'ghost_edges';
        l.frustumCulled = false;
        m.add(l);
      }
    },
    set(light, time) { uniforms.uColor.value.set('#93a6ff').multiplyScalar(light); uniforms.uTime.value = time; },
    drop() { for (const e of cut.values()) e.dispose(); cut.clear(); faces.dispose(); lines.dispose(); },
  };
}
