---
sidebar_position: 6
title: "策略 DSL"
description: "Verum 文件：策略 DSL。"
locale: "zh-tw"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/zh-tw/docs/verification/tactic-dsl"
---

# 策略 DSL {#tactic-dsl}

> 策略（tactic）是一種結構化的證明策略，用來轉換或關閉證明目標。Verum 的策略 DSL 直接透過 `tactic` 關鍵字建置於文法之中，經由代數組合子層進行組合，並於 `core.proof.tactics` 下提供橫跨八個主題模組、共 56 個策略的標準程式庫。

[證明](./proofs.md)中所述的內建策略構成了此 DSL 的原語；使用者程式庫與標準程式庫皆建立在完全相同的表層語法之上，進而建構更高階的策略。本頁涵蓋自訂 `tactic` 宣告、證明狀態型別、組合子代數、後設程式設計原語，以及標準程式庫的配置方式。

:::note{title="表層形式與信任邊界"}
自訂策略是以 `tactic` 關鍵字（`tactic name(...) { ... }`）宣告，而非以屬性宣告。所有策略——無論是內建、標準程式庫或使用者自訂——皆位於 Verum 的可信計算基（trusted computing base）之外：策略所建構的任何證明項都會由 `verum_kernel` 重新檢查，而由 SMT 支援的策略仍受求解器信任邊界約束（`replay_smt_cert` 會回傳 `Err(KernelError.UnsupportedSmtCertificate)`，而不會將不透明的求解器軌跡採納為核心推導）。
:::

---

## 快速入門 — 自訂策略與已驗證定理 {#quick-start}

使用 `tactic` 關鍵字宣告可重複使用的策略組合子，並搭配由內建策略（`auto`、`omega`、`cases`、`refl`、`apply`）消解的 `@verify(formal)` 定理：

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

執行 `verum verify` 以對策略宣告進行型別檢查，並透過求解器與證明核心消解該定理：

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="目前的策略展開邊界"}
使用者定義的 `tactic` 宣告已可透過 `compile_tactic` / `tactic_laws::normalize()` 完成剖析、型別檢查與編譯。直接從 `proof by custom_tactic()` 分派具名自訂策略的證明搜尋整合仍在接入 `verum verify` 中；目前請使用內建策略（`auto`、`omega`、`cases`、`refl`、`apply`）來端對端消解驗證義務。
:::

---

### 可執行的策略範例 {#runnable-tactic-example}

