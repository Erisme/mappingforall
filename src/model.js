let nextId = 1;

export function createNode(text, parent = null) {
  return {
    id: nextId++,
    text,
    parent,
    children: [],
    collapsed: false,
    color: null,
    side: null, // 'left' | 'right', only meaningful for root's direct children
  };
}

export function createRoot(text = "Nouvelle carte") {
  nextId = 1;
  return createNode(text);
}

export function addChild(parent, text = "Nouveau nœud") {
  const node = createNode(text, parent);
  parent.children.push(node);
  return node;
}

export function addSibling(node, text = "Nouveau nœud") {
  if (!node.parent) {
    return addChild(node, text);
  }
  const sibling = createNode(text, node.parent);
  const idx = node.parent.children.indexOf(node);
  node.parent.children.splice(idx + 1, 0, sibling);
  return sibling;
}

export function removeNode(node) {
  if (!node.parent) return null;
  const parent = node.parent;
  const idx = parent.children.indexOf(node);
  parent.children.splice(idx, 1);
  return parent;
}

export function moveNode(node, newParent, index = newParent.children.length) {
  if (!node.parent || node === newParent || isDescendant(node, newParent)) return false;
  const oldParent = node.parent;
  oldParent.children.splice(oldParent.children.indexOf(node), 1);
  node.parent = newParent;
  newParent.children.splice(index, 0, node);
  return true;
}

export function isDescendant(node, maybeDescendant) {
  let current = maybeDescendant;
  while (current) {
    if (current === node) return true;
    current = current.parent;
  }
  return false;
}

export function toJSON(root) {
  function serialize(node) {
    return {
      id: node.id,
      text: node.text,
      collapsed: node.collapsed,
      color: node.color,
      side: node.side,
      children: node.children.map(serialize),
    };
  }
  return JSON.stringify(serialize(root), null, 2);
}

export function fromJSON(json) {
  const data = JSON.parse(json);
  let maxId = 0;
  function deserialize(obj, parent) {
    const node = {
      id: obj.id ?? ++maxId,
      text: obj.text ?? "",
      parent,
      children: [],
      collapsed: !!obj.collapsed,
      color: obj.color ?? null,
      side: obj.side ?? null,
    };
    maxId = Math.max(maxId, node.id);
    node.children = (obj.children || []).map((c) => deserialize(c, node));
    return node;
  }
  const root = deserialize(data, null);
  nextId = maxId + 1;
  return root;
}

export function visibleChildren(node) {
  return node.collapsed ? [] : node.children;
}

export function eachNode(root, fn) {
  fn(root);
  for (const child of root.children) eachNode(child, fn);
}
