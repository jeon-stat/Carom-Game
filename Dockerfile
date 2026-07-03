FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY backend/physics_server/requirements.txt backend/physics_server/requirements.txt
RUN pip install --no-cache-dir -r backend/physics_server/requirements.txt

COPY . .

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.physics_server.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
