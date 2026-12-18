"""Trwały zapis notatek w pliku JSON oraz funkcje pomocnicze."""
import json
import os

DATA_FILE = os.path.join(os.path.dirname(__file__), "notes.json")
DEFAULT_COLOR = "#fff1a8"


def load_notes():
    """Wczytuje notatki. Tworzy pustą listę w przypadku braku pliku."""
    if not os.path.exists(DATA_FILE):
        save_notes([])
        return []

    try:
        with open(DATA_FILE, "r", encoding="utf-8") as file:
            notes = json.load(file)
    except (json.JSONDecodeError, OSError):
        return []

    for index, note in enumerate(notes):
        note.setdefault("color_hex", DEFAULT_COLOR)
        note.setdefault("tasks", [])
        note.setdefault("content", "")
        note.setdefault("x", 25 + (index % 3) * 310)
        note.setdefault("y", 25 + (index // 3) * 270)
        note.setdefault("z_index", index + 1)

    return notes


def save_notes(notes):
    """Zapisuje wszystkie notatki atomowo, aby przerwany zapis nie uszkodził pliku."""
    temp_file = DATA_FILE + ".tmp"
    with open(temp_file, "w", encoding="utf-8") as file:
        json.dump(notes, file, ensure_ascii=False, indent=4)
        file.flush()
        os.fsync(file.fileno())
    os.replace(temp_file, DATA_FILE)


def find_note(notes, note_id):
    return next((note for note in notes if note["id"] == str(note_id)), None)


def next_z_index(notes):
    return max((int(note.get("z_index", 1)) for note in notes), default=0) + 1
