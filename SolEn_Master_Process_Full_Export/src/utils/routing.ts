import { ProcessNode, ProcessEdge, HandlePosition } from '../types';

export interface Point {
  x: number;
  y: number;
}

export type HandleSide = 'top' | 'right' | 'bottom' | 'left';

/**
 * Determine which of the 4 box sides a handle belongs to
 */
export function getHandleSide(handle: HandlePosition): HandleSide {
  if (handle.startsWith('top')) return 'top';
  if (handle.startsWith('right')) return 'right';
  if (handle.startsWith('bottom')) return 'bottom';
  return 'left';
}

/**
 * Get exact pixel coordinate of any of the 12 handles (3 per side) on a node.
 * Sub-ports sit at 22%, 50%, and 78% of the side length for clear visual separation.
 */
export function getHandlePoint(node: ProcessNode, handle: HandlePosition): Point {
  switch (handle) {
    // TOP (22%, 50%, 78%)
    case 'top-left':
      return { x: Math.round(node.x + node.width * 0.22), y: node.y };
    case 'top':
      return { x: Math.round(node.x + node.width * 0.5), y: node.y };
    case 'top-right':
      return { x: Math.round(node.x + node.width * 0.78), y: node.y };

    // RIGHT (22%, 50%, 78%)
    case 'right-top':
      return { x: node.x + node.width, y: Math.round(node.y + node.height * 0.22) };
    case 'right':
      return { x: node.x + node.width, y: Math.round(node.y + node.height * 0.5) };
    case 'right-bottom':
      return { x: node.x + node.width, y: Math.round(node.y + node.height * 0.78) };

    // BOTTOM (22%, 50%, 78%)
    case 'bottom-left':
      return { x: Math.round(node.x + node.width * 0.22), y: node.y + node.height };
    case 'bottom':
      return { x: Math.round(node.x + node.width * 0.5), y: node.y + node.height };
    case 'bottom-right':
      return { x: Math.round(node.x + node.width * 0.78), y: node.y + node.height };

    // LEFT (22%, 50%, 78%)
    case 'left-top':
      return { x: node.x, y: Math.round(node.y + node.height * 0.22) };
    case 'left':
      return { x: node.x, y: Math.round(node.y + node.height * 0.5) };
    case 'left-bottom':
      return { x: node.x, y: Math.round(node.y + node.height * 0.78) };
  }
}

/**
 * Auto-determine optimal base handles if not explicitly specified
 */
export function getAutoHandles(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge
): {
  sourceHandle: HandlePosition;
  targetHandle: HandlePosition;
} {
  if (edge.sourceHandle && edge.targetHandle) {
    return { sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle };
  }

  // Loopback (target is behind source horizontally)
  if (edge.type === 'loopback' || targetNode.x < sourceNode.x - 30) {
    return {
      sourceHandle: edge.sourceHandle || 'bottom',
      targetHandle: edge.targetHandle || 'bottom',
    };
  }

  const sourceCenterX = sourceNode.x + (sourceNode.width || 180) / 2;
  const targetCenterX = targetNode.x + (targetNode.width || 180) / 2;

  // Branch going straight down to node directly below
  const isDirectlyBelow =
    Math.abs(sourceCenterX - targetCenterX) < 70 && targetNode.y > sourceNode.y + 40;
  if (isDirectlyBelow) {
    return {
      sourceHandle: edge.sourceHandle || 'bottom',
      targetHandle: edge.targetHandle || 'top',
    };
  }

  // Decision "No" / rejection branch or branch-no
  if (
    (edge.type === 'branch-no' || sourceNode.type === 'decision') &&
    targetNode.y > sourceNode.y + 30
  ) {
    return {
      sourceHandle: edge.sourceHandle || 'bottom',
      targetHandle: edge.targetHandle || (targetNode.x > sourceNode.x + 30 ? 'left' : 'top'),
    };
  }

  // Downward branch across swimlanes or with horizontal offset
  if (edge.routeType === 'corner-down' || targetNode.y > sourceNode.y + 60) {
    if (Math.abs(sourceCenterX - targetCenterX) < 90) {
      return {
        sourceHandle: edge.sourceHandle || 'bottom',
        targetHandle: edge.targetHandle || 'top',
      };
    }
    return {
      sourceHandle: edge.sourceHandle || 'bottom',
      targetHandle: edge.targetHandle || 'left',
    };
  }

  // Upward flow to upper lane
  if (edge.routeType === 'corner-up' || targetNode.y < sourceNode.y - 60) {
    return {
      sourceHandle: edge.sourceHandle || 'right',
      targetHandle: edge.targetHandle || 'bottom',
    };
  }

  // Default left-to-right flow
  return {
    sourceHandle: edge.sourceHandle || 'right',
    targetHandle: edge.targetHandle || 'left',
  };
}

const SIDE_SUB_PORTS: Record<HandleSide, [HandlePosition, HandlePosition, HandlePosition]> = {
  top: ['top-left', 'top', 'top-right'],
  right: ['right-top', 'right', 'right-bottom'],
  bottom: ['bottom-left', 'bottom', 'bottom-right'],
  left: ['left-top', 'left', 'left-bottom'],
};

function isCenterHandle(handle: HandlePosition): boolean {
  return handle === 'top' || handle === 'right' || handle === 'bottom' || handle === 'left';
}

/**
 * Resolve effective source & target handles AND parallel channel offset so that
 * when multiple arrows connect to the same side of a box (whether incoming, outgoing,
 * or a mix of both!), they automatically spread across the 3 ports on that side
 * (e.g. top-left / top / top-right or right-top / right / right-bottom)
 * and never overlap on the same point or line.
 */
