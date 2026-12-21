precision highp float;
uniform vec2 uResolution;
uniform float uReveal;
uniform vec2 uRain;
uniform vec2 uQuality; // nombre d'échantillons, réutilisation de l'ombre distante
#define MAX_AURORAS 8
uniform int uCount;
uniform vec4 uPlacement[MAX_AURORAS], uEmission[MAX_AURORAS], uAccent[MAX_AURORAS];
uniform vec4 uShape[MAX_AURORAS], uMotion[MAX_AURORAS];
uniform vec4 uCloudPlacement; // position XY, portée et intensité des éclaircies basses
uniform vec3 uWind;  // xy : déplacement du vent, z : phase des éclaircies
uniform vec4 uGaps;  // quantité, taille, transparence, nombre de bancs centraux
uniform float uRearBank, uFill, uDensity, uCover, uScale, uCloudDetail;
uniform vec4 uBankLight;
uniform vec3 uCloudTint;
uniform sampler2D uCloudNoise;

float hash(vec2 p) {
  vec3 h = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  h += dot(h, h.yzx + 33.33);
  return fract((h.x + h.y) * h.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
float gaussian(float x) { return exp(-x * x); }

vec3 aurora(vec2 uv, float aspect, vec4 placement, vec4 emission,
            vec4 accent, vec4 shape, vec4 motion, out vec3 bounce) {
  vec2 local = (uv - placement.xy) * vec2(aspect, 1.0);
  float c = cos(shape.x), s = sin(shape.x);
  vec2 p = mat2(c, -s, s, c) * local / (placement.zw * vec2(aspect, 1.0));
  float t = motion.x, x = p.x;
  float sway = shape.z * (0.067 * sin(t * 0.66 + x * 4.0) + 0.032 * sin(t * 0.91 - x * 7.3));
  float foot = 0.19 - shape.y * (0.25 * sin(x * 3.8) + 0.19 * x) + sway;
  float h = foot - p.y;
  float pulse = 1.0 + motion.y * (0.46 * sin(t + 3.1 * x) + 0.23 * sin(1.7 * t - 2.8 * x));
  float spread = gaussian(x * 2.1) * gaussian((h - 0.06) * 1.60);
  bounce = emission.w * pulse * spread * (0.77 * emission.rgb + 0.23 * accent.rgb);
  float slant = (0.043 + 0.026 * sin(5.2 * x + 0.4 * t)) * max(h, 0.0);
  float along = x + slant + 0.50 * sway;
  float broad = 0.88 * gaussian((along + 0.19) / 0.097)
              + 1.10 * gaussian((along - 0.036) / 0.058)
              + 0.60 * gaussian((along - 0.22) / 0.12);
  float pleats = noise(vec2(along * 36.0 + 0.17 * t, 3.4 + t * 0.12));
  float filaments = noise(vec2(along * 97.0 + 0.21 * t, 11.7 + 0.11 * h));
  float striation = mix(0.74, 0.32 + pleats * (0.63 + 1.02 * filaments), shape.w);
  float veil = smoothstep(-0.15, 0.09, h) * exp(-max(h, 0.0) * (1.32 + 0.7 * (1.0 - pleats)));
  float softBase = gaussian(x * 2.0) * gaussian((h - 0.02) / 0.19);
  float needles = gaussian((along + 0.17) / 0.018) + 0.9 * gaussian((along - 0.044) / 0.013);
  float textured = striation * broad * veil;
  float haze = gaussian((x + 0.17) * 1.80) * gaussian((h - 0.20) * 1.48);
  vec3 wash = emission.rgb * (0.40 * haze + 0.28 * spread + 0.63 * softBase + 0.44 * textured);
  vec3 core = accent.rgb * (0.78 * textured + (0.40 + 0.59 * shape.w) * veil * needles);
  return emission.w * pulse * (wash + core);
}

// Tranches adjacentes dans l'atlas 64³, interpolées en profondeur.
float billow(vec3 p) {
  vec3 grid = fract(p) * 64.0;
  float z = floor(grid.z);
  vec2 s0 = vec2(mod(z, 8.0), floor(z / 8.0));
  float next = mod(z + 1.0, 64.0);
  vec2 s1 = vec2(mod(next, 8.0), floor(next / 8.0));
  vec2 xy = grid.xy + 1.5;
  return mix(texture2D(uCloudNoise, (66.0 * s0 + xy) / 528.0).r,
             texture2D(uCloudNoise, (66.0 * s1 + xy) / 528.0).r, fract(grid.z));
}

