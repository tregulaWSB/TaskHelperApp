const board = document.getElementById("notesBoard");

const DEFAULT_TITLE = "Nowa notatka";

const BOARD_PADDING = 25;
const NOTE_STEP_X = 320;
const NOTE_STEP_Y = 300;
const DRAG_THRESHOLD = 5;

// Zapisywanie notatek w pamięci przeglądarki
let notes = [];
let nextNoteId = 1;
let nextZIndex = 1;
let activeDrag = null;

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

// Przenosi notatkę na wierzch bez ponownego renderowania
function bringNoteToFront(card, note) {
  const others = Math.max(
    0,
    ...notes.filter((item) => item !== note).map((item) => item.z_index || 1),
  );

  if ((note.z_index || 1) > others) return note.z_index || 1;

  const nextZ = others + 1;
  note.z_index = nextZ;
  card.style.zIndex = nextZ;
  nextZIndex = Math.max(nextZIndex, nextZ + 1);
  return nextZ;
}

// Zmiana warstwy o jeden krok, stos jest normalizowany
function changeLayer(noteId, direction) {
  const ordered = [...notes].sort(
    (a, b) => (a.z_index || 0) - (b.z_index || 0),
  );
  const currentIndex = ordered.findIndex((item) => item.id === String(noteId));
  if (currentIndex === -1) return;

  const otherIndex =
    direction === "front" ? currentIndex + 1 : currentIndex - 1;
  if (otherIndex >= 0 && otherIndex < ordered.length) {
    [ordered[currentIndex], ordered[otherIndex]] = [
      ordered[otherIndex],
      ordered[currentIndex],
    ];
  }

  ordered.forEach((item, index) => {
    item.z_index = index + 1;
  });
  nextZIndex = ordered.length + 1;

  renderNotes();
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

    const layerControls = document.createElement("div");
    layerControls.className = "layer-controls";

    const bringForward = document.createElement("button");
    bringForward.type = "button";
    bringForward.className = "layer-button";
    bringForward.textContent = "↑";
    bringForward.title = "Przybliż notatkę";
    bringForward.setAttribute("aria-label", "Przybliż notatkę");
    bringForward.onclick = () => changeLayer(note.id, "front");

    const sendBackward = document.createElement("button");
    sendBackward.type = "button";
    sendBackward.className = "layer-button";
    sendBackward.textContent = "↓";
    sendBackward.title = "Oddal notatkę";
    sendBackward.setAttribute("aria-label", "Oddal notatkę");
    sendBackward.onclick = () => changeLayer(note.id, "back");

    layerControls.append(bringForward, sendBackward);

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

    header.append(layerControls, deleteButton);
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

    // Interakcja z widoczną częścią notatki przenosi ją na wierzch i rozpoczyna przeciąganie.
    // Pola tekstowe i przyciski zachowują własne działanie.
    card.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;

      if (
        event.target.closest(
          "input, button, textarea, select, a, [contenteditable='true']",
        )
      )
        return;

      const selectedZ = bringNoteToFront(card, note);
      startDrag(event, card, note, selectedZ);
    });

    board.appendChild(card);
  });
}

// Notatka przesuwa się dopiero po ruchu wskaźnika o co najmniej 5px.
function startDrag(event, card, note, selectedZIndex) {
  if (event.button !== 0 || activeDrag) return;

  event.preventDefault();

  const viewport = document.getElementById("boardViewport");
  const boardRect = board.getBoundingClientRect();
  const scaleX = boardRect.width / board.offsetWidth || 1;
  const scaleY = boardRect.height / board.offsetHeight || 1;

  const dragState = {
    pointerId: event.pointerId,
    startClientX: event.clientX,
    startClientY: event.clientY,
    startScrollLeft: viewport.scrollLeft,
    startScrollTop: viewport.scrollTop,
    initialX: card.offsetLeft,
    initialY: card.offsetTop,
    scaleX,
    scaleY,
    dragging: false,
    dx: 0,
    dy: 0,
    finalZIndex: selectedZIndex || Number(card.style.zIndex || 1),
  };

  activeDrag = dragState;

  const getDelta = (pointerEvent) => ({
    x:
      (pointerEvent.clientX -
        dragState.startClientX +
        viewport.scrollLeft -
        dragState.startScrollLeft) /
      dragState.scaleX,
    y:
      (pointerEvent.clientY -
        dragState.startClientY +
        viewport.scrollTop -
        dragState.startScrollTop) /
      dragState.scaleY,
  });

  const onMove = (moveEvent) => {
    if (activeDrag !== dragState || moveEvent.pointerId !== dragState.pointerId)
      return;

    const delta = getDelta(moveEvent);

    if (!dragState.dragging) {
      if (Math.hypot(delta.x, delta.y) < DRAG_THRESHOLD) return;
      dragState.dragging = true;
      card.classList.add("is-dragging");
    }

    moveEvent.preventDefault();

    dragState.dx = delta.x;
    dragState.dy = delta.y;
    card.style.transform = `translate3d(${delta.x}px, ${delta.y}px, 0)`;
  };

  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    card.classList.remove("is-dragging");
    card.style.transform = "";
    activeDrag = null;
  };

  const onUp = (upEvent) => {
    if (activeDrag !== dragState || upEvent.pointerId !== dragState.pointerId)
      return;

    const moved = dragState.dragging;
    const x = Math.max(0, Math.round(dragState.initialX + dragState.dx));
    const y = Math.max(0, Math.round(dragState.initialY + dragState.dy));

    if (moved) {
      card.style.left = x + "px";
      card.style.top = y + "px";
      note.x = x;
      note.y = y;
      note.z_index = dragState.finalZIndex;
      updateBoardSize(notes);
    }

    cleanup();
  };

  const onCancel = (cancelEvent) => {
    if (
      activeDrag !== dragState ||
      cancelEvent.pointerId !== dragState.pointerId
    )
      return;
    cleanup();
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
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
