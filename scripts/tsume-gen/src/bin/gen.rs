//! 条件を満たす問題を少しずつ変え、長い問題を見つけていく。
//! 使い方: gen <秒> <スレッド数> <乱数の種> <出力> [最短の手数] < 初めの問題
//! 出力は「手数;攻方;玉方;持ち駒;手順」
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{BufRead, Write},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tsume_gen::*;

const MAX: i8 = 15;
const CAP: usize = 3000;
struct Shared {
    pool: Vec<Vec<Pos>>,
    seen: HashSet<String>,
    sig: HashMap<String, usize>,
    count: Vec<usize>,
    out: fs::File,
}

fn near(r: &mut Rng, k: usize, w: usize) -> Option<usize> {
    let (y, x) = (row(k) + r.below(2 * w + 1), col(k) + r.below(2 * w + 1));
    (y >= w && x >= w && y - w < 9 && x - w < 9).then(|| sq(y - w, x - w))
}
fn pick(r: &mut Rng, p: &Pos, side: i8) -> Option<usize> {
    let v: Vec<usize> = (0..143)
        .filter(|&s| p.b[s] != W && p.b[s] * side > 0 && p.b[s] != -K)
        .collect();
    (!v.is_empty()).then(|| v[r.below(v.len())])
}
fn kind(r: &mut Rng, p: &Pos) -> Option<i8> {
    let t = 1 + r.below(7) as i8;
    (p.h[1][t as usize] > 0).then_some(t)
}
fn king_to(p: &mut Pos, k: usize) {
    p.b[p.ks] = 0;
    p.b[k] = -K;
    p.ks = k
}
fn mutate(r: &mut Rng, p: &mut Pos) -> Option<()> {
    let k = p.ks;
    let side = if r.below(2) == 0 { 1 } else { -1 };
    match r.below(12) {
        0 | 1 => {
            // 駒を足す
            let (t, s) = (kind(r, p)?, near(r, k, 3)?);
            if p.b[s] != 0 {
                return None;
            }
            p.h[1][t as usize] -= 1;
            p.b[s] = side * (t + if t != G && r.below(4) == 0 { 8 } else { 0 });
        }
        2 => {
            let s = pick(r, p, side)?;
            p.h[1][base(p.b[s].abs())] += 1;
            p.b[s] = 0
        }
        3 | 4 => {
            // 駒をずらす
            let s = pick(r, p, side)?;
            let to = near(r, s, 1)?;
            if p.b[to] != 0 {
                return None;
            }
            p.b[to] = p.b[s];
            p.b[s] = 0;
        }
        5 => {
            // 種類を替える
            let (s, t) = (pick(r, p, side)?, kind(r, p)?);
            p.h[1][base(p.b[s].abs())] += 1;
            p.h[1][t as usize] -= 1;
            p.b[s] = side * t;
        }
        6 => {
            let t = kind(r, p)? as usize;
            p.h[1][t] -= 1;
            p.h[0][t] += 1
        }
        7 => {
            let t = 1 + r.below(7);
            if p.h[0][t] == 0 {
                return None;
            }
            p.h[0][t] -= 1;
            p.h[1][t] += 1
        }
        8 | 9 => {
            // 逆算: 打ち捨てた駒を玉が取った形の 2 手前へ戻す
            let to = near(r, k, 1)?;
            if p.b[to] != 0 {
                return None;
            }
            let t = kind(r, p)?;
            king_to(p, to);
            p.h[1][t as usize] -= 1;
            if r.below(2) == 0 {
                p.h[0][t as usize] += 1
            } else {
                let s = near(r, k, 2)?;
                if p.b[s] != 0 {
                    return None;
                }
                p.b[s] = t + if t != G && r.below(4) == 0 { 8 } else { 0 };
            }
        }
        _ => {
            // 逆算: 王手に使った駒を持ち駒か前のマスへ戻し、玉も戻す
            let (to, s) = (near(r, k, 1)?, pick(r, p, 1)?);
            if p.b[to] != 0 {
                return None;
            }
            king_to(p, to);
            if p.b[s] < 8 && r.below(2) == 0 {
                p.h[0][p.b[s] as usize] += 1;
                p.b[s] = 0
            } else {
                let f = near(r, s, 2)?;
                if p.b[f] != 0 {
                    return None;
                }
                p.b[f] = p.b[s];
                p.b[s] = 0;
            }
        }
    }
    Some(())
}
fn minimize(s: &mut Solver, mut p: Pos, ln: &[Mv]) -> Pos {
    'again: loop {
        for mut q in reductions(&p) {
            if screen(s, &mut q, MAX, ln.len(), 100_000, 10).as_deref() == Some(ln) {
                p = q;
                continue 'again;
            }
        }
        return p;
    }
}
fn random(r: &mut Rng) -> Pos {
    let mut p = Pos::empty();
    p.ks = sq(r.below(4), r.below(9));
    p.b[p.ks] = -K;
    for _ in 0..3 + r.below(6) {
        let (Some(t), Some(s)) = (kind(r, &p), near(r, p.ks, 3)) else {
            continue;
        };
        if p.b[s] != 0 {
            continue;
        }
        p.h[1][t as usize] -= 1;
        p.b[s] = (t + if t != G && r.below(4) == 0 { 8 } else { 0 })
            * if r.below(2) == 0 { 1 } else { -1 };
    }
    for _ in 0..r.below(4) {
        if let Some(t) = kind(r, &p) {
            p.h[1][t as usize] -= 1;
            p.h[0][t as usize] += 1
        }
    }
    p.rekey();
    p
}
fn work(sh: &Mutex<Shared>, seed: u64, end: Instant, total: Duration, min: usize) {
    let mut r = Rng(seed);
    let mut s = Solver::new(18, 18);
    while Instant::now() < end {
        // 初めの 2 割の時間は無作為な局面から始め、出発点を増やす
        let mut fresh = min == 1 && end.saturating_duration_since(Instant::now()) > total * 4 / 5;
        let mut p = if fresh {
            random(&mut r)
        } else {
            let g = sh.lock().unwrap();
            let full: Vec<&Vec<Pos>> = g.pool.iter().filter(|v| !v.is_empty()).collect();
            let v = full[r.below(full.len())];
            v[r.below(v.len())].clone()
        };
        for _ in 0..if fresh { 400 } else { 24 } {
            let mut q = p.clone();
            if fresh {
                q = random(&mut r)
            } else if !(0..1 + r.below(3)).all(|_| mutate(&mut r, &mut q).is_some()) {
                continue;
            }
            q.rekey();
            if men(&q) > 16 {
                continue;
            }
            let Some(ln) = screen(&mut s, &mut q, MAX, min, if fresh { 400 } else { 3_000 }, 1)
            else {
                continue;
            };
            let q = minimize(&mut s, q, &ln);
            let i = ln.len() / 2;
            let mut g = sh.lock().unwrap();
            if !g.seen.insert(canonical(&q)) {
                continue;
            }
            // 初めか終わりの動きが同じ候補は、系統ごとに少しだけ残す
            let keys = families(&q, &ln);
            if keys.iter().any(|k| {
                g.sig
                    .get(k)
                    .is_some_and(|&n| n >= if i < 3 { 12 } else { 5 })
            }) {
                continue;
            }
            for k in keys {
                *g.sig.entry(k).or_default() += 1
            }
            g.count[i] += 1;
            writeln!(g.out, "{};{}", ln.len(), dump(&q, &ln)).unwrap();
            if g.pool[i].len() < CAP {
                g.pool[i].push(q.clone())
            } else {
                let j = r.below(CAP);
                g.pool[i][j] = q.clone()
            }
            drop(g);
            p = q;
            fresh = false;
        }
    }
}
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (secs, n, seed) = (
        a[1].parse().unwrap(),
        a[2].parse::<u64>().unwrap(),
        a[3].parse::<u64>().unwrap(),
    );
    let min = a.get(5).map_or(1, |x| x.parse().unwrap()); // これより短い問題は残さない
    let sh = Mutex::new(Shared {
        pool: vec![vec![]; 8],
        seen: HashSet::new(),
        sig: HashMap::new(),
        count: vec![0; 8],
        out: fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&a[4])
            .unwrap(),
    });
    let mut s = Solver::new(18, 18);
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let mut p = load(&l);
        if let Some(ln) = validate(&mut s, &mut p, MAX, 60_000, 100_000) {
            let mut g = sh.lock().unwrap();
            g.seen.insert(canonical(&p));
            // 出発点と同じ系統は、あと 1〜2 件だけ残せる
            for k in families(&p, &ln) {
                *g.sig.entry(k).or_insert(3) += 0
            }
            g.pool[ln.len() / 2].push(p);
        }
    }
    let total = Duration::from_secs(secs);
    let end = Instant::now() + total;
    thread::scope(|t| {
        for i in 0..n {
            let sh = &sh;
            t.spawn(move || work(sh, seed * 1000 + i, end, total, min));
        }
    });
    println!("1,3,..,15 手詰の新しい候補: {:?}", sh.lock().unwrap().count);
}
