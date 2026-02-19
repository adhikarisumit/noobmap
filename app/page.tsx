"use client";

import { useState, useMemo, useCallback } from "react";
import {
  parseCode,
  parseMultipleFiles,
  type ConnectionType,
  type CodeFile,
  type Connection,
  type CrossFileConnection,
} from "@/lib/code-parser";
import { SAMPLE_CODES, type SampleProject } from "@/lib/sample-code";
import { CodeViewer } from "@/components/code-viewer";
import { ConnectionLegend } from "@/components/connection-legend";
import { ConnectionTooltip } from "@/components/connection-tooltip";
import { DiagramView } from "@/components/diagram-view";
import { FileTabs } from "@/components/file-tabs";
import {
  Code2,
  FileCode,
  Braces,
  ChevronDown,
  ArrowRight,
  Sparkles,
  RotateCcw,
  GitFork,
  FolderOpen,
} from "lucide-react";

const ALL_TYPES: ConnectionType[] = [
  "function-call",
  "variable-ref",
  "import",
  "prop",
  "callback",
  "jsx-component",
  "cross-file",
];

export default function Home() {
  // Multi-file state
  const [files, setFiles] = useState<CodeFile[]>([
    { id: "default", name: "App.tsx", code: SAMPLE_CODES[0].code! },
  ]);
  const [activeFileId, setActiveFileId] = useState("default");

  const [activeTypes, setActiveTypes] = useState<Set<ConnectionType>>(
    new Set(ALL_TYPES)
  );
  const [hoveredConnection, setHoveredConnection] = useState<string | null>(null);
  const [selectedConnection, setSelectedConnection] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [viewMode, setViewMode] = useState<"code" | "diagram">("code");
  const [sampleDropdownOpen, setSampleDropdownOpen] = useState(false);

  const isMultiFile = files.length > 1;

  // Parse all files
  const multiFileResult = useMemo(
    () => parseMultipleFiles(files),
    [files]
  );

  // Get parse result for the active file
  const activeParseResult = useMemo(
    () => multiFileResult.files.get(activeFileId) || parseCode(""),
    [multiFileResult, activeFileId]
  );

  // For the legend: combine internal connections of active file + cross-file connections
  const allVisibleConnections = useMemo(() => {
    const internal: Connection[] = activeParseResult.connections;
    // Convert cross-file connections to Connection-compatible objects for the legend
    const cross: Connection[] = multiFileResult.crossFileConnections.map((xc) => ({
      id: xc.id,
      type: xc.type,
      fromToken: xc.fromToken,
      toToken: xc.toToken,
      label: xc.label,
      color: xc.color,
    }));
    return [...internal, ...cross];
  }, [activeParseResult, multiFileResult.crossFileConnections]);

  // Active connection for tooltip
  const activeConnection = useMemo(() => {
    const id = hoveredConnection || selectedConnection;
    if (!id) return null;
    // Check internal connections first
    const internal = activeParseResult.connections.find((c) => c.id === id);
    if (internal) return internal;
    // Check cross-file
    const cross = multiFileResult.crossFileConnections.find((c) => c.id === id);
    return cross || null;
  }, [hoveredConnection, selectedConnection, activeParseResult, multiFileResult]);

  // Get active file's code
  const activeFile = files.find((f) => f.id === activeFileId);
  const activeCode = activeFile?.code || "";

  // --- Handlers ---

  const handleToggleType = useCallback((type: ConnectionType) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }, []);

  const handleLoadSample = useCallback((sample: SampleProject) => {
    if (sample.type === "multi" && sample.files) {
      setFiles(sample.files.map((f) => ({ ...f })));
      setActiveFileId(sample.files[0].id);
    } else if (sample.code) {
      setFiles([{ id: "default", name: "App.tsx", code: sample.code }]);
      setActiveFileId("default");
    }
    setShowEditor(false);
    setSampleDropdownOpen(false);
    setSelectedConnection(null);
    setHoveredConnection(null);
  }, []);

  const handleResetAll = useCallback(() => {
    setActiveTypes(new Set(ALL_TYPES));
    setSelectedConnection(null);
    setHoveredConnection(null);
  }, []);

  const handleUpdateActiveCode = useCallback((newCode: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.id === activeFileId ? { ...f, code: newCode } : f
      )
    );
  }, [activeFileId]);

  const handleAddFile = useCallback((file: CodeFile) => {
    setFiles((prev) => [...prev, file]);
    setActiveFileId(file.id);
    setShowEditor(true);
  }, []);

  const handleRemoveFile = useCallback((fileId: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.id !== fileId);
      if (next.length === 0) return prev;
      return next;
    });
    if (activeFileId === fileId) {
      setFiles((prev) => {
        const remaining = prev.filter((f) => f.id !== fileId);
        if (remaining.length > 0) {
          setActiveFileId(remaining[0].id);
        }
        return remaining.length > 0 ? remaining : prev;
      });
    }
  }, [activeFileId]);

  const handleRenameFile = useCallback((fileId: string, name: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, name } : f))
    );
  }, []);

  return (
    <main className="flex flex-col h-screen bg-background overflow-hidden">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 md:px-6 h-14 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Braces className="w-4 h-4 text-primary" />
            </div>
            <h1 className="text-base font-bold text-foreground tracking-tight">
              CodeConnect
            </h1>
          </div>
          <span className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary tracking-wide">
            VIEWER
          </span>
          {isMultiFile && (
            <span
              className="hidden sm:inline-flex text-[10px] font-mono px-2 py-0.5 rounded-full tracking-wide"
              style={{ backgroundColor: "#22d3ee15", color: "#22d3ee" }}
            >
              MULTI-FILE
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Sample code dropdown */}
          <div className="relative">
            <button
              onClick={() => setSampleDropdownOpen(!sampleDropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Samples</span>
              <ChevronDown className="w-3 h-3" />
            </button>
            {sampleDropdownOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setSampleDropdownOpen(false)}
                />
                <div
                  className="absolute right-0 top-full mt-1 z-50 w-60 rounded-xl border border-border shadow-2xl overflow-hidden"
                  style={{ backgroundColor: "oklch(0.17 0.005 270)" }}
                >
                  <div className="px-3 py-2 text-[10px] font-mono text-muted-foreground uppercase tracking-widest border-b border-border">
                    Single File
                  </div>
                  {SAMPLE_CODES.filter((s) => s.type === "single").map((sample, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleLoadSample(sample)}
                      className="flex items-center gap-2 w-full px-4 py-2.5 text-xs text-foreground hover:bg-secondary/60 transition-colors text-left"
                    >
                      <Code2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      {sample.label}
                    </button>
                  ))}
                  <div className="px-3 py-2 text-[10px] font-mono uppercase tracking-widest border-b border-t border-border" style={{ color: "#22d3ee" }}>
                    Multi-File Projects
                  </div>
                  {SAMPLE_CODES.filter((s) => s.type === "multi").map((sample, idx) => (
                    <button
                      key={`multi-${idx}`}
                      onClick={() => handleLoadSample(sample)}
                      className="flex items-center gap-2 w-full px-4 py-2.5 text-xs text-foreground hover:bg-secondary/60 transition-colors text-left"
                    >
                      <FolderOpen className="w-3.5 h-3.5 flex-shrink-0" style={{ color: "#22d3ee" }} />
                      <span>{sample.label}</span>
                      <span className="ml-auto text-[10px] font-mono text-muted-foreground">
                        {sample.files?.length} files
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* View mode toggle */}
          <div
            className="flex rounded-lg overflow-hidden border border-border"
            style={{ backgroundColor: "oklch(0.17 0.005 270)" }}
          >
            <button
              onClick={() => { setViewMode("code"); setShowEditor(false); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all"
              style={{
                backgroundColor: viewMode === "code" && !showEditor ? "oklch(0.65 0.2 160 / 0.15)" : "transparent",
                color: viewMode === "code" && !showEditor ? "oklch(0.65 0.2 160)" : "oklch(0.6 0 0)",
              }}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Code</span>
            </button>
            <button
              onClick={() => { setViewMode("diagram"); setShowEditor(false); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all"
              style={{
                backgroundColor: viewMode === "diagram" ? "oklch(0.65 0.2 160 / 0.15)" : "transparent",
                color: viewMode === "diagram" ? "oklch(0.65 0.2 160)" : "oklch(0.6 0 0)",
              }}
            >
              <GitFork className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Diagram</span>
            </button>
            <button
              onClick={() => { setShowEditor(true); setViewMode("code"); }}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium transition-all"
              style={{
                backgroundColor: showEditor ? "oklch(0.65 0.2 160 / 0.15)" : "transparent",
                color: showEditor ? "oklch(0.65 0.2 160)" : "oklch(0.6 0 0)",
              }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Edit</span>
            </button>
          </div>

          {/* Reset */}
          <button
            onClick={handleResetAll}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            title="Reset all filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Code / Diagram Panel */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* File Tabs */}
          <FileTabs
            files={files}
            activeFileId={activeFileId}
            onSelectFile={(id) => { setActiveFileId(id); }}
            onAddFile={handleAddFile}
            onRemoveFile={handleRemoveFile}
            onRenameFile={handleRenameFile}
            crossFileConnections={multiFileResult.crossFileConnections}
            isMultiFile={isMultiFile}
          />

          {/* View content */}
          {showEditor ? (
            <div className="flex-1 flex flex-col overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border">
                <Sparkles className="w-3.5 h-3.5 text-primary" />
                <span className="text-xs text-muted-foreground">
                  Editing: <strong className="text-foreground">{activeFile?.name}</strong> -- switch to Code or Diagram view to see connections
                </span>
              </div>
              <div className="flex-1 overflow-hidden">
                <textarea
                  value={activeCode}
                  onChange={(e) => handleUpdateActiveCode(e.target.value)}
                  className="w-full h-full resize-none font-mono text-sm p-4 focus:outline-none"
                  style={{
                    backgroundColor: "oklch(0.13 0.005 270)",
                    color: "oklch(0.85 0 0)",
                    lineHeight: "24px",
                    tabSize: 2,
                  }}
                  spellCheck={false}
                  placeholder="Paste your code here..."
                />
              </div>
            </div>
          ) : viewMode === "diagram" ? (
            <DiagramView
              parseResult={!isMultiFile ? activeParseResult : undefined}
              multiFileResult={isMultiFile ? multiFileResult : undefined}
              files={isMultiFile ? files : undefined}
              activeTypes={activeTypes}
              hoveredConnection={hoveredConnection}
              onHoverConnection={setHoveredConnection}
              selectedConnection={selectedConnection}
              onSelectConnection={setSelectedConnection}
            />
          ) : (
            <div className="flex-1 overflow-hidden relative">
              {/* Stats bar */}
              <div className="flex items-center gap-4 px-4 py-2 border-b border-border">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <FileCode className="w-3.5 h-3.5" />
                  <span className="font-mono">{activeParseResult.lines.length}</span>
                  <span>lines</span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span className="font-mono">
                    {activeParseResult.connections.filter((c) => activeTypes.has(c.type)).length}
                  </span>
                  <span>connections</span>
                </div>
                {isMultiFile && multiFileResult.crossFileConnections.length > 0 && (
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: "#22d3ee" }}>
                    <span className="font-mono">
                      {multiFileResult.crossFileConnections.filter(
                        (c) => c.fromFileId === activeFileId || c.toFileId === activeFileId
                      ).length}
                    </span>
                    <span>cross-file links</span>
                  </div>
                )}
                {activeTypes.size < ALL_TYPES.length && (
                  <button onClick={handleResetAll} className="text-xs text-primary hover:underline ml-auto">
                    Show all types
                  </button>
                )}
              </div>

              <div className="h-[calc(100%-36px)] overflow-auto">
                <CodeViewer
                  parseResult={activeParseResult}
                  activeTypes={activeTypes}
                  hoveredConnection={hoveredConnection}
                  onHoverConnection={setHoveredConnection}
                  selectedConnection={selectedConnection}
                  onSelectConnection={setSelectedConnection}
                />
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <aside className="w-64 lg:w-72 border-l border-border flex-shrink-0 overflow-hidden bg-card hidden md:flex flex-col">
          <ConnectionLegend
            connections={allVisibleConnections}
            activeTypes={activeTypes}
            onToggleType={handleToggleType}
            hoveredConnection={hoveredConnection}
            onHoverConnection={setHoveredConnection}
            selectedConnection={selectedConnection}
            onSelectConnection={setSelectedConnection}
          />
        </aside>
      </div>

      {/* Mobile bottom legend */}
      <div className="md:hidden flex items-center gap-1 px-2 py-2 border-t border-border overflow-x-auto flex-shrink-0">
        {ALL_TYPES.map((type) => {
          const isActive = activeTypes.has(type);
          const count = allVisibleConnections.filter((c) => c.type === type).length;
          const color =
            type === "function-call" ? "#34d399"
              : type === "variable-ref" ? "#60a5fa"
                : type === "import" ? "#fbbf24"
                  : type === "prop" ? "#f472b6"
                    : type === "callback" ? "#a78bfa"
                      : type === "cross-file" ? "#22d3ee"
                        : "#fb923c";

          return (
            <button
              key={type}
              onClick={() => handleToggleType(type)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-medium flex-shrink-0 transition-all"
              style={{
                backgroundColor: isActive ? `${color}20` : "transparent",
                color: isActive ? color : "oklch(0.5 0 0)",
                border: `1px solid ${isActive ? `${color}40` : "oklch(0.28 0 0)"}`,
              }}
            >
              <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
              {type.split("-").map((w) => w[0].toUpperCase()).join("")}
              {count > 0 && <span className="font-mono">{count}</span>}
            </button>
          );
        })}
      </div>

      {/* Tooltip */}
      <ConnectionTooltip connection={activeConnection} />

      <style jsx global>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translate(-50%, 8px); }
          to { opacity: 1; transform: translate(-50%, 0); }
        }
      `}</style>
    </main>
  );
}
