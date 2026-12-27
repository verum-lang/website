---
sidebar_position: 8
title: 函式
description: "Verum 文件：函式。"
locale: "zh-tw"
canonicalId: "language/functions"
canonicalSha256: "59f72f6eb206215e"
slug: "/zh-tw/docs/language/functions"
---

# 函式 {#functions}

## 快速開始 {#quick-start}

在單一可執行範例中結合 `pure fn`、高階函式參數（`fn(Int) -> Int`）以及 `&mut` 參數更新：

```verum
pure fn square(n: Int) -> Int {
    n * n
}

fn apply_twice(f: fn(Int) -> Int, x: Int) -> Int {
    f(f(x))
}

fn bump(counter: &mut Int, delta: Int) -> Int {
    *counter += delta;
    *counter
}

fn main() {
    assert_eq(apply_twice(square, 3), 81);
    let mut n = 10;
    assert_eq(bump(&mut n, 5), 15);
    assert_eq(n, 15);
    print(f"functions ok: {apply_twice(square, 3)}, n={n}");
}
```

## 結構剖析 {#anatomy}

```verum
public async fn invoke(callback: async fn(&mut Int) -> Int,
                       counter: &mut Int) -> Int {
    callback(counter)
}
```

由外而內：

- `public` —— 可見性；亦可寫為 `pub`。
- `async` —— 允許非同步操作；呼叫會即時執行（eagerly）並回傳其宣告的結果。
- `fn` —— 函式宣告。
- `callback: async fn(&mut Int) -> Int` —— 帶有明確非同步合約的可呼叫參數。
- `counter: &mut Int` —— 可變參考參數。
- `-> Int` —— 結果型別，不帶有隱含的 future 包裝。
- `{ ... }` —— 函式主體；其最後一個運算式提供回傳結果。

泛型參數、`using [...]` 上下文需求、具型別的錯誤邊界，以及前置／後置條件皆為獨立的簽章組成部分。上下文提供執行時期相依性；計算屬性則描述從函式主體推論出的操作。可呼叫物件的標註本身並不確立純粹性（purity）。請參閱[上下文注入](./context-system.md)、[錯誤處理](./error-handling.md)與[非同步與並行](./async-concurrency.md)。

## 函式修飾符 {#function-modifiers}

可見性置於函式修飾符之前（在 `verum.ebnf` 中，`visibility` 與 `function_modifiers` 為分開的產生式）。可見性形式包含 `public`（或簡寫 `pub`）、`public(cog)`、`public(super)`、`public(in path)`、`internal`（目前僅限於定義該項目的模組）、`protected`，以及 `private`（省略時為預設值）。

`function_modifiers` 的順序至關重要：

| 修飾符 | 意義 | 隱含效果 |
|--------|------|----------|
| `pure` | 要求檢查推論出的計算屬性 | 不做上下文子句展開；請見下方限制 |
| `meta` / `meta(N)` | 可於第 N 階段（stage N）編譯時期執行 | `pure`；僅能 `using` meta 上下文 |
| `async` | 即時執行並回傳宣告的結果 | 需另建任務時請用 `spawn`；明確的 future 擁有自身的輪詢合約 |
| `cofix` | 餘歸納不動點（核心遞迴，corecursive） | 必須通過生產力（productivity）檢查 |
| `unsafe` | 可執行未檢查的操作 | 呼叫端需要 `unsafe { ... }` 區塊 |

修飾符與上下文需求表達不同的合約。特別要注意的是，`async` 並不要求純粹性，而 `using [...]` 宣告的是執行時期相依性，而非一組計算屬性。

### 簽章順序範本 {#signature-order-template}

每個 Verum 函式簽章皆遵循單一規範子句順序（`grammar/verum.ebnf`）：

