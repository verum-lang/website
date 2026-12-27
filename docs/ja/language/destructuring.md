---
sidebar_position: 31
title: 分解
description: "let、代入、関数パラメータにおけるタプル、配列、レコード、およびネストしたパターンの分解。"
locale: "ja"
canonicalId: "language/destructuring"
canonicalSha256: "d91ddff7a08cd72e"
slug: "/ja/docs/language/destructuring"
---

# 分解 {#destructuring}

Verum では、`let` 束縛、代入、複合代入、および関数パラメータの左辺にパターンを記述できます。このページはその完全な文法および意味論のリファレンスです。パターン形式そのものについては、[パターン](/ja/docs/language/patterns)を参照してください。

共通の原則として、束縛名が有効な場所であればどこでも構造パターンが有効です。

## クイックスタート {#quick-start}

タプル、`..` を用いた固定サイズ配列、`let ... else` バリアント、および名前付きレコードを 1 つの自己完結型プログラムで分解します:

```verum
type Coord2D is { x: Int, y: Int };

fn manhattan(pt: Coord2D) -> Int {
    let Coord2D { x, y } = pt;
    let ax = if x < 0 { -x } else { x };
    let ay = if y < 0 { -y } else { y };
    ax + ay
}

fn main() {
    let (a, b) = (10, 32);
    assert_eq(a + b, 42);

    let [first, second, ..] = [100, 200, 300, 400];
    assert_eq(first + second, 300);

    let Maybe.Some(port) = Maybe.Some(8080) else { panic("missing") };
    assert_eq(port, 8080);

    assert_eq(manhattan(Coord2D { x: -3, y: 4 }), 7);
    print(f"destructuring ok: manhattan={manhattan(Coord2D { x: -3, y: 4 })}");
}
```

## `let` による分解 {#destructuring-let}

### タプル {#tuples}

```verum
let (a, b) = (1, 2);
let (x, y, z) = get_xyz();

// 要素を無視する:
let (first, _, _, fourth) = four_tuple();

// 単一要素タプルには末尾のカンマが必要:
let (a,) = (5,);
```

名前付きの所有アフィンまたは線形タプル（関数パラメータ、`let (key, _) = entry;` のような部分パターン、および透過的な型エイリアスを含む）の分配束縛は、クローンせずに各束縛要素の所有権を直接移動し、スキップされた要素をスコープ終了時に解放します。この動作は Tier 0 と Tier 1 AOT の両方で有効です。

```verum
fn take_first(entry: (Handle, Handle)) -> Handle {
    let (first, _) = entry;    // `first` をムーブし、スキップされた 2 番目の要素を解放する
    first
}
```

無制限のタプルは従来どおりコピーされます。参照外しされた借用からアフィンまたは線形要素をムーブしようとする試みは拒否されます。

### 配列とスライス {#arrays-and-slices}

```verum
let [head, ..tail] = list;                  // head : T, tail : &[T]
let [first, second, ..] = list;             // 残りを破棄
let [.., last] = list;                      // 末尾のみ取得
let [a, b, .., y, z] = list;                // 先頭部分と末尾部分

// 厳密なサイズ — 型注釈が長さを指定する:
let [x, y, z]: [Int; 3] = fixed_three();
```

:::note{title="長さの検査と初期化"}
**長さは検査されます。** `[T; N]` と長さが一致しないパターンは、`error<E400>: this pattern binds 2 element(s), but the type is [_; 3]` となります。

固定サイズ配列の型注釈は、関数呼び出しから返される値を含め、初期化子を保持します。

スライスパターンは**下限**を表すため、長さを超過した場合のみエラーになります。`[Int; 3]` に対して `[first, ..]`、`[.., last]`、`[a, .., z]` はすべて問題ありませんが、`[a, b, c, d, ..]` は `error<E400>: this pattern binds at least 4 element(s), but the type is [_; 3]` となります。
:::

