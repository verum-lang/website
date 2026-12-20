---
sidebar_position: 8
title: "篩型"
description: "検証済みの有界リングバッファを構築し、SMT ソルバーがあらゆる不変条件を解消する様子を確認します。"
locale: "ja"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "6c4a549a0b258355"
slug: "/ja/docs/tutorials/refinement-types"
---

# チュートリアル: 篩型 {#tutorial-refinement-types}

篩型は、型に**述語**を付与します。その型のすべての値は述語を満たさなければならず、SMT ソルバーによってコンパイル時に証明されるため、実行時コストはゼロです。

このチュートリアルでは、`Int` を格納する**検証済みリングバッファ**を構築します。リングバッファの不変条件（有界性、非負のインデックス、容量の保持）は、まさに篩型が真価を発揮する典型的なデータ構造です。ここでは次のことを行います。

- 篩（リファインメント）を記述する。
- SMT ソルバーが容易なゴールを受理し、不可能なゴールを拒否する様子を見る。
- `requires` 節と `ensures` 節を記述する。
- ループ上で `invariant` / `decreases` を使用する。
- 関数を検証ラダーの上位段階へ引き上げる。

**所要時間: 45 分。**

**前提知識:** [Hello, World](/ja/docs/getting-started/hello-world)、および `@verify` に関する基礎知識。

## ステップ 1 — 最初の篩型 {#step-1-your-first-refinement}

```verum
type PositiveInt is Int { self > 0 };

fn divide(a: Int, b: PositiveInt) -> Int {
    a / b                                    // ゼロ除算は起こり得ない
}
```

`Int { self > 0 }` は「述語 `self > 0` が成り立つ `Int`」を意味します。値を渡す際には SMT ソルバーがその述語を証明しなければならず、`0` や `-5` を渡すとコンパイルエラーになります。

```verum
fn main() {
    let n: PositiveInt = 42;                 // OK — 42 > 0 は証明可能
    let result = divide(100, n);             // OK
    print(f"{result}");

    // let bad: PositiveInt = -5;            // コンパイルエラー
    // let zero: PositiveInt = 0;            // コンパイルエラー
}
```

## ステップ 2 — リングバッファを設計する {#step-2-design-the-ring-buffer}

リングバッファは次の性質を持ちます。

- 固定の**容量**（生成時に設定）を持つ。
- 最大 `capacity` 個の要素を `List<Int>` に格納する。
- 折り返す `head` インデックスと `tail` インデックスを持つ。
- 現在使用中のスロット数を表す `len` を持つ。

核となる型は次のようになります。

```verum
public type RingBuffer is {
    data:     List<Int>,           // 事前割り当て済み、常に data.len() == capacity
    capacity: Int { self > 0 },    // 非ゼロ
    head:     Int { 0 <= self && self < self },   // TODO — 下で修正
    tail:     Int { 0 <= self && self < self },
    len:      Int { 0 <= self && self <= self },
};
```

`TODO` が示すとおり、篩が**他のフィールド**を参照する必要があります。すなわち、`head` は `< capacity`、`len` は `<= capacity` でなければなりません。Verum ではこれを**レコード全体の篩**（whole-record refinement）で扱います。

## ステップ 3 — レコード全体の篩 {#step-3-whole-record-refinements}

```verum
public type RingBuffer is {
    data:     List<Int>,
    capacity: Int { self > 0 },
    head:     Int,
    tail:     Int,
    len:      Int,
}
where self.data.len() == self.capacity,
      0 <= self.head && self.head < self.capacity,
      0 <= self.tail && self.tail < self.capacity,
      0 <= self.len  && self.len  <= self.capacity,
      // 整合性維持の恒等式:
      (self.head + self.len) % self.capacity == self.tail;
```

あらゆる `RingBuffer` 値はすべての述語を満たします。SMT ソルバーは構築時およびあらゆる変更時にこれを検証します。

## ステップ 4 — コンストラクタ {#step-4-constructor}

