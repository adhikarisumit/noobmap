// Code Parser Engine - Analyzes code to find connections between elements

export type ConnectionType =
  | "function-call"
  | "variable-ref"
  | "import"
  | "prop"
  | "callback"
  | "jsx-component"
  | "cross-file";

export interface CodeToken {
  id: string;
  text: string;
  line: number;
  col: number;
  endCol: number;
  type:
    | "keyword"
    | "string"
    | "number"
    | "comment"
    | "identifier"
    | "operator"
    | "punctuation"
    | "jsx-tag"
    | "type"
    | "plain";
}

export interface Connection {
  id: string;
  type: ConnectionType;
  fromToken: CodeToken;
  toToken: CodeToken;
  label: string;
  color: string;
}

export interface ParseResult {
  tokens: CodeToken[][];
  connections: Connection[];
  lines: string[];
}

// --- Multi-file types ---

export interface CodeFile {
  id: string;
  name: string;
  code: string;
}

export interface CrossFileConnection {
  id: string;
  type: "cross-file";
  fromFileId: string;
  fromFileName: string;
  toFileId: string;
  toFileName: string;
  fromToken: CodeToken;
  toToken: CodeToken;
  label: string;
  color: string;
  /** The underlying relationship: what kind of cross-file link this is */
  relationship: "import" | "class-usage" | "function-call" | "component-usage";
}

export interface MultiFileParseResult {
  files: Map<string, ParseResult>;
  crossFileConnections: CrossFileConnection[];
}

const CONNECTION_COLORS: Record<ConnectionType, string> = {
  "function-call": "#34d399",   // emerald/teal
  "variable-ref": "#60a5fa",    // blue
  import: "#fbbf24",            // amber
  prop: "#f472b6",              // pink
  callback: "#a78bfa",          // violet
  "jsx-component": "#fb923c",   // orange
  "cross-file": "#22d3ee",      // cyan
};

const CONNECTION_LABELS: Record<ConnectionType, string> = {
  "function-call": "Function Call",
  "variable-ref": "Variable Reference",
  import: "Import Usage",
  prop: "Prop Passing",
  callback: "Callback / Handler",
  "jsx-component": "JSX Component",
  "cross-file": "Cross-File",
};

const KEYWORDS = new Set([
  "const",
  "let",
  "var",
  "function",
  "return",
  "if",
  "else",
  "for",
  "while",
  "do",
  "switch",
  "case",
  "break",
  "continue",
  "class",
  "extends",
  "new",
  "this",
  "super",
  "import",
  "from",
  "export",
  "default",
  "async",
  "await",
  "try",
  "catch",
  "finally",
  "throw",
  "typeof",
  "instanceof",
  "in",
  "of",
  "void",
  "delete",
  "true",
  "false",
  "null",
  "undefined",
  "interface",
  "type",
  "enum",
  "implements",
  "abstract",
  "readonly",
  "as",
  "is",
  "keyof",
  "declare",
  "module",
  "namespace",
  "require",
  "yield",
  "static",
  "public",
  "private",
  "protected",
  "get",
  "set",
]);

const TYPE_KEYWORDS = new Set([
  "string",
  "number",
  "boolean",
  "any",
  "void",
  "never",
  "unknown",
  "object",
  "symbol",
  "bigint",
  "Array",
  "Promise",
  "Record",
  "Partial",
  "Required",
  "Readonly",
  "Pick",
  "Omit",
  "Exclude",
  "Extract",
  "NonNullable",
  "ReturnType",
  "Parameters",
  "InstanceType",
]);

let tokenIdCounter = 0;

function makeTokenId(): string {
  return `tok_${tokenIdCounter++}`;
}

