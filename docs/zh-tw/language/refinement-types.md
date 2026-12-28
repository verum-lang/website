---
sidebar_position: 4
title: 精化型別
description: "Verum 文件：精化型別。"
locale: "zh-tw"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/zh-tw/docs/language/refinement-types"
---

# 精化型別 {#refinement-types}

**精化型別**是型別與述詞的結合，該型別的每一個值都必須滿足此述詞。述詞以 Verum 的精化子語言撰寫 —— 這是一個可判定的子集，SMT 層可以直接對其進行推理。

## 快速開始 {#quick-start}

直接將正數與非零除法前置條件編碼為在編譯期驗證的精化型別（`Positive`、`NonZero`）：

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## 語法 {#syntax}

三種等價形式：

```verum
// 1. 內嵌於型別定義上
type Positive is Int { self > 0 };

// 2. 在型別運算式上
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. 在欄位上
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

這三種形式都會脫糖為相同的核心建構：基礎型別 `B` 加上述詞 `P(x)`，在文獻中寫作 `{x: B | P(x)}`。

## 述詞中可以包含什麼 {#what-can-go-in-a-predicate}

精化語言刻意設計得精簡且可判定：

- **比較運算**：`==`、`!=`、`<`、`<=`、`>`、`>=`。
- **布林連接詞**：`&&`、`||`、`!`。
- **算術運算**：`+`、`-`、`*`、`/`、`%`（非線性運算會路由至具備更強非線性核心的後端）。
- **位元運算**：`&`、`|`、`^`、`<<`、`>>`。

:::info{title="什麼名稱代表該值，以及拼寫錯誤會發生什麼事"}
述詞的形式決定了哪些名稱會繫結該值：

- 內嵌精化接受 `self` 或 `it`，例如 `Int{ it >= 0 }`。
- 內嵌元領域也接受其參數名稱：
  `N: meta USize {N > 0}`。
- 明確繫結器，例如 `T where |x| x > 0`，僅繫結 `x`。
  它不會同時繫結 `it` 或 `self`。

**述詞中的其他每個名稱都必須在作用域內。** 未知的名稱會產生 `error<E100>: unbound variable in refinement predicate`。例如，`type P is Int { slef > 0 };` 會被拒絕，因為 `slef` 並未命名受精化的值。

此檢查適用於**型別宣告自身的**述詞。參數上的精化可以命名同級參數 —— `fn
combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` 是正確的 —— 且這些名稱屬於函式局部範圍，因此該位置會保留不作評斷，而非加以猜測。
:::

- **欄位存取**：`self.field`、`self.field.subfield`。
- **索引**：`xs[i]`、`xs[i..j]`。
- **對反射函式的呼叫**：純粹、單一運算式的使用者函式會作為定義反射至求解器中（參見[精化反射](/zh-tw/docs/verification/refinement-reflection)）。
- **量詞**（有界）：`forall i in 0..n. P(i)`、`exists i in xs. P(i)`。
- **內建述詞**：`self.is_sorted()`、`self.is_empty()`、`self.contains(x)` 等。

一般函式呼叫、遞迴、變更與 I/O **不**允許出現在述詞中。

### 相依呼叫保留詞法作用域 {#dependent-calls-preserve-lexical-scope}

述詞可以相依於先前的函式參數。在呼叫點，這些參數會被同時替換：來自呼叫端的運算式即使其變數名稱也出現在被呼叫端中，仍保留其原本意義。述詞自身的主體仍維持獨立繫結。局部 `let`、閉包、match 與量詞繫結無法擷取來自呼叫端的變數；內部繫結器可能會被重新命名以維持該區別。

需要不受支援之作用域或相依型別傳遞規則的建構會產生編譯器錯誤。僅憑作用域保留本身並不能證明述詞為真。特別是，`W0500` 表示該義務未經驗證，且在該位置並未強制執行；伴隨該警告而成功編譯並不代表證明，也不保證會有執行期檢查。

## 精化在哪裡進行檢查 {#where-refinements-get-checked}

任何值從未精化型別流向已精化型別的地方。

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // 具體的非零除數
    if x != 0 {
        divide(10, x);  // 正確：串流敏感精化強化了 x
    }
}
```

編譯器的串流敏感分析在 `if` 分支內將 `x` 從 `Int` 窄化為 `Int { self != 0 }`，因此第二次呼叫得以成功。

### 哪些位置會進行檢查 {#which-positions-carry-a-check}

「任何值流向精化型別的位置」是設計目標。目前實際執行檢查的位置如下：

