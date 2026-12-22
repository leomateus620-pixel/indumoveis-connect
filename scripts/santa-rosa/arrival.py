"""Offline survey. Run from the repository root with --cache <outside git>.
Requires scripts/santa-rosa/requirements-arrival.txt. Source-specific
measurements remain separate. No street imagery or census household records.
"""

import argparse
import hashlib
import json
import math
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
from canopies import load_canopy_height
from footprints import load_footprints
from PIL import Image
from pyproj import Geod, Transformer
from pyproj.enums import TransformDirection
from scipy import ndimage
from scipy.ndimage import gaussian_filter1d
from shapely import segmentize, set_precision, transform
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import nearest_points, unary_union
from sources import CRS, SCENE_AXES, SCENE_ORIGIN, SCENE_SCALE, load_source

cache = argparse.ArgumentParser(description=__doc__)
cache.add_argument("--cache", type=Path, required=True)
cache = cache.parse_args().cache
cache.mkdir(parents=True, exist_ok=True)
source = Path(__file__).with_name("arrival-osm.json")
url = "https://api.openstreetmap.org/api/0.6/map.json?bbox=-54.4805,-27.8600,-54.4720,-27.8415"


def dump(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n")


if not source.exists():
    raw = cache / "osm.json"
    if not raw.exists():
        urlretrieve(url, raw)
    geo = json.loads(raw.read_text())["elements"]
    fields = {
        "highway",
        "bridge",
        "waterway",
        "layer",
        "junction",
        "oneway",
        "access",
        "noexit",
        "surface",
        "lanes",
        "width",
        "building",
        "name",
        "barrier",
        "entrance",
        "traffic_signals",
    }
    items = [
        {
            **{
                k: t[k]
                for k in ("type", "id", "lon", "lat", "nodes", "version", "timestamp")
                if k in t
            },
            "tags": {k: v for k, v in t.get("tags", {}).items() if k in fields},
        }
        for t in geo
        if t["type"] in ("way", "node")
    ]
    dump(
        source,
        {
            "source": url,
            "retrieved": datetime.fromtimestamp(raw.stat().st_mtime, timezone.utc).date().isoformat(),
            "sha256": hashlib.sha256(raw.read_bytes()).hexdigest(),
            "license": "© OpenStreetMap contributors, https://www.openstreetmap.org/copyright, https://opendatacommons.org/licenses/odbl/1-0/",
            "elements": items,
        },
    )
geo = json.loads(source.read_text())["elements"]
ns = {v["id"]: v for v in geo if v["type"] == "node"}
ws = {v["id"]: v for v in geo if v["type"] == "way"}
origin = np.array([-54.4777125, -27.8434439])
scale = np.array([math.cos(math.radians(origin[1])), 1]) * math.pi * 6378137 / 180
offset = SCENE_AXES.T @ ((np.array([148.2, 98.675]) - SCENE_ORIGIN) / SCENE_SCALE)


def en(lon, lat):
    return np.array([lon, lat]) * scale - (origin * scale - offset)


def xy(i):
    return en(ns[i]["lon"], ns[i]["lat"])


def metric(p):
    return np.round(SCENE_ORIGIN / SCENE_SCALE + SCENE_AXES @ p, 2).tolist()


def ll(i):
    return [ns[i]["lon"], ns[i]["lat"]]


aids = [891242799, 1547027379, 891242801, 1236980174, 447054088]
ids = [i for way in aids for i in ws[way]["nodes"][:-1]] + [7776485886]
axis = LineString([xy(i) for i in ids])
s0 = axis.project(Point(xy(2129522111))) - 14


def stage(pt):
    return round(axis.project(pt) - s0, 1)


def reach(pt):
    s = axis.project(pt)
    d = (
        np.array(axis.interpolate(s + 0.2).coords[0])
        - axis.interpolate(s - 0.2).coords[0]
    )
    delta = np.array(pt.coords[0]) - axis.interpolate(s).coords[0]
    return round(
        axis.distance(pt) * (1 if d[1] * delta[0] > d[0] * delta[1] else -1), 1
    )


tf = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
elev = (
    np.array(Image.open("public/landscape/santa-rosa/relief.png").convert("L")).astype(
        float
    )
    - 128
    + 323
)
outputs = Path("src/features/commercial-map/arrival")
# Use the existing urban drawing transform for vectors. Convert the AEQD
# samples through lon/lat instead of silently translating the road by 6 m.


def adjust(x, y):
    lon, lat = tf.transform(x, y, direction=TransformDirection.INVERSE)
    return (np.asarray(lon) - origin[0]) * scale[0] + offset[0], (
        np.asarray(lat) - origin[1]
    ) * scale[1] + offset[1]


for a, b in zip(aids, aids[1:]):
    assert ws[a]["nodes"][-1] == ws[b]["nodes"][0]
assert [ll(i) for i in ws[447054088]["nodes"]] == next(
    w
    for w in json.loads(Path("scripts/santa-rosa/frontage-roads.geojson").read_text())[
        "features"
    ]
    if w["id"] == "way/447054088"
)["geometry"]["coordinates"]
# Grade proxy. A transverse low percentile damps the contribution of buildings
# and crowns. Smooth across neighbouring source cells, flatten onto existing deck.
north = np.arange(-1580, -319, 10)
axisPts = np.array(axis.coords)
east = np.interp(north, axisPts[:, 1], axisPts[:, 0])
dsm = []
for x, y in zip(east, north):
    u, v = tf.transform(*((np.array([x, y]) - offset) / scale + origin))
    ix, iy = np.rint(np.array([u, -v]) / 16 + 255.5).astype(int)
    dsm.append(np.percentile(elev[iy - 1 : iy + 2, ix - 2 : ix + 3], 30))
h = gaussian_filter1d(np.array(dsm), 2.4)
grade = (h - np.interp(-370, north, h)) * np.clip((-north - 375) / 60, 0, 1)
dump(
    outputs / "axis.json",
    dict(
        approach=[ll(i) for i in ids],
        relative=np.round(grade, 3).tolist(),
        north=int(north[0]),
        step=10,
    ),
)
# The mask ends before the registered Rua Brasil neighbourhood.
bounds = [24, -1544, 402, -369]
shoulder = [296, -369, 411, -149]
window = box(*bounds).union(box(*shoulder))
streets = []
linework = []
crossings = []
for i, w in ws.items():
    t = w["tags"]
    if i in aids or not ("highway" in t or "waterway" in t):
        continue
    line = LineString([xy(n) for n in w["nodes"]])
    if not line.intersects(window):
        continue
    stream = "waterway" in t
    if stream and i != 585996134:
        continue
    if stream:
        assert line.intersects(LineString([xy(n) for n in ws[891242801]["nodes"]]))
    width = 5.6 if stream else (3.8 if t.get("highway") == "service" else 6.8)
    parts = line.intersection(window)
    for poly in getattr(parts, "geoms", [parts]):
        if poly.length < 1:
            continue
        if i not in (
            203230187,
            891242798,
            833033190,
            833033189,
            949273418,
            891242797,
            833033191,
            833033345,
            833033346,
            833033188,
        ):
            streets.append(
                [width, int(stream), [metric(p) for p in segmentize(poly, 7).coords]]
            )
        if not stream:
            linework.append(poly.buffer(width / 2 + 0.65))
    common = set(w["nodes"]) & set(ids)
    for k in common:
        pos = w["nodes"].index(k)
        for j in [pos - 1, pos + 1]:
            if 0 <= j < len(w["nodes"]):
                crossings.append(
                    [
                        stage(Point(xy(k))),
                        1 if reach(Point(xy(w["nodes"][j]))) > 0 else -1,
                        width,
                    ]
                )
road = axis.buffer(8.5)
snapshot = json.loads((outputs.parent / "parkSnapshot.generated.json").read_text())


def footprint(coords):
    return Polygon((np.array(coords) - SCENE_ORIGIN) @ SCENE_AXES / SCENE_SCALE)


deck = [
    footprint(p).buffer(1.65)
    for p in snapshot["urban"]["asphalt"]
    if min(q[0] for q in p) < 0
]
clear = unary_union([road, *linework, *deck])
heights, confidence = load_source(cache, "building")
ortho = np.asarray(
    Image.open("public/landscape/santa-rosa/near-detail.webp").convert("RGB")
)
canopy = load_canopy_height(cache)
roofs = []
blocks = []
forecourts = []
# Explicit typology links to public observations. IDs refer to the checksum-pinned
# municipal subset of the Microsoft tile. All window and sign dimensions are estimates.
special = {
    21495: "junction",
    2321: "market",
    9801: "warehouse",
    6178: "station",
    3393: "workshop",
    6924: "corner",
    12727: "terrace",
}
for i, f in enumerate(load_footprints(cache)):
    coords = f["geometry"]["coordinates"][0]
    if not (-80 < coords[0][0] < 510 and -1630 < coords[0][1] < -154):
        continue
    aeqd = shape(f["geometry"]).buffer(0)
    if not isinstance(aeqd, Polygon):
        continue
    p = transform(aeqd, adjust, interleaved=False)
    if not window.contains(p.centroid) or p.area < 16:
        continue
    raw = p.difference(clear)
    p = max(getattr(raw, "geoms", [raw]), key=lambda part: part.area).simplify(0.38)
    if p.area < 16 or not isinstance(p, Polygon):
        continue
    blocks.append(p)
    c = p.centroid

    def cell(step, x, y):
        return round(x / step + 1023.5), round(-y / step + 1023.5)

    u, v = cell(2, aeqd.centroid.x, aeqd.centroid.y)
    color = np.median(ortho[v - 1 : v + 2, u - 1 : u + 2], axis=(0, 1)).astype(int)
    x, y = cell(4, aeqd.centroid.x, aeqd.centroid.y)
    vals = heights[y - 1 : y + 2, x - 1 : x + 2]
    ok = vals[(confidence[y - 1 : y + 2, x - 1 : x + 2] >= 0.6) & (vals >= 2)]
    ht = round(float(np.percentile(ok, 65)), 1) if len(ok) > 1 else 0
    ring = [metric(pt) for pt in list(p.exterior.coords)[:-1]]
    # Identify the face towards the nearest public way, never blindly mirror a block.
    closest = nearest_points(c, axis)[1]
    direction = np.array(closest.coords[0]) - np.array(c.coords[0])

    def weight(edge):
        a, b = edge
        d = np.array(b) - a
        length = np.linalg.norm(d)
        return (
            np.dot(np.mean(edge, axis=0) - c.coords[0], direction)
            / max(np.linalg.norm(direction), 1)
            + min(14, length) * 0.35
        )

    corners = list(p.exterior.coords)
    face = max(range(len(ring)), key=lambda j: weight(corners[j : j + 2]))
    # Frontage along the road, including the corner returns. Do not pave
    # unobserved fields or the floodplain. The surface finish is interpreted.
    stations = [stage(Point(q)) for q in corners]
    setback = min(abs(reach(Point(q))) for q in corners)
    if setback < 25 or i in special:
        forecourts.append(
            [min(stations), max(stations), 1 if reach(c) > 0 else -1, setback, i]
        )
    roofs.append(
        [
            i,
            stage(c),
            reach(c),
            ht,
            "#%02x%02x%02x" % tuple(color),
            face,
            special.get(i, ""),
            ring,
        ]
    )
# Crown candidates are local maxima of the 2 m model. Keep an open pavement.
forbidden = unary_union([clear, *blocks])
peaks = ndimage.maximum_filter(canopy, size=3)
trees = []
used = set()
for row, col in np.argwhere((canopy == peaks) & (canopy >= 4) & (canopy < 40)):
    x, y = (col - 1023.5) * 2, (1023.5 - row) * 2
    if not (22 < x < 405 and -1545 < y < -211):
        continue
    pt = Point(adjust(x, y))
    if not window.contains(pt) or forbidden.distance(pt) < 1.15:
        continue
    if any((row + dy, col + dx) in used for dx in [-1, 0, 1] for dy in [-1, 0, 1]):
        continue
    used.add((row, col))
    trees.append(
        [
            *metric(pt.coords[0]),
            int(canopy[row, col]),
            round(min(6, axis.distance(pt) - 7), 1),
        ]
    )
# Recover the actual unpaved islands and external kerb edges from the same
# offline triangulation used to draw the park. Coordinates are in drawing units.
clip = box(-114, 46, 1, 137)
paved = unary_union(
    [
        set_precision(Polygon(p).buffer(0), 0.0001)
        for p in snapshot["urban"]["asphalt"]
        if Polygon(p).intersects(clip)
    ]
).intersection(clip)


def points(poly):
    return np.round(np.array(poly.coords) / SCENE_SCALE, 3).tolist()


islands = []
edges = []
for r in getattr(paved, "geoms", [paved]):
    if r.area < 5:
        continue
    for hole in r.interiors:
        bed = Polygon(hole)
        if bed.area > 5 and bed.area < 65:
            islands.append(points(bed.buffer(-0.06).simplify(0.043).exterior)[:-1])
    edge = r.exterior.intersection(clip.buffer(-0.1))
    for line in getattr(edge, "geoms", [edge]):
        if line.length > 4:
            edges.append(points(line.simplify(0.04)))
# Broad transverse relief only, zeroed at the avenue. Keep bridge and
# prepared roadbed free of canopy and roof artefacts.
heights_smooth = ndimage.gaussian_filter(ndimage.percentile_filter(elev, 25, 3), 1.25)
cross = []
for n, e0 in zip(north, east):

    def surface(e):
        u, v = tf.transform(*((np.array([e, n]) - offset) / scale + origin))
        return ndimage.map_coordinates(
            heights_smooth, [[255.5 - v / 16], [255.5 + u / 16]], order=1
        )[0]

    cross.append(
        [
            round(
                float(
                    (surface(e0 + delta) - surface(e0)) * np.clip((-n - 386) / 65, 0, 1)
                ),
                2,
            )
            for delta in [-120, 120]
        ]
    )
axisfile = outputs / "axis.json"
dump(
    axisfile,
    dict(
        **json.loads(axisfile.read_text()), cross=cross, east=np.round(east, 2).tolist()
    ),
)
dump(
    outputs / "district.generated.json",
    dict(
        bounds=bounds,
        shoulder=shoulder,
        islands=islands,
        edges=edges,
        forecourts=forecourts,
        roofs=roofs,
        trees=trees,
        streets=streets,
        crossings=crossings,
    ),
)
print(
    len(roofs),
    "roofs",
    len(trees),
    "crowns",
    len(streets),
    "streets",
    len(crossings),
    "joins",
)
print("landmarks", [(r[0], r[1], r[6]) for r in roofs if r[6]])
print(
    "registration",
    [
        (i, round(np.linalg.norm(xy(i) - tf.transform(*ll(i))), 3))
        for i in [2129522111, 7776485951, 2132115206, 7776485906, 2470629442]
    ],
)


# Independent ellipsoidal checks, not odometer distances or a cadastral survey.
geod = Geod(ellps="WGS84")
controls = [2129522111, 7776485951, 2132115206, 7776485906, 2470629442]
for a, b in [*zip(controls, controls[1:]), (controls[0], controls[-1])]:
    geodesic = geod.inv(*ll(a), *ll(b))[2]
    drawing = np.linalg.norm(xy(a) - xy(b))
    print(f"{a} -> {b}: geod {geodesic:.3f}, drawing {drawing:.3f}, delta {drawing-geodesic:.3f} m")
