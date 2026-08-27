# Evidence tiers for repository relationships

**Status:** research finding for the Code Compass V1 plan  
**Scope:** public GitHub repositories; static, source-level facts only  
**Decision:** make the map useful by being precise about *what the source proves*, not by drawing a complete-looking runtime graph.

## Recommendation in one page

Ship a narrow first extractor for **JavaScript, TypeScript, JSX, and TSX**. It may map all other fetched files structurally, but it must not infer code relationships for them in V1. The existing client-side `@babel/parser` can parse the first-language scope, including TypeScript and JSX, and provides source locations for inspector links. [Babel parser documentation](https://babeljs.io/docs/babel-parser)

The first map should draw only these edge types:

1. **contains** — repository → folder → file → declaration, where the Git tree and a successful parser result prove membership;
2. **imports** — an ESM `import`/re-export with a literal specifier, rendered to an in-repository target only when the resolver can demonstrate exactly one target in the imported snapshot. A side-effect-only import is a dependency declaration, not a named binding; and
3. **static call reference** — an identifier call whose lexical symbol is resolved to an in-repository declaration. This is a source-reference edge, not a claim that the function will execute at runtime.

Show control constructs and transformations as *facts inside an inspector* before drawing their own cross-node lines. JavaScript module loading is host-defined, TypeScript resolution depends on configuration, and Python import resolution is extensible; so a guessed target would violate the project’s evidence rule. [ECMAScript module loading](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-hostloadimportedmodule), [TypeScript module theory](https://www.typescriptlang.org/docs/handbook/modules/theory.html), [Python import system](https://docs.python.org/3/reference/import.html)

## What static source analysis can truthfully say

| Relationship | V1 source evidence | What the UI may say | Do **not** claim |
| --- | --- | --- | --- |
| Structural containment | Git-tree path plus fetched file; AST parent/child position for declarations | “`src/App.tsx` contains `App`.” | That a folder is a runtime subsystem or that a declaration is reachable. |
| ESM module use | `ImportDeclaration`, `ExportNamedDeclaration.source`, or `ExportAllDeclaration.source` with a string literal | “This file imports `./githubMap`.” | That it runs, loads successfully, or invokes an exported member. |
| Resolved in-repo import | The above plus one exact relative target after applying the selected resolver to the frozen file list | “Imports the source file `src/githubMap.ts`.” | That the project’s runtime/bundler resolves it the same way unless its configuration was analysed. |
| Static call reference | A `CallExpression` whose identifier resolves via a program-level symbol table to one declaration in the analysed snapshot | “Has a static call reference to `loadGitHubMap`.” | “Calls at runtime,” for virtual dispatch, monkey patching, callbacks, dynamically loaded code, or incomplete source. |
| Intra-function control fact | Parsed `if`, `switch`, loop, `try`, `throw`, `await`, `return`, or callback syntax inside a declaration | “Contains branching and error handling.” | A complete control-flow graph, execution order across async boundaries, or a path that will run. |
| Local transformation evidence | An assignment/return expression that syntactically reads named parameters or locals, plus the expression kind | “Returns a value computed from `files` and `modules`.” | An end-to-end data-flow or data schema claim. |

The ECMAScript specification itself exposes module requests and import entries as static semantics: an `ImportDeclaration` contains a module specifier, and re-export declarations also carry module requests. That makes the declaration a strong source fact. The specification delegates loading and specifier mapping to the host, so it does **not** make a file-target edge true by itself. [ECMAScript static module requests](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-static-semantics-modulerequests), [host loading boundary](https://tc39.es/ecma262/multipage/ecmascript-language-scripts-and-modules.html#sec-hostloadimportedmodule)

## Confidence tiers and rendering contract

| Tier | Meaning | Rendering rule |
| --- | --- | --- |
| **A — confirmed source fact** | Captured directly from a pinned repository snapshot and successfully parsed source. Examples: a tree path, declaration range, literal ESM import declaration. | May be drawn as a solid, labelled edge or membership boundary. Inspector links to the exact file and range. |
| **B — statically resolved relation** | Tier A evidence plus a deterministic resolver or symbol table finds exactly one in-snapshot target. Examples: a relative ESM specifier resolves to one file; a local identifier resolves to one declaration. | May be drawn as a distinct, labelled line. Its label must say `imports` or `static call reference`, never just an ambiguous arrow. |
| **C — observed but unresolved** | Syntax proves an operation exists, but target/meaning is not uniquely known. Examples: `import(name)`, `require(variable)`, namespace/member calls, aliases without configuration. | No node-to-node line. Show a compact inspector note such as “dynamic import target unknown” with the source range. |
| **U — unavailable** | Parsing, fetch, configuration, source language, size limit, or repository truncation prevents a conclusion. | Show an explicit coverage/uncertainty badge; do not fill the gap with a semantic guess. |

This distinction is particularly important for TypeScript: `import type` can be guaranteed to disappear from emitted JavaScript, so it is a type relationship, not runtime use. [TypeScript module reference](https://www.typescriptlang.org/docs/handbook/modules/reference#type-only-imports-and-exports)

## Bounded V1 source scope

### Analyse relations: JavaScript family only

Analyse `.js`, `.mjs`, `.cjs`, `.jsx`, `.ts`, and `.tsx` with the parser configured deliberately for the syntax actually supported. Do not silently treat a parse error as a parsed module; retain the file node with Tier U coverage instead. Babel's `parse()` parses a full program, supports JSX and TypeScript with plugins, and records locations by default. [Babel parser API](https://babeljs.io/docs/babel-parser#api)

For V1, start with **literal ESM imports and re-exports**. Read `ImportDeclaration`, `ExportNamedDeclaration` with `source`, and `ExportAllDeclaration` with `source`; distinguish `import type` in TypeScript and side-effect-only imports from named bindings. Leave `require`, `import()`, computed specifiers, loader plugins, and code generated at build time at Tier C. Babel's representation for dynamic `import()` changes between major versions, so extraction must be tied to the installed parser version rather than assume one AST shape. [Babel parser AST notes](https://babeljs.io/docs/babel-parser#output)

Resolve only a relative literal specifier where this fixed procedure yields one result in the frozen repository file list:

1. exact pathname;
2. extension substitution from the declared JavaScript path to a present JavaScript/TypeScript source path; and
3. an `index` source file in the target directory.

Everything else is “external or unresolved,” not an in-repo edge. TypeScript supports several module-resolution strategies, including `node16`, `nodenext`, and `bundler`, and its documentation explains that resolution must match the runtime/bundler. A future resolver can read the applicable `tsconfig.json` project root/compiler options and `package.json`, select the documented configuration, and raise eligible edges to Tier B. [TypeScript `moduleResolution`](https://www.typescriptlang.org/tsconfig/moduleResolution), [TypeScript module resolution reference](https://www.typescriptlang.org/docs/handbook/modules/reference#the-moduleresolution-compiler-option), [TSConfig files](https://www.typescriptlang.org/docs/handbook/tsconfig-json.html)

### Show structurally, do not analyse relations: other files

Keep HTML, CSS, JSON, YAML, Markdown, shell, and Python in the Git-tree view so the user sees the real repository. Their role may be described only from explicit filename/content evidence, with uncertainty if that evidence is weak. Do not use file extension alone to assert “frontend,” “backend,” or “data transformation.”

Python can be a later language plug-in, not a regex exception in the first relation engine. Python's standard AST represents assignments and calls, but its import system explicitly permits `importlib.import_module()` and `__import__()`, and can be extended with hooks. Thus a future Python extractor should only resolve a conservative subset of literal, in-repo imports and otherwise retain Tier C. [Python AST](https://docs.python.org/3/library/ast.html), [Python import system](https://docs.python.org/3/reference/import.html)

## Calls, control flow, and data transformation

### Calls

Parsing a call expression establishes only that the source contains call syntax. A reliable cross-declaration relation needs name binding. For TypeScript projects, build a `Program` over the complete snapshot and use the `TypeChecker` to resolve an identifier at its call site; the official compiler API exposes `getSymbolAtLocation` for exactly this kind of symbol lookup. This improves static precision but remains a source-level relation, not a runtime trace. [TypeScript compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API#type-checker-apis)

V1 should only draw a static-call line if all of the following hold:

- the callee is a bare identifier, not a property/optional/computed call;
- it resolves to one source declaration in the imported snapshot;
- the target is not an ambient declaration or external dependency; and
- the source snapshot and relevant configuration loaded successfully.

Callbacks, event handlers, method/property calls, `new`, dynamic imports, reflective calls, and unresolved aliases belong in the inspector as Tier C observations. They may later be expanded using a language service or framework-specific analyser, but not implied now.

### Control flow

The V1 graph should not attempt an interprocedural control-flow graph. The UI can count and expose control constructs inside a selected function (for example, “2 branches, 1 loop, awaits a promise”), which is a Tier A AST fact. Only add path edges once a language-specific control-flow analysis can represent exceptions, closures, asynchronous callbacks, and recursion without misleading simplification.

### Data transformation

V1 may surface local evidence such as “returns a computed expression using parameter `files`,” “parses JSON,” or “maps an array,” with a link to the expression. It must not draw a repository-wide `data flows to` line from a common name, a property access, or an imported function. Aliasing, mutation, call effects, serialization, and generated code make that conclusion unsafe without a dedicated data-flow analysis and an explicit language/runtime model.

## Snapshot and coverage requirements

The importer must pin one commit before collecting tree entries and raw source. A Git branch is a mutable reference to a commit SHA, and GitHub exposes a single-reference endpoint that returns that commit object. Store that SHA as the map's `snapshotId`, use it for every tree/raw URL, and display it in the inspector. [GitHub Git references API](https://docs.github.com/en/rest/git/refs?apiVersion=2022-11-28#get-a-reference)

The Git tree is good evidence for containment: GitHub describes a tree object as the hierarchy between directories and contained files. But its recursive endpoint can truncate after its documented limits, so `truncated: true` means coverage is Tier U—not a complete repository. [GitHub Git trees API](https://docs.github.com/en/rest/git/trees?apiVersion=2022-11-28#get-a-tree)

Every generated map should therefore expose:

- the repository and commit SHA;
- fetched/eligible/parsed file counts by extension;
- skipped size-limit, fetch-failure, parse-failure, unsupported-language, and tree-truncation counts; and
- legend entries for the tiers and relation types.

## Implications for the current importer

`src/githubMap.ts` currently fetches a recursive tree, filters files by extension and size, parses JavaScript-family files with `@babel/parser`, derives Python declarations with regular expressions, and lays out only parent-child links. That is a reasonable containment prototype but not yet a relationship analyser.

Prioritised changes for the V1 implementation plan:

1. **Freeze the snapshot.** Resolve the default branch to one commit SHA; use it for every request and record it in the model.
2. **Separate discovery from analysis.** Preserve all tree paths as structural inventory; report exactly which source files were fetched and parsed rather than describing filtered input as “the repository.”
3. **Replace generic recursive AST walking with explicit extractors.** Produce declarations, literal ESM import/re-export observations, call sites, and local control/transform facts with precise source ranges. A parser is not a resolver.
4. **Add an edge data model.** Include `kind`, `tier`, `evidence` (file/range/parser/config), `sourceId`, `targetId?`, and `uncertainty?`. The renderer should reject unlabelled edges and never create target edges for Tier C/U.
5. **Add deterministic relative resolution.** Start only with the conservative algorithm above; then introduce TypeScript `Program`/`TypeChecker` based resolution once the full snapshot and configuration are available.
6. **Remove regex-based Python relation extraction from the shared relation pipeline.** Keep Python files and, if desired, declarations as clearly labelled “structural preview” until a real Python parser/extractor is added.
7. **Update semantic grouping.** A group explanation must cite its member paths and relationship evidence. If a role is inferred rather than explicit, label it `hypothesis` and say why; never turn it into an edge.

## Acceptance checks

- A user can click any displayed relationship and see the exact source range and confidence tier that created it.
- A failed parser, excluded file, unresolved specifier, and dynamic import are visibly distinguishable from an absent relationship.
- A TypeScript type-only import is not presented as runtime data/control flow.
- Two runs for the same commit produce the same structural tree and resolvable relation set.
- The graph has no generic arrow: every line is labelled `contains`, `imports`, or `static call reference`.
