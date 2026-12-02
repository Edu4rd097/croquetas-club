# syntax=docker/dockerfile:1
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN apt-get update && apt-get install -y --no-install-recommends libjpeg62-turbo zlib1g fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 app
WORKDIR /app
COPY backend/requirements ./requirements
RUN pip install -r requirements/prod.txt
COPY backend/ .
RUN DJANGO_SECRET_KEY=build-only-key-build-only-key-build-only-key-000000 REDIS_URL=redis://x \
    DJANGO_SETTINGS_MODULE=config.settings.prod python manage.py collectstatic --noinput \
    && mkdir -p /app/media && chown -R app:app /app
USER app
EXPOSE 8000
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--timeout", "60", "--access-logfile", "-"]
