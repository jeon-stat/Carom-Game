FROM python:3.12-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    NUMBA_CPU_NAME=generic \
    NUMBA_CACHE_DIR=/opt/numba-cache \
    OPENBLAS_NUM_THREADS=1 \
    OMP_NUM_THREADS=1

WORKDIR /app

# Panda3D is imported by pooltool even when only its headless physics API is used.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libegl1 libglib2.0-0 libx11-6 libxext6 libxrender1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/physics_server/requirements.txt backend/physics_server/requirements.txt
RUN pip install --no-cache-dir -r backend/physics_server/requirements.txt

COPY . .

# Compile the physics kernels into the image so a small instance can serve its
# first shot without doing JIT compilation. Generic CPU code is portable across
# Render build and runtime hosts. This also rejects a broken image at build time.
RUN python backend/physics_server/validate_representative_shots.py

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn backend.physics_server.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
