"""Lista endpointów REST API dla notatek i zadań.
Wszystkie endpointy zwracają na razie 501 (Not Implemented).
Logika zostanie dodana w kolejnych zadaniach (user stories).

Model notatki (JSON):
{
    "id": "uuid",
    "title": "string",
    "color_hex": "#RRGGBB",
    "tasks": [{"id": "uuid", "text": "string", "completed": false}],
    "x": 0, "y": 0, "z_index": 1
}
"""
from flask import Blueprint, jsonify

api = Blueprint("api", __name__, url_prefix="/api")


def not_implemented():
    return jsonify({"error": "Not implemented yet"}), 501

# Endpoints

@api.get("/notes")
def get_notes():
    """Lista wszystkich notatek (JSON). Oczekiwane: 200."""
    return not_implemented()


@api.post("/notes")
def create_note():
    """Tworzy nową notatkę. Oczekiwane: 201."""
    return not_implemented()


@api.patch("/notes/<note_id>")
def update_note(note_id):
    """Edytuje notatkę o danym ID (title, color_hex, x, y, z_index). Oczekiwane: 200 lub 404."""
    return not_implemented()


@api.delete("/notes/<note_id>")
def delete_note(note_id):
    """Usuwa notatkę o danym ID. Oczekiwane: 200 lub 404."""
    return not_implemented()


@api.post("/notes/<note_id>/copy")
def copy_note(note_id):
    """Tworzy kopię notatki wraz z zadaniami na podstawie ID. Oczekiwane: 201 lub 404."""
    return not_implemented()


@api.post("/notes/<note_id>/layer")
def change_note_layer(note_id):
    """Zmienia warstwę notatki o 1. Oczekiwane: 200 lub 404."""
    return not_implemented()


@api.post("/notes/<note_id>/tasks")
def add_task(note_id):
    """Dodaje zadanie do notatki. Oczekiwane: 201 lub 404."""
    return not_implemented()


@api.patch("/notes/<note_id>/tasks/<task_id>")
def update_task(note_id, task_id):
    """Edytuje zadanie. Oczekiwane: 200 lub 404."""
    return not_implemented()


@api.delete("/notes/<note_id>/tasks/<task_id>")
def delete_task(note_id, task_id):
    """Usuwa zadanie. Oczekiwane: 204 lub 404."""
    return not_implemented()
