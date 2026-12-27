---
sidebar_position: 7
title: 指令碼模式
description: 具備零樣板程式碼、行內求值、按需載入預載環境、結束代碼傳播、細粒度權限，以及直譯器或原生 AOT 執行的單檔案 Verum 指令碼。
locale: "zh-tw"
canonicalId: "getting-started/script-mode"
canonicalSha256: "fe391abadaafbd1e"
slug: "/zh-tw/docs/getting-started/script-mode"
---

# 指令碼模式 {#script-mode}

Verum 指令碼是包含頂層陳述式的單一 `.vr` 檔案。
它們可使用語言完整的型別系統、記憶體模型與標準程式庫，
而無需 `verum.toml`、明確的 `fn main()`，或重複的 `mount` 樣板程式碼。

本頁說明指令碼模式所支援的功能、如何撰寫與執行 Verum 指令碼，
以及剖析器、CLI 與執行時期所強制執行的契約。

---

## 快速開始 {#quick-start}

將這個獨立檔案儲存為 `squares.vr`，並直接使用 `verum run squares.vr` 執行——不需要 `Verum.toml` 資訊清單：

```verum
fn sum_squares(nums: &List<Int>) -> Int {
    let mut total = 0;
    for n in nums {
        total += n * n;
    }
    total
}

fn main() {
    let values = List.from([1, 2, 3, 4]);
    assert_eq(sum_squares(&values), 30);
    print(f"script-mode ok: sum_squares={sum_squares(&values)}");
}
```

## 原始碼形式與執行後端 {#two-execution-roles-three-invocation-modes}

Verum 區分 `.vr` 原始碼可扮演的兩種**角色**：

- **Verum 應用程式**宣告 `fn main()` 且沒有指令碼標頭。它會在直譯器中執行
  （`verum run file.vr`）或編譯為原生執行檔
  （`verum run --aot file.vr` / `verum build file.vr`）。

- **Verum 指令碼**在第 0 個位元組以 `#!` shebang 開頭（相容 UTF-8 BOM），
  或包含行內 PEP-723 風格的 `// /// script` 中繼資料區塊。頂層陳述式會透過
  合成的進入點包裝器，依原始碼順序執行。當使用 shebang 的可執行檔案偏好明確的進入函式時，
  指令碼也可以只宣告 `fn main()` 而不含頂層陳述式。

執行後端會決定該進入點是在 VBC（Verum 位元組碼）直譯器（Tier 0）中執行，
或是編譯為原生執行檔（Tier 1 AOT）執行：

| 後端 | 原始碼形式 | 呼叫方式 | 識別訊號 |
|---|---|---|---|
| **直譯器** | 應用程式 | `verum run file.vr [-- args…]` | `fn main()`（同步或非同步） |
| **AOT** | 應用程式 | `verum run --aot file.vr` / `verum build file.vr` | `fn main()` |
| **直譯器** | 指令碼 | `verum file.vr [args…]` *或* `./file.vr` | 第 0 位元組的 `#!` shebang |
| **直譯器** | 指令碼 | `verum run [--interp] file.vr [-- args…]` | `#!` 或 `// /// script` |
| **AOT** | 指令碼 | `verum run --aot file.vr [-- args…]` | `#!` 或 `// /// script` |
| **獨立執行檔** | 指令碼 | `verum build file.vr` | `#!` 或 `// /// script` |
| **行內 / 標準輸入** | 指令碼 | `verum -e '<code_or_expr>'` / `verum -` | 隱含指令碼模式 |
| **監看** | 指令碼 | `verum watch file.vr [--aot] [--clear] [-- args…]` | 存檔時重新執行 |

沒有 shebang 的 `.vr` 檔案無法使用裸露的 `verum file.vr` 簡寫；
以裸露方式呼叫會印出直接的修復建議：

```text
$ verum hello.vr
error: `hello.vr` looks like a Verum source file but is missing a `#!` shebang line.

