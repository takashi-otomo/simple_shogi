//! 遠くまで読む探索（src/domain/cpu/deep/）の、時間のかかる部分を移したもの。
//!
//! 正は TypeScript の版で、同じ局面なら、同じ手・同じ点・同じ局面の数になる。
//! 一致は scripts/cpu/kernel.test.ts で確かめている。片方を直したら、もう片方も直す。
//! 表（駒の動き・点・局面を見分ける乱数）は TypeScript から受け取るので、ここには書かない。
//! 動かすのは 1 つのスレッドだけなので、盤や表は static mut に置く。
#![no_std]
#![allow(static_mut_refs)]

#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

extern "C" {
    /// 時間切れか（1 なら時間切れ）。呼ぶ回数も TypeScript の版とそろえる
    fn is_time_up() -> i32;
}

const WIDTH: i32 = 11;
const CELLS: usize = 143;
const N: i32 = CELLS as i32;
const WALL: i32 = 99;
const PAWN: i32 = 1;
const LANCE: i32 = 2;
const KNIGHT: i32 = 3;
const SILVER: i32 = 4;
const GOLD: i32 = 5;
const BISHOP: i32 = 6;
const ROOK: i32 = 7;
const KING: i32 = 8;
const PROMOTED: i32 = 8;
const DIRECTIONS: [i32; 8] = [-12, -11, -10, -1, 1, 10, 11, 12];

const MATE_SCORE: i32 = 1_000_000;
const PERPETUAL: i32 = 30_000;
const INFINITE: i32 = 1_000_000_000;
const TIME_CHECK_INTERVAL: i32 = 64;
const MAX_PLY: i32 = 64;
const MOVES_PER_PLY: usize = 600;
const HISTORY_LIMIT: i32 = 1 << 14;

/// 添え字を確かめずに読み書きする。添え字は、壁の付いた盤と、決まった大きさの表の中に収まる
macro_rules! at {
    ($array:expr, $index:expr) => {
        *$array.get_unchecked(($index) as usize)
    };
}
macro_rules! put {
    ($array:expr, $index:expr, $value:expr) => {
        *$array.get_unchecked_mut(($index) as usize) = $value
    };
}

// ---- 受け渡し ----

/// TypeScript から値を受け取る場所
const INPUT_SIZE: usize = 60_000;
static mut INPUT: [i32; INPUT_SIZE] = [0; INPUT_SIZE];

#[no_mangle]
pub extern "C" fn input() -> *mut i32 {
    unsafe { INPUT.as_mut_ptr() }
}

struct Reader {
    next: usize,
}
impl Reader {
    unsafe fn take(&mut self) -> i32 {
        let value = INPUT[self.next];
        self.next += 1;
        value
    }
}

// ---- 表 ----

static mut STEPS: [u8; 33] = [0; 33];
static mut SLIDES: [u8; 33] = [0; 33];
static mut LINE: [u8; CELLS * CELLS] = [0; CELLS * CELLS];
static mut PIECE_KEYS: [u64; 33 * CELLS] = [0; 33 * CELLS];
static mut HAND_KEYS: [u64; 2 * 8 * 19] = [0; 2 * 8 * 19];
static mut TURN_KEY: u64 = 0;
static mut REDUCTIONS: [i32; 64 * 64] = [0; 64 * 64];
static mut EXCHANGE: [i32; 16] = [0; 16];
static mut PROMOTION_GAIN: [i32; 16] = [0; 16];
static mut BOARD_VALUES: [i32; 16] = [0; 16];
static mut HAND_VALUES: [i32; 8] = [0; 8];
/// 玉のマス * CELLS + マスで引く点。相手の玉への利き（駒の働きの点を含む）・自玉への利き・自玉と金銀
static mut ATTACK_AT: [i8; CELLS * CELLS] = [0; CELLS * CELLS];
static mut GUARD_AT: [i8; CELLS * CELLS] = [0; CELLS * CELLS];
static mut GENERAL_AT: [i8; CELLS * CELLS] = [0; CELLS * CELLS];
static mut KING_PLACE: [i32; CELLS] = [0; CELLS];
static mut WEAK_SQUARE: i32 = 0;
static mut OPEN_SQUARE: i32 = 0;
static mut TEMPO: i32 = 0;
static mut MAX_SAFE_POSITIONS: i32 = 0;
static mut SQUARES: [u8; 81] = [0; 81];
static mut ROWS: [u8; CELLS] = [0; CELLS];
static mut COLS: [u8; CELLS] = [0; CELLS];

fn key_of(low: i32, high: i32) -> u64 {
    ((high as u32 as u64) << 32) | low as u32 as u64
}

