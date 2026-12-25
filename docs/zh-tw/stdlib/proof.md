---
sidebar_position: 2
title: "proof — 證明基礎設施"
description: "帶證明程式碼封包與精化反射——所有公開型別完整說明。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/proof"
canonicalSha256: "91c1f21170ee632d"
slug: "/zh-tw/docs/stdlib/proof"
---

# `core.proof` — 證明基礎設施 {#core-proof-proof-infrastructure}

提供證明封包儲存、精化反射、策略組合子以及證明核心橋接的執行期支援。這些容器負責保留產物；建構一個封包或附加 `@verify(certified)` 本身並不構成邏輯上的採信。可攜式檢查器與作用域限定原始碼推導器（elaborator）獨立於這些執行期載體之外；請參閱[驗證設定檔](../verification/knowledge-systems.md)。

程式庫中較舊的 `core.verify.kernel_v0` 模型也與原生檢查器不同。其尚未完成的替換/規約常式不應被解讀為正式環境核心的已驗證實作或健全性證明。

| 檔案 | 內容摘要 |
|---|---|
| `pcc.vr` | `GoalHash`、`ProofCertificate`、`ProofBundle`、`BundleMetadata`、封包操作 |
| `reflection.vr` | `ReflectedFunction`、`ReflectabilityVerdict`、SMT-LIB 驗證與轉譯 |
| `kernel_bridge.vr` | AST 至核心證明項轉譯原語 |
| `tactics/` | 策略組合子、預設策略與自訂策略登錄 |
| `contracts_old.vr` | 快照 `old(...)` 契約輔助函式 |

---

## 帶證明程式碼 — `pcc.vr` {#proof-carrying-code-pcc-vr}

Necula 風格的證明封包：VBC 模組可攜帶編譯期間所消解之 SMT 目標的憑證，使下游消費者無須調用整個編譯器即可重新驗證證明。

### `GoalHash` {#goalhash}

```verum
type GoalHash is { digest: Text };         // SMT-LIB 目標的 SHA-256

fn goal_hash(digest: Text) -> GoalHash
```

### `ProofCertificate` {#proofcertificate}

```verum
type ProofCertificate is {
    goal_text: Text,                     // 轉譯後的 SMT-LIB 目標
    solver: Text,                        // "backend-a" | "backend-b" | "portfolio" | "manual"
    proof_object: Text,                  // 求解器原生證明項（base64）
    duration_ms: Int { >= 0 },
    timestamp: Text,                     // ISO-8601
};

fn proof_certificate(
    goal_text: Text,
    solver: Text,
    proof_object: Text,
    duration_ms: Int { >= 0 },
    timestamp: Text,
) -> ProofCertificate;
```

### `BundleMetadata` {#bundlemetadata}

```verum
type BundleMetadata is {
    compiler_version: Text,
    source_path: Text,
    certificate_count: Int { >= 0 },
    total_duration_ms: Int { >= 0 },
};
```

### `ProofBundle` {#proofbundle}

```verum
type ProofBundle is {
    certificates: Map<Text, ProofCertificate>,
    metadata: BundleMetadata,
};

public fn empty_bundle(compiler: Text, source: Text) -> ProofBundle;
public fn bundle_add(b: ProofBundle, h: GoalHash, c: ProofCertificate) -> ProofBundle;
public fn bundle_lookup(b: &ProofBundle, digest: Text) -> Maybe<ProofCertificate>;
public fn bundle_size(b: &ProofBundle) -> Int;
public fn bundle_remove(b: ProofBundle, h: GoalHash) -> ProofBundle;
public fn bundle_clear(b: ProofBundle) -> ProofBundle;
```

累積統計資訊可直接透過封包本身的 `b.metadata.certificate_count` 與 `b.metadata.total_duration_ms` 取得——`empty_bundle` 會將其初始化為零，`bundle_add` 在目標雜湊碰撞時具有冪等性更新行為（取代先前的項目並依差值調整 `total_duration_ms`，而不重複計數 `certificate_count`），`bundle_remove` 會在摘要存在時同步遞減兩者，而 `bundle_clear` 會清除所有項目同時保留 `compiler_version` 與 `source_path`。`GoalHash` 與 `ProofCertificate` 均實作了 `PartialEq`、`Eq`、`Display` 與 `Debug`（`GoalHash` 另外實作了 `Hash` 與 `Clone`）。若要合併兩個封包，請對第二個封包的 `certificates` 映射項目執行 `bundle_add` 摺疊。

### 範例 {#example}