The bare `verum hello.vr` shorthand is reserved for **scripts**, which must
declare a shebang at byte 0 (e.g. `#!/usr/bin/env verum`). Choose one of:

  • Run as a library/binary entry point:  verum run hello.vr
  • Convert to a script:                  add `#!/usr/bin/env verum` as the first line
```

---

## 第一支指令碼 {#your-first-script}

將以下內容儲存為 `hello.vr` 並賦予執行權限：

```verum
#!/usr/bin/env verum
print("hello from Verum");
```

```bash
chmod +x hello.vr
./hello.vr                  # 作業系統 shebang 執行
verum hello.vr              # 裸露呼叫（Tier 0，快取的 VBC）
verum run --aot hello.vr    # 原生執行檔（Tier 1，透過 execve 執行快取的 AOT）
verum build hello.vr        # 獨立的原生可執行檔
```

（`verum build` 上的 `-o <FILE>` 保留給搭配 `--emit-obj` 或 `--emit-asm` 的終端輸出使用；建置獨立的原生可執行檔時，會寫入至 `verum build` 所印出的預設輸出路徑。）

編譯後的位元組碼會快取在 `~/.verum/script-cache/`（採用 LZ4 壓縮並具備
自動 LRU 淘汰機制），而編譯後的原生執行檔則快取在
`~/.verum/script-aot-cache/`。兩個快取皆會對進入點原始碼、編譯器識別資訊、
執行旗標、權限原則、語言特性、內嵌標準程式庫摘要，以及每一個遞移的本地相依項目計算雜湊。

---

## 行內求值與標準輸入 {#inline-eval-and-stdin}

針對快速單行指令與殼層管線，可使用 `-e` / `--eval` 直接傳入程式碼，
或透過 `-` 從管線輸入原始碼：

```bash
verum -e '21 * 2'                        # 純運算式會自動印出：42
verum -e 'let x = 21; print(x * 2)'      # 多陳述式指令碼會依原樣執行
echo 'print(f"sum={6 * 7}");' | verum -  # 從標準輸入讀取指令碼
```

行內 `-e` 與 `-` 呼叫會在記憶體中執行，不會建立暫存檔案或污染磁碟上的指令碼快取；
無論目前工作目錄是否包含 `verum.toml`，都會在 `<eval>` 或 `<stdin>` 下回報精確的 1 起算行號。

---

## 零樣板按需載入的指令碼預載環境 {#script-prelude}

指令碼執行日常指令碼工作時，不需要樣板化的 `mount` 宣告。
當指令碼參考下列任一未繫結識別字時，編譯器只會自動注入實際使用到的精確選擇性 `mount` 宣告——
對未使用的模組零額外開銷，且完全不污染程式庫的 `core.prelude`：

- **處理程序與環境**：`args`、`arg`、`args_count`、`env`、`env_var`、
  `var`、`var_opt`、`set_var`、`remove_var`、`exit`、`die`
- **檔案與路徑**：`read_file`、`read_to_string`、`write_file`、`read_bytes`、
  `write_bytes`、`File`、`Path`、`PathBuf`、`fs`
- **資料、文字與殼層**：`json`、`JsonValue`、`toml`、`Regex`、`sh`、
  `sh_check`、`ShellCommand`、`Escaper`、`glob`、`glob_files`、`glob_dirs`
- **時間與 HTTP**：`Duration`、`Instant`、`Http1Client`

使用者宣告、明確的 `mount` 陳述式與頂層 `let` 繫結一律具有較高優先權，並能乾淨地遮蔽預載名稱。

```verum
#!/usr/bin/env verum
let path = args()[1];
let raw = read_file(&path)?;
let doc = json.parse(&raw)?;
print(f"loaded {raw.len()} bytes");
```

---

## 頂層陳述式、`?` 錯誤傳播與 `sh#` 字面值 {#top-level-statements}

