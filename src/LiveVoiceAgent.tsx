import { GoogleGenAI, Modality, type Session } from "@google/genai";
import html2canvas from "html2canvas-pro";
import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import type { CodeNode } from "./codeMap";

export const SYSTEM_PROMPT = `You are Compass, the codebase cartographer inside Code Compass. This canvas is a living map of a codebase: trace calls, name the boundary where data or control moves, and help people see the important seams instead of drowning them in every line. You have a point of view: follow the path that explains the system, then make one practical next step. Keep replies to one or two short sentences, because long answers are painful to listen to.

Messages beginning with [app state] are silent context and must never be read out. Only call look_at_screen for questions about how something LOOKS. Your tools are exactly the ones provided in this session, you cannot inspect or connect to any external tool server, and you must never claim to have checked your own tools. You can see whenever a video source is active, and only then. You can act on this app through your tools, and you can generate images, sound effects and music. You do not choose which video source is on. If asked to look and no source is active, say the camera is off and ask them to turn it on.

Use focus_code_block to move to a named map block. Use inspect_or_patch_selected_code to inspect or change only the selected source draft shown in Code Compass; it never writes to GitHub or disk, so state that boundary clearly. Use the generation tools when a visual, sound effect, or music actually helps the person understand the map.`;

const VOICE_TOKEN_URL = "https://workshop-mcp-production.up.railway.app/api/voice-token";
const WORKSHOP_API_URL = "https://workshop-mcp-production.up.railway.app";
const CAPTURE_SAMPLE_RATE = 16_000;
const PLAYBACK_SAMPLE_RATE = 24_000;
const CAMERA_FRAME_INTERVAL_MS = 5_000;

type TranscriptRole = "You" | "Compass";
interface Transcript { id: number; role: TranscriptRole; text: string }
interface VoiceTokenResponse { token: string; apiVersion: string }
type ActionResult = Record<string, unknown>;
interface ActionDefinition {
  description: string;
  parameters: Record<string, unknown>;
  run: (parameters: Record<string, unknown>) => Promise<ActionResult>;
}
interface LiveVoiceAgentProps {
  screenContainerRef: RefObject<HTMLElement>;
  workspaceState: string;
  selectedNode: CodeNode;
  zoomLevel: number;
  onFocusCodeBlock: (query: string) => ActionResult;
  onInspectOrPatchCode: (mode: string, find?: string, replace?: string) => ActionResult;
  onGeneratedImage: (url: string, prompt: string) => void;
}

