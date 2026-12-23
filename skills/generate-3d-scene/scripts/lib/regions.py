"""Find axis-aligned red annotation outlines on a screenshot, independent of the renderer."""
from PIL import Image, ImageChops
import sys, json, re
with Image.open(sys.argv[1],formats=['PNG','JPEG']) as img:
    if img.width*img.height>20000000 or max(img.size)>12000:
        raise ValueError("image too large")
    r,g,b=img.convert('RGB').split()
mask=ImageChops.darker(ImageChops.subtract(r,g),ImageChops.subtract(r,b)).point(lambda v:255 if v>92 else 0)
w,h=mask.size
data=mask.tobytes()
groups={}
for y in range(h):
    for line in re.finditer(b'\xff{15,}',data[y*w:(y+1)*w]):
        a,c=line.span()
        groups.setdefault((a,c),[]).append(y)
boxes=[]
for (a,c),ys in groups.items():
    if len(ys)>160: continue
    runs=[]
    for y in ys:
        if not runs or y-runs[-1][-1]>1:runs.append([])
        runs[-1].append(y)
    for i,run in enumerate(runs[:-1]):
        y=run[0]
        for end in runs[i+1:]:
            v=end[-1]+1
            if v-y<15:continue
            if all(sum(data[j*w+k]==255 for j in range(y,v))>.85*(v-y) for k in (a,c-1)):
                boxes.append([a,y,c,v]);break
if len(boxes)>64:raise ValueError("too many red objects")
print(json.dumps(dict(size=[w,h],boxes=boxes)))
