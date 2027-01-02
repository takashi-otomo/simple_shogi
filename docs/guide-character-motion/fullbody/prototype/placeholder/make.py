"""仮の絵を作る。Codex の元絵が届くまで、動かす仕組みを試すための図形の人物（正面・全身・腕を体から離す）。
python3 placeholder/make.py で base.svg・closed.svg・smile.svg ができる"""
from pathlib import Path
INK='#5b3a4a'; SKIN='#ffe9dc'; HAIR='#f3d79a'; HAIR2='#e2bd74'; TOP='#ffe58a'; PINK='#ff9ebb'; PINK2='#ffd3e0'; WHITE='#fffaf4'
S=f'stroke="{INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"'

def arm():
    # 肩を原点に、真下へのびる腕。あとで 35 度開く
    stripes=''.join(f'<rect x="-22" y="{y}" width="44" height="13" fill="{PINK}"/>' for y in range(196,330,26))
    fingers=''.join(f'<rect x="{x}" y="{y}" width="10" height="{h}" rx="5" fill="{SKIN}" {S} transform="rotate({r} {x+5} {y})"/>' for x,y,h,r in [(-21,372,30,10),(-10,378,36,3),(1,378,36,-3),(12,372,30,-10)])
    return f'''<g>
  <rect x="-25" y="-14" width="50" height="196" rx="24" fill="{WHITE}" {S}/>
  <rect x="-22" y="176" width="44" height="160" rx="10" fill="{WHITE}" {S}/>
  <clipPath id="w"><rect x="-22" y="176" width="44" height="160" rx="10"/></clipPath><g clip-path="url(#w)">{stripes}</g>
  <rect x="-22" y="176" width="44" height="160" rx="10" fill="none" {S}/>
  {fingers}
  <rect x="17" y="352" width="10" height="26" rx="5" fill="{SKIN}" {S} transform="rotate(-38 22 352)"/>
  <ellipse cx="0" cy="360" rx="21" ry="24" fill="{SKIN}" {S}/>
</g>'''

def leg():
    return f'''<g>
  <path d="M438 850 L492 850 L486 1340 L446 1340 Z" fill="{WHITE}" {S}/>
  <rect x="438" y="1010" width="52" height="12" fill="{PINK}" opacity=".9"/>
  <path d="M440 1338 h50 q10 40 -4 58 h-52 q-16 -4 -12 -26 q4 -22 18 -32 Z" fill="{PINK}" {S}/>
</g>'''

def braid(x):
    knots=''.join(f'<ellipse cx="{x}" cy="{y}" rx="{22-i*0.8}" ry="19" fill="{HAIR}" {S}/>' for i,y in enumerate(range(452,650,30)))
    return f'''<g>{knots}
  <path d="M{x} 668 l-26 -16 v34 Z M{x} 668 l26 -16 v34 Z" fill="{PINK}" {S}/><circle cx="{x}" cy="668" r="8" fill="{PINK}" {S}/>
  <path d="M{x-10} 676 q-4 26 6 44 q12 -16 14 -44 Z" fill="{HAIR}" {S}/>
</g>'''

def eye(kind):
    if kind=='open':
        return f'''<g><ellipse cx="464" cy="346" rx="25" ry="31" fill="#fff"/>
  <ellipse cx="465" cy="350" rx="19" ry="26" fill="#8e5fc0"/><ellipse cx="465" cy="356" rx="13" ry="17" fill="#5b2f8e"/>
  <ellipse cx="465" cy="368" rx="12" ry="7" fill="#f7a3c4" opacity=".75"/><circle cx="457" cy="338" r="7" fill="#fff"/><circle cx="473" cy="362" r="3.5" fill="#fff"/>
  <path d="M436 338 q26 -34 56 -8" fill="none" stroke="{INK}" stroke-width="8" stroke-linecap="round"/>
  <path d="M436 338 l-9 -5" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/>
  <path d="M446 376 q18 6 36 -2" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round" opacity=".7"/></g>'''
    if kind=='closed':   # まばたき: 下向きの弧
        return f'<g><path d="M438 352 q26 22 54 0" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/><path d="M438 352 l-8 6" fill="none" stroke="{INK}" stroke-width="5" stroke-linecap="round"/></g>'
    # にっこり: 上向きの弧
    return f'<g><path d="M438 358 q26 -30 54 0" fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round"/></g>'

