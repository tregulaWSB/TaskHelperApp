const API = "/api/notes";
const board = document.getElementById("notesBoard");

const DEFAULT_TITLE = "Nowa notatka";

const BOARD_PADDING = 25;
const NOTE_STEP_X = 320;
const NOTE_STEP_Y = 300;
const DRAG_THRESHOLD = 5;

let notes = [];
let activeDrag = null;
let creatingNote = false;

async function api(url, method = "GET", data = null) {
  const options = { method, headers: {} };

  if (data !== null) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data);
  }

  const response = await fetch(url, options);
  if (!response.ok) {
    throw new Error("API error: " + response.status);
  }
  if (response.status === 204) return null;
  return response.json();
}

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

function bringNoteToFront(card, note) {
  const maxZ = Math.max(
    0,
    ...[...board.querySelectorAll(".note")].map((el) =>
      Number(el.style.zIndex || 1),
    ),
  );

  const nextZ = maxZ + 1;
  card.style.zIndex = nextZ;
  note.z_index = nextZ;

  // Zapis w tle, aby nie opóźniać obsługi przeciągania
  api(`${API}/${encodeURIComponent(note.id)}`, "PATCH", {
    z_index: nextZ,
  }).catch((error) =>
    console.error("Nie udało się zapisać warstwy notatki:", error),
  );

  return nextZ;
}

async function deleteNoteById(noteId) {
  const encodedId = encodeURIComponent(String(noteId));
  const result = await api(`${API}/${encodedId}`, "DELETE");

  if (
    !result ||
    result.success !== true ||
    String(result.deleted_id) !== String(noteId)
  ) {
    throw new Error("Serwer nie potwierdził usunięcia notatki.");
  }

  const remainingNotes = await api(API);
  if (remainingNotes.some((item) => String(item.id) === String(noteId))) {
    throw new Error("Notatka nadal istnieje na serwerze po usunięciu.");
  }

  return result;
}

async function loadNotes() {
  notes = await api(API);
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

    title.addEventListener("change", async () => {
      const newTitle = title.value.trim() || DEFAULT_TITLE;
      title.value = newTitle;
      if (newTitle === note.title) return;

      try {
        await api(`${API}/${note.id}`, "PATCH", { title: newTitle });
        note.title = newTitle;
      } catch (error) {
        console.error("Nie udało się zapisać tytułu:", error);
        title.value = note.title;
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

    deleteButton.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopPropagation();

      if (deleteButton.disabled) return;

      if (deleteButton.dataset.confirmDelete !== "yes") {
        deleteButton.dataset.confirmDelete = "yes";
        deleteButton.textContent = "Potwierdzić?";
        deleteButton.title = "Kliknij ponownie, aby trwale usunąć notatkę";
        return;
      }

      deleteButton.disabled = true;
      try {
        await deleteNoteById(note.id);
        await loadNotes();
        const managerDialog = document.getElementById("noteManagerDialog");
        if (managerDialog?.open) await refreshNoteManager();
      } catch (error) {
        console.error(`Nie udało się usunąć notatki ${note.id}:`, error);
        deleteButton.disabled = false;
        deleteButton.dataset.confirmDelete = "";
        deleteButton.textContent = "×";
        deleteButton.title = "Usuń notatkę";
      }
    });

    header.append(layerControls, deleteButton);
    card.appendChild(header);

    const titleRow = document.createElement("div");
    titleRow.className = "note-title-row";
    titleRow.appendChild(title);
    card.appendChild(titleRow);

    const taskList = document.createElement("div");
    taskList.className = "task-list";

    (note.tasks || []).forEach((task) => {
      const row = document.createElement("div");
      row.className = "task";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !!task.completed;
      checkbox.setAttribute("aria-label", "Oznacz zadanie jako wykonane");

      const taskText = document.createElement("input");
      taskText.className = "task-text";
      taskText.value = task.text || "";
      taskText.placeholder = "Wpisz zadanie...";
      taskText.classList.toggle("completed", !!task.completed);

      checkbox.onchange = async () => {
        const completed = checkbox.checked;
        try {
          await api(`${API}/${note.id}/tasks/${task.id}`, "PATCH", {
            completed,
          });
          task.completed = completed;
          taskText.classList.toggle("completed", completed);
        } catch (error) {
          console.error("Nie udało się zapisać statusu zadania:", error);
          checkbox.checked = !completed;
        }
      };

      taskText.addEventListener("change", async () => {
        try {
          await api(`${API}/${note.id}/tasks/${task.id}`, "PATCH", {
            text: taskText.value,
          });
          task.text = taskText.value;
        } catch (error) {
          console.error("Nie udało się zapisać treści zadania:", error);
          taskText.value = task.text || "";
        }
      });

      const deleteTask = document.createElement("button");
      deleteTask.type = "button";
      deleteTask.className = "delete-task";
      deleteTask.textContent = "×";
      deleteTask.title = "Usuń zadanie";
      deleteTask.setAttribute("aria-label", "Usuń zadanie");
      deleteTask.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();

        deleteTask.disabled = true;
        try {
          await api(`${API}/${note.id}/tasks/${task.id}`, "DELETE");
          await loadNotes();
        } catch (error) {
          console.error("Nie udało się usunąć zadania:", error);
          alert("Nie udało się usunąć zadania. Spróbuj ponownie.");
          deleteTask.disabled = false;
        }
      });

      row.append(checkbox, taskText, deleteTask);
      taskList.appendChild(row);
    });

    card.appendChild(taskList);

    const addTask = document.createElement("button");
    addTask.type = "button";
    addTask.className = "add-task";
    addTask.textContent = "+ Dodaj zadanie";
    addTask.onclick = async () => {
      try {
        await api(`${API}/${note.id}/tasks`, "POST", { text: "" });
        await loadNotes();

        const refreshedCard = document.querySelector(
          `[data-note-id="${note.id}"]`,
        );
        const inputs = refreshedCard?.querySelectorAll(".task-text");
        if (inputs?.length) inputs[inputs.length - 1].focus();
      } catch (error) {
        console.error("Nie udało się dodać zadania:", error);
      }
    };
    card.appendChild(addTask);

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
    card,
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

    // Podczas przeciągania używamy transform, aby uniknąć przeliczania układu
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

  const onUp = async (upEvent) => {
    if (activeDrag !== dragState || upEvent.pointerId !== dragState.pointerId)
      return;

    const moved = dragState.dragging;
    const x = Math.max(0, Math.round(dragState.initialX + dragState.dx));
    const y = Math.max(0, Math.round(dragState.initialY + dragState.dy));

    if (moved) {
      card.style.left = x + "px";
      card.style.top = y + "px";
    }

    cleanup();

    if (moved) {
      try {
        await api(`${API}/${note.id}`, "PATCH", {
          x,
          y,
          z_index: dragState.finalZIndex || Number(card.style.zIndex || 1),
        });
        note.x = x;
        note.y = y;
        updateBoardSize(notes);
      } catch (error) {
        console.error("Nie udało się zapisać pozycji notatki:", error);
      }
    }
  };

  const onCancel = (cancelEvent) => {
    if (
      activeDrag !== dragState ||
      cancelEvent.pointerId !== dragState.pointerId
    )
      return;
    cleanup();
    // Transform jest czyszczony bez zmiany, więc notatka wraca na poprzednie miejsce
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}