| 撰寫精化的位置 | 是否檢查 |
|---|---|
| 參數型別 | 是 |
| 回傳型別 | 是 |
| 記錄欄位型別 | 是 |
| `let` 標註，包括解構 | 是 |
| 變體承載資料 — `Consistent(Int{it >= 0})` | 是 |
| 在**具名型別**背後 — `type Positive is Int{it > 0}` | 是 |
| 在**泛型引數**內部 — `Result<Int{it >= 0}, E>`、`List<Int{it > 0}>` | **否** |

具名型別那一列值得明確說明，因為那是程式實際使用的寫法 —— 您只宣告一次領域型別（`Positive`、`Port`、`NonEmpty`），之後在各處使用該名稱即可。編譯器可反證的值會在編譯期被拒絕（`error<E500>: refinement constraint failed`），而未解決的義務則需要檢視診斷訊息與驗證模式；不得假設它具有執行期檢查。

程式庫封存檔同時保留了具名精化的已宣告基礎表示法與原始述詞。配置與所有權使用基礎型別；型別檢查與生成的執行期檢查則使用選定宣告的述詞。即使另一個模組宣告了同名的型別，限定匯入與重新命名匯入仍會保留該擁有者。基礎表示法既不證明述詞成立，也不建立與基礎型別之間的語意等價性。當精化承載體的述詞無法表示時，VBC（Verum 位元組碼）型別識別查詢會拒絕該承載體，而非回傳基礎型別的識別。

一旦位元組碼生成選定了執行期述詞，解析或編譯該述詞失敗就會成為錯誤；編譯器不能默默省略其斷言。變體承載資料檢查同樣需要選定型別的宣告：僅憑建構子名稱與標籤是不夠的。執行期檢查會同時保留隱含主體名稱（`it` 與 `self`），或者在宣告了明確繫結器時僅保留該繫結器。

對於具名的參數、回傳與繫結標註，執行期降階會遵循已宣告的別名鏈，並在其所屬模組中依據其宣告的型別與值引數檢查每個述詞。使用端局部變數以及同名的輔助函式或常數無法取代那些繫結。編譯後的述詞必須產生 `Bool`；整數或疊代器都不是真值。非泛型變體承載資料述詞也會保留其宣告模組。

記錄建構與欄位賦值（包含複合賦值）會從完整宣告的記錄應用中選取欄位。其執行期檢查會跟隨所屬模組中的精化欄位別名。已編譯程式庫會保留在新使用端執行這些檢查所需的宣告與輔助依賴；若宣告或述詞不可用，將阻止位元組碼生成。

相依於其他已儲存欄位值的述詞以及完全具現化的泛型變體承載資料，目前仍缺乏完整的宣告作用域傳遞支援。對具名標註的支援並不建立上述保證。

最後一列是必須留意的項目，因為宣告處沒有任何標記提醒：該精化會被語法接受、讀起來像是一種保證，但實際上不會發出任何檢查。它源自*具現化*一個其自身宣告（`Result<T, E>`）不帶精化的泛型，因此沒有任何宣告位置持有該述詞。

若您需要在此處獲得保證，請將精化放在會被攜帶檢查的位置 —— 帶有精化欄位的具名型別，或是產生該值的函式上的精化回傳型別：

```verum
// 不會檢查：精化附著在型別引數上。
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// 精化位於回傳型別上。
fn count() -> Int{it >= 0} { 0 }
```

### 讀取與替換複合值 {#reading-and-replacing-compound-values}

精化會保留其承載體的可讀取結構。諸如 `.0` 與 `.1` 的元組投影可透過具名精化、別名以及所有三個層級的參考運作。索引與結果型別會依據承載體進行檢查；純量的精化不會使該純量變成元組。

讀取欄位並不授予變更外圍值的權限。當投影賦值與可變欄位借用會暴露精化承載體的一部分以供變更時，它們會被拒絕。請改為以另一個滿足其宣告型別的完整值來替換整個值。這項限制也適用於透過函式回傳的別名與參考；編譯器尚未針對任意欄位更新證明不變量保留。

透過別名選取的方法會保留其宣告的計算屬性與泛型義務。純粹呼叫端無法藉由透過別名來取得呼叫非純粹方法的權限。


## 常見模式 {#common-patterns}

### 非零／正數 {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### 有界區間 {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### 長度精化集合 {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### 排序性／結構 {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### 文字形狀 {#textual-shape}