執行一個包含由內建 `auto` 策略關閉的定理與可執行 `main` 函式的獨立檔案：

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. 執行模型 {#1-the-execution-model}

策略在 `verum verify` 的證明搜尋階段執行，時間點位於型別檢查器推敲（elaborate）完畢定理陳述之後、證明項驗證之前。

```mermaid
flowchart LR
    A[定理陳述<br/>已推敲 AST] --> B[策略剖析器<br/>TacticExpr]
    B --> C[compile_tactic +<br/>tactic_laws::normalize]
    C --> D[TacticCombinator<br/>執行器]
    D -->|子目標| D
    D -->|證明項| E[核心驗證]
    E --> F[定理已檢查]
```

表層策略運算式（`grammar/verum.ebnf` 的 `tactic_expr`）會剖析為 `verum_ast::decl::TacticExpr`（不同於內部的 `verum_smt::user_tactic::TacticExpr` 表示法），經由 `compile_tactic` 編譯為 `TacticCombinator` 樹，並在執行前透過 `verum_smt::tactic_laws::normalize()` 進行正規化。

在 Verum 標準程式庫層級（`core.math.tactics`），策略執行透過 `ProofState` 與 `TacticResult` 建立模型：

| 變體 | 語意 |
|---|---|
| `TacticResult.Success { remaining_goals }` | 策略成功執行；空的 `remaining_goals` 串列代表關閉證明，而非空項目則代表尚未解決的子目標。 |
| `TacticResult.Failure { reason }` | 策略無法關閉或推進目標；`reason` 攜帶診斷訊息文字。 |

---

## 2. 撰寫策略 {#2-writing-a-tactic}

### 2.1 宣告語法 {#2-1-declaration-grammar}

自訂策略使用 `tactic` 關鍵字宣告（`grammar/verum.ebnf` 中的 `tactic_decl`）：

```verum
tactic name<T: Bound>(param: Type = default) {
    // let 繫結、if/else、match、fail(...) 與策略運算式
}
```

參數同時支援策略 DSL 種類（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`）以及任意具體 Verum 型別（例如 `Float`、`Text`、`List<Expr>`、`Maybe<TacticProp>`），並可選用預設值。

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

參數化多型策略可以對型別參數加上約束，並組合其他具名策略：

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

在定理的證明區塊中，可依名稱呼叫自訂策略（可選帶型別引數與括號）：

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 證明狀態與目標型別（`core.math.tactics`） {#2-2-proof-state-and-goal-types-core-math-tactics}

標準程式庫在 `core/math/tactics.vr` 中公開了證明狀態資料模型：

```verum
// 來源：`core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

`core.math.tactics` 中的輔助函式可直接操作 `ProofState`：

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — 從頂層命題建立初始證明狀態。
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult` — 套用一個狀態轉換策略函式。
- `all_solved(state: ProofState) -> Bool` — 當 `state.goals` 為空時回傳 `true`。
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState` — 將一個區域假設前插（prepend）至目前聚焦的目標。
- `close_goal(state: ProofState) -> ProofState` — 在目標消解後移除目前聚焦的目標。

### 2.3 策略區塊內的控制流程 {#2-3-control-flow-inside-tactic-blocks}

策略區塊主體（`grammar/verum.ebnf` 中的 `tactic_stmt`）支援區域 `let` 繫結、`if`/`else` 鏈、`match` 分派與明確的 `fail(expr)` 退出：

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle 並非已登錄的 meta 函式"}
`@llm_oracle` 並未登錄於 `verum_ast::meta_fn::REGISTRY`。在一般運算式位置呼叫未知的 `@name(...)` 會被拒絕並回報 `error<E0410>: unknown meta-function`。在 `tactic` 主體內部，主體剖析時不會進行運算式位置的 meta 函式檢查；請將上方程式碼區塊視為預期的預言機（oracle）策略形式，而非可執行的執行期預言機。
:::

### 2.4 組合與組合子 {#2-4-composition-and-combinators}

策略使用 `grammar/verum.ebnf`（`tactic_expr`）所定義的區塊與串列組合子進行組合：

```verum
// 依序嘗試替代方案；首次成功即勝出（區塊形式使用 `;`）。
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// 串列形式在方括號內使用 `,`。
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// 循序組合：先套用第一個，再將第二個套用至產生的子目標。
tactic split_and_close() {
    split; auto
}

// 帶有明確備援的嘗試。
tactic ring_or_smt() {
    try { ring } else { smt }
}

// 重複直到不動點（`repeat(n)` 保留於 grammar/verum.ebnf，
// 尚未被 verum_fast_parser 接受）。
tactic simplify_loop() {
    repeat { simp }
}

// 套用至每個剩餘未解決的目標，或聚焦作用中的目標（`focus(n)`
// 保留於 grammar/verum.ebnf，尚未被 verum_fast_parser 接受）。
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. 策略組合子：代數結構 {#3-tactic-combinators-the-algebra}

在內部，`compile_tactic` 會將表層策略運算式降階為 `TacticCombinator` 樹（`Single`、`AndThen`、`OrElse`、`Repeat`、`TryFor`、`WithParams`、`IfThenElse`、`ParOr`）。

共有十二條語意定律規範這些組合子。完整清單位於[策略目錄](/zh-tw/docs/tooling/tactic-catalogue#the-12-algebraic-laws)，並以 `crates/verum_smt/src/tactic_laws.rs` 為依據——這是化簡器、`verum tactic laws` CLI 與 `verum_verification::tactic_combinator` 共同讀取的單一真實來源。

其中兩條代數單位元特別重要：

- 循序組合（`;`）的單位元是 **`skip`**（`Simplify` 的零次重複：成功且無副作用）。
- 交替選擇（`|`）的單位元是 **`fail`**（`Single(Custom("fail"))`：永遠失敗）。

循序組合 `(; , skip)` 與交替選擇 `(| , fail)` 各自構成一個么半群（monoid），使正規化轉換在不改變證明語意的前提下得以成立。

---

## 4. 代數定律與正規化 {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` 是一個不動點化簡器，會在 `compile_tactic` 的每個 `Ok` 輸出上執行。當編譯後的策略送達執行器時，右結合化與單位元消除早已完成。

### 4.1 核心改寫定律 {#4-1-core-rewrite-laws}

| 定律 | 陳述 |
|---|---|
| L1 AndThen 左單位元 | `skip ; t ≡ t` |
| L2 AndThen 右單位元 | `t ; skip ≡ t` |
| L3 AndThen 結合律 | `(a ; b) ; c ≡ a ; (b ; c)`（右結合規範形式） |
| L4 OrElse 左單位元 | `fail \| t ≡ t` |
| L5 OrElse 右單位元 | `t \| fail ≡ t` |
| L6 OrElse 結合律 | `(a \| b) \| c ≡ a \| (b \| c)`（右結合規範形式） |
| L7 Repeat 零次展開 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 一次展開 | `Repeat(t, 1) ≡ t` |
| L9 OrElse 冪等律（Single） | `Single(k) \| Single(k) ≡ Single(k)` |

**不予**簡化：`t ; t ≡ t`。求解器追蹤的副作用與統計計數器在多次呼叫間可能不同，因此刻意省略 `AndThen` 冪等律。L9 僅適用於葉節點 `Single` 策略，因為短路行為保證當第一個分支成功時，第二個分支絕不會執行。

### 4.2 為何正規化至關重要 {#4-2-why-normalization-matters}

諸如 `Quote` 與 `GoalIntro` 等後設程式設計節點在組合子層會編譯為 `skip` 步驟。在 `compile_tactic` 內部執行 `normalize()` 可消除多餘的 `AndThen(skip, body)` 包裝，並產出具決定性的規範組合子樹，使結構等價的策略在跨套件比較時判定為相等。

---

## 5. 後設程式設計原語 {#5-meta-programming-primitives}

四個標準程式庫後設策略位於 `core/proof/tactics/meta.vr`，並對應至 `verum_smt::user_tactic::TacticExpr` 的 `Quote`、`Unquote` 與 `GoalIntro` 變體：

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` 會將策略運算式擷取為一級值而不加以執行。（詞法分析器中沒有反引號簡寫語法；`quote { ... }` 即為文法形式。）在編譯時，`Quote(t)` 會降階為 `skip()`——直到匹配的 `unquote` 執行它之前，內部策略的效果都不會觸發。

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` 會將已引述的策略拼接（splice）至目前的證明上下文並執行。來回轉換不變量 `Unquote(Quote(t)) ≡ t` 由 `compile_tactic` 在結構上強制保證，它會直接剝除多餘的 quote/unquote 包裝。

### 5.3 `goal_intro` 與 `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` 會將目前的證明目標快照至區域控制代碼中，以便進行檢視或傳遞給輔助策略；`hypotheses_intro` 則快照區域假設串列。後續轉換證明狀態的策略不會回溯修改先前的快照。

---

## 6. 感知框架公理的證明與策略 {#6-framework-axiom-aware-tactics}

請將 `@framework(id, "citation")` 屬性置於 `axiom`、`theorem`、`lemma`
或 `corollary` 宣告上（`verum_fast_parser` 目前會捨棄 `tactic` 項目上的
外層屬性，而 `verum audit --framework-axioms` 會檢查 `Theorem`、`Lemma`、
`Corollary` 與 `Axiom` 宣告）：

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

`@framework(id, "citation")` 中的框架識別碼是未加引號的識別碼（而非字串常值）。若要檢視整個專案中的每一處框架引用，並追蹤哪些定理相依於特定公理，請執行：

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

關於信任模型與引用規則，請參閱[框架公理](./framework-axioms.md)。

---

## 7. 診斷訊息與效能剖析 {#7-diagnostics-and-profiling}

### 7.1 策略失敗診斷 {#7-1-tactic-failure-diagnostics}

當策略無法關閉目標時，驗證器會回報失敗的策略步驟，連同殘餘目標與作用域內的假設：

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 驗證時間效能剖析 {#7-2-profiling-verification-time}

使用 `--profile-obligation` 可檢視逐項驗證義務的驗證時間（包含定理證明與合約檢查），使用 `verum smt-stats` 則可檢視彙總的求解器與逐理論統計資料：

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. 模組化策略封裝 {#8-modular-tactic-packaging}

若要在模組或 cog 之間共享一組領域專屬策略，請在專用模組中宣告參數化 `tactic` 項目，並以 `public mount` 重新匯出：

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

下游模組可使用 `mount my_cog.ring_tactics.*;` 引入整個家族，就如同 `core.proof.tactics` 重新匯出其八個子模組一樣。

---

## 9. 測試策略 {#9-testing-tactics}

使用標準 `@test` 函式測試證明狀態輔助函式，並在具代表性的 `theorem` 宣告上測試自訂 `tactic` 宣告：

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

使用 `verum test` 執行單元測試（可用 `--filter` 篩選），並使用 `verum verify` 驗證以策略消解的定理：

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. 撰寫準則 {#10-authoring-guidelines}

遵循以下五條實用規則，可讓自訂策略維持可預測且易於維護：

1. **為 `repeat` 迴圈加上防護。** 無界的 `repeat { smt }` 在不可判定的目標上可能無限自旋；建議優先使用可終止的化簡步驟，或將可能失敗的步驟包在 `try { ... } else { ... }` 中（請注意，帶上界的 `repeat(n)` 僅保留於 EBNF 中，尚未實作剖析）。
2. **避免依賴脆弱的假設名稱。** 使用者會重新命名區域繫結；請優先使用依命題形狀搜尋的策略（`assumption`、`contradiction`、`rewrite`），而非寫死區域變數名稱。
3. **保持策略純粹。** 策略於證明推敲與搜尋期間執行；切勿依賴外部 I/O 或隱藏的可變狀態。
4. **提供清楚的失敗原因。** 呼叫 `fail(...)` 時，請附上缺少的前提條件或不支援的目標形狀，讓呼叫端能依據診斷訊息修正。
5. **務必引用框架公理。** 每個 `@framework(id, "citation")` 標記皆須攜帶非空的引用字串；格式錯誤的標記會在 `verum audit --framework-axioms` 失敗。

---

## 11. 標準程式庫策略庫配置 {#11-stdlib-tactic-library-layout}

標準策略程式庫（`core/proof/tactics/`）依主題劃分為**八個**檔案，共宣告 **56** 個策略（全數由 `core/proof/tactics/mod.vr` 公開重新匯出）：

| 檔案 | 策略 | 數量 |
|---|---|:---:|
| `basic.vr` | `refl`、`assumption`、`trivial`、`exact`、`by_axiom` | 5 |
| `arithmetic.vr` | `omega`、`linarith`、`nlinarith`、`ring`、`field`、`norm_num` | 6 |
| `logical.vr` | `intro`、`intro_as`、`split`、`left`、`right`、`witness`、`auto`、`smt`、`blast`、`by_contradiction` | 10 |
| `structural.vr` | `induction`、`destruct`、`destruct_as`、`case`、`cases`、`induction_on` | 6 |
| `rewrite.vr` | `simp`、`simp_with`、`rewrite`、`rewrite_reverse`、`unfold`、`fold`、`change`、`symm`、`trans`、`congr` | 10 |
| `combinators.vr` | `skip`、`fail`、`seq`、`orelse`、`repeat_n`、`repeat_until_done`、`first_of`、`all_goals`、`focus`、`try_tactic`、`solve`、`case_focus`、`per_goal_split` | 13 |
| `forward.vr` | `have`、`apply_with` | 2 |
| `meta.vr` | `quote`、`unquote`、`goal_intro`、`hypotheses_intro` | 4 |

總計：**8 個檔案**中共有 **56 個已宣告策略**。
`mount core.proof.tactics.*;` 會將整個程式庫引入作用域；當僅需單一策略家族時，慣例是使用特定主題的匯入，例如 `mount core.proof.tactics.arithmetic.*;`。

領域專屬的代數、範疇論與 HoTT 策略（`ring_law`、`field_law`、`group_law`、`lattice_law`、`category_law`、`category_simp`、`functor_law`、`cubical`、`descent_check`、`topos_simp`、`homotopy`、`oracle`、`norm_num`、`decide`、`assumption`、`contradiction`）則另外位於 `core.math.tactics`。

---

## 12. 策略套件登錄表 {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` 在 cog 相依層繫結策略名稱，而非將其寫死為編譯器內建函式。它服務四個消費端作用域：

1. **標準程式庫（`Stdlib` 作用域）** — `core.proof.tactics.*`。
2. **使用者專案（`Project` 作用域）** — 目前專案 `.vr` 檔案中的區域 `tactic` 宣告。
3. **匯入的 cog（`ImportedCog` 作用域）** — 加入至專案清單檔的第三方策略套件（例如透過 `verum deps add <package>`）。
4. **驗證器 CLI** — 解析證明指令碼中策略參考的名稱。

### 12.1 遮蔽 {#12-1-shadowing}

查詢會依決定性的優先順序搜尋作用域：

```text
Project > ImportedCog (registration order) > Stdlib
```

最先符合者勝出。專案區域策略會遮蔽同名的匯入 cog 或標準程式庫策略；而在匯入 cog 之間，較早註冊的套件會以決定性的方式勝出。

### 12.2 重複註冊與作用域衝突 {#12-2-duplicate-registration-and-scope-conflicts}

將相同的 `(package, name)` 配對註冊兩次會回傳 `E701 duplicate_tactic_registration`。將同一個套件註冊在兩個不同的作用域下（例如一次作為 `Project`、一次作為 `Stdlib`）會回傳 `E702 package_scope_conflict`。

---

## 13. 延伸閱讀 {#13-see-also}

- [證明](./proofs.md) — 內建策略與結構化證明語法。
- [工具鏈 → 策略目錄](../tooling/tactic-catalogue.md) — 12 條代數組合子定律與 `verum tactic` CLI 子指令。
- [可信核心](./trusted-kernel.md) — 檢查原生證明項的核心規則。
- [框架公理](./framework-axioms.md) — 在語料庫間稽核的明確信任引用。
- [參考 → 策略](../reference/tactics.md) — `proof by …` 區塊的語法參考。
