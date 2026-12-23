# Tripo 3D Studio Clone

An open-source, full-stack AI 3D model generator and WebGL studio built with **FastAPI**, **React Three Fiber**, and **Next.js**. Generate 360° 3D .glb meshes from text prompts or 2D images with automatic background removal.

## Features
- **Text-to-3D & Image-to-3D:** Generate 3D meshes from natural language prompts or uploaded images.
- **Automatic Background Removal:** Isolates subjects cleanly using embg before reconstruction.
- **Interactive 3D Viewport:** Orbit, zoom, inspect wireframes, and preview models with studio lighting.
- **One-Click Export:** Download standard .glb assets ready for Blender, Unity, or Unreal Engine.

## Project Structure
```text
tripo-clone/
├── backend/          # FastAPI server, rembg, trimesh, and AI 3D inference
├── frontend/         # Next.js + Tailwind CSS + React Three Fiber 3D viewer
├── DESIGN.md         # System architecture and 3D pipeline notes
├── CONTRIBUTING.md   # Guidelines for contributing
└── LICENSE           # MIT License
```

## Quick Start

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

### 2. Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```