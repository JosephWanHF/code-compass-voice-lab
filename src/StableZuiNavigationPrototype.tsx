// PROTOTYPE — Three stable-ZUI variants of the current Code Compass workspace,
// switchable through zui-prototype.html?variant=ladder|dossier|constellation.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import ReactDOM from "react-dom/client";
import "./stableZuiNavigationPrototype.css";

type Variant = "ladder" | "dossier" | "constellation";
type RelationView = "source" | "explanation" | "pathway";
type MapCamera = { scale: number; x: number; y: number };

type MapItem = {
  id: string;
  label: string;
  kind: "repository" | "region" | "cluster" | "source" | "boundary";
  tag: string;
  what: string;
  why: string;
  evidence: string[];
  members?: string[];
  parent?: string;
  path?: string;
};

const variants: Array<{ id: Variant; short: string; name: string; question: string }> = [
  { id: "ladder", short: "A", name: "Zoom ladder", question: "Does a single progressive map make semantic depth understandable?" },
  { id: "dossier", short: "B", name: "Region dossier", question: "Does an anchored explanation rail make region boundaries easier to read?" },
  { id: "constellation", short: "C", name: "Focus constellation", question: "Does a selected-region constellation preserve orientation while inspecting source?" }
];

const items: MapItem[] = [
  {
    id: "repo",
    label: "Code Compass workspace",
    kind: "repository",
    tag: "repository overview",
    what: "An interactive map that helps someone understand a public repository.",
    why: "It keeps structure, explanation, source inspection, and a live guide in one workspace.",
    evidence: ["src/App.tsx coordinates the workspace", "index.html mounts the app"],
    members: ["interface", "analysis", "guide"]
  },
  {
    id: "interface",
    label: "Map interaction surface",
    kind: "region",
    tag: "Product UI",
    what: "Displays the zoomable repository map and contextual inspection surfaces.",
    why: "A person needs a spatial way to move from a broad repository story into real code.",
    evidence: ["src/App.tsx hosts the map and popups", "src/FlowCanvas.tsx renders the canvas"],
    members: ["canvas", "inspect"],
    parent: "repo"
  },
  {
    id: "analysis",
    label: "Repository understanding",
    kind: "region",
    tag: "application logic",
    what: "Turns a GitHub repository into source inventory, map nodes, and readable labels.",
    why: "The map needs real repository evidence before it can explain anything.",
    evidence: ["src/githubMap.ts loads repository content", "src/repositoryMap.ts presents map meaning"],
    members: ["import", "present"],
    parent: "repo"
  },
  {
    id: "guide",
    label: "Live guide",
    kind: "region",
    tag: "interaction and state",
    what: "Accepts voice or typed questions and responds with selected code context.",
    why: "People can ask about a selected block without leaving the map.",
    evidence: ["src/LiveVoiceAgent.tsx receives workspace state", "src/actionLayer.ts applies map actions"],
    members: ["voice", "action"],
    parent: "repo"
  },
  {
    id: "canvas",
    label: "Map camera and cards",
    kind: "cluster",
    tag: "interface cluster",
    what: "Owns zoom, panning, movable cards, and the raw/semantic reading switch.",
    why: "It is the stable visual anchor while detail changes.",
    evidence: ["src/FlowCanvas.tsx", "@xyflow/react canvas"],
    members: ["flow"],
    parent: "interface"
  },
  {
    id: "inspect",
    label: "Contextual inspection",
    kind: "cluster",
    tag: "source inspection",
    what: "Opens details, evidence, source preview, and contextual actions for a selection.",
    why: "A map card needs a path to verifiable source without crowding the canvas.",
    evidence: ["src/NodeInspector.tsx", "src/NodeContextMenu.tsx"],
    members: ["inspector"],
    parent: "interface"
  },
  {
    id: "import",
    label: "Repository import",
    kind: "cluster",
    tag: "source inventory",
    what: "Fetches a public repository and turns available files into map inventory.",
    why: "The workspace starts from an actual public GitHub link.",
    evidence: ["loadGitHubMap in src/githubMap.ts"],
    members: ["github"],
    parent: "analysis"
  },
  {
    id: "present",
    label: "Map presentation",
    kind: "cluster",
    tag: "semantic overlay",
    what: "Keeps raw source identities while changing explanatory copy and tags.",
    why: "Semantic reading must not replace the user’s orientation in the raw repository.",
    evidence: ["buildRepositoryMap in src/repositoryMap.ts"],
    members: ["repo-map"],
    parent: "analysis"
  },
  {
    id: "voice",
    label: "Voice session",
    kind: "cluster",
    tag: "live interaction",
    what: "Streams microphone input and Gemini Live output with selected map context.",
    why: "The guide should answer questions about the current map state.",
    evidence: ["src/LiveVoiceAgent.tsx", "public/audio-processor.js"],
    members: ["live-agent"],
    parent: "guide"
  },
  {
    id: "action",
    label: "Map action layer",
    kind: "cluster",
    tag: "app control",
    what: "Routes inspect, focus, edit, and contextual-menu actions through one layer.",
    why: "Voice, chat, and the map should not mutate state through unrelated paths.",
    evidence: ["src/actionLayer.ts", "src/NodeContextMenu.tsx"],
    members: ["actions"],
    parent: "guide"
  },
  { id: "flow", label: "FlowCanvas.tsx", kind: "source", tag: "source", what: "React Flow canvas and camera controls.", why: "Implements the interactive map surface.", evidence: ["src/FlowCanvas.tsx"], parent: "canvas", path: "src/FlowCanvas.tsx" },
  { id: "inspector", label: "NodeInspector.tsx", kind: "source", tag: "source", what: "Floating selected-node details and source entry point.", why: "Makes selection inspectable without page scroll.", evidence: ["src/NodeInspector.tsx"], parent: "inspect", path: "src/NodeInspector.tsx" },
  { id: "github", label: "githubMap.ts", kind: "source", tag: "source", what: "Public GitHub repository importer.", why: "Creates the source inventory for the map.", evidence: ["src/githubMap.ts"], parent: "import", path: "src/githubMap.ts" },
  { id: "repo-map", label: "repositoryMap.ts", kind: "source", tag: "source", what: "Stable raw/meaning presentation seam.", why: "Lets semantic reading retain real source IDs.", evidence: ["src/repositoryMap.ts"], parent: "present", path: "src/repositoryMap.ts" },
  { id: "live-agent", label: "LiveVoiceAgent.tsx", kind: "source", tag: "source", what: "Gemini Live connection and audio pipeline.", why: "Lets the guide speak about current code context.", evidence: ["src/LiveVoiceAgent.tsx"], parent: "voice", path: "src/LiveVoiceAgent.tsx" },
  { id: "actions", label: "actionLayer.ts", kind: "source", tag: "source", what: "Single entry point for map mutations.", why: "Keeps map actions consistent across interaction methods.", evidence: ["src/actionLayer.ts"], parent: "action", path: "src/actionLayer.ts" },
  { id: "api", label: "External API boundary", kind: "boundary", tag: "external API boundary", what: "A visible point where repository code sends data outside the analysed source.", why: "A request does not itself prove a database or downstream runtime.", evidence: ["Network operation / token service boundary"], parent: "guide" }
];