/// input に並べた表を読む。読んだ数を返す（並べた数と違えば、組み合わせが古い）
#[no_mangle]
pub unsafe extern "C" fn load_tables() -> i32 {
    let mut from = Reader { next: 0 };
    for value in STEPS.iter_mut() {
        *value = from.take() as u8;
    }
    for value in SLIDES.iter_mut() {
        *value = from.take() as u8;
    }
    for value in LINE.iter_mut() {
        *value = from.take() as u8;
    }
    for value in PIECE_KEYS.iter_mut() {
        *value = key_of(from.take(), from.take());
    }
    for value in HAND_KEYS.iter_mut() {
        *value = key_of(from.take(), from.take());
    }
    TURN_KEY = key_of(from.take(), from.take());
    for value in REDUCTIONS.iter_mut() {
        *value = from.take();
    }
    for value in EXCHANGE.iter_mut() {
        *value = from.take();
    }
    for value in PROMOTION_GAIN.iter_mut() {
        *value = from.take();
    }
    for value in BOARD_VALUES.iter_mut() {
        *value = from.take();
    }
    for value in HAND_VALUES.iter_mut() {
        *value = from.take();
    }
    for value in KING_PLACE.iter_mut() {
        *value = from.take();
    }
    let mut attack = [0i32; 9];
    let mut guard = [0i32; 9];
    let mut general = [0i32; 9];
    for near in [&mut attack, &mut guard, &mut general] {
        for value in near.iter_mut() {
            *value = from.take();
        }
    }
    let mobility = from.take();
    WEAK_SQUARE = from.take();
    OPEN_SQUARE = from.take();
    TEMPO = from.take();
    MAX_SAFE_POSITIONS = from.take();

    for i in 0..81 {
        let sq = (i / 9 + 2) * WIDTH as usize + i % 9 + 1;
        SQUARES[i] = sq as u8;
        ROWS[sq] = (i / 9) as u8;
        COLS[sq] = (i % 9) as u8;
    }
    // 玉がいないとき（マス 0）の距離は 0 とみなす
    for a in 0..CELLS {
        for b in 0..CELLS {
            let is_inside = SQUARES.contains(&(a as u8)) && SQUARES.contains(&(b as u8));
            let distance = if is_inside {
                let row = (ROWS[a] as i32 - ROWS[b] as i32).abs();
                row.max((COLS[a] as i32 - COLS[b] as i32).abs()) as usize
            } else {
                0
            };
            ATTACK_AT[a * CELLS + b] = (mobility + attack[distance]) as i8;
            GUARD_AT[a * CELLS + b] = guard[distance] as i8;
            GENERAL_AT[a * CELLS + b] = general[distance] as i8;
        }
    }
    from.next as i32
}

// ---- 盤 ----

static mut BOARD: [i8; CELLS] = [WALL as i8; CELLS];
/// 側（先手 0・後手 1）* 8 + 駒の番号
static mut HANDS: [u8; 16] = [0; 16];
static mut KINGS: [i32; 2] = [0; 2];
/// 手番。先手 1・後手 -1
static mut TURN: i32 = 1;
static mut KEY: u64 = 0;
static mut CAPTURED: [i8; 256] = [0; 256];
static mut MADE: usize = 0;

/// 手は 1 つの整数で表す: 元のマス | 先のマス << 8 | 成り << 16 | 打つ駒 << 17
const PROMOTION: i32 = 65536;
#[inline(always)]
fn from_of(m: i32) -> i32 {
    m & 255
}
#[inline(always)]
fn to_of(m: i32) -> i32 {
    (m >> 8) & 255
}
#[inline(always)]
fn is_promotion(m: i32) -> bool {
    m & PROMOTION != 0
}
#[inline(always)]
fn drop_of(m: i32) -> i32 {
    m >> 17
}

#[inline(always)]
unsafe fn cell(sq: i32) -> i32 {
    at!(BOARD, sq) as i32
}
#[inline(always)]
unsafe fn steps_of(code: i32) -> i32 {
    at!(STEPS, code + 16) as i32
}
#[inline(always)]
unsafe fn slides_of(code: i32) -> i32 {
    at!(SLIDES, code + 16) as i32
}
#[inline(always)]
fn side_index(turn: i32) -> i32 {
    if turn == 1 {
        0
    } else {
        1
    }
}

#[inline(always)]
unsafe fn place(sq: i32, code: i32) {
    put!(BOARD, sq, code as i8);
    KEY ^= at!(PIECE_KEYS, (code + 16) * N + sq);
    if code == KING {
        KINGS[0] = sq;
    } else if code == -KING {
        KINGS[1] = sq;
    }
}
#[inline(always)]
unsafe fn lift(sq: i32) {
    KEY ^= at!(PIECE_KEYS, (cell(sq) + 16) * N + sq);
    put!(BOARD, sq, 0);
}
#[inline(always)]
unsafe fn add_hand(side: i32, kind: i32, count: i32) {
    let index = side * 8 + kind;
    let held = at!(HANDS, index) as i32;
    KEY ^= at!(HAND_KEYS, index * 19 + held) ^ at!(HAND_KEYS, index * 19 + held + count);
    put!(HANDS, index, (held + count) as u8);
}
#[inline(always)]
unsafe fn switch_turn() {
    TURN = -TURN;
    KEY ^= TURN_KEY;
}

#[no_mangle]
pub unsafe extern "C" fn make(m: i32) {
    let to = to_of(m);
    let side = side_index(TURN);
    let drop = drop_of(m);
    if drop != 0 {
        add_hand(side, drop, -1);
        place(to, drop * TURN);
    } else {
        let from = from_of(m);
        let code = cell(from);
        let captured = cell(to);
        put!(CAPTURED, MADE, captured as i8);
        if captured != 0 {
            lift(to);
            add_hand(side, captured.abs() & 7, 1);
        }
        lift(from);
        place(to, if is_promotion(m) { code + PROMOTED * TURN } else { code });
    }
    MADE += 1;
    switch_turn();
}

#[no_mangle]
pub unsafe extern "C" fn unmake(m: i32) {
    switch_turn();
    MADE -= 1;
    let to = to_of(m);
    let side = side_index(TURN);
    let drop = drop_of(m);
    let code = cell(to);
    lift(to);
    if drop != 0 {
        add_hand(side, drop, 1);
        return;
    }
    let captured = at!(CAPTURED, MADE) as i32;
    place(from_of(m), if is_promotion(m) { code - PROMOTED * TURN } else { code });
    if captured != 0 {
        place(to, captured);
        add_hand(side, captured.abs() & 7, -1);
    }
}

/// by の側の駒が sq に利いているか
unsafe fn is_attacked(sq: i32, by: i32) -> bool {
    for d in 0..8 {
        let step = at!(DIRECTIONS, d);
        let back = 1 << (7 - d);
        let mut to = sq + step;
        let mut code = cell(to);
        if code != 0 {
            if code != WALL && code * by > 0 && (steps_of(code) | slides_of(code)) & back != 0 {
                return true;
            }
            continue;
        }
        while code == 0 {
            to += step;
            code = cell(to);
        }
        if code != WALL && code * by > 0 && slides_of(code) & back != 0 {
            return true;
        }
    }
    let knight = KNIGHT * by;
    let behind = sq + 2 * WIDTH * by;
    cell(behind - 1) == knight || cell(behind + 1) == knight
}

