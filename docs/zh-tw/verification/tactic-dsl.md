---
sidebar_position: 6
title: 策略 DSL
description: "Verum 文件：策略 DSL。"
locale: "zh-tw"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/zh-tw/docs/verification/tactic-dsl"
---

# 策略 DSL {#tactic-dsl}

> 策略（tactic）是一個小型程式，接收一個證明目標並產生一個核心項——或者零個或多個更小的子目標。Verum 的策略 DSL 屬於一級且具反射性（reflective）的語言成分：策略以 Verum 本身撰寫（形式為 `@tactic meta fn`），能將目標視為可內省的資料，並發出由核心驗證的 `CoreTerm` 值。

[證明](./proofs.md)中介紹的內建策略只是這個 DSL 的核心部分；凡是使用者能寫出的，標準程式庫也寫得出。本頁面向自訂策略的作者——程式庫開發者、框架整合者，以及任何需要標準集合之外證明模式的人。

:::note
策略 DSL 可在多種粒度上組合：表層策略運算式（`auto; simp`）、用於可重用具名策略的 `@tactic` 宣告，以及用於檢視與操作目標形狀的元程式設計策略 `@tactic meta fn`。命題項與一階項的引述／反引述（quote/unquote）來回轉換在結構上獲得強制保證；對相依型別項（Π/Σ/Path）提供更豐富的引述則是自然的延伸方向。
:::

---

## 1. 執行模型 {#1-the-execution-model}

策略執行於**第 1 階段（stage 1）**——即元程式設計階段。它在 `verum verify` 的證明搜尋期間執行，時間點位於型別檢查器已詳盡化（elaborate）定理陳述之後、核心驗證證明項之前。

```mermaid
flowchart LR
    A["定理陳述<br/>詳盡化 AST"] --> B["證明搜尋編排器"]
    B --> C["策略 DSL 執行環境"]
    C --> D{"策略輸出"}
    D -->|"單一子目標"| B
    D -->|"多個子目標"| B
    D -->|"已封閉"| E["CoreTerm 值"]
    E --> F["核心驗證"]
    F --> G["定理獲准採納"]
```

策略執行環境會提供每個策略下列資源：

- **目標（Goal）。** 目前的證明義務：一個 `Proposition` 加上一份 `Hypothesis` 假設清單。
- **上下文（Context）。** 作用域資訊——作用域內的型別參數、可用的反射述詞、可列舉的框架公理。
- **快取（Cache）。** 先前已證明子目標的記憶表（作用域限定於本次證明搜尋）。

策略會回傳四種結果之一：

| 結果       | 語意                                                      |
|---------------|----------------------------------------------------------------|
| `Closed(ct)`  | 策略找到了證明。`ct` 是一個交由核心驗證的 `CoreTerm`。 |
| `Subgoals(g)` | 策略將目標分解為零個或多個子目標。     |
| `Unknown`     | 策略不適用於此目標。嘗試下一個策略。       |
| `Failed(r)`   | 策略適用但無法繼續推進。`r` 為診斷訊息。    |

---

## 2. 撰寫策略 {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // introspect; emit Subgoals or Closed
}
```

`meta fn` 將該函式標記為第 1 階段的元程式。`@tactic` 將其註冊至證明搜尋編排器，使其可在 `proof by my_tactic` 中以名稱呼叫。

### 2.1 目標內省 {#2-1-goal-introspection}

一個 `Goal` 具有三個存取欄位：

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// The proposition to be proved.
    proposition: TacticProp,
    /// Local hypotheses in scope, keyed by name.
    hypotheses:  List<Hypothesis>,
    /// An optional display hint used by the interactive mode.
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="此程式碼區塊的每個欄位與目前程式庫並不完全一致"}
該區塊原本寫作 `prop: Proposition`、`hyps: List<Hypothesis>` 與 `scope: ScopeInfo`。實際宣告的名稱為 `proposition`、`hypotheses` 與 `label`；宣告的型別為 `TacticProp`（包覆 `Int` 的新別型別，而非下方所述的豐富 `Proposition` 和型別）；且 **`ScopeInfo` 在任何地方皆未宣告**——無論是在 `core/` 中或在本頁皆然——因此複製該區塊的讀者會遇到參考了不存在型別的欄位。同樣地，`Hypothesis` 只有兩個欄位（`name`、`hyp`）而非三個，也沒有 `HypSource`。

下一個程式碼區塊所示的 `Proposition` 和型別是更豐富命題視圖的**設計草圖**，並非 `Goal` 目前實際攜帶的型別。請將其理解為 DSL 未來的演進方向；策略目前實際接收到的則是 `TacticProp`。
:::

`Proposition` 是覆蓋在 `CoreTerm` 之上的可辨別視圖（discriminated view）：

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // propositional equality
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // escape hatch
```

