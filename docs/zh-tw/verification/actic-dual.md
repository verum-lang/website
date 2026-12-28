---
sidebar_position: 19
title: "OC / DC 對偶標準程式庫（Actic）"
description: "Verum 說明文件：OC / DC 對偶標準程式庫（Actic）。"
locale: "zh-tw"
canonicalId: "verification/actic-dual"
canonicalSha256: "07849019cb695f89"
slug: "/zh-tw/docs/verification/actic-dual"
---

# 以物件為中心 vs 以相依性為中心——對偶標準程式庫 {#object-centric-vs-dependency-centric-the-dual-stdlib}

> 依據 Diakrisis 108.T（AC/OC Morita 對偶性），每個表述（articulation）
> α 都具有一個正規演行（enactment）ε(α)。Verum 將此對偶作為第一級
> 標準程式庫層隨附發行：`core.math.*`（OC，表述）與
> `core.action.*`（DC，演行）。α ⊣ ε 伴隨關係由 `epsilon` / `alpha_of`
> 配對實作，其中單位元恆等式由核心強制執行，而餘單位元恆等式
> 則在規範標準化（gauge canonicalisation）的意義下獲得見證。

---

## 1. 簡述此對偶性 {#1-the-duality-briefly}

一個**數學理論**可以透過兩種互補的方式呈現：

- **以物件為中心（Object-centric，OC）**——**存在**什麼：物件、態射、
  公理與論域。
- **以相依性為中心（Dependency-centric，DC）**——**執行**什麼：實踐、
  代理採取的步驟，以及推導的操作記錄。

傳統的證明助理（Coq、Lean、Agda、F\* 等）僅提供 OC 端：定理、型別與
策略。DC 端——亦即針對哪個表述啟動了哪個 ε-基元（math、compute、observe、
prove、decide、translate、construct）的追蹤記錄——則留給使用者、IDE 或
工具鏈自行處理。Diakrisis 108.T（AC/OC Morita 對偶性定理）指出這兩端在
範疇論上等價：每個表述都會自動誘導出一個正規演行，且每個演行皆攜帶
唯一的表述。

Verum 是第一個將此對偶性的**兩半**同時納入標準程式庫的證明助理。DC 端
支援以下能力：

- 逐函式 ε-座標稽核（`verum audit --epsilon`）。
- 逐定理 MSFS 座標 `(Framework, ν, τ)` 投影。
- 對推導鏈中**哪一步**啟動了**哪個** ε-基元進行組合式推理——這是
  純 OC 系統無法提供的細粒度資訊。

---

## 2. 八個 ε-基元 {#2-the-eight-ε-primitives}

`core.action.primitives` 提供七個正規的 Diakrisis 基元動作，外加用於
本體分類與包含檢查的目錄擴充 `ε_classify`。這八者皆為 Actic 對偶的葉節點：

| 基元 | 表層名稱 | Diakrisis 意圖 |
|---|---|---|
| `EpsilonMath` | `ε_math` | 純數學推理（直覺主義、命題即型別）。 |
| `EpsilonCompute` | `ε_compute` | 全可計算函式求值。 |
| `EpsilonObserve` | `ε_observe` | 外部狀態的唯讀觀測。 |
| `EpsilonProve` | `ε_prove` | 透過策略／核心重新檢查產生證明見證。 |
| `EpsilonDecide` | `ε_decide` | 依據可判定述詞進行分支。 |
| `EpsilonTranslate` | `ε_translate` | 跨框架表述轉譯（Kan 擴張）。 |
| `EpsilonConstruct` | `ε_construct` | 產生見證的建構性存在證明。 |
| `EpsilonClassify` | `ε_classify` | 本體分類／包含／實例檢查（驗證表層擴充）。 |

分類述詞（`is_observational`、`is_constructive`、`is_proof_producing`、
`is_decision_point`、`is_translation`、`is_classification`）將每個基元提升為
`Bool`，讓使用者程式碼能針對 ε 的**種類**進行模式比對，而不必列舉全部八個情況。

