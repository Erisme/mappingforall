const SVG_NS = "http://www.w3.org/2000/svg";

function el(name, attrs = {}) {
  const node = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function edgePath(parent, child) {
  const x1 = parent.x + (child.direction === -1 ? -parent.width / 2 : parent.width / 2);
  const y1 = parent.y;
  const x2 = child.x - (child.direction === -1 ? -child.width / 2 : child.width / 2);
  const y2 = child.y;
  const midX = (x1 + x2) / 2;
  return `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
}

export function renderTree(layers, root, selectedId, editingId, onEditCommit, onEditCancel) {
  const { edgesGroup, nodesGroup } = layers;
  edgesGroup.replaceChildren();
  nodesGroup.replaceChildren();
  const nodeMap = new Map();

  function drawEdges(node) {
    if (node.collapsed) return;
    for (const child of node.children) {
      const path = el("path", { class: "mm-edge", d: edgePath(node, child) });
      edgesGroup.appendChild(path);
      drawEdges(child);
    }
  }

  function drawNode(node) {
    nodeMap.set(node.id, node);
    const isRoot = !node.parent;
    const g = el("g", {
      class: `mm-node${isRoot ? " root" : ""}${node.id === selectedId ? " selected" : ""}`,
      transform: `translate(${node.x}, ${node.y})`,
      "data-id": node.id,
    });

    const rect = el("rect", {
      x: -node.width / 2,
      y: -node.height / 2,
      width: node.width,
      height: node.height,
      rx: 8,
    });
    if (node.color) rect.setAttribute("fill", node.color);
    g.appendChild(rect);

    if (node.id === editingId) {
      const fo = el("foreignObject", {
        x: -node.width / 2,
        y: -node.height / 2,
        width: node.width,
        height: node.height,
      });
      const input = document.createElement("input");
      input.className = "mm-edit-input";
      input.value = node.text;
      input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          onEditCommit(node, input.value);
        } else if (e.key === "Escape") {
          e.preventDefault();
          onEditCancel(node);
        }
      });
      input.addEventListener("blur", () => onEditCommit(node, input.value));
      fo.appendChild(input);
      g.appendChild(fo);
      queueMicrotask(() => {
        input.focus();
        input.select();
      });
    } else {
      const text = el("text", { x: 0, y: 1 });
      text.textContent = node.text;
      g.appendChild(text);
    }

    nodesGroup.appendChild(g);

    if (node.children.length > 0) {
      const toggleX = node.x + (node.direction === -1 ? -node.width / 2 - 10 : node.width / 2 + 10);
      const toggle = el("g", {
        class: "mm-toggle",
        transform: `translate(${toggleX}, ${node.y})`,
        "data-toggle-id": node.id,
      });
      toggle.appendChild(el("circle", { r: 8 }));
      const t = el("text", { x: 0, y: 1 });
      t.textContent = node.collapsed ? "+" : "–";
      toggle.appendChild(t);
      nodesGroup.appendChild(toggle);
    }

    if (!node.collapsed) {
      for (const child of node.children) drawNode(child);
    }
  }

  drawEdges(root);
  drawNode(root);
  return nodeMap;
}

export function computeBounds(root) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  function visit(node) {
    minX = Math.min(minX, node.x - node.width / 2);
    maxX = Math.max(maxX, node.x + node.width / 2);
    minY = Math.min(minY, node.y - node.height / 2);
    maxY = Math.max(maxY, node.y + node.height / 2);
    if (!node.collapsed) for (const c of node.children) visit(c);
  }
  visit(root);
  return { minX, minY, maxX, maxY };
}
