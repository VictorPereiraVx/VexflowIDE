# Vexflow IDE | Copyright (c) 2026 Victor Pereira (@VictorPereiraVx) | https://github.com/VictorPereiraVx/VexflowIDE
from PIL import Image, ImageDraw
from pathlib import Path
base = Path(__file__).resolve().parents[1]
size=1024
im=Image.new('RGBA',(size,size),(0,0,0,0))
d=ImageDraw.Draw(im)
d.rounded_rectangle((30,30,994,994),radius=235,fill='#171e19',outline='#45503b',width=7)
d.polygon([(222,245),(390,245),(513,561),(636,245),(803,245),(513,824)],fill='#e6ba78')
d.polygon([(389,176),(637,176),(610,214),(415,214)],fill='#a5c9b2')
d.polygon([(445,332),(582,332),(560,377),(466,377)],fill='#a5c9b2')
(base/'extension/assets').mkdir(parents=True,exist_ok=True)
im.resize((256,256),Image.Resampling.LANCZOS).save(base/'extension/assets/icon.png')
im.save(base/'vexflow.ico',format='ICO',sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
