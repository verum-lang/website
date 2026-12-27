---
sidebar_position: 9
title: 宇宙與層級檢查
description: "Type(n) 階層架構、命題宇宙、層級約束與宇宙多型的邊界。"
locale: "zh-tw"
canonicalId: "language/universes"
canonicalSha256: "e3ce05a8f5b5b090"
slug: "/zh-tw/docs/language/universes"
---

# 宇宙 {#universes}

宇宙（universe）用來對型別進行分類。像 `Int` 與 `Bool` 這類一般值型別屬於 `Type(0)`（也寫作 `Type`）。宇宙 `Type(0)` 本身屬於 `Type(1)`；`Type(1)` 屬於 `Type(2)`，以此類推。

大多數程式不需要宇宙標註：

```verum
fn identity<A>(value: A) -> A { value }
```

當 API 接受型別作為參數，或當證明對型別進行量化時，宇宙層級（universe level）就會派上用場。它能區分型別與容納該型別的宇宙；一個宇宙本身不會是自己的居民（inhabitant）。

## 快速開始 {#quick-start}

在可執行的程式中，以一般 `Type 0` 值將 `Type` 層級的記錄型別（`Identity<T>`）與泛型建構函式（`wrap<T>`）參數化：

```verum
type Identity<T> is { value: T };

fn wrap<T>(x: T) -> Identity<T> {
    Identity { value: x }
}

fn main() {
    let a = wrap(42);
    let b = wrap("Type0");
    assert_eq(a.value, 42);
    assert_eq(b.value, "Type0");
    print(f"universes ok: {a.value}, {b.value}");
}
```

## 階層架構 {#the-hierarchy}

| 運算式 | 容納它的宇宙 |
|---|---|
| `Int`、`Bool` | `Type(0)` |
| `Type(0)` | `Type(1)` |
| `Type(1)` | `Type(2)` |
| `Prop` | `Type(1)` |

在數學記法中，`Type(n) : Type(n + 1)`。這是一條形成規則（formation rule），與**累積性（cumulativity）**不同：當滿足所需的層級不等式時，屬於較低宇宙的型別可視為位於較高宇宙中。這兩條規則都不允許將某個層級等同於其後繼層級（successor）。

具象標註使用非負整數層級：

```verum
fn retain_type(value: Type(1)) -> Type(1) { value }
```

這個範例會檢查型別層級的簽章，但不會為任意型別引入執行期表示法，也不會提供檢視證明的操作。

## 層級運算式與約束 {#level-expressions-and-constraints}

內部的層級表示法包含常數、變數、後繼（successor）與最大值（maximum）。後繼與最大值會保留其完整運算元，包括巢狀運算式。變數具有不透明的身分識別：其識別字永遠不會被當作數值層級使用。

以下等式描述了層級代數；它們是數學記法，並非額外的原始碼語法：

```text
succ(u)       = u + 1
max(u, v)     = max(v, u)
max(u, u)     = u
succ(max(u,v)) = max(succ(u), succ(v))
```

層級比較與約束求解回答的是不同的問題：

- **全稱比較（universal comparison）：**該關係是否對所有自然數指派皆成立？例如，`u ≤ max(u, v)` 成立，而對於各自獨立的參數，`u ≤ v` 則不成立。
- **存在約束求解（existential constraint solving）：**是否存在一組對推論元變數（metavariable）的指派，能滿足所有收集到的約束？該指派必須先經過原始約束驗證，才能被接受。

找到一組指派並不能證明該關係對所有實例化皆成立。子型別與相等性檢查不會將未解的變數視為某項關係成立的證據。

實作會對運算式大小、搜尋工作量以及可表示的求解器結果設定邊界。資源耗盡、缺少指派、循環與算術溢位皆無法產生成功的層級檢查。受限搜尋失敗並不代表對應的無界數學問題無解。

## 顯式宇宙多型 {#explicit-universe-polymorphism}

無須啟用宇宙多型即可使用具象的 `Type` 與 `Type(n)` 標註。像 `Type(u)` 這類符號標註則需要在專案的型別系統組態中啟用 `universe_polymorphism`：

```toml
[types]
universe_polymorphism = true
```

啟用 `universe_polymorphism` 需先啟用 `[types].dependent = true`（預設為啟用）。型別檢查器 API 與語意分析階段會遵循此設定；獨立的 `verum check` 與 `verum build` CLI 呼叫目前即使在 `Verum.toml` 中設定或透過 `--universe-poly` 傳遞，仍會讓 `universe_polymorphism` 保持停用狀態。