const explanationRelations = [
  ["interface", "analysis", "presents source inventory"],
  ["analysis", "guide", "supplies map context"],
  ["canvas", "inspect", "selected cards open evidence"],
  ["import", "present", "inventory informs presentation"],
  ["voice", "action", "questions can change the map"]
] as const;

const pathwayRelations = [
  ["interface", "voice", "selected block context"],
  ["interface", "guide", "selected block context"],
  ["import", "present", "repository inventory"],
  ["voice", "action", "interaction request"],
  ["voice", "live-agent", "microphone / typed input"],
  ["live-agent", "api", "external API boundary"]
] as const;

function variantFromUrl(): Variant {
  const candidate = new URLSearchParams(window.location.search).get("variant");
  return candidate === "dossier" || candidate === "constellation" ? candidate : "ladder";
}

function classNames(...values: Array<string | false | undefined>) { return values.filter(Boolean).join(" "); }

function relationSet(view: RelationView) {
  return view === "explanation" ? explanationRelations : pathwayRelations;
}

function childrenOf(scopeId: string, view: RelationView) {
  return items.filter((item) => item.parent === scopeId && (item.kind !== "boundary" || view === "pathway"));
}

function expansionThreshold(item: MapItem) {
  if (item.kind === "repository") return 1.06;
  if (item.kind === "region") return 1.35;
  return 1.72;
}

function scopeTrail(scopeId: string) {
  const trail: MapItem[] = [];
  let candidate = items.find((item) => item.id === scopeId);
  while (candidate) {
    trail.unshift(candidate);
    candidate = candidate.parent ? items.find((item) => item.id === candidate?.parent) : undefined;
  }
  return trail;
}

