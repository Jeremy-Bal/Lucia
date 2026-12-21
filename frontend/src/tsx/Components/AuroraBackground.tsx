import { useEffect, useRef, useState, type RefObject } from 'react';

import { initialScene, readScene, storageKey, type Scene } from '../../auroraSettings';
import { AuroraEditor, type SkyEditor } from './AuroraEditor';

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Impossible de créer le shader.');

    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message ?? 'Compilation du shader impossible.');
    }

    return shader;
}

const vertexShader = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

const fragmentShader = `
precision highp float;
uniform vec2 uResolution;
uniform float uReveal;
uniform vec2 uRain;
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
// L'aurore est un rideau mince, vu de côté. Sa base serpente et les
// colonnes s'éteignent progressivement en remontant le long du champ.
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
  // L'éclairement incident est plus diffus que les stries visibles. Il
  // atteint aussi la surface d'un nuage qui cache la base du rideau.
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

// Le cœur des tours est dense. Les lobes plus petits érodent leur
// surface ; les cols où plusieurs tours se rejoignent restent plus fins.
float cloudField(vec3 p, float summit, float separation) {
  // Un profil de hauteur par colonne relie chaque lobe au banc sous-jacent.
  vec3 q = vec3(p.x * 0.058, 0.61 + 0.045 * p.z, p.z * 0.12) + vec3(0.28, 0.0, 0.37);
  float bulk = billow(q);
  float lobes = billow(q.zxy * 2.65 + vec3(0.19, 0.72, 0.46));
  float curls = billow(q.yzx * 7.31 + vec3(0.63, 0.37, 0.28));
  float crossSection = (p.z - 1.95) / 1.72;
  float scaffold = (p.y - summit) * 0.83 - 0.94 * crossSection * crossSection;
  float valley = 1.0 - smoothstep(0.20 + 0.22 * uGaps.y, 0.44 + 0.42 * uGaps.y, bulk);
  return scaffold + 0.17 * (bulk - 0.50) + 0.09 * (lobes - 0.51)
         + uCloudDetail * 0.065 * (curls - 0.54)
         - separation * (0.23 + 0.26 * valley);
}

vec3 cloudColor(vec2 uv, float aspect, vec3 background, vec3 incident, vec3 skyLight, float sourceX) {
  if (uDensity <= 0.0) return background;
  vec2 screen = uv - uCloudPlacement.xy;
  float span = 0.13 * uScale;
  // Profil du bandeau, de la crête gauche à la remontée en deux paliers à droite.
  float x = 0.5 + (screen.x - 0.015) / (uScale * mix(0.75, 1.30, uBankLight.w));
  float ridge = 0.022 + 0.066 * smoothstep(0.06, 0.19, x)
              + 0.135 * smoothstep(0.17, 0.36, x)
              + 0.017 * smoothstep(0.44, 0.51, x)
              - 0.090 * smoothstep(0.53, 0.67, x)
              - 0.026 * smoothstep(0.67, 0.74, x)
              - 0.104 * smoothstep(0.75, 0.86, x)
              - 0.041 * smoothstep(0.89, 0.99, x);
  float driftX = x + 0.018 * uWind.x;
  float scallops = 0.018 * noise(vec2(32.0 * driftX, 2.8))
                 + 0.009 * uCloudDetail * noise(vec2(103.0 * driftX, 7.4));
  float fineX = driftX * 78.0;
  float lobes = billow(vec3(driftX * 3.2, 0.41, 0.65));
  scallops += 0.025 * (lobes - 0.5) + uCloudDetail * 0.006 * noise(vec2(fineX * 3.1, 0.4));
  float crest = (ridge - scallops - 0.15) * uScale - (uCover - 0.55) * 0.22;
  // La nappe en retrait a son propre profil et dérive plus lentement.
  // Les deux profils se croisent, laissant apparaître le fond par endroits.
  if (uRearBank > 0.0 && screen.y < 0.29 * uScale) {
    float rearX = x + 0.007 * uWind.x;
    float hills = noise(vec2(rearX * 10.1 + 3.2, 4.1));
    float rolls = noise(vec2(rearX * 34.0, 7.3));
    float rearCrest = (ridge - 0.15 - 0.048 * hills - 0.027 * rolls
                      - 0.022 * sin(18.5 * rearX + 1.1)) * uScale - (uCover - 0.55) * 0.22;
    float depth = (screen.y - rearCrest) / uScale;
    float grain = billow(vec3(rearX * 2.8, depth * 4.2 + 0.33, 0.84));
    float edge = depth + 0.030 * (grain - 0.5);
    float mask = smoothstep(-0.012, 0.016, edge) * (1.0 - smoothstep(0.13, 0.29, screen.y / uScale));
    float lit = (0.23 + 0.25 * grain) * exp(-max(edge, 0.0) * 22.0);
    vec3 farLight = skyLight * uBankLight.z;
    background += farLight * (0.20 * gaussian((edge + 0.012) * 33.0)) * uRearBank * uDensity;
    background = mix(background, uCloudTint * 0.93 + farLight * lit, mask * uRearBank * uDensity);
  }
  vec2 base = screen * vec2(aspect, 1.0) / span;
  float altitude = (screen.y - crest) / span;
  // Diffusion rasante sur le ciel juste derrière la ligne des sommets.
  background += incident * vec3(0.52, 0.19, 0.22) * gaussian((altitude + 0.10) * 2.7)
                * uBankLight.z * uDensity;
  vec3 body = uCloudTint;
  if (altitude < -2.35) return background;
  // Le banc lointain a aussi un bord inférieur. Le ciel derrière le
  // premier plan peut ainsi rester lumineux jusqu'en bas de l'écran.
  float baseFade = smoothstep(0.16, 0.31, screen.y + 0.06 * (noise(vec2(screen.x * 5.2, 8.3)) - 0.5));
  if (baseFade >= 1.0) return background;
  vec2 drift = uWind.xy * 0.48;
  base.x += drift.x;
  // Le vent fait évoluer le volume en profondeur sans déplacer indéfiniment le banc en hauteur.
  float depthDrift = drift.y;
  float cycle = sin(uWind.z + base.x * 0.70 + 1.5 * noise(vec2(base.x * 0.68, 3.1)));
  float opening = smoothstep(0.88 - 0.75 * uGaps.x, 1.18 - 0.69 * uGaps.x, 0.5 + 0.5 * cycle);
  float gap = opening * uGaps.z * smoothstep(0.0, 0.20, uGaps.x) * smoothstep(0.0, 0.24, uGaps.y);
  gap *= 1.28 * (1.0 - smoothstep(0.14, 0.25, screen.y));
  float summit = crest / span;
  vec3 lightDir = normalize(vec3(0.42 + 0.65 * sourceX, -0.88, 0.35));
  vec3 edgeLight = incident * uBankLight.z;
  float transmittance = 1.0;
  vec3 scattered = vec3(0);
  float litFraction = 0.0;
  const float stepSize = 3.90 / 24.0;
  for (int j = 0; j < 24; j++) {
    float z = (float(j) + 0.5) * stepSize;
    vec3 sampleAt = vec3(base + vec2(0.065 * z, -0.045 * z), z);
    // Le cisaillement entre les plans fait évoluer les contours avec le vent.
    sampleAt.x += 0.17 * sin(depthDrift + 0.63 * z);
    float field = cloudField(sampleAt, summit, gap);
    if (field > 0.0) {
      float density = min(field * 12.0, 3.2);
      float absorb = 1.0 - exp(-density * stepSize * 6.4);
      float ahead = cloudField(sampleAt + lightDir * 0.31, summit, gap);
      float distant = cloudField(sampleAt + lightDir * 0.83, summit, gap);
      float shadow = exp(-2.2 * max(ahead, 0.0) - 1.7 * max(distant, 0.0));

      float crown = smoothstep(0.06, 0.34, field - ahead) * shadow * exp(-3.7 * field);
      vec3 radiance = body * (0.73 + 0.22 * crown) + edgeLight * crown * 0.13 * uBankLight.x;
      litFraction += transmittance * absorb * crown;
      scattered += transmittance * absorb * radiance;
      transmittance *= 1.0 - absorb;
      if (transmittance < 0.012) break;
    }
  }
  // Sur les bords fins et éclairés, la diffusion révèle un liseré doux.
  // Modelé sur la face supérieure, visible surtout devant le contre-jour.
  float facets = billow(vec3(driftX * 5.2, altitude * 0.64 + 0.4, 0.36));
  scattered += skyLight * uBankLight.z * uBankLight.x * (0.025 + 0.065 * facets)
               * gaussian((altitude - 0.12) * 3.8) * (1.0 - transmittance);
  scattered += 0.33 * edgeLight * transmittance * litFraction * uBankLight.x;
  scattered += 0.18 * incident * uBankLight.y * transmittance * (1.0 - transmittance);
  return mix(background, scattered + transmittance * background, uDensity * (1.0 - baseFade));
}

// Tours arrière sur les côtés, grand massif central et deux volumes
// de premier plan. Leur recouvrement en profondeur définit les trouées.
float ellipsoid(vec3 p, vec3 center, vec3 radius) {
  vec3 local = (p - center) / radius;
  return 1.0 - dot(local, local);
}

float roundedUnion(float a, float b) {
  float overlap = max(0.27 - abs(a - b), 0.0);
  return max(a, b) + overlap * overlap / 1.08;
}

float bank(vec3 layout, vec3 center, vec3 radius, float tilt, float seed) {
  vec3 k = (layout - center) / radius;
  if (abs(k.z) > 1.6 || abs(k.x) > 1.6) return -2.0;
  k.y -= tilt * k.x + 0.60 * sin(3.2 * k.x + seed) + 0.28 * sin(8.7 * k.x - seed);
  k.y /= 0.94 + 0.24 * cos(5.3 * k.x + seed);
  return 1.0 - dot(k, k);
}

float cumulusDensity(vec3 p, float aspect, float gap, vec3 flow) {
  vec3 layout = vec3(p.x / aspect, p.y, p.z);
  float back = max(ellipsoid(layout, vec3(-0.49, 0.27, 0.74), vec3(0.38, 0.34, 0.30)),
                   ellipsoid(layout, vec3(0.53, 0.33, 0.77), vec3(0.27, 0.40, 0.29)));
  float middle = ellipsoid(layout, vec3(-0.17, 0.64, 0.60), vec3(0.30, 0.30, 0.26));
  float left = ellipsoid(layout, vec3(-0.43, 0.80, 0.26), vec3(0.38, 0.33, 0.24));
  float right = ellipsoid(layout, vec3(0.48, 0.83, 0.28), vec3(0.29, 0.34, 0.28));
  float form = roundedUnion(roundedUnion(back, middle), roundedUnion(left, right));
  // Chaque banc traverse la trouée à une profondeur et une altitude distinctes.
  // Les cellules déplacent les sommets en hauteur et morcellent les bords fins.
  vec3 crestNoise = vec3(p.x * 0.91, p.z * 0.77, p.y * 0.43) + flow;
  layout.y += 0.16 * (billow(crestNoise) - 0.5)
            + 0.054 * uCloudDetail * (billow(crestNoise.zxy * 3.4) - 0.5);
  layout.x += 0.026 * sin(flow.x * (2.0 + p.z) + 4.0 * p.z);
  if (uGaps.w >= 1.0) form = max(form, bank(layout, vec3(0.06, 0.24, 0.94), vec3(0.31, 0.075, 0.17), -0.75, 0.6));
  if (uGaps.w >= 2.0) form = max(form, bank(layout, vec3(0.17, 0.413, 0.72), vec3(0.26, 0.097, 0.19), -0.9, 2.8));
  if (uGaps.w >= 3.0) form = max(form, bank(layout, vec3(-0.02, 0.57, 0.44), vec3(0.28, 0.102, 0.19), 0.85, 1.1));
  if (uGaps.w >= 4.0) form = max(form, bank(layout, vec3(0.20, 0.81, 0.17), vec3(0.39, 0.12, 0.15), -0.8, 3.3));
  if (form < -1.6) return form;
  vec3 q = p * vec3(0.53, 0.69, 0.73) + flow;
  float lobes = billow(q);
  float curls = billow(q.zxy * 2.93 + 0.27);
  float skin = billow(q.yzx * 7.61 + 0.41);
  float saddle = 1.0 - smoothstep(0.27, 0.56 + 0.20 * uGaps.y, lobes);
  return form + 1.00 * (lobes - 0.50) + 0.35 * (curls - 0.49)
              + 0.15 * uCloudDetail * (skin - 0.50) - gap * saddle;
}

vec3 foregroundClouds(vec2 uv, float aspect, vec3 behind, vec3 incident, float sourceX) {
  float start = clamp(uCloudPlacement.y + 0.09, 0.16, 0.36);
  float reach = uCloudPlacement.z, glow = uCloudPlacement.w;
  if (uv.y <= start || reach <= 0.0 || uDensity <= 0.0) return behind;
  float progress = (uv.y - start) / ((1.24 - start) * reach);
  if (progress >= 1.0) return behind;
  float envelope = smoothstep(start, start + 0.17, uv.y) * (1.0 - smoothstep(0.81, 1.0, progress));
  vec2 xy = (uv - uCloudPlacement.xy) * vec2(aspect, 1.0) / uScale;
  xy.y += 0.24 * (uCover - 0.55);
  xy.x *= mix(1.30, 0.72, uBankLight.w);
  vec3 flow = vec3(0.52, 0.17, 0.62) + vec3(uWind.xy * 0.055, 0.032 * sin(uWind.z));
  float cycle = 0.5 + 0.5 * sin(uWind.z + 4.3 * xy.x + 3.5 * xy.y);
  float gapControls = uGaps.z * smoothstep(0.0, 0.16, uGaps.x) * uGaps.y;
  float gap = smoothstep(0.88 - 0.77 * uGaps.x, 1.16 - 0.67 * uGaps.x, cycle);
  gap *= 1.09 * gapControls;
  vec3 sun = normalize(vec3(0.40 + 0.52 * sourceX, -0.83, 0.48));
  vec3 direct = incident * uBankLight.z * uBankLight.x;
  float rimStrength = sqrt(glow) * 0.72;
  vec3 scatter = vec3(0.0);
  float through = 1.0;
  float litEdge = 0.0;
  const float stepSize = 1.12 / 24.0;
  for (int j = 0; j < 24; j++) {
    float z = (float(j) + 0.5) * stepSize;
    vec3 p = vec3(xy + z * vec2(0.027, -0.018), z);
    float mass = cumulusDensity(p, aspect, gap, flow);
    if (mass > 0.0) {
      float opacity = 1.0 - exp(-stepSize * 56.0 * min(2.0 * mass, 1.7));
      float next = cumulusDensity(p + 0.041 * sun, aspect, gap, flow);
      float far = cumulusDensity(p + 0.15 * sun, aspect, gap, flow);
      float sunlight = exp(-2.8 * max(next, 0.0) - 2.2 * max(far, 0.0));

      float crown = smoothstep(0.042, 0.25, mass - next) * sunlight * exp(-3.2 * mass);
      float depth = z / 1.12;
      vec3 surface = uCloudTint * (0.65 + 0.28 * depth + 0.22 * crown);
      surface += rimStrength * direct * (0.32 * depth * depth + (0.72 + 0.65 * depth) * crown);
      scatter += through * opacity * surface;
      litEdge += through * opacity * crown;
      through *= 1.0 - opacity;
      if (through < 0.012) break;
    }
  }
  scatter += 0.78 * rimStrength * litEdge * through * direct;
  return mix(behind, scatter + through * behind, envelope * uDensity);
}

float cloudEntrance(float distance, float progress, float irregularity, float softness, float dusk) {
  float edge = mix(-0.25, 1.25, progress) - distance + irregularity;
  return mix(1.0, smoothstep(-softness, softness, edge), dusk);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  uv.y = 1.0 - uv.y;
  vec2 screenUv = uv;
  float viewportAspect = uResolution.x / uResolution.y;
  const float aspect = 16.0 / 9.0;
  vec2 cover = vec2(
    min(1.0, viewportAspect / aspect),
    min(1.0, aspect / viewportAspect)
  );

  vec2 anchor = vec2(0.5, 0.0);
  uv = anchor + (uv - anchor) * cover;
  float dusk = smoothstep(0.0, 0.24, uReveal);
  vec2 farUv = uv;
  vec2 cloudUv = uv;
  vec2 frontUv = uv;
  float farEntrance = 1.0, midEntrance = 1.0, nearEntrance = 1.0;
  if (uReveal < 1.0) {
    // Chaque bord suit une trajectoire propre, avec des lobes et des filaments.
    float farProgress = smoothstep(0.23, 0.81, uReveal);
    float midProgress = smoothstep(0.30, 0.89, uReveal);
    float nearProgress = smoothstep(0.39, 0.97, uReveal);
    vec2 turbulence = screenUv * vec2(6.0, 5.0);
    float lobes = noise(turbulence + vec2(-1.6, 0.4) * uReveal) - 0.5;
    float wisps = noise(3.1 * turbulence + vec2(2.0, -3.0) * uReveal) - 0.5;
    float eddies = noise(turbulence.yx + vec2(9.0, 2.4 * uReveal)) - 0.5;

    farEntrance = cloudEntrance(screenUv.x, farProgress, 0.15 * lobes + 0.05 * wisps, 0.14, dusk);
    midEntrance = cloudEntrance(1.0 - screenUv.y, midProgress, 0.24 * eddies + 0.07 * wisps, 0.11, dusk);
    nearEntrance = cloudEntrance(1.0 - screenUv.x, nearProgress, 0.25 * lobes - 0.09 * wisps, 0.10, dusk);

    farUv += dusk * (1.0 - farProgress) * vec2(0.22, -0.04) * cover;
    cloudUv += dusk * (1.0 - midProgress) * vec2(0.08 * eddies, -0.23 + 0.10 * lobes) * cover;
    frontUv += dusk * (1.0 - nearProgress) * vec2(-0.26 + 0.08 * eddies, -0.11 + 0.10 * lobes) * cover;
  }
  vec3 lights = vec3(0), bounce = vec3(0), lowerLight = vec3(0);
  float weightedX = 0.0, total = 0.0, lowX = 0.0, lowTotal = 0.0;
  vec3 halo = vec3(0.0);
  float haloStart = clamp(uCloudPlacement.y + 0.04, 0.14, 0.34);
  float haloRange = (1.25 - haloStart) * uCloudPlacement.z;
  float haloDepth = (uv.y - haloStart) / max(haloRange, 0.001);
  float lowerGain = smoothstep(0.0, 0.20, haloDepth) * (1.0 - smoothstep(0.80, 1.0, haloDepth))
                    * sqrt(uCloudPlacement.w);
  for (int i = 0; i < MAX_AURORAS; i++) {
    if (i >= uCount) break;
    vec3 incident;
    vec3 ribbon = aurora(uv, aspect, uPlacement[i], uEmission[i], uAccent[i], uShape[i], uMotion[i], incident);
    float emission = 1.0;
    float reflection = 1.0;
    if (uReveal < 1.0) {
      // La lumière renaît au cœur de chaque ruban et gagne ses extrémités.
      float across = (uv.x - uPlacement[i].x) / max(uPlacement[i].z, 0.04);
      float delay = 0.23 * clamp(abs(across - 0.16 * (uv.y - uPlacement[i].y)), 0.0, 1.0);
      float dawn = smoothstep(0.30 + delay, 0.70 + delay, uReveal);
      float crest = 4.0 * dawn * (1.0 - dawn);
      emission = mix(1.0, dawn * (1.0 + 0.35 * crest), dusk);
      reflection = mix(1.0, smoothstep(0.37 + delay, 0.76 + delay, uReveal), dusk);
    }
    lights += ribbon * emission;
    incident *= reflection;
    bounce += incident;
    float below = uv.y - uPlacement[i].y;
    float width = max(0.13, uPlacement[i].z * 0.84) + 0.24 * max(0.0, below);
    float dx = (uv.x - uPlacement[i].x) / width;
    float t = uMotion[i].x;
    float bend = 0.19 * uShape[i].z * sin(4.1 * below - 0.36 * t);
    float spill = gaussian(1.48 * dx + bend) / (1.0 + 1.05 * abs(below));
    float folds = noise(vec2(8.7 * dx + 2.6 * below + bend, 0.17 * t));
    vec3 hue = mix(uEmission[i].rgb, uAccent[i].rgb, 0.05 + 0.10 * folds);
    vec3 spillColor = spill * uEmission[i].w * hue * reflection;
    float air = smoothstep(-0.02, 0.18, below) * (0.63 + 0.45 * folds);
    halo += uMotion[i].z * lowerGain * spillColor * air;
    lowerLight += spillColor;
    float lowWeight = dot(spillColor, vec3(0.30, 0.59, 0.11));
    lowTotal += lowWeight;
    lowX += lowWeight * clamp(-dx, -1.0, 1.0);
    float weight = dot(incident, vec3(0.30, 0.59, 0.11));
    weightedX += weight * clamp((uPlacement[i].x - uv.x) * aspect * 4.0, -1.0, 1.0);
    total += weight;
  }
  vec3 sky = vec3(0.014, 0.011, 0.017) + lights + 0.98 * halo;
  float sourceX = weightedX / max(total, 0.0001);
  // Nappe lointaine échantillonnée une seule fois par pixel derrière les volumes.
  float deck = smoothstep(0.06, 0.24, (farUv.y - uCloudPlacement.y) / uScale);
  if (deck * uFill * uDensity > 0.0) {
    vec2 pos = (farUv - uCloudPlacement.xy) * vec2(aspect, 1.8) / uScale;
    vec3 q = vec3(pos * 0.65 + uWind.xy * 0.045, 0.38 + 0.018 * sin(uWind.z));
    float folds = 0.70 * billow(q) + 0.30 * billow(q * 3.47 + 0.26);
    float thickness = smoothstep(0.16, 0.67, folds);
    float cover = mix(0.36 + 0.64 * thickness, 1.0, uFill * uFill);
    vec3 reflected = lowerLight * uBankLight.z * sqrt(uCloudPlacement.w);
    vec3 veil = uCloudTint * 0.9 + reflected * (0.05 + 0.38 * (1.0 - thickness));
    sky = mix(sky, veil, deck * uFill * cover * uDensity * farEntrance);
  }
  vec3 color = mix(sky, cloudColor(cloudUv, aspect, sky, bounce, lowerLight, sourceX), midEntrance);
  vec3 foreground = foregroundClouds(frontUv, aspect, color, lowerLight, lowX / max(lowTotal, 0.0001));
  color = mix(color, foreground, nearEntrance);
  if (uRain.x > 0.0) {
    vec2 p = gl_FragCoord.xy / uResolution.y;
    p.x -= p.y * 0.14;
    // Une traînée par bande, espacée selon l'intensité et légèrement décalée.
    float density = max(190.0 * uRain.x, 6.0 / viewportAspect);
    float lane = floor(p.x * density);
    float seed = hash(vec2(lane, 3.0));
    float offset = 0.5 + 0.4 * (hash(vec2(lane, 7.0)) - 0.5);
    float distance = abs(fract(p.x * density) - offset) / density;
    float drop = fract(p.y * 4.0 + uRain.y * (2.5 + seed * 2.0) + seed * 71.0);
    float streak = 1.0 - smoothstep(0.0, 0.07, drop);
    streak *= 1.0 - smoothstep(0.0, 0.24 / 190.0, distance);
    float strength = min(1.0, 190.0 * uRain.x / density);
    color += vec3(0.18, 0.23, 0.28) * streak * strength * nearEntrance;
  }
  gl_FragColor = vec4(1.0 - exp(-color) + (hash(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
`;


