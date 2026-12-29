import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface Collider { minX: number; maxX: number; minZ: number; maxZ: number }
export const cityColliders: Collider[] = [];

function addCollider(x: number, z: number, width: number, depth: number) {
  cityColliders.push({ minX: x - width / 2, maxX: x + width / 2, minZ: z - depth / 2, maxZ: z + depth / 2 });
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

function Building({ spec, texture }: { spec: BuildingSpec; texture: THREE.Texture }) {
  return (
    <group position={[spec.x, 0, spec.z]}>
      <mesh position={[0, spec.height / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.width, spec.height, spec.depth]} />
        <meshStandardMaterial map={texture} roughness={0.78} />
      </mesh>
      <mesh position={[0, spec.height + 0.28, 0]} castShadow>
        <boxGeometry args={[spec.width + 0.5, 0.55, spec.depth + 0.5]} />
        <meshStandardMaterial color={spec.roof} roughness={0.85} />
      </mesh>
      <mesh position={[0, 1.15, spec.depth / 2 + 0.035]}>
        <planeGeometry args={[Math.min(3.2, spec.width * 0.42), 2.3]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.15} />
      </mesh>
      <mesh position={[0, 2.62, spec.depth / 2 + 0.42]} rotation={[0.22, 0, 0]} castShadow>
        <boxGeometry args={[Math.min(spec.width * 0.72, 7.5), 0.16, 1.15]} />
        <meshStandardMaterial color={spec.roof} roughness={0.72} />
      </mesh>
      <mesh position={[0, 3.15, spec.depth / 2 + 0.06]}>
        <planeGeometry args={[Math.min(spec.width * 0.68, 7), 0.62]} />
        <meshStandardMaterial color="#f8fafc" emissive="#facc15" emissiveIntensity={0.16} roughness={0.5} />
      </mesh>
      {[-spec.width / 2 + 0.28, spec.width / 2 - 0.28].map((x) => (
        <mesh key={x} position={[x, spec.height / 2, spec.depth / 2 + 0.08]} castShadow>
          <boxGeometry args={[0.34, spec.height, 0.18]} />
          <meshStandardMaterial color="rgba(255,255,255,0.72)" roughness={0.65} />
        </mesh>
      ))}
      <mesh position={[-spec.width * 0.24, spec.height + 0.95, -spec.depth * 0.18]} castShadow>
        <boxGeometry args={[1.7, 0.8, 1.35]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.62} metalness={0.28} />
      </mesh>
      <mesh position={[spec.width * 0.27, spec.height + 1.05, spec.depth * 0.12]} castShadow>
        <cylinderGeometry args={[0.72, 0.72, 1.1, 18]} />
        <meshStandardMaterial color="#1f2937" roughness={0.78} />
      </mesh>
    </group>
  );
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.2, 1.8, 8]} />
        <meshStandardMaterial color="#5b3a29" roughness={0.9} />
      </mesh>
      <mesh position={[0, 2.35, 0]} castShadow>
        <sphereGeometry args={[1.05, 18, 14]} />
        <meshStandardMaterial color="#2f6b3a" roughness={0.9} />
      </mesh>
      <mesh position={[0.55, 1.95, 0.25]} castShadow>
        <sphereGeometry args={[0.72, 16, 12]} />
        <meshStandardMaterial color="#3d7d45" roughness={0.9} />
      </mesh>
      <mesh position={[-0.5, 2.05, -0.2]} castShadow>
        <sphereGeometry args={[0.68, 16, 12]} />
        <meshStandardMaterial color="#275c34" roughness={0.9} />
      </mesh>
    </group>
  );
}

function Lamp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 2.2, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.09, 4.4, 8]} />
        <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.35} />
      </mesh>
      <mesh position={[0, 4.55, 0]}>
        <sphereGeometry args={[0.24, 16, 12]} />
        <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={1.8} />
      </mesh>
      <pointLight position={[0, 4.5, 0]} intensity={2.2} distance={9} color="#fbbf24" />
    </group>
  );
}

