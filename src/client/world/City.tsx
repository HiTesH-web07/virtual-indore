import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import rajwadaOsm from './rajwada-osm.json';

export interface Collider { minX: number; maxX: number; minZ: number; maxZ: number }
export const cityColliders: Collider[] = [];

function addCollider(x: number, z: number, width: number, depth: number) {
  cityColliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
}

interface BoxInstance {
  position: [number, number, number];
  size: [number, number, number];
  rotation?: [number, number, number];
}

function InstancedBoxes({ items, color, roughness = 0.85, metalness = 0, castShadow = true, map }: {
  items: BoxInstance[]; color: string; roughness?: number; metalness?: number; castShadow?: boolean; map?: THREE.Texture;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    items.forEach((item, index) => {
      euler.set(...(item.rotation || [0, 0, 0]));
      quaternion.setFromEuler(euler);
      matrix.compose(
        new THREE.Vector3(...item.position),
        quaternion,
        new THREE.Vector3(...item.size),
      );
      ref.current?.setMatrixAt(index, matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={castShadow} receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} map={map} roughness={roughness} metalness={metalness} />
    </instancedMesh>
  );
}

function InstancedCylinders({ items, color, roughness = 0.85, segments = 10 }: {
  items: BoxInstance[]; color: string; roughness?: number; segments?: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    items.forEach((item, index) => {
      euler.set(...(item.rotation || [0, 0, 0]));
      quaternion.setFromEuler(euler);
      matrix.compose(new THREE.Vector3(...item.position), quaternion, new THREE.Vector3(...item.size));
      ref.current?.setMatrixAt(index, matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow>
      <cylinderGeometry args={[0.5, 0.5, 1, segments]} />
      <meshStandardMaterial color={color} roughness={roughness} />
    </instancedMesh>
  );
}

function heritageTexture(kind: 'stone' | 'cream' | 'wood'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  if (kind === 'stone') {
    ctx.fillStyle = '#8b8174'; ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 52) {
      for (let x = -40; x < 512; x += 104) {
        const offset = (y / 52) % 2 ? 52 : 0;
        ctx.fillStyle = (x + y) % 3 ? 'rgba(255,255,255,0.07)' : 'rgba(45,38,30,0.1)';
        ctx.fillRect(x + offset + 3, y + 3, 98, 46);
      }
    }
    ctx.strokeStyle = 'rgba(52,45,37,0.55)'; ctx.lineWidth = 3;
    for (let y = 0; y <= 512; y += 52) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke(); }
    for (let y = 0; y < 512; y += 52) for (let x = ((y / 52) % 2) * 52; x <= 512; x += 104) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 52); ctx.stroke(); }
  } else if (kind === 'cream') {
    ctx.fillStyle = '#eadbbd'; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(122,84,45,0.055)' : 'rgba(255,255,255,0.09)';
      ctx.fillRect((i * 83) % 512, (i * 151) % 512, 3, 3);
    }
    ctx.fillStyle = 'rgba(122,84,45,0.13)';
    for (let y = 0; y < 512; y += 86) ctx.fillRect(0, y, 512, 2);
  } else {
    ctx.fillStyle = '#6d4128'; ctx.fillRect(0, 0, 512, 512);
    for (let x = 0; x < 512; x += 42) {
      ctx.fillStyle = x % 84 ? 'rgba(255,220,170,0.07)' : 'rgba(35,18,10,0.16)';
      ctx.fillRect(x, 0, 20, 512);
      ctx.fillStyle = 'rgba(35,18,10,0.5)'; ctx.fillRect(x, 0, 2, 512);
    }
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = 'rgba(45,24,13,0.18)'; ctx.beginPath();
      const x = (i * 61) % 512; ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 8, 150, x - 8, 330, x + 4, 512); ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

function buildingTexture(base: string, windowColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 256, 512);
  gradient.addColorStop(0, base);
  gradient.addColorStop(0.55, base);
  gradient.addColorStop(1, 'rgba(15,23,42,0.88)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let y = 0; y < 512; y += 42) ctx.fillRect(0, y, 256, 2);
  ctx.fillStyle = 'rgba(15,23,42,0.18)';
  for (let x = 0; x < 256; x += 52) ctx.fillRect(x, 0, 2, 512);
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 5; col++) {
      const lit = (row * 7 + col * 11) % 5 === 0;
      const x = 22 + col * 44;
      const y = 26 + row * 40;
      ctx.fillStyle = 'rgba(15,23,42,0.72)';
      ctx.fillRect(x - 3, y - 3, 32, 28);
      ctx.fillStyle = lit ? '#fde68a' : windowColor;
      ctx.globalAlpha = lit ? 0.96 : 0.82;
      ctx.fillRect(x, y, 26, 22);
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ctx.beginPath();
      ctx.moveTo(x + 3, y + 20);
      ctx.lineTo(x + 13, y + 2);
      ctx.lineTo(x + 20, y + 2);
      ctx.lineTo(x + 10, y + 20);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(15,23,42,0.55)';
      ctx.fillRect(x + 12, y, 2, 22);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function signTexture(title: string, subtitle: string, background = '#101827', foreground = '#ffffff'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 988, 220);
  ctx.fillStyle = foreground;
  ctx.textAlign = 'center';
  ctx.font = '800 76px Inter, system-ui, sans-serif';
  ctx.fillText(title, 512, 112, 900);
  ctx.fillStyle = '#facc15';
  ctx.font = '600 42px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 512, 182, 900);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

interface BuildingSpec {
  x: number; z: number; width: number; depth: number; height: number; color: string; roof: string;
}

function BuildingsInstanced({ specs, textures }: { specs: BuildingSpec[]; textures: THREE.Texture[] }) {
  const bodies = textures.map((_, textureIndex) => specs
    .filter((__, index) => index % textures.length === textureIndex)
    .map((spec) => ({ position: [spec.x, spec.height / 2, spec.z] as [number, number, number], size: [spec.width, spec.height, spec.depth] as [number, number, number] })));
  const roofs = useMemo(() => {
    const groups = new Map<string, BoxInstance[]>();
    for (const spec of specs) {
      const items = groups.get(spec.roof) || [];
      items.push({ position: [spec.x, spec.height + 0.28, spec.z], size: [spec.width + 0.5, 0.55, spec.depth + 0.5] });
      items.push({ position: [spec.x, 2.62, spec.z + spec.depth / 2 + 0.42], size: [Math.min(spec.width * 0.72, 7.5), 0.16, 1.15], rotation: [0.22, 0, 0] });
      groups.set(spec.roof, items);
    }
    return [...groups.entries()];
  }, [specs]);
  const entrances = specs.map((spec) => ({ position: [spec.x, 1.15, spec.z + spec.depth / 2 + 0.04] as [number, number, number], size: [Math.min(3.2, spec.width * 0.42), 2.3, 0.08] as [number, number, number] }));
  const signStrips = specs.map((spec) => ({ position: [spec.x, 3.15, spec.z + spec.depth / 2 + 0.07] as [number, number, number], size: [Math.min(spec.width * 0.68, 7), 0.62, 0.08] as [number, number, number] }));
  const rooftopUnits = specs.map((spec) => ({ position: [spec.x - spec.width * 0.24, spec.height + 0.95, spec.z - spec.depth * 0.18] as [number, number, number], size: [1.7, 0.8, 1.35] as [number, number, number] }));
  return (
    <group>
      {bodies.map((items, index) => <InstancedBoxes key={index} items={items} color="#ffffff" map={textures[index]} roughness={0.78} />)}
      {roofs.map(([color, items]) => <InstancedBoxes key={color} items={items} color={color} roughness={0.85} />)}
      <InstancedBoxes items={entrances} color="#0f172a" roughness={0.35} metalness={0.15} castShadow={false} />
      <InstancedBoxes items={signStrips} color="#f8fafc" roughness={0.5} castShadow={false} />
      <InstancedBoxes items={rooftopUnits} color="#94a3b8" roughness={0.62} metalness={0.28} />
    </group>
  );
}

function Sign({ position, rotationY = 0, title, subtitle = '', width = 12, background, poles = true }: {
  position: [number, number, number]; rotationY?: number; title: string; subtitle?: string; width?: number; background?: string; poles?: boolean;
}) {
  const texture = useMemo(() => signTexture(title, subtitle, background), [title, subtitle, background]);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[width, width / 4, 0.28]} />
        <meshStandardMaterial color="#111827" roughness={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.16]}>
        <planeGeometry args={[width - 0.25, width / 4 - 0.25]} />
        <meshBasicMaterial map={texture} />
      </mesh>
      {poles && [-width * 0.36, width * 0.36].map((x) => (
        <mesh key={x} position={[x, -width / 4, -0.1]} castShadow>
          <cylinderGeometry args={[0.12, 0.16, width / 2, 10]} />
          <meshStandardMaterial color="#334155" roughness={0.6} metalness={0.25} />
        </mesh>
      ))}
    </group>
  );
}


