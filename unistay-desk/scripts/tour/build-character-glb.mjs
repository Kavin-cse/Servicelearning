import { writeFile } from "node:fs/promises";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";

// Polyfill minimal FileReader in Node for GLTFExporter binary mode
if (typeof globalThis.FileReader === "undefined") {
  globalThis.FileReader = class NodeFileReader {
    result = null;
    onloadend = null;
    onerror = null;
    readAsArrayBuffer(blob) {
      blob
        .arrayBuffer()
        .then((buf) => {
          this.result = buf;
          this.onloadend?.({ target: this });
        })
        .catch((err) => this.onerror?.(err));
    }
  };
}

// ---------------------------------------------------------------------------
// Quaternion & math helpers
// ---------------------------------------------------------------------------
function qEuler(x, y, z, order = "YXZ") {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, order));
  return [q.x, q.y, q.z, q.w];
}

function qAxis(ax, ay, az, angleRad) {
  const q = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(ax, ay, az).normalize(),
    angleRad,
  );
  return [q.x, q.y, q.z, q.w];
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smooth(t) {
  const k = clamp01(t);
  return k * k * (3 - 2 * k);
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function interpolateSections(rawSections, substeps) {
  if (substeps <= 1 || rawSections.length < 3) return rawSections;
  const keys = [
    "y",
    "x",
    "z",
    "rx",
    "rz",
    "flatFront",
    "flatBack",
    "pec",
    "chin",
    "jaw",
    "backBulge",
    "ao",
  ];
  const out = [];
  const n = rawSections.length;
  for (let i = 0; i < n - 1; i++) {
    const s0 = rawSections[Math.max(0, i - 1)];
    const s1 = rawSections[i];
    const s2 = rawSections[i + 1];
    const s3 = rawSections[Math.min(n - 1, i + 2)];
    for (let st = 0; st < substeps; st++) {
      const t = st / substeps;
      const obj = {};
      for (const k of keys) {
        const dflt = k === "ao" ? 1 : 0;
        const val = catmullRom(s0[k] ?? dflt, s1[k] ?? dflt, s2[k] ?? dflt, s3[k] ?? dflt, t);
        obj[k] = k === "rx" || k === "rz" ? Math.max(0.002, val) : val;
      }
      out.push(obj);
    }
  }
  out.push({ ...rawSections[n - 1] });
  return out;
}

// Anatomical loft generator (bottom-to-top, outward winding verified: a,b,c / a,c,d)
function createAnatomicalLoft(rawSections, radialSegs = 18, opts = {}) {
  const {
    substeps = 2,
    capBottom = true,
    capTop = true,
    aoFn = null,
    deformFn = null,
  } = opts;

  const sections = interpolateSections(rawSections, substeps);
  const ringCount = sections.length;
  const cols = radialSegs + 1;

  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i < ringCount; i++) {
    const s = sections[i];
    const v = i / Math.max(1, ringCount - 1);
    const baseAo = s.ao ?? 1;

    for (let j = 0; j < cols; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta); // +1 front (+Z), -1 back (-Z)
      const front = Math.max(0, st);
      const back = Math.max(0, -st);

      let lx = ct * s.rx;
      let lz = st * s.rz;

      if (s.flatFront) lz *= 1 - s.flatFront * front * front;
      if (s.flatBack) lz *= 1 - s.flatBack * back * back;
      if (s.backBulge) lz -= s.backBulge * back * back;

      if (s.pec) {
        const dualPec = Math.pow(Math.sin(Math.abs(ct) * Math.PI), 1.4) * front;
        lz += s.pec * dualPec;
      }
      if (s.chin) {
        lz += s.chin * Math.pow(front, 2.8);
      }
      if (s.jaw) {
        const sideJaw = Math.pow(Math.abs(ct), 1.4) * (1 - Math.abs(st) * 0.45);
        lx *= 1 - s.jaw * 0.14 * front;
        lz += s.jaw * 0.008 * sideJaw * (st > -0.15 ? 1 : -0.2);
      }

      let px = (s.x ?? 0) + lx;
      let py = s.y;
      let pz = (s.z ?? 0) + lz;

      if (deformFn) {
        const d = deformFn(px, py, pz, theta, v, s);
        px = d[0];
        py = d[1];
        pz = d[2];
      }

      positions.push(px, py, pz);
      uvs.push(u, v);

      const shade = clamp01(baseAo * (aoFn ? aoFn(px, py, pz, theta, v) : 1.0));
      colors.push(shade, shade, shade);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, b, c, a, c, d);
    }
  }

  if (capBottom) {
    const s = sections[0];
    const centerIdx = positions.length / 3;
    const capAo = clamp01((s.ao ?? 1) * 0.88);
    positions.push(s.x ?? 0, s.y - Math.min(s.rx, s.rz) * 0.1, s.z ?? 0);
    uvs.push(0.5, 0);
    colors.push(capAo, capAo, capAo);
    for (let j = 0; j < radialSegs; j++) indices.push(j, j + 1, centerIdx);
  }

  if (capTop) {
    const s = sections[ringCount - 1];
    const baseOffset = (ringCount - 1) * cols;
    const centerIdx = positions.length / 3;
    const capAo = clamp01((s.ao ?? 1) * 1.02);
    positions.push(s.x ?? 0, s.y + Math.min(s.rx, s.rz) * 0.1, s.z ?? 0);
    uvs.push(0.5, 1);
    colors.push(capAo, capAo, capAo);
    for (let j = 0; j < radialSegs; j++) indices.push(baseOffset + j, centerIdx, baseOffset + j + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function paintVertexColors(geo, colorFn) {
  const pos = geo.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const [r, g, b] = colorFn(pos.getX(i), pos.getY(i), pos.getZ(i));
    col[i * 3] = clamp01(r);
    col[i * 3 + 1] = clamp01(g);
    col[i * 3 + 2] = clamp01(b);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

// Flat contoured webbing strap ribbon hugging body normals cleanly (for backpack straps!)
function createFlatStrapRibbon(controlPoints, width, thickness, segments = 24, normalBias = null) {
  const curve = new THREE.CatmullRomCurve3(
    controlPoints.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const crossSegs = 8; // rounded-rectangle cross-section
  const cols = crossSegs + 1;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    // Outward normal points away from torso centerline (0, p.y, 0)
    const outRef = normalBias
      ? normalBias(p, t)
      : new THREE.Vector3(p.x * 0.45, Math.max(0, p.y - 0.08) * 1.1, p.z).normalize();
    const right = new THREE.Vector3().crossVectors(outRef, tangent).normalize();
    if (right.lengthSq() < 0.001) right.set(1, 0, 0);
    const outward = new THREE.Vector3().crossVectors(tangent, right).normalize();

    const wScale = 0.85 + 0.25 * Math.sin(t * Math.PI);
    const hw = (width * 0.5) * wScale;
    const ht = thickness * 0.5;
    const shade = lerp(0.84, 1.0, Math.sin(t * Math.PI));

    for (let j = 0; j < cols; j++) {
      const a = (j / crossSegs) * Math.PI * 2;
      // Rounded flat rectangle cross section (superellipse p=3)
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const sx = Math.sign(ca) * Math.pow(Math.abs(ca), 0.55) * hw;
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 0.7) * ht;

      positions.push(
        p.x + right.x * sx + outward.x * sy,
        p.y + right.y * sx + outward.y * sy,
        p.z + right.z * sx + outward.z * sy,
      );
      uvs.push(j / crossSegs, t);
      const innerAo = sa < 0 ? 0.72 : 1.0;
      colors.push(shade * innerAo, shade * innerAo, shade * innerAo);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < crossSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted contoured hair lock ribbon lying smoothly over the cranium
function createHairLock(points, baseWidth, baseThick, segments = 8) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  );
  const frames = curve.computeFrenetFrames(segments, false);
  const radial = 5;
  const cols = radial + 1;
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const taper = Math.sin(Math.pow(t, 0.75) * Math.PI);
    const w = baseWidth * (0.28 + 0.8 * taper);
    const th = baseThick * (0.22 + 0.8 * taper);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const shade = lerp(0.8, 1.08, smooth(t));

    for (let j = 0; j < cols; j++) {
      const a = (j / radial) * Math.PI * 2;
      const ca = Math.cos(a) * w;
      const sa = Math.sin(a) * th;
      positions.push(
        p.x + N.x * ca + B.x * sa,
        p.y + N.y * ca + B.y * sa,
        p.z + N.z * ca + B.z * sa,
      );
      uvs.push(j / radial, t);
      colors.push(clamp01(shade), clamp01(shade), clamp01(shade));
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + (j + 1);
      const d = i * cols + (j + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Compute exact front surface Z of a sculpted head loft at (x, y) via ray-like check
function findSurfaceZ(mesh, x, y) {
  mesh.updateMatrixWorld(true);
  const rc = new THREE.Raycaster(new THREE.Vector3(x, y, 0.5), new THREE.Vector3(0, 0, -1));
  const hits = rc.intersectObject(mesh, false);
  return hits.length > 0 ? hits[0].point.z : 0.08;
}

// ---------------------------------------------------------------------------
// Build the sculpted smart-casual male resident character
// Contract: 1 unit = 1m, feet grounded at y = 0, height ~1.74m, facing +Z
// ---------------------------------------------------------------------------
function buildResidentBoy() {
  const root = new THREE.Group();
  root.name = "ResidentBoyRoot";

  // Carefully calibrated matte-satin PBR materials
  const matSkin = new THREE.MeshStandardMaterial({
    name: "SkinWarm",
    color: "#be835d", // warm natural South Asian tone
    roughness: 0.62,
    metalness: 0.0,
    vertexColors: true,
  });
  const matSkinPlain = new THREE.MeshStandardMaterial({
    name: "SkinJoint",
    color: "#be835d",
    roughness: 0.62,
    metalness: 0.0,
  });
  const matLips = new THREE.MeshStandardMaterial({
    name: "Lips",
    color: "#965e4d",
    roughness: 0.58,
    metalness: 0.0,
  });
  const matSclera = new THREE.MeshStandardMaterial({
    name: "EyeSclera",
    color: "#ebe7e1",
    roughness: 0.24,
    metalness: 0.0,
  });
  const matIris = new THREE.MeshStandardMaterial({
    name: "EyeIris",
    color: "#1e1612",
    roughness: 0.16,
    metalness: 0.0,
  });
  const matHair = new THREE.MeshStandardMaterial({
    name: "HairDark",
    color: "#1f1b19",
    roughness: 0.64,
    metalness: 0.03,
    vertexColors: true,
  });
  const matHairPlain = new THREE.MeshStandardMaterial({
    name: "HairTrim",
    color: "#1f1b19",
    roughness: 0.66,
    metalness: 0.02,
  });
  const matPolo = new THREE.MeshStandardMaterial({
    name: "PoloSlateTeal",
    color: "#22534d",
    roughness: 0.90,
    metalness: 0.0,
    vertexColors: true,
  });
  const matPoloTrim = new THREE.MeshStandardMaterial({
    name: "PoloCollarTrim",
    color: "#1a423d",
    roughness: 0.92,
    metalness: 0.0,
    vertexColors: true,
  });
  const matButton = new THREE.MeshStandardMaterial({
    name: "ButtonDark",
    color: "#1a2022",
    roughness: 0.42,
    metalness: 0.1,
  });
  const matChinos = new THREE.MeshStandardMaterial({
    name: "ChinosCharcoalNavy",
    color: "#2a333f",
    roughness: 0.91,
    metalness: 0.0,
    vertexColors: true,
  });
  const matChinosPlain = new THREE.MeshStandardMaterial({
    name: "ChinosJoint",
    color: "#2a333f",
    roughness: 0.91,
    metalness: 0.0,
  });
  const matBelt = new THREE.MeshStandardMaterial({
    name: "LeatherBelt",
    color: "#603a1f",
    roughness: 0.48,
    metalness: 0.04,
  });
  const matSteel = new THREE.MeshStandardMaterial({
    name: "BrushedSteel",
    color: "#cfd4d8",
    roughness: 0.28,
    metalness: 0.86,
  });
  const matWatchDial = new THREE.MeshStandardMaterial({
    name: "WatchDial",
    color: "#1b2428",
    roughness: 0.22,
    metalness: 0.15,
  });
  const matShoeUpper = new THREE.MeshStandardMaterial({
    name: "SneakerWhite",
    color: "#e8e7e2",
    roughness: 0.52,
    metalness: 0.0,
    vertexColors: true,
  });
  const matShoeSuede = new THREE.MeshStandardMaterial({
    name: "SneakerGreySuede",
    color: "#8c9295",
    roughness: 0.84,
    metalness: 0.0,
  });
  const matShoeAccent = new THREE.MeshStandardMaterial({
    name: "SneakerEmeraldTab",
    color: "#1d5244",
    roughness: 0.58,
    metalness: 0.0,
  });
  const matShoeSole = new THREE.MeshStandardMaterial({
    name: "SneakerMidsole",
    color: "#eeede8",
    roughness: 0.68,
    metalness: 0.0,
  });
  const matOutsole = new THREE.MeshStandardMaterial({
    name: "SneakerOutsole",
    color: "#2b3035",
    roughness: 0.86,
    metalness: 0.0,
  });
  const matSock = new THREE.MeshStandardMaterial({
    name: "SockCharcoal",
    color: "#383e45",
    roughness: 0.92,
    metalness: 0.0,
  });
  const matPack = new THREE.MeshStandardMaterial({
    name: "DaypackNylon",
    color: "#2d333c",
    roughness: 0.86,
    metalness: 0.02,
    vertexColors: true,
  });
  const matPackPocket = new THREE.MeshStandardMaterial({
    name: "DaypackPocket",
    color: "#373f4a",
    roughness: 0.88,
    metalness: 0.02,
    vertexColors: true,
  });
  const matPackLeather = new THREE.MeshStandardMaterial({
    name: "DaypackLeatherTrim",
    color: "#8c562c",
    roughness: 0.52,
    metalness: 0.03,
  });

  // -----------------------------------------------------------------
  // Hips / Pelvis (world y = 0.895m -> balanced ~1.74m total height!)
  // -----------------------------------------------------------------
  const HIP_Y = 0.895;
  const hips = new THREE.Group();
  hips.name = "Hips";
  hips.position.set(0, HIP_Y, 0);
  root.add(hips);

  // Smooth rounded pelvis blending cleanly into thighs (no boxy hip corners!)
  const pelvisGeo = createAnatomicalLoft(
    [
      { y: -0.068, z: -0.008, rx: 0.132, rz: 0.09, backBulge: 0.014, flatFront: 0.08, ao: 0.84 },
      { y: -0.012, z: -0.006, rx: 0.156, rz: 0.106, backBulge: 0.022, flatFront: 0.08, ao: 0.96 },
      { y: 0.052, z: -0.003, rx: 0.152, rz: 0.104, backBulge: 0.014, flatFront: 0.06, ao: 1.0 },
      { y: 0.095, z: 0.0, rx: 0.144, rz: 0.098, flatFront: 0.06, ao: 0.9 },
    ],
    22,
    { substeps: 2 },
  );
  hips.add(new THREE.Mesh(pelvisGeo, matChinos));

  // Subtle front trouser fly seam welt
  const flyGeo = new THREE.CapsuleGeometry(0.007, 0.095, 4, 6);
  paintVertexColors(flyGeo, () => [0.85, 0.85, 0.85]);
  const flyMesh = new THREE.Mesh(flyGeo, matChinos);
  flyMesh.position.set(0, 0.02, 0.094);
  hips.add(flyMesh);

  // Flat tailored warm brown leather belt wrapping cleanly outside waistband (zero donut tube!)
  const beltGeo = createAnatomicalLoft(
    [
      { y: 0.08, z: 0.0, rx: 0.151, rz: 0.105, flatFront: 0.06, ao: 0.85 },
      { y: 0.084, z: 0.0, rx: 0.153, rz: 0.107, flatFront: 0.06, ao: 1.0 },
      { y: 0.108, z: 0.0, rx: 0.153, rz: 0.107, flatFront: 0.06, ao: 1.0 },
      { y: 0.112, z: 0.0, rx: 0.15, rz: 0.104, flatFront: 0.06, ao: 0.88 },
    ],
    26,
    { substeps: 1, capBottom: false, capTop: false },
  );
  const beltMesh = new THREE.Mesh(beltGeo, matBelt);
  hips.add(beltMesh);

  const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.036, 0.01), matSteel);
  buckleFrame.position.set(0, 0.096, 0.108);
  hips.add(buckleFrame);
  const buckleCenter = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.022, 0.012), matBelt);
  buckleCenter.position.set(0, 0.096, 0.108);
  hips.add(buckleCenter);
  const beltKeeper = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.014), matBelt);
  beltKeeper.position.set(-0.044, 0.096, 0.103);
  hips.add(beltKeeper);

  // -----------------------------------------------------------------
  // Spine -> Chest
  // -----------------------------------------------------------------
  const spine = new THREE.Group();
  spine.name = "Spine";
  spine.position.set(0, 0.088, 0);
  hips.add(spine);

  const waistTorsoGeo = createAnatomicalLoft(
    [
      { y: 0.012, z: 0.002, rx: 0.145, rz: 0.1, flatFront: 0.06, ao: 0.84 },
      { y: 0.045, z: 0.003, rx: 0.15, rz: 0.103, flatFront: 0.05, ao: 0.96 },
      { y: 0.12, z: 0.004, rx: 0.158, rz: 0.11, flatFront: 0.04, pec: 0.008, ao: 1.0 },
      { y: 0.195, z: 0.002, rx: 0.172, rz: 0.118, pec: 0.014, flatBack: 0.07, ao: 1.0 },
    ],
    22,
    {
      substeps: 2,
      aoFn: (x, y, z) => {
        const strapShadow = Math.abs(Math.abs(x) - 0.092) < 0.026 && y > 0.06 && z > 0.02 ? 0.88 : 1.0;
        const backAO = z < -0.04 && y > 0.05 ? 0.86 : 1.0;
        return strapShadow * backAO;
      },
    },
  );
  spine.add(new THREE.Mesh(waistTorsoGeo, matPolo));

  const chest = new THREE.Group();
  chest.name = "Chest";
  chest.position.set(0, 0.175, 0);
  spine.add(chest);

  const upperTorsoGeo = createAnatomicalLoft(
    [
      { y: -0.025, z: 0.002, rx: 0.168, rz: 0.116, pec: 0.014, flatBack: 0.07, ao: 0.96 },
      { y: 0.065, z: 0.002, rx: 0.184, rz: 0.124, pec: 0.022, flatBack: 0.08, ao: 1.0 },
      { y: 0.165, z: -0.002, rx: 0.198, rz: 0.116, pec: 0.018, flatBack: 0.07, ao: 1.0 },
      { y: 0.214, z: -0.005, rx: 0.184, rz: 0.096, flatBack: 0.04, ao: 0.98 },
      { y: 0.258, z: -0.006, rx: 0.086, rz: 0.07, ao: 0.9 }, // smooth trapezius slope into neck
    ],
    24,
    {
      substeps: 2,
      aoFn: (x, y, z) => {
        const backAO = z < -0.04 ? 0.85 : 1.0;
        const underCollar = y > 0.21 ? 0.88 : 1.0;
        const strapShadow = Math.abs(Math.abs(x) - 0.096) < 0.028 && z > 0.02 ? 0.88 : 1.0;
        return backAO * underCollar * strapShadow;
      },
    },
  );
  const chestMesh = new THREE.Mesh(upperTorsoGeo, matPolo);
  chest.add(chestMesh);

  // Polo front placket & 2 dark stitched buttons (snug to chest front)
  const placketGeo = new THREE.BoxGeometry(0.032, 0.138, 0.012);
  paintVertexColors(placketGeo, (_x, y) => {
    const s = lerp(0.86, 1.0, (y + 0.07) / 0.14);
    return [s, s, s];
  });
  const placket = new THREE.Mesh(placketGeo, matPoloTrim);
  placket.position.set(0, 0.164, 0.119);
  placket.rotation.x = -0.22;
  chest.add(placket);

  for (const [by, bz] of [[0.19, 0.118], [0.144, 0.128]]) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.004, 10), matButton);
    btn.rotation.x = Math.PI / 2 - 0.22;
    btn.position.set(0, by, bz);
    chest.add(btn);
  }

  // Clean flat tailored polo collar stand + symmetric low-profile turn-down collar
  const collarStandGeo = createAnatomicalLoft(
    [
      { y: 0.236, z: -0.005, rx: 0.076, rz: 0.071, ao: 0.84 },
      { y: 0.27, z: -0.004, rx: 0.062, rz: 0.06, ao: 0.96 },
    ],
    20,
    { substeps: 1, capTop: false, capBottom: false },
  );
  chest.add(new THREE.Mesh(collarStandGeo, matPoloTrim));

  // Level rounded folded collar ring sitting naturally around the base of neck
  const collarFoldGeo = new THREE.TorusGeometry(0.068, 0.012, 8, 26);
  collarFoldGeo.rotateX(Math.PI / 2 + 0.08);
  collarFoldGeo.scale(1.12, 0.85, 1.04);
  paintVertexColors(collarFoldGeo, () => [0.95, 0.95, 0.95]);
  const collarFold = new THREE.Mesh(collarFoldGeo, matPoloTrim);
  collarFold.position.set(0, 0.248, -0.002);
  chest.add(collarFold);

  // Two clean symmetric flat lapel wings resting flush on front collarbone
  for (const sx of [-1, 1]) {
    const pointShape = new THREE.Shape();
    pointShape.moveTo(0, 0);
    pointShape.lineTo(sx * 0.044, -0.006);
    pointShape.lineTo(sx * 0.052, -0.042);
    pointShape.lineTo(sx * 0.008, -0.036);
    pointShape.closePath();
    const pointGeo = new THREE.ExtrudeGeometry(pointShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    paintVertexColors(pointGeo, () => [0.98, 0.98, 0.98]);
    const wing = new THREE.Mesh(pointGeo, matPoloTrim);
    wing.position.set(sx * 0.013, 0.247, 0.072);
    wing.rotation.set(-0.62, sx * 0.34, sx * -0.08);
    chest.add(wing);
  }

  // -----------------------------------------------------------------
  // Compact Everyday Daypack on back (-Z of Chest)
  // Clean flat webbing straps hugging shoulders & flanks tightly!
  // -----------------------------------------------------------------
  const backpack = new THREE.Group();
  backpack.name = "Backpack";
  backpack.position.set(0, 0.05, -0.168);
  chest.add(backpack);

  const packShellGeo = createAnatomicalLoft(
    [
      { y: -0.175, z: -0.008, rx: 0.128, rz: 0.068, flatFront: 0.45, ao: 0.8 },
      { y: -0.125, z: -0.012, rx: 0.144, rz: 0.084, flatFront: 0.48, ao: 0.94 },
      { y: 0.015, z: -0.01, rx: 0.142, rz: 0.082, flatFront: 0.48, ao: 1.0 },
      { y: 0.14, z: -0.002, rx: 0.128, rz: 0.07, flatFront: 0.46, ao: 1.02 },
      { y: 0.198, z: 0.01, rx: 0.092, rz: 0.048, flatFront: 0.4, ao: 1.05 },
    ],
    20,
    {
      substeps: 2,
      aoFn: (_x, y, z) => (z > 0.02 ? 0.78 : y < -0.13 ? 0.86 : 1.0),
    },
  );
  backpack.add(new THREE.Mesh(packShellGeo, matPack));

  const pocketGeo = createAnatomicalLoft(
    [
      { y: -0.15, z: -0.074, rx: 0.102, rz: 0.026, flatFront: 0.55, ao: 0.84 },
      { y: -0.1, z: -0.078, rx: 0.114, rz: 0.034, flatFront: 0.55, ao: 0.98 },
      { y: 0.015, z: -0.075, rx: 0.11, rz: 0.03, flatFront: 0.55, ao: 1.0 },
      { y: 0.05, z: -0.064, rx: 0.092, rz: 0.02, flatFront: 0.55, ao: 1.02 },
    ],
    16,
    { substeps: 2 },
  );
  backpack.add(new THREE.Mesh(pocketGeo, matPackPocket));

  const patch = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.008), matPackLeather);
  patch.position.set(0, 0.104, -0.084);
  patch.rotation.x = 0.2;
  backpack.add(patch);

  const zipBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.007, 0.009), matSteel);
  zipBar.position.set(0, 0.032, -0.101);
  backpack.add(zipBar);

  const zipPull = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.03, 0.008), matPackLeather);
  zipPull.position.set(0.056, 0.016, -0.106);
  backpack.add(zipPull);

  for (const sx of [-1, 1]) {
    const spGeo = new THREE.CylinderGeometry(0.033, 0.03, 0.145, 10);
    paintVertexColors(spGeo, () => [0.9, 0.9, 0.9]);
    const sp = new THREE.Mesh(spGeo, matPackPocket);
    sp.position.set(sx * 0.128, -0.076, -0.01);
    sp.scale.set(0.62, 1, 1.15);
    backpack.add(sp);
  }

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.044, 0.194, 0.01),
    new THREE.Vector3(-0.026, 0.236, 0.008),
    new THREE.Vector3(0.026, 0.236, 0.008),
    new THREE.Vector3(0.044, 0.194, 0.01),
  ]);
  const handleGeo = new THREE.TubeGeometry(handleCurve, 10, 0.008, 6, false);
  paintVertexColors(handleGeo, () => [0.92, 0.92, 0.92]);
  backpack.add(new THREE.Mesh(handleGeo, matPack));

  // Flat ergonomic shoulder straps hugging tightly flush against polo shoulders & chest!
  const strapClear = 0.003;
  const frontZ = (x, y) => {
    chest.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(new THREE.Vector3(x, y, 0.5), new THREE.Vector3(0, 0, -1));
    const hits = rc.intersectObject(chestMesh, false);
    if (hits.length > 0) return hits[0].point.z + strapClear;
    return 0.118;
  };
  for (const sx of [-1, 1]) {
    const strapPts = [
      [sx * 0.088, 0.194, -0.106], // top pack seam
      [sx * 0.102, 0.242, -0.025], // snugly over trapezius crest
      [sx * 0.11, 0.192, Math.max(0.086, frontZ(sx * 0.11, 0.192) - 0.004)], // upper collarbone front
      [sx * 0.112, 0.11, frontZ(sx * 0.112, 0.11) - 0.001], // flush across pec front
      [sx * 0.122, 0.015, frontZ(sx * 0.122, 0.015) - 0.001], // flush on lower chest
      [sx * 0.148, -0.078, 0.084], // curving neatly around lower rib
      [sx * 0.168, -0.104, -0.018], // side flank hugging body
      [sx * 0.128, -0.104, -0.12], // bottom corner of pack
    ];
    const strapGeo = createFlatStrapRibbon(strapPts, 0.036, 0.01, 24);
    chest.add(new THREE.Mesh(strapGeo, matPack));
  }

  // -----------------------------------------------------------------
  // Neck & Sculpted Head (balanced human profile + raycast-exact face features!)
  // -----------------------------------------------------------------
  const neck = new THREE.Group();
  neck.name = "Neck";
  neck.position.set(0, 0.256, -0.004);
  chest.add(neck);

  const neckGeo = createAnatomicalLoft(
    [
      { y: -0.016, z: -0.002, rx: 0.062, rz: 0.06, ao: 0.88 },
      { y: 0.03, z: 0.001, rx: 0.053, rz: 0.053, ao: 0.98 },
      { y: 0.078, z: 0.004, rx: 0.051, rz: 0.051, ao: 0.9 },
      { y: 0.106, z: 0.004, rx: 0.052, rz: 0.053, ao: 0.78 },
    ],
    18,
    { substeps: 2 },
  );
  neck.add(new THREE.Mesh(neckGeo, matSkin));

  const head = new THREE.Group();
  head.name = "Head";
  head.position.set(0, 0.088, 0.006);
  neck.add(head);

  // Natural balanced adult male facial profile (no jutting chin!)
  const headSections = [
    { y: -0.016, z: 0.022, rx: 0.034, rz: 0.044, chin: 0.009, ao: 0.8 }, // rounded natural chin
    { y: 0.008, z: 0.012, rx: 0.056, rz: 0.069, chin: 0.01, jaw: 0.28, ao: 0.9 }, // jaw line
    { y: 0.042, z: 0.004, rx: 0.07, rz: 0.083, chin: 0.004, jaw: 0.22, ao: 0.98 }, // cheeks
    { y: 0.078, z: 0.0, rx: 0.077, rz: 0.09, flatFront: 0.04, backBulge: 0.012, ao: 1.0 }, // cheekbones
    { y: 0.112, z: -0.004, rx: 0.079, rz: 0.094, flatFront: 0.05, backBulge: 0.016, ao: 1.0 }, // brow/eyes
    { y: 0.148, z: -0.007, rx: 0.078, rz: 0.093, flatFront: 0.04, backBulge: 0.016, ao: 1.0 }, // forehead
    { y: 0.178, z: -0.009, rx: 0.066, rz: 0.079, backBulge: 0.01, ao: 0.98 }, // upper cranium
    { y: 0.195, z: -0.009, rx: 0.036, rz: 0.046, ao: 0.96 }, // crown peak
  ];
  const skullGeo = createAnatomicalLoft(headSections, 26, {
    substeps: 2,
    aoFn: (x, y, z) => {
      const eyeSocket =
        Math.abs(Math.abs(x) - 0.029) < 0.02 && y > 0.088 && y < 0.112 && z > 0.05 ? 0.85 : 1.0;
      const sideAO = Math.abs(x) > 0.068 && y < 0.09 ? 0.92 : 1.0;
      return eyeSocket * sideAO;
    },
  });
  const skullMesh = new THREE.Mesh(skullGeo, matSkin);
  skullMesh.name = "Skull";
  head.add(skullMesh);

  // Measure EXACT front face Z coordinates via raycast so eyes, brows, nose & lips sit PERFECTLY!
  const eyeZ = findSurfaceZ(skullMesh, 0.028, 0.098);
  const browZMid = findSurfaceZ(skullMesh, 0.03, 0.119);
  const browZIn = findSurfaceZ(skullMesh, 0.013, 0.116);
  const browZOut = findSurfaceZ(skullMesh, 0.047, 0.114);
  const noseRootZ = findSurfaceZ(skullMesh, 0, 0.102);
  const mouthZ = findSurfaceZ(skullMesh, 0, 0.036);

  // Softly sculpted natural nose blended cleanly into the brow root
  const noseGeo = createAnatomicalLoft(
    [
      { y: 0.061, z: noseRootZ + 0.004, rx: 0.0135, rz: 0.012, ao: 0.86 }, // nostril flare
      { y: 0.069, z: noseRootZ + 0.014, rx: 0.0095, rz: 0.013, ao: 1.02 }, // rounded tip
      { y: 0.086, z: noseRootZ + 0.007, rx: 0.0075, rz: 0.009, ao: 1.0 }, // smooth bridge
      { y: 0.105, z: noseRootZ - 0.002, rx: 0.0085, rz: 0.008, ao: 0.92 }, // root blend
    ],
    12,
    { substeps: 2 },
  );
  head.add(new THREE.Mesh(noseGeo, matSkin));

  // Subtle calm natural mouth & lips placed flush on exact raycast surface!
  const upperLipGeo = new THREE.CapsuleGeometry(0.0048, 0.024, 4, 8);
  upperLipGeo.rotateZ(Math.PI / 2);
  upperLipGeo.scale(1.0, 0.72, 0.65);
  const upperLip = new THREE.Mesh(upperLipGeo, matLips);
  upperLip.position.set(0, 0.039, mouthZ + 0.002);
  head.add(upperLip);

  const lowerLipGeo = new THREE.CapsuleGeometry(0.0052, 0.02, 4, 8);
  lowerLipGeo.rotateZ(Math.PI / 2);
  lowerLipGeo.scale(1.0, 0.78, 0.7);
  const lowerLip = new THREE.Mesh(lowerLipGeo, matLips);
  lowerLip.position.set(0, 0.032, mouthZ + 0.001);
  head.add(lowerLip);

  // Outer ears angled gently back flush against skull sides
  for (const sx of [-1, 1]) {
    const earGeo = createAnatomicalLoft(
      [
        { y: -0.018, rx: 0.007, rz: 0.011, ao: 0.86 },
        { y: 0.002, rx: 0.01, rz: 0.016, ao: 0.96 },
        { y: 0.024, rx: 0.009, rz: 0.015, ao: 1.0 },
        { y: 0.034, rx: 0.005, rz: 0.009, ao: 0.92 },
      ],
      10,
      { substeps: 2 },
    );
    const ear = new THREE.Mesh(earGeo, matSkin);
    ear.position.set(sx * 0.078, 0.085, -0.008);
    ear.rotation.set(-0.08, sx * 0.34, sx * -0.14);
    head.add(ear);
  }

  // Calm relaxed eyes (subtle eyelid framing so expression is composed, NOT startled!) + proud eyebrows
  for (const sx of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sx * 0.028, 0.098, eyeZ - 0.001);
    eyeGroup.rotation.y = sx * 0.16;
    head.add(eyeGroup);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 12, 10), matSclera);
    sclera.scale.set(1.18, 0.62, 0.56);
    eyeGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0054, 10, 8), matIris);
    iris.position.set(0, -0.0005, 0.0044);
    iris.scale.set(1.0, 0.96, 0.45);
    eyeGroup.add(iris);

    // Calm upper eyelid covering upper ~28% of iris
    const upperLidGeo = new THREE.SphereGeometry(0.0108, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
    upperLidGeo.scale(1.18, 0.68, 0.64);
    const upperLid = new THREE.Mesh(upperLidGeo, matSkinPlain);
    upperLid.rotation.x = 0.25;
    upperLid.position.set(0, 0.0012, 0.0);
    eyeGroup.add(upperLid);

    // Subtle dark lash rim
    const lashGeo = new THREE.TorusGeometry(0.0096, 0.0013, 5, 12, Math.PI * 0.92);
    lashGeo.rotateZ(0.04 * Math.PI);
    const lash = new THREE.Mesh(lashGeo, matHairPlain);
    lash.position.set(0, 0.0018, 0.0048);
    eyeGroup.add(lash);

    // Clearly visible softly arched dark eyebrow resting cleanly on brow contour!
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.013, 0.116, browZIn + 0.003),
      new THREE.Vector3(sx * 0.03, 0.12, browZMid + 0.004),
      new THREE.Vector3(sx * 0.047, 0.114, browZOut + 0.003),
    ]);
    const browGeo = new THREE.TubeGeometry(browCurve, 8, 0.0033, 6, false);
    const brow = new THREE.Mesh(browGeo, matHairPlain);
    head.add(brow);
  }

  // Tightly fitted modern tapered short haircut (zero helmet flare, zero poking locks!)
  const hairBaseSections = [
    { y: 0.056, z: -0.046, rx: 0.058, rz: 0.058, backBulge: 0.008, ao: 0.78 }, // tight nape taper
    { y: 0.095, z: -0.022, rx: 0.08, rz: 0.088, backBulge: 0.014, ao: 0.9 }, // tapered sides
    { y: 0.132, z: -0.012, rx: 0.084, rz: 0.098, backBulge: 0.016, ao: 0.96 }, // temple hairline
    { y: 0.165, z: -0.008, rx: 0.082, rz: 0.099, backBulge: 0.014, ao: 1.0 }, // upper volume
    { y: 0.191, z: -0.007, rx: 0.068, rz: 0.082, backBulge: 0.01, ao: 1.04 }, // crown
    { y: 0.206, z: -0.006, rx: 0.038, rz: 0.048, ao: 1.06 }, // top
  ];
  const hairCapGeo = createAnatomicalLoft(hairBaseSections, 24, {
    substeps: 2,
    deformFn: (px, py, pz, theta) => {
      const front = Math.max(0, Math.sin(theta));
      if (front > 0.2 && py < 0.156) {
        const pushUp = Math.pow((front - 0.2) / 0.8, 1.35) * 0.046;
        const pushBack = Math.pow((front - 0.2) / 0.8, 1.6) * 0.014;
        return [px, py + pushUp, pz - pushBack];
      }
      return [px, py, pz];
    },
    aoFn: (_x, y, z) => (y < 0.09 || z < -0.07 ? 0.84 : 1.0),
  });
  head.add(new THREE.Mesh(hairCapGeo, matHair));

  // Tapered sideburns framing ears snugly
  for (const sx of [-1, 1]) {
    const burnGeo = createAnatomicalLoft(
      [
        { y: 0.074, rx: 0.004, rz: 0.009, ao: 0.78 },
        { y: 0.105, rx: 0.006, rz: 0.014, ao: 0.9 },
        { y: 0.128, rx: 0.007, rz: 0.017, ao: 0.95 },
      ],
      8,
      { substeps: 1 },
    );
    const burn = new THREE.Mesh(burnGeo, matHair);
    burn.position.set(sx * 0.074, 0.0, 0.015);
    head.add(burn);
  }

  // Smooth contoured crown locks hugging hair dome cleanly (zero horns or hairline gaps!)
  const lockSpecs = [
    [[[-0.044, 0.16, 0.056], [-0.018, 0.184, 0.076], [0.018, 0.181, 0.083], [0.046, 0.163, 0.065]], 0.019, 0.01],
    [[[-0.028, 0.176, 0.034], [-0.004, 0.198, 0.06], [0.028, 0.191, 0.072], [0.052, 0.172, 0.054]], 0.019, 0.01],
    [[[-0.054, 0.174, 0.02], [-0.028, 0.2, 0.042], [0.006, 0.206, 0.058], [0.036, 0.194, 0.062]], 0.019, 0.01],
    [[[-0.048, 0.19, -0.022], [-0.014, 0.21, 0.01], [0.024, 0.206, 0.038], [0.056, 0.182, 0.024]], 0.02, 0.01],
    [[[-0.062, 0.18, -0.006], [-0.038, 0.204, 0.014], [-0.004, 0.212, 0.026], [0.032, 0.202, 0.016]], 0.019, 0.01],
    [[[-0.002, 0.199, -0.054], [0.008, 0.213, -0.014], [0.024, 0.207, 0.022], [0.044, 0.188, 0.042]], 0.019, 0.009],
    [[[-0.068, 0.166, -0.022], [-0.05, 0.191, -0.044], [-0.018, 0.199, -0.062], [0.016, 0.188, -0.068]], 0.017, 0.009],
    [[[0.068, 0.166, -0.02], [0.052, 0.191, -0.044], [0.018, 0.199, -0.064], [-0.016, 0.186, -0.068]], 0.017, 0.009],
  ];
  for (const [pts, w, th] of lockSpecs) {
    head.add(new THREE.Mesh(createHairLock(pts, w, th, 8), matHair));
  }

  // -----------------------------------------------------------------
  // Arms & Articulated Hands (+X = L, -X = R)
  // Smooth rounded shoulder, elbow, and wrist joint spheres!
  // -----------------------------------------------------------------
  function buildArm(side, sideSign) {
    const upperArm = new THREE.Group();
    upperArm.name = `UpperArm_${side}`;
    upperArm.position.set(sideSign * 0.184, 0.18, -0.006);
    chest.add(upperArm);

    // Tailored short sleeve sloping naturally from chest shoulder line (no bulbous hump!)
    const sleeveGeo = createAnatomicalLoft(
      [
        { y: -0.132, rx: 0.053, rz: 0.054, ao: 0.85 },
        { y: -0.07, rx: 0.056, rz: 0.058, ao: 0.96 },
        { y: -0.016, rx: 0.058, rz: 0.059, ao: 1.0 },
        { y: 0.02, rx: 0.047, rz: 0.049, ao: 1.0 },
        { y: 0.034, rx: 0.026, rz: 0.028, ao: 0.96 },
      ],
      18,
      { substeps: 2 },
    );
    upperArm.add(new THREE.Mesh(sleeveGeo, matPolo));

    const cuffGeo = new THREE.TorusGeometry(0.053, 0.0065, 7, 20);
    cuffGeo.rotateX(Math.PI / 2);
    paintVertexColors(cuffGeo, () => [0.92, 0.92, 0.92]);
    const cuff = new THREE.Mesh(cuffGeo, matPoloTrim);
    cuff.position.set(0, -0.13, 0);
    upperArm.add(cuff);

    const bicepGeo = createAnatomicalLoft(
      [
        { y: -0.274, rx: 0.039, rz: 0.04, ao: 0.97 },
        { y: -0.2, rx: 0.044, rz: 0.046, ao: 1.0 },
        { y: -0.134, rx: 0.045, rz: 0.046, ao: 0.82 },
      ],
      16,
      { substeps: 2, capBottom: false, capTop: false },
    );
    upperArm.add(new THREE.Mesh(bicepGeo, matSkin));

    // Smooth elbow joint cap bridging upper arm & forearm seamlessly during bend!
    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.0395, 12, 10), matSkinPlain);
    elbowCap.position.set(0, -0.274, 0);
    upperArm.add(elbowCap);

    const foreArm = new THREE.Group();
    foreArm.name = `ForeArm_${side}`;
    foreArm.position.set(0, -0.274, 0);
    upperArm.add(foreArm);

    const foreGeo = createAnatomicalLoft(
      [
        { y: -0.252, rx: 0.029, rz: 0.024, ao: 0.96 },
        { y: -0.17, rx: 0.034, rz: 0.031, ao: 0.99 },
        { y: -0.072, rx: 0.041, rz: 0.04, ao: 1.0 },
        { y: 0.004, rx: 0.0385, rz: 0.0395, ao: 0.97 },
      ],
      16,
      { substeps: 2, capBottom: false, capTop: false },
    );
    foreArm.add(new THREE.Mesh(foreGeo, matSkin));

    // Brushed-steel wristwatch on LEFT wrist (+X)
    if (side === "L") {
      const watchGroup = new THREE.Group();
      watchGroup.position.set(0, -0.214, 0);
      foreArm.add(watchGroup);

      const strapGeo = new THREE.TorusGeometry(0.03, 0.0055, 7, 18);
      strapGeo.rotateX(Math.PI / 2);
      strapGeo.scale(1.06, 1.4, 0.92);
      watchGroup.add(new THREE.Mesh(strapGeo, matBelt));

      const caseGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.008, 16);
      caseGeo.rotateZ(Math.PI / 2);
      const watchCase = new THREE.Mesh(caseGeo, matSteel);
      watchCase.position.set(0.03, 0, 0.002);
      watchGroup.add(watchCase);

      const dialGeo = new THREE.CylinderGeometry(0.0135, 0.0135, 0.009, 14);
      dialGeo.rotateZ(Math.PI / 2);
      const dial = new THREE.Mesh(dialGeo, matWatchDial);
      dial.position.set(0.0305, 0, 0.002);
      watchGroup.add(dial);
    }

    const wristCap = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), matSkinPlain);
    wristCap.position.set(0, -0.252, 0);
    foreArm.add(wristCap);

    const hand = new THREE.Group();
    hand.name = `Hand_${side}`;
    hand.position.set(0, -0.252, 0);
    foreArm.add(hand);

    const palmGeo = createAnatomicalLoft(
      [
        { y: -0.084, rx: 0.014, rz: 0.035, flatFront: 0.08, ao: 0.95 },
        { y: -0.042, rx: 0.016, rz: 0.038, ao: 1.0 },
        { y: 0.004, rx: 0.018, rz: 0.024, ao: 0.92 },
      ],
      12,
      { substeps: 2 },
    );
    hand.add(new THREE.Mesh(palmGeo, matSkin));

    const fingerSpecs = [
      { z: 0.024, len: 0.064, r: 0.007 },
      { z: 0.009, len: 0.072, r: 0.0074 },
      { z: -0.008, len: 0.066, r: 0.007 },
      { z: -0.023, len: 0.053, r: 0.0061 },
    ];
    for (const f of fingerSpecs) {
      const fCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.078, f.z),
        new THREE.Vector3(sideSign * -0.007, -0.078 - f.len * 0.52, f.z),
        new THREE.Vector3(sideSign * -0.016, -0.078 - f.len, f.z * 0.94),
      ]);
      const fGeo = new THREE.TubeGeometry(fCurve, 6, f.r, 6, false);
      paintVertexColors(fGeo, () => [0.96, 0.95, 0.95]);
      hand.add(new THREE.Mesh(fGeo, matSkin));
      const tip = new THREE.Mesh(new THREE.SphereGeometry(f.r * 0.9, 6, 5), matSkinPlain);
      tip.position.set(sideSign * -0.016, -0.078 - f.len, f.z * 0.94);
      hand.add(tip);
    }

    const thumbCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sideSign * -0.004, -0.034, 0.026),
      new THREE.Vector3(sideSign * -0.013, -0.064, 0.045),
      new THREE.Vector3(sideSign * -0.016, -0.09, 0.049),
    ]);
    const thumbGeo = new THREE.TubeGeometry(thumbCurve, 6, 0.0082, 6, false);
    paintVertexColors(thumbGeo, () => [0.98, 0.96, 0.95]);
    hand.add(new THREE.Mesh(thumbGeo, matSkin));
    const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0076, 6, 5), matSkinPlain);
    thumbTip.position.set(sideSign * -0.016, -0.09, 0.049);
    hand.add(thumbTip);

    return { upperArm, foreArm, hand };
  }

  buildArm("L", 1);
  buildArm("R", -1);

  // -----------------------------------------------------------------
  // Legs & Modern Sneakers (+X = L, -X = R)
  // Smooth hip & knee joint spheres prevent crease seams during strides!
  // -----------------------------------------------------------------
  const feet = [];
  function buildLeg(side, sideSign) {
    const thigh = new THREE.Group();
    thigh.name = `Thigh_${side}`;
    thigh.position.set(sideSign * 0.088, 0.0, -0.004);
    hips.add(thigh);

    // Smooth hip ball blending inside pelvis
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.079, 14, 12), matChinosPlain);
    hipBall.scale.set(0.95, 1.0, 1.04);
    thigh.add(hipBall);

    const thighGeo = createAnatomicalLoft(
      [
        { y: -0.422, z: 0.0, rx: 0.0595, rz: 0.0635, ao: 0.96 },
        { y: -0.31, z: 0.002, rx: 0.07, rz: 0.075, ao: 0.98 },
        { y: -0.16, z: 0.003, rx: 0.08, rz: 0.085, ao: 1.0 },
        { y: -0.02, z: -0.001, rx: 0.081, rz: 0.086, ao: 0.96 },
        { y: 0.02, z: -0.002, rx: 0.074, rz: 0.079, ao: 0.92 },
      ],
      18,
      {
        substeps: 2,
        capBottom: false,
        capTop: false,
        aoFn: (x) => (x * sideSign < -0.03 ? 0.86 : 1.0),
      },
    );
    thigh.add(new THREE.Mesh(thighGeo, matChinos));

    // Smooth knee joint cap bridging thigh & shin cleanly!
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.0595, 14, 10), matChinosPlain);
    kneeCap.position.set(0, -0.422, 0.002);
    kneeCap.scale.set(1.0, 1.0, 1.06);
    thigh.add(kneeCap);

    const shin = new THREE.Group();
    shin.name = `Shin_${side}`;
    shin.position.set(0, -0.422, 0);
    thigh.add(shin);

    const shinGeo = createAnatomicalLoft(
      [
        { y: -0.345, z: 0.0, rx: 0.044, rz: 0.046, ao: 0.86 },
        { y: -0.265, z: -0.002, rx: 0.048, rz: 0.052, ao: 0.96 },
        { y: -0.15, z: -0.006, rx: 0.057, rz: 0.063, backBulge: 0.007, ao: 1.0 },
        { y: -0.035, z: 0.0, rx: 0.057, rz: 0.06, ao: 0.98 },
        { y: 0.006, z: 0.002, rx: 0.058, rz: 0.061, ao: 0.96 },
      ],
      18,
      { substeps: 2, capBottom: false, capTop: false },
    );
    shin.add(new THREE.Mesh(shinGeo, matChinos));

    const chinoHemGeo = new THREE.TorusGeometry(0.044, 0.0065, 7, 18);
    chinoHemGeo.rotateX(Math.PI / 2);
    paintVertexColors(chinoHemGeo, () => [0.9, 0.9, 0.9]);
    const chinoHem = new THREE.Mesh(chinoHemGeo, matChinos);
    chinoHem.position.set(0, -0.343, 0);
    shin.add(chinoHem);

    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.038, 0.055, 14), matSock);
    sock.position.set(0, -0.367, 0);
    shin.add(sock);

    const foot = new THREE.Group();
    foot.name = `Foot_${side}`;
    foot.position.set(0, -0.386, 0);
    shin.add(foot);
    feet.push(foot);

    const soleShape = new THREE.Shape();
    soleShape.moveTo(0, 0.068);
    soleShape.bezierCurveTo(0.042, 0.068, 0.046, 0.02, 0.044, -0.045);
    soleShape.bezierCurveTo(0.046, -0.095, 0.051, -0.155, 0.038, -0.188);
    soleShape.bezierCurveTo(0.024, -0.214, -0.024, -0.214, -0.038, -0.188);
    soleShape.bezierCurveTo(-0.051, -0.155, -0.046, -0.095, -0.044, -0.045);
    soleShape.bezierCurveTo(-0.046, 0.02, -0.042, 0.068, 0, 0.068);

    const outsoleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.007,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    outsoleGeo.rotateX(-Math.PI / 2);
    outsoleGeo.translate(0, -0.085, 0);
    foot.add(new THREE.Mesh(outsoleGeo, matOutsole));

    const midsoleGeo = new THREE.ExtrudeGeometry(soleShape, {
      depth: 0.019,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.003,
      bevelSegments: 2,
    });
    midsoleGeo.rotateX(-Math.PI / 2);
    midsoleGeo.translate(0, -0.077, 0);
    const mp = midsoleGeo.getAttribute("position");
    for (let i = 0; i < mp.count; i++) {
      const z = mp.getZ(i);
      if (z > 0.12) mp.setY(i, mp.getY(i) + Math.pow((z - 0.12) / 0.1, 1.8) * 0.008);
    }
    midsoleGeo.computeVertexNormals();
    foot.add(new THREE.Mesh(midsoleGeo, matShoeSole));

    const upperGeo = new THREE.SphereGeometry(1, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56);
    upperGeo.scale(0.047, 0.067, 0.132);
    const up = upperGeo.getAttribute("position");
    for (let i = 0; i < up.count; i++) {
      const z = up.getZ(i);
      let y = up.getY(i);
      if (z > 0.02) y *= lerp(1.0, 0.56, clamp01((z - 0.02) / 0.11));
      else if (z < -0.04) y *= lerp(1.0, 1.12, clamp01((-z - 0.04) / 0.08));
      up.setY(i, y);
    }
    upperGeo.computeVertexNormals();
    paintVertexColors(upperGeo, (_x, y, z) => {
      const seamAO = y < 0.01 ? 0.86 : 1.0;
      const toeTint = z > 0.07 ? 0.96 : 1.0;
      return [seamAO * toeTint, seamAO * toeTint, seamAO * toeTint];
    });
    const upper = new THREE.Mesh(upperGeo, matShoeUpper);
    upper.position.set(0, -0.06, 0.068);
    foot.add(upper);

    const heelWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.046, 0.046, 14, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      matShoeSuede,
    );
    heelWrap.position.set(0, -0.035, -0.008);
    foot.add(heelWrap);

    const heelTab = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.015, 0.008), matShoeAccent);
    heelTab.position.set(0, -0.012, -0.056);
    foot.add(heelTab);

    const collarGeo = new THREE.TorusGeometry(0.039, 0.009, 7, 16);
    collarGeo.rotateX(Math.PI / 2 - 0.18);
    collarGeo.scale(1.0, 1.0, 1.18);
    paintVertexColors(collarGeo, () => [0.92, 0.92, 0.92]);
    const shoeCollar = new THREE.Mesh(collarGeo, matShoeUpper);
    shoeCollar.position.set(0, -0.002, 0.004);
    foot.add(shoeCollar);

    for (let li = 0; li < 4; li++) {
      const lz = 0.055 + li * 0.022;
      const ly = -0.006 - li * 0.008;
      const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.0032, 0.04 - li * 0.003, 3, 6), matShoeSole);
      lace.rotation.z = Math.PI / 2;
      lace.position.set(0, ly, lz);
      foot.add(lace);
    }

    return { thigh, shin, foot };
  }

  buildLeg("L", 1);
  buildLeg("R", -1);

  // Exact rest grounding -> min.y === 0.000m and height ≈ 1.74m
  root.updateMatrixWorld(true);
  const restBox = new THREE.Box3().setFromObject(root);
  const REST_HIP_Y = HIP_Y - restBox.min.y;
  hips.position.y = REST_HIP_Y;

  // -----------------------------------------------------------------
  // Build AnimationClips (5 exact names)
  // -----------------------------------------------------------------
  const it = [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1, 2.4];
  const idleClip = new THREE.AnimationClip("idle", 2.4, [
    new THREE.VectorKeyframeTrack(
      "Hips.position",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return [Math.sin(ph) * 0.004, REST_HIP_Y, 0];
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Spine.quaternion",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return qEuler(Math.sin(ph) * 0.012, 0, Math.sin(ph) * -0.008);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Chest.quaternion",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return qEuler(Math.sin(ph - 0.3) * 0.02, Math.sin(ph * 0.5) * 0.022, 0);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Head.quaternion",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return qEuler(Math.sin(ph) * 0.016, Math.sin(ph) * 0.072, 0);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "UpperArm_L.quaternion",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return qEuler(0.03 + Math.sin(ph) * 0.024, 0, 0.095 + Math.sin(ph) * 0.01);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "ForeArm_L.quaternion",
      it,
      it.flatMap((t) => qAxis(1, 0, 0, -0.14 - Math.sin((t / 2.4) * Math.PI * 2) * 0.025)),
    ),
    new THREE.QuaternionKeyframeTrack(
      "UpperArm_R.quaternion",
      it,
      it.flatMap((t) => {
        const ph = (t / 2.4) * Math.PI * 2;
        return qEuler(-0.02 - Math.sin(ph) * 0.02, 0, -0.095 - Math.sin(ph) * 0.01);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "ForeArm_R.quaternion",
      it,
      it.flatMap((t) => qAxis(1, 0, 0, -0.16 + Math.sin((t / 2.4) * Math.PI * 2) * 0.02)),
    ),
  ]);

  const wt = Array.from({ length: 13 }, (_, i) => i / 12);
  const kneeCurve = (ph) => {
    const p = ((ph % 1) + 1) % 1;
    const contact = 0.05 + 0.12 * Math.exp(-Math.pow((p - 0.12) / 0.1, 2));
    const swing = 0.62 * Math.exp(-Math.pow((p - 0.73) / 0.15, 2));
    return contact + swing;
  };
  const ankleCurve = (ph) => {
    const p = ((ph % 1) + 1) % 1;
    const heelStrike = -0.16 * Math.exp(-Math.pow(p / 0.08, 2)) - 0.16 * Math.exp(-Math.pow((p - 1) / 0.08, 2));
    const toeOff = 0.32 * Math.exp(-Math.pow((p - 0.5) / 0.12, 2));
    const swingLift = -0.08 * Math.exp(-Math.pow((p - 0.78) / 0.14, 2));
    return heelStrike + toeOff + swingLift;
  };

  const walkClip = new THREE.AnimationClip("walk", 1.0, [
    new THREE.VectorKeyframeTrack(
      "Hips.position",
      wt,
      wt.flatMap((t) => [Math.sin(t * Math.PI * 2) * 0.016, REST_HIP_Y, 0]),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Hips.quaternion",
      wt,
      wt.flatMap((t) => {
        const ph = t * Math.PI * 2;
        return qEuler(0, Math.cos(ph) * -0.072, Math.sin(ph) * 0.03);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Spine.quaternion",
      wt,
      wt.flatMap((t) => {
        const ph = t * Math.PI * 2;
        return qEuler(0.032, Math.cos(ph) * 0.052, Math.sin(ph) * -0.018);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Chest.quaternion",
      wt,
      wt.flatMap((t) => {
        const ph = t * Math.PI * 2;
        return qEuler(0.02, Math.cos(ph) * 0.08, Math.sin(ph) * -0.015);
      }),
    ),
    new THREE.QuaternionKeyframeTrack(
      "Head.quaternion",
      wt,
      wt.flatMap((t) => {
        const ph = t * Math.PI * 2;
        return qEuler(-0.035, Math.cos(ph) * -0.048, 0);
      }),
    ),
    new THREE.QuaternionKeyframeTrack("Thigh_L.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, -0.44 * Math.cos(t * Math.PI * 2) - 0.02))),
    new THREE.QuaternionKeyframeTrack("Shin_L.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, kneeCurve(t)))),
    new THREE.QuaternionKeyframeTrack("Foot_L.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, ankleCurve(t)))),
    new THREE.QuaternionKeyframeTrack("Thigh_R.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, 0.44 * Math.cos(t * Math.PI * 2) - 0.02))),
    new THREE.QuaternionKeyframeTrack("Shin_R.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, kneeCurve(t + 0.5)))),
    new THREE.QuaternionKeyframeTrack("Foot_R.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, ankleCurve(t + 0.5)))),
    new THREE.QuaternionKeyframeTrack("UpperArm_L.quaternion", wt, wt.flatMap((t) => qEuler(Math.cos(t * Math.PI * 2) * 0.34, 0, 0.095))),
    new THREE.QuaternionKeyframeTrack("ForeArm_L.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, -0.3 + Math.cos(t * Math.PI * 2) * 0.14))),
    new THREE.QuaternionKeyframeTrack("UpperArm_R.quaternion", wt, wt.flatMap((t) => qEuler(-Math.cos(t * Math.PI * 2) * 0.34, 0, -0.095))),
    new THREE.QuaternionKeyframeTrack("ForeArm_R.quaternion", wt, wt.flatMap((t) => qAxis(1, 0, 0, -0.3 - Math.cos(t * Math.PI * 2) * 0.14))),
  ]);

  const pt = [0, 0.18, 0.36, 0.46, 0.58, 0.8, 1.0];
  const pressClip = new THREE.AnimationClip("press-button", 1.0, [
    new THREE.VectorKeyframeTrack(
      "Hips.position",
      pt,
      [
        0, REST_HIP_Y, 0,
        -0.008, REST_HIP_Y, 0,
        -0.015, REST_HIP_Y, 0.006,
        -0.018, REST_HIP_Y, 0.01,
        -0.014, REST_HIP_Y, 0.006,
        -0.005, REST_HIP_Y, 0.002,
        0, REST_HIP_Y, 0,
      ],
    ),
    new THREE.QuaternionKeyframeTrack("Spine.quaternion", pt, [...qEuler(0, 0, 0), ...qEuler(0.04, 0.05, 0), ...qEuler(0.08, 0.08, 0), ...qEuler(0.1, 0.1, 0), ...qEuler(0.07, 0.08, 0), ...qEuler(0.02, 0.03, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Chest.quaternion", pt, [...qEuler(0, 0, 0), ...qEuler(0.03, 0.06, 0), ...qEuler(0.07, 0.11, 0), ...qEuler(0.09, 0.14, 0), ...qEuler(0.06, 0.1, 0), ...qEuler(0.02, 0.03, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Head.quaternion", pt, [...qEuler(0, 0, 0), ...qEuler(-0.04, -0.08, 0), ...qEuler(-0.09, -0.14, 0), ...qEuler(-0.1, -0.15, 0), ...qEuler(-0.07, -0.1, 0), ...qEuler(-0.02, -0.03, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_R.quaternion", pt, [...qEuler(0, 0, -0.09), ...qEuler(-0.56, 0.06, -0.14), ...qEuler(-1.14, 0.08, -0.14), ...qEuler(-1.26, 0.06, -0.12), ...qEuler(-1.05, 0.05, -0.13), ...qEuler(-0.36, 0.02, -0.1), ...qEuler(0, 0, -0.09)]),
    new THREE.QuaternionKeyframeTrack("ForeArm_R.quaternion", pt, [...qAxis(1, 0, 0, -0.14), ...qAxis(1, 0, 0, -0.52), ...qAxis(1, 0, 0, -0.28), ...qAxis(1, 0, 0, -0.12), ...qAxis(1, 0, 0, -0.34), ...qAxis(1, 0, 0, -0.26), ...qAxis(1, 0, 0, -0.14)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_L.quaternion", pt, [...qEuler(0, 0, 0.09), ...qEuler(0.06, 0, 0.1), ...qEuler(0.12, 0, 0.11), ...qEuler(0.14, 0, 0.11), ...qEuler(0.1, 0, 0.1), ...qEuler(0.04, 0, 0.09), ...qEuler(0, 0, 0.09)]),
  ]);

  const st = [0, 0.18, 0.36, 0.56, 0.78, 1.0];
  const stepInClip = new THREE.AnimationClip("step-in", 1.0, [
    new THREE.VectorKeyframeTrack("Hips.position", st, [0, REST_HIP_Y, 0, 0.012, REST_HIP_Y, 0, 0.014, REST_HIP_Y, 0, 0, REST_HIP_Y, 0, -0.008, REST_HIP_Y, 0, 0, REST_HIP_Y, 0]),
    new THREE.QuaternionKeyframeTrack("Spine.quaternion", st, [...qEuler(0.04, -0.04, 0), ...qEuler(0.1, -0.06, -0.02), ...qEuler(0.08, -0.02, 0), ...qEuler(0.05, 0.04, 0.02), ...qEuler(0.02, 0.02, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Thigh_L.quaternion", st, [...qAxis(1, 0, 0, -0.08), ...qAxis(1, 0, 0, -0.62), ...qAxis(1, 0, 0, -0.32), ...qAxis(1, 0, 0, 0.16), ...qAxis(1, 0, 0, 0.05), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Shin_L.quaternion", st, [...qAxis(1, 0, 0, 0.18), ...qAxis(1, 0, 0, 0.72), ...qAxis(1, 0, 0, 0.24), ...qAxis(1, 0, 0, 0.16), ...qAxis(1, 0, 0, 0.08), ...qAxis(1, 0, 0, 0.02)]),
    new THREE.QuaternionKeyframeTrack("Foot_L.quaternion", st, [...qAxis(1, 0, 0, -0.08), ...qAxis(1, 0, 0, -0.14), ...qAxis(1, 0, 0, 0.02), ...qAxis(1, 0, 0, 0.1), ...qAxis(1, 0, 0, 0.02), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Thigh_R.quaternion", st, [...qAxis(1, 0, 0, 0.08), ...qAxis(1, 0, 0, 0.22), ...qAxis(1, 0, 0, 0.16), ...qAxis(1, 0, 0, -0.38), ...qAxis(1, 0, 0, -0.14), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Shin_R.quaternion", st, [...qAxis(1, 0, 0, 0.08), ...qAxis(1, 0, 0, 0.14), ...qAxis(1, 0, 0, 0.38), ...qAxis(1, 0, 0, 0.42), ...qAxis(1, 0, 0, 0.14), ...qAxis(1, 0, 0, 0.02)]),
    new THREE.QuaternionKeyframeTrack("Foot_R.quaternion", st, [...qAxis(1, 0, 0, 0.06), ...qAxis(1, 0, 0, 0.2), ...qAxis(1, 0, 0, 0.1), ...qAxis(1, 0, 0, -0.1), ...qAxis(1, 0, 0, 0), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_L.quaternion", st, [...qEuler(0.06, 0, 0.095), ...qEuler(0.28, 0, 0.1), ...qEuler(0.14, 0, 0.1), ...qEuler(-0.18, 0, 0.095), ...qEuler(-0.08, 0, 0.09), ...qEuler(0, 0, 0.09)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_R.quaternion", st, [...qEuler(-0.06, 0, -0.095), ...qEuler(-0.32, 0, -0.1), ...qEuler(-0.16, 0, -0.1), ...qEuler(0.18, 0, -0.095), ...qEuler(0.06, 0, -0.09), ...qEuler(0, 0, -0.09)]),
  ]);

  const stepOutClip = new THREE.AnimationClip("step-out", 1.0, [
    new THREE.VectorKeyframeTrack("Hips.position", st, [0, REST_HIP_Y, 0, -0.012, REST_HIP_Y, 0, -0.014, REST_HIP_Y, 0, 0.008, REST_HIP_Y, 0, 0.005, REST_HIP_Y, 0, 0, REST_HIP_Y, 0]),
    new THREE.QuaternionKeyframeTrack("Spine.quaternion", st, [...qEuler(0.02, 0, 0), ...qEuler(0.08, 0.05, 0.015), ...qEuler(0.06, 0.06, 0), ...qEuler(0.04, -0.02, -0.015), ...qEuler(0.02, -0.01, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Head.quaternion", st, [...qEuler(0, 0, 0), ...qEuler(-0.02, 0.14, 0), ...qEuler(-0.03, 0.28, 0), ...qEuler(-0.02, 0.18, 0), ...qEuler(0, 0.06, 0), ...qEuler(0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Thigh_R.quaternion", st, [...qAxis(1, 0, 0, -0.06), ...qAxis(1, 0, 0, -0.52), ...qAxis(1, 0, 0, -0.18), ...qAxis(1, 0, 0, 0.18), ...qAxis(1, 0, 0, 0.05), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Shin_R.quaternion", st, [...qAxis(1, 0, 0, 0.14), ...qAxis(1, 0, 0, 0.56), ...qAxis(1, 0, 0, 0.18), ...qAxis(1, 0, 0, 0.16), ...qAxis(1, 0, 0, 0.06), ...qAxis(1, 0, 0, 0.02)]),
    new THREE.QuaternionKeyframeTrack("Foot_R.quaternion", st, [...qAxis(1, 0, 0, -0.06), ...qAxis(1, 0, 0, -0.16), ...qAxis(1, 0, 0, 0.02), ...qAxis(1, 0, 0, 0.12), ...qAxis(1, 0, 0, 0.02), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Thigh_L.quaternion", st, [...qAxis(1, 0, 0, 0.08), ...qAxis(1, 0, 0, 0.24), ...qAxis(1, 0, 0, 0.12), ...qAxis(1, 0, 0, -0.34), ...qAxis(1, 0, 0, -0.1), ...qAxis(1, 0, 0, 0)]),
    new THREE.QuaternionKeyframeTrack("Shin_L.quaternion", st, [...qAxis(1, 0, 0, 0.08), ...qAxis(1, 0, 0, 0.2), ...qAxis(1, 0, 0, 0.36), ...qAxis(1, 0, 0, 0.32), ...qAxis(1, 0, 0, 0.1), ...qAxis(1, 0, 0, 0.02)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_L.quaternion", st, [...qEuler(-0.04, 0, 0.09), ...qEuler(-0.26, 0, 0.095), ...qEuler(-0.1, 0, 0.095), ...qEuler(0.18, 0, 0.095), ...qEuler(0.06, 0, 0.09), ...qEuler(0, 0, 0.09)]),
    new THREE.QuaternionKeyframeTrack("UpperArm_R.quaternion", st, [...qEuler(0.04, 0, -0.09), ...qEuler(0.24, 0, -0.095), ...qEuler(0.1, 0, -0.095), ...qEuler(-0.18, 0, -0.095), ...qEuler(-0.06, 0, -0.09), ...qEuler(0, 0, -0.09)]),
  ]);

  // Automatic exact ground-contact pass: shift each keyframe's Hips.position.y so
  // the lowest shoe outsole point rests EXACTLY on y = 0.000m (zero underground sink!)
  const animations = [idleClip, walkClip, pressClip, stepInClip, stepOutClip];
  const mixer = new THREE.AnimationMixer(root);
  const footBox = new THREE.Box3();
  for (const clip of animations) {
    const hipTrack = clip.tracks.find((tr) => tr.name === "Hips.position");
    if (!hipTrack) continue;
    const action = mixer.clipAction(clip);
    action.reset();
    action.enabled = true;
    action.play();
    action.setEffectiveWeight(1);
    for (let i = 0; i < hipTrack.times.length; i++) {
      const t = hipTrack.times[i];
      action.time = t;
      mixer.update(0);
      root.updateMatrixWorld(true);
      let minY = Infinity;
      for (const f of feet) {
        footBox.setFromObject(f);
        if (footBox.min.y < minY) minY = footBox.min.y;
      }
      if (Number.isFinite(minY)) {
        hipTrack.values[i * 3 + 1] -= minY;
      }
    }
    action.stop();
  }
  mixer.uncacheRoot(root);

  // Restore exact rest pose before export
  hips.position.set(0, REST_HIP_Y, 0);
  hips.quaternion.identity();
  spine.quaternion.identity();
  chest.quaternion.identity();
  neck.quaternion.identity();
  head.quaternion.identity();
  root.traverse((o) => {
    if (o.isGroup && /^(UpperArm|ForeArm|Hand|Thigh|Shin|Foot)_/.test(o.name)) {
      o.quaternion.identity();
    }
  });
  root.updateMatrixWorld(true);
  const finalBox = new THREE.Box3().setFromObject(root);

  return {
    root,
    animations,
    restHeight: finalBox.max.y - finalBox.min.y,
    minY: finalBox.min.y,
    restHipY: REST_HIP_Y,
  };
}

const { root, animations, restHeight, minY, restHipY } = buildResidentBoy();
const exporter = new GLTFExporter();
const glb = await new Promise((resolve, reject) => {
  exporter.parse(
    root,
    (res) => resolve(res),
    (err) => reject(err),
    { binary: true, animations },
  );
});

const outPath = "public/tour/models/resident-boy.glb";
await writeFile(outPath, Buffer.from(glb));
console.log(
  `Exported ${outPath}: ${glb.byteLength} bytes (${(glb.byteLength / 1024).toFixed(1)} KB), minY=${minY.toFixed(4)}m, height=${restHeight.toFixed(3)}m, restHipY=${restHipY.toFixed(4)}m`,
);
console.log(`Clips: ${animations.map((a) => `${a.name}(${a.duration}s)`).join(", ")}`);
