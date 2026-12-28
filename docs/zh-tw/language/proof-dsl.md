---
sidebar_position: 27
title: "證明 DSL"
description: "Verum 中的定理、引理、策略（tactic）與計算式證明。"
locale: "zh-tw"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/zh-tw/docs/language/proof-dsl"
---

# 證明 DSL {#the-proof-dsl}

Verum 的證明 DSL 是超越精化型別與 `ensures` 子句的語言層級形式化驗證介面。它能讓你在原始碼中直接陳述並證明定理、撰寫自訂策略（tactic），以及提取可由機器檢查的憑證。

本頁記錄 `theorem`、`lemma`、`axiom`、`corollary`、`tactic`、`calc` 與結構化證明（`have`/`show`）的語法與語意。完整的策略目錄請參閱 **[reference/tactics](/zh-tw/docs/reference/tactics)**；引擎如何選擇後端請參閱 **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)**。

:::caution{title="tactic 主體僅會被解析，不會經過檢查"}

名稱解析與型別檢查不會進入 `tactic` 主體。以下同樣的兩行程式碼在 `fn` 內會被拒絕，在 `tactic` 內則會被接受：

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

只有語法損壞會被捕捉——解析器確實會進入主體。因此，對含有 `tactic` 的檔案執行通過 `verum check`，並不代表該策略主體所參考的對象存在或型別相符。請將本頁中的主體視為結構形狀的範例，並留意自行撰寫時不會獲得編譯器的協助。

:::

## 快速開始 {#quick-start}

陳述一個 `theorem` 與一個 `lemma` 並透過 `proof by auto` 自動證明，同時附上在具體整數上檢查恆等式的可執行 `fn main()`：

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## 五種宣告形式 {#five-declaration-forms}

### `theorem` —— 標準形式 {#theorem-the-canonical-form}

定理是附帶證明的具名命題。

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- 參數清單給出全稱量化的變數。
- `requires` / `ensures` 陳述前置條件與後置條件。
- 若一個或多個 `ensures` 子句之後緊接著 `: P`，則證明必須在相同假設下成立每一條後置條件以及 `P`。
- `proof` 主體即為證明項——可以是策略表達式、明確項或結構化區塊。

### `lemma` —— 輔助結果 {#lemma-auxiliary-results}

語法上與 `theorem` 完全相同；意圖用於僅在其他證明內部使用的輔助工具。當 `lemma` 的名稱在作用域內時，它們會參與策略搜尋（`auto`、`blast`、`smt`）。

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` —— 未經證明的假設 {#axiom-unproven-assumptions}

`axiom` 陳述一個不附帶證明的命題。編譯器會接受它；但 **certified** 驗證策略會拒絕在遞移相依於公理的證明上終止（藉此讓公理的使用保持可見並受到稽核）。

公理的主體是其所斷言的命題——對所有參數進行全稱量化。`ensures` 是標準的寫法：

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

語意：

| 出現的子句                      | 斷言的命題                           |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ`（舊版）    | `R₁ ∧ … ∧ Rₖ`（視同 ensures 處理）   |
| 兩者皆無                        | `true`                               |

請審慎節制使用——每一條公理都是信任模型中的一個缺口。

#### 協定層級的公理 {#protocol-level-axioms}

公理可以存在於協定主體內部。它們會成為該協定**理論（theory）**的一部分——每一個實作該協定的 `implement` 區塊都必須為每一條公理承擔證明義務，藉此強制落實協定的模型論詮釋：

> 一個 `implement P for T` 區塊**是**理論 `P` 的模型，若且唯若 `P` 的每一條公理在 `T` 的具體操作上皆成立。

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

在驗證期間，每一個 `implement P for T` 區塊都會將 `P` 的各條公理針對 `T` 的具體操作具現化，並以失敗即關閉（fail-closed）的方式進行檢查：

