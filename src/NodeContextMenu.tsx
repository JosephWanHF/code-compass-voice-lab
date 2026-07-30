import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { runAction, type ActionEnvironment } from "./actionLayer";
import type { CodeNode, NodeActionKind } from "./codeMap";
import { getContextSuggestions } from "./contextSuggestions";

export interface NodeContextMenuState { x: number; y: number; nodeId: string }

const ACTION_ICON: Record<NodeActionKind, string> = {
  open_linked_view: "↗",
  request_edit: "✎",
  swap_dependency: "⇄",
  disable_node: "⏸",
  enable_node: "▶",
  remove_node: "×"
};

interface NodeContextMenuProps {
  contextMenu: NodeContextMenuState | null;
  nodes: CodeNode[];
  sources: Record<string, string>;
  actionEnvironment: ActionEnvironment;
  onClose: () => void;
  onFocusEdit: (nodeId: string) => void;
}

export function NodeContextMenu({ contextMenu, nodes, sources, actionEnvironment, onClose, onFocusEdit }: NodeContextMenuProps) {
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    if (!contextMenu) return;
    function dismiss(event: Event) {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      onClose();
    }
    window.addEventListener("mousedown", dismiss);
    window.addEventListener("keydown", dismiss);
    window.addEventListener("wheel", dismiss, { passive: true });
    return () => {
      window.removeEventListener("mousedown", dismiss);
      window.removeEventListener("keydown", dismiss);
      window.removeEventListener("wheel", dismiss);
    };
  }, [contextMenu, onClose]);

  useEffect(() => { if (!contextMenu) setFilter(""); }, [contextMenu]);

  if (!contextMenu) return null;
  const node = nodes.find((item) => item.id === contextMenu.nodeId);
  if (!node) return null;
  const targetNode = node;

  async function handleAction(kind: NodeActionKind, params?: Record<string, unknown>) {
    setPendingAction(kind);
    await Promise.resolve(runAction({ nodeId: targetNode.id, action: kind, params }, actionEnvironment));
    setPendingAction(null);
    onClose();
  }
  async function handleSuggestion(id: string, command: Parameters<typeof runAction>[0]) {
    setPendingAction(id);
    await Promise.resolve(runAction(command, actionEnvironment));
    setPendingAction(null);
    onClose();
  }
  function focusFreeform() {
    onClose();
    window.setTimeout(() => onFocusEdit(targetNode.id), 0);
  }

  const query = filter.trim().toLowerCase();
  const shownSuggestions = getContextSuggestions(targetNode, nodes, sources).filter((suggestion) => `${suggestion.label} ${suggestion.detail}`.toLowerCase().includes(query));
  const shownActions = (node.actions ?? []).filter((action) => action.label.toLowerCase().includes(query));
  const menuWidth = 330;
  const menuHeight = Math.min(560, 124 + shownSuggestions.length * 58 + shownActions.length * 42);
  const left = Math.max(10, Math.min(contextMenu.x, window.innerWidth - menuWidth - 10));
  const top = Math.max(10, Math.min(contextMenu.y, window.innerHeight - menuHeight - 10));

  return createPortal(
    <div className="node-context-menu" style={{ top, left }} onMouseDown={(event) => event.stopPropagation()} onContextMenu={(event) => event.preventDefault()}>
      <p className="node-context-menu-title">{node.label}</p>
      <input className="node-context-menu-filter" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Type what you want to do" aria-label="Filter node actions" autoFocus />
      <div className="node-context-menu-actions">
        {shownSuggestions.length > 0 && <div className="node-context-menu-suggestions"><span className="node-context-menu-section">Suggested from this block</span>{shownSuggestions.map((suggestion) => <button key={suggestion.id} type="button" className="node-context-suggestion" disabled={pendingAction !== null} onClick={() => void handleSuggestion(suggestion.id, suggestion.command)}><strong>{pendingAction === suggestion.id ? "Opening…" : suggestion.label}</strong><small>{suggestion.detail}</small></button>)}</div>}
        {shownSuggestions.length > 0 && shownActions.length > 0 && <span className="node-context-menu-section actions">Other actions</span>}
        {shownActions.map((action) => {
          if (action.kind === "swap_dependency" && node.swapOptions) {
            return <div key={action.kind} className="node-context-menu-swap"><span>{action.label}</span>{node.swapOptions.alternatives.map((option) => <button key={option.id} type="button" className="node-context-menu-item" disabled={pendingAction !== null} onClick={() => void handleAction("swap_dependency", { new_provider: option.id })}>{pendingAction === "swap_dependency" ? "Changing…" : `⇄ ${option.label}`}</button>)}</div>;
          }
          if (action.kind === "request_edit") return <button key={action.kind} type="button" className="node-context-menu-item" onClick={focusFreeform}><span className="context-menu-icon">{ACTION_ICON.request_edit}</span>{action.label}</button>;
          return <button key={action.kind} type="button" className={`node-context-menu-item ${action.kind === "remove_node" ? "danger" : ""}`} disabled={pendingAction !== null} onClick={() => void handleAction(action.kind)}><span className="context-menu-icon">{ACTION_ICON[action.kind]}</span>{pendingAction === action.kind ? "Working…" : action.label}</button>;
        })}
        {!shownActions.length && !shownSuggestions.length && <p className="node-context-menu-empty">No matching actions or connections.</p>}
      </div>
    </div>,
    document.body
  );
}
