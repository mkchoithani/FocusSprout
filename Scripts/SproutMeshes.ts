// SproutMeshes.ts
// Procedural primitive meshes so the lens needs no imported 3D assets.
// Vertex layout: position(3) normal(3) uv(2), counter-clockwise front faces.

function newBuilder(): MeshBuilder {
    const builder = new MeshBuilder([
        { name: "position", components: 3 },
        { name: "normal", components: 3, normalized: true },
        { name: "texture0", components: 2 },
    ]);
    builder.topology = MeshTopology.Triangles;
    builder.indexType = MeshIndexType.UInt16;
    return builder;
}

/** Unit sphere (radius 1) centred on the origin. */
export function makeSphere(rings: number = 14, segs: number = 20): RenderMesh {
    const b = newBuilder();
    const verts: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= rings; i++) {
        const theta = (i * Math.PI) / rings;
        for (let j = 0; j <= segs; j++) {
            const phi = (j * 2 * Math.PI) / segs;
            const x = Math.sin(theta) * Math.cos(phi);
            const y = Math.cos(theta);
            const z = Math.sin(theta) * Math.sin(phi);
            verts.push(x, y, z, x, y, z, j / segs, i / rings);
        }
    }
    for (let i = 0; i < rings; i++) {
        for (let j = 0; j < segs; j++) {
            const a = i * (segs + 1) + j;
            const c = a + segs + 1;
            idx.push(a, a + 1, c);
            idx.push(c, a + 1, c + 1);
        }
    }
    b.appendVerticesInterleaved(verts);
    b.appendIndices(idx);
    b.updateMesh();
    return b.getMesh();
}

/** Capped cylinder, radius 1, from y = 0 (pivot at the base) to y = 1. */
export function makeCylinder(segs: number = 24): RenderMesh {
    const b = newBuilder();
    const verts: number[] = [];
    const idx: number[] = [];

    // Side: bottom ring [0..segs], top ring [segs+1 .. 2*segs+1]
    for (let ring = 0; ring < 2; ring++) {
        for (let j = 0; j <= segs; j++) {
            const phi = (j * 2 * Math.PI) / segs;
            const x = Math.cos(phi);
            const z = Math.sin(phi);
            verts.push(x, ring, z, x, 0, z, j / segs, ring);
        }
    }
    for (let j = 0; j < segs; j++) {
        const a = j;
        const t = segs + 1 + j;
        idx.push(a, t, a + 1);
        idx.push(a + 1, t, t + 1);
    }

    // Caps
    const addCap = (y: number, ny: number) => {
        const centre = verts.length / 8;
        verts.push(0, y, 0, 0, ny, 0, 0.5, 0.5);
        const start = verts.length / 8;
        for (let j = 0; j <= segs; j++) {
            const phi = (j * 2 * Math.PI) / segs;
            const x = Math.cos(phi);
            const z = Math.sin(phi);
            verts.push(x, y, z, 0, ny, 0, 0.5 + x * 0.5, 0.5 + z * 0.5);
        }
        for (let j = 0; j < segs; j++) {
            if (ny > 0) idx.push(centre, start + j + 1, start + j);
            else idx.push(centre, start + j, start + j + 1);
        }
    };
    addCap(1, 1);
    addCap(0, -1);

    b.appendVerticesInterleaved(verts);
    b.appendIndices(idx);
    b.updateMesh();
    return b.getMesh();
}
