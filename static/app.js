const board = document.getElementById("notesBoard");

const DEFAULT_TITLE = "Nowa notatka";

const BOARD_PADDING = 25;
const NOTE_STEP_X = 320;
const NOTE_STEP_Y = 300;

// Zapisywanie notatek w pamięci przeglądarki
let notes = [];
let nextNoteId = 1;
let nextZIndex = 1;

function updateBoardSize(items) {
  const maxX = Math.max(1200, ...items.map((n) => (n.x || 0) + 420));
  const maxY = Math.max(850, ...items.map((n) => (n.y || 0) + 350));
  board.style.width = maxX + "px";
  board.style.height = maxY + "px";
}

// Zwraca pierwsze wolne miejsce w siatce
function getFreeNotePosition() {
  const viewport = document.getElementById("boardViewport");
  const columns = Math.max(
    1,
    Math.floor((viewport.clientWidth - BOARD_PADDING) / NOTE_STEP_X),
  );
  const taken = new Set(notes.map((note) => `${note.x},${note.y}`));

  for (let index = 0; ; index++) {
    const x = BOARD_PADDING + (index % columns) * NOTE_STEP_X;
    const y = BOARD_PADDING + Math.floor(index / columns) * NOTE_STEP_Y;
    if (!taken.has(`${x},${y}`)) return { x, y };
  }
}

function deleteNoteById(noteId) {
  notes = notes.filter((item) => item.id !== String(noteId));
}

function renderNotes() {
  board.innerHTML = "";

  if (notes.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Brak notatek. Utwórz pierwszą notatkę!";
    board.appendChild(empty);
    updateBoardSize([]);
    return;
  }

  updateBoardSize(notes);

  notes.forEach((note) => {
    const card = document.createElement("section");
    card.className = "note";
    card.dataset.noteId = note.id;
    card.style.left = (note.x || 0) + "px";
    card.style.top = (note.y || 0) + "px";
    card.style.zIndex = note.z_index || 1;

    const header = document.createElement("div");
    header.className = "note-toolbar";

    const title = document.createElement("input");
    title.className = "note-title";
    title.value = note.title || "";
    title.placeholder = "Tytuł notatki...";
    title.title = "Kliknij dwukrotnie, aby zmienić tytuł";
    title.readOnly = true;

    const finishTitleEdit = (save) => {
      if (title.readOnly) return;
      if (save) note.title = title.value.trim() || DEFAULT_TITLE;
      title.value = note.title;
      title.readOnly = true;
    };

    title.addEventListener("dblclick", () => {
      title.readOnly = false;
      title.focus();
      title.select();
    });
    title.addEventListener("blur", () => {
      finishTitleEdit(true);
      const dialog = document.getElementById("noteManagerDialog");
      if (dialog?.open) refreshNoteManager();
    });
    title.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        title.blur();
      } else if (event.key === "Escape") {
        finishTitleEdit(false);
        title.blur();
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-note";
    deleteButton.textContent = "×";
    deleteButton.title = "Usuń notatkę";
    deleteButton.setAttribute("aria-label", "Usuń notatkę");

    const resetDeleteButton = () => {
      deleteButton.dataset.confirmDelete = "";
      deleteButton.textContent = "×";
      deleteButton.title = "Usuń notatkę";
    };

    deleteButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();

      if (deleteButton.dataset.confirmDelete !== "yes") {
        deleteButton.dataset.confirmDelete = "yes";
        deleteButton.textContent = "Potwierdzić?";
        deleteButton.title = "Kliknij ponownie, aby trwale usunąć notatkę";
        return;
      }

      deleteNoteById(note.id);
      renderNotes();
      const dialog = document.getElementById("noteManagerDialog");
      if (dialog?.open) refreshNoteManager();
    });
    deleteButton.addEventListener("blur", resetDeleteButton);

    header.append(deleteButton);
    card.appendChild(header);

    const titleRow = document.createElement("div");
    titleRow.className = "note-title-row";
    titleRow.appendChild(title);
    card.appendChild(titleRow);

    const text = document.createElement("textarea");
    text.className = "note-text";
    text.value = note.content || "";
    text.placeholder = "Wpisz treść notatki...";
    text.addEventListener("input", () => {
      note.content = text.value;
    });
    card.appendChild(text);

    board.appendChild(card);
  });
}

function createNote() {
  const { x, y } = getFreeNotePosition();

  notes.push({
    id: String(nextNoteId++),
    title: DEFAULT_TITLE,
    content: "",
    x,
    y,
    z_index: nextZIndex++,
  });

  renderNotes();

  const dialog = document.getElementById("noteManagerDialog");
  if (dialog?.open) refreshNoteManager();
}

document.getElementById("addNoteButton").addEventListener("click", createNote);

document.getElementById("manageNotesButton").addEventListener("click", () => {
  const dialog = document.getElementById("noteManagerDialog");
  if (!dialog.open) dialog.showModal();
  refreshNoteManager();
});

document.getElementById("closeManagerButton").addEventListener("click", () => {
  document.getElementById("noteManagerDialog").close();
});

// Jeden handler na stałym kontenerze listy
// Usuwanie po dokładnym ID notatki
document
  .getElementById("noteManagerList")
  .addEventListener("click", (event) => {
    const button = event.target.closest("button[data-delete-note-id]");
    if (!button) return;

    event.preventDefault();
    event.stopPropagation();

    const noteId = button.dataset.deleteNoteId;
    if (!noteId) return;

    const row = button.closest(".manager-note-row");
    const noteTitle =
      row?.querySelector(".manager-note-title")?.textContent ||
      "Notatka bez tytułu";

    if (button.dataset.confirmDelete !== "yes") {
      button.dataset.confirmDelete = "yes";
      button.textContent = "Potwierdzić?";
      button.title = `Kliknij ponownie, aby usunąć „${noteTitle}”`;
      return;
    }

    deleteNoteById(noteId);
    renderNotes();
    refreshNoteManager();
  });

function refreshNoteManager() {
  const list = document.getElementById("noteManagerList");
  const fragment = document.createDocumentFragment();

  if (!notes.length) {
    const empty = document.createElement("p");
    empty.className = "manager-empty";
    empty.textContent = "Brak notatek.";
    fragment.appendChild(empty);
  } else {
    for (const note of notes) {
      const row = document.createElement("div");
      row.className = "manager-note-row";
      row.dataset.noteId = String(note.id);

      const label = document.createElement("span");
      label.className = "manager-note-title";
      label.textContent = note.title || "Notatka bez tytułu";

      const id = document.createElement("small");
      id.className = "manager-note-id";
      id.textContent = String(note.id).slice(0, 8);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "manager-delete-button";
      remove.dataset.deleteNoteId = String(note.id);
      remove.dataset.confirmDelete = "";
      remove.textContent = "Usuń";

      row.append(label, id, remove);
      fragment.appendChild(row);
    }
  }

  list.replaceChildren(fragment);
}

renderNotes();