```verum
implement RingBuffer {
    public fn new(capacity: Int { self > 0 }) -> Self {
        Self {
            data:     List.with_capacity(capacity).fill(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT ソルバーは、返却する値について**5 つすべての**不変条件を証明しなければなりません。

1. `self.data.len() == self.capacity` → そのように構築したばかり。
2. `0 <= 0 && 0 < self.capacity` → `self.capacity > 0` より成立。
3. `tail` についても同様。
4. `0 <= 0 && 0 <= self.capacity` → 自明。
5. `(0 + 0) % self.capacity == 0` → 自明。

すべて `omega` によって証明可能です。コンパイラはこれを受理します。

## ステップ 5 — `requires` / `ensures` 付きの `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures        self.len == old(self.len) + 1
        ensures        self.capacity == old(self.capacity)
    {
        self.data[self.tail] = value;
        self.tail = (self.tail + 1) % self.capacity;
        self.len += 1;
    }
}
```

- **`requires`** — 呼び出し側が事前条件を証明しなければなりません。満杯のバッファに対して `push` を呼び出すと**コンパイルエラー**になります（呼び出し側が先に満杯でないことを証明しない限り）。
- **`ensures`** — 呼び出される側が事後条件を証明しなければなりません。`old(self.len)` は呼び出し**前**の値を参照します。
- SMT ソルバーは変更後も各フィールドの不変条件が保たれていることを検証します。
  - `data.len() == capacity` — 変更されていない。
  - `head`、`tail` — `(self.tail + 1) % self.capacity` は依然として `< self.capacity`。
  - `len` — `< capacity` だったものに `+1` したので、依然として `<= capacity`。
  - 整合性の恒等式 — 剰余算のもとで不変。

## ステップ 6 — `push` を安全に呼び出す {#step-6-call-push-safely}

```verum
fn stuff(buf: &mut RingBuffer) {
    buf.push(1);
    // buf.push(2);       // エラー: `self.len < self.capacity` を証明できない
}
```

`push` を呼び出すには事前条件を証明する必要があります。チェックを入れることで対応できます。

```verum
fn stuff(buf: &mut RingBuffer) {
    if buf.len < buf.capacity {
        buf.push(1);                         // OK — 証明がスコープ内にある
    }
}
```

あるいは、自分で不変条件を維持するようにもできます。

```verum
fn push_if_space(buf: &mut RingBuffer, value: Int) -> Bool {
    if buf.len < buf.capacity {
        buf.push(value);
        true
    } else {
        false
    }
}
```

## ステップ 7 — `pop` と `let else` による篩のフロー {#step-7-pop-and-let-else-refinement-flow}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures       result.is_some() => self.len == old(self.len) - 1
        ensures       result.is_none() => self.len == old(self.len)
    {
        if self.len == 0 {
            return Maybe.None;
        }
        let value = self.data[self.head];
        self.head = (self.head + 1) % self.capacity;
        self.len -= 1;
        Maybe.Some(value)
    }
}
```

`ensures` 節は*条件付き*です。「結果が `Some` なら `len` は 1 減少し、`None` なら `len` は変わらない」ことを表します。SMT ソルバーは各分岐を検査します。

## ステップ 8 — ループ不変条件を追加する {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    public fn sum(&self) -> Int {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.data
                          .iter().skip(self.head).take(i).sum()
            decreases self.len - i
        {
            total += self.data[(self.head + i) % self.capacity];
            i += 1;
        }
        total
    }
}
```

- **`invariant`** — ソルバーが**ループ前**、**各反復による保存**、および**終了時**に証明しなければならない述語です。
- **`decreases`** — 停止性の証拠（witness）です。`self.len - i` は常に非負であり厳密に減少するため、ソルバーはこれを用いてループが停止することを証明します。

ループ不変条件と `decreases` を組み合わせることで部分正当性から全正当性へとギャップが埋まり、関数が**停止**し、かつ指定された結果を生成することが証明されます。

## ステップ 9 — `@verify(formal)` へ昇格する {#step-9-promote-to-verify-formal}

デフォルトでは、注釈のない関数は `@verify(static)` のもとで検証されます。コンパイラは容易なものを静的に検査し、難しいゴールは実行時パニックへと降格させます。すべての証明義務を SMT ソルバーに通すよう強制してみましょう。

```verum
@verify(formal)
implement RingBuffer {
    // ... 上記のすべてのメソッド
}
```

```bash
$ verum check
   compiling ring-buffer v0.1.0
   verifying  30 obligations (formal)
      ✓ 30 / 30 discharged  (median 42 ms per obligation)
    finished in 1.8s