export function resolveDisjointHandles(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): {
  sourceHandle: HandlePosition;
  targetHandle: HandlePosition;
  channelOffset: number;
} {
  const base = getAutoHandles(sourceNode, targetNode, edge);
  if (!allEdges || allEdges.length <= 1 || !nodeMap) {
    return { ...base, channelOffset: 0 };
  }

  let resolvedSource = base.sourceHandle;
  let resolvedTarget = base.targetHandle;
  let channelOffset = 0;

  // Helper: collect all edges (both outgoing and incoming) attached to the center port of (nodeId, side)
  const resolvePortOnNodeSide = (
    focusNode: ProcessNode,
    currentHandle: HandlePosition,
    isSourceEnd: boolean
  ): { handle: HandlePosition; offset: number } => {
    if (!isCenterHandle(currentHandle)) {
      return { handle: currentHandle, offset: 0 };
    }

    const side = getHandleSide(currentHandle);
    const attached = allEdges.filter((e) => {
      const sNode = nodeMap.get(e.source);
      const tNode = nodeMap.get(e.target);
      if (!sNode || !tNode) return false;
      const auto = getAutoHandles(sNode, tNode, e);
      if (e.source === focusNode.id && auto.sourceHandle === currentHandle) return true;
      if (e.target === focusNode.id && auto.targetHandle === currentHandle) return true;
      return false;
    });

    if (attached.length <= 1) {
      return { handle: currentHandle, offset: 0 };
    }

    const sorted = [...attached].sort((a, b) => {
      const otherA = a.source === focusNode.id ? nodeMap.get(a.target) : nodeMap.get(a.source);
      const otherB = b.source === focusNode.id ? nodeMap.get(b.target) : nodeMap.get(b.source);
      if (!otherA || !otherB) return a.id.localeCompare(b.id);
      if (side === 'top' || side === 'bottom') {
        return otherA.x - otherB.x || otherA.y - otherB.y || a.id.localeCompare(b.id);
      }
      return otherA.y - otherB.y || otherA.x - otherB.x || a.id.localeCompare(b.id);
    });

    const idx = sorted.findIndex((e) => e.id === edge.id);
    if (idx < 0) return { handle: currentHandle, offset: 0 };

    const ports = SIDE_SUB_PORTS[side];
    let assignedHandle = currentHandle;
    if (sorted.length === 2) {
      assignedHandle = idx === 0 ? ports[0] : ports[2];
    } else if (sorted.length >= 3) {
      assignedHandle = ports[Math.min(2, idx)];
    }

    const offset = isSourceEnd ? 0 : Math.round((idx - (sorted.length - 1) / 2) * 16);
    return { handle: assignedHandle, offset };
  };

  const srcRes = resolvePortOnNodeSide(sourceNode, resolvedSource, true);
  resolvedSource = srcRes.handle;

  const tgtRes = resolvePortOnNodeSide(targetNode, resolvedTarget, false);
  resolvedTarget = tgtRes.handle;
  channelOffset = tgtRes.offset;

  return {
    sourceHandle: resolvedSource,
    targetHandle: resolvedTarget,
    channelOffset,
  };
}

/**
 * Step a point outward perpendicularly from a side by `dist` pixels
 */
function stepOutward(pt: Point, side: HandleSide, dist: number): Point {
  switch (side) {
    case 'top':
      return { x: pt.x, y: pt.y - dist };
    case 'right':
      return { x: pt.x + dist, y: pt.y };
    case 'bottom':
      return { x: pt.x, y: pt.y + dist };
    case 'left':
      return { x: pt.x - dist, y: pt.y };
  }
}

/**
 * Remove duplicate or collinear consecutive points from a polyline
 */
function simplifyOrthogonalPoints(raw: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const pt of raw) {
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.abs(prev.x - pt.x) > 0.5 || Math.abs(prev.y - pt.y) > 0.5) {
      deduped.push({ x: Math.round(pt.x), y: Math.round(pt.y) });
    }
  }

  const simplified: Point[] = [];
  for (let i = 0; i < deduped.length; i++) {
    if (i === 0 || i === deduped.length - 1) {
      simplified.push(deduped[i]);
      continue;
    }
    const prev = simplified[simplified.length - 1];
    const curr = deduped[i];
    const next = deduped[i + 1];
    const sameX = Math.abs(prev.x - curr.x) < 1 && Math.abs(curr.x - next.x) < 1;
    const sameY = Math.abs(prev.y - curr.y) < 1 && Math.abs(curr.y - next.y) < 1;
    if (!sameX && !sameY) {
      simplified.push(curr);
    }
  }
  return simplified;
}

/**
 * Convert orthogonal waypoints into an SVG path with smooth rounded corners.
 * Preserves a straight final runway into the target port so the arrowhead is 100% straight and readable.
 */
