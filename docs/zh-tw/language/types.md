---
sidebar_position: 3
title: 型別
description: "Verum 的統一型別系統 — 基本型別、記錄型別、和型別、元組、陣列、切片、函式、泛型、精化型別、相依型別與權能型別。"
locale: "zh-tw"
canonicalId: "language/types"
canonicalSha256: "c62fc860bf38143e"
slug: "/zh-tw/docs/language/types"
---

# 型別 {#types}

Verum 僅有一種型別定義形式：`type Name is ...;`。接在 `is` 後方的內容決定了你所定義的型別種類——記錄型別、和型別、新型別（newtype）、型別別名、精化型別、相依對偶（dependent pair）或協定：

```verum
type Point is { x: Float, y: Float };                     // 記錄型別
type Shape is Circle { radius: Float } | Point;           // 和型別
type UserId is (Int);                                     // 新型別
type NonEmptyText is Text { self.len() > 0 };             // 精化型別
type Show is protocol { fn show(&self) -> Text; };        // 協定
```

所有語意化集合與字串型別皆採用能表達意圖的名稱——`List<T>`、`Map<K, V>`、`Set<T>`、`Text`、`Maybe<T>`、`Result<T, E>` 與 `Heap<T>`——而非與底層實作綁定的名稱。

## 基本型別 {#primitives}

| 型別 | 說明 |
|------|-------------|
| `Bool` | `true` 或 `false`（1 位元組） |
| `Int` | 標準 64 位元有號整數 |
| `Int8`、`Int16`、`Int32`、`Int64`、`Int128` | 指定位元寬度的有號整數 |
| `UInt8`、`UInt16`、`UInt32`、`UInt64`、`UInt128` | 指定位元寬度的無號整數 |
| `ISize`、`USize` | 平台指標寬度整數 |
| `Float` / `Float64` | 標準 64 位元 IEEE 754 浮點數 |
| `Float32` | 32 位元 IEEE 754 浮點數（請參閱下方 Tier 0 說明） |
| `Char` | Unicode 純量值（4 位元組，U+0000..U+10FFFF） |
| `Text` | UTF-8 字串（位於 `core.text`） |
| `Byte` | `UInt8` 的別名 |
| `()` | 單元型別（0 位元組） |
| `!` / `Never` | never 型別（無任何值的底層型別） |
| `unknown` | 頂層型別（使用前必須先進行型別縮窄） |

:::warning{title="`Float32` 在 Tier 0 不會縮窄"}
在 Tier 0 VBC（Verum 位元組碼）解譯器中，`Float32` 值會攜帶 `f64` 位元組態，並分派至 `Float` 方法：

```verum
let a: Float32 = 1.0;
print(f"{a.to_bits()}");        // 4607182418800017408 (f64 編碼；f32 為 1065353216)

let y: Float32 = 16777217.0;    // 2^24 + 1，無法以 f32 精確表示
print(f"{y}");                  // 16777217 (真正的 f32 會捨入為 16777216)

let small: Float32 = 1e-40;     // 在 f32 中為次正規數（subnormal）
print(f"{small.is_normal()}");  // true (以 f64 範圍求值)
```

型別系統會檢查 `Float32` 標註，但 Tier 0 在執行期仍保留 64 位元儲存空間。凡是結果取決於位元寬度的 `Float32` 方法（`to_bits`、`from_bits`、`is_normal`、`is_subnormal` 與捨入邊界），在解譯器中皆以 64 位元精度求值；而與寬度無關的檢查（`is_finite`、`is_nan`）在兩種寬度下的結果一致。
:::

## 空型別 {#empty-type}

型別 `!` 沒有任何值。發散（diverging）運算式可用於任何預期結果型別的位置，但這並不表示 `!` 等同於該型別。無論是 `()`、`unknown` 值或記錄實字（record literal），皆無法建構 `!`。型別別名會保留這項規則，而無關的名義型別（nominal type）拼寫也不會賦予任何特殊行為。

`core.math.logic.Void` 是 `!` 的別名。其 `Proof<P>` 記錄會保留實際的 `P` 型別值作為見證（witness）；任意整數並不能證明任意命題。

## 記錄型別（積型別） {#records-product-types}

