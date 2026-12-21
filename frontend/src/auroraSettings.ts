export type Groups = Array<[string, Array<[string, string, number?, number?, string?]>]>;
export type Scene = ReturnType<typeof initialScene>;

export const skyQualityKey = 'lucia.ciel.qualite'
export const cloudRendererKey = 'lucia.ciel.nuages'
export type CloudRenderer = 'layered' | 'volumetric'
export const cloudSceneKeys: Record<CloudRenderer, string> = {
  layered: 'lucia.ciel.layered.v1',
  volumetric: 'lucia.ciel.volumetric.v1'
}
export const skyQualityProfiles = {
  economy: { fps: 24, scale: 0.5, steps: 18, reuseShadow: true },
  balanced: { fps: 30, scale: 2 / 3, steps: 24, reuseShadow: false },
  ultra: { fps: 60, scale: 1, steps: 24, reuseShadow: false }
} as const
export type SkyQuality = keyof typeof skyQualityProfiles
export const defaultAurora = {
  x: 57, y: 20, width: 29, height: 31, angle: 0, curve: 65, intensity: 95,
  color: '#e22343', accent: '#ffac64', speed: 76, wave: 65, pulse: 24, fibres: 68, diffusion: 145
}
const defaultGaps = { rearBank: 82, fill: 90, centralBanks: 4, gapAmount: 46, gapSize: 64, gapLight: 81, gapSpeed: 80, lowerReach: 100, lowerGlow: 16 }
const defaultCloud = {
  ...defaultGaps,
  x: 50, y: 15, cover: 55, density: 100, scale: 93, detail: 110, relief: 100,
  leak: 18, reflection: 82, opening: 60, tint: '#09080b', speed: 48, direction: 6
}
// Clé, libellé, minimum, maximum, unité. Les couleurs utilisent un sélecteur natif.
export const auroraGroups: Groups = [
  ['', [
    ['intensity', 'Intensité', 0, 400], ['diffusion', 'Halo vers le bas', 0, 250], ['color', 'Couleur'],
    ['accent', 'Contre-jour'], ['x', 'Position X', 0, 100], ['y', 'Position Y', 0, 100]
  ]],
  ['Mouvement', [
    ['speed', 'Vitesse', -250, 250], ['wave', 'Ondulation', 0, 200],
    ['pulse', 'Pulsation', 0, 100], ['fibres', 'Stries', 0, 100]
  ]],
  ['Forme', [
    ['width', 'Largeur', 4, 140], ['height', 'Hauteur', 3, 120],
    ['angle', 'Inclinaison', -180, 180, '°'], ['curve', 'Courbure', -150, 200]
  ]]
]
export const cloudGroups: Groups = [
  ['', [
    ['tint', 'Couleur de base'], ['cover', 'Couverture', 0, 100], ['density', 'Opacité', 0, 100],
    ['rearBank', 'Nappe arrière', 0, 100], ['fill', 'Combler les trouées', 0, 100], ['centralBanks', 'Bancs au centre', 0, 4, ''], ['opening', 'Trouée centrale', 0, 100], ['detail', 'Détail', 0, 200],
    ['reflection', 'Reflets de l’aurore', 0, 200], ['relief', 'Relief éclairé', 0, 250],
    ['leak', 'Lumière filtrée', 0, 100]
  ]],
  ['Éclaircies', [
    ['gapAmount', 'Quantité', 0, 100], ['gapSize', 'Taille', 0, 100],
    ['gapLight', 'Transparence', 0, 100], ['gapSpeed', 'Rythme', 0, 200],
    ['lowerReach', 'Portée vers le bas', 0, 100], ['lowerGlow', 'Lueur du bas', 0, 100]
  ]],
  ['Position et vent', [
    ['x', 'Position X', 0, 100], ['y', 'Position Y', 0, 100],
    ['scale', 'Échelle', 15, 250], ['speed', 'Vitesse du vent', 0, 250],
    ['direction', 'Direction', -180, 180, '°']
  ]]
]
const sceneAuroras = [
  {
      x: 21, y: 15, width: 26, height: 19, angle: -38, curve: -150,
      intensity: 158, color: '#81cdee', accent: '#978aff', speed: 76, wave: 200, pulse: 51,
      fibres: 28, diffusion: 164, phase: 375.05394431980443
  },
  {
      x: 67, y: 10, width: 71, height: 31, angle: 0, curve: 65,
      intensity: 95, color: '#6bd3ff', accent: '#4a6ed9', speed: 76, wave: 65, pulse: 24,
      fibres: 68, diffusion: 145, phase: 243.04283712000762
  }
]
const volumetricCloud = {
      rearBank: 69, fill: 100, centralBanks: 1, gapAmount: 57, gapSize: 66, gapLight: 58,
      gapSpeed: 20, lowerReach: 100, lowerGlow: 15, x: 50, y: 14, cover: 24,
      density: 100, scale: 93, detail: 74, relief: 250, leak: 56, reflection: 21,
      opening: 60, tint: '#050f1a', speed: 250, direction: 92
}

