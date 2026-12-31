//! 手筋を決めて逆算する。詰みに近い局面から 2 手前へ、狙った手筋が入る戻し方をすべて挙げて検査する。
//! 使い方: theme-gen <手筋> <秒> <スレッド数> <乱数の種> <出力> < 出発点の問題
//! 手筋は discovered / major-lure / no-promotion / interposition。出力は「手数;攻方;玉方;持ち駒;手順」
use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{BufRead, Write},
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tsume_gen::{search::*, *};

const MAX: i8 = 7;
const MEN: usize = 12;
struct Shared {
    /// 手筋のない出発点（1・3・5 手詰）と、手筋の入った問題（3・5・7 手詰）。添字は手数 / 2
    plain: [Vec<Pos>; 4],
    themed: [Vec<Pos>; 4],
    seen: HashSet<String>,
    family: HashMap<String, usize>,
    /// 合駒の問題がもうある、はじめの 3 手の形（行き先と合駒の種類）
    shapes: HashSet<String>,
    count: [usize; 4],
    out: fs::File,
}

const DIRS: [(isize, isize); 8] = [
    (-1, -1),
    (-1, 0),
    (-1, 1),
    (0, -1),
    (0, 1),
    (1, -1),
    (1, 0),
    (1, 1),
];
fn go(s: usize, (r, c): (isize, isize), n: isize) -> Option<usize> {
    let (r, c) = (row(s) as isize + r * n, col(s) as isize + c * n);
    ((0..9).contains(&r) && (0..9).contains(&c)).then(|| sq(r as usize, c as usize))
}
/// 攻方の駒 t が 1 手で s へ動ける、空いている元のマス
fn origins(p: &Pos, t: i8, s: usize) -> Vec<usize> {
    let mut v = vec![];
    if t == N {
        for c in [-1, 1] {
            v.extend(go(s, (2, c), 1).filter(|&f| p.b[f] == 0));
        }
        return v;
    }
    for d in DIRS {
        // f から s への向き。盤の配列の差で表す
        let delta = -(d.0 * 11 + d.1);
        for n in 1..9 {
            let Some(f) = go(s, d, n) else { break };
            if p.b[f] != 0 || !(if n == 1 { step(t, delta) } else { slide(t, delta) }) {
                break;
            }
            v.push(f);
        }
    }
    v
}
/// 攻方の駒が s へ動く（打つ）前の局面と、その手。駒を取る手へは戻さない
fn before(q: &Pos, s: usize) -> Vec<(Pos, Mv)> {
    let mut out = vec![];
    let t = q.b[s];
    let mut add = |f: usize, piece: i8, drop: i8, pro: bool| {
        let mut o = q.clone();
        o.b[s] = 0;
        if drop != 0 {
            o.h[0][drop as usize] += 1
        } else {
            o.b[f] = piece
        }
        o.rekey();
        if in_check(&o) || !legal_static(&o) {
            return;
        }
        let m = Mv {
            from: f as u8,
            to: s as u8,
            drop,
            pro,
        };
        out.push((o, m));
    };
    if t < 8 {
        add(0, 0, t, false)
    }
    for f in origins(q, t, s) {
        add(f, t, 0, false)
    }
    if t > 8 {
        for f in origins(q, t - 8, s) {
            if zone(f, 1) || zone(s, 1) {
                add(f, t - 8, 0, true)
            }
        }
    }
    out
}
/// 攻方の番の局面 p の 4 手前。「離れた王手、駒を打つ合駒、それを取る、玉が動く」と進むと p になる図と、はじめの 3 手
fn back_interposed(p: &Pos) -> Vec<(Pos, [Mv; 3])> {
    let mut out = vec![];
    let k = p.ks;
    for (d, x) in DIRS.iter().flat_map(|&d| [0, L, B, R, 14, 15].map(|x| (d, x))) {
        // 玉が動く前へ戻す。x は、玉が取った飛び駒（なければ 0）
        let Some(from) = go(k, d, 1).filter(|&f| p.b[f] == 0) else {
            continue;
        };
        if x != 0 && p.h[1][base(x)] == 0 {
            continue;
        }
        let mut q = p.clone();
        q.b[from] = -K;
        q.ks = from;
        q.b[k] = x;
        if x != 0 {
            q.h[1][base(x)] -= 1;
        }
        for ray in DIRS {
            // 玉から見て初めにある攻方の駒が、合駒を取った駒
            let Some(s) = (1..9).map_while(|n| go(from, ray, n)).find(|&s| q.b[s] != 0) else {
                continue;
            };
            let taker = q.b[s];
            if taker <= 0 || (x != 0 && s != k) {
                continue;
            }
            for c in (1..9).map_while(|n| go(s, ray, n)).take_while(|&c| q.b[c] == 0) {
                let raw = (taker > 8 && (zone(c, 1) || zone(s, 1))).then_some(taker - 8);
                for t in [Some(taker), raw].into_iter().flatten() {
                    if !slide(t, -(ray.0 * 11 + ray.1)) {
                        continue;
                    }
                    for piece in (1..8).filter(|&i| p.h[0][i] > 0 && !dead(i as i8, s, -1)) {
                        let mut o = q.clone();
                        o.b[s] = 0;
                        o.b[c] = t;
                        o.h[0][piece] -= 1;
                        o.h[1][piece] += 1;
                        let interpose = Mv {
                            from: 0,
                            to: s as u8,
                            drop: piece as i8,
                            pro: false,
                        };
                        let take = Mv {
                            from: c as u8,
                            to: s as u8,
                            drop: 0,
                            pro: t != taker,
                        };
                        out.extend(before(&o, c).into_iter().map(|(q, m)| (q, [m, interpose, take])));
                    }
                }
            }
        }
    }
    out
}
/// 攻方の番の局面 p の 2 手前。玉が動く前へ戻し（取った駒があれば戻し）、攻方の王手も戻す。駒を取る手へは戻さない
fn back(p: &Pos) -> Vec<(Pos, [Mv; 2])> {
    let mut out = vec![];
    let k = p.ks;
    for d in DIRS {
        let Some(from) = go(k, d, 1).filter(|&f| p.b[f] == 0) else {
            continue;
        };
        for x in (0..16).filter(|&x| x != K && x != 13) {
            if x != 0 && p.h[1][base(x)] == 0 {
                continue;
            }
            let mut q = p.clone();
            q.b[from] = -K;
            q.ks = from;
            q.b[k] = x;
            if x != 0 {
                q.h[1][base(x)] -= 1;
            }
            q.rekey();
            if !in_check(&q) {
                continue;
            }
            let reply = Mv {
                from: from as u8,
                to: k as u8,
                drop: 0,
                pro: false,
            };
            for s in (0..143).filter(|&s| q.b[s] > 0 && q.b[s] != W) {
                // 玉に取らせた駒があるなら、その駒を動かした手だけを考える
                if x != 0 && s != k {
                    continue;
                }
                for (o, m) in before(&q, s) {
                    out.push((o, [m, reply]))
                }
            }
        }
    }
    out
}
/// 打ち歩詰を避ける不成の出発点。敵陣の飛・角が成っていれば玉の頭の歩打ちが打ち歩詰、成っていなければ玉が逃げられる局面
fn needs_plain_piece(p: &Pos) -> bool {
    let Some(head) = go(p.ks, (1, 0), 1).filter(|&s| p.b[s] == 0) else {
        return false;
    };
    if p.h[0][P as usize] == 0 || (0..9).any(|y| p.b[sq(y, col(head))] == P) {
        return false;
    }
    let mated_by_pawn = |mut q: Pos| {
        q.b[head] = P;
        q.h[0][P as usize] -= 1;
        !in_check_without(&q, head) && mated(&mut q)
    };
    !mated_by_pawn(p.clone())
        && (0..143).any(|s| {
            matches!(p.b[s], B | R) && zone(s, 1) && {
                let mut q = p.clone();
                q.b[s] += 8;
                mated_by_pawn(q)
            }
        })
}
/// s の駒がなくても王手になっているか
fn in_check_without(p: &Pos, s: usize) -> bool {
    let mut q = p.clone();
    q.b[s] = 0;
    in_check(&q)
}
/// 上の条件に合う局面を無作為に作る
fn pawn_drop_base(r: &mut Rng) -> Option<Pos> {
    let mut p = random(r);
    let t = if r.below(2) == 0 { B } else { R };
    let s = near(r, p.ks, 4)?;
    if p.b[s] != 0 || !zone(s, 1) || p.h[1][t as usize] == 0 || p.h[1][P as usize] == 0 {
        return None;
    }
    p.b[s] = t;
    p.h[1][t as usize] -= 1;
    if p.h[0][P as usize] == 0 {
        p.h[0][P as usize] = 1;
        p.h[1][P as usize] -= 1;
    }
    p.rekey();
    (legal_static(&p) && !in_check(&p) && needs_plain_piece(&p)).then_some(p)
}
/// 不成の狙いに、あとどれだけ足りないか。0 なら「成ると詰まず、不成ならどの応手でも詰む」。None は狙いの手が指せない図
fn shortfall(s: &mut Solver, p: &Pos, m: Mv) -> Option<usize> {
    if men(p) > MEN || !legal_static(p) || in_check(p) || !matches!(p.b[m.from as usize], B | R) {
        return None;
    }
    let mut q = p.clone();
    let mut v = vec![];
    checks(&mut q, &mut v);
    let pro = Mv { pro: true, ..m };
    if !v.contains(&m) || !v.contains(&pro) {
        return None;
    }
    let u = q.make(pro, 1);
    let spoiled = s.prove(&mut q, false, 1_000) != Some(false);
    q.unmake(pro, 1, u);
    q.make(m, 1);
    evasions(&mut q, &mut v, false);
    let escapes = v
        .iter()
        .filter(|&&e| {
            let u = q.make(e, -1);
            let lost = s.prove(&mut q, true, 1_000) == Some(true);
            q.unmake(e, -1, u);
            !lost
        })
        .count();
    Some(escapes + if spoiled { 3 } else { 0 })
}
/// 不成の問題を探す。狙いの手を決めておき、足りない分が減る向きへ図を変える。行き詰まらないよう、たまに増える変化も受け入れる
fn climb(
    r: &mut Rng,
    s: &mut Solver,
    end: Instant,
    known: Option<Pos>,
    mut found: impl FnMut(&Pos, &[Mv]),
) {
    let start = match known {
        // 見つかった問題から始める。狙いの手は、正解の初手が不成のときだけ決まる
        Some(p) => screen(s, &mut p.clone(), MAX, 3, 2_000, 1).map(|ln| (p, ln[0])),
        None => (0..200_000).find_map(|_| pawn_drop_base(r)).and_then(|b| {
            let mut v = back(&b);
            v.retain(|(q, m)| themes(q, m).no_promotion);
            (!v.is_empty()).then(|| v.swap_remove(r.below(v.len())))
                .map(|(q, m)| (q, m[0]))
        }),
    };
    let Some((mut p, m)) = start else { return };
    let Some(mut now) = shortfall(s, &p, m) else {
        return;
    };
    for _ in 0..4_000 {
        if Instant::now() >= end {
            return;
        }
        let mut q = p.clone();
        if !(0..1 + r.below(2)).all(|_| mutate(r, &mut q).is_some()) {
            continue;
        }
        q.rekey();
        let slack = (r.below(25) == 0) as usize;
        let Some(next) = shortfall(s, &q, m).filter(|&n| n <= now + slack) else {
            continue;
        };
        (p, now) = (q, next);
        if now == 0 {
            if let Some(ln) = screen(s, &mut p.clone(), MAX, 3, 2_000, 1) {
                let q = minimize(s, p.clone(), &ln, MAX);
                found(&q, &ln);
            }
        }
    }
}
/// 合駒を取って使う手順に、あとどれだけ足りないか。0 なら、攻方の手がどこでも 1 つで、駒も余らない。
/// 攻方の手が 1 つに決まった後は、長い余詰の数で比べる（1 つ目の値が先）。None は、最長の応手に合駒を打つ手がない図
fn interposition_faults(s: &mut Solver, p: &mut Pos, plan: &[Mv; 3]) -> Option<(usize, usize)> {
    if men(p) > MEN || !legal_static(p) || in_check(p) || !plan_works(s, p, plan) {
        return None;
    }
    s.start(3_000);
    let mut n = 1;
    while !s.att(p, n) {
        n += 2;
        if s.aborted || n > MAX {
            return None;
        }
    }
    s.start(6_000);
    let found = if n < 5 { None } else { attack_faults(s, p, n, 0, false) };
    match found.filter(|_| !s.aborted)? {
        0 => Some((0, loose_ends(s, p, n, 3_000)?)),
        n => Some((n, 0)),
    }
}
/// はじめの 3 手の形
fn shape(p: &Pos, ln: &[Mv]) -> String {
    format!("{}{}", family(p, ln, 0, 3), ln[1].drop)
}
/// 狙いの 3 手（離れた王手・合駒・取る）が指せて、その後が短い手数で詰むか
fn plan_works(s: &mut Solver, p: &Pos, plan: &[Mv; 3]) -> bool {
    let (mut q, mut v) = (p.clone(), vec![]);
    for (i, &m) in plan.iter().enumerate() {
        // 動かす駒がなくなった図は、指し手を並べるまでもない
        if m.drop == 0 && q.b[m.from as usize] <= 0 {
            return false;
        }
        if i == 1 {
            evasions(&mut q, &mut v, false)
        } else {
            checks(&mut q, &mut v)
        }
        if !v.contains(&m) {
            return false;
        }
        q.make(m, if i == 1 { -1 } else { 1 });
    }
    s.start(2_000);
    s.def(&mut q, MAX - 3)
}
/// 攻方の番。target は直前の合駒のマス（なければ 0）、done は合駒をもう取ったか
fn attack_faults(s: &mut Solver, p: &mut Pos, n: i8, target: u8, done: bool) -> Option<usize> {
    let mut v = vec![];
    checks(p, &mut v);
    v.retain(|&m| {
        let u = p.make(m, 1);
        let ok = s.def(p, n - 1);
        p.unmake(m, 1, u);
        ok
    });
    let extra = v.len().checked_sub(1)?;
    let best = v
        .into_iter()
        .filter(|m| target == 0 || m.to == target)
        .take(3)
        .filter_map(|m| {
            let u = p.make(m, 1);
            let r = defence_faults(s, p, n - 1, done || target != 0);
            p.unmake(m, 1, u);
            r
        })
        .min()?;
    Some(best + extra)
}
fn defence_faults(s: &mut Solver, p: &mut Pos, n: i8, done: bool) -> Option<usize> {
    if s.aborted {
        return None;
    }
    if n == 0 {
        return done.then(|| p.h[0].iter().map(|&n| n as usize).sum());
    }
    let mut v = vec![];
    evasions(p, &mut v, false);
    v.retain(|&m| {
        let u = p.make(m, -1);
        let short = n >= 4 && s.att(p, n - 3);
        p.unmake(m, -1, u);
        !short && (m.drop == 0 || !s.futile(p, m, n))
    });
    // 合駒を取った後に、詰ます手が残っていなければならない
    if !done && n >= 4 && v.iter().any(|m| m.drop != 0) {
        v.retain(|m| m.drop != 0)
    }
    v.into_iter()
        .filter_map(|m| {
            let u = p.make(m, -1);
            let r = attack_faults(s, p, n - 1, if done || m.drop == 0 { 0 } else { m.to }, done);
            p.unmake(m, -1, u);
            r
        })
        .min()
}
/// 合駒の問題を探す。足りない分が減る向きへ図を変える。たまに増える変化も受け入れる
fn climb_interposed(
    r: &mut Rng,
    s: &mut Solver,
    end: Instant,
    fresh: impl Fn(&Pos, &[Mv; 3]) -> bool,
    mut found: impl FnMut(&Pos, &[Mv]),
) {
    let start = loop {
        if Instant::now() >= end {
            return;
        }
        let base = random(r);
        let held = base.h[0].iter().any(|&n| n > 0);
        if !held || !legal_static(&base) || in_check(&base) {
            continue;
        }
        if s.prove(&mut base.clone(), true, 300) != Some(true) {
            continue;
        }
        let mut v = back_interposed(&base);
        v.retain(|(q, plan)| fresh(q, plan));
        let start = (0..v.len().min(60)).find_map(|_| {
            let (mut q, plan) = v.swap_remove(r.below(v.len()));
            let faults = interposition_faults(s, &mut q, &plan)?;
            (faults.0 <= 4).then_some((q, plan))
        });
        if let Some(x) = start {
            break x;
        }
    };
    let (mut p, plan) = start;
    let Some(mut now) = interposition_faults(s, &mut p, &plan) else {
        return;
    };
    let mut stuck = 0;
    // 見込みの薄い図では早く見切る
    while stuck < if now.0 > 1 { 600 } else { 2_500 } {
        stuck += 1;
        if Instant::now() >= end {
            return;
        }
        let mut q = p.clone();
        if !(0..1 + r.below(3)).all(|_| mutate(r, &mut q).is_some()) {
            continue;
        }
        q.rekey();
        let slack = (r.below(25) == 0) as usize;
        let Some(next) = interposition_faults(s, &mut q, &plan).filter(|&n| n <= (now.0 + slack, now.1 + slack)) else {
            continue;
        };
        if next < now {
            stuck = 0
        }
        (p, now) = (q, next);
        if now == (0, 0) {
            if let Some(ln) = screen(s, &mut p.clone(), MAX, 5, 4_000, 3) {
                let q = minimize(s, p.clone(), &ln, MAX);
                found(&q, &ln);
                // 同じ系統に偏らないよう、別の図へ移る
                return;
            }
        }
    }
}
fn keep(sh: &Mutex<Shared>, theme: &str, p: &Pos, ln: &[Mv]) -> bool {
    let i = ln.len() / 2;
    let hit = themes(p, ln).has(theme);
    let mut g = sh.lock().unwrap();
    if !g.seen.insert(canonical(p)) {
        return false;
    }
    if !hit {
        if i < 3 && (theme != "no-promotion" || needs_plain_piece(p)) {
            g.plain[i].push(p.clone())
        }
        return false;
    }
    let keys = families(p, ln);
    if keys.iter().any(|k| g.family.get(k).is_some_and(|&n| n >= 6)) {
        return false;
    }
    for k in keys {
        *g.family.entry(k).or_default() += 1
    }
    if theme == "interposition" {
        g.shapes.insert(shape(p, ln));
    }
    g.count[i] += 1;
    g.themed[i].push(p.clone());
    writeln!(g.out, "{};{}", ln.len(), dump(p, ln)).unwrap();
    true
}
fn work(sh: &Mutex<Shared>, theme: &str, seed: u64, end: Instant) {
    let mut r = Rng(seed);
    let interposition = theme == "interposition";
    let mut s = Solver::with(if interposition { Rule::Clear } else { Rule::Plain }, 18, 18);
    s.interpose = interposition;
    while Instant::now() < end {
        // 不成の問題がまだ少ないうちは、出発点を作って、すぐに逆算する
        let few = sh.lock().unwrap().themed.iter().map(Vec::len).sum::<usize>() < 40;
        if theme == "no-promotion" && (few || r.below(4) == 0) {
            let known = {
                let g = sh.lock().unwrap();
                let v = g.themed.concat();
                (!v.is_empty() && r.below(2) == 0).then(|| v[r.below(v.len())].clone())
            };
            climb(&mut r, &mut s, end, known, |q, ln| {
                keep(sh, theme, q, ln);
            });
        }
        if interposition {
            let fresh = |p: &Pos, plan: &[Mv; 3]| !sh.lock().unwrap().shapes.contains(&shape(p, plan));
            climb_interposed(&mut r, &mut s, end, fresh, |q, ln| {
                keep(sh, theme, q, ln);
            });
            continue;
        }
        let choice = r.below(4);
        let (p, inject) = {
            let g = sh.lock().unwrap();
            // 手筋を入れる・手筋の後ろに手を足す・図を変える、を交互に行う
            let from = if choice < 2 { &g.plain } else { &g.themed };
            let full: Vec<&Vec<Pos>> = from[..if choice == 3 { 4 } else { 3 }]
                .iter()
                .filter(|v| !v.is_empty())
                .collect();
            if full.is_empty() {
                continue;
            }
            let v = full[r.below(full.len())];
            (v[r.below(v.len())].clone(), choice < 2)
        };
        let tries: Vec<Pos> = if choice == 3 {
            (0..40)
                .filter_map(|_| {
                    let mut q = p.clone();
                    (0..1 + r.below(3)).all(|_| mutate(&mut r, &mut q).is_some()).then_some(q)
                })
                .collect()
        } else {
            let mut v = back(&p);
            if inject {
                v.retain(|(q, m)| themes(q, m).has(theme))
            }
            while v.len() > 400 {
                let i = r.below(v.len());
                v.swap_remove(i);
            }
            v.into_iter().map(|x| x.0).collect()
        };
        for mut q in tries {
            if Instant::now() >= end {
                return;
            }
            q.rekey();
            if men(&q) > MEN {
                continue;
            }
            let Some(ln) = screen(&mut s, &mut q, MAX, 3, 2_000, 1) else {
                continue;
            };
            let q = minimize(&mut s, q, &ln, MAX);
            keep(sh, theme, &q, &ln);
        }
    }
}
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let theme = a[1].as_str();
    Themes::default().has(theme);
    let (secs, n, seed) = (
        a[2].parse().expect("秒"),
        a[3].parse::<u64>().expect("スレッド数"),
        a[4].parse::<u64>().expect("乱数の種"),
    );
    let sh = Mutex::new(Shared {
        plain: Default::default(),
        themed: Default::default(),
        seen: HashSet::new(),
        family: HashMap::new(),
        shapes: HashSet::new(),
        count: [0; 4],
        out: fs::File::create(&a[5]).expect("出力"),
    });
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let p = load(&l);
        // 手順のない行（data/hand-picked.txt）は、検査して求める
        let ln = match l.split(';').nth(3).filter(|x| !x.is_empty()) {
            Some(x) => parse_line(&p, x),
            None => strict(&p).expect("条件を満たす問題"),
        };
        let mut g = sh.lock().unwrap();
        g.seen.insert(canonical(&p));
        let i = ln.len() / 2;
        if themes(&p, &ln).has(theme) {
            if theme == "interposition" {
                g.shapes.insert(shape(&p, &ln));
            }
            if i < 4 {
                g.themed[i].push(p)
            }
        } else if i < 3 && (theme != "no-promotion" || needs_plain_piece(&p)) {
            g.plain[i].push(p)
        }
    }
    let end = Instant::now() + Duration::from_secs(secs);
    thread::scope(|t| {
        for i in 0..n {
            let sh = &sh;
            t.spawn(move || work(sh, theme, seed * 1000 + i, end));
        }
    });
    let g = sh.lock().unwrap();
    println!("手筋のない出発点 {:?}", g.plain.each_ref().map(Vec::len));
    println!("{theme}: 1,3,5,7 手詰の新しい候補 {:?}", g.count);
}
