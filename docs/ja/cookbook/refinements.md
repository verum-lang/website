---
title: "実際に使える篩型パターン"
description: "篩型によるドメインモデリング — よく使われるイディオムとそのトレードオフ。"
locale: "ja"
canonicalId: "cookbook/refinements"
canonicalSha256: "c9435fa13d965e72"
slug: "/ja/docs/cookbook/refinements"
---

# 篩型パターン {#refinement-patterns}

篩型は型に述語を付与し、その篩型のすべての値が述語を満たさなければならないようにします。SMT ソルバーがコンパイル時にこれを検証するため、動的境界（デシリアライズ、FFI）を通じて篩が外に出ない限り、実行時コストはかかりません。

文法および形式的な詳細については、[language/refinement-types](/ja/docs/language/refinement-types) を参照してください。このページはレシピ集です。

## 数値境界 {#numeric-bounds}

```verum
type Positive<T: Numeric>  is T { self > T.zero() };
type NonZero<T: Numeric>   is T { self != T.zero() };
type NonNeg<T: Numeric>    is T { self >= T.zero() };
type Negative<T: Numeric>  is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

SMT ソルバーが証明できる範囲では、算術演算後も篩型が保持されます：

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // 依然として正数；コンパイラが検証
}
```

保存性が自明でない演算については、コンパイラが証明を要求します — 通常は `@verify(formal)` を 1 つ付けるか、明示的な `ensures` を記述します。

## 長さインデックス付きコレクション {#length-indexed-collections}

```verum
type NonEmpty<T>           is List<T> { self.len() > 0 };
type AtLeast<T, const N: Int>   is List<T> { self.len() >= N };
type AtMost<T, const N: Int>    is List<T> { self.len() <= N };
type ExactLen<T, const N: Int>  is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // インデックスアクセスは安全 — 篩型が証明する
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let sum: Float = xs.iter().sum();
    sum / (xs.len() as Float)            // 除算は安全 — len > 0
}
```

### 長さインデックス付きベクトル {#length-indexed-vectors}

