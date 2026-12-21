let cloudNoiseAtlas: Uint8Array | undefined;

// Atlas périodique de bruit cellulaire 3D. Une bordure par tranche
// permet le filtrage bilinéaire aux raccords, y compris sous WebGL 1.
function makeCloudNoise() {
    const size = 64, tile = size + 2, atlas = tile * 8, cells = 6
    const data = new Uint8Array(atlas * atlas)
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
                const texel = ((Math.floor(z / 8) * tile + y) * atlas + (z % 8) * tile + x)
                data[texel] = Math.round(255 * Math.max(0, 1 - Math.sqrt(nearest) * 0.92))
            }
        }
    }
    return data
}

export function getCloudNoiseAtlas() {
    cloudNoiseAtlas ??= makeCloudNoise();
    return cloudNoiseAtlas;
}