- `implement` 區塊內明確的 `proof <name> by <tactic>;` 子句必須對應 `P` 所宣告的公理（未知名稱將被拒絕），且必須在不使用禁止的 `admit`/`sorry` 的前提下關閉所有子目標。
- 未附帶明確 `proof` 子句的協定公理會由驗證後端（`auto`）自動消解，並以反例反駁違反定律的實作，而非靜默接受。

### `corollary` —— 推論 {#corollary-consequences}

推論將推導出的結果陳述為明確的命題或後置條件。其證明使用與定理或引理相同的受檢機制；單憑此名稱本身不會引入任何假設，也不會建立對其他宣告的相依性。

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` —— 自訂證明策略 {#tactic-custom-proof-strategies}

使用者自訂的策略會將既有策略組合成新的策略：

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

具名策略隨後可出現在任何 `by` 的位置：

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

策略具備**泛型**、**型別化**與**結構化**的特性。單一策略宣告可以：

- 開啟型別變數 —— `tactic category_law<C>() { … }`，並以 `category_law<F.Source>()` 呼叫；
- 接受具預設值的型別化參數 —— `oracle(goal: Prop, confidence: Float = 0.9)`；
- 在主體內使用 `let`、`match`、`if`/`else` 與 `fail`，進行單子式（monadic）組合與模式導向的證明搜尋。

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle 並非已註冊的編譯器元函式"}

在運算式位置中的每個 `@name(...)` 都會在型別推論前，針對單一的 `verum_ast::meta_fn::REGISTRY` 權威註冊表進行檢查。由於 `@llm_oracle` 既非已註冊的編譯器元函式，也非作用域內的 `meta` 宣告，在受檢查的程式碼中呼叫它會直接遭到拒絕，並發出

    error<E0410>: unknown meta-function `@llm_oracle`

而非型別化為 `Unit` 或降階為 `nil`（呼叫未展開的區域 `meta` 宣告同樣會以 `error<E0441>` 遭到拒絕）。在 `tactic` 主體內部，由於型別檢查不會進入該主體（如前所述），因此該處僅適用剖析器的 `E0410` 警告。在 `core/math/tactics.vr` 中，`tactic oracle` 帶有 `@verify(formal)`（而非 `@cfg` 功能閘門）作為範本策略。請將上方程式碼區塊視為神諭（oracle）策略的預期結構，而非可執行的程式碼。
:::

完整的語法、參數種類表與組合子參考請參閱 **[reference/tactics — 使用者自訂策略](/zh-tw/docs/reference/tactics#user-defined-tactics)**。

## 三種證明主體形式 {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

精簡形式。策略表達式可以是單一策略、序列（`t1; t2`）或任何組合子。

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

結構化的 `proof by induction`、`proof by cases` 或 `proof by contradiction` 方法擁有其自身的分支證明。在這類方法後方接續更多策略會被拒絕：不得丟棄任何尾隨策略。請將分支證據放入該方法內部。沒有 `case` 區塊的具名消去策略（例如 `induction path; exact(base)`）仍屬於一般策略序列；是否支援取決於所選用的證明後端。

證明語法會在不丟棄所提供證據的情況下進行檢查。強歸納與良基歸納（well-founded induction）會保留各自獨特的方法識別；良基歸納要求提供 `ordered_by` 關係。舊版策略後端若缺乏受檢的消去子（eliminator）與良基性證據，會拒絕這兩種方法；它不會以一般歸納法取代。未知的方法名稱會被拒絕。作為個別結構化證明步驟的巢狀方法或項主體、`using` 修飾詞以及不支援的策略設定區塊也都會被拒絕。請使用一般的型別化定理參數來表示具名假設，並明確陳述推論的結論；`verum_fast_parser` 會拒絕舊版 `given` 與 `from` 子句（它們僅保留於較舊的 `grammar/verum.ebnf` 產生規則中），並接受 `proof by cases on <expr> { case ... }`。

結構化證明 `let` 繫結上的型別標註會保留在語法樹中。保留與驗證是分開的：舊版策略後端會拒絕區域定義、存在見證提取與模式繫結操作，因為它不會檢查這些操作的作用域、型別與定義性（definedness）。它絕不可將計算得出的值轉化為假設的命題，或針對既有的自由名稱引入等式。
[原始碼證明設定檔（source proof profiles）](../tooling/proof-repl.md) 規範了會產生受檢憑證的形式。

### `proof = term` {#proof-term}

證明項——該命題型別的明確表達式。當你已經擁有構造性見證（constructive witness）時使用。

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

證明項可與相依型別互通——其主體就是型別層級的一般表達式。

### 結構化證明 —— `proof { ... }` {#structured-proofs-proof}

具名中間事實、易於人類閱讀的逐步證明。

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` 會在將中間命題加入上下文之前先對其進行檢查。省略證成（justification）不會授予歸納假設。
- `show prop by ...` 會檢查陳述的命題；外層證明亦須關閉其自身的結論。
- 裸策略會針對實際的活躍目標進行檢查。即使存在其他能證明該定理的策略，失敗仍構成錯誤。
- `obtain` 可被解析，但舊版後端會拒絕它，因為具作用域的見證引入未受檢查。