unsafe fn is_checked(side: i32) -> bool {
    let king = at!(KINGS, side_index(side));
    king != 0 && is_attacked(king, -side)
}

/// 指すと王手になるか。指す前に調べる
unsafe fn gives_check(m: i32) -> bool {
    let king = at!(KINGS, side_index(-TURN));
    if king == 0 {
        return false;
    }
    let to = to_of(m);
    let from = from_of(m);
    let drop = drop_of(m);
    let kind = if drop != 0 {
        drop
    } else {
        cell(from).abs() + if is_promotion(m) { PROMOTED } else { 0 }
    };
    let code = kind * TURN;
    if kind == KNIGHT {
        let ahead = to - 2 * WIDTH * TURN;
        if ahead - 1 == king || ahead + 1 == king {
            return true;
        }
    }
    let direction = at!(LINE, to * N + king) as i32;
    if direction != 0 {
        let bit = 1 << (direction - 1);
        let step = at!(DIRECTIONS, direction - 1);
        if to + step == king {
            if (steps_of(code) | slides_of(code)) & bit != 0 {
                return true;
            }
        } else if slides_of(code) & bit != 0 {
            let mut sq = to + step;
            while cell(sq) == 0 || sq == from {
                sq += step;
            }
            if sq == king {
                return true;
            }
        }
    }
    if drop != 0 {
        return false;
    }
    // 動いた駒の後ろから、飛び道具が利く
    let line = at!(LINE, king * N + from) as i32;
    if line == 0 || line == at!(LINE, king * N + to) as i32 {
        return false;
    }
    let step = at!(DIRECTIONS, line - 1);
    let mut sq = king + step;
    while sq == from || (cell(sq) == 0 && sq != to) {
        sq += step;
    }
    let behind = cell(sq);
    sq != to
        && behind != WALL
        && behind * TURN > 0
        && sq != king + step
        && slides_of(behind) & (1 << (8 - line)) != 0
}

// ---- 手を並べる ----

static mut MOVES: [i32; (MAX_PLY as usize + 2) * MOVES_PER_PLY] =
    [0; (MAX_PLY as usize + 2) * MOVES_PER_PLY];
static mut ORDERS: [i32; (MAX_PLY as usize + 2) * MOVES_PER_PLY] =
    [0; (MAX_PLY as usize + 2) * MOVES_PER_PLY];

/// すべて
const ALL: u8 = 0;
/// 成らない得のない手を省く
const USEFUL: u8 = 1;
/// 駒を取る手と、歩・角・飛の成り
const CAPTURES: u8 = 2;

#[inline(always)]
fn start_of(ply: i32) -> usize {
    ply as usize * MOVES_PER_PLY
}

#[inline(always)]
unsafe fn add_move<const KIND: u8>(end: usize, from: i32, to: i32, kind: i32) -> usize {
    let target = cell(to);
    if target == WALL || target * TURN > 0 {
        return end;
    }
    let mut end = end;
    let (row, from_row) = (at!(ROWS, to) as i32, at!(ROWS, from) as i32);
    let (last, first) = if TURN == 1 { (row, from_row) } else { (8 - row, 8 - from_row) };
    let can_promote = kind < KING && kind != GOLD && (last <= 2 || first <= 2);
    let is_major = kind == PAWN || kind == BISHOP || kind == ROOK;
    if KIND == CAPTURES && target == 0 && !(can_promote && is_major) {
        return end;
    }
    if can_promote {
        put!(MOVES, end, from | (to << 8) | PROMOTION);
        end += 1;
        if KIND != ALL && (is_major || (kind == LANCE && last == 1)) {
            return end;
        }
        if ((kind == PAWN || kind == LANCE) && last == 0) || (kind == KNIGHT && last <= 1) {
            return end;
        }
    }
    put!(MOVES, end, from | (to << 8));
    end + 1
}

/// 手番側の手を start から並べ、終わりの位置を返す。自玉が取られる手も混ざる
unsafe fn generate<const KIND: u8>(start: usize) -> usize {
    let mut end = start;
    let turn = TURN;
    for i in 0..81 {
        let from = at!(SQUARES, i) as i32;
        let code = cell(from);
        let kind = code * turn;
        if kind <= 0 {
            continue;
        }
        if kind == KNIGHT {
            let ahead = from - 2 * WIDTH * turn;
            end = add_move::<KIND>(end, from, ahead - 1, kind);
            end = add_move::<KIND>(end, from, ahead + 1, kind);
            continue;
        }
        let steps = steps_of(code);
        let slides = slides_of(code);
        let mut rest = steps | slides;
        while rest != 0 {
            let d = rest.trailing_zeros() as i32;
            rest &= rest - 1;
            let step = at!(DIRECTIONS, d);
            let mut to = from + step;
            if slides & (1 << d) != 0 {
                while cell(to) == 0 {
                    end = add_move::<KIND>(end, from, to, kind);
                    to += step;
                }
            }
            end = add_move::<KIND>(end, from, to, kind);
        }
    }
    if KIND == CAPTURES {
        end
    } else {
        add_drops(end)
    }
}