`@quote` 將一個 Verum 運算式提升為 `CoreTerm`：

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` 會建構一個代表 `expr` 並已代換 `?{…}` 插值的 `CoreTerm`。`prop_eq` 則是標準程式庫提供的 `Proposition` 結構相等性輔助函式。

### 2.2 子目標產生 {#2-2-subgoal-emission}

結構性策略會分解目標：

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

子目標清單會由編排器消費；接著每個子目標會由剩餘的策略指令碼接續證明。

### 2.3 組合 {#2-3-composition}

策略透過組合子（combinator）進行組合：

```verum
// Try each tactic in turn; first success wins.
proof by first(refl_if_identical, split_conjunction, smt)

// Apply first, then apply second to each resulting subgoal.
proof by split_conjunction; auto

// Apply until no further progress.
proof by repeat(split_conjunction)

// Apply at most N times.
proof by repeat(n: 5, simp)
```

組合子本身也是策略。內建集合（見[證明](./proofs.md) §「組合子」）可予以擴充。

### 2.4 重寫 {#2-4-rewriting}

重寫策略將一條引理套用為由左至右的重寫：

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // Look up the lemma's statement.
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // Expect it to be an equality l == r.
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // Find occurrences of lhs in the goal; replace with rhs.
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // nothing to rewrite
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verum 的內建 `rewrite` 即是此模式的特化版本；使用者自訂的變體（單向重寫、限制深度、條件式重寫）皆遵循相同的配方。

---

## 3. 策略組合子：代數結構 {#3-tactic-combinators-the-algebra}

編排器將策略視為型別 `Tactic` 的值，並具備一組精簡的代數結構：

```text
Tactic ::= atomic        -- any @tactic meta fn
        |  Tactic ; Tactic     -- sequence
        |  Tactic | Tactic     -- choice (first success wins)
        |  repeat(Tactic)
        |  try(Tactic)         -- never fails; Unknown on Failed
        |  all(Tactic)         -- apply to every subgoal
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → try second
        |  fail(msg: Text)     -- never succeeds