function surfaceTexture(kind: 'plaza' | 'pavement' | 'grass'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  if (kind === 'grass') {
    ctx.fillStyle = '#4d6b45';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const x = (i * 73) % 512;
      const y = (i * 149) % 512;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(190,242,100,0.16)' : 'rgba(20,83,45,0.22)';
      ctx.fillRect(x, y, 2, 7);
    }
  } else {
    ctx.fillStyle = kind === 'plaza' ? '#c49a6b' : '#7b8494';
    ctx.fillRect(0, 0, 512, 512);
    const tile = kind === 'plaza' ? 64 : 86;
    for (let y = 0; y < 512; y += tile) {
      for (let x = 0; x < 512; x += tile) {
        ctx.fillStyle = (x / tile + y / tile) % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(15,23,42,0.055)';
        ctx.fillRect(x, y, tile, tile);
        ctx.strokeStyle = kind === 'plaza' ? 'rgba(92,52,28,0.42)' : 'rgba(15,23,42,0.38)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, tile, tile);
      }
    }
    for (let i = 0; i < 1300; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
      ctx.fillRect((i * 97) % 512, (i * 181) % 512, 3, 3);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(kind === 'grass' ? 18 : 10, kind === 'grass' ? 18 : 10);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function Bench({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow><boxGeometry args={[2.4, 0.14, 0.78]} /><meshStandardMaterial color="#7c4a2d" roughness={0.82} /></mesh>
      <mesh position={[0, 0.95, -0.42]} rotation={[-0.12, 0, 0]} castShadow><boxGeometry args={[2.4, 0.48, 0.1]} /><meshStandardMaterial color="#8a5a3b" roughness={0.82} /></mesh>
      <InstancedBoxes items={[-0.95, 0.95].map((x) => ({ position: [x, 0.28, 0], size: [0.14, 0.56, 0.72] }))} color="#1f2937" roughness={0.55} metalness={0.35} />
    </group>
  );
}

function Planter({ position, color = '#db2777' }: { position: [number, number, number]; color?: string }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow><boxGeometry args={[2.2, 0.76, 1]} /><meshStandardMaterial color="#6b4a35" roughness={0.9} /></mesh>
      <mesh position={[0, 0.86, 0]} castShadow><boxGeometry args={[2.05, 0.34, 0.86]} /><meshStandardMaterial color="#2f6b3a" roughness={0.95} /></mesh>
      <mesh position={[0, 1.08, 0]}><boxGeometry args={[1.8, 0.16, 0.58]} /><meshStandardMaterial color={color} roughness={0.65} /></mesh>
    </group>
  );
}

function Hedge({ position, length = 6, rotationY = 0 }: { position: [number, number, number]; length?: number; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow><boxGeometry args={[length, 1.1, 0.9]} /><meshStandardMaterial color="#285c36" roughness={0.98} /></mesh>
      <mesh position={[0, 1.08, 0]} castShadow><boxGeometry args={[length * 0.96, 0.42, 0.72]} /><meshStandardMaterial color="#357047" roughness={0.98} /></mesh>
    </group>
  );
}

function CafeSet({ position, rotationY = 0, color = '#b45309' }: { position: [number, number, number]; rotationY?: number; color?: string }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 1.55, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 3.1, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.35} />
      </mesh>
      <mesh position={[0, 3.08, 0]} castShadow>
        <coneGeometry args={[1.75, 0.62, 24]} />
        <meshStandardMaterial color={color} roughness={0.78} />
      </mesh>
      <mesh position={[0, 0.82, 0]} castShadow>
        <cylinderGeometry args={[0.72, 0.72, 0.1, 24]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <cylinderGeometry args={[0.08, 0.12, 0.8, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.3} />
      </mesh>
      <InstancedBoxes items={[-1.05, 1.05].map((x) => ({ position: [x, 0.62, 0], size: [0.58, 0.95, 0.58] }))} color="#1f2937" roughness={0.7} />
    </group>
  );
}

function StringLights({ from, to, sag = 1.1 }: { from: [number, number, number]; to: [number, number, number]; sag?: number }) {
  const points = useMemo(() => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    return Array.from({ length: 17 }, (_, i) => {
      const t = i / 16;
      const point = start.clone().lerp(end, t);
      point.y -= Math.sin(t * Math.PI) * sag;
      return point;
    });
  }, [from, to, sag]);
  const line = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  const bulbs = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!bulbs.current) return;
    const matrix = new THREE.Matrix4();
    points.slice(1, -1).forEach((point, index) => {
      matrix.makeTranslation(point.x, point.y, point.z);
      bulbs.current?.setMatrixAt(index, matrix);
    });
    bulbs.current.instanceMatrix.needsUpdate = true;
  }, [points]);
  return (
    <group>
      <primitive object={new THREE.Line(line, new THREE.LineBasicMaterial({ color: '#1f2937', transparent: true, opacity: 0.72 }))} />
      <instancedMesh ref={bulbs} args={[undefined, undefined, 15]}>
        <sphereGeometry args={[0.11, 12, 8]} />
        <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={2.4} />
      </instancedMesh>
    </group>
  );
}

function TrafficLight({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 2.1, 0]} castShadow><cylinderGeometry args={[0.07, 0.1, 4.2, 10]} /><meshStandardMaterial color="#1f2937" roughness={0.5} metalness={0.35} /></mesh>
      <mesh position={[0, 4.35, 0]} castShadow><boxGeometry args={[0.48, 1.25, 0.42]} /><meshStandardMaterial color="#111827" roughness={0.65} /></mesh>
      {[
        ['#ef4444', 4.72, 0.35], ['#facc15', 4.35, 0.35], ['#22c55e', 3.98, 2.2],
      ].map(([color, y, intensity]) => (
        <mesh key={String(color)} position={[0, Number(y), 0.23]}>
          <circleGeometry args={[0.13, 18]} />
          <meshStandardMaterial color={String(color)} emissive={String(color)} emissiveIntensity={Number(intensity)} />
        </mesh>
      ))}
    </group>
  );
}

function Car({ position, rotationY = 0, color = '#2563eb' }: { position: [number, number, number]; rotationY?: number; color?: string }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.62, 0]} castShadow><boxGeometry args={[2.05, 0.72, 4.35]} /><meshStandardMaterial color={color} roughness={0.32} metalness={0.28} /></mesh>
      <mesh position={[0, 1.18, -0.18]} castShadow><boxGeometry args={[1.78, 0.68, 2.25]} /><meshStandardMaterial color="#172554" roughness={0.18} metalness={0.22} /></mesh>
      <InstancedCylinders items={[-0.92, 0.92].flatMap((x) => [-1.42, 1.42].map((z) => ({ position: [x, 0.38, z] as [number, number, number], size: [0.76, 0.28, 0.76] as [number, number, number], rotation: [0, 0, Math.PI / 2] as [number, number, number] })))} color="#111827" roughness={0.82} segments={16} />
      <mesh position={[0, 0.68, 2.19]}><boxGeometry args={[1.45, 0.22, 0.05]} /><meshStandardMaterial color="#fef9c3" emissive="#facc15" emissiveIntensity={1.1} /></mesh>
    </group>
  );
}

function AutoRickshaw({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.72, -0.25]} castShadow><boxGeometry args={[1.65, 0.95, 2.45]} /><meshStandardMaterial color="#15803d" roughness={0.48} metalness={0.12} /></mesh>
      <mesh position={[0, 1.55, -0.48]} castShadow><boxGeometry args={[1.62, 0.78, 1.85]} /><meshStandardMaterial color="#111827" roughness={0.72} /></mesh>
      <mesh position={[0, 0.92, 1.18]} castShadow><boxGeometry args={[1.28, 0.78, 0.72]} /><meshStandardMaterial color="#facc15" roughness={0.45} /></mesh>
      <mesh position={[0, 1.32, 0.72]} rotation={[-0.28, 0, 0]}><planeGeometry args={[1.28, 0.78]} /><meshStandardMaterial color="#bae6fd" roughness={0.16} metalness={0.18} transparent opacity={0.82} /></mesh>
      <InstancedCylinders items={[[-0.72, -0.95], [0.72, -0.95], [0, 1.28]].map(([x, z]) => ({ position: [x, 0.34, z] as [number, number, number], size: [0.68, 0.24, 0.68] as [number, number, number], rotation: [0, 0, Math.PI / 2] as [number, number, number] }))} color="#111827" roughness={0.85} segments={16} />
    </group>
  );
}

function FlagPole({ position, color = '#f97316' }: { position: [number, number, number]; color?: string }) {
  const flag = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (flag.current) flag.current.rotation.y = Math.sin(state.clock.elapsedTime * 2.2 + position[0]) * 0.18;
  });
  return (
    <group position={position}>
      <mesh position={[0, 3.4, 0]} castShadow><cylinderGeometry args={[0.055, 0.085, 6.8, 10]} /><meshStandardMaterial color="#cbd5e1" roughness={0.35} metalness={0.55} /></mesh>
      <mesh ref={flag} position={[0.78, 6.25, 0]} castShadow>
        <planeGeometry args={[1.55, 0.92, 8, 1]} />
        <meshStandardMaterial color={color} roughness={0.78} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function Clouds() {
  const group = useRef<THREE.Group>(null);
  const clouds: Array<[number, number, number, number]> = [
    [-58, 48, -78, 1.2], [-18, 54, -92, 1.5], [34, 50, -84, 1.1], [68, 56, -58, 1.35],
    [-72, 52, 22, 1.05], [72, 49, 28, 1.2], [0, 60, 72, 1.45],
  ];
  useFrame((_, delta) => {
    if (!group.current) return;
    group.current.position.x += delta * 0.55;
    if (group.current.position.x > 18) group.current.position.x = -18;
  });
  return (
    <group ref={group}>
      {clouds.map(([x, y, z, scale], index) => (
        <mesh key={index} position={[x, y, z]} scale={[scale * 1.8, scale * 0.55, scale]}>
          <sphereGeometry args={[4.8, 20, 14]} />
          <meshStandardMaterial color="#ffffff" roughness={1} transparent opacity={0.8} />
        </mesh>
      ))}
    </group>
  );
}

function DistantSkyline() {
  const buildings = useMemo<BoxInstance[]>(() => Array.from({ length: 42 }, (_, i) => {
    const angle = (i / 42) * Math.PI * 2;
    const radius = 104 + (i % 5) * 7;
    const height = 18 + ((i * 17) % 34);
    return {
      position: [Math.cos(angle) * radius, height / 2, Math.sin(angle) * radius - 8],
      size: [9 + (i % 4) * 3, height, 9 + (i % 3) * 3],
      rotation: [0, -angle, 0],
    };
  }), []);
  return (
    <group>
      <InstancedBoxes items={buildings} color="#879db2" roughness={1} castShadow={false} />
      {[-92, 92].map((x) => (
        <mesh key={x} position={[x, 7, 58]} scale={[1.7, 0.42, 0.8]}>
          <sphereGeometry args={[34, 24, 14]} />
          <meshStandardMaterial color="#5d7a5c" roughness={1} transparent opacity={0.72} />
        </mesh>
      ))}
    </group>
  );
}

function AnimatedFountainDetails() {
  const ring = useRef<THREE.Mesh>(null);
  const droplets = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!droplets.current) return;
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      matrix.makeTranslation(Math.cos(angle) * 1.45, 2.35 + (i % 3) * 0.22, Math.sin(angle) * 1.45);
      droplets.current.setMatrixAt(i, matrix);
    }
    droplets.current.instanceMatrix.needsUpdate = true;
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ring.current) {
      const scale = 1 + (t % 1.8) / 1.8 * 0.55;
      ring.current.scale.set(scale, scale, 1);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - (t % 1.8) / 1.8);
    }
    if (droplets.current) droplets.current.rotation.y = t * 0.55;
  });
  return (
    <group position={[0, 0, 18]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.86, 0]}>
        <ringGeometry args={[2.15, 2.32, 48]} />
        <meshBasicMaterial color="#e0f2fe" transparent opacity={0.45} />
      </mesh>
      <instancedMesh ref={droplets} args={[undefined, undefined, 18]}>
        <sphereGeometry args={[0.09, 10, 8]} />
        <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.55} transparent opacity={0.88} />
      </instancedMesh>
    </group>
  );
}

