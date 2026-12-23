"""Match a red rectangular annotation to its unscaled original shot."""
import sys, json
from PIL import Image, ImageChops
def read(path):
    with Image.open(path,formats=["PNG","JPEG"]) as im:
        if im.size!=(1280,900):
            raise ValueError("expected original shot size")
        return im.convert("RGB")
base,marked=map(read,sys.argv[1:3])
diff=ImageChops.difference(base,marked).convert("L")
if sum(diff.histogram()[36:])>1280*900*.08:
    raise ValueError("image does not match original")
r,g,b=marked.split()
mask=ImageChops.darker(ImageChops.subtract(r,g),ImageChops.subtract(r,b)).point(lambda v:255 if v>100 else 0)
mask=ImageChops.multiply(mask,diff.point(lambda v:255 if v>15 else 0))
box=mask.getbbox()
if not box:
    raise ValueError("missing red annotation")
x,y,u,v=box
if min(u-x,v-y)<14:
    raise ValueError("frame too small")
for area,length in [((x,y,u,y+5),u-x),((x,v-5,u,v),u-x),((x,y,x+5,v),v-y),((u-5,y,u,v),v-y)]:
    if mask.crop(area).histogram()[255]<.7*length:
        raise ValueError("expected one red rectangle")
print(json.dumps(box))