```verum
mount core.action.primitives.{
    EpsilonProve,
    EpsilonObserve,
    EpsilonMath,
    primitive_as_text,
    is_proof_producing,
    is_observational,
    is_constructive,
};

fn check_primitives() {
    assert(primitive_as_text(EpsilonProve) == "ε_prove");
    assert(is_proof_producing(EpsilonProve));
    assert(is_observational(EpsilonObserve));
    assert(is_constructive(EpsilonMath));
}
```

---

## 3. Articulation 型別 {#3-the-articulation-type}

`core.action.articulation` 提供 Articulation 的語法投影——一個攜帶框架名稱、
引用文獻與譜系的扁平記錄型別：

```verum
@derive(Clone)
public type Articulation is {
    framework: Text,
    citation:  Text,
    lineage:   Text,
};
```

中性元素 `raw_actic_articulation()` 供直接從裸 ε-基元提升而來的演行使用——
它代表「此為 Diakrisis Actic §1（正規基元），尚未選定特定基礎」。
`primitive_articulation(p)` 產生逐基元的 Actic 表述；`articulation_eq(a, b)` 則為
結構相等。

這是 Diakrisis 2-範疇概念的**語法**投影：真正的 Articulation 是 `⟨⟨·⟩⟩`
（Rich 基礎的分類 2-堆疊 `𝔐`，MSFS）中的物件。此扁平記錄已足以支援
標準程式庫層級的算術運算；完整的 2-範疇結構位於 [`core.theory_interop`](msfs-coord.md)。

---

## 4. 演行（Enactments） {#4-enactments}

`core.action.enactments` 提供 `Enactment` 型別——由一串 ε-基元序列與一個
A-模態激活階（activation rank）組成，並附著於其所演行的 `Articulation`：

```verum
@derive(Clone)
public type Enactment is {
    name:            Text,
    steps:           List<Primitive>,
    activation_rank: Int,
    articulation:    Articulation,
};
```

### 4.1 建構子與基本運算 {#4-1-constructors-and-elementary-operations}

| 運算 | Diakrisis 正規別名 | 語意 |
|---|---|---|
| `primitive_enact(p)` | — | 將單一 ε-基元提升為 `Enactment`，其中 `articulation = primitive_articulation(p)`。 |
| `identity_enact()` | — | 空演行；激活階為 0；`articulation = raw_actic_articulation()`。 |
| `compose(a, b)` | `enact_then(a, b)` | 循序組合 `a then b`。步驟清單串接；激活階取最大值；表述進行吸收（raw 吸收進非 raw；若兩個非 raw 不相符則退回 raw 以標記規範衝突）。 |
| `enact_par(a, b)` | — | 平行組合 `a ‖ b`。在標準程式庫層與 `compose` 觀測等價；保留為獨立的公開介面，讓未來 CCS 風格的平行性得以特化而不破壞呼叫端。 |
| `activation(e)` | `activate(e)` | 套用一次 A-模態；將 `activation_rank` 遞增 1。 |
| `activation_iterate(e, n)` | `activate_n(e, n)` | A-模態對有限 `n` 的有界迭代。 |
| `is_autopoietic(e)` | — | 述詞：`activation_rank ≥ AUTOPOIETIC_THRESHOLD = 64`。 |
| `autopoiesis(e)` | — | 閉包運算：若具自創生性（autopoietic）則回傳 `canonicalise(e)`，否則原樣回傳 `e`。 |

Diakrisis 正規名稱（`enact_then`、`enact_par`、`activate`、`activate_n`、
`autopoiesis`）與 Verum 歷史名稱（`compose`、`activation`、`activation_iterate`、
`is_autopoietic`）皆為公開且穩定；使用者程式碼可任選其一。

### 4.2 α ⊣ ε 伴隨 {#4-2-the-α-ε-adjunction}

```verum
public fn epsilon(alpha: Articulation) -> Enactment {
    Enactment {
        name:            "ε(".concat(articulation_as_text(alpha.clone())).concat(")"),
        steps:           List.new(),
        activation_rank: 0,
        articulation:    alpha,
    }
}

public fn alpha_of(e: Enactment) -> Articulation {
    e.articulation
}

public fn is_adjoint(alpha: Articulation, e: Enactment) -> Bool {
    articulation_eq(alpha, alpha_of(e))
}
```

