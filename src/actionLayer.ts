import type { CodeNode, NodeActionKind } from "./codeMap";

export type CodeCompassAction = NodeActionKind | "focus_node" | "focus_code_block" | "inspect_selected_code" | "patch_selected_code";
export type ActionResult = Record<string, unknown>;

export interface ActionCommand {
  action: CodeCompassAction;
  nodeId?: string;
  params?: Record<string, unknown>;
}

export interface ActionEnvironment {
  nodes: CodeNode[];
  focusNode: (nodeId: string) => ActionResult;
  openSource: (node: CodeNode) => ActionResult;
  patchSource: (node: CodeNode, find: string, replace: string) => ActionResult;
  saveEditRequest: (node: CodeNode, request: string) => ActionResult;
  swapDependency: (node: CodeNode, newProviderId: string) => ActionResult;
  setNodeEnabled: (node: CodeNode, enabled: boolean) => ActionResult;
  removeNode: (node: CodeNode) => ActionResult;
}

function nodeFor(command: ActionCommand, environment: ActionEnvironment) {
  return command.nodeId ? environment.nodes.find((node) => node.id === command.nodeId) : undefined;
}

/** The one mutation gateway used by the node menu, voice callbacks, and future chat controls. */
export function runAction(command: ActionCommand, environment: ActionEnvironment): ActionResult {
  if (command.action === "focus_node") {
    const node = nodeFor(command, environment);
    return node ? environment.focusNode(node.id) : { error: "The suggested code block is no longer on this map." };
  }
  if (command.action === "focus_code_block") {
    const query = String(command.params?.query ?? "").trim().toLowerCase();
    const matches = environment.nodes.filter((node) => `${node.label} ${node.source}`.toLowerCase().includes(query));
    if (!matches.length) return { matching: 0, error: `No code block matches ${String(command.params?.query ?? "")}.` };
    return { matching: matches.length, ...environment.focusNode(matches[0].id) };
  }

  const node = nodeFor(command, environment);
  if (!node) return { error: "The target code block is no longer on this map." };

  switch (command.action) {
    case "open_linked_view":
    case "inspect_selected_code":
      return environment.openSource(node);
    case "patch_selected_code": {
      const find = String(command.params?.find ?? "");
      const replace = command.params?.replace;
      if (!find || replace === undefined) return { changed: false, error: "A patch needs both find and replace text." };
      return environment.patchSource(node, find, String(replace));
    }
    case "request_edit":
      return environment.saveEditRequest(node, String(command.params?.request ?? ""));
    case "swap_dependency": {
      const newProvider = String(command.params?.new_provider ?? "");
      if (!newProvider) return { changed: false, error: "Choose a replacement dependency." };
      return environment.swapDependency(node, newProvider);
    }
    case "disable_node":
      return environment.setNodeEnabled(node, false);
    case "enable_node":
      return environment.setNodeEnabled(node, true);
    case "remove_node":
      return environment.removeNode(node);
    default:
      return { error: `Unsupported action: ${command.action}` };
  }
}