unsafe fn add_drops(start: usize) -> usize {
    let turn = TURN;
    let hand = side_index(turn) * 8;
    let mut kinds = 0;
    for kind in PAWN..=ROOK {
        if at!(HANDS, hand + kind) != 0 {
            kinds |= 1 << kind;
        }
    }
    if kinds == 0 {
        return start;
    }
    // 王手されているときは、合駒になるマスだけ
    let mut blocks = [0u8; 8];
    let mut count = 0;
    let mut in_check = false;
    let king = at!(KINGS, side_index(turn));
    if king != 0 {
        for d in 0..8 {
            let step = at!(DIRECTIONS, d);
            let mut between = [0u8; 8];
            let mut length = 0;
            let mut sq = king + step;
            while cell(sq) == 0 {
                put!(between, length, sq as u8);
                length += 1;
                sq += step;
            }
            let code = cell(sq);
            if code == WALL || code * turn > 0 {
                continue;
            }
            let reach = if length == 0 { steps_of(code) | slides_of(code) } else { slides_of(code) };
            if reach & (1 << (7 - d)) == 0 {
                continue;
            }
            // 両王手は、合駒では防げない
            if in_check {
                return start;
            }
            in_check = true;
            blocks = between;
            count = length;
        }
        let ahead = king - 2 * WIDTH * turn;
        let knight = -KNIGHT * turn;
        if cell(ahead - 1) == knight || cell(ahead + 1) == knight || (in_check && count == 0) {
            return start;
        }
    }
    let mut pawn_columns = 0;
    for i in 0..81 {
        let sq = at!(SQUARES, i);
        if cell(sq as i32) == PAWN * turn {
            pawn_columns |= 1 << at!(COLS, sq);
        }
    }
    let targets: &[u8] = if in_check { blocks.get_unchecked(..count) } else { &SQUARES };
    let mut end = start;
    for &square in targets {
        let to = square as i32;
        if cell(to) != 0 {
            continue;
        }
        let row = at!(ROWS, to) as i32;
        let last = if turn == 1 { row } else { 8 - row };
        let mut usable: i32 = kinds;
        if last == 0 {
            usable &= !(1 << PAWN | 1 << LANCE | 1 << KNIGHT);
        } else if last == 1 {
            usable &= !(1 << KNIGHT);
        }
        if pawn_columns & (1 << at!(COLS, to)) != 0 {
            usable &= !(1 << PAWN);
        }
        while usable != 0 {
            let kind = usable.trailing_zeros() as i32;
            usable &= usable - 1;
            put!(MOVES, end, (to << 8) | (kind << 17));
            end += 1;
        }
    }
    end
}

/// 指した直後の局面で、その手が反則だったか（自玉が取られる手と、打ち歩詰め）
unsafe fn was_illegal(m: i32, start: usize) -> bool {
    is_checked(-TURN) || (drop_of(m) == PAWN && is_checked(TURN) && !has_reply(start))
}

unsafe fn has_reply(start: usize) -> bool {
    let end = generate::<USEFUL>(start);
    for i in start..end {
        let m = at!(MOVES, i);
        make(m);
        let is_legal = !is_checked(-TURN);
        unmake(m);
        if is_legal {
            return true;
        }
    }
    false
}

// ---- 点の付け方 ----

/// 手番側から見た点
unsafe fn evaluate() -> i32 {
    let [sente_king, gote_king] = KINGS;
    // 先手・後手の利きの数
    let mut attacks = [[0u8; CELLS]; 2];
    let mut score = 0;
    for kind in PAWN..=ROOK {
        score += (at!(HANDS, kind) as i32 - at!(HANDS, 8 + kind) as i32) * at!(HAND_VALUES, kind);
    }
    for i in 0..81 {
        let from = at!(SQUARES, i) as i32;
        let code = cell(from);
        if code == 0 {
            continue;
        }
        let side = if code > 0 { 1 } else { -1 };
        let kind = code * side;
        let (own, other, map) = if side == 1 {
            (sente_king, gote_king, 0)
        } else {
            (gote_king, sente_king, 1)
        };
        let map = attacks.get_unchecked_mut(map as usize);
        let mut value = at!(BOARD_VALUES, kind);
        let is_general = kind == GOLD || kind == SILVER || (kind > 8 && kind < 13);
        if is_general && own != 0 {
            value += at!(GENERAL_AT, own * N + from) as i32;
        }
        if kind == KING {
            value += at!(KING_PLACE, if side == 1 { from } else { 142 - from });
        } else if kind == KNIGHT {
            let ahead = from - 2 * WIDTH * side;
            for to in [ahead - 1, ahead + 1] {
                if cell(to) != WALL {
                    *map.get_unchecked_mut(to as usize) += 1;
                    value += at!(ATTACK_AT, other * N + to) as i32 + at!(GUARD_AT, own * N + to) as i32;
                }
            }
        } else {
            let slides = slides_of(code);
            let mut rest = steps_of(code) | slides;
            while rest != 0 {
                let d = rest.trailing_zeros() as i32;
                rest &= rest - 1;
                let step = at!(DIRECTIONS, d);
                let can_slide = slides & (1 << d) != 0;
                let mut to = from;
                loop {
                    to += step;
                    let target = cell(to);
                    if target == WALL {
                        break;
                    }
                    *map.get_unchecked_mut(to as usize) += 1;
                    value += at!(ATTACK_AT, other * N + to) as i32 + at!(GUARD_AT, own * N + to) as i32;
                    if !can_slide || target != 0 {
                        break;
                    }
                }
            }
        }
        score += value * side;
    }
    if sente_king != 0 {
        score -= danger(sente_king, &attacks[0], &attacks[1], 1);
    }
    if gote_king != 0 {
        score += danger(gote_king, &attacks[1], &attacks[0], -1);
    }
    score * TURN + TEMPO
}

/// 玉の隣の 8 マスの危なさ
unsafe fn danger(king: i32, own: &[u8; CELLS], other: &[u8; CELLS], side: i32) -> i32 {
    let mut total = 0;
    for step in DIRECTIONS {
        let sq = king + step;
        let code = cell(sq);
        if code == WALL || at!(other, sq) == 0 {
            continue;
        }
        if at!(other, sq) > at!(own, sq) {
            total += WEAK_SQUARE;
        }
        if code * side <= 0 {
            total += OPEN_SQUARE;
        }
    }
    total + total * total / 256
}

// ---- 取り合いの損得 ----

/// sq に取りに行ける駒の点。安い順に並べる
struct Attackers {
    values: [i32; 40],
    count: usize,
}
impl Attackers {
    #[inline(always)]
    unsafe fn add(&mut self, value: i32) {
        let mut i = self.count;
        while i > 0 && at!(self.values, i - 1) > value {
            put!(self.values, i, at!(self.values, i - 1));
            i -= 1;
        }
        put!(self.values, i, value);
        self.count += 1;
    }
}

