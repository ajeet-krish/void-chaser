"use client";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { BodyDef } from "../game/types";
import { bodyDisplayRadiusKm, heliocentricScenePosition, physicsToScene3 } from "../lib/scale";
import { TextureManager, makeEarthTexture, makeMoonTexture, makeGlowTexture } from "../lib/textures";

const scratch = new THREE.Vector3();
const EARTH_NORMAL_SCALE = new THREE.Vector2(0.6, 0.6);

const MOON_ORBIT_A_KM = 384400;
const MOON_N_RAD_S = 2.649e-6;
const MOON_PHASE0 = 0.6;

export default function Planet({
  body,
  tS,
  manager,
  selected,
  onSelect,
  parentPosition,
}: {
  body: BodyDef;
  tS: number;
  manager: TextureManager;
  selected: boolean;
  onSelect: (id: string) => void;
  parentPosition?: THREE.Vector3;
}) {
  const spinRef = useRef<THREE.Mesh>(null);
  const scanRef = useRef<THREE.LineSegments>(null);
  const cloudRef = useRef<THREE.Mesh>(null);

  const radius = bodyDisplayRadiusKm(body.radiusKm);
  const isSun = body.id === "sun";
  const isEarth = body.id === "earth";
  const hasAtmosphere = body.id === "earth" || body.id === "venus";
  const isMoon = body.id === "moon";

  const reducedMotion = useMemo(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    []
  );

  const position = useMemo(() => {
    const out = new THREE.Vector3();
    if (isMoon && parentPosition) {
      const theta = tS * MOON_N_RAD_S + MOON_PHASE0;
      physicsToScene3(
        MOON_ORBIT_A_KM * Math.cos(theta),
        MOON_ORBIT_A_KM * Math.sin(theta),
        0,
        out
      );
      return out.add(parentPosition);
    }
    if (body.orbit) {
      return heliocentricScenePosition(
        body.orbit.aKm,
        body.orbit.e,
        (body.orbit.meanAnomalyDeg * Math.PI) / 180,
        out
      );
    }
    return out.set(0, 0, 0);
  }, [body.orbit, isMoon, parentPosition, tS]);

  const texture = useMemo(
    () =>
      manager.get(body.textureKey, () => {
        if (body.id === "earth") return makeEarthTexture();
        if (body.id === "moon") return makeMoonTexture();
        return makeGlowTexture(body.color, body.color, "#0b1024");
      }),
    [body, manager]
  );

  const earthMaps = useMemo(() => {
    if (!isEarth) return null;
    return {
      normalMap: manager.get("earth-normal", () => null) || undefined,
      metalnessMap: manager.get("earth-specular", () => null) || undefined,
      emissiveMap: manager.get("earth-night", () => null) || undefined,
    };
  }, [isEarth, manager]);

  const cloudTexture = useMemo(
    () =>
      isEarth ? manager.get("earth-clouds", () => null) || undefined : undefined,
    [isEarth, manager]
  );

  const atmosphereMaterial = useMemo(() => {
    if (!hasAtmosphere) return null;
    const isVenus = body.id === "venus";
    return new THREE.ShaderMaterial({
      uniforms: {
        uColor: {
          value: new THREE.Color(isVenus ? "#ffd9a0" : "#4aa8ff"),
        },
        uIntensity: { value: isVenus ? 0.55 : 0.9 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vView = normalize(-mvPosition.xyz);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vView;
        void main() {
          float rim = pow(max(0.0, 0.7 - dot(vNormal, vView)), 3.0);
          gl_FragColor = vec4(uColor, rim * uIntensity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false,
    });
  }, [hasAtmosphere, body.id]);

  const reticleGeometry = useMemo(() => {
    const c = radius * 1.25;
    const len = c * 0.3;
    const points: number[] = [];
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        points.push(sx * c, sy * c, 0, sx * (c - len), sy * c, 0);
        points.push(sx * c, sy * c, 0, sx * c, sy * (c - len), 0);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return geometry;
  }, [radius]);

  const scanGeometry = useMemo(() => {
    const c = radius * 1.25;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-c, 0, 0, c, 0, 0], 3)
    );
    return geometry;
  }, [radius]);

  useFrame((state, delta) => {
    const mesh = spinRef.current;
    if (mesh && !reducedMotion) {
      const period = Math.abs(body.rotationPeriodS);
      if (period > 0 && Number.isFinite(period)) {
        mesh.rotation.y += ((delta * 20000) / period) * Math.sign(body.rotationPeriodS);
      }
    }
    if (selected && !reducedMotion && scanRef.current) {
      const c = radius * 1.25;
      const phase = (state.clock.elapsedTime * 0.5) % 1;
      scanRef.current.position.y = -c + phase * 2 * c;
    }
    if (cloudRef.current && !reducedMotion) {
      cloudRef.current.rotation.y += delta * 0.01;
    }
  });

  return (
    <group position={position}>
      <mesh
        ref={spinRef}
        onClick={(event) => {
          event.stopPropagation();
          onSelect(body.id);
        }}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <sphereGeometry args={[radius, 48, 32]} />
        {isSun ? (
          <meshBasicMaterial map={texture} color="#ffffff" />
        ) : isEarth && earthMaps ? (
          <meshStandardMaterial
            map={texture}
            normalMap={earthMaps.normalMap}
            normalScale={EARTH_NORMAL_SCALE}
            metalnessMap={earthMaps.metalnessMap}
            metalness={0.55}
            roughness={0.75}
            emissiveMap={earthMaps.emissiveMap}
            emissive={earthMaps.emissiveMap ? "#ffcc88" : "#000000"}
            emissiveIntensity={0.35}
          />
        ) : (
          <meshStandardMaterial map={texture} roughness={0.9} metalness={0} />
        )}
      </mesh>

      {cloudTexture && (
        <mesh ref={cloudRef} raycast={() => null}>
          <sphereGeometry args={[radius * 1.012, 48, 32]} />
          <meshStandardMaterial
            map={cloudTexture}
            transparent
            opacity={0.38}
            depthWrite={false}
          />
        </mesh>
      )}

      {hasAtmosphere && atmosphereMaterial && (
        <mesh>
          <sphereGeometry args={[radius * 1.06, 48, 32]} />
          <primitive object={atmosphereMaterial} attach="material" />
        </mesh>
      )}

      {body.ring && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          onClick={(event) => {
            event.stopPropagation();
            onSelect(body.id);
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          <ringGeometry
            args={[
              (body.ring.innerKm / body.radiusKm) * radius,
              (body.ring.outerKm / body.radiusKm) * radius,
              96,
            ]}
          />
          <meshBasicMaterial
            map={manager.get("saturn-ring", () => null)}
            transparent
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {selected && (
        <group>
          <lineSegments geometry={reticleGeometry}>
            <lineBasicMaterial color="#ffb86c" />
          </lineSegments>
          <lineSegments ref={scanRef} geometry={scanGeometry}>
            <lineBasicMaterial color="#ffb86c" transparent opacity={0.6} />
          </lineSegments>
        </group>
      )}
    </group>
  );
}