宣告會引入層級名稱；標註會在該詞彙範疇內解析它：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
```

另一種繫結器寫法是 `u: Level`。層級參數既不是執行期值，也不是一般型別。使用未宣告的層級會引發錯誤，而兩個不相干宣告中使用的相同名稱 `u` 具有各自獨立的身分。每次呼叫都會為宣告的層級參數配置全新的推論變數。同一個參數在同一宣告中重複出現時會共享該次呼叫的代換（substitution）；互相獨立的呼叫則不會共享推論出的層級：

```verum
fn retain_at<universe u>(value: Type(u)) -> Type(u) { value }
fn first(value: Type(1)) -> Type(1) { retain_at(value) }
fn second(value: Type(2)) -> Type(2) { retain_at(value) }
```

在檢查函式本體期間，參數保持剛性（rigid）。僅因為某次呼叫可能將兩個各自獨立的已宣告層級指派為相同數值，函式本體並不能將它們視為相等。同樣地，將來自 `Type(2)` 的值傳入 `retain_at`，也不能成為將其作為 `Type(1)` 回傳的依據。

可呼叫邊界（callable bound）可以參照與其外層函式相同的層級：

```verum
fn apply<universe u, F: fn() -> Type(u)>(f: F) -> Type(u) { f() }
fn one(f: fn() -> Type(1)) -> Type(1) { apply(f) }
fn two(f: fn() -> Type(2)) -> Type(2) { apply(f) }
```

此處 `F: fn() -> Type(u)` 約束的是呼叫可呼叫物件後的結果，而非 `F: Type(u)` 這類形成邊界（formation bound）。在每次呼叫時，函式本體與其可呼叫邊界共享同一組層級代換。具名函式與閉包皆必須滿足該邊界，且顯式的閉包回傳標註無法取代所需的結果型別。多型函式的不可變別名會保留其宣告的量詞與邊界。具型別函式值與高階引數會保留待處理的義務，直到其周圍型別推論完成為止。

透過原始碼模組與具型別程式庫中繼資料匯入自由函式時，會保留層級量詞。中繼資料簽章會在其所屬模組中依照原始碼檢查規則進行推導（elaboration）。過時的封存檔結構描述（archive schema）與格式錯誤的層級繫結器需要重新建置或修正程式庫，不會被解譯為無約束的型別。發布程式庫中繼資料時，會對照宣告原始碼檢查所攜帶的自由函式簽章，包括層級標註與契約。短名稱與其精確的所屬者限定拼寫識別同一個宣告；另一模組中相符的後綴則不算。僅比對名稱與參數數量並不足夠。

呼叫推論會處理結構性層級相等（structural level equality），並包含受檢查的代換組合與循環偵測。需要對最大值運算式進行更一般搜尋的方程式可能會被拒絕。諸如 `A: Type(u)` 的宇宙種類邊界（universe kind bound）、攜帶宇宙的高階（higher-rank）簽章，以及獨立的攜帶宇宙方法之中繼資料，在其形成規則與繫結器規則完全納入檢查之前，暫時都會被拒絕。名義宇宙參數（包括名義宣告中的方法區域層級繫結器）在程式庫中繼資料中仍不受支援。帶有宇宙標註的常數與靜態變數同樣需要受支援的宣告載體（carrier）。

程式庫中繼資料會保留名義記錄欄位與協定簽章中的具象宇宙標註。所攜帶的欄位與方法標註會在其所屬模組中進行推導；一般型別引數仍與宇宙層級區分開來。編譯器與語言服務取用端使用相同的宣告載入器。例如：

```verum
public type Carrier<A> is {
    public value: Type(1),
    public extra: A,
};

fn read(x: &Carrier<Int>) -> Type(1) { x.value }
fn payload(x: &Carrier<Int>) -> Int { x.extra }
```

匯入此宣告會同時保留 `value` 的層級與 `extra` 的引數。將 `read` 改為回傳 `Type(0)` 會被拒絕。協定結果標註會接受相同的層級檢查，包括透過限定協定邊界的呼叫。封存檔讀取器會比對所攜帶的宣告與描述子的結構配置，並拒絕同一所屬者的衝突宣告。具名匯入、萬用字元匯入與重新匯出鏈皆會在程式庫中繼資料中保留標準宣告型別。私有型別匯入與重新命名的繫結仍屬於該宣告模組的區域範圍：同名的無關型別無法填補遺失的匯入。在重複使用快取型別之前，必須拒絕衝突的宣告中繼資料或已變更的匯入環境。載入失敗的宣告不能將其暫定型別或變體建構子認證給後續查詢使用。這些檢查並不代表已在所有封存檔路徑中完成泛型協定或關聯型別相等性邊界的完整傳遞與強制執行，也無法證明所有執行期記憶體配置或整個編譯器的正確性。

### 具型別值欄位的記錄型別 {#records-with-a-type-valued-field}

較前方的 `Type` 型別欄位可以決定較後方欄位的型別。在此範例中，為 `carrier` 選擇 `Int` 需要為 `witness` 提供 `Witness<Int>` 型別的值。

```verum
public type Witness<A> is { public value: A };
public type Pack is { public carrier: Type, public witness: Witness<carrier> };

