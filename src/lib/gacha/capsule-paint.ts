import { Color, ShaderMaterial } from "three";

// Shared by the drum and the cached opening frames.
export function capsulePaint(color = "#ffffff") {
  return new ShaderMaterial({
    uniforms: { paint: { value: new Color(color) } },
    vertexShader: `
      uniform vec3 paint;
      varying vec3 tint, facing;
      varying float variation;
      void main() {
        vec4 p = vec4(position, 1.);
        vec3 n = normal;
        tint = paint;
        variation = 0.;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
          variation = fract(float(gl_InstanceID) * .618) - .5;
        #endif
        #ifdef USE_INSTANCING_COLOR
          tint *= instanceColor;
        #endif
        facing = normalMatrix * n;
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 tint, facing;
      varying float variation;
      void main() {
        vec3 n = normalize(facing);
        float light = dot(n, vec3(-.44,.62,.65));
        vec3 base = mix(tint,vec3(1.,.87,.68),.038);
        vec3 shadow = base * vec3(.53,.52,.65) + vec3(.013,.012,.03);
        vec3 color = mix(shadow,base,smoothstep(-.48,.88,light));
        color += (.11+.09*variation)*smoothstep(.54,1.,light)*vec3(1.,.85,.76);
        color += .075*smoothstep(.45,.97,-n.y)*vec3(.9,.79,.62);
        color *= .79+.21*smoothstep(.02,.54,n.z);
        vec2 offset = n.xy - vec2(-.43+.16*variation,.51+.1*variation);
        vec2 dab = mat2(.8,-.6,.6,.8)*offset;
        float fleck = 1.-smoothstep(.74,1.12,length(dab/vec2(.19+.08*variation,.094)));
        float dotLight = 1.-smoothstep(.035,.068,length(dab+vec2(.265,.048)));
        color = mix(color,vec3(1.,.995,.93),.83*max(fleck,dotLight));
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
}