function tokenizeLine(line: string, lineNum: number): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < line.length) {
    // Skip whitespace but preserve it as plain tokens for positioning
    if (/\s/.test(line[i])) {
      const start = i;
      while (i < line.length && /\s/.test(line[i])) i++;
      tokens.push({
        id: makeTokenId(),
        text: line.slice(start, i),
        line: lineNum,
        col: start,
        endCol: i,
        type: "plain",
      });
      continue;
    }

    // Single-line comment
    if (line[i] === "/" && line[i + 1] === "/") {
      const text = line.slice(i);
      tokens.push({
        id: makeTokenId(),
        text,
        line: lineNum,
        col: i,
        endCol: line.length,
        type: "comment",
      });
      i = line.length;
      continue;
    }

    // String (single, double, template)
    if (line[i] === '"' || line[i] === "'" || line[i] === "`") {
      const quote = line[i];
      const start = i;
      i++;
      while (i < line.length && line[i] !== quote) {
        if (line[i] === "\\") i++;
        i++;
      }
      if (i < line.length) i++;
      tokens.push({
        id: makeTokenId(),
        text: line.slice(start, i),
        line: lineNum,
        col: start,
        endCol: i,
        type: "string",
      });
      continue;
    }

    // Number
    if (/[0-9]/.test(line[i])) {
      const start = i;
      while (i < line.length && /[0-9.]/.test(line[i])) i++;
      tokens.push({
        id: makeTokenId(),
        text: line.slice(start, i),
        line: lineNum,
        col: start,
        endCol: i,
        type: "number",
      });
      continue;
    }

    // JSX tag: <ComponentName or </ComponentName
    if (
      line[i] === "<" &&
      i + 1 < line.length &&
      (/[A-Z]/.test(line[i + 1]) || line[i + 1] === "/")
    ) {
      const start = i;
      const isClosing = line[i + 1] === "/";
      i += isClosing ? 2 : 1;

      if (i < line.length && /[A-Z]/.test(line[i])) {
        while (i < line.length && /[a-zA-Z0-9._]/.test(line[i])) i++;
        tokens.push({
          id: makeTokenId(),
          text: line.slice(start, i),
          line: lineNum,
          col: start,
          endCol: i,
          type: "jsx-tag",
        });
        continue;
      }
      // Not a JSX tag, treat as operator
      i = start;
    }

    // Identifier / keyword
    if (/[a-zA-Z_$]/.test(line[i])) {
      const start = i;
      while (i < line.length && /[a-zA-Z0-9_$]/.test(line[i])) i++;
      const text = line.slice(start, i);
      let type: CodeToken["type"] = "identifier";

      if (KEYWORDS.has(text)) {
        type = "keyword";
      } else if (TYPE_KEYWORDS.has(text)) {
        type = "type";
      }

      tokens.push({
        id: makeTokenId(),
        text,
        line: lineNum,
        col: start,
        endCol: i,
        type,
      });
      continue;
    }

    // Operator or punctuation
    const opChars = "+-*/%=!<>&|^~?:";
    const punctChars = "(){}[];,.";

    if (opChars.includes(line[i])) {
      const start = i;
      // Multi-char operators
      while (i < line.length && opChars.includes(line[i])) i++;
      tokens.push({
        id: makeTokenId(),
        text: line.slice(start, i),
        line: lineNum,
        col: start,
        endCol: i,
        type: "operator",
      });
      continue;
    }

    if (punctChars.includes(line[i])) {
      tokens.push({
        id: makeTokenId(),
        text: line[i],
        line: lineNum,
        col: i,
        endCol: i + 1,
        type: "punctuation",
      });
      i++;
      continue;
    }

    // Anything else
    tokens.push({
      id: makeTokenId(),
      text: line[i],
      line: lineNum,
      col: i,
      endCol: i + 1,
      type: "plain",
    });
    i++;
  }

  return tokens;
}

interface DefinitionInfo {
  token: CodeToken;
  kind: "function" | "variable" | "import" | "component" | "param";
}

