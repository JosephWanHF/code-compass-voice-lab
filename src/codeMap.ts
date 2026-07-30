export type CodeNodeKind = "module" | "component" | "function" | "runtime";
export type NodeActionKind = "open_linked_view" | "request_edit" | "swap_dependency" | "disable_node" | "enable_node" | "remove_node";

export interface NodeAction { kind: NodeActionKind; label: string }
export interface SwapOption { id: string; label: string }

export interface CodeNode {
  id: string;
  label: string;
  kind: CodeNodeKind;
  parentId?: string;
  source: string;
  lines: string;
  description: string;
  x: number;
  y: number;
  size?: number;
  disabled?: boolean;
  actions?: NodeAction[];
  swapOptions?: { alternatives: SwapOption[] };
}

export const CODE_NODES: CodeNode[] = [
  { id: "workspace", label: "Code Compass", kind: "module", source: "workspace", lines: "root", description: "The demo workspace. It groups the map, its inspector, and the live guide into one reading surface.", x: 530, y: 66 },
  { id: "map", label: "Map surface", kind: "module", parentId: "workspace", source: "src/codeMap.ts", lines: "1–78", description: "The structured model behind the visual map. Each node carries its parent, source location, role, and one useful explanation.", x: 195, y: 225 },
  { id: "ui", label: "Application shell", kind: "component", parentId: "workspace", source: "src/App.tsx", lines: "1–190", description: "Coordinates the zoomable map, the selected-node inspector, and the guide’s current context.", x: 525, y: 225 },
  { id: "live", label: "Live guide", kind: "module", parentId: "workspace", source: "src/LiveVoiceAgent.tsx", lines: "1–430", description: "Owns the Gemini Live connection, audio pipeline, transcription, camera feed, and session recovery.", x: 855, y: 225 },
  { id: "lod", label: "Zoom hierarchy", kind: "function", parentId: "map", source: "src/App.tsx", lines: "27–41", description: "Chooses whether the map shows architectural groups or individual code blocks as you zoom.", x: 95, y: 400 },
  { id: "select", label: "selectNode", kind: "function", parentId: "map", source: "src/App.tsx", lines: "43–47", description: "Makes a code block the current focus, which updates the inspector and the guide’s silent context.", x: 285, y: 400 },
  { id: "inspector", label: "Node inspector", kind: "component", parentId: "ui", source: "src/App.tsx", lines: "120–172", description: "Explains the selected block in plain language and shows its source address before any editing action is introduced.", x: 430, y: 400 },
  { id: "state", label: "describeState", kind: "function", parentId: "ui", source: "src/LiveVoiceAgent.tsx", lines: "112–118", description: "Creates one short silent update about the visible map, selected block, zoom level, and active video source.", x: 620, y: 400 },
  { id: "connect", label: "connectLiveSession", kind: "function", parentId: "live", source: "src/LiveVoiceAgent.tsx", lines: "260–350", description: "Requests a short-lived token, opens Gemini Live, restores a resumption handle, and receives voice plus transcriptions.", x: 790, y: 400 },
  { id: "capture", label: "capture microphone", kind: "runtime", parentId: "live", source: "src/LiveVoiceAgent.tsx", lines: "352–398", description: "Streams 16 kHz mono PCM in roughly 100 ms chunks through a silent connected AudioWorklet.", x: 980, y: 400 },
  { id: "playback", label: "schedule playback", kind: "runtime", parentId: "live", source: "src/LiveVoiceAgent.tsx", lines: "166–190", description: "Schedules 24 kHz Gemini audio chunks back to back on a dedicated playback context, so chunks do not overlap.", x: 855, y: 560 }
];

export const CODE_EDGES = CODE_NODES.filter((node) => node.parentId).map((node) => ({ from: node.parentId!, to: node.id }));

export function getNode(id: string) {
  return CODE_NODES.find((node) => node.id === id) ?? CODE_NODES[0];
}

/** Adds the contextual actions understood by Code Compass to static and imported code maps. */
export function addNodeActions(nodes: CodeNode[]): CodeNode[] {
  const root = nodes.find((node) => !node.parentId);
  const dependencyCandidates = nodes.filter((node) => node.parentId === root?.id);
  return nodes.map((node) => {
    const alternatives = dependencyCandidates.filter((candidate) => candidate.id !== node.id).map(({ id, label }) => ({ id, label }));
    const actions: NodeAction[] = [
      { kind: "open_linked_view", label: "Open the source" },
      { kind: "request_edit", label: "Edit this code" },
      ...(node.id !== root?.id && alternatives.length ? [{ kind: "swap_dependency" as const, label: "Change dependency…" }] : []),
      { kind: node.disabled ? "enable_node" : "disable_node", label: node.disabled ? "Resume on the map" : "Pause on the map" },
      ...(node.id !== root?.id ? [{ kind: "remove_node" as const, label: "Remove from this map" }] : [])
    ];
    return { ...node, actions, swapOptions: alternatives.length ? { alternatives } : undefined };
  });
}
