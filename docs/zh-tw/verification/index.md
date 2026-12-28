---
sidebar_position: 0
title: "驗證"
slug: "/zh-tw/docs/category/verification"
description: "Verum 文件：驗證。"
locale: "zh-tw"
canonicalId: "verification/index"
canonicalSha256: "ce334e871e4131d7"
---

# Verum 中的驗證 {#verification-in-verum}

Verum 將可執行程式、合約與明確證明連結在一起。驗證介面必須讓每一項結果皆可檢視：受檢查的敘述、其假設、判定機制以及任何尚未完成的工作。不同路徑會提供不同種類的證據。當一項結果將用於授權另一個系統的決策時，請先從[核心邊界](../architecture/trusted-kernel.md)開始閱讀。

本頁是**深度架構入口**。它說明*驗證在 Verum 中解決什麼問題*、*編譯器如何編碼該問題*，以及*各項功能位於管線中的哪個位置*。接下來的各個子章節分別近距離檢視其中一層；請先閱讀本頁，再依需求深入對應的層級。

:::note{title="誰應該閱讀本頁"}
任何設計證明、擴充求解器、撰寫框架公理或稽核可信計算基的開發者。若您只想加上 `requires`／`ensures` 子句並繼續開發，請改從[合約](./contracts.md)開始。
:::

---

## 快速開始 {#quick-start}

執行單一 Verum 模組，將精化型別、函式合約、由 SMT 消解的定理與可執行的 `main` 結合在一起：

```verum
/// Executable code, refinement type, contract, and linear arithmetic theorem in one module.
type NonNegInt is Int{>= 0};

fn apply_discount(price: NonNegInt, discount: NonNegInt) -> Int
    requires discount <= price
    ensures result >= 0 && result <= price
{
    price - discount
}

theorem discount_preserves_bounds(price: Int, discount: Int)
    requires price >= 0 && discount >= 0 && discount <= price
    ensures price - discount >= 0 && price - discount <= price
{
    proof by auto
}

fn main() {
    let final_price = apply_discount(200, 30);
    assert_eq(final_price, 170);
    print(f"verified discount: 200 - 30 = {final_price}");
}
```

## 1. 核心論點 {#1-the-core-thesis}

其設計目標是打造一種語言，讓程式的合約、實作與證明義務在整個編譯過程中保持連結。精化表達可接受的值，定理宣告表達形式化主張，而驗證策略則決定如何檢驗這些主張。

這種連結包含數項各自獨立的義務：忠實翻譯原始碼敘述、取得有效推導、檢查其假設，以及在編譯期間保留執行期行為。共用 AST 或義務雜湊有助於追蹤這些義務，但這本身並不能證明全部的義務。

Verum 為此工作公開了具體機制：最小化證明項檢查器、求解器整合、框架引用清冊、比對檢查器以及編譯器證明紀錄（attestation record）。這些證據應在不相互混淆的前提下進行組合。[知識系統設定檔](./knowledge-systems.md)針對 Noesis 及其他理論管理系統明確定義了此項紀律。

---

## 2. 雙層分派模型 {#2-the-two-layer-dispatch-model}

每一個證明義務都會流經**兩個獨立的層級**。第一層決定*您想要哪種保證*；第二層決定*由哪個引擎來交付它*。混淆這兩層是錯誤回報導向錯誤的最常見根源——大多數「我的證明很慢」或「我的證明沒有執行」的問題，本質上都是意圖與引擎之間的不匹配。

### 第一層——`VerificationLevel` {#layer-1-verificationlevel}

定義於 `verum_verification::level` 的三值列舉：

| 層級       | 意圖                                                   | 管線效果                                                                       |
|------------|--------------------------------------------------------|--------------------------------------------------------------------------------|
| `Runtime`  | 於執行時檢查；不需證明。                               | 將精化檢查編譯為位元組碼防護。不呼叫 SMT。                                     |
| `Static`   | 於編譯期證明；若證明失敗則建置失敗。                   | 呼叫 SMT；透過診斷管線回報失敗。                                               |
| `Proof`    | 於編譯期證明**並且**產出證書。                         | 呼叫 SMT 或策略證明；封閉的原生證明項（`.vproof` / `verum-native/1`）由核心檢查，而不透明的 SMT 求解器軌跡則會被 `replay_smt_cert` 以 `KernelError::UnsupportedSmtCertificate` 拒絕。 |

層級選擇可套用於單一宣告、單一檔案或整個專案。對於帶有精化型別的程式碼，編譯器預設使用 `Static`，其餘則預設為 `Runtime`；覆寫設定可置於 `verum.toml`（專案層級）、`@verify(<strategy>)`（宣告層級）或 `--mode`（CLI）。

### 第二層——`VerifyStrategy` {#layer-2-verifystrategy}

