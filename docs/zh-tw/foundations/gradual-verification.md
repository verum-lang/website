---
sidebar_position: 3
title: 漸進式驗證
description: "從執行期斷言到交叉驗證證明憑證與一致性檢查的十三種策略階梯。"
locale: "zh-tw"
canonicalId: "foundations/gradual-verification"
canonicalSha256: "71d51791d7047b02"
slug: "/zh-tw/docs/foundations/gradual-verification"
---

# 漸進式驗證 {#gradual-verification}

在 Verum 中，驗證是一個**光譜**，而非單一模式。單一程式通常會跨越多種策略——在原型程式碼上使用 `runtime`，在商業邏輯上使用 `formal`，而在「絕對不能出錯、否則火箭就會墜毀」的那一頁關鍵程式碼上使用 `certified`。

本頁說明這道策略階梯、它的語意、成本，以及何時該向上爬升一階。

## 快速入門 {#quick-start}

在單一可執行模組中結合精化型別、受檢查的函式後置條件，以及由 SMT 消解的定理：

```verum
/// Gradual verification: combine ordinary runtime checks with an SMT-discharged contract in one file.
type BoundedIndex is Int{>= 0 && < 1024};

fn next_slot(idx: BoundedIndex) -> Int
    ensures result >= 1 && result <= 1024
{
    idx + 1
}

theorem slot_stays_positive(idx: Int)
    requires idx >= 0 && idx < 1024
    ensures idx + 1 >= 1 && idx + 1 <= 1024
{
    proof by auto
}

fn main() {
    let n = next_slot(9);
    assert_eq(n, 10);
    print(f"gradual verification ok: next_slot(9) = {n}");
}
```

## 原則：宣告意圖，而非指定後端 {#principle-intent-not-backend}

`@verify(...)` 接受的是一個**策略**，而非求解器名稱。編譯器會根據驗證目標（goal）的形狀，透過權能路由器將任務派送給單一配接器、策略組合（portfolio）、程式合成或純策略搜尋（tactic search）。當未來版本加入更好的後端時，你的標註完全不需要更改。

```verum
@verify(formal)
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0 && from.balance >= amount
    where ensures  from.balance == old(from.balance) - amount
    where ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

`@verify(formal)` 屬性表達的是「使用任何有效的方法來證明」。路由器會檢視驗證義務所屬的理論——線性整數算術、無量詞陣列、位元向量——並據此挑選合適的配接器。

派送規則請參閱 [verification/smt-routing](/zh-tw/docs/verification/smt-routing)。

## 十三種驗證策略 {#the-thirteen-strategies}

文法本身的列舉定義（`grammar/verum.ebnf`）：

```ebnf
verify_attribute = 'verify' , '(' , verify_strategy_list , ')' ;
verify_strategy =
      'runtime' | 'static' | 'formal' | 'proof'
    | 'fast' | 'thorough' | 'reliable'
    | 'certified' | 'synthesize'
    | 'coherent' | 'coherent_static' | 'coherent_runtime'
    | 'complexity_typed' ;