```verum
@verify(formal)                                 // 1. attributes
public                                          // 2. visibility (public | pub | public(cog) | ...)
pure async unsafe                               // 3. modifiers (pure -> meta -> async -> cofix -> unsafe)
fn process<T: Ord>(items: &List<T>) -> Int      // 4. fn name<generics>(params) -> ReturnType
    using [Logger, Database]                    // 5. runtime DI contexts
    where T: Display                            // 6. generic bounds
    requires items.len() > 0                    // 7. preconditions
    ensures result >= 0                         // 8. postconditions
{
    items.len()
}
```

### 純粹性與計算屬性 {#purity-and-computational-properties}

`pure fn` 會檢查其主體與所呼叫可呼叫物件的計算需求。其屬性規則會排除 `IO`、`Async`、`Mutates`、`ReadsExternal`、`WritesExternal`、`FFI` 與 `Spawns`，但允許 `Fallible`、`Divergent` 與 `Allocates`：純粹性並不保證終止性或不會失敗。針對特定資源的屬性變體並未全數涵蓋於此排除規則中；請參閱[屬性需求實作](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/computational_properties.rs)。

純函式可以更新自身所擁有記錄的欄位。透過可變參考對同一欄位賦值則會改變呼叫端的記錄，因而產生 `Mutates`。透過 `DerefMut` 進行的隱含欄位存取遵循相同規則。讀取欄位則會維持純粹邊界。

預設引數運算式以及 `requires`/`ensures` 子句同樣會計入受檢函式的邊界中。這些運算式中的未知操作在透過轉發包裝器（forwarding wrapper）傳遞時仍保持為未知。

當編譯器能夠追蹤每一條可達呼叫並排除暫停（suspension）時，遞迴函式即可滿足同步回呼的需求。這也適用於不同模組間的相互遞迴函式。若有可達的非同步呼叫或未解析呼叫，則會使該邊界保持開放。同步遞迴函式仍可能無限期執行。

呼叫需求源自所選可呼叫物件的型別。已知的主體足跡（footprint）或已宣告的限制皆可確立所需屬性；缺乏資訊則無法確立純粹性。特別是，`fn(A) -> B` 與 `async fn(A) -> B` 兩者單憑本身都無法保證純粹回呼。

型別為 `pure fn(A) -> B` 的參數要求一個操作符合純粹邊界的同步回呼。相同邊界亦適用於局部量化的回呼，例如 `pure fn<T>(T) -> T`。

```verum
pure fn difference(a: Int, b: Int) -> Int { a * 2 - b }

fn apply(f: pure fn(Int, Int) -> Int, a: Int, b: Int) -> Int {
    f(a, b)
}

fn forward() -> Int { apply(difference, 27, 11) } // 43
fn reverse() -> Int { apply(difference, 11, 27) } // -5
```

呼叫借來的純函式會檢查其呼叫本身；若取得其所有權，則還必須計入其擷取環境（captures）的清理工作。在型別索引中，套用於穩定輸入的無上下文純回呼會保留該回呼的身分以及引數的順序。例如，給定 `p: C.at(f(x))`，將 `p` 作為 `C.at(g(x))` 回傳時，需要有證據證明兩者的索引值一致。

當閉包或具名函式的具體原始碼方法所呼叫的皆為其他同步操作時，便能滿足同步回呼參數的要求。當主體對擁有值進行迭代時，檢查器會追蹤選定的 `into_iter` 與 `next` 方法，並檢查游標及其元素的清理作業。函式或閉包在回傳時會釋放其仍擁有的傳值參數；回傳整個參數則會將所有權轉交給呼叫端。回呼可以將兩個仿射記錄各自的唯一欄位傳給同步函式。例如，在 `sink(left.take(), right.take())` 中，每次 `take` 都會消耗其記錄並回傳該欄位。若記錄帶有自訂解構子，或提早回傳使其未被消耗，其清理作業仍計入回呼的邊界中。若記錄建構子儲存了回呼的複本，其擷取環境會在回傳的記錄中持續存活；而帶有自訂 `Drop` 的輸入記錄在原始複本離開作用域時，仍可能執行該解構子。這些路徑中只要有任何未知操作，就會使回呼邊界維持開放。舉例來說，回呼可用 `parse_int()` 解析 `Text`，再以 `Result.map` 轉換成功值並以 `Result.map_err` 轉換錯誤。兩項轉換皆須符合各自宣告的同步回呼型別；傳入非同步轉換會在需要同步回呼的呼叫點失敗。

