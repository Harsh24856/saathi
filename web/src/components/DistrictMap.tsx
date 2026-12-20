"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { DISTRICTS } from "@/lib/districts";
import { BRAND } from "@/lib/palette";

export type DistrictStat = { district: string; refer: number; answer: number; refuse: number };

const GAP = 1.15;
const CENTER = new THREE.Vector3(3 * GAP, 0, 2.5 * GAP);
const LOW = new THREE.Color(BRAND.slate);
const HIGH = new THREE.Color(BRAND.accent);
const tilePos = (col: number, row: number) => new THREE.Vector3(col * GAP, 0, row * GAP).sub(CENTER);

function Tile({ name, col, row, refer, max, selected, onSelect }: {
  name: string; col: number; row: number; refer: number; max: number; selected: boolean; onSelect: (n: string) => void;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const height = 0.15 + (refer / max) * 2.4;
  const color = useMemo(() => LOW.clone().lerp(HIGH, refer / max), [refer, max]);
  const pos = tilePos(col, row);
  useFrame(() => {
    const m = mesh.current!;
    m.scale.y += (height - m.scale.y) * 0.1; // rises to its referral count
    m.position.y = m.scale.y / 2;
  });
  return (
    <mesh
      ref={mesh}
      position={[pos.x, 0, pos.z]}
      scale={[1, 0.01, 1]}
      onClick={(e) => (e.stopPropagation(), onSelect(name))}
      onPointerOver={() => (document.body.style.cursor = "pointer")}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color={color} emissive={selected ? BRAND.amber : "#000000"} emissiveIntensity={selected ? 0.45 : 0} roughness={0.6} />
    </mesh>
  );
}

function CameraRig({ selected }: { selected: string | null }) {
  const look = useRef(new THREE.Vector3());
  useFrame(({ camera }) => {
    const d = DISTRICTS.find((x) => x.name === selected);
    const target = d ? tilePos(d.col, d.row) : new THREE.Vector3();
    const eye = d ? target.clone().add(new THREE.Vector3(0, 4.5, 4.5)) : new THREE.Vector3(0, 12, 11);
    camera.position.lerp(eye, 0.06);
    look.current.lerp(target, 0.06);
    camera.lookAt(look.current);
  });
  return null;
}

/** Punjab's districts as a 3D tile map, each tile raised by its referral count. */
export function DistrictMap({ stats, selected, onSelect }: { stats: DistrictStat[]; selected: string | null; onSelect: (n: string | null) => void }) {
  const byName = new Map(stats.map((s) => [s.district, s]));
  const max = Math.max(1, ...stats.map((s) => s.refer));
  return (
    <Canvas camera={{ position: [0, 12, 11], fov: 40 }} dpr={[1, 1.75]} onPointerMissed={() => onSelect(null)}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 10, 6]} intensity={1.4} />
      {DISTRICTS.map((d) => (
        <Tile key={d.name} {...d} refer={byName.get(d.name)?.refer ?? 0} max={max} selected={selected === d.name} onSelect={onSelect} />
      ))}
      <CameraRig selected={selected} />
    </Canvas>
  );
}
