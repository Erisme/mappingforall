import { createRoot, addChild } from "./model.js";

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const LIST_RE = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_LIST_RE = /^(\s*)\d+[.)]\s+(.*)$/;
const LIST_RANK_BASE = 100000;

function stripInlineMarkdown(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .trim();
}

export function parseMarkdownToTree(markdown, fallbackTitle = "Carte importée") {
  const lines = markdown.split(/\r?\n/);
  let root = null;
  const stack = [];
  let inFence = false;
  let started = false;

  for (const rawLine of lines) {
    const line = rawLine.replace(/\t/g, "    ");

    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (line.trim() === "") continue;

    const headingMatch = line.match(HEADING_RE);
    const listMatch = line.match(LIST_RE) || line.match(ORDERED_LIST_RE);

    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = stripInlineMarkdown(headingMatch[2]);
      const rank = level * 1000;

      if (!started) {
        root = createRoot(text);
        stack.push({ rank, node: root });
        started = true;
        continue;
      }

      while (stack.length > 1 && stack[stack.length - 1].rank >= rank) stack.pop();
      const parent = stack[stack.length - 1].node;
      const node = addChild(parent, text);
      stack.push({ rank, node });
      continue;
    }

    if (listMatch) {
      const indent = listMatch[1].length;
      const text = stripInlineMarkdown(listMatch[2]);
      const rank = LIST_RANK_BASE + indent;

      if (!started) {
        root = createRoot(fallbackTitle);
        stack.push({ rank: -1, node: root });
        started = true;
      }

      while (stack.length > 1 && stack[stack.length - 1].rank >= rank) stack.pop();
      const parent = stack[stack.length - 1].node;
      const node = addChild(parent, text);
      stack.push({ rank, node });
      continue;
    }

    // Plain paragraph line: ignore for the map structure, unless nothing
    // has been created yet (file with no headings/lists) — treat first
    // non-empty line as the title.
    if (!started) {
      root = createRoot(stripInlineMarkdown(line) || fallbackTitle);
      stack.push({ rank: -1, node: root });
      started = true;
    }
  }

  if (!root) {
    root = createRoot(fallbackTitle);
  }
  return root;
}