/// m で始まる取り合いの損得。取り返しは、いつやめてもよい
unsafe fn exchange_gain(m: i32) -> i32 {
    let to = to_of(m);
    let from = from_of(m);
    let drop = drop_of(m);
    let mut mover = if drop != 0 { drop } else { cell(from).abs() };
    let mut gain = at!(EXCHANGE, cell(to).abs());
    if is_promotion(m) {
        gain += at!(PROMOTION_GAIN, mover);
        mover += PROMOTED;
    }
    let mut mine = Attackers { values: [0; 40], count: 0 };
    let mut theirs = Attackers { values: [0; 40], count: 0 };
    for d in 0..8 {
        let step = at!(DIRECTIONS, d);
        let back = 1 << (7 - d);
        let mut sq = to + step;
        let mut is_near = true;
        loop {
            let code = cell(sq);
            if code == WALL {
                break;
            }
            if code != 0 && sq != from {
                let reach = if is_near { steps_of(code) | slides_of(code) } else { slides_of(code) };
                if reach & back == 0 {
                    break;
                }
                let value = at!(EXCHANGE, code.abs());
                if code * TURN > 0 {
                    mine.add(value);
                } else {
                    theirs.add(value);
                }
            }
            is_near = false;
            sq += step;
        }
    }
    for side in [1, -1] {
        let behind = to + 2 * WIDTH * side;
        for sq in [behind - 1, behind + 1] {
            if sq != from && cell(sq) == KNIGHT * side {
                let value = at!(EXCHANGE, KNIGHT);
                if side == TURN {
                    mine.add(value);
                } else {
                    theirs.add(value);
                }
            }
        }
    }
    // 相手と自分が交互に、安い駒から取る。取られる駒の点を並べ、後ろから損得を決める
    let mut values = [0i32; 80];
    let mut length = 0;
    let mut value = at!(EXCHANGE, mover);
    loop {
        let side = if length % 2 == 0 { &theirs } else { &mine };
        let i = length / 2;
        if i >= side.count {
            break;
        }
        put!(values, length, value);
        value = at!(side.values, i);
        length += 1;
    }
    let mut result = 0;
    while length > 0 {
        length -= 1;
        result = (at!(values, length) - result).max(0);
    }
    gain - result
}

// ---- 読んだ局面の表 ----

/// 探索と詰みの読みで、同じ場所を使う。tag の上の 16 桁が GENERATION と違えば、空とみなす
#[derive(Clone, Copy)]
struct Entry {
    /// 探索: 見分ける値の上半分。詰み: 下半分
    a: i32,
    /// 探索: いちばんよい手。詰み: 見分ける値の上半分
    b: i32,
    /// 探索: 点。詰み: 詰まないと分かった手数
    c: i32,
    /// GENERATION << 16 | 千日手で決まったか << 10 | 点の種類 << 8 | 深さ
    tag: u32,
}
const TABLE_SIZE: usize = 1 << 19;
static mut TABLE: [Entry; TABLE_SIZE] = [Entry { a: 0, b: 0, c: 0, tag: 0 }; TABLE_SIZE];
static mut GENERATION: u32 = 0;

const EXACT: u32 = 1;
const LOWER: u32 = 2;
const UPPER: u32 = 3;

unsafe fn clear_table() {
    GENERATION += 1;
    if GENERATION > 0xffff {
        for entry in TABLE.iter_mut() {
            entry.tag = 0;
        }
        GENERATION = 1;
    }
}

// ---- 探索 ----

static mut KILLERS: [i32; (MAX_PLY as usize + 2) * 2] = [0; (MAX_PLY as usize + 2) * 2];
/// 静かな手を試す順の点。駒と先のマスで引く
static mut HISTORY: [i32; 33 * CELLS] = [0; 33 * CELLS];
/// 対局の始めから、いま読んでいる局面までの、見分ける値と王手の有無
static mut PAST_KEYS: [u64; 160] = [0; 160];
static mut PAST_CHECKS: [bool; 160] = [false; 160];
static mut ROOT_INDEX: i32 = 0;
static mut NODES: i32 = 0;
static mut MAX_NODES: i32 = 0;
static mut MAX_DEPTH: i32 = 1;
static mut IS_LATE: bool = false;
static mut CAN_STOP: bool = false;
/// 上限か時間切れで、読むのをやめたか。立っていれば、返した点は使えない
static mut IS_STOPPED: bool = false;
/// 千日手で点が決まった回数
static mut CYCLES: i32 = 0;

/// input に並べた局面を読む
unsafe fn read_board(from: &mut Reader) {
    for value in BOARD.iter_mut() {
        *value = from.take() as i8;
    }
    for value in HANDS.iter_mut() {
        *value = from.take() as u8;
    }
    KINGS = [from.take(), from.take()];
    TURN = from.take();
    KEY = key_of(from.take(), from.take());
    MADE = 0;
}

/// 探索を始める。input に、局面と、これまでの局面（数・見分ける値・王手の有無）を並べておく
#[no_mangle]
pub unsafe extern "C" fn begin_search(max_nodes: i32) {
    let mut from = Reader { next: 0 };
    read_board(&mut from);
    ROOT_INDEX = from.take();
    for i in 0..ROOT_INDEX as usize {
        PAST_KEYS[i] = key_of(from.take(), from.take());
        PAST_CHECKS[i] = from.take() != 0;
    }
    remember(0, is_checked(TURN));
    clear_table();
    KILLERS = [0; (MAX_PLY as usize + 2) * 2];
    HISTORY = [0; 33 * CELLS];
    NODES = 0;
    MAX_NODES = max_nodes;
    MAX_DEPTH = 1;
    IS_LATE = false;
    CAN_STOP = false;
    IS_STOPPED = false;
    CYCLES = 0;
}

