from __future__ import annotations

import os
import sys
import tempfile
import uuid
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from Collection1.src.analyzer import analyze_documents

MAX_FILES = 20
MAX_FILE_BYTES = 20 * 1024 * 1024
MAX_TOTAL_BYTES = 60 * 1024 * 1024
CHUNK_BYTES = 1024 * 1024

app = FastAPI(
    title="Adobe Round 1B Document Analyzer",
    description="Upload PDFs and retrieve sections ranked for a persona and task.",
    version="1.0.0",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("FRONTEND_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.post("/api/analyze")
async def analyze(
    persona: str = Form(...),
    task: str = Form(...),
    files: list[UploadFile] = File(...),
):
    persona = persona.strip()
    task = task.strip()
    if not persona:
        raise HTTPException(status_code=422, detail="Enter a persona.")
    if not task:
        raise HTTPException(status_code=422, detail="Enter the task to be done.")
    if len(persona) > 200:
        raise HTTPException(status_code=422, detail="Persona must be 200 characters or fewer.")
    if len(task) > 5000:
        raise HTTPException(status_code=422, detail="Task must be 5,000 characters or fewer.")
    if not files:
        raise HTTPException(status_code=422, detail="Upload at least one PDF.")
    if len(files) > MAX_FILES:
        raise HTTPException(
            status_code=413,
            detail=f"Upload no more than {MAX_FILES} PDFs at a time.",
        )

    total_bytes = 0
    with tempfile.TemporaryDirectory(prefix="round1b-") as temp_dir:
        saved_documents = []

        for index, upload in enumerate(files):
            raw_name = upload.filename or f"document-{index + 1}.pdf"
            display_name = Path(raw_name.replace("\\", "/")).name
            if not display_name.lower().endswith(".pdf"):
                await upload.close()
                raise HTTPException(
                    status_code=415,
                    detail=f"{display_name} is not a PDF file.",
                )

            destination = Path(temp_dir) / f"{index + 1:02d}-{uuid.uuid4().hex}.pdf"
            file_bytes = 0
            first_chunk = True
            try:
                with destination.open("wb") as output:
                    while True:
                        chunk = await upload.read(CHUNK_BYTES)
                        if not chunk:
                            break

                        if first_chunk:
                            first_chunk = False
                            if b"%PDF-" not in chunk[:1024]:
                                raise HTTPException(
                                    status_code=415,
                                    detail=f"{display_name} does not look like a PDF.",
                                )

                        file_bytes += len(chunk)
                        total_bytes += len(chunk)
                        if file_bytes > MAX_FILE_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail=f"{display_name} exceeds the 20 MB file limit.",
                            )
                        if total_bytes > MAX_TOTAL_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail="The combined upload exceeds the 60 MB limit.",
                            )
                        output.write(chunk)

                if file_bytes == 0:
                    raise HTTPException(
                        status_code=400,
                        detail=f"{display_name} is empty.",
                    )
                saved_documents.append((display_name, destination))
            finally:
                await upload.close()

        try:
            return await run_in_threadpool(
                analyze_documents,
                saved_documents,
                persona,
                task,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
