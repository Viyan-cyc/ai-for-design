"""Conservative orthogonal wall candidates for scaled dark-on-white drawings."""
import json, re, sys, math
from PIL import Image, ImageOps, __version__

scale = float(sys.argv[2])
if not math.isfinite(scale) or not .001 <= scale <= .1:
    raise ValueError("metres per pixel outside .001 to .1")
with Image.open(sys.argv[1], formats=["PNG","JPEG"]) as src:
    if src.width * src.height > 16000000 or max(src.size)>10000:
        raise ValueError("image too large")
    rgba = ImageOps.exif_transpose(src).convert("RGBA")
    canvas = Image.new("RGB", rgba.size, "white")
    canvas.paste(rgba, mask=rgba.getchannel("A"))
    img = canvas.convert("L").point(lambda v: 1 if v < 96 else 0)
lines = []
minimum = max(16, round(.65 / scale))
for flip, plane in enumerate((img, img.transpose(Image.Transpose.TRANSPOSE))):
    active = {}
    data = plane.tobytes()
    for i in range(plane.height+1):
        spans = {m.span() for m in re.finditer(b"\x01+",data[i*plane.width:(i+1)*plane.width]) if m.end()-m.start()>=minimum}
        for a,b in active.keys()-spans:
            start = active.pop((a,b))
            if i-start < 2 or not .06 <= (i-start)*scale <= .6:
                continue
            center = (i+start)/2
            def point(u):
                x,y = (center,u) if flip else (u,center)
                return [x*scale,(img.height-y)*scale]
            lines.append([point(a),point(b)])
            if len(lines)>2000:
                raise ValueError("too many candidates")
        for span in spans:
            active.setdefault(span,i)
if not lines:
    raise ValueError("no dark wall bands")
print(json.dumps(dict(lines=sorted(lines),pillow=__version__,size=img.size)))
