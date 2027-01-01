//! 詰将棋の探索。攻方 = 先手 (+1)、玉方 = 後手 (-1)。攻方の玉はない。
//! はじめの設定では、無駄合の特別扱いはしない（アプリの判定と同じ）。無駄合を除く決まりは futile.rs。
pub mod choose;
pub mod futile;
pub mod metrics;
pub mod search;
pub use futile::Rule;

pub const P: i8 = 1;
pub const L: i8 = 2;
pub const N: i8 = 3;
pub const S: i8 = 4;
pub const G: i8 = 5;
pub const B: i8 = 6;
pub const R: i8 = 7;
pub const K: i8 = 8;
pub const W: i8 = 99;
pub const FULL: [i8; 8] = [0, 18, 4, 4, 4, 4, 2, 2];
const NAMES: [&str; 16] = [
    "", "pawn", "lance", "knight", "silver", "gold", "bishop", "rook", "king", "pawn+", "lance+",
    "knight+", "silver+", "", "bishop+", "rook+",
];
const DIRS: [isize; 8] = [-12, -11, -10, -1, 1, 10, 11, 12];

pub fn sq(r: usize, c: usize) -> usize {
    (r + 2) * 11 + c + 1
}
pub fn row(s: usize) -> usize {
    s / 11 - 2
}
pub fn col(s: usize) -> usize {
    s % 11 - 1
}
pub fn base(t: i8) -> usize {
    (if t > 8 { t - 8 } else { t }) as usize
}
/// 盤の配列は 256 マス。& 255 で範囲内と分かるので、範囲の確認が省かれる（盤の外はすべて W）
#[inline(always)]
fn at(s: usize, d: isize) -> usize {
    (s as isize + d) as usize & 255
}

