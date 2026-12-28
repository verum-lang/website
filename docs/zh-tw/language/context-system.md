---
sidebar_position: 14
title: 上下文系統
description: "Verum 文件：上下文系統。"
locale: "zh-tw"
canonicalId: "language/context-system"
canonicalSha256: "2059671be41b61af"
slug: "/zh-tw/docs/language/context-system"
---

# 上下文系統 {#context-system}

上下文系統以具型別且顯式宣告的能力（capabilities），取代全域變數、執行緒區域儲存、單例模式以及「魔術般的」相依性注入（DI）等隱含環境狀態。

## 兩個層級 {#two-levels}

Verum 提供兩種互補的相依性注入機制。

:::info{title="哪些上下文已經存在"}
上下文必須先經過**宣告**，`using [...]` 才會接受它——否則會觸發 `error<E605>: undefined context`。

在一般程式碼中最常使用的十個上下文為 `Logger`、`Database`、`Auth`、`Config`、`Cache`、`Metrics`、`Tracer`、`Clock`、`FileSystem`（皆位於 `core/context/standard.vr`）以及 `Random`（`core/context/random.vr`）。請參閱 [stdlib → context](/zh-tw/docs/stdlib/context#the-10-standard-contexts)。

**此外還有其他可用的上下文。** 可透過下列指令列出其宣告：

```bash
grep -rcE '^ *(public(\([^)]*\))? |pub(\([^)]*\))? )?context +(async +|type +|protocol +)?[A-Za-z_]' core/ --include='*.vr' \
  | grep -v ':0'
```

這十個檔案中共包含三十四項宣告。除了上述十個標準執行時期上下文之外（包括 `core/base/log.vr` 中的 `context type Logger is protocol` 以及 `core/context/standard.vr` 中的 `context Logger`），還有位於 `core/meta/contexts.vr` 中的十四個編譯時期上下文——`TypeInfo`、`AstAccess`、`CompileDiag`、`Hygiene`、`StageInfo`、`MacroState`、`MetaRuntime`、`MetaBench`、`BuildAssets`、`CodeSearch`、`DepGraph`、`ProjectInfo`、`Schema`、`SourceMap`——三個用於自動微分的上下文（`AutodiffContext`、`GradientTape`、`GradientAccumulation`）、兩個用於分散式運算的上下文（`RdmaContext`、`Supervision`），外加 `PrecisionMode`、`ComputeDevice`、`AllocationContext` 與 `Benchmark`。請先確認該清單後，再自行宣告新的上下文。

在本文件其他地方出現的名稱——如 `IO`、`Http`、`Store`、`Network` 等——皆是**由該範例自行宣告**的上下文。它們僅供說明之用，並非系統內建：若作用域內沒有 `context Http { ... }` 宣告就直接撰寫 `using [Http]` 將會報錯。宣告一個上下文只需一行程式碼：

```verum
context Http {
    fn get(url: Text) -> Result<Response, HttpError>;
}
```

另請注意，這些範例中的 `IO` 是上下文名稱，而非計算屬性 `IO`。計算屬性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）由編譯器自動推導，絕不會出現在 `using` 子句中。
:::

### 層級 1：靜態 `@injectable` {#level-1-static-injectable}

零執行時期成本的編譯時期相依性注入。

```verum
@injectable(Scope.Singleton)
type Logger is { level: LogLevel };

fn process(msg: Message) {
    let log: &Logger = inject Logger;
    log.info(f"processing {msg.id}");
}
```

`inject Logger` 運算式會在編譯時期解析。編譯器會走訪注入器圖（injector graph），依照作用域組裝單例（singleton）／請求（request）／暫時（transient）執行個體，並將已建構完成的 `&Logger` 交給 `process`。

### 層級 2：動態 `provide` / `using` {#level-2-dynamic-provide-using}

函式透過 `using` 宣告其執行時期相依性，呼叫端則透過 `provide` 選擇實作。對於上下文協定（context protocol），提供的值必須實作該協定；泛型提供者可透過其宣告的界限（bound）來確立此點。

上下文可以透過 `unsafe fn` 宣告操作。呼叫該操作或將其作為函式值取用，皆需要不安全區塊（unsafe block）或不安全函式主體。使用 `provide` 提供該上下文時，這項限制依然有效。同一個提供者上的安全操作則仍可由安全程式碼呼叫。

```verum
context type Store is protocol {
    fn read(&self) -> Int;
};

type Local is { value: Int };
implement Store for Local {
    fn read(&self) -> Int { self.value }
}

type Mirror is { value: Int };
implement Store for Mirror {
    fn read(&self) -> Int { self.value * 2 }
}

fn read() -> Int using [Store] { Store.read() }

fn use_generic<P: Store>(value: P) -> Int {
    provide Store = value in { return read(); }
}

fn main() {
    provide Store = Local { value: 7 };
    assert_eq(read(), 7);
    provide Store = Mirror { value: 4 } in { assert_eq(read(), 8); }
    assert_eq(read(), 7);
    assert_eq(use_generic(Mirror { value: 3 }), 6);
}
```

在此範例中，內層呼叫會從 `Mirror` 讀取資料。離開該區塊後，下一次呼叫又會從外層的 `Local` 讀取。若於 `provide Store` 時提供一個數字或不相干地實作了 `read` 方法的型別，將會產生編譯錯誤。

像 `context Storage { fn read(key: Int) -> Int; }` 這樣的一般上下文，會使用具體提供者上可存取的方法。編譯器會針對該提供者的型別引數、接收者（receiver）權限、參數與回傳型別，以及宣告的相依性，檢查每一個必要方法。

透過上下文別名進行的呼叫，會使用在 `provide` 時所選定的方法。在下面這個範例中，`lookup()` 在進入內層區塊前會回傳 `12`，在內層區塊內回傳 `22`，離開後再次回傳 `12`。`scoped_reads()` 則會回傳 `46`。

```verum
context Storage { fn read(key: Int) -> Int; }

type Memory is { offset: Int };
implement Memory {
    fn read(&self, key: Int) -> Int { self.offset + key }
}

fn lookup() -> Int using [Storage as backend] { backend.read(2) }

fn scoped_reads() -> Int {
    provide Storage = Memory { offset: 10 };
    let first = lookup();
    let mut second = 0;
    provide Storage = Memory { offset: 20 } in { second = lookup(); }
    first + second + lookup()
}
```

提供者可以是泛型型別的具體具現化。若某方法自行引入了型別參數（例如 `echo<T>(value: T) -> T`），安裝至一般上下文時可能會通過原始碼檢查，但在位元組碼驗證階段失敗。

提供者具備詞法作用域（lexical scope）。`provide Context = value;` 會持續有效至所屬區塊結束；`provide Context = value in { ... }` 則僅在該主體內有效。巢狀提供者會遮蔽外層值，並在離開作用域時（包含提早回傳）恢復外層值。同一作用域內重複的提供者以及未宣告的上下文名稱都會遭到拒絕。

巢狀的具名函式會透過自身的 `using [...]` 宣告自己的相依性，或在其自身主體內安裝提供者。宣告該函式當下所生效的提供者並不會成為其契約的一部分。實際呼叫時使用的是呼叫點當下生效的提供者。

## 兩者之間的選擇 {#choosing-between-the-two}

| 使用靜態 `@injectable` | 使用動態 `provide`/`using` |
|--------------------------|------------------------------|
| 單例／已知的固定後端 | 依請求作用域或於執行時期選擇 |
| 要求零額外負擔 | 可接受彈性的晚期繫結 |
| 僅有單一合理實作的協定 | 具備多種可行實作的協定 |

兩者亦可混用。例如 `Database` 上下文可在每個請求時動態提供；而 `Metrics` 上下文則可作為編譯時期單例。

## 上下文子句語法 {#context-clause-syntax}

```verum
fn f_req() using [A, B, C] { /* ... */ }           // 必要上下文
fn f_neg() using [A, !Network] { /* ... */ }       // 需要 A，禁止 Network
fn f_cfg() using [A if cfg.debug] { /* ... */ }    // 條件式上下文
fn f_tr()  using [A.readonly()] { /* ... */ }      // 轉換後的能力
fn f_als() using [A as primary] { /* ... */ }      // 別名
fn f_nam() using [db: Database] { /* ... */ }      // 具名（識別碼繫結）
```

完整語法允許在上下文清單中出現五種項目：

```ebnf
extended_context_item = negative_context       (* !Context          *)
                      | conditional_context    (* Context if cond   *)
                      | transformed_context    (* Context.transform()*)
                      | named_context          (* name: Context  OR  Context as alias *)
                      | simple_context ;       (* Context           *)
```

### 負向上下文 {#negative-contexts}

`!Ctx` 代表「此函式不可使用 `Ctx`，且其呼叫的任何函式亦不可使用」。若某函式宣告了 `using [!Ctx]` 卻呼叫了一個在 `using` 子句中包含 `Ctx` 的函式，便違反了契約，編譯器會直接指出：

    Function 'caller' calls 'callee' which requires context 'Zlog',
    but 'Zlog' is excluded via `using [!Zlog]` in 'caller'

:::info{title="編譯器如何處理這種情況"}
這屬於**錯誤**，且建置將會失敗。`Verum.toml`（或舊版小寫 `verum.toml`）中的 `[context] unresolved_policy` 可控制嚴重程度：

| `unresolved_policy` | 結束碼 | 診斷層級 | 訊息顯示 |
|---|---|---|---|
| 未設定（預設） | 非零 | error | 顯示 |
| `"error"` | 非零 | error | 顯示 |
| `"warn"` | 0 | warning | 顯示 |
| `"allow"` | 0 | 無 | 靜默 |

排除項目同樣必須指名真實存在的上下文：`using [!Databse]` 會回報 `error<E605>: undefined context`，而非無聲無息地略過，藉此防止拼字錯誤被誤認為安全保證。
:::

負向上下文用於排除已宣告的執行時期上下文（例如 `Network` 或 `Database`）；它們**並非**編譯時期純粹性的替代品。請使用 `pure fn`（編譯時期計算屬性）標記無副作用的函式，並使用負向上下文群組來禁止特定的注入執行時期相依性：

```verum
using NoExternalIO = [!Network, !Database];

pure fn sum(xs: &List<Int>) -> Int {
    xs.iter().copied().sum()
}

fn format_report(xs: &List<Int>) -> Text using NoExternalIO {
    f"total={sum(xs)}"
}
```

### 上下文群組 {#context-groups}

```verum
using WebRequest = [Database, Logger, Cache, Metrics, Clock];

fn handle(req: Request) -> Response using [WebRequest] { /* ... */ }
```

群組本質上就是具名的清單，彼此之間可以自由組合。

### 轉換後上下文 {#transformed-contexts}

`using` 項目可以呼叫上下文上的方法，之後函式主體看到的便是這些呼叫的**結果**，而非原本提供的上下文：

```verum
context Store {
    fn read(key: Text) -> Maybe<Text>;
    fn write(key: Text, value: Text);
    fn readonly() -> Store;
}

fn analyse() using [Store.readonly()] { /* ... */ }
```

每個區段都是該上下文上的一般方法，且其降階方式正是如此直觀：編譯器取得所提供的上下文、呼叫該具名方法，並將其結果安裝為函式主體的上下文。多個區段會由左向右串接：

```verum
fn audited() using [Store.readonly().traced()] { /* ... */ }
```

轉換名稱並沒有固定清單——只要上下文有宣告即可使用。因此轉換方法的實際語意取決於宣告它的上下文：上述 `readonly()` 回傳一個將 `write` 實作為無操作或 panic 的 `Store`，語言本身不會替你強制驗證該語意承諾。

:::info{title="上下文方法會於編譯時期檢查"}
呼叫上下文未宣告的方法會在編譯時期遭拒絕，並回報 `error<E606>`：

```text
context Store { fn read(url: Text) -> Text; }
fn f(k: Text) -> Text using [Store] { Store.nonexistent(k) }
  -> error<E606>: context `Store` has no method `nonexistent`
```
:::

### 具名與別名上下文 {#named-and-aliased-contexts}

寫為 `Database as db` 或 `db: Database` 的需求會繫結區域變數名稱 `db`。透過該名稱的呼叫會使用為所選上下文宣告註冊的提供者。

同一宣告的兩個別名指向同一個執行時期槽位（slot）。若要同時提供彼此獨立的提供者，請為每個角色分別宣告一個上下文。針對同一宣告使用巢狀 `provide` 會暫時替換其提供者，並在離開作用域時恢復外層繫結。

### 條件式上下文（功能旗標） {#conditional-contexts-feature-flags}

```verum
fn maybe_log(msg: &Text)
    using [Logger,
           Analytics if cfg.analytics_enabled,
           Metrics if cfg.metrics_enabled]
{
    Logger.info(msg);
    @cfg(feature = "analytics_enabled") { Analytics.track(msg); }
    @cfg(feature = "metrics_enabled")   { Metrics.increment("msgs"); }
}
```

在 `using [...]` 內部，`cfg.<flag>` 是由 `Verum.toml` `[features]` 支援的編譯時期條件；在函式主體內部，則請使用 `@cfg(feature = "...")`（請參閱[屬性 → 條件編譯](/zh-tw/docs/language/attributes#conditional-compilation-cfg)）。使用 `--features analytics_enabled` 編譯時會啟用該條件能力；未啟用時則既不要求也不會發出該上下文。

條件也可以是：

- `identifier` —— 編譯時期常數。
- `cfg.identifier` —— 建置功能旗標。
- `platform.linux`、`platform.windows` 等 —— 目標平台。
- `T: Bound` —— 型別約束條件。
- 以上任一條件搭配 `&&`、`||`、`!`、`(…)` 的布林組合。

## 跨非同步邊界的傳遞 {#propagation-across-async-boundaries}

上下文堆疊是**任務區域（task-local）**的。非同步與結構化並行機制會保留它們：

- **`spawn`** 會複製父任務的上下文堆疊。
- **`.await`** 會在暫停點前後保留堆疊。
- 產生器中的 **`for await`** 會在每次 yield 時保留堆疊。
- **`nursery`** 會將堆疊繼承至子任務。
- **通道 `send`/`recv`** **不會**傳遞上下文——通道是資料管道，而非能力管道。

```verum
async fn handle(req: Request) using [Database, Logger] {
    nursery {
        spawn background_task();     // 繼承 Database + Logger
        primary_flow(req).await
    }
}
```

## 上下文協定 {#context-protocols}

`context protocol` 同時具備協定（由型別實作）與上下文（由函式請求）的雙重身分。這正是讓 `Logger` 能同時出現在 `implement Logger for Console {}` 與 `using [Logger]` 中的關鍵設計。

```verum
context protocol Clock {
    fn now(&self) -> Instant;
    fn elapsed(&self, since: Instant) -> Duration {
        self.now() - since
    }
}
```

等價的型別定義形式為 `context type Clock is protocol { ... };`。兩種形式皆保留相同的泛型參數、關聯型別（associated types）、約束條件與上下文方法契約。一般的上下文記錄並非協定，不能作為 `implement` 宣告中的協定；相對地，未加上 `context` 宣告的一般約束協定也不能在 `using [...]` 子句中請求。上下文協定方法除了可以直接呼叫外，也可繫結為方法值（method values）。

重新命名的 `mount` 會保留所選協定的身分識別。透過其 `using` 繫結進行的呼叫會檢查所宣告的引數與回傳型別，包括該方法額外所需的任何上下文。匯入某個型別並不會一併掛載其欄位所使用的型別或上下文；請在自己的原始碼中顯式掛載每一個使用到的名稱。

## 元上下文——編譯時期的鏡像 {#meta-contexts-the-compile-time-mirror}

上下文系統延伸至編譯時期程式設計：`meta fn` 函式使用與執行時期函式**完全相同的 `using [...]` 語法**宣告其能力，差別在於這些上下文由編譯器提供，並在編譯時期以零執行時期成本執行。

```verum
// 執行時期上下文 —— 提供者於呼叫點顯式指定
fn handle(req: Request) -> Response
    using [Database, Logger, Clock] { /* ... */ }

// 元上下文 —— 提供者為編譯器，隱式提供
meta fn derive_eq<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag] { /* ... */ }
```

語言內建十四個元程式設計專用上下文：`BuildAssets`、`TypeInfo`、`AstAccess`、`CompileDiag`、`MetaRuntime`、`MacroState`、`CodeSearch`、`ProjectInfo`、`SourceMap`、`Schema`、`DepGraph`、`MetaBench`、`StageInfo`、`Hygiene`。諸如 `MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` 等複合群組，則呼應了執行時期上下文的 `using WebRequest = [...]` 模式。完整 API 介面請參閱 **[stdlib → meta](/zh-tw/docs/stdlib/meta)**。

## 上下文在何處被抹除 {#where-contexts-are-erased}

靜態提供的上下文（透過具編譯時期解析的 `@injectable`，或單態化呼叫圖中的 `provide`）會被**完全抹除**——產生的程式碼會直接呼叫具體函式。

動態提供的上下文每次存取的成本為從任務區域儲存載入一次指標（約 5–30 ns）。

## 上下文**不是**什麼：刻意不同於代數效應的替代方案 {#what-contexts-are-not-a-deliberate-alternative-to-algebraic-effects}

Verum 的上下文系統是**基於能力的相依性注入**，而非代數效應（algebraic-effect）系統。這項區別是有意識的設計抉擇，由於這兩種機制常被混為一談，值得在此深入剖析。

### 效應系統的傳統 {#the-effect-system-tradition}

在 **Koka**、**Effekt**、**Eff**、**Frank** 與 **OCaml 5** 等語言中，與外部世界的每一個互動（日誌記錄、I/O、非決定性、可變狀態、例外）都被建模為一個由外圍*處理器（handler）*加以詮釋的*效應操作（effect operation）*。處理器能以某個數值恢復（resume）暫停中的計算、中止計算、將其執行多次（支援非決定性搜尋），或與其他處理器組合以堆疊多種詮釋。這將相依性注入、例外處理、協程（coroutines）、產生器、交易式狀態與邏輯程式設計統整於單一優雅的機制之中。

```koka
// Koka —— 將 Logger 作為代數效應
effect log { fun info(msg: string): () }

fun greet(name: string): log () {
  info("greeting " ++ name)   // 這可能會暫停執行！
}

fun main() {
  with handler {
    fun info(msg) { println(msg); resume(()) }   // 處理器決定要做什麼
  }
  greet("world")
}
```

### 為何 Verum 不採用這種設計 {#why-verum-does-not-do-this}

效應操作並非一般的函式呼叫。一項操作原則上可以捕捉自身的延續（continuation），因此每個呼叫點在編譯時都必須假設可能發生堆疊切換。Koka 的證據傳遞轉換（evidence-passing transform）、Effekt 的能力傳遞風格，以及 OCaml 5 基於纖程（fibre）的執行環境皆降低了此成本，但即便從未實際執行恢復（resume）的操作，依然必須承擔完整效應機制的代價。

推動 Verum 設計的實證觀察是：在真實程式碼中，**絕大多數「帶有效應的」操作都只是單純的相依性注入。**「給我一個 `Logger`。」「給我一個 `Database`。」「給我一個 `Clock`。」這些呼叫並不需要捕捉它們的延續；它們需要的是虛擬表（vtable）分派，以及能在測試中被替換為模擬物件（mock）的能力。

### Verum 所做的權衡 {#the-tradeoff-verum-makes}

Verum 的上下文系統以每位系統程式設計師早已熟知的機制來滿足這類常見需求：

| 面向                  | 代數效應（Koka、Effekt、OCaml 5）             | Verum 上下文（`using [...]`）                      |
|-----------------------|-----------------------------------------------|----------------------------------------------------|
| **能力強度**          | 處理器可 `resume`、`abort`、多次喚醒          | 單純虛擬分派；無恢復機制                           |
| **編譯方式**          | 證據傳遞 / CPS / 纖程堆疊切換                 | 針對任務區域儲存進行虛擬表分派                     |
| **單次呼叫成本**      | 即使極簡單的操作仍需數十奈秒                  | 動態時約 5–30 ns，單態化後為零                     |
| **成本模型**          | 每個效應操作皆可能暫停                        | 函式呼叫成本，與操作次數無關                       |
| **測試方式**          | 抽換處理器                                    | 抽換提供者（`provide X = mock`）                   |
| **與非同步的互動**    | 效應涵蓋並取代非同步                          | 非同步與上下文正交，能乾淨地組合                   |
| **心智模型**          | 需學習處理器代數 / 自由單子（free monads）    | 「就是內建語言層級語法的 DI」                      |

至於那 **5%** 確實需要重新詮釋控制流的場景——非決定性搜尋、機率程式設計、回溯語法剖析器、證明搜尋——Verum 提供了元程式設計、策略組合子以及顯式延續（`async`/`await`、協程風格產生器）。這些機制皆不會對程式中的每一個普通函式強加執行時期成本。

### 這在實務上意味著什麼 {#what-this-means-in-practice}

- **`Logger.info` 呼叫是一次虛擬表分派**，而非暫停點。
- **上下文提供者透過詞法作用域進行組合**，而非透過堆疊處理器。
- **為函式簽章加上上下文不會改變其 ABI**（除了增添能力需求外）；產生的程式碼路徑維持相同形態。
- **編譯時期與執行時期的 DI 共用同一表面語法** —— 兩者皆使用 `using [...]`。效應系統不會以這種方式統一編譯時期元程式設計與執行時期 DI。

如果你來自 Koka 或 OCaml 5，需要調整的心智模型是：**Verum 的上下文是有意設計得更節制的。**你失去了 `resume`，但換來隨著程式規模成長依然保持平坦的成本模型、將上下文堆疊直接交給 `spawn` 即可運作的能力，以及完整的相依性注入代數——完全不需要像缺乏語言層級 DI 機制的語言那樣，在外部額外疊加繁瑣的框架儀式。

## 語法定義 {#grammar}

節錄自[語法參考](/zh-tw/docs/reference/grammar-ebnf)：

```ebnf
context_clause   = 'using' , context_spec ;
context_spec     = single_context_spec | extended_context_list ;
single_context_spec
                 = [ '!' ] , context_path , [ context_alias ] , [ context_condition ] ;
extended_context_list
                 = '[' , extended_context_item , { ',' , extended_context_item } , ']' ;

extended_context_item = negative_context
                      | conditional_context
                      | transformed_context
                      | named_context
                      | simple_context ;

context_group_def = 'using' , identifier , '=' , context_list_def , ';' ;
provide_stmt    = 'provide' , ( provide_layer | provide_single | provide_multi ) ;
```

## 實戰範例——組裝 Web 服務 {#worked-example-wiring-a-web-service}

典型的頂層進入點會一次分層提供所有上下文。以下是一份結構草圖，而非獨立可執行程式：`ConsoleLogger`、`PrometheusMetrics`、`HttpServer`、`Request`/`Response` 與 `ok_response` 由應用程式提供——`core` 則內建了 `PgConfig`、`PgAdapter`、`LogLevel` 以及 `SystemClock`（透過 `core.database.sqlite.native.l0_vfs.clock.system_clock()`）。

```verum
context Database {
    fn find_user(auth: Auth) -> Result<User, AppError>;
}

async fn main() -> Result<(), HttpError> {
    let pg_config = PgConfig.new("localhost", 5432, "app", "", "app");
    provide Logger   = ConsoleLogger.new(LogLevel.Info),
            Clock    = system_clock(),
            Database = PgAdapter.connect(&pg_config)?,
            Metrics  = PrometheusMetrics.new()
    {
        let mut server = HttpServer.bind(&":8080").await?;
        server.serve(|req| handle(req)).await?;
    }
    Result.Ok(())
}

async fn handle(req: Request) -> Result<Response, AppError>
    using [Database, Logger, Clock, Metrics]
{
    let now = Clock.now();
    Logger.info(&f"req {req.path} at {now}");
    Metrics.increment("requests.total");
    Result.Ok(ok_response(&Database.find_user(req.auth)?))
}
```

多重 `provide` 形式接受以逗號分隔的繫結與一個**強制性**區塊——這些繫結僅在該區塊內有效。單一繫結則可使用 `provide X = v;` 持續至所屬作用域結束，或使用 `provide X = v { ... }`。

`handle` 函式在其簽章中宣告了它所需的每一項能力。若呼叫某個上下文操作或需要上下文的函式，卻未宣告所需能力（亦未透過 `provide` 提供），將會被拒絕並出現 `error<E613>: context 'Database' used but not declared in function signature`。

這項義務會向上傳遞。從一個未宣告任何上下文的函式呼叫 `handle(req)` 同樣會遭到拒絕：

```verum
fn caller() { handle(req); }
// error<E613>: context `Database` used but not declared in
//              function signature
```

宣告一個*不同的*上下文也無法滿足要求——檢查器會比對名稱，而非僅檢查是否存在 `using` 子句。因此，把呼叫包裝在另一個函式裡並不會遺失需求；這正是「無隱藏狀態」要具備實質意義所必須做到的保證。

測試時可抽換為模擬物件（mock）：

```verum
@test
async fn test_handler() {
    // 一次提供多個上下文：以逗號分隔繫結，共用一個區塊。
    // `in` 僅限定單一繫結的作用域，不會串接。
    provide Database = MockDatabase.new(),
            Logger   = NullLogger.new(),
            Clock    = FakeClock.at(epoch()),
            Metrics  = NullMetrics.new() {
        let req = Request.get("/users/42");
        let resp = handle(req).await.unwrap();
        assert_eq(resp.status.code(), 200);
    }
}
```

:::note{title="這四者中哪些由系統內建、哪些需自行撰寫"}
`core/` 內建了標準執行時期上下文——`Logger`、`Clock`、`Database`、`Metrics` 與位於 `core/context/standard.vr` 中的其他五個上下文，加上 `core/context/random.vr` 中的 `Random`（以及分散於 `core/` 其餘模組中的 24 個領域與元上下文）——以及上述測試替身（test double）之一：`NullLogger`（`core/base/log.vr`）。其餘三個則需由你依據應用程式的結構描述（schema）自行定義：

```verum
// 範例中抽換使用的其餘三者由測試自行宣告，而非由 core 提供。
type MockDatabase is {};
type FakeClock is { at: Instant };
type NullMetrics is {};
```
:::

不需要模擬框架，也不需要 DI 容器。上下文是已宣告的能力介面（而非一般的值型別）；`provide` 會為詞法作用域繫結一個具體實作，編譯器則會驗證其餘一切。

完整建置流程請參閱 [HTTP 服務教學](/zh-tw/docs/tutorials/http-service)。

## 延伸閱讀 {#see-also}

- **[Stdlib → context](/zh-tw/docs/stdlib/context)** —— `Provider`、`Scope` 與 `ContextError` 型別。
- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** —— 上下文如何跨任務流動。
- **[架構 → 執行環境 (θ+)](/zh-tw/docs/architecture/execution-environment)** —— 上下文如何與記憶體／復原／並行機制互動。
- **[架構 → 執行時期分層](/zh-tw/docs/architecture/runtime-tiers)** —— 執行時期如何實作任務區域儲存。
- **[HTTP 服務教學](/zh-tw/docs/tutorials/http-service)** —— HTTP 服務中的端對端上下文注入與模擬測試。
- **[實戰手冊 → 共享狀態](/zh-tw/docs/cookbook/shared-state)** —— 何時適合使用以 `Mutex` 包裝的上下文。
