import { output, vec4 } from 'three/tsl';
/** MSAA extrapolates normals past silhouette edges, which gives a few samples absurd highlights. Cap them before bloom and blur spread them. */
export const tame = (m, cap = 1.9) => { m.outputNode = vec4(output.rgb.max(0).min(cap), output.a); return m; };