pub struct Rng(pub u64);
impl Rng {
    fn draw(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e3779b97f4a7c15);
        mix(self.0)
    }
    pub fn below(&mut self, n: usize) -> usize {
        ((self.draw() >> 32) as usize * n) >> 32
    }
}
const fn mix(x: u64) -> u64 {
    let z = (x ^ (x >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    let z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
    z ^ (z >> 31)
}
const fn table<const A: usize, const C: usize>(seed: u64) -> [[u64; C]; A] {
    let mut t = [[0; C]; A];
    let mut i = 0;
    while i < A {
        let mut j = 0;
        while j < C {
            t[i][j] =
                mix(seed.wrapping_add(((i * C + j + 1) as u64).wrapping_mul(0x9e3779b97f4a7c15)));
            j += 1;
        }
        i += 1;
    }
    t
}
static ZB: [[u64; 32]; 256] = table(12345);
static ZH: [[u64; 20]; 8] = table(987654321);
static ZU: [[u64; 20]; 8] = table(135792468);

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Mv {
    pub from: u8,
    pub to: u8,
    pub drop: i8,
    pub pro: bool,
}

#[derive(Clone)]
pub struct Pos {
    pub b: [i8; 256],
    pub h: [[i8; 8]; 2],
    pub ks: usize,
    pub key: u64,
    /// 攻方が取ったが、使わないと決めた駒。無駄合の判定の途中だけで使う
    pub unused: [i8; 8],
}

impl Pos {
    pub fn empty() -> Pos {
        let mut b = [W; 256];
        for r in 0..9 {
            for c in 0..9 {
                b[sq(r, c)] = 0
            }
        }
        Pos {
            b,
            h: [[0; 8], FULL],
            ks: 0,
            key: 0,
            unused: [0; 8],
        }
    }
    pub fn rekey(&mut self) {
        self.key = 0;
        for (z, &v) in ZB.iter().zip(&self.b) {
            if v != 0 && v != W {
                self.key ^= z[(v + 16) as usize]
            }
        }
        for (z, &n) in ZH.iter().zip(&self.h[0]).skip(1) {
            self.key ^= z[n as usize]
        }
    }
    fn put(&mut self, s: usize, p: i8) {
        if self.b[s] != 0 {
            self.key ^= ZB[s][(self.b[s] + 16) as usize]
        }
        self.b[s] = p;
        if p != 0 {
            self.key ^= ZB[s][(p + 16) as usize]
        }
    }
    fn hand(&mut self, side: i8, t: usize, d: i8) {
        if side > 0 {
            self.key ^= ZH[t][self.h[0][t] as usize];
            self.h[0][t] += d;
            self.key ^= ZH[t][self.h[0][t] as usize];
        } else {
            self.h[1][t] += d
        }
    }
    /// 攻方の持ち駒 t を d 枚、使わない駒へ移す（負なら戻す）
    pub(crate) fn keep(&mut self, t: usize, d: i8) {
        self.hand(1, t, -d);
        // 使わない駒がない局面の鍵は、もとのまま
        for n in [self.unused[t], self.unused[t] + d] {
            if n > 0 {
                self.key ^= ZU[t][n as usize]
            }
        }
        self.unused[t] += d;
    }
    /// 指す。戻り値は取り消しに使う (取った駒, 動かした駒)
    pub fn make(&mut self, m: Mv, side: i8) -> (i8, i8) {
        let to = m.to as usize;
        if m.drop != 0 {
            self.put(to, side * m.drop);
            self.hand(side, m.drop as usize, -1);
            return (0, 0);
        }
        let from = m.from as usize;
        let (pc, cap) = (self.b[from], self.b[to]);
        let t = pc.abs() + if m.pro { 8 } else { 0 };
        self.put(from, 0);
        self.put(to, side * t);
        if cap != 0 {
            self.hand(side, base(cap.abs()), 1)
        }
        if t == K {
            self.ks = to
        }
        (cap, pc)
    }
    pub fn unmake(&mut self, m: Mv, side: i8, (cap, pc): (i8, i8)) {
        let to = m.to as usize;
        if m.drop != 0 {
            self.put(to, 0);
            self.hand(side, m.drop as usize, 1);
            return;
        }
        self.put(to, cap);
        self.put(m.from as usize, pc);
        if cap != 0 {
            self.hand(side, base(cap.abs()), -1)
        }
        if pc.abs() == K {
            self.ks = m.from as usize
        }
    }
}

#[inline]
pub fn step(t: i8, d: isize) -> bool {
    match t {
        P | L => d == -11,
        S => matches!(d, -12 | -11 | -10 | 10 | 12),
        G | 9..=12 => matches!(d, -12 | -11 | -10 | -1 | 1 | 11),
        B => matches!(d, -12 | -10 | 10 | 12),
        R => matches!(d, -11 | -1 | 1 | 11),
        K | 14 | 15 => true,
        _ => false,
    }
}
#[inline]
pub fn slide(t: i8, d: isize) -> bool {
    match t {
        L => d == -11,
        B | 14 => matches!(d, -12 | -10 | 10 | 12),
        R | 15 => matches!(d, -11 | -1 | 1 | 11),
        _ => false,
    }
}
/// side の駒のうち s に利いているものを順に渡す。f が true を返したら止める
#[inline]
pub(crate) fn attackers(p: &Pos, target: usize, side: i8, mut f: impl FnMut(usize) -> bool) {
    for d in DIRS {
        let mut s = at(target, -d);
        let mut far = false;
        while p.b[s] == 0 {
            s = at(s, -d);
            far = true
        }
        let v = p.b[s];
        if v == W || v * side <= 0 {
            continue;
        }
        let dd = d * side as isize;
        if (if far {
            slide(v.abs(), dd)
        } else {
            step(v.abs(), dd)
        }) && f(s)
        {
            return;
        }
    }
    for e in [-1, 1] {
        let s = at(target, 22 * side as isize + e);
        if s < 143 && p.b[s] == side * N && f(s) {
            return;
        }
    }
}
#[inline]
fn attacked(p: &Pos, s: usize, side: i8) -> bool {
    let mut hit = false;
    attackers(p, s, side, |_| {
        hit = true;
        true
    });
    hit
}
pub fn in_check(p: &Pos) -> bool {
    attacked(p, p.ks, 1)
}
pub fn dead(t: i8, to: usize, side: i8) -> bool {
    let r = if side > 0 { row(to) } else { 8 - row(to) };
    match t {
        P | L => r == 0,
        N => r <= 1,
        _ => false,
    }
}
pub fn zone(s: usize, side: i8) -> bool {
    if side > 0 {
        row(s) <= 2
    } else {
        row(s) >= 6
    }
}
fn can_promote(t: i8) -> bool {
    t < 8 && t != G
}
fn add(v: &mut Vec<Mv>, from: usize, to: usize, pc: i8, side: i8) {
    let t = pc.abs();
    let m = |pro| Mv {
        from: from as u8,
        to: to as u8,
        drop: 0,
        pro,
    };
    if can_promote(t) && (zone(from, side) || zone(to, side)) {
        v.push(m(true));
        if !dead(t, to, side) {
            v.push(m(false))
        }
    } else {
        v.push(m(false))
    }
}
fn has_pawn(p: &Pos, s: usize, side: i8) -> bool {
    (0..9).any(|r| p.b[sq(r, col(s))] == side * P)
}

/// 王手を受けている玉方の応手。any なら 1 つ見つけた時点で終える
pub fn evasions(p: &mut Pos, v: &mut Vec<Mv>, any: bool) {
    v.clear();
    let k = p.ks;
    let mut ch = [0; 16];
    let mut n = 0;
    attackers(p, k, 1, |s| {
        ch[n] = s;
        n += 1;
        false
    });
    p.b[k] = 0;
    for d in DIRS {
        let to = at(k, d);
        if p.b[to] == W || p.b[to] < 0 {
            continue;
        }
        if !attacked(p, to, 1) {
            v.push(Mv {
                from: k as u8,
                to: to as u8,
                drop: 0,
                pro: false,
            })
        }
    }
    p.b[k] = -K;
    if (any && !v.is_empty()) || n != 1 {
        return;
    }
    let cover = |p: &mut Pos, v: &mut Vec<Mv>, target: usize| {
        let mut from = [0; 16];
        let mut m = 0;
        attackers(p, target, -1, |s| {
            from[m] = s;
            m += 1;
            false
        });
        for &s in &from[..m] {
            if s == k {
                continue;
            }
            let (pc, cap) = (p.b[s], p.b[target]);
            p.b[s] = 0;
            p.b[target] = pc;
            let pinned = attacked(p, k, 1);
            p.b[s] = pc;
            p.b[target] = cap;
            if !pinned {
                add(v, s, target, pc, -1)
            }
        }
    };
    let c = ch[0];
    cover(p, v, c);
    if (any && !v.is_empty()) || p.b[c].abs() == N {
        return;
    }
    let dr = row(c) as isize - row(k) as isize;
    let dc = col(c) as isize - col(k) as isize;
    let d = dr.signum() * 11 + dc.signum();
    let mut s = at(k, d);
    while s != c {
        cover(p, v, s);
        if any && !v.is_empty() {
            return;
        }
        s = at(s, d);
    }
    let mut s = at(k, d);
    while s != c {
        for q in 1..8i8 {
            if p.h[1][q as usize] > 0 && !dead(q, s, -1) && !(q == P && has_pawn(p, s, -1)) {
                v.push(Mv {
                    from: 0,
                    to: s as u8,
                    drop: q,
                    pro: false,
                });
                if any {
                    return;
                }
            }
        }
        s = at(s, d);
    }
}
thread_local! {
    // 作業用の配列を使い回し、確保の回数を減らす
    static BUF: std::cell::Cell<Vec<Mv>> = const { std::cell::Cell::new(Vec::new()) };
    static MOVES: std::cell::Cell<Vec<Mv>> = const { std::cell::Cell::new(Vec::new()) };
}
/// 王手を受けている玉方に応手がない
pub fn mated(p: &mut Pos) -> bool {
    BUF.with(|b| {
        let mut v = b.take();
        evasions(p, &mut v, true);
        let none = v.is_empty();
        b.set(v);
        none
    })
}
/// 攻方の王手。打ち歩詰は除く
pub fn checks(p: &mut Pos, v: &mut Vec<Mv>) {
    v.clear();
    let mut t = MOVES.take();
    t.clear();
    for r in 0..9 {
        for c in 0..9 {
            let s = sq(r, c);
            let pc = p.b[s];
            if pc <= 0 {
                continue;
            }
            if pc == N {
                for e in [-1, 1] {
                    let to = at(s, -22 + e);
                    if p.b[to] <= 0 {
                        add(&mut t, s, to, pc, 1)
                    }
                }
                continue;
            }
            for d in DIRS {
                if !step(pc, d) {
                    continue;
                }
                let mut to = at(s, d);
                while p.b[to] <= 0 {
                    add(&mut t, s, to, pc, 1);
                    if p.b[to] != 0 || !slide(pc, d) {
                        break;
                    }
                    to = at(to, d);
                }
            }
        }
    }
    for &m in &t {
        if p.b[m.to as usize] == -K {
            continue;
        }
        let u = p.make(m, 1);
        if in_check(p) {
            v.push(m)
        }
        p.unmake(m, 1, u);
    }
    MOVES.set(t);
    let k = p.ks;
    for q in 1..8i8 {
        if p.h[0][q as usize] == 0 {
            continue;
        }
        let mut drop = |p: &mut Pos, s: usize| {
            if p.b[s] != 0 || dead(q, s, 1) || (q == P && has_pawn(p, s, 1)) {
                return;
            }
            let m = Mv {
                from: 0,
                to: s as u8,
                drop: q,
                pro: false,
            };
            if q == P {
                let u = p.make(m, 1);
                let illegal = mated(p);
                p.unmake(m, 1, u);
                if illegal {
                    return;
                }
            }
            v.push(m);
        };
        if q == N {
            for e in [-1, 1] {
                let s = at(k, 22 + e);
                if s < 143 {
                    drop(p, s)
                }
            }
            continue;
        }
        for d in DIRS {
            if !step(q, d) {
                continue;
            }
            let mut s = at(k, -d);
            drop(p, s);
            if slide(q, d) {
                while p.b[s] == 0 {
                    s = at(s, -d);
                    drop(p, s)
                }
            }
        }
    }
}

#[derive(Clone, Copy)]
struct Te {
    key: u64,
    yes: i8,
    no: i8,
    best: Mv,
}
#[derive(Clone, Copy)]
struct De {
    key: u64,
    pn: u32,
    dn: u32,
}
const INF: u32 = 1 << 29;
const AND_KEY: u64 = 0x9e3779b97f4a7c15;

pub struct Solver {
    tt: Vec<Te>,
    dt: Vec<De>,
    path: Vec<u64>,
    pub nodes: u64,
    limit: u64,
    pub aborted: bool,
    pub rule: Rule,
    /// 正解の手順に、玉方が駒を打つ合駒を入れるか
    pub interpose: bool,
}
impl Solver {
    pub fn new(bits: u32, dbits: u32) -> Solver {
        Solver {
            tt: vec![
                Te {
                    key: 0,
                    yes: 127,
                    no: -1,
                    best: Mv::default()
                };
                1 << bits
            ],
            dt: vec![
                De {
                    key: 0,
                    pn: 1,
                    dn: 1
                };
                1 << dbits
            ],
            path: Vec::new(),
            nodes: 0,
            limit: 0,
            aborted: false,
            rule: Rule::Plain,
            interpose: false,
        }
    }
    pub fn start(&mut self, limit: u64) {
        self.nodes = 0;
        self.limit = limit;
        self.aborted = false;
        self.path.clear()
    }
    /// 攻方の番で、n 手以内（n は奇数）に詰むか
    pub fn att(&mut self, p: &mut Pos, n: i8) -> bool {
        if self.aborted {
            return false;
        }
        let i = p.key as usize & (self.tt.len() - 1);
        let e = self.tt[i];
        let mut best = Mv::default();
        if e.key == p.key {
            if e.yes <= n {
                return true;
            }
            if e.no >= n {
                return false;
            }
            best = e.best;
        }
        self.nodes += 1;
        if self.nodes > self.limit {
            self.aborted = true;
            return false;
        }
        let mut v = Vec::new();
        checks(p, &mut v);
        if let Some(j) = v.iter().position(|&m| m == best) {
            v.swap(0, j)
        }
        let mut win = None;
        for m in v {
            let u = p.make(m, 1);
            let ok = self.def(p, n - 1);
            p.unmake(m, 1, u);
            if self.aborted {
                return false;
            }
            if ok {
                win = Some(m);
                break;
            }
        }
        let e = &mut self.tt[i];
        if e.key != p.key {
            *e = Te {
                key: p.key,
                yes: 127,
                no: -1,
                best: Mv::default(),
            }
        }
        match win {
            Some(m) => {
                e.yes = e.yes.min(n);
                e.best = m;
                true
            }
            None => {
                e.no = e.no.max(n);
                false
            }
        }
    }
    /// 王手を受けた玉方の番で、残り n 手以内に必ず詰むか
    pub fn def(&mut self, p: &mut Pos, n: i8) -> bool {
        if self.rule != Rule::Plain {
            return self.def_without_futile(p, n);
        }
        if n == 0 {
            return mated(p);
        }
        let mut v = Vec::new();
        evasions(p, &mut v, false);
        if v.len() > 1 {
            // 浅い読みで詰まない応手を先に見る
            let mut k = 1;
            while k < n - 1 {
                for i in 0..v.len() {
                    let u = p.make(v[i], -1);
                    let r = self.att(p, k);
                    p.unmake(v[i], -1, u);
                    if self.aborted {
                        return false;
                    }
                    if !r {
                        v[..=i].rotate_right(1);
                        break;
                    }
                }
                k += 2;
            }
        }
        for m in v {
            let u = p.make(m, -1);
            let r = self.att(p, n - 1);
            p.unmake(m, -1, u);
            if !r {
                return false;
            }
        }
        true
    }
    fn dfpn(&mut self, p: &mut Pos, or: bool, tp: u32, td: u32) -> (u32, u32) {
        let key = p.key ^ if or { 0 } else { AND_KEY };
        let mask = self.dt.len() - 1;
        self.nodes += 1;
        if self.nodes > self.limit {
            self.aborted = true;
            return (1, 1);
        }
        let mut v = Vec::new();
        if or {
            checks(p, &mut v)
        } else {
            evasions(p, &mut v, false)
        }
        if v.is_empty() {
            let (pn, dn) = if or { (INF, 0) } else { (0, INF) };
            self.dt[key as usize & mask] = De { key, pn, dn };
            return (pn, dn);
        }
        self.path.push(key);
        let side = if or { 1 } else { -1 };
        let kids: Vec<(Mv, u64, bool)> = v
            .into_iter()
            .map(|m| {
                let u = p.make(m, side);
                let k = p.key ^ if or { AND_KEY } else { 0 };
                p.unmake(m, side, u);
                (m, k, self.path.len() > 200 || self.path.contains(&k))
            })
            .collect();
        let (mut pn, mut dn);
        loop {
            let (mut mn, mut mn2, mut o, mut sum, mut bi) = (INF + 1, INF + 1, 0, 0u32, 0);
            for (i, &(_, k, rep)) in kids.iter().enumerate() {
                let e = self.dt[k as usize & mask];
                let (a, b) = if rep {
                    (INF, 0)
                } else if e.key == k {
                    (e.pn, e.dn)
                } else {
                    (1, 1)
                };
                let (x, y) = if or { (a, b) } else { (b, a) };
                if y >= INF {
                    sum = INF
                } else if sum < INF {
                    sum = (sum + y).min(INF - 1)
                }
                if x < mn {
                    mn2 = mn;
                    mn = x;
                    bi = i;
                    o = y
                } else if x < mn2 {
                    mn2 = x
                }
            }
            if mn == 0 {
                sum = INF
            } else if mn >= INF {
                mn = INF;
                sum = 0
            }
            (pn, dn) = if or { (mn, sum) } else { (sum, mn) };
            if pn >= tp || dn >= td || pn == 0 || dn == 0 || self.aborted {
                break;
            }
            let (own, other) = if or { (tp, td) } else { (td, tp) };
            let tx = own.min(if mn2 >= INF { INF } else { mn2 + 1 });
            let ty = if other >= INF { INF } else { other - sum + o };
            let m = kids[bi].0;
            let u = p.make(m, side);
            if or {
                self.dfpn(p, false, tx, ty)
            } else {
                self.dfpn(p, true, ty, tx)
            };
            p.unmake(m, side, u);
        }
        self.path.pop();
        if !self.aborted {
            self.dt[key as usize & mask] = De { key, pn, dn }
        }
        (pn, dn)
    }
    /// 手数の制限なしで調べる。Some(true) 詰む / Some(false) 詰まない / None 打ち切り
    pub fn prove(&mut self, p: &mut Pos, or: bool, limit: u64) -> Option<bool> {
        self.start(limit);
        let (pn, dn) = self.dfpn(p, or, INF, INF);
        if self.aborted {
            None
        } else if pn == 0 {
            Some(true)
        } else if dn == 0 {
            Some(false)
        } else {
            None
        }
    }
}

pub fn legal_static(p: &Pos) -> bool {
    for c in 0..9 {
        let (mut a, mut b) = (0, 0);
        for r in 0..9 {
            let s = sq(r, c);
            let v = p.b[s];
            if v == 0 {
                continue;
            }
            a += (v == P) as u8;
            b += (v == -P) as u8;
            if dead(v.abs(), s, v.signum()) {
                return false;
            }
        }
        if a > 1 || b > 1 {
            return false;
        }
    }
    p.h.iter().flatten().all(|&n| n >= 0) && p.ks > 0 && p.b[p.ks] == -K
}
/// 攻方の手がどの局面でもただ 1 つで、玉方が最長に応じ、駒が余らない手順
fn line(s: &mut Solver, p: &mut Pos, n: i8, out: &mut Vec<Mv>) -> bool {
    let mut v = Vec::new();
    checks(p, &mut v);
    let mut only = None;
    for m in v {
        let u = p.make(m, 1);
        let ok = s.def(p, n - 1);
        p.unmake(m, 1, u);
        if s.aborted || (ok && only.is_some()) {
            return false;
        }
        if ok {
            only = Some(m)
        }
    }
    let Some(w) = only else { return false };
    out.push(w);
    let u = p.make(w, 1);
    let mut good = false;
    if n == 1 {
        good = p.h[0].iter().all(|&c| c == 0)
    } else {
        let mut e = Vec::new();
        evasions(p, &mut e, false);
        let mut longest = Vec::new();
        for m in e {
            let q = p.make(m, -1);
            let short = n >= 5 && s.att(p, n - 4);
            p.unmake(m, -1, q);
            if !short && (m.drop == 0 || s.interpose && !s.futile(p, m, n - 1)) {
                longest.push(m)
            }
        }
        longest.sort_by_key(|m| (m.drop == 0, m.to != w.to));
        for m in longest {
            if s.aborted {
                break;
            }
            let len = out.len();
            out.push(m);
            let q = p.make(m, -1);
            good = line(s, p, n - 2, out);
            p.unmake(m, -1, q);
            if good {
                break;
            }
            out.truncate(len);
        }
    }
    p.unmake(w, 1, u);
    if !good {
        out.pop();
    }
    good && !s.aborted
}
/// 手順のどの局面でも、正解でない王手は何手かけても詰まない
fn no_other(s: &mut Solver, mut p: Pos, ln: &[Mv], limit: u64) -> bool {
    for (i, &w) in ln.iter().enumerate() {
        if i % 2 == 0 {
            let mut v = Vec::new();
            checks(&mut p, &mut v);
            for m in v {
                if m == w {
                    continue;
                }
                let u = p.make(m, 1);
                let r = s.prove(&mut p, false, limit);
                p.unmake(m, 1, u);
                if r != Some(false) {
                    return false;
                }
            }
        }
        p.make(w, if i % 2 == 0 { 1 } else { -1 });
    }
    true
}
/// すべての条件を満たせば手順を返す
pub fn validate(s: &mut Solver, p: &mut Pos, max: i8, limit: u64, dlimit: u64) -> Option<Vec<Mv>> {
    if !legal_static(p) || in_check(p) {
        return None;
    }
    s.start(limit);
    let mut n = 1;
    while !s.att(p, n) {
        n += 2;
        if s.aborted || n > max {
            return None;
        }
    }
    s.start(limit * 4);
    let mut out = Vec::new();
    (line(s, p, n, &mut out) && no_other(s, p.clone(), &out, dlimit)).then_some(out)
}

fn square_name(s: usize) -> String {
    format!("{}{}", 9 - col(s), row(s) + 1)
}
pub fn move_name(p: &Pos, m: Mv, side: i8) -> String {
    let to = m.to as usize;
    if m.drop != 0 {
        return format!("{}*{}", NAMES[m.drop as usize], square_name(to));
    }
    let from = m.from as usize;
    let t = p.b[from].abs();
    let mark = if !can_promote(t) || !(zone(from, side) || zone(to, side)) || dead(t, to, side) {
        ""
    } else if m.pro {
        "+"
    } else {
        "="
    };
    format!("{}{}{}", square_name(from), square_name(to), mark)
}
const LETTERS: [&str; 9] = ["", "P", "L", "N", "S", "G", "B", "R", "K"];
fn usi_square(s: usize) -> String {
    format!("{}{}", 9 - col(s), (b'a' + row(s) as u8) as char)
}
/// 将棋ソフトの共通の書き方（USI）での指し手
pub fn usi_move(p: &Pos, m: Mv) -> String {
    let to = usi_square(m.to as usize);
    if m.drop != 0 {
        return format!("{}*{to}", LETTERS[m.drop as usize]);
    }
    debug_assert!(p.b[m.from as usize] != 0);
    format!("{}{to}{}", usi_square(m.from as usize), if m.pro { "+" } else { "" })
}
/// 将棋ソフトの共通の書き方（SFEN）での局面
pub fn sfen(p: &Pos, side: i8) -> String {
    let case = |t: usize, owner: i8| match owner {
        1 => LETTERS[t].to_string(),
        _ => LETTERS[t].to_lowercase(),
    };
    let rows: Vec<String> = (0..9)
        .map(|r| {
            let (mut text, mut blank) = (String::new(), 0);
            for c in 0..9 {
                let v = p.b[sq(r, c)];
                if v == 0 {
                    blank += 1;
                    continue;
                }
                if blank > 0 {
                    text += &blank.to_string();
                    blank = 0;
                }
                let promoted = v.abs() > 8;
                text += if promoted { "+" } else { "" };
                text += &case(base(v.abs()), v.signum());
            }
            if blank > 0 {
                text += &blank.to_string()
            }
            text
        })
        .collect();
    let mut held = String::new();
    for (hand, owner) in p.h.iter().zip([1, -1]) {
        for t in (1..8).rev().filter(|&t| hand[t] > 0) {
            if hand[t] > 1 {
                held += &hand[t].to_string()
            }
            held += &case(t, owner);
        }
    }
    let turn = if side > 0 { "b" } else { "w" };
    format!("{} {turn} {} 1", rows.join("/"), if held.is_empty() { "-" } else { &held })
}
/// "攻方;玉方;持ち駒;手順"
pub fn dump(p: &Pos, ln: &[Mv]) -> String {
    let (mut a, mut d, mut h, mut l) = (vec![], vec![], vec![], vec![]);
    for c in (0..9).rev() {
        for r in 0..9 {
            let s = sq(r, c);
            let v = p.b[s];
            if v == 0 {
                continue;
            }
            let x = format!("{} {}", NAMES[v.unsigned_abs() as usize], square_name(s));
            if v == -K {
                d.insert(0, x)
            } else if v > 0 {
                a.push(x)
            } else {
                d.push(x)
            }
        }
    }
    for i in (1..8).rev() {
        for _ in 0..p.h[0][i] {
            h.push(NAMES[i])
        }
    }
    let mut q = p.clone();
    for (i, &m) in ln.iter().enumerate() {
        let side = if i % 2 == 0 { 1 } else { -1 };
        l.push(move_name(&q, m, side));
        q.make(m, side);
    }
    format!(
        "{};{};{};{}",
        a.join(","),
        d.join(","),
        h.join(","),
        l.join(" ")
    )
}
pub fn load(text: &str) -> Pos {
    let f: Vec<&str> = text.split(';').collect();
    let kind = |n: &str| {
        NAMES
            .iter()
            .position(|&x| x == n && !x.is_empty())
            .expect("駒の名前") as i8
    };
    let mut p = Pos::empty();
    for (k, side) in [(0, 1), (1, -1)] {
        for x in f[k].split(',').filter(|x| !x.is_empty()) {
            let (n, s) = x.split_once(' ').expect("駒とマス");
            let s = s.as_bytes();
            let (t, s) = (kind(n), sq((s[1] - b'1') as usize, (b'9' - s[0]) as usize));
            p.b[s] = side * t;
            if t == K {
                p.ks = s
            } else {
                p.h[1][base(t)] -= 1
            }
        }
    }
    for x in f[2].split(',').filter(|x| !x.is_empty()) {
        let t = kind(x) as usize;
        p.h[1][t] -= 1;
        p.h[0][t] += 1;
    }
    p.rekey();
    p
}

/// 同じ問題かどうかの鍵。左右の反転と平行移動の違いは同じとみなす
pub fn canonical(p: &Pos) -> String {
    let mut men = vec![];
    for r in 0..9 {
        for c in 0..9 {
            let v = p.b[sq(r, c)];
            if v != 0 {
                men.push((r as i8, c as i8, v))
            }
        }
    }
    let top = men.iter().map(|m| m.0).min().unwrap_or(0);
    let key = |flip: bool| {
        let mut x: Vec<_> = men
            .iter()
            .map(|&(r, c, v)| (r - top, if flip { 8 - c } else { c }, v))
            .collect();
        let left = x.iter().map(|m| m.1).min().unwrap_or(0);
        x.iter_mut().for_each(|m| m.1 -= left);
        x.sort();
        x
    };
    format!("{:?}{:?}", key(false).min(key(true)), p.h[0])
}
/// 玉以外の駒を 1 枚外した局面
pub fn reductions(p: &Pos) -> Vec<Pos> {
    let mut out = vec![];
    for r in 0..9 {
        for c in 0..9 {
            let v = p.b[sq(r, c)];
            if v == 0 || v == -K {
                continue;
            }
            let mut q = p.clone();
            q.b[sq(r, c)] = 0;
            q.h[1][base(v.abs())] += 1;
            q.rekey();
            out.push(q);
        }
    }
    for t in 1..8 {
        if p.h[0][t] == 0 {
            continue;
        }
        let mut q = p.clone();
        q.h[0][t] -= 1;
        q.h[1][t] += 1;
        q.rekey();
        out.push(q);
    }
    out
}
pub fn men(p: &Pos) -> usize {
    p.b.iter().filter(|&&v| v != 0 && v != W).count()
        + p.h[0].iter().map(|&n| n as usize).sum::<usize>()
}

/// 候補探し用の速い検査。上限に届いたものは捨てる（最後に validate で確かめ直す）
pub fn screen(
    s: &mut Solver,
    p: &mut Pos,
    max: i8,
    min: usize,
    first: u64,
    mult: u64,
) -> Option<Vec<Mv>> {
    if !legal_static(p) || in_check(p) {
        return None;
    }
    if s.prove(p, true, first) != Some(true) {
        return None;
    }
    s.start(20_000 * mult);
    let mut n = 1;
    while !s.att(p, n) {
        n += 2;
        if s.aborted || n > max {
            return None;
        }
    }
    if (n as usize) < min {
        return None;
    }
    s.start(40_000 * mult);
    let mut ln = vec![];
    if !line(s, p, n, &mut ln) || !no_other(s, p.clone(), &ln, 6_000 * mult) {
        return None;
    }
    Some(ln)
}

/// n 手の手順が 1 つに決まる図で、詰まないと言い切れない「正解以外の王手」の数（候補探し用）
pub fn loose_ends(s: &mut Solver, p: &mut Pos, n: i8, limit: u64) -> Option<usize> {
    s.start(40_000);
    let mut ln = vec![];
    if !line(s, p, n, &mut ln) {
        return None;
    }
    let (mut q, mut v, mut count) = (p.clone(), vec![], 0);
    for (i, &w) in ln.iter().enumerate() {
        if i % 2 == 0 {
            checks(&mut q, &mut v);
            for &m in v.iter().filter(|&&m| m != w) {
                let u = q.make(m, 1);
                count += (s.prove(&mut q, false, limit) != Some(false)) as usize;
                q.unmake(m, 1, u);
            }
        }
        q.make(w, if i % 2 == 0 { 1 } else { -1 });
    }
    Some(count)
}
/// 手順の形の鍵。玉の初めの位置から見た動きで表し、左右の反転は同じとみなす。from 手目より後だけを見る
pub fn signature(p: &Pos, ln: &[Mv], from: usize) -> String {
    let mut q = p.clone();
    for (i, &m) in ln[..from].iter().enumerate() {
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    let (kr, kc) = (row(q.ks) as i8, col(q.ks) as i8);
    let mut v = vec![];
    for (i, &m) in ln.iter().enumerate().skip(from) {
        let to = m.to as usize;
        let t = if m.drop != 0 {
            m.drop
        } else {
            q.b[m.from as usize].abs() + if m.pro { 20 } else { 0 }
        };
        v.push((t, m.drop != 0, row(to) as i8 - kr, col(to) as i8 - kc));
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    let w: Vec<_> = v.iter().map(|&(a, b, c, d)| (a, b, c, -d)).collect();
    format!("{:?}", v.min(w))
}
/// 指し手の文字列を読む
pub fn parse_line(p: &Pos, text: &str) -> Vec<Mv> {
    let mut q = p.clone();
    let at = |b: &[u8]| sq((b[1] - b'1') as usize, (b'9' - b[0]) as usize) as u8;
    text.split(' ')
        .enumerate()
        .map(|(i, x)| {
            let sd = if i % 2 == 0 { 1 } else { -1 };
            let m = if let Some((n, t)) = x.split_once('*') {
                Mv {
                    from: 0,
                    to: at(t.as_bytes()),
                    drop: NAMES.iter().position(|&y| y == n).unwrap() as i8,
                    pro: false,
                }
            } else {
                let b = x.as_bytes();
                let (from, to) = (at(b), at(&b[2..]));
                let auto = b.len() == 4
                    && can_promote(q.b[from as usize].abs())
                    && dead(q.b[from as usize].abs(), to as usize, sd);
                Mv {
                    from,
                    to,
                    drop: 0,
                    pro: x.ends_with('+') || auto,
                }
            };
            q.make(m, sd);
            m
        })
        .collect()
}
/// 似た問題の系統の鍵。駒の種類と成りを無視し、行き先だけを、その範囲の最初の玉の位置から見て並べる（左右の反転は同じ）
pub fn family(p: &Pos, ln: &[Mv], from: usize, to: usize) -> String {
    let mut q = p.clone();
    for (i, &m) in ln[..from].iter().enumerate() {
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    let (kr, kc) = (row(q.ks) as i8, col(q.ks) as i8);
    let v: Vec<_> = ln[from..to]
        .iter()
        .map(|m| (row(m.to as usize) as i8 - kr, col(m.to as usize) as i8 - kc))
        .collect();
    let w: Vec<_> = v.iter().map(|&(a, b)| (a, -b)).collect();
    format!("{:?}", v.min(w))
}
/// 初めの 5 手と終わりの 5 手の系統。どちらかが同じなら似た問題とみなす
pub fn families(p: &Pos, ln: &[Mv]) -> [String; 2] {
    let n = ln.len();
    let k = n.min(5);
    [
        format!("{n}h{}", family(p, ln, 0, k)),
        format!("{n}t{}", family(p, ln, n - k, n)),
    ]
}
/// 上限を大きくした検査。余詰は、手数の制限なし（df-pn）と手数を区切った探索（手数 + 4 手）の 2 通りで調べる
/// 記憶は問題ごとに空にする。上限で打ち切って分からないものは、条件を満たさないとみなして捨てる
pub fn strict(p: &Pos) -> Option<Vec<Mv>> {
    let s = &mut Solver::new(20, 21);
    let ln = validate(s, &mut p.clone(), 15, 5_000_000, 5_000_000)?;
    (no_other_within(s, p.clone(), &ln) && no_spare(s, p, &ln)).then_some(ln)
}
/// 手順のどの局面でも、正解でない王手は「残りの手数 + 4 手」まで調べても詰まない
fn no_other_within(s: &mut Solver, mut q: Pos, ln: &[Mv]) -> bool {
    for (i, &m) in ln.iter().enumerate() {
        if i % 2 == 0 {
            let mut v = vec![];
            checks(&mut q, &mut v);
            for o in v {
                if o == m {
                    continue;
                }
                let u = q.make(o, 1);
                s.start(3_000_000);
                let mate = s.def(&mut q, (ln.len() - i + 3) as i8);
                q.unmake(o, 1, u);
                if mate || s.aborted {
                    return false;
                }
            }
        }
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    true
}
/// 外しても同じ手順が成り立つ駒がない
fn no_spare(s: &mut Solver, p: &Pos, ln: &[Mv]) -> bool {
    reductions(p).into_iter().all(|mut r| {
        let smaller = validate(s, &mut r, 15, 3_000_000, 3_000_000);
        !s.aborted && smaller.as_deref() != Some(ln)
    })
}
/// 合駒を打つ手順も認める strict。狭い決まりと広い決まりの両方で、同じ手順になるものだけを返す。
/// 2 つ目の値は、無駄合を考えない（アプリと同じ）検査でも同じ手順になるか。Err は、条件を満たさない理由
pub fn strict_interposed(p: &Pos) -> Result<(Vec<Mv>, bool), &'static str> {
    let solve = |rule| {
        let mut s = Solver::with(rule, 20, 21);
        s.interpose = true;
        let ln = validate(&mut s, &mut p.clone(), 15, 5_000_000, 5_000_000);
        (s, ln)
    };
    let (mut clear, ln) = solve(Rule::Clear);
    let ln = ln.ok_or("狭い決まりで、手順が 1 つに決まらない")?;
    if solve(Rule::Broad).1.as_ref() != Some(&ln) {
        return Err("広い決まりで、手順が変わる");
    }
    // 広い決まりで詰む王手は、手数の制限なしの探索（無駄合を考えない）でも必ず詰む。それは上の 2 回で調べたので、
    // 手数を区切った探索は、調べ切れる狭い決まりで行う
    if !no_other_within(&mut clear, p.clone(), &ln) {
        return Err(if clear.aborted {
            "余詰の検査が打ち切りになる"
        } else {
            "余詰がある"
        });
    }
    if !no_spare(&mut clear, p, &ln) {
        return Err("不要な駒がある");
    }
    let plain = solve(Rule::Plain).1.as_ref() == Some(&ln);
    Ok((ln, plain))
}

/// 正解の手順の応手と、同じ長さまで粘れる別の応手の数（狭い決まりの無駄合は除く）
pub fn rivals(p: &Pos, ln: &[Mv]) -> usize {
    let mut s = Solver::with(Rule::Clear, 18, 18);
    let (mut q, mut v, mut count) = (p.clone(), vec![], 0);
    for (i, &w) in ln.iter().enumerate() {
        if i % 2 == 1 {
            let left = (ln.len() - i) as i8;
            evasions(&mut q, &mut v, false);
            for &m in v.iter().filter(|&&m| m != w) {
                s.start(3_000_000);
                if s.futile(&mut q, m, left) {
                    continue;
                }
                let u = q.make(m, -1);
                count += (left < 3 || !s.att(&mut q, left - 3)) as usize;
                q.unmake(m, -1, u);
            }
        }
        q.make(w, if i % 2 == 0 { 1 } else { -1 });
    }
    count
}

/// 手筋。1 つの手順に複数あってもよい（決まりは docs/tsume-composition.md の「手筋を決めて作る」）
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct Themes {
    /// 開き王手・両王手: 動かした駒とは別の駒が王手をかけている
    pub discovered: bool,
    /// 大駒を捨てて玉を呼ぶ: 飛・角・竜・馬を、次の手で玉が取る
    pub major_lure: bool,
    /// 打ち歩詰を避ける不成: 飛・角・歩を、成れるのに成らない（ほかに成らないほうがよい理由がない駒だけを数える）
    pub no_promotion: bool,
    /// 合駒を打たせて取る: 玉方が打った合駒を攻方がすぐ取り、後で使う
    pub interposition: bool,
}
impl Themes {
    pub fn has(&self, name: &str) -> bool {
        match name {
            "discovered" => self.discovered,
            "major-lure" => self.major_lure,
            "no-promotion" => self.no_promotion,
            "interposition" => self.interposition,
            _ => panic!("手筋の名前が違う: {name}"),
        }
    }
}
pub fn themes(p: &Pos, ln: &[Mv]) -> Themes {
    let (mut q, mut t) = (p.clone(), Themes::default());
    for (i, &m) in ln.iter().enumerate() {
        if i % 2 == 1 {
            t.interposition |= m.drop != 0
                && ln[i + 1].to == m.to
                && ln[i + 3..].iter().step_by(2).any(|x| x.drop == m.drop);
            q.make(m, -1);
            continue;
        }
        let (from, to) = (m.from as usize, m.to as usize);
        let piece = if m.drop != 0 { m.drop } else { q.b[from] };
        t.no_promotion |= m.drop == 0
            && matches!(piece, P | B | R)
            && !m.pro
            && (zone(from, 1) || zone(to, 1))
            && !dead(piece, to, 1);
        q.make(m, 1);
        attackers(&q, q.ks, 1, |s| {
            t.discovered |= s != to;
            false
        });
        t.major_lure |= matches!(base(piece) as i8, B | R)
            && ln.get(i + 1).is_some_and(|r| r.from as usize == q.ks && r.to == m.to);
    }
    t
}
/// 詰み上がりの閉塞度。玉の周り 8 マスのうち、駒があるか盤の外のマスの数。少ないほど、空いているのに詰んでいる
pub fn blockage(p: &Pos, ln: &[Mv]) -> usize {
    let mut q = p.clone();
    for (i, &m) in ln.iter().enumerate() {
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    DIRS.iter().filter(|&&d| q.b[at(q.ks, d)] != 0).count()
}
/// 本手順に沿った紛れと変化（攻方の王手と玉方の応手の候補の合計）
pub fn branches(p: &Pos, ln: &[Mv]) -> usize {
    let (mut q, mut v, mut n) = (p.clone(), vec![], 0);
    for (i, &m) in ln.iter().enumerate() {
        if i % 2 == 0 {
            checks(&mut q, &mut v)
        } else {
            evasions(&mut q, &mut v, false)
        }
        n += v.len();
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    n
}
/// 玉方の応手のうち、玉が動く回数
pub fn king_moves(p: &Pos, ln: &[Mv]) -> usize {
    let (mut q, mut n) = (p.clone(), 0);
    for (i, &m) in ln.iter().enumerate() {
        n += (i % 2 == 1 && m.drop == 0 && m.from as usize == q.ks) as usize;
        q.make(m, if i % 2 == 0 { 1 } else { -1 });
    }
    n
}
