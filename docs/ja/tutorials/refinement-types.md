---
sidebar_position: 8
title: "篩型"
description: "検証済みの有界リングバッファを構築し、SMT ソルバーがあらゆる不変条件を解消する様子を確認します。"
locale: "ja"
canonicalId: "tutorials/refinement-types"
canonicalSha256: "5b3b737100e6341d"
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

## プロジェクトのセットアップ {#project-setup}

```bash
verum new ring-buffer --profile application
cd ring-buffer
```

以下の定義を `src/main.vr` に記述し、`verum verify` で契約を検査して `verum run --interp src/main.vr` でドライバを実行します。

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
            data:     List.from_elem(0, capacity),
            capacity,
            head:     0,
            tail:     0,
            len:      0,
        }
    }
}
```

SMT ソルバーは、返却する値について**5 つすべての**不変条件を証明しなければなりません。

1. `self.data.len() == self.capacity` → `List.from_elem(0, capacity)` は長さ `capacity` のリストを確保する。
2. `0 <= 0 && 0 < self.capacity` → `self.capacity > 0` より成立。
3. `tail` についても同様。
4. `0 <= 0 && 0 <= self.capacity` → 自明。
5. `(0 + 0) % self.capacity == 0` → 自明。

5 つのゴールはすべて線形整数算術であり、自動的に解消されます。

## ステップ 5 — `requires` / `ensures` 付きの `push` {#step-5-push-with-requires-ensures}

```verum
implement RingBuffer {
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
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

あるいは、ブール値を返すようにもできます。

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

## ステップ 7 — `pop` と条件付き事後条件 {#step-7-pop-and-conditional-postconditions}

```verum
implement RingBuffer {
    public fn pop(&mut self) -> Maybe<Int>
        ensures result.is_some() implies self.len == old(self.len) - 1
        ensures result.is_none() implies self.len == old(self.len)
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

`ensures` 節は仕様の含意演算子 `implies` を使用しています。「結果が `Some` なら `len` は 1 減少し、`None` なら `len` は変わらない」ことを表します。SMT ソルバーは各分岐を検査します。

## ステップ 8 — ループ不変条件を追加する {#step-8-add-a-loop-invariant}

```verum
implement RingBuffer {
    /// 折り返し順における先頭 `count` 個の要素の論理和。
    pure fn sum_prefix(&self, count: Int { 0 <= self && self <= self.len }) -> Int
        decreases count
    {
        if count == 0 {
            0
        } else {
            self.sum_prefix(count - 1)
                + self.data[(self.head + count - 1) % self.capacity]
        }
    }

    public fn sum(&self) -> Int
        ensures result == self.sum_prefix(self.len)
    {
        let mut total = 0;
        let mut i = 0;
        while i < self.len
            invariant 0 <= i && i <= self.len
            invariant total == self.sum_prefix(i)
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

デフォルトでは、`verum check` は型検査を実行し、静的に解消できない証明義務に対しては実行時チェックにフォールバックします。すべての証明義務を SMT ソルバーに通すには、各メソッド（または `RingBuffer` 型自体 — `@verify(formal)` は `implement` ブロックではなく関数、メソッド、および型に付与されます）に `@verify(formal)` を付与して `verum verify` を実行します。

```verum
implement RingBuffer {
    @verify(formal)
    public fn new(capacity: Int { self > 0 }) -> Self {
        // ... ステップ 4 の本体
    }

    @verify(formal)
    public fn push(&mut self, value: Int)
        requires self.len < self.capacity
        ensures  self.len == old(self.len) + 1
        ensures  self.capacity == old(self.capacity)
    {
        // ... ステップ 5 の本体
    }

    // `pop` と `sum` にも同様に `@verify(formal)` を付与します。
}
```

```bash
$ verum verify

Verification Report:
============================================================
  ✓ method RingBuffer.new: Proved in 12.400ms
  ✓ method RingBuffer.push: Proved in 38.100ms
  ✓ method RingBuffer.pop: Proved in 24.700ms
  ✓ method RingBuffer.sum: Proved in 51.200ms

Summary: 4 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 0 without obligations
```

`verum verify` は検証された各項目を報告し、実行結果を要約します。

## ステップ 10 — 拒否例を確認する {#step-10-see-a-rejection}

`push` から `requires` を削除してみましょう。

```verum
public fn push(&mut self, value: Int)
    // 削除: requires self.len < self.capacity
    ensures  self.len == old(self.len) + 1
{
    ...
}
```

`verum verify` を実行すると、証明義務が失敗したときに具体的な反例を添えた関数ごとのレポートが出力されます。違反を引き起こす最小の関数例である `fn abs_maybe(x: Int) -> Int ensures result > 0 { x }` の場合、レポートは次の形式になります。

```bash
$ verum verify

Verification Report:
============================================================
  ✗ abs_maybe: Failed in 10.000ms
      Counterexample:
        result = 0
        x = 0

      Violates: postcondition violation

Summary: 0 proved, 0 tactic-checked, 0 assumed, 0 admitted, 1 failed, 0 timeout, 0 skipped, 0 without obligations
```

事前条件のない `push` についても、レポートは同じ構造で `self.len` と `self.capacity` の束縛を出力し、`self.len` をインクリメントした後にレコード全体の不変条件 `self.len <= self.capacity` に違反する満杯のバッファ（`self.len == self.capacity`）を示します。反例にはソルバーが見つけた最も弱い違反割り当てが列挙されるため、どの事前条件が欠けているかを即座に把握できます。

## ステップ 11 — 篩付き入力のためのタグ付きリテラル {#step-11-tagged-literals-for-refined-input}

篩付きの値を構築する前に、境界で信頼できないテキストを検証します。

```verum
fn parse_positive(input: &Text) -> Maybe<PositiveInt> {
    // `Text.parse_int()` は `Result<Int, ParseError>` を返す；`.ok()?` で
    // `Maybe<Int>` へ変換する。
    let n = input.parse_int().ok()?;
    if n > 0 { Maybe.Some(n) } else { Maybe.None }
}

// コンパイル時定数は篩に対して直接検査される:
type Port is Int { 1 <= self && self <= 65535 };
const HTTP_PORT: Port = 80;       // 範囲内であることが自明
```

## 構築したもの {#what-you-built}

次の性質を持つ有界リングバッファが完成しました。

- **容量**が非ゼロであること（篩）。
- **インデックス**が範囲内に留まること（レコード全体の篩）。
- **長さ**が有界であること（レコード全体の篩）。
- **`push`** が事前条件（`requires`）と 2 つの事後条件を持つこと。
- **`pop`** が `implies` を用いた条件付き事後条件を持つこと。
- **`sum`** がループ不変条件と停止性の証拠を持つこと。
- すべての証明義務が `verum verify` を通じて SMT ソルバーによって解消されること。
- 述語はビルド時に消去されるため、すべて実行時コストゼロであること。

## 次のステップ {#where-to-go-next}

- **[language/refinement-types](/ja/docs/language/refinement-types)** — 規範的リファレンス。
- **[language/quantifiers](/ja/docs/language/quantifiers)** — 篩における `forall` / `exists`。
- **[language/dependent-types](/ja/docs/language/dependent-types)** — 型の*内部*に値が必要な場合。
- **[verification/refinement-reflection](/ja/docs/verification/refinement-reflection)** — SMT ネイティブでない性質のための純粋ヘルパー述語。
- **[cookbook/refinements](/ja/docs/cookbook/refinements)** — 実用的な篩型カタログ。
- **[tutorials/verified-data-structure](/ja/docs/tutorials/verified-data-structure)** — より大きな検証済みデータ構造（ソート済みリスト）。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** — コンパイラがアダプターやポートフォリオを選択する仕組み。
