import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent, type PointerEvent, type WheelEvent } from "react";
import { addNodeActions, CODE_NODES, getNode, type CodeNode } from "./codeMap";
import { loadGitHubMap } from "./githubMap";
import { LiveVoiceAgent } from "./LiveVoiceAgent";
import { runAction, type ActionEnvironment } from "./actionLayer";
import { NodeContextMenu, type NodeContextMenuState } from "./NodeContextMenu";
import { NodeInspector, NODE_EDIT_INPUT_ID } from "./NodeInspector";

const clamp = (value: number) => Math.min(1.35, Math.max(0.5, value));
const MAP_WIDTH = 1400;
const DEMO_SOURCES: Record<string, string> = {
  "src/App.tsx": "export default function App() {\n  // Coordinates the full-screen map, selected block, and floating guide.\n}",
  "src/LiveVoiceAgent.tsx": "export function LiveVoiceAgent() {\n  // Opens Gemini Live and streams microphone and playback audio.\n}",
  "src/codeMap.ts": "export const CODE_NODES = [];\n// Structured nodes used to draw the code map."
};

export default function App() {
  const [nodes, setNodes] = useState<CodeNode[]>(() => arrangeByConcept(addNodeActions(CODE_NODES)));
  const [sources, setSources] = useState<Record<string, string>>(DEMO_SOURCES);
  const [selectedId, setSelectedId] = useState("workspace");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [zoom, setZoom] = useState(.9);
  const [camera, setCamera] = useState({ x: MAP_WIDTH / 2, y: 390 });
  const [viewportRatio, setViewportRatio] = useState(() => typeof window === "undefined" ? 1.6 : window.innerWidth / window.innerHeight);
  const [repoUrl, setRepoUrl] = useState("");
  const [repoLabel, setRepoLabel] = useState("demo-codebase / main");
  const [loadStatus, setLoadStatus] = useState("Paste a public GitHub repository to replace the demo map.");
  const [loading, setLoading] = useState(false);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; clientX: number; clientY: number } | null>(null);
  const [pan, setPan] = useState<{ x: number; y: number; clientX: number; clientY: number } | null>(null);
  const [codePreview, setCodePreview] = useState<{ path: string; code: string } | null>(null);
  const [generatedImage, setGeneratedImage] = useState<{ url: string; prompt: string } | null>(null);
  const [contextMenu, setContextMenu] = useState<NodeContextMenuState | null>(null);
  const [editRequest, setEditRequest] = useState("");
  const mapRef = useRef<SVGSVGElement>(null);
  const screenRef = useRef<HTMLElement>(null);
  const workspaceState = `${repoLabel}; ${codePreview ? `source preview open for ${codePreview.path}` : generatedImage ? "a generated image is open" : "map canvas visible"}`;
  const zoomLevel = zoom < .76 ? "overview" : zoom < 1 ? "files" : "functions";
  const overviewNodes = useMemo(() => makeConceptOverview(nodes), [nodes]);
  const selectedNode = nodes.find((node) => node.id === selectedId) ?? overviewNodes.find((node) => node.id === selectedId) ?? getNode("workspace");
  const visibleNodes = useMemo(() => zoomLevel === "overview" ? overviewNodes : nodes.filter((node) => node.parentId && (zoomLevel === "functions" || (node.kind !== "function" && node.kind !== "runtime"))), [nodes, overviewNodes, zoomLevel]);
  const visibleIds = new Set(visibleNodes.map((node) => node.id));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const edges = zoomLevel === "overview"
    ? overviewNodes.filter((node) => node.parentId).map((node) => ({ from: overviewNodes.find((item) => item.id === node.parentId)!, to: node }))
    : nodes.filter((node) => node.parentId && visibleIds.has(node.id) && visibleIds.has(node.parentId)).map((node) => ({ from: byId.get(node.parentId!)!, to: node }));
  const mapHeight = Math.max(650, ...nodes.map((node) => node.y + 170));
  const viewWidth = MAP_WIDTH / zoom;
  const viewHeight = MAP_WIDTH / viewportRatio / zoom;
  const viewBox = `${camera.x - viewWidth / 2} ${camera.y - viewHeight / 2} ${viewWidth} ${viewHeight}`;
  const groupFrames = zoomLevel === "overview" ? [] : makeConceptFrames(visibleNodes);

  useEffect(() => { const updateRatio = () => setViewportRatio(window.innerWidth / window.innerHeight); window.addEventListener("resize", updateRatio); return () => window.removeEventListener("resize", updateRatio); }, []);

  function adjustZoom(change: number) { setZoom((current) => clamp(Number((current + change).toFixed(2)))); }
  function onMapWheel(event: WheelEvent<HTMLDivElement>) { event.preventDefault(); adjustZoom(event.deltaY > 0 ? -.08 : .08); }
  function startDrag(event: PointerEvent<SVGGElement>, node: CodeNode) { if (event.button !== 0) return; event.currentTarget.setPointerCapture(event.pointerId); setSelectedId(node.id); setDetailsOpen(true); setPan(null); setContextMenu(null); setDrag({ id: node.id, x: node.x, y: node.y, clientX: event.clientX, clientY: event.clientY }); }
  function openContextMenu(event: ReactMouseEvent<SVGGElement>, node: CodeNode) { event.preventDefault(); event.stopPropagation(); setSelectedId(node.id); setDetailsOpen(true); setDrag(null); setContextMenu({ x: event.clientX, y: event.clientY, nodeId: node.id }); }
  function startPan(event: PointerEvent<SVGRectElement>) { event.currentTarget.setPointerCapture(event.pointerId); setDrag(null); setPan({ x: camera.x, y: camera.y, clientX: event.clientX, clientY: event.clientY }); }
  function dragNode(event: PointerEvent<SVGSVGElement>) { if (!mapRef.current) return; const rect = mapRef.current.getBoundingClientRect(); const scaleX = viewWidth / rect.width; const scaleY = viewHeight / rect.height; if (drag) { setNodes((current) => current.map((node) => node.id === drag.id ? { ...node, x: Math.max(160, drag.x + (event.clientX - drag.clientX) * scaleX), y: Math.max(70, drag.y + (event.clientY - drag.clientY) * scaleY) } : node)); } if (pan) setCamera({ x: pan.x - (event.clientX - pan.clientX) * scaleX, y: pan.y - (event.clientY - pan.clientY) * scaleY }); }

  async function importRepository(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!repoUrl.trim()) return; setLoading(true);
    try { const loaded = await loadGitHubMap(repoUrl, setLoadStatus); setNodes(arrangeByConcept(addNodeActions(loaded.nodes))); setSources(loaded.sources); setSelectedId("repository"); setRepoLabel(loaded.label); setLoadStatus(loaded.message); }
    catch (error) { setLoadStatus(error instanceof Error ? error.message : "Could not map that repository."); }
    finally { setLoading(false); }
  }

  function focusNode(nodeId: string) { const node = nodes.find((item) => item.id === nodeId); if (!node) return { error: "That code block is no longer on the map." }; setSelectedId(node.id); setDetailsOpen(true); setContextMenu(null); return { selected: node.label, source: node.source }; }
  function openSource(node: CodeNode) { const code = sources[node.source]; if (!code) return { available: false, error: `Source for ${node.source} is not loaded.` }; setCodePreview({ path: node.source, code }); return { available: true, source: node.source, preview: code.slice(0, 4000) }; }
  function patchSource(node: CodeNode, find: string, replace: string) { const code = sources[node.source]; if (!code) return { changed: false, error: `Source for ${node.source} is not loaded.` }; const matching = code.split(find).length - 1; if (!matching) return { changed: false, matching: 0, error: "The requested text was not found in the selected source." }; const updated = code.split(find).join(replace); setSources((current) => ({ ...current, [node.source]: updated })); setCodePreview({ path: node.source, code: updated }); setNodes((current) => addNodeActions(current.map((item) => item.id === node.id ? { ...item, description: `${item.description} Draft source changed in this session.` } : item))); return { changed: true, matching, source: node.source, scope: "Code Compass draft only; GitHub was not changed." }; }
  function saveEditRequest(node: CodeNode, request: string) { const brief = request.trim(); if (!brief) return { saved: false, error: "Write an edit brief first." }; setNodes((current) => addNodeActions(current.map((item) => item.id === node.id ? { ...item, description: `${item.description} Draft edit brief: ${brief}` } : item))); return { saved: true, selected: node.label, request: brief }; }
  function swapDependency(node: CodeNode, newProviderId: string) { const provider = nodes.find((item) => item.id === newProviderId); if (!provider || provider.id === node.id) return { changed: false, error: "That replacement dependency is not available." }; setNodes((current) => addNodeActions(current.map((item) => item.id === node.id ? { ...item, parentId: provider.id, description: `${item.description} Dependency link changed to ${provider.label}.` } : item))); return { changed: true, node: node.label, dependency: provider.label }; }
  function setNodeEnabled(node: CodeNode, enabled: boolean) { setNodes((current) => addNodeActions(current.map((item) => item.id === node.id ? { ...item, disabled: !enabled } : item))); return { changed: true, node: node.label, status: enabled ? "active" : "paused" }; }
  function removeNode(node: CodeNode) { const removed = new Set<string>([node.id]); let didAdd = true; while (didAdd) { didAdd = false; for (const item of nodes) if (item.parentId && removed.has(item.parentId) && !removed.has(item.id)) { removed.add(item.id); didAdd = true; } } setNodes((current) => addNodeActions(current.filter((item) => !removed.has(item.id)))); if (removed.has(selectedId)) { const root = nodes.find((item) => !removed.has(item.id) && !item.parentId) ?? nodes.find((item) => !removed.has(item.id)); if (root) setSelectedId(root.id); setDetailsOpen(false); } return { removed: removed.size, node: node.label }; }
  function focusNodeEdit(nodeId: string) { focusNode(nodeId); window.setTimeout(() => document.getElementById(NODE_EDIT_INPUT_ID)?.focus(), 0); }

  const actionEnvironment: ActionEnvironment = { nodes, focusNode, openSource, patchSource, saveEditRequest, swapDependency, setNodeEnabled, removeNode };
  function focusCodeBlock(query: string) { return runAction({ action: "focus_code_block", params: { query } }, actionEnvironment); }
  function inspectOrPatchSelectedCode(mode: string, find?: string, replace?: string) { return runAction(mode === "inspect" ? { action: "inspect_selected_code", nodeId: selectedNode.id } : { action: "patch_selected_code", nodeId: selectedNode.id, params: { find, replace } }, actionEnvironment); }
  function saveInspectorEditRequest() { const result = runAction({ action: "request_edit", nodeId: selectedNode.id, params: { request: editRequest } }, actionEnvironment); if (!result.error) setEditRequest(""); }

  return <main className="app-shell"><section className="code-workspace" ref={screenRef} aria-label="Code Compass workspace">
    <header className="topbar"><div className="map-mark"><span /><span /><span /></div><div className="repo-chip"><span className="repo-dot" /> {repoLabel}</div></header>
    <form className="repo-import" onSubmit={importRepository}><label htmlFor="github-url">Public GitHub repository</label><div><input id="github-url" value={repoUrl} onChange={(event) => setRepoUrl(event.target.value)} placeholder="https://github.com/owner/repository" /><button className="button primary" type="submit" disabled={loading}>{loading ? "Mapping…" : "Generate code map"}</button></div><p>{loadStatus}</p></form>
    <section className="map-card"><div className="map-heading"><div className="map-level"><span>{zoomLevel === "overview" ? "Overview" : zoomLevel === "files" ? "Files" : "Functions"}</span><small>{zoomLevel === "overview" ? "System areas" : zoomLevel === "files" ? "Module boundaries" : "Code blocks"}</small></div><div className="zoom-controls"><button type="button" onClick={() => adjustZoom(-.1)}>−</button><output>{Math.round(zoom * 100)}%</output><button type="button" onClick={() => adjustZoom(.1)}>+</button></div></div>
      <div className="map-viewport" onWheel={onMapWheel}><svg ref={mapRef} className="code-map" viewBox={viewBox} onPointerMove={dragNode} onPointerUp={() => { setDrag(null); setPan(null); }} aria-label="Interactive code map"><defs><pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" /></pattern><marker id="edge-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L0,7 L7,3.5 z" /></marker></defs><rect width={MAP_WIDTH} height={mapHeight} fill="url(#dot-grid)" onPointerDown={startPan} />{groupFrames.map((frame) => <g className="node-frame" key={frame.id}><rect x={frame.x} y={frame.y} width={frame.width} height={frame.height} rx="18" /><text x={frame.x + 15} y={frame.y + 22}>{frame.label}</text></g>)}{edges.map(({ from, to }) => <path className={`map-edge ${to.kind}`} key={`${from.id}-${to.id}`} d={connectorPath(from, to)} markerEnd="url(#edge-arrow)" />)}{visibleNodes.map((node) => <MapNode key={node.id} node={node} selected={node.id === selectedId} onDragStart={startDrag} onOpenContextMenu={openContextMenu} />)}</svg></div>
      <p className="map-caption">Zoom out for system areas, in for modules and functions. Drag a block to redraw its connections.</p></section>
  </section>{detailsOpen && <NodeInspector node={selectedNode} editRequest={editRequest} onEditRequestChange={setEditRequest} onSaveEditRequest={saveInspectorEditRequest} onClose={() => setDetailsOpen(false)} />}{codePreview && <CodePreviewPopup preview={codePreview} onClose={() => setCodePreview(null)} />}{generatedImage && <GeneratedImagePopup image={generatedImage} onClose={() => setGeneratedImage(null)} />}<NodeContextMenu contextMenu={contextMenu} nodes={nodes} sources={sources} actionEnvironment={actionEnvironment} onClose={() => setContextMenu(null)} onFocusEdit={focusNodeEdit} /><LiveVoiceAgent screenContainerRef={screenRef} workspaceState={workspaceState} selectedNode={selectedNode} zoomLevel={zoom} onFocusCodeBlock={focusCodeBlock} onInspectOrPatchCode={inspectOrPatchSelectedCode} onGeneratedImage={(url, prompt) => setGeneratedImage({ url, prompt })} /></main>;
}

