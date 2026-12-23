from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import uuid

app = FastAPI(title="Tripo Clone API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def health_check():
    return {"status": "online", "service": "Tripo 3D Clone Backend"}

@app.post("/api/generate")
async def generate_3d(file: UploadFile = File(...)):
    job_id = str(uuid.uuid4())
    # TODO: Pass uploaded image to Hunyuan3D / TripoSR pipeline
    return {
        "job_id": job_id,
        "filename": file.filename,
        "status": "processing",
        "model_url": "/sample.glb"
    }
