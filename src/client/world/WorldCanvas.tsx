import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, Environment, Lightformer, Sparkles } from '@react-three/drei';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { CurrentUser, DistrictId, PresenceUser, PublicProfile } from '../../shared/types';
import { districtCenters, districtForPosition } from '../../shared/types';
import { Avatar } from './Avatar';
import { City, cityColliders } from './City';

export interface LocalMovement {
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  district: DistrictId;
}

interface WorldCanvasProps {
  user: CurrentUser;
  presence: PresenceUser[];
  selectedId?: string;
  teleport: { district: DistrictId; nonce: number } | null;
  mobileVector: { x: number; z: number };
  onSelect: (profile: PublicProfile) => void;
  onLocalMove: (movement: LocalMovement) => void;
}


function SkyDome() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color('#5fb6e8') },
      horizonColor: { value: new THREE.Color('#f7d9a8') },
      bottomColor: { value: new THREE.Color('#8a6a52') },
      sunDirection: { value: new THREE.Vector3(-0.55, 0.38, 0.72).normalize() },
      sunColor: { value: new THREE.Color('#fff3c4') },
    },
    vertexShader: `
      varying vec3 vWorldDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldDirection = normalize(worldPosition.xyz);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDirection;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDirection;
      uniform vec3 sunColor;
      void main() {
        float h = normalize(vWorldDirection).y;
        vec3 sky = h > 0.0
          ? mix(horizonColor, topColor, pow(min(h * 1.65, 1.0), 0.72))
          : mix(horizonColor, bottomColor, min(-h * 2.4, 1.0));
        float sunAmount = max(dot(normalize(vWorldDirection), sunDirection), 0.0);
        sky += sunColor * (pow(sunAmount, 260.0) * 1.45 + pow(sunAmount, 18.0) * 0.28);
        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  }), []);
  return (
    <mesh material={material} renderOrder={-10}>
      <sphereGeometry args={[240, 40, 24]} />
    </mesh>
  );
}

function collides(x: number, z: number): boolean {
  const radius = 0.48;
  if (Math.hypot(x, z - 18) < 5.35) return true;
  return cityColliders.some((box) =>
    x > box.minX - radius && x < box.maxX + radius && z > box.minZ - radius && z < box.maxZ + radius,
  );
}

function Controller({ user, teleport, mobileVector, onLocalMove, setLocal }: {
  user: CurrentUser;
  teleport: WorldCanvasProps['teleport'];
  mobileVector: { x: number; z: number };
  onLocalMove: (movement: LocalMovement) => void;
  setLocal: (movement: LocalMovement) => void;
}) {
  const { camera, gl } = useThree();
  const keys = useRef(new Set<string>());
  const position = useRef(new THREE.Vector3(...districtCenters[user.district]));
  const rotation = useRef(Math.PI);
  const yaw = useRef(Math.PI);
  const pitch = useRef(0.42);
  const distance = useRef(15);
  const dragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const lastEmit = useRef(0);
  const lastRender = useRef(0);
  const mobileRef = useRef(mobileVector);
  mobileRef.current = mobileVector;

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      keys.current.add(event.key.toLowerCase());
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    if (!teleport) return;
    const center = districtCenters[teleport.district];
    position.current.set(center[0], 0, center[2]);
    const movement: LocalMovement = {
      position: [center[0], 0, center[2]], rotation: rotation.current, moving: false, district: teleport.district,
    };
    setLocal(movement);
    onLocalMove(movement);
  }, [teleport, onLocalMove, setLocal]);

  useEffect(() => {
    const element = gl.domElement;
    const pointerDown = (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      dragging.current = true;
      lastPointer.current = { x: event.clientX, y: event.clientY };
      element.setPointerCapture(event.pointerId);
    };
    const pointerMove = (event: PointerEvent) => {
      if (!dragging.current) return;
      const dx = event.clientX - lastPointer.current.x;
      const dy = event.clientY - lastPointer.current.y;
      lastPointer.current = { x: event.clientX, y: event.clientY };
      yaw.current -= dx * 0.005;
      pitch.current = THREE.MathUtils.clamp(pitch.current + dy * 0.0035, 0.16, 1.05);
    };
    const pointerUp = (event: PointerEvent) => {
      dragging.current = false;
      if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    };
    const wheel = (event: WheelEvent) => {
      distance.current = THREE.MathUtils.clamp(distance.current + event.deltaY * 0.018, 8, 28);
    };
    element.addEventListener('pointerdown', pointerDown);
    element.addEventListener('pointermove', pointerMove);
    element.addEventListener('pointerup', pointerUp);
    element.addEventListener('pointercancel', pointerUp);
    element.addEventListener('wheel', wheel, { passive: true });
    return () => {
      element.removeEventListener('pointerdown', pointerDown);
      element.removeEventListener('pointermove', pointerMove);
      element.removeEventListener('pointerup', pointerUp);
      element.removeEventListener('pointercancel', pointerUp);
      element.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  useFrame((state, delta) => {
    const input = new THREE.Vector2(mobileRef.current.x, mobileRef.current.z);
    if (keys.current.has('w') || keys.current.has('arrowup')) input.y -= 1;
    if (keys.current.has('s') || keys.current.has('arrowdown')) input.y += 1;
    if (keys.current.has('a') || keys.current.has('arrowleft')) input.x -= 1;
    if (keys.current.has('d') || keys.current.has('arrowright')) input.x += 1;
    const moving = input.lengthSq() > 0.01;
    if (moving) {
      input.normalize();
      const sin = Math.sin(yaw.current);
      const cos = Math.cos(yaw.current);
      const worldX = input.x * cos - input.y * sin;
      const worldZ = -input.x * sin - input.y * cos;
      const speed = keys.current.has('shift') ? 10.5 : 6.2;
      const nextX = THREE.MathUtils.clamp(position.current.x + worldX * speed * delta, -70, 70);
      const nextZ = THREE.MathUtils.clamp(position.current.z + worldZ * speed * delta, -70, 58);
      if (!collides(nextX, position.current.z)) position.current.x = nextX;
      if (!collides(position.current.x, nextZ)) position.current.z = nextZ;
      rotation.current = Math.atan2(worldX, worldZ);
    }

    const target = new THREE.Vector3(position.current.x, 1.55, position.current.z);
    const cameraOffset = new THREE.Vector3(
      Math.sin(yaw.current) * Math.cos(pitch.current) * distance.current,
      Math.sin(pitch.current) * distance.current,
      Math.cos(yaw.current) * Math.cos(pitch.current) * distance.current,
    );
    const desired = target.clone().add(cameraOffset);
    camera.position.lerp(desired, 1 - Math.exp(-delta * 5));
    camera.lookAt(target);

    const now = state.clock.elapsedTime * 1000;
    const movement: LocalMovement = {
      position: [position.current.x, 0, position.current.z],
      rotation: rotation.current,
      moving,
      district: districtForPosition(position.current.x, position.current.z),
    };
    if (now - lastRender.current > 50) {
      lastRender.current = now;
      setLocal(movement);
    }
    if (moving && now - lastEmit.current > 100) {
      lastEmit.current = now;
      onLocalMove(movement);
    }
  });

  return null;
}

export function WorldCanvas({ user, presence, selectedId, teleport, mobileVector, onSelect, onLocalMove }: WorldCanvasProps) {
  const spawn = districtCenters[user.district];
  const [local, setLocal] = useState<LocalMovement>({
    position: spawn, rotation: Math.PI, moving: false, district: user.district,
  });
  const remote = useMemo(() => presence.filter((item) => item.userId !== user.id), [presence, user.id]);

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [spawn[0], 10, spawn[2] + 16], fov: 48, near: 0.1, far: 260 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.16;
      }}
    >
      <SkyDome />
      <fog attach="fog" args={['#e8c9a3', 82, 205]} />
      <hemisphereLight args={['#dbeafe', '#8a5a3b', 1.28]} />
      <directionalLight
        position={[-48, 44, 58]}
        intensity={3.25}
        color="#ffe3ae"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={80}
        shadow-camera-bottom={-80}
        shadow-camera-near={1}
        shadow-camera-far={160}
      />
      <Suspense fallback={null}>
        <City />
        <Avatar
          profile={user}
          position={local.position}
          rotation={local.rotation}
          moving={local.moving}
          isLocal
          onSelect={onSelect}
        />
        {remote.map((item) => (
          <Avatar
            key={item.userId}
            profile={item.profile}
            position={item.position}
            rotation={item.rotation}
            moving={item.moving}
            selected={selectedId === item.userId}
            onSelect={onSelect}
          />
        ))}
        <Sparkles count={120} scale={[135, 26, 135]} position={[0, 10, -12]} size={2.4} speed={0.16} opacity={0.34} color="#fff1b8" />
        <Environment resolution={128}>
          <group rotation={[-Math.PI / 3, 0, 0]}>
            <Lightformer form="circle" intensity={4} position={[0, 5, -9]} scale={2} color="#fff1d6" />
            <Lightformer intensity={2} position={[-5, 1, -1]} scale={[8, 1.2, 1]} color="#bae6fd" />
            <Lightformer intensity={1.4} position={[5, -1, -1]} scale={[8, 1, 1]} color="#fde68a" />
          </group>
        </Environment>
      </Suspense>
      <Controller user={user} teleport={teleport} mobileVector={mobileVector} onLocalMove={onLocalMove} setLocal={setLocal} />
      <EffectComposer multisampling={0}>
        <Bloom intensity={0.52} luminanceThreshold={0.72} luminanceSmoothing={0.24} radius={0.68} mipmapBlur />
        <Vignette eskil={false} offset={0.18} darkness={0.48} />
        <SMAA />
      </EffectComposer>
      <AdaptiveDpr pixelated />
    </Canvas>
  );
}
