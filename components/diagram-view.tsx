"use client";

import {
  useState,
  useRef,
  useCallback,
  useMemo,
} from "react";
import type {
  ParseResult,
  Connection,
  ConnectionType,
  CrossFileConnection,
  CodeFile,
  MultiFileParseResult,
} from "@/lib/code-parser";
import { CONNECTION_COLORS, CONNECTION_LABELS } from "@/lib/code-parser";
import { ZoomIn, ZoomOut, Maximize2, Move, FileCode } from "lucide-react";
import { fileColor } from "./file-tabs";

// --- Graph Types ---

interface DiagramNode {
  id: string;
  label: string;
  kind: "function" | "variable" | "import" | "component" | "unknown" | "class";
  line: number;
  x: number;
  y: number;
  width: number;
  height: number;
  connections: number;
  color: string;
  fileId?: string;
}

interface DiagramEdge {
  id: string;
  from: string;
  to: string;
  type: ConnectionType;
  color: string;
  label: string;
  isCrossFile: boolean;
  fromFileName?: string;
  toFileName?: string;
}

interface FileCluster {
  fileId: string;
  fileName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  nodeIds: string[];
}

// --- Props ---

interface DiagramViewProps {
  /** Single-file mode */
  parseResult?: ParseResult;
  /** Multi-file mode */
  multiFileResult?: MultiFileParseResult;
  files?: CodeFile[];
  activeTypes: Set<ConnectionType>;
  hoveredConnection: string | null;
  onHoverConnection: (id: string | null) => void;
  selectedConnection: string | null;
  onSelectConnection: (id: string | null) => void;
}

// --- Constants ---

const NODE_COLORS: Record<string, string> = {
  function: "#34d399",
  variable: "#60a5fa",
  import: "#fbbf24",
  component: "#fb923c",
  class: "#f472b6",
  unknown: "#94a3b8",
};

const NODE_BG: Record<string, string> = {
  function: "rgba(52, 211, 153, 0.08)",
  variable: "rgba(96, 165, 250, 0.08)",
  import: "rgba(251, 191, 36, 0.08)",
  component: "rgba(251, 146, 60, 0.08)",
  class: "rgba(244, 114, 182, 0.08)",
  unknown: "rgba(148, 163, 184, 0.08)",
};

const NODE_ICONS: Record<string, string> = {
  function: "fn",
  variable: "x",
  import: "imp",
  component: "</>",
  class: "C",
  unknown: "?",
};

// --- Graph Building ---

