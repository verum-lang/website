---
sidebar_position: 30
title: 型別屬性
description: "透過 T.size、T.alignment、T.name 等語法存取編譯期型別中繼資料。"
locale: "zh-tw"
canonicalId: "language/type-properties"
canonicalSha256: "03c25b8d6e3345b6"
slug: "/zh-tw/docs/language/type-properties"
---

# 型別屬性 {#type-properties}

Verum 在編譯期將型別視為一等值（first-class value）。任何型別運算式都帶有一組**屬性（properties）**——用以描述其形狀、身分與邊界的常數——可透過一般的點號表示法存取：

```verum
let s = Int.size;          // 8
let a = Float.alignment;   // 8
let m = UInt32.max;        // 4294967295
let n = Int.name;          // "Int"
```

無需括號，也無需內建函式。屬性是附著於型別本身的數值；編譯器會從宣告及其型別引數解析這些屬性。經由直譯執行的泛型呼叫會保留這些引數作為見證（witness）。

記憶體配置與型別身分皆直接使用這些屬性；標準程式庫中並沒有對應的 `size_of<T>()`、`align_of<T>()`、`stride_of<T>()`、`bits_of<T>()`、`type_id<T>()` 或 `type_name<T>()` 函式。這些名稱並非隱含的編譯器內建項目，專案可自行宣告同名函式並套用一般的簽章與引數檢查。`@size_of(T)` 與 `@align_of(T)` 形式會遭到拒絕：請使用 `T.size` 與 `T.alignment`，或在計算陣列元素間距時使用 `T.stride`。

## 完整屬性集 {#the-full-property-set}

摘自語法定義：

```ebnf
type_property_name = 'size' | 'alignment' | 'stride'
                   | 'min' | 'max' | 'bits' | 'name' | 'id' ;
```

| 屬性          | 型別     | 意義                                                 |
|---------------|----------|------------------------------------------------------|
| `T.size`      | `Int`    | 型別 `T` 之值的位元組大小。                          |
| `T.alignment` | `Int`    | 所需的記憶體對齊位元組數。                           |
| `T.stride`    | `Int`    | 向上進位至對齊倍數的大小——即在陣列中的步距（stride）。 |
| `T.min`       | `T`      | 數值純量型別的最小有限值。                           |
| `T.max`       | `T`      | 數值純量型別的最大有限值。                           |
| `T.bits`      | `Int`    | 數值型別、`Bool` 或 `Char` 的儲存位元寬度。          |
| `T.name`      | `Text`   | 作為編譯期字串的規範型別名稱。                       |
| `T.id`        | `UInt64` | 單一已連結程式內完整型別的受檢身分識別碼。           |

編譯器會從宣告中繼資料解析屬性。泛型查詢會保留其型別見證，直到特化（specialization）或直譯執行階段為止。若缺少中繼資料則為錯誤；屬性並不保證任意反射運算都能在常數運算式上下文中執行。

## 適用於任何型別運算式 {#works-on-any-type-expression}

適用的屬性取決於解析後的型別。配置屬性同時適用於使用者定義型別與基本型別。

```verum
// 基本型別
Int.size                       // 8
Int32.size                     // 4
Int32.bits                     // 32
Int32.max                      // 2147483647
Float.alignment                // 8
Bool.size                      // 1
Char.size                      // 4（Unicode 純量值）

// 使用者定義型別
type Point is { x: Float, y: Float };
Point.size                     // 16
Point.alignment                // 8
Point.stride                   // 16

// 陣列與切片
[Int; 10].size                 // 80
[Byte; 256].size               // 256
[Float; 4].alignment           // 8

// 參考 — 各層級皆為編譯期常數
&Int.size                      // 16  (ThinRef: ptr + generation + caps)
&checked Int.size              // 8   (Tier 1：原始指標)
&unsafe Int.size               // 8   (Tier 2：原始指標)
&[Int].size                    // 32  (FatRef: ThinRef + metadata + offset + reserved)

// 多型函式中的泛型型別
fn describe<T>() {
    print(f"{T.name}: {T.size}B, align {T.alignment}");
}
```

