//! 候補から手数ごとに 30 問を選ぶ。選ぶ前に、上限を大きくした検査をやり直す。
//! 使い方: select <既存の問題> < 候補
//! 出力は composedProblems.ts の行と同じ「攻方;玉方;持ち駒;手順;難易度」
use std::{
    collections::{HashMap, HashSet},
    io::BufRead,
};
use tsume_gen::{choose::*, *};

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
