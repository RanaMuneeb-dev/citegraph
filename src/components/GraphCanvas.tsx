import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  GitBranch,
  Link2,
  Lock,
  Maximize2,
  Minus,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Unlock,
} from 'lucide-react';
import type {
  ClaimNode,
  GraphEdge,
  GraphFilter,
  GraphNode,
  SelectedItem,
} from '../types/graph';

export type LayoutMode = 'force' | 'radial' | 'frozen';

interface GraphCanvasProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  filter: GraphFilter;
  selectedItem: SelectedItem;
  highlightedNodeIds: string[];
  highlightedEdgeIds: string[];
  focusNodeRequest: { nodeId: string; seq: number } | null;
  onSelect: (item: SelectedItem) => void;
  onClearHighlights: () => void;
  onFocusNeighborhood: (nodeId: string) => void;
  onAskAgentAboutNode: (node: GraphNode) => void;
  onTracePath: (sourceId: string, targetId: string) => Promise<void>;
  onCreateClaimLink: (params: {
    sourceClaimId: string;
    targetClaimId: string;
    type: 'SUPPORTS' | 'CONTRADICTS';
    rationale: string;
  }) => Promise<void>;
}

interface SimNode {
  node: GraphNode;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  halfW: number;
  halfH: number;
  hasConflict: boolean;
  pinned: boolean;
  radialX: number;
  radialY: number;
}

interface SimEdge {
  edge: GraphEdge;
  source: SimNode;
  target: SimNode;
}

interface HoverTooltipState {
  x: number;
  y: number;
  badge: string;
  badgeColor: string;
  title: string;
  subtitle: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  simNode: SimNode;
}

interface PendingLinkConfirm {
  sourceClaim: ClaimNode;
  targetClaim: ClaimNode;
  x: number;
  y: number;
}

function getEdgeControlPoint(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  curveOffset: number
): { cx: number; cy: number } {
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const dx = tx - sx;
  const dy = ty - sy;
  const len = Math.max(1, Math.hypot(dx, dy));
  return {
    cx: mx - (dy / len) * curveOffset,
    cy: my + (dx / len) * curveOffset,
  };
}

function pointToQuadCurveDistance(
  px: number,
  py: number,
  sx: number,
  sy: number,
  cx: number,
  cy: number,
  tx: number,
  ty: number
): number {
  let minDist = Infinity;
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1 - t;
    const qx = inv * inv * sx + 2 * inv * t * cx + t * t * tx;
    const qy = inv * inv * sy + 2 * inv * t * cy + t * t * ty;
    const d = Math.hypot(px - qx, py - qy);
    if (d < minDist) minDist = d;
  }
  return minDist;
}

function getTargetEdgeAttach(
  fromX: number,
  fromY: number,
  target: SimNode
): { ax: number; ay: number } {
  const dx = target.x - fromX;
  const dy = target.y - fromY;
  const dist = Math.max(1, Math.hypot(dx, dy));
  if (target.node.label === 'Document') {
    const ux = dx / dist;
    const uy = dy / dist;
    const tx = Math.abs(ux) > 0.001 ? (target.halfW + 4) / Math.abs(ux) : Infinity;
    const ty = Math.abs(uy) > 0.001 ? (target.halfH + 4) / Math.abs(uy) : Infinity;
    const offset = Math.min(tx, ty);
    return {
      ax: target.x - ux * offset,
      ay: target.y - uy * offset,
    };
  }
  const offset = target.radius + 5;
  return {
    ax: target.x - (dx / dist) * offset,
    ay: target.y - (dy / dist) * offset,
  };
}

function drawHexagon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 3) * i - Math.PI / 6;
    const vx = x + r * Math.cos(angle);
    const vy = y + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
}

