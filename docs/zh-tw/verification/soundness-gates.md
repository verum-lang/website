---
sidebar_position: 30
title: 證明驗證中的健全性閘門
description: "Verum 文件：證明驗證中的健全性閘門。"
locale: "zh-tw"
canonicalId: "verification/soundness-gates"
canonicalSha256: "bfb88f99ed2ab752"
slug: "/zh-tw/docs/verification/soundness-gates"
---

# 證明驗證中的健全性閘門 {#soundness-gates-in-proof-validation}

證明驗證器（`verum_verification::proof_validator`）位於使用者提供的證明項與核心之間。它的職責是將每一條「信任使用者」的路徑轉化為明確的驗證閘門：要嘛因充分的理由接受證明，要嘛附帶診斷訊息予以拒絕。本頁列舉了把關每條證明規則的健全性閘門、閘門觸發時會發生什麼事，以及在新增規則時如何擴充閘門集合。

:::note{title="兩個截然不同的閘門層"}
本頁記錄的閘門屬於 **`proof_validator` 閘門**——即高階證明樹檢查器，負責將使用者撰寫的策略與結構化證明詳盡化（elaborate）為可由核心檢查的項。

在可信核心本身內部（`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` + `verum_kernel::kernel_registry::KernelV0Kernel`）還存在**第二層**健全性閘門：η-完備性、嚴格宇宙溢位檢查、燃料有界的 `whnf`、驗證每個所宣稱的型別本身作為宇宙皆為良型別、拒絕非函式應用的 `Neutral::NStuck` 檢查，以及由[三核心差異檢查](../architecture/three-kernel-differential.md)所強制執行的一致同意合約。任一層中的錯誤都會被獨立攔截——兩層共同實作了完整的健全性管線。
:::

貫穿每一個閘門的架構規則皆相同：**除非證明項在結構上對應其宣稱要消解的目標，否則驗證器絕不會因該證明項而推進狀態**。語法相似並非數學性質的證明；錯誤運算子下的相同形狀亦非相等。

## 快速開始 {#quick-start}

執行一個經過契約檢查、並滿足 Verum 所有健全性與非空洞性閘門的變體分類器：

```verum
/// Exhaustive variant check paired with a non-vacuous contract accepted by every soundness gate.
type GateOutcome is Pass(Int) | Reject(Text);

fn evaluate_score(score: Int) -> GateOutcome
    requires score >= 0 && score <= 100
{
    if score >= 80 {
        GateOutcome.Pass(score)
    } else {
        GateOutcome.Reject("below threshold")
    }
}

fn main() {
    let res = evaluate_score(92);
    assert(res is GateOutcome.Pass(92));
    print("soundness-gates passed with score 92");
}
```

## 閘門目錄 {#catalogue-of-gates}

### `apply` — 使用者自訂推論規則 {#apply-user-defined-inference-rules}

路徑：`validate_apply` → `apply_inference_rule` → catch-all 分支。

