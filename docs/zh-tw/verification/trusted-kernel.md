---
sidebar_position: 4
title: 可信核心
description: "Verum 文件：可信核心。"
locale: "zh-tw"
canonicalId: "verification/trusted-kernel"
canonicalSha256: "cbc89a65ee4ff435"
slug: "/zh-tw/docs/verification/trusted-kernel"
---

# 可信核心 {#the-trusted-kernel}

Verum 在同一個 crate 中擁有一個小型的證明項檢查器，
以及更廣泛的驗證基礎設施。本頁說明這個最小憑證演算以及
圍繞它的稽核機制。一份獲接受的憑證會確立該進入點所檢查的
形式判斷，並受限於其實作與執行環境。

| 介面 | 角色 |
|---|---|
| `proof_checker` | 直接檢查封閉的相依型別與一般歸納憑證 |
| `proof_checker_nbe` | 針對相同片段的替代轉換與檢查演算法 |
| `kernel_v0` 與 `KernelRuleId` | 啟動描述、規則清單與宣告的元理論需求 |

[架構邊界](../architecture/trusted-kernel.md)將這些介面與更廣泛的
`CoreTerm` 演算及 SMT 證明區分開來。
[知識系統設定檔](./knowledge-systems.md)則說明了在
Noesis 中的可重現准入與使用方式。

---

## 快速開始 {#quick-start}

透過證明義務管線執行一個有界中點引理及對應的可執行函式：

```verum
/// Minimal checked lemma exercising the kernel-verifiable proof obligation pipeline.
lemma midpoint_in_bounds(lo: Int, hi: Int)
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures lo + (hi - lo) / 2 >= lo && lo + (hi - lo) / 2 <= hi
{
    proof by auto
}

fn midpoint(lo: Int, hi: Int) -> Int
    requires lo >= 0 && lo <= hi && hi <= 1_000_000
    ensures result >= lo && result <= hi
{
    lo + (hi - lo) / 2
}

fn main() {
    let m = midpoint(10, 30);
    assert_eq(m, 20);
    print(f"trusted-kernel midpoint(10, 30) = {m}");
}
```

## 1. 為何採用 LCF，且為何如此精簡 {#1-why-lcf-and-why-so-small}

證明項路徑遵循 LCF 風格系統與現代證明輔助工具所共有的
小型可信檢查器原則。證明的建構過程可能很複雜；
是否接受則由明確的檢查規則決定。

1. 固定的演算指定了項（term）、判斷（judgment）與轉換規則。
2. 策略（tactic）或其他產生器在該演算中提出項。
3. 檢查器會針對每個項所宣稱的完整型別進行驗證。

這個條件式論證相當精確：若這些檢查規則是健全的，且其實作與
執行環境保持了這些規則，則一個獲接受的項便會在所陳述的
假設下確立其形式判斷。此論證並不認證原始碼轉譯，也不會以
原生推導來取代求解器見證。更廣泛的 SMT 與登錄檔路徑具有額外的
信任相依性，詳見[核心邊界參考](../architecture/trusted-kernel.md)。

最小檢查器刻意僅支援比更廣泛編譯器更小的語言。這使其合約
更易於審查，但並不代表在體積或健全性上相對於其他證明輔助工具
具有優勢。精化、立方（cubical）、模態（modal）與 SMT 公理項
並不會僅因其實作共用 `verum_kernel` crate 而成為可准入的項目。

---

## 2. 層級 A — `kernel_v0`（Verum 端啟動，10 條規則） {#2-layer-a-kernelv0-verum-side-bootstrap-10-rules}

`kernel_v0` 是可信基礎檢查器的 **Verum 語言**鏡像。
它位於 `core/verify/kernel_v0/`，並包含：

- 一份標準的 10 條規則清單（`rules/` 目錄下每條規則
  對應一個 `.vr` 檔案）。
- `lemmas/` 目錄下的健全性引理（每個衍生結構引理對應一個
  檔案：`beta.vr`、`eta.vr`、`sub.vr`、`subst.vr`、`cartesian.vr`）。
