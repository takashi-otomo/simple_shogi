//! 手順のどの局面でも、正解でない王手のそれぞれに、詰まなくなる受けを 1 つ選び、refutations.ts の形にする
//! 使い方: refute < 問題の行（手順がなければ探す。番号のない行は、手数ごとに 1 から数える）
use std::{collections::BTreeMap, io::BufRead};
use tsume_gen::*;

/// 分かりやすい順: 王手した駒を取る → 玉が逃げる → 盤の駒で合駒する → 持ち駒で合駒する
fn rank(p: &Pos, check: Mv, m: Mv) -> (u8, bool, i8, u8) {
    let king = m.from as usize == p.ks && m.drop == 0;
    let kind = if m.to == check.to {
        0
    } else if king {
        1
    } else if m.drop == 0 {
        2
    } else {
        3
    };
    // 同じ種類では、玉が自分で取る手・取り返しにくいマス・安い駒を先にする
    (kind, kind == 0 && !king, m.drop, m.to)
}

/// 何手かけても詰まなくなる受け。証明に時間がかかる受けは後回しにし、分かりやすさより先に確かさを取る
fn refute(s: &mut Solver, p: &mut Pos, check: Mv) -> Mv {
    let mut v = Vec::new();
    evasions(p, &mut v, false);
    v.sort_by_key(|&m| rank(p, check, m));
    // 載せる問題は check で「正解でない王手は何手かけても詰まない」と確かめてあるので、受けが 1 つなら、それで詰まない
    if v.len() == 1 {
        return v[0];
    }
    // 先に「この王手では詰まない」ことを示すと、受けの結果が表に残る
    s.prove(p, false, 20_000_000);
    for limit in [100_000, 20_000_000] {
        for &m in &v {
            let u = p.make(m, -1);
            let r = s.prove(p, true, limit);
            p.unmake(m, -1, u);
            if r == Some(false) {
                return m;
            }
        }
    }
    // 表が埋まって終わらないことがあるので、受けごとに新しい表でやり直す
    for &m in &v {
        let u = p.make(m, -1);
        let r = Solver::new(10, 22).prove(p, true, 50_000_000);
        p.unmake(m, -1, u);
        if r == Some(false) {
            return m;
        }
    }
    panic!("詰まなくなる受けがない: {} {check:?}", dump(p, &[]));
}

fn main() {
    let mut count: BTreeMap<usize, u32> = BTreeMap::new();
    let mut kinds = [0; 4];
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let f: Vec<&str> = l.split(';').collect();
        let mut s = Solver::new(10, 21);
        let mut p = load(&l);
        let ln = match f.get(3).filter(|x| !x.is_empty()) {
            Some(x) => parse_line(&p, x),
            None => strict(&p).expect("条件を満たさない"),
        };
        let name = ["one", "three", "five", "seven", "nine", "eleven", "thirteen"][ln.len() / 2];
        let next = count.entry(ln.len()).or_default();
        *next += 1;
        let number = f.get(5).map_or(*next, |k| k.parse().expect("番号"));
        let mut turns = Vec::new();
        for (i, &w) in ln.iter().enumerate() {
            if i % 2 == 0 {
                let mut v = Vec::new();
                checks(&mut p, &mut v);
                let mut by_reply: BTreeMap<String, Vec<String>> = BTreeMap::new();
                for m in v.into_iter().filter(|&m| m != w) {
                    let code = move_name(&p, m, 1);
                    let u = p.make(m, 1);
                    let r = refute(&mut s, &mut p, m);
                    kinds[rank(&p, m, r).0 as usize] += 1;
                    let reply = move_name(&p, r, -1);
                    p.unmake(m, 1, u);
                    by_reply.entry(reply).or_default().push(code);
                }
                let text: Vec<String> = by_reply
                    .iter_mut()
                    .map(|(r, v)| {
                        v.sort();
                        format!("{r}:{}", v.join(","))
                    })
                    .collect();
                turns.push(text.join(" "));
            }
            p.make(w, if i % 2 == 0 { 1 } else { -1 });
        }
        println!("  '{name}-move-{number:02}': '{}'", turns.join("/"));
    }
    eprintln!(
        "取る {} 逃げる {} 動かす合駒 {} 打つ合駒 {}",
        kinds[0], kinds[1], kinds[2], kinds[3]
    );
}