function PalmTree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const fronds = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (!fronds.current) return;
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      euler.set(Math.sin(angle) * 0.72, -angle, Math.cos(angle) * 0.72);
      quaternion.setFromEuler(euler);
      matrix.compose(
        new THREE.Vector3(Math.cos(angle) * 1.45, 7.15, Math.sin(angle) * 1.45),
        quaternion,
        new THREE.Vector3(1, 1, 1),
      );
      fronds.current.setMatrixAt(i, matrix);
    }
    fronds.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 3.4, 0]} rotation={[0, 0, 0.06]} castShadow>
        <cylinderGeometry args={[0.16, 0.28, 6.8, 10]} />
        <meshStandardMaterial color="#7a5a3d" roughness={0.95} />
      </mesh>
      <instancedMesh ref={fronds} args={[undefined, undefined, 9]} castShadow>
        <coneGeometry args={[0.34, 3.4, 6]} />
        <meshStandardMaterial color="#2f7d43" roughness={0.95} />
      </instancedMesh>
    </group>
  );
}

function AhilyabaiStatue() {
  return (
    <group position={[0, 0, -11.5]}>
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.6, 1.1, 3.4]} />
        <meshStandardMaterial color="#d8d2c4" roughness={0.82} />
      </mesh>
      <mesh position={[0, 1.45, 0]} castShadow>
        <boxGeometry args={[3.2, 0.75, 2.5]} />
        <meshStandardMaterial color="#f2ead8" roughness={0.78} />
      </mesh>
      {/* Seated white-marble figure, kept abstract and respectful. */}
      <mesh position={[0, 2.25, 0.15]} castShadow>
        <coneGeometry args={[0.92, 1.55, 20]} />
        <meshStandardMaterial color="#fbf7ec" roughness={0.62} />
      </mesh>
      <mesh position={[0, 3.25, 0.05]} castShadow>
        <sphereGeometry args={[0.42, 20, 14]} />
        <meshStandardMaterial color="#fbf7ec" roughness={0.62} />
      </mesh>
      <mesh position={[0, 2.78, -0.48]} rotation={[0.35, 0, 0]}>
        <torusGeometry args={[0.48, 0.075, 10, 28]} />
        <meshStandardMaterial color="#f59e0b" emissive="#b45309" emissiveIntensity={0.22} roughness={0.65} />
      </mesh>
      {[-1.45, 1.45].map((x) => [-1.05, 1.05].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, 2.75, z]} castShadow>
          <cylinderGeometry args={[0.09, 0.12, 3.7, 10]} />
          <meshStandardMaterial color="#e7ddc8" roughness={0.8} />
        </mesh>
      )))}
      <mesh position={[0, 4.85, 0]} castShadow>
        <coneGeometry args={[2.35, 1.05, 8]} />
        <meshStandardMaterial color="#f5efe0" roughness={0.78} />
      </mesh>
      <mesh position={[0, 5.65, 0]} castShadow>
        <coneGeometry args={[0.16, 0.65, 10]} />
        <meshStandardMaterial color="#b45309" roughness={0.55} metalness={0.25} />
      </mesh>
      <Sign position={[0, 1.05, -1.78]} title="DEVI AHILYABAI" subtitle="Rajwada, Indore" width={4.2} background="#7c2d12" />
    </group>
  );
}

function ElephantStatue({ position, rotationY = 0 }: { position: [number, number, number]; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.35, 0]} castShadow><boxGeometry args={[2.2, 0.7, 1.25]} /><meshStandardMaterial color="#cfc7b4" roughness={0.88} /></mesh>
      <mesh position={[0, 1.25, 0]} castShadow><sphereGeometry args={[0.82, 18, 12]} /><meshStandardMaterial color="#ddd5c2" roughness={0.88} /></mesh>
      <mesh position={[0.82, 1.35, 0]} castShadow><sphereGeometry args={[0.48, 16, 12]} /><meshStandardMaterial color="#ddd5c2" roughness={0.88} /></mesh>
      <mesh position={[1.28, 0.95, 0]} rotation={[0, 0, 0.35]} castShadow><cylinderGeometry args={[0.11, 0.16, 0.95, 10]} /><meshStandardMaterial color="#ddd5c2" roughness={0.88} /></mesh>
      {[-0.48, 0.48].map((x) => [-0.34, 0.34].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, 0.78, z]} castShadow><cylinderGeometry args={[0.16, 0.19, 0.9, 10]} /><meshStandardMaterial color="#cfc7b4" roughness={0.88} /></mesh>
      )))}
    </group>
  );
}

