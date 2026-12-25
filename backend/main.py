import io
import os
import uuid
from pathlib import Path
from typing import Optional

import numpy as np
import trimesh
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from pydantic import BaseModel


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "outputs"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="Tripo 3D Studio Clone API")

allowed_origins = os.getenv("CORS_ALLOWED_ORIGINS", "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins.split(",")],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

jobs: dict[str, dict] = {}


class TextPrompt(BaseModel):
    prompt: str


@app.get("/")
def health_check():
    return {
        "status": "online",
        "service": "Tripo 3D Clone Backend",
        "message": "Upload an image or enter a prompt to generate a model.",
    }


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/api/models/{job_id}")
def download_model(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job["status"] != "completed":
        raise HTTPException(status_code=409, detail="Model is not ready")
    path = OUTPUT_DIR / f"{job_id}.glb"
    if not path.exists():
        raise HTTPException(status_code=404, detail="Model file not found")
    return FileResponse(path, media_type="model/gltf-binary", filename=f"{job_id}.glb")


def remove_background(image: Image.Image) -> Image.Image:
    if os.getenv("ENABLE_REMBG", "").lower() not in {"1", "true", "yes"}:
        return image
    try:
        from rembg import remove

        return remove(image)
    except Exception:
        return image


def prompt_mesh(prompt: str) -> trimesh.Trimesh:
    seed = sum((index + 1) * ord(char) for index, char in enumerate(prompt.lower()))
    rng = np.random.default_rng(seed or 1)
    height = 0.6 + (seed % 9) * 0.06
    width = 0.9 + (rng.random() * 0.5)
    depth = 0.7 + (rng.random() * 0.4)

    mesh = trimesh.creation.box(extents=[width, height, depth])
    mesh.apply_translation([0, height / 2, 0])

    if any(word in prompt.lower() for word in ("sphere", "ball", "planet", "orb")):
        mesh = trimesh.creation.icosphere(subdivisions=3, radius=max(width, height, depth) / 2)
    elif any(word in prompt.lower() for word in ("cylinder", "bottle", "vase", "tower")):
        mesh = trimesh.creation.cylinder(
            radius=max(width, depth) / 2,
            height=height,
            sections=32,
        )
    return mesh


def image_heightmap(image: Image.Image) -> trimesh.Trimesh:
    image = remove_background(image)
    image = ImageOps.exif_transpose(image).convert("RGBA")
    alpha = np.asarray(image.getchannel("A"), dtype=np.float32) / 255.0
    rgb = np.asarray(image.convert("RGB"), dtype=np.float32)
    luminance = (
        rgb[:, :, 0] * 0.299 + rgb[:, :, 1] * 0.587 + rgb[:, :, 2] * 0.114
    )

    size = 48
    mask = Image.fromarray((alpha * 255).astype(np.uint8)).resize(
        (size, size), Image.Resampling.BILINEAR
    )
    gray = Image.fromarray(luminance.astype(np.uint8)).resize(
        (size, size), Image.Resampling.BILINEAR
    )
    alpha_grid = np.asarray(mask, dtype=np.float32) / 255.0
    gray_grid = np.asarray(gray, dtype=np.float32) / 255.0
    height_grid = gray_grid * alpha_grid * 0.8

    vertices = []
    for row in range(size):
        z = (row - (size - 1) / 2) / (size - 1)
        for column in range(size):
            x = (column - (size - 1) / 2) / (size - 1)
            y = height_grid[row, column] - 0.25
            vertices.append([x * 2.4, y, z * 2.4])

    faces = []
    for row in range(size - 1):
        for column in range(size - 1):
            a = row * size + column
            b = a + 1
            c = a + size
            d = c + 1
            faces.extend([[a, c, b], [b, c, d]])

    mesh = trimesh.Trimesh(
        vertices=np.asarray(vertices, dtype=np.float32),
        faces=np.asarray(faces, dtype=np.int32),
        process=True,
    )
    return mesh


@app.post("/api/generate")
async def generate_3d(
    request: Request,
    file: Optional[UploadFile] = File(default=None),
    prompt: Optional[str] = Form(default=None),
):
    if request.headers.get("content-type", "").startswith("application/json"):
        try:
            body = await request.json()
            prompt = body.get("prompt") if isinstance(body, dict) else None
        except Exception:
            prompt = None

    prompt = (prompt or "").strip()
    if file is None and not prompt:
        raise HTTPException(
            status_code=422,
            detail="Provide an image file or a text prompt.",
        )

    job_id = str(uuid.uuid4())
    filename = file.filename if file else None
    jobs[job_id] = {
        "job_id": job_id,
        "filename": filename,
        "prompt": prompt or None,
        "status": "processing",
        "model_url": None,
    }

    try:
        if file is not None:
            content = await file.read()
            if not content:
                raise HTTPException(status_code=400, detail="Uploaded file is empty.")
            image_extension = (Path(file.filename or "").suffix.lower() in {
                ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".gif", ".tiff"
            })
            if file.content_type and not file.content_type.startswith("image/") and not image_extension:
                raise HTTPException(status_code=400, detail="Uploaded file must be an image.")
            try:
                image = Image.open(io.BytesIO(content))
                image.verify()
                image = Image.open(io.BytesIO(content))
            except Exception as exc:
                raise HTTPException(status_code=400, detail="Invalid image file.") from exc
            mesh = image_heightmap(image)
        else:
            mesh = prompt_mesh(prompt)

        mesh.apply_translation([0, 0, 0])
        mesh.export(OUTPUT_DIR / f"{job_id}.glb", file_type="glb")
        model_url = f"/api/models/{job_id}"
        jobs[job_id].update(
            status="completed",
            model_url=model_url,
            filename=filename,
        )
    except HTTPException:
        jobs[job_id]["status"] = "failed"
        raise
    except Exception as exc:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(exc)
        raise HTTPException(status_code=500, detail="Could not generate the 3D model.") from exc

    return jobs[job_id]


@app.post("/api/text-to-3d")
def generate_from_prompt(body: TextPrompt):
    prompt = body.prompt.strip()
    if not prompt:
        raise HTTPException(status_code=422, detail="Prompt cannot be empty.")

    job_id = str(uuid.uuid4())
    jobs[job_id] = {
        "job_id": job_id,
        "filename": None,
        "prompt": prompt,
        "status": "processing",
        "model_url": None,
    }
    try:
        mesh = prompt_mesh(prompt)
        mesh.export(OUTPUT_DIR / f"{job_id}.glb", file_type="glb")
        jobs[job_id].update(
            status="completed",
            model_url=f"/api/models/{job_id}",
        )
        return jobs[job_id]
    except Exception as exc:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(exc)
        raise HTTPException(status_code=500, detail="Could not generate the 3D model.") from exc


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
