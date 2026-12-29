import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, Environment, Lightformer, Sparkles } from '@react-three/drei';
import { Bloom, EffectComposer, SMAA, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import type { CurrentUser, DistrictId, PresenceUser, PublicProfile } from '../../shared/types';
import { districtForPosition, districtSpawns } from '../../shared/types';
import { Avatar } from './Avatar';
import { City, cityColliders } from './City';

export interface LocalMovement {
  position: [number, number, number];
  rotation: number;
  moving: boolean;
  speed: number;
  district: DistrictId;
}

interface WorldCanvasProps {
  user: CurrentUser;
  presence: PresenceUser[];
  selectedId?: string;
  teleport: { district: DistrictId; nonce: number } | null;
  mobileVector: { x: number; z: number };
  quality: 'low' | 'high';
  onSelect: (profile: PublicProfile) => void;
  onLocalMove: (movement: LocalMovement) => void;
}



/** Daylight from Indore's real clock (Asia/Kolkata), ?time=HH:MM override. */
export function indoreDaylight() {
  const override = new URLSearchParams(window.location.search).get('time');
  let hour: number;
  if (override && /^\d{1,2}:\d{2}$/.test(override)) {
    const [h, m] = override.split(':').map(Number);
    hour = h + m / 60;
  } else {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date());
    const h = Number(parts.find((part) => part.type === 'hour')?.value ?? 12);
    const m = Number(parts.find((part) => part.type === 'minute')?.value ?? 0);
    hour = h + m / 60;
  }
  if (hour >= 7 && hour < 16.5) return { phase: 'day', top: '#5fb6e8', horizon: '#cfe8f5', fog: '#d7e6ee', sun: '#fff3c4', light: 3.05, hemi: 1.28, exposure: 1.16 };
  if (hour >= 16.5 && hour < 19) return { phase: 'dusk', top: '#7a6bb5', horizon: '#f7b267', fog: '#e8c9a3', sun: '#ffb26b', light: 2.6, hemi: 1.05, exposure: 1.12 };
  if (hour >= 5.5 && hour < 7) return { phase: 'dawn', top: '#8fb8dd', horizon: '#f9d9b8', fog: '#e6d3bd', sun: '#ffd9a0', light: 2.4, hemi: 1.0, exposure: 1.1 };
  return { phase: 'night', top: '#0b1026', horizon: '#2b3358', fog: '#1c2340', sun: '#93a7ff', light: 0.85, hemi: 0.55, exposure: 1.02 };
}

function SkyDome() {
  const day = useMemo(indoreDaylight, []);
  const material = useMemo(() => new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(day.top) },
      horizonColor: { value: new THREE.Color(day.horizon) },
      bottomColor: { value: new THREE.Color('#8a6a52') },
      sunDirection: { value: new THREE.Vector3(-0.62, 0.42, -0.5).normalize() },
      sunColor: { value: new THREE.Color(day.sun) },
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
  }), [day]);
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

