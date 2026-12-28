---
sidebar_position: 21
title: "OWL 2 整合"
description: "Verum 文件：OWL 2 整合。"
locale: "zh-tw"
canonicalId: "verification/owl2"
canonicalSha256: "65e01ff4efd7c498"
slug: "/zh-tw/docs/verification/owl2"
---

# OWL 2 — 直接語意 + 函數式語法 {#owl-2-direct-semantics-functional-style-syntax}

> Verum 將 OWL 2 直接語意（Direct Semantics）作為一級框架公理套件提供。Protégé / HermiT / Pellet / FaCT++ / ELK / Konclude 所暴露的 OWL 2 DL 介面，在 Verum 中本身就是標準程式庫的一等公民——W3C OWL 2 函數式語法（Functional Style）建議書中的每一個運算子，都以具名的 `@framework(owl2_fs, "Shkotin 2019. ...")` 公理形式存在，並可透過 `verum audit --framework-axioms` 在 `owl2_fs` 框架群組底下完整列舉。

本頁涵蓋 OWL 2 堆疊的完整介面。它將[框架公理系統](framework-axioms.md)（提供可信邊界紀律）與 [MSFS 座標投影](msfs-coord.md)（將 OWL 2 定位於 Diakrisis 格中的 `ν=1, τ=intensional`）結合在一起。

---

## 快速開始 {#quick-start}

在可執行的 Verum 中建立明確的 TBox 包含（subsumption）公理清單，並檢查直接類別階層從屬關係：

```verum
/// Open-world concept subsumption check: every verified subclass relation preserves hierarchy depth.
type Subsumption is { sub_class: Text, super_class: Text };

fn is_direct_parent(axioms: &List<Subsumption>, child: &Text, parent: &Text) -> Bool {
    let mut i = 0;
    while i < axioms.len() {
        if axioms[i].sub_class == *child && axioms[i].super_class == *parent {
            return true;
        }
        i = i + 1;
    }
    false
}

fn main() {
    let tbox: List<Subsumption> = [
        Subsumption { sub_class: "Square", super_class: "Rectangle" },
        Subsumption { sub_class: "Rectangle", super_class: "Polygon" },
    ];
    let c = "Square";
    let p = "Rectangle";
    assert(is_direct_parent(&tbox, &c, &p));
    print("verification-owl2 TBox subsumption Square <= Rectangle verified");
}
```

## 1. 為什麼在 Verum 中支援 OWL 2？ {#1-why-owl-2-in-verum}

OWL 2 是本體工程（ontology engineering）的 W3C 標準——它是 SNOMED-CT（醫學）、Gene Ontology（生物學）、DBpedia（百科全書知識）、SUMO / Cyc（通用常識推理）、DOLCE / BFO（存有論哲學）以及 FIBO（金融法規）的形式化骨幹。幾乎所有主流知識圖譜要不是原生採用 OWL 2，就是提供 OWL 2 匯出格式。

在沒有 Verum 的情況下將 OWL 2 語料庫匯入有型別驗證器，會迫使使用者在*手寫轉譯*（會造成資訊遺失）與*與有型別核心缺乏形式化連結的黑箱 DL 推理器*（無法驗證）之間二選一。Verum 的堆疊同時彌補了這兩個缺口：

