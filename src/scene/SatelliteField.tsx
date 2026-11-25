"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { twoline2satrec, propagate, gstime } from "satellite.js";
import { TLE_SOURCES, parseTLE } from "../game/system";
import { physicsToScene3 } from "../lib/scale";
import type { SatelliteRecord } from "../game/types";

const MAX_RECORDS = 300;
const UPDATE_INTERVAL = 0.1;

const dummy = new THREE.Object3D();
const scratch = new THREE.Vector3();
const zeroPosition = new THREE.Vector3(0, 0, 0);

interface InstanceEvent {
  instanceId?: number;
  stopPropagation: () => void;
}

function groupFromFilename(url: string): string {
  const file = url.split("/").pop() ?? url;
  return file.replace(/\.tle$/i, "").replace(/[-_]+/g, " ");
}

export default function SatelliteField({
  onSelect,
  selectedId,
}: {
  onSelect: (record: SatelliteRecord) => void;
  selectedId: string | null;
}) {
  const [records, setRecords] = useState<SatelliteRecord[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const collected: SatelliteRecord[] = [];
      for (const source of TLE_SOURCES) {
        try {
          const response = await fetch(source);
          if (!response.ok) continue;
          const text = await response.text();
          collected.push(...parseTLE(text, groupFromFilename(source)));
        } catch {
          // A missing source should not break the whole field.
        }
      }
      if (!cancelled) setRecords(collected.slice(0, MAX_RECORDS));
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const { satrecs, satRecords } = useMemo(() => {
    const pairs = records
      .map((record) => ({ record, satrec: twoline2satrec(record.line1, record.line2) }))
      .filter((pair): pair is { record: SatelliteRecord; satrec: NonNullable<typeof pair.satrec> } =>
        Boolean(pair.satrec),
      );
    return {
      satrecs: pairs.map((pair) => pair.satrec),
      satRecords: pairs.map((pair) => pair.record),
    };
  }, [records]);

  const meshRef = useRef<THREE.InstancedMesh>(null);
  const markerRef = useRef<THREE.Mesh>(null);
  const accumulatorRef = useRef(0);
  const lastSelectedPosRef = useRef<THREE.Vector3>(zeroPosition.clone());

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh || satrecs.length === 0) return;

    accumulatorRef.current += delta;
    if (accumulatorRef.current < UPDATE_INTERVAL) return;
    accumulatorRef.current = 0;

    const now = new Date();
    const gmst = gstime(now);
    for (let i = 0; i < satrecs.length; i += 1) {
      const propagated = propagate(satrecs[i], now);
      if (propagated && propagated.position) {
        const { x, y, z } = propagated.position;
        physicsToScene3(x, y, z, scratch);
        dummy.position.copy(scratch);
        dummy.rotation.set(0, gmst * 0.02, 0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (selectedId !== null && satRecords[i]?.id === selectedId) {
          lastSelectedPosRef.current.copy(scratch);
          if (markerRef.current) markerRef.current.position.copy(scratch);
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  const handleClick = (event: InstanceEvent) => {
    event.stopPropagation();
    const index = event.instanceId;
    if (index === undefined) return;
    const record = satRecords[index];
    if (record) onSelect(record);
  };

  const showMarker = selectedId !== null && satRecords.some((record) => record.id === selectedId);

  return (
    <group>
      <instancedMesh
        ref={meshRef}
        args={[undefined, undefined, satrecs.length]}
        frustumCulled={false}
        onClick={handleClick}
        onPointerOver={() => {
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        <boxGeometry args={[0.06, 0.06, 0.16]} />
        <meshBasicMaterial color="#8be9fd" />
      </instancedMesh>
      {showMarker && (
        <mesh ref={markerRef}>
          <sphereGeometry args={[0.05, 16, 16]} />
          <meshBasicMaterial color="#ffb86c" />
        </mesh>
      )}
    </group>
  );
}