```verum
type Point is { x: Float, y: Float };
type User  is { id: UserId, email: EmailAddr, age: Int { 0 <= self && self <= 150 } };
```

記錄實字：

```verum
let p = Point { x: 1.0, y: 2.0 };
let u = User  { id: my_id, email: em, age: 28 };
```

記錄實字必須列出該型別所宣告的**每一個**欄位：

```verum
let bad = Point { x: 1.0 };
// error: Missing required field 'y' of type Float in record construction
```

此規則適用於記錄實字出現的任何地方，不論其前導寫法為何——`Point { … }`、`implement` 區塊內的 `Self { … }`、帶有型別標註的 `let` 繫結，或是函式的回傳運算式。

記錄更新（record update）會從基礎值填入剩餘的欄位，這也是唯一允許只列出部分欄位的形式：

```verum
let p2 = Point { x: 3.0, ..p };    // 從 p 複製 y
```

### 欄位可見性 {#field-visibility}

匯出記錄型別時，未標記可見性的欄位對其宣告模組以外仍為私有。將欄位標記為 `public` 即可允許其他模組直接存取；亦可透過公開的工廠函式與存取器提供受控存取。上述範例是在宣告模組內部使用這些欄位。

在模式中讀取、寫入或具名匹配某個欄位時，必須具備該欄位的存取權限。建構記錄時必須具備每一個欄位的存取權限，包括透過 `..base` 或預設值提供的欄位。即使無法存取私有欄位，你仍可傳遞或借用該具名型別的值。

轉換為封閉的結構型記錄（closed structural record）並不會暴露私有欄位。轉換回具名型別時仍須具備建構該型別的權限，即使兩者的欄位名稱與型別完全相同亦然。

### 列多型 {#row-polymorphism}

記錄型別可以是*可擴展的（extensible）*——指定已知欄位，並透過尾端的列變數（row variable）讓其餘欄位保持開放。列多型（row-polymorphic）函式可搭配任何至少包含所列欄位的記錄使用：

```verum
// 接受任何含有 `x: Int` 欄位的記錄，不論其還包含什麼其他欄位。
// 列變數 `r` 會捕獲剩餘的欄位。
fn get_x<r>(p: { x: Int | r }) -> Int { p.x }

let p2d = Point   { x: 1, y: 2 };
let p3d = Point3D { x: 1, y: 2, z: 3 };

get_x(p2d);  // OK — r 與 { y: Int } 合一
get_x(p3d);  // OK — r 與 { y: Int, z: Int } 合一
```

多個已知欄位加上一個列變數：

```verum
fn greet<r>(u: { name: Text, age: Int | r }) -> Text {
    f"Hello, {u.name}!"
}
```

巢狀列多型——每個內層記錄都可以帶有自己的列變數：

```verum
fn get_inner_name<r, s>(n: { inner: { name: Text | s } | r }) -> Text {
    n.inner.name
}
```

沒有列變數的封閉記錄要求欄位集合精確匹配；列多型程式碼在設計上則嚴格更為寬鬆。請注意，目前開放形式在*語法解析*時尚未強制執行欄位存在約束：缺少指定欄位的記錄暫時還不會被拒絕。請參閱 **[列多型](/zh-tw/docs/language/row-polymorphism)** 以了解目前狀態。

## 和型別（變體） {#sum-types-variants}

```verum
type Color is Red | Green | Blue;

type Shape is
    | Circle   { radius: Float }
    | Square   { side:   Float }
    | Triangle (Float, Float, Float);
```

無酬載（payload）的變體、具名欄位變體與元組酬載變體皆可在同一個宣告中共存。

具名變體欄位擁有各自的可見性。匯出和型別並不會一併匯出其私有欄位。在宣告模組之外建構變體時，必須具備所選酬載中每一個欄位的存取權限。模式可繫結可見欄位並以 `..` 省略其餘欄位；即使使用 `_`，明確具名匹配私有欄位也會被拒絕。重新命名的匯入與型別別名會保留原始宣告的欄位可見性。

元組酬載建構子會複製從具名位置或顯式解參考讀取的無限制值（unrestricted value）。仿射或線性區域變數會將其所有權轉移至酬載中。參考酬載則保留其參考型別並指向原始值。新計算出的值會直接成為酬載。

