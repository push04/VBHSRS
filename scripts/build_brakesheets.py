"""Build coach/brakesheet-<type>.js from the Knorr-Bremse piping schematics (TA54006/11A, B, D, E).

Two things come out for each coach type:
  * the drawing itself, path for path, in the 1600-wide page space the diagram data already uses;
  * every connection in the diagram data re-routed along the lines that are really on the sheet.
A connection with no drawn path is printed, because it is an error in the data.

Usage:  python scripts/build_brakesheets.py "<folder with the four PDFs>"
Needs:  pymupdf, node
"""
import collections, heapq, json, math, os, subprocess, sys

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHEETS = {'dtc': 'TA54006_11A', 'mc': 'TA54006_11B', 'tc': 'TA54006_11D', 'ndtc': 'TA54006_11E'}
W = 1600.0

# drawing colour -> medium. Black lines are pipes too (pilot and suspension lines).
MEDIA = {(0, 0, 1): 'MR', (1, .75, 0): 'BP', (.43, .87, 0): 'BC', (.87, 0, .22): 'PB', (1, 0, 0): 'PB', (0, 0, 0): None}


def load_data():
    js = """
global.window = global;
require(process.argv[1] + '/coach/brakediag-dtc.js');
require(process.argv[1] + '/coach/brakediag-types.js');
const t = Object.assign({ dtc: window.BRAKE_DTC }, window.BRAKE_TYPES || {});
const o = {};
for (const k in t) o[k] = { parts: t[k].parts.map(p => [p.t, p.x, p.y, p.k]), pipes: t[k].pipes.map(p => [p.id, p.m, p.pts]) };
process.stdout.write(JSON.stringify(o));
"""
    return json.loads(subprocess.check_output(['node', '-e', js, ROOT.replace('\\', '/')]))


def key(c):
    return tuple(round(v, 2) for v in c) if c else None


def num(v):
    s = '%.1f' % v
    return s[:-2] if s.endswith('.0') else s


def extract(page, k):
    """All paths of the sheet, grouped by look; and the straight segments that can carry air."""
    layers = collections.OrderedDict()
    segs = []
    for d in page.get_drawings():
        stroke, fill = key(d.get('color')), key(d.get('fill'))
        width = round((d.get('width') or 0) * k, 2)
        look = (stroke, fill, width)
        out = layers.setdefault(look, [])
        last = None
        for it in d['items']:
            if it[0] == 'l':
                pts = [it[1], it[2]]
            elif it[0] == 'c':
                pts = [it[1], it[2], it[3], it[4]]
            elif it[0] == 're':
                r = it[1]
                out.append('M%s %sH%sV%sH%sZ' % (num(r.x0 * k), num(r.y0 * k), num(r.x1 * k), num(r.y1 * k), num(r.x0 * k)))
                last = None
                continue
            elif it[0] == 'qu':
                q = it[1]
                pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
                out.append('M' + 'L'.join('%s %s' % (num(p.x * k), num(p.y * k)) for p in pts))
                last = None
                continue
            else:
                continue
            xy = [(p.x * k, p.y * k) for p in pts]
            head = '%s %s' % (num(xy[0][0]), num(xy[0][1]))
            if last != head:
                out.append('M' + head)
            if it[0] == 'l':
                out.append('L%s %s' % (num(xy[1][0]), num(xy[1][1])))
                last = '%s %s' % (num(xy[1][0]), num(xy[1][1]))
                # pipes are the heavy lines; lettering and symbol detail are drawn thin
                if stroke in MEDIA and (d.get('width') or 0) >= 0.7 and math.dist(*xy) > 0.3:
                    segs.append((xy[0], xy[1], MEDIA[stroke]))
            else:
                out.append('C' + ' '.join('%s %s' % (num(x), num(y)) for x, y in xy[1:]))
                last = '%s %s' % (num(xy[3][0]), num(xy[3][1]))
    paths = [{'s': list(s) if s else None, 'f': list(f) if f else None, 'w': w, 'd': ''.join(v)}
             for (s, f, w), v in layers.items() if v]
    return paths, segs