function buildSingleFileGraph(
  parseResult: ParseResult,
  activeTypes: Set<ConnectionType>
): { nodes: DiagramNode[]; edges: DiagramEdge[]; clusters: FileCluster[] } {
  const activeConns = parseResult.connections.filter((c) =>
    activeTypes.has(c.type)
  );

  const nodeMap = new Map<string, { name: string; kind: string; line: number; connectionCount: number }>();

  for (const conn of activeConns) {
    const fromKey = `${conn.fromToken.text}_L${conn.fromToken.line}`;
    if (!nodeMap.has(fromKey)) {
      let kind = "unknown";
      if (conn.type === "function-call" || conn.type === "callback") kind = "function";
      else if (conn.type === "variable-ref") kind = "variable";
      else if (conn.type === "import") kind = "import";
      else if (conn.type === "jsx-component") kind = "component";
      else if (conn.type === "prop") kind = "variable";
      nodeMap.set(fromKey, { name: conn.fromToken.text, kind, line: conn.fromToken.line, connectionCount: 0 });
    }
    nodeMap.get(fromKey)!.connectionCount++;

    const toKey = `${conn.toToken.text}_L${conn.toToken.line}`;
    if (!nodeMap.has(toKey)) {
      nodeMap.set(toKey, { name: conn.toToken.text, kind: "unknown", line: conn.toToken.line, connectionCount: 0 });
    }
    nodeMap.get(toKey)!.connectionCount++;
  }

  const entries = Array.from(nodeMap.entries());
  const sourceKeys = new Set<string>();
  const targetKeys = new Set<string>();
  for (const conn of activeConns) {
    sourceKeys.add(`${conn.fromToken.text}_L${conn.fromToken.line}`);
    targetKeys.add(`${conn.toToken.text}_L${conn.toToken.line}`);
  }

  const leftNodes: string[] = [];
  const centerNodes: string[] = [];
  const rightNodes: string[] = [];
  for (const [key] of entries) {
    const isSource = sourceKeys.has(key);
    const isTarget = targetKeys.has(key);
    if (isSource && !isTarget) leftNodes.push(key);
    else if (isTarget && !isSource) rightNodes.push(key);
    else centerNodes.push(key);
  }

  const sortByLine = (a: string, b: string) => (nodeMap.get(a)!.line - nodeMap.get(b)!.line);
  leftNodes.sort(sortByLine);
  centerNodes.sort(sortByLine);
  rightNodes.sort(sortByLine);

  const PADDING_X = 80;
  const PADDING_Y = 60;
  const COL_WIDTH = 260;
  const ROW_HEIGHT = 80;
  const NODE_W = 200;
  const NODE_H = 56;

  const nodes: DiagramNode[] = [];
  const placeColumn = (keys: string[], colIndex: number) => {
    keys.forEach((key, rowIndex) => {
      const info = nodeMap.get(key)!;
      const kind = info.kind as DiagramNode["kind"];
      nodes.push({
        id: key,
        label: info.name,
        kind,
        line: info.line,
        x: PADDING_X + colIndex * COL_WIDTH,
        y: PADDING_Y + rowIndex * ROW_HEIGHT,
        width: NODE_W,
        height: NODE_H,
        connections: info.connectionCount,
        color: NODE_COLORS[kind] || NODE_COLORS.unknown,
      });
    });
  };
  const columns = [leftNodes, centerNodes, rightNodes].filter((col) => col.length > 0);
  columns.forEach((col, idx) => placeColumn(col, idx));

  const edges: DiagramEdge[] = activeConns.map((conn, idx) => ({
    id: `edge_${idx}`,
    from: `${conn.fromToken.text}_L${conn.fromToken.line}`,
    to: `${conn.toToken.text}_L${conn.toToken.line}`,
    type: conn.type,
    color: conn.color,
    label: CONNECTION_LABELS[conn.type],
    isCrossFile: false,
  }));

  return { nodes, edges, clusters: [] };
}

