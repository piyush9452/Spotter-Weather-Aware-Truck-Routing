# ---- 1. Build the React app ----
FROM node:20-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 2. Django API + static SPA, served by gunicorn ----
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 DJANGO_DEBUG=0 \
    FRONTEND_DIST=/app/frontend/dist SQLITE_PATH=/app/data/db.sqlite3
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ ./
COPY --from=frontend /app/frontend/dist /app/frontend/dist
RUN mkdir -p /app/data && python manage.py collectstatic --noinput
EXPOSE 8000
# Analyses call external APIs (routing + weather) and can take ~5–30 s for long trips.
CMD python manage.py migrate --noinput && \
    gunicorn spotter.wsgi:application --bind 0.0.0.0:${PORT:-8000} --workers 2 --threads 4 --timeout 120
