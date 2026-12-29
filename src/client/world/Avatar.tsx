import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { PublicProfile } from '../../shared/types';
import { intentLabels } from '../../shared/types';

interface AvatarProps {
  profile: PublicProfile;
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  isLocal?: boolean;
  selected?: boolean;
  onSelect?: (profile: PublicProfile) => void;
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
  ctx.fillText(profile.isDemo ? 'Demo professional' : intentLabels[profile.intent], 266, 88, 330);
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

export function Avatar({ profile, position, rotation, moving, isLocal, selected, onSelect }: AvatarProps) {
  const group = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);
  const selectionRing = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Vector3(...position), [position]);
  const label = useMemo(() => makeLabelTexture(profile), [profile]);
  const avatar = profile.avatar;

  useFrame((state, delta) => {
    if (!group.current) return;
    if (isLocal) {
      group.current.position.set(position[0], position[1], position[2]);
    } else {
      group.current.position.lerp(target, 1 - Math.exp(-delta * 8));
    }
    let rotationDelta = rotation - group.current.rotation.y;
    rotationDelta = Math.atan2(Math.sin(rotationDelta), Math.cos(rotationDelta));
    group.current.rotation.y += rotationDelta * Math.min(1, delta * 10);

    const swing = moving ? Math.sin(state.clock.elapsedTime * 9) * 0.55 : 0;
    if (leftArm.current) leftArm.current.rotation.x = swing;
    if (rightArm.current) rightArm.current.rotation.x = -swing;
    if (leftLeg.current) leftLeg.current.rotation.x = -swing * 0.8;
    if (rightLeg.current) rightLeg.current.rotation.x = swing * 0.8;
    group.current.position.y = moving ? Math.abs(Math.sin(state.clock.elapsedTime * 9)) * 0.045 : Math.sin(state.clock.elapsedTime * 1.7) * 0.012;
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

      <group ref={leftLeg} position={[-0.17, 0.78, 0]}>
        <mesh position={[0, -0.34, 0]} castShadow>
          <capsuleGeometry args={[0.13, 0.48, 5, 10]} />
          <meshStandardMaterial color="#1f2937" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.72, 0.08]} castShadow>
          <boxGeometry args={[0.24, 0.12, 0.38]} />
          <meshStandardMaterial color="#111827" roughness={0.6} />
        </mesh>
      </group>
      <group ref={rightLeg} position={[0.17, 0.78, 0]}>
        <mesh position={[0, -0.34, 0]} castShadow>
          <capsuleGeometry args={[0.13, 0.48, 5, 10]} />
          <meshStandardMaterial color="#1f2937" roughness={0.75} />
        </mesh>
        <mesh position={[0, -0.72, 0.08]} castShadow>
          <boxGeometry args={[0.24, 0.12, 0.38]} />
          <meshStandardMaterial color="#111827" roughness={0.6} />
        </mesh>
      </group>

      <mesh position={[0, 1.18, 0]} castShadow>
        <capsuleGeometry args={[0.34, 0.52, 8, 16]} />
        <meshStandardMaterial color={avatar.outfitColor} roughness={0.62} />
      </mesh>
      <mesh position={[0, 1.2, 0.32]} castShadow>
        <boxGeometry args={[0.34, 0.58, 0.05]} />
        <meshStandardMaterial color={avatar.accentColor} roughness={0.55} />
      </mesh>
      {[-0.19, 0.19].map((x) => (
        <mesh key={x} position={[x, 1.28, 0.345]} rotation={[0, x > 0 ? -0.18 : 0.18, x > 0 ? 0.22 : -0.22]} castShadow>
          <boxGeometry args={[0.16, 0.62, 0.045]} />
          <meshStandardMaterial color={avatar.outfitColor} roughness={0.58} />
        </mesh>
      ))}
      <mesh position={[0, 0.88, 0]} castShadow>
        <cylinderGeometry args={[0.36, 0.38, 0.13, 24]} />
        <meshStandardMaterial color="#111827" roughness={0.62} />
      </mesh>
      <mesh position={[0, 0.88, 0.37]}>
        <boxGeometry args={[0.18, 0.09, 0.035]} />
        <meshStandardMaterial color="#facc15" roughness={0.32} metalness={0.55} />
      </mesh>
      <mesh position={[0, 1.58, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.17, 0.24, 16]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.7} />
      </mesh>

      <group ref={leftArm} position={[-0.43, 1.42, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <capsuleGeometry args={[0.105, 0.42, 5, 10]} />
          <meshStandardMaterial color={avatar.outfitColor} roughness={0.65} />
        </mesh>
        <mesh position={[0, -0.62, 0]} castShadow>
          <sphereGeometry args={[0.11, 16, 12]} />
          <meshStandardMaterial color={avatar.skinTone} roughness={0.7} />
        </mesh>
      </group>
      <group ref={rightArm} position={[0.43, 1.42, 0]}>
        <mesh position={[0, -0.3, 0]} castShadow>
          <capsuleGeometry args={[0.105, 0.42, 5, 10]} />
          <meshStandardMaterial color={avatar.outfitColor} roughness={0.65} />
        </mesh>
        <mesh position={[0, -0.62, 0]} castShadow>
          <sphereGeometry args={[0.11, 16, 12]} />
          <meshStandardMaterial color={avatar.skinTone} roughness={0.7} />
        </mesh>
      </group>

      <mesh position={[0, 1.82, 0]} castShadow>
        <sphereGeometry args={[0.31, 28, 22]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.68} />
      </mesh>
      {[-0.31, 0.31].map((x) => (
        <mesh key={x} position={[x, 1.82, 0]} castShadow>
          <sphereGeometry args={[0.075, 14, 10]} />
          <meshStandardMaterial color={avatar.skinTone} roughness={0.7} />
        </mesh>
      ))}
      {[-0.11, 0.11].map((x) => (
        <group key={x}>
          <mesh position={[x, 1.87, 0.295]}>
            <sphereGeometry args={[0.032, 12, 8]} />
            <meshStandardMaterial color="#111827" roughness={0.28} />
          </mesh>
          <mesh position={[x, 1.955, 0.292]} rotation={[0, 0, x > 0 ? -0.08 : 0.08]}>
            <boxGeometry args={[0.105, 0.018, 0.018]} />
            <meshStandardMaterial color={avatar.hairColor} roughness={0.8} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 1.79, 0.315]} castShadow>
        <sphereGeometry args={[0.045, 12, 8]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.66} />
      </mesh>
      <mesh position={[0, 1.695, 0.292]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.085, 0.012, 8, 20, Math.PI]} />
        <meshStandardMaterial color="#7c3f2c" roughness={0.72} />
      </mesh>
      {avatar.hairStyle !== 'bald' && (
        <mesh position={[0, avatar.hairStyle === 'bun' ? 2.02 : 1.98, -0.035]} scale={[1.02, avatar.hairStyle === 'long' ? 1.25 : 0.72, 1.02]} castShadow>
          <sphereGeometry args={[0.325, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          <meshStandardMaterial color={avatar.hairColor} roughness={0.82} />
        </mesh>
      )}
      {avatar.hairStyle === 'long' && (
        <mesh position={[0, 1.58, -0.25]} castShadow>
          <capsuleGeometry args={[0.25, 0.55, 6, 12]} />
          <meshStandardMaterial color={avatar.hairColor} roughness={0.85} />
        </mesh>
      )}
      {avatar.hairStyle === 'bun' && (
        <mesh position={[0, 2.16, -0.18]} castShadow>
          <sphereGeometry args={[0.17, 18, 14]} />
          <meshStandardMaterial color={avatar.hairColor} roughness={0.85} />
        </mesh>
      )}
      {avatar.hairStyle === 'curly' && (
        <>
          {[-0.18, 0, 0.18].map((x) => (
            <mesh key={x} position={[x, 2.08, 0]} castShadow>
              <sphereGeometry args={[0.17, 16, 12]} />
              <meshStandardMaterial color={avatar.hairColor} roughness={0.9} />
            </mesh>
          ))}
        </>
      )}

      {avatar.accessory === 'glasses' && (
        <group position={[0, 1.84, 0.29]}>
          {[-0.13, 0.13].map((x) => (
            <mesh key={x} position={[x, 0, 0]}>
              <torusGeometry args={[0.09, 0.012, 8, 24]} />
              <meshStandardMaterial color="#111827" roughness={0.35} />
            </mesh>
          ))}
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.08, 0.018, 0.018]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
        </group>
      )}
      {avatar.accessory === 'cap' && (
        <group position={[0, 2.08, 0.02]}>
          <mesh castShadow>
            <sphereGeometry args={[0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
            <meshStandardMaterial color={avatar.accentColor} roughness={0.7} />
          </mesh>
          <mesh position={[0, -0.02, 0.34]} rotation={[0.12, 0, 0]} castShadow>
            <boxGeometry args={[0.42, 0.035, 0.34]} />
            <meshStandardMaterial color={avatar.accentColor} roughness={0.7} />
          </mesh>
        </group>
      )}
      {avatar.accessory === 'bag' && (
        <mesh position={[0.48, 1.02, -0.05]} rotation={[0, 0, -0.08]} castShadow>
          <boxGeometry args={[0.34, 0.46, 0.14]} />
          <meshStandardMaterial color="#111827" roughness={0.72} />
        </mesh>
      )}

      <sprite position={[0, 2.58, 0]} scale={[2.45, 0.61, 1]}>
        <spriteMaterial map={label} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}