定義於 `verum_smt::verify_strategy` 的十三策略列舉，沿著單調階梯排序（其中 `Synthesize` 與階梯正交）：

| 策略              | 運作意義                                                                                         |
|-------------------|--------------------------------------------------------------------------------------------------|
| `Runtime`         | 產生執行期斷言；不進行編譯期求解器消解。                                                         |
| `Static`          | 保守靜態分析（CBGR、資料流、常數折疊、邊界簡化）；不使用 SMT。                                   |
| `Fast`            | 使用短暫有界逾時（預設 100 ms）的單一求解器 SMT。                                                |
| `ComplexityTyped` | 跨多項式時間階層的有界算術驗證。                                                                 |
| `Formal`          | 使用平衡預設逾時（預設 5 秒）的組合 SMT。                                                        |
| `Proof`           | 明確的 `proof { … }` 策略區塊，並由核心重新檢查（支援歸納法）。                                  |
| `Thorough`        | `Formal` 加上強制要求 `decreases`、`invariant` 與 `frame` 子句。                                 |
| `Reliable`        | `Thorough` 加上雙求解器交叉驗證，要求兩者皆同意為 `unsat`。                                      |
| `Certified`       | `Reliable` 加上交叉驗證與核心檢查（原生證明項使用 `.vproof` / `verum-native/1`；`verum export` 支援 `typed-ir` 與 `owl2-fs`，並以結束代碼 `106` 拒絕外部證明輔助器格式）。 |
| `CoherentStatic`  | 經認證的清晰表達（articulation）檢查搭配符號化動作連貫性主張。                                   |
| `CoherentRuntime` | 經認證的清晰表達檢查搭配執行期連貫性監控器。                                                     |
| `Coherent`        | 編譯期雙向清晰表達與動作連貫性驗證。                                                             |
| `Synthesize`      | 依據 `ensures` 規格進行反向搜尋／SyGuS 合成（與階梯正交）。                                      |

### 投影至 `VerificationLevel` {#projection-to-verificationlevel}

在粗粒度的管線層（`VerificationLevel::from_annotation`），`runtime` 對應至 `Runtime`，`static` 對應至 `Static`，而所有證明與 SMT 策略（`fast`、`complexity_typed`、`formal`、`proof`、`thorough`、`reliable`、`certified`、`coherent_static`、`coherent_runtime`、`coherent`、`synthesize`）皆投影至 `Proof`；同時細粒度的路由與逾時／交叉驗證策略則由 `VerifyStrategy` 分派。下游的型別化轉換器（`VerifyStrategy::from_attribute_value`、`VerificationLevel::from_annotation`、`VerifyAttr::from_attribute`）與 CLI `--mode` / `--ladder` / `--coord` 旗標會拒絕未知的策略名稱，而非靜默忽略（表層剖析器與原始 `Manifest::validate()` 接受任意屬性／字串形式）。

---

## 3. 端到端驗證管線 {#3-the-verification-pipeline-end-to-end}