在指令碼模式中，陳述式與宣告可以依原始碼順序自由混用：

```verum
#!/usr/bin/env verum

// 1. let 繫結與頂層 `?` 錯誤傳播（Result 或 Maybe）。
let raw = read_file(&"config.json")?;
let doc = json.parse(&raw)?;

// 2. 具備自動 POSIX 跳脫（針對 ${expr}）的殼層命令字面值。
let user_input = "hello world";
let cmd = sh#"echo ${user_input}";
print(cmd.as_text());

// 3. 頂層 defer / errdefer 與 unsafe 區塊。
defer print("(cleanup ran)");

// 4. 與陳述式並存的輔助宣告。
fn shout(s: Text) -> Text {
    s.to_uppercase()
}

print(shout("done"));
```

- **頂層 `?`**：在指令碼中可同時用於 `Result<T, E>` 與 `Maybe<T>`，無需宣告回傳型別。
  當遇到 `Err(e)` 或 `None` 時，Tier 0 與 Tier 1 AOT 皆會將錯誤酬載印至 `stderr`，
  並以非零的結束狀態終止執行。
- **作用域限定的 `await` 偵測**：僅當 `await` 出現在頂層時，指令碼才會成為非同步。
  巢狀位於 `async { ... }` 區塊、閉包或 `async fn` 宣告內的 `await`，
  不會強制將頂層指令碼轉為非同步。
- **殼層字面值（`sh#"..."`）**：每一個 `${expr}` 插值在建構 `ShellCommand` 前，
  都會透過 `Escaper.posix` 自動進行殼層跳脫。僅在刻意拼接受信任的殼層語法時，
  才使用 `$unsafe{expr}`。

---

## 結束代碼 {#exit-codes}

指令碼的尾部運算式值在 Tier 0 與 Tier 1 AOT 中，會以相同方式控制處理程序的結束狀態：

### 規則 1 — 結尾的 `Int` 成為結束代碼 {#rule-1-tail-int-becomes-the-exit-code}

```verum
#!/usr/bin/env verum
print("doing work");
42
```

```bash
$ ./script.vr; echo "exit=$?"
doing work
exit=42
```

### 規則 2 — 結尾的 `Bool` 遵循 Unix 慣例 {#rule-2-tail-bool-follows-unix-convention}

`true` 以 `0`（成功）結束；`false` 以 `1`（失敗）結束：

```verum
#!/usr/bin/env verum
let ok = check_thing();
ok
```

### 規則 3 — 其他型別皆以 `0` 結束 {#rule-3-anything-else-exits-0}

除非指令碼發生 panic、透過 `?` 傳播失敗，或呼叫 `exit(code)`，否則
`Unit`（`()`）、`Float`、`Text` 以及結構化數值皆會以 `0` 結束。

---

## 行內中繼資料（`// /// script`）與 `[profile]` {#frontmatter}

指令碼可在選用的 shebang 之後（或於沒有 shebang 的檔案頂部），
將 TOML 中繼資料嵌入 `// /// script` … `// ///` 單行註解中：

```verum
#!/usr/bin/env verum
// /// script
// verum = ">=0.1.0"
// dependencies = [
//   { name = "helpers", path = "./helpers" }
// ]
// permissions = ["fs:read=./data", "env=APP_MODE"]
//
// [profile]
// tier = 1
// opt-level = 2
// verify = "auto"
// ///

let mode = var(&"APP_MODE")?;
print(f"mode={mode}");
```

支援的欄位如下：

- `verum`：最低 Verum 工具鏈版本需求（semver 規格，於執行前檢查）。
- `dependencies`：簡短形式（`"json@1"`）或長形式表格
  （`{ name = "helpers", path = "./helpers", version = "...", git = "..." }`）的行內 cog 相依性。
  本地 `path` 相依性也會由 `verum lsp` 自動解析，以支援懸停提示、自動補全、診斷資訊與跳至定義。