function PrototypeApp() {
  const [variant, setVariant] = useState<Variant>(variantFromUrl);
  const [view, setView] = useState<RelationView>("explanation");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [camera, setCamera] = useState<MapCamera>({ scale: 1, x: 0, y: 0 });
  const [selectedId, setSelectedId] = useState("repo");
  const [showUnresolved, setShowUnresolved] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const activeVariant = variants.find((entry) => entry.id === variant) ?? variants[0];
  const dragStart = useRef<{ x: number; y: number; cameraX: number; cameraY: number } | null>(null);
  const expandedLabels = useMemo(() => items.filter((item) => expandedIds.has(item.id)).map((item) => item.label), [expandedIds]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const element = document.activeElement;
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element?.getAttribute("contenteditable") === "true") return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        cycleVariant(event.key === "ArrowRight" ? 1 : -1);
      }
      if (event.key === "Escape") {
        setSourceOpen(false);
        setInspectorOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  function cycleVariant(offset: number) {
    const index = variants.findIndex((entry) => entry.id === variant);
    selectVariant(variants[(index + offset + variants.length) % variants.length].id);
  }

  function selectVariant(next: Variant) {
    setVariant(next);
    const url = new URL(window.location.href);
    url.searchParams.set("variant", next);
    window.history.replaceState({}, "", url);
  }

  function inspectItem(item: MapItem) {
    setSelectedId(item.id);
    setSourceOpen(false);
    setInspectorOpen(true);
  }

  function onCanvasWheel(event: WheelEvent<HTMLElement>) {
    event.preventDefault();
    const canvas = event.currentTarget.getBoundingClientRect();
    const pointer = { x: event.clientX - canvas.left, y: event.clientY - canvas.top };
    const target = document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null;
    const nodeId = target?.closest<HTMLElement>("[data-node-id]")?.dataset.nodeId;
    const node = items.find((item) => item.id === nodeId);
    const nextScale = Math.min(3.2, Math.max(.55, camera.scale * Math.exp(-event.deltaY * .0015)));
    if (event.deltaY < 0 && node && node.kind !== "source" && node.kind !== "boundary" && childrenOf(node.id, view).length > 0 && nextScale >= expansionThreshold(node)) {
      setExpandedIds((current) => current.has(node.id) ? current : new Set([...current, node.id]));
      setSelectedId(node.id);
    }
    setCamera((current) => {
      const scale = Math.min(3.2, Math.max(.55, current.scale * Math.exp(-event.deltaY * .0015)));
      const factor = scale / current.scale;
      return { scale, x: pointer.x - (pointer.x - current.x) * factor, y: pointer.y - (pointer.y - current.y) * factor };
    });
  }

  function startPan(event: ReactPointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button, input, a")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, cameraX: camera.x, cameraY: camera.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLElement>) {
    const start = dragStart.current;
    if (!start) return;
    setCamera((current) => ({ ...current, x: start.cameraX + event.clientX - start.x, y: start.cameraY + event.clientY - start.y }));
  }

  function finishPan() { dragStart.current = null; }
  function resetCamera() { setCamera({ scale: 1, x: 0, y: 0 }); }
  function resetMap() { setExpandedIds(new Set()); setSelectedId("repo"); setInspectorOpen(false); setSourceOpen(false); resetCamera(); }

  const commonMap = <SemanticMap expandedIds={expandedIds} camera={camera} view={view} selectedId={selectedId} onInspect={inspectItem} onWheel={onCanvasWheel} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={finishPan} />;

  return <main className={`zui-prototype zui-${variant}`}>
    <header className="zui-topbar">
      <div><span className="zui-overline">Throwaway prototype · current Code Compass map</span><h1>Stable ZUI navigation</h1></div>
      <div className="zui-status"><span />Prototype only · no repository writes</div>
    </header>

    <section className="zui-controls" aria-label="Prototype controls">
      <div className="zui-reading-lens"><span>Relation lens</span>{(["source", "explanation", "pathway"] as RelationView[]).map((entry) => <button key={entry} type="button" className={view === entry ? "active" : ""} onClick={() => setView(entry)}>{entry === "source" ? "Source facts" : entry === "explanation" ? "System explanations" : "Data pathways"}</button>)}</div>
      <label className="zui-toggle"><input type="checkbox" checked={showUnresolved} onChange={(event) => setShowUnresolved(event.target.checked)} /> <span>Unresolved observations</span></label>
      <div className="zui-scope-nav"><button type="button" className="zui-center-view" onClick={resetCamera}>Center</button><button type="button" onClick={resetMap}>Reset map</button><span>Zoom over a card to reveal its direct contents · {expandedLabels.length ? `${expandedLabels.length} expanded` : "no cards expanded"}</span></div>
    </section>

    {variant === "ladder" && <section className="zui-layout ladder-layout"><div className="zui-map-panel">{commonMap}</div>{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} />}</section>}
    {variant === "dossier" && <section className="zui-layout dossier-layout"><aside className="zui-region-rail"><span className="zui-overline">Semantic hierarchy</span>{items.filter((item) => item.kind === "region").map((item) => <div key={item.id} className={selectedId === item.id ? "selected" : ""}><b>{item.label}</b><small>{item.tag}</small></div>)}</aside><div className="zui-map-panel">{commonMap}</div>{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} compact />}</section>}
    {variant === "constellation" && <section className="zui-layout constellation-layout">{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} compact />}<div className="zui-map-panel">{commonMap}</div><aside className="zui-orientation"><span className="zui-overline">Orientation</span><strong>{expandedLabels.length ? `${expandedLabels.length} open areas` : "Repository card"}</strong><p>Zoom over a card to reveal its direct contents. Drag empty canvas to pan across every area that stays open.</p><button type="button" onClick={resetMap}>Reset map</button></aside></section>}

    {showUnresolved && <aside className="zui-unresolved-note"><span>Dotted unresolved note</span><strong>{view === "pathway" ? "Session resumption target" : "Dynamic import / callback target"}</strong><p>The source observes this construct, but the prototype does not invent an internal target.</p></aside>}
    <output className="zui-state" aria-live="polite">State · {activeVariant.name} · camera {camera.scale.toFixed(2)}× · {expandedLabels.length} expanded · {view} · selected: {selected.label}</output>
    <PrototypeSwitcher active={activeVariant} onPrevious={() => cycleVariant(-1)} onNext={() => cycleVariant(1)} />
  </main>;
}