function cameraCollisionDistance(target: THREE.Vector3, desired: THREE.Vector3): number {
  const direction = desired.clone().sub(target);
  const fullDistance = direction.length();
  if (fullDistance === 0) return 0;
  direction.normalize();
  let safe = fullDistance;
  for (let step = 1; step <= 28; step++) {
    const distance = (step / 28) * fullDistance;
    const point = target.clone().addScaledVector(direction, distance);
    if (point.y < 0.65 || collides(point.x, point.z)) {
      safe = Math.max(2.4, distance - fullDistance / 28);
      break;
    }
  }
  return safe;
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
  const position = useRef(new THREE.Vector3(...districtSpawns[user.district]));
  const initialYaw = user.district === 'rajwada' ? Math.PI : 0;
  const rotation = useRef(initialYaw);
  const yaw = useRef(initialYaw);
  const pitch = useRef(0.24);
  const distance = useRef(21);
  const dragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const lastEmit = useRef(0);
  const lastRender = useRef(0);
  const wasMoving = useRef(false);
  const velocity = useRef(new THREE.Vector2(0, 0));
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
    const blur = () => keys.current.clear();
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('blur', blur);
      onLocalMove({
        position: [position.current.x, 0, position.current.z],
        rotation: rotation.current,
        moving: false,
        speed: 0,
        district: districtForPosition(position.current.x, position.current.z),
      });
    };
  }, [onLocalMove]);

  useEffect(() => {
    if (!teleport) return;
    const center = districtSpawns[teleport.district];
    position.current.set(center[0], 0, center[2]);
    // Rajwada facade is north of spawn; every other landmark is south.
    yaw.current = teleport.district === 'rajwada' ? Math.PI : 0;
    rotation.current = yaw.current;
    velocity.current.set(0, 0);
    camera.position.set(
      center[0] + Math.sin(yaw.current) * Math.cos(pitch.current) * distance.current,
      1.55 + Math.sin(pitch.current) * distance.current,
      center[2] + Math.cos(yaw.current) * Math.cos(pitch.current) * distance.current,
    );
    camera.lookAt(center[0], 1.55, center[2]);
    const movement: LocalMovement = {
      position: [center[0], 0, center[2]], rotation: rotation.current, moving: false, speed: 0, district: teleport.district,
    };
    setLocal(movement);
    onLocalMove(movement);
  }, [teleport, onLocalMove, setLocal, camera]);

  useEffect(() => {
    const element = gl.domElement;
    const pointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0 && event.button !== 2) return;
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
    const contextMenu = (event: Event) => event.preventDefault();
    element.addEventListener('contextmenu', contextMenu);
    return () => {
      element.removeEventListener('pointerdown', pointerDown);
      element.removeEventListener('pointermove', pointerMove);
      element.removeEventListener('pointerup', pointerUp);
      element.removeEventListener('pointercancel', pointerUp);
      element.removeEventListener('wheel', wheel);
      element.removeEventListener('contextmenu', contextMenu);
    };
  }, [gl]);

  useFrame((state, delta) => {
    const input = new THREE.Vector2(mobileRef.current.x, -mobileRef.current.z);
    if (keys.current.has('w') || keys.current.has('arrowup')) input.y += 1;
    if (keys.current.has('s') || keys.current.has('arrowdown')) input.y -= 1;
    if (keys.current.has('a') || keys.current.has('arrowleft')) input.x -= 1;
    if (keys.current.has('d') || keys.current.has('arrowright')) input.x += 1;
    const hasInput = input.lengthSq() > 0.01;
    const targetSpeed = hasInput ? (keys.current.has('shift') ? 9.5 : 5.6) : 0;
    const sin = Math.sin(yaw.current);
    const cos = Math.cos(yaw.current);
    // Camera sits at target + (sin(yaw), cos(yaw)); W is directly away, D is screen-right.
    let wishX = 0;
    let wishZ = 0;
    if (hasInput) {
      input.normalize();
      wishX = (-sin * input.y - cos * input.x) * targetSpeed;
      wishZ = (-cos * input.y + sin * input.x) * targetSpeed;
    }
    const dampRate = hasInput ? 9 : 12;
    const blend = 1 - Math.exp(-dampRate * Math.min(delta, 0.05));
    velocity.current.x += (wishX - velocity.current.x) * blend;
    velocity.current.y += (wishZ - velocity.current.y) * blend;
    const speed = velocity.current.length();
    const moving = speed > 0.25;
    if (moving) {
      const step = Math.min(delta, 0.05);
      const nextX = THREE.MathUtils.clamp(position.current.x + velocity.current.x * step, -70, 70);
      const nextZ = THREE.MathUtils.clamp(position.current.z + velocity.current.y * step, -70, 58);
      if (!collides(nextX, position.current.z)) position.current.x = nextX; else velocity.current.x = 0;
      if (!collides(position.current.x, nextZ)) position.current.z = nextZ; else velocity.current.y = 0;
      rotation.current = Math.atan2(velocity.current.x, velocity.current.y);
    }

    const target = new THREE.Vector3(position.current.x, 1.55, position.current.z);
    const cameraOffset = new THREE.Vector3(
      Math.sin(yaw.current) * Math.cos(pitch.current) * distance.current,
      Math.sin(pitch.current) * distance.current,
      Math.cos(yaw.current) * Math.cos(pitch.current) * distance.current,
    );
    const desired = target.clone().add(cameraOffset);
    const safeDistance = cameraCollisionDistance(target, desired);
    if (safeDistance < distance.current) {
      desired.copy(target).add(cameraOffset.clone().normalize().multiplyScalar(safeDistance));
    }
    camera.position.lerp(desired, 1 - Math.exp(-delta * (safeDistance < distance.current ? 14 : 5)));
    camera.lookAt(target);

    const now = state.clock.elapsedTime * 1000;
    const movement: LocalMovement = {
      position: [position.current.x, 0, position.current.z],
      rotation: rotation.current,
      moving,
      speed,
      district: districtForPosition(position.current.x, position.current.z),
    };
    if (now - lastRender.current > 50) {
      lastRender.current = now;
      setLocal(movement);
    }
    if ((moving && now - lastEmit.current > 100) || (wasMoving.current && !moving)) {
      lastEmit.current = now;
      onLocalMove(movement);
    }
    wasMoving.current = moving;
    (window as unknown as { __virtualIndoreLocal?: LocalMovement }).__virtualIndoreLocal = movement;
  });

  return null;
}

