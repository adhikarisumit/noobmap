"use client";

import { useState } from "react";
import { Plus, X, FileCode, Check, FolderOpen } from "lucide-react";
import type { CodeFile, CrossFileConnection } from "@/lib/code-parser";

interface FileTabsProps {
  files: CodeFile[];
  activeFileId: string;
  onSelectFile: (id: string) => void;
  onAddFile: (file: CodeFile) => void;
  onRemoveFile: (id: string) => void;
  onRenameFile: (id: string, name: string) => void;
  crossFileConnections: CrossFileConnection[];
  isMultiFile: boolean;
}

// Hash a filename to a stable color
function fileColor(name: string): string {
  const colors = [
    "#34d399", // emerald
    "#60a5fa", // blue
    "#fbbf24", // amber
    "#f472b6", // pink
    "#a78bfa", // violet
    "#fb923c", // orange
    "#22d3ee", // cyan
    "#f87171", // red
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export function FileTabs({
  files,
  activeFileId,
  onSelectFile,
  onAddFile,
  onRemoveFile,
  onRenameFile,
  crossFileConnections,
  isMultiFile,
}: FileTabsProps) {
  const [isAdding, setIsAdding] = useState(false);
  const [newFileName, setNewFileName] = useState("");

  const handleAddFile = () => {
    if (newFileName.trim()) {
      const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      onAddFile({
        id,
        name: newFileName.trim(),
        code: `// ${newFileName.trim()}\n\n`,
      });
      setNewFileName("");
      setIsAdding(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleAddFile();
    if (e.key === "Escape") {
      setIsAdding(false);
      setNewFileName("");
    }
  };

  const getCrossFileCount = (fileId: string) => {
    return crossFileConnections.filter(
      (c) => c.fromFileId === fileId || c.toFileId === fileId
    ).length;
  };

  return (
    <div
      className="flex items-center gap-1 px-2 py-1.5 border-b border-border overflow-x-auto flex-shrink-0"
      style={{ backgroundColor: "oklch(0.14 0.005 270)" }}
    >
      {/* Multi-file indicator */}
      {isMultiFile && (
        <div className="flex items-center gap-1.5 px-2 py-1 mr-1 flex-shrink-0">
          <FolderOpen className="w-3.5 h-3.5 text-primary" />
          <span className="text-[10px] font-mono text-primary font-medium tracking-wide">
            PROJECT
          </span>
        </div>
      )}

      {/* File tabs */}
      {files.map((file) => {
        const isActive = file.id === activeFileId;
        const color = fileColor(file.name);
        const crossCount = getCrossFileCount(file.id);

        return (
          <button
            key={file.id}
            onClick={() => onSelectFile(file.id)}
            className="group flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all flex-shrink-0 relative"
            style={{
              backgroundColor: isActive ? `${color}15` : "transparent",
              color: isActive ? color : "oklch(0.6 0 0)",
              border: isActive
                ? `1px solid ${color}30`
                : "1px solid transparent",
            }}
          >
            {/* File color dot */}
            <div
              className="w-2 h-2 rounded-full flex-shrink-0"
              style={{
                backgroundColor: color,
                boxShadow: isActive ? `0 0 6px ${color}40` : "none",
              }}
            />

            {/* File icon */}
            <FileCode className="w-3 h-3 flex-shrink-0" />

            {/* File name */}
            <span className="truncate max-w-32">{file.name}</span>

            {/* Cross-file connection badge */}
            {isMultiFile && crossCount > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[9px] font-mono font-bold flex-shrink-0"
                style={{
                  backgroundColor: "#22d3ee20",
                  color: "#22d3ee",
                }}
              >
                {crossCount}
              </span>
            )}

            {/* Remove button */}
            {files.length > 1 && (
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveFile(file.id);
                }}
                className="opacity-0 group-hover:opacity-100 ml-0.5 p-0.5 rounded-md transition-all hover:bg-destructive/20 flex-shrink-0"
                style={{ color: "oklch(0.6 0 0)" }}
              >
                <X className="w-3 h-3" />
              </span>
            )}
          </button>
        );
      })}

      {/* Add file button / form */}
      {isAdding ? (
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <input
            type="text"
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="filename.ts"
            autoFocus
            className="w-32 px-2 py-1 rounded-md text-xs font-mono bg-secondary border border-border text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            onClick={handleAddFile}
            className="p-1 rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setIsAdding(false);
              setNewFileName("");
            }}
            className="p-1 rounded-md text-muted-foreground hover:bg-secondary transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <button
          onClick={() => setIsAdding(true)}
          className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors flex-shrink-0"
          title="Add new file"
        >
          <Plus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Add file</span>
        </button>
      )}

      {/* Cross-file summary */}
      {isMultiFile && crossFileConnections.length > 0 && (
        <div className="flex items-center gap-1.5 ml-auto pl-3 flex-shrink-0">
          <div
            className="w-4 h-[2px] rounded-full"
            style={{
              backgroundColor: "#22d3ee",
              boxShadow: "0 0 4px #22d3ee60",
            }}
          />
          <span
            className="text-[10px] font-mono"
            style={{ color: "#22d3ee" }}
          >
            {crossFileConnections.length} cross-file
          </span>
        </div>
      )}
    </div>
  );
}

export { fileColor };
