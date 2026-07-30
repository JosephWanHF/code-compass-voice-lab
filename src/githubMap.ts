import { parse } from "@babel/parser";
import type { CodeNode } from "./codeMap";

const CODE_EXTENSIONS = /\.(tsx?|jsx?|mjs|cjs|py)$/i;

export interface LoadedRepository { label: string; nodes: CodeNode[]; sources: Record<string, string>; message: string }

export function parseGitHubUrl(value: string) {
  const url = new URL(value.trim().replace(/\.git$/, ""));
  if (url.hostname !== "github.com") throw new Error("Use a public github.com repository URL.");
  const [owner, repo] = url.pathname.split("/").filter(Boolean);
  if (!owner || !repo) throw new Error("The GitHub URL needs an owner and repository name.");
  return { owner, repo };
}

export async function loadGitHubMap(url: string, onProgress: (message: string) => void): Promise<LoadedRepository> {
  const { owner, repo } = parseGitHubUrl(url);
  onProgress("Reading repository tree…");
  const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
  if (!repoResponse.ok) throw new Error(repoResponse.status === 404 ? "Repository not found. It must be public." : `GitHub returned ${repoResponse.status}.`);
  const repository = await repoResponse.json() as { default_branch: string; full_name: string };
  const treeResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(repository.default_branch)}?recursive=1`);
  if (!treeResponse.ok) throw new Error(`Could not read the repository tree (${treeResponse.status}).`);
  const tree = await treeResponse.json() as { truncated?: boolean; tree: Array<{ path: string; type: string; size?: number }> };
  if (tree.truncated) throw new Error("This repository is too large for GitHub’s recursive tree endpoint.");
  const files = tree.tree.filter((item) => item.type === "blob" && CODE_EXTENSIONS.test(item.path) && (item.size ?? 0) < 300_000);
  onProgress(`Parsing ${files.length} source file${files.length === 1 ? "" : "s"}…`);
  const modules = await mapWithConcurrency(files, 8, async (file, index) => {
    onProgress(`Parsing ${index + 1}/${files.length}: ${file.path}`);
    const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${repository.default_branch}/${file.path.split("/").map(encodeURIComponent).join("/")}`;
    const response = await fetch(rawUrl);
    if (!response.ok) return { path: file.path, source: "", nodes: [] };
    const source = await response.text();
    return { path: file.path, source, nodes: extractFileNodes(file.path, source) };
  });
  const nodes = layoutNodes(repository.full_name, modules.flatMap((module) => module.nodes));
  const sources = Object.fromEntries(modules.filter((module) => module.source).map((module) => [module.path, module.source]));
  return { label: repository.full_name, nodes, sources, message: `Mapped ${nodes.length - 1} code blocks from ${files.length} supported source files.` };
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, mapper: (item: T, index: number) => Promise<R>) {
  const results: R[] = new Array(items.length); let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => { while (cursor < items.length) { const index = cursor++; results[index] = await mapper(items[index], index); } }));
  return results;
}

function extractFileNodes(path: string, source: string): Omit<CodeNode, "x" | "y">[] {
  const fileId = `file:${path}`;
  const nodes: Omit<CodeNode, "x" | "y">[] = [{ id: fileId, label: path.split("/").pop() ?? path, kind: "module", parentId: "repository", source: path, lines: "1", description: `Module ${path}.` }];
  if (/\.py$/i.test(path)) {
    const matches = [...source.matchAll(/^\s*(?:async\s+def|def|class)\s+([A-Za-z_]\w*)/gm)];
    for (const match of matches) { const matchIndex = match.index ?? 0; nodes.push({ id: `${path}:${matchIndex}`, label: match[1], kind: match[0].includes("class") ? "component" : "function", parentId: fileId, source: path, lines: String(source.slice(0, matchIndex).split("\n").length), description: `${match[0].trim()} declared in ${path}.` }); }
    return nodes;
  }
  try {
    const ast = parse(source, { sourceType: "unambiguous", plugins: ["typescript", "jsx", "classProperties", "decorators-legacy"] });
    const seen = new Set<string>();
    const visit = (value: unknown, parentId: string) => {
      if (!value || typeof value !== "object") return;
      const node = value as Record<string, any>;
      let nextParent = parentId;
      const type = node.type as string | undefined;
      const isFunction = type === "FunctionDeclaration" || type === "ClassDeclaration" || type === "ClassMethod" || type === "ObjectMethod" || (type === "VariableDeclarator" && ["ArrowFunctionExpression", "FunctionExpression"].includes(node.init?.type));
      if (isFunction) {
        const name = node.id?.name ?? node.key?.name ?? node.key?.value;
        if (name) {
          const id = `${path}:${node.start}:${name}`; const line = node.loc?.start?.line ?? 1;
          if (!seen.has(id)) { seen.add(id); const isClass = type === "ClassDeclaration"; const isComponent = isClass || (/^[A-Z]/.test(name) && /tsx|jsx/i.test(path));
            nodes.push({ id, label: name, kind: isComponent ? "component" : "function", parentId, source: path, lines: String(line), description: `${isClass ? "Class" : isComponent ? "Component" : "Function"} ${name} declared in ${path}.` }); nextParent = id; }
        }
      }
      for (const child of Object.values(node)) { if (Array.isArray(child)) child.forEach((item) => visit(item, nextParent)); else if (child && typeof child === "object" && child.type) visit(child, nextParent); }
    };
    visit((ast as any).program, fileId);
  } catch { nodes[0].description = `Module ${path}; its syntax could not be fully parsed, so it remains a module-level block.`; }
  return nodes;
}

function layoutNodes(repository: string, extracted: Omit<CodeNode, "x" | "y">[]) {
  const root: CodeNode = { id: "repository", label: repository, kind: "module", source: "GitHub", lines: "root", description: "Imported public repository.", x: 550, y: 65 };
  const childCount = new Map<string, number>();
  return [root, ...extracted.map((node, index) => {
    const parentIndex = childCount.get(node.parentId ?? "repository") ?? 0; childCount.set(node.parentId ?? "repository", parentIndex + 1);
    const depth = node.parentId?.startsWith("file:") ? 2 : node.id.startsWith("file:") ? 1 : 3;
    return { ...node, x: 140 + ((index * 223) % 900), y: 170 + depth * 110 + Math.floor(index / 4) * 76 + parentIndex * 2 };
  })];
}