class Net:
    """The drawn lines as a graph."""
    CELL = 40

    def __init__(self, segs, points=()):
        self.pt = []
        self.grid = collections.defaultdict(list)
        self.adj = collections.defaultdict(list)          # node -> [(node, length, medium, bridge)]
        ends = [(self.node(a), self.node(b), m) for a, b, m in segs]
        # a symbol that sits part way along one long stroke needs a point of its own on that stroke
        for p in points:
            for a, b, _ in segs:
                L = math.dist(a, b)
                t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)
                if 0 < t < 1:
                    q = (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))
                    if math.dist(p, q) < 2.5:
                        self.node(q)
        # split each segment where another line ends on it (T junctions)
        for a, b, m in ends:
            if a == b:
                continue
            (ax, ay), (bx, by) = self.pt[a], self.pt[b]
            L = math.hypot(bx - ax, by - ay)
            on = [(0.0, a), (L, b)]
            for n in self.near_box(min(ax, bx) - 1, min(ay, by) - 1, max(ax, bx) + 1, max(ay, by) + 1):
                if n in (a, b):
                    continue
                px, py = self.pt[n]
                t = ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L
                off = abs((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / L
                if 0.4 < t < L - 0.4 and off < 0.9:
                    on.append((t, n))
            on.sort()
            for (t0, u), (t1, v) in zip(on, on[1:]):
                self.link(u, v, t1 - t0, m, False)
        # bridge the gaps a symbol leaves in a line: two free ends facing each other on the same axis
        free = [n for n in range(len(self.pt)) if len(self.adj[n]) == 1]
        for n in free:
            (x, y), (o, _, m, _) = self.pt[n], self.adj[n][0]
            ox, oy = self.pt[o]
            L = math.hypot(x - ox, y - oy) or 1
            ux, uy = (x - ox) / L, (y - oy) / L
            for q in self.near_box(x - 70, y - 70, x + 70, y + 70):
                if q == n:
                    continue
                dx, dy = self.pt[q][0] - x, self.pt[q][1] - y
                ahead, side = dx * ux + dy * uy, abs(dx * uy - dy * ux)
                if 0 < ahead <= 60 and side <= 4:
                    self.link(n, q, ahead + side, m, True)
                elif math.hypot(dx, dy) <= 30:
                    self.link(n, q, math.hypot(dx, dy), m, True)

    def node(self, p):
        cx, cy = int(p[0] // self.CELL), int(p[1] // self.CELL)
        for i in range(cx - 1, cx + 2):
            for j in range(cy - 1, cy + 2):
                for n in self.grid[(i, j)]:
                    if abs(self.pt[n][0] - p[0]) < 0.9 and abs(self.pt[n][1] - p[1]) < 0.9:
                        return n
        self.pt.append(p)
        self.grid[(cx, cy)].append(len(self.pt) - 1)
        return len(self.pt) - 1

    def near_box(self, x0, y0, x1, y1):
        c = self.CELL
        for i in range(int(x0 // c), int(x1 // c) + 1):
            for j in range(int(y0 // c), int(y1 // c) + 1):
                for n in self.grid.get((i, j), ()):
                    x, y = self.pt[n]
                    if x0 <= x <= x1 and y0 <= y <= y1:
                        yield n

    def link(self, u, v, length, medium, bridge):
        self.adj[u].append((v, length, medium, bridge))
        self.adj[v].append((u, length, medium, bridge))

    def anchors(self, p):
        """Line points that belong to the symbol at p."""
        for r in (9, 16, 24, 34):
            found = {n: math.dist(self.pt[n], p) for n in self.near_box(p[0] - r, p[1] - r, p[0] + r, p[1] + r)
                     if math.dist(self.pt[n], p) <= r}
            if found:
                return found
        return {}

    def path(self, a, b, medium):
        src, dst = self.anchors(a), self.anchors(b)
        if not src or not dst:
            return None
        best, prev, heap = {}, {}, []
        for n, d in src.items():
            best[n] = d * 2
            heapq.heappush(heap, (d * 2, n))
        end, end_cost = None, 1e9
        while heap:
            c, n = heapq.heappop(heap)
            if c > best.get(n, 1e18) or c >= end_cost:
                continue
            if n in dst and c + dst[n] * 2 < end_cost:
                end, end_cost = n, c + dst[n] * 2
            for v, length, m, bridge in self.adj[n]:
                w = length * (2.5 if bridge else 1)
                if m and m != medium:
                    w *= 3 if medium in ('MR', 'BP', 'BC', 'PB') else 1.3
                if c + w < best.get(v, 1e18):
                    best[v], prev[v] = c + w, (n, length, m, bridge)
                    heapq.heappush(heap, (c + w, v))
        if end is None:
            return None
        nodes, used, n = [end], collections.Counter(), end
        total = 0.0
        while n in prev:
            p, length, m, bridge = prev[n]
            total += length
            if m and not bridge:
                used[m] += length
            nodes.append(p)
            n = p
        pts = [self.pt[i] for i in reversed(nodes)]
        return pts, used, total


def simplify(pts):
    out = []
    for p in pts:
        if out and math.dist(out[-1], p) < 1.2:
            continue
        if len(out) > 1:
            (ax, ay), (bx, by) = out[-2], out[-1]
            if abs((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) < 1.5 and (p[0] - bx) * (bx - ax) + (p[1] - by) * (by - ay) >= 0:
                out.pop()
        out.append(p)
    return out


def main():
    folder = sys.argv[1]
    data = load_data()
    files = os.listdir(folder)
    for t, stem in SHEETS.items():
        page = pymupdf.open(os.path.join(folder, next(f for f in files if f.startswith(stem))))[0]
        k = W / page.rect.width
        paths, segs = extract(page, k)
        parts = {p[0]: (p[1], p[2]) for p in data[t]['parts']}
        net = Net(segs, parts.values())
        routes, media, bad = {}, {}, []
        for pid, m, pts in data[t]['pipes']:
            at = [parts[x] if isinstance(x, str) else tuple(x) for x in pts]
            tags = [i for i, x in enumerate(pts) if isinstance(x, str)]
            # route from one named part to the next; old hand-entered way points are dropped
            anchors = [0] + [i for i in tags if 0 < i < len(pts) - 1] + [len(pts) - 1]
            out, used = [], collections.Counter()
            for i, j in zip(anchors, anchors[1:]):
                a, b = at[i], at[j]
                r = net.path(a, b, m)
                direct = abs(a[0] - b[0]) + abs(a[1] - b[1])
                if r is None or r[2] > direct * 1.8 + 90:
                    bad.append((pid, pts[i], pts[j], 'no drawn path' if r is None else 'only a long way round'))
                    leg = []
                else:
                    leg = simplify(r[0])[1:-1] if len(r[0]) > 2 else []
                    used.update(r[1])
                if not out:
                    out.append(pts[i] if isinstance(pts[i], str) else [round(a[0], 1), round(a[1], 1)])
                out.extend([round(x, 1), round(y, 1)] for x, y in leg)
                out.append(pts[j] if isinstance(pts[j], str) else [round(b[0], 1), round(b[1], 1)])
            routes[pid] = out
            if used:
                top, n = used.most_common(1)[0]
                if top != m and n > 25:
                    media[pid] = top
        sheet = {'w': int(W), 'h': round(page.rect.height * k), 'paths': paths, 'routes': routes, 'media': media,
                 'broken': sorted({b[0] for b in bad})}
        dest = os.path.join(ROOT, 'coach', 'brakesheet-%s.js' % t)
        with open(dest, 'w', encoding='utf-8', newline='\n') as f:
            f.write('/* Generated by scripts/build_brakesheets.py from %s. Do not edit by hand. */\n' % stem.replace('_', '/'))
            f.write('(window.BRAKE_SHEETS = window.BRAKE_SHEETS || {}).%s = %s;\n' % (t, json.dumps(sheet, separators=(',', ':'))))
        print(t, 'paths', len(paths), 'segments', len(segs), 'pipes', len(routes), 'recoloured', len(media), 'unrouted', len(bad),
              'kB', os.path.getsize(dest) // 1024)
        for b in bad:
            print('    ', b)
        for p, m in media.items():
            print('     colour', p, dict((x[0], x[1]) for x in data[t]['pipes'])[p], '->', m)


if __name__ == '__main__':
    main()
