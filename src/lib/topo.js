function decodeArcs(topology) {
  const { scale, translate } = topology.transform;
  return topology.arcs.map((arc) => {
    let x = 0;
    let y = 0;
    return arc.map(([dx, dy]) => {
      x += dx;
      y += dy;
      return [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    });
  });
}

function stitchRing(ring, arcs) {
  const points = [];
  ring.forEach((index, k) => {
    const arc = index < 0 ? [...arcs[~index]].reverse() : arcs[index];
    for (let i = k ? 1 : 0; i < arc.length; i += 1) points.push(arc[i]);
  });
  return points;
}

/**
 * 把 St. Himark 的 TopoJSON 投到本地 SVG 坐标（y 轴翻转）。
 * 返回 { id, c, rings, d, rmax }，其中 c 为原型使用的首环质心。
 */
export function buildMapFeatures(topology, width, height, pad = 12) {
  const arcs = decodeArcs(topology);
  const polys = topology.objects.StHimark.geometries.map((g) => ({
    id: g.properties.id,
    rings: g.arcs.map((ring) => stitchRing(ring, arcs)),
  }));
  const points = polys.flatMap((p) => p.rings.flat());
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dx = maxX - minX;
  const dy = maxY - minY;
  const s = Math.min((width - pad * 2) / dx, (height - pad * 2) / dy);
  const ox = (width - dx * s) / 2;
  const oy = (height - dy * s) / 2;
  const project = ([x, y]) => [ox + (x - minX) * s, oy + (maxY - y) * s];

  return polys.map(({ id, rings: raw }) => {
    const rings = raw.map((ring) => ring.map(project));
    const first = rings[0];
    const cx = first.reduce((a, p) => a + p[0], 0) / first.length;
    const cy = first.reduce((a, p) => a + p[1], 0) / first.length;
    const d = rings
      .map((ring) => `M${ring.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join('L')}Z`)
      .join('');
    let rmax = Infinity;
    for (const p of first) {
      rmax = Math.min(rmax, Math.hypot(p[0] - cx, p[1] - cy));
    }
    return { id, c: [cx, cy], d, rmax: Math.max(5, rmax * 0.72) };
  });
}
