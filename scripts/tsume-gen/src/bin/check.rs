//! 問題の行「攻方;玉方;持ち駒;手順;難易度」を厳密に検査し、手順も同じかを確かめる。1 問でも落ちれば終了コード 1
//! 使い方: check [--interposed] < 問題の行。--interposed は、合駒を打つ問題の検査（strict_interposed）を使う
use std::io::BufRead;
use tsume_gen::*;

fn main() {
    let interposed = std::env::args().any(|a| a == "--interposed");
    let (mut ok, mut ng) = (0, 0);
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let p = load(&l);
        let ln = if interposed {
            strict_interposed(&p).ok().map(|x| x.0)
        } else {
            strict(&p)
        };
        let found = ln.map(|ln| dump(&p, &ln));
        let same = found.as_deref().and_then(|d| d.rsplit(';').next()) == l.split(';').nth(3);
        if same {
            ok += 1
        } else {
            ng += 1;
            println!(
                "不合格: {l}\n  検査の結果: {}",
                found.as_deref().unwrap_or("条件を満たさない")
            );
        }
    }
    println!("合格 {ok} 不合格 {ng}");
    if ng > 0 {
        std::process::exit(1)
    }
}
