"use client";

import type { Connection, CrossFileConnection } from "@/lib/code-parser";
import { CONNECTION_LABELS } from "@/lib/code-parser";
import { FileCode, ArrowRight } from "lucide-react";

interface ConnectionTooltipProps {
  connection: Connection | CrossFileConnection | null;
}

function isCrossFile(c: Connection | CrossFileConnection): c is CrossFileConnection {
  return c.type === "cross-file" && "fromFileName" in c;
}

export function ConnectionTooltip({ connection }: ConnectionTooltipProps) {
  if (!connection) return null;

  const crossFile = isCrossFile(connection);

  return (
    <div
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 pointer-events-none"
      style={{
        animation: "fadeInUp 0.2s ease-out",
      }}
    >
      <div
        className="flex items-center gap-3 px-4 py-2.5 rounded-xl border border-border shadow-2xl"
        style={{
          backgroundColor: "oklch(0.15 0.005 270 / 0.95)",
          backdropFilter: "blur(12px)",
        }}
      >
        <div
          className="w-3 h-3 rounded-full flex-shrink-0"
          style={{
            backgroundColor: connection.color,
            boxShadow: `0 0 10px ${connection.color}60`,
          }}
        />
        <div className="flex flex-col">
          <span
            className="text-sm font-semibold font-mono"
            style={{ color: connection.color }}
          >
            {connection.fromToken.text}
          </span>
          {crossFile ? (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <FileCode className="w-3 h-3" />
              <span style={{ color: "#22d3ee" }}>{connection.fromFileName}</span>
              <ArrowRight className="w-3 h-3" />
              <span style={{ color: "#22d3ee" }}>{connection.toFileName}</span>
              <span className="ml-1">({connection.relationship})</span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              {CONNECTION_LABELS[connection.type]}
              {" | Line "}
              {connection.fromToken.line + 1}
              {" -> Line "}
              {connection.toToken.line + 1}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
