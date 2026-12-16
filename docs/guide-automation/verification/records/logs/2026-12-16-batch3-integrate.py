import json, re, sys
root = sys.argv[1]
ORDER = ['gangi','hayakurigin','migishikenbisha','funagakoi-kyusen','hidari-mino',
         'fujii-system','kakukoukan-shikenbisha','shikenbisha-anaguma','aifuribisha','onigoroshi']
drafts = {i: json.load(open(f'{root}/frontend/src/guide/tactics/drafts/{i}.json', encoding='utf-8')) for i in ORDER}
# 1. 構成案の md
for i, d in drafts.items():
    lines = [f"# {d['title']}（{i}）", "",
             f"{d['summary']}指し手の列は `TACTIC_MOVES['{i}']`（{len(d['moves'])} 手）です。", "",
             "| 場面の id | 手数 | 見出し | 説明文 | 注釈 |", "| --- | --- | --- | --- | --- |"]
    for s in d['scenes']:
        lines.append(f"| {s['id']} | {s['ply']} | {s['title']} | {s['body']} | {s['marks']} |")
    notes = d.get('notes', [])
    if notes:
        lines += ["", "## 未確認の点・直したところ", ""] + [f"- {n}" for n in notes]
    open(f'{root}/docs/guide-tactics/{i}.md', 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
# 2. sequences.ts
p = f'{root}/frontend/src/guide/tactics/sequences.ts'; s = open(p, encoding='utf-8').read()
s = s.replace("  | 'ibisha-anaguma'\n", "  | 'ibisha-anaguma'\n" + ''.join(f"  | '{i}'\n" for i in ORDER), 1)
body = ''.join(f"  {i if re.fullmatch(r'[a-z]+', i) else repr(i)}: [\n" + ''.join(f"    '{m}',\n" for m in d['moves']) + "  ],\n" for i, d in drafts.items())
assert s.rstrip().endswith('}')
s = s.rstrip()[:-1].rstrip() + '\n' + body + '}\n'
open(p, 'w', encoding='utf-8').write(s)
# 3. sequences.test.ts の最後の場面の手数
p = f'{root}/frontend/src/guide/tactics/sequences.test.ts'; s = open(p, encoding='utf-8').read()
add = ''.join(f",\n  {i if re.fullmatch(r'[a-z]+', i) else repr(i)}: {d['scenes'][-1]['ply']}" for i, d in drafts.items())
s = s.replace("  'ibisha-anaguma': 19\n}", "  'ibisha-anaguma': 19" + add + "\n}", 1)
open(p, 'w', encoding='utf-8').write(s)
# 4. README の表に足す行（出力して手で入れる）
for i, d in drafts.items():
    print(f"| [{d['title']}]({i}.md) | {i} | {len(d['scenes'])} | {d['scenes'][-1]['ply']} | {len(d['moves'])} |")
print('scenes', sum(len(d['scenes']) for d in drafts.values()))
