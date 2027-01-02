//! 無駄合の決まりで手数が変わる図を無作為に集める。別のソフトの無駄合の除き方と比べるために使う。
//! 使い方: futile-sample <数> <乱数の種>。出力は「種類<TAB>無視<TAB>狭い<TAB>広い<TAB>SFEN<TAB>図」（手数。0 は 9 手以内に詰まない）
use tsume_gen::{search::*, *};

const MAX: i8 = 9;
fn length(rule: Rule, p: &Pos) -> Option<i8> {
    let mut s = Solver::with(rule, 16, 16);
    s.start(200_000);
    let found = (1..=MAX).step_by(2).find(|&n| s.att(&mut p.clone(), n));
    (!s.aborted).then_some(found.unwrap_or(0))
}
fn main() {
    let a: Vec<usize> = std::env::args().skip(1).map(|x| x.parse().expect("数")).collect();
    let mut r = Rng(a[1] as u64);
    let mut s = Solver::new(16, 16);
    // 種類ごとに同じ数を集める。clear は広い・狭いの両方で同じだけ縮むもの、disputed は 2 つで違うもの
    let mut count = [0; 2];
    while count.iter().any(|&n| n < a[0]) {
        let p = random(&mut r);
        if !legal_static(&p) || in_check(&p) || s.prove(&mut p.clone(), true, 2_000) != Some(true) {
            continue;
        }
        let [Some(plain), Some(clear), Some(broad)] =
            [Rule::Plain, Rule::Clear, Rule::Broad].map(|rule| length(rule, &p))
        else {
            continue;
        };
        if clear == 0 || broad == 0 || plain == clear && clear == broad {
            continue;
        }
        let kind = (clear != broad) as usize;
        if count[kind] < a[0] {
            count[kind] += 1;
            let name = ["clear", "disputed"][kind];
            println!("{name}\t{plain}\t{clear}\t{broad}\t{}\t{}", sfen(&p, 1), dump(&p, &[]));
        }
    }
}
