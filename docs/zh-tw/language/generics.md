---
sidebar_position: 7
title: 泛型
description: "型別參數、約束邊界、高階型別 (HKT)、存在型別、kind 標註、上下文多型與宇宙多型。"
locale: "zh-tw"
canonicalId: "language/generics"
canonicalSha256: "5fac9d5123e0dac9"
slug: "/zh-tw/docs/language/generics"
---

# 泛型 {#generics}

Verum 中的泛型可以依照**型別**、**編譯期數值**、**kind**、**上下文**以及（極少見的）**宇宙層級（universe levels）**來對項目進行參數化。本頁將逐一介紹每一種形式。

## 快速開始 {#quick-start}

將記錄（`BoxPair<A, B>`）與具約束的函式（`max_of<T: Ord>`）進行參數化，並透過零成本單態化解析：

```verum
type BoxPair<A, B> is {
    first: A,
    second: B,
};

fn max_of<T: Ord>(a: T, b: T) -> T {
    if a >= b { a } else { b }
}

fn main() {
    assert_eq(max_of(12, 27), 27);
    let pair = BoxPair { first: "verum", second: 42 };
    assert_eq(pair.first, "verum");
    assert_eq(pair.second, 42);
    print(f"generics ok: {pair.first}={pair.second}");
}
```

## 參數種類一覽 {#parameter-kinds-at-a-glance}

| 參數種類 | 語法 | 解析時機 | 執行期成本 |
|---|---|---|---|
| **型別** | `<T: Ord>` | 編譯期單態化 | 0 ns |
| **中繼／常數值** | `<N: meta USize>` | 編譯期常數 | 0 ns |
| **高階型別（HKT）** | `<F<_>: Functor>` | 編譯期型別建構子 | 0 ns |
| **上下文多型** | `<using C>` | 繼承／傳播的 DI 集合 | 0–30 ns |
| **二階多型函式（Rank-2）** | `fn<R>(Reducer<B, R>) -> Reducer<A, R>` | 在函式型別內部進行量化 | 呼叫端分派 |
| **宇宙層級** | `<universe u>` | 編譯期分層（用於證明） | 0 ns（已擦除） |

## 型別參數 {#type-parameters}

```verum
type Pair<A, B> is { first: A, second: B };

fn swap<A, B>(p: Pair<A, B>) -> Pair<B, A> {
    Pair { first: p.second, second: p.first }
}
```

慣例上：

- `T`、`U`、`V` — 一般用途的元素型別。
- `K`、`V` — 映射（map）的鍵 / 值。
- `A`、`B`、`C` — 柯里化組合（函子 functors、轉導器 transducers）。
- `E` — 錯誤型別。
- `F<_>`、`G<_>` — 型別建構子（HKT）。
- `I` — 迭代器；`S` — 串流（stream）。

編譯器並不強制要求這些慣例；標準程式庫則遵循這些命名。

## 明確的型別引數 {#explicit-type-arguments}

將明確的型別引數直接放在函式名稱之後。函式呼叫也可以從接收者（receiver）、值引數或預期的回傳型別推導出這些引數。

```verum
fn width<T>(value: T) -> Int { T.size }

fn widths() -> Int {
    width<Int>(-8) + width(-8_i16)
}
```

在第一個呼叫中，`<Int>` 固定了運算元的型別。在第二個呼叫中，`_i16` 後綴透過負號運算決定了 `Int16`。這兩個值分別佔用八個與兩個位元組，因此 `widths()` 會傳回 `10`。當可用的約束條件仍不足以確定某個參數時，請提供明確的型別引數。

## 約束邊界 {#bounds}

```verum
fn max<T: Ord>(a: T, b: T) -> T {
    if a > b { a } else { b }
}
```

語意：

- `T: Bound1 + Bound2` — 交集約束（兩者皆須滿足）。
- `T: !Bound` — **負向（negative）**約束邊界。該型別必須**不得**實作 `Bound`。
- `T: Protocol<A, B>` — 參數化的約束邊界。
- `T: Protocol<Item = U>` — 帶有相關型別（associated-type）繫結的約束邊界。
- `F: fn(Float) -> Float` 要求一個可呼叫物件（callable），接受一個 `Float` 並傳回一個 `Float`。數值微分常式可以利用這個約束邊界，在兩個鄰近點呼叫其引數。編譯器會在呼叫端檢查引數個數、參數型別與回傳型別。具名函式與捕獲了區域變數的閉包皆可滿足相同的簽章。呼叫端均以 `f(x)` 呼叫它們。

