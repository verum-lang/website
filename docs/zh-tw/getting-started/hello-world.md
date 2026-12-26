---
sidebar_position: 4
title: Hello, World
description: "你的第一個 Verum 程式——經典的印出範例、精化型別，以及 SMT 實際運作展示。"
locale: "zh-tw"
canonicalId: "getting-started/hello-world"
canonicalSha256: "4f2acd12efc3ca86"
slug: "/zh-tw/docs/getting-started/hello-world"
---

# Hello, World {#hello-world}

這是一個五分鐘的練習。完成後，你將會：

- 建立一個專案。
- 執行一個 Verum 程式。
- 親眼見識精化型別與 SMT 求解器的實際運作。
- 了解典型 Verum 檔案的結構樣貌。

**先決條件：**[安裝](/zh-tw/docs/getting-started/installation) — 你必須能正常執行 `verum --version`。

## 建立專案 {#create-a-project}

`verum new` 會詢問要使用哪一種語言設定檔（profile）——Verum 提供三種設定檔（`application`、`systems`、`research`），各自選擇不同的預設驗證與安全性設定。傳入 `--profile` 即可預先指定：

```bash
$ verum new hello --profile application
         --> Creating binary project: hello (Application)
         --> Initializing git repository

    Finished Created hello project

Project configuration:
  Language profile: Application
  Profile details:  No unsafe, refinements + runtime checks (80% users)
  Template:         binary

Next steps:
  cd hello
  verum build
  verum run

$ cd hello
$ ls
benches  examples  README.md  src  tests  verum.toml
```

此專案骨架提供：

- **`verum.toml`** — 套件資訊檔（亦接受 `Verum.toml`）。包含 cog 名稱、版本、相依性、預設驗證設定、建置設定檔與執行期設定。
- **`src/main.vr`** — 進入點（二進位執行檔專案）或 `src/lib.vr`（程式庫專案）。
- **`tests/`**、**`benches/`**、**`examples/`** — 建置系統會自動辨識的標準子目錄。

選擇符合專案需求的設定檔：

| 設定檔 | 預設配置 |
|--------|----------|
| `application` | 禁止 `unsafe` 區塊、精化型別＋執行期檢查、預設安全（建議使用） |
| `systems` | 允許 `unsafe` 區塊與 `&unsafe T`、手動記憶體控制、啟用 FFI |
| `research` | 相依型別＋形式化證明＋SMT 驗證 |

完整資訊檔結構請參閱[專案結構](/zh-tw/docs/getting-started/project-structure)。

## 預設程式 {#the-default-program}

`src/main.vr`（由 `application` 設定檔產生）：

```verum
// hello — Verum application
// Profile: application (safe by default, no @unsafe)

mount core.base.{List, Text, Maybe};

fn main() {
    let greeting: Text = "Hello from hello!";
    print(greeting);

    // Semantic types: List (not Vec), Text (not String), Maybe (not Option)
    let items: List<Int> = [1, 2, 3, 4, 5];
    let sum = items.fold(0, |acc, x| acc + x);
    print(f"Sum: {sum}");
}
```

有兩點值得注意：

1. **`print` 是函式**，而不是巨集。沒有 `!`，也沒有 `println!`。
   標準輸出屬於少數不需要明確上下文的內建操作之一——完整清單請參閱 [reference/builtins](/zh-tw/docs/reference/builtins)。
2. **上下文相依性是明確宣告的。**當你的函式需要資料庫、記錄器、時鐘或任何內建功能以外的資源時，你必須明確宣告：`fn handle(...) using [Database, Logger, Clock]`。
   沒有全域隱含狀態，也沒有 `@Autowired`。完整的傳遞規則會在[上下文系統](/zh-tw/docs/language/context-system)章節說明。

## 建置並執行 {#build-and-run}

```bash
$ verum run --interp
Interpreting /path/to/hello/src/main.vr
Hello from hello!
Sum: 15
```

`--interp`（`--tier interpret` 的簡寫）會編譯為 VBC（Verum 位元組碼）並立即執行，不需連結原生執行檔。雖然 `verum new` 將 `verum build` 與 `verum run` 列為後續步驟，但若你只想取得快速回饋，從 `--interp` 起步可以跳過初始的 LLVM AOT 編譯。CLI 也會回報耗時，實際時間取決於你的機器與程式。

