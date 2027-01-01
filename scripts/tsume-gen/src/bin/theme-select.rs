//! 狙った手筋の入った候補から 5・7 手詰を選ぶ。詰み上がりで玉の周りが空いているものを優先する。
//! 使い方: theme-select <手筋> <既存の問題> <選ぶ数> < 候補
//! 出力は「攻方;玉方;持ち駒;手順;難易度」。手筋が interposition なら、strict の代わりに strict_interposed で検査し、
//! 「;無駄合を考えない検査でも同じ手順か;同じ長さの別の応手の数」を足す
use std::{collections::{BTreeMap, HashSet}, io::BufRead};
use tsume_gen::{choose::*, *};

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let (theme, want) = (a[1].as_str(), a[3].parse::<usize>().expect("選ぶ数"));
    let interposition = theme == "interposition";
    let mut s = Solver::with(if interposition { Rule::Clear } else { Rule::Plain }, 20, 20);
    s.interpose = interposition;
    let (mut used, mut fams, mut figs) = (HashSet::new(), HashSet::new(), vec![]);
    for l in std::fs::read_to_string(&a[2])
        .expect("既存の問題")
        .lines()
        .filter(|l| !l.is_empty())
    {
        let p = load(l);
        let ln = match l.split(';').nth(3).filter(|x| !x.is_empty()) {
            Some(x) => parse_line(&p, x),
            None => strict(&p).expect("既存の問題"),
        };
        used.extend(stages(&p, &ln));
        fams.extend(families(&p, &ln));
        figs.push(figures(&p));
    }
    let mut v = vec![];
    let mut seen = HashSet::new();
    for l in std::io::stdin().lock().lines().map_while(Result::ok) {
        let (n, rest) = l.split_once(';').expect("候補の行");
        let p = load(rest);
        let ln = parse_line(&p, rest.rsplit(';').next().expect("手順"));
        if (n == "5" || n == "7") && themes(&p, &ln).has(theme) && seen.insert(canonical(&p)) {
            let key = (blockage(&p, &ln), usize::MAX - branches(&p, &ln));
            v.push((key, rest.to_string(), p));
        }
    }
    v.sort_by(|a, b| (a.0, &a.1).cmp(&(b.0, &b.1)));
    let (total, mut got, mut alike, mut failed) = (v.len(), 0, 0, 0);
    let mut reasons = BTreeMap::<_, usize>::new();
    for (_, _, p) in v {
        if got == want {
            break;
        }
        let Some(ln) = screen(&mut s, &mut p.clone(), 15, 1, 200_000, 20) else {
            failed += 1;
            continue;
        };
        // 合駒の問題は、作るときに不要な駒を外してある。残っていれば下の検査で落ちる
        let p = if interposition { p } else { tidy(p, &ln) };
        let (fam, fig, st) = (families(&p, &ln), figures(&p), stages(&p, &ln));
        if fam.iter().any(|k| fams.contains(k))
            || figs.iter().any(|f| near(f, &fig))
            || st[..st.len() - 1].iter().any(|k| used.contains(k))
        {
            alike += 1;
            continue;
        }
        let (found, note) = if interposition {
            match strict_interposed(&p) {
                Ok((ln, plain)) => {
                    let note = format!(";{plain};{}", rivals(&p, &ln));
                    (Some(ln), note)
                }
                Err(why) => {
                    *reasons.entry(why).or_default() += 1;
                    (None, String::new())
                }
            }
        } else {
            (strict(&p), String::new())
        };
        let Some(ln) = found.filter(|ln| themes(&p, ln).has(theme)) else {
            failed += 1;
            continue;
        };
        fams.extend(fam);
        figs.push(fig);
        used.extend(st);
        got += 1;
        println!("{};{}{note}", dump(&p, &ln), level(ln.len(), rate(&p, &ln).0));
    }
    eprintln!("{theme}: 候補 {total} 採用 {got} 似ていて外した {alike} 検査で落ちた {failed}");
    for (why, n) in reasons {
        eprintln!("  {why}: {n}");
    }
}
