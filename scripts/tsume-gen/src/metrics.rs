//! 問題を機械で数える指標（#177）。意味と限界は docs/tsume-metrics.md。
//! 候補を選ぶ参考と、人の採点との比較に使う。合否には使わない。
use crate::{choose::rate, *};

#[derive(Clone, Copy, PartialEq, Debug, Default)]
pub struct Metrics {
    /// 紛れ: 正解の手順で攻方の番になる局面の、王手の数の合計
    pub checks: usize,
    /// 変化: 正解の手順で玉方の番になる局面の、応手の数の合計
    pub replies: usize,
    /// 詰み上がりの閉塞度
    pub blockage: usize,
    /// 玉方の応手のうち、玉が動く回数
    pub king_moves: usize,
    /// 開き王手の回数（動かした駒は王手をかけず、別の駒だけがかける）
    pub discovered: usize,
    /// 両王手の回数
    pub double: usize,
    /// 捨て駒の回数（攻方が動かした・打った駒を、玉方が次の手で取る）
    pub sacrifices: usize,
    /// 捨て駒のうち、玉方の駒を取りながら捨てた回数
    pub trades: usize,
    /// 候補を選ぶ点数（choose::rate の質の点数）
    pub score: i32,
}
/// 名前と、値の取り出し方。表と関係の計算で、この順に使う
pub type Column = (&'static str, fn(&Metrics) -> f64);
pub const COLUMNS: [Column; 9] = [
    ("紛れ+変化", |m| (m.checks + m.replies) as f64),
    ("紛れ", |m| m.checks as f64),
    ("変化", |m| m.replies as f64),
    ("閉塞度", |m| m.blockage as f64),
    ("玉の移動", |m| m.king_moves as f64),
    ("開き王手", |m| m.discovered as f64),
    ("両王手", |m| m.double as f64),
    ("捨て駒", |m| m.sacrifices as f64),
    ("取りながら", |m| m.trades as f64),
];

pub fn metrics(p: &Pos, ln: &[Mv]) -> Metrics {
    let mut m = Metrics {
        blockage: blockage(p, ln),
        king_moves: king_moves(p, ln),
        score: rate(p, ln).1,
        ..Metrics::default()
    };
    let (mut q, mut v) = (p.clone(), vec![]);
    for (i, &w) in ln.iter().enumerate() {
        if i % 2 == 1 {
            evasions(&mut q, &mut v, false);
            m.replies += v.len();
            q.make(w, -1);
            continue;
        }
        checks(&mut q, &mut v);
        m.checks += v.len();
        let (taken, _) = q.make(w, 1);
        let (mut moved, mut other) = (false, false);
        attackers(&q, q.ks, 1, |s| {
            moved |= s == w.to as usize;
            other |= s != w.to as usize;
            false
        });
        m.double += (moved && other) as usize;
        m.discovered += (!moved && other) as usize;
        if ln.get(i + 1).is_some_and(|r| r.to == w.to) {
            m.sacrifices += 1;
            m.trades += (taken != 0) as usize;
        }
    }
    m
}

/// 順位（同じ値は平均の順位）
fn ranks(v: &[f64]) -> Vec<f64> {
    v.iter()
        .map(|x| {
            let less = v.iter().filter(|y| *y < x).count() as f64;
            let same = v.iter().filter(|y| *y == x).count() as f64;
            less + (same + 1.) / 2.
        })
        .collect()
}
/// 順位の相関（スピアマン）。どちらかがすべて同じ値なら None
pub fn rank_correlation(a: &[f64], b: &[f64]) -> Option<f64> {
    assert_eq!(a.len(), b.len());
    let (a, b) = (ranks(a), ranks(b));
    let mean = (a.len() as f64 + 1.) / 2.;
    let sum = |x: &[f64], y: &[f64]| -> f64 {
        x.iter().zip(y).map(|(x, y)| (x - mean) * (y - mean)).sum()
    };
    let spread = (sum(&a, &a) * sum(&b, &b)).sqrt();
    (spread > 0.).then(|| sum(&a, &b) / spread)
}