- `judgment.vr` 中的逐規則判斷形式（與 `context.vr` 及
  `core_term.vr` 並列於頂層）。

這十條規則為：

| 檔案 | 規則 | 功能 |
|------|------|--------------|
| `rules/k_var.vr` | `K-Var` | 變數查詢 `Γ, x:A ⊢ x : A` |
| `rules/k_univ.vr` | `K-Univ` | 宇宙形成 `Γ ⊢ Universe(n) : Universe(n+1)` |
| `rules/k_pi_form.vr` | `K-Pi-Form` | Π 型別形成 `Γ ⊢ A : U`, `Γ, x:A ⊢ B : U` ⊢ `Π x:A.B : U` |
| `rules/k_lam_intro.vr` | `K-Lam-Intro` | λ 抽象導入 |
| `rules/k_app_elim.vr` | `K-App-Elim` | 函式應用消去 |
| `rules/k_sub.vr` | `K-Sub` | 宇宙累積性（cumulativity） |
| `rules/k_beta.vr` | `K-Beta` | β 轉換 `(λx:A. b) a ↝ b[x ↦ a]` |
| `rules/k_eta.vr` | `K-Eta` | η 等價 `λx. f x ≡ f` |
| `rules/k_pos.vr` | `K-Pos` | 嚴格正性（Berardi 1998） |
| `rules/k_fwax.vr` | `K-FwAx` | 框架公理准入 |

原始碼模型透過 `core_term` 公開原始物件語言項。`judgment` 模組
擁有 `Derivation` 的私有承載資料（payload）。規則函式在
建構結果之前會先檢查前提的上下文與型別。請對其項為型別的
推導使用 `extend_context`。變數查詢會將儲存的繫結子型別
提升（lift）至目前的上下文中。當下一個宇宙層級超過 `Int.MAX`
時，宇宙導入會回傳 `None`。函式應用會將引數置換至對應域
（codomain）中的繫結子，並拒絕無法表示的索引。轉換會針對
原始推導所攜帶的型別重播有向見證步驟。

`term_of` 與 `type_of` 會回傳可選值（optional value）。正性見證
描述的是一個建構子宣告，既沒有項也沒有型別。前向公理具有
宣告的型別，並需要一個封閉且綁定至上下文的授權。原始碼程式庫
並未為這類授權提供公開的簽發者。原生證明檢查器與清單稽核
提供了獨立於這些原始碼模組型別檢查之外的證據。

稽核閘道 `verum audit --kernel-v0-roster` 會遍歷清單並確認
每條規則都有對應的 `.vr` 檔案。清單與檔案系統之間的落差會導致
建置失敗。

`kernel_v0` 是刻意以 Verum 原始碼撰寫，而非宿主實作語言。
在 `core/verify/kernel_v0/` 下撰寫的清單會由 `KernelV0Kernel`
消耗——這是[差異化核心閘道](./two-kernel-architecture.md)中由
清單支援的包裝器插槽。該插槽錨定了結構型別檢查、清單稽核潔淨度、
元健全性足跡以及逐規則嚴格內建函式分派；未來的修訂版還可
進一步將 Verum 清單本身編譯成自託管（self-hosted）檢查器。

---

## 3. 層級 B — `proof_checker`（可信基礎） {#3-layer-b-proofchecker-the-trusted-base}

可信基礎位於 `proof_checker` 模組中，實作了一個擴充的構造演算
（Calculus of Constructions）：相依函式（Π）、相依對偶（Σ）、
內涵式等式型別（Id）、一階歸納型別與透明區域定義，並具備
宇宙多型層級運算式。

檢查規則如下：