若未明確指定模式，專案執行會依循資訊檔中的 `[codegen].tier`，其預設值為 `"aot"`。使用 `verum run --aot` 可編譯並執行原生二進位檔，或先行建置供後續執行：

```bash
$ verum build --release
$ ./target/release/hello
Hello from hello!
Sum: 15
```

release 設定檔預設會啟用最佳化並停用除錯斷言。若要從執行檔移除符號資訊，請明確加上 strip 參數：

```bash
verum build --release --strip
```

二進位檔大小與執行時間取決於你的程式、目標平台與建置組態。請實際量測你預計部署的工作負載。

## 試用格式化字串 {#play-with-a-format-string}

格式化字串使用 `f"..."`：

```verum
fn main() {
    let name = "Verum";
    let version = 1;
    print(f"Hello, {name} v{version}!");
}
```

輸出：

```
Hello, Verum v1!
```

`f"..."` 內的插值會對每個運算式進行型別檢查；`{name}` 與 `{version}` 都會經過型別推論，並透過各自的 `Display` 實作轉換為文字。完整的格式字面值語法（包含如 `{value:04}` 的格式規格）請參閱 [language/tagged-literals](/zh-tw/docs/language/tagged-literals)。

## 加入精化型別 {#adding-a-refinement-type}

精化型別會將述詞（predicate）附加到型別上。每個值都必須滿足該述詞——並於編譯期進行檢查。

更新 `src/main.vr`：

```verum
type Greeting is Text { !self.is_empty() && self.len() < 100 };

fn greet(name: Text { self.len() <= 50 }) -> Greeting {
    let msg = f"Hello, {name}!";
    print(msg);
    msg
}

fn main() {
    greet("World");
    greet("Verum");
}
```

`Greeting` 是受精化述詞約束的 `Text`，而 `name` 被限制為 `self.len() <= 50`。限制輸入參數的範圍正是讓回傳合約得以被證明的關鍵：若 `Text` 沒有上界，`"Hello, " + name + "!"` 的長度可能會超過 100 位元組，任何求解器都無法證明 `Greeting`。加上 `name.len() <= 50` 後，每個回傳值的長度必定介於 8 到 58 之間，因此 `!self.is_empty() && self.len() < 100` 永遠成立。

當精化條件落在求解器的可判定片段（decidable fragment）內時，SMT 後端會靜態解除該驗證義務，且**不會產生任何執行期檢查**。在 `application` 設定檔下，凡是求解器無法靜態證明的檢查，都會退回為執行期斷言。

## 觀察編譯器拒絕不可能成立的精化條件 {#seeing-the-compiler-reject-an-impossible-refinement}

使用 `verum verify` 透過 SMT 後端來解除精化義務。試試一個編譯器能明確證偽的精化條件：

```verum
type Positive is Int { self > 0 };

fn return_zero() -> Positive {
    0            // COMPILE ERROR: 0 does not satisfy {self > 0}
}

fn main() {
    let x: Positive = return_zero();
    print(f"x = {x}");
}
```

```bash
$ verum verify src/main.vr
         --> Verifying src/main.vr
error<E500>: refinement constraint failed: {… > 0}
  --> src/main.vr:4:5
  │
2 │ 
3 │ fn return_zero() -> Positive {
4 │     0
  │     ^
5 │ }
6 │ 
  │
error: compilation failed with 1 error
```

在 `application` 設定檔中，對於靜態檢查無法消解的精化條件，`verum build` 會退回為執行期檢查。獨立的 `verum verify` 進入點則會執行專用的 SMT 管線——經由 `verum_smt::SmtBackendSwitcher` 路由，依據述詞的理論組合選擇適配器或投資組合策略（portfolio）。由求解器證明成立的精化條件會在執行期被消除；無法解除的精化條件則在 `application` 設定檔下退回為執行期斷言。

對於無界輸入上的精化條件（例如對由任意 `Text` 參數組成的 f-string 設定長度上界），SMT 的能力取決於該述詞是否符合所選求解器的可判定片段。完整的決策矩陣請參閱 [verification/gradual-verification](/zh-tw/docs/verification/gradual-verification)。

