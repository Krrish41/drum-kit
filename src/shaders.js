// The programs for the graphics card. Places are in CSS pixels from the upper left corner.

const HEAD = `#version 300 es
precision highp float;
`;

export const WHOLE = `${HEAD}
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

// Floor, drums, waves and the powder that has already landed
export const KIT = `${HEAD}
uniform vec2 uSize;
uniform float uRatio;
uniform float uLine;      // where the last line of the page begins
uniform vec4 uDrums[7];   // x, y, radius, 1 for the cymbal
uniform vec4 uColors[7];
uniform vec4 uHits[21];   // three for each drum: x and y from -1 to 1, age, force
uniform sampler2D uStains;
out vec4 color;

const vec2 LIGHT = vec2(-0.6, -0.8); // from the upper left
const vec3 FLOOR = vec3(1.0, 0.70, 0.12);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

// The slope of the skin: rings that run away from the place of the hit and come back from the edge
vec2 slopeOf(int drum, vec2 p) {
  vec2 slope = vec2(0);
  for (int i = 0; i < 3; i++) {
    vec4 hit = uHits[drum * 3 + i];
    if (hit.w <= 0.0) continue;
    vec2 way = p - hit.xy;
    float far = length(way) + 1e-4;
    float front = hit.z * 7.0;
    float ring = sin((far - front) * 21.0) * smoothstep(front + 0.12, front - 0.05, far) * exp(-hit.z * 4.2) * exp(-far * 0.5);
    float edge = length(p);
    float back = sin((edge + front) * 15.0) * smoothstep(0.14, 0.4, hit.z) * exp(-hit.z * 3.6) * 0.7;
    slope += hit.w * (way / far * ring + p / (edge + 1e-4) * back);
  }
  return slope;
}

vec3 metal(vec2 normal, vec3 tint) {
  float up = dot(normal, LIGHT);
  float band = smoothstep(0.35, 0.95, up) + 0.55 * smoothstep(-0.45, -0.9, up);
  vec3 dark = mix(vec3(0.42, 0.40, 0.44), vec3(0.80, 0.72, 0.60), 0.5 + 0.5 * up);
  return mix(dark, vec3(1.0, 0.99, 0.96), clamp(band, 0.0, 1.0)) * tint;
}

