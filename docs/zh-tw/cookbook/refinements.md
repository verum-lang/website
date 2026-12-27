---
title: 實用的精化型別模式
description: 使用精化型別進行領域建模 — 常見慣用寫法與其權衡取捨。
locale: "zh-tw"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/zh-tw/docs/cookbook/refinements"
---

# 精化模式 {#refinement-patterns}

精化型別（Refinement types）會將述詞（predicate）附加到型別上：該精化型別的每一個值都必須滿足該述詞。形式化驗證引擎會在編譯期進行檢查；除非精化約束是在動態邊界（例如反序列化、FFI）進行驗證，否則不會產生任何執行期成本。

關於語法與形式化細節，請參閱 [language/refinement-types](/zh-tw/docs/language/refinement-types)。本頁則是實務配方清單。

## 快速入門 {#quick-start}

定義有界的領域型別別名（`Port`、`Percentage`），以及由型別系統直接檢查的精化參數述詞：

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

## 選擇精化形式 {#choosing-a-refinement-form}

| 形式 | 語法 | 作用域 | 最適用於 |
|---|---|---|---|
| 行內型別精化 | `Int { self > 0 }` | 單一值或別名 | 可重複使用的領域純量型別（`Port`、`Percentage`、`NonEmpty<T>`） |
| 整體記錄 `where` | `type R is { ... } where self.head < self.capacity;` | 跨欄位不變量 | 欄位彼此相互約束的結構（環形緩衝區、區間） |
| 函式 `requires` | `fn f(a: Int, b: Int) where requires b != 0` | 跨參數前置條件 | 兩個或多個引數之間的關係 |
| 函式 `ensures` | `where ensures result >= lo && result <= hi` | 針對 `result` 的後置條件 | 向呼叫端保證輸出性質 |
| 相依 `meta` 參數 | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | 編譯時期大小參數 | 不需固定陣列即可參數化長度／維度邊界 |

## 數值邊界 {#numeric-bounds}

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

只要驗證引擎能夠證明，算術運算就會自動保留精化約束：

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // 仍為正數；編譯器可自動驗證
}
```

對於無法明顯保留述詞的運算，編譯器會要求提供證明 — 通常是加上 `@verify(formal)` 或明確的 `ensures` 子句。

## 長度索引集合 {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // 索引存取是安全的 — 精化型別已證明此點
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // 除法是安全的 — 因 len > 0
}
```

### 長度索引向量 {#length-indexed-vectors}

對於靜態固定大小的向量，請使用陣列型別，而非精化串列：

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // 無須進行長度檢查
}
```

`[Float; 3]` 與 `List<Float>` 是截然不同的型別；其長度資訊直接存在於型別本身，而非透過述詞約束。

## 結構不變量 {#structural-invariants}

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

若述詞是透過使用者自訂函式表達，而非內建算術或有界量詞，則需要反射（reflection）機制；請參閱 [verification/refinement-reflection](/zh-tw/docs/verification/refinement-reflection)。

## 模式驗證的文字 {#pattern-validated-text}

對於長度與字元類別不變量，可以直接使用可判定述詞來精化 `Text`：

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

至於完整的正規表示式格式（如電子郵件、slug、UUID），切勿在精化述詞中呼叫 `self.matches(...)`：`Text.matches` 疊代的是字面子字串出現次數，而非求值正規表示式，且編譯期精化檢查並不會消解任意的執行期正規表示式呼叫。請改在系統邊界處使用 `core.text.regex.Regex.new` 驗證這些格式一次，再將驗證後的值包裝成具名新類型（nominal newtype）：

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

完整的邊界驗證模式請參閱 [cookbook/regex](/zh-tw/docs/cookbook/regex) 與 [cookbook/validation](/zh-tw/docs/cookbook/validation)。

## 跨參數精化 {#cross-parameter-refinements}

當一個參數約束另一個參數時：

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` 表示「`hi` 不可小於 `lo`」。回傳值的精化約束則保證結果落在夾擠區間內。

對於複雜的跨參數約束，請使用 `requires`：

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

每個呼叫端的驗證義務（verification obligation）為 `0 <= start && 0 <= len && start + len <= s.len()`；若無法滿足任一子句，編譯將會拒絕該次呼叫。

## 記錄層級不變量 {#record-level-invariants}

對記錄型別（record type）進行精化會約束整個值，將多個欄位綁定在一起：

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

結尾的 `where` 是一個全記錄述詞：「只要 `balance` 非零，就必須記錄 `last_activity` 時間戳記」— 這種不變量只能橫跨多個欄位來陳述。

