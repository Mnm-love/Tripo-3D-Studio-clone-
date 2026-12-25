"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { GLTFExporter } from "three/examples/jsm/exporters/GLTFExporter.js";
import { Canvas } from "@react-three/fiber";
import { Environment, OrbitControls, Stage, useGLTF } from "@react-three/drei";
import { Download, ImagePlus, LoaderCircle, Sparkles } from "lucide-react";

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

type GenerateResult = {
  job_id: string;
  status: string;
  model_url: string | null;
  error?: string;
};

function Model({ url, wireframe }: { url: string; wireframe: boolean }) {
  const gltf = useGLTF(url);

  useEffect(() => {
    gltf.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.material = Array.isArray(object.material)
          ? object.material.map((material) => material.clone())
          : object.material.clone();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach((material) => {
          material.wireframe = wireframe;
        });
      }
    });
  }, [gltf.scene, wireframe]);

  return <primitive object={gltf.scene} />;
}

function PreviewMesh({ wireframe }: { wireframe: boolean }) {
  return (
    <mesh>
      <boxGeometry args={[1.4, 1.4, 1.4]} />
      <meshStandardMaterial color="#f59e0b" wireframe={wireframe} roughness={0.35} />
    </mesh>
  );
}

export default function StudioPage() {
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [modelBlob, setModelBlob] = useState<Blob | null>(null);
  const [status, setStatus] = useState("Ready");
  const [isGenerating, setIsGenerating] = useState(false);
  const [wireframe, setWireframe] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      if (modelUrl) URL.revokeObjectURL(modelUrl);
    };
  }, [modelUrl]);

  const handleFile = (selectedFile: File | null) => {
    setFile(selectedFile);
    setPreviewUrl((current) => {
      if (current) URL.revokeObjectURL(current);
      return selectedFile ? URL.createObjectURL(selectedFile) : null;
    });
    setStatus(selectedFile ? "Image loaded - ready to generate" : "Ready");
  };

  const fullModelUrl = useMemo(() => {
    if (!modelUrl) return null;
    if (modelUrl.startsWith("blob:") || modelUrl.startsWith("data:")) return modelUrl;
    return `${API_URL}${modelUrl}`;
  }, [modelUrl]);

  const generate = async () => {
    if (!file && !prompt.trim()) {
      setStatus("Upload an image or enter a prompt.");
      return;
    }

    setIsGenerating(true);
    setStatus("Generating 3D model...");
    setModelUrl(null);
    setModelBlob(null);

    if (!API_URL) {
      try {
        setStatus("Creating browser demo model...");
        await new Promise((resolve) => setTimeout(resolve, 450));
        const scene = new THREE.Scene();
        let geometry: THREE.BufferGeometry;
        const normalizedPrompt = prompt.toLowerCase();
        if (normalizedPrompt.includes("sphere") || normalizedPrompt.includes("orb") || normalizedPrompt.includes("planet")) {
          geometry = new THREE.IcosahedronGeometry(1.05, 3);
        } else if (normalizedPrompt.includes("cylinder") || normalizedPrompt.includes("bottle") || normalizedPrompt.includes("tower")) {
          geometry = new THREE.CylinderGeometry(0.75, 0.75, 1.8, 32);
        } else if (normalizedPrompt.includes("cone") || normalizedPrompt.includes("pyramid")) {
          geometry = new THREE.ConeGeometry(1.05, 1.8, 32);
        } else {
          geometry = new THREE.BoxGeometry(1.8, 1.4, 1.4);
        }

        const material = new THREE.MeshStandardMaterial({
          color: normalizedPrompt.includes("blue") ? "#3b82f6"
            : normalizedPrompt.includes("green") ? "#22c55e"
            : normalizedPrompt.includes("purple") ? "#a855f7"
            : "#f59e0b",
          metalness: 0.05,
          roughness: 0.55,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = "Tripo Demo Model";
        scene.add(mesh);

        const exporter = new GLTFExporter();
        const binary = await new Promise<ArrayBuffer>((resolve, reject) => {
          exporter.parse(
            scene,
            (result) => resolve(result as ArrayBuffer),
            (error) => reject(error),
            { binary: true, onlyVisible: true },
          );
        });
        const blob = new Blob([binary], { type: "model/gltf-binary" });
        setModelBlob(blob);
        setModelUrl(URL.createObjectURL(blob));
        setStatus("Model ready");
        setIsGenerating(false);
        return;
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "Could not create the demo model");
        setIsGenerating(false);
        return;
      }
    }

    const form = new FormData();
    if (file) form.append("file", file);
    if (prompt.trim()) form.append("prompt", prompt.trim());

    try {
      const response = await fetch(`${API_URL}/api/generate`, {
        method: "POST",
        body: form,
      });
      const result: GenerateResult = await response.json();
      if (!response.ok) {
        throw new Error((result as unknown as { detail?: string }).detail || "Generation failed");
      }
      if (result.status !== "completed" || !result.model_url) {
        throw new Error(result.error || "Model generation did not complete");
      }
      setModelUrl(result.model_url);
      setStatus("Model ready");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not reach the backend");
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadModel = async () => {
    if (!modelUrl) return;
    try {
      if (modelBlob) {
        const href = URL.createObjectURL(modelBlob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = "tripo-model.glb";
        anchor.click();
        URL.revokeObjectURL(href);
        return;
      }
      const response = await fetch(`${API_URL}${modelUrl}`);
      if (!response.ok) throw new Error("Download failed");
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = "tripo-model.glb";
      anchor.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Download failed");
    }
  };

  return (
    <div className="studio-shell">
      <aside className="control-panel">
        <div>
          <p className="eyebrow">AI 3D STUDIO</p>
          <h1>Tripo 3D Studio</h1>
        </div>

        <label className="field-label" htmlFor="prompt">Text prompt</label>
        <textarea
          id="prompt"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          placeholder="A low-poly orange robot"
          rows={3}
          disabled={isGenerating}
        />

        <div className="divider"><span>or</span></div>

        <label className="upload-card" htmlFor="image-upload">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="Uploaded preview" />
          ) : (
            <span className="upload-empty">
              <ImagePlus size={22} />
              Upload an image
            </span>
          )}
          <input
            id="image-upload"
            type="file"
            accept="image/*"
            onChange={(event) => handleFile(event.target.files?.[0] || null)}
            disabled={isGenerating}
          />
        </label>

        <button className="generate-button" onClick={generate} disabled={isGenerating}>
          {isGenerating ? <LoaderCircle className="spin" size={18} /> : <Sparkles size={18} />}
          {isGenerating ? "Generating..." : "Generate 3D Model"}
        </button>

        <div className="status-row">
          <span className={isGenerating ? "status-dot active" : "status-dot"} />
          <p>{status}</p>
        </div>
      </aside>

      <main className="viewport">
        <div className="viewport-toolbar">
          <button
            className={wireframe ? "tool-button active" : "tool-button"}
            onClick={() => setWireframe((current) => !current)}
            type="button"
          >
            Wireframe
          </button>
          <button
            className="tool-button"
            onClick={downloadModel}
            type="button"
            disabled={!modelUrl}
          >
            <Download size={15} /> Export .glb
          </button>
        </div>

        <Canvas camera={{ position: [0, 1.8, 4.5], fov: 42 }} shadows>
          <Suspense fallback={<PreviewMesh wireframe={wireframe} />}>
            <Stage environment={null} intensity={0.7}>
              {fullModelUrl ? (
                <Model url={fullModelUrl} wireframe={wireframe} />
              ) : (
                <PreviewMesh wireframe={wireframe} />
              )}
            </Stage>
          </Suspense>
          <Environment preset="city" />
          <OrbitControls makeDefault autoRotate={!fullModelUrl} minDistance={2} maxDistance={10} />
        </Canvas>
      </main>
    </div>
  );
}