一般的和型別（sum type）會保留八個位元組用於變體標籤與欄位計數。最大變體的每個欄位會額外佔用一個八位元組的值槽位（value slot）。僅含單位變體（unit variant）的和型別大小為 8。最大變體帶有三個欄位的和型別，其大小與步距皆為 32、對齊為 8。泛型酬載（payload）佔用相同的槽位。上述屬性均不包含配置標頭（allocation header）。

當和型別的每個變體都帶有資料時，具有明確無號判別值（discriminant）的和型別便可使用此配置。編譯器會檢查每個標籤是否能容納於指定的位元寬度內。例如，`@repr(UInt8)` 允許 0 到 255 的序數。酬載依然從下一個八位元組槽位開始，因此帶有兩個欄位的變體仍需要 24 個位元組。

此配置查詢支援在這類和型別上使用單一 `@repr(UInt8)`、`@repr(UInt16)` 或 `@repr(UInt32)` 指示。若存在單位變體、額外的配置指示或不支援的表示法，僅靠明確標籤寬度本身並不足以確立大小與對齊方式。

在 `describe<T>` 內部，每次單態化（monomorphisation）都會代入具體的 `T`——呼叫端提供的每個 `T` 都會產生一個對應版本，且其中的 `T.size` 會摺疊為常數。

## 數值屬性 {#numeric-properties}

`T.min` 與 `T.max` 提供已註冊整數或浮點數純量型別的最小與最大有限值。解析後的宣告會提供表示法、位元寬度與正負號資訊。透明別名（transparent alias）會保留這些邊界，包含 `Int128` 與 `UInt128` 的完整 128 位元範圍。

```verum
type Wide is UInt128; fn probe() -> Wide { Wide.max }
```

此處 `probe` 回傳 `2^128 - 1`。僅以類似數值型別的方式命名並不會讓型別取得其表示法。單獨實作 `Numeric` 也無法提供純量邊界：記錄（record）、`Bool` 與 `Char` 都不能使用 `min` 或 `max`。對不支援的具體型別進行查詢會造成編譯錯誤。

對於浮點數型別，`min` 是負得最多的有限值，而 `max` 是最大的正有限值。兩者皆不會回傳無窮大；`min` 也不代表最小的正非零值。

```verum
type Scalar is Float32; fn probe() -> Scalar { Scalar.min }
```

這會回傳有限的 `Float32` 下界，約為 `-3.4028235e38`。對應的 `Float64` 邊界約為 `-1.7976931348623157e308` 與 `1.7976931348623157e308`。

泛型查詢會保持延後，直到特化或直譯執行提供完整的型別見證為止：

```verum
fn bound<T>() -> T { T.min }
fn probe() -> Int128 { bound<Int128>() }
```

特化後的 `probe` 回傳 `-2^127`。若直譯呼叫缺少見證，或該見證解析為不具純量邊界的型別，則呼叫會失敗。

`T.bits` 描述儲存寬度，亦可用於 `Bool` 與 `Char`；這項可用性並不代表這兩個型別具有數值極值。

## 名稱與識別碼 {#names-and-identifiers}

`T.name` 是從解析後的宣告推導出來的診斷文字。具名型別（nominal type）包含其所屬模組；別名使用目標型別名稱，而泛型引數則會保留顯示。診斷名稱不具授權轉型（cast）或確立身分的效力。

```verum
module reflection;

type Word is UInt32;
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn declared_name<T>() -> Text { T.name }

fn main() {
    assert(declared_name<Word>() == "UInt32");
    assert(declared_name<Tag<Word>>() == "reflection.Tag<UInt32>");
    assert(declared_name<Alias<Word>>() == declared_name<Tag<UInt32>>());
}
```

`T.id` 在**單一已連結程式內**識別一個完整解析的型別。在記錄值上，`entry.id` 會讀取宣告的欄位及其自身型別。透過解參考所有者的欄位查尋也遵循相同規則。別名會正規化為其目標型別。不同的具名宣告、泛型引數、陣列長度以及參考可變性或安全層級皆會維持彼此區分。顯示名稱無法確立型別身分。單位型別可作為身分查詢中的泛型引數。身分查詢需要已連結程式的宣告資訊；獨立的元求值器（meta evaluator）無法僅從原始碼拼寫具現出型別身分。

