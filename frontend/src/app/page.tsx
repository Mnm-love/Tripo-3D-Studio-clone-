"use client";
import React, { useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stage } from "@react-three/drei";

export default function StudioPage() {
  const [status, setStatus] = useState("Ready");

  return (
    <div className="flex h-screen bg-zinc-950 text-white">
      {/* Left Sidebar - Generation Tools */}
      <aside className="w-80 border-r border-zinc-800 p-4 flex flex-col gap-4">
        <h1 className="text-lg font-bold text-amber-400">3D Studio Clone</h1>
        <input
          type="file"
          accept="image/*"
          onChange={() => setStatus("Image loaded - ready to generate")}
          className="text-sm file:mr-3 file:py-2 file:px-3 file:rounded file:bg-zinc-800 file:text-white"
        />
        <button
          onClick={() => setStatus("Generating 3D point cloud...")}
          className="w-full py-2.5 rounded-lg bg-amber-400 text-black font-semibold hover:bg-amber-300"
        >
          Generate 3D Model
        </button>
        <p className="text-xs text-zinc-400">Status: {status}</p>
      </aside>

      {/* Center 3D Viewport */}
      <main className="flex-1 relative">
        <Canvas camera={{ position: [0, 1.5, 4], fov: 45 }}>
          <Stage environment="city" intensity={0.6}>
            <mesh>
              <boxGeometry args={[1, 1, 1]} />
              <meshStandardMaterial color="#f59e0b" wireframe />
            </mesh>
          </Stage>
          <OrbitControls makeDefault />
        </Canvas>
      </main>
    </div>
  );
}