export function pointsToRoundedSvgPath(points: Point[], radius: number = 8): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x} ${points[0].y}`;

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const len1 = Math.hypot(v1x, v1y);

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);

    // Keep at least 14px of straight runway on the very last segment into p2 so arrowhead never tilts
    const maxAllowedOnV2 = i === points.length - 2 ? Math.max(0, len2 - 14) : len2 / 2.2;
    const r = Math.min(radius, len1 / 2.2, maxAllowedOnV2);
    if (r < 2) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const startCornerX = curr.x - (v1x / len1) * r;
    const startCornerY = curr.y - (v1y / len1) * r;
    const endCornerX = curr.x + (v2x / len2) * r;
    const endCornerY = curr.y + (v2y / len2) * r;

    d += ` L ${Math.round(startCornerX * 10) / 10} ${Math.round(startCornerY * 10) / 10}`;
    d += ` Q ${curr.x} ${curr.y} ${Math.round(endCornerX * 10) / 10} ${Math.round(endCornerY * 10) / 10}`;
  }

  const last = points[points.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/**
 * Compute orthogonal waypoints between sourceNode and targetNode guaranteeing
 * perpendicular exit from sourceHandle, perpendicular entry into targetHandle,
 * and zero 180-degree self-reversals.
 */
export function calculateOrthogonalWaypoints(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): Point[] {
  const { sourceHandle, targetHandle, channelOffset } = resolveDisjointHandles(
    sourceNode,
    targetNode,
    edge,
    allEdges,
    nodeMap
  );

  const srcSide = getHandleSide(sourceHandle);
  const tgtSide = getHandleSide(targetHandle);

  const p1 = getHandlePoint(sourceNode, sourceHandle);
  const p2 = getHandlePoint(targetNode, targetHandle);

  // 0. If edge has explicit or user-dragged orthogonal waypoints, pin endpoints to sourceNode & targetNode
  if (edge.waypoints && edge.waypoints.length >= 2) {
    const pts = edge.waypoints.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
    const n = pts.length;
    const oldFirst = { ...pts[0] };
    const oldLast = { ...pts[n - 1] };

    // If it was a 2-point straight line and nodes moved out of alignment, fall through to orthogonal router
    if (n === 2 && Math.abs(p1.x - p2.x) > 4 && Math.abs(p1.y - p2.y) > 4) {
      // Fall through to standard orthogonal rules below
    } else {
      // Pin start point to sourceNode side
      if (srcSide === 'left' || srcSide === 'right') {
        pts[0].x = srcSide === 'left' ? sourceNode.x : sourceNode.x + sourceNode.width;
        pts[0].y =
          Math.abs(oldFirst.y - p1.y) > sourceNode.height
            ? p1.y
            : Math.max(sourceNode.y + 10, Math.min(sourceNode.y + sourceNode.height - 10, pts[0].y));
        if (n >= 2 && Math.abs(pts[1].y - oldFirst.y) <= 2) {
          pts[1].y = pts[0].y;
        }
      } else {
        pts[0].y = srcSide === 'top' ? sourceNode.y : sourceNode.y + sourceNode.height;
        pts[0].x =
          Math.abs(oldFirst.x - p1.x) > sourceNode.width
            ? p1.x
            : Math.max(sourceNode.x + 10, Math.min(sourceNode.x + sourceNode.width - 10, pts[0].x));
        if (n >= 2 && Math.abs(pts[1].x - oldFirst.x) <= 2) {
          pts[1].x = pts[0].x;
        }
      }

      // Pin end point to targetNode side
      if (tgtSide === 'left' || tgtSide === 'right') {
        pts[n - 1].x = tgtSide === 'left' ? targetNode.x : targetNode.x + targetNode.width;
        pts[n - 1].y =
          Math.abs(oldLast.y - p2.y) > targetNode.height
            ? p2.y
            : Math.max(targetNode.y + 10, Math.min(targetNode.y + targetNode.height - 10, pts[n - 1].y));
        if (n >= 2 && Math.abs(pts[n - 2].y - oldLast.y) <= 2) {
          pts[n - 2].y = pts[n - 1].y;
        }
      } else {
        pts[n - 1].y = tgtSide === 'top' ? targetNode.y : targetNode.y + targetNode.height;
        pts[n - 1].x =
          Math.abs(oldLast.x - p2.x) > targetNode.width
            ? p2.x
            : Math.max(targetNode.x + 10, Math.min(targetNode.x + targetNode.width - 10, pts[n - 1].x));
        if (n >= 2 && Math.abs(pts[n - 2].x - oldLast.x) <= 2) {
          pts[n - 2].x = pts[n - 1].x;
        }
      }

      return simplifyOrthogonalPoints(pts);
    }
  }

  const STUB = 28;
  const s1 = stepOutward(p1, srcSide, STUB);
  const t1 = stepOutward(p2, tgtSide, STUB);

  // 1. Bottom-to-Bottom Arch (e.g. loopback under boxes)
  if (srcSide === 'bottom' && tgtSide === 'bottom') {
    let archRank = 0;
    if (allEdges && nodeMap) {
      const baseMaxY = Math.max(sourceNode.y + sourceNode.height, targetNode.y + targetNode.height);
      const sameBand = allEdges
        .filter((e) => {
          const s = nodeMap.get(e.source);
          const t = nodeMap.get(e.target);
          if (!s || !t) return false;
          const sh = getHandleSide(e.sourceHandle || 'right');
          const th = getHandleSide(e.targetHandle || 'left');
          if (sh !== 'bottom' || th !== 'bottom') return false;
          const mY = Math.max(s.y + s.height, t.y + t.height);
          return Math.abs(mY - baseMaxY) < 140;
        })
        .sort((a, b) => {
          const sa = nodeMap.get(a.source)!;
          const ta = nodeMap.get(a.target)!;
          const sb = nodeMap.get(b.source)!;
          const tb = nodeMap.get(b.target)!;
          return Math.abs(sa.x - ta.x) - Math.abs(sb.x - tb.x) || a.id.localeCompare(b.id);
        });
      const idx = sameBand.findIndex((e) => e.id === edge.id);
      if (idx > 0) archRank = idx;
    }
    const bottomArchY =
      Math.max(sourceNode.y + sourceNode.height, targetNode.y + targetNode.height) +
      32 +
      archRank * 24 +
      (archRank === 0 ? Math.abs(channelOffset) : 0);
    return simplifyOrthogonalPoints([
      p1,
      { x: p1.x, y: bottomArchY },
      { x: p2.x, y: bottomArchY },
      p2,
    ]);
  }

  // 2. Top-to-Top Arch (e.g. loopback above boxes)
  if (srcSide === 'top' && tgtSide === 'top') {
    let archRank = 0;
    if (allEdges && nodeMap) {
      const baseMinY = Math.min(sourceNode.y, targetNode.y);
      const sameBand = allEdges
        .filter((e) => {
          const s = nodeMap.get(e.source);
          const t = nodeMap.get(e.target);
          if (!s || !t) return false;
          const sh = getHandleSide(e.sourceHandle || 'right');
          const th = getHandleSide(e.targetHandle || 'left');
          if (sh !== 'top' || th !== 'top') return false;
          const mY = Math.min(s.y, t.y);
          return Math.abs(mY - baseMinY) < 140;
        })
        .sort((a, b) => {
          const sa = nodeMap.get(a.source)!;
          const ta = nodeMap.get(a.target)!;
          const sb = nodeMap.get(b.source)!;
          const tb = nodeMap.get(b.target)!;
          return Math.abs(sa.x - ta.x) - Math.abs(sb.x - tb.x) || a.id.localeCompare(b.id);
        });
      const idx = sameBand.findIndex((e) => e.id === edge.id);
      if (idx > 0) archRank = idx;
    }
    const topArchY =
      Math.min(sourceNode.y, targetNode.y) -
      26 -
      archRank * 24 -
      (archRank === 0 ? Math.abs(channelOffset) : 0);
    return simplifyOrthogonalPoints([
      p1,
      { x: p1.x, y: topArchY },
      { x: p2.x, y: topArchY },
      p2,
    ]);
  }

  // 3. Right-to-Left (Standard horizontal or step flow)
  if (srcSide === 'right' && tgtSide === 'left') {
    if (Math.abs(p1.y - p2.y) <= 4 && p2.x > p1.x) {
      return simplifyOrthogonalPoints([p1, p2]);
    }
    if (t1.x >= s1.x - 10) {
      const midX = Math.round((s1.x + t1.x) / 2 + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        { x: midX, y: p1.y },
        { x: midX, y: p2.y },
        p2,
      ]);
    } else {
      // Target is to the left of source: route cleanly below or above without cutting through boxes
      const goBelow = p2.y >= p1.y;
      const clearanceY = goBelow
        ? Math.max(sourceNode.y + sourceNode.height, targetNode.y + targetNode.height) + 38 + channelOffset
        : Math.min(sourceNode.y, targetNode.y) - 38 + channelOffset;
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: s1.x, y: clearanceY },
        { x: t1.x, y: clearanceY },
        t1,
        p2,
      ]);
    }
  }

  // 4. Left-to-Right (Reverse horizontal flow, e.g. node on the right sending left into right port of node on the left)
  if (srcSide === 'left' && tgtSide === 'right') {
    if (Math.abs(p1.y - p2.y) <= 4 && p2.x < p1.x) {
      return simplifyOrthogonalPoints([p1, p2]);
    }
    if (s1.x >= t1.x - 10) {
      const midX = Math.round((s1.x + t1.x) / 2 + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        { x: midX, y: p1.y },
        { x: midX, y: p2.y },
        p2,
      ]);
    }
  }

  // 5. Bottom-to-Top (Downward flow or upward loopback)
  if (srcSide === 'bottom' && tgtSide === 'top') {
    if (Math.abs(p1.x - p2.x) <= 4 && p2.y > p1.y) {
      return simplifyOrthogonalPoints([p1, p2]);
    }
    if (t1.y >= s1.y - 10) {
      const midY = Math.round((s1.y + t1.y) / 2 + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: midY },
        { x: p2.x, y: midY },
        p2,
      ]);
    } else {
      // Upward loopback from bottom of lower node to top of upper node
      const detourX =
        p2.x < p1.x
          ? Math.min(sourceNode.x, targetNode.x) - 38 + channelOffset
          : Math.max(sourceNode.x + sourceNode.width, targetNode.x + targetNode.width) + 38 + channelOffset;
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: detourX, y: s1.y },
        { x: detourX, y: t1.y },
        t1,
        p2,
      ]);
    }
  }

  // 6. Top-to-Bottom (Upward flow from top of lower node to bottom of upper node)
  if (srcSide === 'top' && tgtSide === 'bottom') {
    if (Math.abs(p1.x - p2.x) <= 4 && p2.y < p1.y) {
      return simplifyOrthogonalPoints([p1, p2]);
    }
    if (s1.y >= t1.y - 10) {
      // If rising a long distance across rows, step out to s1.y first then shift horizontally to p2.x
      // so the vertical climb happens in the target's column rather than cutting through a box above sourceNode!
      const riseDist = p1.y - p2.y;
      const stepY = riseDist > 260 ? s1.y + channelOffset : Math.round((s1.y + t1.y) / 2 + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: stepY },
        { x: p2.x, y: stepY },
        p2,
      ]);
    }
  }

  // 7. Bottom-to-Left (L-shape down then right into left port, or step around)
  if (srcSide === 'bottom' && tgtSide === 'left') {
    if (p2.x >= p1.x + 12 && p2.y >= p1.y + 12) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: p2.y },
        p2,
      ]);
    }
    if (t1.x >= p1.x && p2.y < s1.y) {
      const stepX = Math.round(t1.x + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: stepX, y: s1.y },
        { x: stepX, y: p2.y },
        p2,
      ]);
    }
    const midY = Math.round(Math.max(s1.y, (s1.y + p2.y) / 2) + channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      { x: p1.x, y: midY },
      { x: t1.x, y: midY },
      t1,
      p2,
    ]);
  }

  // 8. Bottom-to-Right (Down then left into right port — guarantees arrow points LEFT into right port without reversing!)
  if (srcSide === 'bottom' && tgtSide === 'right') {
    if (p1.x >= p2.x + 12 && p2.y >= p1.y + 12) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: p2.y },
        p2,
      ]);
    }
    if (p1.x >= t1.x && p2.y < s1.y) {
      // Source is to the right of target, but target port is higher than source bottom:
      // Step down to s1.y, go left to t1.x, then go up to p2.y, then left into p2!
      const turnX = Math.round(t1.x + Math.max(0, channelOffset));
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: turnX, y: s1.y },
        { x: turnX, y: p2.y },
        p2,
      ]);
    }
    const detourX = Math.max(sourceNode.x + sourceNode.width, t1.x) + 32 + Math.max(0, channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: detourX, y: s1.y },
      { x: detourX, y: p2.y },
      p2,
    ]);
  }

  // 9. Right-to-Top (Right then down into top port — guarantees arrow points DOWN into top port!)
  if (srcSide === 'right' && tgtSide === 'top') {
    if (edge.routeType === 'loop-around') {
      let maxRight = Math.max(sourceNode.x + sourceNode.width, targetNode.x + targetNode.width);
      if (nodeMap) {
        const minY = Math.min(p1.y, t1.y) - 20;
        const maxY = Math.max(p1.y, t1.y) + 20;
        nodeMap.forEach((n) => {
          if (n.y + n.height >= minY && n.y <= maxY && n.x >= sourceNode.x) {
            maxRight = Math.max(maxRight, n.x + n.width);
          }
        });
      }
      const detourX = Math.round(maxRight + 45 + Math.abs(channelOffset));
      return simplifyOrthogonalPoints([
        p1,
        { x: detourX, y: p1.y },
        { x: detourX, y: t1.y },
        { x: p2.x, y: t1.y },
        p2,
      ]);
    }
    if (p2.x >= p1.x + 12 && p2.y >= p1.y + 12) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p2.x, y: p1.y },
        p2,
      ]);
    }
    if (p2.x >= s1.x && t1.y < p1.y) {
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: s1.x, y: t1.y + channelOffset },
        { x: p2.x, y: t1.y + channelOffset },
        p2,
      ]);
    }
    const gapTop = sourceNode.y + sourceNode.height + 20;
    const gapBottom = Math.max(gapTop, t1.y);
    const midY = Math.round((gapTop + gapBottom) / 2 + channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: s1.x, y: midY },
      { x: p2.x, y: midY },
      p2,
    ]);
  }

  // 10. Right-to-Bottom (Right then up into bottom port — guarantees arrow points UP into bottom port!)
  if (srcSide === 'right' && tgtSide === 'bottom') {
    if (p2.x >= p1.x + 12 && p1.y >= p2.y + 12) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p2.x, y: p1.y },
        p2,
      ]);
    }
    // If target is above source but p2.x is to the left of p1.x, cross horizontally in the gap ABOVE sourceNode
    if (p1.y > p2.y) {
      const gapBottom = sourceNode.y - 20;
      const gapTop = Math.min(gapBottom, t1.y);
      const midY = Math.round((gapTop + gapBottom) / 2 + channelOffset);
      return simplifyOrthogonalPoints([
        p1,
        s1,
        { x: s1.x, y: midY },
        { x: p2.x, y: midY },
        p2,
      ]);
    }
    const midY = Math.max(t1.y, p1.y + 28) + channelOffset;
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: s1.x, y: midY },
      { x: p2.x, y: midY },
      p2,
    ]);
  }

  // 11. Top-to-Left (Up then right into left port — guarantees arrow points RIGHT into left port!)
  if (srcSide === 'top' && tgtSide === 'left') {
    if (t1.x >= p1.x && p2.y <= s1.y) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: p2.y },
        p2,
      ]);
    }
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: t1.x, y: s1.y },
      t1,
      p2,
    ]);
  }

  // 12. Left-to-Bottom (Left then up/down into bottom port — guarantees arrow points UP into bottom port!)
  if (srcSide === 'left' && tgtSide === 'bottom') {
    if (p2.x <= s1.x && p1.y >= t1.y) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p2.x, y: p1.y },
        p2,
      ]);
    }
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: s1.x, y: t1.y },
      t1,
      p2,
    ]);
  }

  // 13. Left-to-Top (Left then down into top port — guarantees arrow points DOWN into top port!)
  if (srcSide === 'left' && tgtSide === 'top') {
    if (p2.x <= s1.x && p1.y <= t1.y) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p2.x, y: p1.y },
        p2,
      ]);
    }
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: s1.x, y: t1.y },
      t1,
      p2,
    ]);
  }

  // 13b. Top-to-Right (Up then left into right port, or arch above targetNode if targetNode is to the right of sourceNode)
  if (srcSide === 'top' && tgtSide === 'right') {
    if (p1.x >= p2.x + 12 && p2.y <= p1.y - 12) {
      return simplifyOrthogonalPoints([
        p1,
        { x: p1.x, y: p2.y },
        p2,
      ]);
    }
    const archY = Math.min(s1.y, targetNode.y - 28) - Math.abs(channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      { x: p1.x, y: archY },
      { x: t1.x, y: archY },
      t1,
      p2,
    ]);
  }

  // 14. Universal Perpendicular Fallback (always goes p1 -> s1 -> orthogonal bridge -> t1 -> p2)
  const srcHorizontal = srcSide === 'left' || srcSide === 'right';
  const tgtHorizontal = tgtSide === 'left' || tgtSide === 'right';

  if (srcHorizontal && tgtHorizontal) {
    const midX =
      srcSide === 'left' && tgtSide === 'left'
        ? Math.round(Math.min(s1.x, t1.x) - Math.abs(channelOffset))
        : srcSide === 'right' && tgtSide === 'right'
        ? Math.round(Math.max(s1.x, t1.x) + Math.abs(channelOffset))
        : Math.round((s1.x + t1.x) / 2 + channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: midX, y: s1.y },
      { x: midX, y: t1.y },
      t1,
      p2,
    ]);
  }

  if (!srcHorizontal && !tgtHorizontal) {
    const midY = Math.round((s1.y + t1.y) / 2 + channelOffset);
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: s1.x, y: midY },
      { x: t1.x, y: midY },
      t1,
      p2,
    ]);
  }

  if (srcHorizontal && !tgtHorizontal) {
    return simplifyOrthogonalPoints([
      p1,
      s1,
      { x: t1.x, y: s1.y },
      t1,
      p2,
    ]);
  }

  return simplifyOrthogonalPoints([
    p1,
    s1,
    { x: s1.x, y: t1.y },
    t1,
    p2,
  ]);
}

/**
 * Calculate SVG orthogonal step path string between two nodes
 */
export function calculateOrthogonalPath(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): string {
  const waypoints = calculateOrthogonalWaypoints(sourceNode, targetNode, edge, allEdges, nodeMap);
  return pointsToRoundedSvgPath(waypoints, 8);
}

/**
 * Calculate directional chevrons (x, y, angle in degrees) along segments of an edge
 * so users can effortlessly read flow direction at a glance along any horizontal or vertical run.
 */
export function calculateEdgeDirectionArrows(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): Array<{ x: number; y: number; angle: number }> {
  const waypoints = calculateOrthogonalWaypoints(sourceNode, targetNode, edge, allEdges, nodeMap);
  if (waypoints.length < 2) return [];

  const labelPt = edge.label
    ? calculateEdgeLabelPos(sourceNode, targetNode, edge, allEdges, nodeMap)
    : null;

  // Find longest segment index (where label badge sits by default if edge.label exists)
  let longestIdx = 0;
  let longestLen = -1;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const segLen = Math.hypot(
      waypoints[i + 1].x - waypoints[i].x,
      waypoints[i + 1].y - waypoints[i].y
    );
    if (segLen > longestLen) {
      longestLen = segLen;
      longestIdx = i;
    }
  }

  const arrows: Array<{ x: number; y: number; angle: number }> = [];
  const labelBoxHalfW = edge.label ? estimateEdgeLabelBoxWidth(edge.label, 9.5, 24) / 2 + 16 : 38;
  const labelBoxHalfH = 22;

  const isClearOfLabel = (pt: { x: number; y: number }) => {
    if (!labelPt) return true;
    return (
      Math.abs(pt.x - labelPt.x) > labelBoxHalfW ||
      Math.abs(pt.y - labelPt.y) > labelBoxHalfH
    );
  };

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);

    if (segLen < 110) continue;

    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const hasDefaultLabelHere = Boolean(edge.label && edge.labelRatio === undefined && i === longestIdx);

    if (segLen >= 340 && !hasDefaultLabelHere) {
      // Very long segment: place 2 directional chevrons at 35% and 70%
      const candidates = [0.35, 0.7];
      for (const t of candidates) {
        const pt = {
          x: Math.round(a.x + dx * t),
          y: Math.round(a.y + dy * t),
          angle,
        };
        if (isClearOfLabel(pt)) {
          arrows.push(pt);
        }
      }
    } else {
      const t = hasDefaultLabelHere ? 0.78 : 0.52;
      const pt = {
        x: Math.round(a.x + dx * t),
        y: Math.round(a.y + dy * t),
        angle,
      };
      if (isClearOfLabel(pt)) {
        arrows.push(pt);
      } else {
        // Shift arrow away from label along the same segment if room permits
        const altT = t < 0.55 ? 0.84 : 0.18;
        const altPt = {
          x: Math.round(a.x + dx * altT),
          y: Math.round(a.y + dy * altT),
          angle,
        };
        if (isClearOfLabel(altPt)) {
          arrows.push(altPt);
        }
      }
    }
  }

  return arrows;
}

let sharedMeasureCtx: CanvasRenderingContext2D | null = null;

/**
 * Accurately measures and computes the required width of an SVG badge box
 * so that Thai + English text never overflows out of the rectangle.
 */
export function estimateEdgeLabelBoxWidth(
  text: string,
  fontSize: number = 9.5,
  paddingX: number = 24
): number {
  if (!text) return 54;

  // 1. Visual character width estimation (accounts for Thai combining marks & wide glyphs)
  const thaiCombiningRegex = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/;
  const wideCharRegex = /[A-ZWM—✨✏️🗑️🔄🟢🚫]/;
  let heuristicWidth = 0;
  for (const ch of text) {
    if (thaiCombiningRegex.test(ch)) {
      heuristicWidth += fontSize * 0.14;
    } else if (ch === ' ') {
      heuristicWidth += fontSize * 0.36;
    } else if (wideCharRegex.test(ch)) {
      heuristicWidth += fontSize * 0.8;
    } else {
      heuristicWidth += fontSize * 0.68;
    }
  }

  // 2. Browser Canvas 2D exact text measurement when available
  let canvasMeasuredWidth = 0;
  if (typeof document !== 'undefined') {
    try {
      if (!sharedMeasureCtx) {
        const canvas = document.createElement('canvas');
        sharedMeasureCtx = canvas.getContext('2d');
      }
      if (sharedMeasureCtx) {
        sharedMeasureCtx.font = `700 ${fontSize}px Inter, "Noto Sans Thai", "Sarabun", ui-sans-serif, system-ui, sans-serif`;
        canvasMeasuredWidth = sharedMeasureCtx.measureText(text).width * 1.06;
      }
    } catch {
      // Fallback to heuristicWidth
    }
  }

  return Math.max(54, Math.ceil(Math.max(heuristicWidth, canvasMeasuredWidth) + paddingX));
}

/**
 * Backwards-compatible single arrow helper
 */
export function calculateEdgeDirectionArrow(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): { x: number; y: number; angle: number } | null {
  const list = calculateEdgeDirectionArrows(sourceNode, targetNode, edge, allEdges, nodeMap);
  return list.length > 0 ? list[0] : null;
}

/**
 * Projects any canvas point onto the closest point along an orthogonal polyline (waypoints),
 * returning both the snapped point on the line and the normalized distance ratio (0..1) along the total path.
 */
export function projectPointOntoWaypoints(
  waypoints: Point[],
  targetPt: Point
): { point: Point; ratio: number } {
  if (waypoints.length === 0) {
    return { point: { x: Math.round(targetPt.x), y: Math.round(targetPt.y) }, ratio: 0.5 };
  }
  if (waypoints.length === 1) {
    return { point: { x: Math.round(waypoints[0].x), y: Math.round(waypoints[0].y) }, ratio: 0.5 };
  }

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = Math.hypot(
      waypoints[i + 1].x - waypoints[i].x,
      waypoints[i + 1].y - waypoints[i].y
    );
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 1) {
    return { point: { x: Math.round(waypoints[0].x), y: Math.round(waypoints[0].y) }, ratio: 0.5 };
  }

  let bestDist = Infinity;
  let bestCumDist = totalLen * 0.5;
  let cumBefore = 0;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const len = segLengths[i];
    if (len > 0.5) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const rawU = ((targetPt.x - a.x) * dx + (targetPt.y - a.y) * dy) / (len * len);
      const u = Math.max(0, Math.min(1, rawU));
      const qx = a.x + u * dx;
      const qy = a.y + u * dy;
      const d = Math.hypot(targetPt.x - qx, targetPt.y - qy);
      if (d < bestDist) {
        bestDist = d;
        bestCumDist = cumBefore + u * len;
      }
    }
    cumBefore += len;
  }

  // Keep a small margin from the start port & target arrowhead so the box stays neatly on the line
  const margin = Math.min(22, totalLen * 0.12);
  const clampedDist = Math.max(margin, Math.min(totalLen - margin, bestCumDist));
  const ratio = Number((clampedDist / totalLen).toFixed(4));

  return {
    point: getPointAlongWaypointsByRatio(waypoints, ratio),
    ratio,
  };
}

/**
 * Computes the exact (x, y) point directly on the polyline at normalized distance `ratio` (0..1).
 */
export function getPointAlongWaypointsByRatio(waypoints: Point[], ratio: number): Point {
  if (waypoints.length === 0) return { x: 0, y: 0 };
  if (waypoints.length === 1) return { x: Math.round(waypoints[0].x), y: Math.round(waypoints[0].y) };

  const segLengths: number[] = [];
  let totalLen = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = Math.hypot(
      waypoints[i + 1].x - waypoints[i].x,
      waypoints[i + 1].y - waypoints[i].y
    );
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen <= 1) {
    return { x: Math.round(waypoints[0].x), y: Math.round(waypoints[0].y) };
  }

  const clampedRatio = Math.max(0.04, Math.min(0.96, ratio));
  const targetDist = clampedRatio * totalLen;

  let acc = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = segLengths[i];
    if (acc + len >= targetDist || i === waypoints.length - 2) {
      const localU = len > 0.5 ? Math.max(0, Math.min(1, (targetDist - acc) / len)) : 0.5;
      const a = waypoints[i];
      const b = waypoints[i + 1];
      return {
        x: Math.round(a.x + (b.x - a.x) * localU),
        y: Math.round(a.y + (b.y - a.y) * localU),
      };
    }
    acc += len;
  }

  const last = waypoints[waypoints.length - 1];
  return { x: Math.round(last.x), y: Math.round(last.y) };
}

/**
 * Calculate badge label position for an edge based on actual waypoints.
 * Strictly keeps the label box attached directly on the edge line at all times.
 */
export function calculateEdgeLabelPos(
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  edge: ProcessEdge,
  allEdges?: ProcessEdge[],
  nodeMap?: Map<string, ProcessNode>
): Point {
  const waypoints = calculateOrthogonalWaypoints(sourceNode, targetNode, edge, allEdges, nodeMap);
  if (waypoints.length < 2) {
    return {
      x: Math.round((sourceNode.x + targetNode.x) / 2),
      y: Math.round((sourceNode.y + targetNode.y) / 2),
    };
  }

  // 1. If edge has a saved position ratio along the line, place the box at that exact point on the line
  if (typeof edge.labelRatio === 'number' && !isNaN(edge.labelRatio)) {
    return getPointAlongWaypointsByRatio(waypoints, edge.labelRatio);
  }

  // 2. Default: midpoint of the longest segment (and if legacy labelOffset exists, project it onto the line)
  let bestIdx = 0;
  let bestLen = -1;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const len = Math.hypot(
      waypoints[i + 1].x - waypoints[i].x,
      waypoints[i + 1].y - waypoints[i].y
    );
    if (len > bestLen) {
      bestLen = len;
      bestIdx = i;
    }
  }

  const a = waypoints[bestIdx];
  const b = waypoints[bestIdx + 1];
  const midPt = {
    x: Math.round((a.x + b.x) / 2),
    y: Math.round((a.y + b.y) / 2),
  };

  if (edge.labelOffset && (edge.labelOffset.x || edge.labelOffset.y)) {
    return projectPointOntoWaypoints(waypoints, {
      x: midPt.x + (edge.labelOffset.x || 0),
      y: midPt.y + (edge.labelOffset.y || 0),
    }).point;
  }

  return midPt;
}

/**
 * Compute updated orthogonal waypoints when a user drags segment `segIdx`
 * (horizontal segment dragged up/down, or vertical segment dragged left/right).
 */
export function computeDraggedEdgeWaypoints(
  initialPoints: Point[],
  segIdx: number,
  isHorizontal: boolean,
  canvasPos: Point,
  sourceNode: ProcessNode,
  targetNode: ProcessNode,
  sourceHandle: HandlePosition,
  targetHandle: HandlePosition
): Point[] {
  if (initialPoints.length < 2) return initialPoints;
  const pts = initialPoints.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  const n = pts.length;
  const pFirst = { ...pts[0] };
  const pLast = { ...pts[n - 1] };
  const srcSide = getHandleSide(sourceHandle);
  const tgtSide = getHandleSide(targetHandle);
  const STUB = 26;

  // 1. Straight 2-point segment: split into orthogonal step
  if (n === 2) {
    const s1 = stepOutward(pFirst, srcSide, STUB);
    const t1 = stepOutward(pLast, tgtSide, STUB);
    if (isHorizontal) {
      const newY = Math.round(canvasPos.y);
      return simplifyOrthogonalPoints([
        pFirst,
        { x: s1.x, y: pFirst.y },
        { x: s1.x, y: newY },
        { x: t1.x, y: newY },
        { x: t1.x, y: pLast.y },
        pLast,
      ]);
    } else {
      const newX = Math.round(canvasPos.x);
      return simplifyOrthogonalPoints([
        pFirst,
        { x: pFirst.x, y: s1.y },
        { x: newX, y: s1.y },
        { x: newX, y: t1.y },
        { x: pLast.x, y: t1.y },
        pLast,
      ]);
    }
  }

  // 2. Interior segment (neither endpoint is pFirst or pLast)
  if (segIdx > 0 && segIdx < n - 2) {
    if (isHorizontal) {
      const newY = Math.round(canvasPos.y);
      pts[segIdx].y = newY;
      pts[segIdx + 1].y = newY;
    } else {
      const newX = Math.round(canvasPos.x);
      pts[segIdx].x = newX;
      pts[segIdx + 1].x = newX;
    }
    return pts;
  }

  // 3. First segment (segIdx === 0)
  if (segIdx === 0) {
    const s1 = stepOutward(pFirst, srcSide, STUB);
    if (isHorizontal) {
      const newY = Math.round(canvasPos.y);
      // If within sourceNode vertical span on left/right side, slide along sourceNode side
      if (
        (srcSide === 'left' || srcSide === 'right') &&
        newY >= sourceNode.y + 10 &&
        newY <= sourceNode.y + sourceNode.height - 10
      ) {
        pts[0].y = newY;
        pts[1].y = newY;
        return pts;
      }
      if (srcSide === 'top' || srcSide === 'bottom') {
        pts[1].y = newY;
        return simplifyOrthogonalPoints([pFirst, { x: pFirst.x, y: newY }, ...pts.slice(1)]);
      }
      return simplifyOrthogonalPoints([
        pFirst,
        { x: s1.x, y: pFirst.y },
        { x: s1.x, y: newY },
        { x: pts[1].x, y: newY },
        ...pts.slice(2),
      ]);
    } else {
      const newX = Math.round(canvasPos.x);
      if (
        (srcSide === 'top' || srcSide === 'bottom') &&
        newX >= sourceNode.x + 10 &&
        newX <= sourceNode.x + sourceNode.width - 10
      ) {
        pts[0].x = newX;
        pts[1].x = newX;
        return pts;
      }
      if (srcSide === 'left' || srcSide === 'right') {
        pts[1].x = newX;
        return simplifyOrthogonalPoints([pFirst, { x: newX, y: pFirst.y }, ...pts.slice(1)]);
      }
      return simplifyOrthogonalPoints([
        pFirst,
        { x: pFirst.x, y: s1.y },
        { x: newX, y: s1.y },
        { x: newX, y: pts[1].y },
        ...pts.slice(2),
      ]);
    }
  }

  // 4. Last segment (segIdx === n - 2)
  const t1 = stepOutward(pLast, tgtSide, STUB);
  if (isHorizontal) {
    const newY = Math.round(canvasPos.y);
    if (
      (tgtSide === 'left' || tgtSide === 'right') &&
      newY >= targetNode.y + 10 &&
      newY <= targetNode.y + targetNode.height - 10
    ) {
      pts[n - 2].y = newY;
      pts[n - 1].y = newY;
      return pts;
    }
    if (tgtSide === 'top' || tgtSide === 'bottom') {
      return simplifyOrthogonalPoints([
        ...pts.slice(0, n - 2),
        { x: pts[n - 2].x, y: newY },
        { x: pLast.x, y: newY },
        pLast,
      ]);
    }
    return simplifyOrthogonalPoints([
      ...pts.slice(0, n - 2),
      { x: pts[n - 2].x, y: newY },
      { x: t1.x, y: newY },
      { x: t1.x, y: pLast.y },
      pLast,
    ]);
  } else {
    const newX = Math.round(canvasPos.x);
    if (
      (tgtSide === 'top' || tgtSide === 'bottom') &&
      newX >= targetNode.x + 10 &&
      newX <= targetNode.x + targetNode.width - 10
    ) {
      pts[n - 2].x = newX;
      pts[n - 1].x = newX;
      return pts;
    }
    if (tgtSide === 'left' || tgtSide === 'right') {
      return simplifyOrthogonalPoints([
        ...pts.slice(0, n - 2),
        { x: newX, y: pts[n - 2].y },
        { x: newX, y: pLast.y },
        pLast,
      ]);
    }
    return simplifyOrthogonalPoints([
      ...pts.slice(0, n - 2),
      { x: newX, y: pts[n - 2].y },
      { x: newX, y: t1.y },
      { x: pLast.x, y: t1.y },
      pLast,
    ]);
  }
}
