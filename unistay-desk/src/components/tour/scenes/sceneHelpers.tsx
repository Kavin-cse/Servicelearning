"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import type { QualityTier } from "@/lib/tour/types";

export function makeLabelTexture(
  lines: string[],
  bg: string,
  fg: string,
  accent?: string,
  width = 512,
  height = 192,
  borderColor = "rgba(176, 139, 79, 0.55)",
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    if (accent) {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, 18, height);
    }
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.fillStyle = fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const step = height / (lines.length + 1);
    lines.forEach((line, idx) => {
      ctx.font =
        idx === 0
          ? "700 46px system-ui, -apple-system, Arial, sans-serif"
          : "600 30px system-ui, -apple-system, Arial, sans-serif";
      ctx.fillText(line, width / 2 + (accent ? 6 : 0), step * (idx + 1), width - 46);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function LabelPlane({
  lines,
  bg = "#ffffff",
  fg = "#111917",
  accent,
  borderColor,
  size = [0.95, 0.36],
  position,
  rotation,
}: {
  lines: string[];
  bg?: string;
  fg?: string;
  accent?: string;
  borderColor?: string;
  size?: [number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const key = lines.join("|") + bg + fg + (accent ?? "") + (borderColor ?? "");
  const tex = useMemo(
    () => makeLabelTexture(lines, bg, fg, accent, 512, 192, borderColor),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  useEffect(() => () => tex.dispose(), [tex]);

  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/**
 * Self-hosted Poly Haven CC0 HDRI environment lighting (zero external CDN requests).
 */
export function SelfHostedHdriLighting({
  qualityTier,
  onReady,
}: {
  qualityTier: QualityTier;
  onReady?: () => void;
}) {
  const { gl, scene, invalidate } = useThree();
  const readyCalled = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    let disposed = false;
    const pmrem = new THREE.PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();

    const loader = new HDRLoader();
    let envTarget: THREE.WebGLRenderTarget | null = null;

    loader.load(
      "/tour/hdri/kloofendal_daylight_1k.hdr",
      (hdrTex) => {
        if (disposed) {
          hdrTex.dispose();
          pmrem.dispose();
          return;
        }
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;
        envTarget = pmrem.fromEquirectangular(hdrTex);
        scene.environment = envTarget.texture;
        hdrTex.dispose();
        pmrem.dispose();
        invalidate();
        if (!readyCalled.current) {
          readyCalled.current = true;
          onReadyRef.current?.();
        }
      },
      undefined,
      () => {
        pmrem.dispose();
        if (!readyCalled.current) {
          readyCalled.current = true;
          onReadyRef.current?.();
        }
      },
    );

    return () => {
      disposed = true;
      if (scene.environment === envTarget?.texture) {
        scene.environment = null;
      }
      envTarget?.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    scene.environmentIntensity =
      qualityTier === "lite" ? 0.52 : qualityTier === "standard" ? 0.7 : 0.88;
    invalidate();
  }, [scene, qualityTier, invalidate]);

  return null;
}

/**
 * Golden-hour Bengaluru atmospheric sky dome shader (warm amber horizon blending
 * into soft cerulean zenith with a gentle directional sun glow).
 */
export function GoldenHourSkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          topColor: { value: new THREE.Color("#5b8fb9") },
          midColor: { value: new THREE.Color("#c8dce8") },
          horizonColor: { value: new THREE.Color("#f4dfc0") },
          sunDir: { value: new THREE.Vector3(0.45, 0.42, 0.78).normalize() },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 topColor;
          uniform vec3 midColor;
          uniform vec3 horizonColor;
          uniform vec3 sunDir;
          varying vec3 vWorldPos;
          void main() {
            vec3 d = normalize(vWorldPos);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
            sky = mix(sky, topColor, smoothstep(0.22, 0.88, h));
            float sunAmt = max(dot(d, sunDir), 0.0);
            sky += vec3(1.0, 0.9, 0.72) * pow(sunAmt, 24.0) * 0.35;
            sky += vec3(1.0, 0.97, 0.9) * pow(sunAmt, 220.0) * 0.8;
            gl_FragColor = vec4(sky, 1.0);
          }
        `,
      }),
    [],
  );

  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh material={mat}>
      <sphereGeometry args={[88, 24, 16]} />
    </mesh>
  );
}

/**
 * Direct self-hosted WebP PBR texture loader (no 4x4 canvas swap so mipmaps &
 * WebGL uploads always bind crisp 512-1024px textures immediately).
 */
export function useSafeTexture(
  url: string,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
  _fallbackHex = "#d8d4ca",
): THREE.Texture {
  const { invalidate } = useThree();
  const tex = useMemo(() => {
    const loader = new THREE.TextureLoader();
    const t = loader.load(
      url,
      () => {
        t.needsUpdate = true;
        invalidate();
      },
      undefined,
      () => {},
    );
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = anisotropy;
    return t;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, repeatX, repeatY, isColor, invalidate]);

  useEffect(() => {
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    invalidate();
  }, [tex, anisotropy, invalidate]);

  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

/**
 * Reusable rounded box mesh powered by Three.js RoundedBoxGeometry (bundled, zero deps).
 */
export function RoundedBlock({
  args,
  radius = 0.025,
  segments = 3,
  position,
  rotation,
  castShadow = false,
  receiveShadow = false,
  children,
}: {
  args: [number, number, number];
  radius?: number;
  segments?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  castShadow?: boolean;
  receiveShadow?: boolean;
  children: React.ReactNode;
}) {
  const geom = useMemo(
    () => new RoundedBoxGeometry(args[0], args[1], args[2], segments, radius),
    [args[0], args[1], args[2], radius, segments],
  );
  useEffect(() => () => geom.dispose(), [geom]);

  return (
    <mesh
      geometry={geom}
      position={position}
      rotation={rotation}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {children}
    </mesh>
  );
}

/**
 * Architectural planter box with sculpted layered foliage (no raw cones/balls).
 */
export function LushPlanter({
  position,
  size = [0.78, 0.56, 0.78],
  variant = "palm",
  potColor = "#757876",
}: {
  position: [number, number, number];
  size?: [number, number, number];
  variant?: "palm" | "bougainvillea" | "fiddle";
  potColor?: string;
}) {
  return (
    <group position={position}>
      <RoundedBlock
        args={size}
        radius={0.03}
        position={[0, size[1] / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={potColor} roughness={0.82} />
      </RoundedBlock>
      <mesh position={[0, size[1] - 0.03, 0]}>
        <boxGeometry args={[size[0] - 0.08, 0.06, size[2] - 0.08]} />
        <meshStandardMaterial color="#3c3024" roughness={0.95} />
      </mesh>
      {variant === "palm" && (
        <group position={[0, size[1], 0]}>
          {/* Graceful multi-stem Areca palm arching upward & outward */}
          {[0, 0.78, 1.57, 2.35, 3.14, 3.92, 4.71, 5.5].map((ang, i) => {
            const lean = 0.28 + (i % 3) * 0.14;
            const stemH = 0.72 + (i % 2) * 0.22;
            return (
              <group key={i} rotation={[0, ang, 0]}>
                <group rotation={[lean, 0, 0]}>
                  <mesh position={[0, stemH / 2, 0]}>
                    <cylinderGeometry args={[0.01, 0.018, stemH, 6]} />
                    <meshStandardMaterial color="#3c663a" roughness={0.78} />
                  </mesh>
                  {/* Layered arching leaf blades fanning gracefully near tip */}
                  {[-0.22, 0, 0.22].map((spread, k) => (
                    <mesh
                      key={k}
                      position={[spread * 0.3, stemH + 0.06, 0.12 + k * 0.05]}
                      rotation={[0.72 + k * 0.12, spread * 1.4, spread * 0.4]}
                      scale={[0.09, 0.016, 0.34]}
                    >
                      <sphereGeometry args={[1, 8, 5]} />
                      <meshStandardMaterial
                        color={(i + k) % 2 === 0 ? "#2f6b3e" : "#44854e"}
                        roughness={0.68}
                      />
                    </mesh>
                  ))}
                </group>
              </group>
            );
          })}
        </group>
      )}
      {variant === "fiddle" && (
        <group position={[0, size[1], 0]}>
          <mesh position={[0, 0.48, 0]}>
            <cylinderGeometry args={[0.02, 0.032, 0.96, 8]} />
            <meshStandardMaterial color="#584330" roughness={0.85} />
          </mesh>
          {[
            [0.14, 0.62, 0.06, 0.35, -0.45],
            [-0.14, 0.72, -0.05, -0.25, 0.48],
            [0.08, 0.85, -0.14, -0.45, -0.2],
            [-0.08, 0.95, 0.12, 0.38, 0.25],
            [0.18, 0.88, 0.1, 0.22, -0.58],
            [-0.12, 0.56, 0.16, 0.48, 0.32],
          ].map(([lx, ly, lz, rx, rz], idx) => (
            <mesh
              key={idx}
              position={[lx, ly, lz]}
              rotation={[rx, idx * 1.05, rz]}
              scale={[0.17, 0.025, 0.24]}
            >
              <sphereGeometry args={[1, 10, 6]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? "#285936" : "#356e43"}
                roughness={0.55}
              />
            </mesh>
          ))}
          {/* Companion snake plant leaves */}
          {[-0.2, -0.14, -0.08].map((sx, idx) => (
            <mesh
              key={`snake-${idx}`}
              position={[sx, 0.24 + idx * 0.04, 0.16]}
              rotation={[0.08, idx * 0.4, (idx - 1) * 0.14]}
              scale={[0.05, 0.28 + idx * 0.05, 0.015]}
            >
              <boxGeometry args={[1, 1, 1]} />
              <meshStandardMaterial color="#487c4b" roughness={0.62} />
            </mesh>
          ))}
        </group>
      )}
      {variant === "bougainvillea" && (
        <group position={[0, size[1], 0]}>
          {[
            [-0.18, 0.22, 0.04, "#2d613b"],
            [0.12, 0.26, -0.06, "#346e42"],
            [0.02, 0.34, 0.12, "#2f683d"],
            [-0.16, 0.38, -0.08, "#b83b6e"],
            [0.16, 0.4, 0.08, "#c8467a"],
            [0.0, 0.46, 0.02, "#a92f61"],
            [-0.08, 0.32, 0.22, "#cf4f82"],
          ].map(([bx, by, bz, col], idx) => (
            <mesh
              key={idx}
              position={[bx as number, by as number, bz as number]}
              scale={idx >= 3 ? [0.16, 0.12, 0.15] : [0.22, 0.16, 0.2]}
            >
              <dodecahedronGeometry args={[1, 1]} />
              <meshStandardMaterial color={col as string} roughness={0.78} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/**
 * Softly pleated translucent white curtain panel beside room daylight windows.
 */
export function PleatedCurtain({
  position,
  width = 0.38,
  height = 2.55,
  map,
  normalMap,
}: {
  position: [number, number, number];
  width?: number;
  height?: number;
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
}) {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(width, height, 18, 6);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const wave = Math.sin((x / width) * Math.PI * 5.0) * 0.045;
      const sway = (1 - (y + height / 2) / height) * 0.02;
      pos.setZ(i, wave + sway);
    }
    g.computeVertexNormals();
    return g;
  }, [width, height]);
  useEffect(() => () => geom.dispose(), [geom]);

  return (
    <mesh geometry={geom} position={position} rotation={[0, -Math.PI / 2, 0]}>
      <meshStandardMaterial
        map={map}
        normalMap={normalMap}
        color="#faf8f3"
        roughness={0.88}
        transparent
        opacity={0.86}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/**
 * Tall two-tone cream & walnut wardrobe matching our Bengaluru PG interiors.
 */
export function WardrobeUnit({
  position,
  rotation = [0, 0, 0],
  width = 1.28,
  height = 2.38,
  depth = 0.52,
  walnutColor = "#6e4e35",
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  height?: number;
  depth?: number;
  walnutColor?: string;
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* Recessed toe kickplate */}
      <mesh position={[0, 0.04, -0.02]}>
        <boxGeometry args={[width - 0.04, 0.08, depth - 0.04]} />
        <meshStandardMaterial color="#3c2f25" roughness={0.65} />
      </mesh>
      {/* Main walnut carcass */}
      <RoundedBlock
        args={[width, height - 0.08, depth]}
        radius={0.015}
        position={[0, 0.08 + (height - 0.08) / 2, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={walnutColor} roughness={0.56} />
      </RoundedBlock>
      {/* Cream laminate double doors + upper loft doors */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <RoundedBlock
            args={[width / 2 - 0.03, height * 0.68, 0.026]}
            radius={0.008}
            position={[side * (width / 4), 0.1 + (height * 0.68) / 2, depth / 2 + 0.01]}
          >
            <meshStandardMaterial color="#ece8df" roughness={0.44} />
          </RoundedBlock>
          <RoundedBlock
            args={[width / 2 - 0.03, height * 0.24, 0.026]}
            radius={0.008}
            position={[side * (width / 4), height - (height * 0.24) / 2 - 0.02, depth / 2 + 0.01]}
          >
            <meshStandardMaterial color="#e8e3d9" roughness={0.44} />
          </RoundedBlock>
          {/* Long brushed-steel handle */}
          <mesh position={[side * 0.06, 1.02, depth / 2 + 0.04]}>
            <cylinderGeometry args={[0.008, 0.008, 0.24, 8]} />
            <meshStandardMaterial color="#b9c0bd" metalness={0.85} roughness={0.22} />
          </mesh>
          {/* Upper loft handle */}
          <mesh position={[side * 0.06, height - 0.28, depth / 2 + 0.038]}>
            <cylinderGeometry args={[0.007, 0.007, 0.12, 8]} />
            <meshStandardMaterial color="#b9c0bd" metalness={0.85} roughness={0.22} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/**
 * Compact wooden study desk + ergonomic swivel chair for 2-sharing rooms.
 */
export function StudyDeskCorner({
  position,
  rotation = [0, 0, 0],
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <group position={position} rotation={rotation}>
      {/* Desk top */}
      <RoundedBlock args={[0.96, 0.04, 0.48]} radius={0.01} position={[0, 0.74, 0]} castShadow>
        <meshStandardMaterial color="#7a563b" roughness={0.48} />
      </RoundedBlock>
      {/* Side panel legs */}
      <mesh position={[-0.44, 0.37, 0]}>
        <boxGeometry args={[0.04, 0.74, 0.46]} />
        <meshStandardMaterial color="#684830" roughness={0.55} />
      </mesh>
      <mesh position={[0.44, 0.37, 0]}>
        <boxGeometry args={[0.04, 0.74, 0.46]} />
        <meshStandardMaterial color="#684830" roughness={0.55} />
      </mesh>
      {/* Under-desk modesty panel & drawer */}
      <mesh position={[0, 0.52, -0.2]}>
        <boxGeometry args={[0.88, 0.42, 0.025]} />
        <meshStandardMaterial color="#6c4b32" roughness={0.58} />
      </mesh>
      <RoundedBlock args={[0.3, 0.14, 0.42]} radius={0.01} position={[0.27, 0.65, 0.01]}>
        <meshStandardMaterial color="#876143" roughness={0.48} />
      </RoundedBlock>
      {/* Ergonomic office chair tucked neatly */}
      <group position={[-0.08, 0, 0.32]} rotation={[0, 0.25, 0]}>
        <mesh position={[0, 0.22, 0]}>
          <cylinderGeometry args={[0.025, 0.03, 0.44, 10]} />
          <meshStandardMaterial color="#2a2d2f" metalness={0.65} roughness={0.35} />
        </mesh>
        {[0, 1.25, 2.51, 3.77, 5.02].map((ang, i) => (
          <mesh
            key={i}
            position={[Math.cos(ang) * 0.14, 0.04, Math.sin(ang) * 0.14]}
            rotation={[0, -ang, 0]}
          >
            <boxGeometry args={[0.28, 0.025, 0.03]} />
            <meshStandardMaterial color="#2b2e30" metalness={0.5} roughness={0.4} />
          </mesh>
        ))}
        <RoundedBlock args={[0.42, 0.06, 0.4]} radius={0.02} position={[0, 0.46, 0]}>
          <meshStandardMaterial color="#585d5c" roughness={0.86} />
        </RoundedBlock>
        <RoundedBlock
          args={[0.4, 0.44, 0.05]}
          radius={0.02}
          position={[0, 0.72, 0.18]}
          rotation={[0.08, 0, 0]}
        >
          <meshStandardMaterial color="#8c8f8b" roughness={0.82} />
        </RoundedBlock>
      </group>
    </group>
  );
}
