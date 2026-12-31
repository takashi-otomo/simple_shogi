//! 指標の数え方（docs/tsume-metrics.md）
use tsume_gen::{metrics::*, *};

fn of(row: &str) -> Metrics {
    let p = load(row);
    metrics(&p, &parse_line(&p, row.split(';').nth(3).unwrap()))
}

#[test]
fn counts_a_thrown_away_piece() {
    // 打った飛を玉が取る。1 手目の王手と応手、3 手目の王手の候補の合計が「紛れ + 変化」
    let m = of("gold 23;king 11;rook,gold;rook*21 1121 gold*22");
    assert_eq!((m.sacrifices, m.trades, m.king_moves, m.blockage), (1, 0, 1, 4));
    assert_eq!((m.discovered, m.double), (0, 0));
}

#[test]
fn counts_a_recaptured_piece_as_a_trade() {
    // 銀が２一の金を取り、玉が取り返す。捨て駒の中の「駒を取りながらの手」
    let m = of("silver 14,silver 32,pawn 23;king 12,gold 21;;3221= 1221 gold*22");
    assert_eq!((m.sacrifices, m.trades), (1, 1));
}

#[test]
fn tells_a_double_check_from_a_discovered_check() {
    // ９五の桂が８三へ成り、成桂と９八の香の両方が王手をかける
    let m = of("knight 84,lance 86,knight 95,lance 98;king 93;;8492 9392 9583+ 9281 8382");
    assert_eq!((m.discovered, m.double), (0, 1));
}

#[test]
fn rank_correlation_handles_ties() {
    let near = |a: Option<f64>, b: f64| (a.unwrap() - b).abs() < 1e-9;
    assert!(near(rank_correlation(&[1., 2., 3., 4.], &[10., 20., 30., 99.]), 1.));
    assert!(near(rank_correlation(&[1., 2., 3., 4.], &[4., 3., 2., 1.]), -1.));
    // 順位は 1.5, 1.5, 3 と 1, 2, 3
    assert!(near(rank_correlation(&[5., 5., 9.], &[1., 2., 3.]), 0.75f64.sqrt()));
    // すべて同じ値なら、関係は決められない
    assert_eq!(rank_correlation(&[1., 1., 1.], &[1., 2., 3.]), None);
}