```verum
let mut bundle = empty_bundle("verum", "src/main.vr");

let cert = proof_certificate(
    "(assert (not (forall ((x Int)) (=> (> x 0) (> (+ x 1) 0)))))",
    "verum-native",
    BASE64_PROOF_BLOB,
    3,
    "2026-04-15T20:30:00Z",
);
bundle = bundle_add(bundle, goal_hash("g/binary_search/postcond#1"), cert);

match bundle_lookup(&bundle, "g/binary_search/postcond#1") {
    Maybe.Some(c) => print(f"verified by {c.solver} in {c.duration_ms} ms"),
    Maybe.None    => print("no certificate found"),
}
```

### 嵌入至 VBC {#embedding-into-vbc}

當 `@verify(certified)` 生效時，`verum_vbc` 會將 `ProofBundle` 序列化至 VBC 封存檔的 `proof_certificates` 區段。消費者可以選擇：

- **信任**憑證並跳過驗證；
- 透過將 `cert.goal_text` + `cert.proof_object` 回送至具名的 `solver` 來進行離線**重新驗證**；
- 若封包缺失或無效則予以**拒絕**。

---

## 精化反射 — `reflection.vr` {#refinement-reflection-reflection-vr}

讓使用者定義的純函式述詞能作為定義出現在 SMT 求解器中。**健全性閘道（soundness gate）** 強制規定僅有純粹、單一運算式且封閉的函式才可反射——其餘函式則由編譯器保留為未解譯（uninterpreted）函式。

### `ReflectedFunction` {#reflectedfunction}

```verum
type ReflectedFunction is {
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
};

fn reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> ReflectedFunction;

fn try_reflected_fn(
    name: Text,
    parameters: List<Text>,
    body_smtlib: Text,
    return_sort: Text,
    parameter_sorts: List<Text>,
) -> Maybe<ReflectedFunction>;

fn is_smtlib_simple_symbol(s: &Text) -> Bool;
fn is_smtlib_sort_safe(s: &Text) -> Bool;
```

`try_reflected_fn` 會驗證參數與 sort 的長度是否一致，並拒絕不安全的 SMT-LIB 識別碼或 sort（在遇到不受信任的輸入時傳回 `Maybe.None`，而非發生 panic）。

### `ReflectabilityVerdict` {#reflectabilityverdict}

```verum
type ReflectabilityVerdict is
    | Reflectable
    | NotReflectable { reason: Text };

fn is_reflectable(
    name: Text,
    is_pure: Bool,
    is_total: Bool,
    is_closed: Bool,
) -> ReflectabilityVerdict;
```

若且唯若三個條件皆成立時，函式才具備可反射性。常見的失敗原因包含：呼叫 IO、缺少遞減量度（decreases measure）的非結構化遞迴，以及從環境中擷取自由變數。

### SMT-LIB 轉譯 {#smt-lib-rendering}

```verum
public fn to_smtlib_decl(f: ReflectedFunction) -> Text;
public fn to_smtlib_axiom(f: ReflectedFunction) -> Text;
```

- `to_smtlib_decl` 會發出 `(declare-fun NAME (S₁ … Sₙ) S)` ——一個未解譯函式宣告。
- `to_smtlib_axiom` 會發出 `(assert (forall ((x₁ S₁) … (xₙ Sₙ)) (= (NAME x₁ … xₙ) BODY)))` ——或針對零元函式發出 `(assert (= (NAME) BODY))`。這裡採用全稱量詞等式而非遞迴定義，使求解器得以停留在一次邏輯片段中，而無需依賴 `define-fun-rec` 支援。

### 範例 {#example-1}

```verum
fn is_sorted(xs: &List<Int>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

// 編譯器會產生等效的 ReflectedFunction：
let r = reflected_fn(
    "is_sorted",
    ["xs"],
    "(forall ((i Int)) (=> (and (>= i 0) (< i (- (List.len xs) 1))) (<= (List.get xs i) (List.get xs (+ i 1)))))",
    "Bool",
    ["(List Int)"],
);

// 公理形式即是求解器所見的內容：
let ax = to_smtlib_axiom(r);
```

現在 `Sorted<Int> is List<Int> { is_sorted(self) }` 便成為一個可用的精化型別，其中 `is_sorted` 作為具名述詞，SMT 求解器可視需要將其展開。

---

## 交叉參考 {#cross-references}

- **[驗證 → 精化反射](/zh-tw/docs/verification/refinement-reflection)** — 使用者介面。
- **[驗證 → 證明](/zh-tw/docs/verification/proofs)** — 產生這些憑證的定理 / 引理 DSL。
- **[架構 → SMT 整合](/zh-tw/docs/architecture/smt-integration)** — 求解器如何取用這些型別。
- **[架構 → VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** — VBC 封存檔中的 `proof_certificates` 區段。
