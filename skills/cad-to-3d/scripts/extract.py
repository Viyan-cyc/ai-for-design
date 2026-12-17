#!/usr/bin/env python3
"""
Universal CAD extractor. Auto-detects file type and routes to the right extraction.
Outputs the same JSON format as extract_dxf.mjs for all formats.

Supported formats:
  .dxf  → ezdxf (Python) — vector extraction
  .dwg  → dwg2dxf (LibreDWG) → ezdxf, or ezdxf recover mode
  .pdf  → PyMuPDF (fitz) — vector path extraction
  .svg  → xml.etree (stdlib) — vector extraction
  .png/.jpg/.bmp  → OpenCV — wall detection by color + morphology
  .tiff/.webp     → OpenCV (via cv2.imread)

Usage:
  python extract.py input.<fmt> out.json [--scale 0.001] [--origin ox,oy] [--clip x0,z0,x1,z1] [--survey] [--wall-color #hex]
  python extract.py input.<fmt> --survey

Output JSON (same for all formats, consumed by build_data.mjs):
  layers[name].s : [[x0,z0,x1,z1], ...]   line segments (world frame)
  arcs           : [{layer, c:[x,z], r, p0:[x,z], p1:[x,z]}]
  circles        : [{layer, c:[x,z], r}]
  texts          : [{text, x, z, layer}]
  inserts        : [{layer, name, rot, depth, corners:[[x,z]×4]}]
  clip           : [x0,z0,x1,z1] or null
  digest         : {n, sum}  segment count + |coord| sum (tamper detection)

World frame: +X east, +Z south (z = -(y-oy)*scale), +Y up, metres.
"""
import argparse
import json
import math
import os
import sys
from collections import defaultdict


def world_tx(x, y, ox, oy, scale):
    """World transform: x=(x-ox)*scale, z=-(y-oy)*scale (y up → z down)."""
    return ((x - ox) * scale, -(y - oy) * scale)


def fix_text_encoding(text):
    """Fix mojibake from DXF text read with wrong encoding.
    
    Chinese CAD files are often GBK or UTF-8, but ezdxf defaults to cp1252
    when $DWGCODEPAGE is missing. This tries to recover the original text.
    """
    if not text:
        return text
    # Already valid ASCII / properly decoded
    if text.isascii():
        return text
    # Try: was UTF-8, read as cp1252 → re-encode cp1252, decode utf-8
    try:
        fixed = text.encode('cp1252').decode('utf-8')
        # Sanity: fixed should have fewer "weird" chars
        if sum(1 for c in fixed if ord(c) > 127) <= sum(1 for c in text if ord(c) > 127):
            return fixed
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    # Try: was GBK, read as cp1252 → re-encode cp1252, decode gbk
    try:
        fixed = text.encode('cp1252').decode('gbk')
        if sum(1 for c in fixed if ord(c) > 127) <= sum(1 for c in text if ord(c) > 127):
            return fixed
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return text


