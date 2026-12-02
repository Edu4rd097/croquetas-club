from .base import *  # noqa: F401,F403

DEBUG = False
SECRET_KEY = "test-secret-key-que-no-se-usa-fuera-de-pruebas-0123456789"
SIMPLE_JWT["SIGNING_KEY"] = SECRET_KEY  # noqa: F405
SIMULATED_WEBHOOK_SECRET = "test-simulated-secret"
DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ":memory:"}}
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
CELERY_TASK_ALWAYS_EAGER = True
CELERY_BROKER_URL = "memory://"
MEDIA_ROOT = BASE_DIR / ".test-media"  # noqa: F405
REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"] = {k: "10000/min" for k in REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]}  # noqa: F405
PAYMENTS_PROVIDER = "simulated"
SIMULATED_PAYMENTS_ENABLED = True
MERCADOPAGO_ACCESS_TOKEN = "TEST-token"
MERCADOPAGO_WEBHOOK_SECRET = "mp-test-secret"
MERCADOPAGO_API_URL = "https://mp.test"
