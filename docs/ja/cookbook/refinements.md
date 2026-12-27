---
title: "実際に使える篩型パターン"
description: "篩型によるドメインモデリング — よく使われるイディオムとそのトレードオフ。"
locale: "ja"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/ja/docs/cookbook/refinements"
---

# 篩型パターン {#refinement-patterns}

篩型は型に述語を付与し、その篩型のすべての値が述語を満たさなければならないようにします。形式検証エンジンがコンパイル時にこれを検査するため、動的境界（デシリアライズ、FFI）で篩が検証されない限り、実行時コストはかかりません。

文法および形式的な詳細については、[language/refinement-types](/ja/docs/language/refinement-types) を参照してください。このページはレシピ集です。

## クイックスタート {#quick-start}

境界付きのドメインエイリアス（`Port`、`Percentage`）と、型システムによって直接検証される篩付きパラメータ述語を定義します：

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## 篩型形式の選び方 {#choosing-a-refinement-form}

| 形式 | 構文 | スコープ | 適した用途 |
|---|---|---|---|
| インライン型篩 | `Int { self > 0 }` | 単一の値またはエイリアス | 再利用可能なドメインスカラー型（`Port`、`Percentage`、`NonEmpty<T>`） |
| レコード全体の `where` | `type R is { ... } where self.head < self.capacity;` | フィールド間の不変条件 | フィールド同士が互いに制約し合う構造体（リングバッファ、区間） |
| 関数の `requires` | `fn f(a: Int, b: Int) where requires b != 0` | 引数間の事前条件 | 2 つ以上の引数間の関係 |
| 関数の `ensures` | `where ensures result >= lo && result <= hi` | `result` に対する事後条件 | 下流の呼び出し元に対して出力の性質を保証する場合 |
| 依存 `meta` パラメータ | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | コンパイル時サイズパラメータ | 固定長配列を使わずに長さ・次元の境界をパラメータ化する場合 |

## 数値境界 {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

検証エンジンが証明できる範囲では、算術演算後も篩型が保持されます：

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // 依然として正数；コンパイラが検証
}
```

述語の保存が自明でない演算については、コンパイラが証明を要求します — 通常は `@verify(formal)` または明示的な `ensures` を記述します。

## 長さインデックス付きコレクション {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // インデックスアクセスは安全 — 篩型が証明する
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // 除算は安全 — len > 0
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
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

組み込みの算術や有界量化子ではなくユーザー定義関数によって表現された述語にはリフレクションが必要です。[verification/refinement-reflection](/ja/docs/verification/refinement-reflection) を参照してください。

## パターン検証済みテキスト {#pattern-validated-text}

長さや文字クラスの不変条件については、決定可能な述語を使って `Text` を直接篩型にします：

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

完全な正規表現フォーマット（メールアドレス、スラッグ、UUID など）に対しては、篩述語内で `self.matches(...)` を呼び出さ**ないでください**。`Text.matches` は正規表現を評価するのではなくリテラル部分文字列の出現を反復するものであり、コンパイル時の篩検査は任意の実行時正規表現呼び出しを解消しません。これらのフォーマットはシステム境界で `core.text.regex.Regex.new` を使って一度だけ検証し、検証済みの値を名前付きニュータイプでラップします：

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

境界バリデーションの完全なパターンについては、[cookbook/regex](/ja/docs/cookbook/regex) および [cookbook/validation](/ja/docs/cookbook/validation) を参照してください。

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
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

各呼び出し箇所での検証義務は `0 <= start && 0 <= len && start + len <= s.len()` となり、いずれかの節を満たせない場合、コンパイル時にその呼び出しが拒否されます。

## レコードレベルの不変条件 {#record-level-invariants}

レコード型に対する篩は値全体を制約し、複数のフィールドを結び付けます：

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

末尾の `where` はレコード全体の述語であり、「`balance` がゼロでなければ `last_activity` のタイムスタンプが記録されていなければならない」といった、複数フィールドにまたがる不変条件を記述できます。

### タプルの篩 {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // 篩型により非負
}
```

## 操作をまたいで維持される不変条件 {#invariants-that-survive-operations}

ミューテーションを行う関数で篩型を保持するには `ensures` 節を使用します：

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

形式検証エンジンが事後条件を解消（discharge）します。`partition_point` への挿入はソート済み性を保ち、長さは 1 増加します。

### 読み取り専用の観測 {#read-only-observation}

篩型の値を*観測*するだけのメソッドにはコストがかかりません：

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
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

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

`Bool` の戻り値に対する `{ self implies u.email.is_some() }` という篩は、「結果が true ならば `u.email.is_some()` が成り立つ」ことを意味します。フラグと不変条件を同時に返す*篩付き述語*に有用です。

## エンジンが既に理解している篩を使う {#using-refinements-the-engine-already-understands}

述語が組み込みの決定可能な理論（算術、ビット演算、インデックス参照、有界量化子）の範囲内に直接収まる場合、リフレクションは一切不要です：

```verum
type NonNegative is Float { self >= 0.0 };               // 決定可能な算術
type Bounded     is Int   { 0 <= self && self <= 100 };  // 決定可能な算術
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // ビット演算
```

独自の構造的ヘルパーにはリフレクションが必要です — 適格要件（純粋・単一式）を満たすようにヘルパーを記述してください：

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

[verification/refinement-reflection](/ja/docs/verification/refinement-reflection) を参照してください。

## 変換と強制型変換 {#conversion-and-coercion}

篩型はその基底型の**部分型**です。篩型から基底型への拡幅（widening）は自動的に行われます：

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // 自動拡幅（widening）
}
```

基底型から篩型へ狭める（`Int` → `Positive<Int>`）には、述語を証明する必要があります：

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // 分岐条件が self > 0 を証明する
    else     { Maybe.None }
}
```

`if x > 0` の分岐が、`x` が `self > 0` を満たすことを証明するために必要な事実を検証エンジンに与えます。なお、篩検査が強制されるのはパラメータ、戻り値、フィールド、`let` バインディング、バリアントペイロード、および名前付き篩型であり、ジェネリック型引数の内側に直接置かれたインライン述語（`Result<Int { self >= 0 }, E>` など）には適用されません。篩は名前付きのドメイン型に付与するか、戻り値型に直接記述してください。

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

`&mut T` 上の篩型は観測をまたいで不変条件を追跡しますが、篩付き `T` を保持する `Shared<Mutex<T>>` はロック境界でのみ不変条件を強制します — `lock()` でガードを取得してから `drop(guard)` するまでの間、途中のミューテーションによって内部の値が一時的に仕様外になることがあります。篩型はミューテーションの途中ではなく**解放ポイント**で成り立つように設計してください。

### コンパイル時のコスト {#cost-at-compile-time}

重い篩型は検証時間を増加させます。ビルド時間が膨らんだ場合は、負荷の高い箇所に `@verify(fast)` を注釈するか、非クリティカルなパスで `@verify(runtime)` を使用してください。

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