| # | 規則 | 簽章（非正式） |
|---|------|---------------------|
| 1 | T-Var | `Γ, x:A ⊢ x : A` |
| 2 | T-Univ | `Γ ⊢ Universe(l) : Universe(succ l)` |
| 3 | T-Pi-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Π x:A.B : U_max(i,j)` |
| 4 | T-Lam-Intro | `Γ, x:A ⊢ t : B` ⟹ `Γ ⊢ λx:A.t : Π x:A.B` |
| 5 | T-App-Elim | `Γ ⊢ f : Π x:A.B`, `Γ ⊢ a : A` ⟹ `Γ ⊢ f a : B[x ↦ a]` |
| 6 | T-Sigma-Form | `Γ ⊢ A : U_i`, `Γ, x:A ⊢ B : U_j` ⟹ `Γ ⊢ Σ x:A.B : U_max(i,j)` |
| 7 | T-Pair-Intro | `Γ ⊢ a : A`, `Γ ⊢ b : B[x ↦ a]` ⟹ `Γ ⊢ (a, b) : Σ x:A.B` |
| 8 | T-Fst-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ fst p : A` |
| 9 | T-Snd-Elim | `Γ ⊢ p : Σ x:A.B` ⟹ `Γ ⊢ snd p : B[x ↦ fst p]` |
| 10 | T-Id-Form | `Γ ⊢ A : U_i`, `Γ ⊢ a, b : A` ⟹ `Γ ⊢ Id(A, a, b) : U_i` |
| 11 | T-Refl-Intro | `Γ ⊢ a : A` ⟹ `Γ ⊢ refl a : Id(A, a, a)` |
| 12 | T-J-Elim | `Γ ⊢ P : Π_:A. U_i`, `Γ ⊢ h : P a`, `Γ ⊢ p : Id(A, a, b)` ⟹ `Γ ⊢ J(P, h, p) : P b` |
| 13 | T-Conv | `Γ ⊢ t : A`, `A ≡ B` ⟹ `Γ ⊢ t : B` |
| 14 | T-Data | 索引域與建構子欄位皆良構（well formed）；欄位位於宣告的宇宙之內；遞迴與結果索引根據索引望遠鏡（index telescope）進行檢查 |
| 15 | T-Construct | 建構子屬於完整宣告；其引數根據相依欄位進行檢查，並決定結果索引 |
| 16 | T-Induct | 動機（motive）涵蓋所有索引與受索引值；每個分支根據其產生的望遠鏡進行檢查，包括遞迴索引的假設 |
| 17 | T-Let | 檢查值，然後在該透明定義位於作用域內的情況下檢查主體 |

定義等價（T-Conv）檢查 `α + β + η + level-eq + ι`，
其中 `ι` 為路徑歸納的 β 規則 `J(_, h, refl) → h` 以及
β 投影 `fst(a, _) → a` / `snd(_, b) → b`。一般歸納會在建構子處
化簡，僅在宣告的遞迴欄位插入遞迴呼叫。區域定義透過捕捉安全
（capture-safe）的置換展開。相依對偶 η 在其已檢查的共同型別下
將 `(fst(p), snd(p))` 視為等同於 `p`；它不會將交換或重複的分量
視為等同。

`Term` 語言包含下列變體：

| 變體 | 攜帶內容 | 角色 |
|---|---|---|
| `Var(i)` | de-Bruijn 索引 `i` | 繫結變數查詢 |
| `Universe(l)` | 層級運算式 `l` | 宇宙；位於 `Universe(succ l)` 中 |
| `Pi(A, B)` | 定義域 + 對應域 | 相依函式型別 `Π x:A. B` |
| `Lam(A, b)` | 附帶型別註記的主體 | 有型別的 λ 抽象 |
| `App(f, x)` | 函式 + 引數 | 函式應用 |
| `Sigma(A, B)` | 定義域 + 對應域 | 相依對偶型別 `Σ x:A. B` |
| `Pair(a, b)` | 兩個分量 | 對偶建構子 `(a, b)` |
| `Fst(p)` | 該對偶 | 第一投影 |
| `Snd(p)` | 該對偶 | 第二投影 |
| `Id { ty, lhs, rhs }` | 載體 + 端點 | 等式型別 `Id(A, a, b)` |
| `Refl(value)` | 該值 | 自反性證明 `refl a` |
| `J { motive, base, scrutinee }` | 述詞 + 基底案例 + 路徑 | 依端點相依的等式傳輸 |
| `IdElim { motive, base, scrutinee }` | 路徑相依動機 + 基底案例 + 路徑 | 基於基底的等式歸納（`motive(b, scrutinee)`） |
| `Data { name, level, indices, constructors }` | 完整宣告與索引望遠鏡 | 受索引的資料型別身分 |
| `Construct { data, constructor, args }` | 宣告 + 建構子索引 + 欄位 | 所屬建構子應用 |
| `Induct { scrutinee, motive, cases }` | 值 + 結果族 + 分支 | 一般相依歸納 |
| `Let { value, body }` | 已檢查的值 + 繫結索引零的主體 | 透明區域定義 |

