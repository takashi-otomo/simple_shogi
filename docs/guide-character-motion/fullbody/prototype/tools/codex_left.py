"""Codex の利用枠の残りを、Codex 自身の実行記録（~/.codex/sessions）から読んで 1 行で出す。

使い方: /usr/bin/python3 tools/codex_left.py
Codex に頼むたびに、終わったあとでこれを動かし、残りを利用者に伝える（2027-01-01 に決定）。
記録の最後の rate_limits を読むだけで、Codex は呼ばない。
"""
import json, re, time
from pathlib import Path

files = sorted(Path.home().glob('.codex/sessions/*/*/*/rollout-*.jsonl'), key=lambda p: p.stat().st_mtime, reverse=True)
found = None
for f in files[:12]:
    for line in reversed(f.read_text(errors='ignore').splitlines()):
        if '"rate_limits"' not in line: continue
        m = re.search(r'"rate_limits":(\{.*?"credits":\{[^}]*\}[^}]*\})', line)
        if not m: continue
        try: found = (json.loads(m.group(1)), f); break
        except ValueError: continue
    if found: break

if not found:
    print('Codex の残り: 記録から読めませんでした')
else:
    r, f = found
    def one(w, name):
        if not w: return f'{name}: 不明'
        left = 100 - w['used_percent']; t = time.strftime('%m/%d %H:%M', time.localtime(w['resets_at']))
        return f'{name}: 残り {left:.0f}%（{t} に戻る）'
    age = (time.time() - f.stat().st_mtime) / 60
    print(f"Codex の残り — {one(r.get('primary'), '5 時間の枠')}、{one(r.get('secondary'), '1 週間の枠')}。{age:.0f} 分前の記録")
