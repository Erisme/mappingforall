import "./style.css";
import {
  createRoot,
  addChild,
  addSibling,
  removeNode,
  moveNode,
  toJSON,
  fromJSON,
  eachNode,
} from "./model.js";
import { layoutTree } from "./layout.js";
import { renderTree, computeBounds } from "./render.js";
import { parseMarkdownToTree } from "./markdown.js";

const STORAGE_KEY = "mappingforall.map";
const MIN_SCALE = 0.2;
const MAX_SCALE = 2.5;

const svg = document.getElementById("canvas");
const wrapper = document.getElementById("canvas-wrapper");
const statusText = document.getElementById("status-text");
const fileInputJson = document.getElementById("file-input-json");
const fileInputMd = document.getElementById("file-input-md");

const SVG_NS = "http://www.w3.org/2000/svg";
const viewportGroup = document.createElementNS(SVG_NS, "g");
viewportGroup.id = "viewport";
const edgesGroup = document.createElementNS(SVG_NS, "g");
edgesGroup.id = "edges";
const nodesGroup = document.createElementNS(SVG_NS, "g");
nodesGroup.id = "nodes";
viewportGroup.appendChild(edgesGroup);
viewportGroup.appendChild(nodesGroup);
svg.appendChild(viewportGroup);

const state = {
  root: loadInitialRoot(),
  selectedId: null,
  editingId: null,
  view: { x: 0, y: 0, scale: 1 },
};
state.selectedId = state.root.id;

let nodeMap = new Map();

function loadInitialRoot() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return fromJSON(saved);
    } catch (e) {
      console.warn("Carte sauvegardée illisible, création d'une nouvelle carte.", e);
    }
  }
  const root = createRoot("Ma carte mentale");
  addChild(root, "Idée 1");
  addChild(root, "Idée 2");
  addChild(root, "Idée 3");
  return root;
}

let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    localStorage.setItem(STORAGE_KEY, toJSON(state.root));
  }, 400);
}

function setRoot(root, { fit = true } = {}) {
  state.root = root;
  state.selectedId = root.id;
  state.editingId = null;
  relayout();
  if (fit) fitToView();
  scheduleSave();
}

function relayout() {
  layoutTree(state.root);
  render();
}

function applyViewTransform() {
  const { x, y, scale } = state.view;
  viewportGroup.setAttribute("transform", `translate(${x}, ${y}) scale(${scale})`);
}

function render() {
  nodeMap = renderTree(
    { edgesGroup, nodesGroup },
    state.root,
    state.editingId ? null : state.selectedId,
    state.editingId,
    commitEdit,
    cancelEdit
  );
  applyViewTransform();
}

function fitToView() {
  layoutTree(state.root);
  const bounds = computeBounds(state.root);
  const rect = wrapper.getBoundingClientRect();
  const boundsW = Math.max(1, bounds.maxX - bounds.minX);
  const boundsH = Math.max(1, bounds.maxY - bounds.minY);
  const padding = 80;
  const scale = Math.min(
    MAX_SCALE,
    Math.min((rect.width - padding) / boundsW, (rect.height - padding) / boundsH)
  );
  const clampedScale = Math.max(MIN_SCALE, Math.min(scale, 1.1));
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  state.view.scale = clampedScale;
  state.view.x = rect.width / 2 - clampedScale * centerX;
  state.view.y = rect.height / 2 - clampedScale * centerY;
  render();
}

function selectNode(id) {
  // Lightweight: only toggle CSS classes, never rebuild the SVG DOM here.
  // Rebuilding mid-gesture would detach the node Playwright/the browser is
  // about to dispatch the next click of a double-click to, breaking dblclick.
  if (state.selectedId === id) return;
  const prevEl = nodesGroup.querySelector(`.mm-node[data-id="${state.selectedId}"]`);
  if (prevEl) prevEl.classList.remove("selected");
  state.selectedId = id;
  const newEl = nodesGroup.querySelector(`.mm-node[data-id="${id}"]`);
  if (newEl) newEl.classList.add("selected");
}

function startEditing(id) {
  state.selectedId = id;
  state.editingId = id;
  render();
}

function commitEdit(node, value) {
  // Removing the editing <input> from the DOM (below, via relayout/render)
  // fires a native blur synchronously, which would re-enter this function.
  if (state.editingId !== node.id) return;
  const text = value.trim() || node.text;
  node.text = text;
  state.editingId = null;
  relayout();
  scheduleSave();
}

