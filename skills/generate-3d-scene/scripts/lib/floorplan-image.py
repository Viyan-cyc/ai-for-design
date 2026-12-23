"""Extract long structural strokes from an upright plan. All evidence is in pixels."""
import json
import sys
import numpy as np
from PIL import Image, ImageOps


def runs(values):
    return np.flatnonzero(np.diff(np.r_[False, values, False].astype(np.int8))).reshape(-1, 2)


def scan(mask, minimum):
    # Stack similar scan lines, tolerating thin annotations on either side.
    core = mask[:-2] & mask[1:-1] & mask[2:]
    mask = np.pad(core, ((2,0),(0,0))) | np.pad(core, ((1,1),(0,0))) | np.pad(core, ((0,2),(0,0)))
    bands = []
    for y, row in enumerate(mask):
        for a, b in runs(row):
            if b-a < minimum:
                continue
            match = next((r for r in reversed(bands) if r[3] == y and
                          min(b, r[1])-max(a, r[0]) >= .9*max(b-a, r[1]-r[0])), None)
            if match:
                match[0], match[1], match[3] = max(a, match[0]), min(b, match[1]), y+1
            else:
                bands.append([a,b,y,y+1])
            if len(bands)>3500:
                raise ValueError("Too many strokes; crop to the floor plan")
    return [[int(a),int(b),float(c+d-1)/2,int(d-c)] for a,b,c,d in bands
            if 3<=d-c<=minimum*1.25 and b-a>=2*(d-c)]


def main():
    with Image.open(sys.argv[1], formats=['PNG','JPEG']) as im:
        if im.width*im.height>16000000 or max(im.size)>10000:
            raise ValueError('Image exceeds 16 MP or 10000 px')
        src=ImageOps.exif_transpose(im).convert('RGBA')
        base=Image.new('RGB',src.size,'white')
        base.paste(src,mask=src.getchannel('A'))
    if len(sys.argv)>2:
        base.save(sys.argv[2])
    gray=np.asarray(base.convert('L'))
    ink=gray<106
    if ink.mean()>.42:
        raise ValueError('Expected dark walls on a light plan')
    short=max(14,round(max(base.size)*.026))
    axes=[scan(m,short) for m in (ink,ink.T)]
    weights=[w for rows in axes for a,b,y,w in rows if b-a>short*3]
    if not weights:
        return dict(size=base.size,walls=[])
    thick=float(np.median(weights))
    scale=float(sys.argv[3]) if len(sys.argv)>3 else .16/thick
    walls=[]
    for axis, rows in enumerate(axes):
        mask=ink.T if axis else ink
        groups=[]
        for a,b,y,w in sorted(rows):
            if w<max(3,thick*.46) or w>thick*2.5:
                continue
            line=next((g for g in groups if abs(g[0]-y)<max(w,g[1])*.45),None)
            if line is None:
                line=[y,w,[]]
                groups.append(line)
            line[2].append((a,b))
        for y,w,spans in groups:
            parts=[]
            for a,b in spans:
                if not parts or (a-parts[-1][1])*scale>4.2:
                    parts.append([a,b,[]])
                    continue
                last=parts[-1]
                gap=a-last[1]
                if gap>max(.38/scale,w*2):
                    left=int(last[1])
                    stripe=mask[max(0,int(y-w)):int(y+w+1),left:a]
                    parallel=bool(np.any(stripe.mean(axis=1)>.64))
                    kind='window' if parallel or gap*scale>1.55 else 'door'
                    last[2].append((kind,left,a,parallel))
                last[1]=max(last[1],b)
            for a,b,openings in parts:
                def xy(x):
                    return [y,float(x)] if axis else [float(x),y]
                walls.append(dict(a=xy(a),b=xy(b-1),width=w,axis=axis,gaps=openings))
    if len(walls)>300:
        raise ValueError('Too many wall candidates; crop to one floor')
    for line in walls:
        axis=line['axis']
        for pt in [line['a'],line['b']]:
            hits=[other['a'][axis] for other in walls if other['axis']!=axis
                  and abs(other['a'][axis]-pt[axis])<=thick*1.3
                  and other['a'][1-axis]-thick<=pt[1-axis]<=other['b'][1-axis]+thick]
            if hits:
                pt[axis]=min(hits,key=lambda v:abs(v-pt[axis]))
        line['openings']=[dict(kind=k,**{'from':float(l-line['a'][axis]),'to':float(r-line['a'][axis])},
                               evidence='parallel strokes' if p else 'gap estimate')
                          for k,l,r,p in line.pop('gaps')]
        for gap in line['openings']:
            if gap['kind']!='door':
                continue
            raster=gray.T if axis else gray
            hinge=int(line['a'][axis]+gap['from'])
            y=int(line['a'][1-axis])
            offsets=np.arange(int((gap['to']-gap['from'])*.25),int((gap['to']-gap['from'])*.8))
            def leaf(side):
                idx=y+side*offsets
                if not len(idx) or min(idx)<0 or max(idx)>=len(raster):
                    return 0
                return (raster[idx,max(0,hinge-3):hinge+4]<170).any(axis=1).mean()
            neg,pos=leaf(-1),leaf(1)
            if max(neg,pos)>.78 and min(neg,pos)<.3:
                gap.update(reverse=bool((neg>pos)!=bool(axis)),evidence='perpendicular leaf')
    # Join exposed endpoints only when the raster supports a continuous thick diagonal.
    loose=[]
    for wall in walls:
        for pt in [wall['a'],wall['b']]:
            if not any(other is not wall and other['axis']!=wall['axis']
                       and abs(other['a'][wall['axis']]-pt[wall['axis']])<1
                       and other['a'][other['axis']]<=pt[other['axis']]<=other['b'][other['axis']]
                       for other in walls):
                loose.append(pt)
    options=[]
    if len(loose)<=60:
        for i,a in enumerate(loose):
            for b in loose[i+1:]:
                dx,dy=b[0]-a[0],b[1]-a[1]
                length=np.hypot(dx,dy)
                if min(abs(dx),abs(dy))<thick*1.5 or length<short:
                    continue
                t=np.linspace(.02,.98,int(length))
                def support(offset):
                    xs=np.rint(a[0]+dx*t-dy*offset/length).astype(int).clip(0,ink.shape[1]-1)
                    ys=np.rint(a[1]+dy*t+dx*offset/length).astype(int).clip(0,ink.shape[0]-1)
                    return ink[ys,xs].mean()
                if min(support(d*thick) for d in (0,.25,-.25))>.92:
                    options.append((a,b))
    for a,b in options:
        if all(sum(p in pair for pair in options)==1 for p in (a,b)):
            walls.append(dict(a=a,b=b,width=thick,axis=None,openings=[]))
    for line in walls:
        del line['axis']
    return dict(size=base.size,walls=walls,mpp=scale)


if __name__=='__main__':
    print(json.dumps(main()))