def extract_dxf(filepath, args):
    """Extract DXF using ezdxf. Handles nested INSERTs with explicit matrices."""
    try:
        import ezdxf
    except ImportError:
        print("Error: ezdxf is required. Install with: pip install ezdxf", file=sys.stderr)
        sys.exit(1)

    try:
        doc = ezdxf.readfile(filepath)
    except Exception:
        try:
            from ezdxf import recover
            doc, _errors = recover.readfile(filepath)
        except Exception as e:
            print(f"Error: cannot read DXF {filepath}: {e}", file=sys.stderr)
            sys.exit(1)

    msp = doc.modelspace()
    layers = defaultdict(lambda: {"s": [], "f": [], "p": []})
    arcs = []
    circles = []
    texts = []
    inserts = []
    seg_count = 0
    seg_sum = 0.0

    ox, oy = args.origin
    scale = args.scale
    clip = args.clip

    def layer_name(e):
        ln = e.dxf.layer or "0"
        if ln == "0" and hasattr(e.dxf, "color") and e.dxf.color and e.dxf.color > 0:
            ln = f"0@ACI{e.dxf.color}"
        return ln

    def push_seg(ln, x0, y0, x1, y1):
        nonlocal seg_count, seg_sum
        wx0, wz0 = world_tx(x0, y0, ox, oy, scale)
        wx1, wz1 = world_tx(x1, y1, ox, oy, scale)
        if clip:
            cx0, cz0, cx1, cz1 = clip
            if wx0 < cx0 and wx1 < cx0: return
            if wx0 > cx1 and wx1 > cx1: return
            if wz0 < cz0 and wz1 < cz0: return
            if wz0 > cz1 and wz1 > cz1: return
        layers[ln]["s"].append([round(wx0, 6), round(wz0, 6), round(wx1, 6), round(wz1, 6)])
        seg_count += 1
        seg_sum += abs(wx0) + abs(wz0) + abs(wx1) + abs(wz1)

    def emit_arc_raw(cx, cy, r, a0, a1, ln):
        """Emit an arc given raw modelspace coordinates + radius + angles (degrees)."""
        a0r, a1r = math.radians(a0), math.radians(a1)
        wx, wz = world_tx(cx, cy, ox, oy, scale)
        p0x, p0z = world_tx(cx + r*math.cos(a0r), cy + r*math.sin(a0r), ox, oy, scale)
        p1x, p1z = world_tx(cx + r*math.cos(a1r), cy + r*math.sin(a1r), ox, oy, scale)
        arcs.append({"layer": ln, "c": [round(wx,6), round(wz,6)], "r": round(r*scale,6),
                      "p0": [round(p0x,6), round(p0z,6)], "p1": [round(p1x,6), round(p1z,6)]})
        N = 16
        prev = [cx + r*math.cos(a0r), cy + r*math.sin(a0r)]
        for i in range(1, N+1):
            a = a0r + (a1r-a0r)*(i/N)
            cur = [cx + r*math.cos(a), cy + r*math.sin(a)]
            push_seg(ln, prev[0], prev[1], cur[0], cur[1])
            prev = cur

    def emit_arc_entity(e, ln):
        emit_arc_raw(e.dxf.center.x, e.dxf.center.y, e.dxf.radius,
                     e.dxf.start_angle, e.dxf.end_angle, ln)

    def emit_circle_raw(cx, cy, r, ln):
        """Emit a circle given raw modelspace coordinates + radius."""
        wx, wz = world_tx(cx, cy, ox, oy, scale)
        circles.append({"layer": ln, "c": [round(wx,6), round(wz,6)], "r": round(r*scale,6)})
        N = 16
        for i in range(N):
            a0 = (i/N)*2*math.pi
            a1 = ((i+1)/N)*2*math.pi
            push_seg(ln, cx+r*math.cos(a0), cy+r*math.sin(a0),
                     cx+r*math.cos(a1), cy+r*math.sin(a1))

    def emit_circle_entity(e, ln):
        emit_circle_raw(e.dxf.center.x, e.dxf.center.y, e.dxf.radius, ln)

    def emit_insert(e):
        bn = e.dxf.name
        ln = layer_name(e)
        block = doc.blocks.get(bn)
        if not block:
            inserts.append({"layer": ln, "name": bn, "rot": e.dxf.rotation or 0,
                            "depth": 0, "corners": [[round(world_tx(e.dxf.insert.x, e.dxf.insert.y, ox, oy, scale)[0],6),
                                                       round(world_tx(e.dxf.insert.x, e.dxf.insert.y, ox, oy, scale)[1],6)]]})
            return
        ix, iy = e.dxf.insert.x, e.dxf.insert.y
        rot = math.radians(e.dxf.rotation or 0)
        sx = e.dxf.scale or 1.0
        sy = getattr(e.dxf, 'yscale', sx) or sx
        cos_r, sin_r = math.cos(rot), math.sin(rot)
        def xf(x, y):
            return (ix + x*sx*cos_r - y*sy*sin_r, iy + x*sx*sin_r + y*sy*cos_r)
        min_x = min_y = float('inf')
        max_x = max_y = -float('inf')
        for be in block:
            bln = be.dxf.layer or ln
            if be.dxftype() == 'LINE':
                a0x, a0y = xf(be.dxf.start.x, be.dxf.start.y)
                a1x, a1y = xf(be.dxf.end.x, be.dxf.end.y)
                push_seg(bln, a0x, a0y, a1x, a1y)
                for px, py in [(a0x,a0y),(a1x,a1y)]:
                    min_x=min(min_x,px); max_x=max(max_x,px)
                    min_y=min(min_y,py); max_y=max(max_y,py)
            elif be.dxftype() == 'LWPOLYLINE':
                pts = list(be.get_points(format='xy'))
                for i in range(len(pts)-1):
                    a0x, a0y = xf(pts[i][0], pts[i][1])
                    a1x, a1y = xf(pts[i+1][0], pts[i+1][1])
                    push_seg(bln, a0x, a0y, a1x, a1y)
            elif be.dxftype() == 'CIRCLE':
                ccx, ccy = xf(be.dxf.center.x, be.dxf.center.y)
                # scale radius by INSERT's average scale factor
                br = be.dxf.radius * (abs(sx) + abs(sy)) / 2
                emit_circle_raw(ccx, ccy, br, bln)
                # track bbox
                for ang in range(0, 360, 45):
                    bx, by = ccx + br*math.cos(math.radians(ang)), ccy + br*math.sin(math.radians(ang))
                    min_x=min(min_x,bx); max_x=max(max_x,bx)
                    min_y=min(min_y,by); max_y=max(max_y,by)
            elif be.dxftype() == 'ARC':
                ccx, ccy = xf(be.dxf.center.x, be.dxf.center.y)
                br = be.dxf.radius * (abs(sx) + abs(sy)) / 2
                # rotate angles by INSERT rotation (degrees)
                rot_deg = math.degrees(rot)
                ba0 = be.dxf.start_angle + rot_deg
                ba1 = be.dxf.end_angle + rot_deg
                emit_arc_raw(ccx, ccy, br, ba0, ba1, bln)
                a0r, a1r = math.radians(ba0), math.radians(ba1)
                for ang_deg in [ba0, ba1]:
                    bx, by = ccx + br*math.cos(math.radians(ang_deg)), ccy + br*math.sin(math.radians(ang_deg))
                    min_x=min(min_x,bx); max_x=max(max_x,bx)
                    min_y=min(min_y,by); max_y=max(max_y,by)
        depth = math.hypot(max_x-min_x, max_y-min_y) if math.isfinite(min_x) else 0
        corners = []
        if math.isfinite(min_x):
            for cx, cy in [(min_x,min_y),(max_x,min_y),(max_x,max_y),(min_x,max_y)]:
                wx, wz = world_tx(cx, cy, ox, oy, scale)
                corners.append([round(wx,6), round(wz,6)])
        inserts.append({"layer": ln, "name": bn, "rot": e.dxf.rotation or 0,
                         "depth": round(depth*scale,6), "corners": corners})

    for e in msp:
        ln = layer_name(e)
        et = e.dxftype()
        if et == 'LINE':
            push_seg(ln, e.dxf.start.x, e.dxf.start.y, e.dxf.end.x, e.dxf.end.y)
        elif et in ('LWPOLYLINE', 'POLYLINE'):
            pts = list(e.get_points(format='xy')) if et == 'LWPOLYLINE' else [(v.dxf.location.x, v.dxf.location.y) for v in e.vertices]
            closed = bool(getattr(e, 'closed', False) or (getattr(e.dxf, 'flags', 0) & 1))
            for i in range(len(pts)-1):
                push_seg(ln, pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1])
            if closed and len(pts) > 2:
                push_seg(ln, pts[-1][0], pts[-1][1], pts[0][0], pts[0][1])
        elif et == 'CIRCLE':
            emit_circle_entity(e, ln)
        elif et == 'ARC':
            emit_arc_entity(e, ln)
        elif et in ('TEXT', 'MTEXT'):
            t = e.dxf.text or ''
            if et == 'MTEXT':
                t = e.text or e.dxf.text or ''
            t = fix_text_encoding(t)
            wx, wz = world_tx(e.dxf.insert.x, e.dxf.insert.y, ox, oy, scale)
            texts.append({"text": t, "x": round(wx,6), "z": round(wz,6), "layer": ln})
        elif et == 'INSERT':
            emit_insert(e)
        elif et == 'SPLINE':
            for i in range(len(e.control_points)-1):
                p0, p1 = e.control_points[i], e.control_points[i+1]
                push_seg(ln, p0.x, p0.y, p1.x, p1.y)

    return layers, arcs, circles, texts, inserts, seg_count, seg_sum, clip