伴隨 `α ⊣ ε` 是在**核心資料**層級實作的：

- **單位元恆等式** `η_α : α ≡ alpha_of(epsilon(α))` 為**定義相等（definitional）**
  ——核心會在標準化後發出等式。型別規則 `K-Adj-Unit` 賦予此地位：

  ```
    Γ ⊢ α : Articulation
    ─────────────────────────────────────── (K-Adj-Unit)
    Γ ⊢ alpha_of(epsilon(α)) ≡ α
  ```

- **餘單位元恆等式** `ε_e : epsilon(alpha_of(e)) ↦ canonicalise(e)`
  對一般 `e` 而言是一個**真鬆弛 2-胞（proper lax 2-cell）**——
  `epsilon(alpha_of(e))` 是 `e` 之表述的語法自我演行，不含任何步驟；
  一般的 `e` 則有自身的步驟。兩者為**規範等價（gauge-equivalent）**，
  當且僅當 `e` 與其語法自身規範等價（由 `gauge_equivalent` 判定）。當兩者一致時：

  ```
    Γ ⊢ e : Enactment    gauge_equivalent(epsilon(alpha_of(e)), e)
    ─────────────────────────────────────────────────────────────── (K-Adj-Counit)
    Γ ⊢ canonicalise(epsilon(alpha_of(e))) ≡ canonicalise(e)
  ```

Diakrisis 108.T 將此對偶性陳述為嚴格的 (∞, ∞)-範疇等價；Verum 的標準程式庫
實作在單位元方向上忠實呈現嚴格相等，在餘單位元方向上則採用鬆弛形式（規範等價）。
鬆弛餘單位元正是標準程式庫資料層在不離開一階型別的前提下所能見證的最大限度——
將其強化為嚴格形式需要核心層級的 2-函子機制，本層刻意不涉入該領域。

### 4.3 規範標準化（Gauge canonicalisation） {#4-3-gauge-canonicalisation}

`core.action.gauge` 提供標準化函式，用以判定哪些演行「在規範意義下相同」：

```verum
public fn canonicalise(e: Enactment) -> Enactment;
public fn gauge_equivalent(a: Enactment, b: Enactment) -> Bool;
```

`canonicalise` 會摺疊相鄰的觀測區段（`ε_observe ∘ ε_observe = ε_observe` 的冪等性），
在 `steps` 非空時保留 `activation_rank`（當 `steps` 為空時將 `activation_rank = 0` 重設），
並保留表述。`gauge_equivalent` 透過將兩側化簡至正規形式來判定等價性。

### 4.4 ε-稽核 {#4-4-ε-audit}

`core.action.verify` 提供操作性的 ε-稽核：

```verum
public type AuditVerdict is
    Consistent | TooWeak | TooStrong | GaugeMismatch;

public fn verify_epsilon(declared: Primitive, observed: Enactment) -> AuditVerdict;

public type ConsistencyReport is {
    epsilon: Text,
    declared_count: Int,
    consistent_count: Int,
    divergent_count: Int,
};

public fn gauge_consistency(epsilon: Primitive, observed: List<Enactment>) -> ConsistencyReport;
```

`verify_epsilon` 檢查**宣告的** ε-座標（即使用者透過 `@enact(epsilon = "ε_prove")`
所標記的內容）是否與**觀測到的**演行（實際執行的基元鏈）一致。例如，宣告 `ε_prove`
卻從未產生證明見證會得到 `TooStrong`；宣告 `ε_observe` 卻執行建構性基元則會得到
`TooWeak`。此稽核透過 `verum audit --epsilon` 接線至 CLI。

---

## 5. `@enact` 標註 {#5-the-enact-annotation}

```verum
@enact(epsilon: "ε_prove")
public fn prove_yoneda() -> Proven<Yoneda> using [Theorem];

@enact(epsilon: "ε_observe")
public fn read_state() -> State using [Database];

@enact("ε_construct")
public fn build_witness() -> Witness;
```

三種等價的表層寫法：