資料型別身分包含完整宣告，而不僅是其名稱。建構子欄位為
`Value(type)`、`Dependent(type)`、`Recursive` 或 `RecursiveAt(indices)`。
`Value` 型別使用周圍的上下文；`Dependent` 型別另外可看到每個
前置欄位的繫結子，其中最近的欄位位於索引零。`Recursive` 表示
相同的無索引宣告；`RecursiveAt` 將外圍族應用於前置欄位上下文
中的索引。每個建構子也會在其所有欄位的上下文中提供其結果索引。
索引域可相依於較早的索引。建構過程會檢查每個引數，並從這些索引
推導出結果；它不會信任宣稱的結果索引。所有欄位型別在宣告的宇宙
內都必須是良構的。分支依宣告順序繫結每個欄位，並在欄位為遞迴時
緊接著繫結其歸納假設。後續的相依欄位參考的是欄位值，而非插入的
假設。這種表示法透過建構本身檢查正性，且不允許前向名稱別名。

透明區域定義會保留其已檢查的型別。重複使用定義時，會先針對該型別
檢查轉換，再考慮其主體；預期的相依對偶族仍可能要求檢查原始導入。
置換檢查器會將無環定義及其型別共用並保留在其原始的繫結子框架
（binder frame）中。弱首歸約（weak-head reduction）僅在需要定義
的值時才展開定義；轉換會追蹤每個額外的望遠鏡繫結子。這可避免將
整個證明程式庫展開到每個使用點，同時保留詞法作用域與現有的化簡
預算。正規化檢查器僅擷取被參考的環境插槽，保留區域望遠鏡繫結子。
Lambda 推論依序檢查每個定義域，並對最終的相依簽章進行一次正規化，
避免在每個外圍繫結子處重複正規化。

原生准入會將輸入大小、邏輯節點與繫結子深度與實體 JSON 巢狀結構
分開限制。隔離的工作程序也會強制執行 CPU 與實際經過時間
（wall-clock）預算，以及記憶體終止閾值。超出任何資源預算皆屬
不確定性拒絕，絕不會成為獲接受的證明或反例。

### 3.0 宇宙多型 — 層級運算式 {#3-0-universe-polymorphism-level-expressions}

宇宙並非扁平的 32 位元階梯；其載體是一個支援宇宙多型架構的
結構化 `Level` 運算式。層級具有下列形式：

- **`Concrete(n)`** — 針對某個自然數 `n` 的封閉層級 `Type@n`。
- **`Var(u)`** — 層級變數 `Type@u`，由多型架構使用。
- **`Succ(l)`** — 後繼層級 `l + 1`。
- **`Max(a, b)`** — 兩個層級的並（join）`max(a, b)`。
- **`Offset(l, n)`** — 精確加法 `l + n`，以緊湊方式儲存，
  而非為每個單位配置一個後繼節點。

層級上的等式使用後繼與極大值的代數正規化。其值能納入具體載體的
封閉運算式可化簡為 `Concrete` 層級。超出該載體的後繼必須保留其
精確的符號結構；將其飽和截斷為最大具體層級會導致不同宇宙被視為
相同。直接檢查器與 NbE 檢查器共用此層級代數，因此僅比較兩者無法
偵測出其中的每一個缺陷。獨立的 Lean 參考檢查器也會解碼並正規化
緊湊的 `Offset` 運算式。其重播控制組涵蓋大位移與巢狀位移、
共同前綴因式分解、具體溢位與變更的層級邊界。兩個連線格式解碼器
都會拒絕超出範圍的整數欄位與歧義的建構子物件。緊湊表示法避免了
與數值位移成正比的工作量；對於符號上不同的運算式，等式檢查仍
保持保守。