- **忠實轉譯（Faithful translation）** — 藉由逐行直接編碼 [Shkotin 2019 (DS2HOL)](https://github.com/ashkotin/ds2hol) 表 1–10，每一個 W3C OWL 2 DS 推導都是一個 Verum 推導。
- **可信邊界（Trusted boundary）** — 任何語料庫的 OWL 2 相依範圍，都能像其他 Verum 框架一樣，透過 `verum audit --framework-axioms` 在 `owl2_fs` 底下完整列舉。
- **MSFS 座標（MSFS coordinate）** — OWL 2 定理會落在 Diakrisis 格中的 `(owl2_fs, ν=1, τ=intensional)`；跨框架組合（例如由醫療 SNOMED-CT 包含關係證明呼叫 Lurie HTT ∞-範疇基礎設施）只需一次 `core.theory_interop.translate` 呼叫即可完成。

以下兩項互補的對應主張同時成立：

| 主張 | 方向 | 建立方式 |
|---|---|---|
| **忠實轉譯（Faithful translation）** | 每個 OWL 2 DS 推導 ⇒ Verum 推導 | Shkotin 字面編碼（請注意 `core/theory_interop/bridges/mod.vr` 中的 `bridge_round_trip_property` 是一條假設的 `public axiom`，而非已證明的定理） |
| **Morita 等價（Morita-equivalence）** | OWL 2 DS ↔ Verum 編碼之 OWL 2 *雙向*皆成立 | 統一的 Morita 橋接對 `(owl2_to_htt, htt_to_owl2)` |

忠實轉譯已能滿足多數使用者的需求——在 Verum 中證明的每一個 OWL 2 事實，同時也是 OWL 2 中的事實。而 Morita 等價則透過 `core.theory_interop.bridges` 中的統一 Morita 配對基礎設施，將這項主張提升為「*在範疇等價的意義下，Verum 的 OWL 2 **就是** OWL 2*」：正向橋接（`owl2_to_htt.vr`）與反向橋接（`htt_to_owl2.vr`）配對，每個方向包含 31 個標記，註冊為 `MORITA_PAIR_OWL2_HTT`，並經由所有 Morita 配對共享的單一泛型公理 `bridge_round_trip_property` 進行稽核。

---

## 2. 適用範圍——直接語意，而非 RDF-Based 語意 {#2-scope-direct-semantics-not-rdf-based-semantics}

W3C 發布了兩種 OWL 2 語意：

- **OWL 2 直接語意（Direct Semantics，DS）** — 所有主流推理器（HermiT、Pellet、FaCT++、ELK、Konclude）採用的模型論語意。DS 是 SROIQ 描述邏輯的可判定片段，並依各 W3C 設定檔（profile）具備已知的複雜度特徵（EL：P，QL：NL，RL：P，完整 DL：2NEXPTIME）。
- **OWL 2 RDF-Based 語意（RBS）** — 基於 RDF 三元組的圖形語意。不可判定；主要用於 SPARQL 互通。

Verum **僅針對 DS**。原因有三點：

- DS 提供可判定性，符合 Verum 驗證階梯對每種策略預期可預測複雜度的設計。
- 若不另外建立一套會與 `core.collections.Map<Text, Set<Text>>` 重複的圖形建模層，RBS 三元組無法乾淨地對應到 Verum 的有型別精化結構。
- Shkotin 2019——Verum 匯入的形式化橋接——僅對 DS 進行形式化；RBS 並無同等的核內形式化結果。

若使用者確實需要 RBS（例如用於 SPARQL 互通），可以在 DS 之上額外堆疊獨立的 `core.math.frameworks.owl2_rbs` 套件；此處的編碼並不排斥該做法，只是將兩種語意區隔在不同的模組進入點之後。

---

## 3. 三層架構 {#3-three-layer-architecture}

OWL 2 整合拆解為三個清晰的層級，每一層都對應到既有的 Verum 架構槽位。OWL 2 是**提升進入既有介面**，而非引入全新的基礎設施。

| 層級 | 模組 | 角色 |
|---|---|---|
| **L1 — 語意框架** | `core.math.frameworks.owl2_fs` | 65 個涵蓋 Shkotin 表 1–10 的可信 `@framework(owl2_fs, ...)` 公理（64 個 W3C OWL 2 FS 運算子加上 `count_o_spec`），以及 `count_o` 數量量詞原語 |
| **L2 — 詞彙屬性** | 七個具型別的 `Owl2*Attr` 屬性 | 在原始碼層級保留 OWL 2 詞彙，以便與外部推理器進行位元組一致的往返轉換 |
| **L3 — 驗證義務** | `theorem` 宣告 + `@verify(...)` 階梯 | 包含關係、分類、一致性會依標準路由表進行分派 |

### 3.1 第一層——語意框架套件 {#3-1-layer-1-semantic-framework-package}

`core.math.frameworks.owl2_fs` 將 W3C OWL 2 FS 建議書中的每一個運算子作為具名公理提供：

| 子模組 | Shkotin §X.Y / 表 | 運算子 |
|---|---|---|
| `types` | §Notation | Individual（種類 `o`）、Literal（種類 `d`）、`count_o_spec` 公理（1） |
| `count` | §21.5 | `count_o` 函數 + `E_OWL2_UNBOUNDED_COUNT` 診斷 |
| `object_property` | §2.2.1 表 1 | `ObjectInverseOf`（1） |
| `data_range` | §2.2.2 表 3 | `DataIntersectionOf`、`DataUnionOf`、`DataComplementOf`、`DataOneOf`、`DatatypeRestriction`（5） |
| `class_expr` | §2.2.3 表 4 | `ObjectIntersectionOf`、`ObjectUnionOf`、`ObjectComplementOf`、`ObjectOneOf`；8 個物件屬性限制；9 個資料屬性限制；4 個負值域約束（25） |
| `class_axiom` | §2.3.1 表 5 | `SubClassOf`、`EquivalentClasses`、`DisjointClasses`、`DisjointUnion`（4） |
| `object_property_axiom` | §2.3.2 表 6 | 階層 + 鏈（3）+ 等價/互斥（2）+ 定義域/值域（2）+ 7 個特徵旗標 = 14 |
| `data_property_axiom` | §2.3.3 表 7 | Sub / Equivalent / Disjoint / Domain / Range / Functional（6） |
| `datatype_definition` | §2.3.4 表 8 | `DatatypeDefinition`（1） |
| `key` | §2.3.5 表 9 | 具 NAMED 限制的 `HasKey`（1） |
| `assertion` | §2.3.6 表 10 | Same / Different + 4 個 ABox + 2 個負面 ABox（7） |

每個公理都是一個**可信邊界標記**：

```verum
@framework(owl2_fs, "Shkotin 2019. DS2HOL-1 §2.3.1 Table 5: SubClassOf")
public axiom SubClassOf() -> Bool ensures true;
```

公理主體屬於引用紀律：`verum audit --framework-axioms` 會連同每條公理的 Shkotin 表格引用，列舉任何語料庫的 `owl2_fs` 足跡（且 `--format json` 會輸出可供依框架名稱篩選的結構化 JSON 報告）。稽核紀錄會精確記錄語料庫所相依的 OWL 2 運算子——不存在任何隱藏相依。

### 3.2 第二層——具型別屬性家族（`Owl2*Attr`） {#3-2-layer-2-typed-attribute-family-owl2attr}

七個具型別屬性在原始碼層級保留 OWL 2 詞彙，使 `verum export --to owl2-fs` 能乾淨地往返轉換至 Protégé / HermiT / Pellet：

```verum
@owl2_class
public type Person is { name: Text };

@owl2_subclass_of(Animal)
public type Mammal is { ... };

@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ... };

@owl2_property(domain = Person, range = Person,
               characteristic = [Symmetric, Transitive],
               inverse_of = knownBy)
public fn knows(a: Person, b: Person) -> Bool { ... }

@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

@owl2_has_key(ssn, birth_date)
public type Citizen is { ... };

@owl2_characteristic("Transitive")
public fn ancestor_of(a: Person, b: Person) -> Bool { ... }
```

| 屬性 | 用途 | 拒絕條件 |
|---|---|---|
| `@owl2_class` | 將型別標記為 OWL 2 Class（依 W3C §5.6 採用 OWA——不接受 semantics 引數） | 傳入任何引數皆會被拒絕 |
| `@owl2_subclass_of(C)` | 子類別關係 | 引數數量錯誤 |
| `@owl2_disjoint_with([...])` / `@owl2_disjoint_with(...)` | 互斥關係 | 空清單 |
| `@owl2_characteristic(F)` | 七個特徵旗標之一 | 未知旗標（例如 `Idempotent`） |
| `@owl2_property(domain, range, …)` | 物件或資料屬性 | 缺少 domain 或 range；未知的具名引數鍵 |
| `@owl2_equivalent_class(C)` | 等價關係 | 引數數量錯誤 |
| `@owl2_has_key(p, …)` | 鍵約束（NAMED） | 空清單 |

每個屬性解析器都會**拒絕**拼字錯誤，而非靜默忽略——例如 `@owl2_property(domian = Person, ...)`（`domain` 拼錯）會使屬性解析器回傳 `Maybe.None`。展開（elaboration）階段會將此 `None` 回報為解析期診斷訊息。這項原則不容妥協：靜默接受拼字錯誤會讓有缺陷的本體通過編譯。

### 3.3 第三層——驗證義務 {#3-3-layer-3-verification-obligations}

`@verify` 階梯將 OWL 2 推理任務對應至適當的策略：

| OWL 2 任務 | 策略 | ν-序數 | 理由 |
|---|---|---|---|
| 本體一致性 | `@verify(formal)` | ω | 針對聯合精化型別執行 SMT 可滿足性檢查 |
| 分類（EL/QL/RL） | `@verify(fast)` | 2 | 多項式時間設定檔；有界 SMT 逾時 |
| 分類（完整 DL） | `@verify(thorough)` | ω·2 | 2NEXPTIME；投資組合式（portfolio）分派 |
| 包含關係 `C ⊑ D` | `@verify(formal)` | ω | 封閉目標（closed-goal）SMT 義務 |
| 實例檢查 `a : C` | 執行期 `@verify(fast)` / 編譯期 `@verify(formal)` | 視情況而定 | 一般精化檢查 |
| 具 NAMED 限制的 HasKey | `@verify(proof)` | ω + 1 | 依 Shkotin §2.3.5 的 DL 推理器案例 |
| 本體對齊 | `@verify(reliable)` | ω·2 + 1 | 需多後端一致同意 |
| 聯邦一致性（Noesis） | `@verify(certified)` | ω·2 + 2 | 憑證具體化 + 匯出 |

這固定了分派語意，使使用者程式碼擁有明確的目標行為。

---

## 4. 開放世界假設——唯一的語意 {#4-open-world-assumption-the-only-semantics}

依據定義，OWL 2 直接語意採用**開放世界（open-world）**假設（W3C OWL 2 直接語意 §5.6）：一個詮釋 `I` 為模型，若且唯若它滿足每一條已陳述的公理；它*不*需要對未陳述的事實強制要求完備性。

`owl2_fs` 框架**僅採用 OWA**：

- `@owl2_class` **不接受**任何 `semantics` 引數。該屬性僅攜帶標記本身；任何 `semantics = ...` 引數都會導致解析錯誤。
- `@owl2_property` 同樣不攜帶任何語意旗標。
- 稽核 JSON（`verum audit --owl2-classify --format json`）**不會**輸出每個類別的 `"semantics"` 欄位。

### 4.1 封閉世界推理改置於何處 {#4-1-where-closed-world-reasoning-lives-instead}

針對有限、具名定義域的封閉世界推理是 Verum 的一般能力——但它位於**精化型別 / 值**層級，而非 OWL 2 屬性層級：

- **具備有限見證的精化型別。** 使用者可以宣告 `type FinitePerson is List<Person> { is_canonical_universe(self) }`，並透過該型別的精化條件來路由 OWA 查詢。封閉性是明確的、有見證的，且可透過稽核檢查。
- **`count_o` + `assert_finite_domain`。** `core.math.frameworks.owl2_fs.count` 模組會為每個基數查詢攜帶明確的有限定義域見證（`List<Individual>`）。HOL 集合理解 `|{y : I | P(y)}|` 若且唯若提供見證時才良定義（well-defined）；缺少見證會引發 `E_OWL2_UNBOUNDED_COUNT`，而非靜默將世界封閉。

這兩個介面都在屬性層級維持 OWL 2 的 OWA 立場，同時在使用者明確宣告有限宇集時允許封閉定義域推理。

### 4.2 為何此立場至關重要 {#4-2-why-this-stance-is-load-bearing}

以下三個獨立原因共同確立了僅限 OWA 的立場：

1. **規格合規性。** `@verify(certified)` 主張要求定理的詮釋必須與所引用的語意框架一致。任何 CWA 預設值都會破壞這點：在 CWA 下成立的 `subClassOf(C, D)` Verum 端證明，無法轉移至 Pellet/HermiT 的判決，因為 Pellet/HermiT 是在 OWA 下運作的。往返一致性將會失敗。
2. **健全性紀錄。** `verum audit --owl2-classify` 會回報推論結果。以 CWA 預設呈現會將無法轉移至任何外部 OWL 2 推理器的推論標記為正確——這等同於透過稽核紀錄產生機械性的誤報。
3. **架構分離。** 若在每個屬性上加上語意旗標，將會與 Verum 既有的精化型別機制競爭相同的封閉定義域推理責任。將兩者分離能讓該層級專注於其單一職責：作為忠實的 OWL 2 DS 前端。

---

## 5. `count_o` 數量量詞 {#5-the-counto-quantifier-of-quantity}

Shkotin 2019 引入了一個數量量詞 `#y:o P(y)`——滿足 P 的 OWL 2 Individual 數量。Verum 在 `core.math.frameworks.owl2_fs.count` 中提供此功能：

```verum
public fn count_o<I: Individual>(
    domain: List<I>,
    pred:   fn(I) -> Bool,
) -> Int;
```

此框架選擇構造式正確性（由使用者提供封閉定義域），而非黑箱可判定性：

```verum
let people: List<Person> = [alice, bob, carol, dave];
let proven_count: Int = count_o(people, |p| has_passed_exam(p));
// proven_count 是全函數（total）——依構造即為有限定義域。
```

對於無界查詢（沒有明確的定義域見證），配套函數 `count_o_unbounded` 會回傳 `Maybe<Int>`：

```verum
match count_o_unbounded(maybe_domain, pred) {
    Maybe.Some(n) => print(f"count = {n}"),
    Maybe.None    => panic(E_OWL2_UNBOUNDED_COUNT),
}
```

`Maybe.None` 分支可以自動提升：當 `count_o_unbounded` 呼叫出現在帶有明確基數界限的精化型別內部時，驗證器會分派至有限模型搜尋（Finite Model Finding），而非直接回傳 `Maybe.None`。

### 5.1 有限模型搜尋分派——`count_o_dispatch` {#5-1-finite-model-finding-dispatch-countodispatch}

當 `count_o_unbounded` 以 `Maybe.None` 呼叫，且位於*帶有明確基數界限的精化型別內部*時——標準形式為 `{ x : Int | x ≤ K ∧ x = count_o(_, P) }`——驗證器會透過 SMT 層中的專用分派器分派至有限模型搜尋。

分派器會建構一個 `CountOQuery`，其中包含：

| 欄位 | 意義 |
|---|---|
| `individual_sort` | 未詮釋種類（uninterpreted sort）名稱（通常為 `Individual`） |
| `predicate_body` | 述詞 `pred(y)` 的 SMT-LIB 主體 |
| `predicate_var` | 參數變數名稱（通常為 `y`） |
| `bound` | 基數界限——`LessEq` / `Equal` / `GreaterEq` / `Range` 之一 |
| `timeout_ms` | 求解器逾時時間 |

它會將查詢轉譯為針對基數 ≤ K 之未詮釋 `Individual` 種類的有限模型搜尋查詢：

```smtlib
(declare-sort Individual 0)
(declare-fun pred_o (Individual) Bool)
(assert (forall ((y Individual)) (= (pred_o y) <predicate_body>)))
```

SMT 後端會列舉滿足條件的詮釋；分派器則從模型的 `pred_o` 定義中萃取出計數（計算 `(= y @Individual_<n>)` 析取項的數量；處理 `true` / `false` 簡寫；並將結果限制在已發現的定義域大小內）。

結果分為四種彼此正交的狀態：

| 結果 | 意義 |
|---------|---------|
| `Decided { count, model_smtlib, elapsed_ms }` | 找到有限詮釋；`count` 具決定性意義。 |
| `BoundExceeded { bound, elapsed_ms }` | 沒有模型滿足該基數界限——精化型別的主張在結構上為假；提升為嚴重錯誤。 |
| `Unsupported { reason }` | FMF 後端不可用，或述詞超出 FMF 的編碼範圍。呼叫端退回至 `Maybe.None` 語意。 |
| `Timeout { elapsed_ms }` | FMF 呼叫耗盡時間預算。 |

能力路由器整合：目標特徵上的一個旗標會標示「需要有限模型搜尋」，將查詢路由至能力設定檔涵蓋 FMF 的後端。分派器重複使用 SMT 基礎設施中的每一個既有元件——用於實際求解器呼叫的 FMF 查詢型別與 `find_finite_model`、用於 stub 模式退回的標準「未連結後端」錯誤，以及用於路由的既有能力路由器。

### 5.2 識別器 + 驗證器前置遍歷 {#5-2-recognizer-verifier-pre-pass}

分派器透過純 AST 走訪識別器接線至精化型別驗證器。每一個流經驗證器的精化述詞，都會先檢查是否符合標準合取形式（針對精化變數的基數比較 + `count_o_unbounded(_, |y| pred(y))` 呼叫）。符合時，識別器會透過既有的運算式轉 SMT-LIB 轉譯器轉譯閉包主體，並建構 `CountOQuery`；分派器的判決會對應至驗證結果：

| 識別器 / 分派器結果 | `verify_refinement` 動作 |
|---|---|
| 模式符合 → `Decided { count, … }` | 回傳 `Ok(ProofResult)` 並附上 `count_o_fmf: count=N` 證明註記。 |
| 模式符合 → `BoundExceeded` | 回傳 `Err(SolverError("count_o_fmf: bound K cannot be satisfied — no finite model exists"))`。 |
| 模式符合 → `Unsupported` / `Timeout` | 退回至標準 SMT 路徑（純粹附加性質——絕不阻斷既有流程）。 |
| 模式不符合 | 退回至標準 SMT 路徑。 |

`@verify(runtime)` 會完全略過此前置遍歷（保留「無 SMT、僅執行期檢查」的語意）。

識別器的模式矩陣支援：

- 精化變數上的界限子句可為任一比較形式：`it ≤ K`、`it < K`、`it ≥ K`、`it > K`、`it = K`。`Lt` / `Gt` 界限會正規化為 `LessEq(K-1)` / `GreaterEq(K+1)`。
- 任一引數順序：`it ≤ K` 與 `K ≥ it` 皆可識別。
- 無限定路徑（在 `mount core.math.frameworks.owl2_fs.count` 之後使用 `count_o_unbounded(...)`）與完整限定路徑（`core.math.frameworks.owl2_fs.count.count_o_unbounded(...)`）的呼叫。
- 巢狀合取——`(it ≤ K ∧ B) ∧ count_call`。

拒絕情況會被分類以供遙測使用：`NotCountOPredicate`（無 `count_o_unbounded` 呼叫）、`NoBoundClause`（沒有繫結精化變數的比較）、`UnsupportedClosure`（第二個引數不是單一識別符閉包），或 `UnsupportedPredicateBody`（主體無法轉譯為 SMT-LIB）。

此基數界限屬於 Verum 精化型別層級的主張，與任何 OWL 層級的 CWA 旗標不同（依 [§4](#4-open-world-assumption-the-only-semantics) 本框架不接受 CWA 旗標）。OWL 2 直接語意依然維持開放世界假設。

---

## 6. 實作範例——小型本體 {#6-worked-example-a-small-ontology}

```verum
mount core.math.frameworks.owl2_fs.*;

// 類別階層：Animal > Mammal > Person。
@owl2_class
public type Animal is { name: Text };

@owl2_class
@owl2_subclass_of(Animal)
public type Mammal is { name: Text };

@owl2_class
@owl2_subclass_of(Mammal)
public type Person is { name: Text, ssn: Text };

// 互斥性：Salad 既不是 Pizza 也不是 IceCream。
@owl2_class
@owl2_disjoint_with([Pizza, IceCream])
public type Salad is { ingredients: List<Text> };

// 對稱 + 遞移物件屬性。
@owl2_property(
    domain = Person,
    range  = Person,
    characteristic = [Symmetric, Transitive],
)
public fn knows(a: Person, b: Person) -> Bool { ... }

// 函數型資料屬性。
@owl2_characteristic("Functional")
public fn ssn_of(p: Person) -> Text { ... }

// HasKey：Citizen 由 (ssn, birth_date) 識別。
@owl2_class
@owl2_has_key(ssn, birth_date)
public type Citizen is { ssn: Text, birth_date: Text, ... };

// 等價性。
@owl2_equivalent_class(HumanBeing)
public type Person is { ... };

// 包含關係檢查。
@verify(formal)
public theorem person_is_animal(p: Person)
    ensures p is Animal
{
    proof by simp
}
```

編譯器會執行以下步驟：

1. 安裝具型別屬性所參考的每一個 `@framework(owl2_fs, ...)` 公理。
2. 依驗證階梯發出包含關係 / 互斥性 / 特徵旗標義務。
3. 將每個義務路由至適當的 SMT 後端。
4. 將框架公理集合記錄於建置收據（build receipt）中，供 `verum audit --framework-axioms` 與 `verum audit --coord` 使用。

---

## 7. 圖形稽核語意——`verum audit --owl2-classify` {#7-graph-audit-semantics-verum-audit-owl2-classify}

`verum audit --owl2-classify` 是一項**圖形感知（graph-aware）**稽核，而非扁平的標記列舉。它會走訪專案中的每一個 `Owl2*Attr`，建構標準的 OWL 2 分類圖，在其上執行四種圖論演算法，並在發現任何 DL 不可滿足（unsatisfiability）條件時以非零狀態碼結束。

此圖形型別為標準的 `Owl2Graph`——與 OWL 2 函數式語法匯出器（[§8](#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs)）共享的單一事實來源。兩個取用端都只解析專案一次，並讀取相同的標準圖形。

### 7.1 圖形建構 {#7-1-graph-construction}

`Owl2Graph` 是一個包含四個元件的扁平記錄：

| 欄位 | 攜帶內容 |
|---|---|
| `entities` | `Map<Text, Owl2Entity>` — 每一個已宣告的類別 / 屬性 |
| `subclass_edges` | `Set<(Text, Text)>` — 直接子類別關係 |
| `equivalence_pairs` | `Set<(Text, Text)>` — 對稱化（symmetrised）等價對 |
| `disjoint_pairs` | `Set<(Text, Text)>` — 對稱化互斥對 |

等價對與互斥對皆以**對稱化**形式儲存：當使用者在 `Salad` 上撰寫 `@owl2_disjoint_with([Pizza, IceCream])` 時，圖形會同時儲存 `(Salad, Pizza)` 與 `(Pizza, Salad)`。這能讓遞移閉包走訪器保持方向無關（orientation-blind）。

每個實體要不是 Class 就是 Property。內建支援多屬性合併：當單一宣告同時帶有 `@owl2_class`、`@owl2_subclass_of`、`@owl2_disjoint_with` 與 `@owl2_has_key` 時，四者都會匯入同一個 `Owl2Entity` 記錄中，而不會覆寫先前的詮釋資料。屬性屬性同樣會將僅包含旗標的 `@owl2_characteristic` 區塊中的特徵旗標，合併至同一 `fn` 上更完整的 `@owl2_property` 區塊。

### 7.2 子類別閉包 {#7-2-subclass-closure}

`subclass_closure()` 透過反覆不動點（iterative fixed-point）計算每個類別的**自反遞移（reflexive-transitive）**祖先集合——由於可能的祖先集合格是有限的（上界為實體數量的平方），因此保證終止。

每次掃描會向上傳播一層；最多經過 `depth(graph)` 次疊代即可到達不動點。對於標準的 Pizza 本體（約 200 個類別，深度約 5），閉包可在微秒內收斂。

### 7.3 循環偵測 {#7-3-cycle-detection}

任何滿足 `C ⊑* C`（遞移地）的類別 C 在 DL 中都是不可滿足的。`detect_cycles` 會走訪子類別邊並標記每個循環的兩端：

- 直接自迴圈（`@owl2_subclass_of(self)`）透過邊端點的簡單相等比較即可偵測。
- 遞移循環透過閉包偵測：若 `parent` 位於 `child` 的祖先閉包中，且 `child` 位於 `parent` 的祖先閉包中，兩者都會被加入循環集合。

當偵測到遞移循環時，`child` 與 `parent` 都會被加入，讓使用者看見整個環（ring），而非僅看見單一條邊。環的長度隱含在閉包中——循環的每個成員都會得到相同的閉包集合。

### 7.4 等價分割 {#7-4-equivalence-partition}

OWL 2 的等價關係是成對定義的；其標準數學物件則是*等價類別分割（equivalence-class partition）*。`equivalence_partition` 透過並查集（union-find）計算此分割：

1. 對等價對中提及的每個類別初始化 `parent[c] = c`。
2. 對於 `equivalence_pairs` 中的每個 `(a, b)`，合併兩者的根節點。
3. 依最終根節點分組；輸出大小 ≥ 2 的群組。

輸出為 `List<Set<Text>>`——每個集合代表一個等價類別。下游的 OWL 2 FS 匯出器會使用此投影，為每個分割精確發出一條 `EquivalentClasses(...)` 公理，而非為每個宣告發出多餘的成對邊。

### 7.5 互斥/子類別衝突偵測 {#7-5-disjoint-subclass-conflict-detection}

標準的 DL 不一致性：類別 C 宣告與 D *互斥*，同時 C 又是 D 的*子類別*（直接或遞移地）。此類本體不存在任何模型。

`detect_disjoint_violations` 會回傳每一對違規項目——與自身互斥以及子類別衝突兩種形式皆會浮現。兩個方向都會檢查（互斥具對稱性）；每項違規只會回報一次。

### 7.6 不一致處理策略 {#7-6-inconsistency-policy}

`audit --owl2-classify` 會將循環與互斥違規傳播為**非零結束碼**。CLI 採取嚴格模式：任何不一致都會導致建置失敗。使用 JSON 輸出的 CI 儀表板會看到相同的 `cycles[]` 與 `disjoint_violations[]` 陣列，因此儀表板無需重新執行稽核，即可直接攔截引入本體缺陷的 PR。

---

## 8. OWL 2 函數式語法匯出——`verum export --to owl2-fs` {#8-owl-2-functional-syntax-export-verum-export-to-owl2-fs}

`verum export --to owl2-fs` 會走訪與稽核（[§7](#7-graph-audit-semantics-verum-audit-owl2-classify)）共享的同一個 `Owl2Graph`，並依 W3C OWL 2 函數式語法建議書（第二版，2012 年 12 月 11 日）輸出相容於 Pellet / HermiT / Protégé / FaCT++ / ELK / Konclude 的 `.ofn` 檔案。

### 8.1 輸出結構 {#8-1-output-structure}

```text
# Exported by `verum export --to owl2-fs`.
# OWL 2 Functional-Style Syntax — round-trips through Pellet, HermiT,
# Protégé, FaCT++, ELK, Konclude. Sorted output for byte-deterministic
# CI diffs.

Prefix(:=<http://verum-lang.org/ontology/<package-name>#>)
Prefix(owl:=<http://www.w3.org/2002/07/owl#>)
Prefix(rdf:=<http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
Prefix(rdfs:=<http://www.w3.org/2000/01/rdf-schema#>)
Prefix(xsd:=<http://www.w3.org/2001/XMLSchema#>)

Ontology(<http://verum-lang.org/ontology/<package-name>>
  Declaration(Class(:Animal))
  Declaration(Class(:Mammal))
  Declaration(ObjectProperty(:knows))
  …
  SubClassOf(:Mammal :Animal)
  EquivalentClasses(:HumanBeing :Person2)
  DisjointClasses(:Mammal :Mineral)
  HasKey(:Citizen (:ssn :dob) ())
  ObjectPropertyDomain(:knows :Person)
  ObjectPropertyRange(:knows :Person)
  TransitiveObjectProperty(:knows)
  SymmetricObjectProperty(:knows)
  InverseObjectProperties(:knows :knownBy)
  …
)
```

基礎 IRI 衍生自 `Verum.toml` 中的 `name = "..."` 欄位（通常位於 `[cog]` 底下，若未指定則退回使用 `"verum-export"`）——`http://verum-lang.org/ontology/<cog-name>`。`:` 前綴宣告會將區域命名空間對應至該 IRI 基礎，因此主體中的所有區域名稱參考（`:Animal`、`:knows`）都能正確解析，無需在每條公理重複 IRI。

### 8.2 位元組決定性 {#8-2-byte-determinism}

對主體有貢獻的每一個集合都會依字母順序排序。相同專案在不同執行次數、檔案系統與平台間都會產生完全相同的位元組——使匯出結果成為適合 CI 的產物。預設情況下 `verum export --to owl2-fs` 會寫入 `certificates/owl2-fs/export.ofn`；傳入 `-o <PATH>` 可指定明確的檔案路徑：

```bash
verum export --to owl2-fs -o old.ofn
# ... 編輯本體宣告 ...
verum export --to owl2-fs -o new.ofn
diff old.ofn new.ofn
```

這會產生只突顯使用者變更內容的最小差異比對（diff）。

`DisjointClasses` 輸出中的去對稱化步驟值得特別說明：圖形以對稱化方式同時儲存 `(Pizza, IceCream)` 與 `(IceCream, Pizza)`；匯出器只保留字典序較小的排序（由於 `IceCream < Pizza`，故為 `(IceCream, Pizza)`），使每個已宣告的配對在輸出中只會出現一條 `DisjointClasses(...)` 公理，而非兩條。

### 8.3 逐屬性對應 {#8-3-per-attribute-mapping}

| Verum 屬性 | OWL 2 FS 公理 |
|---|---|
| `@owl2_class` | `Declaration(Class(:Name))` |
| `@owl2_property(...)` | `Declaration(ObjectProperty(:Name))` + `ObjectPropertyDomain` + `ObjectPropertyRange` + 各旗標公理 |
| `@owl2_subclass_of(C)` | `SubClassOf(:Self :C)` |
| `@owl2_equivalent_class(...)` | 每個分割對應一條 `EquivalentClasses(...)` |
| `@owl2_disjoint_with([...])` | 每對一條 `DisjointClasses(...)`，依字典序最小排列 |
| `@owl2_characteristic(F)` | 每個旗標對應 `<F>ObjectProperty(:Name)` |
| `@owl2_has_key(p, ...)` | `HasKey(:Self (:p1 :p2 ...) ())` |

特徵旗標直接對應至其標準 W3C 公理名稱：`Symmetric` → `SymmetricObjectProperty`、`Transitive` → `TransitiveObjectProperty`、`Functional` → `FunctionalObjectProperty` 等（依 Shkotin 表 6 共計七種）。

### 8.4 與外部工具的往返轉換 {#8-4-round-trip-with-external-tools}

`verum export --to owl2-fs` / `verum import --from owl2-fs <file.ofn>` 這組配對可透過所有主流 OWL 2 推理器進行往返轉換。往返一致性的契約為：與 Pellet 相容的 `foaf.owl` 經由 `verum import` 讀入並透過 `verum export` 重新匯出後，會產生與輸入位元組完全一致的輸出。`verum audit --round-trip` 會一併稽核語料庫層級的往返標記與專案的 OWL 2 匯出／匯入檢查。

---

## 9. CLI 工作流程 {#9-cli-workflow}

```bash
verum audit --framework-axioms                        # OWL 2 足跡（於 owl2_fs 底下）
verum audit --coord                                    # MSFS 座標投影
verum audit --owl2-classify                            # 圖形感知分類（§7）
verum audit --hygiene                                  # 表達衛生（articulation hygiene）
verum audit --epsilon                                  # Actic ε-分佈（含 ε_classify）
verum audit --hygiene-strict                           # 繫結衛生（CI）
verum verify --mode proof                              # 包含關係 / 分類
verum export --to owl2-fs                              # OWL 2 FS 匯出器（§8）
verum import --from owl2-fs ontology.ofn               # OWL 2 FS 匯入器
```

`verum audit --epsilon` 將 `ε_classify` 識別為第八個 Actic 原語——裝飾有 `@enact(epsilon: "ε_classify")` 的函數會被歸類為本體分類作業，並顯示在 ε-分佈的專屬分桶中。完整原語表請參閱 [OC/DC 對偶標準程式庫](actic-dual.md#2-the-eight-ε-primitives)。

`verum audit --coord` 會將每個 `owl2_fs` 定理投影至其 MSFS 座標 `(owl2_fs, ν=1, τ=intensional)`——即 SROIQ DL 可判定片段。完整格算術請參閱 [MSFS 座標](msfs-coord.md)。

---

## 10. 跨框架組合 {#10-cross-framework-composition}

標準橋接 `owl2_fs → lurie_htt` 透過 `@framework_translate` 公理家族將 OWL 2 事實帶入 ∞-拓撲斯（∞-topos）/ 範疇世界：

| OWL 2 運算子 | HTT 映象 |
|---|---|
| Class | 個體離散範疇上的預層（Presheaf）（HTT 1.2.1） |
| ObjectProperty | 類別預層之間的函子（Functor） |
| SubClassOf | 預層拓撲斯中的單態射（Monomorphism） |
| EquivalentClasses | 同構（Isomorphism） |
| ObjectPropertyChain | 函子合成 |
| HasKey | 可表預層條件（Representable-presheaf condition）（HTT 5.1） |

相同的橋接模式可延伸至標準基礎六套件的其餘成員（`baez_dolan`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`）——每新增一個橋接都會貢獻其 `@framework_translate` 公理，而 OWL 2 語料庫也隨之可在目標框架中被詮釋。

### Morita 配對——`MORITA_PAIR_OWL2_HTT` {#morita-pairing-moritapairowl2htt}

正向橋接 `owl2_to_htt.vr` 與 `htt_to_owl2.vr` 配對（每個方向 31 個標記）。此配對在 `core/theory_interop/bridges/mod.vr` 中註冊為 `MORITA_PAIR_OWL2_HTT`，並由支援 Verum 所提供之所有 Morita 配對的**單一、統一** `bridge_round_trip_property` 公理所取用。不存在針對單一橋接的保真度分類器或單一橋接的往返模組——來自 `core.theory_interop.coord` 的標準 `TranslationVerdict` 列舉（`Morita | Strong | Moderate | Weak | Untranslatable`）會一致地分類每一組橋接配對。新增一組 Morita 配對只需在 `registered_morita_pairs()` 中新增一筆項目，並附上兩個方向的轉譯標記檔案即可——無需任何樣板程式碼。

---

## 11. 運作保證 {#11-operational-guarantees}

OWL 2 堆疊提供以下可觀測契約：

1. **標準決定性匯出。** `verum export --to owl2-fs` 會發出已排序、具位元組決定性的 OWL 2 函數式語法，包含 Verum 標頭註解、`Prefix(:=<http://verum-lang.org/ontology/<name>#>)`、`ObjectProperty` 宣告與正規化的 `HasKey(:C (:p) ())` 公理（將外部 OWL 檔案正規化，而非逐位元組重現任意輸入檔案）。
2. **圖形層級分類檢查。** `verum audit --owl2-classify` 直接在 `Owl2Graph` 上計算自反遞移 `SubClassOf` 閉包、等價分割（並查集）、子類別循環偵測，以及互斥／子類別不一致偵測（它是快速的圖形分類器，而非針對複雜類別運算式或角色鏈的完整 DL/EL 推理器，如 HermiT）。
3. **稽核紀錄完備性。** `verum audit --framework-axioms`（搭配 `--format json` 供機器依 `owl2_fs` 篩選）會連同 Shkotin 2019 的表／列引用，列舉每一個使用到的 OWL 2 運算子。（`verum audit --round-trip` 另行稽核 Diakrisis AC/OC 對偶引用，而非 OWL 2 匯出／匯入。）
4. **跨框架無干擾性。** 混用 `@framework(lurie_htt, …)` 定理與 `@framework(owl2_fs, …)` 本體的 Verum 語料庫能乾淨地通過編譯與驗證。
5. **跨理論轉譯（Cross-theory translation）。** `core.theory_interop.translate(&owl2_ontology, &lurie_htt_target, &partial_map)`（3 個引數：來源、目標以及明確的 `List<(Int, Int)>` 部分映射）會產生 `Maybe<TranslationResult>`。

---

## 12. 延伸閱讀 {#12-further-reading}

- [框架公理](framework-axioms.md) — 產生 OWL 2 所處可信邊界的 `@framework(name, citation)` 系統。
- [MSFS 座標](msfs-coord.md) — 將 OWL 2 定位於 `ν=1, τ=intensional` 的格投影。
- [表達衛生](articulation-hygiene.md) — 與 OWL 2 自指類別運算式互動的表層衛生機制。
- [可信核心](trusted-kernel.md) — 取用 OWL 2 公理的核心規則（`K-FwAx`、`K-Refine`）。
- Shkotin 2019 *DS2HOL-1: OWL 2 Functional Style operators from HOL point of view* — 本模組編碼所遵循的 OWL 2 直接語意與高階邏輯之間的形式化橋接。
- W3C OWL 2 Direct Semantics (Second Edition) Recommendation, 11 December 2012. <https://www.w3.org/TR/owl2-semantics/>
- W3C OWL 2 Functional-Style Syntax (Second Edition) Recommendation. <https://www.w3.org/TR/owl2-syntax/>
- W3C OWL 2 Primer (Second Edition). <https://www.w3.org/TR/owl2-primer/>
