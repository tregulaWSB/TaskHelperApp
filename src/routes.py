"""Lista endpointów REST API dla notatek i zadań.

Model notatki (JSON):
{
    "id": "uuid",
    "title": "string",
    "color_hex": "#RRGGBB",
    "tasks": [{"id": "uuid", "text": "string", "completed": false}],
    "x": 0, "y": 0, "z_index": 1
}
"""
import uuid
from functools import wraps
from threading import RLock

from flask import Blueprint, jsonify, request

from storage import DEFAULT_COLOR, find_note, load_notes, next_z_index, save_notes

api = Blueprint("api", __name__, url_prefix="/api")

DEFAULT_TITLE = "Nowa notatka"

_notes_lock = RLock()


def serialized_mutation(view):
    """Zapobiega nadpisywaniu zmian przez równoległe żądania."""
    @wraps(view)
    def wrapped(*args, **kwargs):
        with _notes_lock:
            return view(*args, **kwargs)
    return wrapped


def not_implemented():
    return jsonify({"error": "Not implemented yet"}), 501


def parse_int(value, minimum):
    """Zwraca liczbę całkowitą >= minimum albo None, jeśli wartość jest nieprawidłowa."""
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if value >= minimum else None


# Endpoints

@api.get("/notes")
def get_notes():
    """Lista wszystkich notatek (JSON). Oczekiwane: 200."""
    notes = load_notes()
    notes.sort(key=lambda item: item.get("z_index", 0))
    return jsonify(notes), 200


@api.post("/notes")
@serialized_mutation
def create_note():
    """Tworzy nową notatkę. Body (opcjonalne): title. Oczekiwane: 201."""
    notes = load_notes()
    data = request.get_json(silent=True) or {}

    title = data.get("title", DEFAULT_TITLE)
    title = title.strip() if isinstance(title, str) else ""

    note = {
        "id": str(uuid.uuid4()),
        "title": title or DEFAULT_TITLE,
        "color_hex": DEFAULT_COLOR,
        "tasks": [],
        "x": 25,
        "y": 25,
        "z_index": next_z_index(notes),
    }

    notes.append(note)
    save_notes(notes)
    return jsonify(note), 201


@api.patch("/notes/<note_id>")
@serialized_mutation
def update_note(note_id):
    """Edytuje notatkę o danym ID (title, x, y, z_index). Oczekiwane: 200, 400 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"error": "Note not found"}), 404

    data = request.get_json(silent=True) or {}
    updates = {}

    if "title" in data:
        title = data["title"]
        if not isinstance(title, str) or not title.strip():
            return jsonify({"error": "Field 'title' must be a non-empty string"}), 400
        updates["title"] = title.strip()

    for field, minimum in (("x", 0), ("y", 0), ("z_index", 1)):
        if field in data:
            value = parse_int(data[field], minimum)
            if value is None:
                return jsonify(
                    {"error": f"Field '{field}' must be an integer >= {minimum}"}
                ), 400
            updates[field] = value

    if not updates:
        return jsonify(
            {"error": "No editable fields provided (title, x, y, z_index)"}
        ), 400

    note.update(updates)
    save_notes(notes)
    return jsonify(note), 200


@api.delete("/notes/<note_id>")
@serialized_mutation
def delete_note(note_id):
    """Usuwa notatkę o danym ID. Oczekiwane: 200 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"success": False, "error": "Note not found"}), 404

    notes.remove(note)
    save_notes(notes)
    return jsonify({"success": True, "deleted_id": note["id"]}), 200


@api.post("/notes/<note_id>/copy")
def copy_note(note_id):
    """Tworzy kopię notatki wraz z zadaniami na podstawie ID. Oczekiwane: 201 lub 404."""
    return not_implemented()


@api.post("/notes/<note_id>/layer")
@serialized_mutation
def change_note_layer(note_id):
    """Zmienia warstwę notatki o 1. Body: {"direction": "front"|"back"}. Oczekiwane: 200, 400 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"error": "Note not found"}), 404

    data = request.get_json(silent=True) or {}
    direction = data.get("direction")
    if direction not in ("front", "back"):
        return jsonify({"error": "Direction must be 'front' or 'back'"}), 400

    ordered = sorted(notes, key=lambda item: int(item.get("z_index", 0)))
    current = next(i for i, item in enumerate(ordered) if item["id"] == note["id"])

    other = current + 1 if direction == "front" else current - 1
    if 0 <= other < len(ordered):
        ordered[current], ordered[other] = ordered[other], ordered[current]

    for position, item in enumerate(ordered, start=1):
        item["z_index"] = position

    save_notes(notes)
    return jsonify({"success": True, "z_index": note["z_index"]}), 200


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