在原生輸出中，由顯式解參考所建構的記錄酬載目前仍有一項限制：對於 `Choice.Value(*borrowed)`，後續對原始記錄的變更可能會影響該酬載。

建構子位於其所屬型別名稱的命名空間之下：

```verum
let s = Shape.Circle { radius: 1.5 };
let c = Color.Red;
```

建構子會保留其宣告和型別與型別引數。例如，`Color.Red` 的型別為 `Color`；協定邊界會依該宣告型別進行檢查。建構已宣告的分支或元組記錄可能會配置記憶體並失敗，但不會呼叫使用者回呼或存取外部狀態，因此可用於 `pure fn`。負責計算酬載的呼叫仍保留各自的計算屬性；將非同步或不純的呼叫包裝在建構子中，並不會使該呼叫變為純函式。遮蔽建構子名稱的函式會保留該函式自身的契約。

即使兩個獨立的和型別宣告具有相同的分支與酬載，或其中一個宣告包含另一個的所有分支，它們依然是不同的型別。若要在兩者之間轉換，必須明確建構目標型別的分支。透明[別名](#type-aliases)會保留原始宣告；以模式匹配檢視其分支並不會改變該型別身分。

## 元組 {#tuples}

```verum
let pair: (Int, Text) = (42, "hello");
let (n, s) = pair;
let triple: (Int, Int, Int) = (1, 2, 3);
let single: (Int,) = (42,);
let only = single.0;
let unit: () = ();
```

在值 `(42,)` 與型別 `(Int,)` 中，尾端逗號皆用以建構單一元素的元組；單純的括號僅用於將內部運算式或型別分組。

元組的某個元素可以命名該值，並用於為後續元素決定型別。在 `(key: Int, C.at(key))` 中，純方法 `C.at` 會選出第二個元素的型別。對於成對值 `p`，其第二個元素具有型別 `p.1: C.at(p.0)`。同時解構兩個元素會保留這項關係；若要將某個成對值的第一個元素與另一個成對值的第二個元素混用，則需要兩者索引相等的證據。

```verum
type Catalog is protocol {
    pure fn at(key: Int) -> Type;
    fn pack(&self, n: Int, w: Self.at(n)) -> (key: Int, Self.at(key)) { (n, w) }
    fn second(&self, p: (key: Int, Self.at(key))) -> Self.at(p.0) { p.1 }
};
```

對 `p.0` 進行寫入或可變借用會使 `p.1` 失效；若可捨棄舊酬載，應替換整個元組。像 `(key: Int, Int where |value| value == key)` 這樣的原始精化寫法會產生診斷錯誤；若需相依於先前的數值，請使用受檢查的型別家族（type family）。

從剛回傳的元組中選取仿射欄位時，會轉移該欄位的所有權並丟棄其同級欄位。例如，`let sender = oneshot<Int>().0;` 會保留 sender；被捨棄的 receiver 會在下一個陳述式之前關閉通道，而隨後呼叫 `sender.send(73)` 就會回傳 `Result.Err(73)`。

如 `type Position is (Int, Int);` 這樣的宣告會引入一個具名元組記錄，並以 `Position(12, 5)` 建構；而運算式 `(12, 5)` 則具有匿名型別 `(Int, Int)`。兩種形式皆支援位置模式（positional pattern）。在如 `(first, .., last)` 的模式中，最後一個繫結會選取最後一個宣告的欄位，即使該積型別嵌套在和型別分支內亦然。

## 陣列與切片 {#arrays-and-slices}

```verum
let xs: [Int; 5]     = [1, 2, 3, 4, 5];        // 固定大小陣列
let zeros: [Int; 10] = [0; 10];                // 重複元素
let ys: &[Int]       = &xs[..];                // 切片（攜帶長度的參考）
```

`[T; N]` 是**固定大小**的型別：`N` 是型別本身的一部分，因此 `xs.len()` 是編譯期常數，且在該繫結下無法改變。

固定陣列可以呼叫宣告於切片上的方法。例如，`mac.finalize().to_list()` 會將固定陣列摘要求值一次，並將其位元組複製到列表中。共享接收者（receiver）可讀取原始陣列；可變切片方法則需要可寫入的陣列或新的陣列值。

型別為 `[T; _]` 的參數會省略長度，同時保留元素型別 `T`。對於 `pairs: &[(Int, Bool); _]`，`for pair in pairs` 迴圈會從 `pair.0` 讀取 `Int`，並從 `pair.1` 讀取 `Bool`。

陣列的參考會**去尺寸化（unsize）為切片**。以下三種寫法皆會產生攜帶長度的切片參考，因此接受 `&[T]` 的函式可以直接接收陣列：

```verum
fn total(v: &[Int]) -> Int {
    let mut s: Int = 0;
    let mut i: Int = 0;
    while i < v.len() { s = s + v[i]; i = i + 1; }
    s
}

let xs: [Int; 5] = [1, 2, 3, 4, 5];
total(&xs);         // 裸參考 — 去尺寸化為長度 5
total(&xs[..]);     // 顯式全範圍子切片 — 長度 5
total(&xs[1..3]);   // 較窄的視窗 — 長度 2
```

對陣列、切片或 `List<T>` 套用範圍運算會借用其元素。`xs[1..3]` 與 `&xs[1..3]` 皆會針對相同的兩個元素產生共享的 `&[T]`。當 `xs` 可寫入時，`&mut xs[1..3]` 允許更新這些元素。該視圖會在其生命週期內借用底層儲存空間。

透過可變切片寫入將會更新呼叫端的陣列：

```verum
fn fill(v: &mut [Int]) {
    let mut i: Int = 0;
    while i < v.len() { v[i] = i * 10; i = i + 1; }
}

let mut ys: [Int; 4] = [0; 4];
fill(&mut ys);
// ys 現在為 [0, 10, 20, 30]
```

### 將陣列作為列表回傳 {#returning-an-array-as-a-list}

對於宣告回傳型別為 `List<T>` 的函式或閉包，直接回傳的緊湊數值陣列（packed numeric array）可被複製到新的列表中。回傳時會配置列表儲存空間並逐一複製元素，因此呼叫端可透過 `push` 擴充結果；空陣列則會產生同樣可擴充的空列表。複製時間與元素數量成正比。

這項轉換使用標準的 `List` 宣告及其支援的建構操作。單憑同名的使用者自訂型別、相符的泛型引數或 `ArrayCoercible` 標記，並不足以啟用此轉換。

此支援涵蓋局部建構之位元組、整數與浮點數陣列的顯式 `return` 與尾端運算式。編譯器必須能追蹤陣列的建構與直接值移動至回傳點的路徑，包括經過簡單的巢狀區塊。閉包則使用其自身宣告的結果型別。

對於任意陣列參數、其他函式呼叫的結果，或跨越分支與迴圈選取的值，目前尚未建立自動轉換。單獨的陣列型別標註也不會啟用此轉換。回傳既有列表會保留原列表儲存空間；在引數、記錄欄位或區域變數上宣告列表型別，並不會在該其他位置啟用相同的回傳轉換。

### 位元組緩衝區與 FFI {#byte-buffers-and-ffi}

明確標註型別的位元組陣列實字會建立一個包含 `N` 個連續位元組的緊湊緩衝區（packed buffer）。未標註型別的 `[0; N]` 則會使用一般列表儲存空間。僅將函式呼叫回傳的值標註為 `[Byte; N]`，並不會將該值複製到連續位元組緩衝區。針對實際緩衝區建構與目標後端，原始位元組存取必須遵循 **[FFI 位元組緩衝區契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts#ffi-byte-buffer-contract)**。

```verum
let mut buf: [Byte; 128] = [0; 128];   // 緊湊、符合 ABI 連續配置
let ptr = buf.as_ptr();                 // 指向 buf[0]，而非標頭
```

對於上述緊湊緩衝區，不論在緩衝區本身或其子切片上呼叫 `.as_ptr()` 與 `.as_mut_ptr()`，皆會回傳第一個元素的位址。索引算術同樣成立：`&buf[1..]` 的指標位置正好比 `&buf[..]` 的指標位置多出一個位元組。


## 函式型別 {#function-types}

```verum
type Pred<T>      is fn(T) -> Bool;
type Reducer<A,R> is fn(R, A) -> R;
type AsyncHandler is async fn(Int) -> Int;
```

函式**型別**包含：

- 可選的 `async` 或 `pure` 標記，
- 參數型別（為配合相依簽章，參數可選擇性具名），
- 回傳型別，
- 可選的 `using [...]` 上下文子句，
- 用於高階型別的 Rank-2 全稱量化：
  `fn<R>(Reducer<B, R>) -> Reducer<A, R>`（呼叫端*不能*自行選擇 `R`——該函式必須對所有 `R` 皆適用）。

`async fn(A) -> B` 的結果型別是 `B`：呼叫它並不會建構隱式的 future。同步可呼叫物件可以滿足非同步可呼叫參數的要求；反之，若要以非同步滿足同步參數，則必須先確立同步契約。這兩種標註皆不保證純度（purity）。`using [...]` 描述的是執行期上下文相依性，與推論出的計算屬性彼此獨立。具型別的錯誤邊界屬於函式宣告的一部分；`throws(E)` 並非可呼叫型別語法。

## 型別別名 {#type-aliases}

```verum
type UserId  is Int { self > 0 };
type UserMap is Map<UserId, User>;
```

別名是透明的——編譯器在進行合一（unification）時，會將 `UserId` 與底層的精化 `Int` 視為相同的型別。

透過型別別名進行的靜態呼叫，會保留所選方法的參數型別與計算屬性。同步回呼可透過任一種拼寫呼叫同一個同步方法。透過別名觸及的酬載建構子，同樣會檢查其引數中的計算行為。

泛型工廠函式可以回傳持有回呼的記錄。例如，`Rule<Int>.new(even)` 可以將具名函式 `even` 儲存在 `Rule<Int>` 中。儲存借用引數的工廠函式，也會將該引數的生命週期帶入回傳的記錄中。

語言範疇包含底層別名 `Epoch`（`Int`）、`u32`（`UInt32`）與 `RawPtr`（`*mut Int`）。已宣告的型別參數、區域型別宣告與顯式掛載的型別皆可遮蔽這些名稱。限定的封存檔宣告會保留其所屬者，而不會透過相符的短名稱替換語言別名。

原始指標的 VBC（Verum 位元組碼）ABI 表示法是不透明的。僅靠其記憶體配置（layout）並無法確立所有權或具型別的複製／解構見證。唯有當每一個組成部分皆具有已宣告的表示法時，原始碼欄位中繼資料才會保留語意型別；請參閱 `crates/verum_vbc/src/codegen/formal_parameters.rs::field_declaration_type`。

:::note{title="頂層 `is` 與關聯型別 `=` 的區別"}
頂層型別定義一律使用 `is`，絕不使用 `=`。`=` 形式專門保留給 **`implement` 與 `protocol` 區塊內的關聯型別繫結**（例如 `implement Iterator for Watch { … }` 內的 `type Item = WatchEvent<T>;`）。完整規則請參閱[語法參考 — 型別定義](/zh-tw/docs/reference/grammar-ebnf#2-4-type-definitions-unified-is-syntax)。
:::

## 新型別 {#newtypes}

新型別（newtype）是建立在單一酬載之上的獨立名義型別：

```verum
type Celsius    is (Float);
type Fahrenheit is (Float);

fn boil() -> Celsius { Celsius(100.0) }
// 未經轉換時，`Celsius(100.0)` 無法指派給 `Fahrenheit`。
```

新型別在執行期使用其酬載的表示法。值複製與結構清理皆遵循酬載所宣告的所有權規則；仿射或線性酬載並不會因此變成可複製的型別。請參閱 **[複製所有權值](/zh-tw/docs/language/references#copying-owned-values)**。

具型別解構目前會拒絕在透明新型別上顯式實作 `Drop`，而非繞過已宣告的解構子並靜默地僅丟棄酬載。

## 單元型別 {#unit-type}

```verum
type Marker is ();
let m: Marker = Marker;
```

一般具名單元型別的大小與步幅（stride）皆為零，且對齊為 1 位元組。泛型單元型別對於所有型別引數皆具有相同的記憶體配置。

## 存在（不透明）型別 {#existential-opaque-types}

```verum
fn make_iter() -> some I: Iterator<Item = Int> { 0..100 }
```

呼叫端只會看到*某個*實作了 `Iterator<Item = Int>` 的型別，而不會將具體型別洩漏到函式簽章中。

## 動態（協定）物件 {#dynamic-protocol-objects}

```verum
let shapes: List<Heap<dyn Drawable>> = [
    Heap.new(Circle { radius: 1.0 }),
    Heap.new(Square { side: 2.0 }),
];
```

`dyn P` 是無大小（unsized）的執行期多型協定物件，因此異質集合會儲存盒裝擁有權控制代碼（`Heap<dyn P>`）或借用參考（`&dyn P`），而非未盒裝的值。`List<T>` 可直接從陣列實字 `[a, b, c]` 建構——無須任何集合巨集。關於何時應優先使用靜態泛型邊界而非 `dyn`，請參閱 **[協定](/zh-tw/docs/language/protocols)**。

## 泛型 {#generics}

```verum
type Pair<A, B> is { first: A, second: B };
type Identity<T: Clone + Eq> is (T);
```

邊界以 `:` 撰寫並以 `+` 組合；否定邊界則使用 `!`：

```verum
fn send_to<T: Send + !Sync>(x: T) { ... }
```

完整型別參數語法請參閱 **[泛型](/zh-tw/docs/language/generics)**。

## 精化型別（預覽） {#refinement-types-preview}

```verum
type Positive<T: Numeric> is T { self > T.zero() };
type SortedList<T: Ord>   is List<T> { self.is_sorted() };
```

詳情請參閱 **[精化型別](/zh-tw/docs/language/refinement-types)**。

## 相依型別（預覽） {#dependent-types-preview}

```verum
// Sigma 型別 — 以長度為索引的向量
type SizedVec is n: Int, data: [Int; n];

// 路徑型別建構子（cubical HoTT）：在 `A` 中從 `a` 到 `b` 的路徑
mount core.math.hott.HottPath;
type SelfLoop<A> is fn(x: A) -> HottPath<A>(x, x);
```

詳情請參閱 **[相依型別](/zh-tw/docs/language/dependent-types)**。

## where 子句 {#where-clauses}

當寫在 `where` 子句之後較為自然時，值精化也可以改寫為：

```verum
type Grid<T> is { cells: List<List<T>> }
    where self.cells.all(|row| row.len() == self.cells[0].len());
```

## 仿射型別 {#affine-types}

Verum 的一般型別為無限制型別（採傳值複製）。當模型化獨占資源時，可在型別定義前加上 `affine`（至多一次：僅可移動，可丟棄）或 `linear`（恰一次：必須明確消耗）：

```verum
type affine Resource is { handle: Int, path: Text };
type linear Transaction is { tx_id: Int };
```

請參閱 **[線性型別](/zh-tw/docs/language/linearity)** 與 **[記憶體模型](/zh-tw/docs/language/memory-model)**。

## 權能受限型別 {#capability-restricted-types}

權能受限型別（`T with [...]`）會在編譯期縮窄某個值所能呼叫的方法集合：

```verum
type DatabaseReadOnly is Database with [Read];
type DatabaseFull     is Database with [Read, Write];

fn analyse(db: Database with [Read]) -> Stats { ... }
```

內建權能詞彙涵蓋 `Read`、`Write`、`ReadWrite`、`Admin`、`Transaction`、`Network`、`FileSystem`、`Query`、`Execute`、`Logging`、`Metrics`、`Config`、`Cache` 與 `Auth`，且任何識別字皆可定義自訂權能。

權能衰減（capability attenuation）是**單調縮窄**的：`Database with [Read, Write]` 是 `Database with [Read]` 的子型別，因此將權能更豐富的處理代碼（handle）傳遞至預期較窄權能集合的位置會自動成功；反之，嘗試擴充權能則會在編譯期遭到拒絕。權能受限型別也能直接與 `using [...]` 子句組合（例如 `using [Database with [Read], Logger]`）。

完整的型別層級規則請參閱 **[權能型別](/zh-tw/docs/language/capability-types)**，關於 CBGR（基於權能與世代的參考）在執行期所攜帶的 8 位元權能遮罩，請參閱 **[CBGR 內部實作 → 權能位元](/zh-tw/docs/architecture/cbgr-internals#capability-bits)**。
