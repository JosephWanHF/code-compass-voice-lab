// PROTOTYPE — Three stable-ZUI variants of the current Code Compass workspace,
// switchable through zui-prototype.html?variant=ladder|dossier|constellation.
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import ReactDOM from "react-dom/client";
import "./stableZuiNavigationPrototype.css";

type Variant = "ladder" | "dossier" | "constellation";
type RelationView = "source" | "explanation" | "pathway";
type ZoomStage = 0 | 1 | 2 | 3;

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

const stages: Array<{ id: ZoomStage; label: string; hint: string }> = [
  { id: 0, label: "Repository", hint: "What this repository is for" },
  { id: 1, label: "Regions", hint: "Major responsibilities" },
  { id: 2, label: "Clusters", hint: "Nested local responsibilities" },
  { id: 3, label: "Source", hint: "Real files and evidence" }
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

const sourceRelations = [
  ["repo", "interface", "contains"], ["repo", "analysis", "contains"], ["repo", "guide", "contains"],
  ["interface", "canvas", "contains"], ["interface", "inspect", "contains"], ["analysis", "import", "contains"], ["analysis", "present", "contains"], ["guide", "voice", "contains"], ["guide", "action", "contains"],
  ["canvas", "flow", "contains"], ["inspect", "inspector", "contains"], ["import", "github", "contains"], ["present", "repo-map", "contains"], ["voice", "live-agent", "contains"], ["action", "actions", "contains"]
] as const;

const explanationRelations = [
  ["interface", "analysis", "AI explanation: presents repository evidence"],
  ["interface", "guide", "AI explanation: shares selection context"],
  ["analysis", "guide", "AI explanation: supplies map context"]
] as const;

const pathwayRelations = [
  ["interface", "voice", "selected block context"],
  ["voice", "live-agent", "microphone / typed input"],
  ["live-agent", "api", "external API boundary"]
] as const;

type MapPoint = { x: number; y: number };

const stagePositions: Record<ZoomStage, Record<string, MapPoint>> = {
  0: { repo: { x: 50, y: 46 } },
  1: {
    repo: { x: 50, y: 21 },
    interface: { x: 18, y: 62 },
    analysis: { x: 50, y: 62 },
    guide: { x: 82, y: 62 }
  },
  2: {
    repo: { x: 50, y: 9 },
    interface: { x: 18, y: 32 }, analysis: { x: 50, y: 32 }, guide: { x: 82, y: 32 },
    canvas: { x: 10, y: 67 }, inspect: { x: 26, y: 67 },
    import: { x: 42, y: 67 }, present: { x: 58, y: 67 },
    voice: { x: 74, y: 67 }, action: { x: 90, y: 67 }
  },
  3: {
    repo: { x: 50, y: 7 },
    interface: { x: 18, y: 24 }, analysis: { x: 50, y: 24 }, guide: { x: 82, y: 24 },
    canvas: { x: 10, y: 48 }, inspect: { x: 26, y: 48 },
    import: { x: 42, y: 48 }, present: { x: 58, y: 48 },
    voice: { x: 74, y: 48 }, action: { x: 90, y: 48 },
    flow: { x: 10, y: 76 }, inspector: { x: 26, y: 76 },
    github: { x: 42, y: 76 }, "repo-map": { x: 58, y: 76 },
    "live-agent": { x: 74, y: 76 }, actions: { x: 90, y: 76 }, api: { x: 82, y: 84 }
  }
};

const groupFrames = [
  { id: "interface", label: "Map interaction surface", x: 3, width: 30 },
  { id: "analysis", label: "Repository understanding", x: 35, width: 30 },
  { id: "guide", label: "Live guide", x: 67, width: 30 }
];

function variantFromUrl(): Variant {
  const candidate = new URLSearchParams(window.location.search).get("variant");
  return candidate === "dossier" || candidate === "constellation" ? candidate : "ladder";
}

function classNames(...values: Array<string | false | undefined>) { return values.filter(Boolean).join(" "); }

function stageFor(item: MapItem): ZoomStage {
  if (item.kind === "repository") return 0;
  if (item.kind === "region") return 1;
  if (item.kind === "cluster") return 2;
  return 3;
}

function relationSet(view: RelationView) {
  return view === "source" ? sourceRelations : view === "explanation" ? explanationRelations : pathwayRelations;
}

function nearestVisibleParent(id: string, visibleIds: Set<string>) {
  let candidate = items.find((item) => item.id === id);
  while (candidate && !visibleIds.has(candidate.id)) candidate = candidate.parent ? items.find((item) => item.id === candidate?.parent) : undefined;
  return candidate?.id;
}

function PrototypeApp() {
  const [variant, setVariant] = useState<Variant>(variantFromUrl);
  const [view, setView] = useState<RelationView>("explanation");
  const [stage, setStage] = useState<ZoomStage>(1);
  const [selectedId, setSelectedId] = useState("analysis");
  const [showUnresolved, setShowUnresolved] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const visibleItems = useMemo(() => items.filter((item) => stageFor(item) <= stage || item.id === selectedId || item.kind === "boundary" && view === "pathway"), [selectedId, stage, view]);
  const activeVariant = variants.find((entry) => entry.id === variant) ?? variants[0];

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const element = document.activeElement;
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element?.getAttribute("contenteditable") === "true") return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        cycleVariant(event.key === "ArrowRight" ? 1 : -1);
      }
      if (event.key === "Escape") setSourceOpen(false);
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

  function selectItem(item: MapItem) {
    setSelectedId(item.id);
    setStage(Math.max(stage, stageFor(item)) as ZoomStage);
    setSourceOpen(false);
    setInspectorOpen(true);
  }

  function onCanvasWheel(event: WheelEvent<HTMLElement>) {
    event.preventDefault();
    setStage((current) => Math.max(0, Math.min(3, current + (event.deltaY > 0 ? -1 : 1))) as ZoomStage);
  }

  function startPan(event: ReactPointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button, input, a")) return;
    dragStart.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePan(event: ReactPointerEvent<HTMLElement>) {
    const start = dragStart.current;
    if (!start) return;
    setPan({ x: start.panX + event.clientX - start.x, y: start.panY + event.clientY - start.y });
  }

  function finishPan() { dragStart.current = null; }

  const commonMap = <SemanticMap items={visibleItems} selectedId={selectedId} stage={stage} view={view} pan={pan} onSelect={selectItem} onWheel={onCanvasWheel} onPointerDown={startPan} onPointerMove={movePan} onPointerUp={finishPan} />;

  return <main className={`zui-prototype zui-${variant}`}>
    <header className="zui-topbar">
      <div><span className="zui-overline">Throwaway prototype · current Code Compass map</span><h1>Stable ZUI navigation</h1></div>
      <div className="zui-status"><span />Prototype only · no repository writes</div>
    </header>

    <section className="zui-controls" aria-label="Prototype controls">
      <div className="zui-reading-lens"><span>Relation lens</span>{(["source", "explanation", "pathway"] as RelationView[]).map((entry) => <button key={entry} type="button" className={view === entry ? "active" : ""} onClick={() => setView(entry)}>{entry === "source" ? "Source facts" : entry === "explanation" ? "System explanations" : "Data pathways"}</button>)}</div>
      <label className="zui-toggle"><input type="checkbox" checked={showUnresolved} onChange={(event) => setShowUnresolved(event.target.checked)} /> <span>Unresolved observations</span></label>
      <div className="zui-stage-buttons">{stages.map((entry) => <button key={entry.id} className={stage === entry.id ? "active" : ""} onClick={() => setStage(entry.id)}><b>{entry.label}</b><small>{entry.hint}</small></button>)}</div>
    </section>

    {variant === "ladder" && <section className="zui-layout ladder-layout"><div className="zui-map-panel">{commonMap}</div>{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} />}</section>}
    {variant === "dossier" && <section className="zui-layout dossier-layout"><aside className="zui-region-rail"><span className="zui-overline">Semantic hierarchy</span>{items.filter((item) => item.kind === "region").map((item) => <button key={item.id} className={selectedId === item.id ? "selected" : ""} onClick={() => selectItem(item)}><b>{item.label}</b><small>{item.tag}</small></button>)}</aside><div className="zui-map-panel">{commonMap}</div>{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} compact />}</section>}
    {variant === "constellation" && <section className="zui-layout constellation-layout">{inspectorOpen && <Inspector selected={selected} view={view} sourceOpen={sourceOpen} onOpenSource={() => setSourceOpen(true)} onCloseSource={() => setSourceOpen(false)} onClose={() => setInspectorOpen(false)} compact />}<div className="zui-map-panel">{commonMap}</div><aside className="zui-orientation"><span className="zui-overline">Orientation</span><strong>{stages[stage].label}</strong><p>Drag empty space to pan. Scroll to reveal or condense the same map.</p><button type="button" onClick={() => { setPan({ x: 0, y: 0 }); setStage(1); }}>Reset view</button></aside></section>}

    {showUnresolved && <aside className="zui-unresolved-note"><span>Dotted unresolved note</span><strong>{view === "pathway" ? "Session resumption target" : "Dynamic import / callback target"}</strong><p>The source observes this construct, but the prototype does not invent an internal target.</p></aside>}
    <output className="zui-state" aria-live="polite">State · {activeVariant.name} · {stages[stage].label} · {view} · selected: {selected.label}</output>
    <PrototypeSwitcher active={activeVariant} onPrevious={() => cycleVariant(-1)} onNext={() => cycleVariant(1)} />
  </main>;
}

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
