"""Lay out genuine browser screenshots; no image synthesis or content retouching.
Usage: python tools/assemble-bridge-review.py /path/to/raw/captures
Requires Pillow and a Korean font (Windows Malgun Gothic by default).
"""
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFont
root=Path(__file__).resolve().parents[1]
source=Path(sys.argv[1]);destination=root/'docs/screenshots/bridge-review';destination.mkdir(parents=True,exist_ok=True)
font=ImageFont.truetype(sys.argv[2] if len(sys.argv)>2 else 'C:/Windows/Fonts/malgun.ttf',20)
small=font.font_variant(size=15)
cases=[('closed','일반 클로즈드','b-closed'),('elevated','높은 브리지','b-high-24'),('over-ball','뒤 장애물','b-over-37'),('rail','쿠션','b-rail-long'),('frozen','쿠션 밀착 · 상단 당점','b-frozen-top'),('corner','코너','b-corner'),('masse','맛세이','b-masse-70')]
for key,title,fixture in cases:
    sheet=Image.new('RGB',(1280,800),'#101b22');draw=ImageDraw.Draw(sheet)
    draw.text((20,9),title+' | 실제 게임 1280×720 · 동일 그래픽 설정',font=font,fill='white')
    for i,(hand,view,label) in enumerate([('right','eye','오른손잡이 · 플레이어 눈'),('left','eye','왼손잡이 · 플레이어 눈'),('right','side','개발자 측면 · 플레이 시점 아님'),('right','top','개발자 상단 · 플레이 시점 아님')]):
        x=i%2*640;y=45+i//2*377
        picture=Image.open(source/f'{fixture}-{hand}-{view}.jpg');picture.thumbnail((640,350))
        sheet.paste(picture,(x,y+24));draw.text((x+12,y+2),label,font=small,fill='#d9c29c')
    sheet.save(destination/f'{key}.jpg',quality=91);sheet.save(source/f'comparison-{key}.jpg',quality=91)
sheet=Image.new('RGB',(1280,len(cases)*202+40),'#101b22');draw=ImageDraw.Draw(sheet)
draw.text((16,8),'브리지 7종 · 실제 플레이어 눈 / 개발자 측면 / 상단',font=font,fill='white')
for row,(_,title,fixture) in enumerate(cases):
    y=40+row*202;draw.text((12,y),title,font=small,fill='#e7c98b')
    for column,view in enumerate(['eye','side','top']):
        picture=Image.open(source/f'{fixture}-right-{view}.jpg');picture.thumbnail((420,178));sheet.paste(picture,(column*426,y+24))
sheet.save(source/'overview.jpg',quality=91);sheet.save(destination/'overview.jpg',quality=91)