相同規則亦適用於 `@intrinsic(...)`：檢查其運算元並不會確立該操作本身的計算屬性。若沒有已知的操作合約，檢查器會保留無限制的足跡，並拒絕將其作為純粹性的證據。降階為常數的操作會從標準 VBC 登錄表取得其純粹合約；這並不會賦予執行時期操作或其引數純粹性。具檢查的純量加法、減法、乘法與帶號除法具有建構值邊界（value-construction bound）：它們可能配置其 `Maybe` 結果並可能配置失敗，但不會呼叫使用者程式碼或存取外部狀態。算術溢位會以 `Maybe.None` 表示。此邊界也適用於選定的資料建構子，且獨立於其引數的需求之外。被編譯目標的 `@cfg` 述詞排除的陳述式不會貢獻任何屬性。

無主體的內建（intrinsic）宣告僅繼承其所選 VBC 降階所確立的邊界，包含透過匯入別名的情況。在原始碼主體上加註內建標註並不會取代對該主體的檢查。同步邊界會排除暫停，但不會確立純粹性，也不會移除引數運算式的需求。未分類的操作仍保持無限制。

Text 位元組長度與位元組檢視、切片長度以及內建的切片／陣列指標檢視皆具有建構值邊界。它們會讀取提供的輸入，並可能配置或失敗；其運算元的計算仍保有各自的需求。

純參考包裝器（reference-only wrapper）在完整主體受檢之前，若直接將宣告的參數轉發至該選定的操作，即可保留該內建操作的邊界。泛型參數必須屬於該宣告、引數型別必須完全一致，且任何純量轉換都必須通過一般的轉型檢查。額外的可執行工作、隱藏輸入或未經證明的轉換皆不會繼承此證據。

當方法主體通過檢查後，其推論出的邊界會保留附著在該方法上，供直接呼叫與作為函式值使用。其他同名的不同方法無法提供該證據。

當記錄欄位與執行個體方法同名時，成員運算式會讀取該欄位。否則，選定的方法（例如 `counter.read`）在成為可呼叫物件時仍保留具體的接收者（receiver）型別，而其一般參數、回傳結果與非同步邊界依然適用。舉例來說，`async fn read(&self, n: Int) -> Int` 方法可儲存為 `async fn(Int) -> Int`；需要 `fn(Int) -> Int` 的取用端則會拒絕它。匯入的 `pure fn` 簽章即使在實作主體不可用時，仍會提供同步邊界。

對於前向呼叫與匯入宣告，推論出的屬性資訊有時可能無法取得。因此，即使某個函式的實作實際上是純粹的，在缺乏足夠證據時於純函式內部呼叫它仍可能被拒絕。目前並不保證支援與宣告順序無關的屬性推論，也不保證透過已編譯程式庫的完整屬性傳遞。

上下文需求則是獨立的機制。`using [C]` 宣告執行時期相依性，且不允許出現在純函式中。`using [!C]` 並非純粹性標註，且目前尚未完全強制禁止在主體中使用上下文。諸如 IO 之類的計算屬性亦非隱含可用的上下文宣告。有關支援的上下文檢查，請參閱[上下文注入](./context-system.md)。

## 參數 {#parameters}

參數可使用模式，而不僅是名稱：

```verum
fn area(Rect { width, height }: &Rect) -> Float {
    width * height
}

fn process((head, tail): &(Item, List<Item>)) { ... }
```

接收者（receiver）參數使用專用形式：

```verum
fn method(&self) { ... }               // 不可變借用
fn mutate(&mut self) { ... }           // 可變借用
fn consume(self) { ... }               // 傳值消耗
fn read_checked(&checked self) { ... } // 經證明安全的借用
```

