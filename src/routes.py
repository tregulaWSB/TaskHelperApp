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
import math
import re
import threading
import uuid

from flask import Blueprint, jsonify, request

api = Blueprint("api", __name__, url_prefix="/api")

DEFAULT_TITLE = "Nowa notatka"
DEFAULT_COLOR_HEX = "#fff1a8"
HEX_COLOR_PATTERN = re.compile(r"^#[0-9a-fA-F]{6}$")
ALLOWED_CREATE_FIELDS = {"title", "content", "color_hex", "x", "y", "z_index", "z"}
ALLOWED_UPDATE_FIELDS = {"title", "content", "color_hex", "x", "y", "z_index", "z"}
ALLOWED_LAYER_FIELDS = {"direction", "action", "delta", "step", "change"}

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


def _validate_coordinate(value, field_name: str) -> tuple[int | None, str | None]:
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return None, f"Field '{field_name}' must be a finite number"
    if value < 0:
        return None, f"Field '{field_name}' must be greater than or equal to 0"
    return int(round(value)), None


def _validate_z_index(value, field_name: str = "z_index") -> tuple[int | None, str | None]:
    if isinstance(value, bool) or not isinstance(value, int):
        return None, f"Field '{field_name}' must be an integer"
    if value < 1:
        return None, f"Field '{field_name}' must be greater than or equal to 1"
    return value, None


def _extract_z_index(data: dict) -> tuple[bool, int | None, str | None]:
    has_z_index = "z_index" in data
    has_z = "z" in data
    if not has_z_index and not has_z:
        return False, None, None

    z_index_val = None
    if has_z_index:
        z_index_val, error = _validate_z_index(data["z_index"], "z_index")
        if error:
            return True, None, error

    z_val = None
    if has_z:
        z_val, error = _validate_z_index(data["z"], "z")
        if error:
            return True, None, error

    if has_z_index and has_z and z_index_val != z_val:
        return True, None, "Fields 'z_index' and 'z' have conflicting values"

    return True, z_index_val if has_z_index else z_val, None


def _parse_layer_delta(data: dict) -> tuple[int | None, str | None]:
    if data:
        unknown_fields = set(data.keys()) - ALLOWED_LAYER_FIELDS
        if unknown_fields:
            return None, f"Unsupported fields: {', '.join(sorted(unknown_fields))}"
        if len(data) != 1:
            return None, "Provide exactly one layer change parameter"

        key, value = next(iter(data.items()))
        if key in ("direction", "action"):
            if not isinstance(value, str):
                return None, f"Field '{key}' must be 'up' or 'down'"
            normalized = value.strip().lower()
            if normalized in ("up", "forward"):
                return 1, None
            if normalized in ("down", "backward"):
                return -1, None
            return None, f"Field '{key}' must be 'up' or 'down'"

        if isinstance(value, bool) or not isinstance(value, int) or value not in (1, -1):
            return None, f"Field '{key}' must be 1 or -1"
        return value, None

    query_direction = request.args.get("direction")
    if query_direction is not None:
        normalized = query_direction.strip().lower()
        if normalized in ("up", "forward"):
            return 1, None
        if normalized in ("down", "backward"):
            return -1, None
        return None, "Query parameter 'direction' must be 'up' or 'down'"

    return None, "Missing layer change direction ('up' or 'down')"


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

    x = 0
    if "x" in data:
        x, error = _validate_coordinate(data["x"], "x")
        if error:
            return bad_request(error)

    y = 0
    if "y" in data:
        y, error = _validate_coordinate(data["y"], "y")
        if error:
            return bad_request(error)

    has_z, explicit_z, error = _extract_z_index(data)
    if error:
        return bad_request(error)

    with _notes_lock:
        z_index = (
            explicit_z
            if has_z
            else max((item["z_index"] for item in _notes), default=0) + 1
        )
        note = {
            "id": str(uuid.uuid4()),
            "title": title,
            "content": content,
            "color_hex": color_hex,
            "tasks": [],
            "x": x,
            "y": y,
            "z_index": z_index,
        }
        _notes.append(note)
        return jsonify(deepcopy(note)), 201


@api.patch("/notes/<note_id>")
def update_note(note_id):
    """Edytuje notatkę o danym ID (title, content, color_hex, x, y, z_index). Oczekiwane: 200 lub 404."""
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

        if "x" in data:
            x, error = _validate_coordinate(data["x"], "x")
            if error:
                return bad_request(error)
            updates["x"] = x

        if "y" in data:
            y, error = _validate_coordinate(data["y"], "y")
            if error:
                return bad_request(error)
            updates["y"] = y

        has_z, z_index, error = _extract_z_index(data)
        if error:
            return bad_request(error)
        if has_z:
            updates["z_index"] = z_index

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
    """Zmienia warstwę notatki o 1 w górę lub w dół. Oczekiwane: 200 lub 404."""
    data, error = _parse_json_object(allow_empty=True)
    if error:
        return bad_request(error)

    with _notes_lock:
        index = _find_note_index(note_id)
        if index is None:
            return not_found()

        delta, error = _parse_layer_delta(data)
        if error:
            return bad_request(error)

        _notes[index]["z_index"] = max(1, _notes[index]["z_index"] + delta)
        return jsonify(deepcopy(_notes[index])), 200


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
