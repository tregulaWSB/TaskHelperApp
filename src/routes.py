"""Lista endpointów REST API dla notatek i zadań.

Model notatki (JSON):
{
    "id": "uuid",
    "title": "string",
    "content": "string",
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


def find_task(note, task_id):
    return next(
        (task for task in note.get("tasks", []) if task["id"] == str(task_id)),
        None,
    )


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
    """Tworzy nową notatkę. Body (opcjonalne): title, x, y. Oczekiwane: 201 lub 400."""
    notes = load_notes()
    data = request.get_json(silent=True) or {}

    title = data.get("title", DEFAULT_TITLE)
    title = title.strip() if isinstance(title, str) else ""

    x = parse_int(data.get("x", 25), 0)
    y = parse_int(data.get("y", 25), 0)
    if x is None or y is None:
        return jsonify({"error": "Fields 'x' and 'y' must be integers >= 0"}), 400

    note = {
        "id": str(uuid.uuid4()),
        "title": title or DEFAULT_TITLE,
        "content": "",
        "color_hex": DEFAULT_COLOR,
        "tasks": [],
        "x": x,
        "y": y,
        "z_index": next_z_index(notes),
    }

    notes.append(note)
    save_notes(notes)
    return jsonify(note), 201


@api.patch("/notes/<note_id>")
@serialized_mutation
def update_note(note_id):
    """Edytuje notatkę o danym ID (title, content, x, y, z_index). Oczekiwane: 200, 400 lub 404."""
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

    if "content" in data:
        if not isinstance(data["content"], str):
            return jsonify({"error": "Field 'content' must be a string"}), 400
        updates["content"] = data["content"]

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
            {"error": "No editable fields provided (title, content, x, y, z_index)"}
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
@serialized_mutation
def add_task(note_id):
    """Dodaje zadanie do notatki. Body (opcjonalne): text. Oczekiwane: 201, 400 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"error": "Note not found"}), 404

    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    if not isinstance(text, str):
        return jsonify({"error": "Field 'text' must be a string"}), 400

    task = {"id": str(uuid.uuid4()), "text": text, "completed": False}

    note.setdefault("tasks", []).append(task)
    save_notes(notes)
    return jsonify(task), 201


@api.patch("/notes/<note_id>/tasks/<task_id>")
@serialized_mutation
def update_task(note_id, task_id):
    """Edytuje zadanie (text, completed). Oczekiwane: 200, 400 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"error": "Note not found"}), 404

    task = find_task(note, task_id)
    if task is None:
        return jsonify({"error": "Task not found"}), 404

    data = request.get_json(silent=True) or {}
    updates = {}

    if "text" in data:
        if not isinstance(data["text"], str):
            return jsonify({"error": "Field 'text' must be a string"}), 400
        updates["text"] = data["text"]

    if "completed" in data:
        if not isinstance(data["completed"], bool):
            return jsonify({"error": "Field 'completed' must be a boolean"}), 400
        updates["completed"] = data["completed"]

    if not updates:
        return jsonify(
            {"error": "No editable fields provided (text, completed)"}
        ), 400

    task.update(updates)
    save_notes(notes)
    return jsonify(task), 200


@api.delete("/notes/<note_id>/tasks/<task_id>")
@serialized_mutation
def delete_task(note_id, task_id):
    """Usuwa zadanie. Oczekiwane: 204 lub 404."""
    notes = load_notes()
    note = find_note(notes, note_id)
    if note is None:
        return jsonify({"error": "Note not found"}), 404

    task = find_task(note, task_id)
    if task is None:
        return jsonify({"error": "Task not found"}), 404

    note["tasks"].remove(task)
    save_notes(notes)
    return "", 204