在安全的同步函式上，具名 `&T` 或 `&mut T` 參數上的 `@noescape` 會將借用限制於該次呼叫期間。實作可以讀取被參考物件，也能透過可變參考修改它；但回傳該借用、將其存入存活更久的物件，或在回傳的閉包中擷取它，皆會構成生命期錯誤。原本已儲存在被參考物件中的參考在複製時仍保有自身原有的生命期。

`move` 閉包可以擁有一個記錄，並在每次呼叫時將其傳給受限作用域（scoped）的函式。若該函式將記錄中的共享參考複製到其回傳結果中，該結果借用的仍是原始的被參考物件；指向所擷取記錄自身欄位的參考則停留在該次呼叫範圍內。

在 `&self` 或 `&mut self` 上套用相同屬性，會將接收者的借用限制在該次呼叫內。方法可以回傳先前已儲存在接收者中的參考，前提是其被參考物件的生命期夠長；借用接收者自身的儲存空間並將該借用回傳則會構成生命期錯誤。諸如 `pair.exchange(first, last)` 之類的方法可以回傳兩個先前的舊值並儲存兩個新的參考，但每一個新的被參考物件都必須在呼叫端使用對應儲存參考期間保持存活。

協定實作會在接收者或引數位置繼承此項要求，即使實作中使用了不同的參數名稱亦然。呼叫端可以透過泛型協定約束或動態協定接收者傳入區域緩衝區。

### 預設參數值 {#default-parameter-values}

尾端參數可以宣告預設值運算式，每當呼叫省略該引數時便會加以求值：

```verum
const seed: Int = 42;

fn with_seed(value: Int = seed) -> Int {
    value
}

fn caller() -> Int {
    let seed = 7;
    with_seed()   // 使用宣告模組的 seed，求值為 42
}
```

預設引數求值強制執行四項編譯時期合約：

- **詞法作用域隔離。** 被省略的預設運算式會在其宣告模組的詞法作用域中求值（解析該宣告模組的常數、輔助函式、型別與接收者作用域）。它永遠不會擷取呼叫端的區域變數、呼叫端模組的繫結、呼叫端的回傳型別提示或呼叫端的泛型繫結。
- **循環與深度拒絕。** 直接與相互循環的預設引數鏈會在編譯時期遭到拒絕，且巢狀預設引數展開的深度上限為 8 層。
- **宣告的純量載體。** 序列化的字面值預設值會依據參數所宣告的語意純量載體進行驗證，而非根據被抹除的指標 ABI 槽位或文字型別提示。指標寬度的整數別名（`USize`、`UIntSize`、`usize`、`ISize`、`IntSize`、`isize` 及以其為基底的透明型別別名）皆保留其正負號特性與完整的 64 位元值域（`USize` 為 `0..=18446744073709551615`；`ISize` 為 `-9223372036854775808..=9223372036854775807`）。整數文字後綴必須符合宣告的載體；超出範圍的字面值、不符的後綴，以及在原始指標或不安全參考（`*const T`、`*mut T`、`&unsafe T`）上的純量字面值預設值皆會遭到拒絕。
- **封存檔匯入的預設值。** 純量字面值預設值會序列化於模組中繼資料中，並在跨已編譯封存檔邊界時以完整的載體檢查重播。非字面值的預設運算式相依於其定義時的詞法作用域，因此在呼叫從封存檔匯入的函式時若省略該引數，編譯器會以明確的診斷訊息拒絕，而非靜默失敗或回報引數數量錯誤。

### 函式型別中的參數名稱 {#names-in-function-types}

函式型別中的具名輸入可出現在後續的輸入型別與結果型別中。每次呼叫都會依照傳入順序代換其引數。在下方範例中，結果型別由傳給 `op` 的兩個值進行索引：