### 情況涵蓋率與歸納義務 {#case-coverage-and-induction-obligations}

帶守衛的情況會先證明其守衛涵蓋原始上下文，再於每個守衛條件下檢查原始結論。模式與 `where` 守衛會以合取連接。允許重疊的守衛；不允許遺漏涵蓋範圍。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

針對舊版策略後端，整數歸納法使用三項義務：零、非負後繼步驟，以及非正前驅步驟。對於定理 `H(n) → P(n)`，步驟假設為 `H(n) → P(n)`；前置條件會在該步驟的實際目標處進行檢查。這涵蓋了整個數學整數定義域（包含負值），但不會確立與固定寬度機器算術的對應關係。

產生的歸納義務會依序接受萬用字元分支。具名建構子模式需要型別化的對應證據，因此會被此後端拒絕。完整範例請參閱[策略參考文件](/zh-tw/docs/reference/tactics#induction-target)。舊版後端回報的是策略／SMT 消解結果，而非經重播的原生核心憑證。原始碼證明設定檔則保留各自支援的片段與獨立重播要求。

## 計算式證明 —— `calc` {#calculational-proofs-calc}

一條由各項證成支撐的關係鏈，適合用於代數推導：

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

關係運算子可以是 `==`、`!=`、`<`、`<=`、`>`、`>=` 中的任一個。每一步驟的證成都會饋送給具名策略或引理。

## 策略組合子 {#tactic-combinators}

策略文法支援五種組合子，讓你得以建構更大型的策略：

| 組合子                               | 意義                                                      |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | 套用 `t1`，接著在剩餘目標上套用 `t2`。                    |
| `try { t } else { t2 }`              | 執行 `t`；若失敗則退回執行 `t2`。                         |
| `try { t }`                          | 執行 `t`；若失敗則不執行任何動作。                        |
| `repeat { t }`                       | 重複套用 `t` 直到失敗，或使用 `repeat(n) { t }` 設定上限。 |
| `first { t1 ; t2 ; t3 }`             | 套用第一個成功的 `t*`。                                   |
| `all_goals { t }`                    | 將 `t` 套用至每一個開啟的目標。                           |
| `focus(i) { t }`                     | 僅將 `t` 套用至第 *i* 個開啟的目標。                      |

範例：

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## 內建策略目錄 {#built-in-tactic-catalogue}

以下為精簡摘要——簽章與反例請參閱 [reference/tactics](/zh-tw/docs/reference/tactics)。

| 群組           | 策略                                                                    |
|----------------|-------------------------------------------------------------------------|
| 平凡（Trivial） | `trivial`, `assumption`, `contradiction`                                |
| 引入           | `intro`, `intros`, `exact`, `apply`                                     |
| 化簡           | `simp`, `unfold`, `rewrite`                                             |
| 算術           | `omega`（Presburger）、`ring`（交換環）、`field`                        |
| 結構           | `induction`, `cases`, `blast`                                           |
| 自動化         | `auto`, `smt`                                                           |
| 立方同倫（Cubical） | `cubical`                                                          |
| 範疇論         | `category_simp`, `category_law`, `descent_check`                        |

`auto` 是主力策略——它結合了 `simp`、`assumption`，以及在作用域內假設與引理上的有界搜尋。

`smt` 會將任務分派給 SMT 引擎，並交由**能力路由器（capability router）**所選出的後端執行——請參閱 [verification/smt-routing](/zh-tw/docs/verification/smt-routing)。

## 與 `@verify` 的互動 {#interaction-with-verify}

帶有 `@verify(formal)` 與 `ensures` 子句的函式，等效於在函式邊界產生一個匿名定理：

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

對驗證器而言，這等同於：

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

當 `@verify(formal)` 失敗時，你可以改寫為明確的 `theorem` 形式、撰寫結構化證明，並診斷為何 `auto` 無法關閉目標。

### `@verify` 在定理上的放置位置 {#verify-placement-on-theorems}

除了放在 `theorem` 之前的宣告屬性位置外，屬性也可以位於**參數清單與契約子句之間**——這是 HoTT / ∞-topos 標準程式庫所採用的寫法：

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

此範例取自 Day 卷積（Day convolution）模組內部。其契約檢查交換預層（presheaves）是否保留所儲存的基礎範疇（base-category）控制代碼。

解析器會將宣告中段的 `@attr(args)` 屬性與前置屬性一併附加至該宣告的屬性清單，因此無論採用哪一種放置位置，驗證准入皆會以相同方式遵循所請求的模式（`formal | certified | runtime`）。

## 量詞 {#quantifiers}

量詞表達式可以出現在任何預期表達式的位置——規格、精化以及策略引數之中。

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

這些是由求解器消解的陳述。存在性前提僅提供其明文陳述的約束：非負見證的存在並不蘊含小於任意上界的見證存在。此外，當後端具現化引理時，帶有型別或帶守衛的量詞亦無法被抹除。

完整語法請參閱[量詞](/zh-tw/docs/language/quantifiers)。

## 信任邊界與憑證 {#trust-boundaries-and-certificates}

驗證標註只是請求一種模式；它本身並非證明已受檢查的證據。求解器消解、原生證明檢查、外部翻譯以及與可執行程式碼的對應關係，各自具有不同的信任邊界。

[原生原始碼設定檔](/zh-tw/docs/tooling/native-proof-replay)使用兩種原生檢查器演算法來檢查受支援的原始碼判斷（judgment）。邏輯設定檔保留相依型別與恆等證明；有限函式設定檔則連結受支援的函式主體、輔助呼叫與契約。每個設定檔皆有明確的准入限制。不支援的語法與耗盡資源的情況皆不計為已證明陳述。獨立的 Lean 重播提供對受支援憑證的額外獨立檢查，而非對整個 Rust 編譯器的證明。

專案匯出器會拒絕外部證明目標，因為它不會保留完整的型別化原始碼陳述。目前並不支援 `verum check --export-proofs` 這類憑證捷徑。保留的轉譯器元件會保留受支援的明確引數，並拒絕其無法翻譯命題、繫結或泛型具現化的證明主體。退回方案或未完成的鷹架並非憑證。關於產物意義與外部證明目標所需條件，請參閱[證明匯出](/zh-tw/docs/verification/proof-export)。

## 延伸閱讀 {#see-also}

- **[reference/tactics](/zh-tw/docs/reference/tactics)** —— 策略目錄。
- **[verification/gradual-verification](/zh-tw/docs/verification/gradual-verification)** —— 完整的漸進式驗證階梯。
- **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)** —— 求解器配接器的選擇方式。
- **[verification/proofs](/zh-tw/docs/verification/proofs)** —— 實作教學。
- **[verification/cubical-hott](/zh-tw/docs/verification/cubical-hott)** —— 立方同倫策略與路徑型別。
- **[language/quantifiers](/zh-tw/docs/language/quantifiers)** —— `forall`、`exists`。