function cancelEdit() {
  state.editingId = null;
  render();
}

function findNodeEl(target) {
  return target.closest("[data-id]");
}

function findToggleEl(target) {
  return target.closest("[data-toggle-id]");
}

// --- Node click / toggle / drag-to-reparent ---------------------------------

let drag = null; // { id, startClientX, startClientY, moved, dropTargetId }
const DRAG_THRESHOLD = 6;

nodesGroup.addEventListener("mousedown", (e) => {
  const toggleEl = findToggleEl(e.target);
  if (toggleEl) return; // handled on click
  const nodeEl = findNodeEl(e.target);
  if (!nodeEl) return;
  const id = Number(nodeEl.dataset.id);
  if (state.editingId != null && state.editingId !== id) {
    const inputEl = nodesGroup.querySelector(".mm-edit-input");
    const editingNode = nodeMap.get(state.editingId);
    if (inputEl && editingNode) commitEdit(editingNode, inputEl.value);
  }
  drag = { id, startClientX: e.clientX, startClientY: e.clientY, moved: false, dropTargetId: null };
  e.stopPropagation();
});

nodesGroup.addEventListener("click", (e) => {
  const toggleEl = findToggleEl(e.target);
  if (toggleEl) {
    const id = Number(toggleEl.dataset.toggleId);
    const node = nodeMap.get(id);
    if (node) {
      node.collapsed = !node.collapsed;
      relayout();
      scheduleSave();
    }
    e.stopPropagation();
    return;
  }
});

nodesGroup.addEventListener("dblclick", (e) => {
  const nodeEl = findNodeEl(e.target);
  if (!nodeEl) return;
  startEditing(Number(nodeEl.dataset.id));
  e.stopPropagation();
});

window.addEventListener("mousemove", (e) => {
  if (drag) {
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      drag.moved = true;
      const el = nodesGroup.querySelector(`[data-id="${drag.id}"]`);
      el?.classList.add("dragging");
    }
    if (drag.moved) {
      clearDropHighlight();
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const targetEl = target && target.closest("[data-id]");
      if (targetEl && Number(targetEl.dataset.id) !== drag.id) {
        drag.dropTargetId = Number(targetEl.dataset.id);
        targetEl.classList.add("mm-drop-target");
      } else {
        drag.dropTargetId = null;
      }
    }
    return;
  }
  if (pan) {
    state.view.x = pan.originX + (e.clientX - pan.startClientX);
    state.view.y = pan.originY + (e.clientY - pan.startClientY);
    applyViewTransform();
  }
});

window.addEventListener("mouseup", (e) => {
  if (drag) {
    const draggedNode = nodeMap.get(drag.id);
    let reparented = false;
    if (drag.moved && drag.dropTargetId != null && draggedNode) {
      const targetNode = nodeMap.get(drag.dropTargetId);
      if (targetNode && moveNode(draggedNode, targetNode)) {
        state.selectedId = draggedNode.id;
        reparented = true;
      }
    } else if (!drag.moved) {
      selectNode(drag.id);
    }
    clearDropHighlight();
    // Only rebuild the SVG DOM when the tree structure actually changed.
    // A bare render() here would detach the element mid-gesture and the
    // browser would never fire the trailing click/dblclick event.
    if (reparented) {
      relayout();
      scheduleSave();
    } else {
      nodesGroup.querySelector(`[data-id="${drag.id}"]`)?.classList.remove("dragging");
    }
    drag = null;
  }
  if (pan) {
    svg.classList.remove("panning");
    pan = null;
  }
});

function clearDropHighlight() {
  nodesGroup.querySelectorAll(".mm-drop-target").forEach((n) => n.classList.remove("mm-drop-target"));
}

// --- Pan & zoom ---------------------------------------------------------

let pan = null; // { startClientX, startClientY, originX, originY }

svg.addEventListener("mousedown", (e) => {
  if (findNodeEl(e.target) || findToggleEl(e.target)) return;
  pan = { startClientX: e.clientX, startClientY: e.clientY, originX: state.view.x, originY: state.view.y };
  svg.classList.add("panning");
});

svg.addEventListener("wheel", (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
  zoomAt(e.clientX, e.clientY, factor);
}, { passive: false });

function zoomAt(clientX, clientY, factor) {
  const rect = svg.getBoundingClientRect();
  const cx = clientX - rect.left;
  const cy = clientY - rect.top;
  const { x, y, scale } = state.view;
  const newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale * factor));
  state.view.x = cx - (newScale * (cx - x)) / scale;
  state.view.y = cy - (newScale * (cy - y)) / scale;
  state.view.scale = newScale;
  applyViewTransform();
}