def svg(kind):
    mirror='transform="translate(1024 0) scale(-1 1)"'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536">
<!-- 後ろ髪 -->
<path d="M512 172 C392 172 362 262 366 352 C368 420 380 470 408 500 L616 500 C644 470 656 420 658 352 C662 262 632 172 512 172 Z" fill="{HAIR2}" {S}/>
<!-- 脚と靴 -->
{leg()}<g {mirror}>{leg()}</g>
<!-- 腕 -->
<g transform="translate(398 512) rotate(35)">{arm()}</g><g {mirror}><g transform="translate(398 512) rotate(35)">{arm()}</g></g>
<!-- 首 -->
<path d="M490 430 h44 v66 h-44 Z" fill="{SKIN}" {S}/>
<!-- 胴 -->
<path d="M396 498 Q512 474 628 498 Q640 560 606 640 L596 716 L428 716 L418 640 Q384 560 396 498 Z" fill="{TOP}" {S}/>
<path d="M470 486 Q512 520 554 486 L540 480 Q512 498 484 480 Z" fill="{WHITE}" {S}/>
<!-- スカート -->
<path d="M424 708 L600 708 L690 900 Q512 940 334 900 Z" fill="{TOP}" {S}/>
<path d="M350 866 Q512 902 674 866 L690 900 Q512 940 334 900 Z" fill="{PINK}" {S}/>
<path d="M388 790 Q512 816 636 790" fill="none" {S} opacity=".55"/>
<rect x="422" y="700" width="180" height="20" rx="8" fill="{PINK}" {S}/>
<path d="M512 702 c-10 -12 -26 0 -14 12 l14 12 l14 -12 c12 -12 -4 -24 -14 -12 Z" fill="{WHITE}" {S}/>
<!-- 胸の蝶結び -->
<path d="M512 520 l-34 -18 v38 Z M512 520 l34 -18 v38 Z" fill="{PINK}" {S}/><circle cx="512" cy="520" r="9" fill="{PINK}" {S}/>
<!-- 首の飾り -->
<rect x="488" y="462" width="48" height="14" rx="6" fill="{PINK}" {S}/>
<!-- 顔 -->
<path d="M404 320 C404 240 620 240 620 320 C620 400 570 452 512 452 C454 452 404 400 404 320 Z" fill="{SKIN}" {S}/>
<ellipse cx="440" cy="388" rx="22" ry="12" fill="{PINK}" opacity=".45"/><ellipse cx="584" cy="388" rx="22" ry="12" fill="{PINK}" opacity=".45"/>
<path d="M440 298 q24 -12 48 -2" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" opacity=".8"/><path d="M584 298 q-24 -12 -48 -2" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round" opacity=".8"/>
{eye(kind)}<g {mirror}>{eye(kind)}</g>
<path d="M509 382 q3 4 6 0" fill="none" stroke="{INK}" stroke-width="3" stroke-linecap="round" opacity=".6"/>
<path d="M494 408 q18 14 36 0" fill="none" stroke="{INK}" stroke-width="4" stroke-linecap="round"/>
<!-- 三つ編み -->
{braid(436)}{braid(588)}
<!-- 前髪 -->
<path d="M512 176 C404 176 372 250 380 340 C388 384 398 410 410 424 C404 360 410 316 430 288 C446 312 470 322 500 318 C492 302 490 290 494 276 C520 304 566 320 600 306 C616 330 620 370 614 424 C626 410 636 384 644 340 C652 250 620 176 512 176 Z" fill="{HAIR}" {S}/>
<!-- 髪留め -->
<rect x="404" y="270" width="46" height="13" rx="6" fill="{PINK}" {S} transform="rotate(-24 427 276)"/>
<path d="M596 250 l6 13 l14 2 l-10 10 l2 14 l-12 -7 l-12 7 l2 -14 l-10 -10 l14 -2 Z" fill="#ffe58a" {S}/>
</svg>'''
here=Path(__file__).parent
for k,n in [('open','base'),('closed','closed'),('smile','smile')]: (here/f'{n}.svg').write_text(svg(k))
print('ok')