const layeredCloud = {
  rearBank: 83, fill: 100, centralBanks: 0, gapAmount: 41, gapSize: 44, gapLight: 58,
  gapSpeed: 20, lowerReach: 100, lowerGlow: 15, x: 50, y: 14, cover: 10,
  density: 100, scale: 93, detail: 0, relief: 250, leak: 33, reflection: 31,
  opening: 34, tint: '#050f1a', speed: 250, direction: 92
}
const layeredPhases = [480.2969932811721, 348.2858860813673]

export function initialScene(limit: number, renderer: CloudRenderer = 'layered') {
  const layered = renderer === 'layered'
  return {
    version: 2,
    rain: 5,
    layers: sceneAuroras.slice(0, limit).map((layer, index) => ({
      ...layer,
      phase: layered ? layeredPhases[index] : layer.phase
    })),
    cloud: { ...(layered ? layeredCloud : volumetricCloud) },
    wind: layered ? [-17.21979768993434, -108.1796128479954] : [-19.032098400553725, -56.282110673945645],
    gapPhase: layered ? 4.452756055883424 : 3.1076479771753447
  }
}
function readSettings<T extends object>(defaults: T, source: Record<string, unknown>, groups: Groups): T {
  const result = { ...defaults }
  for (const [, fields] of groups) {
    for (const [key, , min, max] of fields) {
      const value = source[key]
      if (min === undefined ? (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) :
          typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max!) throw Error('Réglage invalide.')
      Object.assign(result, { [key]: value })
    }
  }
  return result
}
export function readScene(json: string, limit: number): Scene {
  const data = JSON.parse(json)
  if ((data.version !== 1 && data.version !== 2) || !Array.isArray(data.layers) || !Array.isArray(data.wind) || data.wind.length !== 2 ||
      !data.wind.every(Number.isFinite)) throw Error('Format de scène invalide.')
  if (data.layers.length > limit) throw Error('Ce navigateur accepte ' + limit + ' aurores par scène.')
  const layers = data.layers.map((layer: Scene['layers'][number]) => {
    if (!Number.isFinite(layer.phase)) throw Error('Phase invalide.')
    return { ...readSettings(defaultAurora, { ...defaultAurora, ...layer }, auroraGroups), phase: layer.phase }
  })
  const cloud = readSettings(defaultCloud, { ...defaultGaps, reflection: defaultCloud.reflection, opening: defaultCloud.opening, ...data.cloud }, cloudGroups)
  if (data.version === 1 && cloud.tint.toLowerCase() === '#81737d') cloud.tint = defaultCloud.tint
  const gapPhase = data.gapPhase ?? 0
  if (!Number.isFinite(gapPhase)) throw Error('Phase des éclaircies invalide.')
  const rain = data.rain ?? 0
  if (!Number.isFinite(rain) || rain < 0 || rain > 100) throw Error('Météo invalide.')
  return { version: 2, rain, layers, cloud, wind: data.wind, gapPhase }
}