| 形式 | 降階（Lowering） |
|---|---|
| `@enact(epsilon: "...")` | 具名引數冒號 ⇒ `Binary { op: Assign, left: Path("epsilon"), right: Literal }` |
| `@enact(epsilon: "...")` | 具名引數等號 ⇒ 相同的 Binary Assign 形式 |
| `@enact("...")` | 位置引數 ⇒ 裸字串字面值 |

`EnactAttr::from_attribute` 解析器接受上述三種形式。標準化接受八個基元名稱
（會將 ASCII 替代拼寫如 `epsilon_prove` 與 `epsilon_decide` 對應至 `ε_prove`、
`ε_decide` 等）以及康托正規式序數座標（`"0"`、`"ω"`、`"ω+k"`、`"ω·n+k"`、
`"ω²"`、`"Ω"`，外加 ASCII 拼寫如 `"omega"` 與 `"omega^2"`）。

`verum audit --epsilon`（可搭配 `--format json`）會走訪以 `verum.toml` 為根目錄
的專案並印出 ε-分佈：每個 ε-桶中有多少宣告。格式錯誤的標記（未知基元或序數、
缺少引數）會連同正規基元清單一起標示，以提供修正建議。

---

## 6. 與 Diakrisis 規格的交叉檢查 {#6-cross-checking-against-the-diakrisis-specification}

DC 層的 Diakrisis 規格分為六章：基本對偶基元（Ch 02）、七個正規運算（Ch 03–05）、
Actic 端定理（Ch 06）、健全性論證（Ch 07–08），以及 Verum 標準程式庫對應（Ch 09）。
Verum 的實作在七個基元與正規運算名稱上完全符合 Ch 09 的對應；僅在三處有所差異：

| 面向 | Diakrisis 草案 | Verum 實作 |
|---|---|---|
| `activate_n(e, n: Ordinal)` | n 為超限序數 Ordinal | n 為有限 `Int` |
| `enact_par` 語意 | 「真正的平行組合」（CCS 風格） | 與 `compose`（循序）觀測等價——相同的可觀測軌跡，無 CCS 排程層 |
| α ⊣ ε 餘單位元恆等式 | 依據 108.T 的嚴格 (∞, ∞)-範疇等價 | 在規範標準化意義下的鬆弛 2-胞 |

這些差異屬於刻意分層：標準程式庫層交付在一階型別與有限算術下所能見證的全部對偶性，
而核心層則承載嚴格與超限形式所需的機制。

---

## 7. 完整範例——`prove_yoneda` 演行 {#7-worked-example-the-proveyoneda-enactment}

```verum
mount core.action.primitives.{EpsilonObserve, EpsilonMath, EpsilonProve};
mount core.action.articulation.{Articulation, articulation_new};
mount core.action.enactments.{Enactment, compose, primitive_enact, epsilon, is_adjoint};
mount core.action.verify.{verify_epsilon, verdict_as_text, Consistent};

fn main() {
    let alpha: Articulation = articulation_new(
        "lurie_htt",
        "Lurie 2009 — HTT 6.2.2.7",
        "yoneda_embedding_fully_faithful",
    );

    // 在 Lurie HTT 表述上建構產生證明的演行。
    let e: Enactment = compose(
        primitive_enact(EpsilonObserve),    // 觀測圖表
        compose(
            primitive_enact(EpsilonMath),   // 數學推理步驟
            primitive_enact(EpsilonProve),  // 產生見證
        ),
    );

    // alpha_of 會回傳 "actic.raw"，因為該鏈是從原始基元建構而來——
    // 若要附著 Lurie HTT 表述，請與 epsilon(alpha) 組合：
    let attached: Enactment = compose(epsilon(alpha.clone()), e);

    // 伴隨單位元：alpha_of 往返保留表述。
    assert(is_adjoint(alpha.clone(), attached.clone()));

    // ε-稽核：宣告的 ε_prove 必須與觀測到的演行鏈相符。
    match verify_epsilon(EpsilonProve, attached) {
        Consistent => print("ok"),
        other      => panic(verdict_as_text(other)),
    }
}
```

此範例展示了三個操作層級：

