"use client";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { SPACE_OBJECTS, type SpaceObjectDef } from "../game/obstacles";

const dummy = new THREE.Object3D();
const scratch = new THREE.Vector3();

interface InstanceEvent {
  instanceId?: number;
  stopPropagation: () => void;
}

type Kind = SpaceObjectDef["kind"];
const KINDS: Kind[] = ["station", "relay", "hulk", "buoy"];
const GEOMETRY: Record<Kind, "box" | "octahedron" | "dodecahedron" | "tetrahedron"> = {
  station: "box",
  relay: "octahedron",
  hulk: "dodecahedron",
  buoy: "tetrahedron",
};

export default function SpaceObjects({
  onSelectObject,
}: {
  onSelectObject?: (label: string) => void;
}) {
  const groups = useMemo(() => {
    const byKind = new Map<Kind, SpaceObjectDef[]>();
    for (const object of SPACE_OBJECTS) {
      const list = byKind.get(object.kind) ?? [];
      list.push(object);
      byKind.set(object.kind, list);
    }
    const matrices = new Map<Kind, THREE.Matrix4[]>();
    for (const [kind, list] of byKind) {
      const built: THREE.Matrix4[] = [];
      for (const object of list) {
        const radiusUnits = 7 + Math.log10(1 + object.aKm / 1000) * 4;
        const angle = (object.phaseDeg * Math.PI) / 180;
        scratch.set(Math.cos(angle) * radiusUnits, Math.sin(angle * 0.5) * 3, Math.sin(angle) * radiusUnits);
        dummy.position.copy(scratch);
        dummy.scale.setScalar(object.sizeUnits);
        dummy.updateMatrix();
        built.push(dummy.matrix.clone());
      }
      matrices.set(kind, built);
    }
    return { byKind, matrices };
  }, []);

  const refs = useRef<Partial<Record<Kind, THREE.InstancedMesh | null>>>({});

  useEffect(() => {
    for (const kind of KINDS) {
      const mesh = refs.current[kind];
      const built = groups.matrices.get(kind);
      if (!mesh || !built) continue;
      for (let i = 0; i < built.length; i += 1) mesh.setMatrixAt(i, built[i]);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [groups]);

  const handleSelect = (kind: Kind) => (event: InstanceEvent) => {
    event.stopPropagation();
    const index = event.instanceId;
    if (index === undefined) return;
    const target = groups.byKind.get(kind)?.[index];
    if (target) onSelectObject?.(target.name);
  };

  return (
    <group>
      {KINDS.map((kind) => {
        const list = groups.byKind.get(kind);
        if (!list || list.length === 0) return null;
        return (
          <instancedMesh
            key={kind}
            ref={(el) => {
              refs.current[kind] = el;
            }}
            args={[undefined, undefined, list.length]}
            frustumCulled={false}
            onClick={handleSelect(kind)}
            onPointerOver={() => {
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              document.body.style.cursor = "auto";
            }}
          >
            {GEOMETRY[kind] === "box" && <boxGeometry args={[1, 1, 1]} />}
            {GEOMETRY[kind] === "octahedron" && <octahedronGeometry args={[1, 0]} />}
            {GEOMETRY[kind] === "dodecahedron" && <dodecahedronGeometry args={[1, 0]} />}
            {GEOMETRY[kind] === "tetrahedron" && <tetrahedronGeometry args={[1, 0]} />}
            <meshStandardMaterial
              color={list[0].color}
              roughness={0.6}
              metalness={0.2}
            />
          </instancedMesh>
        );
      })}
    </group>
  );
}
