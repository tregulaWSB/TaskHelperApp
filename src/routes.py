"""Endpointy REST API dla zarządzania notatkami i zadaniami.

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
from copy import deepcopy
import re
import threading
import uuid

from flask import Blueprint, jsonify, request

api = Blueprint("api", __name__, url_prefix="/api")

DEFAULT_TITLE = "Nowa notatka"
DEFAULT_COLOR_HEX = "#fff1a8"
HEX_COLOR_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")
ALLOWED_CREATE_FIELDS = {"title", "content", "color_hex"}
ALLOWED_UPDATE_FIELDS = {"title", "content", "color_hex"}

# Przechowywanie notatek w pamięci serwera (trwały zapis do pliku JSON w kolejnym zadaniu)
_notes: list[dict] = []
_notes_lock = threading.Lock()


def not_implemented():
    return jsonify({"error": "Not implemented yet"}), 501


def bad_request(message: str):
    return jsonify({"error": message}), 400


def not_found(message: str = "Note not found"):
    return jsonify({"error": message}), 404


def _find_note_index(note_id: str) -> int | None:
    for index, note in enumerate(_notes):
        if note["id"] == note_id:
            return index
    return None


def _parse_json_object(allow_empty: bool = False) -> tuple[dict | None, str | None]:
    raw_body = request.get_data()
    if not raw_body or not raw_body.strip():
        if allow_empty:
            return {}, None
        return None, "Request body must be a JSON object"

    data = request.get_json(force=True, silent=True)
    if data is None or not isinstance(data, dict):
        return None, "Request body must be a valid JSON object"

    return data, None


def _validate_title(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "Field 'title' must be a string"
    cleaned = value.strip()
    if not cleaned:
        return None, "Field 'title' cannot be empty"
    return cleaned, None


def _validate_content(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str):
        return None, "Field 'content' must be a string"
    return value, None


def _validate_color_hex(value) -> tuple[str | None, str | None]:
    if not isinstance(value, str) or not HEX_COLOR_PATTERN.match(value):
        return None, "Field 'color_hex' must match #RRGGBB format"
    return value, None


# Endpoints

@api.get("/notes")
def get_notes():
    """Lista wszystkich notatek (JSON). Oczekiwane: 200."""
    with _notes_lock:
        return jsonify(deepcopy(_notes)), 200


@api.post("/notes")
def create_note():
    """Tworzy nową notatkę. Oczekiwane: 201."""
    data, error = _parse_json_object(allow_empty=True)
    if error:
        return bad_request(error)

    unknown_fields = set(data.keys()) - ALLOWED_CREATE_FIELDS
    if unknown_fields:
        return bad_request(f"Unsupported fields: {', '.join(sorted(unknown_fields))}")

    title = DEFAULT_TITLE
    if "title" in data:
        title, error = _validate_title(data["title"])
        if error:
            return bad_request(error)

    content = ""
    if "content" in data:
        content, error = _validate_content(data["content"])
        if error:
            return bad_request(error)

    color_hex = DEFAULT_COLOR_HEX
    if "color_hex" in data:
        color_hex, error = _validate_color_hex(data["color_hex"])
        if error:
            return bad_request(error)

    with _notes_lock:
        next_z = max((item["z_index"] for item in _notes), default=0) + 1
        note = {
            "id": str(uuid.uuid4()),
            "title": title,
            "content": content,
            "color_hex": color_hex,
            "tasks": [],
            "x": 0,
            "y": 0,
            "z_index": next_z,
        }
        _notes.append(note)
        return jsonify(deepcopy(note)), 201


@api.patch("/notes/<note_id>")
def update_note(note_id):
    """Edytuje notatkę o danym ID (title, content, color_hex). Oczekiwane: 200 lub 404."""
    data, error = _parse_json_object(allow_empty=False)
    if error:
        return bad_request(error)

    with _notes_lock:
        index = _find_note_index(note_id)
        if index is None:
            return not_found()

        if not data:
            return bad_request("No fields provided for update")

        unknown_fields = set(data.keys()) - ALLOWED_UPDATE_FIELDS
        if unknown_fields:
            return bad_request(f"Unsupported fields: {', '.join(sorted(unknown_fields))}")

        updates = {}
        if "title" in data:
            title, error = _validate_title(data["title"])
            if error:
                return bad_request(error)
            updates["title"] = title

        if "content" in data:
            content, error = _validate_content(data["content"])
            if error:
                return bad_request(error)
            updates["content"] = content

        if "color_hex" in data:
            color_hex, error = _validate_color_hex(data["color_hex"])
            if error:
                return bad_request(error)
            updates["color_hex"] = color_hex

        _notes[index].update(updates)
        return jsonify(deepcopy(_notes[index])), 200


@api.delete("/notes/<note_id>")
def delete_note(note_id):
    """Usuwa notatkę o danym ID. Oczekiwane: 200 lub 404."""
    with _notes_lock:
        index = _find_note_index(note_id)
        if index is None:
            return not_found()

        _notes.pop(index)
        return jsonify({"message": "Note deleted", "id": note_id}), 200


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
