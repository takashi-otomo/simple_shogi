"""部品と図を埋め込んだ、1 つのファイルの見本 index.html を作る。使い方: python3 build.py <simple_shogi のフォルダー>"""
import base64, io, json, subprocess, sys
from pathlib import Path
from PIL import Image
H = Path(__file__).parent; repo = Path(sys.argv[1]); P = H / 'parts'; P.mkdir(exist_ok=True)
subprocess.run([sys.executable, H / 'parts.py', repo / 'design/characters/itoha', P], check=True)
uri = lambda b: 'data:image/webp;base64,' + base64.b64encode(b).decode()
parts = {f.stem: uri(f.read_bytes()) for f in P.glob('*.webp')}
shots = {}
for k, n in dict(start='start-dialog', drop='drop-select').items():
    b = io.BytesIO(); Image.open(repo / f'frontend/public/guide/images/{n}.png').convert('RGB').save(b, 'webp', quality=86); shots[k] = uri(b.getvalue())
t = (H / 'page.html').read_text()
for a, b in {'/*PARTS*/': json.dumps(parts), '/*META*/': (P / 'parts.json').read_text(), '/*SHOTS*/': json.dumps(shots), '/*RIG*/': (H / 'rig.js').read_text()}.items(): t = t.replace(a, b)
(H / 'index.html').write_text(t); print('index.html', len(t) // 1024, 'KB')
