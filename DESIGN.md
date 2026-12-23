# System Architecture & Design

1. **Client Viewport (rontend/):** React Three Fiber (@react-three/fiber) renders a custom Three.js point-cloud shader during inference and loads finished .glb meshes via useGLTF.
2. **Inference API (ackend/):** FastAPI handles multipart uploads, strips backgrounds via embg, routes requests to 360° 3D diffusion models (with a local 	rimesh heightmap fallback), and serves .glb outputs.