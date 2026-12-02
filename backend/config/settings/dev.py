from .base import *  # noqa: F401,F403
from .base import env, env_list

DEBUG = True
SECRET_KEY = SECRET_KEY or "dev-insecure-key-solo-para-desarrollo-local-0123456789"  # noqa: F405
SIMPLE_JWT["SIGNING_KEY"] = SIMPLE_JWT["SIGNING_KEY"] or SECRET_KEY  # noqa: F405
SIMULATED_WEBHOOK_SECRET = SIMULATED_WEBHOOK_SECRET or SECRET_KEY  # noqa: F405
REFRESH_COOKIE_SECURE = False
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,[::1]")
CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].update({"auth": "60/min", "register": "30/min"})  # noqa: F405
PUBLIC_API_URL = env("PUBLIC_API_URL", "http://localhost:8000")