function Sign({ position, rotationY = 0, title, subtitle, width = 12, background }: {
  position: [number, number, number]; rotationY?: number; title: string; subtitle: string; width?: number; background?: string;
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
      {[-width * 0.36, width * 0.36].map((x) => (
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
      {[0, 0.28, 0.56].map((z) => (
        <mesh key={z} position={[0, 0.55, z - 0.28]} castShadow>
          <boxGeometry args={[2.4, 0.12, 0.22]} />
          <meshStandardMaterial color="#7c4a2d" roughness={0.82} />
        </mesh>
      ))}
      {[0.82, 1.08].map((y) => (
        <mesh key={y} position={[0, y, -0.42]} rotation={[-0.12, 0, 0]} castShadow>
          <boxGeometry args={[2.4, 0.16, 0.1]} />
          <meshStandardMaterial color="#8a5a3b" roughness={0.82} />
        </mesh>
      ))}
      {[-0.95, 0.95].map((x) => (
        <mesh key={x} position={[x, 0.28, 0]} castShadow>
          <boxGeometry args={[0.14, 0.56, 0.72]} />
          <meshStandardMaterial color="#1f2937" roughness={0.55} metalness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

function Planter({ position, color = '#db2777' }: { position: [number, number, number]; color?: string }) {
  const flowers = [[-0.7, -0.25], [-0.25, 0.3], [0.2, -0.3], [0.65, 0.22], [0, 0]];
  return (
    <group position={position}>
      <mesh position={[0, 0.38, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.2, 0.76, 1]} />
        <meshStandardMaterial color="#6b4a35" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.86, 0]} castShadow>
        <boxGeometry args={[2.05, 0.34, 0.86]} />
        <meshStandardMaterial color="#2f6b3a" roughness={0.95} />
      </mesh>
      {flowers.map(([x, z], index) => (
        <mesh key={index} position={[x, 1.12, z]}>
          <sphereGeometry args={[0.13, 12, 8]} />
          <meshStandardMaterial color={index % 2 ? '#facc15' : color} roughness={0.65} />
        </mesh>
      ))}
    </group>
  );
}

function Hedge({ position, length = 6, rotationY = 0 }: { position: [number, number, number]; length?: number; rotationY?: number }) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[length, 1.1, 0.9]} />
        <meshStandardMaterial color="#285c36" roughness={0.98} />
      </mesh>
      {Array.from({ length: Math.max(3, Math.floor(length / 1.4)) }, (_, i) => (
        <mesh key={i} position={[-length / 2 + 0.7 + i * 1.35, 1.08, 0]} castShadow>
          <sphereGeometry args={[0.58, 14, 10]} />
          <meshStandardMaterial color={i % 2 ? '#357047' : '#2c653c'} roughness={0.98} />
        </mesh>
      ))}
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
      {[-1.05, 1.05].map((x) => (
        <group key={x} position={[x, 0, 0]} rotation={[0, x > 0 ? -Math.PI / 2 : Math.PI / 2, 0]}>
          <mesh position={[0, 0.5, 0]} castShadow><boxGeometry args={[0.58, 0.1, 0.55]} /><meshStandardMaterial color="#1f2937" roughness={0.7} /></mesh>
          <mesh position={[0, 0.88, -0.27]} castShadow><boxGeometry args={[0.58, 0.72, 0.09]} /><meshStandardMaterial color="#1f2937" roughness={0.7} /></mesh>
        </group>
      ))}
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
  return (
    <group>
      <primitive object={new THREE.Line(line, new THREE.LineBasicMaterial({ color: '#1f2937', transparent: true, opacity: 0.72 }))} />
      {points.slice(1, -1).map((point, index) => (
        <mesh key={index} position={point.toArray()}>
          <sphereGeometry args={[0.11, 12, 8]} />
          <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={2.4} />
        </mesh>
      ))}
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
      {[-0.92, 0.92].map((x) => [-1.42, 1.42].map((z) => (
        <mesh key={`${x}-${z}`} position={[x, 0.38, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.38, 0.38, 0.28, 20]} /><meshStandardMaterial color="#111827" roughness={0.82} />
        </mesh>
      )))}
      {[-0.68, 0.68].map((x) => (
        <mesh key={x} position={[x, 0.68, 2.19]}><circleGeometry args={[0.16, 16]} /><meshStandardMaterial color="#fef9c3" emissive="#facc15" emissiveIntensity={1.4} /></mesh>
      ))}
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
      {[[-0.72, -0.95], [0.72, -0.95], [0, 1.28]].map(([x, z]) => (
        <mesh key={`${x}-${z}`} position={[x, 0.34, z]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.34, 0.34, 0.24, 18]} /><meshStandardMaterial color="#111827" roughness={0.85} />
        </mesh>
      ))}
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
        <group key={index} position={[x, y, z]} scale={scale}>
          {[[0, 0, 0, 4.8], [3.6, -0.4, 0.4, 3.6], [-3.8, -0.5, -0.2, 3.4], [1.2, 1.1, -0.4, 3.2]].map(([cx, cy, cz, r], i) => (
            <mesh key={i} position={[cx, cy, cz]} scale={[1.45, 0.52, 0.82]}>
              <sphereGeometry args={[r, 20, 14]} />
              <meshStandardMaterial color="#ffffff" roughness={1} transparent opacity={0.82} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function DistantSkyline() {
  const buildings = useMemo(() => Array.from({ length: 42 }, (_, i) => {
    const angle = (i / 42) * Math.PI * 2;
    const radius = 104 + (i % 5) * 7;
    return {
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius - 8,
      width: 9 + (i % 4) * 3,
      height: 18 + ((i * 17) % 34),
      depth: 9 + (i % 3) * 3,
    };
  }), []);
  return (
    <group>
      {buildings.map((building, index) => (
        <mesh key={index} position={[building.x, building.height / 2, building.z]}>
          <boxGeometry args={[building.width, building.height, building.depth]} />
          <meshStandardMaterial color={index % 3 ? '#7d94ad' : '#93a8ba'} roughness={1} transparent opacity={0.58} />
        </mesh>
      ))}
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
  const droplets = useRef<THREE.Group>(null);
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
      <group ref={droplets}>
        {Array.from({ length: 18 }, (_, i) => {
          const angle = (i / 18) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(angle) * 1.45, 2.35 + (i % 3) * 0.22, Math.sin(angle) * 1.45]}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshStandardMaterial color="#bae6fd" emissive="#38bdf8" emissiveIntensity={0.55} transparent opacity={0.88} />
            </mesh>
          );
        })}
      </group>
      <AnimatedFountainDetails />
    </group>
  );
}

function Rajwada() {
  const arches = Array.from({ length: 9 }, (_, i) => -14.4 + i * 3.6);
  const windows = Array.from({ length: 11 }, (_, i) => -15 + i * 3);
  return (
    <group position={[0, 0, 38]}>
      <mesh position={[0, 6.5, 0]} castShadow receiveShadow>
        <boxGeometry args={[36, 13, 7]} />
        <meshStandardMaterial color="#9a5b35" roughness={0.88} />
      </mesh>
      <mesh position={[0, 13.45, 0]} castShadow>
        <boxGeometry args={[37.5, 0.9, 8]} />
        <meshStandardMaterial color="#6f3f24" roughness={0.9} />
      </mesh>
      {[-16.5, 16.5].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 8.5, 0]} castShadow>
            <cylinderGeometry args={[2.7, 3.1, 17, 18]} />
            <meshStandardMaterial color="#8a4f2d" roughness={0.9} />
          </mesh>
          <mesh position={[0, 17.8, 0]} castShadow>
            <coneGeometry args={[3.25, 2.8, 18]} />
            <meshStandardMaterial color="#4c2a1a" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <group position={[0, 13.9, 0]}>
        <mesh castShadow>
          <cylinderGeometry args={[4.4, 5.2, 3.2, 24]} />
          <meshStandardMaterial color="#a96a3f" roughness={0.88} />
        </mesh>
        <mesh position={[0, 2.7, 0]} castShadow>
          <sphereGeometry args={[4.1, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#5d3520" roughness={0.85} />
        </mesh>
        <mesh position={[0, 5.35, 0]} castShadow>
          <coneGeometry args={[0.45, 1.8, 12]} />
          <meshStandardMaterial color="#f2a541" roughness={0.45} metalness={0.35} />
        </mesh>
      </group>
      {arches.map((x) => (
        <group key={x} position={[x, 0, -3.56]}>
          <mesh position={[0, 2.65, 0]}>
            <planeGeometry args={[2.35, 5.3]} />
            <meshStandardMaterial color="#2b1a12" roughness={0.9} />
          </mesh>
          <mesh position={[0, 5.3, 0.01]}>
            <circleGeometry args={[1.18, 24, 0, Math.PI]} />
            <meshStandardMaterial color="#2b1a12" roughness={0.9} />
          </mesh>
          <mesh position={[0, 5.55, 0.03]}>
            <torusGeometry args={[1.28, 0.09, 8, 24, Math.PI]} />
            <meshStandardMaterial color="#d6a05f" roughness={0.8} />
          </mesh>
        </group>
      ))}
      {windows.map((x) => (
        <mesh key={x} position={[x, 9.4, -3.56]}>
          <planeGeometry args={[1.45, 2.5]} />
          <meshStandardMaterial color="#f8d58a" emissive="#b45309" emissiveIntensity={0.28} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.35, -7]} receiveShadow>
        <boxGeometry args={[42, 0.7, 7]} />
        <meshStandardMaterial color="#b7794c" roughness={0.95} />
      </mesh>
      {[6.9, 11.55].map((y) => (
        <mesh key={y} position={[0, y, -3.72]} castShadow>
          <boxGeometry args={[36.8, 0.42, 0.5]} />
          <meshStandardMaterial color="#d6a05f" roughness={0.86} />
        </mesh>
      ))}
      {Array.from({ length: 13 }, (_, i) => -16.8 + i * 2.8).map((x) => (
        <group key={x} position={[x, 0, -4.05]}>
          <mesh position={[0, 3.1, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.28, 6.2, 12]} />
            <meshStandardMaterial color="#c98a52" roughness={0.88} />
          </mesh>
          <mesh position={[0, 6.35, 0]} castShadow>
            <boxGeometry args={[0.72, 0.34, 0.72]} />
            <meshStandardMaterial color="#8a4f2d" roughness={0.88} />
          </mesh>
        </group>
      ))}
      {[-11, 0, 11].map((x) => (
        <group key={x} position={[x, 13.9, -2.4]}>
          <mesh position={[0, 0.9, 0]} castShadow><cylinderGeometry args={[1.15, 1.35, 1.8, 16]} /><meshStandardMaterial color="#a96a3f" roughness={0.88} /></mesh>
          <mesh position={[0, 2.15, 0]} castShadow><sphereGeometry args={[1.18, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} /><meshStandardMaterial color="#5d3520" roughness={0.86} /></mesh>
          <mesh position={[0, 3.45, 0]} castShadow><coneGeometry args={[0.18, 0.8, 10]} /><meshStandardMaterial color="#f2a541" roughness={0.45} metalness={0.35} /></mesh>
        </group>
      ))}
      <StringLights from={[-17, 7.4, -4.4]} to={[0, 8.4, -5.2]} sag={0.75} />
      <StringLights from={[0, 8.4, -5.2]} to={[17, 7.4, -4.4]} sag={0.75} />
    </group>
  );
}

function ApolloTower() {
  const texture = useMemo(() => buildingTexture('#334155', '#93c5fd'), []);
  return (
    <group position={[0, 0, -64]}>
      <mesh position={[0, 19, 0]} castShadow receiveShadow>
        <boxGeometry args={[15, 38, 12]} />
        <meshStandardMaterial map={texture} roughness={0.55} metalness={0.12} />
      </mesh>
      <mesh position={[0, 38.8, 0]} castShadow>
        <boxGeometry args={[16.5, 1.6, 13.5]} />
        <meshStandardMaterial color="#0f172a" roughness={0.7} />
      </mesh>
      <mesh position={[0, 3.2, 6.08]}>
        <planeGeometry args={[7, 6.4]} />
        <meshStandardMaterial color="#0b1220" roughness={0.3} metalness={0.2} />
      </mesh>
      {[-5.4, -2.7, 0, 2.7, 5.4].map((x) => (
        <mesh key={x} position={[x, 19, 6.08]}>
          <planeGeometry args={[0.22, 35]} />
          <meshStandardMaterial color="#dbeafe" roughness={0.28} metalness={0.42} />
        </mesh>
      ))}
      <mesh position={[0, 6.9, 8.15]} rotation={[0.16, 0, 0]} castShadow>
        <boxGeometry args={[10.5, 0.32, 4.4]} />
        <meshStandardMaterial color="#0f2742" roughness={0.42} metalness={0.32} />
      </mesh>
      {[-4.6, 4.6].map((x) => (
        <mesh key={x} position={[x, 3.35, 9.7]} castShadow>
          <cylinderGeometry args={[0.14, 0.18, 6.7, 12]} />
          <meshStandardMaterial color="#cbd5e1" roughness={0.32} metalness={0.55} />
        </mesh>
      ))}
      <Sign position={[0, 34, 6.35]} title="APOLLO TOWER" subtitle="Professional Lounge" width={13} background="#0f2742" />
    </group>
  );
}

export function City() {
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
    addCollider(0, -64, 17, 14);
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

    // Vijay Nagar corporate district.
    const vijay: Array<[number, number, number, number, number]> = [
      [-52, -16, 12, 10, 22], [-52, -31, 13, 11, 30], [-52, -47, 12, 10, 25],
      [-38, -48, 12, 10, 34], [-22, -47, 11, 10, 24], [-20, -16, 10, 9, 18],
      [-36, -13, 11, 8, 15], [-24, -31, 9, 9, 27],
    ];
    vijay.forEach(([x, z, w, d, h], i) => add(x, z, w, d, h, i));

    // New Palasia startup and cafe street.
    const palasia: Array<[number, number, number, number, number]> = [
      [52, -14, 12, 10, 19], [52, -29, 13, 11, 27], [52, -45, 12, 10, 23],
      [38, -47, 12, 10, 31], [22, -46, 11, 10, 21], [20, -14, 10, 9, 16],
      [36, -12, 11, 8, 14], [24, -30, 9, 9, 24],
    ];
    palasia.forEach(([x, z, w, d, h], i) => add(x, z, w, d, h, i + 2));

    // Lower heritage-market buildings around Rajwada.
    const rajwada: Array<[number, number, number, number, number]> = [
      [-28, 30, 12, 9, 11], [-43, 28, 13, 10, 14], [28, 30, 12, 9, 12],
      [43, 28, 13, 10, 15], [-48, 8, 12, 10, 13], [48, 8, 12, 10, 13],
    ];
    rajwada.forEach(([x, z, w, d, h], i) => add(x, z, w, d, h, i + 1));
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
      {Array.from({ length: 18 }, (_, i) => -58 + i * 7).map((z) => (
        <mesh key={`lane-${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, z]}>
          <planeGeometry args={[0.32, 3.4]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.72} />
        </mesh>
      ))}
      {Array.from({ length: 18 }, (_, i) => -60 + i * 7).map((x) => (
        <mesh key={`cross-lane-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.056, -4]}>
          <planeGeometry args={[3.4, 0.32]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.62} />
        </mesh>
      ))}

      {/* Sidewalks, curbs and crossings */}
      {[-8.6, 8.6].map((x) => (
        <mesh key={`sidewalk-v-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.065, -12]} receiveShadow>
          <planeGeometry args={[2.2, 112]} />
          <meshStandardMaterial map={surfaces.pavement} color="#c3cad4" roughness={0.96} />
        </mesh>
      ))}
      {[-11.6, 3.6].map((z) => (
        <mesh key={`sidewalk-h-${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.066, z]} receiveShadow>
          <planeGeometry args={[126, 2.2]} />
          <meshStandardMaterial map={surfaces.pavement} color="#c3cad4" roughness={0.96} />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => -5.4 + i * 1.8).map((x) => (
        <mesh key={`crosswalk-${x}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.075, 1.8]}>
          <planeGeometry args={[0.95, 3.4]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.82} />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => -8.4 + i * 2.8).map((z) => (
        <mesh key={`crosswalk-side-${z}`} rotation={[-Math.PI / 2, 0, 0]} position={[11.8, 0.076, z]}>
          <planeGeometry args={[3.4, 0.95]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.78} />
        </mesh>
      ))}

      <Rajwada />
      <ApolloTower />
      {buildings.map((spec, index) => (
        <Building key={`${spec.x}-${spec.z}`} spec={spec} texture={textures[index % textures.length]} />
      ))}

      <Sign position={[-34, 7.5, -7]} title="VIJAY NAGAR" subtitle="Corporate District · Referral Hours" width={17} background="#123c69" />
      <Sign position={[34, 7.5, -7]} title="NEW PALASIA" subtitle="Startups · Cafés · Collaborators" width={17} background="#5b2333" />
      <Sign position={[0, 8.5, 31.5]} rotationY={Math.PI} title="RAJWADA" subtitle="Indore’s Professional Plaza" width={17} background="#5d3520" />
      <Sign position={[-15, 5.8, -43]} rotationY={0.45} title="HIRING BOARD" subtitle="Open roles across Indore" width={11} background="#14532d" />
      <Sign position={[15, 5.8, -43]} rotationY={-0.45} title="NETWORKING" subtitle="Meet · Connect · Grow" width={11} background="#312e81" />

      {trees.map((position, index) => <Tree key={index} position={position} scale={0.9 + (index % 3) * 0.14} />)}
      {lamps.map((position, index) => <Lamp key={index} position={position} />)}

      <Clouds />
      <DistantSkyline />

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