可呼叫約束邊界具有方向性：同步函式可以滿足允許非同步呼叫的位置，但非同步函式無法滿足僅限同步的要求。巢狀可呼叫物件的參數會以逆變（contravariantly）方式檢查，而回傳結果則以共變（covariantly）方式檢查；其餘組成部分則保留精確的型別同一性與上下文需求。相較之下，`where F = fn(A) -> B` 是一個精確的型別等式，而非可呼叫寬容度。原始碼檢查器與保留的封存檔宣告皆維護這項區分。

協定可以在自身的型別參數上施加可呼叫約束邊界。例如，`Family<A, R: fn(A, A) -> Bool>` 在 `A` 為 `Int` 時，允許 `R` 為 `fn(Int, Int) -> Bool`。實作區塊與動態協定型別會檢查相同的可呼叫約束邊界。若第二個參數型別為 `Bool`、回傳值為 `Int` 或屬於非同步可呼叫物件，則無法通過此範例的檢查。泛型實作可以提供自己匹配的可呼叫約束邊界。

### 相關型別約束 {#associated-type-bounds}

約束協定的相關型別（associated type）：

```verum
fn show_all<I: Iterator>(it: I)
    where I.Item: Display,
          I.Item: Clone
{
    for item in it { print(item); }
}
```

### 條件實作 {#conditional-implementations}

實作區塊本身也可以對約束邊界進行泛型化：

```verum
implement<T: Display> Display for List<T> {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str("[")?;
        let mut first = true;
        for item in self.iter() {
            if !first { f.write_str(", ")?; }
            item.fmt(f)?;
            first = false;
        }
        f.write_str("]")
    }
}
```

**唯有當** `T` 實作了 `Display` 時，`List<T>` 才會實作 `Display`。

### 依具現化分派 {#per-instantiation-dispatch}

當固有 `implement` 區塊將一個或多個型別參數固定為具體型別時，該處定義的方法**僅**能在匹配的具現化上存取。`core.sys.mmio` 正是以此方式為帶有存取權限標籤的型別（例如 `MmioRegister<T, MODE>` 與 `VerifiedRegister<T, MODE>`）建模：

```verum
// `read` 僅在 MODE = ReadOnly / ReadWrite / WriteOneToClear 時存在。
implement<T: Copy> MmioRegister<T, ReadOnly>  { fn read(&self) -> T { … } }
implement<T: Copy> MmioRegister<T, ReadWrite> { fn read(&self) -> T { … } }

// `write` 僅在 MODE = WriteOnly / ReadWrite / … 時存在。
implement<T: Copy> MmioRegister<T, WriteOnly>  { fn write(&self, value: T) { … } }
implement<T: Copy> MmioRegister<T, ReadWrite>  { fn write(&self, value: T) { … } }

fn drive(status: MmioRegister<UInt32, ReadOnly>) {
    let v = status.read();       // ✓ ReadOnly 具有 `read`
    status.write(0x0001);        // ✗ 型別檢查時發生 E400 — ReadOnly 沒有 `write`
}
```

匹配時會使用所選實作的完整接收者型別：

- 實作的參數會從接收者推導出來，且必須滿足其宣告的約束邊界。同一個參數重複出現時必須保持一致。
- 具體引數與巢狀引數會保留其宣告同一性、參考權限與可呼叫約束邊界。型別別名會解析為其宣告的目標型別。
- 值引數會保留其純量分類（scalar sort）與宣告的值域。精化述詞必須在雙向上描述相同的允許值集合。
- 一般的呼叫點推導變數可以被推導。呼叫端的全稱量化（universally quantified）參數則保留其同一性，且不能被候選實作特化。

方法參數會獨立於實作的接收者參數之外，從該次方法呼叫中推導出來。

## Where 子句 {#where-clauses}

當約束邊界變得複雜時，請將它們移至 `where` 子句：

```verum
fn process<T, U>(xs: List<T>, f: fn(T) -> U) -> List<U>
    where T: Clone + Debug,
          U: Eq,
          type U.Item: Display      // 相關型別約束邊界
{
    xs.iter().map(|x| f(x.clone())).collect()
}
```

單一函式上可以疊加四種契約／約束子句形式——兩種置於 `where` 之下（約束邊界／meta），以及兩種契約子句（裸關鍵字，外加用於後置條件的 `where ensures`）：

