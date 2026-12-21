float cloudField(vec3 p, float summit, float separation, float cutoff) {
  float crossSection = (p.z - 1.95) / 1.72;
  float scaffold = (p.y - summit) * 0.83 - 0.94 * crossSection * crossSection;
  // Le bruit est borné à [0, 1]. Sous ce seuil, même son maximum est invisible.
  if (scaffold + 0.130 + 0.030 * uCloudDetail < cutoff) return cutoff;
  vec3 q = vec3(p.x * 0.058, 0.61 + 0.045 * p.z, p.z * 0.12) + vec3(0.28, 0.0, 0.37);
  float bulk = billow(q);
  float valley = 1.0 - smoothstep(0.20 + 0.22 * uGaps.y, 0.44 + 0.42 * uGaps.y, bulk);
  float base = scaffold + 0.17 * (bulk - 0.50) - separation * (0.23 + 0.26 * valley);
  if (base + 0.045 + 0.030 * uCloudDetail < cutoff) return cutoff;
  float lobes = billow(q.zxy * 2.65 + vec3(0.19, 0.72, 0.46));
  if (base + 0.09 * (lobes - 0.51) + 0.030 * uCloudDetail < cutoff) return cutoff;
  float curls = uCloudDetail > 0.0 ? billow(q.yzx * 7.31 + vec3(0.63, 0.37, 0.28)) : 0.54;
  return scaffold + 0.17 * (bulk - 0.50) + 0.09 * (lobes - 0.51)
         + uCloudDetail * 0.065 * (curls - 0.54)
         - separation * (0.23 + 0.26 * valley);
}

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
  vec2 base = screen * vec2(aspect, 1.0) / span;
  float altitude = (screen.y - crest) / span;
  background += incident * vec3(0.52, 0.19, 0.22) * gaussian((altitude + 0.10) * 2.7)
                * uBankLight.z * uDensity;
  vec3 body = uCloudTint;
  if (altitude < -(0.130 + 0.030 * uCloudDetail) / 0.83 - 0.001) return background;
  float baseFade = smoothstep(0.16, 0.31, screen.y + 0.06 * (noise(vec2(screen.x * 5.2, 8.3)) - 0.5));
  if (baseFade >= 1.0) return background;
  vec2 drift = uWind.xy * 0.48;
  base.x += drift.x;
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
  float stepSize = 3.90 / uQuality.x;
  float cachedShadow = 0.0;
  int shadowStep = -2;
  for (int j = 0; j < 24; j++) {
    if (float(j) >= uQuality.x) break;
    float z = (float(j) + 0.5) * stepSize;
    vec3 sampleAt = vec3(base + vec2(0.065 * z, -0.045 * z), z);
    sampleAt.x += 0.17 * sin(depthDrift + 0.63 * z);
    float field = cloudField(sampleAt, summit, gap, 0.0);
    if (field > 0.0) {
      float density = min(field * 12.0, 3.2);
      float absorb = 1.0 - exp(-density * stepSize * 6.4);
      float ahead = cloudField(sampleAt + lightDir * 0.31, summit, gap, -0.34);
      float crown = smoothstep(0.06, 0.34, field - ahead);
      if (crown > 0.0) {
        if (uQuality.y < 0.5 || j > shadowStep + 1) {
          cachedShadow = max(cloudField(sampleAt + lightDir * 0.83, summit, gap, 0.0), 0.0);
          shadowStep = j;
        }
        float shadow = exp(-2.2 * max(ahead, 0.0) - 1.7 * cachedShadow);
        crown *= shadow * exp(-3.7 * field);
      }
      vec3 radiance = body * (0.73 + 0.22 * crown) + edgeLight * crown * 0.13 * uBankLight.x;
      litFraction += transmittance * absorb * crown;
      scattered += transmittance * absorb * radiance;
      transmittance *= 1.0 - absorb;
      if (transmittance < 0.012) break;
    }
  }
  float facets = billow(vec3(driftX * 5.2, altitude * 0.64 + 0.4, 0.36));
  scattered += skyLight * uBankLight.z * uBankLight.x * (0.025 + 0.065 * facets)
               * gaussian((altitude - 0.12) * 3.8) * (1.0 - transmittance);
  scattered += 0.33 * edgeLight * transmittance * litFraction * uBankLight.x;
  scattered += 0.18 * incident * uBankLight.y * transmittance * (1.0 - transmittance);
  return mix(background, scattered + transmittance * background, uDensity * (1.0 - baseFade));
}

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

bool bankInReach(vec3 layout, vec2 center, vec2 radius) {
  // Inclure le déplacement horizontal maximal du bruit de crête.
  return abs(layout.x - center.x) <= radius.x * 1.6 + 0.027
      && abs(layout.z - center.y) <= radius.y * 1.6 + 0.001;
}