#[no_mangle]
pub unsafe extern "C" fn set_depth(depth: i32) {
    MAX_DEPTH = depth;
}
#[no_mangle]
pub unsafe extern "C" fn allow_stop() {
    CAN_STOP = true;
}
#[no_mangle]
pub unsafe extern "C" fn nodes() -> i32 {
    NODES
}
#[no_mangle]
pub unsafe extern "C" fn is_late() -> i32 {
    IS_LATE as i32
}
#[no_mangle]
pub unsafe extern "C" fn is_stopped() -> i32 {
    IS_STOPPED as i32
}

/// 最初の手を指した後の局面を読む
#[no_mangle]
pub unsafe extern "C" fn read(depth: i32, alpha: i32, beta: i32, in_check: i32) -> i32 {
    negamax(depth, alpha, beta, 1, in_check != 0, true)
}

/// 局面を 1 つ数える。読むのをやめるなら true
#[inline(always)]
unsafe fn count_node() -> bool {
    NODES += 1;
    if NODES % TIME_CHECK_INTERVAL == 1 && is_time_up() != 0 {
        IS_LATE = true;
    }
    if CAN_STOP && (IS_LATE || NODES > MAX_NODES) {
        IS_STOPPED = true;
    }
    IS_STOPPED
}

/// 同じ局面に戻ったときの、手番側の点
unsafe fn cycle_score(index: i32, in_check: bool) -> Option<i32> {
    let mut mine = true;
    let mut theirs = in_check;
    let mut i = index - 2;
    while i >= 0 {
        mine = mine && at!(PAST_CHECKS, i + 1);
        if i + 2 != index {
            theirs = theirs && at!(PAST_CHECKS, i + 2);
        }
        if at!(PAST_KEYS, i) == KEY {
            return Some(if theirs && !mine {
                PERPETUAL
            } else if mine && !theirs {
                -PERPETUAL
            } else {
                0
            });
        }
        i -= 2;
    }
    None
}

#[inline(always)]
unsafe fn remember(ply: i32, in_check: bool) {
    put!(PAST_KEYS, ROOT_INDEX + ply, KEY);
    put!(PAST_CHECKS, ROOT_INDEX + ply, in_check);
}

/// 点の高い手を start の位置へ持ってくる
#[inline(always)]
unsafe fn select_best(start: usize, end: usize) -> i32 {
    let mut best = start;
    let mut best_order = at!(ORDERS, start);
    for i in start + 1..end {
        let order = at!(ORDERS, i);
        if order > best_order {
            best = i;
            best_order = order;
        }
    }
    let m = at!(MOVES, best);
    put!(MOVES, best, at!(MOVES, start));
    put!(MOVES, start, m);
    put!(ORDERS, best, at!(ORDERS, start));
    put!(ORDERS, start, best_order);
    m
}

#[inline(always)]
unsafe fn history_key(m: i32) -> i32 {
    let drop = drop_of(m);
    let kind = if drop != 0 { drop } else { cell(from_of(m)).abs() };
    (kind * TURN + 16) * N + to_of(m)
}

#[inline(always)]
unsafe fn reward(key: i32, bonus: i32) {
    let value = at!(HISTORY, key);
    put!(HISTORY, key, value + bonus - value * bonus.abs() / HISTORY_LIMIT);
}

/// 指せる手が 1 つだけか
unsafe fn has_one_reply(start: usize, end: usize, ply: i32) -> bool {
    let mut count = 0;
    for i in start..end {
        let m = at!(MOVES, i);
        make(m);
        if !was_illegal(m, start_of(ply + 1)) {
            count += 1;
        }
        unmake(m);
        if count == 2 {
            break;
        }
    }
    count == 1
}

/// 駒の取り合いが終わるまで読む
unsafe fn quiesce(alpha_start: i32, beta: i32, ply: i32, in_check: bool) -> i32 {
    if count_node() {
        return 0;
    }
    if ply >= MAX_PLY {
        return evaluate();
    }
    let mut alpha = alpha_start;
    let mut best = -(MATE_SCORE - ply);
    let mut stand = 0;
    if !in_check {
        stand = evaluate();
        if stand >= beta {
            return stand;
        }
        best = stand;
        alpha = alpha.max(stand);
    }
    let start = start_of(ply);
    let end = if in_check { generate::<USEFUL>(start) } else { generate::<CAPTURES>(start) };
    for i in start..end {
        let m = at!(MOVES, i);
        let target = cell(to_of(m)).abs();
        let order = if target != 0 {
            // 取る駒の点の 8 倍から、動かす駒の点の 8 分の 1 を引き、端数を捨てる
            (at!(EXCHANGE, target) * 64 - at!(EXCHANGE, cell(from_of(m)).abs())) / 8
        } else if is_promotion(m) {
            at!(PROMOTION_GAIN, cell(from_of(m)).abs())
        } else {
            at!(HISTORY, history_key(m)) - 100_000
        };
        put!(ORDERS, i, order);
    }
    for i in start..end {
        let m = select_best(i, end);
        if !in_check {
            let mut gain = at!(EXCHANGE, cell(to_of(m)).abs());
            if is_promotion(m) {
                gain += at!(PROMOTION_GAIN, cell(from_of(m)).abs());
            }
            // 取っても届かない手と、取り返されて損をする手は読まない
            if stand + gain + 150 <= alpha || exchange_gain(m) < 0 {
                continue;
            }
        }
        let check = gives_check(m);
        make(m);
        if was_illegal(m, start_of(ply + 1)) {
            unmake(m);
            continue;
        }
        let score = -quiesce(-beta, -alpha, ply + 1, check);
        unmake(m);
        if IS_STOPPED {
            return 0;
        }
        if score > best {
            best = score;
            alpha = alpha.max(score);
            if alpha >= beta {
                break;
            }
        }
    }
    best
}