`..` は 1 つのパターンにつき**1 回**だけ出現できます。`..tail` は残りのスライスを束縛し、単独の `..` は破棄します。

### レコード {#records}

```verum
type Point is { x: Float, y: Float, z: Float };

let Point { x, y, z } = origin();            // 同名フィールドを束縛
let Point { x, y, .. } = origin();           // 2 つを取得し、z を破棄
let Point { x: px, y: py, .. } = origin();   // 束縛時に別名へリネーム
```

レコードの分解には型へのパスが必要です。

```verum
let Circle { center: Point { x, y, .. }, radius } = disc();
```

### バリアント {#variants}

バリアントの分解は、レコード形式とタプル形式を組み合わせます。複数バリアントの直和型は**論駁可能（refutable）**であるため、裸の `let` は拒否されます — `let ... else`、`if let`、または `match` を使用してください。

```verum
type Event is
    | Click(pos: Point)
    | Keypress { code: Int, modifiers: Modifiers }
    | Tick;

let Event.Click(pos) = ev else { return; };  // 論駁可能なタプルバリアント

match ev {
    Event.Click(pos)                   => handle_click(pos),
    Event.Keypress { code, modifiers } => handle_key(code, modifiers),
    Event.Tick                         => handle_tick(),
}
```

裸の `let` は、論駁不能な単一バリアントの型に対してのみ有効です。

## 分解代入 {#destructuring-assignment}

左辺の既存の束縛に対して、同じパターンを使って**再代入**できます。

```verum
let mut a = 1;
let mut b = 2;

(a, b) = (b, a);                             // 並列スワップ

let mut xs = [0, 0, 0, 0];
[xs[0], xs[1]] = [42, 43];                   // 配列位置への代入
```

レコードの分解代入は、パターンで指定された既存のミュータブル変数に再代入します。

```verum
let mut cfg = Config.default();
let mut timeout = cfg.timeout;
Config { timeout, .. } = load_override();    // ローカル変数 `timeout` に再代入
cfg.timeout = timeout;
```

### 分解を伴う複合代入 {#compound-assignment-with-destructuring}

複合代入演算子は成分ごとに適用されます。

```verum
let mut position = (0, 0);
(position.0, position.1) += (1, 2);          // → (1, 2)

let mut scores = [10, 20, 30];
[scores[0], scores[1], scores[2]] *= 2;      // → [20, 40, 60]
```

## `let else` {#let-else}

分解が失敗する可能性がある場合（論駁可能パターン / refutable pattern）には、`let else` を使って発散するフォールバックを強制します。

```verum
let Maybe.Some(user) = registry.find(id) else {
    return Response.not_found();
};

let [first, ..rest] = items else {
    panic("items must be non-empty");
};

// `else` ブロックは発散しなければならない（return、continue、break、panic など）
```

`let else` の後では、束縛はスコープ内にあり、**絞り込まれた**型を持ちます（`Maybe<User>` ではなく `user: User`）。

`let ... else` における一時値の検査対象は照合全体を通じて所有され、発散する `else` ブロックに入った場合（アンワインド時を含む）に確実に破棄されます。終了する一時値やアフィン／線形な検査対象（アフィンレコード内のバリアントペイロードなど）から、ネストされた所有・アフィン・`Drop` 付き・ジェネリックなフィールドを `let ... else` パターンで取り出す場合、二重破棄や不正なクローンを起こさずに所有権がローカル束縛へ 1 回だけ移転され、一致しなかったりスキップされた兄弟フィールドは Tier 0 と Tier 1 AOT の双方でスコープ終了時に 1 回だけ破棄されます。

## if-let チェーン {#if-let-chains}

`if`/`while` では、複数の論駁可能パターンを `&&` で連結できます。

```verum
if let Maybe.Some(a) = ra
   && let Maybe.Some(b) = rb
   && a + b > threshold
{
    process(a, b);
}
```