1. **基元組合**——ε-基元的循序 `then` 串接。
2. **表述附著**——`compose(epsilon(α), e)` 將原始鏈提升為附著於特定 Rich 基礎的鏈。
3. **稽核**——`verify_epsilon` 判定宣告意圖（`ε_prove`）是否與觀測到的鏈一致。

---

## 8. 標準程式庫中的對應位置 {#8-where-to-look-in-the-standard-library}

| 介面 | 來源 |
|---------|--------|
| `core.action.*` 骨架——型別、建構子、走訪 | `core/action/` |
| Articulation + α ⊣ ε 配對（`epsilon`、`alpha_of`） | `core/action/articulation.vr`、`core/action/enactments.vr` |
| `@enact` 屬性與 `verum audit --epsilon` | `audit` 模組 |
| `core.theory_interop` Yoneda / Kan / 下降——另見 [MSFS 座標](msfs-coord.md) | `core/theory_interop/` |
| Diakrisis 正規別名（`enact_then`、`enact_par`、`activate`、`activate_n`、`autopoiesis`） | `core/action/enactments.vr` |

---

## 9. 延伸閱讀 {#9-further-reading}

- [操作相干性](coherence.md)——`core/verify/coherence.vr`：
  在 `@verify(coherent)` 策略層將 AC/OC 對偶性操作化的 `CoherenceCert`
  承載協定。提供供 `verum audit --coherent` 使用的雙向 α-cert ⟺ ε-cert 見證。
- [座標一致性與框架健全性稽核](coord-consistency-audit.md)
  ——在語料庫稽核階段交叉檢查 Articulation 引用的稽核走訪器。
- [MSFS 座標](msfs-coord.md)——`core.theory_interop` 與取用 Articulation 的
  `(Framework, ν, τ)` 格投影。
- [表述衛生（Articulation Hygiene）](articulation-hygiene.md)——在型別層級與
  OC/DC 標準程式庫配對的表層衛生檢查。
- [框架公理](framework-axioms.md)——`@framework(name, citation)` 公理如何將
  Articulation 安裝至核心中。

## 實作介面——核心模組 {#implementation-surface-kernel-modules}

α/ε 雙向系統位於三個核心模組中（完整信任配置請參閱
[核心模組對照表](./kernel-module-map.md)）：

| 模組 | 角色 |
|--------|------|
| `verum_kernel::eps_mu` | ε-μ 風格的相干性機制；提供 `@verify(coherent_*)` 策略所呼叫的 `check_eps_mu_coherence`（嚴格失敗關閉）、`check_eps_mu_coherence_with_witness` 與 `check_eps_mu_coherence_v3_final`（記錄稽核）述詞。 |
| `verum_kernel::diakrisis_bridge` | K-Round-Trip 全域 `canonicalize` 的可信邊界。每個 `BridgeId` 承認項皆點名特定的 Diakrisis 預印本結果（段落＋定理編號）——例如 `BridgeId::ConfluenceOfModalRewrite` 引用 Diakrisis 定理 16.10。當預印本定案且該結果實作為結構化演算法時，對應的承認項會被移除，且呼叫端會針對現已可推導的引理重新檢查。 |
| `verum_kernel::adjoint_functor` | 伴隨對 `L ⊣ R`——α ⊣ ε 配對所實例化的範疇基礎設施。 |

`verum audit --bridge-admits` 閘門會列舉每一個作用中的 `BridgeId` 承認項
（`verum_kernel::round_trip::enumerate_bridge_admits`），並在每個發行版中產出 IOU
清單，讓使用者得以追蹤哪些 Diakrisis 預印本結果仍處於承認狀態、哪些已完成消解。
另外，`verum audit --bridge-discharge` 會走訪 `apply kernel_*_strict(args)`
呼叫點，並透過 `verum_kernel::dispatch_intrinsic` 重播帶有字面值引數的呼叫。請參閱
[稽核協定](../architecture-types/audit-protocol.md)。

- Diakrisis Ch 12-actic——本層所實作的上游規格。關鍵章節：Ch 02（AC 基元與
  ε-基元清單）、Ch 04（108.T 對偶性定理）、Ch 09（本模組逐字遵循的 Verum
  標準程式庫對應規範）。