請使用回傳 `Bool` 的明確驗證器。`Text.matches` 是子字串疊代器，而非正規運算式述詞，無法用來建立文字精化。標準程式庫的[組態識別碼](/zh-tw/docs/stdlib/configuration#error-taxonomy)使用位元組驗證器來檢查有界 ASCII 命名文法。

## 在建構時證明精化 {#proving-the-refinement-at-construction}

當您建立精化值時，SMT 求解器必須證明述詞成立。

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // 安全：xs.len() > 0，因此 xs[0] 定義明確
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // xs 的精化在此分支內獲得提升。
        let nonempty: &NonEmpty<T> = xs;  // 消解：xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## 作為精化的後置條件 {#postconditions-as-refinements}

`where ensures P` 是回傳型別上的精化：

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

回傳型別精化中的 `self` 指的是回傳值；`ensures` 子句中也可以使用 `result`。

## 自動蘊涵檢查 {#automatic-implication-checks}

子型別檢查器無需呼叫求解器，即可證明直接 `Int` 精化之間的蘊涵關係。它支援布林字面值、合取、析取，以及精化主體與可由 `Int` 表示之無後綴整數字面值的比較。它保留所記錄的繫結：`self` 與 `it` 命名隱含主體，而明確繫結器僅命名其自身的主體。

開頭的比較可以省略主體。適用一般的運算子優先順序，因此 `== 1 || == 2 && > 1` 表示 `it == 1 || (it == 2 && it > 1)`。值 `1` 滿足第一個選項。

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

此檢查器會建構有界布林推導，並依據確切的運算式與蘊涵方向檢查其憑證。數值弱化使用整數比較規則，且在端點值處不會溢位。呼叫、自由變數、對主體進行的算術運算、自訂比較與浮點數述詞需要其他驗證機制；它們不會僅因原始碼文字看似相似而成為有效。

未證明的蘊涵或耗盡的搜尋預算不提供任何證據。特別是，知道某個值具有型別 `Int` 並不會建立對 `Int` 的任意精化。這條自動路徑獨立於由 SMT 支援的義務之外，也不代表每個語言位置都會強制執行其精化；下方的限制仍然適用。

## 協定證據 {#protocol-evidence}

協定實作屬於其精確的接收者型別。從精化轉換至其承載體的值轉換並不會轉移協定見證。反之，針對承載體的實作也不會證明產生器或變更方法能保留精化。請為精化型別本身宣告並檢查所需的實作。

承載體與精化實作可能具有不同的關聯輸出；義務會檢查相符實作的輸出。符號接收者若沒有來自自身邊界的證據，即無法借用具體的精化見證。

## 與 SMT 的關聯 {#relation-to-smt}

精化具有以下特性：
- 以 Verum 的運算式語法**撰寫**；
- 在編譯期**轉譯**為 SMT-LIB；
- 由 SMT 層**消解**（由能力路由器選擇轉接器）；
- 從最終二進位檔中**抹除**。

當編譯器針對靜態已知值反證直接精化時（例如將 `0` 傳入 `b: Int { self != 0 }`），`verum check` 會以 `error<E500>: refinement constraint failed` 拒絕該呼叫。函式合約子句（`requires` / `ensures`）由 `verum verify` 消解，該工具會回報每個函式的判定結果，並在失敗時指出違反的義務 —— 例如，以 `0` 呼叫帶有 `requires b != 0` 的函式會使 `verum verify` 失敗並回報 `Violates: call to '...' requires b != 0 (precondition)`。

## 限制 {#limitations}

- **超出可判定子語言的述詞會回報警告，而非被拒絕。** 編譯器會解析述詞、發出 `warning<W0500>` 說明該約束在該位置未強制執行，並繼續編譯 —— 這符合 Verum 的漸進式驗證模型。下表同時列出違反與滿足的值，以區分已決定的檢查與未決定的述詞：

  | 述詞 | 違反時 | 滿足時 |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | 無警告通過 |
  | `Int{it * 2 >= 10}` | `error<E500>` | 無警告通過 |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | 無警告通過 |
  | `Int{f"{it}" == "…"}` | `error<E500>` | 無警告通過 |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  前四個述詞是可決定的：它們會拒絕違反條件的值，並接受滿足條件的值。最後兩個則否，並且會在兩種極性下都發出警告而非猜測 —— 呼叫求解器無法展開的函式，或是對清單進行索引的述詞，只會被解析而不強制執行。對於負數或加上括號的編譯期值（`-5`、`(5)`）以及裸述詞名稱（`Int{is_positive}` 或 `Int where is_positive`），也會觸發相同的 `W0500` 警告。

  該警告會指出述詞並說明因應做法：

  > 精化 `{… >= 10}` 尚未針對編譯期已知值完成驗證（SMT solver returned unknown），因此此處未強制執行該約束 —— 請改以求解器可判定的項目（比較運算、算術運算、`&&`/`||`/`!`）表達述詞，或在程式碼中明確檢查

  對於仰賴精化的人而言，有兩點結論。沒有警告而編譯通過的述詞已經過*檢查*；伴隨 `W0500` 編譯通過的述詞則僅經過*解析*。且該警告只會在值於編譯期已知的位置觸發 —— 對於尚未見過之值上的任何述詞，求解器都會回答 `unknown`，因此函式參數上的精化在宣告處不會帶有此類訊號。

- **遞迴述詞不會反射**：系統沒有經 `decreases` 檢查的遞迴編碼，因此自我呼叫的函式會維持未解譯狀態，其目標也維持無約束。
- **無法表達變更**：精化述詞是純粹的；`self.is_sorted()` 談論的是某個瞬間快照，而非持續的不變量。

對於橫跨變更的不變量，請參見
**[合約](/zh-tw/docs/verification/contracts)** 與
**[函式](/zh-tw/docs/language/functions)** 中的迴圈不變量。

## 實戰範例 {#worked-examples}

### 精化銀行帳戶記錄（系統邊界） {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

SMT 求解器會消解後置條件 —— 前提是呼叫端必須建立 `from != to` 與 `from.balance >= amount`。

### 經嚴格驗證的已排序清單不變量 {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure) 透過迴圈不變量與合併操作逐步說明此完整範例。

## 與可信核心的關聯 {#relation-to-the-trusted-kernel}

精化型別以 `verum_kernel::CoreTerm` 中的 `Refine { base, binder, predicate }` 建構子進入核心。核心的規則為：

> `base` 居住於某個 `Universe(u)`；`predicate` 在擴展上下文 ctx ∪ `binder : base` 下型別良好；該精化同樣位於 `Universe(u)` 中。

當述詞在語法上並非顯而易見時，SMT 消解會在 TCB 之外執行。`SmtCertificate` 定義於 `verum_kernel::cert`（並在 `verum_verification::cert_replay` 中設有對應的憑證記錄）；`verum_kernel` 的 `replay_smt_cert` 目前會以失敗即關閉（fail-closed）的方式處理（`Err(KernelError::UnsupportedSmtCertificate)`），而不會靜默信任求解器輸出，或從外部 SMT 證明重建 `CoreTerm` 見證。

有關 `Refine` 規則與相關信任架構，請參見 **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)**。