function buildMultiFileGraph(
  multiResult: MultiFileParseResult,
  files: CodeFile[],
  activeTypes: Set<ConnectionType>
): { nodes: DiagramNode[]; edges: DiagramEdge[]; clusters: FileCluster[] } {
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const clusters: FileCluster[] = [];

  const CLUSTER_PADDING = 30;
  const CLUSTER_GAP = 60;
  const NODE_W = 190;
  const NODE_H = 50;
  const ROW_HEIGHT = 66;
  const CLUSTER_HEADER = 44;

  let clusterX = 40;

  for (const file of files) {
    const result = multiResult.files.get(file.id);
    if (!result) continue;

    const activeConns = result.connections.filter((c) => activeTypes.has(c.type));
    const color = fileColor(file.name);

    // Collect unique nodes for this file
    const nodeMap = new Map<string, { name: string; kind: string; line: number; connectionCount: number }>();

    for (const conn of activeConns) {
      const fromKey = `${file.id}::${conn.fromToken.text}_L${conn.fromToken.line}`;
      if (!nodeMap.has(fromKey)) {
        let kind = "unknown";
        if (conn.type === "function-call" || conn.type === "callback") kind = "function";
        else if (conn.type === "variable-ref") kind = "variable";
        else if (conn.type === "import") kind = "import";
        else if (conn.type === "jsx-component") kind = "component";
        else if (conn.type === "prop") kind = "variable";
        nodeMap.set(fromKey, { name: conn.fromToken.text, kind, line: conn.fromToken.line, connectionCount: 0 });
      }
      nodeMap.get(fromKey)!.connectionCount++;

      const toKey = `${file.id}::${conn.toToken.text}_L${conn.toToken.line}`;
      if (!nodeMap.has(toKey)) {
        nodeMap.set(toKey, { name: conn.toToken.text, kind: "unknown", line: conn.toToken.line, connectionCount: 0 });
      }
      nodeMap.get(toKey)!.connectionCount++;
    }

    // Also add nodes for cross-file connections involving this file
    if (activeTypes.has("cross-file")) {
      for (const xc of multiResult.crossFileConnections) {
        if (xc.fromFileId === file.id) {
          const key = `${file.id}::${xc.fromToken.text}_L${xc.fromToken.line}`;
          if (!nodeMap.has(key)) {
            nodeMap.set(key, { name: xc.fromToken.text, kind: "function", line: xc.fromToken.line, connectionCount: 0 });
          }
          nodeMap.get(key)!.connectionCount++;
        }
        if (xc.toFileId === file.id) {
          const key = `${file.id}::${xc.toToken.text}_L${xc.toToken.line}`;
          if (!nodeMap.has(key)) {
            nodeMap.set(key, { name: xc.toToken.text, kind: "unknown", line: xc.toToken.line, connectionCount: 0 });
          }
          nodeMap.get(key)!.connectionCount++;
        }
      }
    }

    const sortedKeys = Array.from(nodeMap.keys()).sort(
      (a, b) => nodeMap.get(a)!.line - nodeMap.get(b)!.line
    );

    const clusterY = 40;
    const nodeStartY = clusterY + CLUSTER_HEADER + CLUSTER_PADDING;
    const nodeCount = sortedKeys.length;
    const clusterWidth = NODE_W + CLUSTER_PADDING * 2;
    const clusterHeight = CLUSTER_HEADER + CLUSTER_PADDING * 2 + Math.max(nodeCount, 1) * ROW_HEIGHT;

    const nodeIds: string[] = [];

    sortedKeys.forEach((key, idx) => {
      const info = nodeMap.get(key)!;
      const kind = info.kind as DiagramNode["kind"];
      const nodeX = clusterX + CLUSTER_PADDING;
      const nodeY = nodeStartY + idx * ROW_HEIGHT;

      nodeIds.push(key);
      nodes.push({
        id: key,
        label: info.name,
        kind,
        line: info.line,
        x: nodeX,
        y: nodeY,
        width: NODE_W,
        height: NODE_H,
        connections: info.connectionCount,
        color: NODE_COLORS[kind] || NODE_COLORS.unknown,
        fileId: file.id,
      });
    });

    clusters.push({
      fileId: file.id,
      fileName: file.name,
      x: clusterX,
      y: clusterY,
      width: clusterWidth,
      height: clusterHeight,
      color,
      nodeIds,
    });

    // Internal edges
    let edgeIdx = edges.length;
    for (const conn of activeConns) {
      const fromKey = `${file.id}::${conn.fromToken.text}_L${conn.fromToken.line}`;
      const toKey = `${file.id}::${conn.toToken.text}_L${conn.toToken.line}`;
      edges.push({
        id: `edge_${edgeIdx++}`,
        from: fromKey,
        to: toKey,
        type: conn.type,
        color: conn.color,
        label: CONNECTION_LABELS[conn.type],
        isCrossFile: false,
      });
    }

    clusterX += clusterWidth + CLUSTER_GAP;
  }

  // Cross-file edges
  if (activeTypes.has("cross-file")) {
    let xEdgeIdx = 0;
    for (const xc of multiResult.crossFileConnections) {
      const fromKey = `${xc.fromFileId}::${xc.fromToken.text}_L${xc.fromToken.line}`;
      const toKey = `${xc.toFileId}::${xc.toToken.text}_L${xc.toToken.line}`;

      // Only add if both nodes exist
      const fromNode = nodes.find((n) => n.id === fromKey);
      const toNode = nodes.find((n) => n.id === toKey);
      if (fromNode && toNode) {
        edges.push({
          id: `xedge_${xEdgeIdx++}`,
          from: fromKey,
          to: toKey,
          type: "cross-file",
          color: CONNECTION_COLORS["cross-file"],
          label: `${xc.fromFileName} -> ${xc.toFileName}`,
          isCrossFile: true,
          fromFileName: xc.fromFileName,
          toFileName: xc.toFileName,
        });
      }
    }
  }

  return { nodes, edges, clusters };
}

