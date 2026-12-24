//! 候補の点数と、似た問題の判定（select と theme-select で使う）
use crate::*;
use std::collections::HashSet;

fn side(i: usize) -> i8 {
    if i % 2 == 0 {
        1
    } else {
        -1
    }
}
/// 難しさの点数（docs/tsume-difficulty.md の 5 項目）と、質の点数
pub fn rate(p: &Pos, ln: &[Mv]) -> (usize, i32, bool) {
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
pub fn level(n: usize, pt: usize) -> usize {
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
/// 同じ手順のまま外せる駒をすべて外す
pub fn tidy(mut p: Pos, ln: &[Mv]) -> Pos {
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
/// 玉から見た駒の配置（段・筋・駒）と、持ち駒の番号
pub type Figures = [HashSet<(i8, i8, i8, i8)>; 2];
/// 玉から見た駒の配置と攻方の持ち駒。左右の反転を含む 2 通り
pub fn figures(p: &Pos) -> Figures {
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
pub fn near(a: &Figures, b: &Figures) -> bool {
    b.iter().any(|b| a[0].symmetric_difference(b).count() <= 2)
}
/// 初めの局面と、手順の途中で攻方の番になる局面の鍵
pub fn stages(p: &Pos, ln: &[Mv]) -> Vec<String> {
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
