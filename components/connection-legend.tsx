"use client";

import type { Connection, ConnectionType } from "@/lib/code-parser";
import { CONNECTION_COLORS, CONNECTION_LABELS } from "@/lib/code-parser";
import { Eye, EyeOff } from "lucide-react";

interface ConnectionLegendProps {
  connections: Connection[];
  activeTypes: Set<ConnectionType>;
  onToggleType: (type: ConnectionType) => void;
  hoveredConnection: string | null;
  onHoverConnection: (id: string | null) => void;
  selectedConnection: string | null;
  onSelectConnection: (id: string | null) => void;
}

const ALL_TYPES: ConnectionType[] = [
  "function-call",
  "variable-ref",
  "import",
  "prop",
  "callback",
  "jsx-component",
  "cross-file",
];

export function ConnectionLegend({
  connections,
  activeTypes,
  onToggleType,
  hoveredConnection,
  onHoverConnection,
  selectedConnection,
  onSelectConnection,
}: ConnectionLegendProps) {
  const connectionsByType = ALL_TYPES.map((type) => ({
    type,
    label: CONNECTION_LABELS[type],
    color: CONNECTION_COLORS[type],
    count: connections.filter((c) => c.type === type).length,
    connections: connections.filter((c) => c.type === type),
  }));

  const hasConnections = connections.length > 0;

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 pt-4">
        <div className="w-2 h-2 rounded-full bg-primary" />
        <h2 className="text-sm font-semibold text-foreground tracking-wide">
          Connection Types
        </h2>
        <span className="ml-auto text-xs text-muted-foreground font-mono">
          {connections.length} total
        </span>
      </div>

      {/* Type toggles */}
      <div className="flex flex-col gap-1 px-2">
        {connectionsByType.map(({ type, label, color, count }) => {
          const isActive = activeTypes.has(type);
          return (
            <button
              key={type}
              onClick={() => onToggleType(type)}
              className="flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-all"
              style={{
                backgroundColor: isActive
                  ? `${color}10`
                  : "transparent",
                opacity: isActive ? 1 : 0.4,
              }}
            >
              <div
                className="w-3 h-3 rounded-full flex-shrink-0 transition-all"
                style={{
                  backgroundColor: color,
                  boxShadow: isActive ? `0 0 8px ${color}50` : "none",
                }}
              />
              <span
                className="text-xs font-medium flex-grow"
                style={{ color: isActive ? color : "oklch(0.6 0 0)" }}
              >
                {label}
              </span>
              <span
                className="text-xs font-mono flex-shrink-0"
                style={{
                  color: count > 0 && isActive ? color : "oklch(0.45 0 0)",
                }}
              >
                {count}
              </span>
              {isActive ? (
                <Eye
                  className="w-3.5 h-3.5 flex-shrink-0"
                  style={{ color }}
                />
              ) : (
                <EyeOff
                  className="w-3.5 h-3.5 flex-shrink-0"
                  style={{ color: "oklch(0.45 0 0)" }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Connection list */}
      {hasConnections && (
        <>
          <div className="border-t border-border mx-4" />
          <div className="flex items-center gap-2 px-4">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">
              All Connections
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-4">
            <div className="flex flex-col gap-0.5">
              {connections
                .filter((c) => activeTypes.has(c.type))
                .map((conn) => {
                  const isActive =
                    hoveredConnection === conn.id ||
                    selectedConnection === conn.id;
                  return (
                    <button
                      key={conn.id}
                      className="flex items-center gap-2 px-3 py-1.5 rounded-md text-left transition-all"
                      style={{
                        backgroundColor: isActive
                          ? `${conn.color}15`
                          : "transparent",
                      }}
                      onMouseEnter={() => onHoverConnection(conn.id)}
                      onMouseLeave={() => onHoverConnection(null)}
                      onClick={() =>
                        onSelectConnection(
                          selectedConnection === conn.id ? null : conn.id
                        )
                      }
                    >
                      <div
                        className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: conn.color }}
                      />
                      <div className="flex flex-col gap-0 min-w-0">
                        <span
                          className="text-xs font-medium truncate"
                          style={{
                            color: isActive ? conn.color : "oklch(0.8 0 0)",
                          }}
                        >
                          {conn.fromToken.text}
                        </span>
                        <span className="text-[10px] text-muted-foreground truncate">
                          {"Line "}
                          {conn.fromToken.line + 1}
                          {" -> Line "}
                          {conn.toToken.line + 1}
                        </span>
                      </div>
                      <span
                        className="text-[10px] font-mono ml-auto flex-shrink-0"
                        style={{
                          color: isActive ? conn.color : "oklch(0.5 0 0)",
                        }}
                      >
                        {CONNECTION_LABELS[conn.type]
                          .split(" ")
                          .map((w) => w[0])
                          .join("")}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </>
      )}

      {!hasConnections && (
        <div className="flex-1 flex items-center justify-center px-4">
          <p className="text-xs text-muted-foreground text-center leading-relaxed">
            Paste some code to see connections between functions, variables, imports, and more.
          </p>
        </div>
      )}
    </div>
  );
}