export const GraphCanvas: React.FC<GraphCanvasProps> = ({
  nodes,
  edges,
  filter,
  selectedItem,
  highlightedNodeIds,
  highlightedEdgeIds,
  focusNodeRequest,
  onSelect,
  onClearHighlights,
  onFocusNeighborhood,
  onAskAgentAboutNode,
  onTracePath,
  onCreateClaimLink,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [layoutMode, setLayoutMode] = useState<LayoutMode>('force');
  const [showClaims, setShowClaims] = useState(true);
  const [showConcepts, setShowConcepts] = useState(true);
  const [showChunks, setShowChunks] = useState(false);

  const [tooltip, setTooltip] = useState<HoverTooltipState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [linkingSourceClaim, setLinkingSourceClaim] = useState<ClaimNode | null>(null);
  const [tracingSourceNode, setTracingSourceNode] = useState<GraphNode | null>(null);
  const [pendingLinkConfirm, setPendingLinkConfirm] = useState<PendingLinkConfirm | null>(null);
  const [linkType, setLinkType] = useState<'CONTRADICTS' | 'SUPPORTS'>('CONTRADICTS');
  const [linkRationale, setLinkRationale] = useState('');
  const [savingLink, setSavingLink] = useState(false);

  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [cursorStyle, setCursorStyle] = useState<'grab' | 'grabbing' | 'pointer' | 'crosshair'>('grab');
  const [zoomDisplay, setZoomDisplay] = useState(92);

  const cameraRef = useRef({
    x: 0,
    y: 0,
    scale: 0.92,
    targetX: null as number | null,
    targetY: null as number | null,
    targetScale: null as number | null,
  });

  const simRef = useRef<{
    nodes: SimNode[];
    edges: SimEdge[];
    nodeById: Map<string, SimNode>;
  }>({ nodes: [], edges: [], nodeById: new Map() });

  const interactionRef = useRef<{
    draggingNode: SimNode | null;
    panning: boolean;
    lastMouseX: number;
    lastMouseY: number;
    worldMouseX: number;
    worldMouseY: number;
    dragMoved: boolean;
    hoveredNodeId: string | null;
    hoveredEdgeId: string | null;
  }>({
    draggingNode: null,
    panning: false,
    lastMouseX: 0,
    lastMouseY: 0,
    worldMouseX: 0,
    worldMouseY: 0,
    dragMoved: false,
    hoveredNodeId: null,
    hoveredEdgeId: null,
  });

  const conflictDocIds = useMemo(() => {
    const docIds = new Set<string>();
    const claimDocMap = new Map<string, string>();
    for (const n of nodes) {
      if (n.label === 'Claim') claimDocMap.set(n.id, n.documentId);
    }
    for (const e of edges) {
      if (e.type === 'CONTRADICTS') {
        const sDoc = claimDocMap.get(e.source);
        const tDoc = claimDocMap.get(e.target);
        if (sDoc) docIds.add(sDoc);
        if (tDoc) docIds.add(tDoc);
      }
    }
    return docIds;
  }, [nodes, edges]);

  const filteredGraph = useMemo(() => {
    let baseNodes = nodes;
    let baseEdges = edges;

    if (filter === 'contradictions') {
      const contraEdges = edges.filter((e) => e.type === 'CONTRADICTS');
      const claimIds = new Set<string>();
      contraEdges.forEach((e) => {
        claimIds.add(e.source);
        claimIds.add(e.target);
      });

      const includedNodeIds = new Set<string>(claimIds);
      const includedEdgeIds = new Set<string>(contraEdges.map((e) => e.id));

      for (const edge of edges) {
        if (edge.type === 'ASSERTS' && claimIds.has(edge.target)) {
          includedNodeIds.add(edge.source);
          includedEdgeIds.add(edge.id);
        }
      }
      for (const edge of edges) {
        if (edge.type === 'HAS_CHUNK' && includedNodeIds.has(edge.target)) {
          includedNodeIds.add(edge.source);
          includedEdgeIds.add(edge.id);
        }
      }

      baseNodes = nodes.filter((n) => includedNodeIds.has(n.id));
      baseEdges = edges.filter((e) => includedEdgeIds.has(e.id));
    } else if (filter === 'citations') {
      const citationEdges = edges.filter(
        (e) => e.type === 'CITES' || e.type === 'SUPPORTS' || e.type === 'CONTRADICTS'
      );
      const docAndClaimIds = new Set<string>();
      nodes.forEach((n) => {
        if (n.label === 'Document') docAndClaimIds.add(n.id);
      });
      citationEdges.forEach((e) => {
        docAndClaimIds.add(e.source);
        docAndClaimIds.add(e.target);
      });

      const includedNodeIds = new Set<string>(docAndClaimIds);
      const includedEdgeIds = new Set<string>(citationEdges.map((e) => e.id));
      for (const edge of edges) {
        if (edge.type === 'ASSERTS' && docAndClaimIds.has(edge.target)) {
          includedNodeIds.add(edge.source);
          includedEdgeIds.add(edge.id);
        }
      }
      for (const edge of edges) {
        if (edge.type === 'HAS_CHUNK' && includedNodeIds.has(edge.target)) {
          includedNodeIds.add(edge.source);
          includedEdgeIds.add(edge.id);
        }
      }

      baseNodes = nodes.filter((n) => includedNodeIds.has(n.id));
      baseEdges = edges.filter((e) => includedEdgeIds.has(e.id));
    }

    const hlSet = new Set(highlightedNodeIds);
    const selectedId = selectedItem?.kind === 'node' ? selectedItem.node.id : null;

    const visibleNodes = baseNodes.filter((n) => {
      if (n.id === selectedId) return true;
      if (n.label === 'Claim' && !showClaims) return false;
      if (n.label === 'Concept' && !showConcepts) return false;
      if (n.label === 'Chunk' && !showChunks) return false;
      return true;
    });

    const visibleNodeIds = new Set(visibleNodes.map((n) => n.id));
    const chunkToDoc = new Map<string, string>();
    for (const n of baseNodes) {
      if (n.label === 'Chunk') chunkToDoc.set(n.id, n.documentId);
    }

    const projectedEdges: GraphEdge[] = [];
    const seenPairs = new Set<string>();

    for (const edge of baseEdges) {
      if (visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target)) {
        projectedEdges.push(edge);
        continue;
      }
      if (!showChunks) {
        const srcDoc = chunkToDoc.get(edge.source);
        if (srcDoc && visibleNodeIds.has(srcDoc) && visibleNodeIds.has(edge.target)) {
          const key = `${srcDoc}::${edge.type}::${edge.target}`;
          if (!seenPairs.has(key)) {
            seenPairs.add(key);
            projectedEdges.push({
              ...edge,
              source: srcDoc,
              id:
                hlSet.has(edge.source) || highlightedEdgeIds.includes(edge.id)
                  ? edge.id
                  : `proj-${key}`,
            });
          }
        }
      }
    }

    return { nodes: visibleNodes, edges: projectedEdges };
  }, [
    nodes,
    edges,
    filter,
    showClaims,
    showConcepts,
    showChunks,
    selectedItem,
    highlightedNodeIds,
    highlightedEdgeIds,
  ]);

  // Smooth pan-and-zoom when requested externally (sidebar, matrix, citation click)
  useEffect(() => {
    if (!focusNodeRequest) return;
    const sn = simRef.current.nodeById.get(focusNodeRequest.nodeId);
    if (!sn) return;
    cameraRef.current.targetX = -sn.x;
    cameraRef.current.targetY = -sn.y;
    cameraRef.current.targetScale = Math.max(1.05, cameraRef.current.scale);
  }, [focusNodeRequest]);

  useEffect(() => {
    const prevById = simRef.current.nodeById;
    const nextById = new Map<string, SimNode>();
    const pinnedSet = new Set(pinnedIds);

    const docs = filteredGraph.nodes.filter((n) => n.label === 'Document');
    const claims = filteredGraph.nodes.filter((n) => n.label === 'Claim');
    const concepts = filteredGraph.nodes.filter((n) => n.label === 'Concept');
    const chunks = filteredGraph.nodes.filter((n) => n.label === 'Chunk');

    const docAngles = new Map<string, number>();
    docs.forEach((d, idx) => {
      docAngles.set(d.id, (idx / Math.max(1, docs.length)) * Math.PI * 2 - Math.PI / 2);
    });

    const radialPos = new Map<string, { x: number; y: number }>();
    docs.forEach((d, idx) => {
      const a = (idx / Math.max(1, docs.length)) * Math.PI * 2 - Math.PI / 2;
      radialPos.set(d.id, { x: Math.cos(a) * 310, y: Math.sin(a) * 230 });
    });
    claims.forEach((cl, idx) => {
      const a = (idx / Math.max(1, claims.length)) * Math.PI * 2 - Math.PI / 2;
      radialPos.set(cl.id, { x: Math.cos(a) * 180, y: Math.sin(a) * 135 });
    });
    concepts.forEach((co, idx) => {
      const a = (idx / Math.max(1, concepts.length)) * Math.PI * 2;
      radialPos.set(co.id, { x: Math.cos(a) * 78, y: Math.sin(a) * 65 });
    });
    chunks.forEach((ch, idx) => {
      const a = (idx / Math.max(1, chunks.length)) * Math.PI * 2;
      radialPos.set(ch.id, { x: Math.cos(a) * 245, y: Math.sin(a) * 180 });
    });

    const simNodes: SimNode[] = filteredGraph.nodes.map((node, idx) => {
      const existing = prevById.get(node.id);
      const rp = radialPos.get(node.id) ?? { x: 0, y: 0 };
      let x = existing?.x ?? rp.x;
      let y = existing?.y ?? rp.y;

      if (!existing) {
        if (node.label === 'Document') {
          const angle = docAngles.get(node.id) ?? idx * 1.1;
          x = Math.cos(angle) * 290;
          y = Math.sin(angle) * 210;
        } else if (node.label === 'Claim' || node.label === 'Chunk') {
          const docAngle = docAngles.get(node.documentId) ?? idx * 0.7;
          const dist = node.label === 'Claim' ? 165 : 215;
          const jitter = ((idx % 3) - 1) * 0.28;
          x = Math.cos(docAngle + jitter) * dist;
          y = Math.sin(docAngle + jitter) * dist;
        }
      }

      const isDoc = node.label === 'Document';
      const halfW = isDoc ? 74 : 9;
      const halfH = isDoc ? 22 : 9;
      const radius = isDoc
        ? 26
        : node.label === 'Concept'
          ? 9.5
          : node.label === 'Claim'
            ? 8.5
            : 4.5;

      const sn: SimNode = {
        node,
        x,
        y,
        vx: existing?.vx ?? 0,
        vy: existing?.vy ?? 0,
        radius,
        halfW,
        halfH,
        hasConflict: isDoc && conflictDocIds.has(node.id),
        pinned: existing?.pinned ?? pinnedSet.has(node.id),
        radialX: rp.x,
        radialY: rp.y,
      };
      nextById.set(node.id, sn);
      return sn;
    });

    const simEdges: SimEdge[] = [];
    for (const edge of filteredGraph.edges) {
      const s = nextById.get(edge.source);
      const t = nextById.get(edge.target);
      if (s && t) {
        simEdges.push({ edge, source: s, target: t });
      }
    }

    simRef.current = { nodes: simNodes, edges: simEdges, nodeById: nextById };
  }, [filteredGraph, conflictDocIds, pinnedIds]);

  const propsRef = useRef({
    selectedItem,
    highlightedNodeIds,
    highlightedEdgeIds,
    filter,
    layoutMode,
    linkingSourceClaim,
  });
  propsRef.current = {
    selectedItem,
    highlightedNodeIds,
    highlightedEdgeIds,
    filter,
    layoutMode,
    linkingSourceClaim,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let animId = 0;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const tick = (now: number) => {
      const { nodes: simNodes, edges: simEdges, nodeById } = simRef.current;
      const {
        selectedItem: sel,
        highlightedNodeIds: hlNodes,
        highlightedEdgeIds: hlEdges,
        filter: activeFilter,
        layoutMode: activeLayout,
        linkingSourceClaim: linkingSource,
      } = propsRef.current;

      // Smooth camera interpolation
      const cam = cameraRef.current;
      if (cam.targetX !== null && cam.targetY !== null) {
        cam.x += (cam.targetX - cam.x) * 0.14;
        cam.y += (cam.targetY - cam.y) * 0.14;
        if (Math.hypot(cam.targetX - cam.x, cam.targetY - cam.y) < 0.6) {
          cam.x = cam.targetX;
          cam.y = cam.targetY;
          cam.targetX = null;
          cam.targetY = null;
        }
      }
      if (cam.targetScale !== null) {
        cam.scale += (cam.targetScale - cam.scale) * 0.14;
        setZoomDisplay(Math.round(cam.scale * 100));
        if (Math.abs(cam.targetScale - cam.scale) < 0.005) {
          cam.scale = cam.targetScale;
          cam.targetScale = null;
        }
      }

      const hasHighlights = hlNodes.length > 0 || hlEdges.length > 0;
      const hlNodeSet = new Set(hlNodes);
      const hlEdgeSet = new Set(hlEdges);
      const hoveredNodeId = interactionRef.current.hoveredNodeId;

      if (activeLayout === 'radial') {
        for (const sn of simNodes) {
          if (interactionRef.current.draggingNode === sn || sn.pinned) continue;
          sn.x += (sn.radialX - sn.x) * 0.08;
          sn.y += (sn.radialY - sn.y) * 0.08;
          sn.vx = 0;
          sn.vy = 0;
        }
      } else if (activeLayout === 'force') {
        const nCount = simNodes.length;
        for (let i = 0; i < nCount; i++) {
          const a = simNodes[i];
          a.vx += -a.x * 0.0016;
          a.vy += -a.y * 0.0016;

          for (let j = i + 1; j < nCount; j++) {
            const b = simNodes[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            let distSq = dx * dx + dy * dy;
            if (distSq < 1) {
              dx = 0.5;
              dy = 0.5;
              distSq = 0.5;
            }
            if (distSq > 200000) continue;
            const dist = Math.sqrt(distSq);
            const minBody =
              a.node.label === 'Document' && b.node.label === 'Document'
                ? 11000
                : a.node.label === 'Document' || b.node.label === 'Document'
                  ? 5400
                  : 3000;
            const repulse = minBody / distSq;
            const fx = (dx / dist) * repulse;
            const fy = (dy / dist) * repulse;
            a.vx -= fx;
            a.vy -= fy;
            b.vx += fx;
            b.vy += fy;
          }
        }

        for (const se of simEdges) {
          const dx = se.target.x - se.source.x;
          const dy = se.target.y - se.source.y;
          const dist = Math.max(1, Math.hypot(dx, dy));
          const targetDist =
            se.edge.type === 'ASSERTS' || se.edge.type === 'HAS_CHUNK'
              ? 112
              : se.edge.type === 'CONTRADICTS' || se.edge.type === 'SUPPORTS'
                ? 156
                : 140;
          const strength =
            se.edge.type === 'ASSERTS' || se.edge.type === 'HAS_CHUNK' ? 0.045 : 0.022;
          const force = (dist - targetDist) * strength;
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          se.source.vx += fx;
          se.source.vy += fy;
          se.target.vx -= fx;
          se.target.vy -= fy;
        }

        for (const sn of simNodes) {
          if (interactionRef.current.draggingNode === sn || sn.pinned) {
            sn.vx = 0;
            sn.vy = 0;
            continue;
          }
          sn.vx *= 0.81;
          sn.vy *= 0.81;
          sn.x += Math.max(-6, Math.min(6, sn.vx));
          sn.y += Math.max(-6, Math.min(6, sn.vy));
        }
      }

      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = window.devicePixelRatio || 1;
        const width = canvas.width / dpr;
        const height = canvas.height / dpr;

        ctx.save();
        ctx.scale(dpr, dpr);

        const bgGrad = ctx.createRadialGradient(
          width * 0.5,
          height * 0.46,
          20,
          width * 0.5,
          height * 0.46,
          Math.max(width, height) * 0.72
        );
        bgGrad.addColorStop(0, '#10141F');
        bgGrad.addColorStop(1, '#09090B');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);

        const gridStep = 28 * cam.scale;
        if (gridStep >= 10) {
          const offsetX = ((width / 2 + cam.x * cam.scale) % gridStep + gridStep) % gridStep;
          const offsetY = ((height / 2 + cam.y * cam.scale) % gridStep + gridStep) % gridStep;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
          for (let gx = offsetX; gx < width; gx += gridStep) {
            for (let gy = offsetY; gy < height; gy += gridStep) {
              ctx.fillRect(gx - 0.5, gy - 0.5, 1.1, 1.1);
            }
          }
        }

        ctx.translate(width / 2 + cam.x * cam.scale, height / 2 + cam.y * cam.scale);
        ctx.scale(cam.scale, cam.scale);

        // Draw edges
        for (const se of simEdges) {
          const { edge, source, target } = se;
          const isSelectedEdge = sel?.kind === 'edge' && sel.edge.id === edge.id;
          const isHoveredEdge = interactionRef.current.hoveredEdgeId === edge.id;
          const isHoverConnected =
            hoveredNodeId !== null &&
            (source.node.id === hoveredNodeId || target.node.id === hoveredNodeId);
          const isHighlightedEdge =
            hlEdgeSet.has(edge.id) ||
            (hlNodeSet.has(source.node.id) && hlNodeSet.has(target.node.id));

          let alpha = 1;
          if (hasHighlights && !isHighlightedEdge && !isSelectedEdge) {
            alpha = 0.14;
          } else if (
            edge.type === 'HAS_CHUNK' ||
            edge.type === 'ASSERTS' ||
            edge.type === 'MENTIONS'
          ) {
            alpha = isHighlightedEdge || isSelectedEdge || isHoverConnected ? 0.85 : 0.34;
          }

          const curveOffset =
            edge.type === 'CONTRADICTS'
              ? 36
              : edge.type === 'SUPPORTS'
                ? -32
                : edge.type === 'CITES'
                  ? 22
                  : 0;
          const { cx, cy } = getEdgeControlPoint(
            source.x,
            source.y,
            target.x,
            target.y,
            curveOffset
          );

          ctx.save();
          ctx.globalAlpha = alpha;

          if (edge.type === 'SUPPORTS') {
            ctx.strokeStyle = '#22C55E';
            ctx.lineWidth = isSelectedEdge || isHoveredEdge ? 2.6 : 1.75;
            ctx.setLineDash([]);
          } else if (edge.type === 'CONTRADICTS') {
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = isSelectedEdge || isHoveredEdge ? 2.8 : 2;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -(now * 0.015);
          } else {
            ctx.strokeStyle =
              isSelectedEdge || isHoveredEdge || isHoverConnected ? '#9CA3AF' : '#3F475C';
            ctx.lineWidth = isSelectedEdge || isHoveredEdge || isHoverConnected ? 1.5 : 1;
            ctx.setLineDash([]);
          }

          ctx.beginPath();
          ctx.moveTo(source.x, source.y);
          if (curveOffset !== 0) {
            ctx.quadraticCurveTo(cx, cy, target.x, target.y);
          } else {
            ctx.lineTo(target.x, target.y);
          }
          ctx.stroke();

          if (
            edge.type === 'CONTRADICTS' ||
            edge.type === 'SUPPORTS' ||
            edge.type === 'CITES'
          ) {
            const fromX = curveOffset !== 0 ? cx : source.x;
            const fromY = curveOffset !== 0 ? cy : source.y;
            const { ax, ay } = getTargetEdgeAttach(fromX, fromY, target);
            const angle = Math.atan2(target.y - fromY, target.x - fromX);
            const headLen = 6.5;

            ctx.setLineDash([]);
            ctx.fillStyle =
              edge.type === 'SUPPORTS'
                ? '#22C55E'
                : edge.type === 'CONTRADICTS'
                  ? '#EF4444'
                  : '#6B7280';
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(
              ax - headLen * Math.cos(angle - Math.PI / 6),
              ay - headLen * Math.sin(angle - Math.PI / 6)
            );
            ctx.lineTo(
              ax - headLen * Math.cos(angle + Math.PI / 6),
              ay - headLen * Math.sin(angle + Math.PI / 6)
            );
            ctx.closePath();
            ctx.fill();
          }

          const showBadge =
            (edge.type === 'CONTRADICTS' || edge.type === 'SUPPORTS') &&
            (isSelectedEdge || isHoveredEdge || activeFilter === 'contradictions');

          if (showBadge) {
            const mx = 0.25 * source.x + 0.5 * cx + 0.25 * target.x;
            const my = 0.25 * source.y + 0.5 * cy + 0.25 * target.y;
            ctx.setLineDash([]);
            ctx.font = '600 9px "JetBrains Mono", monospace';
            const badgeText = edge.type;
            const tw = ctx.measureText(badgeText).width + 10;

            ctx.fillStyle = '#0F1117';
            ctx.strokeStyle = edge.type === 'CONTRADICTS' ? '#EF4444' : '#22C55E';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(mx - tw / 2, my - 8, tw, 16, 4);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = edge.type === 'CONTRADICTS' ? '#FCA5A5' : '#86EFAC';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, mx, my + 0.5);
          }

          ctx.restore();
        }

        // Interactive live link preview line
        if (linkingSource) {
          const srcNode = nodeById.get(linkingSource.id);
          if (srcNode) {
            ctx.save();
            ctx.strokeStyle = '#60A5FA';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.lineDashOffset = -(now * 0.02);
            ctx.beginPath();
            ctx.moveTo(srcNode.x, srcNode.y);
            ctx.lineTo(interactionRef.current.worldMouseX, interactionRef.current.worldMouseY);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Draw nodes
        for (const sn of simNodes) {
          const { node, x, y, radius, halfW, halfH, hasConflict, pinned } = sn;
          const isSelectedNode = sel?.kind === 'node' && sel.node.id === node.id;
          const isHoveredNode = hoveredNodeId === node.id;
          const isHighlighted = hlNodeSet.has(node.id);
          const isLinkCandidate =
            linkingSource !== null &&
            node.label === 'Claim' &&
            node.id !== linkingSource.id;

          const alpha =
            linkingSource !== null && !isLinkCandidate && node.id !== linkingSource.id
              ? 0.25
              : hasHighlights && !isHighlighted && !isSelectedNode
                ? 0.22
                : 1;

          ctx.save();
          ctx.globalAlpha = alpha;

          if (node.label === 'Document') {
            const w = halfW * 2;
            const h = halfH * 2;

            if (isSelectedNode || isHighlighted || isHoveredNode) {
              ctx.strokeStyle = isSelectedNode
                ? '#FAFAFA'
                : isHighlighted
                  ? '#3B82F6'
                  : 'rgba(255,255,255,0.4)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.roundRect(x - halfW - 3.5, y - halfH - 3.5, w + 7, h + 7, 10);
              ctx.stroke();
            }

            ctx.fillStyle = '#161922';
            ctx.beginPath();
            ctx.roundRect(x - halfW, y - halfH, w, h, 8);
            ctx.fill();
            ctx.strokeStyle = isSelectedNode ? '#FAFAFA' : 'rgba(255,255,255,0.16)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = hasConflict ? '#EF4444' : '#3B82F6';
            ctx.beginPath();
            ctx.roundRect(x - halfW + 4, y - halfH + 7, 3, h - 14, 1.5);
            ctx.fill();

            const firstAuthor = node.authors.split(' ')[0].replace(',', '');
            const line1 = `${firstAuthor} · ${node.year}`;
            const line2 =
              node.title.length > 20 ? node.title.slice(0, 18) + '…' : node.title;

            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.font = '600 10.5px Inter, sans-serif';
            ctx.fillStyle = '#FAFAFA';
            ctx.fillText(line1, x - halfW + 13, y - 6.5);

            ctx.font = '400 9.5px Inter, sans-serif';
            ctx.fillStyle = '#A1A1AA';
            ctx.fillText(line2, x - halfW + 13, y + 7.5);

            if (pinned) {
              ctx.fillStyle = '#F59E0B';
              ctx.beginPath();
              ctx.arc(x + halfW - 7, y - halfH + 7, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            if (isSelectedNode || isHighlighted || isHoveredNode || isLinkCandidate) {
              ctx.strokeStyle = isSelectedNode
                ? '#FAFAFA'
                : isLinkCandidate
                  ? '#60A5FA'
                  : isHighlighted
                    ? '#3B82F6'
                    : 'rgba(255,255,255,0.5)';
              ctx.lineWidth = isLinkCandidate ? 1.8 : 1.6;
              ctx.beginPath();
              ctx.arc(x, y, radius + 4.5, 0, Math.PI * 2);
              ctx.stroke();
            }

            if (node.label === 'Claim') {
              ctx.fillStyle = '#2563EB';
              ctx.beginPath();
              ctx.arc(x, y, radius, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#09090B';
              ctx.lineWidth = 1.5;
              ctx.stroke();

              ctx.fillStyle = '#93C5FD';
              ctx.beginPath();
              ctx.arc(x, y, 2.4, 0, Math.PI * 2);
              ctx.fill();
            } else if (node.label === 'Concept') {
              ctx.fillStyle = '#D97706';
              drawHexagon(ctx, x, y, radius);
              ctx.fill();
              ctx.strokeStyle = '#09090B';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            } else {
              ctx.fillStyle = '#52525B';
              ctx.beginPath();
              ctx.arc(x, y, radius, 0, Math.PI * 2);
              ctx.fill();
            }

            if (pinned) {
              ctx.fillStyle = '#F59E0B';
              ctx.beginPath();
              ctx.arc(x + radius - 1, y - radius + 1, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }

            const showTag =
              (node.label === 'Concept' && cam.scale >= 0.85) ||
              isSelectedNode ||
              (isHighlighted && node.label === 'Claim' && cam.scale >= 1.0);

            if (showTag) {
              const tagText =
                node.title.length > 22 ? node.title.slice(0, 20) + '…' : node.title;
              ctx.font = '500 9.5px Inter, sans-serif';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              const tw = ctx.measureText(tagText).width + 10;
              const ly = y + radius + 12;

              ctx.fillStyle = 'rgba(15, 17, 23, 0.92)';
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.roundRect(x - tw / 2, ly - 8, tw, 16, 4);
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = node.label === 'Concept' ? '#FCD34D' : '#E4E4E7';
              ctx.fillText(tagText, x, ly + 0.5);
            }
          }

          ctx.restore();
        }

        ctx.restore();
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(animId);
      ro.disconnect();
    };
  }, []);

  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, sx: 0, sy: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const cam = cameraRef.current;
    return {
      x: (sx - rect.width / 2) / cam.scale - cam.x,
      y: (sy - rect.height / 2) / cam.scale - cam.y,
      sx,
      sy,
    };
  };

  const findHit = (worldX: number, worldY: number) => {
    const { nodes: simNodes, edges: simEdges } = simRef.current;
    for (let i = simNodes.length - 1; i >= 0; i--) {
      const sn = simNodes[i];
      if (sn.node.label === 'Document') {
        if (
          Math.abs(worldX - sn.x) <= sn.halfW + 4 &&
          Math.abs(worldY - sn.y) <= sn.halfH + 4
        ) {
          return { node: sn, edge: null as SimEdge | null };
        }
      } else {
        const dist = Math.hypot(worldX - sn.x, worldY - sn.y);
        if (dist <= sn.radius + 6) {
          return { node: sn, edge: null as SimEdge | null };
        }
      }
    }

    for (const se of simEdges) {
      const curveOffset =
        se.edge.type === 'CONTRADICTS'
          ? 36
          : se.edge.type === 'SUPPORTS'
            ? -32
            : se.edge.type === 'CITES'
              ? 22
              : 0;
      const { cx, cy } = getEdgeControlPoint(
        se.source.x,
        se.source.y,
        se.target.x,
        se.target.y,
        curveOffset
      );
      const dist = pointToQuadCurveDistance(
        worldX,
        worldY,
        se.source.x,
        se.source.y,
        cx,
        cy,
        se.target.x,
        se.target.y
      );
      if (dist <= 7 / cameraRef.current.scale) {
        return { node: null as SimNode | null, edge: se };
      }
    }

    return { node: null as SimNode | null, edge: null as SimEdge | null };
  };

  const togglePinNode = (nodeId: string) => {
    const sn = simRef.current.nodeById.get(nodeId);
    if (sn) sn.pinned = !sn.pinned;
    setPinnedIds((prev) =>
      prev.includes(nodeId) ? prev.filter((id) => id !== nodeId) : [...prev, nodeId]
    );
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    setContextMenu(null);
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findHit(world.x, world.y);

    cameraRef.current.targetX = null;
    cameraRef.current.targetY = null;
    cameraRef.current.targetScale = null;

    interactionRef.current.lastMouseX = e.clientX;
    interactionRef.current.lastMouseY = e.clientY;
    interactionRef.current.dragMoved = false;

    if (linkingSourceClaim || tracingSourceNode) return;

    if (hit.node) {
      interactionRef.current.draggingNode = hit.node;
      interactionRef.current.panning = false;
      setCursorStyle('grabbing');
    } else {
      interactionRef.current.draggingNode = null;
      interactionRef.current.panning = true;
      setCursorStyle('grabbing');
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findHit(world.x, world.y);
    if (hit.node) {
      setTooltip(null);
      setContextMenu({
        x: Math.min(world.sx, (containerRef.current?.clientWidth ?? 600) - 210),
        y: Math.min(world.sy, (containerRef.current?.clientHeight ?? 500) - 210),
        simNode: hit.node,
      });
    } else {
      setContextMenu(null);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const world = screenToWorld(e.clientX, e.clientY);
    const hit = findHit(world.x, world.y);
    if (hit.node) {
      cameraRef.current.targetX = -hit.node.x;
      cameraRef.current.targetY = -hit.node.y;
      cameraRef.current.targetScale = Math.max(1.25, cameraRef.current.scale);
      onSelect({ kind: 'node', node: hit.node.node });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const inter = interactionRef.current;
    const world = screenToWorld(e.clientX, e.clientY);
    inter.worldMouseX = world.x;
    inter.worldMouseY = world.y;

    const dx = e.clientX - inter.lastMouseX;
    const dy = e.clientY - inter.lastMouseY;

    if (inter.draggingNode) {
      if (Math.hypot(dx, dy) > 3) {
        inter.dragMoved = true;
        // Pin dragged node cleanly where user places it
        if (!inter.draggingNode.pinned) {
          inter.draggingNode.pinned = true;
          const id = inter.draggingNode.node.id;
          setPinnedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
        }
      }
      inter.draggingNode.x += dx / cameraRef.current.scale;
      inter.draggingNode.y += dy / cameraRef.current.scale;
      inter.lastMouseX = e.clientX;
      inter.lastMouseY = e.clientY;
      setTooltip(null);
      return;
    }

    if (inter.panning) {
      if (Math.hypot(dx, dy) > 2) inter.dragMoved = true;
      cameraRef.current.x += dx / cameraRef.current.scale;
      cameraRef.current.y += dy / cameraRef.current.scale;
      inter.lastMouseX = e.clientX;
      inter.lastMouseY = e.clientY;
      setTooltip(null);
      return;
    }

    const hit = findHit(world.x, world.y);
    inter.hoveredNodeId = hit.node?.node.id ?? null;
    inter.hoveredEdgeId = hit.edge?.edge.id ?? null;

    if (linkingSourceClaim || tracingSourceNode) {
      setCursorStyle('crosshair');
    }

    if (hit.node) {
      const n = hit.node.node;
      const badgeColor =
        n.label === 'Document'
          ? 'bg-[#FAFAFA] text-[#09090B]'
          : n.label === 'Claim'
            ? 'bg-[#2563EB] text-white'
            : n.label === 'Concept'
              ? 'bg-[#D97706] text-white'
              : 'bg-[#52525B] text-white';

      const subtitle =
        n.label === 'Document'
          ? `${n.authors} (${n.year})`
          : n.label === 'Claim'
            ? linkingSourceClaim && n.id !== linkingSourceClaim.id
              ? 'Click to link target Claim'
              : `Page ${n.pageNumber}`
            : n.label === 'Concept'
              ? n.domain
              : `Page ${n.pageNumber} · ${n.section}`;

      setTooltip({
        x: Math.min(world.sx + 14, (containerRef.current?.clientWidth ?? 600) - 270),
        y: Math.max(48, world.sy - 16),
        badge: n.label,
        badgeColor,
        title: n.title,
        subtitle,
      });
      if (!linkingSourceClaim) setCursorStyle('pointer');
    } else if (hit.edge) {
      const edge = hit.edge.edge;
      const badgeColor =
        edge.type === 'CONTRADICTS'
          ? 'bg-[#EF4444]/20 text-[#FCA5A5] border border-[#EF4444]/40'
          : edge.type === 'SUPPORTS'
            ? 'bg-[#22C55E]/20 text-[#86EFAC] border border-[#22C55E]/40'
            : 'bg-white/10 text-[#E4E4E7]';

      setTooltip({
        x: Math.min(world.sx + 14, (containerRef.current?.clientWidth ?? 600) - 270),
        y: Math.max(48, world.sy - 16),
        badge: edge.type,
        badgeColor,
        title: `${hit.edge.source.node.title} -> ${hit.edge.target.node.title}`,
        subtitle: edge.rationale || 'Click edge to inspect relationship',
      });
      if (!linkingSourceClaim) setCursorStyle('pointer');
    } else {
      setTooltip(null);
      if (!linkingSourceClaim) setCursorStyle('grab');
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    const inter = interactionRef.current;
    const wasMoved = inter.dragMoved;
    inter.draggingNode = null;
    inter.panning = false;
    setCursorStyle(
      linkingSourceClaim || tracingSourceNode
        ? 'crosshair'
        : inter.hoveredNodeId || inter.hoveredEdgeId
          ? 'pointer'
          : 'grab'
    );

    if (!wasMoved) {
      const world = screenToWorld(e.clientX, e.clientY);
      const hit = findHit(world.x, world.y);

      if (tracingSourceNode) {
        if (hit.node && hit.node.node.id !== tracingSourceNode.id) {
          const srcId = tracingSourceNode.id;
          const dstId = hit.node.node.id;
          setTracingSourceNode(null);
          void onTracePath(srcId, dstId);
        } else if (!hit.node) {
          setTracingSourceNode(null);
        }
        return;
      }

      if (linkingSourceClaim) {
        if (
          hit.node &&
          hit.node.node.label === 'Claim' &&
          hit.node.node.id !== linkingSourceClaim.id
        ) {
          setPendingLinkConfirm({
            sourceClaim: linkingSourceClaim,
            targetClaim: hit.node.node,
            x: Math.min(world.sx, (containerRef.current?.clientWidth ?? 600) - 310),
            y: Math.min(world.sy, (containerRef.current?.clientHeight ?? 500) - 230),
          });
          setLinkingSourceClaim(null);
        } else if (!hit.node) {
          setLinkingSourceClaim(null);
        }
        return;
      }

      if (hit.node) {
        onSelect({ kind: 'node', node: hit.node.node });
      } else if (hit.edge) {
        onSelect({
          kind: 'edge',
          edge: hit.edge.edge,
          sourceNode: hit.edge.source.node,
          targetNode: hit.edge.target.node,
        });
      } else {
        onSelect(null);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    cameraRef.current.targetScale = null;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextScale = Math.max(0.35, Math.min(2.8, cameraRef.current.scale * factor));
    cameraRef.current.scale = nextScale;
    setZoomDisplay(Math.round(nextScale * 100));
  };

  const adjustZoom = (factor: number) => {
    const nextScale = Math.max(0.35, Math.min(2.8, cameraRef.current.scale * factor));
    cameraRef.current.targetScale = nextScale;
  };

  const resetCamera = () => {
    cameraRef.current.targetX = 0;
    cameraRef.current.targetY = 0;
    cameraRef.current.targetScale = 0.92;
  };

  const fitGraph = () => {
    const simNodes = simRef.current.nodes;
    const canvas = canvasRef.current;
    if (!canvas || simNodes.length === 0) return;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const sn of simNodes) {
      minX = Math.min(minX, sn.x - sn.halfW);
      maxX = Math.max(maxX, sn.x + sn.halfW);
      minY = Math.min(minY, sn.y - sn.halfH);
      maxY = Math.max(maxY, sn.y + sn.halfH);
    }
    const rect = canvas.getBoundingClientRect();
    const spanX = Math.max(120, maxX - minX + 140);
    const spanY = Math.max(120, maxY - minY + 140);
    const scale = Math.max(0.42, Math.min(1.35, Math.min(rect.width / spanX, rect.height / spanY)));
    cameraRef.current.targetX = -(minX + maxX) / 2;
    cameraRef.current.targetY = -(minY + maxY) / 2;
    cameraRef.current.targetScale = scale;
  };

  const unpinAll = () => {
    for (const sn of simRef.current.nodes) {
      sn.pinned = false;
    }
    setPinnedIds([]);
  };

  const selectedNode = selectedItem?.kind === 'node' ? selectedItem.node : null;
  const hasHighlights = highlightedNodeIds.length > 0 || highlightedEdgeIds.length > 0;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0 h-full overflow-hidden bg-[#09090B]">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onContextMenu={handleContextMenu}
        onDoubleClick={handleDoubleClick}
        onMouseLeave={() => {
          interactionRef.current.draggingNode = null;
          interactionRef.current.panning = false;
          interactionRef.current.hoveredNodeId = null;
          interactionRef.current.hoveredEdgeId = null;
          setTooltip(null);
          setCursorStyle(linkingSourceClaim ? 'crosshair' : 'grab');
        }}
        onWheel={handleWheel}
        style={{ cursor: cursorStyle }}
        className="block w-full h-full"
      />

      {/* Top-left Interactive Layer & Layout Bar */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-10">
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#0F1117]/90 px-2 py-1 text-[11px]">
          <span className="font-mono text-[#A1A1AA] px-1 tabular-nums">
            {filteredGraph.nodes.length}N · {filteredGraph.edges.length}E
          </span>
          <span className="h-3 w-px bg-white/[0.08]" />

          <button
            type="button"
            onClick={() => setShowClaims((v) => !v)}
            className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
              showClaims
                ? 'bg-[#2563EB]/20 text-[#93C5FD] border border-[#2563EB]/40'
                : 'text-[#71717A] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            Claims
          </button>
          <button
            type="button"
            onClick={() => setShowConcepts((v) => !v)}
            className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
              showConcepts
                ? 'bg-[#D97706]/20 text-[#FCD34D] border border-[#D97706]/40'
                : 'text-[#71717A] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            Concepts
          </button>
          <button
            type="button"
            onClick={() => setShowChunks((v) => !v)}
            className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium transition-colors cursor-pointer ${
              showChunks
                ? 'bg-white/[0.12] text-[#FAFAFA] border border-white/[0.2]'
                : 'text-[#71717A] border border-transparent hover:text-[#FAFAFA]'
            }`}
          >
            Chunks
          </button>

          {pinnedIds.length > 0 && (
            <>
              <span className="h-3 w-px bg-white/[0.08]" />
              <button
                type="button"
                onClick={unpinAll}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] text-[#FCD34D] hover:bg-white/[0.05] cursor-pointer"
                title="Release all pinned node positions"
              >
                <Unlock className="h-3 w-3" />
                <span>Unpin ({pinnedIds.length})</span>
              </button>
            </>
          )}

          {hasHighlights && (
            <>
              <span className="h-3 w-px bg-white/[0.08]" />
              <span className="font-mono text-[10.5px] text-[#60A5FA]">
                {highlightedNodeIds.length} focused
              </span>
              <button
                type="button"
                onClick={onClearHighlights}
                className="font-mono text-[10.5px] text-[#FAFAFA] underline hover:no-underline cursor-pointer"
              >
                Reset
              </button>
            </>
          )}
        </div>

        {/* Layout Mode Switcher */}
        <div className="pointer-events-auto flex items-center rounded-md border border-white/[0.08] bg-[#0F1117]/90 p-0.5 gap-0.5 text-[10.5px]">
          <button
            type="button"
            onClick={() => setLayoutMode('force')}
            className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
              layoutMode === 'force'
                ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                : 'text-[#71717A] hover:text-[#FAFAFA] border border-transparent'
            }`}
          >
            Force
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode('radial')}
            className={`px-2 py-0.5 rounded font-medium cursor-pointer ${
              layoutMode === 'radial'
                ? 'bg-[#161922] text-[#FAFAFA] border border-white/[0.12]'
                : 'text-[#71717A] hover:text-[#FAFAFA] border border-transparent'
            }`}
          >
            Radial
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'frozen' ? 'force' : 'frozen'))}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium cursor-pointer ${
              layoutMode === 'frozen'
                ? 'bg-[#D97706]/20 text-[#FCD34D] border border-[#D97706]/40'
                : 'text-[#71717A] hover:text-[#FAFAFA] border border-transparent'
            }`}
            title="Freeze / resume force simulation"
          >
            {layoutMode === 'frozen' ? (
              <Play className="h-2.5 w-2.5" />
            ) : (
              <Pause className="h-2.5 w-2.5" />
            )}
            <span>{layoutMode === 'frozen' ? 'Paused' : 'Freeze'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Link-Claim Mode Banner */}
      {linkingSourceClaim && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg border border-[#3B82F6]/50 bg-[#0F1117] px-3.5 py-2 shadow-xl text-[12px]">
          <Link2 className="h-3.5 w-3.5 text-[#60A5FA]" />
          <span className="text-[#FAFAFA]">
            Select target Claim to link
          </span>
          <button
            type="button"
            onClick={() => setLinkingSourceClaim(null)}
            className="rounded border border-white/[0.12] px-2 py-0.5 text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Interactive Trace-Path Mode Banner */}
      {tracingSourceNode && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-lg border border-[#22C55E]/40 bg-[#0F1117] px-3.5 py-2 shadow-xl text-[12px]">
          <GitBranch className="h-3.5 w-3.5 text-[#86EFAC]" />
          <span className="text-[#FAFAFA]">
            Select target node to trace path
          </span>
          <button
            type="button"
            onClick={() => setTracingSourceNode(null)}
            className="rounded border border-white/[0.12] px-2 py-0.5 text-[11px] text-[#A1A1AA] hover:text-[#FAFAFA] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Selected Node Floating Action Bar */}
      {selectedNode && !linkingSourceClaim && !tracingSourceNode && (
        <div className="absolute bottom-14 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 rounded-lg border border-white/[0.14] bg-[#0F1117]/95 px-2.5 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.6)]">
          <button
            type="button"
            onClick={() => onFocusNeighborhood(selectedNode.id)}
            className="inline-flex items-center gap-1.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1 text-[11px] font-medium text-[#FAFAFA] cursor-pointer"
          >
            <GitBranch className="h-3 w-3 text-[#60A5FA]" strokeWidth={1.5} />
            <span>1-Hop Focus</span>
          </button>

          <button
            type="button"
            onClick={() => setTracingSourceNode(selectedNode)}
            className="inline-flex items-center gap-1 rounded-md bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/30 px-2.5 py-1 text-[11px] font-medium text-[#86EFAC] cursor-pointer"
            title="Find multi-hop path to another node"
          >
            <GitBranch className="h-3 w-3" strokeWidth={1.5} />
            <span>Trace Path</span>
          </button>

          <button
            type="button"
            onClick={() => onAskAgentAboutNode(selectedNode)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2563EB]/20 hover:bg-[#2563EB]/30 border border-[#3B82F6]/30 px-2.5 py-1 text-[11px] font-medium text-[#93C5FD] cursor-pointer"
          >
            <Sparkles className="h-3 w-3" strokeWidth={1.5} />
            <span>Ask Agent</span>
          </button>

          <button
            type="button"
            onClick={() => togglePinNode(selectedNode.id)}
            className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] hover:bg-white/[0.1] px-2 py-1 text-[11px] text-[#D4D4D8] cursor-pointer"
            title="Pin or unpin node position"
          >
            {pinnedIds.includes(selectedNode.id) ? (
              <>
                <PinOff className="h-3 w-3 text-[#FCD34D]" strokeWidth={1.5} />
                <span>Unpin</span>
              </>
            ) : (
              <>
                <Pin className="h-3 w-3" strokeWidth={1.5} />
                <span>Pin</span>
              </>
            )}
          </button>

          {selectedNode.label === 'Claim' && (
            <button
              type="button"
              onClick={() => {
                setShowClaims(true);
                setLinkingSourceClaim(selectedNode);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/30 px-2.5 py-1 text-[11px] font-medium text-[#FCA5A5] cursor-pointer"
            >
              <Link2 className="h-3 w-3" strokeWidth={1.5} />
              <span>Link Claim</span>
            </button>
          )}
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          className="absolute z-30 w-52 rounded-lg border border-white/[0.14] bg-[#0F1117] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.7)] text-[12px]"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          <div className="px-2.5 py-1.5 border-b border-white/[0.08] font-mono text-[10px] text-[#71717A] truncate">
            {contextMenu.simNode.node.label} · {contextMenu.simNode.node.id}
          </div>
          <button
            type="button"
            onClick={() => {
              onFocusNeighborhood(contextMenu.simNode.node.id);
              setContextMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#FAFAFA] flex items-center gap-2 cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Focus 1-Hop</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTracingSourceNode(contextMenu.simNode.node);
              setContextMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#86EFAC] flex items-center gap-2 cursor-pointer"
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Trace Path…</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onAskAgentAboutNode(contextMenu.simNode.node);
              setContextMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#FAFAFA] flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>Ask Agent</span>
          </button>
          <button
            type="button"
            onClick={() => {
              togglePinNode(contextMenu.simNode.node.id);
              setContextMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#FAFAFA] flex items-center gap-2 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5 text-[#FCD34D]" />
            <span>{contextMenu.simNode.pinned ? 'Unpin' : 'Pin'}</span>
          </button>
          {contextMenu.simNode.node.label === 'Claim' && (
            <button
              type="button"
              onClick={() => {
                setLinkingSourceClaim(contextMenu.simNode.node as ClaimNode);
                setContextMenu(null);
              }}
              className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#FCA5A5] flex items-center gap-2 cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Link Claim…</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              cameraRef.current.targetX = -contextMenu.simNode.x;
              cameraRef.current.targetY = -contextMenu.simNode.y;
              cameraRef.current.targetScale = 1.25;
              onSelect({ kind: 'node', node: contextMenu.simNode.node });
              setContextMenu(null);
            }}
            className="w-full text-left px-2.5 py-1.5 rounded hover:bg-white/[0.06] text-[#A1A1AA] flex items-center gap-2 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Zoom In</span>
          </button>
        </div>
      )}

      {/* Confirm Link Creation Popover */}
      {pendingLinkConfirm && (
        <div
          className="absolute z-30 w-[300px] rounded-xl border border-white/[0.16] bg-[#0F1117] p-3.5 shadow-[0_20px_48px_rgba(0,0,0,0.75)] space-y-3"
          style={{ left: pendingLinkConfirm.x, top: pendingLinkConfirm.y }}
        >
          <div className="text-[12px] font-semibold text-[#FAFAFA]">
            Create Relate Relationship
          </div>
          <div className="text-[11px] text-[#A1A1AA] space-y-1">
            <div className="truncate text-[#FAFAFA]">From: {pendingLinkConfirm.sourceClaim.title}</div>
            <div className="truncate text-[#FAFAFA]">To: {pendingLinkConfirm.targetClaim.title}</div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setLinkType('CONTRADICTS')}
              className={`py-1 rounded font-mono text-[10.5px] font-semibold border cursor-pointer ${
                linkType === 'CONTRADICTS'
                  ? 'border-[#EF4444] bg-[#EF4444]/15 text-[#FCA5A5]'
                  : 'border-white/[0.08] text-[#A1A1AA]'
              }`}
            >
              CONTRADICTS
            </button>
            <button
              type="button"
              onClick={() => setLinkType('SUPPORTS')}
              className={`py-1 rounded font-mono text-[10.5px] font-semibold border cursor-pointer ${
                linkType === 'SUPPORTS'
                  ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#86EFAC]'
                  : 'border-white/[0.08] text-[#A1A1AA]'
              }`}
            >
              SUPPORTS
            </button>
          </div>

          <input
            type="text"
            value={linkRationale}
            onChange={(e) => setLinkRationale(e.target.value)}
            placeholder="Rationale (optional)..."
            className="w-full rounded-md border border-white/[0.1] bg-[#09090B] px-2.5 py-1.5 text-[11.5px] text-[#FAFAFA] focus:border-[#3B82F6] focus:outline-none"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setPendingLinkConfirm(null);
                setLinkRationale('');
              }}
              className="rounded-md border border-white/[0.1] px-2.5 py-1 text-[11px] text-[#A1A1AA] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingLink}
              onClick={async () => {
                setSavingLink(true);
                try {
                  await onCreateClaimLink({
                    sourceClaimId: pendingLinkConfirm.sourceClaim.id,
                    targetClaimId: pendingLinkConfirm.targetClaim.id,
                    type: linkType,
                    rationale: linkRationale,
                  });
                  setPendingLinkConfirm(null);
                  setLinkRationale('');
                } finally {
                  setSavingLink(false);
                }
              }}
              className="rounded-md bg-[#FAFAFA] px-3 py-1 text-[11px] font-semibold text-[#09090B] cursor-pointer"
            >
              {savingLink ? 'Saving...' : 'Create Edge'}
            </button>
          </div>
        </div>
      )}

      {/* Hover Tooltip */}
      {tooltip && !contextMenu && (
        <div
          className="pointer-events-none absolute z-20 w-[256px] rounded-lg border border-white/[0.14] bg-[#0F1117]/95 p-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <span
            className={`inline-block font-mono text-[9.5px] font-semibold uppercase px-1.5 py-0.5 rounded mb-1 ${tooltip.badgeColor}`}
          >
            {tooltip.badge}
          </span>
          <div className="text-[12px] font-medium text-[#FAFAFA] leading-snug line-clamp-2">
            {tooltip.title}
          </div>
          <div className="mt-1 text-[10.5px] text-[#A1A1AA] line-clamp-2">
            {tooltip.subtitle}
          </div>
        </div>
      )}

      {filteredGraph.nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="pointer-events-auto rounded-lg border border-white/[0.12] bg-[#0F1117]/95 px-5 py-4 text-center space-y-2 shadow-xl">
            <div className="text-[13px] font-medium text-[#FAFAFA]">
              No nodes match the active graph filter
            </div>
            <p className="text-[11.5px] text-[#71717A]">
              Enable Claims, Concepts, or switch back to the All perspective to inspect the graph.
            </p>
            <button
              type="button"
              onClick={() => {
                setShowClaims(true);
                setShowConcepts(true);
                onClearHighlights();
              }}
              className="rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-3 py-1 text-[11.5px] font-medium text-[#93C5FD] hover:bg-[#3B82F6]/25 cursor-pointer"
            >
              Show All Layers
            </button>
          </div>
        </div>
      )}

      {/* Bottom-left Compact Legend */}
      <div className="pointer-events-none absolute bottom-3 left-3 hidden md:flex items-center gap-3 rounded-md border border-white/[0.08] bg-[#0F1117]/90 px-2.5 py-1 text-[10px] text-[#A1A1AA] z-10">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-3 rounded-[2px] bg-[#161922] border border-white/30" />
          <span>Paper</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#2563EB]" />
          <span>Claim</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rotate-45 bg-[#D97706]" />
          <span>Concept</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-full bg-[#52525B]" />
          <span>Chunk</span>
        </span>
        <span className="h-3 w-px bg-white/[0.08]" />
        <span className="inline-flex items-center gap-1 font-mono text-[#86EFAC]">
          <span className="inline-block w-3 h-0.5 bg-[#22C55E]" />
          <span>SUPPORTS</span>
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[#FCA5A5]">
          <span className="inline-block w-3 border-t-2 border-dashed border-[#EF4444]" />
          <span>CONTRADICTS</span>
        </span>
        <span className="inline-flex items-center gap-1 font-mono text-[#A1A1AA]">
          <span className="inline-block w-3 h-0.5 bg-[#71717A]" />
          <span>CITES</span>
        </span>
      </div>

      {/* Bottom-right Camera Controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-0.5 rounded-md border border-white/[0.08] bg-[#0F1117]/90 p-0.5 z-10">
        <button
          type="button"
          onClick={() => adjustZoom(0.85)}
          className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.05] rounded cursor-pointer"
          title="Zoom out"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
        <span className="px-1 font-mono text-[10.5px] text-[#A1A1AA] min-w-[40px] text-center tabular-nums">
          {zoomDisplay}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(1.18)}
          className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.05] rounded cursor-pointer"
          title="Zoom in"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
        <span className="h-4 w-px bg-white/[0.08]" />
        <button
          type="button"
          onClick={fitGraph}
          className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.05] rounded cursor-pointer"
          title="Fit graph"
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.05] rounded cursor-pointer"
          title="Reset camera"
        >
          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="p-1.5 text-[#A1A1AA] hover:text-[#FAFAFA] hover:bg-white/[0.05] rounded cursor-pointer"
          title="Clear selection"
        >
          <Crosshair className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
};
