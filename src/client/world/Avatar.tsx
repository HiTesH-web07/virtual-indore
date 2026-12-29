import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as THREE from 'three';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { PublicProfile } from '../../shared/types';
import { intentLabels } from '../../shared/types';

interface AvatarProps {
  profile: PublicProfile;
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  speed?: number;
  isLocal?: boolean;
  selected?: boolean;
  onSelect?: (profile: PublicProfile) => void;
}

const MODEL_MAN = '/models/avatar-man.glb';
const MODEL_WOMAN = '/models/avatar-woman.glb';
const modelCache = new Map<string, Promise<GLTF>>();
function loadModel(url: string): Promise<GLTF> {
  let cached = modelCache.get(url);
  if (!cached) {
    cached = fetch(url)
      .then((response) => response.arrayBuffer())
      .then((buffer) => new Promise<GLTF>((resolve, reject) => {
        new GLTFLoader().parse(buffer, '', resolve, reject);
      }));
    modelCache.set(url, cached);
  }
  return cached;
}

function makeLabelTexture(profile: PublicProfile): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const gradient = ctx.createLinearGradient(56, 18, 456, 100);
  gradient.addColorStop(0, 'rgba(8, 12, 24, 0.92)');
  gradient.addColorStop(1, 'rgba(30, 41, 59, 0.88)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(56, 18, 400, 82, 30);
  ctx.fill();
  ctx.strokeStyle = profile.isDemo ? 'rgba(250, 204, 21, 0.75)' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 34px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(profile.name, 266, 58, 330);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 24px Inter, system-ui, sans-serif';
  ctx.fillText(profile.verifiedCompany ? `Verified · ${profile.verifiedCompany}` : profile.isDemo ? 'Demo professional' : intentLabels[profile.intent], 266, 88, 330);
  ctx.fillStyle = profile.intent === 'do_not_disturb' ? '#fb7185' : profile.intent === 'hiring' ? '#facc15' : '#34d399';
  ctx.beginPath();
  ctx.arc(96, 59, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function Avatar({ profile, position, rotation, moving, speed = 0, isLocal, selected, onSelect }: AvatarProps) {
  const group = useRef<THREE.Group>(null);
  const selectionRing = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Vector3(...position), [position]);
  const labelKey = `${profile.id}|${profile.name}|${profile.intent}|${profile.isDemo}|${profile.verifiedCompany}`;
  const label = useMemo(() => makeLabelTexture(profile), [labelKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => label.dispose(), [label]);

  const useWoman = profile.avatar.hairStyle === 'long' || profile.avatar.hairStyle === 'bun';
  const [model, setModel] = useState<GLTF | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadModel(useWoman ? MODEL_WOMAN : MODEL_MAN)
      .then((loaded) => { if (!cancelled) setModel(loaded); })
      .catch((error) => console.error('[avatar] model failed', error));
    return () => { cancelled = true; };
  }, [useWoman]);

  const rig = useMemo(() => {
    if (!model) return null;
    const cloned = cloneSkeleton(model.scene) as THREE.Group;
    cloned.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        const mesh = object as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        const material = (mesh.material as THREE.MeshStandardMaterial).clone();
        material.color = new THREE.Color('#ffffff').lerp(new THREE.Color(profile.avatar.outfitColor), 0.18);
        mesh.material = material;
      }
    });
    const animationMixer = new THREE.AnimationMixer(cloned);
    const makeAction = (clip: THREE.AnimationClip | undefined) => {
      if (!clip) return null;
      const action = animationMixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.enabled = true;
      return action;
    };
    return {
      scene: cloned,
      mixer: animationMixer,
      actions: {
        idle: makeAction(model.animations.find((clip) => clip.name === 'parado')),
        walk: makeAction(model.animations.find((clip) => clip.name === 'andar')),
        jog: makeAction(model.animations.find((clip) => clip.name === 'correr')),
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, profile.avatar.outfitColor]);
  const scene = rig?.scene;
  const mixer = rig?.mixer;
  const actions = rig?.actions;

  const currentAction = useRef<THREE.AnimationAction | null>(null);
  useEffect(() => {
    if (!actions) return;
    const next = !moving ? actions.idle : speed > 8 ? actions.jog : actions.walk;
    if (next && next !== currentAction.current) {
      next.reset().fadeIn(0.22).play();
      currentAction.current?.fadeOut(0.22);
      currentAction.current = next;
    }
    if (actions.walk) actions.walk.timeScale = THREE.MathUtils.clamp(speed / 6.2, 0.75, 1.35);
    if (actions.jog) actions.jog.timeScale = THREE.MathUtils.clamp(speed / 10.5, 0.8, 1.25);
  }, [actions, moving, speed]);

  useEffect(() => () => {
    if (!mixer || !scene) return;
    mixer.stopAllAction();
    scene.traverse((object) => {
      if ((object as THREE.Mesh).isMesh) {
        ((object as THREE.Mesh).material as THREE.Material).dispose();
      }
    });
  }, [mixer, scene]);

  useFrame((state, delta) => {
    mixer?.update(delta);
    if (!group.current) return;
    if (isLocal) {
      group.current.position.set(position[0], position[1], position[2]);
    } else {
      group.current.position.lerp(target, 1 - Math.exp(-delta * 8));
    }
    let rotationDelta = rotation - group.current.rotation.y;
    rotationDelta = Math.atan2(Math.sin(rotationDelta), Math.cos(rotationDelta));
    group.current.rotation.y += rotationDelta * Math.min(1, delta * 10);
    if (selectionRing.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 3.2) * 0.07;
      selectionRing.current.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group
      ref={group}
      position={position}
      onClick={(event) => {
        event.stopPropagation();
        onSelect?.(profile);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
        <circleGeometry args={[0.52, 36]} />
        <meshBasicMaterial color="#0f172a" transparent opacity={0.24} depthWrite={false} />
      </mesh>
      {(isLocal || selected) && (
        <>
          <mesh ref={selectionRing} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
            <ringGeometry args={[0.5, 0.62, 56]} />
            <meshBasicMaterial color={selected ? '#facc15' : '#38bdf8'} transparent opacity={0.95} depthWrite={false} />
          </mesh>
          {selected && (
            <mesh position={[0, 1.35, 0]}>
              <cylinderGeometry args={[0.58, 0.72, 2.7, 32, 1, true]} />
              <meshBasicMaterial color="#facc15" transparent opacity={0.09} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
          )}
        </>
      )}
      {scene ? <primitive object={scene} scale={1} /> : (
        <group>
          <mesh position={[0, 1.05, 0]} castShadow>
            <capsuleGeometry args={[0.32, 0.65, 6, 14]} />
            <meshStandardMaterial color={profile.avatar.outfitColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, 1.78, 0]} castShadow>
            <sphereGeometry args={[0.27, 24, 18]} />
            <meshStandardMaterial color={profile.avatar.skinTone} roughness={0.7} />
          </mesh>
          <mesh position={[0, 1.94, -0.03]} scale={[1, 0.72, 1]} castShadow>
            <sphereGeometry args={[0.285, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
            <meshStandardMaterial color={profile.avatar.hairColor} roughness={0.85} />
          </mesh>
        </group>
      )}
      <sprite position={[0, 2.35, 0]} scale={[2.45, 0.61, 1]}>
        <spriteMaterial map={label} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