function zoomCenter(factor) {
  const rect = wrapper.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
}

// --- Keyboard shortcuts ---------------------------------------------------

window.addEventListener("keydown", (e) => {
  if (state.editingId != null) return; // input handles its own keys
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;

  const selected = nodeMap.get(state.selectedId) || state.root;

  if (e.key === "Tab") {
    e.preventDefault();
    const node = addChild(selected, "Nouveau nœud");
    relayout();
    startEditing(node.id);
    scheduleSave();
  } else if (e.key === "Enter") {
    e.preventDefault();
    const node = addSibling(selected, "Nouveau nœud");
    relayout();
    startEditing(node.id);
    scheduleSave();
  } else if (e.key === "Delete" || e.key === "Backspace") {
    if (!selected.parent) return; // cannot delete root
    e.preventDefault();
    const parent = removeNode(selected);
    state.selectedId = parent.id;
    relayout();
    scheduleSave();
  } else if (e.key === "F2") {
    e.preventDefault();
    startEditing(selected.id);
  } else if (e.key === "ArrowLeft") {
    if (selected.parent) {
      e.preventDefault();
      selectNode(selected.parent.id);
    }
  } else if (e.key === "ArrowRight") {
    if (selected.children.length > 0 && !selected.collapsed) {
      e.preventDefault();
      selectNode(selected.children[0].id);
    }
  } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
    if (!selected.parent) return;
    const siblings = selected.parent.children;
    const idx = siblings.indexOf(selected);
    const next = e.key === "ArrowUp" ? siblings[idx - 1] : siblings[idx + 1];
    if (next) {
      e.preventDefault();
      selectNode(next.id);
    }
  }
});

// --- Toolbar ---------------------------------------------------------

document.getElementById("btn-new").addEventListener("click", () => {
  if (!confirm("Créer une nouvelle carte ? Les modifications non enregistrées seront perdues.")) return;
  setRoot(createRoot("Nouvelle carte"));
});

document.getElementById("btn-add-child").addEventListener("click", () => {
  const selected = nodeMap.get(state.selectedId) || state.root;
  const node = addChild(selected, "Nouveau nœud");
  relayout();
  startEditing(node.id);
  scheduleSave();
});

document.getElementById("btn-add-sibling").addEventListener("click", () => {
  const selected = nodeMap.get(state.selectedId) || state.root;
  const node = addSibling(selected, "Nouveau nœud");
  relayout();
  startEditing(node.id);
  scheduleSave();
});

document.getElementById("btn-delete").addEventListener("click", () => {
  const selected = nodeMap.get(state.selectedId) || state.root;
  if (!selected.parent) return;
  const parent = removeNode(selected);
  state.selectedId = parent.id;
  relayout();
  scheduleSave();
});

document.getElementById("btn-zoom-in").addEventListener("click", () => zoomCenter(1.2));
document.getElementById("btn-zoom-out").addEventListener("click", () => zoomCenter(1 / 1.2));
document.getElementById("btn-zoom-reset").addEventListener("click", () => fitToView());

document.getElementById("btn-save-json").addEventListener("click", () => {
  const blob = new Blob([toJSON(state.root)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(state.root.text || "carte").replace(/[^\w\-]+/g, "_")}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

document.getElementById("btn-open-json").addEventListener("click", () => fileInputJson.click());
fileInputJson.addEventListener("change", async () => {
  const file = fileInputJson.files[0];
  if (!file) return;
  const text = await file.text();
  try {
    setRoot(fromJSON(text));
    statusText.textContent = `Carte « ${file.name} » chargée.`;
  } catch (e) {
    alert("Fichier JSON invalide : " + e.message);
  }
  fileInputJson.value = "";
});

document.getElementById("btn-import-md").addEventListener("click", () => fileInputMd.click());
fileInputMd.addEventListener("change", async () => {
  const file = fileInputMd.files[0];
  if (!file) return;
  const text = await file.text();
  const title = file.name.replace(/\.md$/i, "");
  const root = parseMarkdownToTree(text, title);
  setRoot(root);
  statusText.textContent = `Carte générée depuis « ${file.name} ».`;
  fileInputMd.value = "";
});

// --- Init ---------------------------------------------------------

window.addEventListener("resize", () => {
  applyViewTransform();
});

relayout();
fitToView();