```verum
type Tag<T> is { value: T };
type Alias<T> is Tag<T>;

fn identity<T>() -> UInt64 { T.id }

fn main() {
    assert(identity<Tag<Int>>() == identity<Alias<Int>>());
    assert(identity<Tag<()>>() == identity<Alias<Unit>>());
    assert(identity<Tag<Int>>() != identity<Tag<UInt64>>());
}
```

每個精簡識別碼都會對照其完整的規範鍵（canonical key）進行檢查。發生碰撞時會直接失敗，而不會將兩個型別視為相等。未解析的見證、遺失的宣告、循環別名與過度巢狀同樣會失敗。若可呼叫型別的中繼資料省略了完整的計算契約，則無法識別其型別身分。

請使用識別碼在程式內部比較已解析的型別。它們在跨建置、分別連結的程式或不同編譯器版本之間並不穩定；切勿將其儲存為資料庫綱要識別碼或網路協定標籤。僅憑兩個數值相等並不能授權轉型，也不能取代受檢的型別見證。

## 參考、切片與元組 {#references-slices-and-tuples}

參考型別在每個層級都有明確定義的大小：

| 參考形式                | 大小     | 備註                                           |
|-------------------------|----------|------------------------------------------------|
| `&T`（Tier 0，具固定大小） | 16 位元組 | ThinRef — ptr + generation + capabilities      |
| `&T`（Tier 0，非固定大小） | 32 位元組 | FatRef — ThinRef + metadata + offset + reserved |
| `&checked T`（Tier 1）  | 8 位元組 | 裸指標                                         |
| `&unsafe T`（Tier 2）   | 8 位元組 | 裸指標                                         |

切片 `&[T]` 一律採用 FatRef 形式（32 位元組）。

元組以匿名記錄的方式配置記憶體：

```verum
(Int, Bool).size               // 16 — 8 位元組給 Int + 1 位元組給 Bool + 7 位元組填補
(Int, Bool).alignment          // 8
(Byte, Byte, Byte).size        // 3
(Byte, Byte, Byte).alignment   // 1
```

## 用於精化與型別 {#use-in-refinements-and-types}

型別屬性會參與精化述詞與陣列邊界：

```verum
type ChunkBuffer is [Byte; 4096]
    where self.len() % Int.size == 0;

fn pack(x: Int) -> [Byte; Int.size] { ... }

type AlignedPtr<T> is &checked T
    where ((self as USize) % T.alignment) == 0;
```

由於這些屬性皆為常數，SMT 求解器在驗證期間會將其視為具體數值字面值。

## 範例 {#examples}

### Arena 記憶體區大小計算 {#arena-sizing}

```verum
mount core.mem.arena.GenerationalArena;

fn arena_for<T>(n: Int) -> GenerationalArena {
    GenerationalArena.new(n * T.stride)
}

fn alloc_slot<T>(arena: &mut GenerationalArena) -> Int {
    arena.alloc_aligned(T.size, T.alignment)
}
```

### 反射除錯 {#reflective-debug}

```verum
type Point is { x: Float, y: Float };

fn debug_layout<T>() {
    print(f"{T.name}: {T.size}B aligned {T.alignment}, stride {T.stride}");
}

fn main() {
    debug_layout<Point>();   // Point: 16B aligned 8, stride 16
    debug_layout<Int>();     // Int: 8B aligned 8, stride 8
    debug_layout<Bool>();    // Bool: 1B aligned 1, stride 1
}
```

### 編譯期斷言 {#compile-time-assertion}

```verum
const _CHECK_INT_SIZE: () = if Int.size != 8 { @error("Expected 8-byte Int") };
```

## 延伸閱讀 {#see-also}

- **[型別](/zh-tw/docs/language/types)** — 型別語法。
- **[精化型別](/zh-tw/docs/language/refinement-types)** — 在述詞中使用 `T.size`。
- **[`stdlib/mem`](/zh-tw/docs/stdlib/mem)** — 記憶體操作。
- **[元程式設計](/zh-tw/docs/language/meta/overview)** — 編譯期程式設計。