固定長ベクトルには、篩付きリストではなく配列型を使用してください：

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // 長さチェック不要
}
```

`[Float; 3]` は `List<Float>` とは異なる独立した型であり、長さは述語ではなく型そのものに埋め込まれています。

## 構造的不変条件 {#structural-invariants}

```verum
type Sorted<T: Ord>        is List<T> { self.is_sorted() };
type Unique<T: Eq + Hash>  is List<T> { self.is_unique() };
type Palindrome            is Text   { self == self.reversed() };
type UpperCase             is Text   { self == self.to_upper() };
type NoWhitespace          is Text   { !self.contains_whitespace() };
type AsciiOnly             is Text   { self.chars().all(|c| c.is_ascii()) };
```

これらの述語の一部（`is_sorted`、`is_unique`）は SMT ネイティブではないため、リフレクションを必要とします。[verification/refinement-reflection](/ja/docs/verification/refinement-reflection) を参照してください。

## パターン検証済みテキスト {#pattern-validated-text}

```verum
type Email    is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type IPv4Text is Text { self.matches(rx#"^(\d{1,3}\.){3}\d{1,3}$") };
type UUIDText is Text { self.len() == 36 && self.matches(rx#"^[0-9a-f-]{36}$") };
type ISBN     is Text { self.matches(rx#"^\d{9}[\dX]$") || self.matches(rx#"^\d{13}$") };
type Slug     is Text { self.matches(rx#"^[a-z0-9][a-z0-9-]*$") };
type Hex64    is Text { self.len() == 16 && self.matches(rx#"^[0-9a-f]+$") };
```

`rx#` タグ付きリテラルはコンパイル時に検証されます（[language/tagged-literals](/ja/docs/language/tagged-literals) 参照）。正規表現自体が整形式であることが保証され、SMT ソルバーは正規表現理論を用いて所属関係を推論します。

## パラメータ間の篩 {#cross-parameter-refinements}

あるパラメータが別のパラメータを制約する場合：

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` は「`hi` は `lo` 以上でなければならない」ことを表します。戻り値の篩型はクランプされた結果を示します。

複雑なパラメータ間の制約には `requires` を使用します：

```verum
fn substring(s: &Text, start: Int, len: Int) -> &Text
    requires 0 <= start
    requires start + len <= s.len()
{
    &s[start..start + len]
}
```

各呼び出し箇所での SMT 検証義務は `0 ≤ start ∧ start + len ≤ s.len()` となり、いずれかを満たせない場合はコンパイルに失敗します。

## レコードレベルの不変条件 {#record-level-invariants}

レコード型に対する篩は値全体を制約し、複数のフィールドを結び付けます：

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          NonEmpty<Char>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

末尾の `where` はレコード全体の述語であり、「残高がゼロでなければ `last_activity` が記録されていなければならない」といった、複数フィールドにまたがる不変条件を記述できます。

### タプルの篩 {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // 篩型により非負
}
```

## 操作をまたいで維持される不変条件 {#invariants-that-survive-operations}

ミューテーションを行うメソッドで篩型を保持するには `where ensures` を使用します：

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    where ensures self.is_sorted(),
          ensures self.len() == old(self.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

SMT ソルバーがこの証明を解消（discharge）します。`partition_point` への挿入はソート済み性を保ち、長さは 1 増加します。

### 読み取り専用の観測 {#read-only-observation}

篩型の値を*観測*するだけのメソッドにはコストがかかりません：

```verum
implement Sorted<T: Ord> {
    fn max(&self) -> Maybe<&T> where self.len() > 0 {
        self.last()                      // 末尾要素が最大値（ソート済みのため）
    }
}
```

## 関数の戻り値に対する篩 {#refinement-on-function-results}

戻り値型に付与します：

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self => u.email.is_some() } {
    is_valid(u)
}
```

`Bool` の戻り値に対する `{ self => u.email.is_some() }` という篩は、「結果が true ならば `u.email.is_some()` が成り立つ」ことを意味します。フラグと不変条件を同時に返す*篩付き述語*に有用です。

## ソルバーが既に理解している篩を使う {#using-refinements-the-solver-already-understands}

述語がすでに SMT ネイティブ（算術、インデックス参照、有界量化子）である場合、リフレクションは一切不要です：

```verum
type NonNegative is Float { self >= 0.0 };              // SMT ネイティブ
type Bounded     is Int   { 0 <= self && self <= 100 }; // SMT ネイティブ
type Power2      is Int   { self & (self - 1) == 0 };   // ビット演算、SMT ネイティブ
```

`is_sorted()`、`is_palindrome()`、`is_cyclic()` にはリフレクションが必要です — 適格要件（純粋・単一式）を満たすようにヘルパーを記述してください：

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(self) };
```

[verification/refinement-reflection](/ja/docs/verification/refinement-reflection) を参照してください。

## 変換と強制型変換 {#conversion-and-coercion}

篩型はその基底型の**部分型**です。パターンマッチで絞り込むこともできます：

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // 自動拡幅（widening）
}
```

基底型から篩型へ狭める（`Int → Positive`）には、述語を証明する必要があります：

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // ソルバーによって検証される
    else     { Maybe.None }
}
```

`if x > 0` の分岐が、`x` が `self > 0` の述語を満たすことを証明するために必要な事実を SMT ソルバーに与えます。

## 落とし穴 {#pitfalls}

### 過剰な制約は高コスト {#overconstraining-is-expensive}

`NonEmpty<T>` を受け取る関数は、すべての呼び出し元にリストが空でないことをコンパイル時に証明するよう要求します。篩型は本当に基盤となる重要な不変条件にのみ使ってください。

篩型を使うべき場合：
- 不変条件が安全性の事前条件である（インデックス参照、除算）。
- 不変条件が正しさの要である（残高 ≥ 0）。
- 型境界こそが不変条件が意味を持つ場所である。

篩型を避けるべき場合：
- 不変条件が便宜的なものである（パフォーマンス上のヒント）。
- 局所的には証明しやすいが、大域的には証明が難しい不変条件である。
- 実行時チェックのコストが無視できるほど小さい（`if` + 早期リターン）。

### 非単調な篩型 {#non-monotone-refinements}

`Sorted<T>` が `.push` で維持されるのは、新しい要素が末尾要素 `>=` である場合のみです。任意の要素を頻繁に追加する場合は `List<T>` を使い、ソート済み性が必要になったときだけ `.sort()` で変換してください。

### 可変共有状態に対する篩型 {#refinements-on-mutable-shared-state}

`&mut T` 上の篩型は観測をまたいで不変条件を追跡しますが、篩付き `T` を保持する `Shared<Mutex<T>>` はロックが解放されたときにのみ篩を検証します。`lock().await` と `drop(guard)` の間では、値が一時的に仕様外になることがあります。篩型はミューテーションの途中ではなく**解放ポイント**で成り立つように設計してください。

### コンパイル時のコスト {#cost-at-compile-time}

重い篩型は SMT エンジンを遅くします。コンパイル時間が膨らんだ場合は、負荷の高い箇所に `@verify(fast)` を注釈するか、非クリティカルなパスで `@verify(runtime)` を使用してください。

## 関連項目 {#see-also}

- **[language/refinement-types](/ja/docs/language/refinement-types)** —
  構文リファレンス。
- **[verification/refinement-reflection](/ja/docs/verification/refinement-reflection)** —
  どの関数がリフレクションされ、何に変換されるか。
- **[language/dependent-types](/ja/docs/language/dependent-types)** —
  篩型で型の中に値が必要になるとき。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** —
  難しい篩型がどのようにディスパッチされるか。
- **[tutorials/refinement-types](/ja/docs/tutorials/refinement-types)** —
  実践例。
- **[tutorials/verified-data-structure](/ja/docs/tutorials/verified-data-structure)** —
  ミューテーションをまたいで生き残る篩型。