```

共有十二條語意定律成立。它們統一列於[策略目錄](/zh-tw/docs/tooling/tactic-catalogue#the-12-algebraic-laws)，該文件由 `crates/verum_smt/src/tactic_laws.rs` 自動產生——這是化簡器、`verum tactic laws` CLI 與 `verum_verification::tactic_combinator` 共同讀取的單一真實來源。

閱讀此處的策略時有兩點需要注意：

- 單位元素是 **`skip`**，而非 `ok`。`skip` 是恆等化簡的 0 次重複。
- 循序組合與 `orelse` 各自形成一個么半群（monoid）：`;` 的單位元素為 `skip`，`||` 的單位元素為 `fail`。這正是編排器能夠提取共同前綴並攤平選擇鏈（alternation chain）的原因。

`tactic_laws::normalize()` 是一個套用 `SIMPLIFIER_APPLIES` 中所有定律的不動點重寫器，每個使用者策略在編譯期都會經過它正規化——因此實際執行的是規範化後的形式，而非你當初手寫的原貌。

---

## 4. 標準程式庫策略 {#4-stdlib-tactics}

標準程式庫提供數個策略家族，皆位於 `core.proof.tactics`：

| 家族                | 檔案                         | 用途                                      |
|-----------------------|------------------------------|----------------------------------------------|
| `basic`               | `basic.vr`                   | refl、assumption、intro、split、left、right。 |
| `decision`            | `decision.vr`                | auto、smt、omega、ring、field、simp、blast。  |
| `structural`          | `structural.vr`              | exists、witness、case、induction。            |
| `cubical`             | `cubical.vr`                 | transport、path、glue、hcomp。                |
| `combinators`         | `combinators.vr`             | first、repeat、try、all、fail、orelse。       |
| `scaffolding`         | `scaffolding.vr`             | have、show、suffices、let、obtain、calc。     |
| `unfolding`           | `unfolding.vr`               | rewrite、unfold、reduce。                     |

每個檔案皆可獨立審查。使用者撰寫的策略置於使用者 cog 中；值得成為「標準」的策略則需經過標準程式庫 RFC 流程。

---

## 5. 感知框架公理的策略 {#5-framework-axiom-aware-tactics}

策略可引用 `@framework` 公理作為其封閉步驟：

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Emits the Baez-Dolan theorem as an asserted axiom.
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

策略上的 `@framework` 屬性會被所有由該策略封閉的定理**繼承**——換言之，任何以 `proof by g2_symmetry` 結尾的定理，其憑證中都會攜帶 `baez_dolan` 框架相依性。`verum audit --framework-axioms --cone <mod>` 會自動偵測並納入它。

關於信任模型，請參閱[框架公理](./framework-axioms.md)。

---

## 6. 診斷訊息 {#6-diagnostics}

### 6.1 策略失敗診斷 {#6-1-tactic-failure-diagnostic}

當 `Failed(reason)` 傳播至頂層時，建置錯誤會包含失敗的策略及其殘餘目標：

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

「Suggested next tactics（建議的後續策略）」是由 `tactic_heuristics.rs` 產生的啟發式建議；它們不保證一定能封閉目標——而是提供給人類開發者的起點。

### 6.2 遙測 {#6-2-telemetry}

`verum smt-stats --tactics` 會依個別策略細分使用情況：

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

這有助於決定哪些策略值得投入最佳化心力，或察覺何時某個新策略的使用量顯示已被廣泛採用。

---

## 7. 擴充編排器 {#7-extending-the-orchestrator}

在極少數單一 `@tactic meta fn` 不敷使用的情況下（例如需要回溯的協調式多步驟搜尋），你可以註冊一個**策略提供者（tactic provider）**——一個在編譯期註冊多個策略的第 1 階段元函式：

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

提供者會在證明搜尋初始化階段執行，其註冊的策略對後續的策略指令碼可見。階段語意請參閱[元程式設計 → 階段劃分](../language/meta/staging.md)。

---

## 8. 測試策略 {#8-testing-tactics}

策略如同其他 Verum 程式碼一樣可進行測試：

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

策略測試透過 `verum test --meta` 在第 1 階段（元執行）運行；它們不會產生執行期二進位檔。

---

## 9. 反模式 {#9-anti-patterns}

撰寫策略時應避免的五種模式。

:::caution{title="目前沒有任何 linter 會標記這些問題"}
`verum_smt` 或 `verum_verification` 中目前皆無任何程式碼會檢查策略樹是否出現這些形狀，且 `W501` 並不存在於任何錯誤代碼註冊表中。編譯器中每次出現該字串都只是單一檔案中的文件註解，而且它指的是軟失敗退回（soft-fail-fallback）警告——完全是另一回事的診斷訊息：

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — all three are ///
```
請將這份清單視為撰寫指引，而非編譯器會替你攔截的項目。
:::

1. **沒有進度檢查的無界 `repeat`** — `repeat(smt)` 在未知目標上可能永遠迴圈。請務必以 `repeat(n: 10, smt)` 加上界限，或使用 `try(repeat(smt))`。
2. **依賴絕對假設名稱的策略** — 使用者會重新命名假設，導致策略靜默失效。請改用 `hyps.find(|h| h.ty == expected_ty)`。
3. **在 `@tactic meta fn` 中產生副作用** — 元函式依定義必須是純函式；任何 I/O 或狀態突變皆違反階段規則。階段檢查器會拒絕不純的策略主體。
4. **在 `Failed` 時沒有診斷訊息的策略** — 請務必附上原因字串；只回傳「failed」毫無幫助。
5. **沒有引文出處的 `@framework` 屬性** — 空白的引文出處代表信任邊界無法列舉；`verum audit` 會將此標記為退化（regression）。