具體宇宙推論仍可能拒絕無法由其有界 API 表示的後繼。精確的符號
正規化並未對任意大的層級建立完備性，也不會消除資源限制。解碼器
接受舊版數值層級與受支援的結構化形式。未實作 `Offset` 的使用端
必須拒絕該建構子；絕不可將其重新解讀為飽和的具體層級。檢查器與
憑證格式身分屬於驗證設定檔的一部分。

多型架構 `λ(A : Type@u). λ(x : A). x` 會針對每個層級變數 `u`
通過型別檢查成為 `Π(A : Type@u). Π(_ : A). A` ——
核心永遠不需要具現化 `u`。

已達最大飽和的 `Concrete(MAX)` 沒有可表示的具體後繼，因此
`Universe(Concrete(MAX))` 會以 `UniverseOverflow` 遭到拒絕，
而非繞回至 `Universe(Concrete(0))`，藉此維持嚴格的宇宙分層。

核心公開雙向 API：`infer` 在上下文中合成項的型別；`check`
驗證項是否具有給定型別。兩者共同實作了十七條規則的完整型別檢查
紀律。

### 3.1 此層級「不」負責的工作 {#3-1-what-this-layer-does-not-do}

這是一項刻意為之的範圍限制。可信基礎**不**負責：

- 對精化型別進行型別檢查（`Int { p }` 需要 SMT —— 由更廣泛的
  基礎設施處理，而非可信基礎）。
- 判定超出已實作轉換規則的任意命題或等式。
- 對立方（cubical）原語（HComp / Transp / Glue）進行型別檢查 ——
  這些透過更廣泛核心的規則集疊加在可信基礎之上。
- 審查以 `@framework` 引註的公理（那些是套用圖（apply-graph）
  稽核所處理的葉節點）。
- 相互遞迴資料型別，以及巢狀或函式值的遞迴欄位。一階資料型別與
  受索引族（包括長度索引向量）皆可直接支援。
  `kernel_v0` 公理不會擴充 `proof_checker::Term`。

這項權衡是刻意為之。較寬廣的核心能直接接納更多程式；較窄的核心
則使*審查者必須稽核的表面*更小。Verum 透過納入 Π / Σ / Id 與
一階結構歸納來平衡這項取捨。立方操作、精化以及更豐富的資料型別
簽章仍與此可攜式憑證片段保持分離。無論是規則清單或稽核標籤，
都無法補足缺失的證據。

### 3.1a 可信基礎中的衍生建構 {#3-1a-derived-constructions-in-the-trusted-base}

在 Π / Σ / Id 皆可由核心檢查的情況下，無需新增任何規則即可推導出
下列建構：

- **合取（Conjunction）**作為 `Σ x:A. B`（非相依 Σ）
- **存在量詞（Existential）**作為 `Σ x:A. P x`（相依 Σ）
- 等式的**對稱性**：給定 `p : Id(A, a, b)`，`J(λx. Id(A, x, a), refl_a, p)`
  具有型別 `Id(A, b, a)`
- **遞移性**作為巢狀 `J`
- 沿著路徑的**傳輸（Transport）**：`J(λx. P x, h, p)` 將 `h : P a`
  攜帶至型別為 `P b` 的值
- `f` 的**同餘性（Congruence）**：動機 `λx. Id(B, f(a), f(x))` 在
  `refl_(f(a))` 處由 `J` 解除

只要使用者命名這些推導，它們就會接受核心檢查；可信基礎不需要在
語法上辨識它們。