unsafe fn negamax(
    depth: i32,
    alpha_start: i32,
    beta_start: i32,
    ply: i32,
    in_check: bool,
    can_pass: bool,
) -> i32 {
    if let Some(score) = cycle_score(ROOT_INDEX + ply, in_check) {
        CYCLES += 1;
        return score;
    }
    if depth <= 0 {
        return quiesce(alpha_start, beta_start, ply, in_check);
    }
    if count_node() {
        return 0;
    }
    if ply >= MAX_PLY {
        return evaluate();
    }
    remember(ply, in_check);
    // すでに見つけた詰みより短くならないなら、読まない
    let mut alpha = alpha_start.max(-(MATE_SCORE - ply));
    let beta = beta_start.min(MATE_SCORE - ply - 1);
    if alpha >= beta {
        return alpha;
    }

    let is_pv = beta - alpha > 1;
    let key = KEY;
    let slot = key as usize & (TABLE_SIZE - 1);
    let high = (key >> 32) as i32;
    let cycles_before = CYCLES;
    let mut table_best = 0;
    let entry = at!(TABLE, slot);
    if entry.tag >> 16 == GENERATION && entry.a == high {
        table_best = entry.b;
        if !is_pv && (entry.tag & 0xff) as i32 >= depth {
            let mut score = entry.c;
            if score > MATE_SCORE / 2 {
                score -= ply;
            } else if score < -MATE_SCORE / 2 {
                score += ply;
            }
            let kind = (entry.tag >> 8) & 3;
            if kind == EXACT || (if kind == LOWER { score >= beta } else { score <= alpha }) {
                CYCLES += ((entry.tag >> 10) & 1) as i32;
                return score;
            }
        }
    }

    let stand = if in_check { -INFINITE } else { evaluate() };
    if !is_pv && !in_check && beta.abs() < MATE_SCORE / 2 {
        // 十分に勝っているので、浅い読みでは覆らない
        if depth <= 4 && stand - 130 * depth >= beta {
            return stand;
        }
        // 1 手パスしても勝っているなら、指せばもっとよい
        if can_pass && depth >= 3 && stand >= beta {
            switch_turn();
            let reduced = depth - 3 - depth / 4;
            let score = -negamax(reduced, -beta, -beta + 1, ply + 1, false, false);
            switch_turn();
            if IS_STOPPED {
                return 0;
            }
            if score >= beta {
                return if score > MATE_SCORE / 2 { beta } else { score };
            }
        }
    }

    let start = start_of(ply);
    let end = generate::<USEFUL>(start);
    let killers = [at!(KILLERS, ply * 2), at!(KILLERS, ply * 2 + 1)];
    for i in start..end {
        let m = at!(MOVES, i);
        let order = if m == table_best {
            1 << 30
        } else if cell(to_of(m)) != 0 || is_promotion(m) {
            let gain = exchange_gain(m);
            if gain >= 0 {
                1_000_000 + gain
            } else {
                gain - 100_000
            }
        } else if m == killers[0] {
            900_000
        } else if m == killers[1] {
            800_000
        } else {
            at!(HISTORY, history_key(m))
        };
        put!(ORDERS, i, order);
    }

    let extends_reply = in_check && has_one_reply(start, end, ply);
    let mut best = -INFINITE;
    let mut best_move = 0;
    let mut searched = 0;
    for i in start..end {
        let m = select_best(i, end);
        let order = at!(ORDERS, i);
        let is_quiet = cell(to_of(m)) == 0 && !is_promotion(m);
        let check = gives_check(m);
        let can_skip = searched > 0 && !in_check && !check && best > -MATE_SCORE / 2;
        if can_skip && is_quiet && !is_pv && depth <= 4 {
            if searched >= 6 + depth * depth * 3 || stand + 120 + 130 * depth <= alpha {
                continue;
            }
        }
        if can_skip && depth <= 3 && order < -100_000 {
            continue;
        }
        // ただで取られる所へ打つ・動かす手は、浅い読みでは試さない
        if can_skip && is_quiet && depth <= 3 && exchange_gain(m) < 0 {
            continue;
        }
        let key_of_move = history_key(m);
        let extends_check = check && exchange_gain(m) >= 0;
        make(m);
        if was_illegal(m, start_of(ply + 1)) {
            unmake(m);
            continue;
        }
        searched += 1;
        let extends = (extends_check || extends_reply) && ply < MAX_DEPTH * 2;
        let next = depth - 1 + extends as i32;
        let mut score;
        if searched == 1 {
            score = -negamax(next, -beta, -alpha, ply + 1, check, true);
        } else {
            let mut reduction = 0;
            if depth >= 3 && searched > 3 && is_quiet && !check {
                reduction = at!(REDUCTIONS, depth.min(63) * 64 + searched.min(63));
                if is_pv || in_check {
                    reduction -= 1;
                }
                if order >= 800_000 || at!(HISTORY, key_of_move) > HISTORY_LIMIT / 4 {
                    reduction -= 1;
                }
                reduction = reduction.min(next - 1).max(0);
            }
            score = -negamax(next - reduction, -alpha - 1, -alpha, ply + 1, check, true);
            if !IS_STOPPED && score > alpha && reduction > 0 {
                score = -negamax(next, -alpha - 1, -alpha, ply + 1, check, true);
            }
            if !IS_STOPPED && score > alpha && score < beta {
                score = -negamax(next, -beta, -alpha, ply + 1, check, true);
            }
        }
        unmake(m);
        if IS_STOPPED {
            return 0;
        }
        if score > best {
            best = score;
            best_move = m;
            alpha = alpha.max(score);
            if alpha >= beta {
                if is_quiet {
                    if at!(KILLERS, ply * 2) != m {
                        put!(KILLERS, ply * 2 + 1, at!(KILLERS, ply * 2));
                        put!(KILLERS, ply * 2, m);
                    }
                    let bonus = (depth * depth * 16).min(1200);
                    reward(key_of_move, bonus);
                    for j in start..i {
                        let tried = at!(MOVES, j);
                        if cell(to_of(tried)) == 0 && !is_promotion(tried) {
                            reward(history_key(tried), -bonus);
                        }
                    }
                }
                break;
            }
        }
    }
    if searched == 0 {
        return -(MATE_SCORE - ply);
    }

    let kind = if best >= beta {
        LOWER
    } else if best > alpha_start {
        EXACT
    } else {
        UPPER
    };
    let by_cycle = (CYCLES > cycles_before) as u32;
    let score = if best > MATE_SCORE / 2 {
        best + ply
    } else if best < -MATE_SCORE / 2 {
        best - ply
    } else {
        best
    };
    let tag = GENERATION << 16 | by_cycle << 10 | kind << 8 | depth as u32;
    put!(TABLE, slot, Entry { a: high, b: best_move, c: score, tag });
    best
}

