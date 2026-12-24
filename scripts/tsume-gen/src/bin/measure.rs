//! 問題の行「攻方;玉方;持ち駒;手順」を読み、手数ごとに手筋の数と指標の平均を出す
//! 使い方: measure < 問題の行
use std::{collections::BTreeMap, io::BufRead};
use tsume_gen::*;

fn main() {
    let mut by: BTreeMap<usize, [f64; 7]> = BTreeMap::new();
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let p = load(&l);
        let ln = parse_line(&p, l.split(';').nth(3).expect("手順"));
        let t = themes(&p, &ln);
        let row = by.entry(ln.len()).or_default();
        for (sum, x) in row.iter_mut().zip([
            1.0,
            t.discovered as u8 as f64,
            t.major_lure as u8 as f64,
            t.no_promotion as u8 as f64,
            blockage(&p, &ln) as f64,
            branches(&p, &ln) as f64,
            king_moves(&p, &ln) as f64,
        ]) {
            *sum += x
        }
    }
    println!("手数 問題 開き王手 大駒捨て 不成 閉塞度 紛れ+変化 玉の移動");
    for (n, [c, a, b, d, block, branch, king]) in by {
        println!(
            "{n} {c} {a} {b} {d} {:.2} {:.1} {:.2}",
            block / c,
            branch / c,
            king / c
        );
    }
}
