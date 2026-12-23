# Held out from extraction tuning. Source is a portrait plan with EXIF rotation.
from PIL import Image, ImageDraw
from pathlib import Path
folder=Path(__file__).parent/'inputs'
image=Image.new('RGB',(700,900),'white')
draw=ImageDraw.Draw(image)
for x,y,w,h in [(50,50,600,0),(50,850,600,0),(50,50,0,800),(650,50,0,800),(50,435,600,0),(317,435,0,415)]:
    draw.line([x,y,x+w,y+h],fill='#333333',width=13)
for x,y,width in [(245,50,190),(430,850,125)]:
    draw.rectangle((x,y-6,x+width,y+6),fill='white')
    for dy in (-4,4):
        draw.line([x,y+dy,x+width,y+dy],fill='#222222')
for x in (173,467):
    draw.rectangle((x,429,x+72,441),fill='white')
    draw.line([x,435,x,507],fill='#858585',width=2)
exif=Image.Exif()
exif[274]=6
image.transpose(Image.Transpose.ROTATE_90).save(folder/'holdout.jpg',quality=97,exif=exif)
Image.new('RGB',(400,320),'white').save(folder/'blank.png')