- `where T: Bound` — 泛型約束（緊接在 `where` 關鍵字之後）。
- `where meta <expr>` — 針對泛型的編譯期述詞。
- `requires <expr>` — 前置條件（precondition）子句。裸寫，獨立佔用自己的簽章行；多個述詞可以使用逗號分隔（`requires a, b`），或重複 `requires` 關鍵字。
- `ensures <expr>` — 後置條件（postcondition）子句。裸寫（`ensures p, q` 或重複 `ensures` 子句），或使用 `where ensures <expr>`（以逗號分隔的 `ensures` 項目）。

`where requires` 目前**無法**通過語法解析——請一律使用裸寫的 `requires` 關鍵字撰寫前置條件。

完整語法請參閱 [language/functions](/zh-tw/docs/language/functions#contracts) 與 [驗證 → 契約](/zh-tw/docs/verification/contracts)。

## Meta 參數 {#meta-parameters}

**meta 參數（meta parameter）**是一個參與型別同一性的編譯期數值。寫作 `N: meta Int` 即可宣告一個以 `Int` 為載體的值參數。型別參數與值參數各自佔據其宣告位置；數值無法取代型別引數，型別也無法取代值引數。

```verum
type Cell<N: meta Int> is { value: () };

fn id<N: meta Int>(cell: Cell<N>) -> Cell<N> { cell }

fn explicit_call(cell: Cell<7>) -> Cell<7> { id<7>(cell) }
fn inferred_call(cell: Cell<7>) -> Cell<7> { id(cell) }
fn forward<M: meta Int>(cell: Cell<M>) -> Cell<M> { id(cell) }
```

每次呼叫都會具現化該函式自身的參數。在 `inferred_call` 中，`Cell<7>` 決定了 `N`；在 `forward` 中，回傳結果保留了呼叫端的 `M`。`Cell<1>` 與 `Cell<2>` 是不同的型別。兩個各自獨立宣告的參數不會僅因為載體都是 `Int` 或共用相同名稱而變成相等。

固定長度陣列可以在其長度位置攜帶一個值參數。給定參數 `bytes: &mut [Byte; N]`，擁有 12 位元組陣列的呼叫端可以明確提供 `<12>`，或讓引數自動決定 `N`。若為該陣列傳入 `<16>`，則會產生長度不匹配的錯誤。

### 值域 {#value-domains}

精化（refinement）限制了可以傳入哪些數值：

```verum
type Extent<N: meta Int{>= 0}> is { value: () };

fn preserve<N: meta Int{>= 0}>(x: Extent<N>) -> Extent<N> { x }
fn accept_zero(x: &Extent<0>) {}
fn accept_positive<M: meta Int{> 0}>(x: &Extent<M>) {}
fn preserve_positive<M: meta Int{>= 7}>(x: Extent<M>) -> Extent<M> {
    preserve(x)
}
```

同一性（identity）與值域（domain）是兩項獨立的義務：

- 常數必須滿足宣告的精化條件。`Extent<-1>` 會被拒絕。
- 符號引數所宣告的值域必須能蘊涵所要求的值域。在此例中，`M > 0` 與 `M >= 7` 各自都能推導出 `M >= 0`。未受約束的 `M: meta Int` 無法作為 `Extent<M>` 的引數。
- 明確提供的函式引數與推導出的引數必須滿足相同的值域。型別推導不會免除精化條件。型別別名亦保留這些義務。

行內 meta 值域可以明確命名其參數。在 `N: meta USize {N > 0}` 中，`N`、`it` 與 `self` 皆指向該同一個值。跨匯入、函式呼叫與實作作用域時，該繫結仍附著於其原始宣告上；呼叫端可以使用不同的參數名稱。從型別別名繼承而來的精化條件會保留該別名自身的繫結。明確的精化繫結器僅繫結其所宣告的名稱。

符號值域檢查支援基本整數參數與在其載體範圍內精確表示的整數字面值之間的比較與布林組合。未知述詞與不支援的運算式會被拒絕；單純相同的述詞文字本身並不構成證明。

### Const 泛型 {#const-generics}

舊式拼字 `const N: Int` 同樣用於宣告一個值參數。在新程式碼中請優先使用 `N: meta Int`；保留 `const` 僅是為了相容既有宣告。

```verum
type LegacyCell<const N: Int> is { value: () };

fn legacy_id<const N: Int>(cell: LegacyCell<N>) -> LegacyCell<N> { cell }
fn legacy_call(cell: LegacyCell<7>) -> LegacyCell<7> { legacy_id<7>(cell) }
```

### 泛型位置中的常數運算式 {#const-expressions-in-generic-positions}

諸如 `2 + 3` 之類的封閉算術運算式會在檢查值引數之前先行求值。傳遞既有參數會保留該參數的同一性。一般符號索引算術目前不被表示：`Extent<N + 1>` 與 `Extent<N - 1>` 皆會被拒絕，即使其結果可滿足所需的值域亦然。它們不能被悄悄當作 `Extent<N>` 來處理。

相關型別族（associated type families）亦支援值參數（`meta Int`、`meta Bool`、精化值域，以及混合型別／值望遠鏡（telescopes）），並具備由宣告所擁有的載體同一性與值域檢查；請參閱 **[協定 → 泛型關聯型別（GAT）](/zh-tw/docs/language/protocols#generic-associated-types-gats)**。

### 執行期與程式庫邊界 {#runtime-and-library-boundaries}

VBC（Verum 位元組碼）會在函式簽章、呼叫與位元組碼序列化過程中保留由宣告所擁有的值參數。明確引數、從具名引數推導以及從另一個泛型函式轉發，皆使用相同的見證槽位（witness slots）。方法的區域參數與其接收者的參數保持分離，即使它們名稱相同亦然。

VBC 將整數值引數存放在一個有號 64 位元槽位中，並由宣告提供整數型別。因此，當方法轉發一個推導出的 `USize` 維度時，會保留其無號範圍。數值必須同時符合其宣告型別與該槽位大小。例如，`UInt8` 可承載 255，而超過 9,223,372,036,854,775,807 的 `UInt64` 值則會超出該槽位。

目前原始碼檢查器會拒絕在帶有 `N: meta UInt8` 的自由函式呼叫中使用諸如 `7_u8` 的明確引數。從具名接收者進行推導則適用於正數的 `USize` 矩陣維度。

程式庫中繼資料必須保留宣告的值參數與值域。被抹除的執行期型別無法建立這些保證。對於缺少原始碼宣告的中繼資料，請重新建置該程式庫，而非依賴推導出的參數名稱或未受約束的替代型別。

## 高階型別 (HKT) {#higher-kinded-types-hkt}

型別建構子（接收型別的型別）是一等公民（first-class）：

```verum
type Functor<F<_>> is protocol {
    fn map<A, B>(x: F<A>, f: fn(A) -> B) -> F<B>;
};

implement Functor<Maybe> for Maybe {
    fn map<A, B>(x: Maybe<A>, f: fn(A) -> B) -> Maybe<B> {
        match x {
            Maybe.Some(a) => Maybe.Some(f(a)),
            Maybe.None    => Maybe.None,
        }
    }
}
```

`F<_>` 是一個 kind 為 `Type -> Type` 的型別建構子。`F<A>` 則是將其套用於 `A`。

### 明確的 kind 標註 {#explicit-kind-annotations}

兩種等價的語法：

```verum
// 預留位置形式：
type Functor<F<_>> is protocol { ... };

// Kind 標註形式：
type Functor<F: Type -> Type> is protocol { ... };
```

更高階的 kind：

```verum
type Arr<F: Type -> Type, G: Type -> Type> is protocol {
    fn run<A>(x: F<A>) -> G<A>;
};

type HigherOrder<F: (Type -> Type) -> Type> is protocol { ... };
```

## 存在型別 {#existential-types}

將具體型別隱藏在協定約束邊界之後：

```verum
fn make_iter() -> some I: Iterator<Item = Int> {
    (0..10).filter(|n| n % 2 == 0)
}
```

呼叫端看到的只是「*某個*產生 `Int` 的迭代器」——他們可以進行迭代，但不知道具體型別。三個相關但截然不同的概念：

- `some I: P`（位於回傳位置）—— 存在型別（existential）本身：此函式將一個具體型別隱藏在約束邊界 `P` 之後，該型別由函式決定，對呼叫端是不透明的（opaque）。
- 一般的泛型約束 `<T: P>`（位於參數位置）—— 由呼叫端選擇具體型別；函式會針對每個型別進行單態化（monomorphised），與[靜態 vs 動態分派](/zh-tw/docs/language/protocols#static-vs-dynamic-dispatch)相同。明確的 `<T: P>` 參數為慣用風格，而語法亦接受寫作 `implement P`（或上下文別名 `impl P`）的靜態協定型別。
- `dyn T` —— 透過 vtable 實現的執行期多型；效率較低，但支援異質集合。

存在型別別名：

```verum
type Plugin is some P: PluginInterface;
```

請參閱 [language/types](/zh-tw/docs/language/types#existential-opaque-types)。

## 型別層級函式 {#type-level-functions}

在編譯期從型別計算出型別：

```verum
type Apply<F<_>, A> is F<A>;

type ListOr<T> is List<Maybe<T>>;
```

右側是使用這些參數的型別運算式；沒有需要執行的函式主體——編譯器會在具現化時直接替換。

## 上下文參數 {#context-parameters}

函式可以對其使用的*上下文（context）*進行抽象：

```verum
fn forward<using C>(msg: Message) using [C, Logger]
    where C: MessageSink
{
    C.send(msg);
    Logger.info("forwarded");
}

// 呼叫端進行特化：
forward<Kafka>(msg);
forward<Redis>(msg);
```

上下文多型（Context polymorphism）讓你可以撰寫高階組合器，將回呼函式的上下文**傳播**給呼叫端：

```verum
fn map_context<T, U, using C>(
    items: List<T>,
    f: fn(T) -> U using C,
) -> List<U>
    using [C]       // 呼叫端也必須提供 C
{
    items.iter().map(f).collect()
}
```

## Rank-2 多型 {#rank-2-polymorphism}

型別為 `fn<R>(...)` 的欄位持有一個對所有 `R` 皆適用的函式。每次呼叫都可以提供自己的累加器（accumulator）型別。該欄位可以在這些呼叫之間保有相同的捕獲值。

同步的 rank-2 函式可以依值傳遞給接受 `async fn<R>` 且具有相同引數型別、回傳值與上下文需求的參數。宣告為 `fn<R>` 的參數則要求同步函式。

```verum
type Reducer<A, R> is fn(R, A) -> R;
type Family<A> is { step: fn<R>(Reducer<A, R>) -> Reducer<A, R> };

fn family<A>() -> Family<A> {
    Family { step: |sink| sink }
}

fn sum(total: Int, item: Int) -> Int { total + item }
fn flip(seen: Bool, item: Int) -> Bool { seen || item == 7 }

fn example() -> Bool {
    let both = family<Int>();
    let first: Reducer<Int, Int> = (both.step)(sum);
    let second: Reducer<Int, Bool> = (both.step)(flip);
    first(61, 12) == 73 && second(false, 7)
}
```

兩次呼叫皆消耗整數項目。第一個化簡器（reducer）將它們加總至整數累加器；第二個則在某個項目等於七時更新布林值。若將一個特化給整數累加器的函式指派給 `step`，將會失敗，因為該欄位也必須接受其他累加器型別。

名稱 `R` 在欄位的函式型別內有效。建構該欄位時，閉包參數 `sink` 會從該宣告取得其型別。

在以 `verum-source-pi-id/1` 檢查的相依定理簽章中，rank-2 函式型別也可以純粹對 meta 參數進行量化並帶有空的值參數串列——例如 `fn<i: meta X>() -> E(w(r(i)), w(i))`——而無須額外的虛擬執行期參數。明確的項套用（`law(j)`）會具現化所繫結的 meta 參數，並在原生證明重播下繁飾（elaborates）為與 `forall i: X. ...` 相同的相依積（dependent product）；請參閱[知識系統驗證設定檔](/zh-tw/docs/verification/knowledge-systems#exact-verum-source-profile)。

## 生命週期 / 區域參數 {#lifetime-region-parameters}

語法在任何可出現型別參數的位置皆接受生命週期標註，因此這段程式碼可以通過語法解析：

```verum
fn longest<'r>(a: &'r Text, b: &'r Text) -> &'r Text {
    if a.len() >= b.len() { a } else { b }
}
```

**它不會約束任何事物。** 生命週期標註在解析後便會被丟棄：`&'static Text` 與 `&Text` 的檢查結果完全相同，且標註彼此不一致的簽章會被完全比照標註一致的簽章一樣接受。Verum 的參考安全性來自會實際讀取程式碼的 CBGR（基於權能與世代的參考）與逃逸分析——而非來自這些標註。

即使要寫，也請僅將其作為文件說明之用，切勿指望編譯器會以此為依據強制檢查。區域*推導（inference）*才是保證所在；請參閱[參考](/zh-tw/docs/language/references)。

## 宇宙多型 {#universe-polymorphism}

宇宙（Universes）區分型別與包含它們的宇宙。明確的層級（level）參數需要專案的型別系統設定：

```toml
[types]
universe_polymorphism = true
```

自由函式可以保留型別層級值的宇宙：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

另一種寫法宣告了相同種類的層級參數：

```verum
fn retain_at<u: Level>(value: Type(u)) -> Type(u) { value }
```

每次呼叫都會獨立具現化 `u`；檢查函式主體時會將其保持為剛性（rigid）。層級參數既不是一般的型別參數，也不是執行期值。諸如 `A: Type(u)` 的宇宙形成約束邊界以及帶有宇宙的高階簽章目前不被接受。對於一般的值多型，請使用 `fn identity<A>(value: A) -> A { value }`。

關於層級架構、匯入的簽章、已檢查的層級推導及其限制，請參閱 [universes](/zh-tw/docs/language/universes)。

## 泛型參數的預設值 {#defaults-on-generic-parameters}

```verum
type Config<T = DefaultConfig> is { ... };
type HashTable<K, V, H: Hasher = DefaultHasher> is { ... };
```

當呼叫端省略該型別引數時，便會使用預設值（請注意，`core.collections.Map<K, V>` 本身接受兩個型別參數，並使用 `DefaultHasher`）：

```verum
let m: HashTable<Text, Int> = HashTable.new();
// H 預設為 DefaultHasher

let m: HashTable<Text, Int, CustomHasher> = HashTable.new();
// H 明確指定為 CustomHasher
```

排在後方的預設值可以使用先前的型別引數。例如，在 `Packet<A, B = Boxed<A>, C = B>` 中，寫下 `Packet<Int>` 會讓 `B` 與 `C` 兩者皆獲得型別 `Boxed<Int>`。寫下 `Packet<Int, Bool>` 則會讓 `C` 獲得型別 `Bool`。

諸如 `V = S.Item` 的預設值會透過 `S` 上所宣告的協定約束邊界來選取 `Item`。即使該具體型別另外實作了另一個同樣有名為 `Item` 之相關型別的協定，此規則依然成立。

## 一致性與孤兒規則 {#coherence-and-orphan-rules}

唯有當下列條件**任一**成立時，`implement P for T` 才具有一致性（coherent）：

- `T` 定義於目前的 cog 中，**或**
- `P` 定義於目前的 cog 中。

這就是**孤兒規則（orphan rule）**：它防止兩個不同的 cog 以不相容的方式為同一個外部型別實作同一個協定。

違規目前會回報為 `[coherence]` 警告而非直接拒絕——程式碼仍可編譯與執行。關於診斷訊息與替代寫法，請參閱[協定 → 一致性](/zh-tw/docs/language/protocols#coherence-orphan-rule)。

特化階層（specialisation hierarchy）允許*更具體*的實作區塊覆寫*較不具體*的實作區塊：

```verum
implement<T: Display> MyProto for T { ... }          // 泛型實作區塊
@specialize
implement MyProto for Text { ... }                    // 當 T = Text 時勝出
```

請參閱 [language/protocols](/zh-tw/docs/language/protocols#specialisation)。

## 泛型合一常見陷阱 {#generic-unification-gotchas}

### `T: U` 與 `T = U` 的差異 {#t-u-instead-of-t-u}

`T: U` 是約束邊界（*T 實作了 U*）。`T = U` 則是相等性約束（*T 與 U 為相同型別*）。兩者看起來很像，但作用截然不同：

```verum
where T: Into<U>     // T 可以轉換為 U
where T = U          // T 字面上就是 U（限制性更強）
```

### 變異性 {#variance}

Verum 不會在型別參數上暴露變異性（variance）標註。`Container<T>` 與 `Container<U>` 之間的子型別關係要求 `T = U`，僅少數標準程式庫型別除外（`&T` 對 `T` 共變，`fn(T) -> U` 對 `T` 逆變且對 `U` 共變）。這讓型別系統保持簡潔，代價是需要少數原本可自動獲得的顯式轉換。

### 型別推導深度 {#type-inference-depth}

深層巢狀泛型可能會讓推導停滯。當求解器報錯時，請標註中間型別：

```verum
let processed: List<Result<Parsed, Error>> =
    raw.iter()
       .map(|x| parse(x))
       .collect();
```

## 延伸閱讀 {#see-also}

- **[型別](/zh-tw/docs/language/types)** — 型別語法。
- **[協定](/zh-tw/docs/language/protocols)** — 相關型別與 GATs。
- **[相依型別](/zh-tw/docs/language/dependent-types)** — Σ / Π / 路徑型別。
- **[權能型別](/zh-tw/docs/language/capability-types)** — `T with [...]`。
- **[精化型別](/zh-tw/docs/language/refinement-types)** — 參數上的精化條件。