函式外延性（Function extensionality）是一個獨立且明確選定的基礎。
[`verum-native-funext/1` 設定檔](/zh-tw/docs/tooling/native-proof-replay#function-extensionality)
會在建構相依函式的等式之前檢查全稱逐點證明。預設的內涵設定檔與
`Certificate::verify` 會拒絕該額外規則。其證明項保持不透明；
它不會引入等式反射（equality reflection）或證明無關性（proof irrelevance）。

### 3.2 此層級的 `Certificate` 生命週期 {#3-2-the-certificate-lifecycle-at-this-layer}

`Certificate` 是可信基礎所消耗的結構化見證 —— 一組對偶
`(term, claimed_type)`，其中 `term` 是證明項，而 `claimed_type`
是宣稱該項所棲居（inhabit）的型別。

`verum check-proof file.vproof` 會對封閉的 JSON 憑證呼叫
`Certificate::verify`。其 `metadata` 僅供診斷之用，並非額外
公理的來源。`verum audit --proof-term-library` 會演練已簽入的
憑證集合，包括拒絕控制組。

原始碼繁飾（elaboration）是較窄的介面。`from_theorem_decl` 會拒絕
泛型／值參數與 `requires` 子句；`from_fn_decl` 與 `from_refined_type`
會拒絕其原始碼形式。這保留了明確的形式目標建構與證明項檢查能力，
同時不宣稱忠實的 AST 轉譯。請參閱[原始碼至目標邊界](./knowledge-systems.md#source-to-goal-boundary)。

`verum audit --kernel-recheck` 則是另一條路徑：它會掃描專案模組並
針對選定的精化、宇宙與一致性檢查呼叫更廣泛的 `KernelRecheck`
外觀（façade）。這並不代表這些模組中的每一個定理都被轉譯至此最小
演算。請檢視略過的檔案以及每份報告中標明的實際檢查器。

---

## 4. 層級 C — `KernelRuleId` 稽核登錄檔（7 條規則） {#4-layer-c-kernelruleid-audit-registry-7-rules}

第三層**不是**一個檢查器 —— 它是一個用於列舉元健全性足跡的
**稽核登錄檔**。它位於 `zfc_self_recognition` 模組中。
七條標準規則各自攜帶一個明確的 ZFC + 不可達基數（inaccessible）分解：

| 標籤 | 用途 |
|---|---|
| `K-Refine` | 深度嚴格概括（depth-strict comprehension） |
| `K-Univ` | 宇宙一致性 |
| `K-Pos` | 嚴格正性（Berardi 1998） |
| `K-Norm` | 強正規化 |
| `K-FwAx` | 框架公理准入（僅限 Prop） |
| `K-Adj-Unit` | α ⊣ ε 單位等式（Diakrisis 108.T） |
| `K-Adj-Counit` | α ⊣ ε 餘單位等式 |

每條規則的 `required_meta_theory()` 會回傳該規則所依賴的宣告
ZFC 公理（取自 `ZfcAxiom::full_list()` 中的 9 條公理）加上不可達
基數（取自 `InaccessibleLevel = { Kappa1, Kappa2 }`）：

| 規則 | ZFC 公理 | 不可達基數 | 引文 |
|------|-----------|---------------|----------|
| K-Refine | Separation, Replacement, Foundation | — | 概括公理上的深度分層（Yanofsky 2003） |
| K-Univ | Replacement, Pairing, Union, PowerSet | κ_1 + κ_2 | Grothendieck 宇宙模型：κ_1 ⇒ Type_1，κ_2 ⇒ Type_2（∞-範疇分類器的宿主） |
| K-Pos | Foundation, Separation | — | Berardi 1998：非正遞迴 ⇒ ⊥；阻斷證明使用 ∈-歸納（Foundation） |
| K-Norm | Foundation, Replacement, Separation | κ_1 | Huber 2019 + K-FwAx 邊界條件；超限 SN 模型位於 U_κ_1 中 |
| K-FwAx | Pairing, Union, Separation | — | 僅限 Prop 准入；Pairing+Union 建構公理集合，Separation 閘控主體型別 |
| K-Adj-Unit | Replacement, Pairing, Union | κ_1 | α ⊣ ε 單位（Diakrisis 108.T）；(∞,1)-範疇伴隨於 U_κ_1 中建模 |
| K-Adj-Counit | Replacement, Pairing, Union | κ_1 | α ⊣ ε 餘單位（Diakrisis 108.T）；與 Unit 相同的伴隨形狀 |

將全部七條規則取聯集後，核心會觸及 **9 條 ZFC 公理中的 6 條**
—— Pairing、Union、Separation、Replacement、Foundation、PowerSet
—— 再加上 **2 個強不可達基數**（κ_1 與 κ_2）。Extensionality、
Infinity 與 Choice 未被任何目前的核心規則使用。因此這七條規則的
聯集是標準「ZFC + 2 個不可達基數」基礎的嚴格子集，這正是使得
元健全性判定（見 [§4.1](#4-1-the-kernel-meta-soundness-predicate)）
得以成立的原因。

### 4.1 核心元健全性述詞 {#4-1-the-kernel-meta-soundness-predicate}

`zfc_self_recognition` 公開了一個 `kernel_meta_soundness_holds()`
述詞，會遍歷每條核心規則的 `required_meta_theory()`，並確認每項
需求皆**受限於** ZFC + 2 個不可達基數之內（集合包含，而非相等）。
完整的九條公理加上兩個不可達基數基礎是核心承諾的餘裕上限；
實際的六條公理加上兩個不可達基數足跡則是稽核累加器所回報的結果。

這是對宣告需求表的原則檢查。它並不從該表推導出正規化、一致性或
語意健全性。實作將其作為[反射塔](./reflection-tower.md) `REF^0`
階段的基礎稽核條件。[MSFS Theorem 9.6 / 8.2 / 5.1](./reflection-tower.md)
層級則將其延伸至更高階段。

---

## 5. 多核心差異化層級 {#5-the-multi-kernel-differential-layer}

層級 B 在 `proof_checker_nbe` 中有一個替代演算法，在 `KernelV0Kernel`
中則有一個基於清單的包裝器。後者會先呼叫 `Certificate::verify`，
接著檢查啟動宣告與原則。因此它共用直接檢查器的項判定，並非置換或
轉換的獨立第三個實作。直接實作與 NbE 實作也共用 `Term`、`Level`
與錯誤表示法；獨立性屬於演算法層級，並有明確界定的範圍。

差異化層級在[三核心架構](./two-kernel-architecture.md)中有詳細說明。
概覽如下：

- `verum audit --differential-kernel` —— 將標準憑證測試組
  （`verum_kernel::canonical_battery::canonical_battery()`，由
  `CanonicalCert::accept` / `CanonicalCert::reject` 條目建構）
  透過所有三個核心執行。
- `verum audit --differential-kernel-fuzz` —— 每次疊代在一組
  模糊測試種子清單（標準測試組的接受路徑憑證加上一個 K-組合子
  較深層種子；見 `verum_kernel::differential_fuzz::seed_certificates`）
  上串接 1–3 個變異操作，透過貪婪的單元素移除法自動將任何分歧
  縮減至最小失敗案例，並呈現逐變異、逐種子與鏈長的涵蓋率檢測資料。
  請參閱[性質模糊測試](../architecture/property-fuzz.md)。
- `verum audit --differential-lean-checker` —— 將相同的標準測試組
  透過 Rust 核心與 Lean ReferenceChecker 執行檔執行；斷言逐一判定
  的結果一致。
- 系統登錄了一個*合成永遠接受*插槽作為活性錨點：差異化檢查是
  非空洞的，因為該合成插槽在被拒絕的憑證上*理應*與真實核心產生
  分歧。

在受測試片段上達成一致是實用的迴歸證據。這並不排除共通缺陷，
也未建立對所有輸入的完備性。

---

## 6. 核心登錄檔模式 {#6-the-kernel-registry-pattern}

三個規則層級、差異化層級以及未來的 Verum 自託管核心透過
**核心登錄檔**（`kernel_registry` 模組）協同運作。登錄檔公開了
統一的 `KernelChecker` 特徵（trait）（`name()` + `description()`
+ `verify(cert) -> Result<(), CheckError>`），使稽核管線無需區分
每個核心的身分即可查詢所有已登錄的核心。

各核心的判定結果為 `Result<(), CheckError>`（接受 = `Ok`，
拒絕 = 帶有具型別 `CheckError` 的 `Err`）。差異化閘道會呼叫
`KernelRegistry::verify_all(cert)`，回傳
`MultiVerdict { outcomes: Vec<KernelOutcome>, agreement: AgreementVerdict }`，
其中 `AgreementVerdict` 包含四個變體：`Unanimous`（所有核心皆接受）、
`UnanimousReject`（所有核心皆拒絕）、
`Disagreement { accepting, rejecting }`（核心之間意見分歧），或
`Incomplete`（無完整的一致決議）。
意見分歧是一個調查訊號。它可能揭露實作錯誤、原則不符或不同的
完成限制；報告必須保留該原因，而非將所有非接受結果一概併入「為假」。

因此，新增核心屬於增量擴充 —— 當（例如）Verum 自託管核心變得
可執行時，稽核管線無需變更；只需變更登錄檔的註冊即可。

---

## 7. 框架公理層級 {#7-the-framework-axiom-layer}

框架公理宣告會將假設與來源關聯起來。`verum audit --framework-axioms`
指令會掃描專案宣告並回報其框架歸屬。其涵蓋範圍僅限於所掃描的
輸入；完整的遞移相依性涵蓋範圍必須另外檢查。

引文可以識別另一個語料庫中的定理，但本身並不提供該定理的形式證明，
也不提供轉譯至 Verum 演算的解釋。使用端應同時保留引文與證據種類。
最小憑證語言沒有框架公理建構子；假設必須在其形式陳述中明確寫出，
或改用另一個設定檔。

---

## 8. 程式碼生成證明層級 {#8-the-codegen-attestation-layer}

關於原始碼層級程式的證明，與關於其編譯後二進位檔保留相同行為的
證明，屬於不同的義務。`codegen_attestation` 記錄了編譯器通道及其
宣告的模擬不變量。其 `DischargeStatus` 區分結構性證明、框架歸屬、
已具名的未完成義務與無證明。

提及 CompCert 或 Vellvm 並不會為 Verum 的實作具現化它們的結果。
一個完整的行為保留宣稱需要實際的原始碼／目標碼語意、已實作的轉換，
以及連結兩者的已檢查模擬定理。稽核原則可以接受已引註的狀態；
知識系統使用端必須將其與本機重播的證明區分開來。

---

## 9. 信任委派摘要 {#9-the-trust-delegation-summary}

封閉的最小憑證是針對已實作的演算、其解碼器與執行環境進行檢查。
其形式陳述也必須符合預期的宣稱。這些是該特定路徑的相依性；
MSFS 分類結果與框架參考書目並不會僅因出現在 crate 的其他位置而
成為額外的證明前提。

更廣泛的驗證路徑會保留各自登錄的假設與求解器／轉譯相依性。
真正的要求是明確的來源追蹤（provenance），而非由所有路徑共用的
泛用「已驗證」標籤。對應的收據合約請參閱
[Noesis 整合設定檔](./knowledge-systems.md)。

---

## 10. 交叉參考 {#10-cross-references}

- [三核心架構](./two-kernel-architecture.md) —— 針對
  `proof_checker_nbe` 執行層級 B 的差異化層級。
- [反射塔](./reflection-tower.md) —— 位於層級 C 之上的
  MSFS 基礎元健全性層級。
- [框架公理](./framework-axioms.md) —— 引文清冊。
- [健全性閘道](./soundness-gates.md) —— 每個稽核閘道的
  述詞層級形式化。
- [稽核協定](../architecture-types/audit-protocol.md) ——
  完整的 52 道稽核閘道目錄（加上 `--no-coord` 與 `--docker` 修飾旗標；
  於 `AuditGateRegistry::with_builtin_gates` 中註冊了 28 個內建
  `AuditGate` 特徵實作）。
- [架構 → 可信核心](../architecture/trusted-kernel.md) ——
  區隔的演算、求解器與假設邊界。
- [架構 → SMT 整合](../architecture/smt-integration.md) ——
  用於替換後端的整合點。
