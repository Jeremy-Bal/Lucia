vec3 cloudColor(vec2 uv, float aspect, vec3 background, vec3 incident, vec3 skyLight, float sourceX) {
  if (uDensity <= 0.0) return background;
  vec2 screen = uv - uCloudPlacement.xy;
  float span = 0.13 * uScale;
  float x = 0.5 + (screen.x - 0.015) / (uScale * mix(0.75, 1.30, uBankLight.w));
  float ridge = 0.022 + 0.066 * smoothstep(0.06, 0.19, x)
              + 0.135 * smoothstep(0.17, 0.36, x)
              + 0.017 * smoothstep(0.44, 0.51, x)
              - 0.090 * smoothstep(0.53, 0.67, x)
              - 0.026 * smoothstep(0.67, 0.74, x)
              - 0.104 * smoothstep(0.75, 0.86, x)
              - 0.041 * smoothstep(0.89, 0.99, x);
  float driftX = x + 0.018 * uWind.x;
  float fineScallops = 0.0;
  float fineLobes = 0.0;
  if (uCloudDetail > 0.0) {
    fineScallops = 0.009 * uCloudDetail * noise(vec2(103.0 * driftX, 7.4));
    float fineX = driftX * 78.0;
    fineLobes = uCloudDetail * 0.006 * noise(vec2(fineX * 3.1, 0.4));
  }
  float scallops = 0.018 * noise(vec2(32.0 * driftX, 2.8)) + fineScallops;
  float lobes = billow(vec3(driftX * 3.2, 0.41, 0.65));
  scallops += 0.025 * (lobes - 0.5) + fineLobes;
  float crest = (ridge - scallops - 0.15) * uScale - (uCover - 0.55) * 0.22;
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
  float altitude = (screen.y - crest) / span;
  background += incident * vec3(0.52, 0.19, 0.22) * gaussian((altitude + 0.10) * 2.7)
                * uBankLight.z * uDensity;
  if (altitude < -0.65) return background;

  float baseFade = smoothstep(0.16, 0.31, screen.y + 0.06 * (noise(vec2(screen.x * 5.2, 8.3)) - 0.5));
  if (baseFade >= 1.0) return background;
  vec2 p = screen * vec2(aspect, 1.0) / span;
  vec2 drift = uWind.xy * 0.48;
  p.x += drift.x;
  vec3 q = vec3(p.x * 0.058 + 0.28, 0.61 + p.y * 0.085, 0.60 + sin(drift.y) * 0.035);
  float bulk = billow(q);
  float rolls = billow(q.zxy * 2.65 + vec3(0.19, 0.72, 0.46));
  float detail = uCloudDetail > 0.0 ? uCloudDetail * (billow(q.yzx * 7.31 + vec3(0.63, 0.37, 0.28)) - 0.5) : 0.0;
  float cycle = sin(uWind.z + p.x * 0.70 + 1.5 * noise(vec2(p.x * 0.68, 3.1)));
  float opening = smoothstep(0.88 - 0.75 * uGaps.x, 1.18 - 0.69 * uGaps.x, 0.5 + 0.5 * cycle);
  float gap = opening * uGaps.z * smoothstep(0.0, 0.20, uGaps.x) * smoothstep(0.0, 0.24, uGaps.y);
  gap *= 1.28 * (1.0 - smoothstep(0.14, 0.25, screen.y));
  float valley = 1.0 - smoothstep(0.20 + 0.22 * uGaps.y, 0.44 + 0.42 * uGaps.y, bulk);
  float height = altitude + 0.38 * (bulk - 0.50) + 0.19 * (rolls - 0.51)
                 + 0.11 * detail - gap * (0.25 + 0.28 * valley);
  float opacity = smoothstep(-0.035, 0.23, height);

  float farHeight = altitude - 0.19 + 0.55 * (rolls - 0.45) + 0.10 * detail - 0.30 * gap;
  float farOpacity = smoothstep(-0.07, 0.38, farHeight) * 0.55;
  float farRim = exp(-8.0 * abs(farHeight - 0.035));
  vec3 edgeLight = incident * uBankLight.z * uBankLight.x;
  vec3 farBody = uCloudTint * 0.86 + skyLight * uBankLight.z * farRim * 0.075 * uBankLight.x;
  vec3 bankColor = mix(background, farBody, farOpacity);
  if (opacity <= 0.0) return mix(background, bankColor, uDensity * (1.0 - baseFade));

  float towardLight = billow(q + vec3((0.42 + 0.65 * sourceX) * 0.055, -0.075, 0.0));
  float relief = smoothstep(-0.16, 0.22, bulk - towardLight);
  float rim = gaussian((height - 0.09) * 6.0) * (0.20 + 0.80 * relief);
  float facets = smoothstep(0.18, 0.78, rolls + 0.09 * detail);
  float innerLight = (0.10 + 0.32 * facets) * exp(-2.2 * max(height, 0.0));
  vec3 body = uCloudTint * (0.73 + 0.22 * rim + 0.08 * facets);
  body += edgeLight * (0.18 * rim + 0.065 * innerLight);
  body += skyLight * uBankLight.z * uBankLight.x * (0.025 + 0.065 * facets)
          * gaussian((altitude - 0.12) * 3.8);
  bankColor = mix(bankColor, body, opacity);
  bankColor += 0.18 * incident * uBankLight.y * opacity * (1.0 - opacity);
  return mix(background, bankColor, uDensity * (1.0 - baseFade));
}

