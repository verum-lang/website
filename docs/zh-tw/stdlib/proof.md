---
sidebar_position: 2
title: "proof — 證明基礎設施"
description: "帶證明程式碼封包、精化反射、前態契約快照、標準策略程式庫與核心橋接宣告。"
status: partial
status_detail: "在直譯器下，core.proof.pcc 為 stable，且 core.proof.{reflection, contracts_old, kernel_bridge} 具備 partial 直譯器涵蓋（精化可反射性、前態 ContractsSnapshot 與框架義務分析，以及 K-Refine 載體別名）；core.proof.tactics 仍為 unaudited。執行期證明容器僅保留產物，本身並不構成邏輯上的採信。"
locale: "zh-tw"
canonicalId: "stdlib/proof"
canonicalSha256: "c30f54548ef13f94"
slug: "/zh-tw/docs/stdlib/proof"
---

# `core.proof` — 證明基礎設施 {#core-proof-proof-infrastructure}

`core.proof` 位於 **Ring 4（`core/rings.toml` 中的 `language-services`）**，提供 Verum 的標準程式庫證明基礎設施：帶證明程式碼（Proof-Carrying Code）封包、精化反射、前態契約框架分析、標準策略（tactic）程式庫以及核心橋接（kernel-bridge）宣告。

`core.proof` 宣告其五個子模組而不在根部重新匯出它們，因此使用者僅需掛載所需的特定子介面（例如 `mount core.proof.pcc.*;` 或 `mount core.proof.tactics.*;`）。

:::warning{title="容器與橋接並不構成邏輯採信"}
`core.proof` 中的執行期容器僅保留證明產物與中繼資料；建構 `ProofBundle`、附加 `@verify(certified)` 或引用 `kernel_bridge` 宣告**並不**構成邏輯上的採信。可攜式證明檢查器與作用域限定原始碼推導器（elaborator）獨立於這些執行期載體之外；請參閱[驗證設定檔](../verification/knowledge-systems.md)。

程式庫中的 `core.verify.kernel_v0` 模型同樣與原生檢查器不同，絕不可將其解讀為正式環境核心的已驗證實作或健全性證明。
:::

## 選擇證明子模組 {#choosing-a-proof-submodule}

| 需求 | 使用項目 | 模組 |
| --- | --- | --- |
| 在 VBC 模組中封裝與查詢內容定址的 SMT 證明憑證 | `ProofBundle`、`ProofCertificate`、`GoalHash`、`empty_bundle`、`bundle_add` | `core.proof.pcc` |
| 將純 Verum 函式反射為 SMT-LIB 宣告與定義公理 | `ReflectedFunction`、`is_reflectable`、`to_smtlib_decl`、`to_smtlib_axiom` | `core.proof.reflection` |
| 追蹤前態 `old(...)` 契約快照並計算框架義務 | `ContractsSnapshot`、`OldExpr`、`Postcondition`、`compute_frame_obligations` | `core.proof.contracts_old` |
| 組合標準證明策略（算術、邏輯、結構、重寫、後設策略） | `basic`、`arithmetic`、`logical`、`structural`、`rewrite`、`combinators`、`forward`、`meta` | `core.proof.tactics` |
| 參照 K-Refine 前置條件別名與 `@framework` 核心橋接型別 | `StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`、橋接宣告 | `core.proof.kernel_bridge` |
| 設定漸進式驗證層級／憑證，或模態／線性／分離邏輯 | [`core.verify`](./verify) 或 [`core.logic`](./logic) | 同級驗證與邏輯模組 |

## 快速開始 {#quick-start}

使用 `core.proof.pcc` 組合內容定址的 `ProofBundle`（於直譯器下已驗證為 **stable**）：

