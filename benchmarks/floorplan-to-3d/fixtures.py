"""Rasterize measured fixture geometry. The CLI only receives the resulting picture."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import json

out=Path(__file__).parent/'inputs'
out.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/msyh.ttc',19)

def make(name,w,h,walls,labels,items,colors=False,jpg=False):
    img=Image.new('RGB',(w+120,h+120),'white')
    d=ImageDraw.Draw(img)
    if colors:
        for i,(a,b,c,e,title) in enumerate(labels):
            d.rectangle((a,b,c,e),fill=['#f3e6cd','#d8e8e4','#f1ded5','#e2e5ed'][i%4])
    for a,b,c,e,title in labels:
        d.text(((a+c)/2,(b+e)/2),title,font=font,anchor='mm',fill='#77797b')
    for model,x,y,u,v in items:
        d.rounded_rectangle((x,y,u,v),6,fill='#fbf8ef',outline='#8e8576',width=2)
        if model=='bed':
            for i in range(2):
                p=x+7+i*(u-x)/2
                d.rounded_rectangle((p,y+6,p+(u-x)/2-14,y+29),4,outline='#aa9b85',width=2)
            d.line((x,y+46,u,y+46),fill='#aa9b85',width=2)
        if model=='sofa':
            d.line((x+9,y+9,u-9,y+9),fill='#a29a8a',width=4)
            for i in range(1,3):d.line((x+(u-x)*i/3,y+9,x+(u-x)*i/3,v),fill='#a29a8a',width=2)
    for x,y,u,v,gaps in walls:
        d.line((x,y,u,v),fill='#253035',width=11)
        for start,end,kind in gaps:
            if y==v:
                d.rectangle((start,y-5,end-1,y+5),fill='white')
                if kind=='window':
                    for diff in [-3,3]: d.line((start,y+diff,end,y+diff),fill='#4b5b66',width=1)
                else:
                    d.arc((2*start-end,y-end+start,end,y+end-start),270,360,fill='#84898b',width=2)
                    d.line((start,y,start,y-end+start),fill='#84898b',width=2)
            else:
                d.rectangle((x-5,start,x+5,end-1),fill='white')
                if kind=='window':
                    for diff in [-3,3]: d.line((x+diff,start,x+diff,end),fill='#4b5b66',width=1)
                else:
                    d.arc((x-end+start,2*start-end,x+end-start,end),90,180,fill='#84898b',width=2)
                    d.line((x,start,x-end+start,start),fill='#84898b',width=2)
    img.save(out/(name+('.jpg' if jpg else '.png')),quality=97)

make('studio',640,440,[(60,60,700,60,[(125,270,'window'),(480,620,'window')]),(60,500,700,500,[(510,580,'door')]),(60,60,60,500,[]),(700,60,700,500,[]),(355,60,355,500,[(330,400,'door')])],[(60,60,355,500,'卧室'),(355,60,700,500,'客厅')],[])
make('home',840,600,[(60,60,900,60,[(135,285,'window'),(445,565,'window'),(705,830,'window')]),(60,660,900,660,[(145,315,'window'),(520,592,'door')]),(60,60,60,660,[]),(900,60,900,660,[(428,550,'window')]),(60,350,900,350,[(255,325,'door'),(395,460,'door'),(680,748,'door')]),(360,60,360,350,[]),(645,60,645,350,[])],[(60,60,360,350,'主卧'),(360,60,645,350,'次卧'),(645,60,900,350,'书房'),(60,350,900,660,'客餐厅')],[('bed',86,95,212,255),('bed',510,85,614,234),('desk',685,91,845,147),('sofa',95,382,290,446),('coffee',141,480,248,534),('table',688,473,817,552)],True)
make('recess',680,500,[(60,60,740,60,[(190,300,'window')]),(60,60,60,560,[]),(740,60,740,340,[]),(480,340,740,340,[(564,675,'window')]),(480,340,480,560,[]),(60,560,480,560,[(336,402,'door')]),(60,340,480,340,[(313,380,'door')])],[(60,60,740,340,'起居室'),(60,340,480,560,'卧室')],[],True,True)
make('angle',680,500,[(60,60,740,60,[(180,332,'window')]),(60,60,60,560,[]),(740,60,740,390,[]),(740,390,570,560,[]),(60,560,570,560,[(420,488,'door')]),(365,60,365,560,[(308,374,'door')])],[(60,60,365,560,'卧室'),(365,60,710,515,'起居室')],[],True)