束縛は順次蓄積されます。`b` のパターンを評価する時点で `a` はスコープ内にあり、本体内では両方がスコープ内にあります。`else` 分岐からはその**いずれも**参照できません。

`while let` も同様に動作します。

```verum
while let Maybe.Some(line) = reader.next_line()
      && !line.starts_with("# ")
{
    process(line);
}
```

## `for` における分解 {#destructuring-in-for}

ループ変数では完全なパターン文法を使用できます。

```verum
for (key, value) in map {
    print(f"{key}: {value}");
}

for User { id, email, .. } in users {
    notify(id, email);
}

for (i, item) in items.enumerate() {
    print(f"{i}: {item}");
}
```

## 関数パラメータにおける分解 {#destructuring-in-function-parameters}

パラメータのパターンには、任意の**論駁不能（irrefutable）**パターン（タプル、レコード、固定長配列）を指定できます。

```verum
fn manhattan((x, y): (Int, Int)) -> Int {
    x.abs() + y.abs()
}

fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

// 拒否される — 複数バリアント直和型のバリアントは論駁可能:
// fn handle(Event.Keypress { code, .. }: &Event) { ... }
```

パラメータ上のパターンは**論駁不能（irrefutable）**でなければなりません。つまり、常にマッチする必要があります。パラメータ位置の論駁可能パターン（複数バリアント直和型のバリアントなど）はコンパイルエラーになります。論駁可能な形が必要な場合は、本体内で `match` を使用してください。

## 残余と無視 {#rest-and-ignore}

| 構文       | タプル / 配列内     | レコード内          |
|------------|---------------------|---------------------|
| `_`        | 1 スロットを無視    | 1 フィールドを無視  |
| `..`       | 中間部分を無視      | 残りを無視          |
| `..name`   | 残りをスライスとして束縛 | —（レコードでは無効） |

```verum
let [_, _, x, ..] = items;             // 先頭 2 つを無視し、3 番目を束縛
let [a, _, b, _, c] = five_slot();     // 偶数インデックス以外のスロットを束縛（偶数位置 1, 3 をスキップ）
let Point { x, .. } = pt;              // レコードでは .. を使ってスキップ
```

## ネストしたパターン {#nested-patterns}

パターンは任意の深さまでネストできます。

```verum
let Shape {
    kind: Kind.Rectangle {
        width,
        height: Height { millimetres, .. },
    },
    position: (x, y),
} = shape;
```

分解、代入、および `let else` はすべてネストした形式をサポートします。

## パターン上の属性 {#attributes-on-patterns}

関数のパラメータパターンには、`@unused`、`@noescape`、`@no_alias` などのパラメータに有効な属性を付与できます。

```verum
@must_use
fn process(@unused x: Int, @noescape input: &Buffer) -> Out { ... }

@cold
fn disaster_path() -> (Fallback, Recovery) { ... }
```

`@must_use` や `@cold` のように関数または型を対象とする属性は、個々のパラメータ（`W0401`）や `let` 束縛（`let` 文では `let` とパターンの間に属性を記述できません）ではなく、関数または型の宣言に付与します。

## 文法 {#grammar}

```ebnf
destructuring_target = '(' , expression_list , ')'           (* tuple *)
                     | '[' , expression_list , ']'           (* array *)
                     | path , '{' , field_expr_list , '}'    (* record *)
                     | '(' , destructuring_target , ')' ;

destructuring_assign = destructuring_target , assign_op , assignment_expr ;
let_stmt        = 'let' , pattern , [ ':' , type_expr ] , [ '=' , expression ] , ';' ;
let_else_stmt   = 'let' , pattern , [ ':' , type_expr ] , '=' , expression , 'else' , block_expr ;
```

## 関連項目 {#see-also}

- **[パターン](/ja/docs/language/patterns)** — パターン文法と `match` アーム。
- **[アクティブパターン](/ja/docs/language/active-patterns)** — ユーザー定義のパターンマッチャー。
- **[構文](/ja/docs/language/syntax)** — 式と文。