### 元組精化 {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // 由精化型別保證為非負值
}
```

## 跨越操作仍持續成立的不變量 {#invariants-that-survive-operations}

在可變動狀態的函式上使用 `ensures` 子句，以保留精化不變量：

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

形式化驗證引擎會消解這些後置條件：在 `partition_point` 位置插入元素會維持排序狀態，且長度增加 1。

### 唯讀觀察 {#read-only-observation}

僅用於*觀察*精化值的方法不須額外證明成本：

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // 已排序串列的最後一個元素即為最大值
    }
}
```

## 函式回傳結果上的精化 {#refinement-on-function-results}

標記回傳型別：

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

回傳型別 `Bool` 上的 `{ self implies u.email.is_some() }` 精化約束代表：「若結果為 true，則 `u.email.is_some()` 必然成立。」這對於*精化述詞*非常有用 — 同時回傳布林旗標與對應的不變量保證。

## 使用驗證引擎已內建理解的精化 {#using-refinements-the-engine-already-understands}

有時述詞直接落在內建的可判定理論中 — 算術、位元運算、索引存取、有界量詞 — 完全不需要任何反射機制：

```verum
type NonNegative is Float { self >= 0.0 };               // 可判定算術
type Bounded     is Int   { 0 <= self && self <= 100 };  // 可判定算術
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // 位元運算
```

自訂結構輔助函式則需要反射 — 請依符合資格的形式（純函式、單一運算式）撰寫輔助函式：

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

請參閱 [verification/refinement-reflection](/zh-tw/docs/verification/refinement-reflection)。

## 轉換與強制轉型 {#conversion-and-coercion}

精化型別是其基底型別的**子型別（subtype）**。從精化型別擴寬（widening）為基底型別是自動的：

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // 自動擴寬
}
```

若要收窄（narrowing，例如 `Int` → `Positive<Int>`），你必須證明述詞成立：

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // 分支條件證明了 self > 0
    else     { Maybe.None }
}
```

`if x > 0` 分支為驗證引擎提供了證明 `x` 滿足 `self > 0` 所需的事實。請注意，精化檢查僅在參數、回傳值、欄位、`let` 繫結、變體（variant）承載值與具名精化型別上強制執行 — 並不適用於直接放在泛型型別引數中的裸內聯述詞（例如 `Result<Int { self >= 0 }, E>`）。請將這類精化放在具名領域型別上，或直接放在回傳型別上。

## 常見陷阱 {#pitfalls}

### 過度約束的代價很高 {#overconstraining-is-expensive}

接受 `NonEmpty<T>` 的函式會要求每個呼叫端都在編譯期證明串列非空。請將精化型別保留給真正承載關鍵安全性的不變量。

適合使用精化型別的時機：
- 該不變量是安全性的前置條件（如索引存取、除法）。
- 該不變量對正確性至關重要（如餘額 ≥ 0）。
- 型別邊界正是該不變量發揮作用的關鍵位置。

應避免使用精化型別的時機：
- 該不變量只是機會性的（如效能提示）。
- 該不變量在局部很容易證明，但在全域卻很難證明。
- 該檢查在執行期的成本微乎其微（如 `if` + 提早回傳）。

### 非單調精化 {#non-monotone-refinements}

只有在新增的元素 `>=` 最後一個元素時，`.push` 才會保留 `Sorted<T>` 的性質。如果你需要頻繁加入任意元素，請先使用 `List<T>`，僅在真正需要排序性質時再透過 `.sort()` 轉換。

### 可變共享狀態上的精化 {#refinements-on-mutable-shared-state}

`&mut T` 上的精化會在各個觀察點之間追蹤不變量，但持有精化 `T` 的 `Shared<Mutex<T>>` 僅能在鎖定邊界強制執行不變量 — 在透過 `lock()` 取得守衛（guard）與 `drop(guard)` 之間，中間的修改步驟可能會讓內部值暫時偏離規格。設計精化時，請確保不變量是在**釋放點**成立，而非修改過程中。

### 編譯期成本 {#cost-at-compile-time}

繁重的精化約束會增加驗證時間。若建置時間變長，可在熱點處加上 `@verify(fast)` 標註，或在非關鍵路徑上使用 `@verify(runtime)`。

## 延伸閱讀 {#see-also}

- **[language/refinement-types](/zh-tw/docs/language/refinement-types)** — 語法參考手冊。
- **[verification/refinement-reflection](/zh-tw/docs/verification/refinement-reflection)** — 哪些函式可進行反射，以及它們會轉換成什麼。
- **[language/dependent-types](/zh-tw/docs/language/dependent-types)** — 當精化約束需要在型別中帶入數值時。
- **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)** — 複雜精化約束是如何分派處理的。
- **[tutorials/refinement-types](/zh-tw/docs/tutorials/refinement-types)** — 實戰範例教學。
- **[tutorials/verified-data-structure](/zh-tw/docs/tutorials/verified-data-structure)** — 在變動後依然維持成立的精化約束。