function findConnections(tokensByLine: CodeToken[][]): Connection[] {
  const connections: Connection[] = [];
  const definitions = new Map<string, DefinitionInfo>();
  let connIdCounter = 0;

  const allTokens = tokensByLine.flat().filter((t) => t.type !== "plain");

  // --- PASS 1: Collect definitions ---
  for (let i = 0; i < allTokens.length; i++) {
    const token = allTokens[i];
    const prev = i > 0 ? allTokens[i - 1] : null;
    const next = i + 1 < allTokens.length ? allTokens[i + 1] : null;

    // import { X } from ...  or  import X from ...
    if (token.type === "keyword" && token.text === "import") {
      // Gather all identifiers after import until 'from'
      let j = i + 1;
      while (j < allTokens.length) {
        if (
          allTokens[j].type === "keyword" &&
          allTokens[j].text === "from"
        ) {
          break;
        }
        if (allTokens[j].type === "identifier") {
          definitions.set(allTokens[j].text, {
            token: allTokens[j],
            kind: "import",
          });
        }
        j++;
      }
    }

    // const/let/var identifier  OR  function identifier
    if (
      token.type === "keyword" &&
      (token.text === "const" ||
        token.text === "let" ||
        token.text === "var")
    ) {
      if (next && next.type === "identifier") {
        // Check if it's an arrow function: const name = (...) =>
        // or function expression: const name = function
        const afterName = i + 2 < allTokens.length ? allTokens[i + 2] : null;
        let isFunc = false;
        // Look ahead for = (...) => or = function
        for (let k = i + 2; k < Math.min(i + 8, allTokens.length); k++) {
          if (
            allTokens[k].type === "operator" &&
            allTokens[k].text.includes("=>")
          ) {
            isFunc = true;
            break;
          }
          if (
            allTokens[k].type === "keyword" &&
            allTokens[k].text === "function"
          ) {
            isFunc = true;
            break;
          }
        }

        if (!definitions.has(next.text)) {
          definitions.set(next.text, {
            token: next,
            kind: isFunc ? "function" : "variable",
          });
        }
      }
    }

    if (token.type === "keyword" && token.text === "function") {
      if (next && next.type === "identifier") {
        if (!definitions.has(next.text)) {
          definitions.set(next.text, {
            token: next,
            kind: "function",
          });
        }
      }
    }
  }

  // --- PASS 2: Find references and create connections ---
  for (let i = 0; i < allTokens.length; i++) {
    const token = allTokens[i];

    if (token.type !== "identifier") continue;

    const def = definitions.get(token.text);
    if (!def || def.token.id === token.id) continue;

    // Skip if this token IS the definition token
    if (
      def.token.line === token.line &&
      def.token.col === token.col
    )
      continue;

    const prev = i > 0 ? allTokens[i - 1] : null;
    const next = i + 1 < allTokens.length ? allTokens[i + 1] : null;

    let connType: ConnectionType = "variable-ref";

    if (def.kind === "function") {
      // Function call: identifier followed by (
      if (next && next.type === "punctuation" && next.text === "(") {
        connType = "function-call";
      } else {
        // Passed as callback (identifier used without calling it)
        connType = "callback";
      }
    } else if (def.kind === "import") {
      connType = "import";
    }

    // Check if it's being passed as a prop: identifier={...}
    if (
      prev &&
      prev.type === "operator" &&
      prev.text.includes("=") &&
      !prev.text.includes("==")
    ) {
      // Could be a prop
      const prevPrev = i > 1 ? allTokens[i - 2] : null;
      if (prevPrev && prevPrev.type === "identifier") {
        connType = "prop";
      }
    }

    connections.push({
      id: `conn_${connIdCounter++}`,
      type: connType,
      fromToken: def.token,
      toToken: token,
      label: `${def.token.text}: ${CONNECTION_LABELS[connType]}`,
      color: CONNECTION_COLORS[connType],
    });
  }

  // --- PASS 3: JSX Component connections ---
  const jsxTags = allTokens.filter((t) => t.type === "jsx-tag");
  for (const tag of jsxTags) {
    // Extract component name from <ComponentName or </ComponentName
    const name = tag.text.replace(/^<\/?/, "");
    const def = definitions.get(name);
    if (def) {
      connections.push({
        id: `conn_${connIdCounter++}`,
        type: "jsx-component",
        fromToken: def.token,
        toToken: tag,
        label: `${name}: JSX Component`,
        color: CONNECTION_COLORS["jsx-component"],
      });
    }
  }

  return connections;
}

export function parseCode(code: string): ParseResult {
  tokenIdCounter = 0;
  const lines = code.split("\n");
  const tokensByLine = lines.map((line, idx) => tokenizeLine(line, idx));
  const connections = findConnections(tokensByLine);

  return {
    tokens: tokensByLine,
    connections,
    lines,
  };
}

// --- Multi-file parsing ---

interface ExportedDefinition {
  name: string;
  kind: "function" | "variable" | "class" | "component" | "import";
  token: CodeToken;
  fileId: string;
  fileName: string;
}