---

## 10. 元程式設計原語 {#10-meta-programming-primitives}

三個元程式設計策略運算式變體構成了 Ltac2 風格證明指令碼產生的編譯期基礎：

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

這裡沒有反引號簡寫語法：`` `(auto; simp) `` 不是詞法分析器認識的語彙符號，而 `quote { … }` 才是文法所定義且 `core/` 在 105 個檔案中使用的形式。

`Quote(t)` 會回傳一個代表 `t` 但*不執行*它的一級值。此控制代碼可作為引數傳遞給使用者自訂策略、與其他控制代碼組合，或稍後透過 `Unquote` 呼叫。在編譯時，`Quote` 節點會編譯成一個 `skip_strategy()` 組合子——內部策略的副作用在對應的 `Unquote` 執行之前皆不會觸發。
語意合約：`Quote(t)` 對 `t` 保持惰性（inert）。在 `Unquote` 執行之前，求解器不會觀察到 `t` 的效果。

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` 會將內部策略拼接（splice）至目前的證明上下文並執行它。來回轉換不變量 `Unquote(Quote(t)) ≡ t` 在結構上獲得強制保證——`compile_tactic` 會對 `Unquote(Quote(_))` 進行模式比對並剝除中間包裝，產生與直接編譯 `t` 完全相同的組合子層輸出。

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` 會擷取目前目標運算式的快照並回傳一個控制代碼，供元策略進行解構、檢視或傳遞給另一個元策略。後續修改目標的策略不會回溯更新該快照——它是一個值，而非視圖。

---

## 11. 代數定律與正規化 {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` 提供了每個組合子皆遵循的代數定律，外加一個在熱路徑上透過 `compile_tactic` 呼叫的 `normalize()` 不動點化簡器。每個編譯後的策略在抵達執行器之前都已經處於正規化形式。

### 11.1 定律列表 {#11-1-the-laws}

| 定律 | 陳述 |
|-----|-----------|
| L1 AndThen 左單位元  | `skip ; t ≡ t` |
| L2 AndThen 右單位元 | `t ; skip ≡ t` |
| L3 AndThen 結合律  | `(a;b);c ≡ a;(b;c)`（規範形式：右結合） |
| L4 OrElse 左單位元   | `fail \| t ≡ t` |
| L5 OrElse 右單位元  | `t \| fail ≡ t` |
| L7 Repeat 零次展開     | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 一次展開      | `Repeat(t, 1) ≡ t` |
| L9 OrElse 冪等律（Single） | `Single(k) \| Single(k) ≡ Single(k)` |

**不予**套用：`t ; t ≡ t`。求解器追蹤的副作用在每次呼叫時可能不同，因此 `AndThen` 冪等是不安全的。L9 僅適用於葉節點 `Single`，因為在實務上第二次呼叫永遠不會執行（`OrElse` 會在成功時短路）。

### 11.2 為何正規化至關重要 {#11-2-why-normalization-matters}

使用者撰寫的策略 `Seq(GoalIntro, body)` 在修補前會編譯為 `AndThen(skip, body)`，導致執行器在執行 `body` 之前多派發一個無操作的 `skip` 步驟。接上 `normalize` 之後，每次編譯輸出都會右結合並移除 `skip`/`fail` 單位元——執行器看到的形狀就是使用者撰寫的形狀。

### 11.3 單位元素 {#11-3-identity-elements}

  * `skip()` — `Simplify` 的零次重複（一定成功、無副作用）
  * `fail()` — `Single(Custom("fail"))`（一定失敗）

`skip` 與 `fail` 刻意設計為不同的形狀，因為它們分別是*不同*么半群的吸收元／單位元（分別對應 `AndThen` 與 `OrElse`）。