function MapNode({ node, selected, onDragStart, onOpenContextMenu }: { node: CodeNode; selected: boolean; onDragStart: (event: PointerEvent<SVGGElement>, node: CodeNode) => void; onOpenContextMenu: (event: ReactMouseEvent<SVGGElement>, node: CodeNode) => void }) {
  const { width, height } = nodeDimensions(node);
  const lines = nodeLabelLines(node.label);
  const labelStartY = height - 18 - (lines.length - 1) * 24;
  return <g className={`map-node ${node.kind} ${node.disabled ? "disabled" : ""} ${selected ? "selected" : ""}`} transform={`translate(${node.x - width / 2} ${node.y - height / 2})`} onPointerDown={(event) => onDragStart(event, node)} onContextMenu={(event) => onOpenContextMenu(event, node)} role="button" tabIndex={0} onKeyDown={() => undefined}><rect width={width} height={height} rx="12" /><circle className="port input" cx={width / 2} cy="0" r="4" /><circle className="port output" cx={width / 2} cy={height} r="4" /><text className="node-kind" x="16" y="23">{node.kind.toUpperCase()}</text><text className="node-label" x="16" y={labelStartY}>{lines.map((line, index) => <tspan key={`${node.id}-${index}`} x="16" dy={index ? 24 : 0}>{line}</tspan>)}</text></g>;
}

