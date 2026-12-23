//! 問題の手順と、そこから外れた局面で、王手（攻方）と応手（玉方）の一覧を書き出す
//! 使い方: legal <1 問あたりの手順の数> < 問題の行
use std::io::BufRead;
use tsume_gen::*;
fn main() {
    let mut r = Rng(7);
    let per: usize = std::env::args().nth(1).unwrap().parse().unwrap();
    for l in std::io::stdin().lock().lines().map_while(Result::ok) {
        let p = load(&l);
        let ln = parse_line(&p, l.split(';').nth(3).expect("手順"));
        for k in 0..per {
            let mut q = p.clone();
            for i in 0..16 {
                let side = if i % 2 == 0 { 1 } else { -1 };
                let mut v = vec![];
                if side > 0 {
                    checks(&mut q, &mut v)
                } else {
                    evasions(&mut q, &mut v, false)
                }
                let mut names: Vec<String> = v.iter().map(|&m| move_name(&q, m, side)).collect();
                names.sort();
                let d = dump(&q, &[]);
                println!("{side}|{d}|{}", names.join(" "));
                if v.is_empty() {
                    break;
                }
                let m = if k == 0 {
                    match ln.get(i) {
                        Some(&m) => m,
                        None => break,
                    }
                } else {
                    v[r.below(v.len())]
                };
                q.make(m, side);
            }
        }
    }
}