---

## 12. 標準程式庫策略程式庫配置 {#12-stdlib-tactic-library-layout}

標準策略程式庫在 `core.proof.tactics` 下依主題劃分為七個檔案：

| 檔案 | 策略 | 數量 |
|------|---------|-------|
| `basic.vr`       | `refl`、`assumption`、`trivial`、`exact`、`by_axiom` | 5 |
| `arithmetic.vr`  | `omega`、`linarith`、`nlinarith`、`ring`、`field`、`norm_num` | 6 |
| `logical.vr`     | `intro`、`intro_as`、`split`、`left`、`right`、`witness`、`auto`、`smt`、`blast`、`by_contradiction` | 10 |
| `structural.vr`  | `induction`、`destruct`、`destruct_as`、`case`、`cases`、`induction_on` | 6 |
| `rewrite.vr`     | `simp`、`simp_with`、`rewrite`、`rewrite_reverse`、`unfold`、`fold`、`change`、`symm`、`trans`、`congr` | 10 |
| `combinators.vr` | `skip`、`fail`、`seq`、`orelse`、`repeat_n`、`repeat_until_done`、`first_of`、`all_goals`、`focus`、`try_tactic` | 10 |
| `meta.vr`        | `quote`、`unquote`、`goal_intro`、`hypotheses_intro` | 4 |

總計：51 個已宣告策略。`mount core.proof.tactics.*` 會引入整個程式庫；當你只需要部分功能時，慣例是使用特定主題的 `mount core.proof.tactics.arithmetic.*`。

---

## 13. 策略套件註冊表 {#13-tactic-package-registry}

cog 層級的策略套件註冊表在相依層而非本質（intrinsic）層繫結策略名稱。包含四類消費者：

  1. **標準程式庫**（`Stdlib` 作用域）— `core.proof.tactics.*`
  2. **使用者專案**（`Project` 作用域）— 區域 `@tactic` 宣告
  3. **匯入的 cog**（`ImportedCog` 作用域）— 第三方策略套件
  4. **verify CLI** — 針對每個 DSL 參考進行名稱查詢

### 13.1 遮蔽 {#13-1-shadowing}

查詢順序：

```
Project > ImportedCog (registration order) > Stdlib
```

最先符合者勝出。專案區域的策略總是會遮蔽同名的標準程式庫或匯入 cog 中的策略。遮蔽是顯式而非意外的——兩個同時定義了 `auto` 的匯入 cog 不會衝突；較早註冊的 cog 會以決定性的方式勝出。

### 13.2 重複註冊 {#13-2-duplicate-registration}

將相同的 `(package, name)` 註冊兩次會失敗並報錯 `E701 duplicate_tactic_registration`。將同一個套件註冊在兩個不同的作用域下（例如一次作為 `Project`、一次作為 `Stdlib`）會失敗並報錯 `E702 package_scope_conflict`——這通常是清單檔合併錯誤所導致。

---

## 14. 擴充點 {#14-extension-points}

- **透過 cog 清單檔引入策略套件**：`cog add @math/ring-proofs` 會自動將匯入的策略套件接線至 `ImportedCog` 作用域。
- **SyGuS 驅動的策略合成**：`synthesize` 策略從函式主體合成延伸至提議完整的策略組合。
- **針對相依型別的 Quote/unquote**：目前的引述支援命題與一階項；針對 Π / Σ / Path 項提供更豐富的引述是自然的延伸方向。
- **策略效能剖析（profiling）**：從證明執行中產生各策略的火焰圖（flamegraph），找出主導證明搜尋時間的策略。

---

## 11. 延伸閱讀 {#11-see-also}

- [證明](./proofs.md) — 內建策略參考。
- [可信核心](./trusted-kernel.md) — 每個策略最終產生的目標物。
- [框架公理](./framework-axioms.md) — 策略所繼承的信任標籤系統。
- [元程式設計](../language/meta/overview.md) — 執行策略的第 1 階段執行模型。
- [參考 → 策略](../reference/tactics.md) — `proof by …` 區塊的語法參考。