export function WorldCanvas({ user, presence, selectedId, teleport, mobileVector, quality, onSelect, onLocalMove }: WorldCanvasProps) {
  const spawn = districtSpawns[user.district];
  const [local, setLocal] = useState<LocalMovement>({
    position: spawn, rotation: user.district === 'rajwada' ? Math.PI : 0, moving: false, speed: 0, district: user.district,
  });
  const remote = useMemo(() => presence.filter((item) => item.userId !== user.id), [presence, user.id]);

  return (
    <Canvas
      shadows={quality === 'high'}
      dpr={quality === 'high' ? [1, 1.75] : [1, 1]}
      camera={{ position: [spawn[0], 7, spawn[2] - 20], fov: 55, near: 0.1, far: 260 }}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        (window as unknown as { __virtualIndoreRenderer?: THREE.WebGLRenderer }).__virtualIndoreRenderer = gl;
        gl.info.autoReset = false;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.16;
      }}
    >
      <SkyDome />
      {(() => { const day = indoreDaylight(); return (<><fog attach="fog" args={[day.fog, 88, 215]} /><hemisphereLight args={['#dbeafe', '#8a5a3b', day.hemi]} /></>); })()}
      <directionalLight
        position={[-46, 40, -38]}
        intensity={indoreDaylight().light}
        color="#ffe3ae"
        castShadow={quality === 'high'}
        shadow-mapSize-width={quality === 'high' ? 2048 : 1024}
        shadow-mapSize-height={quality === 'high' ? 2048 : 1024}
        shadow-radius={quality === 'high' ? 5 : 2}
        shadow-bias={-0.00018}
        shadow-camera-left={-80}
        shadow-camera-right={80}
        shadow-camera-top={80}
        shadow-camera-bottom={-80}
        shadow-camera-near={1}
        shadow-camera-far={160}
      />
      <City quality={quality} />
      <Suspense fallback={null}>
        <Avatar
          profile={user}
          position={local.position}
          rotation={local.rotation}
          moving={local.moving}
          speed={local.speed}
          isLocal
          onSelect={onSelect}
        />
        {remote.map((item) => (
          <Suspense key={item.userId} fallback={null}>
          <Avatar
            profile={item.profile}
            position={item.position}
            rotation={item.rotation}
            moving={item.moving}
            speed={item.moving ? 6.2 : 0}
            selected={selectedId === item.userId}
            onSelect={onSelect}
          />
          </Suspense>
        ))}
        {quality === 'high' && <Sparkles count={90} scale={[135, 26, 135]} position={[0, 10, -12]} size={2.4} speed={0.16} opacity={0.34} color="#fff1b8" />}
        {quality === 'high' && <Environment resolution={128}>
          <group rotation={[-Math.PI / 3, 0, 0]}>
            <Lightformer form="circle" intensity={4} position={[0, 5, -9]} scale={2} color="#fff1d6" />
            <Lightformer intensity={2} position={[-5, 1, -1]} scale={[8, 1.2, 1]} color="#bae6fd" />
            <Lightformer intensity={1.4} position={[5, -1, -1]} scale={[8, 1, 1]} color="#fde68a" />
          </group>
        </Environment>}
      </Suspense>
      <Controller user={user} teleport={teleport} mobileVector={mobileVector} onLocalMove={onLocalMove} setLocal={setLocal} />
      {quality === 'high' && (
        <EffectComposer multisampling={0}>
          <Bloom intensity={0.38} luminanceThreshold={0.76} luminanceSmoothing={0.24} radius={0.62} mipmapBlur />
          <Vignette eskil={false} offset={0.22} darkness={0.28} />
          <SMAA />
        </EffectComposer>
      )}
      <AdaptiveDpr pixelated />
    </Canvas>
  );
}