function collectExports(
  fileId: string,
  fileName: string,
  parseResult: ParseResult
): ExportedDefinition[] {
  const exports: ExportedDefinition[] = [];
  const allTokens = parseResult.tokens.flat().filter((t) => t.type !== "plain");

  for (let i = 0; i < allTokens.length; i++) {
    const token = allTokens[i];

    // export keyword followed by definitions
    if (token.type === "keyword" && token.text === "export") {
      const next = allTokens[i + 1];
      if (!next) continue;

      // export default
      if (next.type === "keyword" && next.text === "default") {
        const afterDefault = allTokens[i + 2];
        if (afterDefault && afterDefault.type === "identifier") {
          exports.push({
            name: afterDefault.text,
            kind: "component",
            token: afterDefault,
            fileId,
            fileName,
          });
        } else if (afterDefault && afterDefault.type === "keyword") {
          // export default function/class Name
          const nameToken = allTokens[i + 3];
          if (nameToken && nameToken.type === "identifier") {
            exports.push({
              name: nameToken.text,
              kind: afterDefault.text === "class" ? "class" : "function",
              token: nameToken,
              fileId,
              fileName,
            });
          }
        }
        continue;
      }

      // export function/class/const
      if (next.type === "keyword" && (next.text === "function" || next.text === "class")) {
        const nameToken = allTokens[i + 2];
        if (nameToken && nameToken.type === "identifier") {
          exports.push({
            name: nameToken.text,
            kind: next.text === "class" ? "class" : "function",
            token: nameToken,
            fileId,
            fileName,
          });
        }
      } else if (next.type === "keyword" && (next.text === "const" || next.text === "let" || next.text === "var")) {
        const nameToken = allTokens[i + 2];
        if (nameToken && nameToken.type === "identifier") {
          exports.push({
            name: nameToken.text,
            kind: "variable",
            token: nameToken,
            fileId,
            fileName,
          });
        }
      }
    }

    // Java-style: public class Name / public static void methodName
    if (
      token.type === "keyword" &&
      (token.text === "public" || token.text === "class" || token.text === "protected")
    ) {
      // Scan ahead for "class" keyword followed by identifier
      for (let j = i; j < Math.min(i + 5, allTokens.length); j++) {
        if (allTokens[j].type === "keyword" && allTokens[j].text === "class") {
          const nameToken = allTokens[j + 1];
          if (nameToken && nameToken.type === "identifier") {
            if (!exports.find((e) => e.name === nameToken.text)) {
              exports.push({
                name: nameToken.text,
                kind: "class",
                token: nameToken,
                fileId,
                fileName,
              });
            }
          }
          break;
        }
      }
    }

    // Also capture top-level function/const definitions as implicit exports
    if (token.type === "keyword" && token.text === "function" && i > 0) {
      const prev = allTokens[i - 1];
      // Already handled by export path above
      if (prev && prev.text === "export") continue;
    }
  }

  // Fallback: if no explicit exports found, collect all top-level definitions
  // This handles Java classes, utility functions, etc.
  if (exports.length === 0) {
    const topLevelDefs = new Set<string>();
    for (let i = 0; i < allTokens.length; i++) {
      const token = allTokens[i];
      const next = allTokens[i + 1];

      if (
        token.type === "keyword" &&
        (token.text === "function" || token.text === "class") &&
        next &&
        next.type === "identifier" &&
        !topLevelDefs.has(next.text)
      ) {
        topLevelDefs.add(next.text);
        exports.push({
          name: next.text,
          kind: token.text === "class" ? "class" : "function",
          token: next,
          fileId,
          fileName,
        });
      }

      if (
        token.type === "keyword" &&
        (token.text === "const" || token.text === "let" || token.text === "var") &&
        next &&
        next.type === "identifier" &&
        !topLevelDefs.has(next.text)
      ) {
        topLevelDefs.add(next.text);
        exports.push({
          name: next.text,
          kind: "variable",
          token: next,
          fileId,
          fileName,
        });
      }
    }
  }

  return exports;
}

export function parseMultipleFiles(files: CodeFile[]): MultiFileParseResult {
  const filesMap = new Map<string, ParseResult>();
  const allExports: ExportedDefinition[] = [];

  // Step 1: Parse each file individually
  for (const file of files) {
    const result = parseCode(file.code);
    filesMap.set(file.id, result);
    const exports = collectExports(file.id, file.name, result);
    allExports.push(...exports);
  }

  // Step 2: Find cross-file connections
  const crossFileConnections: CrossFileConnection[] = [];
  let crossConnId = 0;

  for (const file of files) {
    const result = filesMap.get(file.id)!;
    const allTokens = result.tokens.flat().filter((t) => t.type !== "plain");

    for (let i = 0; i < allTokens.length; i++) {
      const token = allTokens[i];

      // Check if this identifier matches an exported definition from another file
      if (token.type === "identifier") {
        for (const exp of allExports) {
          if (exp.fileId === file.id) continue; // skip same file
          if (exp.name !== token.text) continue;

          // Determine relationship type
          const next = i + 1 < allTokens.length ? allTokens[i + 1] : null;
          let relationship: CrossFileConnection["relationship"] = "import";

          if (exp.kind === "class") relationship = "class-usage";
          else if (exp.kind === "function" && next?.text === "(") relationship = "function-call";
          else if (exp.kind === "component") relationship = "component-usage";

          // Avoid duplicate cross-file connections for the same token pair
          const isDuplicate = crossFileConnections.some(
            (c) =>
              c.fromToken.id === exp.token.id &&
              c.toToken.id === token.id
          );
          if (isDuplicate) continue;

          crossFileConnections.push({
            id: `xconn_${crossConnId++}`,
            type: "cross-file",
            fromFileId: exp.fileId,
            fromFileName: exp.fileName,
            toFileId: file.id,
            toFileName: file.name,
            fromToken: exp.token,
            toToken: token,
            label: `${exp.name}: ${exp.fileName} -> ${file.name}`,
            color: CONNECTION_COLORS["cross-file"],
            relationship,
          });
        }
      }
    }
  }

  return { files: filesMap, crossFileConnections };
}

export { CONNECTION_COLORS, CONNECTION_LABELS };