function CodePreviewPopup({ preview, onClose }: { preview: { path: string; code: string }; onClose: () => void }) { return <aside className="code-preview-popup"><button className="popup-close" type="button" onClick={onClose} aria-label="Close source preview">×</button><strong>{preview.path}</strong><pre>{preview.code}</pre></aside>; }
function GeneratedImagePopup({ image, onClose }: { image: { url: string; prompt: string }; onClose: () => void }) { return <aside className="generated-image-popup"><button className="popup-close" type="button" onClick={onClose} aria-label="Close generated image">×</button><img src={image.url} alt={image.prompt} /><p>{image.prompt}</p></aside>; }

function nodeLabelLines(value: string, maximumCharacters = 18) {
  const words = value.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([._-])/g, "$1 ").trim().split(/\s+/).filter(Boolean); const lines: string[] = []; let line = "";
  for (const word of words) {
    let remaining = word;
    while (remaining.length > maximumCharacters) { if (line) { lines.push(line); line = ""; } lines.push(remaining.slice(0, maximumCharacters)); remaining = remaining.slice(maximumCharacters); }
    const separator = line && !line.endsWith("-") && !line.endsWith(".") && !line.endsWith("_") ? " " : "";
    const next = `${line}${separator}${remaining}`;
    if (next.length > maximumCharacters && line) { lines.push(line); line = remaining; } else line = next;
  }
  if (line) lines.push(line);
  const visible = lines.slice(0, 3);
  if (lines.length > 3) visible[2] = `${visible[2].slice(0, Math.max(0, maximumCharacters - 1))}…`;
  return visible.length ? visible : ["Untitled block"];
}
function nodeDimensions(node: CodeNode) { const size = Math.min(8, node.size ?? 0); const lines = nodeLabelLines(node.label); const longestLine = Math.max(...lines.map((line) => line.length)); return { width: Math.min(320, Math.max(220, 48 + longestLine * 14.3, 210 + size * 13)), height: Math.max(76 + (lines.length - 1) * 24, 72 + size * 7) }; }
function connectorPath(from: CodeNode, to: CodeNode) { const startY = from.y + nodeDimensions(from).height / 2; const endY = to.y - nodeDimensions(to).height / 2; const curve = Math.max(50, Math.abs(endY - startY) * .42); return `M ${from.x} ${startY} C ${from.x} ${startY + curve}, ${to.x} ${endY - curve}, ${to.x} ${endY}`; }
function conceptForNode(node: CodeNode) {
  const context = `${node.label} ${node.source} ${node.description}`.toLowerCase();
  if (/live|audio|camera|session|worklet|playback|connect|server|api/.test(context)) return "Runtime & integrations";
  if (/app|component|view|ui|jsx|tsx|style|screen/.test(context)) return "Interface & experience";
  if (/state|store|data|type|model|map|schema/.test(context)) return "Data & structure";
  if (/config|package|vite|tsconfig|test|script|setup/.test(context)) return "Project setup";
  return "Core logic";
}
function arrangeByConcept(nodes: CodeNode[]) {
  const root = nodes.find((node) => !node.parentId); if (!root) return nodes;
  const groups = new Map<string, CodeNode[]>();
  for (const node of nodes.filter((node) => node.id !== root.id)) { const concept = conceptForNode(node); groups.set(concept, [...(groups.get(concept) ?? []), node]); }
  const cursors = [240, 240]; const positioned = new Map<string, CodeNode>();
  positioned.set(root.id, { ...root, x: MAP_WIDTH / 2, y: 90, size: nodes.length - 1 });
  [...groups.entries()].forEach(([concept, members], groupIndex) => {
    const column = groupIndex % 2; const baseX = column === 0 ? 200 : 900; let rowY = cursors[column];
    const sortedMembers = [...members].sort((a, b) => (a.kind === "module" ? -1 : 0) - (b.kind === "module" ? -1 : 0));
    for (let index = 0; index < sortedMembers.length; index += 2) {
      const row = sortedMembers.slice(index, index + 2).map((node) => ({ ...node, size: nodes.filter((candidate) => candidate.parentId === node.id).length }));
      const rowHeight = Math.max(...row.map((node) => nodeDimensions(node).height));
      row.forEach((node, memberIndex) => positioned.set(node.id, { ...node, x: baseX + memberIndex * 330, y: rowY }));
      rowY += rowHeight + 64;
    }
    cursors[column] = rowY + 130;
  });
  return nodes.map((node) => positioned.get(node.id) ?? node);
}
function makeConceptOverview(nodes: CodeNode[]) {
  const root = nodes.find((node) => !node.parentId) ?? nodes[0]; if (!root) return [];
  const groups = new Map<string, CodeNode[]>();
  for (const node of nodes.filter((item) => item.id !== root.id)) { const concept = conceptForNode(node); groups.set(concept, [...(groups.get(concept) ?? []), node]); }
  const summaries = [...groups.entries()].map(([label, members], index) => ({ id: `concept:${label}`, label, kind: "module" as const, parentId: root.id, source: label, lines: `${members.length} blocks`, description: `${members.length} blocks that share the ${label.toLowerCase()} concern.`, x: 260 + (index % 3) * 440, y: 285 + Math.floor(index / 3) * 235, size: members.length }));
  return [{ ...root, x: MAP_WIDTH / 2, y: 90, size: nodes.length - 1 }, ...summaries];
}
function makeConceptFrames(nodes: CodeNode[]) {
  const groups = new Map<string, CodeNode[]>();
  for (const node of nodes) { const concept = conceptForNode(node); groups.set(concept, [...(groups.get(concept) ?? []), node]); }
  return [...groups.entries()].map(([label, members]) => {
    const bounds = members.map((node) => ({ node, ...nodeDimensions(node) }));
    const minX = Math.min(...bounds.map(({ node, width }) => node.x - width / 2)) - 26; const maxX = Math.max(...bounds.map(({ node, width }) => node.x + width / 2)) + 26;
    const minY = Math.min(...bounds.map(({ node, height }) => node.y - height / 2)) - 38; const maxY = Math.max(...bounds.map(({ node, height }) => node.y + height / 2)) + 26;
    return { id: `frame:${label}`, label, x: minX, y: minY, width: maxX - minX, height: maxY - minY, count: members.length };
  });
}
function makeOverviewNodes(nodes: CodeNode[]) {
  const root = nodes.find((node) => !node.parentId) ?? nodes[0]; if (!root) return [];
  const groups = new Map<string, CodeNode[]>();
  for (const node of nodes.filter((item) => item.source !== "GitHub" && item.source !== "workspace")) { const key = node.source.includes("/") ? node.source.split("/")[0] : node.source.split(".")[0] || "root"; groups.set(key, [...(groups.get(key) ?? []), node]); }
  const summaries = [...groups.entries()].map(([label, members], index) => ({ id: `overview:${label}`, label, kind: "module" as const, parentId: root.id, source: label, lines: `${members.length} blocks`, description: `${members.length} code block${members.length === 1 ? "" : "s"} in ${label}.`, x: 170 + (index % 4) * 255, y: 240 + Math.floor(index / 4) * 165 }));
  return [{ ...root, x: 550, y: 75 }, ...summaries];
}
function makeGroupFrames(nodes: CodeNode[]) { return nodes.filter((node) => node.kind === "module" && node.parentId).map((module) => { const members = [module, ...nodes.filter((node) => node.parentId === module.id)]; if (members.length < 2) return null; const xs = members.map((node) => node.x); const ys = members.map((node) => node.y); const minX = Math.min(...xs) - 125; const maxX = Math.max(...xs) + 125; const minY = Math.min(...ys) - 55; const maxY = Math.max(...ys) + 55; return { id: `frame:${module.id}`, label: module.label, x: minX, y: minY, width: maxX - minX, height: maxY - minY }; }).filter((frame): frame is NonNullable<typeof frame> => frame !== null); }