## 新增測試 {#adding-a-test}

`verum new` 已經產生了 `tests/main_test.vr`，內含兩個起始測試（`test_example`、`test_semantic_types`）——它們會與你現在新增的測試一起執行，因此看到四個測試而非兩個時不用驚訝。建立 `tests/greet_test.vr`。測試檔案不需要為所屬的 cog 加上 `mount`；因為測試屬於同一個 cog，`greet` 直接就在作用域內：

```verum
@test
fn greet_returns_non_empty() {
    let result = greet("Verum");
    assert(!result.is_empty());
    assert(result.len() < 100);
}

@test
fn greet_includes_name() {
    let result: Text = greet("Alice");
    assert(result.contains("Alice"));
}
```

執行測試：

```bash
$ verum test
     Testing hello v0.1.0 (aot)

running 4 tests (tier=aot, threads=2)
test greet_test::greet_returns_non_empty ... ok (…)
test greet_test::greet_includes_name ... ok (…)
test main_test::test_example ... ok (…)
test main_test::test_semantic_types ... ok (…)

test result: ok. 4 passed; 0 failed; 0 ignored; 4 total; finished in …
```

`verum test` 會將每個測試建置並執行為原生二進位檔——如標頭所示的 `tier=aot`——因此第一次執行時每個測試都會耗費一次 AOT 編譯時間。這裡省略了耗時數字，因為該時間主要取決於編譯耗時與你的機器效能。

:::note{title="為什麼第二個測試要寫 `let result: Text`"}

`greet` 回傳的是 `Greeting`，也就是 `Text` 的精化型別。對該值呼叫 `.contains` 會經過 AOT 方法分派，目前在該路徑下會遺失基礎型別而中止——`verum test` 預設以 `tier=aot` 執行，因此在該模式下會失敗，但在直譯器下則能通過。透過基礎型別繫結即可避開此問題。同一個值上的 `.len()` 與 `.is_empty()` 則不受影響，這也是第一個測試不需要型別標註的原因。

:::

`@test` 用於將函式標記為測試。測試預設會平行執行；測試篩選與選項請參閱 [tooling/cli](/zh-tw/docs/tooling/cli)。

## 你剛剛完成了什麼 {#what-you-just-did}

你完成了以下事項：

- 使用 `verum new` 建立了一個專案。
- 呼叫了編譯器內建的 `print`（不需要 `using [...]` 子句），並看到當函式需要 `FileSystem`、`Logger` 或自訂 `IO` 上下文等執行期相依性時，如何以 `using [...]` 明確宣告。
- 撰寫了一個帶有精化型別檢查的函式，透過限定輸入範圍使其回傳不變量可被證明。
- 親眼看到 `verum verify` 以編譯期錯誤拒絕無法滿足的精化條件。
- 撰寫並執行了測試。

這就是日常使用 Verum 的完整輪廓。每個程式都會：

1. 讓 `print` 這類內建函式保持簡潔，同時以 `using [...]` 上下文明確宣告外部執行期相依性（與編譯期推論的計算屬性如 `IO` 或 `Pure` 相互獨立）。
2. 將不變量附加於型別（精化型別）與函式（`requires` / `ensures`）。
3. 交由編譯器驗證靜態檢查器能證明的部分；其餘則交由 SMT 解除。
4. 僅在尚未撰寫證明的地方退回為執行期斷言。

## 下一步 {#next}

- **[心智模型與語言對照表](/zh-tw/docs/getting-started/mental-model)** — 從 Rust、TypeScript、Go 與 C++ 轉來的並列語法對照，以及五個核心典範轉移。
- **[語言導覽](/zh-tw/docs/getting-started/tour)** — 用十分鐘瀏覽語言的其餘特性。
- **[專案結構](/zh-tw/docs/getting-started/project-structure)** — `verum.toml`、模組、cog 套件、工作區配置。
- **[型別安全 CLI 工具教學](/zh-tw/docs/tutorials/cli-tool)** — 從頭打造一個小巧實用的程式（30 分鐘）。
- **[工程原則](/zh-tw/docs/foundations/principles)** — 塑造 Verum 每項決策的十大工程原則。