/* Superseded single-focus expansion prototype.
type ScopeWire = { from: string; to: string; label: string };
type RenderedWire = ScopeWire & { path: string; labelX: number; labelY: number };

function scopeWires(scope: MapItem, children: MapItem[], view: RelationView): ScopeWire[] {
  if (view === "source") return children.map((child) => ({ from: scope.id, to: child.id, label: "contains" }));
  const childIds = new Set(children.map((child) => child.id));
  return relationSet(view)
    .filter(([from, to]) => childIds.has(from) && childIds.has(to))
    .map(([from, to, label]) => ({ from, to, label }));
}

function SemanticMap({ scope, scopeOpen, scopeOrigin, camera, view, selectedId, onChoose, onEnterRoot, onLeaveScope, onWheel, onPointerDown, onPointerMove, onPointerUp }: {
  scope: MapItem; scopeOpen: boolean; scopeOrigin: { x: number; y: number }; camera: MapCamera; view: RelationView; selectedId: string; onChoose: (item: MapItem, source: HTMLElement) => void; onEnterRoot: () => void; onLeaveScope: () => void; onWheel: (event: WheelEvent<HTMLElement>) => void; onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void; onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void; onPointerUp: () => void;
}) {
  const mapRef = useRef<HTMLElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef(new Map<string, HTMLButtonElement>());
  const [renderedWires, setRenderedWires] = useState<RenderedWire[]>([]);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const children = useMemo(() => scopeOpen ? childrenOf(scope.id, view) : [], [scope.id, scopeOpen, view]);
  const connections = useMemo(() => scopeOpen ? scopeWires(scope, children, view) : [], [children, scope, scopeOpen, view]);

  useLayoutEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const update = () => {
      const mapRect = map.getBoundingClientRect();
      const worldRect = worldRef.current?.getBoundingClientRect();
      if (!worldRect) return;
      setMapSize({ width: mapRect.width, height: mapRect.height });
      const wireData = connections.flatMap((connection) => {
        const from = nodeRefs.current.get(connection.from)?.getBoundingClientRect();
        const to = nodeRefs.current.get(connection.to)?.getBoundingClientRect();
        if (!from || !to) return [];
        const fromCenter = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
        const toCenter = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
        const dx = toCenter.x - fromCenter.x;
        const dy = toCenter.y - fromCenter.y;
        const vertical = Math.abs(dy) >= Math.abs(dx);
        const start = vertical ? { x: fromCenter.x, y: dy >= 0 ? from.bottom : from.top } : { x: dx >= 0 ? from.right : from.left, y: fromCenter.y };
        const end = vertical ? { x: toCenter.x, y: dy >= 0 ? to.top : to.bottom } : { x: dx >= 0 ? to.left : to.right, y: toCenter.y };
        const localStart = { x: (start.x - worldRect.left) / camera.scale, y: (start.y - worldRect.top) / camera.scale };
        const localEnd = { x: (end.x - worldRect.left) / camera.scale, y: (end.y - worldRect.top) / camera.scale };
        const bend = vertical ? Math.max(28, Math.abs(localEnd.y - localStart.y) * .42) : Math.max(28, Math.abs(localEnd.x - localStart.x) * .42);
        const path = vertical
          ? `M ${localStart.x} ${localStart.y} C ${localStart.x} ${localStart.y + (dy >= 0 ? bend : -bend)} ${localEnd.x} ${localEnd.y - (dy >= 0 ? bend : -bend)} ${localEnd.x} ${localEnd.y}`
          : `M ${localStart.x} ${localStart.y} C ${localStart.x + (dx >= 0 ? bend : -bend)} ${localStart.y} ${localEnd.x - (dx >= 0 ? bend : -bend)} ${localEnd.y} ${localEnd.x} ${localEnd.y}`;
        return [{ ...connection, path, labelX: (localStart.x + localEnd.x) / 2, labelY: (localStart.y + localEnd.y) / 2 }];
      });
      setRenderedWires(wireData);
    };
    const frame = requestAnimationFrame(update);
    const transitionFrames = [window.setTimeout(update, 90), window.setTimeout(update, 310), window.setTimeout(update, 650)];
    const resizeObserver = new ResizeObserver(update);
    resizeObserver.observe(map);
    return () => { cancelAnimationFrame(frame); transitionFrames.forEach(window.clearTimeout); resizeObserver.disconnect(); };
  }, [camera, connections, scope.id, scopeOpen, view]);

  const scopeStyle = { "--scope-origin-x": `${scopeOrigin.x}%`, "--scope-origin-y": `${scopeOrigin.y}%` } as CSSProperties;
  return <section ref={mapRef} className="semantic-map scope-map" onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-label="Expanding semantic map">
    <div ref={worldRef} className="map-camera-world" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
      {!scopeOpen && <button ref={(node) => { if (node) nodeRefs.current.set(scope.id, node); }} data-node-id={scope.id} type="button" className="semantic-card initial-repository repository selected" onClick={onEnterRoot}><span>repository overview</span><strong>{scope.label}</strong><small>{scope.what}</small><em>Click to expand workspace</em></button>}
      {scopeOpen && <section key={scope.id} className="semantic-scope" style={scopeStyle} aria-label={`${scope.label} expanded workspace`}>
        <button ref={(node) => { if (node) nodeRefs.current.set(scope.id, node); }} data-node-id={scope.id} type="button" className="semantic-card scope-anchor repository" onClick={onLeaveScope}><span>expanded workspace</span><strong>{scope.label}</strong><small>Click here or use Back to return.</small></button>
        <div className={classNames("scope-card-grid", `scope-count-${children.length}`)}>{children.map((item) => <button key={item.id} ref={(node) => { if (node) nodeRefs.current.set(item.id, node); }} data-node-id={item.id} type="button" className={classNames("semantic-card", "scope-card", item.kind, selectedId === item.id && "selected", view === "pathway" && item.kind === "boundary" && "boundary-active")} onClick={(event) => onChoose(item, event.currentTarget)}>
          <span>{item.tag}</span><strong>{item.label}</strong><small>{item.kind === "source" ? item.path : item.what}</small>{item.kind !== "source" && item.kind !== "boundary" && <em>Click to expand</em>}
        </button>)}</div>
        {view !== "source" && connections.length === 0 && <p className="scope-no-links">No evidenced {view === "pathway" ? "data pathway" : "cross-card explanation"} at this scope.</p>}
      </section>}
      <svg className="semantic-wires measured-wires" viewBox={`0 0 ${mapSize.width} ${mapSize.height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id="pathway-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
        {renderedWires.map((wire) => <g key={`${wire.from}-${wire.to}-${wire.label}`} className={classNames("semantic-wire", view)} data-from={wire.from} data-to={wire.to}><path d={wire.path} markerEnd={view === "pathway" ? "url(#pathway-arrow)" : undefined} />{view !== "source" && <text x={wire.labelX} y={wire.labelY - 8}>{wire.label}</text>}</g>)}
      </svg>
    </div>
    <p className="semantic-map-hint">Scroll to zoom at the pointer · drag empty canvas to pan · use Back to leave a workspace</p>
  </section>;
}

*/