export function AuroraBackground({ active, transitionMs, sky, skyRef }: { active: boolean; transitionMs: number; sky: string | null; skyRef: RefObject<Scene | null> }) {
    const [editor, setEditor] = useState<SkyEditor | null>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const setPlaybackActive = useRef<((active: boolean, transitionMs: number) => void) | null>(null);

    useEffect(() => {
        const element = canvasRef.current;
        if (!element) return;

        const context = element.getContext('webgl', { alpha: false, antialias: false, depth: false });
        if (!context) return;

        const canvas = element;
        const gl = context;

        const limit = Math.min(8, Math.floor((gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) - 12) / 5));
        if (limit < 1) return;

        const program = gl.createProgram();
        const buffer = gl.createBuffer();
        if (!program || !buffer) {
            gl.deleteProgram(program);
            gl.deleteBuffer(buffer);
            return;
        }

        try {
            const sources = [
                [gl.VERTEX_SHADER, vertexShader],
                [gl.FRAGMENT_SHADER, fragmentShader.replace('#define MAX_AURORAS 8', `#define MAX_AURORAS ${limit}`)]
            ] as const;

            for (const [type, source] of sources) {
                const shader = compileShader(gl, type, source);
                gl.attachShader(program, shader);
                gl.deleteShader(shader);
            }

            gl.linkProgram(program);
            if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
                throw new Error(gl.getProgramInfoLog(program) ?? 'Liaison du shader impossible.');
            }
        } catch (error) {
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
            console.error(error);
            return;
        }

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

        const position = gl.getAttribLocation(program, 'position');
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

        // A — Colle ici les lignes 469 à 518 et 522 à 531 de ton aurore.html.
        // Atlas périodique de bruit cellulaire 3D. Une bordure par tranche
        // permet le filtrage bilinéaire aux raccords, y compris sous WebGL 1.
        function makeCloudNoise() {
            const size = 64, tile = size + 2, atlas = tile * 8, cells = 6
            const data = new Uint8Array(atlas * atlas * 4)
            const centers = new Float32Array(cells ** 3 * 3)
            let seed = 53917
            for (let i = 0; i < centers.length; i++) {
                seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
                centers[i] = 0.08 + 0.84 * seed / 4294967296
            }
            // Préparer les voisins une fois par cellule plutôt qu'une fois par voxel.
            const neighbours = []
            for (let z = 0; z < cells; z++) for (let y = 0; y < cells; y++) for (let x = 0; x < cells; x++) {
                const points = []
                for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
                    const id = (((z + dz + cells) % cells * cells + (y + dy + cells) % cells) * cells + (x + dx + cells) % cells) * 3
                    points.push(x + dx + centers[id], y + dy + centers[id + 1], z + dz + centers[id + 2])
                }
                neighbours.push(points)
            }
            for (let z = 0; z < size; z++) {
                const pz = z * cells / size
                for (let y = 0; y < tile; y++) {
                    const py = ((y + size - 1) % size) * cells / size
                    for (let x = 0; x < tile; x++) {
                        const px = ((x + size - 1) % size) * cells / size
                        const points = neighbours[(Math.floor(pz) * cells + Math.floor(py)) * cells + Math.floor(px)]
                        let nearest = 3
                        for (let i = 0; i < points.length; i += 3) {
                            const dx = px - points[i], dy = py - points[i + 1], dz = pz - points[i + 2]
                            nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
                        }
                        const texel = ((Math.floor(z / 8) * tile + y) * atlas + (z % 8) * tile + x) * 4
                        data[texel] = Math.round(255 * Math.max(0, 1 - Math.sqrt(nearest) * 0.92))
                        data[texel + 3] = 255
                    }
                }
            }
            return data
        }
        const cloudNoise = gl.createTexture()
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, cloudNoise)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 528, 528, 0, gl.RGBA, gl.UNSIGNED_BYTE, makeCloudNoise())
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        gl.uniform1i(gl.getUniformLocation(program, 'uCloudNoise'), 0)
        let scene = initialScene(limit);
        try {
            const saved = sky || localStorage.getItem(storageKey);
            if (saved) scene = readScene(saved, limit);
        } catch { /* Utiliser la scène initiale si la sauvegarde est indisponible. */ }

        skyRef.current = scene;
        let rainTime = 0;
        let paused = false;
        let previous: number | null = null;
        let frame = 0;
        let playbackActive = false;
        let revealStart = 0;
        let revealDuration = 0;

        // B — Colle ici les lignes 605 à 651 et 672 à 687 de ton aurore.html.
        const packed = ['Placement', 'Emission', 'Accent', 'Shape', 'Motion']
        const buffers = Object.fromEntries(packed.map(key => [key, new Float32Array(limit * 4)]))
        const names = ['Resolution', 'Reveal', 'Rain', 'Count', 'CloudPlacement', 'Wind', 'RearBank', 'Fill', 'Density', 'Cover', 'Scale', 'CloudDetail', 'BankLight', 'CloudTint', 'Gaps']
        const uniforms = Object.fromEntries([...names, ...packed].map(name =>
            [name, gl.getUniformLocation(program, 'u' + name + (packed.includes(name) ? '[0]' : ''))]))
        const radians = Math.PI / 180
        function rgb(hex: string) {
            const n = parseInt(hex.slice(1), 16)
            return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
        }
        function uploadSettings() {
            scene.layers.forEach((layer, i) => {
                const index = i * 4
                buffers.Placement.set([layer.x / 100, layer.y / 100, layer.width / 100, layer.height / 100], index)
                buffers.Emission.set([...rgb(layer.color), layer.intensity / 100], index)
                buffers.Accent.set([...rgb(layer.accent), 0], index)
                buffers.Shape.set([layer.angle * radians, layer.curve / 100, layer.wave / 100, layer.fibres / 100], index)
                buffers.Motion.set([layer.phase, layer.pulse / 100, layer.diffusion / 100, 0], index)
            })
            for (const key of packed) gl.uniform4fv(uniforms[key], buffers[key])
            const c = scene.cloud
            gl.uniform1i(uniforms.Count, scene.layers.length)
            gl.uniform4f(uniforms.CloudPlacement, c.x / 100, c.y / 100, c.lowerReach / 100, c.lowerGlow / 100)
            gl.uniform1f(uniforms.RearBank, c.rearBank / 100)
            gl.uniform1f(uniforms.Fill, c.fill / 100)
            gl.uniform1f(uniforms.Density, c.density / 100)
            gl.uniform1f(uniforms.Cover, c.cover / 100)
            gl.uniform1f(uniforms.Scale, c.scale / 100)
            gl.uniform1f(uniforms.CloudDetail, c.detail / 100)
            gl.uniform4f(uniforms.BankLight, c.relief / 100, c.leak / 100, c.reflection / 100, c.opening / 100)
            gl.uniform3fv(uniforms.CloudTint, rgb(c.tint))
            gl.uniform4f(uniforms.Gaps, c.gapAmount / 100, c.gapSize / 100, c.gapLight / 100, c.centralBanks)
        }
        function draw() {
            if (!playbackActive || document.hidden) return;

            const ratio = Math.min(window.devicePixelRatio || 1, 1, 1280 / Math.max(canvas.clientWidth, canvas.clientHeight))
            const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
            const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width
                canvas.height = height
            }
            const progress = revealDuration ? Math.min(1, (performance.now() - revealStart) / revealDuration) : 1;
            gl.uniform1f(uniforms.Reveal, progress);
            gl.uniform2f(uniforms.Rain, scene.rain / 100, rainTime);
            gl.viewport(0, 0, width, height)
            gl.uniform2f(uniforms.Resolution, width, height)
            gl.uniform3f(uniforms.Wind, scene.wind[0], scene.wind[1], scene.gapPhase)
            gl.uniform4fv(uniforms.Motion, buffers.Motion)
            gl.drawArrays(gl.TRIANGLES, 0, 3)
        }
        function animate(now: number) {
            const dt = paused || previous === null ? 0 : Math.min((now - previous) / 1000, 0.1)
            if (scene.rain) rainTime += dt;
            previous = now
            scene.layers.forEach((layer, i) => {
                layer.phase += dt * layer.speed * 0.0048
                buffers.Motion[i * 4] = layer.phase
            })
            scene.gapPhase = (scene.gapPhase + dt * scene.cloud.gapSpeed * 0.0035) % (2 * Math.PI)
            const distance = dt * scene.cloud.speed * 0.00072
            const heading = scene.cloud.direction * radians
            scene.wind[0] -= distance * Math.cos(heading)
            scene.wind[1] -= distance * Math.sin(heading)
            draw()
            if (!paused || now < revealStart + revealDuration) frame = requestAnimationFrame(animate);
        }

        const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
        const resize = new ResizeObserver(draw);

        function updatePlayback() {
            cancelAnimationFrame(frame);
            previous = null;
            if (!playbackActive || document.hidden) return;
            draw();
            if ((!paused || revealDuration > 0) && !motion.matches) frame = requestAnimationFrame(animate);
        }

        uploadSettings();
        setEditor({
            scene,
            limit,
            canvas,
            commit() {
                uploadSettings();
                draw();
                try { localStorage.setItem(storageKey, JSON.stringify(scene)); } catch { /* Stockage facultatif. */ }
            },
            pause(value) {
                paused = value;
                updatePlayback();
            }
        });
        setPlaybackActive.current = (active, duration) => {
            revealStart = performance.now();
            revealDuration = duration;
            playbackActive = active;
            updatePlayback();
        };
        resize.observe(canvas);
        motion.addEventListener('change', updatePlayback);
        document.addEventListener('visibilitychange', updatePlayback);

        return () => {
            skyRef.current = null;
            setPlaybackActive.current = null;
            cancelAnimationFrame(frame);
            resize.disconnect();
            motion.removeEventListener('change', updatePlayback);
            document.removeEventListener('visibilitychange', updatePlayback);
            gl.deleteTexture(cloudNoise);
            gl.deleteBuffer(buffer);
            gl.deleteProgram(program);
        };
    }, [sky, skyRef]);

    useEffect(() => {
        setPlaybackActive.current?.(active, transitionMs);
    }, [active, transitionMs]);

    return <>
        <canvas ref={canvasRef} className="aurora-background" data-transition={transitionMs > 0 || undefined} aria-hidden="true" />
        {editor && <AuroraEditor editor={editor} visible={active && transitionMs === 0} />}
    </>;
}