## 編譯器組態旋鈕（Rust crate 內部機制） {#configuration-knobs}

在編譯器的 `verum_types` crate 中，`RefinementConfig`（傳遞給 `RefinementChecker::new`）公開了四個組態欄位，檢查器皆會遵守這些設定：

| 欄位 | 預設值 | 所控制的功能 |
|---|---|---|
| `enable_smt` | `true` | 基於 SMT 之子型別包含的總開關。設為 `false` 時，僅會觸發語法檢查器；僅限 SMT 的義務將回傳 `Unknown`。 |
| `timeout_ms` | `100` | 每次查詢的 SMT 逾時時間，在**每次呼叫 `check` 之前**透過 `SmtBackend::set_timeout_ms(ms)` 轉發給後端。後端會將每次查詢的逾時預算傳遞給底層求解器。 |
| `enable_cache` | `true` | 驗證條件 (VC) 記憶化。快取鍵值為 `hash(predicate, value)`；相同的義務會直接短路回傳。 |
| `max_cache_size` | `10000` | 當快取達到此項目數時，驅逐最低的 1/10（類似 LRU 的修剪）。 |

編譯器內部的自訂求解器配接器實作位於 `verum_smt` 的 Rust `SmtBackend` trait，並可覆寫 `set_timeout_ms` 以轉發每次查詢的預算（否則會繼承具原始碼相容性的無操作預設實作）。

## 交叉參考 {#cross-references}

- **[實用指南 → 精化模式](/zh-tw/docs/cookbook/refinements)** — 您實際上會用到的慣用法。
- **[實用指南 → 驗證](/zh-tw/docs/cookbook/validation)** — 系統邊界上的精化。
- **[實用指南 → 利於反射的述詞](/zh-tw/docs/cookbook/logic-functions)** — 擴展精化詞彙。
- **[實用指南 → SMT 除錯](/zh-tw/docs/cookbook/smt-debug)** — 當求解器無法證明您的義務時。
- **[已驗證資料結構教學](/zh-tw/docs/tutorials/verified-data-structure)** — 搭配迴圈不變量的端對端使用方式。
- **[驗證 → 漸進式驗證](/zh-tw/docs/verification/gradual-verification)** — 九種運作策略（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）與雙層分派架構。
- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** — 可反射的子語言，以及防止不良葉節點污染模組的閉包閘道。
- **[驗證 → 框架公理](/zh-tw/docs/verification/framework-axioms)** — 從外部數學公設化與精化相關的結果（Petz 量子度量單調性、Bures 邊界等）。
- **[架構 → 可信核心](/zh-tw/docs/architecture/trusted-kernel)** — `Refine` 規則以及 SMT 消解如何保持在 TCB 之外。
