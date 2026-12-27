import hashlib
from pathlib import Path
from fastapi import UploadFile


def compute_file_hash(file_path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute the SHA-256 hex digest of a file using fixed-size chunks."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(chunk_size):
            h.update(chunk)
    return h.hexdigest()


def save_and_hash_upload(upload: UploadFile, target_path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Stream an UploadFile to disk while computing its SHA-256 hex digest in one pass."""
    h = hashlib.sha256()
    upload.file.seek(0)
    with open(target_path, "wb") as buf:
        while chunk := upload.file.read(chunk_size):
            h.update(chunk)
            buf.write(chunk)
    return h.hexdigest()