fn pack(w: Witness<Int>) -> Pack {
    Pack { witness: w, carrier: Int }
}

fn repack(x: &Pack) -> Pack {
    Pack { witness: x.witness, carrier: x.carrier }
}

fn forward<T>(x: &T) -> &T { x }

fn repack_alias(x: &Pack) -> Pack {
    let alias = forward(x);
    Pack { witness: alias.witness, carrier: x.carrier }
}
```

宣告確立了這項相依關係。具名引數可以依任意順序出現。在 `repack` 中，兩個投影（projection）皆來自同一個不可變繫結。若給予第二個參數 `y: &Pack`，將 `x.witness` 替換為 `y.witness` 將會失敗，因為兩個 `carrier` 之間沒有已確立的相等關係。

在 `repack_alias` 中，檢查器能將 `forward` 的本體追蹤回其輸入。不可變的區域別名會保留該身分。若輔助函式在兩個參考之間做選擇，單憑其回傳型別無法識別是哪個 `carrier` 提供了 `witness`，檢查器會拒絕透過該結果進行的相依投影。

若要變更 `carrier`，請連同新 `carrier` 的 `witness` 一起建構完整的替代值。繼承舊 `witness` 的展開語法（spread）也必須滿足相同的檢查。對 `carrier` 的直接寫入與對該欄位的可變借用皆會被拒絕。進行相依投影時，請使用不可變區域值或共享參考。可變繫結可以接收完整的替代值。一旦投影識別出 `witness` 型別中的接收者，在該接收者上呼叫帶有 `&mut self` 的方法同樣會被拒絕，但以 `&self` 宣告的方法仍可檢視它。當接收者是一個欄位或方法來自協定邊界時，適用相同的規則。

標準程式庫在 `core.math.hott.NType` 中使用了這項關係。其欄位 `truncation` 的型別為 `IsTrunc<carrier, N>`，因此接收者的 `carrier` 與其整數截斷索引（truncation index）皆至關重要。這些欄位具有模組可見性。

VBC（Verum 位元組碼）封存檔會保留 `carrier` 的宣告記錄與欄位位置，並依泛型參數順序保留 `meta` 索引 `N`。這僅保留宣告資訊，並不提供完整的相依型別執行支援。包含未代換欄位型別投影的可執行程式碼會被解譯器與 AOT 拒絕。可能隱藏 `carrier` 相依性的模糊泛型引數同樣會被拒絕，直到從目標宣告中確立其型別或值角色為止。

經過檢查的簽章並不會為任意型別提供執行期表示法。層級代數也不代表支援 `imax`、無窮層級或 `Type(...)` 內的任意算術運算。

## 命題與計算 {#propositions-and-computation}

`Prop` 用於分類命題；`Bool` 則是具有可區分值 `true` 與 `false` 的資料型別。檢查布林運算式與建構命題證明是截然不同的操作。

僅靠宇宙分層（universe stratification）本身既無法確立證明無關性（proof irrelevance），也無法保證安全的證明抹除（proof erasure）。這些性質取決於證明檢查器的相等與消去規則，以及執行後端。因此，僅憑宇宙檢查通過就推導出證明項之間的任意相等性，或推導出將證明消去為執行期資料的權限，是不正確的做法。

請參閱[證明 DSL](./proof-dsl.md)以了解受檢查的證明建構，以及[精化型別](./refinement-types.md)以了解一般值上的義務。

## 驗證邊界 {#verification-boundary}

層級實作採用有限正規形式（finite normal form），由一個常數與「變數加偏移量」項所組成。獨立的 Lean 證明確立了正規化語意及其全稱排序規則的健全性（soundness）。在推導層級不等式之前，重播檢查會將產生的正規形式繫結至其精確的原始碼運算式，包括變數身分與巢狀運算元。無關的見證無法認證不同的運算式。

獨立重播還會檢查原生實例化所產生的精確「宣告對元變數映射（declaration-to-metavariable map）」與已解析層級運算式。代換定理在明確求值一致（valuation agreement）的條件下保留指稱（denotation）；未解的元變數仍保持全稱量化。對於已求解的範例，所提供的指派會在認證等式之前先針對每一個繫結進行檢查。這將有效的代換與求解器的成功旗標區分開來。

此結果僅針對層級代數及其受檢查的見證，並不構成對整個編譯器、執行期、多型推導器或語言一致性的證明。同樣地，單憑 SMT 求解器的成功狀態本身並不足以認證宇宙指派：實作會重新求值原始約束與產生的代換。

## 延伸閱讀 {#see-also}

- [相依型別](./dependent-types.md)
- [精化型別](./refinement-types.md)
- [證明 DSL](./proof-dsl.md)
- [語法參考 — 型別](../reference/grammar-ebnf.md#2-7-types)
