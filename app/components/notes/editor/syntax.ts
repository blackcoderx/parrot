import { syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";

export const nodeAt = (state: EditorState, pos: number, side: -1 | 1) =>
  syntaxTree(state).resolveInner(pos, side);

/** In code or maths, where `[[` and `**` are only symbols. */
export function isLiteral(state: EditorState, pos: number): boolean {
  let node: ReturnType<typeof nodeAt> | null = nodeAt(state, pos, -1);
  while (node && !/Code|Math/.test(node.name)) node = node.parent;
  return node !== null;
}
