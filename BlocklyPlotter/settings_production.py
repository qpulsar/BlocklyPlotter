"""Üretim ayarları. Gizli bilgiler depoda değil, systemd kimlik bilgisindedir."""
import os
from pathlib import Path

from .settings import *  # noqa: F401,F403
from .settings import INSTALLED_APPS, MIDDLEWARE

HOST = os.environ['BP_HOST']
DATA_DIR = Path(os.environ['BP_DATA_DIR'])

SECRET_KEY = Path(os.environ['BP_SECRET_KEY_FILE']).read_text().strip()
if len(SECRET_KEY) < 50:
    raise RuntimeError('SECRET_KEY çok kısa')
DEBUG = False
ALLOWED_HOSTS = [HOST]
CSRF_TRUSTED_ORIGINS = [f'https://{HOST}']

DATABASES = {'default': {
    'ENGINE': 'django.db.backends.sqlite3',
    'NAME': DATA_DIR / 'db.sqlite3',
    'OPTIONS': {
        'timeout': 20,
        'transaction_mode': 'IMMEDIATE',
        'init_command': 'PRAGMA journal_mode=WAL;PRAGMA synchronous=NORMAL;',
    },
}}
MEDIA_ROOT = DATA_DIR / 'media'
STATIC_ROOT = os.environ.get('BP_STATIC_ROOT', '/nonexistent')
FILE_UPLOAD_PERMISSIONS = 0o600
STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.FileSystemStorage'},
    'staticfiles': {
        'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage',
        'OPTIONS': {'file_permissions_mode': 0o644, 'directory_permissions_mode': 0o755},
    },
}
DATA_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024

# Apache TLS'i sonlandırır; sokete yalnızca Apache bağlanabilir.
SECURE_PROXY_SSL_HEADER = ('HTTP_X_FORWARDED_PROTO', 'https')
SECURE_SSL_REDIRECT = True
# HSTS ve nosniff başlıklarını .htaccess ekler (statik dosyaları da kapsasın diye).
SECURE_HSTS_SECONDS = 0
SECURE_CONTENT_TYPE_NOSNIFF = False
SECURE_REFERRER_POLICY = 'same-origin'
SESSION_COOKIE_SECURE = True
SESSION_COOKIE_NAME = '__Host-sessionid'
SESSION_COOKIE_AGE = 60 * 60 * 24 * 7
CSRF_COOKIE_SECURE = True
X_FRAME_OPTIONS = 'DENY'

LOGIN_URL = 'login'
PASSWORD_HASHERS = [
    'django.contrib.auth.hashers.ScryptPasswordHasher',
    'django.contrib.auth.hashers.PBKDF2PasswordHasher',
]
AUTH_PASSWORD_VALIDATORS[1]['OPTIONS'] = {'min_length': 10}  # noqa: F405

INSTALLED_APPS = [*INSTALLED_APPS, 'axes']
MIDDLEWARE = [
    'BlocklyPlotter.security.CSPMiddleware',
    *MIDDLEWARE,
    'axes.middleware.AxesMiddleware',
]
AUTHENTICATION_BACKENDS = [
    'axes.backends.AxesStandaloneBackend',
    'django.contrib.auth.backends.ModelBackend',
]
# 5 hatalı denemede aynı IP + hesap çifti 1 saat kilitlenir.
AXES_FAILURE_LIMIT = 5
AXES_COOLOFF_TIME = 1
AXES_LOCKOUT_PARAMETERS = [['ip_address', 'username']]
AXES_CLIENT_IP_CALLABLE = 'BlocklyPlotter.security.client_ip'
AXES_RESET_ON_SUCCESS = True

LOGGING = {
    'version': 1, 'disable_existing_loggers': False,
    'handlers': {'console': {'class': 'logging.StreamHandler'}},
    'root': {'handlers': ['console'], 'level': 'WARNING'},
}
