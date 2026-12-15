import re,sys,json
ids=sys.argv[2].split(',')
root=sys.argv[1]
SQ=re.compile(r'^([１-９][一二三四五六七八九]) ([先後]手の(?:王|玉|飛|角|金|銀|桂|香|歩|竜|龍|馬|成銀|成桂|成香|と))$')
HAND=re.compile(r'^([先後]手)の持ち駒 (飛|角|金|銀|桂|香|歩)$')
def q(s): return "'"+s.replace("\\","\\\\").replace("'","\\'")+"'"
out=["/**"," * 戦法ガイドの内容。場面は「指し手の列（sequences.ts）の何手目まで指した局面か」と",
" * 注釈（tacticMarks + cell / hand）だけで書く。画像・アプリ内の表示・Markdown はこの定義から作る。",
" * 構成案は docs/guide-tactics/<id>.md。cell の 2 つ目は、マスの名前に含まれるはずの「持ち主の駒」",
" */","import { cell, hand, tacticMarks } from '../targets'","import type { GuideTactic } from '../types'","","export const GUIDE_TACTICS: GuideTactic[] = ["]
errors=[]
for tid in ids:
    md=open(f'{root}/{tid}.md',encoding='utf-8').read().splitlines()
    title=re.match(r'^# (.+?)（'+re.escape(tid)+r'）$',md[0]).group(1)
    para=next(l for l in md[1:] if l.strip() and not l.startswith('|'))
    summary=re.split(r'(?<=。)',para)[0]
    out+=["  {",f"    id: {q(tid)},",f"    title: {q(title)},",f"    summary: {q(summary)},","    scenes: ["]
    for l in md:
        if not l.startswith(f'| {tid}-'): continue
        cols=[c.strip() for c in l.strip().strip('|').split('|')]
        sid,ply,head,body,ann=cols
        marks=[];alts=[]
        for a in ann.split('／'):
            a=a.strip()
            m=SQ.match(a); h=HAND.match(a)
            if m:
                marks.append(f"[cell({q(m.group(1))}, {q(m.group(2))}), {q(m.group(1)+'の'+m.group(2))}]"); alts.append(f"{m.group(1)}に{m.group(2)}")
            elif h:
                marks.append(f"[hand({q(h.group(1))}, {q(h.group(2))}), {q(h.group(1)+'の持ち駒の'+h.group(2))}]"); alts.append(f"{h.group(1)}の持ち駒に{h.group(2)}")
            else: errors.append(f'{sid}: {a}')
        out+=["      {",f"        id: {q(sid)},",f"        ply: {int(ply)},",f"        title: {q(head)},",f"        body: [{q(body)}],",
              f"        highlights: tacticMarks({', '.join(marks)}),",f"        alt: {q(head+'の局面。'+'、'.join(alts))}","      },"]
    out+=["    ]","  },"]
out+=["]",""]
if errors: print('\n'.join(errors),file=sys.stderr); sys.exit(1)
sys.stdout.write('\n'.join(out))
