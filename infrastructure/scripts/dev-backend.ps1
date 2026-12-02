# Arranque local del backend en Windows sin Docker (SQLite, Celery en modo eager).
Set-Location "$PSScriptRoot\..\..\backend"
if (-not (Test-Path .venv)) {
    py -3 -m venv .venv
    .\.venv\Scripts\pip install -r requirements\dev.txt
}
.\.venv\Scripts\python manage.py migrate
if (-not (.\.venv\Scripts\python manage.py shell -c "from apps.accounts.models import User;print(User.objects.filter(is_demo=True).exists())" | Select-String True)) {
    .\.venv\Scripts\python manage.py seed_demo
}
.\.venv\Scripts\python manage.py runserver 127.0.0.1:8000
