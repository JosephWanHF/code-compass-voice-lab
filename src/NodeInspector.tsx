import { type FormEvent } from "react";
import type { CodeNode } from "./codeMap";

export const NODE_EDIT_INPUT_ID = "code-compass-edit-request";

interface NodeInspectorProps {
  node: CodeNode;
  editRequest: string;
  onEditRequestChange: (value: string) => void;
  onSaveEditRequest: () => void;
  onClose: () => void;
}

export function NodeInspector({ node, editRequest, onEditRequestChange, onSaveEditRequest, onClose }: NodeInspectorProps) {
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); onSaveEditRequest(); }
  return <aside className="node-popup" aria-label={`${node.label} details`}><button className="popup-close" type="button" onClick={onClose} aria-label="Close details">×</button><div className="inspector-kicker"><span className={`kind-dot ${node.kind}`} /> {node.kind}</div><h2>{node.label}</h2><p>{node.description}</p><dl className="source-meta"><div><dt>Source</dt><dd>{node.source}</dd></div><div><dt>Lines</dt><dd>{node.lines}</dd></div></dl><form className="node-edit-form" onSubmit={submit}><label htmlFor={NODE_EDIT_INPUT_ID}>Draft edit brief</label><textarea id={NODE_EDIT_INPUT_ID} value={editRequest} onChange={(event) => onEditRequestChange(event.target.value)} placeholder="Describe the change you want to make…" /><button className="button secondary" type="submit" disabled={!editRequest.trim()}>Save brief</button></form></aside>;
}