type GraphWire = { from: string; to: string; label: string };
type MeasuredGraphWire = GraphWire & { path: string; labelX: number; labelY: number };

function visibleGraphItems(expandedIds: Set<string>, view: RelationView) {
  const visible = new Map<string, MapItem>([["repo", items[0]]]);
  const revealChildren = (parentId: string) => {
    if (!expandedIds.has(parentId)) return;
    childrenOf(parentId, view).forEach((child) => {
      visible.set(child.id, child);
      revealChildren(child.id);
    });
  };
  revealChildren("repo");
  return [...visible.values()];
}

function graphWires(visibleItems: MapItem[], expandedIds: Set<string>, view: RelationView): GraphWire[] {
  const visibleIds = new Set(visibleItems.map((item) => item.id));
  if (view === "source") return visibleItems
    .filter((item) => item.parent && visibleIds.has(item.parent) && expandedIds.has(item.parent))
    .map((item) => ({ from: item.parent!, to: item.id, label: "contains" }));
  return relationSet(view)
    .filter(([from, to]) => visibleIds.has(from) && visibleIds.has(to))
    .map(([from, to, label]) => ({ from, to, label }));
}

function GlobalMapNode({ item, expandedIds, view, selectedId, onInspect }: { item: MapItem; expandedIds: Set<string>; view: RelationView; selectedId: string; onInspect: (item: MapItem) => void }) {
  const isExpanded = expandedIds.has(item.id);
  const children = isExpanded ? childrenOf(item.id, view) : [];
  const isTerminal = item.kind === "source" || item.kind === "boundary";
  const cardClass = classNames("semantic-card", "global-card", item.kind, selectedId === item.id && "selected", isExpanded && "expanded-card", view === "pathway" && item.kind === "boundary" && "boundary-active");
  const cardContent = <><span>{item.tag}</span><strong>{item.label}</strong><small>{item.kind === "source" ? item.path : item.what}</small>{!isTerminal && !isExpanded && <em>Zoom in to reveal</em>}</>;
  return <section className={classNames("global-node-shell", `node-${item.kind}`, isExpanded && "is-expanded", item.id === "repo" && "global-root-shell")}>
    {isTerminal
      ? <button type="button" data-node-id={item.id} className={cardClass} onClick={() => onInspect(item)}>{cardContent}</button>
      : <article data-node-id={item.id} className={cardClass}>{cardContent}</article>}
    {isExpanded && <div className={classNames("global-node-children", `global-child-count-${children.length}`)}>{children.map((child) => <GlobalMapNode key={child.id} item={child} expandedIds={expandedIds} view={view} selectedId={selectedId} onInspect={onInspect} />)}</div>}
  </section>;
}