float cumulusDensity(vec3 p, float aspect, float gap, vec3 flow, float cutoff) {
  vec3 layout = vec3(p.x / aspect, p.y, p.z);
  float back = max(ellipsoid(layout, vec3(-0.49, 0.27, 0.74), vec3(0.38, 0.34, 0.30)),
                   ellipsoid(layout, vec3(0.53, 0.33, 0.77), vec3(0.27, 0.40, 0.29)));
  float middle = ellipsoid(layout, vec3(-0.17, 0.64, 0.60), vec3(0.30, 0.30, 0.26));
  float left = ellipsoid(layout, vec3(-0.43, 0.80, 0.26), vec3(0.38, 0.33, 0.24));
  float right = ellipsoid(layout, vec3(0.48, 0.83, 0.28), vec3(0.29, 0.34, 0.28));
  float form = roundedUnion(roundedUnion(back, middle), roundedUnion(left, right));
  // En dehors des bancs actifs, bank() vaut -2 et ne peut créer de matière.
  bool bank1 = uGaps.w >= 1.0 && bankInReach(layout, vec2(0.06, 0.94), vec2(0.31, 0.17));
  bool bank2 = uGaps.w >= 2.0 && bankInReach(layout, vec2(0.17, 0.72), vec2(0.26, 0.19));
  bool bank3 = uGaps.w >= 3.0 && bankInReach(layout, vec2(-0.02, 0.44), vec2(0.28, 0.19));
  bool bank4 = uGaps.w >= 4.0 && bankInReach(layout, vec2(0.20, 0.17), vec2(0.39, 0.15));
  if (form < 1.0 && (bank1 || bank2 || bank3 || bank4)) {
    vec3 crestNoise = vec3(p.x * 0.91, p.z * 0.77, p.y * 0.43) + flow;
    float fineCrest = uCloudDetail > 0.0 ? 0.054 * uCloudDetail * (billow(crestNoise.zxy * 3.4) - 0.5) : 0.0;
    layout.y += 0.16 * (billow(crestNoise) - 0.5) + fineCrest;
    layout.x += 0.026 * sin(flow.x * (2.0 + p.z) + 4.0 * p.z);
    if (bank1) form = max(form, bank(layout, vec3(0.06, 0.24, 0.94), vec3(0.31, 0.075, 0.17), -0.75, 0.6));
    if (bank2) form = max(form, bank(layout, vec3(0.17, 0.413, 0.72), vec3(0.26, 0.097, 0.19), -0.9, 2.8));
    if (bank3) form = max(form, bank(layout, vec3(-0.02, 0.57, 0.44), vec3(0.28, 0.102, 0.19), 0.85, 1.1));
    if (bank4) form = max(form, bank(layout, vec3(0.20, 0.81, 0.17), vec3(0.39, 0.12, 0.15), -0.8, 3.3));
  }
  // Pour l'ombre proche, conserver aussi les valeurs négatives jusqu'à
  // saturation du smoothstep. Pour les autres rayons, seule la partie positive compte.
  float skinMax = 0.075 * uCloudDetail;
  if (form + 0.679 + skinMax < cutoff) return cutoff;
  vec3 q = p * vec3(0.53, 0.69, 0.73) + flow;
  float lobes = billow(q);
  if (form + (lobes - 0.50) + 0.179 + skinMax < cutoff) return cutoff;
  float curls = billow(q.zxy * 2.93 + 0.27);
  float skin = uCloudDetail > 0.0 ? billow(q.yzx * 7.61 + 0.41) : 0.50;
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
  float stepSize = 1.12 / uQuality.x;
  float cachedShadow = 0.0;
  int shadowStep = -2;
  for (int j = 0; j < 24; j++) {
    if (float(j) >= uQuality.x) break;
    float z = (float(j) + 0.5) * stepSize;
    vec3 p = vec3(xy + z * vec2(0.027, -0.018), z);
    float mass = cumulusDensity(p, aspect, gap, flow, 0.0);
    if (mass > 0.0) {
      float opacity = 1.0 - exp(-stepSize * 56.0 * min(2.0 * mass, 1.7));
      float next = cumulusDensity(p + 0.041 * sun, aspect, gap, flow, -0.25);
      float crown = smoothstep(0.042, 0.25, mass - next);
      if (crown > 0.0) {
        if (uQuality.y < 0.5 || j > shadowStep + 1) {
          cachedShadow = max(cumulusDensity(p + 0.15 * sun, aspect, gap, flow, 0.0), 0.0);
          shadowStep = j;
        }
        float sunlight = exp(-2.8 * max(next, 0.0) - 2.2 * cachedShadow);
        crown *= sunlight * exp(-3.2 * mass);
      }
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