async function changeLayer(noteId, direction) {
  try {
    await api(`${API}/${noteId}/layer`, "POST", { direction });
    await loadNotes();
  } catch (error) {
    console.error("Nie udało się zmienić warstwy notatki:", error);
  }
}

async function createNote() {
  if (creatingNote) return;
  creatingNote = true;

  try {
    const { x, y } = getFreeNotePosition();
    await api(API, "POST", { title: DEFAULT_TITLE, x, y });
    await loadNotes();
  } catch (error) {
    console.error("Nie udało się utworzyć notatki:", error);
  } finally {
    creatingNote = false;
  }
}

document.getElementById("addNoteButton").addEventListener("click", createNote);
document
  .getElementById("manageNotesButton")
  .addEventListener("click", async () => {
    const dialog = document.getElementById("noteManagerDialog");
    if (!dialog.open) dialog.showModal();
    await refreshNoteManager();
  });

document.getElementById("closeManagerButton").addEventListener("click", () => {
  document.getElementById("noteManagerDialog").close();
});

loadNotes();

// Jeden handler na stałym kontenerze listy
// Usuwanie po dokładnym ID notatki
const deletingNoteIds = new Set();

document
  .getElementById("noteManagerList")
  .addEventListener("click", async (event) => {
    const button = event.target.closest("button[data-delete-note-id]");
    if (!button) return;

    event.preventDefault();
    event.stopPropagation();

    const noteId = button.dataset.deleteNoteId;
    if (!noteId || deletingNoteIds.has(noteId)) return;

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

    deletingNoteIds.add(noteId);
    button.disabled = true;
    button.textContent = "Usuwanie…";
    if (row) row.classList.add("is-deleting");

    try {
      await deleteNoteById(noteId);

      // Usuń wiersz po potwierdzeniu przez serwer
      row?.remove();

      // Odśwież tablicę, a potem listę na podstawie stanu serwera
      await loadNotes();
      await refreshNoteManager();
    } catch (error) {
      console.error(
        `Nie udało się usunąć notatki ${noteId} (${noteTitle}):`,
        error,
      );
      button.disabled = false;
      button.dataset.confirmDelete = "";
      button.textContent = "Ponów";
      button.title = "Kliknij, aby ponowić usuwanie";
      if (row) row.classList.remove("is-deleting");
    } finally {
      deletingNoteIds.delete(noteId);
    }
  });

async function refreshNoteManager() {
  const list = document.getElementById("noteManagerList");
  const items = await api(API);

  const fragment = document.createDocumentFragment();

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "manager-empty";
    empty.textContent = "Brak notatek.";
    fragment.appendChild(empty);
  } else {
    for (const note of items) {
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
      remove.textContent = deletingNoteIds.has(String(note.id))
        ? "Usuwanie…"
        : "Usuń";
      remove.disabled = deletingNoteIds.has(String(note.id));

      row.append(label, id, remove);
      fragment.appendChild(row);
    }
  }

  list.replaceChildren(fragment);
}
