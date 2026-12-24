//! 問題の行「攻方;玉方;持ち駒;手順;難易度[;番号]」を composedProblems.ts の形にする。手数ごとに、難易度 → 駒の数の順に並べる。
//! 番号のある行はそのまま使い、ない行には NEXT_NUMBERS の続きの番号を付ける（番号は問題の id になる）
//! 使い方: export <いまの composedProblems.ts> < 問題の行 > 別のファイル
use std::{
    collections::{BTreeMap, BTreeSet},
    io::BufRead,
};

type Row = (u8, usize, String, Option<u32>);

fn main() {
    let path = std::env::args()
        .nth(1)
        .expect("いまの composedProblems.ts を指定する");
    let old = std::fs::read_to_string(path).expect("composedProblems.ts");
    let mut next: BTreeMap<usize, u32> = old
        .split("NEXT_NUMBERS = {")
        .nth(1)
        .and_then(|x| x.split('}').next())
        .expect("NEXT_NUMBERS")
        .split(',')
        .map(|x| {
            let (n, k) = x.trim().split_once(": ").expect("手数: 番号");
            (n.parse().expect("手数"), k.parse().expect("番号"))
        })
        .collect();

    let mut rows: BTreeMap<usize, Vec<Row>> = BTreeMap::new();
    for l in std::io::stdin()
        .lock()
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.is_empty())
    {
        let f: Vec<&str> = l.split(';').collect();
        assert!(f.len() == 5 || f.len() == 6, "項目の数が違う: {l}");
        let men = f[..3]
            .iter()
            .flat_map(|x| x.split(','))
            .filter(|x| !x.is_empty())
            .count();
        rows.entry(f[3].split(' ').count()).or_default().push((
            f[4].parse().expect("難易度"),
            men,
            f[..5].join(";"),
            f.get(5).map(|k| k.parse().expect("番号")),
        ));
    }

    for (n, v) in rows.iter_mut() {
        v.sort();
        let next = next.entry(*n).or_insert(1);
        let mut used = BTreeSet::new();
        for (.., text, number) in v.iter_mut() {
            if let Some(k) = number {
                assert!(*k < *next, "NEXT_NUMBERS 以上の番号: {text};{k}");
            }
            let k = *number.get_or_insert_with(|| {
                *next += 1;
                *next - 1
            });
            assert!(used.insert(k), "番号が重なる: {text};{k}");
        }
    }

    // 初めの説明と、NEXT_NUMBERS の説明は、いまのファイルのものを使う
    let (head, rest) = old
        .split_once("export const COMPOSED_ROWS")
        .expect("COMPOSED_ROWS");
    let note = &rest[rest.find("/**").expect("NEXT_NUMBERS の説明")
        ..rest.find("export const NEXT_NUMBERS").expect("NEXT_NUMBERS")];
    let blocks: Vec<String> = rows
        .iter()
        .map(|(n, v)| {
            let body: Vec<String> = v
                .iter()
                .map(|(.., text, k)| format!("    '{text};{}'", k.unwrap()))
                .collect();
            format!("  {n}: [\n{}\n  ]", body.join(",\n"))
        })
        .collect();
    println!(
        "{head}export const COMPOSED_ROWS = {{\n{}\n}} as const satisfies Record<number, readonly string[]>\n",
        blocks.join(",\n")
    );
    let next: Vec<String> = next.iter().map(|(n, k)| format!("  {n}: {k}")).collect();
    println!("{note}export const NEXT_NUMBERS = {{\n{}\n}} as const satisfies Record<keyof typeof COMPOSED_ROWS, number>", next.join(",\n"));
}
