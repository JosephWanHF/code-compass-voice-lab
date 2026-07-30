import type { ActionCommand } from "./actionLayer";
import type { CodeNode } from "./codeMap";

export interface ContextSuggestion {
  id: string;
  label: string;
  detail: string;
  command: ActionCommand;
}

function escapeExpression(value: string) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function symbolFor(node: CodeNode) { return /^[A-Za-z_$][\w$]*$/.test(node.label) ? node.label : undefined; }
function sourceWindow(node: CodeNode, sources: Record<string, string>) {
  const source = sources[node.source]; if (!source) return "";
  const startLine = Number(node.lines.match(/\d+/)?.[0] ?? 1);
  return source.split("\n").slice(Math.max(0, startLine - 1), startLine + 160).join("\n");
}

/**
 * Builds short menu suggestions from what Code Compass actually knows: source
 * references plus the mapped ownership links. It deliberately returns commands,
 * not mutations, so actionLayer remains the only mutation gateway.
 */
export function getContextSuggestions(node: CodeNode, nodes: CodeNode[], sources: Record<string, string>): ContextSuggestion[] {
  const suggestions: ContextSuggestion[] = []; const added = new Set<string>();
  const add = (suggestion: ContextSuggestion) => { if (!added.has(suggestion.id) && suggestions.length < 4) { added.add(suggestion.id); suggestions.push(suggestion); } };
  const currentSource = sourceWindow(node, sources);
  const children = nodes.filter((candidate) => candidate.parentId === node.id);

  for (const child of children.slice(0, 2)) add({ id: `child:${child.id}`, label: `Inspect contained block → ${child.label}`, detail: `${child.label} is declared inside ${node.label}`, command: { action: "focus_node", nodeId: child.id } });

  for (const candidate of nodes) {
    if (candidate.id === node.id || candidate.parentId === node.id) continue;
    const symbol = symbolFor(candidate); if (!symbol || !currentSource) continue;
    if (new RegExp(`\\b${escapeExpression(symbol)}\\s*\\(`).test(currentSource)) add({ id: `call:${candidate.id}`, label: `Follow call → ${candidate.label}`, detail: `Referenced from ${node.label}`, command: { action: "focus_node", nodeId: candidate.id } });
  }

  const selectedSymbol = symbolFor(node);
  if (selectedSymbol) {
    const expression = new RegExp(`\\b${escapeExpression(selectedSymbol)}\\s*\\(`);
    for (const candidate of nodes) {
      if (candidate.id === node.id || !expression.test(sourceWindow(candidate, sources))) continue;
      add({ id: `caller:${candidate.id}`, label: `Trace caller → ${candidate.label}`, detail: `References ${node.label}`, command: { action: "focus_node", nodeId: candidate.id } });
    }
  }

  const parent = node.parentId ? nodes.find((candidate) => candidate.id === node.parentId) : undefined;
  if (parent) add({ id: `parent:${parent.id}`, label: `Trace owner → ${parent.label}`, detail: `${node.label} is mapped inside this block`, command: { action: "focus_node", nodeId: parent.id } });

  if (!suggestions.length) add({ id: "source", label: `Inspect ${node.source}`, detail: "Mapped source for the selected block", command: { action: "inspect_selected_code", nodeId: node.id } });
  return suggestions;
}
