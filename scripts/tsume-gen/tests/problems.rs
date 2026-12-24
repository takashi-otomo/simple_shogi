//! アプリに載せている問題と、条件に合わない問題で、検査の正しさを確かめる
use tsume_gen::*;

/// 手で選んだ 10 問（frontend/src/domain/tsume/problems.ts）の正解。data/hand-picked.txt と同じ順
const HAND_PICKED: [&str; 10] = [
    "gold*22",
    "knight*23",
    "silver*42",
    "3322+",
    "3543=",
    "2221 1121 silver*12",
    "silver*21 1221 gold*22",
    "3221= 1221 gold*22",
    "knight*23 2223 gold*32",
    "5421+ 3121 gold*22",
];

fn composed() -> Vec<String> {
    let path = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../frontend/src/domain/tsume/composedProblems.ts"
    );
    let text = std::fs::read_to_string(path).expect("composedProblems.ts");
    text.lines()
        .filter_map(|l| {
            l.trim()
                .strip_prefix('\'')?
                .split('\'')
                .next()
                .map(str::to_string)
        })
        .collect()
}
fn solution(row: &str) -> Option<String> {
    let p = load(row);
    let ln = strict(&p)?;
    dump(&p, &ln).rsplit(';').next().map(str::to_string)
}

#[test]
fn hand_picked_problems_have_the_same_solutions() {
    let rows = include_str!("../data/hand-picked.txt").lines();
    assert!(rows.map(|r| solution(r).expect(r)).eq(HAND_PICKED));
}

/// 全問は check で調べる。ここでは手数ごとに 2 問
#[test]
fn composed_problems_have_the_same_solutions() {
    let rows = composed();
    assert_eq!(rows.len(), 210);
    for row in rows.chunks(30).flat_map(|c| [&c[0], &c[29]]) {
        assert_eq!(solution(row).as_deref(), row.split(';').nth(3), "{row}");
    }
}

#[test]
fn rejects_problems_that_break_a_rule() {
    for (why, row) in [
        ("詰まない", "pawn 23;king 21;;"),
        (
            "別の手でも詰む（22 と 32 の金）",
            "gold 23,gold 33;king 21;gold;",
        ),
        ("攻方の駒が余る", "pawn 23;king 21;gold,pawn;"),
        ("不要な駒がある", "pawn 23,pawn 99;king 21;gold;"),
        ("初めから王手", "pawn 22;king 21;gold;"),
        ("二歩", "pawn 23,pawn 25;king 21;gold;"),
    ] {
        assert_eq!(solution(row), None, "{why}");
    }
}

#[test]
fn dropped_pawn_mate_is_not_a_check() {
    // ２二歩は、玉の逃げ道がなければ打ち歩詰
    let mut p = load("gold 13,gold 33,silver 23;king 21,lance 11,lance 31;pawn;");
    let mut v = vec![];
    checks(&mut p, &mut v);
    assert!(v.iter().all(|m| m.drop != P));
    let mut p = load("gold 33;king 21;pawn;");
    checks(&mut p, &mut v);
    assert!(v.iter().any(|m| m.drop == P));
}

#[test]
fn mirrored_and_shifted_figures_are_the_same_problem() {
    let key = |row| canonical(&load(row));
    assert_eq!(key("pawn 23;king 21;gold;"), key("pawn 73;king 71;gold;"));
    assert_eq!(
        key("knight 35,rook 32;king 51;;"),
        key("knight 75,rook 72;king 51;;")
    );
    assert_ne!(key("pawn 23;king 21;gold;"), key("pawn 23;king 21;silver;"));
}

#[test]
fn finds_themes_in_the_main_line() {
    let of = |row: &str| {
        let p = load(row);
        themes(&p, &parse_line(&p, row.split(';').nth(3).unwrap()))
    };
    // 飛車が成ると、次の歩打ちが打ち歩詰になる
    let t = of("pawn 24,bishop+ 51,rook 63;king 22,pawn 41;pawn;6323= 2231 pawn*32 3132 5133 3231 2322+");
    assert!(t.no_promotion && !t.discovered && !t.major_lure);
    // 桂が跳ねて、後ろの香の王手が開く
    let t = of("knight 84,lance 86,knight 95,lance 98;king 93;;8492 9392 9583+ 9281 8382");
    assert!(t.discovered && !t.no_promotion);
    // 飛車を打って玉に取らせる
    let t = of("gold 23;king 11;rook,gold;rook*21 1121 gold*22");
    assert!(t.major_lure && !t.discovered);
    assert_eq!(of("gold 23;king 21;gold;gold*22"), Themes::default());
}

#[test]
fn counts_king_moves_and_blocked_squares() {
    let row = "gold 23;king 11;rook,gold;rook*21 1121 gold*22";
    let p = load(row);
    let ln = parse_line(&p, row.split(';').nth(3).unwrap());
    // 玉は 21、周りの 8 マスは盤の外が 3 つと 22 の金
    assert_eq!((king_moves(&p, &ln), blockage(&p, &ln)), (1, 4));
}