float cloudEllipse(vec2 p, vec2 center, vec2 radius) {
  vec2 local = (p - center) / radius;
  return 1.0 - dot(local, local);
}

float cloudUnion(float a, float b) {
  float overlap = max(0.27 - abs(a - b), 0.0);
  return max(a, b) + overlap * overlap / 1.08;
}

float cloudBank(vec2 p, vec2 center, vec2 radius, float tilt, float seed) {
  vec2 k = (p - center) / radius;
  if (abs(k.x) > 1.6) return -2.0;
  k.y -= tilt * k.x + 0.60 * sin(3.2 * k.x + seed) + 0.28 * sin(8.7 * k.x - seed);
  k.y /= 0.94 + 0.24 * cos(5.3 * k.x + seed);
  return 1.0 - dot(k, k);
}

vec3 shadeCloudLayer(vec3 behind, vec2 p, float form, float depth, vec3 flow, float gap, vec3 direct, float sourceX, float glow) {
  if (form < -0.90) return behind;

  vec3 q = vec3(p * vec2(0.95, 0.74), depth * 0.62) + flow;
  float bulk = billow(q);
  float saddle = 1.0 - smoothstep(0.27, 0.56 + 0.20 * uGaps.y, bulk);
  float mass = form + 0.82 * (bulk - 0.50) - gap * saddle;
  if (mass + 0.18 + 0.075 * uCloudDetail < -0.09) return behind;

  float curls = billow(q.zxy * 2.93 + 0.27);
  float skin = uCloudDetail > 0.0 ? billow(q.yzx * 7.61 + 0.41) - 0.50 : 0.0;
  mass += 0.35 * (curls - 0.49) + 0.15 * uCloudDetail * skin;
  float opacity = smoothstep(-0.09, 0.23, mass);
  if (opacity <= 0.0) return behind;

  float litNoise = billow(q + vec3((0.40 + 0.52 * sourceX) * 0.065, -0.08, 0.0));
  float facing = smoothstep(-0.12, 0.24, bulk - litNoise);
  float rim = gaussian((mass - 0.06) * 4.8) * (0.24 + 0.76 * facing);
  float folds = smoothstep(0.20, 0.80, curls + 0.10 * skin);
  float relief = (0.14 + 0.34 * folds) * facing * exp(-2.5 * max(mass, 0.0));
  vec3 color = uCloudTint * (0.65 + 0.28 * depth + 0.18 * rim + 0.07 * folds);
  color += sqrt(glow) * 0.72 * direct
           * (0.22 * depth * depth + (0.48 + 0.52 * depth) * rim + 0.22 * relief);
  color += 0.10 * direct * uBankLight.y * opacity * (1.0 - opacity);
  return mix(behind, color, opacity);
}

