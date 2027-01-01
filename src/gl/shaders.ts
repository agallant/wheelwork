export const VERTEX = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uCamera;
uniform mat4 uLight;
out vec3 vWorld;
out vec3 vLocal;
out vec3 vNormal;
out vec3 vFlat;
out vec4 vShadow;
out vec3 vRadial;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorld = world.xyz;
  vLocal = aPosition;
  vFlat = aNormal;
  vRadial = mat3(uModel) * vec3(aPosition.xy, 0.0);
  // Scales are positive, so dividing by them squared undoes what they do to normals.
  vec3 s = vec3(dot(uModel[0], uModel[0]), dot(uModel[1], uModel[1]), dot(uModel[2], uModel[2]));
  vNormal = mat3(uModel) * (aNormal / s);
  vShadow = uLight * vec4(world.xyz + normalize(vNormal) * 0.25, 1.0);
  gl_Position = uCamera * world;
}`;

export const DEPTH_VERTEX = `#version 300 es
layout(location = 0) in vec3 aPosition;
uniform mat4 uModel;
uniform mat4 uCamera;
void main() {
  gl_Position = uCamera * uModel * vec4(aPosition, 1.0);
}`;

export const DEPTH_FRAGMENT = `#version 300 es
precision mediump float;
void main() {}`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler2DShadow;

const int METAL = 0;
const int GROUND = 1;
const int DIAL = 2;
const int PLANET = 3;
const int STONE = 4;

uniform int uKind;
uniform vec3 uColor;
uniform vec3 uColor2;
uniform float uRough;
uniform float uTurned;
uniform vec3 uGlow;
uniform vec3 uEye;
uniform vec3 uSun;
uniform vec3 uRoom;
uniform sampler2DShadow uShadow;
uniform sampler2D uFace;

in vec3 vWorld;
in vec3 vLocal;
in vec3 vNormal;
in vec3 vFlat;
in vec4 vShadow;
in vec3 vRadial;
out vec4 outColor;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

/* The workshop, as seen in polished metal: a dark room, a window with glazing bars, and a lamp. */
vec3 room(vec3 d, float blur) {
  /* Bending the view by where the metal is makes each wheel catch a different bit of the room. */
  d = normalize(d + vec3((vWorld.xy - uRoom.xy) / uRoom.z * 0.55, 0.0));
  float up = d.z * 0.5 + 0.5;
  vec3 c = mix(vec3(0.020, 0.030, 0.034), vec3(0.17, 0.17, 0.155), smoothstep(0.35, 1.0, up));
  float w = 0.03 + blur * 0.34;
  /* The window: a tall bright rectangle up and to the right. */
  vec2 q = vec2(dot(d, vec3(0.80, -0.60, 0.0)), dot(d, vec3(0.36, 0.48, -0.80)));
  float facing = step(0.0, dot(d, vec3(0.48, 0.64, 0.60)));
  float pane = (1.0 - smoothstep(0.34 - w, 0.34 + w, abs(q.x))) *
               (1.0 - smoothstep(0.42 - w, 0.42 + w, abs(q.y)));
  c += vec3(0.95, 1.05, 1.15) * pane * facing * (1.0 - blur * 0.4);
  float lamp = smoothstep(0.93 - w, 0.93 + w * 0.5, dot(d, normalize(vec3(-0.75, -0.35, 0.62))));
  c += vec3(2.0, 1.25, 0.6) * lamp * (1.0 - blur * 0.4);
  float bounce = smoothstep(0.2, 1.0, dot(d, normalize(vec3(-0.1, -1.0, 0.45))));
  c += vec3(0.30, 0.23, 0.14) * bounce;
  return c;
}

float shadow() {
  vec3 p = vShadow.xyz / vShadow.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  vec2 texel = 1.0 / vec2(textureSize(uShadow, 0));
  float s = 0.0;
  for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
      s += texture(uShadow, vec3(p.xy + vec2(x, y) * texel * 1.4, p.z - 0.0008));
  return s / 9.0;
}

vec3 metal(vec3 n, vec3 v, float lit) {
  float face = smoothstep(0.9, 0.99, vFlat.z) * uTurned;
  vec3 reflected;
  if (face > 0.0) {
    /* Lathe marks run round the wheel, so reflections smear along the radius. */
    float r = length(vLocal.xy);
    float groove = noise(vec2(r * 9.0, 3.0)) * 0.6 + noise(vec2(r * 31.0, 7.0)) * 0.4 - 0.5;
    vec3 radial = normalize(vRadial + vec3(1e-5, 0.0, 0.0));
    reflected = vec3(0.0);
    for (int i = 0; i < 5; i++) {
      float k = (float(i) - 2.0) * 0.11 * face + groove * 0.12 * face;
      vec3 m = normalize(n + radial * k);
      reflected += room(reflect(-v, m), uRough);
    }
    reflected /= 5.0;
  } else {
    reflected = room(reflect(-v, n), uRough);
  }
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 f = mix(uColor, vec3(1.0), fresnel * 0.6);
  vec3 h = normalize(v + uSun);
  float shine = pow(max(dot(n, h), 0.0), mix(220.0, 12.0, uRough)) * mix(3.0, 0.5, uRough);
  float diffuse = max(dot(n, uSun), 0.0);
  vec3 body = uColor * (0.05 + 0.24 * diffuse * lit);
  return body + f * reflected * mix(0.4, 1.0, lit) + f * shine * lit;
}

vec3 planet(vec3 n, vec3 v, float lit) {
  float bands = noise(vec2(vLocal.z * 9.0, 2.0)) * 0.65 +
                noise(vec2(vLocal.z * 26.0 + noise(vLocal.xy * 4.0), atan(vLocal.y, vLocal.x) * 1.5)) * 0.35;
  float land = noise(vLocal.xy * 3.1 + vLocal.z * 2.3) * 0.6 + noise(vLocal.yz * 7.0 + 4.0) * 0.4;
  float mixBy = uTurned > 0.5 ? bands : smoothstep(0.42, 0.62, land);
  vec3 c = mix(uColor, uColor2, mixBy);
  float diffuse = max(dot(n, uSun), 0.0) * lit;
  vec3 h = normalize(v + uSun);
  float glaze = pow(max(dot(n, h), 0.0), 60.0) * 0.5;
  float fresnel = pow(1.0 - max(dot(n, v), 0.0), 4.0);
  return c * (0.24 + 0.95 * diffuse) + glaze + room(reflect(-v, n), 0.2) * (0.04 + 0.3 * fresnel);
}

void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uEye - vWorld);
  float lit = shadow();
  vec3 c;
  if (uKind == GROUND) {
    float r = length(vWorld.xy - uColor2.xy) / uColor2.z;
    float grain = noise(vWorld.xy * 2.6) * 0.5 + noise(vWorld.xy * 9.0) * 0.5;
    c = uColor * (0.85 + 0.3 * grain) * mix(0.38, 1.0, lit);
    c = mix(c, uGlow, smoothstep(0.35, 1.0, r));
    outColor = vec4(c, 1.0);
    return;
  } else if (uKind == DIAL) {
    vec4 t = texture(uFace, vec2(vLocal.x, -vLocal.y) * 0.5 + 0.5);
    c = vFlat.z > 0.5 ? t.rgb : uColor;
    float diffuse = max(dot(n, uSun), 0.0) * lit;
    c = c * (0.34 + 0.72 * diffuse) + room(reflect(-v, n), 0.25) * 0.05;
  } else if (uKind == PLANET) {
    c = planet(n, v, lit);
  } else if (uKind == STONE) {
    float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    c = uColor * (0.35 + 0.5 * max(dot(n, uSun), 0.0)) + room(reflect(-v, n), 0.05) * (0.12 + 0.5 * fresnel);
  } else {
    c = metal(n, v, lit);
  }
  c += uGlow;
  /* A gentle filmic curve, then sRGB. */
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
  outColor = vec4(c, 1.0);
}`;