- `permissions`：由執行時期強制執行的細粒度權能授權。
- `edition`：語言版本字串（僅供參考資訊）。
- `[profile]`：個別指令碼的預設執行設定（`tier = 0 | 1`、`opt-level = 0..=3`、
  `verify = "auto" | "runtime" | "proof" | "thorough" | "certified"`）。設定
  `tier = 1` 時，無需傳入 `--aot` 即可自動選擇快取的 Tier-1 AOT 執行方式。
- `[run]`：執行時期預設值，包含 `default-permissions = [...]`，會與
  `permissions` 及 CLI `--allow` 旗標合併生效。

---

## 監看模式 {#watch-mode}

使用 `verum watch`，可在獨立指令碼檔案或其同級 `.vr` 檔案變更時自動重新執行：

```bash
verum watch deploy.vr --clear               # Tier 0 直譯器
verum watch bench.vr --aot -- --iterations 5 # 帶有轉送引數的 Tier 1 AOT
```

---

## 為何要在可驗證語言中撰寫指令碼 {#why-scripts-in-a-verified-language}

Verum 指令碼繼承了與編譯應用程式相同的保證：

- **精化型別**：`let port: Int { self >= 1024 && self <= 65535 } = …`
  會在指令碼執行 I/O 前進行檢查。
- **記憶體安全**：三層 CBGR（基於權能與世代的參考）以 `< 15 ns` 的檢查預算保護預設的 `&T` 參考，
  而 `&checked T` 則在編譯期經靜態驗證為安全，達成 `0 ns` 額外開銷。
- **計算屬性與明確上下文**：編譯期屬性（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）
  與明確的 `using [...]` 相依性上下文在指令碼與二進位檔中運作方式完全一致。
- **完整的標準程式庫**：JSON、TOML、HTTP、SQLite、正規表達式、glob、殼層 DSL，
  以及結構化並行 nursery 皆開箱即用。
- **相同的形式化驗證器**：在指令碼內的函式加上 `@verify(formal)`，
  稽核程式庫的同一套驗證管線也會驗證該指令碼的契約。

---

## 使用權限將指令碼沙盒化 {#sandboxing-scripts-with-permissions}

CLI 會在執行時期與原生閘道上強制執行明確的權限授權。
既無 frontmatter `permissions` 也無 CLI 權限旗標的原始碼，會保留無限制的執行權限。
明確設定 `permissions = []`、`default-permissions = []` 或 `--deny-all`，
則會套用零授權的全拒原則。

### 宣告授權 {#declaring-grants}

每個授權皆包含一個**種類（kind）**與一個選用的逗號分隔**目標清單（target list）**：

| 種類 | 意義 | 可指定目標 |
|---|---|---|
| `fs:read` | 讀取檔案與中繼資料 | 是（`fs:read=./data`）— 具詞法 `..` 正規化的路徑前綴 |
| `fs:write` | 寫入、建立、重新命名或移除檔案 | 是（`fs:write=./out`）— 與 `fs:read` 分離 |
| `net` | TCP/UDP/HTTP 對外連線與監聽 | 是（`net=api.example.com:443`、`net=*.example.com:443`、`net=:8080`） |
| `env` | 讀取、列舉（`env.vars()`）與變更環境變數 | 是（`env=PATH,APP_MODE`） |
| `run` | 衍生子處理程序與殼層命令 | 是（`run=git`、`run=/usr/bin/env`） |
| `ffi` | 原始 FFI / 系統呼叫邊界 | 是（符號名稱） |
| `time` | 特權時鐘變更 | 否（僅限全面授權） |
| `random` | 主機 CSPRNG 種子設定 | 否（僅限全面授權） |