```verum
type IndexedResult is protocol {
    pure fn at(first: Int, second: Int) -> Type;
};

fn apply_at<C: IndexedResult>(
    op: fn(left: Int, right: Int) -> C.at(left, right)
) -> C.at(11, 27) {
    op(11, 27)
}
```

無上下文的 `pure fn` 宣告可作為索引使用。舉例來說，`difference(left, right)` 與 `difference(right, left)` 會選擇不同的索引；匯入別名會保留原始函式的身分。

```verum
pure fn difference(left: Int, right: Int) -> Int { left - right }

fn keep<C: IndexedResult>(
    left: Int, right: Int, value: C.at(difference(left, right), left)
) -> C.at(difference(left, right), left) {
    value
}
```

巢狀函式型別可以使用外層的輸入；同名的內層輸入會遮蔽外層輸入。在諸如 `Int where |x| true` 的精化型別內部引入的名稱僅屬於該述詞的區域作用域。

## 回傳 {#return}

函式主體中的最後一個運算式即為回傳值。`return expr;` 是用於提早回傳的控制流程運算子。

省略回傳型別標註時，可由函式主體推導而得。在公開邊界處請使用明確的回傳型別；不回傳任何值的函式其型別為 `()`。

泛型函式可以回傳對其擁有之參數呼叫借用方法的結果。在以下範例中，`take_first` 回傳時游標即被消耗，而選定的 `next` 實作決定了其項目能否比游標存活更久：

```verum
mount core.base.iterator.Iterator;
mount core.base.maybe.Maybe;

fn take_first<I: Iterator>(mut cursor: I) -> Maybe<I.Item> {
    cursor.next()
}
```

產生整數的游標可以傳值回傳它；從欄位複製共享參考的游標，只要原始目標仍然存活，也可以回傳該參考。回傳指向儲存在游標內部整數的參考則會產生 `E312` 錯誤，因為游標的儲存空間在回傳時即結束。相同檢查亦適用於透過轉發函式與匯入宣告的呼叫。

工作者（worker）可在等待輪詢（pending poll）期間保留指向呼叫端擁有資料的參考。舉例來說，包裝器可呼叫 `self.work.read(&mut self.clock)` 並將該工作者回傳給呼叫端。若選定的 `read` 在回傳的工作者中儲存了指向包裝器時鐘的參考，該呼叫會產生 `E312` 錯誤，因為時鐘會隨包裝器一同銷毀。當呼叫端從封存檔匯入實作時，亦適用相同檢查。

當函式從可變 `Maybe<F>` 槽位取出工作者時，同樣的規則也適用：它可以在 `Pending` 時將工作者放回，並在下次輪詢時從呼叫端擁有的資料讀取結果。即便函式僅回傳布林值，在工作者中儲存指向該次輪詢暫時上下文的參考仍會產生 `E312` 錯誤。

靜態方法也能回傳同類型的結果。例如，`Source<T>` 的實作可宣告 `origin<I: Feed<Item = T>>(input: I) -> T`。若選定的 `read` 方法從 `input` 複製既有的參考，`Source<&Int>.origin(input)` 便會回傳指向原始整數的參考，且該整數的生命期必須長於該結果。當 `origin` 將 `input` 轉發給呼叫 `read` 的泛型輔助函式時，亦適用相同要求。

元組可以將方法結果與原始輸入一同攜帶回傳。在下方範例中，`pair(73)` 會回傳 `(73, 73)`。對於帶有共享參考欄位的記錄，只要目標的生命期長於回傳的配對，選定的 `clone` 便可以複製該欄位的既有參考。

```verum
mount core.base.protocols.Clone;

fn pair<T: Clone>(value: T) -> (T, T) {
    let other = value.clone();
    (other, value)
}
```