vec3 drumAt(int i, vec2 p, float pixel, vec4 stain) {
  float far = length(p);
  vec2 out_ = p / max(far, 1e-4);
  bool isCymbal = uDrums[i].w > 0.5;
  vec3 surface;

  if (isCymbal) {
    float sway = 0.0;
    for (int k = 0; k < 3; k++) {
      vec4 hit = uHits[i * 3 + k];
      sway += hit.w * sin(hit.z * 17.0) * exp(-hit.z * 1.9);
    }
    float angle = atan(p.y, p.x) + sway * 0.55;
    float bell = smoothstep(0.23, 0.2, far);
    float grooves = 0.5 + 0.5 * sin(far * 230.0) * (1.0 - bell);
    float shine = pow(abs(cos(angle - 0.93)), 14.0) + 0.6 * pow(abs(cos(angle - 2.2 + sway * 0.4)), 26.0);
    surface = mix(vec3(0.72, 0.45, 0.10), vec3(0.93, 0.68, 0.24), 0.45 + 0.25 * grooves + 0.2 * noise(vec2(far * 60.0, angle * 2.0)));
    surface += vec3(1.0, 0.86, 0.55) * shine * (0.42 + 0.16 * grooves);
    surface += bell * dot(out_, LIGHT) * smoothstep(0.02, 0.2, far) * 0.45;
    surface = mix(surface, vec3(0.45, 0.25, 0.06), smoothstep(0.965, 1.0, far) * 0.7 + 0.5 * smoothstep(0.02, 0.0, abs(far - 0.215)));
    surface = mix(surface, stain.rgb, stain.a * 0.92);
  } else {
    vec2 slope = slopeOf(i, p);
    float coat = noise(p * 95.0) * 0.6 + noise(p * 210.0) * 0.4;
    float light = 0.93 + 0.05 * dot(p, LIGHT) + 0.03 * (coat - 0.5);
    surface = vec3(0.985, 0.972, 0.935) * light;
    surface = mix(surface, stain.rgb, stain.a * 0.92);
    float up = dot(slope, LIGHT);
    surface *= 1.0 + 0.52 * min(up, 0.0);
    surface += vec3(0.9, 0.85, 0.75) * max(up, 0.0) * 0.10;
    // The hoop throws a shadow on the skin.
    surface *= 1.0 - 0.42 * smoothstep(0.80, 0.90, length(p - LIGHT * -0.035) + 0.0) * smoothstep(-0.2, 0.9, dot(out_, LIGHT));
    // A ring in the colour of the powder, then the hoop
    surface = mix(surface, uColors[i].rgb * (0.82 + 0.3 * dot(out_, LIGHT)), smoothstep(0.885 - pixel, 0.885 + pixel, far));
    float across = (far - 0.957) / 0.043;
    vec3 hoop = metal(out_ * clamp(across, -1.0, 1.0), vec3(0.98, 0.97, 1.0));
    surface = mix(surface, hoop, smoothstep(0.914 - pixel, 0.914 + pixel, far));
    // Eight screws hold it
    float turn = 0.78539816;
    float angle = mod(atan(p.y, p.x) + turn * 0.5, turn) - turn * 0.5;
    vec2 screw = vec2(far - 0.957, angle * far);
    float head = length(screw * vec2(1.0, 1.0));
    surface = mix(surface, vec3(0.17, 0.13, 0.17), smoothstep(0.032 + pixel, 0.032 - pixel, head));
    surface = mix(surface, metal(vec2(screw.x, screw.y) / 0.024, vec3(1.0)), smoothstep(0.024 + pixel, 0.024 - pixel, head));
  }
  return surface;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  vec4 stain = texture(uStains, vec2(at.x / uSize.x, 1.0 - at.y / uSize.y));
  stain.rgb = stain.a > 0.0 ? stain.rgb / stain.a : vec3(0);
  // Under the last line the powder is thin, so that one can read it.
  stain.a *= mix(1.0, 0.15, smoothstep(uLine - 24.0, uLine + 4.0, at.y));

  // The floor: painted boards would be louder than the drums, so it only has light and a little grain.
  vec2 middle = at / uSize - vec2(0.36, 0.3);
  vec3 floor_ = FLOOR * (1.05 - 0.22 * dot(middle, middle)) + 0.018 * (noise(at * 0.9) - 0.5);
  float shadow = 1.0;
  float flash = 0.0;
  for (int i = 0; i < 7; i++) {
    vec4 drum = uDrums[i];
    vec2 way = at - drum.xy;
    float near = length(way - drum.z * vec2(0.07, 0.11));
    shadow *= 1.0 - 0.62 * smoothstep(drum.z * 1.12, drum.z * 0.82, near);
    float far = length(way);
    for (int k = 0; k < 3; k++) {
      vec4 hit = uHits[i * 3 + k];
      if (hit.w <= 0.0 || hit.z > 1.2) continue;
      // The air carries the hit away as a ring, and the powder lights up its surroundings.
      float front = drum.z * (0.9 + hit.z * 5.5);
      float ring = exp(-pow((far - front) / (drum.z * 0.13), 2.0)) * exp(-hit.z * 3.4) * hit.w;
      flash += ring;
      floor_ = mix(floor_, uColors[i].rgb, 0.55 * hit.w * exp(-hit.z * 6.5) * exp(-max(far - drum.z, 0.0) / (drum.z * 0.32)));
    }
  }
  vec3 result = mix(floor_, stain.rgb, stain.a * 0.92) * mix(vec3(0.62, 0.30, 0.16), vec3(1), shadow);
  result += vec3(0.42, 0.36, 0.26) * flash;

  for (int i = 0; i < 7; i++) {
    vec2 p = (at - uDrums[i].xy) / uDrums[i].z;
    float far = length(p);
    float pixel = 0.75 / (uDrums[i].z * uRatio);
    if (far < 1.0 + pixel) {
      result = mix(result, drumAt(i, p, pixel, stain), smoothstep(1.0 + pixel, 1.0 - pixel, far));
    }
  }
  color = vec4(result, 1);
}`;

// Grains, their shadows, clouds and stains are all round points.
export const POINT = `${HEAD}
layout(location = 0) in vec4 aPlace;  // x, y, z, size
layout(location = 1) in vec4 aColor;
uniform vec2 uSize;
uniform float uRatio;
uniform float uShadow;
uniform float uUp;
out vec4 vColor;
void main() {
  float z = aPlace.z;
  vec2 middle = uSize * 0.5;
  // Higher grains are nearer to the eye.
  vec2 at = uShadow > 0.5 ? aPlace.xy + z * vec2(0.28, 0.44) + vec2(0.5, 0.9) : middle + (aPlace.xy - middle) * (1.0 + z / 1500.0);
  float size = aPlace.w * (uShadow > 0.5 ? 1.25 + z / 160.0 : 1.0 + z / 420.0);
  gl_PointSize = max(size * uRatio, 1.0);
  gl_Position = vec4((at / uSize * 2.0 - 1.0) * vec2(1, uUp), 0, 1);
  vColor = uShadow > 0.5 ? vec4(0.20, 0.08, 0.05, 0.34 / (1.0 + z / 45.0)) : aColor;
}`;

export const GRAIN = `${HEAD}
in vec4 vColor;
uniform float uSoft;
out vec4 color;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float far = length(p);
  float cover = uSoft > 0.5 ? pow(max(0.0, 1.0 - far), 1.6) : smoothstep(1.0, 0.7, far);
  float light = uSoft > 0.5 ? 1.0 : 1.0 - 0.22 * dot(p, vec2(0.6, 0.8));
  color = vec4(vColor.rgb * light, 1) * vColor.a * cover;
}`;

export const FADE = `${HEAD}
out vec4 color;
void main() { color = vec4(0, 0, 0, 0.13); }`;