檔案系統授權強制執行嚴格的讀寫分離與詞法路徑正規化：授予 `fs:read=./data`
允許讀取 `./data/file.txt`、拒絕寫入 `./data/file.txt`，並阻擋諸如
`./data/../secret.txt` 的目錄遍歷逃逸。環境授權會過濾 `env.vars()` 列舉，
並同時把關讀取（`var`、`var_opt`）與變更（`set_var`、`remove_var`）操作。

### CLI 覆寫 {#cli-overrides}

```bash
verum run --allow=fs:read=./logs script.vr    # 新增唯讀前綴授權
verum run --allow=env=APP_MODE script.vr      # 授予單一環境變數鍵值
verum run --deny-all script.vr                # 拒絕所有授權
verum run --allow-all script.vr               # 授予所有作用域
verum script.vr                               # 使用 frontmatter 原則
```

CLI `--allow` 旗標會擴增 frontmatter 中的授權。`--deny-all` 與 `--allow-all`
為互斥的覆寫選項。權限模式與授權皆會混入 VBC 與 AOT 的快取鍵值中，
因此受限的執行絕不會重用無限制的快取項目。

### 強制執行：跨層級一致的原則模型 {#enforcement-same-policy-model-across-tiers}

* **直譯器（Tier 0）**：`PermissionRouter` 在熱路徑 `(scope, target_id)` 快取之後，
  同時檢查雜湊鍵控（`PermissionAssert` / 原始系統呼叫）與結構化字串目標（`check_target`）原則。
  遭拒的檔案系統、網路與殼層操作會回傳具型別的 `PermissionDenied` 錯誤；
  遭拒的環境變數或原始系統呼叫檢查則會引發權限遭拒 panic。

* **AOT（Tier 1）**：解析後的原則會在編譯期烘焙至原生二進位檔中。
  無條件允許的 `PermissionAssert` 位置會被完全消除；遭拒的位置會降級為
  無條件的錯誤中止；特定目標授權則會降級為精簡的 target-id 檢查。

### 強制執行限制 {#enforcement-limits}

指令碼權限屬於語言執行時期的權能層，並非作業系統層級的容器或核心沙盒。
執行時期邊界表之外未分類的原始 FFI 符號會繞過 FFI 閘道，且 `Memory` 與 `Cryptography`
作用域預設保持開放。內嵌的 `Engine`、編譯後的 `Session` 與巢狀 `World` 執行路徑
會各自獨立管理權能繼承。針對不受信任的程式碼，請將 Verum 指令碼權限與
作業系統層級的隔離機制（容器、seccomp 或 macOS 沙盒設定檔）結合使用。

### 通訊格式契約 {#wire-format-contract}

直譯器與原生後端針對 `PermissionAssert` 共用一套穩定的位元組標籤對應表：

| 位元組 | 作用域 |
|---|---|
| 0 | `Syscall` |
| 1 | `FileSystem` |
| 2 | `Network` |
| 3 | `Process` |
| 4 | `Memory` |
| 5 | `Cryptography` |
| 6 | `Time` |
| 7 | `FsRead` |
| 8 | `FsWrite` |
| 9 | `EnvRead` |
| 10 | `EnvWrite` |

未知的位元組（`>= 11`）會收斂為 `Syscall`，使異常的呼叫點在更嚴格的閘控下
採取預設失敗關閉（fail-closed）的行為。

---

## 契約保證 {#the-contract}

1. **明確的指令碼訊號**：第 0 位元組的 `#!` shebang（相容 BOM）、行內 `// /// script`
   frontmatter 區塊，或明確的行內 / 標準輸入模式（`verum -e` / `verum -`）
   皆會啟用指令碼剖析。
2. **與應用程式清晰分離**：沒有指令碼標頭的程式庫與應用程式模組不受影響，
   具備零包裝器額外開銷。
3. **層級一致性**：直譯器（Tier 0）與原生 AOT（Tier 1）在進入點解析、結束代碼、
   頂層 `?` 錯誤處理、`sh#` 跳脫與快取失效規則上完全一致。
