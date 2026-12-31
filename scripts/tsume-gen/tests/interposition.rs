//! 無駄合の決まり（docs/tsume-composition.md の「無駄合の決まり」）
use tsume_gen::*;

/// 王手を受けた玉方の番で、残り n 手以内に詰むか
fn mate(rule: Rule, row: &str, n: i8) -> bool {
    let mut s = Solver::with(rule, 16, 16);
    s.start(1_000_000);
    let r = s.def(&mut load(row), n);
    assert!(!s.aborted);
    r
}
fn mates(row: &str, n: i8) -> [bool; 3] {
    [Rule::Plain, Rule::Clear, Rule::Broad].map(|r| mate(r, row, n))
}

#[test]
fn interposition_that_is_only_captured_is_futile() {
    // ９一の飛の王手。どこに打っても、飛で取って近づけば、取った駒を使わずに詰む
    let row = "rook 91,gold 32,pawn 13;king 11;;";
    assert_eq!(mates(row, 0), [false, true, true]);
}

#[test]
fn interposition_that_opens_an_escape_is_not_futile() {
    // ２一に打つと、飛で取っても玉が取り返せる
    let row = "rook 91,gold 23;king 11;;";
    assert_eq!(mates(row, 0), [false, false, false]);
}

#[test]
fn moving_a_piece_to_interpose_is_never_futile() {
    // ４二の銀が３一か４一へ動く合駒は、すぐ取られるだけでも普通の応手
    let row = "rook 91,gold 32,pawn 13;king 11,silver 42;;";
    assert_eq!(mates(row, 0), [false, false, false]);
}

#[test]
fn interposition_that_needs_a_promotion_is_disputed() {
    // ２二に打つと、角が成って取れば詰むが、成らずに取ると１二へ逃げられる
    let row = "bishop 33,bishop 34,lance 24;king 11;;";
    assert_eq!(mates(row, 0), [false, false, true]);
}

#[test]
fn interposition_that_only_makes_the_mate_longer_is_disputed() {
    // 離れた飛の王手に駒を打たれると、取った駒を使わずに詰むが、取った後の手数が延びる
    let row = "gold 63,silver 93;king 81;rook,bishop,lance;";
    let lengths = [Rule::Plain, Rule::Clear, Rule::Broad].map(|rule| {
        let mut s = Solver::with(rule, 18, 18);
        s.start(1_000_000);
        (1..=5).step_by(2).find(|&n| s.att(&mut load(row), n))
    });
    assert_eq!(lengths, [Some(3), Some(3), Some(1)]);
}

#[test]
fn futile_interpositions_do_not_change_problems_in_the_app() {
    // 1 手詰は、狭い決まりでも広い決まりでも同じ正解になる
    for row in include_str!("../data/hand-picked.txt").lines().take(5) {
        let app = strict(&load(row));
        for rule in [Rule::Clear, Rule::Broad] {
            let mut s = Solver::with(rule, 18, 18);
            let found = validate(&mut s, &mut load(row), 15, 1_000_000, 1_000_000);
            assert_eq!(found, app, "{row}");
        }
    }
}

#[test]
fn meaningful_interposition_is_part_of_the_solution() {
    // 金を打たせて取り、その金で詰ます。いまの検査（strict）は、駒を打つ合駒を正解の手順に入れない
    let row = "pawn 16,knight 23,bishop+ 33,rook 81;king 13,silver 32;;";
    let p = load(row);
    let (ln, plain) = strict_interposed(&p).expect(row);
    let moves = "8111+ gold*12 1112 1312 2311 1213 gold*24";
    assert!(dump(&p, &ln).ends_with(moves));
    assert!(plain && themes(&p, &ln).interposition);
    assert_eq!(rivals(&p, &ln), 0);
    assert_eq!(strict(&p), None);
}

#[test]
fn writes_positions_and_moves_for_other_engines() {
    let p = load("pawn 16,knight 23,bishop+ 33,rook 81;king 13,silver 32;;");
    let moves = parse_line(&p, "8111+ gold*12");
    assert_eq!(sfen(&p, 1), "1R7/6s2/6+BNk/9/9/8P/9/9/9 b rb4g3s3n4l17p 1");
    assert_eq!(usi_move(&p, moves[0]), "8a1a+");
    assert_eq!(usi_move(&p, moves[1]), "G*1b");
}