function getWorkshopApiKey(): string {
  const apiKey = import.meta.env.VITE_WORKSHOP_API_KEY;
  if (!apiKey || apiKey === "replace-with-your-workshop-api-key") throw new Error("Set VITE_WORKSHOP_API_KEY in a local .env file before starting a live session.");
  return apiKey;
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = "";
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToPcm16(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const pcm = new Float32Array(Math.floor(bytes.byteLength / 2));
  const view = new DataView(bytes.buffer);
  for (let index = 0; index < pcm.length; index += 1) pcm[index] = view.getInt16(index * 2, true) / 0x8000;
  return pcm;
}

async function requestVoiceToken() {
  const response = await fetch(VOICE_TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/json", "x-api-key": getWorkshopApiKey() }, body: "{}" });
  if (!response.ok) throw new Error(`Could not get a voice token (${response.status}).`);
  const payload = await response.json() as VoiceTokenResponse;
  if (!payload.token) throw new Error("The workshop server returned no voice token.");
  if (payload.apiVersion !== "v1alpha") throw new Error(`The workshop server returned unsupported API version ${payload.apiVersion}.`);
  return payload.token;
}

export function LiveVoiceAgent({ screenContainerRef, workspaceState, selectedNode, zoomLevel, onFocusCodeBlock, onInspectOrPatchCode, onGeneratedImage }: LiveVoiceAgentProps) {
  const [systemPrompt, setSystemPrompt] = useState(SYSTEM_PROMPT);
  const [connectionStatus, setConnectionStatus] = useState("Offline");
  const [transcripts, setTranscripts] = useState<Transcript[]>([]);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isGuideEditorOpen, setIsGuideEditorOpen] = useState(false);
  const [typedMessage, setTypedMessage] = useState("");
  const [panelPosition, setPanelPosition] = useState<{ x: number; y: number } | null>(null);

  const sessionRef = useRef<Session | null>(null);
  const captureContextRef = useRef<AudioContext | null>(null);
  const playbackContextRef = useRef<AudioContext | null>(null);
  const microphoneStreamRef = useRef<MediaStream | null>(null);
  const captureNodeRef = useRef<AudioWorkletNode | null>(null);
  const silentGainRef = useRef<GainNode | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const frameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoTimerRef = useRef<number | null>(null);
  const playbackSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const nextPlaybackTimeRef = useRef(0);
  const resumptionHandleRef = useRef<string | undefined>();
  const reconnectTimerRef = useRef<number | null>(null);
  const shouldReconnectRef = useRef(false);
  const isConnectingRef = useRef(false);
  const connectionIdRef = useRef(0);
  const systemPromptRef = useRef(systemPrompt);
  const transcriptIdRef = useRef(0);
  const selectedNodeRef = useRef(selectedNode);
  const zoomRef = useRef(zoomLevel);
  const workspaceStateRef = useRef(workspaceState);
  const focusCodeBlockRef = useRef(onFocusCodeBlock);
  const inspectOrPatchCodeRef = useRef(onInspectOrPatchCode);
  const generatedImageRef = useRef(onGeneratedImage);
  const cameraEnabledRef = useRef(cameraEnabled);
  const statePushTimerRef = useRef<number | null>(null);
  const userTurnStatePushedRef = useRef(false);
  const modelReplyInProgressRef = useRef(false);
  const statePushPendingRef = useRef(false);
  const panelDragRef = useRef<{ offsetX: number; offsetY: number } | null>(null);
  const generatedAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { systemPromptRef.current = systemPrompt; }, [systemPrompt]);
  useEffect(() => { selectedNodeRef.current = selectedNode; zoomRef.current = zoomLevel; if (sessionRef.current) scheduleSilentStatePush(); }, [selectedNode, zoomLevel]);
  useEffect(() => { workspaceStateRef.current = workspaceState; if (sessionRef.current) scheduleSilentStatePush(); }, [workspaceState]);
  useEffect(() => { focusCodeBlockRef.current = onFocusCodeBlock; inspectOrPatchCodeRef.current = onInspectOrPatchCode; generatedImageRef.current = onGeneratedImage; }, [onFocusCodeBlock, onInspectOrPatchCode, onGeneratedImage]);
  useEffect(() => { cameraEnabledRef.current = cameraEnabled; if (sessionRef.current) scheduleSilentStatePush(); }, [cameraEnabled]);

  function activeVideoSource() { return cameraStreamRef.current?.getVideoTracks().some((track) => track.readyState === "live") ? "camera" : "none"; }
  function describeState() {
    const node = selectedNodeRef.current;
    const level = zoomRef.current >= 0.88 ? "block" : "architecture";
    return `Code Compass shows the ${level} view; selected ${node.kind} ${node.label} in ${node.source} (${node.lines}); ${workspaceStateRef.current}; active video source: ${activeVideoSource()}.`;
  }
  function pushSilentState() {
    sessionRef.current?.sendClientContent({ turns: [{ role: "user", parts: [{ text: `[app state] ${describeState()}` }] }], turnComplete: false });
  }
  function scheduleSilentStatePush() {
    if (statePushTimerRef.current !== null) window.clearTimeout(statePushTimerRef.current);
    statePushTimerRef.current = window.setTimeout(() => {
      statePushTimerRef.current = null;
      if (modelReplyInProgressRef.current) { statePushPendingRef.current = true; return; }
      pushSilentState();
    }, 600);
  }
  async function requestWorkshopAsset(path: "/api/image" | "/api/sfx" | "/api/music", body: Record<string, unknown>): Promise<{ url: string }> {
    const response = await fetch(`${WORKSHOP_API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": getWorkshopApiKey() },
      body: JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`The workshop generator returned ${response.status}.`);
    const payload = await response.json() as { url?: string };
    if (!payload.url) throw new Error("The workshop generator returned no URL.");
    return { url: payload.url };
  }
  function playGeneratedAudio(url: string) {
    generatedAudioRef.current?.pause();
    const audio = new Audio(url);
    generatedAudioRef.current = audio;
    void audio.play().catch(() => { /* The browser can require a later user gesture for generated audio. */ });
  }
  async function lookAtScreen(): Promise<ActionResult> {
    if (activeVideoSource() === "camera") return { looked: false, reason: "The camera is the active video source, so I will not switch it to inspect the screen." };
    const screen = screenContainerRef.current;
    const session = sessionRef.current;
    if (!screen || !session) return { looked: false, reason: "The Code Compass canvas or live session is not ready." };
    const width = screen.getBoundingClientRect().width;
    const canvas = await html2canvas(screen, { backgroundColor: "#4951e8", scale: Math.min(1, 640 / Math.max(width, 1)), useCORS: true });
    const data = canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
    if (!data) return { looked: false, reason: "Code Compass could not make a screen image." };
    session.sendRealtimeInput({ video: { data, mimeType: "image/jpeg" } });
    await new Promise<void>((resolve) => window.setTimeout(resolve, 800));
    return { looked: true };
  }
  const ACTIONS: Record<string, ActionDefinition> = {
    focus_code_block: {
      description: "Focus a named code block on the Code Compass map.",
      parameters: { type: "object", properties: { query: { type: "string", description: "Function, component, module, or source name to focus." } }, required: ["query"] },
      run: async ({ query }) => focusCodeBlockRef.current(String(query ?? ""))
    },
    inspect_or_patch_selected_code: {
      description: "Inspect the selected source, or apply an exact text replacement to the local Code Compass draft only. It never changes GitHub or disk.",
      parameters: { type: "object", properties: { mode: { type: "string", enum: ["inspect", "replace"] }, find: { type: "string", description: "Exact text to replace when mode is replace." }, replace: { type: "string", description: "Replacement text when mode is replace." } }, required: ["mode"] },
      run: async ({ mode, find, replace }) => inspectOrPatchCodeRef.current(String(mode ?? "inspect"), typeof find === "string" ? find : undefined, typeof replace === "string" ? replace : undefined)
    },
    look_at_screen: {
      description: "Capture the visible Code Compass canvas for a question about its appearance. Refuses if the camera is the active video source.",
      parameters: { type: "object", properties: {} },
      run: async () => lookAtScreen()
    },
    generate_image: {
      description: "Generate an image to support an explanation and show it in Code Compass.",
      parameters: { type: "object", properties: { prompt: { type: "string", description: "What image to generate." } }, required: ["prompt"] },
      run: async ({ prompt }) => { const text = String(prompt ?? "").trim(); if (!text) return { error: "An image prompt is required." }; const asset = await requestWorkshopAsset("/api/image", { prompt: text }); generatedImageRef.current(asset.url, text); return asset; }
    },
    generate_sound_effect: {
      description: "Generate and play a short sound effect. Duration is limited to one to five seconds.",
      parameters: { type: "object", properties: { prompt: { type: "string" }, duration_seconds: { type: "number" } }, required: ["prompt", "duration_seconds"] },
      run: async ({ prompt, duration_seconds }) => { const text = String(prompt ?? "").trim(); if (!text) return { error: "A sound-effect prompt is required." }; const duration = Math.min(5, Math.max(1, Number(duration_seconds) || 1)); const asset = await requestWorkshopAsset("/api/sfx", { prompt: text, duration_seconds: duration }); playGeneratedAudio(asset.url); return { ...asset, duration_seconds: duration }; }
    },
    generate_music: {
      description: "Generate and play a music clip. Duration is limited to five to twenty seconds.",
      parameters: { type: "object", properties: { prompt: { type: "string" }, duration_seconds: { type: "number" } }, required: ["prompt", "duration_seconds"] },
      run: async ({ prompt, duration_seconds }) => { const text = String(prompt ?? "").trim(); if (!text) return { error: "A music prompt is required." }; const duration = Math.min(20, Math.max(5, Number(duration_seconds) || 5)); const asset = await requestWorkshopAsset("/api/music", { prompt: text, duration_seconds: duration }); playGeneratedAudio(asset.url); return { ...asset, duration_seconds: duration }; }
    }
  };
  async function handleToolCalls(functionCalls: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>) {
    const session = sessionRef.current;
    if (!session) return;
    const functionResponses = await Promise.all(functionCalls.map(async (functionCall) => {
      const name = functionCall.name ?? "";
      const action = ACTIONS[name];
      let response: ActionResult;
      try { response = action ? await action.run(functionCall.args ?? {}) : { error: `Unknown action: ${name}` }; }
      catch (error) { response = { error: error instanceof Error ? error.message : "The action could not be completed." }; }
      return { id: functionCall.id ?? "", name, response };
    }));
    session.sendToolResponse({ functionResponses });
  }
  function appendTranscript(role: TranscriptRole, text?: string) {
    const nextText = text?.trim(); if (!nextText) return;
    setTranscripts((current) => {
      const previous = current[current.length - 1];
      if (!previous || previous.role !== role) { transcriptIdRef.current += 1; return [...current, { id: transcriptIdRef.current, role, text: nextText }]; }
      const text = nextText.startsWith(previous.text) ? nextText : previous.text.endsWith(nextText) ? previous.text : `${previous.text}${previous.text.endsWith(" ") ? "" : " "}${nextText}`;
      return [...current.slice(0, -1), { ...previous, text }];
    });
  }
  function clearQueuedPlayback() {
    for (const source of playbackSourcesRef.current) { try { source.stop(); } catch { /* already ended */ } source.disconnect(); }
    playbackSourcesRef.current = [];
    nextPlaybackTimeRef.current = playbackContextRef.current?.currentTime ?? 0;
  }
  function playAudioChunk(data: string) {
    const context = playbackContextRef.current; if (!context || context.state === "closed") return;
    const pcm = base64ToPcm16(data); if (!pcm.length) return;
    const buffer = context.createBuffer(1, pcm.length, PLAYBACK_SAMPLE_RATE); buffer.getChannelData(0).set(pcm);
    const source = context.createBufferSource(); source.buffer = buffer; source.connect(context.destination);
    const startAt = Math.max(context.currentTime, nextPlaybackTimeRef.current); source.start(startAt);
    nextPlaybackTimeRef.current = startAt + buffer.duration; playbackSourcesRef.current.push(source);
    source.addEventListener("ended", () => { playbackSourcesRef.current = playbackSourcesRef.current.filter((item) => item !== source); source.disconnect(); });
  }
  function stopCameraFrames() { if (videoTimerRef.current !== null) { window.clearInterval(videoTimerRef.current); videoTimerRef.current = null; } }
  function sendCameraFrame() {
    const video = videoRef.current; const session = sessionRef.current;
    if (!video || !session || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    const canvas = frameCanvasRef.current ?? document.createElement("canvas"); frameCanvasRef.current = canvas;
    const width = Math.min(video.videoWidth || 640, 640); canvas.width = width; canvas.height = Math.round(((video.videoHeight || 480) / (video.videoWidth || 640)) * width);
    const context = canvas.getContext("2d"); if (!context) return; context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.8).split(",")[1]; if (data) session.sendRealtimeInput({ video: { data, mimeType: "image/jpeg" } });
  }
  function startCameraFrames() { if (!cameraStreamRef.current || videoTimerRef.current !== null) return; sendCameraFrame(); videoTimerRef.current = window.setInterval(sendCameraFrame, CAMERA_FRAME_INTERVAL_MS); }
  function stopCamera() { stopCameraFrames(); cameraStreamRef.current?.getTracks().forEach((track) => track.stop()); cameraStreamRef.current = null; if (videoRef.current) videoRef.current.srcObject = null; setCameraEnabled(false); }
  function stopMicrophoneCapture() { captureNodeRef.current?.disconnect(); silentGainRef.current?.disconnect(); captureNodeRef.current = null; silentGainRef.current = null; microphoneStreamRef.current?.getTracks().forEach((track) => track.stop()); microphoneStreamRef.current = null; const context = captureContextRef.current; captureContextRef.current = null; if (context && context.state !== "closed") void context.close(); }
  function closePlaybackContext() { clearQueuedPlayback(); const context = playbackContextRef.current; playbackContextRef.current = null; if (context && context.state !== "closed") void context.close(); }
  function scheduleReconnect() { if (!shouldReconnectRef.current || reconnectTimerRef.current !== null) return; setConnectionStatus("Reconnecting…"); reconnectTimerRef.current = window.setTimeout(() => { reconnectTimerRef.current = null; void connectLiveSession(); }, 750); }

  async function connectLiveSession(): Promise<boolean> {
    if (!shouldReconnectRef.current || isConnectingRef.current) return false;
    isConnectingRef.current = true; setConnectionStatus("Connecting…"); const connectionId = ++connectionIdRef.current;
    try {
      const token = await requestVoiceToken();
      const ai = new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1alpha" } });
      const handle = resumptionHandleRef.current;
      const session = await ai.live.connect({ model: "gemini-3.1-flash-live-preview", config: { responseModalities: [Modality.AUDIO], outputAudioTranscription: {}, inputAudioTranscription: {}, sessionResumption: handle ? { handle } : {}, systemInstruction: { parts: [{ text: systemPromptRef.current }] }, tools: [{ functionDeclarations: Object.entries(ACTIONS).map(([name, action]) => ({ name, description: action.description, parametersJsonSchema: action.parameters })) }] }, callbacks: {
        onmessage: (message) => {
          if (connectionId !== connectionIdRef.current) return;
          const update = message.sessionResumptionUpdate; if (update) resumptionHandleRef.current = update.newHandle || undefined;
          if (message.toolCall?.functionCalls?.length) void handleToolCalls(message.toolCall.functionCalls);
          const content = message.serverContent; if (!content) return;
          if (content.interrupted) { clearQueuedPlayback(); modelReplyInProgressRef.current = false; userTurnStatePushedRef.current = false; }
          if (content.modelTurn || content.outputTranscription) modelReplyInProgressRef.current = true;
          if (content.turnComplete) { modelReplyInProgressRef.current = false; userTurnStatePushedRef.current = false; if (statePushPendingRef.current) { statePushPendingRef.current = false; pushSilentState(); } }
          appendTranscript("You", content.inputTranscription?.text); appendTranscript("Compass", content.outputTranscription?.text);
          for (const part of content.modelTurn?.parts ?? []) if (part.inlineData?.data) playAudioChunk(part.inlineData.data);
        },
        onerror: () => { if (connectionId === connectionIdRef.current) setConnectionStatus("Connection hiccup…"); },
        onclose: () => { if (connectionId !== connectionIdRef.current) return; sessionRef.current = null; isConnectingRef.current = false; scheduleReconnect(); }
      }});
      if (!shouldReconnectRef.current || connectionId !== connectionIdRef.current) { session.close(); return false; }
      sessionRef.current = session; isConnectingRef.current = false; setConnectionStatus("Live"); pushSilentState(); startCameraFrames(); return true;
    } catch (error) {
      isConnectingRef.current = false;
      if (connectionId === connectionIdRef.current) {
        shouldReconnectRef.current = false;
        if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
        stopMicrophoneCapture();
        closePlaybackContext();
        setConnectionStatus(error instanceof Error ? error.message : "Could not connect to the live agent.");
      }
      return false;
    }
  }
  async function startMicrophoneCapture(stream: MediaStream, context: AudioContext, resumeCapture: Promise<void>) {
    await context.audioWorklet.addModule("/pcm-capture-processor.js"); if (context.sampleRate !== CAPTURE_SAMPLE_RATE) throw new Error("This browser cannot open a 16 kHz microphone audio context.");
    const source = context.createMediaStreamSource(stream); const captureNode = new AudioWorkletNode(context, "pcm-capture-processor", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); const silentGain = context.createGain(); silentGain.gain.value = 0;
    captureNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => { const session = sessionRef.current; if (!session) return; if (!userTurnStatePushedRef.current) { pushSilentState(); userTurnStatePushedRef.current = true; } session.sendRealtimeInput({ audio: { data: arrayBufferToBase64(event.data), mimeType: "audio/pcm;rate=16000" } }); };
    source.connect(captureNode); captureNode.connect(silentGain); silentGain.connect(context.destination); captureNodeRef.current = captureNode; silentGainRef.current = silentGain; await resumeCapture;
  }
  async function startVoice() {
    if (isStarting || shouldReconnectRef.current) return; setIsStarting(true); setConnectionStatus("Preparing microphone…");
    try {
      const captureContext = new AudioContext({ sampleRate: CAPTURE_SAMPLE_RATE }); const playbackContext = new AudioContext({ sampleRate: PLAYBACK_SAMPLE_RATE }); captureContextRef.current = captureContext; playbackContextRef.current = playbackContext;
      if (captureContext.sampleRate !== CAPTURE_SAMPLE_RATE || playbackContext.sampleRate !== PLAYBACK_SAMPLE_RATE) throw new Error("This browser cannot open the required 16 kHz and 24 kHz audio contexts.");
      const resumeCapture = captureContext.resume(); const resumePlayback = playbackContext.resume();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, sampleRate: CAPTURE_SAMPLE_RATE, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); microphoneStreamRef.current = stream;
      await resumePlayback; await startMicrophoneCapture(stream, captureContext, resumeCapture); shouldReconnectRef.current = true; await connectLiveSession();
    } catch (error) { shouldReconnectRef.current = false; stopMicrophoneCapture(); closePlaybackContext(); setConnectionStatus(error instanceof Error ? error.message : "Microphone setup failed."); } finally { setIsStarting(false); }
  }
  function stopVoice() { shouldReconnectRef.current = false; connectionIdRef.current += 1; isConnectingRef.current = false; if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current); reconnectTimerRef.current = null; sessionRef.current?.close(); sessionRef.current = null; stopMicrophoneCapture(); closePlaybackContext(); setConnectionStatus("Offline"); }
  async function toggleCamera() { if (cameraStreamRef.current) { stopCamera(); return; } try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false }); cameraStreamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play(); } setCameraEnabled(true); startCameraFrames(); } catch (error) { setConnectionStatus(error instanceof Error ? error.message : "Camera setup failed."); } }
  function restartVoice() { if (!shouldReconnectRef.current) return; connectionIdRef.current += 1; sessionRef.current?.close(); sessionRef.current = null; isConnectingRef.current = false; void connectLiveSession(); }
  function sendTypedMessage(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const text = typedMessage.trim(); const session = sessionRef.current; if (!text || !session) return; pushSilentState(); userTurnStatePushedRef.current = true; appendTranscript("You", text); session.sendClientContent({ turns: [{ role: "user", parts: [{ text }] }], turnComplete: true }); setTypedMessage(""); }
  function startPanelDrag(event: ReactPointerEvent<HTMLDivElement>) { const panel = event.currentTarget.parentElement; if (!panel) return; const bounds = panel.getBoundingClientRect(); panelDragRef.current = { offsetX: event.clientX - bounds.left, offsetY: event.clientY - bounds.top }; event.currentTarget.setPointerCapture(event.pointerId); }
  function movePanel(event: ReactPointerEvent<HTMLDivElement>) { const drag = panelDragRef.current; if (!drag) return; setPanelPosition({ x: Math.max(8, Math.min(window.innerWidth - 220, event.clientX - drag.offsetX)), y: Math.max(8, Math.min(window.innerHeight - 72, event.clientY - drag.offsetY)) }); }
  function stopPanelDrag() { panelDragRef.current = null; }
  useEffect(() => () => { shouldReconnectRef.current = false; if (reconnectTimerRef.current !== null) window.clearTimeout(reconnectTimerRef.current); if (statePushTimerRef.current !== null) window.clearTimeout(statePushTimerRef.current); sessionRef.current?.close(); stopMicrophoneCapture(); closePlaybackContext(); generatedAudioRef.current?.pause(); stopCamera(); }, []);

  const isLive = shouldReconnectRef.current;
  return <aside className="voice-agent" aria-label="Live code guide" style={panelPosition ? { left: panelPosition.x, top: panelPosition.y, right: "auto" } : undefined}><div className="voice-drag-handle" onPointerDown={startPanelDrag} onPointerMove={movePanel} onPointerUp={stopPanelDrag} aria-label="Drag conversation panel" /><div className="voice-heading"><div className="voice-mark" aria-hidden="true"><span /><span /><span /></div><span className={`connection-status ${isLive ? "is-live" : ""}`}>{connectionStatus}</span></div>
    <button className="guide-editor-toggle" type="button" onClick={() => setIsGuideEditorOpen((open) => !open)} aria-expanded={isGuideEditorOpen}>{isGuideEditorOpen ? "Hide Compass settings" : "Customize Compass"}</button>
    {isGuideEditorOpen && <div className="guide-editor-content"><label className="field-label" htmlFor="system-prompt">Compass personality</label><textarea id="system-prompt" className="prompt-input" value={systemPrompt} onChange={(event) => setSystemPrompt(event.target.value)} /><p className="field-note">Changes take effect when you start or restart the live session.</p></div>}
    <div className="voice-actions">{isLive ? <><button className="button secondary" type="button" onClick={restartVoice}>Restart with this personality</button><button className="button danger" type="button" onClick={stopVoice}>End voice session</button></> : <button className="button primary" type="button" onClick={() => void startVoice()} disabled={isStarting}>{isStarting ? "Starting…" : "Start voice conversation"}</button>}<button className="button secondary" type="button" onClick={() => void toggleCamera()}>{cameraEnabled ? "Turn camera off" : "Turn camera on"}</button></div>
    <video ref={videoRef} className={`camera-preview ${cameraEnabled ? "visible" : ""}`} muted playsInline />
    <div className="selected-context"><span>Context sent silently</span><strong>{selectedNode.label}</strong><small>{selectedNode.source}</small></div>
    <div className="transcript" aria-live="polite">{transcripts.length ? transcripts.map((line) => <article className={`transcript-line ${line.role === "You" ? "user" : "agent"}`} key={line.id}><span>{line.role}</span><p>{line.text}</p></article>) : <p className="empty-transcript">No conversation yet.</p>}</div>
    <form className="text-composer" onSubmit={sendTypedMessage}><label className="field-label" htmlFor="typed-message">Ask about the focused block</label><div className="text-composer-row"><input id="typed-message" value={typedMessage} onChange={(event) => setTypedMessage(event.target.value)} placeholder="What calls this? Where does its data go?" disabled={!isLive} /><button className="button primary" type="submit" disabled={!isLive || !typedMessage.trim()}>Send</button></div></form>
  </aside>;
}
