//! 無駄合の判定。決まりは docs/tsume-composition.md の「無駄合の決まり」。
//! 問題を作る道具だけで使う。アプリの詰みの判定には無駄合の考えがない。
use crate::*;

/// 無駄合の扱い
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Rule {
    /// 無駄合を考えない（アプリの判定と同じ）
    Plain,
    /// 狭い決まり。だれが見ても無駄な合駒だけを除く
    Clear,
    /// 広い決まり。取った駒を使わずに詰むなら、手数が延びても、成・不成が限られても除く
    Broad,
}

impl Solver {
    pub fn with(rule: Rule, bits: u32, dbits: u32) -> Solver {
        Solver {
            rule,
            ..Solver::new(bits, dbits)
        }
    }
    /// 王手を受けた玉方の番で、無駄合を除いて、残り n 手以内に必ず詰むか
    pub(crate) fn def_without_futile(&mut self, p: &mut Pos, n: i8) -> bool {
        // 合駒の順番と種類が違うだけの局面を何度も調べないよう、玉方の番の答えも覚える
        let key = p.key ^ AND_KEY;
        let i = key as usize & (self.tt.len() - 1);
        let e = self.tt[i];
        if e.key == key {
            if e.yes <= n {
                return true;
            }
            if e.no >= n {
                return false;
            }
        }
        self.nodes += 1;
        self.aborted |= self.nodes > self.limit;
        let won = !self.aborted && self.every_reply_loses(p, n);
        if self.aborted {
            return false;
        }
        let e = &mut self.tt[i];
        if e.key != key {
            *e = Te {
                key,
                yes: 127,
                no: -1,
                best: Mv::default(),
            }
        }
        if won {
            e.yes = e.yes.min(n)
        } else {
            e.no = e.no.max(n)
        }
        won
    }
    fn every_reply_loses(&mut self, p: &mut Pos, n: i8) -> bool {
        let mut v = Vec::new();
        evasions(p, &mut v, false);
        let (drops, moves): (Vec<Mv>, Vec<Mv>) = v.into_iter().partition(|m| m.drop != 0);
        if !self.all_mated(p, &moves, n) {
            return false;
        }
        for m in drops {
            let ok = self.all_mated(p, &[m], n) || self.futile(p, m, n);
            if !ok || self.aborted {
                return false;
            }
        }
        true
    }
    /// どの応手の後も、残り n - 1 手以内に詰むか
    fn all_mated(&mut self, p: &mut Pos, replies: &[Mv], n: i8) -> bool {
        // 浅い読みから延ばし、詰まない応手を早く見つける
        let mut k = if n >= 4 { 2 } else { n };
        while k < n {
            for &m in replies {
                if !self.mated_after(p, m, k) {
                    if self.aborted || !self.mated_after(p, m, n) {
                        return false;
                    }
                    break;
                }
            }
            k += 2;
        }
        replies.iter().all(|&m| self.mated_after(p, m, n))
    }
    fn mated_after(&mut self, p: &mut Pos, m: Mv, n: i8) -> bool {
        if n == 0 {
            return false;
        }
        let u = p.make(m, -1);
        let r = self.att(p, n - 1);
        p.unmake(m, -1, u);
        r
    }
    /// 合駒 m が無駄合か。p は合駒を打つ前の局面で、残りは n 手
    pub fn futile(&mut self, p: &mut Pos, m: Mv, n: i8) -> bool {
        if self.rule == Rule::Plain || m.drop == 0 {
            return false;
        }
        let limit = if self.rule == Rule::Clear {
            // 駒を打つ合駒をしない場合の、最長の手数
            let mut moves = Vec::new();
            evasions(p, &mut moves, false);
            moves.retain(|m| m.drop == 0);
            let mut k = 0;
            while !self.all_mated(p, &moves, k) {
                k += 2;
                if k > n || self.aborted {
                    return false;
                }
            }
            k
        } else {
            n
        };
        p.make(m, -1);
        let mut takes = Vec::new();
        checks(p, &mut takes);
        takes.retain(|x| x.to == m.to);
        let mut found = false;
        for i in 0..takes.len() {
            let x = takes[i];
            let (from, to) = (x.from as usize, x.to as usize);
            let choice = can_promote(p.b[from]) && (zone(from, 1) || zone(to, 1));
            // 成・不成の両方が王手になる駒は、不成のときにまとめて調べる
            let pair = takes.contains(&Mv { pro: !x.pro, ..x });
            if self.rule == Rule::Clear && choice && (!pair || x.pro) {
                continue;
            }
            found = self.mated_unused(p, x, m.drop, limit)
                && (self.rule == Rule::Broad
                    || !choice
                    || self.mated_unused(p, Mv { pro: true, ..x }, m.drop, limit));
            if found || self.aborted {
                break;
            }
        }
        p.unmake(m, -1, (0, 0));
        found && !self.aborted
    }
    /// x で合駒を取り、取った駒を使わないと決めても詰むか
    fn mated_unused(&mut self, p: &mut Pos, x: Mv, piece: i8, limit: i8) -> bool {
        let u = p.make(x, 1);
        p.keep(piece as usize, 1);
        // 広い決まりでは、短い手数で詰まなければ、手数の制限なしで調べる
        let r = self.def(p, limit)
            || (self.rule == Rule::Broad && !self.aborted && self.proved(p));
        p.keep(piece as usize, -1);
        p.unmake(x, 1, u);
        r
    }
    /// 手数の制限なしで詰むか。いまの探索の途中で使う。分からなければ、いまの探索も打ち切る
    fn proved(&mut self, p: &mut Pos) -> bool {
        let (nodes, limit) = (self.nodes, self.limit);
        let r = self.prove(p, false, limit.saturating_sub(nodes).min(200_000));
        self.nodes += nodes;
        self.limit = limit;
        self.aborted = r.is_none();
        r == Some(true)
    }
}
