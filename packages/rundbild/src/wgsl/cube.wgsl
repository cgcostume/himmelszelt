// Cube maps, indexed by ENU directions (x east, y north, z up) the way WebGPU samples them: `textureSample(cube, s, d)`
// with an ENU direction d returns what was written for d. A y-up engine converts its direction first, (x, -z, y).
// Binding-free.
//
// A cubified cube map, osgHimmel's `cubify`, lays its texels out over the sphere far more evenly, by Nowell's mapping
// of the cube onto the sphere (2005) and petrocket's inverse (Peterson 2010): the largest texel spans at most 4/3 of
// the smallest one's solid angle, not some 5.2 times, so the corners are no longer sharper than the face centers. Write
// it through `rbSphereFromCube` and sample it with `rbCubeFromSphere(d)` instead of d; hardware filtering, seamless
// across the edges, and the mip levels work as before.

// The point on the cube through any point of a face, in texels from its corner, faces in WebGPU's order +x, -x, +y, -y,
// +z, -z, each oriented as the WebGPU specification's "cube" texture view dimension lays it out. One coordinate is ±1,
// the others within [-1, 1].
fn rbCubePointAt(face: u32, position: vec2f, size: u32) -> vec3f {
    let st = position / f32(size) * 2.0 - 1.0;
    let s = st.x;
    let t = st.y;
    switch face {
        case 0u: { return vec3f(1.0, -t, -s); }
        case 1u: { return vec3f(-1.0, -t, s); }
        case 2u: { return vec3f(s, 1.0, t); }
        case 3u: { return vec3f(s, -1.0, -t); }
        case 4u: { return vec3f(s, -t, 1.0); }
        default: { return vec3f(-s, -t, -1.0); }
    }
}

// The direction through the center of a texel of a cube face.
fn rbCubeDirection(face: u32, pixel: vec2u, size: u32) -> vec3f {
    return rbCubeDirectionAt(face, vec2f(pixel) + 0.5, size);
}

// The same through any point of a face.
fn rbCubeDirectionAt(face: u32, position: vec2f, size: u32) -> vec3f {
    return normalize(rbCubePointAt(face, position, size));
}

// The unit direction a point on the cube stands for in a cubified cube map, Nowell's mapping.
fn rbSphereFromCube(p: vec3f) -> vec3f {
    let q = p * p;
    return p * sqrt(max(vec3f(1.0) - 0.5 * (q.yzx + q.zxy) + q.yzx * q.zxy / 3.0, vec3f(0.0)));
}

// The inverse on the face whose axis is z: the point on it, x and y, that stands for the unit direction d. petrocket's
// x² = (b - sqrt(b² - 24 x²)) / 2, with b = 3 + 2x² - 2y², rationalized to 12 x² / (b + sqrt(b² - 24 x²)): the
// difference of two nearly equal numbers would lose a small component to rounding, and with it the side of a face's
// middle it lies on, such as the horizon's.
fn rbCubifyFace(d: vec3f) -> vec3f {
    let xx2 = d.x * d.x * 2.0;
    let yy2 = d.y * d.y * 2.0;
    let b = vec2f(3.0 + xx2 - yy2, 3.0 + yy2 - xx2);
    let root = sqrt(max(b.x * b.x - 12.0 * xx2, 0.0));
    return vec3f(d.xy * sqrt(12.0 / (b + root)), sign(d.z));
}

// What a cubified cube map is sampled with for the unit direction d, the inverse of rbSphereFromCube: the point on the
// cube, on the face of d's largest component.
fn rbCubeFromSphere(d: vec3f) -> vec3f {
    let f = abs(d);
    if (f.y >= f.x && f.y >= f.z) {
        return rbCubifyFace(d.xzy).xzy;
    }
    if (f.x >= f.z) {
        return rbCubifyFace(d.yzx).zxy;
    }
    return rbCubifyFace(d);
}