function SemanticMap({ expandedIds, camera, view, selectedId, onInspect, onWheel, onPointerDown, onPointerMove, onPointerUp }: {
  expandedIds: Set<string>; camera: MapCamera; view: RelationView; selectedId: string; onInspect: (item: MapItem) => void; onWheel: (event: WheelEvent<HTMLElement>) => void; onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void; onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void; onPointerUp: () => void;
}) {
  const mapRef = useRef<HTMLElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [renderedWires, setRenderedWires] = useState<MeasuredGraphWire[]>([]);
  const visibleItems = useMemo(() => visibleGraphItems(expandedIds, view), [expandedIds, view]);
  const connections = useMemo(() => graphWires(visibleItems, expandedIds, view), [expandedIds, visibleItems, view]);

  useLayoutEffect(() => {
    const map = mapRef.current;
    const world = worldRef.current;
    if (!map || !world) return;
    const update = () => {
      const mapRect = map.getBoundingClientRect();
      const worldRect = world.getBoundingClientRect();
      setMapSize({ width: mapRect.width, height: mapRect.height });
      const wires = connections.flatMap((connection) => {
        const from = world.querySelector<HTMLElement>(`[data-node-id="${connection.from}"]`)?.getBoundingClientRect();
        const to = world.querySelector<HTMLElement>(`[data-node-id="${connection.to}"]`)?.getBoundingClientRect();
        if (!from || !to) return [];
        const fromCenter = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
        const toCenter = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
        const dx = toCenter.x - fromCenter.x;
        const dy = toCenter.y - fromCenter.y;
        const vertical = Math.abs(dy) >= Math.abs(dx);
        const start = vertical ? { x: fromCenter.x, y: dy >= 0 ? from.bottom : from.top } : { x: dx >= 0 ? from.right : from.left, y: fromCenter.y };
        const end = vertical ? { x: toCenter.x, y: dy >= 0 ? to.top : to.bottom } : { x: dx >= 0 ? to.left : to.right, y: toCenter.y };
        const localStart = { x: (start.x - worldRect.left) / camera.scale, y: (start.y - worldRect.top) / camera.scale };
        const localEnd = { x: (end.x - worldRect.left) / camera.scale, y: (end.y - worldRect.top) / camera.scale };
        const bend = vertical ? Math.max(28, Math.abs(localEnd.y - localStart.y) * .4) : Math.max(28, Math.abs(localEnd.x - localStart.x) * .4);
        const path = vertical
          ? `M ${localStart.x} ${localStart.y} C ${localStart.x} ${localStart.y + (dy >= 0 ? bend : -bend)} ${localEnd.x} ${localEnd.y - (dy >= 0 ? bend : -bend)} ${localEnd.x} ${localEnd.y}`
          : `M ${localStart.x} ${localStart.y} C ${localStart.x + (dx >= 0 ? bend : -bend)} ${localStart.y} ${localEnd.x - (dx >= 0 ? bend : -bend)} ${localEnd.y} ${localEnd.x} ${localEnd.y}`;
        return [{ ...connection, path, labelX: (localStart.x + localEnd.x) / 2, labelY: (localStart.y + localEnd.y) / 2 }];
      });
      setRenderedWires(wires);
    };
    const frame = requestAnimationFrame(update);
    const transitionFrames = [window.setTimeout(update, 100), window.setTimeout(update, 340), window.setTimeout(update, 700)];
    const observer = new ResizeObserver(update);
    observer.observe(map);
    return () => { cancelAnimationFrame(frame); transitionFrames.forEach(window.clearTimeout); observer.disconnect(); };
  }, [camera, connections]);

  return <section ref={mapRef} className="semantic-map scope-map persistent-map" onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-label="Persistent expandable semantic map">
    <div ref={worldRef} className="map-camera-world" style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.scale})` }}>
      <GlobalMapNode item={items[0]} expandedIds={expandedIds} view={view} selectedId={selectedId} onInspect={onInspect} />
      <svg className="semantic-wires measured-wires" viewBox={`0 0 ${mapSize.width} ${mapSize.height}`} preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id="pathway-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
        {renderedWires.map((wire) => <g key={`${wire.from}-${wire.to}-${wire.label}`} className={classNames("semantic-wire", view)} data-from={wire.from} data-to={wire.to}><path d={wire.path} markerEnd={view === "pathway" ? "url(#pathway-arrow)" : undefined} />{view !== "source" && <text x={wire.labelX} y={wire.labelY - 8}>{wire.label}</text>}</g>)}
      </svg>
    </div>
    <p className="semantic-map-hint">Zoom over a card to reveal its direct contents · drag empty canvas to pan · expanded areas stay open</p>
  </section>;
}

/* Superseded global-level graph retained only as prototype history.
function SemanticMap({ items: visibleItems, selectedId, stage, view, pan, onSelect, onWheel, onPointerDown, onPointerMove, onPointerUp }: {
  items: MapItem[]; selectedId: string; stage: ZoomStage; view: RelationView; pan: { x: number; y: number }; onSelect: (item: MapItem) => void; onWheel: (event: WheelEvent<HTMLElement>) => void; onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void; onPointerMove: (event: ReactPointerEvent<HTMLElement>) => void; onPointerUp: () => void;
}) {
  const relationItems = relationSet(view);
  const visibleIds = new Set(visibleItems.map((item) => item.id));
  const positions = stagePositions[stage];
  const scale = .86 + stage * .045;
  const collapsedRelations = new Map<string, [string, string, string]>();
  relationItems.forEach(([from, to, label]) => {
    const collapsedFrom = nearestVisibleParent(from, visibleIds);
    const collapsedTo = nearestVisibleParent(to, visibleIds);
    if (!collapsedFrom || !collapsedTo || collapsedFrom === collapsedTo || !positions[collapsedFrom] || !positions[collapsedTo]) return;
    const key = `${collapsedFrom}-${collapsedTo}`;
    if (!collapsedRelations.has(key)) collapsedRelations.set(key, [collapsedFrom, collapsedTo, label]);
  });
  const connectedRelations = [...collapsedRelations.values()];
  return <section className="semantic-map" onWheel={onWheel} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} aria-label="Stable semantic map">
    <div className="semantic-map-world semantic-map-world-fixed" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}>
      <div className="semantic-boundary boundary-workspace"><span>Code Compass workspace</span></div>
      {stage >= 2 && groupFrames.map((group) => <div key={group.id} className="semantic-group-frame" style={{ left: `${group.x}%`, width: `${group.width}%` }}><span>{group.label}</span><small>{stage === 2 ? "Nested code clusters" : "Clusters and source evidence"}</small></div>)}
      <svg className="semantic-wires" viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id="pathway-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs>
        {connectedRelations.map(([from, to, label]) => {
          const start = positions[from];
          const end = positions[to];
          const vertical = Math.abs(end.y - start.y) >= Math.abs(end.x - start.x);
          const direction = vertical ? Math.sign(end.y - start.y || 1) : Math.sign(end.x - start.x || 1);
          const startPort = vertical ? { x: start.x, y: start.y + direction * 5 } : { x: start.x + direction * 7.5, y: start.y };
          const endPort = vertical ? { x: end.x, y: end.y - direction * 4.5 } : { x: end.x - direction * 7.5, y: end.y };
          const midY = (startPort.y + endPort.y) / 2;
          const curved = view === "explanation";
          const path = curved
            ? `M ${startPort.x * 10} ${startPort.y * 10} Q ${((startPort.x + endPort.x) / 2) * 10} ${(Math.max(startPort.y, endPort.y) + 9) * 10} ${endPort.x * 10} ${endPort.y * 10}`
            : `M ${startPort.x * 10} ${startPort.y * 10} L ${startPort.x * 10} ${midY * 10} L ${endPort.x * 10} ${midY * 10} L ${endPort.x * 10} ${endPort.y * 10}`;
          return <g key={`${from}-${to}-${label}`} className={classNames("semantic-wire", view)}><path d={path} markerEnd={view === "pathway" ? "url(#pathway-arrow)" : undefined} />{view !== "source" && <text x={((startPort.x + endPort.x) / 2) * 10} y={(curved ? Math.max(startPort.y, endPort.y) + 7 : midY - 2) * 10}>{label}</text>}</g>;
        })}
      </svg>
      {visibleItems.filter((item) => positions[item.id]).map((item) => {
        const point = positions[item.id];
        return <button key={item.id} type="button" className={classNames("semantic-card", item.kind, selectedId === item.id && "selected", view === "pathway" && item.kind === "boundary" && "boundary-active")} style={{ left: `${point.x}%`, top: `${point.y}%` }} onClick={() => onSelect(item)}>
          <span>{item.tag}</span><strong>{item.label}</strong>{stage >= 2 && <small>{item.kind === "source" ? item.path : item.what}</small>}
        </button>;
      })}
    </div>
    <p className="semantic-map-hint">Scroll to change semantic depth · drag empty space to pan · click a card to inspect it</p>
  </section>;
}

*/

function Inspector({ selected, view, sourceOpen, onOpenSource, onCloseSource, onClose, compact = false }: { selected: MapItem; view: RelationView; sourceOpen: boolean; onOpenSource: () => void; onCloseSource: () => void; onClose: () => void; compact?: boolean }) {
  return <aside className={classNames("zui-inspector", compact && "compact")} aria-label="Selected map item inspector">
    <button type="button" className="zui-inspector-close" onClick={onClose} aria-label="Close inspector">×</button>
    <span className="zui-overline">{view === "explanation" ? "AI explanation · grounded in cited source" : selected.tag}</span>
    <h2>{selected.label}</h2>
    <div><b>What</b><p>{selected.what}</p></div>
    <div><b>Why</b><p>{selected.why}</p></div>
    <div><b>Evidence tray</b><ul>{selected.evidence.map((entry) => <li key={entry}>{entry}</li>)}</ul></div>
    <div className="zui-boundary"><b>Boundary</b><p>{view === "pathway" ? "Observed next step or external API boundary." : "No evidenced boundary found outside the selected scope."}</p></div>
    {selected.path && <button type="button" className="zui-source-button" onClick={sourceOpen ? onCloseSource : onOpenSource}>{sourceOpen ? "Close source preview" : "Open source preview"}</button>}
    {sourceOpen && selected.path && <pre>{`// ${selected.path}\n// Prototype preview: source inspection opens from the selected card.\nexport function ${selected.label.replace(/[^A-Za-z]/g, "") || "selectedSource"}() {\n  return "evidence stays tied to a real path";\n}`}</pre>}
  </aside>;
}

function PrototypeSwitcher({ active, onPrevious, onNext }: { active: typeof variants[number]; onPrevious: () => void; onNext: () => void }) {
  return <nav className="zui-prototype-switcher" aria-label="Prototype variation switcher"><button type="button" onClick={onPrevious} aria-label="Previous prototype variation">←</button><output><b>{active.short} · {active.name}</b><span>{active.question}</span></output><button type="button" onClick={onNext} aria-label="Next prototype variation">→</button></nav>;
}

type PrototypeRootHost = Window & typeof globalThis & { __stableZuiPrototypeRoot?: ReturnType<typeof ReactDOM.createRoot> };
const prototypeRootHost = window as PrototypeRootHost;
(prototypeRootHost.__stableZuiPrototypeRoot ??= ReactDOM.createRoot(document.getElementById("root")!)).render(<PrototypeApp />);
