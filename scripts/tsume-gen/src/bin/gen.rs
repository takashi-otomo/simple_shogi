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
use tsume_gen::{search::*, *};

const MAX: i8 = 15;
const CAP: usize = 3000;
struct Shared {
    pool: Vec<Vec<Pos>>,
    seen: HashSet<String>,
    sig: HashMap<String, usize>,
    count: Vec<usize>,
    out: fs::File,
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
            let q = minimize(&mut s, q, &ln, MAX);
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
