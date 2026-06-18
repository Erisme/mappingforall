import { visibleChildren } from "./model.js";

const NODE_HEIGHT = 32;
const ROW_GAP = 14;
const COLUMN_GAP = 60;
const PADDING_X = 16;
const FONT = "14px -apple-system, BlinkMacSystemFont, Segoe UI, Helvetica, Arial, sans-serif";

let measureCtx = null;
function getMeasureCtx() {
  if (!measureCtx) {
    const canvas = document.createElement("canvas");
    measureCtx = canvas.getContext("2d");
    measureCtx.font = FONT;
  }
  return measureCtx;
}

export function measureWidth(text) {
  const ctx = getMeasureCtx();
  const w = ctx.measureText(text || "").width;
  return Math.max(40, Math.round(w) + PADDING_X * 2);
}

function subtreeHeight(node) {
  const kids = visibleChildren(node);
  if (kids.length === 0) return NODE_HEIGHT;
  const total = kids.reduce((sum, c) => sum + subtreeHeight(c), 0);
  return total + ROW_GAP * (kids.length - 1);
}

// `edgeX` is the x position of the near edge of this node (the side facing
// its parent), not its center — the node's own half-width is added below.
// This keeps wide labels from overlapping their parent regardless of text length.
function placeBranch(node, edgeX, yTop, direction) {
  const h = subtreeHeight(node);
  node.width = measureWidth(node.text);
  node.height = NODE_HEIGHT;
  node.direction = direction;
  node.x = edgeX + direction * (node.width / 2);
  node.y = yTop + h / 2;

  const kids = visibleChildren(node);
  if (kids.length === 0) return;

  const childEdgeX = node.x + direction * (node.width / 2 + COLUMN_GAP);
  let cursorY = yTop;
  for (const child of kids) {
    const childH = subtreeHeight(child);
    placeBranch(child, childEdgeX, cursorY, direction);
    cursorY += childH + ROW_GAP;
  }
}

export function layoutTree(root) {
  root.width = measureWidth(root.text);
  root.height = NODE_HEIGHT;

  const kids = visibleChildren(root);
  const rightKids = kids.filter((_, i) => i % 2 === 0);
  const leftKids = kids.filter((_, i) => i % 2 === 1);

  const rightHeight = rightKids.reduce((s, c) => s + subtreeHeight(c), 0) + ROW_GAP * Math.max(0, rightKids.length - 1);
  const leftHeight = leftKids.reduce((s, c) => s + subtreeHeight(c), 0) + ROW_GAP * Math.max(0, leftKids.length - 1);

  root.x = 0;
  root.y = 0;

  const rightX = root.width / 2 + COLUMN_GAP;
  let cursorY = -rightHeight / 2;
  for (const child of rightKids) {
    const childH = subtreeHeight(child);
    placeBranch(child, rightX, cursorY, 1);
    cursorY += childH + ROW_GAP;
  }

  const leftX = -(root.width / 2 + COLUMN_GAP);
  cursorY = -leftHeight / 2;
  for (const child of leftKids) {
    const childH = subtreeHeight(child);
    placeBranch(child, leftX, cursorY, -1);
    cursorY += childH + ROW_GAP;
  }

  return root;
}
