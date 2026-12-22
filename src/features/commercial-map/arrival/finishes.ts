import * as T from "three";
import { grain } from "./mesh";

// Positions are local metres. Keep the joints stationary in the world, mipmap
// the aggregate and fade grooves at grazing angles instead of drawing lines.
export function finish(kind: "paving" | "turf" | "asphalt" | "stucco" | "metal" | "glazing") {
  const metal = kind === "metal" || kind === "glazing";
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: metal ? 0.27 : 0.86,
    metalness: metal ? 0.19 : 0,
  });
  material.map = grain();
  material.customProgramCacheKey = () => "avenue-" + kind;
  material.onBeforeCompile = (shader) => {
    if (kind === "glazing")
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
    vec2 uvStreet=vec2(place.x+.31*place.z,place.y);
    float lit=smoothstep(-.1,.42,ray.y);
    float blind=smoothstep(.3,.7,cos(uvStreet.x*2.6));
    totalEmissiveRadiance+=vec3(.22,.35,.43)*(.065+lit*.38+blind*.08)+vec3(.021,.015,.008)*step(.38,cos(uvStreet.x*.69));`,
      );
    shader.vertexShader =
      "varying vec3 place;varying vec3 axis;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n place=position;axis=normal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <map_pars_fragment>",
        `#include <map_pars_fragment>
  varying vec3 place;
  varying vec3 axis;
  float noiseAt(vec2 p) { return texture2D(map,p/256.).r-.76; }
  float cut(vec2 q) {
    vec2 w=max(fwidth(q),vec2(.001));
    vec2 d=abs(fract(q+.5)-.5);
    vec2 joint=1.-smoothstep(vec2(.001),.009+w,d);
    return max(joint.x*min(1.,.016/w.x),joint.y*min(1.,.016/w.y));
  }
  `,
      )
      .replace(
        "#include <map_fragment>",
        `
   vec3 N=abs(axis);
   vec2 q=N.y>.61?place.xz:vec2(N.x>N.z?place.z:place.x,place.y);
   float dust=noiseAt(q*43.)+.56*noiseAt(q*13.)+.26*noiseAt(q*3.);
   float mottle=noiseAt(q*.58)+.48*noiseAt(q*2.3);
   ${
     kind === "turf"
       ? `
     float blade=noiseAt(q*16.)+noiseAt(q*68.);
     diffuseColor.rgb*=vec3(.92,1.,.82)*(1.+dust*.7+blade*.96+mottle*.9);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.13,.06),smoothstep(.14,.3,mottle)*.52);
   `
       : kind === "asphalt"
         ? `
     float m=smoothstep(-.12,.055,mottle+.07*sin(q.x*1.3));
     diffuseColor.rgb*=(.91+dust*.7+mottle*.22+.12*m);
   `
         : kind === "paving"
           ? `
     vec2 block=q*vec2(2.5,5.);
     block.x+=.5*mod(floor(block.y),2.);
     diffuseColor.rgb*=.99+dust*.37+mottle*.34-.36*cut(block)-.12*cut(q*.4);
   `
           : kind === "glazing"
             ? `
     vec3 ray=reflect(normalize(-vViewPosition),normalize(vNormal));
     vec3 tint=mix(vec3(.11,.16,.15),vec3(.52,.7,.81),smoothstep(-.2,.65,ray.y));
     diffuseColor.rgb=mix(diffuseColor.rgb,tint,.32+.18*sin(place.y*.75));
     diffuseColor.rgb*=.9+.1*cos(q.x*.68);
   `
             : kind === "metal"
               ? `
     diffuseColor.rgb*=.96+.065*max(0.,sin(q.x*31.))+.15*dust;
   `
               : `
     diffuseColor.rgb*=1.+dust*.26+mottle*.21;
   `
   }
  `,
      );
  };
  return material;
}