宣告為 `List<T>` 的結果支援將直接產生的緊湊數值陣列複製到新的可擴展串列中，並受[將陣列作為串列回傳的限制](./types.md#returning-an-array-as-a-list)約束。這套規則套用於函式或閉包自身的回傳邊界。

透過 `?` 進行的錯誤傳遞會使用最內層函式或閉包的回傳邊界，除非同一可呼叫物件中的 `try` 處理了該失敗。記錄欄位、引數與標註區域變數的預期型別不會取代可呼叫物件的回傳型別。請參閱[錯誤傳遞](/zh-tw/docs/language/error-handling)。

## 產生器函式 {#generator-functions}

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

async fn* stream_events() -> Event using [Ws] {
    while let Maybe.Some(e) = Ws.next().await {
        yield e;
    }
}
```

**產生器宣告的是它「產出（yield）」的型別，而非回傳的型別。** `fn* fibonacci() -> Int` 是一個呼叫端會收到 `Iterator<Item = Int>` 的函式；`-> Int` 描述的是單次 `yield` 的值。若寫成 `-> Iterator<Int>`，意思會變成該產生器每次產出整座迭代器。

- `fn*` —— 同步產生器；宣告 `-> T`，呼叫端取得 `Iterator<Item = T>`。
- `async fn*` —— 非同步產生器；宣告 `-> T`，呼叫端取得 `AsyncIterator<Item = T>`，也就是 `Stream<T>`。

`grammar/verum.ebnf` 在 `yield` 產生式處明訂了此規則（`fn* range(n: Int) -> Int`），而標準程式庫也採用相同寫法：`core/shell/command.vr` 宣告了 `async fn* stream_lines(&self) -> Result<Text, ShellError>`，代表每次產出一個結果。

## 迴圈不變式與遞減量 {#loop-invariants-and-decreases}

受驗證函式內的迴圈可接受兩個子句：

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    decreases hi - lo
{
    ...
}
```

- `invariant` —— 必須在進入迴圈時與每次疊代結束後皆成立。
- `decreases` —— 一個良基（well-founded）度量值，每次疊代皆嚴格遞減，用以證明終止性。

## 合約 {#contracts}

### `requires` —— 前置條件 {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

多個前置條件可以在單一 `requires` 子句中以逗號分隔，或是透過在獨立行重複 `requires` 關鍵字加以合取。

### `ensures` —— 後置條件 {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

多個後置條件既可以在單一 `ensures` 子句中以逗號分隔，也可以透過重複 `ensures` 關鍵字來撰寫；後置條件亦接受 `where ensures <expr>`（`where requires` 無法通過剖析）。`result` 代表回傳值。完整子句文法請參閱**[驗證 → 合約](/zh-tw/docs/verification/contracts)**。

### 後置條件中的 `old(expr)` {#old-expr-in-postconditions}

`old(expr)` 擷取函式進入點時 `expr` 的值 —— 非常適合撰寫「差異變化」合約：

```verum
fn push<T>(xs: &mut List<T>, x: T)
    ensures xs.len() == old(xs.len()) + 1
{
    xs.push(x);
}
```

### `invariant` + `decreases` —— 迴圈合約 {#invariant-decreases-loop-contracts}

```verum
fn binary_search(xs: &List<Int>, key: Int) -> Maybe<Int>
    ensures result is Some(i) => xs[i] == key
{
    let (mut lo, mut hi) = (0, xs.len());
    while lo < hi
        invariant 0 <= lo && hi <= xs.len()          // 每次疊代皆成立
        decreases hi - lo                             // 嚴格遞減 → 保證終止
    {
        let mid = lo + (hi - lo) / 2;
        match xs[mid].cmp(&key) {
            Ordering.Less    => lo = mid + 1,
            Ordering.Greater => hi = mid,
            Ordering.Equal   => return Some(mid),
        }
    }
    None
}
```

`invariant` 與迴圈條件之否定的交集必須能蘊含後置條件。`decreases` 運算式則必須是非負的良基數值，且每次疊代皆嚴格遞減 —— 用以證明迴圈必然終止。

### 合約如何消解 {#how-contracts-are-discharged}

1. `requires` / `ensures` 子句會在 **Phase 3a**（合約）與 **Phase 4**（語意分析）產生 SMT 義務。
2. `invariant + decreases` 會在 Phase 4 產生迴圈局部義務。
3. 每項義務會依據函式的 `@verify(...)` 策略，分派至單一求解器配接器或投資組合（portfolio）策略處理。
4. 結果會以 SMT-LIB 指紋為鍵進行快取，並在增量建置之間重複使用。

完整語意請參閱**[驗證 → 合約](/zh-tw/docs/verification/contracts)**，引導式範例請參閱**[實戰指南 → 加入驗證](/zh-tw/docs/cookbook/adding-verification)**。

## 錯誤處理 {#error-handling}

```verum
fn parse_port(s: Text) throws(ParseError) -> Result<Int, Error>
{
    let n = s.parse<Int>()?;
    if n < 0 || n > 65535 {
        throw ParseError.OutOfRange(n);
    }
    Ok(n)
}
```

- `?` 會透過可呼叫物件的回傳轉換或其區域 `try` 處理常式傳遞 `Result.Err` 或 `Maybe.None`。
- `throw E` 建構並傳遞錯誤。在 `try ... recover` 區塊之外，若於沒有相符 `throws(...)` 子句的函式中使用 `throw`，將會發出編譯器警告（請在簽章上宣告 `throws(...)` 或於 `try ... recover` 中處理該錯誤）。

## 閉包 {#closures}

一般的 `fn(T) -> U` 值可以表示具名函式或帶有共享環境的閉包。閉包語法為 `|parameters| expression`；若無參數則寫作 `|| expression`。

可呼叫物件合約會提供省略之閉包參數的型別。當你明確標註某個參數時，該參數必須能接受呼叫端可能傳入的所有輸入；例如，接收 `Bool` 的閉包無法填入 `fn(Int) -> Int` 參數。對於所有 `A` 的選擇，`fn<A>(A) -> A` 亦適用相同規則。

轉型為函式型別需要簽章相容的可呼叫物件；整數或原始指標無法作為回呼，即使在 `unsafe` 區塊內亦然。

```verum
fn probe() -> Int {
    let value: Int = 7;
    let f = || value;
    f()
}
```

此函式回傳 `7`。建立閉包時會檢查每一個被擷取值的原始宣告型別。擁有的擷取物必須具備無限制使用權（unrestricted usage）：仿射或線性資源無法進入一般的共享可呼叫物件。缺乏型別證據會遭到拒絕，而非獲得複製許可；函式的參數與回傳型別並不描述其環境的所有權。

在直譯器中，不可變擷取會擁有一份依該擷取型別之一般值複製規則所建立的複本；複製所得的可呼叫物件會保留同一份環境，且其擷取的值會在最後一個可呼叫擁有者釋放時銷毀。從記錄欄位讀取並繫結可呼叫物件同樣會保留一個擁有者，結束該繫結並不會使記錄內的可呼叫物件失效。

泛型函式可以回傳一個呼叫所傳入函式的閉包。當該函式回傳所擷取之共享參考的複本時，回傳的參考仍指向原始值。在下方範例中，`later(4)` 會回傳指向 `value` 的參考，而 `probe_reference()` 會讀出 `73`：

```verum
fn relay_read<T>(read: fn(Int) -> T) -> fn(Int) -> T {
    move |n: Int| -> T { read(n) }
}

fn probe_reference() -> Int {
    let value = 73;
    let saved = &value;
    let read: fn(Int) -> &Int = move |_n: Int| -> &Int { saved };
    let later = relay_read(read);
    *later(4)
}
```

原始值必須在該參考的最後一次使用期間持續存活。若傳入的函式借用了其自身所擷取接收者的欄位，該接收者也必須在結果使用期間保持存活。

當回傳的閉包呼叫純回呼時，純回呼也承擔相同的儲存需求。輸入約束 `A: Copy` 讓每次呼叫能將引數傳給第一個回呼，並同步釋放原始引數。

```verum
mount core.base.protocols.Copy;

public fn compose<A: Copy, B, C>(
    first: pure fn(A) -> B, second: pure fn(B) -> C,
) -> fn(A) -> C {
    move |value: A| -> C { second(first(value)) }
}
```

將「加倍」接續「加三」組合後，會將 20 映射為 43；反轉回呼順序則會將 20 映射為 46、將 11 映射為 28。若泛型回呼可能回傳指向其自身擷取儲存區的參考，呼叫端必須證明該參考仍然有效。從已編譯模組匯入此組合函式時同樣會保留此檢查。

執行個體方法也可儲存為可呼叫物件。求值 `let read = make_counter().read` 會對 `make_counter()` 求值一次，並保留所得的接收者供後續每次呼叫使用；原始暫時值與可呼叫物件的複本各自遵循一般銷毀規則。若要儲存接受 `&mut self` 的記錄方法，請透過存活的可變參考加以繫結，例如 `let loan = &mut counter; let update = loan.update;`；透過 `update` 的呼叫接著就會修改 `counter`。若某個可變記錄需要具備所有權的擷取儲存格（capture cell），當該儲存格沒有具型別的生命週期時，編譯器會發出診斷訊息。

可變擷取使用共享儲存格。檢查會套用至儲存格的內容，因此將資源裝箱並不能繞過其所有權限制：

```verum
fn probe() -> Int {
    let mut value: Int = 7;
    let f = || { value = value + 1; value };
    f();
    f()
}
```

此函式回傳 `9`：兩次呼叫存取同一個儲存格。共享可呼叫物件並不保證獨立狀態或執行緒安全。明確的參考保留其參考型別，並持續受借用與生命期規則約束；此所有權檢查本身並不證明那些規則。可變擷取儲存格並不攜帶具所有權的可呼叫引數或被擷取的可呼叫擁有者所需的具型別生命週期；這些邊界會拒絕不支援的載體，而基於區域儲存格的呼叫仍在直譯器中可用。

泛型閉包會獨立於擷取值之外，保留其建立者的確切型別引數。即使在建立者回傳之後，包括閉包再建立另一個閉包的情況下，這些引數依然可用：

```verum
fn make<T>(value: T) -> fn() -> T {
    || { let inner = || value; inner() }
}

fn probe() -> Int {
    let f = make(7);
    f()
}
```

此函式回傳 `7`。不同的具現化會保留各自獨立的型別引數；呼叫、同步回呼與 panic 復原皆使用閉包自身的證據。原生特化（native specialization）會追蹤閉包建立並特化巢狀主體，從而移除動態型別引數。原生執行要求降階器（lowerer）仍能取得該可呼叫物件的確切產生者。於區域建立與複製的不可變環境具備具型別生命週期；當可呼叫值跨越參數、回傳值、聚合儲存或控制流程匯流處，且無法確立其產生者合約時，將會遭到拒絕。僅憑相符的簽章或符合預期形狀的指標並不會授予這份缺失的權限。全面回收所有具名函式值與可變環境超出原生降階合約的範圍。

遺漏引數、未解析的關聯型別以及具歧義的舊版泛型槽位皆會遭到拒絕。具名泛型函式值需要完整的預期可呼叫簽章才能決定其型別引數。帶有擷取值但未宣告擷取型別的舊版位元組碼必須重新建置。

閉包擁有自己的回傳與復原邊界。其 `?` 使用自身的回傳型別，無論是明確撰寫或從其可呼叫簽章推導而得；包圍閉包運算式的外層 `try` 並不會成為該閉包的處理常式。請參閱[巢狀可呼叫物件與復原](/zh-tw/docs/language/error-handling#nested-callables-and-recovery)。

## 前向宣告 {#forward-declarations}

在 `extern` 區塊與協定主體中，`fn` 以 `;` 結尾，而不帶有主體：

```verum
extern "C" {
    fn malloc(size: Int) -> &unsafe Byte;
    fn free(ptr: &unsafe Byte);
}

type Describable is protocol {
    fn describe(&self) -> Text;
};
```