```verum
mount core.proof.pcc.{
    bundle_add, bundle_lookup, bundle_size, empty_bundle,
    goal_hash, proof_certificate,
};

fn main() {
    let mut bundle = empty_bundle("0.1.0", "src/math.vr");
    let key = goal_hash("sha256:sum_nonneg");
    let cert = proof_certificate(
        "(assert (>= (+ x y) 0))",
        "verum-native",
        "cHJvb2Y=",
        3,
        "2026-01-01T00:00:00Z",
    );
    bundle = bundle_add(bundle, key, cert);
    assert_eq(bundle_size(&bundle), 1);
    assert(bundle_lookup(&bundle, "sha256:sum_nonneg").is_some());
}
```

## 模組對照表 {#module-map}

| 子模組 | 角色 | 關鍵項目 |
|---|---|---|
| `core.proof.pcc` | 內容定址的 Necula 風格證明封包 | `GoalHash`、`ProofCertificate`、`BundleMetadata`、`ProofBundle`、`empty_bundle`、`bundle_add`、`bundle_lookup`、`bundle_size`、`bundle_remove`、`bundle_clear` |
| `core.proof.reflection` | 純函式反射至 SMT-LIB 宣告與公理 | `ReflectedFunction`、`ReflectabilityVerdict`、`reflected_fn`、`try_reflected_fn`、`is_smtlib_simple_symbol`、`is_smtlib_sort_safe`、`is_reflectable`、`to_smtlib_decl`、`to_smtlib_axiom` |
| `core.proof.contracts_old` | 前態 `old(...)` 契約快照與框架分析 | `ContractsSnapshot`、`OldExpr`、`Postcondition`、`ContractsFrame`、`FrameAnalysis`、`compute_frame_obligations`、`analysis_is_clean` |
| `core.proof.tactics` | 標準策略程式庫（透過 `mount core.proof.tactics.*;` 重新匯出 8 個子模組） | `basic`、`arithmetic`、`logical`、`structural`、`rewrite`、`combinators`、`forward`、`meta` |
| `core.proof.kernel_bridge` | K-Refine 前置條件別名與對核心內建原語的 `@framework` 橋接 | `StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`、9 個嚴格參數化橋接、20 個零引數橋接 |

---

## 帶證明程式碼 — `pcc.vr` {#proof-carrying-code-pcc-vr}

`core.proof.pcc` 表示 Necula 風格的證明封包：VBC 模組可攜帶編譯期間所消解之 SMT 目標的憑證，使下游消費者無須調用整個編譯器即可離線重新驗證證明。

### `GoalHash` {#goalhash}

```verum
public type GoalHash is { public digest: Text };   // SMT-LIB 目標的確定性雜湊

public fn goal_hash(digest: Text) -> GoalHash;
```

### `ProofCertificate` {#proofcertificate}