// ---- 短い詰み ----

const MATE_PLIES: usize = 32;
/// ply ごとの、詰みまでの手順
static mut LINES: [[i32; MATE_PLIES + 2]; MATE_PLIES + 2] = [[0; MATE_PLIES + 2]; MATE_PLIES + 2];
/// 詰まないと分かって、表に覚えた局面の数
static mut SAFE_POSITIONS: i32 = 0;
/// 詰みがない印
const NO_MATE: i32 = -1;

#[no_mangle]
pub extern "C" fn mate_line() -> *const i32 {
    unsafe { LINES.as_ptr() as *const i32 }
}

/// 表の中の、この局面の場所。なければ、空いている場所
unsafe fn mate_slot() -> usize {
    let (low, high) = (KEY as i32, (KEY >> 32) as i32);
    let mut slot = KEY as usize & (TABLE_SIZE - 1);
    loop {
        let entry = at!(TABLE, slot);
        if entry.tag >> 16 != GENERATION || (entry.a == low && entry.b == high) {
            return slot;
        }
        slot = (slot + 1) & (TABLE_SIZE - 1);
    }
}

/// m に続けて、1 つ先の手順をつなぐ
unsafe fn join_line(ply: usize, m: i32, length: i32) {
    LINES[ply][0] = m;
    for i in 0..length as usize {
        LINES[ply][i + 1] = LINES[ply + 1][i];
    }
}

/// 攻める側の番で、rest 手以内に詰む手順の長さ
unsafe fn attack(rest: i32, ply: i32) -> i32 {
    let start = start_of(ply);
    let end = generate::<ALL>(start);
    for i in start..end {
        let m = at!(MOVES, i);
        if !gives_check(m) {
            continue;
        }
        make(m);
        let length = if was_illegal(m, start_of(ply + 1)) {
            NO_MATE
        } else {
            defend(rest - 1, ply + 1)
        };
        unmake(m);
        if IS_STOPPED {
            return NO_MATE;
        }
        if length != NO_MATE {
            join_line(ply as usize, m, length);
            return length + 1;
        }
    }
    NO_MATE
}

/// 王手された側の番で、どう受けても rest 手以内に詰むなら、いちばん長い手順の長さ
unsafe fn defend(rest: i32, ply: i32) -> i32 {
    NODES += 1;
    if NODES > MAX_NODES || (NODES % TIME_CHECK_INTERVAL == 1 && is_time_up() != 0) {
        IS_STOPPED = true;
        return NO_MATE;
    }
    // rest 手以内には詰まないと分かっている局面
    let known = at!(TABLE, mate_slot());
    if known.tag >> 16 == GENERATION && known.c >= rest {
        return NO_MATE;
    }
    let start = start_of(ply);
    let end = generate::<ALL>(start);
    let mut longest = 0;
    for i in start..end {
        let m = at!(MOVES, i);
        make(m);
        if was_illegal(m, start_of(ply + 1)) {
            unmake(m);
            continue;
        }
        let length = if rest == 0 { NO_MATE } else { attack(rest - 1, ply + 1) };
        unmake(m);
        if IS_STOPPED {
            return NO_MATE;
        }
        if length == NO_MATE {
            let entry = Entry {
                a: KEY as i32,
                b: (KEY >> 32) as i32,
                c: rest,
                tag: GENERATION << 16,
            };
            // 表があふれないように、決めた数までしか覚えない
            let slot = mate_slot();
            let is_new = at!(TABLE, slot).tag >> 16 != GENERATION;
            if !is_new || SAFE_POSITIONS < MAX_SAFE_POSITIONS {
                SAFE_POSITIONS += is_new as i32;
                put!(TABLE, slot, entry);
            }
            return NO_MATE;
        }
        if length + 1 > longest {
            longest = length + 1;
            join_line(ply as usize, m, length);
        }
    }
    longest
}

/// 王手の連続で plies 手以内に詰ませられるか。詰む手数、詰まなければ 0、分からなければ -1 を返す。
/// input に局面を並べておく。hint は先に試す手（なければ 0）
#[no_mangle]
pub unsafe extern "C" fn find_mate(plies: i32, max_nodes: i32, hint: i32) -> i32 {
    read_board(&mut Reader { next: 0 });
    clear_table();
    SAFE_POSITIONS = 0;
    NODES = 0;
    MAX_NODES = max_nodes;
    IS_STOPPED = false;
    if hint != 0 {
        let end = generate::<ALL>(0);
        if MOVES[..end].contains(&hint) && gives_check(hint) {
            make(hint);
            let length = if was_illegal(hint, start_of(1)) { NO_MATE } else { defend(plies - 1, 1) };
            unmake(hint);
            if IS_STOPPED {
                return -1;
            }
            if length != NO_MATE {
                join_line(0, hint, length);
                return length + 1;
            }
        }
    }
    // 1 手、3 手…と延ばすので、最初に見つかる詰みがいちばん短い
    let mut rest = 1;
    while rest <= plies.min(MATE_PLIES as i32 - 1) {
        let length = attack(rest, 0);
        if IS_STOPPED {
            return -1;
        }
        if length != NO_MATE {
            return length;
        }
        rest += 2;
    }
    0
}