function Rajwada() {
  const textures = useMemo(() => ({
    stone: heritageTexture('stone'),
    cream: heritageTexture('cream'),
    wood: heritageTexture('wood'),
  }), []);

  // Seven-storey central gateway with five-storey side wings. The façade is
  // hand-modelled from Rajwada reference photos: grey stone lower floors,
  // cream upper walls, dark timber balconies/jharokhas and no generic dome.
  const facade = useMemo(() => {
    const darkOpenings: BoxInstance[] = [];
    const timberFrames: BoxInstance[] = [];
    const shutters: BoxInstance[] = [];
    const balconySlabs: BoxInstance[] = [];
    const balusters: BoxInstance[] = [];
    const columns: BoxInstance[] = [];
    const cornices: BoxInstance[] = [];
    const archTrim: BoxInstance[] = [];

    const addWindow = (x: number, y: number, width = 1.55, height = 2.25, balcony = true) => {
      timberFrames.push({ position: [x, y, -3.68], size: [width + 0.34, height + 0.34, 0.18] });
      darkOpenings.push({ position: [x, y, -3.8], size: [width, height, 0.12] });
      shutters.push({ position: [x - width * 0.27, y, -3.88], size: [width * 0.42, height * 0.9, 0.08] });
      shutters.push({ position: [x + width * 0.27, y, -3.88], size: [width * 0.42, height * 0.9, 0.08] });
      if (balcony) {
        balconySlabs.push({ position: [x, y - height / 2 - 0.28, -4.18], size: [width + 0.72, 0.18, 1.05] });
        for (let i = -2; i <= 2; i++) {
          balusters.push({ position: [x + i * (width / 4.4), y - height / 2 + 0.12, -4.62], size: [0.09, 0.68, 0.09] });
        }
        balconySlabs.push({ position: [x, y - height / 2 + 0.48, -4.62], size: [width + 0.62, 0.1, 0.1] });
      }
    };

    // Ground and first stone floors: repeated arched openings across wings.
    for (const x of [-15.6, -12.4, -9.2, 9.2, 12.4, 15.6]) {
      darkOpenings.push({ position: [x, 2.55, -3.72], size: [2.05, 5.1, 0.16] });
      archTrim.push({ position: [x, 5.28, -3.82], size: [2.45, 0.34, 0.18] });
      addWindow(x, 8.55, 1.35, 1.95, false);
    }
    // Central gateway upper floors (floors 3-7).
    for (let floor = 0; floor < 5; floor++) {
      const y = 10.1 + floor * 3.05;
      for (const x of [-4.35, 0, 4.35]) addWindow(x, y, x === 0 ? 1.85 : 1.45, 2.3, true);
      cornices.push({ position: [0, y - 1.72, -3.86], size: [13.7, 0.28, 0.42] });
    }
    // Side-wing wooden upper floors.
    for (let floor = 0; floor < 3; floor++) {
      const y = 11.65 + floor * 2.9;
      for (const x of [-15.4, -12.2, -9, 9, 12.2, 15.4]) addWindow(x, y, 1.35, 2.05, true);
    }
    for (const y of [6.85, 9.85, 17.65, 24.65]) {
      cornices.push({ position: [0, y, -3.9], size: [y > 20 ? 14.2 : 37.2, 0.42, 0.55] });
    }
    for (let i = 0; i < 13; i++) {
      const x = -16.8 + i * 2.8;
      if (Math.abs(x) < 3.4) continue;
      columns.push({ position: [x, 3.25, -4.28], size: [0.52, 6.5, 0.52] });
      timberFrames.push({ position: [x, 6.68, -4.28], size: [0.86, 0.36, 0.86] });
    }
    return { darkOpenings, timberFrames, shutters, balconySlabs, balusters, columns, cornices, archTrim };
  }, []);

  const railingPosts = useMemo<BoxInstance[]>(() => Array.from({ length: 25 }, (_, i) => ({
    position: [-16.8 + i * 1.4, 0.62, -6.4], size: [0.09, 1.24, 0.09],
  })), []);

  return (
    <group position={[0, 0, 38]}>
      {/* Side wings */}
      {[-12.25, 12.25].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 3.45, 0]} castShadow receiveShadow>
            <boxGeometry args={[11.5, 6.9, 7]} />
            <meshStandardMaterial map={textures.stone} roughness={0.96} />
          </mesh>
          <mesh position={[0, 12.25, 0]} castShadow receiveShadow>
            <boxGeometry args={[11.5, 10.7, 7]} />
            <meshStandardMaterial map={textures.cream} roughness={0.92} />
          </mesh>
          <mesh position={[0, 17.95, 0]} castShadow>
            <boxGeometry args={[12.2, 0.65, 7.8]} />
            <meshStandardMaterial color="#5d3520" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Tall seven-storey central gateway */}
      <mesh position={[0, 3.45, 0.25]} castShadow receiveShadow>
        <boxGeometry args={[13, 6.9, 7.5]} />
        <meshStandardMaterial map={textures.stone} roughness={0.96} />
      </mesh>
      <mesh position={[0, 15.75, 0.25]} castShadow receiveShadow>
        <boxGeometry args={[13, 17.7, 7.5]} />
        <meshStandardMaterial map={textures.cream} roughness={0.92} />
      </mesh>
      <mesh position={[0, 24.95, 0.25]} castShadow>
        <boxGeometry args={[14, 0.75, 8.4]} />
        <meshStandardMaterial color="#4c2a1a" roughness={0.9} />
      </mesh>
      {/* Timber screen bands behind the central balconies */}
      {[10.1, 13.15, 16.2, 19.25, 22.3].map((y) => (
        <mesh key={y} position={[0, y, -3.58]} receiveShadow>
          <planeGeometry args={[12.4, 2.72]} />
          <meshStandardMaterial map={textures.wood} roughness={0.9} />
        </mesh>
      ))}

      {/* Corner towers with small chhatris, not a central dome */}
      {[-17.6, 17.6].map((x) => (
        <group key={x} position={[x, 0, -0.4]}>
          <mesh position={[0, 4.2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.25, 2.55, 8.4, 18]} />
            <meshStandardMaterial map={textures.stone} roughness={0.96} />
          </mesh>
          <mesh position={[0, 13.2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[2.05, 2.25, 9.6, 18]} />
            <meshStandardMaterial map={textures.cream} roughness={0.92} />
          </mesh>
          <mesh position={[0, 18.35, 0]} castShadow>
            <cylinderGeometry args={[2.65, 2.65, 0.55, 18]} />
            <meshStandardMaterial color="#6b3f2a" roughness={0.9} />
          </mesh>
          {[-1.25, 1.25].map((px) => [-1.25, 1.25].map((pz) => (
            <mesh key={`${px}-${pz}`} position={[px, 19.65, pz]} castShadow>
              <cylinderGeometry args={[0.14, 0.17, 2.1, 10]} />
              <meshStandardMaterial color="#ead9b8" roughness={0.88} />
            </mesh>
          )))}
          <mesh position={[0, 21.35, 0]} castShadow>
            <coneGeometry args={[2.35, 1.55, 8]} />
            <meshStandardMaterial color="#5d3520" roughness={0.88} />
          </mesh>
          <mesh position={[0, 22.45, 0]} castShadow>
            <coneGeometry args={[0.18, 0.85, 10]} />
            <meshStandardMaterial color="#f2a541" roughness={0.45} metalness={0.35} />
          </mesh>
        </group>
      ))}

      {/* Central arched gateway recess */}
      <mesh position={[0, 3.15, -3.72]}>
        <planeGeometry args={[5.1, 6.3]} />
        <meshStandardMaterial color="#21130d" roughness={0.94} />
      </mesh>
      <mesh position={[0, 6.3, -3.74]}>
        <circleGeometry args={[2.55, 36, 0, Math.PI]} />
        <meshStandardMaterial color="#21130d" roughness={0.94} />
      </mesh>
      <mesh position={[0, 6.32, -3.9]}>
        <torusGeometry args={[2.72, 0.22, 10, 40, Math.PI]} />
        <meshStandardMaterial color="#c98a52" roughness={0.82} />
      </mesh>
      {[-2.85, 2.85].map((x) => (
        <mesh key={x} position={[x, 3.2, -3.92]} castShadow>
          <boxGeometry args={[0.55, 6.4, 0.42]} />
          <meshStandardMaterial color="#c98a52" roughness={0.86} />
        </mesh>
      ))}

      <InstancedBoxes items={facade.timberFrames} color="#4a2b1d" roughness={0.88} />
      <InstancedBoxes items={facade.darkOpenings} color="#241610" roughness={0.9} castShadow={false} />
      <InstancedBoxes items={facade.shutters} color="#7a4a2e" roughness={0.88} castShadow={false} />
      <InstancedBoxes items={facade.balconySlabs} color="#5d3520" roughness={0.9} />
      <InstancedBoxes items={facade.balusters} color="#3f2518" roughness={0.9} castShadow={false} />
      <InstancedCylinders items={facade.columns} color="#c98a52" roughness={0.88} segments={12} />
      <InstancedBoxes items={facade.cornices} color="#d6a05f" roughness={0.86} />
      <InstancedBoxes items={facade.archTrim} color="#c98a52" roughness={0.86} castShadow={false} />

      {/* Forecourt, statue, palms, elephants and red railing */}
      <mesh position={[0, 0.22, -8.2]} receiveShadow>
        <boxGeometry args={[42, 0.44, 9.5]} />
        <meshStandardMaterial color="#b7794c" roughness={0.96} />
      </mesh>
      <AhilyabaiStatue />
      <PalmTree position={[-8.5, 0, -11]} scale={1.05} />
      <PalmTree position={[8.5, 0, -11]} scale={1.05} />
      <PalmTree position={[-14, 0, -8]} scale={0.9} />
      <PalmTree position={[14, 0, -8]} scale={0.9} />
      <ElephantStatue position={[-5.2, 0, -14.5]} rotationY={0.25} />
      <ElephantStatue position={[5.2, 0, -14.5]} rotationY={Math.PI - 0.25} />
      <InstancedBoxes items={railingPosts} color="#991b1b" roughness={0.62} metalness={0.18} castShadow={false} />
      <mesh position={[0, 1.22, -6.4]}>
        <boxGeometry args={[34.2, 0.1, 0.1]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.62} metalness={0.18} />
      </mesh>

      {/* Flag above the central gateway */}
      <group position={[0, 25.25, 0]}>
        <mesh position={[0, 2.4, 0]} castShadow>
          <cylinderGeometry args={[0.055, 0.075, 4.8, 10]} />
          <meshStandardMaterial color="#e5e7eb" roughness={0.35} metalness={0.45} />
        </mesh>
        {['#f97316', '#ffffff', '#15803d'].map((color, i) => (
          <mesh key={color} position={[0.82, 4.25 - i * 0.34, 0]}>
            <planeGeometry args={[1.65, 0.34]} />
            <meshStandardMaterial color={color} roughness={0.78} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function ApolloTower() {
  const floors = [5.2, 8.7, 12.2, 15.7, 19.2];
  const columns = Array.from({ length: 11 }, (_, i) => -13.5 + i * 2.7);
  const shops = [
    ['FASHION', '#7f1d1d'], ['FOOTWEAR', '#111827'], ['ELECTRONICS', '#1d4ed8'],
    ['APOLLO TOWER', '#7f1d1d'], ['MOBILES', '#065f46'], ['CAFÉ', '#92400e'], ['GIFTS', '#6d28d9'],
  ];
  const bands = floors.map((y) => ({ position: [0, y + 1.72, 6.56] as [number, number, number], size: [31.15, 0.34, 0.16] as [number, number, number] }));
  const windows = floors.flatMap((y) => columns.map((x) => ({ position: [x, y, 6.58] as [number, number, number], size: [1.65, 2.05, 0.08] as [number, number, number] })));
  const acUnits = floors.flatMap((y) => columns.map((x) => ({ position: [x, y - 1.28, 6.76] as [number, number, number], size: [0.92, 0.48, 0.42] as [number, number, number] })));
  const barriers = Array.from({ length: 9 }, (_, i) => ({ position: [-14 + i * 3.5, 0.42, 8.4] as [number, number, number], size: [2.5, 0.84, 0.42] as [number, number, number] }));
  return (
    <group position={[0, 0, -64]}>
      {/* Real Apollo Tower is a broad white commercial complex with maroon bands, not a glass skyscraper. */}
      <mesh position={[0, 11.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[31, 23, 13]} />
        <meshStandardMaterial color="#f4f1ea" roughness={0.82} />
      </mesh>
      <mesh position={[0, 23.45, 0]} castShadow>
        <boxGeometry args={[32.2, 0.9, 14]} />
        <meshStandardMaterial color="#7f1d1d" roughness={0.78} />
      </mesh>
      <InstancedBoxes items={bands} color="#991b1b" roughness={0.74} castShadow={false} />
      <InstancedBoxes items={windows} color="#334155" roughness={0.34} metalness={0.16} castShadow={false} />
      <InstancedBoxes items={acUnits} color="#cbd5e1" roughness={0.62} metalness={0.22} />
      {/* Curved maroon-trimmed centre section above the entrance. */}
      <mesh position={[0, 22.2, 6.15]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[4.6, 4.6, 1.1, 32, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#f8f5ee" roughness={0.8} />
      </mesh>
      <mesh position={[0, 22.2, 6.78]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[4.6, 0.18, 10, 36, Math.PI]} />
        <meshStandardMaterial color="#991b1b" roughness={0.72} />
      </mesh>
      {/* Ground-floor retail frontage and central entrance arch. */}
      <mesh position={[0, 1.85, 6.58]}>
        <planeGeometry args={[30.6, 3.7]} />
        <meshStandardMaterial color="#1f2937" roughness={0.48} metalness={0.12} />
      </mesh>
      {shops.map(([label, color], i) => {
        const x = -13.2 + i * 4.4;
        if (label === 'APOLLO TOWER') return null;
        return <Sign key={label} position={[x, 3.55, 6.78]} title={label} width={3.7} background={color} poles={false} />;
      })}
      <mesh position={[0, 2.15, 6.72]}>
        <planeGeometry args={[5.2, 4.3]} />
        <meshStandardMaterial color="#0b1220" roughness={0.42} metalness={0.16} />
      </mesh>
      <mesh position={[0, 4.32, 6.78]}>
        <circleGeometry args={[2.6, 32, 0, Math.PI]} />
        <meshStandardMaterial color="#0b1220" roughness={0.42} metalness={0.16} />
      </mesh>
      <mesh position={[0, 4.35, 6.9]}>
        <torusGeometry args={[2.72, 0.17, 10, 36, Math.PI]} />
        <meshStandardMaterial color="#991b1b" roughness={0.7} />
      </mesh>
      <Sign position={[0, 6.15, 6.92]} title="APOLLO TOWER" subtitle="MG Road, Indore" width={8.8} background="#7f1d1d" poles={false} />
      <Sign position={[0, 21.1, 7.05]} title="APOLLO TOWER" width={10.5} background="#7f1d1d" poles={false} />
      {/* Street edge: parked cars and black-yellow barriers. */}
      <Car position={[-11.5, 0, 10.5]} rotationY={Math.PI / 2} color="#f8fafc" />
      <Car position={[11.5, 0, 10.5]} rotationY={-Math.PI / 2} color="#334155" />
      <InstancedBoxes items={barriers.filter((_, i) => i % 2 === 0)} color="#facc15" roughness={0.72} />
      <InstancedBoxes items={barriers.filter((_, i) => i % 2 === 1)} color="#111827" roughness={0.72} />
    </group>
  );
}

function GlassFacade({ position, size, color = '#1e3a5f', rotationY = 0 }: { position: [number, number, number]; size: [number, number, number]; color?: string; rotationY?: number }) {
  const cols = Math.max(3, Math.floor(size[0] / 2.2));
  const rows = Math.max(2, Math.floor(size[1] / 3));
  const panes: BoxInstance[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    panes.push({ position: [-size[0] / 2 + (c + 0.5) * (size[0] / cols), -size[1] / 2 + (r + 0.5) * (size[1] / rows), size[2] / 2 + 0.06], size: [size[0] / cols - 0.28, size[1] / rows - 0.34, 0.08] });
  }
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={size} />
        <meshStandardMaterial color="#e8e4da" roughness={0.82} />
      </mesh>
      <InstancedBoxes items={panes} color={color} roughness={0.22} metalness={0.28} castShadow={false} />
    </group>
  );
}

function ShopRow({ position, rotationY = 0, shops }: { position: [number, number, number]; rotationY?: number; shops: Array<[string, string]> }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {shops.map(([label, color], i) => (
        <group key={label} position={[(i - (shops.length - 1) / 2) * 4.6, 0, 0]}>
          <mesh position={[0, 1.55, 0]}>
            <planeGeometry args={[4.3, 3.1]} />
            <meshStandardMaterial color="#16202e" roughness={0.35} metalness={0.2} />
          </mesh>
          <Sign position={[0, 3.55, 0.12]} title={label} width={4.2} background={color} poles={false} />
        </group>
      ))}
    </group>
  );
}

/* Vijay Nagar Square: C21 Mall, Malhar Mega Mall, Apollo Premier glass
   volumes, the green overhead direction sign and Scheme 54 offices. */
function VijayNagar() {
  return (
    <group>
      {/* C21 Mall — broad low mall block with cinema signage, west side */}
      <group position={[-52, 0, -30]}>
        <mesh position={[0, 6, 0]} castShadow receiveShadow>
          <boxGeometry args={[14, 12, 18]} />
          <meshStandardMaterial color="#d8cfc0" roughness={0.85} />
        </mesh>
        <mesh position={[7.06, 7.5, 0]} rotation={[0, Math.PI / 2, 0]}>
          <planeGeometry args={[17, 6]} />
          <meshStandardMaterial color="#24344d" roughness={0.3} metalness={0.25} />
        </mesh>
        <Sign position={[7.25, 11.2, 0]} rotationY={Math.PI / 2} title="C21 MALL" subtitle="Vijay Nagar" width={11} background="#7c2d12" poles={false} />
        <Sign position={[7.25, 4.4, -4]} rotationY={Math.PI / 2} title="CINEMA" width={6} background="#111827" poles={false} />
        <Sign position={[7.25, 4.4, 4]} rotationY={Math.PI / 2} title="FOOD COURT" width={7} background="#065f46" poles={false} />
      </group>
      {/* Malhar Mega Mall — taller slab with vertical sign band, north side */}
      <group position={[-36, 0, -50]}>
        <mesh position={[0, 9, 0]} castShadow receiveShadow>
          <boxGeometry args={[18, 18, 10]} />
          <meshStandardMaterial color="#cfd6dd" roughness={0.82} />
        </mesh>
        <mesh position={[0, 10, 5.06]}>
          <planeGeometry args={[16.5, 12]} />
          <meshStandardMaterial color="#1d3557" roughness={0.28} metalness={0.28} />
        </mesh>
        <Sign position={[0, 17.2, 5.25]} title="MALHAR MEGA MALL" width={15} background="#1e3a8a" poles={false} />
        <Sign position={[-5, 3.4, 5.25]} title="SHOPPING" width={7} background="#9d174d" poles={false} />
        <Sign position={[5, 3.4, 5.25]} title="DINING" width={7} background="#92400e" poles={false} />
      </group>
      {/* Apollo Premier — stacked cantilevered blue-glass volumes at the square */}
      <group position={[-19, 0, -42]}>
        <GlassFacade position={[0, 5, 0]} size={[12, 10, 10]} color="#2563eb" />
        <GlassFacade position={[-1.2, 13.5, 0]} size={[13.5, 7, 11]} color="#1d4ed8" />
        <GlassFacade position={[0.8, 20.5, 0]} size={[11, 7, 10]} color="#3b82f6" />
        <Sign position={[0, 25.2, 5.4]} title="APOLLO PREMIER" subtitle="Scheme 54, Vijay Nagar" width={12} background="#0f2a4a" poles={false} />
        <ShopRow position={[0, 0, 5.25]} shops={[['CROMA', '#0f766e'], ['CAFÉ', '#7c2d12']]} />
      </group>
      {/* Scheme 54 office slabs */}
      <GlassFacade position={[-52, 11, -12]} size={[12, 22, 10]} color="#31556b" rotationY={Math.PI / 2} />
      <GlassFacade position={[-20, 8, -14]} size={[10, 16, 9]} color="#475569" />
      <Sign position={[-20, 17.2, -9.3]} title="SCHEME 54" subtitle="Offices · Vijay Nagar" width={9} background="#123c69" poles={false} />
      {/* Green overhead direction sign, as at the real square */}
      <group position={[-34, 0, -37]}>
        <InstancedCylinders items={[-7, 7].map((x) => ({ position: [x, 3.4, 0] as [number, number, number], size: [0.28, 6.8, 0.28] as [number, number, number] }))} color="#374151" roughness={0.6} segments={8} />
        <Sign position={[0, 7.6, 0]} title="VIJAY NAGAR SQUARE" subtitle="Bhawarkua · Scheme No. 54" width={16} background="#14532d" poles={false} />
      </group>
      <Car position={[-40, 0, -22]} rotationY={Math.PI / 2} color="#f8fafc" />
      <Car position={[-27, 0, -24]} rotationY={-Math.PI / 2} color="#1d4ed8" />
      <AutoRickshaw position={[-34, 0, -33]} rotationY={0.4} />
    </group>
  );
}

/* High Street Apollo, Scheme 78 / AB Road: G+2 glass retail boxes, tensile
   APOLLO canopy, sky bridge, Zudio-style anchor store, landscaped plaza. */
function HighStreetApollo() {
  return (
    <group position={[-38, 0, -62]} scale={1.35}>
      <GlassFacade position={[-9, 6, 0]} size={[13, 12, 9]} color="#17263d" />
      <GlassFacade position={[9, 6, 0]} size={[13, 12, 9]} color="#1e3a5f" />
      <Sign position={[-9, 10.6, 4.65]} title="ZUDIO" width={8} background="#111827" poles={false} />
      <Sign position={[9, 10.6, 4.65]} title="HIGH STREET" width={10} background="#f8fafc" poles={false} />
      <ShopRow position={[-9, 0, 4.65]} shops={[['SKECHERS', '#1e3a8a'], ['PINCODE', '#7c2d12']]} />
      <ShopRow position={[9, 0, 4.65]} shops={[['HALDIRAM’S', '#991b1b'], ['COFFEE', '#065f46']]} />
      {/* Sky bridge between the two retail boxes */}
      <mesh position={[0, 9.2, 1.5]} castShadow>
        <boxGeometry args={[6.5, 2.2, 3]} />
        <meshStandardMaterial color="#93c5fd" roughness={0.25} metalness={0.3} transparent opacity={0.85} />
      </mesh>
      {/* Tensile canopy with APOLLO lettering */}
      <group position={[0, 0, 10]}>
        <InstancedCylinders items={[[-6, -2.5], [6, -2.5], [-6, 2.5], [6, 2.5]].map(([x, z]) => ({ position: [x, 3.6, z] as [number, number, number], size: [0.3, 7.2, 0.3] as [number, number, number] }))} color="#f1f5f9" roughness={0.5} segments={8} />
        <mesh position={[0, 7.6, 0]} rotation={[0.16, 0, 0]} castShadow>
          <coneGeometry args={[8.5, 2.6, 4]} />
          <meshStandardMaterial color="#f5e6c8" roughness={0.85} />
        </mesh>
        <Sign position={[0, 6.4, 3.4]} title="APOLLO" subtitle="High Street · Scheme 78" width={11} background="#92400e" poles={false} />
      </group>
      <Hedge position={[0, 0, 15.5]} length={17} />
      <Planter position={[-7, 0, 13.5]} color="#db2777" />
      <Planter position={[7, 0, 13.5]} color="#ea580c" />
    </group>
  );
}

/* The Hub, Scheme 78-II near Vijay Nagar: glass showroom/office block with
   coworking and café signage. */
function TheHub() {
  return (
    <group position={[-56, 0, -52]} scale={1.3}>
      <GlassFacade position={[0, 8, 0]} size={[13, 16, 11]} color="#164e63" rotationY={Math.PI / 2} />
      <mesh position={[0, 16.6, 0]} castShadow>
        <boxGeometry args={[13.8, 1.2, 11.8]} />
        <meshStandardMaterial color="#0f2a4a" roughness={0.7} />
      </mesh>
      <Sign position={[6.85, 14.8, 0]} rotationY={Math.PI / 2} title="THE HUB" subtitle="Scheme 78-II · Vijay Nagar" width={11} background="#0f2a4a" poles={false} />
      <Sign position={[6.85, 4.2, -3]} rotationY={Math.PI / 2} title="COWORK" width={6.5} background="#b45309" poles={false} />
      <Sign position={[6.85, 4.2, 3]} rotationY={Math.PI / 2} title="THE CRUSH COFFEE" width={7.5} background="#3f2a1d" poles={false} />
      <Planter position={[8.5, 0, -4]} color="#0f766e" />
      <Planter position={[8.5, 0, 4]} color="#2563eb" />
    </group>
  );
}

/* New Palasia: mixed commercial-residential streets, curved blue-glass
   building, café rows, coaching/hostel signboards, parked bikes, wires. */
function NewPalasia() {
  const bikes: BoxInstance[] = Array.from({ length: 8 }, (_, i) => ({
    position: [24 + i * 2.6, 0.55, -11.5] as [number, number, number],
    size: [0.55, 1.1, 1.7] as [number, number, number],
    rotation: [0, 0.25, 0] as [number, number, number],
  }));
  const wirePosts: BoxInstance[] = [20, 34, 48].map((x) => ({ position: [x, 4.2, -12.5] as [number, number, number], size: [0.24, 8.4, 0.24] as [number, number, number] }));
  return (
    <group>
      {/* Curved blue-glass commercial building */}
      <group position={[52, 0, -28]}>
        <mesh position={[0, 10, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[8.5, 8.5, 20, 28, 1, false, Math.PI * 0.55, Math.PI * 0.9]} />
          <meshStandardMaterial color="#2563eb" roughness={0.24} metalness={0.3} />
        </mesh>
        <mesh position={[2.5, 10, 0]} castShadow>
          <boxGeometry args={[9, 20, 15]} />
          <meshStandardMaterial color="#e8e4da" roughness={0.85} />
        </mesh>
        <Sign position={[-6.8, 18.6, 0]} rotationY={-Math.PI / 2} title="NEW PALASIA" subtitle="MG Road side" width={11} background="#1e3a8a" poles={false} />
      </group>
      {/* Café / startup street rows */}
      <group position={[34, 0, -47]}>
        <mesh position={[0, 7.5, 0]} castShadow receiveShadow>
          <boxGeometry args={[26, 15, 10]} />
          <meshStandardMaterial color="#e6d7c3" roughness={0.88} />
        </mesh>
        <InstancedBoxes
          items={Array.from({ length: 16 }, (_, i) => ({ position: [-11 + (i % 8) * 3.1, 6 + Math.floor(i / 8) * 4.2, 5.06] as [number, number, number], size: [1.9, 2.6, 0.08] as [number, number, number] }))}
          color="#334155" roughness={0.35} metalness={0.15} castShadow={false}
        />
        <ShopRow position={[0, 0, 5.2]} shops={[['CAFÉ', '#7c2d12'], ['STARTUP HUB', '#312e81'], ['BAKERY', '#9d174d'], ['BOOKS', '#065f46']]} />
        <Sign position={[0, 14.2, 5.25]} title="PALASIA CAFÉ STREET" width={15} background="#5b2333" poles={false} />
      </group>
      {/* Coaching / hostel / PG signboard block, very New Palasia */}
      <group position={[20, 0, -30]}>
        <mesh position={[0, 8, 0]} castShadow receiveShadow>
          <boxGeometry args={[10, 16, 14]} />
          <meshStandardMaterial color="#d9c8ae" roughness={0.9} />
        </mesh>
        <InstancedBoxes
          items={Array.from({ length: 12 }, (_, i) => ({ position: [5.06, 3.5 + Math.floor(i / 3) * 3.6, -4.5 + (i % 3) * 4.5] as [number, number, number], size: [0.08, 2.2, 2.6] as [number, number, number] }))}
          color="#475569" roughness={0.4} castShadow={false}
        />
        <Sign position={[5.25, 13.8, 0]} rotationY={Math.PI / 2} title="COACHING" subtitle="Classes · New Palasia" width={9} background="#b45309" poles={false} />
        <Sign position={[5.25, 10.6, 0]} rotationY={Math.PI / 2} title="HOSTEL · PG" width={8} background="#14532d" poles={false} />
        <Sign position={[5.25, 7.4, 0]} rotationY={Math.PI / 2} title="XEROX · PRINT" width={8} background="#1d4ed8" poles={false} />
      </group>
      <GlassFacade position={[52, 8, -10]} size={[12, 16, 9]} color="#31556b" rotationY={Math.PI / 2} />
      <GlassFacade position={[22, 6.5, -14]} size={[9, 13, 8]} color="#6b4c5e" />
      {/* Parked bikes, overhead wires, black-white curb */}
      <InstancedBoxes items={bikes} color="#1f2937" roughness={0.55} metalness={0.25} />
      <InstancedBoxes items={wirePosts} color="#4b3626" roughness={0.9} />
      <StringLights from={[20, 8.2, -12.5]} to={[34, 8.2, -12.5]} sag={0.7} />
      <StringLights from={[34, 8.2, -12.5]} to={[48, 8.2, -12.5]} sag={0.7} />
      <InstancedBoxes
        items={Array.from({ length: 12 }, (_, i) => ({ position: [20 + i * 2.6, 0.28, -10.2] as [number, number, number], size: [2.4, 0.56, 0.4] as [number, number, number] })).filter((_, i) => i % 2 === 0)}
        color="#f8fafc" roughness={0.85}
      />
      <InstancedBoxes
        items={Array.from({ length: 12 }, (_, i) => ({ position: [20 + i * 2.6, 0.28, -10.2] as [number, number, number], size: [2.4, 0.56, 0.4] as [number, number, number] })).filter((_, i) => i % 2 === 1)}
        color="#111827" roughness={0.85}
      />
    </group>
  );
}

/* Real Rajwada surroundings from OpenStreetMap (ODbL): actual road layout
   (Jawahar Marg, MG Road, Sarafa Street...) and building footprints,
   compressed to city scale around the hand-modelled Rajwada landmark. */
function OsmRajwada() {
  const { buildings, roofs, roads } = useMemo(() => {
    const scale = 0.11;
    const originZ = 38;
    const palette = ['#cbb79b', '#b99f7f', '#d8c6a8', '#a98f73', '#c4a484'];
    const byColor = new Map<string, BoxInstance[]>();
    const roofs: BoxInstance[] = [];
    const roads: BoxInstance[] = [];
    for (const road of rajwadaOsm.roads) {
      for (let i = 0; i + 1 < road.p.length; i++) {
        const [x1, z1] = road.p[i];
        const [x2, z2] = road.p[i + 1];
        const mx = ((x1 + x2) / 2) * scale;
        const mz = originZ + ((z1 + z2) / 2) * scale;
        if (Math.hypot(mx, mz - 18) < 24) continue; // keep plaza clear
        const length = Math.hypot(x2 - x1, z2 - z1) * scale;
        if (length < 0.4) continue;
        roads.push({
          position: [mx, 0.045, mz],
          size: [Math.max(0.7, road.w * scale), 0.03, length + 0.4],
          rotation: [0, Math.atan2(x2 - x1, z2 - z1), 0],
        });
      }
    }
    rajwadaOsm.buildings.forEach((building, index) => {
      const xs = building.p.map((point) => point[0]);
      const zs = building.p.map((point) => point[1]);
      const cx = ((Math.min(...xs) + Math.max(...xs)) / 2) * scale;
      const cz = originZ + ((Math.min(...zs) + Math.max(...zs)) / 2) * scale;
      if (Math.hypot(cx, cz - 18) < 26) return; // plaza + landmark clear
      if (Math.abs(cx) > 66 || cz < -8 || cz > 72) return;
      const width = Math.max(1.2, (Math.max(...xs) - Math.min(...xs)) * scale);
      const depth = Math.max(1.2, (Math.max(...zs) - Math.min(...zs)) * scale);
      const height = Math.max(2.6, building.h * 0.42);
      const color = palette[index % palette.length];
      const list = byColor.get(color) ?? [];
      list.push({ position: [cx, height / 2, cz], size: [width, height, depth] });
      byColor.set(color, list);
      roofs.push({ position: [cx, height + 0.14, cz], size: [width + 0.24, 0.28, depth + 0.24] });
      addCollider(cx, cz, width, depth);
    });
    return { buildings: byColor, roofs, roads };
  }, []);
  return (
    <group>
      <InstancedBoxes items={roads} color="#2b3242" roughness={0.94} castShadow={false} />
      {[...buildings.entries()].map(([color, items]) => (
        <InstancedBoxes key={color} items={items} color={color} roughness={0.92} />
      ))}
      <InstancedBoxes items={roofs} color="#6b4a35" roughness={0.9} />
    </group>
  );
}


function PortalRings() {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.rotation.y = clock.elapsedTime * 0.25;
  });
  const spawns: Array<[number, number]> = [[0, 9.5], [-34, -19], [34, -15], [0, -47], [-38, -51], [-44, -43]];
  return (
    <group>
      {spawns.map(([x, z]) => (
        <group key={`${x}-${z}`} position={[x, 0.06, z]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[2.1, 2.45, 48]} />
            <meshBasicMaterial color="#f59e0b" transparent opacity={0.85} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <circleGeometry args={[2.1, 48]} />
            <meshBasicMaterial color="#fbbf24" transparent opacity={0.14} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* Indore street life: Sarafa night-market stalls, poha-jalebi carts,
   Hindi signboards — the details that make it feel like Indore. */
function FoodStall({ position, rotationY = 0, title, subtitle, color }: {
  position: [number, number, number]; rotationY?: number; title: string; subtitle: string; color: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[3.2, 1.1, 1.6]} />
        <meshStandardMaterial color="#8a5a3b" roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.16, 0]}>
        <boxGeometry args={[3.4, 0.1, 1.8]} />
        <meshStandardMaterial color="#d6c7a8" roughness={0.7} />
      </mesh>
      {[-1.45, 1.45].map((x) => (
        <mesh key={x} position={[x, 1.7, -0.7]}>
          <cylinderGeometry args={[0.05, 0.05, 2.3, 8]} />
          <meshStandardMaterial color="#475569" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 2.95, 0]} rotation={[0.18, 0, 0]} castShadow>
        <boxGeometry args={[3.8, 0.08, 2.3]} />
        <meshStandardMaterial color={color} roughness={0.8} />
      </mesh>
      {[-1, -0.33, 0.33, 1].map((x) => (
        <mesh key={x} position={[x, 1.38, 0.45]}>
          <cylinderGeometry args={[0.3, 0.34, 0.34, 14]} />
          <meshStandardMaterial color="#c0c8d4" metalness={0.65} roughness={0.35} />
        </mesh>
      ))}
      <Sign position={[0, 2.35, 0.95]} title={title} subtitle={subtitle} width={3.4} background={color} poles={false} />
      <pointLight position={[0, 2.4, 0.8]} intensity={6} distance={7} color="#ffd9a0" />
    </group>
  );
}

function StreetLife() {
  return (
    <group>
      {/* Sarafa night market row, east of Rajwada plaza */}
      <FoodStall position={[17, 0, 14]} rotationY={-Math.PI / 2} title="सराफा चौपाटी" subtitle="Sarafa Night Market" color="#b91c1c" />
      <FoodStall position={[17, 0, 20]} rotationY={-Math.PI / 2} title="पोहा जलेबी" subtitle="Indore Breakfast" color="#d97706" />
      <FoodStall position={[17, 0, 26]} rotationY={-Math.PI / 2} title="गराडू चाट" subtitle="Sarafa Special" color="#15803d" />
      <FoodStall position={[-17, 0, 17]} rotationY={Math.PI / 2} title="शिकंजी" subtitle="Rajwada Chowk" color="#0369a1" />
      <FoodStall position={[-17, 0, 23]} rotationY={Math.PI / 2} title="भुट्टे का कीस" subtitle="Indori Street Food" color="#a16207" />
      {/* Vijay Nagar square chai / snacks */}
      <FoodStall position={[-27, 0, -24]} rotationY={0.5} title="चाय सुट्टा" subtitle="Vijay Nagar Square" color="#7c2d12" />
      <FoodStall position={[-41, 0, -24]} rotationY={-0.5} title="मोमोज़" subtitle="Scheme 54" color="#9d174d" />
      {/* New Palasia cafe street carts */}
      <FoodStall position={[27, 0, -20]} rotationY={0.4} title="कॉफ़ी" subtitle="New Palasia" color="#44403c" />
      <FoodStall position={[41, 0, -20]} rotationY={-0.4} title="सैंडविच" subtitle="Palasia Café Street" color="#065f46" />
      {/* Hindi district signboards */}
      <Sign position={[10, 5.2, 4]} title="राजवाड़ा" subtitle="Rajwada · Indore" width={9} background="#7c2d12" />
      <Sign position={[-34, 5.2, -12]} title="विजय नगर" subtitle="Vijay Nagar" width={9} background="#14532d" />
      <Sign position={[34, 5.2, -9]} title="न्यू पलासिया" subtitle="New Palasia" width={9} background="#831843" />
    </group>
  );
}

export function City({ quality = 'high' }: { quality?: 'low' | 'high' }) {
  const surfaces = useMemo(() => ({
    plaza: surfaceTexture('plaza'),
    pavement: surfaceTexture('pavement'),
    grass: surfaceTexture('grass'),
  }), []);
  const textures = useMemo(() => [
    buildingTexture('#475569', '#bfdbfe'),
    buildingTexture('#7c5a43', '#fde68a'),
    buildingTexture('#31556b', '#a5f3fc'),
    buildingTexture('#6b4c5e', '#fbcfe8'),
    buildingTexture('#59624f', '#d9f99d'),
  ], []);

  const buildings = useMemo<BuildingSpec[]>(() => {
    cityColliders.length = 0;
    addCollider(0, 38, 38, 9);
    addCollider(0, -64, 33, 15);
    const specs: BuildingSpec[] = [];
    const palettes = [
      ['#475569', '#1e293b'], ['#7c5a43', '#4a2f22'], ['#31556b', '#173243'],
      ['#6b4c5e', '#3f2a37'], ['#59624f', '#33402d'],
    ];
    const add = (x: number, z: number, width: number, depth: number, height: number, index: number) => {
      const [color, roof] = palettes[index % palettes.length];
      specs.push({ x, z, width, depth, height, color, roof });
      addCollider(x, z, width, depth);
    };

    // Landmark districts (hand-modelled components below).
    addCollider(-52, -30, 14, 18);   // C21 Mall
    addCollider(-36, -50, 18, 10);   // Malhar Mega Mall
    addCollider(-19, -42, 14, 12);   // Apollo Premier
    addCollider(-52, -12, 12, 10);
    addCollider(-20, -14, 10, 9);
    addCollider(-47, -62, 13, 9);    // High Street Apollo west box
    addCollider(-29, -62, 13, 9);    // High Street Apollo east box
    addCollider(-56, -52, 13, 11);   // The Hub
    addCollider(52, -28, 16, 17);    // New Palasia curved glass
    addCollider(34, -47, 26, 10);    // Palasia cafe street
    addCollider(20, -30, 10, 14);    // coaching/hostel block
    addCollider(52, -10, 12, 9);
    addCollider(22, -14, 9, 8);
    // Street props: character must not walk through vehicles/stalls/furniture.
    const car = (x: number, z: number, sideways = false) => addCollider(x, z, sideways ? 4.4 : 2.2, sideways ? 2.2 : 4.4);
    const auto = (x: number, z: number, sideways = false) => addCollider(x, z, sideways ? 3.2 : 1.8, sideways ? 1.8 : 3.2);
    car(-11.5, 10.5, true); car(11.5, 10.5, true);
    car(-40, -22, true); car(-27, -24, true); auto(-34, -33);
    car(-3.6, -18); car(3.6, -34); car(-28, -1.2, true); car(30, -6.8, true);
    auto(3.7, 8); auto(-18, -6.7, true); auto(18, -1.3, true);
    const stall = (x: number, z: number, sideways = false) => addCollider(x, z, sideways ? 2.2 : 3.6, sideways ? 3.6 : 2.2);
    stall(17, 14, true); stall(17, 20, true); stall(17, 26, true); stall(-17, 17, true); stall(-17, 23, true);
    stall(-27, -24); stall(-41, -24); stall(27, -20); stall(41, -20);
    const bench = (x: number, z: number, sideways = false) => addCollider(x, z, sideways ? 1 : 2.6, sideways ? 2.6 : 1);
    bench(-11, 20, true); bench(11, 20, true); bench(-8, 29); bench(8, 29);
    bench(-34, -18); bench(-28, -38, true); bench(-10, -50, true); bench(10, -50, true);
    const planter = (x: number, z: number) => addCollider(x, z, 3.2, 1.6);
    planter(-7, 13.5); planter(7, 13.5); planter(8.5, -4); planter(8.5, 4);
    planter(-15, 15); planter(15, 15); planter(-15, 24); planter(15, 24);
    planter(-42, -18); planter(-26, -18); planter(23, -24); planter(45, -24);
    planter(-7, -55); planter(7, -55);


    return specs;
  }, []);

  const trees: Array<[number, number, number]> = [
    [-16, 0, 27], [16, 0, 27], [-17, 0, 8], [17, 0, 8], [-13, 0, -8], [13, 0, -8],
    [-13, 0, -38], [13, 0, -38], [-58, 0, -22], [58, 0, -22], [-58, 0, 18], [58, 0, 18],
    [-24, 0, 18], [24, 0, 18], [-8, 0, -55], [8, 0, -55],
  ];
  const lamps: Array<[number, number, number]> = [
    [-9, 0, 28], [9, 0, 28], [-9, 0, 2], [9, 0, 2], [-9, 0, -24], [9, 0, -24],
    [-24, 0, -6], [24, 0, -6], [-44, 0, -6], [44, 0, -6],
  ];

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, -8]} receiveShadow>
        <planeGeometry args={[190, 190]} />
        <meshStandardMaterial map={surfaces.grass} color="#9db38f" roughness={1} />
      </mesh>

      {/* District ground pads */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 20]} receiveShadow>
        <circleGeometry args={[25, 64]} />
        <meshStandardMaterial map={surfaces.plaza} color="#e7c39a" roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-36, 0.015, -29]} receiveShadow>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial map={surfaces.pavement} color="#aeb9c8" roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[36, 0.015, -28]} receiveShadow>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial map={surfaces.plaza} color="#cdb59a" roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, -52]} receiveShadow>
        <circleGeometry args={[18, 56]} />
        <meshStandardMaterial map={surfaces.pavement} color="#93a4ba" roughness={0.96} />
      </mesh>

      {/* Roads */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, -12]} receiveShadow>
        <planeGeometry args={[15, 112]} />
        <meshStandardMaterial color="#202938" roughness={0.92} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, -4]} receiveShadow>
        <planeGeometry args={[126, 13]} />
        <meshStandardMaterial color="#202938" roughness={0.92} />
      </mesh>
      <InstancedBoxes
        items={[
          ...Array.from({ length: 18 }, (_, i) => ({ position: [0, 0.055, -58 + i * 7] as [number, number, number], size: [0.32, 0.02, 3.4] as [number, number, number] })),
          ...Array.from({ length: 18 }, (_, i) => ({ position: [-60 + i * 7, 0.056, -4] as [number, number, number], size: [3.4, 0.02, 0.32] as [number, number, number] })),
          ...Array.from({ length: 7 }, (_, i) => ({ position: [-5.4 + i * 1.8, 0.075, 1.8] as [number, number, number], size: [0.95, 0.02, 3.4] as [number, number, number] })),
          ...Array.from({ length: 7 }, (_, i) => ({ position: [11.8, 0.076, -8.4 + i * 2.8] as [number, number, number], size: [3.4, 0.02, 0.95] as [number, number, number] })),
        ]}
        color="#f8fafc" roughness={0.9} castShadow={false}
      />

      {/* Sidewalks and curbs */}
      <InstancedBoxes
        items={[
          ...[-8.6, 8.6].map((x) => ({ position: [x, 0.065, -12] as [number, number, number], size: [2.2, 0.03, 112] as [number, number, number] })),
          ...[-11.6, 3.6].map((z) => ({ position: [0, 0.066, z] as [number, number, number], size: [126, 0.03, 2.2] as [number, number, number] })),
        ]}
        color="#c3cad4" map={surfaces.pavement} roughness={0.96} castShadow={false}
      />

      <PortalRings />
      <StreetLife />
      <OsmRajwada />
      <Rajwada />
      <ApolloTower />
      <VijayNagar />
      <HighStreetApollo />
      <TheHub />
      <NewPalasia />
      <BuildingsInstanced specs={buildings} textures={textures} />

      <Sign position={[-34, 6.5, -56]} title="VIJAY NAGAR" subtitle="Corporate District · Referral Hour" width={15} background="#123c69" />
      <Sign position={[34, 6.5, -56]} title="NEW PALASIA" subtitle="Startups · Cafés · Collaborators" width={15} background="#5b2333" />
      <Sign position={[-15, 5.8, -43]} rotationY={0.45} title="HIRING BOARD" subtitle="Open roles across Indore" width={11} background="#14532d" />
      <Sign position={[15, 5.8, -43]} rotationY={-0.45} title="NETWORKING" subtitle="Meet · Connect · Grow" width={11} background="#312e81" />

      <InstancedCylinders items={trees.map(([x, , z], index) => { const scale = 0.9 + (index % 3) * 0.14; return { position: [x, 0.9 * scale, z] as [number, number, number], size: [0.36 * scale, 1.8 * scale, 0.36 * scale] as [number, number, number] }; })} color="#5b3a29" roughness={0.9} segments={8} />
      <InstancedBoxes items={trees.map(([x, , z], index) => { const scale = 0.9 + (index % 3) * 0.14; return { position: [x, 2.35 * scale, z] as [number, number, number], size: [2.1 * scale, 2.1 * scale, 2.1 * scale] as [number, number, number], rotation: [0, index * 0.7, 0] as [number, number, number] }; })} color="#2f6b3a" roughness={0.95} />
      <InstancedCylinders items={lamps.map(([x, , z]) => ({ position: [x, 2.2, z] as [number, number, number], size: [0.16, 4.4, 0.16] as [number, number, number] }))} color="#1f2937" roughness={0.55} segments={8} />
      <InstancedBoxes items={lamps.map(([x, , z]) => ({ position: [x, 4.55, z] as [number, number, number], size: [0.48, 0.48, 0.48] as [number, number, number] }))} color="#fde68a" roughness={0.4} castShadow={false} />
      {lamps.slice(0, 2).map(([x, , z], index) => <pointLight key={index} position={[x, 4.5, z]} intensity={2.2} distance={9} color="#fbbf24" />)}

      {quality === 'high' && <><Clouds /><DistantSkyline /></>}

      {/* Rajwada plaza furniture and planting */}
      <Bench position={[-11, 0, 20]} rotationY={Math.PI / 2} />
      <Bench position={[11, 0, 20]} rotationY={-Math.PI / 2} />
      <Bench position={[-8, 0, 29]} rotationY={0.25} />
      <Bench position={[8, 0, 29]} rotationY={-0.25} />
      <Planter position={[-15, 0, 15]} />
      <Planter position={[15, 0, 15]} color="#7c3aed" />
      <Planter position={[-15, 0, 24]} color="#ea580c" />
      <Planter position={[15, 0, 24]} />
      <Hedge position={[-19, 0, 20]} length={9} rotationY={Math.PI / 2} />
      <Hedge position={[19, 0, 20]} length={9} rotationY={Math.PI / 2} />
      <FlagPole position={[-13, 0, 31]} color="#f97316" />
      <FlagPole position={[13, 0, 31]} color="#15803d" />
      <StringLights from={[-15, 5.6, 12]} to={[15, 5.6, 12]} sag={1.25} />

      {/* Vijay Nagar corporate landscaping */}
      <Bench position={[-34, 0, -18]} />
      <Bench position={[-28, 0, -38]} rotationY={Math.PI / 2} />
      <Planter position={[-42, 0, -18]} color="#2563eb" />
      <Planter position={[-26, 0, -18]} color="#0f766e" />
      <Hedge position={[-34, 0, -41]} length={15} />
      <Hedge position={[-46, 0, -28]} length={12} rotationY={Math.PI / 2} />
      <FlagPole position={[-18, 0, -20]} color="#2563eb" />
      <FlagPole position={[-18, 0, -36]} color="#facc15" />

      {/* New Palasia cafe street */}
      <CafeSet position={[27, 0, -18]} color="#b45309" />
      <CafeSet position={[34, 0, -20]} rotationY={0.5} color="#6d2e46" />
      <CafeSet position={[41, 0, -18]} rotationY={-0.35} color="#14532d" />
      <CafeSet position={[30, 0, -35]} rotationY={Math.PI} color="#7c2d12" />
      <CafeSet position={[39, 0, -36]} rotationY={Math.PI - 0.4} color="#312e81" />
      <Planter position={[23, 0, -24]} color="#db2777" />
      <Planter position={[45, 0, -24]} color="#ea580c" />
      <StringLights from={[22, 6.2, -15]} to={[46, 6.2, -15]} sag={1.35} />
      <StringLights from={[22, 6.2, -39]} to={[46, 6.2, -39]} sag={1.35} />

      {/* Apollo Tower forecourt */}
      <Bench position={[-10, 0, -50]} rotationY={Math.PI / 2} />
      <Bench position={[10, 0, -50]} rotationY={-Math.PI / 2} />
      <Planter position={[-7, 0, -55]} color="#38bdf8" />
      <Planter position={[7, 0, -55]} color="#facc15" />
      <Hedge position={[0, 0, -42]} length={13} />

      {/* Street life */}
      <TrafficLight position={[-9.5, 0, 2.5]} rotationY={Math.PI / 2} />
      <TrafficLight position={[9.5, 0, -10.5]} rotationY={-Math.PI / 2} />
      <Car position={[-3.6, 0, -18]} color="#2563eb" />
      <Car position={[3.6, 0, -34]} rotationY={Math.PI} color="#f8fafc" />
      <Car position={[-28, 0, -1.2]} rotationY={Math.PI / 2} color="#b91c1c" />
      <Car position={[30, 0, -6.8]} rotationY={-Math.PI / 2} color="#0f766e" />
      <AutoRickshaw position={[3.7, 0, 8]} rotationY={Math.PI} />
      <AutoRickshaw position={[-18, 0, -6.7]} rotationY={-Math.PI / 2} />
      <AutoRickshaw position={[18, 0, -1.3]} rotationY={Math.PI / 2} />

      {/* Fountain / meeting point */}
      <group position={[0, 0, 18]}>
        <mesh position={[0, 0.35, 0]} receiveShadow castShadow>
          <cylinderGeometry args={[4.6, 5, 0.7, 40]} />
          <meshStandardMaterial color="#8a5a3b" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.76, 0]}>
          <cylinderGeometry args={[4.05, 4.05, 0.12, 40]} />
          <meshStandardMaterial color="#38bdf8" roughness={0.18} metalness={0.05} transparent opacity={0.82} />
        </mesh>
        <mesh position={[0, 1.8, 0]} castShadow>
          <cylinderGeometry args={[0.35, 0.55, 2.4, 16]} />
          <meshStandardMaterial color="#a16207" roughness={0.65} />
        </mesh>
        <mesh position={[0, 3.25, 0]}>
          <sphereGeometry args={[0.62, 22, 16]} />
          <meshStandardMaterial color="#7dd3fc" emissive="#0284c7" emissiveIntensity={0.35} roughness={0.2} />
        </mesh>
      </group>
      <AnimatedFountainDetails />
    </group>
  );
}