```

### `runtime` {#runtime}

**意圖**：「在執行期檢查」。

- `assert`、`requires`、`ensures` 以及精化述詞（refinement predicates）會轉為**執行期 panic**。
- 不使用 SMT，不進行靜態證明。
- 成本：每次呼叫約奈秒至微秒等級；若使用 `debug_assert` 且建置為 release 模式，該檢查會被消除。
- 用途：原型開發、探索性程式碼，或是不變量尚未完全確定的熱點程式碼。

```verum
@verify(runtime)
fn experimental(x: Int) -> Int
    requires x > 0
    where ensures  result > 0
{
    x * 2                // requires 與 ensures 在執行期檢查
}
```

### `static` {#static}

**意圖**：「檢查型別系統所能驗證的範圍」。

- 資料流檢查：未使用的可變狀態、未初始化讀取、遺漏的模式分支。
- CBGR（基於權能與世代的參考）：參考層級分析（見 [language/cbgr](/zh-tw/docs/language/cbgr)）。
- 當述詞為 SMT 原生且可判定時進行精化型別檢查。
- 對於非平凡的驗證義務不會執行求解器——這些義務會轉為執行期檢查。
- 成本：僅限編譯期；可透過 `@verify(static)`、建置設定中的 `[verify].default_strategy = "static"` 或 `verification = "static"` 來選擇啟用。
- 用途：編譯器的靜態檢查已經足夠的任何地方。

```verum
@verify(static)
fn safe_div(a: Int, b: Int { self != 0 }) -> Int {
    a / b                // 不需要除以零檢查
}
```

### `formal` {#formal}

**意圖**：「使用 SMT 引擎證明每項驗證義務」。

- 所有可由 SMT 消解的目標都會送往求解器。
- 求解器以設定的逾時執行（`verum.toml` 中的 `[verify].solver_timeout_ms` 預設為 10 000 ms；CLI 上的 `verum verify --timeout` 預設為 120 s）。
- 不可滿足的目標會成為編譯錯誤並附上反例（counter-example）。
- 成本：每項驗證義務約 10 ms – 10 s。
- 用途：商業邏輯、領域不變量、一般服務中的關鍵函式。
- 這是**建議的起始階梯**。它能擷取絕大多數的驗證效益，同時不至於拖慢編譯時間。

```verum
@verify(formal)
fn balance_after_debit(balance: Money, debit: Money) -> Money
    requires debit >= 0 && balance >= debit
    where ensures  result == balance - debit
    where ensures  result >= 0
{
    balance - debit
}
```

### `proof` {#proof}

**意圖**：「這是我寫的策略證明（tactic proof）——請重新檢查它」。

過去曾是 `formal` 的別名；如今是一個**獨立的**策略：

- 使用者提供一個 `proof { … }` 策略區塊；可信核心會重新檢查它。
- 使用者撰寫證明不受時間限制，且檢查結果為機械化驗證；支援歸納法以及單靠 SMT 無法觸及的所有證明（ν = ω + 1——階梯上第一個超越純 SMT 的層級）。
- 用途：定理（相對於程式碼契約），或任何需要歸納法與引理拆解的證明。

### `fast` {#fast}

**意圖**：「盡快證明能證明的部份；其餘降級為執行期檢查」。

- 以緊湊的逾時執行 SMT（為基礎 `[verify].solver_timeout_ms` 的 `0.3×`）。
- 逾時的驗證義務會靜默降級為執行期檢查。
- 編譯器會記錄驗證耗時與成本拆解（見 `verum verify --profile --show-cost`）。
- 成本：編譯速度比 `formal` 快 3 倍；已證明的義務零額外執行期成本，降級的義務則有少量執行期成本。
- 用途：反覆開發迴圈、分支上的 CI、以建置時間為主要痛點的非關鍵程式碼。

權衡：你可能會合併進較嚴格策略本會拒絕的程式碼。發佈前請在主分支上執行 `@verify(formal)`。

### `complexity_typed` {#complexitytyped}

**意圖**：「在有界算術理論（bounded-arithmetic theory）內消解多項式時間的驗證義務」。

- 有界算術驗證：驗證義務會依 pragma 層級所選定的 `V_0` / `V_1` / `S^1_2` / `V_NP` / `V_PH` / `IΔ_0` 階層進行路由。
- 在階梯上嚴格介於 `fast` 與 `formal` 之間（ν = 3）。
- CI 預算 ≤ 30 s；遇到 UNKNOWN 時會比照 `fast` 退化為保守接受。
- 用途：對複雜度敏感的程式碼，且*資源界線本身*就是契約的一部分（多項式時間保證、可行性證明）。

### `thorough` {#thorough}

**意圖**：「將所有可用資源平行投入驗證」。

- 平行競速所有可用的求解器配接器與策略搜尋方法。
- 最先成功關閉目標的方案勝出。
- 失敗的策略會搭配不同的策略（tactics）、引理集與啟發式方法重試。
- 需要完整的規格紀律：強制要求 `decreases`、`invariant`、`frame` 子句（ν = ω · 2）。
- 成本：編譯時間比 `formal` 慢 2 倍；零額外執行期成本。
- 用途：`formal` 無法關閉的困難目標；重度驗證的模組；發佈前的最終收斂檢查。

### `reliable` {#reliable}

**意圖**：「必須由兩個獨立求解器達成一致」。

過去曾是 `thorough` 的別名；如今是一個**獨立的**策略：

- 先執行 `thorough`，接著要求**獨立的驗證引擎**同時回傳一致的 UNSAT；任何不一致都會降級為 UNKNOWN（ν = ω · 2 + 1）。
- 成本：約為 `thorough` 的 2 倍。
- 用途：需要被引用其可靠度的結果——審查閘門（review gates）、對求解器錯誤的極度防範、在升級至 `certified` 前的交叉檢查。

### `certified` {#certified}

**意圖**：針對確切的敘述要求可獨立檢查的證據。

單靠策略名稱本身並不能提供這項證據。請檢視報告中實際的證據種類與檢查器結果。求解器之間的一致性、結構化的憑證封套，或原始碼溯源記錄，都不是原生的證明項。`verum check --export-proofs` 目前並不會輸出通用的外部憑證封存檔。

[原生證明重播設定檔](/zh-tw/docs/tooling/native-proof-replay)為其所接納的判斷（judgments）提供了具體的檢查路徑。其精確的原始碼設定檔區分了相依邏輯定理與有限函式主體契約。成功的重播要求實際敘述與憑證必須在所選基礎與限制下同時通過兩種原生演算法。不支援的敘述與資源耗盡都會明確標示為非成功結果。

在完整的具型別原始碼敘述與證明能夠貫穿轉換流程之前，[外部專案證明匯出](/zh-tw/docs/verification/proof-export)仍無法使用。驗證標籤並不代表法規認證，也不保證已證明的原始碼與可執行行為之間完全對應。

### `coherent_static`, `coherent_runtime`, `coherent` {#coherentstatic-coherentruntime-coherent}

**意圖**：「不僅驗證主張本身（α），也驗證它與執行期敘事（ε）之間的一致性」。

一致性家族會將兩份產物互相核對——靜態的 α-憑證與 ε-端（掛載於 `@enact(epsilon = ...)` 上的執行期行為主張）：

- **`coherent_static`** — α-端以 `certified` 風格驗證，ε-端則透過*符號化* ε-主張消解；不使用執行期監視器。屬多項式複雜度；CI 預算 ≤ 60 s（ν = ω·2 + 3）。
- **`coherent_runtime`** — α-端為 `certified`，ε-端則透過執行期 ε-監視層於執行期檢查（請注意，在完整的一階一致性規則核心驗證完成之前，`verum audit --coherent` 目前會回報待完成狀態）。受追蹤路徑限制；CI 預算 ≤ 5 min（ν = ω·2 + 4）。
- **`coherent`** — 最嚴格的形式：α-闡述（articulation）與 ε-座標**兩者**都在編譯期消解，並由核心重新檢查兩份憑證。最壞情況為單指數複雜度；CI 預算 ≤ 30 min（ν = ω·2 + 5）。

此機制由 `verum_kernel::eps_mu` 一致性引擎支援（見 [Actic dual](../verification/actic-dual.md) 與[驗證章節中的漸進式驗證](../verification/gradual-verification.md)）。用途：證明語料庫與核心系統，在這類系統中，靜態證明的主張必須能被證明與可執行語意相符，而不僅只是各自獨立存在。

### `synthesize` {#synthesize}

**意圖**：「別檢查我的實作了；直接從規格產生實作」。

- 將規格視為程式合成問題。
- 產出一個可證明滿足給定 `requires` / `ensures` / 型別簽章的函式主體。
- 適合簡單的代數程式碼、查找表、以及手寫過於繁瑣的狀態機。
- 成本：受限於搜尋深度——實務情況下約為 `formal` 的 5 倍。
- 用途：樣板程式碼生成、「我知道我想要什麼，但不確定怎麼寫出來」的問題。

```verum
@verify(synthesize)
fn maximum(xs: &List<Int>) -> Int
    requires xs.len() > 0
    where ensures  result == max_of(xs)
    where ensures  xs.contains(&result)
{
    // 主體由編譯器合成
}
```

合成引擎具有搜尋界限；複雜的合成目標（例如包含存在量詞或遞迴）目前會失敗。除非函式真的高度機械化，否則建議自行撰寫程式碼並使用 `formal`。

## 沒有 `@verify` 標註時的預設行為 {#default-without-a-verify-annotation}

未加標註的函式會遵循作用中的專案設定檔與資訊檔預設值：`application` 與 `systems` 設定檔在 `dev` 與 `release` 中預設皆為 **`runtime`**，而 `research` 設定檔則預設為 **`formal`**（`dev` / `test`）與 **`certified`**（`release`）。另外，`verum.toml` 中的 `[verify].default_strategy` 預設為 **`"formal"`**（搭配 `solver_timeout_ms = 10000`）。

若要明確設定整個專案的驗證預設值：

```toml
# verum.toml
[verify]
default_strategy = "formal"
solver_timeout_ms = 10000
```

## 實務中的混合配置範例 {#a-realistic-mixture}

```verum
// 熱點路徑，採取嚴格證明
@verify(certified)
public fn verify_signature(msg: &[Byte], sig: &Signature, pk: &PublicKey) -> Bool
    where ensures result => pk.verifies(msg, sig)
{ ... }

