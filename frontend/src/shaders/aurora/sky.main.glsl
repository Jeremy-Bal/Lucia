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
  float deck = smoothstep(0.06, 0.24, (farUv.y - uCloudPlacement.y) / uScale);
  if (farEntrance > 0.0 && deck * uFill * uDensity > 0.0) {
    vec2 pos = (farUv - uCloudPlacement.xy) * vec2(aspect, 1.8) / uScale;
    vec3 q = vec3(pos * 0.65 + uWind.xy * 0.045, 0.38 + 0.018 * sin(uWind.z));
    float folds = 0.70 * billow(q) + 0.30 * billow(q * 3.47 + 0.26);
    float thickness = smoothstep(0.16, 0.67, folds);
    float cover = mix(0.36 + 0.64 * thickness, 1.0, uFill * uFill);
    vec3 reflected = lowerLight * uBankLight.z * sqrt(uCloudPlacement.w);
    vec3 veil = uCloudTint * 0.9 + reflected * (0.05 + 0.38 * (1.0 - thickness));
    sky = mix(sky, veil, deck * uFill * cover * uDensity * farEntrance);
  }
  vec3 color = sky;
  if (midEntrance > 0.0) {
    color = mix(sky, cloudColor(cloudUv, aspect, sky, bounce, lowerLight, sourceX), midEntrance);
  }
  if (nearEntrance > 0.0) {
    vec3 foreground = foregroundClouds(frontUv, aspect, color, lowerLight, lowX / max(lowTotal, 0.0001));
    color = mix(color, foreground, nearEntrance);
  }
  if (uRain.x > 0.0) {
    vec2 p = gl_FragCoord.xy / uResolution.y;
    p.x -= p.y * 0.14;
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