```verum
public type ProofCertificate is {
    public goal_text: Text,              // 轉譯後的 SMT-LIB 目標
    public solver: Text,                        // 例如 "verum-native"、"smt"、"portfolio"、"manual"
    public proof_object: Text,           // 求解器原生證明項（base64）
    public duration_ms: Int{>= 0},
    public timestamp: Text,              // ISO-8601
};

public fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int{>= 0},
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` 與 `ProofBundle` {#bundlemetadata-and-proofbundle}

```verum
public type BundleMetadata is {
    public compiler_version: Text,
    public source_path: Text,
    public certificate_count: Int{>= 0},
    public total_duration_ms: Int{>= 0},
};

public type ProofBundle is {
    public certificates: Map<Text, ProofCertificate>,
    public metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

憑證儲存於以目標雜湊摘要為鍵的 `Map<Text, ProofCertificate>` 中，提供 **O(1) 均攤**查找（`bundle_lookup`）與 **O(1)** 大小查詢（`bundle_size`）。累計統計資訊位於 `b.metadata` 上：

- `empty_bundle` 將 `certificate_count` 與 `total_duration_ms` 初始化為 `0`。
- `bundle_add` 在目標雜湊碰撞時具備冪等性：取代既有摘要會依持續時間差值更新 `total_duration_ms`，而不會重複計算 `certificate_count`。
- `bundle_remove` 在摘要存在時移除過時項目並遞減兩個計數器（否則原封不動回傳封包）。
- `bundle_clear` 捨棄所有憑證並重設兩個計數器，同時保留 `compiler_version` 與 `source_path`。

`GoalHash` 與 `ProofCertificate` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`；`GoalHash` 亦實作了 `Hash` 與 `Clone`。若要合併兩個封包，請對第二個封包的 `certificates` 映射項目摺疊執行 `bundle_add`。

### 範例 {#example}

```verum
mount core.proof.pcc.{
    empty_bundle, goal_hash, proof_certificate,
    bundle_add, bundle_lookup, bundle_size,
};

fn build_bundle(proof_blob: Text) {
    let mut bundle = empty_bundle("verum", "src/main.vr");

    let cert = proof_certificate(
        "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
        "verum-native",
        proof_blob,
        3,
        "2025-01-15T20:30:00Z",
    );
    bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);
    assert_eq(bundle_size(&bundle), 1);

    match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
        Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
        Maybe.None    => print("no certificate found"),
    }
}
```

### 嵌入至 VBC {#embedding-into-vbc}

當 `@verify(certified)` 生效時，`verum_vbc` 會將 `ProofBundle` 序列化至 VBC 封存檔的 `proof_certificates` 區段。消費者可依據其部署策略信任該憑證、將 `cert.goal_text` 與 `cert.proof_object` 送入檢查器進行離線重新驗證，或拒絕缺少或無效封包的封存檔。

---

## 精化反射 — `reflection.vr` {#refinement-reflection-reflection-vr}

`core.proof.reflection` 公開了資料模型與 SMT-LIB 轉譯器，讓純粹、全定義且封閉的使用者述詞能作為定義公理出現在 SMT 求解器中，而非僅維持為未解釋符號。

### `ReflectedFunction` 與 SMT-LIB 注入防護 {#reflectedfunction-and-smt-lib-injection-guards}

```verum
public type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

public fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

public fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

public fn is_smtlib_simple_symbol(s: &Text) -> Bool;
public fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

由於反射公理會進入所有下游求解器查詢，建構時會強制執行嚴格的 SMT-LIB v2.6 驗證以防止子句注入（clause injection）：

- `parameters.len()` 必須等於 `parameter_sorts.len()`。
- `name` 與每個參數名稱皆須滿足 `is_smtlib_simple_symbol`（非空 ASCII 字母或 SMT-LIB v2.6 簡單符號標點，後方可接相同字元與數字；加引號的 `|...|` 符號會被刻意拒絕）。
- `return_sort` 與每個參數類別（sort）皆須滿足 `is_smtlib_sort_safe`（非空、最多 256 位元組、括號成對平衡，且不含 `;`、`|`、`"`、`\`、DEL 或除空白與 tab 外的 C0 控制位元組）。
- 違反時 `reflected_fn` 會觸發 panic；針對不受信任或反序列化的輸入，`try_reflected_fn` 則會回傳 `Maybe.None`。

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
public type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { public reason: Text };

public fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

當且僅當以下三個條件皆成立時，函式才會通過健全性閘門：純粹（不具 `Mutates` / `IO` / `Async` / `Fallible` 計算屬性）、可證明全定義（total），以及封閉（僅引用其參數與已反射的符號）。`ReflectabilityVerdict` 實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`。

### SMT-LIB 轉譯 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` 發出 `(declare-fun NAME (S1 ... Sn) S)`。
- `to_smtlib_axiom` 發出 `(assert (forall ((x1 S1) ... (xn Sn)) (= (NAME x1 ... xn) BODY)))`，或針對零參數函式發出 `(assert (= (NAME) BODY))`——維持在一階片段內而無需 `define-fun-rec`。

### 範例 {#example-1}

```verum
mount core.proof.reflection.{
    ReflectabilityVerdict, is_reflectable, try_reflected_fn,
    to_smtlib_axiom,
};

fn reflect_double() {
    let verdict = is_reflectable("double", true, true, true);
    assert(verdict is ReflectabilityVerdict.Reflectable);

    if let Maybe.Some(r) = try_reflected_fn(
        "double",
        ["n"],
        "(* 2 n)",
        "Int",
        ["Int"],
    ) {
        let smt_axiom = to_smtlib_axiom(r);
        print(smt_axiom);
    }
}
```

---

## 前態契約快照 — `contracts_old.vr` {#pre-state-contract-snapshots-contractsold-vr}

`core.proof.contracts_old` 為透過 `old(expr)` 比較執行後狀態與執行前狀態的後置條件（如同 Eiffel、JML、Dafny 與 SPARK）提供標準程式庫資料結構與框架分析檢查器。

:::note{title="為何此模組命名為 contracts_old"}
`_old` 後綴指的是函式後置條件中的 **`old(expr)` 前態快照運算子**——它**並非**棄用標記。此模組是目前正式使用中且承載核心功能的模組，專為 `ensures` 子句會引用呼叫前數值的可變函式而設。
:::

### 型別與操作 {#types-and-operations}

快照底層採用 `Map<Text, Text>`，後置條件與框架則採用 `Set<Text>`，因此查找與成員檢查可在 **O(1) 均攤**時間內完成，而框架分析的時間複雜度為 **O(|old_refs| + |modifies|)**。

| 型別 | 建構子與函式 | 語意 |
|---|---|---|
| `ContractsSnapshot` | `snapshot_empty()`、`snapshot_record(s, loc, value)`、`snapshot_lookup(&s, loc) -> Maybe<Text>`、`snapshot_size(&s) -> Int` | 以位置名稱為鍵的前態映射；後寫入者覆蓋；`Maybe.None`（未追蹤）與 `Maybe.Some("")`（已追蹤空字串）互不相同 |
| `OldExpr` | `OldExpr { location: Text }`、`old_expr(location: Text) -> OldExpr` | 對 `old(...)` 所擷取之位置的抽象參考 |
| `Postcondition` | `Postcondition { old_refs: Set<Text>, mentions_post: Set<Text> }`、`postcondition_empty()`、`postcondition_with_old(p, loc)`、`postcondition_with_post(p, loc)` | 追蹤透過 `old(...)` 讀取的位置以及在後態受約束的位置 |
| `ContractsFrame` | `ContractsFrame { modifies: Set<Text> }`、`frame_empty()`、`frame_with(f, loc)`、`frame_contains(&f, loc) -> Bool` | 宣告允許函式修改的位置集合 |
| `FrameAnalysis` | `compute_frame_obligations(p: &Postcondition, f: &ContractsFrame) -> FrameAnalysis`、`analysis_is_clean(a: &FrameAnalysis) -> Bool` | 回報 `locations_to_snapshot`、`unconstrained_modifications`（在框架內修改但從未透過 `old(...)` 引用），以及 `redundant_old_refs`（在框架外透過 `old(...)` 引用，因而恆等於後態） |

### 範例：檢查可變契約的框架義務 {#example-checking-frame-obligations-for-a-mutating-contract}

```verum
mount core.proof.contracts_old.{
    snapshot_empty, snapshot_record, snapshot_lookup,
    postcondition_empty, postcondition_with_old, postcondition_with_post,
    frame_empty, frame_with,
    compute_frame_obligations, analysis_is_clean,
};

fn check_increment_contract() {
    // 建模：fn increment(&mut self) ensures self.count == old(self.count) + 1
    let mut snap = snapshot_empty();
    snap = snapshot_record(snap, "self.count", "41");
    assert_eq(snapshot_lookup(&snap, "self.count"), Maybe.Some("41"));
    assert_eq(snapshot_lookup(&snap, "self.other"), Maybe.None);

    let post = postcondition_with_post(
        postcondition_with_old(postcondition_empty(), "self.count"),
        "self.count",
    );
    let frame = frame_with(frame_empty(), "self.count");

    let clean = compute_frame_obligations(&post, &frame);
    assert(analysis_is_clean(&clean));

    // 加入未受約束的已修改位置會浮現警告
    let wide_frame = frame_with(frame, "self.dirty");
    let report = compute_frame_obligations(&post, &wide_frame);
    assert(!analysis_is_clean(&report));
}
```

---

## 標準策略程式庫 — `tactics/` {#standard-tactic-library-tactics}

`core.proof.tactics` 將 Verum 的內建證明策略組織為八個依主題劃分的子模組，並公開重新匯出全部子模組，使單一行 `mount core.proof.tactics.*;` 即可將整套程式庫帶入作用域。專案本地的策略定義會遮蔽匯入的 cog，而匯入的 cog 則會遮蔽標準程式庫。

### 1. 基礎策略（`core.proof.tactics.basic`） {#1-basic-core-proof-tactics-basic}

在消解階梯中優先嘗試的零 SMT 結構化閉合器：

| 策略 | 行為 |
|---|---|
| `refl()` | 閉合語法反身性（`x == x`、`x <= x`、`x >= x`、`Path<A>(a, a)`）；不進行化簡 |
| `assumption()` | 使用最近宣告的相符區域假設來閉合目標 |
| `trivial()` | 執行 `first { refl; assumption; simp }` |
| `exact(term: Expr)` | 使用明確提供的證明項閉合目標，並由核心進行結構化檢查 |
| `by_axiom(name: Text)` | 依名稱查找並套用已註冊的公理，並為稽核保留其框架歸屬 |

### 2. 算術策略（`core.proof.tactics.arithmetic`） {#2-arithmetic-core-proof-tactics-arithmetic}

在 `first { ... }` 區塊中依成本由低至高排列算術嘗試（從 `norm_num` / `omega` 到 `nlinarith`）：

| 策略 | 片段 |
|---|---|
| `norm_num()` | 常數字面值正規化（`2 + 3 == 5`、`3 < 5`） |
| `omega()` | `Int` 上具常數縮放的無量詞線性整數算術（LIA） |
| `linarith()` | `Float` / `Real` 上的線性實數／有理數算術（LRA） |
| `nlinarith()` | 整數與實數上的非線性多項式算術 |
| `ring()` | 交換環多項式正規化（對於純環恆等式比非線性 SMT 更快） |
| `field()` | 允許除法的體（field）正規化；會發出 `denominator != 0` 附帶條件 |

### 3. 邏輯策略（`core.proof.tactics.logical`） {#3-logical-core-proof-tactics-logical}

| 策略 | 行為 |
|---|---|
| `intro()` / `intro_as(name: Text)` | 引入蘊涵前件（`P -> Q`）或全稱繫結子（`forall x: T. P(x)`） |
| `split()` | 將合取目標 `P && Q` 拆分為子目標 `P` 與 `Q` |
| `left()` / `right()` | 選定析取目標 `P \|\| Q` 的左分支或右分支 |
| `witness(term: Expr)` | 為存在目標 `exists x: T. P(x)` 提供見證 `t` |
| `auto()` | 預設主力策略：`trivial` → `simp` → `intro` → 結構連接詞 → `smt` 後備 |
| `smt()` | 依能力路由的 SMT 求解器分派 |
| `blast()` | 跨多個策略的平行投資組合搜尋（最先成功者勝出） |
| `by_contradiction()` | 古典反證法（否定目標並推導出 `False`） |

### 4. 結構化策略（`core.proof.tactics.structural`） {#4-structural-core-proof-tactics-structural}

消耗為 Verum 歸納和型別（`type T is A | B(...)`）所推導的歸納與分案分析原理：

| 策略 | 行為 |
|---|---|
| `induction(var: Hypothesis)` | 對 `var` 進行結構歸納，為每個建構子開啟一個子目標，並為遞迴位置提供歸納假設 |
| `induction_on(measure: Expr)` | 在遞減度量 `m: T -> Nat` 上進行良基歸納（well-founded induction） |
| `destruct(var: Hypothesis)` | 對 `var` 的變體進行非歸納分案拆分，並賦予新鮮的酬載名稱 |
| `destruct_as(var: Hypothesis, names: List<Text>)` | 明確命名每個建構子酬載的分案拆分 |
| `case(prop: Expr)` | 對命題進行古典二分法拆分（`P` 與 `¬P`） |
| `cases(var: Hypothesis)` | `destruct` 並接續以 `trivial` / `auto` 閉合每個分支的簡寫 |

### 5. 改寫策略（`core.proof.tactics.rewrite`） {#5-rewrite-core-proof-tactics-rewrite}

| 策略 | 行為 |
|---|---|
| `simp()` | 使用作用中的化簡集合正規化直至不動點 |
| `simp_with(lemmas: List<Expr>)` | 僅限於明確引理清單內執行化簡器 |
| `rewrite(eq: Expr)` | 給定 `eq: a == b`，將出現的 `a` 改寫為 `b` |
| `rewrite_reverse(eq: Expr)` | 給定 `eq: a == b`，將出現的 `b` 改寫為 `a` |
| `unfold(name: Text)` / `fold(name: Text)` | 展開或重新摺疊標記了 `@logic` 的定義 |
| `change(new_goal: Expr)` | 以定義上相等的表達式替換目標 |
| `symm()` | 將 `a == b` 翻轉為 `b == a` |
| `trans(mid: Expr)` | 將 `a == c` 拆分為 `a == mid` 與 `mid == c` |
| `congr()` | 對相符的頭部符號執行同餘（`f(x, y) == f(a, b)` → `x == a`、`y == b`） |

### 6. 組合子（`core.proof.tactics.combinators`） {#6-combinators-core-proof-tactics-combinators}

| 策略 | 表面語法 / 程式化語意 |
|---|---|
| `skip()` / `fail()` | 么半群單位元素：`skip` 成功且不改變狀態；`fail` 永遠失敗 |
| `seq(first: Tactic, then: Tactic)` | 循序複合（`first; then`），對 `first` 產生的每個子目標執行 `then` |
| `orelse(primary: Tactic, fallback: Tactic)` | 嘗試 `primary`；若失敗則執行 `fallback`（`primary \| fallback`） |
| `try_tactic(body: Tactic)` | 盡力嘗試 `try { body }`（等價於 `body \| skip`） |
| `repeat_n(count: Int, body: Tactic)` | 最多重複 `count` 步的有界重複（於失敗或目標未變時停止） |
| `repeat_until_done(body: Tactic)` | 當目標不再改變時自動停止的無界重複 |
| `first_of(alternatives: List<Tactic>)` | 依序嘗試候選策略並保留第一個成功結果 |
| `all_goals(body: Tactic)` | 將 `body` 獨立套用至每個開放子目標；若有任一子目標失敗則整體失敗 |
| `focus(index: Int, body: Tactic)` | 將執行限制於第 `index` 個子目標 |
| `case_focus(label: Text, body: Tactic)` | 聚焦於由 `intro_as` 或 `case` 引入的具名子目標 |
| `per_goal_split(branches: List<Tactic>)` | 將 `branches` 一對一分配至開放子目標（數量不符時失敗） |
| `solve(body: Tactic)` | 全消解守衛：執行 `body`，若仍有任何目標保持開放則失敗 |

策略化簡器所強制執行的組合子代數定律：

- `skip ; t ≡ t` 與 `t ; skip ≡ t`（循序複合的左／右單位律）
- `(t ; u) ; v ≡ t ; (u ; v)`（結合律）
- `fail | t ≡ t` 與 `t | fail ≡ t`（選擇複合的左／右單位律）
- `repeat_n(0, t) ≡ skip` 與 `repeat_n(1, t) ≡ t`
- 只要仍有目標保持開放，`solve { skip } ≡ fail`

### 7. 前向推理（`core.proof.tactics.forward`） {#7-forward-reasoning-core-proof-tactics-forward}

| 策略 | 行為 |
|---|---|
| `have(name: Text, ty: Type, proof: Tactic)` | 透過 `proof` 證明中間事實 `ty` 並將其繫結為區域假設上下文中的 `name` |
| `apply_with(lemma_name: Text, args: List<Expr>)` | 依宣告順序帶入明確的型別／項實例化引數以套用引理 |

### 8. 策略元原語（`core.proof.tactics.meta`） {#8-tactic-meta-primitives-core-proof-tactics-meta}

| 策略 | 行為 |
|---|---|
| `quote(body: Tactic)` | 將策略表達式延後為可操作的控制代碼 |
| `unquote(handle: Tactic)` | 執行已引用的策略控制代碼（滿足結構往返定律 `unquote(quote(t)) ≡ t`） |
| `goal_intro()` | 擷取目前目標表達式的不可變值快照以供基於形狀的分派使用 |
| `hypotheses_intro()` | 擷取目前區域假設清單的值快照 |

### 範例：結合前向鏈結與消解守衛 {#example-combining-forward-chaining-and-discharge-guards}

```verum
mount core.proof.tactics.*;

tactic close_linear() {
    first { norm_num; omega; auto }
}

theorem sum_positive(a: Int, b: Int)
    requires a > 0 && b > 0
    ensures a + b > 1
{
    proof {
        have h1: a >= 1 by omega;
        have h2: b >= 1 by omega;
        close_linear();
    }
}
```

---

## 核心橋接 — `kernel_bridge.vr` {#kernel-bridge-kernelbridge-vr}

`core.proof.kernel_bridge` 公開了與 `crates/verum_kernel/` 中演算法核心分派器配對的 `@framework` 公理宣告（可透過 `verum audit --kernel-intrinsics` 與 `verum audit --kernel-discharged-axioms` 檢視）。

:::warning{title="信任邊界"}
`core.proof.kernel_bridge` 中的每個宣告皆為 `@framework` 公理，而非獨立的 Verum 證明主體。引用橋接公理會在稽核圖中記錄對相應 Rust 核心模組的相依性；它並不會建構具體語意模型，也不會消解獨立的定理前提。
:::

### K-Refine 前置條件別名 {#k-refine-precondition-aliases}

四個精化型別別名將核心分派器的前置條件直接提升至引數型別中，使無效呼叫在進入分派器前便會在核心的 `K-Refine` 規則下於型別建構時期失敗：

| 別名 | 定義 | 角色 |
|---|---|---|
| `StrictPos` | `Int{> 0}` | 非空圖表大小、纖維（fibre）數量與見證層級數量 |
| `NonNegInt` | `Int{>= 0}` | 非負序數層級、截斷索引與宇宙索引 |
| `CatLevelGte1` | `Int{>= 1}` | $(\infty, 1)$-範疇或更高層級（例如拉直、滿射-單射分解） |
| `True` | `Bool{== true}` | 強制性的布林前置條件見證（Giraud 公理、Pronk BF1–BF5、SAFT 條件） |

### 嚴格參數化橋接 {#strict-parameterised-bridges}

| 公理 | 參數 | 底層核心常式 |
|---|---|---|
| `kernel_grothendieck_construction_strict` | `num_fibres: StrictPos` | `verum_kernel.grothendieck.build_grothendieck` |
| `kernel_compute_colimit_strict` | `num_objects: StrictPos` | `verum_kernel.limits_colimits.compute_colimit_in_psh` |
| `kernel_infinity_topos_strict` | `presentable, universal_colim, disjoint_coprod, effective_grpd: True` | `verum_kernel.infinity_topos.build_infinity_topos` |
| `kernel_whitehead_promote_strict` | `num_levels: StrictPos, all_levels_iso: True, levels_complete: True` | `verum_kernel.whitehead.whitehead_promote` |
| `kernel_identity_is_equivalence_strict` | `level: NonNegInt` | `identity_is_equivalence` 核心規則 |
| `kernel_truncate_to_level_strict` | `level: NonNegInt` | `verum_kernel.truncation.truncate_to_level` |
| `kernel_reflective_subcategory_aft_strict` | `inclusion_ff, src_presentable, tgt_presentable, preserves_limits_acc: True` | `verum_kernel.reflective_subcategory.build_reflective_subcategory` |
| `kernel_pronk_bicat_fractions_strict` | `bf1_identities, bf2_composition, bf3_right_cancellative, bf4_ore_like, bf5_saturated: True` | `verum_kernel.pronk_fractions.build_bicat_of_fractions` |
| `kernel_saft_adjunction_strict` | `src_presentable, tgt_presentable, preserves_colim: True` | `verum_kernel.adjoint_functor.build_adjunction` |

### 零引數核心橋接 {#zero-argument-kernel-bridges}

| 家族 | 公理 |
|---|---|
| Yoneda 與 Kan 擴張 | `kernel_yoneda_embedding`、`kernel_kan_extension` |
| 纖維化與拉直 | `kernel_straightening_equivalence`、`kernel_grothendieck_construction` |
| 伴隨與反射子範疇 | `kernel_saft_adjunction`、`kernel_reflective_subcategory_aft` |
| 等價、極限與截斷 | `kernel_whitehead_promote`、`kernel_compute_colimit`、`kernel_specialised_limits`、`kernel_truncate_to_level` |
| 分解、分式與拓樸斯 | `kernel_epi_mono_factorisation`、`kernel_n_truncation_factorisation`、`kernel_pronk_bicat_fractions`、`kernel_infinity_topos` |
| 基礎、策略與稽核閘門 | `kernel_zfc_self_recognition`、`kernel_godel_coding`、`kernel_tactics_industrial`、`kernel_cross_format_gate`、`kernel_mechanisation_roadmap`、`kernel_msfs_self_contained` |

---

## 一致性狀態 {#conformance-status}

| 子模組 | 狀態 | 一致性測試套件與備註 |
|---|---|---|
| `core.proof.pcc` | **stable** | [core-tests/proof/pcc](https://github.com/verum-lang/verum/tree/main/core-tests/proof/pcc) — `GoalHash`、`ProofCertificate`、`ProofBundle` 新增／查找／移除／清除／冪等性 |
| `core.proof.reflection` | **partial** | [core-tests/proof/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/proof/reflection) — `ReflectabilityVerdict` 與 `is_reflectable` |
| `core.proof.contracts_old` | **partial** | [core-tests/proof/contracts_old](https://github.com/verum-lang/verum/tree/main/core-tests/proof/contracts_old) — 前態 `ContractsSnapshot`（`None` 與 `Some("")`）、`old_expr`、`Postcondition`、`ContractsFrame` 以及 `compute_frame_obligations`／`analysis_is_clean` |
| `core.proof.tactics` | **undocumented** | 八個標準策略子模組 |
| `core.proof.kernel_bridge` | **partial** | [core-tests/proof/kernel_bridge](https://github.com/verum-lang/verum/tree/main/core-tests/proof/kernel_bridge) — K-Refine 載體別名（`StrictPos`、`NonNegInt`、`CatLevelGte1`、`True`）；`@framework` 核心橋接公理則另計 |

## 另請參閱 {#see-also}

- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** — `@logic` 反射使用者指南。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 產生證明憑證的定理與引理語法。
- **[驗證 → 策略 DSL](/zh-tw/docs/verification/tactic-dsl)** — 撰寫自訂策略與組合子。
- **[驗證 → 契約](/zh-tw/docs/verification/contracts)** — `requires`、`ensures` 與 `old(...)` 後置條件。
- **[驗證 → 受信任核心](/zh-tw/docs/verification/trusted-kernel)** — 原生證明檢查器架構。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** — 求解器如何使用反射公理與憑證。
- **[架構 → VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** — VBC 封存檔的 `proof_certificates` 區段。
- **[標準程式庫 → verify](/zh-tw/docs/stdlib/verify)** — 驗證層級、嘗試策略、憑證與健全性清冊。
- **[標準程式庫 → meta](/zh-tw/docs/stdlib/meta)** — `core.meta.tactic` 與編譯期元程式設計。