// 領域邏輯；全力使用 SMT
@verify(formal)
public fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires amount > 0
    where ensures  from.balance + to.balance == old(from.balance + to.balance)
{ ... }

// 一般程式碼 — 遵循作用中的設定檔預設值
public fn format_duration(d: Duration) -> Text { ... }

// 原型程式碼；之後再精化
@verify(runtime)
fn experimental_retry_policy(attempt: Int) -> Duration { ... }
```

每項標註都是顯式的。在程式碼審查時，你可以掃描這些策略標籤，並詢問「為什麼這裡還是 `runtime`？」或「這裡是否值得升級為 `certified`？」。

## 沿著階梯向上推進 {#moving-up-the-ladder}

升級的過程是**機械化的**：

1. 從 `runtime` 開始。撰寫斷言並測試。
2. 檢視 `verum verify --profile --show-cost`（或 `verum verify --ladder`）——它會回報逐函式的耗時、成本拆解與策略判定結果。
3. 為熱點不變量加上精化型別或 `ensures` 子句標註。
4. 升級為 `@verify(formal)`；編譯器會產生 SMT 驗證義務。
5. 針對關鍵片段，進一步升級至 `@verify(thorough)` 或 `@verify(certified)`。

在每一個步驟中，**程式碼本身都不需要改變**——改變的只有保證強度。

## 成本總覽 {#costs-summary}

| 策略               | 相對基準的編譯時間          | 執行期成本                |
|--------------------|----------------------------|---------------------------|
| `runtime`          | 相同                       | 每次呼叫進行 panic 檢查   |
| `static`           | 相同（基準線）             | 零                        |
| `fast`             | 每個函式 +5-15%            | 部分 panic 檢查           |
| `complexity_typed` | 有界（≤ 30 s CI 預算）     | 零（UNKNOWN 比照 `fast` 降級） |
| `formal`           | 每個函式 +20-50%           | 零                        |
| `proof`            | 使用者撰寫策略的時間；核心重檢很快 | 零                  |
| `thorough`         | 每個函式 +50-150%          | 零                        |
| `reliable`         | 約 2× `thorough`（雙求解器）| 零                       |
| `certified`        | 每個函式 +200-500%         | 零                        |
| `coherent_static`  | 多項式（≤ 60 s CI 預算）   | 零                        |
| `coherent_runtime` | ≤ 5 min CI 預算            | 追蹤路徑上的 ε-監視器     |
| `coherent`         | 最壞情況單指數             | 零                        |
| `synthesize`       | 每個函式 +500%+            | 零                        |

以上皆相對於完全未驗證的基準線。實際數字取決於驗證目標的複雜度；調校良好的專案通常接近 10 倍，極少數病態案例則可能高達 100 倍。

## 「漸進式」並*不*代表什麼 {#what-gradual-does-not-mean}

漸進式驗證並不是「花更多執行期代價來換取更多安全」。SMT 消解在**執行期是完全免費的**——已被證明的義務會被徹底消除。

你所付出的是編譯時間與撰寫不變量的認知成本。而最終的*產物*——二進位檔——在越多部分被證明後反而往往**更小**，因為冗餘的執行期檢查會被移除。

漸進式也不代表信任的**連續模糊地帶**：一個 `runtime` 函式不會被 `formal` 呼叫者「部分信任」。呼叫者自身的 `formal` 標註代表「證明你的所有義務」；若其中某些條件來自 `runtime` 被呼叫者，求解器會將其視為公理——這一點會在證明輸出與任何已推敲的 `.vproof` 憑證（可透過 `verum check-proof` 重新檢查）中明確標記。

## 跨呼叫邊界的 `@verify` 策略互動 {#interaction-with-verify-strategies-across-call-boundaries}

當一個 `@verify(formal)` 函式呼叫一個 `@verify(runtime)` 函式時：

- 被呼叫者的 `ensures` 會在呼叫者的上下文中成為一項**編譯期假設**。
- 被呼叫者的 `requires` 仍必須在呼叫點處獲得消解（依呼叫者的策略進行）。

這是策略之間唯一不具嚴格可加性的地方——但卻是最合理的預設行為。它讓「形式化核心、執行期外殼（formal core, runtime shell）」的架構得以運作：外殼函式使用 `runtime`、不證明任何東西，但它們的簽章仍能為核心的證明提供條件。

## 工具支援 {#tooling}

- **`verum check`** — 在作用中組態下進行型別檢查並執行靜態檢查。
- **`verum check -Z verify.default_strategy=formal`**（或 **`verum build --verify formal`**）— 從 CLI 暫時覆寫預設驗證策略。
- **`verum verify --profile` / `--show-cost` / `--ladder`** — 回報逐函式的驗證耗時、成本拆解，以及 13 策略階梯的判定結果（傳入 `--export <PATH>` 可儲存 JSON）。
- **[原生證明重播](/zh-tw/docs/tooling/native-proof-replay)** — 在明確的設定檔下檢查精確的原生判斷或受支援的原始碼宣告。

完整指令介面請參閱 [tooling/cli](/zh-tw/docs/tooling/cli)。

## 延伸閱讀 {#see-also}

- **[工程原則](/zh-tw/docs/foundations/principles)** — 原則 4。
- **[verification/gradual-verification](/zh-tw/docs/verification/gradual-verification)** — 各策略如何組合的運作機制。
- **[verification/smt-routing](/zh-tw/docs/verification/smt-routing)** — 路由器如何挑選後端。
- **[verification/proofs](/zh-tw/docs/verification/proofs)** — 沿著階梯逐步升級函式的實作範例。
- **[language/proof-dsl](/zh-tw/docs/language/proof-dsl)** — 支撐 `formal` / `certified` 策略的定理層級證明。
