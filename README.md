# Task Helper

Aplikacja SPA w stylu Sticky Notes (Python Flask + HTML/CSS/JS) tworzona zespołowo metodyką Kanban.

## Uruchomienie

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Windows PowerShell
.venv\bin\activate.ps1
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
python src/app.py
```

Aplikacja działa pod adresem http://127.0.0.1:5000.

## Struktura projektu

```text
TaskHelperApp/
├── src/
│   ├── app.py
│   ├── routes.py
│   └── storage.py
├── requirements.txt
└── static/
    ├── index.html
    ├── style.css
    └── app.js
```

## Zasady pracy

- Każde zadanie z tablicy Kanban jest realizowane na osobnej gałęzi `feature/...`.
- Zmiany trafiają do `main` wyłącznie przez Pull Request.
- Wiadomości commitów: `feat:`, `fix:`, `docs:`, `chore:`.