catch-all 分支會導向 `lookup_registered_rule`，該函式讀取透過
`register_inference_rule(name, premises, conclusion)`
填入的 `self.inference_rules`。當規則名稱未知時，**不存在**退回「信任使用者」的路徑：閘門會回傳
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`，並附帶指向
`register_inference_rule` 作為補救方式的提示。

引數個數（arity）檢查在同一個閘門發生：使用者必須精確提供該規則綱要所宣告的前提數量，否則回傳
`"rule '<name>' expects N premises, got M"`。

### `forall_elim` / `exists_intro` — 量詞規則 {#forallelim-existsintro-quantifier-rules}

路徑：`apply_inference_rule` → `"forall_elim" | "univ_elim"`
與 `"exists_intro" | "exist_intro"` 分支。

`forall_elim` 閘門要求 `premises[0]` 在語法上必須是
`ExprKind::Forall { .. }`。`exists_intro`
閘門要求預期結論在語法上必須是 `ExprKind::Exists { .. }`。若沒有這些閘門，兩條規則都會接受任何前提與任何預期結論，重現
catch-all 健全性漏洞。

完整的高階比對（驗證對某個 `t` 而言 `expected = body[x := t]`）另外追蹤；目前的形狀閘門能攔截將這些規則套用到非量詞項的常見誤用。

### `Hypothesis { id, formula }` — 參考假設 {#hypothesis-id-formula-referencing-a-hypothesis}

路徑：`validate_hypothesis`。

會觸發三個閘門：

1. **合理性**：`formula == expected`（使用者的公式與所宣稱的目標相符）。
2. **參考**：`h{id}` 位於目前作用域內。
3. **內容**：位於 `h{id}` 的假設確實攜帶 `formula` 作為其命題。若沒有此閘門，只要語法上
   `Q == expected`，使用者就能將假設 `h0 : P` 重新標記為正在證明
   `Q`。

(3) 不符時會回傳 `ValidationError::PropositionMismatch { expected, actual }`。

### `Rewrite { hypothesis, ... }` — 透過等式代換 {#rewrite-hypothesis-substitution-via-equality}

路徑：`proof_search` 中的 `try_rewrite`（接受 `target: Option<&Text>`
以同時處理目標與假設重寫）。

具名假設會透過 `find_hypothesis_index` 解析。解析後的假設在結構上必須是
`Binary { op: Eq, .. }`；否則閘門回傳 `"rewrite: hypothesis '<name>' is not an equality"`。不會退回為不顧名稱直接掃描第一個等式——系統尊重使用者的假設選擇，包括在選擇錯誤時給出正確的診斷訊息。

遞迴走訪器 `try_rewrite_once` 涵蓋完整的 `ExprKind`
形狀——Call、MethodCall、Field、TupleIndex、Index、Tuple、Array、Cast、Pipeline、NullCoalesce、Try——因此子項比對能深入函式呼叫與結構化字面值，而不僅限於算術或布林樹。

### `Exact { term }` — 透過直接展示消解目標 {#exact-term-discharging-by-exhibition}

路徑：`apply_exact`（tactic_evaluation）。

唯有當該項滿足以下條件之一時才消解目標：

1. 一個 `Path`，其名稱解析為某個假設，且該假設的命題在結構上等於目標——即標準的 `exact h` 形式。
2. 目標運算式本身（依結構相等性判斷，涵蓋字面值 `true ⊢ true`、自反等式以及目標的逐字重述）。

其餘任何情況皆回傳 `TacticError::Failed`，指出證明項的形狀與其未能消解的目標。

### `Commutativity { left, right }` — 代數等式 {#commutativity-left-right-algebraic-equation}

路徑：`validate_commutativity` → `is_commutative_pair`。

運算子必須位於數學上具備交換律的運算子白名單中：`Add`、`Mul`、`And`、`Or`、`Eq`、`Ne`、`BitAnd`、`BitOr`、`BitXor`。其他任何運算子（特別是
`Sub`、`Div`、`Imply`、`Lt`、`Le`、`Gt`、`Ge`、`Concat`、`Shl`、`Shr`、`In`）即使運算元在語法上互換，結構比對器仍回傳
false。若沒有此閘門，`5 - 3 = 3 - 5` 的「交換律」證明也會被接受。

`is_commutative_pair` 的 `Call` 分支無條件回傳 false——驗證器不會假設任意使用者自訂函式具有交換律。註冊特定的可交換函式屬於未來的擴充項目。

### `QuickExplain { unsat_core, explanation }` — 不可滿足核心結論 {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

路徑：`validate_quick_explain`。

`QuickExplain` 的語意：`unsat_core` 的合取（conjunction）為不可滿足，因此該規則推導出
`false`。無論核心大小為何，結論皆必須為字面值 `false`。該閘門對空核心與非空核心皆一致檢查
`expr_eq(make_false(), expected)`，拒絕任何試圖從非空 `unsat_core` 清單宣稱任意命題的行為。不符時會回傳指出核心大小與使用者宣稱內容的診斷訊息。

完整的不可滿足核心健全性——即透過 SMT 重新檢查該合取以確認其確實不可滿足——則另外追蹤。

### `ApplyDef { def_proof, original, name }` — 定義展開 {#applydef-defproof-original-name-definition-unfolding}

路徑：`validate_apply_def`。

該規則的語意為「在 `original` 中展開定義 `name` 以取得 `expected`」。閘門要求
`def_proof.conclusion()` 必須是 `Binary { op: Eq, .. }`——即定義等式
`name == body` 的形狀——拒絕結論並非定義等式的證明，無論它是否與
`expected` 相符。

完整的 `ApplyDef` 健全性——驗證 `expected = original[name := body]`——需要代換機制並另外追蹤。形狀閘門攔截了 `def_proof` 根本不推導等式的誤用。

### `SkHack { formula, skolemized }` — Skolem 化前提形狀 {#skhack-formula-skolemized-skolemization-premise-shape}

路徑：`validate_sk_hack`。

Skolem 化是 `∃x. P(x) → P(f(free_vars))` 的轉換。閘門要求
`formula.kind` 必須為 `ExprKind::Exists { .. }`——即使語法上
`skolemized == expected` 相符，也會拒絕將字面值 `true` 或算術運算式等非存在量詞公式進行 Skolem 化。

完整的 Skolem 化健全性——驗證對某個全新函式 `f` 而言 `skolemized = body[x := f(free_vars)]`——需要高階代換並另外追蹤。形狀閘門確保輸入公式確實帶有存在量詞。

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — 量詞重寫 {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

路徑：`validate_pull_quantifier`、`validate_push_quantifier`、`validate_elim_unused_vars`。

除了 `result == expected` 之外，每條規則對其輸入公式皆會驗證一項結構上的先決條件：

- **Pull**：`(∀x.P) ∧ Q → ∀x.(P ∧ Q)` 要求輸入必須是
  `Binary { left, right, .. }`，且至少有一個運算元為量詞。否則沒有可往外拉的量詞。
- **Push**：`∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)`
  要求輸入必須是一個主體為 `Binary { .. }` 的量詞。否則沒有可將量詞推入的內部結構。
- **ElimUnusedVars**：`∀x.P → P`（當 x ∉ FV(P)）要求輸入必須為量詞。非量詞公式沒有可消去的變數。

每條規則都會拒絕形狀不符的輸入（例如字面值 `true` 或非量詞項），並回傳指出未通過形狀檢查的公式之診斷訊息。完整的自由變數與全新性（freshness）檢查則另外追蹤。

### `IffOEq { iff_proof, left, right }` — 雙條件句轉為定向等式 {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

路徑：`validate_iff_oeq`。

在內部驗證完 `iff_proof` 並檢查宣稱形狀 `(left = right) == expected`
之後，閘門會驗證 `iff_proof.conclusion()` 在結構上是否為
`Binary { op: Iff | Eq, left: l, right: r }`
且滿足 `l == left` 與 `r == right`。這會拒絕將 `P <=> Q`
的有效雙條件證明與毫無關聯的等式宣稱 `A = B` 配對。

對稱性**不會**被隱式推斷：即使等式具有交換律，`B <=> A` 亦無法滿足
`A = B` 的宣稱，因為此閘門檢查的是結構形狀而非語意等價——明確的對稱轉換必須來自獨立的證明步驟。

### `Distributivity { formula }` — 代數等式 {#distributivity-formula-algebraic-equation}

路徑：`validate_distributivity` → `is_distributivity_shape`。

公式在結構上必須符合已識別之（外層、內層）運算子配對的標準分配律形狀之一：

| 外層 | 內層 | 領域 |
|----------|----------|------------|
| `Mul`    | `Add`    | 算術 |
| `And`    | `Or`     | 邏輯 |
| `Or`     | `And`    | 邏輯（對偶） |
| `BitAnd` | `BitOr`  | 位元 |
| `BitOr`  | `BitAnd` | 位元（對偶） |

兩個方向皆會檢查：左分配律 `a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)`
與右分配律 `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)`。子運算式比較採用
`expr_eq`，因此任意子運算式皆可運作——此規則檢查的是結構而非字面。像
`BoolLit(true)` 這樣的公式不符合任何形狀，會予以拒絕。

### 重寫規則條件 — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

路徑：`validate_rewrite_rule_application` →
針對每個 `rule.conditions[i]` 呼叫 `discharge_rewrite_condition`。

條件式重寫（例如 `safe_div(a, b) → a / b` 要求 `b ≠ 0`）唯有在每個實例化的條件皆成立時才健全。該閘門僅接受確切的四種形狀：

1. 字面值 `true`。
2. 自反等式 `x == x`。
3. 條件符合已註冊的公理。
4. 條件符合目前作用域中的某個假設。

其餘任何情況皆回傳 `ValidationError::RewriteError { "unverified condition" }`
並指出該條件。絕不靜默放行——若沒有上述結構比對之一，該重寫就會被拒絕，並附帶指向
`register_axiom` / `add_hypothesis` 的補救提示。

### `recheck_with_smt` — 轉譯假設 {#recheckwithsmt-translating-hypotheses}

路徑：`recheck_with_smt`。

作用域中的每個假設都會透過共用的轉譯器轉換為 SMT 運算式並斷言於求解器上，保留該假設所攜帶的實際命題，而非斷言一個不透明的佔位布林值。無法乾淨轉譯的假設會以保守方式跳過（在不使用該假設的情況下運作，而非斷言空泛為真）。

### `recheck_with_smt` — 自由變數的分類追蹤 {#recheckwithsmt-sort-tracking-for-free-variables}

路徑：`interpolation::quantifier_eliminate`。

透過 `collect_typed_variables_from_bool` 走訪公式的
AST，收集每個變數的實際分類（sort，如 `Int`、`Bool`、`Real`
等）。繫結變數的建構使用 `Dynamic::fresh_const(name, &sort)`，使存在量詞繫結與主體中自由出現的完全相同之
SMT 常數（同時符合名稱與分類），防止跨不符分類的空泛量化。

## 假設上下文 {#hypothesis-context}

`HypothesisContext::iter_propositions` 會走訪每個作用域中的每個假設，為健全性檢查程式碼提供一種
O(n) 的方式來辨識目標命題目前是否已被假設，而不論它繫結在哪個名稱之下。它用於
`discharge_rewrite_condition`，也用於需要辨識實例化條件是否已存在於上下文中的特定閘門。

## Bool 型別的假設 {#bool-typed-hypotheses}

證明搜尋引擎帶有一個由外部填入的 `bool_typed_hypotheses: HashSet<Text>`
註冊表。呼叫端透過 `register_bool_hypothesis(name)`
將某個假設註冊為 Bool。當 `cases_on h` 流程遇到名稱位於此集合中的
Path 形狀假設時，它會拆分為兩個子目標：一個攜帶 `hyp == true`、另一個攜帶
`hyp == false` 作為推導假設（而非裸布林字面值——這些等式將所選分支連回正在分析的變數）。

引擎預設所附帶的註冊表為空：不存在任何寫死「這個名稱看起來像 Bool」的啟發式規則。是否為 Bool 來自呼叫端的型別上下文。

## 變體型別中繼資料 {#variant-type-metadata}

單一註冊表 `variant_map: HashMap<TypeName, Vec<CtorName>>`
透過 `register_variant_type(type_name, ctors)`
填入，並驅動多個閘門：

- **建構子分案分析**（`try_cases_on`）：頭部（head）屬於某個已註冊變體的
  `Call`，會為該變體的每個已註冊建構子產生一個子目標。
- **變數型別推斷**（`infer_variable_type`）：在目標與假設中尋找
  `var == Ctor(...)` 形狀，於 `variant_map` 中查詢
  `Ctor` 並回傳父型別。不使用名稱啟發式，也不預設為 `"Nat"`。
- **歸納法建構子查詢**（`get_type_constructors`）：從註冊表讀取建構子名稱；遞迴引數中繼資料則來自透過
  `register_variant_recursion` 填入的平行註冊表 `variant_recursive_args`。

證明引擎不內建任何寫死的標準程式庫型別名稱知識。每項感知變體型別的決策皆流經這些註冊表。

## 解讀健全性診斷訊息 {#reading-a-soundness-diagnostic}

當閘門觸發時，診斷訊息會攜帶足夠的資訊來定位出錯的證明步驟與補救方式。典型格式如下：

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

每條診斷訊息皆指明失敗內容、原因以及修正所需的 API 呼叫。驗證器絕不會僅發出泛用的「proof
failed」——若使用者的策略有誤，他們會確切知道是哪個閘門被觸發。

## 新增規則 {#adding-a-new-rule}

在實作 `validate_<new_rule>` 時：

1. 找出該規則所依賴的**結構前提**（例如「公式必須是包含左右兩半的等式」、「前提必須帶有量詞」）。
2. 將該前提實作為獨立的 `is_<shape>` 述詞，以便在測試中單獨驗證。
3. 驗證器函式先呼叫 `is_<shape>(args)`；若不符則回傳 `ValidationError::ValidationFailed`，並附上指明實際形狀與預期形狀的診斷訊息。
4. **絕不要**在無操作（no-op）的檢查階段之後直接回傳 `Ok(expected.clone())`。`apply_inference_rule`
   的 catch-all 分支正是因為走了這條捷徑，才成為多起健全性漏洞的來源（見
   `inference_rule_soundness.rs` 與 `commutativity_soundness.rs`
   迴歸測試套件）。

## 迴歸測試語料庫 {#regression-test-corpus}

每個閘門皆由負面迴歸測試鎖定：這些測試會建構格式錯誤或不符的證明項，並斷言驗證器將其拒絕。該語料庫位於 `crates/verum_verification/tests/` 之下：

- `inference_rule_soundness.rs` — 未知規則 + 引數個數 + 量詞形狀閘門。
- `hypothesis_content_check.rs` — 假設內容閘門。
- `rewrite_condition_soundness.rs` — 條件式重寫閘門。
- `recheck_smt_hypothesis_translation.rs` — SMT 重檢上下文。
- `expr_eq_alpha_equivalence.rs` — `expr_eq_with_binding` 中的 α-等價性。
- `commutativity_soundness.rs` — 可交換運算子白名單。
- `exact_tactic_soundness.rs` — `exact` 結構驗證。
- `vcgen_errdefer_normal_path.rs` — `errdefer` 在正常路徑上不執行任何動作。
- `iff_oeq_soundness.rs` — `IffOEq` 中 `iff_proof` 與宣稱對之間的連結。
- `apply_def_soundness.rs` — `ApplyDef` 中 `def_proof` 必須推導出等式的閘門。

在整個語料庫中，原始碼中所記錄的每一條「暫時先信任使用者」路徑，皆至少有一個會實際觸發該健全性閘門的負面測試。
