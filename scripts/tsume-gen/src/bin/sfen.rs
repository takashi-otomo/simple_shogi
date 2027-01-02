//! 合駒を打つ問題を、別のソフトに渡す局面（SFEN）にして書き出す。komoring.mjs が読む形式。
//! 使い方: sfen < 問題（攻方;玉方;持ち駒;手順）
use std::io::BufRead;
use tsume_gen::*;

fn main() {
    for (n, l) in std::io::stdin().lock().lines().map_while(Result::ok).enumerate() {
        let id = format!("interposition-{:02}", n + 1);
        let mut p = load(&l);
        let ln = parse_line(&p, l.split(';').nth(3).expect("手順"));
        let moves: Vec<_> = {
            let (mut q, mut v) = (p.clone(), vec![]);
            for (i, &m) in ln.iter().enumerate() {
                v.push(usi_move(&q, m));
                q.make(m, if i % 2 == 0 { 1 } else { -1 });
            }
            v
        };
        println!("start\t{id}\t0\t{}\t{}\t", moves.join(" "), sfen(&p, 1));
        for (i, &w) in ln.iter().enumerate() {
            if i % 2 == 0 {
                let mut v = vec![];
                checks(&mut p, &mut v);
                for m in v.into_iter().filter(|&m| m != w || i == 0) {
                    let name = usi_move(&p, m);
                    let u = p.make(m, 1);
                    let kind = if m == w { "right" } else { "other" };
                    let mut replies = vec![];
                    if m != w {
                        let mut e = vec![];
                        evasions(&mut p, &mut e, false);
                        for r in e {
                            let name = usi_move(&p, r);
                            let u = p.make(r, -1);
                            replies.push(format!("{name}={}", sfen(&p, 1)));
                            p.unmake(r, -1, u);
                        }
                    }
                    println!("{kind}\t{id}\t{i}\t{name}\t{}\t{}", sfen(&p, -1), replies.join("|"));
                    p.unmake(m, 1, u);
                }
            }
            p.make(w, if i % 2 == 0 { 1 } else { -1 });
        }
    }
}
