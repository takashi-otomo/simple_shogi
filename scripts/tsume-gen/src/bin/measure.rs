//! 問題の行「攻方;玉方;持ち駒;手順;難易度;番号」を読み、手数ごとに指標を数える。手順がなければ検査して求める
//! 使い方: measure [--relations | --rows] < 問題の行
//!   指定なし: 手数ごとの、手筋のある問題の数と、指標の平均
//!   --relations: 同じ手数の中での、指標と「候補を選ぶ点数」の順位の相関
//!   --rows: 問題ごとの値（TSV）。採点が終わるまで、採点する人に見せない（#177）
use std::{collections::BTreeMap, io::BufRead};
use tsume_gen::{metrics::*, *};

fn main() {
    let mode = std::env::args().nth(1).unwrap_or_default();
    if !["", "--relations", "--rows"].contains(&mode.as_str()) {
        panic!("指定が違う: {mode}")
    }
    let mut by: BTreeMap<usize, Vec<(String, Metrics, Themes)>> = BTreeMap::new();
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let p = load(&l);
        let ln = match l.split(';').nth(3).filter(|x| !x.is_empty()) {
            Some(x) => parse_line(&p, x),
            None => strict(&p).expect("条件を満たす問題"),
        };
        let row = by.entry(ln.len()).or_default();
        // 番号のない行（手で選んだ問題）は、手数の中の並び順
        let id = l.split(';').nth(5).map(str::to_string);
        let id = id.unwrap_or_else(|| (row.len() + 1).to_string());
        row.push((id, metrics(&p, &ln), themes(&p, &ln)));
    }
    let names = COLUMNS.map(|c| c.0).join("\t");
    match mode.as_str() {
        "--rows" => {
            println!("手数\t番号\t{names}\t選ぶ点数");
            for (n, rows) in by {
                for (id, m, _) in rows {
                    let values = COLUMNS.map(|c| c.1(&m).to_string()).join("\t");
                    println!("{n}\t{id}\t{values}\t{}", m.score);
                }
            }
        }
        "--relations" => {
            println!("手数\t問題\t{names}");
            for (n, rows) in by {
                let score: Vec<f64> = rows.iter().map(|r| r.1.score as f64).collect();
                let cells = COLUMNS.map(|c| {
                    let v: Vec<f64> = rows.iter().map(|r| c.1(&r.1)).collect();
                    rank_correlation(&v, &score).map_or("-".into(), |x| format!("{x:+.2}"))
                });
                println!("{n}\t{}\t{}", rows.len(), cells.join("\t"));
            }
        }
        _ => {
            println!("手数\t問題\t開き・両王手あり\t大駒捨てあり\t不成あり\t{names}");
            for (n, rows) in by {
                let count = |f: fn(&Themes) -> bool| rows.iter().filter(|r| f(&r.2)).count();
                let means = COLUMNS.map(|c| {
                    let sum: f64 = rows.iter().map(|r| c.1(&r.1)).sum();
                    format!("{:.2}", sum / rows.len() as f64)
                });
                println!(
                    "{n}\t{}\t{}\t{}\t{}\t{}",
                    rows.len(),
                    count(|t| t.discovered),
                    count(|t| t.major_lure),
                    count(|t| t.no_promotion),
                    means.join("\t")
                );
            }
        }
    }
}