```

30 個の証明すべてが、ゴールあたり中央値 42 ms で SMT レイヤーによって解消されました。

## ステップ 10 — 拒否例を確認する {#step-10-see-a-rejection}

`push` から `requires` を削除してみましょう。

```verum
public fn push(&mut self, value: Int)
    // 削除: requires self.len < self.capacity
    ensures       self.len == old(self.len) + 1
{
    ...
}
```

`verum check` は SMT 証明義務パスを実行しません。それは別のエントリーポイントである `verum verify` の役割です（`verum check` は静的に処理できないものに対して実行時アサーションにフォールバックします）。`verum verify` の出力はソース位置に紐づいた診断ではなく、関数ごとのレポートになります。最も近い最小の同等例 `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }` から直接取得した出力（再構成ではない）は次のとおりです。

```bash
$ verum verify
```
```
Verification Report:
============================================================
  ✗ abs_maybe: Failed in 0.01s
      Counterexample: Counterexample:
  result = 0
  x = 0

Violates: postcondition violation

Summary: 1 proved, 1 failed, 0 timeout, 0 skipped
```

`push` の場合も同様に、`result`/`x` の代わりに `self.len`/`self.capacity` を用いた同じ形式の出力になります。ソース行もキャレットもなく、反例は `Counterexample:` の下に束縛のフラットなリストとして表示され、ソルバーが見つけた*最も弱い*違反入力であり、必ずしも「バッファが満杯」という特定のケースとは限りません。出力形式にかかわらず本質は同じです。型のレコード全体の不変条件は `len <= capacity` を要求しており、事前条件がなければ満杯のバッファに `push` を呼び出して不変条件を破壊できてしまいます。

## ステップ 11 — 篩付き入力のためのタグ付きリテラル {#step-11-tagged-literals-for-refined-input}

篩はタグ付きリテラルとも相性よく連携します。

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    let n = input.parse_int()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// あるいはコンパイル時検証フォーマット経由で:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 範囲内であることが自明
```

## 構築したもの {#what-you-built}

次の性質を持つ有界リングバッファが完成しました。

- **容量**が非ゼロであること（篩）。
- **インデックス**が範囲内に留まること（レコード全体の篩）。
- **長さ**が有界であること（レコード全体の篩）。
- **`push`** が事前条件（`requires`）と 2 つの事後条件を持つこと。
- **`pop`** が条件付き事後条件を持つこと。
- **`sum`** がループ不変条件と停止性の証拠を持つこと。
- すべての証明義務がコンパイル時に SMT ソルバーによって解消されること。
- 述語はビルド時に消去されるため、すべて実行時コストゼロであること。

## 次のステップ {#where-to-go-next}

- **[language/refinement-types](/ja/docs/language/refinement-types)** — 規範的リファレンス。
- **[language/quantifiers](/ja/docs/language/quantifiers)** — 篩における `forall` / `exists`。
- **[language/dependent-types](/ja/docs/language/dependent-types)** — 型の*内部*に値が必要な場合。
- **[verification/refinement-reflection](/ja/docs/verification/refinement-reflection)** — SMT ネイティブでない性質のための純粋ヘルパー述語。
- **[cookbook/refinements](/ja/docs/cookbook/refinements)** — 実用的な篩型カタログ。
- **[tutorials/verified-data-structure](/ja/docs/tutorials/verified-data-structure)** — より大きな検証済みデータ構造（ソート済みリスト）。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** — コンパイラがアダプターやポートフォリオを選択する仕組み。
