//! 問題の行「攻方;玉方;持ち駒;手順;難易度」を composedProblems.ts の形にする。手数ごとに、難易度 → 駒の数の順に並べる
//! 使い方: export < 問題の行 > composedProblems.ts
use std::{collections::BTreeMap, io::BufRead};

fn main() {
    let mut rows: BTreeMap<usize, Vec<(u8, usize, String)>> = BTreeMap::new();
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let f: Vec<&str> = l.split(';').collect();
        let [a, d, h, line, level] = f[..] else {
            panic!("項目が 5 つない: {l}")
        };
        let men = [a, d, h]
            .iter()
            .flat_map(|x| x.split(','))
            .filter(|x| !x.is_empty())
            .count();
        rows.entry(line.split(' ').count()).or_default().push((
            level.parse().expect("難易度"),
            men,
            l,
        ));
    }
    println!("/**");
    println!(" * プログラムで作った詰将棋の問題（作り方と検査は docs/tsume-composition.md）。手数ごとに、段階の低い順に並べる。");
    println!(" * 1 行の形式: 攻方の駒;玉方の駒;攻方の持ち駒;正解の手順;難易度（それぞれの書き方は types.ts の TsumeProblem）");
    println!(" */\nexport const COMPOSED_ROWS = {{");
    let blocks: Vec<String> = rows
        .iter_mut()
        .map(|(n, v)| {
            v.sort();
            let body: Vec<String> = v.iter().map(|x| format!("    '{}'", x.2)).collect();
            format!("  {n}: [\n{}\n  ]", body.join(",\n"))
        })
        .collect();
    println!("{}", blocks.join(",\n"));
    println!("}} as const satisfies Record<number, readonly string[]>");
}
