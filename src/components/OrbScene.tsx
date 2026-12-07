import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  ContactShadows,
  Environment,
  Float,
  Lightformer,
  RoundedBox,
} from "@react-three/drei";
import * as THREE from "three";

function roundedPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function spacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number
) {
  let cursor = x;
  for (const character of text) {
    ctx.fillText(character, cursor, y);
    cursor += ctx.measureText(character).width + spacing;
  }
}

function drawQr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number
) {
  const modules = 21;
  const cell = size / modules;
  const grid: number[][] = Array.from({ length: modules }, () =>
    Array(modules).fill(0)
  );

  const setFinder = (ox: number, oy: number) => {
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 7; col++) {
        const outer = col === 0 || col === 6 || row === 0 || row === 6;
        const inner = col >= 2 && col <= 4 && row >= 2 && row <= 4;
        grid[oy + row][ox + col] = outer || inner ? 1 : 0;
      }
    }
  };

  setFinder(0, 0);
  setFinder(14, 0);
  setFinder(0, 14);

  for (let index = 8; index < 13; index++) {
    grid[6][index] = index % 2 === 0 ? 1 : 0;
    grid[index][6] = index % 2 === 0 ? 1 : 0;
  }

  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (grid[row][col]) continue;
      const reserved =
        (col < 8 && row < 8) ||
        (col > 12 && row < 8) ||
        (col < 8 && row > 12);
      if (reserved) continue;
      grid[row][col] = (col * 7 + row * 13 + col * row + 3) % 5 === 0 ? 1 : 0;
    }
  }

  ctx.fillStyle = "#fcfaf6";
  for (let row = 0; row < modules; row++) {
    for (let col = 0; col < modules; col++) {
      if (!grid[row][col]) continue;
      const inset = 1.2;
      ctx.fillRect(
        x + col * cell + inset,
        y + row * cell + inset,
        cell - inset * 2,
        cell - inset * 2
      );
    }
  }

  const centerX = x + size / 2;
  const centerY = y + size / 2;
  ctx.fillStyle = "#f5a623";
  ctx.beginPath();
  ctx.arc(centerX, centerY, cell * 2.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#140f0a";
  ctx.font = `700 ${cell * 2.3}px "Space Grotesk", "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("S", centerX, centerY + cell * 0.12);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

function useCardTexture() {
  const texture = useMemo(() => {
    const width = 1280;
    const height = 800;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return new THREE.CanvasTexture(canvas);

    ctx.clearRect(0, 0, width, height);

    const edge = ctx.createLinearGradient(24, 24, width - 24, height - 24);
    edge.addColorStop(0, "rgba(255, 255, 255, 0.58)");
    edge.addColorStop(0.38, "rgba(20, 15, 10, 0.08)");
    edge.addColorStop(1, "rgba(20, 15, 10, 0.18)");
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    roundedPath(ctx, 24, 24, width - 48, height - 48, 30);
    ctx.stroke();

    ctx.fillStyle = "#d98a0f";
    ctx.fillRect(58, 150, 96, 5);

    ctx.textAlign = "left";
    ctx.fillStyle = "#140f0a";
    ctx.font = '700 78px "Space Grotesk", "Segoe UI", sans-serif';
    spacedText(ctx, "SILVERI", 56, 128, 2);

    ctx.fillStyle = "rgba(20, 15, 10, 0.62)";
    ctx.font = '600 23px Inter, "Segoe UI", sans-serif';
    spacedText(ctx, "CONNECT", 58, 176, 8.5);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(20, 15, 10, 0.48)";
    ctx.font = '600 19px Inter, "Segoe UI", sans-serif';
    ctx.fillText("NFC  /  DIGITAL CARD", 1218, 94);

    ctx.strokeStyle = "rgba(217, 138, 15, 0.16)";
    ctx.lineWidth = 3;
    for (const radius of [74, 118, 162]) {
      ctx.beginPath();
      ctx.arc(430, 390, radius, -Math.PI * 0.34, Math.PI * 0.34);
      ctx.stroke();
    }

    const chip = ctx.createLinearGradient(150, 556, 270, 648);
    chip.addColorStop(0, "#f7d488");
    chip.addColorStop(0.45, "#d9a441");
    chip.addColorStop(1, "#a66c0f");
    ctx.fillStyle = chip;
    roundedPath(ctx, 150, 556, 116, 86, 14);
    ctx.fill();
    ctx.strokeStyle = "rgba(92, 61, 8, 0.55)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = "rgba(92, 61, 8, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(150, 599);
    ctx.lineTo(266, 599);
    ctx.moveTo(208, 556);
    ctx.lineTo(208, 642);
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = "#140f0a";
    ctx.font = '600 48px "Space Grotesk", "Segoe UI", sans-serif';
    ctx.fillText("One tap.", 56, 718);

    ctx.fillStyle = "rgba(20, 15, 10, 0.62)";
    ctx.font = '500 27px Inter, "Segoe UI", sans-serif';
    ctx.fillText("Every connection.", 58, 756);

    ctx.fillStyle = "rgba(20, 15, 10, 0.44)";
    ctx.font = '600 15px Inter, "Segoe UI", sans-serif';
    spacedText(ctx, "DIGITAL TOOLS FOR REAL INDIAN BUSINESS", 58, 206, 2.2);

    ctx.fillStyle = "#140f0a";
    roundedPath(ctx, 650, 150, 486, 486, 42);
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 166, 35, 0.34)";
    ctx.lineWidth = 3;
    ctx.stroke();

    drawQr(ctx, 704, 204, 378);

    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(255, 210, 122, 0.82)";
    ctx.font = '600 18px Inter, "Segoe UI", sans-serif';
    ctx.fillText("SCAN TO CONNECT", 893, 684);

    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(20, 15, 10, 0.52)";
    ctx.font = '600 18px Inter, "Segoe UI", sans-serif';
    ctx.fillText("silvericonnect.in", 1218, 752);

    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.anisotropy = 8;
    result.needsUpdate = true;
    return result;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function useBrushedTexture() {
  const texture = useMemo(() => {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return new THREE.CanvasTexture(canvas);

    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);

    for (let index = 0; index < 1400; index++) {
      const y = Math.random() * size;
      const alpha = Math.random() * 0.13;
      ctx.strokeStyle =
        Math.random() > 0.5
          ? `rgba(255, 255, 255, ${alpha})`
          : `rgba(0, 0, 0, ${alpha})`;
      ctx.lineWidth = 0.5 + Math.random() * 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y + Math.random() * 0.8);
      ctx.stroke();
    }

    const result = new THREE.CanvasTexture(canvas);
    result.wrapS = THREE.RepeatWrapping;
    result.wrapT = THREE.RepeatWrapping;
    result.repeat.set(2, 2);
    result.needsUpdate = true;
    return result;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function useAuraTexture() {
  const texture = useMemo(() => {
    const size = 384;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return new THREE.CanvasTexture(canvas);

    ctx.clearRect(0, 0, size, size);
    const glow = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    glow.addColorStop(0, "rgba(255, 214, 132, 0.23)");
    glow.addColorStop(0.34, "rgba(245, 166, 35, 0.13)");
    glow.addColorStop(0.62, "rgba(234, 228, 216, 0.04)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);

    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    result.needsUpdate = true;
    return result;
  }, []);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function NFCWaves({ lite }: { lite: boolean }) {
  const radii = [0.2, 0.31, 0.42];
  const arcs = useRef<Array<THREE.Mesh | null>>([]);

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;
    arcs.current.forEach((arc, index) => {
      if (!arc) return;
      const pulse = (Math.sin(elapsed * 1.5 - index * 0.9) + 1) / 2;
      arc.scale.setScalar(0.94 + pulse * 0.13);
      const material = arc.material as THREE.MeshStandardMaterial;
      material.opacity = 0.34 + pulse * (0.56 - index * 0.1);
    });
  });

  return (
    <group position={[-0.58, 0.02, 0.05]} rotation={[0, 0, Math.PI * 0.75]}>
      {radii.map((radius, index) => (
        <mesh
          key={radius}
          ref={(node) => {
            arcs.current[index] = node;
          }}
        >
          <torusGeometry
            args={[radius, 0.016, lite ? 8 : 12, lite ? 28 : 48, Math.PI * 0.52]}
          />
          <meshStandardMaterial
            color="#f5a623"
            emissive="#f5a623"
            emissiveIntensity={0.8 - index * 0.14}
            metalness={0.55}
            roughness={0.3}
            transparent
            opacity={0.9 - index * 0.12}
          />
        </mesh>
      ))}
      <mesh>
        <sphereGeometry args={[0.034, 12, 12]} />
        <meshStandardMaterial
          color="#ffd27a"
          emissive="#f5a623"
          emissiveIntensity={1.35}
        />
      </mesh>
    </group>
  );
}

function Scene({ lite }: { lite: boolean }) {
  const group = useRef<THREE.Group>(null);
  const card = useCardTexture();
  const brushed = useBrushedTexture();
  const aura = useAuraTexture();

  useFrame((state, delta) => {
    if (!group.current) return;
    const elapsed = state.clock.elapsedTime;
    const targetY =
      -0.3 + Math.sin(elapsed * 0.3) * 0.18 + state.pointer.x * 0.12;
    const targetX =
      0.18 + Math.sin(elapsed * 0.24) * 0.035 + state.pointer.y * 0.1;
    const targetZ = 0.05 + Math.sin(elapsed * 0.21) * 0.02;

    group.current.rotation.y = THREE.MathUtils.damp(
      group.current.rotation.y,
      targetY,
      2.4,
      delta
    );
    group.current.rotation.x = THREE.MathUtils.damp(
      group.current.rotation.x,
      targetX,
      2.4,
      delta
    );
    group.current.rotation.z = THREE.MathUtils.damp(
      group.current.rotation.z,
      targetZ,
      2.4,
      delta
    );
  });

  return (
    <>
      <group ref={group} rotation={[0.18, -0.3, 0.05]}>
        <Float speed={1.05} rotationIntensity={0.12} floatIntensity={0.36}>
          <mesh position={[0, 0, -0.12]}>
            <planeGeometry args={[3.1, 2.2]} />
            <meshBasicMaterial
              map={aura}
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              opacity={lite ? 0.32 : 0.42}
              toneMapped={false}
            />
          </mesh>

          <RoundedBox
            args={[2.2, 1.38, 0.085]}
            radius={0.11}
            smoothness={lite ? 2 : 5}
          >
            <meshPhysicalMaterial
              color="#e7e1d6"
              metalness={0.88}
              roughness={0.24}
              clearcoat={1}
              clearcoatRoughness={0.2}
              envMapIntensity={1.55}
              reflectivity={0.9}
              bumpMap={brushed}
              bumpScale={0.002}
              sheen={0.28}
              sheenColor="#fcfaf6"
              sheenRoughness={0.7}
            />
          </RoundedBox>

          <mesh position={[0, 0, -0.048]}>
            <planeGeometry args={[2.08, 1.26]} />
            <meshStandardMaterial color="#1a1410" metalness={0.4} roughness={0.7} />
          </mesh>

          <mesh position={[0, 0, 0.0438]} renderOrder={2}>
            <planeGeometry args={[2.18, 1.36]} />
            <meshBasicMaterial
              map={card}
              transparent
              alphaTest={0.01}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>

          <NFCWaves lite={lite} />

          <mesh position={[0.44, 0.005, 0.049]}>
            <ringGeometry args={[0.46, 0.475, lite ? 32 : 64]} />
            <meshStandardMaterial
              color="#f5a623"
              emissive="#f5a623"
              emissiveIntensity={0.2}
              transparent
              opacity={0.42}
            />
          </mesh>

          <mesh
            position={[-0.1, -0.55, 0.2]}
            rotation={[Math.PI / 2.3, 0.2, 0.4]}
          >
            <torusGeometry args={[0.95, 0.006, 12, lite ? 72 : 140]} />
            <meshStandardMaterial
              color="#f5a623"
              emissive="#f5a623"
              emissiveIntensity={0.14}
              transparent
              opacity={0.18}
              metalness={0.65}
              roughness={0.45}
            />
          </mesh>
        </Float>

        <mesh position={[0.15, -1.15, -0.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.15, 48]} />
          <meshBasicMaterial color="#f5a623" transparent opacity={0.06} />
        </mesh>
      </group>

      <ContactShadows
        position={[0.1, -1.24, -0.2]}
        opacity={lite ? 0.3 : 0.42}
        scale={lite ? 4.7 : 7.4}
        blur={lite ? 2.8 : 4.2}
        far={3}
        color="#000000"
        frames={1}
        resolution={lite ? 128 : 256}
      />

    </>
  );
}

export default function OrbScene({ lite = false }: { lite?: boolean }) {
  return (
    <Canvas
      dpr={lite ? [1, 1.25] : [1, 1.5]}
      performance={{ min: 0.5 }}
      camera={
        lite
          ? { position: [0, 0, 4.5], fov: 40 }
          : { position: [0, 0, 5.9], fov: 38 }
      }
      gl={{
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
        toneMappingExposure: 1.1,
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
      }}
    >
      <ambientLight intensity={0.45} />
      <directionalLight position={[4, 5, 6]} intensity={1.75} color="#fbf7ef" />
      <directionalLight position={[-4, 2, 5]} intensity={0.75} color="#eae4d8" />
      <pointLight position={[-4, -1, 4]} intensity={0.9} color="#f5a623" />
      <pointLight position={[4, -3, 3]} intensity={0.85} color="#eae4d8" />
      <pointLight position={[-3, 3, -3]} intensity={0.9} color="#e7c98f" />
      <pointLight position={[0, 2, 4]} intensity={0.5} color="#fffaf2" />
      <Scene lite={lite} />
      <Environment resolution={lite ? 128 : 256}>
        <Lightformer form="rect" intensity={1.9} position={[0, 4, -8]} scale={10} />
        <Lightformer
          form="rect"
          intensity={1.3}
          position={[-5, 1, 2]}
          scale={[8, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.15}
          position={[5, -1, 2]}
          scale={[8, 8, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.8}
          color="#ffffff"
          position={[0, 5, 1]}
          scale={[8, 0.45, 1]}
        />
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#ffffff"
          rotation={[0, 0, Math.PI / 2]}
          position={[-3.6, 0, 1]}
          scale={[0.35, 6, 1]}
        />
        <Lightformer
          form="rect"
          intensity={1.35}
          color="#f5a623"
          position={[0, -4, 3]}
          scale={[5, 5, 1]}
        />
      </Environment>
    </Canvas>
  );
}
