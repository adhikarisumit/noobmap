"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import type {
  ParseResult,
  Connection,
  ConnectionType,
  CodeToken,
} from "@/lib/code-parser";

interface CodeViewerProps {
  parseResult: ParseResult;
  activeTypes: Set<ConnectionType>;
  hoveredConnection: string | null;
  onHoverConnection: (id: string | null) => void;
  selectedConnection: string | null;
  onSelectConnection: (id: string | null) => void;
}

const TOKEN_COLORS: Record<CodeToken["type"], string> = {
  keyword: "#c792ea",
  string: "#c3e88d",
  number: "#f78c6c",
  comment: "#546e7a",
  identifier: "#eeffff",
  operator: "#89ddff",
  punctuation: "#89ddff",
  "jsx-tag": "#f07178",
  type: "#ffcb6b",
  plain: "#eeffff",
};

const LINE_HEIGHT = 24;
const CHAR_WIDTH = 8.43;
const LEFT_GUTTER = 52;
const CODE_PADDING_TOP = 16;
const CODE_PADDING_LEFT = 16;

export function CodeViewer({
  parseResult,
  activeTypes,
  hoveredConnection,
  onHoverConnection,
  selectedConnection,
  onSelectConnection,
}: CodeViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  const activeConnections = useMemo(() => {
    return parseResult.connections.filter((c) => activeTypes.has(c.type));
  }, [parseResult.connections, activeTypes]);

  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        const { scrollWidth, scrollHeight } = containerRef.current;
        setDimensions({
          width: Math.max(scrollWidth, containerRef.current.clientWidth),
          height: Math.max(scrollHeight, containerRef.current.clientHeight),
        });
      }
    };

    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [parseResult]);

  const getTokenPosition = useCallback(
    (token: CodeToken) => {
      const x =
        LEFT_GUTTER + CODE_PADDING_LEFT + token.col * CHAR_WIDTH;
      const y = CODE_PADDING_TOP + token.line * LINE_HEIGHT + LINE_HEIGHT / 2;
      const width = token.text.length * CHAR_WIDTH;
      return { x, y, width };
    },
    []
  );

  const renderConnectionLine = useCallback(
    (conn: Connection) => {
      const from = getTokenPosition(conn.fromToken);
      const to = getTokenPosition(conn.toToken);

      const isHovered = hoveredConnection === conn.id;
      const isSelected = selectedConnection === conn.id;
      const hasActiveHover = hoveredConnection !== null;
      const hasActiveSelection = selectedConnection !== null;

      const isHighlighted = isHovered || isSelected;
      const isDimmed =
        (hasActiveHover && !isHovered) ||
        (hasActiveSelection && !isSelected && !hasActiveHover);

      const opacity = isHighlighted ? 1 : isDimmed ? 0.08 : 0.35;
      const strokeWidth = isHighlighted ? 2.5 : 1.5;

      // Draw a curved line from the source to the destination
      const fromCenterX = from.x + from.width / 2;
      const toCenterX = to.x + to.width / 2;
      const fromY = from.y;
      const toY = to.y;

      // Calculate the curve offset based on distance
      const dy = Math.abs(toY - fromY);
      const dx = Math.abs(toCenterX - fromCenterX);
      const curveOffset = Math.min(Math.max(dy * 0.3, 30), 120);

      // Use cubic bezier for smooth curves
      const midY = (fromY + toY) / 2;

      let path: string;

      if (Math.abs(fromY - toY) < LINE_HEIGHT * 1.5) {
        // Same line or adjacent line - draw an arc
        const arcOffset = 20 + Math.abs(fromCenterX - toCenterX) * 0.1;
        path = `M ${fromCenterX} ${fromY} Q ${(fromCenterX + toCenterX) / 2} ${fromY - arcOffset} ${toCenterX} ${toY}`;
      } else {
        // Multi-line connection - use a side curve
        const sideOffset =
          fromCenterX < toCenterX ? -curveOffset : curveOffset;
        path = `M ${fromCenterX} ${fromY} C ${fromCenterX + sideOffset} ${midY}, ${toCenterX + sideOffset} ${midY}, ${toCenterX} ${toY}`;
      }

      return (
        <g
          key={conn.id}
          onMouseEnter={() => onHoverConnection(conn.id)}
          onMouseLeave={() => onHoverConnection(null)}
          onClick={(e) => {
            e.stopPropagation();
            onSelectConnection(isSelected ? null : conn.id);
          }}
          style={{ cursor: "pointer" }}
        >
          {/* Invisible wider path for easier hover */}
          <path
            d={path}
            fill="none"
            stroke="transparent"
            strokeWidth={12}
          />
          {/* Visible connection line */}
          <path
            d={path}
            fill="none"
            stroke={conn.color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            opacity={opacity}
            style={{
              transition: "opacity 0.2s ease, stroke-width 0.2s ease",
              filter: isHighlighted
                ? `drop-shadow(0 0 6px ${conn.color})`
                : "none",
            }}
          />
          {/* Endpoint dots */}
          <circle
            cx={fromCenterX}
            cy={fromY}
            r={isHighlighted ? 4 : 3}
            fill={conn.color}
            opacity={opacity}
            style={{ transition: "opacity 0.2s ease, r 0.2s ease" }}
          />
          <circle
            cx={toCenterX}
            cy={toY}
            r={isHighlighted ? 4 : 3}
            fill={conn.color}
            opacity={opacity}
            style={{ transition: "opacity 0.2s ease, r 0.2s ease" }}
          />
          {/* Arrow on destination */}
          {isHighlighted && (
            <g
              transform={`translate(${toCenterX}, ${toY})`}
              opacity={0.9}
            >
              <circle r={6} fill={conn.color} opacity={0.3} />
            </g>
          )}
        </g>
      );
    },
    [
      getTokenPosition,
      hoveredConnection,
      selectedConnection,
      onHoverConnection,
      onSelectConnection,
    ]
  );

  const highlightedTokenIds = useMemo(() => {
    const ids = new Set<string>();
    const activeConn = hoveredConnection || selectedConnection;
    if (activeConn) {
      const conn = activeConnections.find((c) => c.id === activeConn);
      if (conn) {
        ids.add(conn.fromToken.id);
        ids.add(conn.toToken.id);
      }
    }
    return ids;
  }, [hoveredConnection, selectedConnection, activeConnections]);

  const highlightColor = useMemo(() => {
    const activeConn = hoveredConnection || selectedConnection;
    if (activeConn) {
      const conn = activeConnections.find((c) => c.id === activeConn);
      if (conn) return conn.color;
    }
    return null;
  }, [hoveredConnection, selectedConnection, activeConnections]);

  return (
    <div
      ref={containerRef}
      className="relative overflow-auto h-full font-mono text-sm"
      onClick={() => onSelectConnection(null)}
      style={{ minHeight: "400px" }}
    >
      {/* Line numbers and code */}
      <div
        className="relative"
        style={{
          minWidth: "fit-content",
          paddingTop: CODE_PADDING_TOP,
          paddingBottom: CODE_PADDING_TOP,
        }}
      >
        {parseResult.tokens.map((lineTokens, lineIdx) => (
          <div
            key={lineIdx}
            className="flex"
            style={{ height: LINE_HEIGHT, lineHeight: `${LINE_HEIGHT}px` }}
          >
            {/* Line number */}
            <div
              className="flex-shrink-0 text-right pr-4 select-none"
              style={{
                width: LEFT_GUTTER,
                color: "oklch(0.45 0.01 270)",
                fontSize: "12px",
              }}
            >
              {lineIdx + 1}
            </div>
            {/* Code tokens */}
            <div
              className="flex-grow relative"
              style={{ paddingLeft: CODE_PADDING_LEFT }}
            >
              {lineTokens.map((token) => {
                const isHighlighted = highlightedTokenIds.has(token.id);
                return (
                  <span
                    key={token.id}
                    data-token-id={token.id}
                    className="relative"
                    style={{
                      color: isHighlighted
                        ? highlightColor || TOKEN_COLORS[token.type]
                        : TOKEN_COLORS[token.type],
                      backgroundColor: isHighlighted
                        ? `${highlightColor}18`
                        : "transparent",
                      borderRadius: isHighlighted ? "3px" : "0",
                      fontWeight:
                        isHighlighted && token.type !== "plain"
                          ? 700
                          : token.type === "keyword"
                            ? 600
                            : 400,
                      transition:
                        "color 0.2s ease, background-color 0.2s ease",
                      whiteSpace: "pre",
                    }}
                  >
                    {token.text}
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* SVG overlay for connection lines */}
      <svg
        ref={svgRef}
        className="absolute top-0 left-0 pointer-events-none"
        style={{
          width: Math.max(dimensions.width, 800),
          height: Math.max(
            parseResult.lines.length * LINE_HEIGHT +
              CODE_PADDING_TOP * 2,
            dimensions.height
          ),
          zIndex: 10,
        }}
      >
        <g style={{ pointerEvents: "auto" }}>
          {activeConnections.map(renderConnectionLine)}
        </g>
      </svg>
    </div>
  );
}