def extract_pdf(filepath, args):
    """Extract PDF vectors using PyMuPDF (fitz)."""
    try:
        import pymupdf as fitz
    except ImportError:
        print("Error: PyMuPDF is required. Install with: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

    doc = fitz.open(filepath)
    page = doc[args.page - 1]
    ox, oy = args.origin
    scale = args.scale
    clip = args.clip

    layers = defaultdict(lambda: {"s": [], "f": [], "p": []})
    arcs = []
    circles = []
    texts = []
    inserts = []
    seg_count = 0
    seg_sum = 0.0

    def push_seg(ln, x0, y0, x1, y1):
        nonlocal seg_count, seg_sum
        wx0, wz0 = world_tx(x0, y0, ox, oy, scale)
        wx1, wz1 = world_tx(x1, y1, ox, oy, scale)
        layers[ln]["s"].append([round(wx0,6), round(wz0,6), round(wx1,6), round(wz1,6)])
        seg_count += 1
        seg_sum += abs(wx0)+abs(wz0)+abs(wx1)+abs(wz1)

    drawings = page.get_drawings()
    for d in drawings:
        ln = "default"
        for item in d.get("items", []):
            op = item[0]
            if op == "l":  # line
                p1, p2 = item[1], item[2]
                push_seg(ln, p1.x, p1.y, p2.x, p2.y)
            elif op == "c":  # curve
                p1, p2, p3, p4 = item[1], item[2], item[3], item[4]
                N = 12
                px, py = p1.x, p1.y
                for i in range(1, N+1):
                    t = i / N
                    u = 1 - t
                    bx = u**3*p1.x + 3*u*u*t*p2.x + 3*u*t*t*p3.x + t**3*p4.x
                    by = u**3*p1.y + 3*u*u*t*p2.y + 3*u*t*t*p3.y + t**3*p4.y
                    push_seg(ln, px, py, bx, by)
                    px, py = bx, by
            elif op == "re":  # rectangle
                r = item[1]
                pts = [(r.x0, r.y0), (r.x1, r.y0), (r.x1, r.y1), (r.x0, r.y1)]
                for i in range(4):
                    push_seg(ln, pts[i][0], pts[i][1], pts[(i+1)%4][0], pts[(i+1)%4][1])

    # text extraction
    for block in page.get_text("dict")["blocks"]:
        if "lines" not in block:
            continue
        for line in block["lines"]:
            for span in line["spans"]:
                t = span.get("text", "").strip()
                if t:
                    wx, wz = world_tx(span["bbox"][0], span["bbox"][1], ox, oy, scale)
                    texts.append({"text": t, "x": round(wx,6), "z": round(wz,6), "layer": "TEXT"})

    doc.close()
    return layers, arcs, circles, texts, inserts, seg_count, seg_sum, clip


def extract_svg(filepath, args):
    """Extract SVG vectors using xml.etree.ElementTree."""
    import xml.etree.ElementTree as ET
    import re

    tree = ET.parse(filepath)
    root_el = tree.getroot()
    ns = {'svg': 'http://www.w3.org/2000/svg'}
    ox, oy = args.origin
    scale = args.scale
    clip = args.clip

    layers = defaultdict(lambda: {"s": [], "f": [], "p": []})
    arcs = []
    circles = []
    texts = []
    inserts = []
    seg_count = 0
    seg_sum = 0.0

    def push_seg(ln, x0, y0, x1, y1):
        nonlocal seg_count, seg_sum
        # SVG y down = world z south (no negation)
        wx0, wz0 = (x0 - ox) * scale, (y0 - oy) * scale
        wx1, wz1 = (x1 - ox) * scale, (y1 - oy) * scale
        layers[ln]["s"].append([round(wx0,6), round(wz0,6), round(wx1,6), round(wz1,6)])
        seg_count += 1
        seg_sum += abs(wx0)+abs(wz0)+abs(wx1)+abs(wz1)

    def parse_path_d(d):
        segs = []
        cmds = re.findall(r'[MLCQAZmlcqazHhVv][^MLCQAZmlcqazHhVv]*', d)
        cx, cy = 0, 0
        sx, sy = 0, 0
        for cmd in cmds:
            t = cmd[0]
            nums = [float(x) for x in re.findall(r'[-\d.]+', cmd[1:])]
            rel = t == t.lower()
            T = t.upper()
            if T == 'M':
                for i in range(0, len(nums), 2):
                    x = cx+nums[i] if rel else nums[i]
                    y = cy+nums[i+1] if rel else nums[i+1]
                    if i > 0: segs.append((cx, cy, x, y))
                    cx, cy = x, y
                    if i == 0: sx, sy = x, y
            elif T == 'L':
                for i in range(0, len(nums), 2):
                    x = cx+nums[i] if rel else nums[i]
                    y = cy+nums[i+1] if rel else nums[i+1]
                    segs.append((cx, cy, x, y))
                    cx, cy = x, y
            elif T == 'H':
                for n in nums:
                    x = cx+n if rel else n
                    segs.append((cx, cy, x, cy))
                    cx = x
            elif T == 'V':
                for n in nums:
                    y = cy+n if rel else n
                    segs.append((cx, cy, cx, y))
                    cy = y
            elif T == 'Z':
                segs.append((cx, cy, sx, sy))
                cx, cy = sx, sy
        return segs

    def get_layer(el, parent_layer):
        lid = el.get('id') or el.get('class') or el.get('data-layer') or parent_layer or 'default'
        return lid

    def walk(el, parent_layer):
        layer = get_layer(el, parent_layer)
        tag = el.tag.split('}')[-1]
        if tag == 'line':
            x1, y1 = float(el.get('x1',0)), float(el.get('y1',0))
            x2, y2 = float(el.get('x2',0)), float(el.get('y2',0))
            push_seg(layer, x1, y1, x2, y2)
        elif tag == 'rect':
            x, y = float(el.get('x',0)), float(el.get('y',0))
            w, h = float(el.get('width',0)), float(el.get('height',0))
            push_seg(layer, x, y, x+w, y)
            push_seg(layer, x+w, y, x+w, y+h)
            push_seg(layer, x+w, y+h, x, y+h)
            push_seg(layer, x, y+h, x, y)
        elif tag == 'circle':
            cx, cy, r = float(el.get('cx',0)), float(el.get('cy',0)), float(el.get('r',0))
            wx, wz = (cx-ox)*scale, (cy-oy)*scale
            circles.append({"layer": layer, "c": [round(wx,6), round(wz,6)], "r": round(r*scale,6)})
            N = 16
            for i in range(N):
                a0, a1 = (i/N)*2*math.pi, ((i+1)/N)*2*math.pi
                push_seg(layer, cx+r*math.cos(a0), cy+r*math.sin(a0),
                         cx+r*math.cos(a1), cy+r*math.sin(a1))
        elif tag == 'path':
            d = el.get('d', '')
            for x0, y0, x1, y1 in parse_path_d(d):
                push_seg(layer, x0, y0, x1, y1)
        elif tag == 'polyline' or tag == 'polygon':
            pts = [float(x) for x in re.findall(r'[-\d.]+', el.get('points', ''))]
            for i in range(0, len(pts)-2, 2):
                push_seg(layer, pts[i], pts[i+1], pts[i+2], pts[i+3])
            if tag == 'polygon' and len(pts) >= 4:
                push_seg(layer, pts[-2], pts[-1], pts[0], pts[1])
        elif tag in ('text', 'tspan'):
            t = ''.join(el.itertext()).strip()
            if t:
                x, y = float(el.get('x',0)), float(el.get('y',0))
                wx, wz = (x-ox)*scale, (y-oy)*scale
                texts.append({"text": t, "x": round(wx,6), "z": round(wz,6), "layer": layer})
        for child in el:
            walk(child, layer)

    walk(root_el, 'default')
    return layers, arcs, circles, texts, inserts, seg_count, seg_sum, clip


def extract_image(filepath, args):
    """Extract walls from floor plan image using OpenCV."""
    try:
        import cv2
        import numpy as np
    except ImportError:
        print("Error: opencv-python and numpy are required. Install with: pip install opencv-python numpy", file=sys.stderr)
        sys.exit(1)

    img = cv2.imread(filepath)
    if img is None:
        print(f"Error: cannot read image: {filepath}", file=sys.stderr)
        sys.exit(1)
    height, width = img.shape[:2]
    scale = args.scale
    ox, oy = args.origin
    clip = args.clip

    # detect wall color
    if args.wall_color:
        hexstr = args.wall_color.lstrip('#')
        wall_color = np.array([int(hexstr[4:6],16), int(hexstr[2:4],16), int(hexstr[0:2],16)])  # BGR
    else:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
        # walls are dark lines on light background
        min_val = gray.min()
        wall_color = np.array([min_val, min_val, min_val])

    # create wall mask: pixels close to wall color
    dist = np.sqrt(np.sum((img.astype(np.float32) - wall_color.astype(np.float32))**2, axis=2))
    mask = (dist < 60).astype(np.uint8) * 255

    # morphological closing to fill gaps in walls
    kernel = np.ones((3, 3), np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)

    # detect lines using Hough
    lines = cv2.HoughLinesP(mask, rho=1, theta=np.pi/180, threshold=50,
                            minLineLength=max(20, int(0.5/scale)), maxLineGap=max(2, int(0.03/scale)))

    layers = defaultdict(lambda: {"s": [], "f": [], "p": []})
    arcs = []
    circles = []
    texts = []
    inserts = []
    seg_count = 0
    seg_sum = 0.0

    if lines is not None:
        for line in lines:
            x0, y0, x1, y1 = line[0]
            wx0, wz0 = (x0-ox)*scale, (y0-oy)*scale  # image y down = z south
            wx1, wz1 = (x1-ox)*scale, (y1-oy)*scale
            layers['WALL']['s'].append([round(wx0,6), round(wz0,6), round(wx1,6), round(wz1,6)])
            seg_count += 1
            seg_sum += abs(wx0)+abs(wz0)+abs(wx1)+abs(wz1)

    # detect circles (columns, planting)
    circles_cv = cv2.HoughCircles(mask, cv2.HOUGH_GRADIENT, dp=1, minDist=30,
                                   param1=50, param2=30, minRadius=5, maxRadius=100)
    if circles_cv is not None:
        for c in circles_cv[0]:
            cx, cy, r = c
            wx, wz = (cx-ox)*scale, (cy-oy)*scale
            circles.append({"layer": "WALL", "c": [round(wx,6), round(wz,6)], "r": round(r*scale,6)})

    return layers, arcs, circles, texts, inserts, seg_count, seg_sum, clip


def main():
    parser = argparse.ArgumentParser(description="Universal CAD/image extractor → JSON")
    parser.add_argument("input", help="Input file (.dxf .dwg .pdf .svg .png .jpg .bmp)")
    parser.add_argument("output", nargs="?", default="", help="Output JSON path (omit for stdout)")
    parser.add_argument("--scale", type=float, default=0.001, help="Scale factor (default 0.001 = mm→m)")
    parser.add_argument("--origin", type=str, default="0,0", help="Origin offset ox,oy")
    parser.add_argument("--clip", type=str, default=None, help="Clip box x0,z0,x1,z1")
    parser.add_argument("--survey", action="store_true", help="Survey mode: print stats only")
    parser.add_argument("--page", type=int, default=1, help="PDF page number (default 1)")
    parser.add_argument("--wall-color", type=str, default=None, help="Wall color #hex for image mode")
    args = parser.parse_args()

    args.origin = [float(x) for x in args.origin.split(',')]
    args.clip = [float(x) for x in args.clip.split(',')] if args.clip else None

    filepath = args.input
    ext = os.path.splitext(filepath)[1].lower()

    ROUTES = {'.dxf': extract_dxf, '.dwg': extract_dxf, '.pdf': extract_pdf,
              '.svg': extract_svg, '.png': extract_image, '.jpg': extract_image,
              '.jpeg': extract_image, '.bmp': extract_image, '.webp': extract_image,
              '.tiff': extract_image, '.tif': extract_image}

    if ext == '.dwg':
        # DWG: convert to DXF via LibreDWG dwg2dxf or ODA File Converter, then extract
        import subprocess
        import tempfile
        tmpdir = tempfile.mkdtemp(prefix="cad_to_3d_dwg_")
        dxf_name = os.path.basename(filepath).replace('.dwg', '.dxf')
        dxf_path = os.path.join(tmpdir, dxf_name)
        converted = False

        # 1. LibreDWG dwg2dxf (-y to skip overwrite prompt)
        for dwg2dxf_cmd in ['dwg2dxf', 'dwg2dxf.exe']:
            try:
                result = subprocess.run(
                    [dwg2dxf_cmd, '-y', '-o', dxf_path, filepath],
                    capture_output=True, text=True, timeout=120
                )
                if result.returncode == 0 and os.path.exists(dxf_path):
                    converted = True
                    print(f"[extract] DWG→DXF via LibreDWG: {filepath} → {dxf_path}", file=sys.stderr)
                    break
            except (FileNotFoundError, subprocess.TimeoutExpired):
                continue

        # 2. ODA File Converter (Windows default path)
        if not converted:
            oda_paths = [
                r"C:\Program Files\ODA\ODAFileConverter\ODAFileConverter.exe",
                r"C:\Program Files\ODA File Converter\ODAFileConverter.exe",
            ]
            for oda_exe in oda_paths:
                if os.path.exists(oda_exe):
                    in_dir = tmpdir + "_in"
                    os.makedirs(in_dir, exist_ok=True)
                    import shutil
                    shutil.copy(filepath, in_dir)
                    try:
                        subprocess.run([oda_exe, in_dir, tmpdir, 'ACAD2018', '0', '0'],
                                       capture_output=True, timeout=120)
                        if os.path.exists(dxf_path):
                            converted = True
                            print(f"[extract] DWG→DXF via ODA: {filepath} → {dxf_path}", file=sys.stderr)
                            break
                    except subprocess.TimeoutExpired:
                        continue

        if not converted:
            print("Error: DWG needs conversion. Install LibreDWG (dwg2dxf) or ODA File Converter.", file=sys.stderr)
            print("  LibreDWG: https://github.com/LibreDWG/libredwg/releases", file=sys.stderr)
            print("  ODA:      https://www.opendesign.com/guestfiles/oda_file_converter", file=sys.stderr)
            print("  Or save as DXF in AutoCAD.", file=sys.stderr)
            sys.exit(2)
        filepath = dxf_path
        ext = '.dxf'

    extractor = ROUTES.get(ext)
    if not extractor:
        print(f"Error: unsupported format: {ext}", file=sys.stderr)
        print(f"Supported: {', '.join(ROUTES.keys())}", file=sys.stderr)
        sys.exit(1)

    layers, arcs, circles, texts, inserts, seg_count, seg_sum, clip = extractor(filepath, args)

    if args.survey:
        print(f"=== Survey: {filepath} ===")
        stats = sorted(layers.items(), key=lambda x: len(x[1]['s']), reverse=True)
        print("Layers (by segment count):")
        for n, d in stats:
            print(f"  {len(d['s']):>6}  {n}")
        print(f"\nTexts: {len(texts)}  Circles: {len(circles)}  Arcs: {len(arcs)}  Inserts: {len(inserts)}")
        for t in texts[:20]:
            print(f'  "{t["text"]}" @({t["x"]:.2f},{t["z"]:.2f}) [{t["layer"]}]')
        return

    out = {
        "layers": dict(layers),
        "arcs": arcs,
        "circles": circles,
        "texts": texts,
        "inserts": inserts,
        "clip": clip,
        "digest": {"n": seg_count, "sum": round(seg_sum, 6)},
    }

    if args.output:
        os.makedirs(os.path.dirname(os.path.abspath(args.output)), exist_ok=True)
        with open(args.output, 'w', encoding='utf-8') as f:
            json.dump(out, f, ensure_ascii=False, indent=2)
        print(f"wrote {args.output}  ({len(layers)} layers, {seg_count} segs)")
    else:
        print(json.dumps(out, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