// --- Component ---

export function DiagramView({
  parseResult,
  multiFileResult,
  files,
  activeTypes,
  hoveredConnection,
  onHoverConnection,
  selectedConnection,
  onSelectConnection,
}: DiagramViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  const isMultiFile = !!multiFileResult && !!files && files.length > 1;

  const { nodes, edges, clusters } = useMemo(() => {
    if (isMultiFile && multiFileResult && files) {
      return buildMultiFileGraph(multiFileResult, files, activeTypes);
    }
    if (parseResult) {
      return buildSingleFileGraph(parseResult, activeTypes);
    }
    return { nodes: [], edges: [], clusters: [] };
  }, [parseResult, multiFileResult, files, activeTypes, isMultiFile]);

  const svgBounds = useMemo(() => {
    if (nodes.length === 0 && clusters.length === 0) return { width: 800, height: 600 };
    const allX = [...nodes.map((n) => n.x + n.width), ...clusters.map((c) => c.x + c.width)];
    const allY = [...nodes.map((n) => n.y + n.height), ...clusters.map((c) => c.y + c.height)];
    const maxX = Math.max(...allX, 600) + 120;
    const maxY = Math.max(...allY, 400) + 120;
    return { width: maxX, height: maxY };
  }, [nodes, clusters]);

  const handleZoomIn = useCallback(() => setZoom((z) => Math.min(z + 0.15, 3)), []);
  const handleZoomOut = useCallback(() => setZoom((z) => Math.max(z - 0.15, 0.3)), []);
  const handleFitView = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) {
      setPan({ x: e.clientX - panStart.x, y: e.clientY - panStart.y });
    }
  }, [isPanning, panStart]);

  const handleMouseUp = useCallback(() => setIsPanning(false), []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((z) => Math.max(0.3, Math.min(3, z + delta)));
  }, []);

  const activeNodeEdges = useMemo(() => {
    const active = selectedNode || hoveredNode;
    if (!active) return new Set<string>();
    return new Set(edges.filter((e) => e.from === active || e.to === active).map((e) => e.id));
  }, [selectedNode, hoveredNode, edges]);

  const activeNodeConnectedNodes = useMemo(() => {
    const active = selectedNode || hoveredNode;
    if (!active) return new Set<string>();
    const connected = new Set<string>();
    connected.add(active);
    for (const edge of edges) {
      if (edge.from === active) connected.add(edge.to);
      if (edge.to === active) connected.add(edge.from);
    }
    return connected;
  }, [selectedNode, hoveredNode, edges]);

  const hasActiveNode = hoveredNode !== null || selectedNode !== null;

  // --- Render Helpers ---

  const renderCluster = useCallback((cluster: FileCluster) => {
    return (
      <g key={`cluster_${cluster.fileId}`}>
        {/* Cluster background */}
        <rect
          x={cluster.x}
          y={cluster.y}
          width={cluster.width}
          height={cluster.height}
          rx={16}
          fill={`${cluster.color}08`}
          stroke={`${cluster.color}25`}
          strokeWidth={1.5}
          strokeDasharray="6 3"
        />
        {/* Header bar */}
        <rect
          x={cluster.x}
          y={cluster.y}
          width={cluster.width}
          height={42}
          rx={16}
          fill={`${cluster.color}12`}
        />
        {/* Clip bottom corners of header */}
        <rect
          x={cluster.x}
          y={cluster.y + 26}
          width={cluster.width}
          height={16}
          fill={`${cluster.color}12`}
        />
        {/* File icon */}
        <g transform={`translate(${cluster.x + 14}, ${cluster.y + 13})`}>
          <rect width={14} height={16} rx={2} fill={cluster.color} opacity={0.3} />
          <text
            x={7}
            y={12}
            textAnchor="middle"
            fill={cluster.color}
            fontSize={8}
            fontFamily="var(--font-mono), monospace"
            fontWeight={700}
          >
            {"<>"}
          </text>
        </g>
        {/* File name */}
        <text
          x={cluster.x + 36}
          y={cluster.y + 26}
          fill={cluster.color}
          fontSize={12}
          fontFamily="var(--font-mono), monospace"
          fontWeight={700}
        >
          {cluster.fileName.length > 22
            ? cluster.fileName.slice(0, 20) + "..."
            : cluster.fileName}
        </text>
        {/* Connection count */}
        <text
          x={cluster.x + cluster.width - 14}
          y={cluster.y + 26}
          textAnchor="end"
          fill={cluster.color}
          fontSize={10}
          fontFamily="var(--font-mono), monospace"
          fontWeight={500}
          opacity={0.5}
        >
          {cluster.nodeIds.length} nodes
        </text>
      </g>
    );
  }, []);

  const renderEdge = useCallback(
    (edge: DiagramEdge) => {
      const fromNode = nodes.find((n) => n.id === edge.from);
      const toNode = nodes.find((n) => n.id === edge.to);
      if (!fromNode || !toNode) return null;

      const fromX = fromNode.x + fromNode.width;
      const fromY = fromNode.y + fromNode.height / 2;
      const toX = toNode.x;
      const toY = toNode.y + toNode.height / 2;

      const dx = Math.abs(toX - fromX);
      const cpOffset = Math.max(dx * 0.5, 60);

      let cp1x = fromX + cpOffset;
      let cp1y = fromY;
      let cp2x = toX - cpOffset;
      let cp2y = toY;

      if (toX <= fromX) {
        const midY = (fromY + toY) / 2;
        const loopOffset = 40;
        cp1x = fromX + loopOffset;
        cp1y = midY;
        cp2x = toX - loopOffset;
        cp2y = midY;
      }

      const path = `M ${fromX} ${fromY} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${toX} ${toY}`;

      const isHighlighted = hoveredEdge === edge.id || activeNodeEdges.has(edge.id);
      const isDimmed = (hoveredEdge !== null && hoveredEdge !== edge.id && !activeNodeEdges.has(edge.id)) ||
                       (hasActiveNode && !activeNodeEdges.has(edge.id));

      const opacity = isHighlighted ? 1 : isDimmed ? 0.1 : 0.5;
      const strokeWidth = isHighlighted ? (edge.isCrossFile ? 3 : 2.5) : (edge.isCrossFile ? 2 : 1.5);

      const arrowSize = 8;
      const angle = Math.atan2(toY - cp2y, toX - cp2x);
      const ax1 = toX - arrowSize * Math.cos(angle - Math.PI / 6);
      const ay1 = toY - arrowSize * Math.sin(angle - Math.PI / 6);
      const ax2 = toX - arrowSize * Math.cos(angle + Math.PI / 6);
      const ay2 = toY - arrowSize * Math.sin(angle + Math.PI / 6);

      return (
        <g
          key={edge.id}
          onMouseEnter={() => setHoveredEdge(edge.id)}
          onMouseLeave={() => setHoveredEdge(null)}
          style={{ cursor: "pointer" }}
        >
          <path d={path} fill="none" stroke="transparent" strokeWidth={14} />
          <path
            d={path}
            fill="none"
            stroke={edge.color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={edge.isCrossFile ? "8 4" : "none"}
            opacity={opacity}
            style={{
              transition: "opacity 0.2s, stroke-width 0.2s",
              filter: isHighlighted ? `drop-shadow(0 0 8px ${edge.color}80)` : "none",
            }}
          />
          <polygon
            points={`${toX},${toY} ${ax1},${ay1} ${ax2},${ay2}`}
            fill={edge.color}
            opacity={opacity}
            style={{ transition: "opacity 0.2s" }}
          />
          {/* Midpoint label on hover */}
          {isHighlighted && (
            <g>
              <rect
                x={(fromX + toX) / 2 - 60}
                y={(fromY + toY) / 2 - 14}
                width={120}
                height={26}
                rx={8}
                fill="rgba(0,0,0,0.9)"
                stroke={edge.color}
                strokeWidth={1}
              />
              <text
                x={(fromX + toX) / 2}
                y={(fromY + toY) / 2 + 2}
                textAnchor="middle"
                fill={edge.color}
                fontSize={10}
                fontFamily="var(--font-mono), monospace"
                fontWeight={600}
              >
                {edge.isCrossFile ? `${edge.fromFileName} -> ${edge.toFileName}` : edge.label}
              </text>
            </g>
          )}
        </g>
      );
    },
    [nodes, hoveredEdge, activeNodeEdges, hasActiveNode]
  );

  const renderNode = useCallback(
    (node: DiagramNode) => {
      const isHovered = hoveredNode === node.id;
      const isSelected = selectedNode === node.id;
      const isHighlighted = isHovered || isSelected || activeNodeConnectedNodes.has(node.id);
      const isDimmed = hasActiveNode && !activeNodeConnectedNodes.has(node.id);

      const opacity = isDimmed ? 0.2 : 1;
      const kind = node.kind;
      const borderColor = isHighlighted ? node.color : "rgba(255,255,255,0.08)";
      const bgColor = isHighlighted
        ? (NODE_BG[kind] || NODE_BG.unknown).replace("0.08", "0.18")
        : (NODE_BG[kind] || NODE_BG.unknown);

      return (
        <g
          key={node.id}
          onMouseEnter={() => setHoveredNode(node.id)}
          onMouseLeave={() => setHoveredNode(null)}
          onClick={(e) => {
            e.stopPropagation();
            setSelectedNode(selectedNode === node.id ? null : node.id);
          }}
          style={{ cursor: "pointer", opacity, transition: "opacity 0.2s" }}
        >
          {isHighlighted && (
            <rect
              x={node.x - 3}
              y={node.y - 3}
              width={node.width + 6}
              height={node.height + 6}
              rx={14}
              fill="none"
              stroke={node.color}
              strokeWidth={1}
              opacity={0.3}
              style={{ filter: `drop-shadow(0 0 12px ${node.color}40)` }}
            />
          )}
          <rect
            x={node.x}
            y={node.y}
            width={node.width}
            height={node.height}
            rx={12}
            fill={bgColor}
            stroke={borderColor}
            strokeWidth={isHighlighted ? 1.5 : 1}
            style={{ transition: "stroke 0.2s" }}
          />
          {/* Kind badge */}
          <rect
            x={node.x + 8}
            y={node.y + 8}
            width={28}
            height={18}
            rx={6}
            fill={node.color}
            opacity={0.15}
          />
          <text
            x={node.x + 22}
            y={node.y + 20}
            textAnchor="middle"
            fill={node.color}
            fontSize={9}
            fontFamily="var(--font-mono), monospace"
            fontWeight={700}
          >
            {NODE_ICONS[kind] || "?"}
          </text>
          {/* Label */}
          <text
            x={node.x + 42}
            y={node.y + 21}
            fill={isHighlighted ? node.color : "rgba(238,238,238,0.9)"}
            fontSize={12}
            fontFamily="var(--font-mono), monospace"
            fontWeight={isHighlighted ? 700 : 500}
            style={{ transition: "fill 0.2s" }}
          >
            {node.label.length > 16 ? node.label.slice(0, 14) + "..." : node.label}
          </text>
          {/* Line number */}
          <text
            x={node.x + 42}
            y={node.y + 38}
            fill="rgba(160,160,180,0.6)"
            fontSize={9}
            fontFamily="var(--font-mono), monospace"
          >
            {`Line ${node.line + 1}`}
          </text>
          {/* Connection count */}
          <rect
            x={node.x + node.width - 34}
            y={node.y + 8}
            width={22}
            height={16}
            rx={8}
            fill={node.color}
            opacity={0.12}
          />
          <text
            x={node.x + node.width - 23}
            y={node.y + 20}
            textAnchor="middle"
            fill={node.color}
            fontSize={9}
            fontFamily="var(--font-mono), monospace"
            fontWeight={600}
            opacity={0.8}
          >
            {node.connections}
          </text>
        </g>
      );
    },
    [hoveredNode, selectedNode, activeNodeConnectedNodes, hasActiveNode]
  );

  // --- Stats ---
  const crossFileEdges = edges.filter((e) => e.isCrossFile).length;
  const internalEdges = edges.length - crossFileEdges;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{nodes.length}</span>
          <span>nodes</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono">{internalEdges}</span>
          <span>edges</span>
        </div>
        {isMultiFile && crossFileEdges > 0 && (
          <div className="flex items-center gap-1.5 text-xs" style={{ color: "#22d3ee" }}>
            <span className="font-mono">{crossFileEdges}</span>
            <span>cross-file</span>
          </div>
        )}
        {isMultiFile && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <FileCode className="w-3.5 h-3.5" />
            <span className="font-mono">{clusters.length}</span>
            <span>files</span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button onClick={handleZoomOut} className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground" title="Zoom out">
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-mono text-muted-foreground w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button onClick={handleZoomIn} className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground" title="Zoom in">
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button onClick={handleFitView} className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground" title="Fit to view">
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/50">
          <Move className="w-3 h-3" />
          <span>Drag to pan</span>
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="flex-1 overflow-hidden relative"
        style={{ cursor: isPanning ? "grabbing" : "grab", backgroundColor: "oklch(0.11 0.005 270)" }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onClick={() => setSelectedNode(null)}
      >
        {/* Grid background */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <pattern id="grid-multi" width={40 * zoom} height={40 * zoom} patternUnits="userSpaceOnUse" x={pan.x % (40 * zoom)} y={pan.y % (40 * zoom)}>
              <circle cx={1} cy={1} r={0.8} fill="rgba(255,255,255,0.04)" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid-multi)" />
        </svg>

        {nodes.length === 0 ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-muted-foreground gap-3">
            <div className="w-16 h-16 rounded-2xl border border-border flex items-center justify-center" style={{ backgroundColor: "rgba(255,255,255,0.02)" }}>
              <Move className="w-6 h-6 text-muted-foreground/40" />
            </div>
            <p className="text-sm">No connections to diagram</p>
            <p className="text-xs text-muted-foreground/60">Enable connection types or load a sample project</p>
          </div>
        ) : (
          <svg
            className="absolute top-0 left-0"
            width={svgBounds.width * zoom + Math.abs(pan.x) + 200}
            height={svgBounds.height * zoom + Math.abs(pan.y) + 200}
            style={{ overflow: "visible" }}
          >
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              {/* File clusters behind everything */}
              {clusters.map(renderCluster)}
              {/* Edges behind nodes */}
              {edges.map(renderEdge)}
              {/* Nodes on top */}
              {nodes.map(renderNode)}
            </g>
          </svg>
        )}
      </div>

      {/* Bottom legend */}
      <div className="flex items-center gap-3 px-4 py-2 border-t border-border flex-shrink-0 overflow-x-auto">
        {(
          [
            "function-call",
            "variable-ref",
            "import",
            "prop",
            "callback",
            "jsx-component",
            "cross-file",
          ] as ConnectionType[]
        ).map((type) => {
          const color = CONNECTION_COLORS[type];
          const count = edges.filter((e) => e.type === type).length;
          if (count === 0) return null;
          return (
            <div key={type} className="flex items-center gap-1.5 text-[10px] flex-shrink-0">
              <div
                className="w-5 h-[2px] rounded-full"
                style={{
                  backgroundColor: color,
                  ...(type === "cross-file" ? { backgroundImage: `repeating-linear-gradient(90deg, ${color} 0, ${color} 4px, transparent 4px, transparent 8px)`, backgroundColor: "transparent" } : {}),
                }}
              />
              <span style={{ color }}>{CONNECTION_LABELS[type]}</span>
              <span className="font-mono" style={{ color, opacity: 0.6 }}>{count}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