面向編譯器的 SMT 路徑將 IR 義務組織為以下各階段。它與最小化 `.vproof` 原始碼橋接相互獨立。共用的目標資料型別並不能證明每一種原始碼形式都具備忠實翻譯；請參見[原始碼至目標邊界](./knowledge-systems.md#source-to-goal-boundary)。

```mermaid
flowchart LR
    A[型別化 AST] --> B[義務產生]
    B --> C[翻譯]
    C --> D[策略分派]
    D --> E[求解 / 證明]
    E --> F[證據檢查<br/>所選路徑]
    F --> G[證書]
    B -.-> H[假設<br/>公理<br/>引理]
    H -.-> C
    D -.-> I[快取]
    I -.-> D
```

### 3.1 義務產生 {#3-1-obligation-generation}

`verum_types` 中的型別化 AST 階段會在檢查每個宣告時發出 **IR 層級的證明義務**。來源包括：

- **精化型別。** 每一個 `Int { p }`、`List<T> { p }` 或具名精化別名，在每個繫結位置都會降階為一項義務：`p` 必須對每一個輸入、每一次賦值與每一次回傳成立。
- **函式合約。** `requires p` 成為函式本體進入時的假設；`ensures q` 成為函式本體離開時的目標。量詞子句（`forall i in 0..len(xs)`）會展開為全稱量化公式。
- **迴圈規格。** `invariant p` 必須在每次進入與離開迴圈本體時成立；`decreases m` 必須在每次疊代時遞減（良基性檢查，well-foundedness check）。
- **定理宣告。** IR 路徑將所陳述的命題與其前提表徵為義務。這並不意味著最小化原始碼橋接支援它們：`from_theorem_decl` 會直接拒絕泛型／值參數與 `requires` 子句，而非擅自更改形式化目標。
- **代數資料型別編碼。** 零元型別與變體型別會發出結構公理（互斥性、窮盡性）——參見 [ADT 編碼](./adt-encoding.md)。

每個義務都會攜帶其**原始碼跨距（source span）**、**出處（provenance）**（`RefinementCheck | EnsuresClause | RequiresClause | Subgoal | Frame`）與**假設上下文**進入下一階段。絕不會在沒有真實跨距的情況下發出義務——診斷訊息必定指向使用者實際撰寫的程式碼。

### 3.2 翻譯 {#3-2-translation}

`verum_smt::translate` 模組負責將 IR 義務轉換為 SMT-LIB 公式。主要職責如下：

- **理論選擇。** Int / Real / Bool / Bitvector / Array / String / Sequence——每個項都會挑選其原生的 SMT 種類（sort）。
- **未解釋符號。** 不符合反射條件的使用者自訂函式會成為未解釋函式符號（uninterpreted function symbol）；其引數形狀會被保留，但函式本體對求解器隱藏。
- **精化反射。** 若純粹、單一運算式且參數化的函式其本體位於可翻譯片段內，便會取得一條定義公理來約束其符號，讓求解器能對其行為進行推理。詳見[精化反射](./refinement-reflection.md)。
- **變體編碼。** ADT 採用 [ADT 編碼](./adt-encoding.md) 所述的互斥性／窮盡性配置。翻譯器會為每個型別維護一份變體標籤註冊表，使諸如 `x is Cons(_, _)` 的模式成為健全公理。
- **量詞觸發選擇。** `forall` / `exists` 子句會由 `verum_smt::translate::PatternExtractor` 從項形狀自動擷取觸發條件，並針對 `W502` / `W503` / `W504` 診斷訊息進行結構驗證（觸發條件為自動推斷；沒有手動觸發屬性）。
- **待處理公理通道（Pending-axiom channel）。** 串接的長度可加性、空集合的單位元、陣列透讀（`arr.update(i, v).at(i) == v`）以及類似的通用代數定律，僅在義務實際參考它們時才會延遲發出。

### 3.3 策略分派 {#3-3-strategy-dispatch}

`verum_smt::capability_router` 中的能力路由器會依據 SMT 公式所觸及的**理論與量詞模式**進行分類，接著參考 `VerifyStrategy` 來挑選後端：

```text
Classification        → Preferred backend    → Fallback
--------------------    --------------------   --------------
LIA-only                primary adapter
Nonlinear arith         primary adapter (NLA tactic)       fallback adapter (farkas)
Strings                 primary adapter (seq theory)
FMF/quantifiers         primary adapter (fmf_enum)       fallback adapter (mbqi)
Arrays only             primary adapter
Bitvector-heavy         primary adapter                    (no symmetric BV on the fallback)
Nonlinear + quantifier  primary adapter (portfolio)      fallback adapter (rlimit pass)
```

完整對照表請參見 [SMT 路由](./smt-routing.md)。路由器**對使用者透明**——您指定的是策略，而非求解器。抽換或擴充求解器後端不需更動任何使用者程式碼。

### 3.4 求解 / 證明 {#3-4-solve-prove}

每種策略會對應到具體的求解器呼叫方式：

- `Static` / `Formal`：帶有逾時限制的單次 `(check-sat)` 呼叫。
- `Thorough`：**組合競速（portfolio race）**——並行啟動多個求解器工作單元，最先回傳 `unsat` 者勝出；若結果分歧，則記錄為 `Split` 並向上呈報。
- `Certified`：交叉驗證的組合驗證，加上對受支援證明義務的核心形成檢查。
- `Synthesize`：從 `ensures` 子句進行 SyGuS 風格的函式合成；回傳候選本體與其正確性證書。

每次呼叫都會將遙測資料（理論分類、後端、結果、耗時）寫入工作階段統計快取；參見 `verum smt-stats`。

### 3.5 核心檢查與 SMT 證書 {#3-5-kernel-checking-and-smt-certificates}

目前存在兩種不同的驗證產物路徑：

- 封閉的 `.vproof` 證書（或可攜式 `verum-native/1` 判斷）攜帶明確的證明項與其宣稱型別，供最小化 Π/Σ/單位元型別（identity-type）檢查器使用。`verum check-proof` 會直接在 `verum_kernel` 內重新檢查該判斷。
- `SmtCertificate` 攜帶不透明的求解器軌跡、後端名稱、規則標籤與義務雜湊。`replay_smt_cert` 會驗證結構描述版本、已知後端、非空軌跡、規則標籤與義務雜湊，接著回傳 `Err(KernelError.UnsupportedSmtCertificate)`——SMT 證書**不會**在核心內獲得信任或作為推導重播。`replay_smt_cert_with_obligation` 包裝函式在委派給 `replay_smt_cert` 之前，還會額外驗證證書的義務雜湊是否與呼叫端預期的雜湊相符。

雜湊關聯可防止產物在不同具名義務之間被錯置，但這並不能證明求解器軌跡本身是健全的。由 SMT 消解的義務仍需信任求解器與翻譯層，因為求解器的推論步驟並不會在 `verum_kernel` 中被獨立重建與檢查。無論策略命名為 `Certified` 或稽核結果為成功，都不會將不透明的 SMT 結果轉化為最小化證明項推導。

關於已實作的檢查，請參見[核心可信邊界](../architecture/trusted-kernel.md)；關於獨立的最小化演算，請參見[證明項規則](./trusted-kernel.md)。

---

## 4. 各功能在堆疊中的位置 {#4-where-each-feature-lives-in-the-stack}

```mermaid
flowchart TB
    User[使用者程式碼<br/>合約 + 證明] --> Types[verum_types<br/>義務發出]
    Types --> Translate["verum_smt::translate<br/>IR → SMT-LIB"]
    Translate --> Router[capability_router<br/>理論分類學]
    Router --> Adapter1[主要配接器]
    Router --> Adapter2[備援配接器]
    Router --> Portfolio[組合競速]
    Adapter1 --> Certificate[SmtCertificate]
    Adapter2 --> Certificate
    Portfolio --> Certificate
    Certificate --> Kernel["verum_kernel::replay_smt_cert<br/>驗證封套，回傳 Err(UnsupportedSmtCertificate)"]

    TacticDSL["策略 DSL<br/>verum_smt::proof_search"] --> NativeProof["原生證明項<br/>verum_kernel::verify_full"]
    NativeProof --> Module[已檢查的判斷]
    Logic[純述詞<br/>精化反射] --> Translate
    Framework[框架公理] --> Registry[更廣義的 CoreTerm 註冊表]
    Cubical[立方/HoTT 項] --> Registry
```

- **精化型別與反射述詞** → 在翻譯器中編碼為公理；對核心不可見（它們約束的是未解釋符號，而非核心項）。
- **`theorem`／`lemma` 宣告** → 詳述與義務產生。受支援的原生證明項會依其宣稱的形式化型別進行檢查；不支援的匯出與原始碼至目標的對應關係仍維持明確標示。最小化 AST 轉換器會拒絕帶參數或帶前提的定理、函式合約與精化型別；明確的形式化目標與編譯器的 SMT 義務仍為各自獨立的介面。
- **`@framework(id, "citation")`** → 更廣義註冊表中的框架歸屬。框架稽核會清點這些宣告，而非執行或翻譯可信邊界的每一個元件。
- **立方 / HoTT** → 更廣義 `CoreTerm` 基礎設施中的建構子與檢查規則。它們位於最小化 `.vproof` 演算之外；程式碼產生階段的保留性（preservation）屬於另一項獨立義務。
- **SMT 證書** → `SmtCertificate` 封套會由 `replay_smt_cert` 驗證其結構描述、後端、規則標籤與義務雜湊完整性，接著回傳 `Err(KernelError.UnsupportedSmtCertificate)`，而非將未經檢查的求解器軌跡採納進入核心。

---

## 5. 義務的種類與證明的種類 {#5-kinds-of-obligation-kinds-of-proof}

並非每種保證看起來都一樣。Verum 支援**四種截然不同的義務家族**，各有其自然的證明技術：

### 5.1 一階命題 {#5-1-first-order-propositional}

`n > 0 && n < 100`、`xs.len() > 0`、`!(a && !a)`。純粹的布林／LIA／算術運算。每個求解器都能處理，通常在亞毫秒內完成。

### 5.2 精化與反射 {#5-2-refinement-reflection}

`safe_index(xs, i) requires i < len(xs)`。述詞會參考使用者函式（例如 `len`）。若函式可反射，求解器便進行符號推理；否則它會成為不透明的 UF（未解釋函式）。

### 5.3 歸納與結構式 {#5-3-inductive-structural}

`length(append(xs, ys)) == length(xs) + length(ys)`。需要對 `xs` 進行歸納。Verum 提供三種機制：
- `proof by induction(xs)`——策略會自動產生基底情況與歸納情況。
- 來自反射述詞的量詞公理——當求解器的量詞處理能順利配合時，適用於簡單定律。精化反射為非遞迴式，因此自我呼叫的述詞不會成為公理。
- 手動結構化證明（`have` 推理鏈 + `ind` 策略），用於處理求解器無法直接閉合的情況。

### 5.4 等式與立方 {#5-4-equational-cubical}

`transport(ua(e), x) == e.forward(x)`、`Path<A>(a, a) = a = a`。HoTT 路徑、單值性（univalence）、Glue 型別。這類目標不由 SMT 消解；核心具有原生規則（`Refl`、`HComp`、`Transp`、`Glue`）。詳見[立方與 HoTT](./cubical-hott.md)。

### 5.5 框架公理條件式 {#5-5-framework-axiom-conditional}

`Arnold 穩定性證明依賴 Lurie 高階拓撲斯基礎`。該公理不受檢查——而是附帶引用出處被**明確信任**。`verum audit` 會列出相依錐（dependency cone）內的每一條框架公理，使信任邊界可列舉且可稽核。

---

## 6. 策略 DSL {#6-the-tactic-dsl}

`proof { … }` 區塊是一個以漸進方式產出核心項的小型程式。由 `grammar/verum.ebnf` 與 `verum_fast_parser` 所識別的內建策略形式（完整參考請見[證明](./proofs.md)）：

**決策程序**：`auto`、`smt`、`omega`、`ring`、`field`、`simp`、`blast`、`trivial`、`contradiction`、`unfold`、`exact`。

**結構化策略**：`assumption`、`intro` / `intros`、`split`、`left`、`right`、`exists`、`witness`、`cases`、`induction`。

**立方 / HoTT**：`cubical`、`category_simp`、`category_law`、`descent_check`（外加用於自反性的 `refl`）。

**組合子**：`try` / `try ... else`、`first`、`repeat`、`all_goals`、`focus`、`fail`、`;`、`|`。

**鷹架指令**：`have`、`show`、`suffices`、`let`、`obtain`、`calc`、`apply`、`rewrite`（證明策略不接受 `using` 修飾子）。

**逃生門**：`admit`（假設目標成立，並於證書中標記）、`sorry`（假設目標成立）。請使用 `verum audit --proof-honesty` 與 `verum audit --framework-axioms` 來列舉被承認的義務與受信任的框架相依性。

策略 DSL 具備可擴充性——自訂策略使用 `tactic` 關鍵字宣告（`tactic name(...) { ... }`），透過代數組合子組合內建與程式庫策略，並因為產出的證明項會受重新檢查而維持在可信核心之外。關於撰寫自訂策略，請參見[策略 DSL](./tactic-dsl.md)。

---

## 7. 框架公理分層 {#7-framework-axiom-stratification}

真實世界的定理往往依賴外部數學框架：量子場論證明奠基於測度論；統計學證明奠基於 Kolmogorov 公理；範疇論成果可能引用 Lurie 的 HTT。Verum 讓這類相依性變得**明確且可列舉**：

```verum
@framework(baez_dolan, "Higher-Dimensional Algebra: An Octonionic Hopf Algebra, §4.2")
public axiom baez_dolan_3brane_mass_unit(m: Int)
    ensures m >= 0;
```

執行 `verum audit --framework-axioms` 會列出從模組公開 API 可觸及的每一條框架公理及其引用出處。`--format json` 輸出可由機器剖析，以利 CI 強制執行規範（例如：「若 PR 新增了新的框架相依性，則予以禁止」）。

標準程式庫於 `core/math/frameworks/` 下隨附框架公理模組，包括 `lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`owl2_fs`、`diakrisis`、`diakrisis_acts`、`diakrisis_biadjunction`、`diakrisis_extensions`、`diakrisis_stack_model`、`bounded_arithmetic` 與 `msfs`。完整清冊與新增方式請參見[框架公理](./framework-axioms.md)。

---

## 8. 漸進遷移策略 {#8-gradual-migration-strategy}

實際專案不會一開始就完全形式化驗證。Verum 的梯度設計讓您可以逐步攀升：

1. **原型階段**——不加任何註記。一切皆為 `Runtime` 層級；`check` 與 `run` 不呼叫任何 SMT。
2. **加入精化型別**——在關鍵參數上加上 `Int { > 0 }`。預設自動提升為 `Static` 層級搭配 `Formal` 策略；失敗的證明會成為建置錯誤。透過 `@verify(runtime)` 標記個別宣告，可在疊代開發期間暫緩失敗。
3. **加入合約**——在函式簽章上加上 `requires` / `ensures`。證明義務隨之擴展；若輔助述詞為純函式且為單一運算式，便會自動反射。反射的成本極低。
4. **撰寫定理**——`theorem sort_is_stable(xs: List<Int>): is_sorted(sort(xs)) { proof by … }`。此時您已開始撰寫證明，而不只是註記。
5. **進行認證**——在需要交叉驗證檢查與核心形成驗證的定理及函式上標註 `@verify(certified)`。
6. **重播與稽核**——執行 `verum check-proof <file.vproof>` 透過可信核心重新驗證原生證書，並執行 `verum audit --external-prover-replay` 在外部證明器中進行受支援的基模檢查。請注意 `verum export` 支援 `typed-ir` 與 `owl2-fs`，並會在寫入任何檔案之前以結束代碼 `106` 拒絕外部證明輔助器格式（`lean`、`coq`、`agda`、`dedukti`、`metamath`）。

完整指令集請參見 [CLI 工作流程](./cli-workflow.md)；大型語料庫在 Verum 上的結構組織方式請參見[證明語料庫](./proof-corpora.md)。

---

## 9. 驗證「不會」做什麼 {#9-what-verification-does-not-do}

誠實是設計的一部分。編譯器**不會**：

- **消除所有臭蟲。** 驗證所證明的是*您寫下的性質*。規格本身的正確性不在系統涵蓋範圍內。
- **將 SMT 義務的求解器移出 TCB。** `Fast`、`Formal`、`Thorough`、`Reliable` 與 `Certified` 對於由 SMT 消解的義務仍仰賴 SMT 求解器與翻譯層，因為 `replay_smt_cert` 會回傳 `Err(KernelError.UnsupportedSmtCertificate)`，而非將不透明的求解器軌跡採納為核心推導。獨立的核心檢查適用於封閉的原生證明項（`.vproof` / `verum-native/1`）。
- **處理無界並行非決定性。** 非同步推理屬於循序性質（happens-before 與良基排程）；任意搶佔（preemption）並非第一級的驗證目標。請使用 `@lock_level(level: N)` 與 `@lock_order` 來檢查鎖定取得順序以確保死鎖自由性（deadlock freedom）。
- **取代測試。** 證明涵蓋抽象機器；測試則涵蓋具體機器（浮點數精度、作業系統特性、ABI 邊緣情況）。兩者皆須執行。
- **取代審查。** `@framework` 公理的可信度完全取決於其引用出處。若引用有誤，證明即成為空洞證明（vacuous）。框架公理必須由維護者審查。

---

## 10. 建議閱讀順序 {#10-reading-sequence}

如果您是 Verum 驗證的新手並希望掌握全貌，請依下列順序閱讀各子章節：

1. [合約](./contracts.md)——註記語言。
2. [精化反射](./refinement-reflection.md)——精化型別如何以使用者自訂邏輯進行擴充。
3. [ADT 編碼](./adt-encoding.md)——和型別如何公理化。
4. [SMT 路由](./smt-routing.md)——義務如何送達求解器。
5. [求解器調校](./solver-tuning.md)——求解器子系統公開的每一個組態旋鈕，以及常見工作流程（對延遲敏感、CI、除錯、研究）的即用配方。
6. [證明](./proofs.md)——策略 DSL。
7. [策略 DSL](./tactic-dsl.md)——撰寫自訂策略。
8. [可信核心](./trusted-kernel.md)——LCF 核心。
9. [反例](./counterexamples.md)——當證明失敗時求解器會回傳什麼。
10. [證明匯出](./proof-export.md)——封套格式、跨工具匯入。
11. [立方與 HoTT](./cubical-hott.md)——超越 SMT 的等式推理。
12. [框架公理](./framework-axioms.md)——分層信任。
13. [漸進式驗證](./gradual-verification.md)——策略光譜（完整參考）。
14. [CLI 工作流程](./cli-workflow.md)——端到端指令使用方式。
15. [證明語料庫](./proof-corpora.md)——大型證明語料庫在 Verum 上的組織結構。
16. [證明誠實性稽核](./proof-honesty.md)——證明本體分類、原始碼診斷以及 `verum audit --proof-honesty` 的 JSON 輸出。
17. [座標一致性與框架健全性稽核](./coord-consistency-audit.md)——`verum audit --coord-consistency`（所引用座標之上確界閘門）與 `verum audit --framework-soundness`（語料庫端 K-FwAx 分類器），橋接核心時期與稽核時期的健全性檢查。
18. [運作連貫性](./coherence.md)——`core/verify/coherence.vr`：`CoherenceCert` 載體協定、三向 `CoherenceVerdict` 和型別、具體 `IdentityCoherenceCert` 實例，以及 `coherent_static` / `coherent_runtime` / `coherent` 等 `VerifyStrategy` 階位（ν = ω·2+3 / ω·2+4 / ω·2+5）。

如果您只有十分鐘時間，請閱讀[漸進式驗證](./gradual-verification.md)與[可信核心](./trusted-kernel.md)。這兩篇合計涵蓋了 80% 的設計理念。

---

## 11. 多核心紀律 {#11-the-multi-kernel-discipline}

Verum 將直接證明項檢查與基於正規化求值（Normalisation-by-Evaluation，NbE）的實作進行比較。兩者取用相同的證書語言，並共用語法與宇宙層級（universe-level）表徵。第三個註冊槽位 `KernelV0Kernel` 會在檢查啟動（bootstrap）資訊清單策略之前呼叫直接檢查器；它並非獨立的第三種項檢查演算法。

同行程內的差異稽核（differential audit）、變異稽核（mutation audit）與 Lean 參考檢查器稽核各自檢驗互補的失敗模式。正面控制組確立受支援的情況；拒絕控制組與永遠接受的測試替身則確保失敗是可觀測的。在這些輸入上達成一致屬於迴歸證據，而非一般性的健全性證明或對獨特技術的宣稱。

關於具體機制，請參見[差異驗證](./two-kernel-architecture.md)；關於如何記錄其各自獨立的結果，請參見 [Noesis 設定檔](./knowledge-systems.md)。

---

## 12. 核心之外——後設健全性層級 {#12-beyond-the-kernel-meta-soundness-layers}

額外模組描述了反射、理論相依性、分離邏輯與編譯器保留性義務。它們的貢獻必須依其實際實作的層級來解讀：

- **反射與基礎清冊**記錄已宣告的後設理論需求。需求標籤的宇宙提升（universe lift）或集合包含檢查，本身並不是該理論自身一致性的證明。
- **分離推理**具備明確的堆積斷言（heap assertion）與橋接忠實度分類。透過所選橋接的保留性屬於主張的一部分，而非其名稱的當然推論。
- **程式碼產生證明紀錄（Codegen attestation）**記錄提議的模擬不變量與其證據狀態。所引用的編譯器定理不會自動驗證 Verum 的降階通道（lowering pass）。
- **`kernel_v0` 啟動語料庫**描述啟動判斷與資訊清單。註冊表的 Rust 包裝器會檢查這些宣告；它並不會執行自我託管（self-hosted）的 Verum 檢查器。

這些介面支撐著一個宏大的目標：從基礎理論一路貫穿至程式與運作行為的可檢視相依性。每一項新增機制都需要各自的可執行合約與證據，下游結果才能予以依賴。

---

## 13. 完整稽核閘門目錄 {#13-the-full-audit-gate-catalog}

每項驗證主張皆可機械式檢視。`verum audit` 公開了橫跨八個檢視區段的 **51 個個別稽核閘門**，加上 `--bundle` 彙總器（共 52 個閘門旗標），連同七個命令專屬的輸出與選取修飾符：`--backend`、`--details`、`--direct-only`、`--docker`（`--cross-format-roundtrip` 的容器後端修飾符）、`--format`、`--no-coord`（在單獨執行 `verum audit` 時略過預設啟用的逐定理座標稽核）與 `--strict`。

**核心健全性區段**（12 個閘門）：`--kernel-rules` · `--kernel-recheck` · `--kernel-soundness` · `--external-prover-replay` · `--differential-lean-checker` · `--kernel-v0-roster` · `--kernel-intrinsics` · `--kernel-discharged-axioms` · `--differential-kernel` · `--differential-kernel-fuzz` · `--reflection-tower` · `--codegen-attestation`。

**ATS-V 區段**（6 個閘門）：`--arch-discharges` · `--arch-coverage` · `--arch-corpus` · `--counterfactual` · `--adjunctions` · `--yoneda`。

**框架 + 引用出處區段**（10 個閘門）：`--framework-axioms` · `--framework-conflicts` · `--framework-soundness` · `--foundation-profiles` · `--accessibility` · `--soundness-iou` · `--dependent-theorems <axiom>` · `--apply-graph` · `--bridge-discharge` · `--bridge-admits`。

**衛生 + 連貫性區段**（7 個閘門）：`--hygiene` · `--hygiene-strict` · `--coord` · `--coord-consistency` · `--coherent` · `--epsilon` · `--proof-honesty`。

**跨格式 + 匯出區段**（3 個閘門）：`--round-trip` · `--cross-format` · `--owl2-classify`。

**機械化 + 涵蓋率區段**（6 個閘門）：`--htt-roadmap` · `--ar-roadmap` · `--manifest-coverage` · `--mls-coverage` · `--verify-ladder` · `--ladder-monotonicity`。

**工具鏈區段**（2 個閘門）：`--proof-term-library` · `--signatures`。

**預編譯標準程式庫 + 註冊表區段**（5 個閘門）：
`--stdlib-layers`（對嵌入封存檔進行層級分類）·
`--proof-archive`（解碼封存檔的 `theorems` 資料表並逐一重新解析）·
`--cross-format-roundtrip`（針對每一個 `theorem` / `lemma` / `corollary` 執行逐定理往返測試）·
`--trust-extension-report`（逐規則的已證明／已承認快照）·
`--attribute-registry`（匯出編譯器所知的每一個屬性，包含目標與元數）。

**彙總器**：`--bundle` 會執行已組態的稽核閘門，並在 `target/audit-reports/bundle.json` 發布當次執行收據，附帶全新的執行 ID 與可執行檔雜湊。`checks_passed` 記錄執行狀態；`l4_load_bearing` 為 false。此彙總包不會將較早的各閘門報告載入作為證據，也不會認證每一條定理或驗證層級。請使用[原生證明重播](../tooling/native-proof-replay.md)進行精確執行的證書准入檢查。

關於述詞層級的形式化說明，請參見[健全性閘門](./soundness-gates.md)；關於各區段細節與 JSON 結構描述，請參見 [ATS-V → 稽核協定](../architecture-types/audit-protocol.md)。

---

## 功能清冊 {#feature-inventory}

本節各驗證元件摘要如下：

**驗證核心**

- **雙層分派**——`VerificationLevel` × `VerifyStrategy`，具備經機器檢查的策略表（`evaluate_attempt`）。漸進階梯中包含十三種策略。
- **精化型別 + 反射**——純粹的使用者述詞會被提升為求解器公理，包含對記錄欄位與協定方法的投影。
- **ADT 編碼**——每個變體對應原生的 SMT 資料型別，並具備快取種類重用機制。
- **立方 / HoTT 原語**——`PathTy`、`HComp`、`Transp`、`Glue` 作為具子項驗證的第一級核心規則。
- **策略 DSL**——區塊形式組合子、Quote/Unquote/GoalIntro 後設程式設計、cog 層級的策略套件註冊表（Project &gt; ImportedCog &gt; Stdlib 遮蔽順序），以及標準程式庫策略模組。
- **反例生命週期**——擷取 → 語法最小化（純函式、永遠啟用）→ 語意最小化（delta-debugging，於 Thorough/Certified 啟用）→ 修復建議。
- **觸發條件診斷**——對每一個量詞觸發條件執行 W502 / W503 / W504 結構驗證。

**可信邊界**

- **最小化證書檢查器**——封閉的 Π/Σ/單位元型別項；其權威性與更廣義的 `CoreTerm` 機制相互獨立。
- **NbE 比對**——採用共用語法與宇宙層級輔助常式的替代演算法。
- **SMT 證書封套**——`replay_smt_cert` 會在回傳 `Err(KernelError.UnsupportedSmtCertificate)` 之前驗證封套結構描述、後端、規則標籤與義務雜湊；求解器軌跡不會作為核心證明推導重播或採信。
- **基礎與反射清冊**——已宣告的需求與策略檢查，與一致性證明有所區隔。
- **分離邏輯與編譯器證明紀錄**——明確的橋接與保留性義務，各自附帶獨立的證據狀態。
- **`kernel_v0` 啟動語料庫**——Verum 側的規則描述，以及圍繞直接檢查器的資訊清單驅動包裝器。

**輸出**

- **匯出（`verum export`）**——支援 `typed-ir`（單檔案版本化有型別 AST）與 `owl2-fs`（OWL 2 本體）；在寫入任何輸出之前以結束代碼 `106` 拒絕外部證明輔助器格式（`lean`、`coq`、`agda`、`dedukti`、`metamath`）；參見[證明匯出](./proof-export.md)。
- **程式擷取**——透過 `@extract` / `@extract_witness` / `@extract_contract` 搭配用於原生繫結包裝器的 `realize="<fn>"` 指令，將構造性證明的 Curry-Howard 提升轉換為可執行程式碼（Verum / OCaml / Lean / Coq）。

**可觀測性**

- **義務層級效能剖析**——`--profile-obligation` 提供逐義務的耗時明細。
- **求解器診斷側通道**——`--dump-smt` / `--solver-protocol` / `--lsp-mode` 貫穿每一個求解器配接器。
- **`core.verify` 標準程式庫**——面向使用者的介面，鏡像編譯器的 `VerificationLevel` / `ProofAttempt` / `VerificationOutcome` / `CoherenceCert` / 證書封套型別。
- **SmtCertificate 封套（schema v1）**——`schema_version` 閘門、`verum_version` + `created_at` + 自由格式的 `metadata`，於重播時先進行機器檢查的結構描述驗證，再以 `UnsupportedSmtCertificate` 拒絕。
- **稽核閘門目錄**——八個區段共 51 個個別檢視閘門，加上記錄每次執行收據的 `--bundle` 彙總器（`l4_load_bearing: false`）與七個命令專屬修飾符。

## 延伸閱讀 {#see-also}

- [架構 → 可信核心](../architecture/trusted-kernel.md)（從硬體／ABI 視角檢視同一個核心）
- [架構 → SMT 整合](../architecture/smt-integration.md)（抽換後端的整合點）
- [語言 → 精化型別](../language/refinement-types.md)（表層語法）
- [工具鏈 → CLI](../tooling/cli.md)（`verum verify`、`verum audit`、`verum smt-stats`、`verum smt-info`）
