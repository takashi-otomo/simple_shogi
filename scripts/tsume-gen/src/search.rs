//! 図を少しずつ変えて候補を探すための操作（gen と theme-gen で使う）
use crate::*;

pub fn near(r: &mut Rng, k: usize, w: usize) -> Option<usize> {
    let (y, x) = (row(k) + r.below(2 * w + 1), col(k) + r.below(2 * w + 1));
    (y >= w && x >= w && y - w < 9 && x - w < 9).then(|| sq(y - w, x - w))
}
fn pick(r: &mut Rng, p: &Pos, side: i8) -> Option<usize> {
    let v: Vec<usize> = (0..143)
        .filter(|&s| p.b[s] != W && p.b[s] * side > 0 && p.b[s] != -K)
        .collect();
    (!v.is_empty()).then(|| v[r.below(v.len())])
}
pub fn kind(r: &mut Rng, p: &Pos) -> Option<i8> {
    let t = 1 + r.below(7) as i8;
    (p.h[1][t as usize] > 0).then_some(t)
}
fn king_to(p: &mut Pos, k: usize) {
    p.b[p.ks] = 0;
    p.b[k] = -K;
    p.ks = k
}
pub fn mutate(r: &mut Rng, p: &mut Pos) -> Option<()> {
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
pub fn minimize(s: &mut Solver, mut p: Pos, ln: &[Mv], max: i8) -> Pos {
    'again: loop {
        for mut q in reductions(&p) {
            if screen(s, &mut q, max, ln.len(), 100_000, 10).as_deref() == Some(ln) {
                p = q;
                continue 'again;
            }
        }
        return p;
    }
}
pub fn random(r: &mut Rng) -> Pos {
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
