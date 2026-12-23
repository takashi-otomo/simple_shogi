//! 候補から手数ごとに 30 問を選ぶ。選ぶ前に、上限を大きくした検査をやり直す。
//! 使い方: select <既存の問題> < 候補
//! 出力は composedProblems.ts の行と同じ「攻方;玉方;持ち駒;手順;難易度」
use std::{
    collections::{HashMap, HashSet},
    io::BufRead,
};
use tsume_gen::*;

fn side(i: usize) -> i8 {
    if i % 2 == 0 {
        1
    } else {
        -1
    }
}
/// 難しさの点数（docs/tsume-difficulty.md の 5 項目）と、質の点数
fn rate(p: &Pos, ln: &[Mv]) -> (usize, i32, bool) {
    let (mut q, mut v) = (p.clone(), vec![]);
    checks(&mut q, &mut v);
    let many = v.len() >= 10;
    let (mut trap, mut sac, mut sacs, mut replies, mut follow) = (false, false, 0, 0, 0);
    let mut kinds = HashSet::new();
    for (i, &m) in ln.iter().enumerate() {
        if i % 2 == 0 {
            checks(&mut q, &mut v);
            // 片方が王手にならなくても、指せるなら数える
            if m.drop == 0 {
                let t = q.b[m.from as usize];
                let z = |s: u8| row(s as usize) <= 2;
                trap |= t < 8 && t != G && (z(m.from) || z(m.to)) && !dead(t, m.to as usize, 1);
            }
            kinds.insert(if m.drop != 0 {
                m.drop
            } else {
                q.b[m.from as usize]
            });
            follow += (i >= 2 && m.drop == 0 && m.from == ln[i - 2].to) as i32;
        }
        q.make(m, side(i));
        if i % 2 == 0 && i + 1 < ln.len() {
            evasions(&mut q, &mut v, false);
            if v.iter().any(|r| r.to == m.to) {
                sac = true
            }
            if ln[i + 1].to == m.to {
                sacs += 1
            }
            if i == 0 {
                replies = v
                    .iter()
                    .map(|r| (r.from, r.to, r.drop))
                    .collect::<HashSet<_>>()
                    .len()
            }
        }
    }
    let n = men(p);
    let points = [many, trap, sac, replies >= 3, n >= 7]
        .iter()
        .filter(|&&x| x)
        .count();
    let attacks = (ln.len() as i32 + 1) / 2;
    let promoted = p.b.iter().filter(|&&v| v < -8).count() as i32;
    let far = (0..143)
        .filter(|&s| {
            p.b[s] != 0
                && p.b[s] != W
                && (row(s).abs_diff(row(p.ks)).max(col(s).abs_diff(col(p.ks))) > 4)
        })
        .count() as i32;
    let quality = sacs * 4 + kinds.len() as i32 * 3 + 2 * trap as i32
        - n as i32
        - follow * 3
        - promoted * 3
        - far * 2;
    (points, quality, ln.len() >= 7 && follow * 2 > attacks)
}
fn level(n: usize, pt: usize) -> usize {
    match n {
        1 => {
            if pt == 0 {
                1
            } else {
                2
            }
        }
        3 => [2, 2, 3, 3, 4, 4][pt],
        5 => [3, 3, 3, 3, 4, 4][pt],
        7 => [3, 3, 4, 4, 5, 5][pt],
        9 => [4, 4, 5, 5, 5, 5][pt],
        _ => 5,
    }
}
/// 手数ごとの、段階 1〜5 の問題の数
fn quota(n: usize) -> [usize; 6] {
    match n {
        1 => [0, 15, 15, 0, 0, 0],
        3 => [0, 0, 12, 18, 0, 0],
        5 => [0, 0, 0, 20, 10, 0],
        7 => [0, 0, 0, 6, 16, 8],
        9 => [0, 0, 0, 0, 5, 25],
        _ => [0, 0, 0, 0, 0, 30],
    }
}
/// 同じ手順のまま外せる駒をすべて外す
fn tidy(mut p: Pos, ln: &[Mv]) -> Pos {
    let mut s = Solver::new(20, 20);
    'again: loop {
        for r in reductions(&p) {
            if validate(&mut s, &mut r.clone(), 15, 1_000_000, 1_000_000).as_deref() == Some(ln) {
                p = r;
                continue 'again;
            }
        }
        return p;
    }
}
/// 玉から見た駒の配置と攻方の持ち駒。左右の反転を含む 2 通り
fn figures(p: &Pos) -> [HashSet<(i8, i8, i8, i8)>; 2] {
    [1, -1].map(|f| {
        let mut v = HashSet::new();
        for r in 0..9 {
            for c in 0..9 {
                let x = p.b[sq(r, c)];
                if x != 0 {
                    v.insert((
                        r as i8 - row(p.ks) as i8,
                        f * (c as i8 - col(p.ks) as i8),
                        x,
                        0,
                    ));
                }
            }
        }
        for t in 1..8 {
            for i in 0..p.h[0][t] {
                v.insert((99, 0, t as i8, i));
            }
        }
        v
    })
}
/// 駒 1 枚を足す・外す・替える・動かすだけで同じ配置になるか
fn near(a: &[HashSet<(i8, i8, i8, i8)>; 2], b: &[HashSet<(i8, i8, i8, i8)>; 2]) -> bool {
    b.iter().any(|b| a[0].symmetric_difference(b).count() <= 2)
}
/// 初めの局面と、手順の途中で攻方の番になる局面の鍵
fn stages(p: &Pos, ln: &[Mv]) -> Vec<String> {
    let mut q = p.clone();
    let mut v = vec![];
    for (i, &m) in ln.iter().enumerate() {
        if i % 2 == 0 {
            v.push(canonical(&q))
        }
        q.make(m, side(i));
    }
    v
}
fn main() {
    let old = std::fs::read_to_string(std::env::args().nth(1).unwrap()).unwrap();
    let mut s = Solver::new(20, 20);
    let mut used: HashSet<String> = HashSet::new(); // 載せる問題のすべての段階
    let mut sigs: HashMap<String, usize> = HashMap::new();
    let mut figs = vec![];
    let mut fams: HashSet<String> = HashSet::new();
    for l in old.lines().filter(|l| !l.is_empty()) {
        let p = load(l);
        let ln = validate(&mut s, &mut p.clone(), 15, 5_000_000, 5_000_000).expect("既存の問題");
        used.extend(stages(&p, &ln));
        figs.push(figures(&p));
        fams.extend(families(&p, &ln));
    }
    let mut tried: HashSet<u64> = HashSet::new();
    let mut by: HashMap<usize, Vec<(i32, usize, String, Pos)>> = HashMap::new();
    let mut seen = HashSet::new();
    for l in std::io::stdin().lock().lines().map_while(Result::ok) {
        let (n, rest) = l.split_once(';').unwrap();
        let n: usize = n.parse().unwrap();
        let p = load(rest);
        if n > 13 || !seen.insert(canonical(&p)) {
            continue;
        }
        let moves: Vec<Mv> = parse_line(&p, rest.rsplit(';').next().unwrap());
        let (pt, q, chase) = rate(&p, &moves);
        if !chase {
            by.entry(n)
                .or_default()
                .push((q, level(n, pt), rest.to_string(), p))
        }
    }
    for n in [1, 3, 5, 7, 9, 11, 13] {
        let mut v = by.remove(&n).unwrap_or_default();
        v.sort_by(|a, b| b.0.cmp(&a.0).then(a.2.cmp(&b.2)));
        let total = v.len();
        let (mut left, mut got, mut failed) = (quota(n), 0, 0);
        // 似た終わり方の上限を少しずつ緩め、足りる最小の値で止める
        for cap in 1..=if n == 1 { 6 } else { 1 } {
            for (_, _, _, p) in &v {
                if left.iter().all(|&x| x == 0) {
                    break;
                }
                let text = &p.key;
                if tried.contains(text) {
                    continue;
                }
                let Some(ln) = screen(&mut s, &mut p.clone(), 15, 1, 200_000, 20) else {
                    continue;
                };
                let (fam, a) = (families(p, &ln), signature(p, &ln, 0));
                // 1 手詰は、同じ動きの問題の数だけを抑える
                if if n == 1 {
                    sigs.get(&a).copied().unwrap_or(0) >= cap
                } else {
                    fam.iter().any(|k| fams.contains(k))
                } {
                    continue;
                }
                let p = &tidy(p.clone(), &ln);
                let (lv, fig, st) = (level(n, rate(p, &ln).0), figures(p), stages(p, &ln));
                if left[lv] == 0 || figs.iter().any(|f| near(f, &fig)) {
                    continue;
                }
                // ほかの問題の途中や初めと同じ局面を通らない（1 手詰の形は、長い問題の最後に現れてよい）
                if st
                    .iter()
                    .take(st.len().saturating_sub(1).max(1))
                    .any(|k| used.contains(k))
                {
                    continue;
                }
                let Some(ln) = strict(p) else {
                    failed += 1;
                    tried.insert(*text);
                    continue;
                };
                *sigs.entry(a).or_default() += 1;
                figs.push(fig);
                fams.extend(fam);
                used.extend(st);
                left[lv] -= 1;
                got += 1;
                println!("{};{lv}", dump(p, &ln));
            }
            if left.iter().all(|&x| x == 0) {
                eprintln!("{n} 手詰: 上限 {cap} で足りた");
                break;
            }
        }
        eprintln!("{n} 手詰: 候補 {total} 採用 {got} 不足 {left:?} 厳密な検査で落ちた {failed}");
    }
}
