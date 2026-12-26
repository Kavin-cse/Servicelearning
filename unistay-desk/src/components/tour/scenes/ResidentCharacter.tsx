"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { CharacterClipName } from "@/lib/tour/timeline";

export const CHARACTER_MODEL_URL = "/tour/models/resident-boy.glb";
export const REQUIRED_CHARACTER_CLIPS: readonly CharacterClipName[] = [
  "idle",
  "walk",
  "press-button",
  "step-in",
  "step-out",
];

/**
 * Loads `/tour/models/resident-boy.glb` strictly from self-hosted `/public/tour/models/`
 * (zero Draco/WASM or CDN URLs) and scrubs AnimationMixer deterministically from
 * `(clip, clipTime)` so forward/reverse scrolling always produces identical poses.
 */
export function ResidentCharacter({
  posRef,
  yawRef,
  clipRef,
  clipTimeRef,
  castShadow,
  onReady,
}: {
  posRef: React.MutableRefObject<[number, number, number]>;
  yawRef: React.MutableRefObject<number>;
  clipRef: React.MutableRefObject<CharacterClipName>;
  clipTimeRef: React.MutableRefObject<number>;
  castShadow: boolean;
  onReady?: () => void;
}) {
  const { invalidate } = useThree();
  const rootGroupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Record<string, THREE.AnimationAction>>({});
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const [modelScene, setModelScene] = useState<THREE.Object3D | null>(null);

  useEffect(() => {
    let cancelled = false;
    let loadedScene: THREE.Object3D | null = null;
    const loader = new GLTFLoader();

    loader.load(
      CHARACTER_MODEL_URL,
      (gltf) => {
        if (cancelled) return;
        const scene = gltf.scene;
        loadedScene = scene;

        const mixer = new THREE.AnimationMixer(scene);
        const actions: Record<string, THREE.AnimationAction> = {};
        for (const clip of gltf.animations) {
          const action = mixer.clipAction(clip);
          action.enabled = true;
          action.play();
          action.setEffectiveWeight(0);
          actions[clip.name] = action;
        }

        mixerRef.current = mixer;
        actionsRef.current = actions;
        setModelScene(scene);
        invalidate();
        onReadyRef.current?.();
      },
      undefined,
      () => {
        onReadyRef.current?.();
      },
    );

    return () => {
      cancelled = true;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
      actionsRef.current = {};
      loadedScene?.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material];
          for (const mat of mats) mat?.dispose();
        }
      });
    };
  }, [invalidate]);

  useEffect(() => {
    if (!modelScene) return;
    modelScene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = castShadow;
        obj.receiveShadow = false;
      }
    });
    invalidate();
  }, [modelScene, castShadow, invalidate]);

  useFrame(() => {
    if (rootGroupRef.current) {
      rootGroupRef.current.position.set(...posRef.current);
      rootGroupRef.current.rotation.y = yawRef.current;
    }

    const mixer = mixerRef.current;
    const actions = actionsRef.current;
    if (!mixer) return;

    const targetClipName = clipRef.current;
    const targetClip = actions[targetClipName] ? targetClipName : "idle";
    const t = clipTimeRef.current;

    for (const [name, action] of Object.entries(actions)) {
      if (name === targetClip) {
        const dur = Math.max(0.01, action.getClip().duration);
        const isLoop = name === "idle" || name === "walk";
        const scrubbedTime = isLoop
          ? ((t % dur) + dur) % dur
          : Math.min(dur, Math.max(0, t));
        action.setEffectiveWeight(1);
        action.time = scrubbedTime;
      } else {
        action.setEffectiveWeight(0);
      }
    }
    mixer.update(0);
  });

  return (
    <group ref={rootGroupRef}>
      {modelScene ? (
        <primitive object={modelScene} />
      ) : (
        <group>
          <mesh position={[0, 0.9, 0]}>
            <capsuleGeometry args={[0.16, 0.58, 6, 12]} />
            <meshStandardMaterial color="#1d5b4c" roughness={0.85} />
          </mesh>
          <mesh position={[0, 1.56, 0]}>
            <sphereGeometry args={[0.115, 14, 14]} />
            <meshStandardMaterial color="#b9835e" roughness={0.62} />
          </mesh>
        </group>
      )}
    </group>
  );
}