vec3 foregroundClouds(vec2 uv, float aspect, vec3 behind, vec3 incident, float sourceX) {
  float start = clamp(uCloudPlacement.y + 0.09, 0.16, 0.36);
  float reach = uCloudPlacement.z, glow = uCloudPlacement.w;
  if (uv.y <= start || reach <= 0.0 || uDensity <= 0.0) return behind;
  float progress = (uv.y - start) / ((1.24 - start) * reach);
  if (progress >= 1.0) return behind;
  float envelope = smoothstep(start, start + 0.17, uv.y) * (1.0 - smoothstep(0.81, 1.0, progress));

  vec2 p = (uv - uCloudPlacement.xy) / uScale;
  p.y += 0.24 * (uCover - 0.55);
  p.x *= mix(1.30, 0.72, uBankLight.w);
  vec2 xy = p * vec2(aspect, 1.0);
  vec3 flow = vec3(0.52, 0.17, 0.62) + vec3(uWind.xy * 0.055, 0.032 * sin(uWind.z));
  float cycle = 0.5 + 0.5 * sin(uWind.z + 4.3 * xy.x + 3.5 * xy.y);
  float gapControls = uGaps.z * smoothstep(0.0, 0.16, uGaps.x) * uGaps.y;
  float gap = 1.09 * gapControls * smoothstep(0.88 - 0.77 * uGaps.x, 1.16 - 0.67 * uGaps.x, cycle);
  vec3 direct = incident * uBankLight.z * uBankLight.x;

  vec2 farP = p + vec2(0.015, -0.012);
  float farForm = cloudUnion(cloudEllipse(farP, vec2(-0.49, 0.27), vec2(0.38, 0.34)),
                            cloudEllipse(farP, vec2(0.53, 0.33), vec2(0.27, 0.40)));
  if (uGaps.w >= 1.0) farForm = cloudUnion(farForm, cloudBank(farP, vec2(0.06, 0.24), vec2(0.31, 0.075), -0.75, 0.6));
  if (uGaps.w >= 2.0) farForm = cloudUnion(farForm, cloudBank(farP, vec2(0.17, 0.413), vec2(0.26, 0.097), -0.9, 2.8));
  vec3 color = shadeCloudLayer(behind, farP, farForm, 0.76, flow * vec3(0.64, 0.64, 1.0), gap, direct, sourceX, glow);

  vec2 midP = p + vec2(0.009, -0.008);
  float midForm = cloudEllipse(midP, vec2(-0.17, 0.64), vec2(0.30, 0.30));
  if (uGaps.w >= 3.0) midForm = cloudUnion(midForm, cloudBank(midP, vec2(-0.02, 0.57), vec2(0.28, 0.102), 0.85, 1.1));
  color = shadeCloudLayer(color, midP, midForm, 0.55, flow, gap, direct, sourceX, glow);

  float nearForm = cloudUnion(cloudEllipse(p, vec2(-0.43, 0.80), vec2(0.38, 0.33)),
                             cloudEllipse(p, vec2(0.48, 0.83), vec2(0.29, 0.34)));
  if (uGaps.w >= 4.0) nearForm = cloudUnion(nearForm, cloudBank(p, vec2(0.20, 0.81), vec2(0.39, 0.12), -0.8, 3.3));
  color = shadeCloudLayer(color, p, nearForm, 0.25, flow * vec3(1.28, 1.28, 1.0), gap, direct, sourceX, glow);
  return mix(behind, color, envelope * uDensity);
}
