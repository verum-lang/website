---
sidebar_position: 11
title: "Lint 組態"
description: "Verum 文件：Lint 組態。"
locale: "zh-tw"
canonicalId: "reference/lint-configuration"
canonicalSha256: "a2fb7a680f9c3c5e"
slug: "/zh-tw/docs/reference/lint-configuration"
---

# `[lint]` 組態 {#lint-configuration}

`verum lint` 會從 `verum.toml` 中的 `[lint]` 區塊讀取原則 — 或者若您希望維持資訊清單（manifest）整潔，也可以改用專用的 `.verum/lint.toml`。其結構描述與資訊清單的其他部分（`[verify]`、`[linker]`、`[codegen]`）相互呼應，因此只要您曾組態過 Verum 的任何其他項目，上手就會感到非常熟悉。

它與您過去使用過的 linter 不同之處在於，這些規則能以通用 AST 走訪器無法做到的方式**感知語言特性**：

- **感知精化（Refinement-aware）** — 規則能夠讀取謂詞形式（`Int{ x > 0 }`）並針對多餘或缺失的限制式做出反應。
- **感知權能（Capability-aware）** — `[lint.capability_policy]` 規則是為顯式權能標註所組態（註：`@cap(...)` 目前在屬性驗證器中尚未註冊，使用時會發出 `W0400`；請參閱[屬性登錄表](/zh-tw/docs/reference/attribute-registry)）。
- **感知上下文（Context-aware）** — `using [Database, Logger]` 子句是規則的一等輸入。
- **感知 CBGR 層級（CBGR-tier-aware）** — 受控的 `&`（約 15 ns）與 `&checked`（0 ns）以及 `&unsafe` 會顯示在診斷訊息中，並透過預算規則強制執行每個模組的成本上限。

以下參考文件記載了完整的 `verum lint` 組態結構描述。

## 快速開始 {#quick-start}

預設值相當合理 — 未設定 `[lint]` 區塊的專案會使用 `recommended` 預設集。若要自訂：

```toml
# verum.toml
[lint]
extends = "recommended"           # or "minimal" | "strict" | "relaxed"

# tweak severity per rule
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# rule-specific knobs
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# per-file overrides
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

就是這麼簡單。其餘章節會介紹每一個可用的調整項目。

### 可執行的無 Lint 警告範例 {#runnable-lint-clean-example}

儲存以下檔案並同時執行 `verum lint` 與 `verum run`，即可確認精化型別、借用參數與顯式斷言能順利通過 `recommended` 與 `strict` 預設集檢查：

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## 頂層 `[lint]` {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # base preset (§ Presets)
disabled = []                     # rules to silence (synonym: severity = "off")
denied   = ["deprecated-syntax"]  # rules forced to error severity
allowed  = []                     # rules silenced ("allow" lint-class verbs)
warned   = []                     # rules forced to warn
```

| 鍵 | 型別 | 預設值 | 意義 |
|-----|------|---------|---------|
| `extends` | 字串 | `"recommended"` | 要繼承的內建預設集。請參閱 [§ 預設集](#presets)。 |
| `disabled` | 字串清單 | `[]` | 要完全停用的規則。效果與 `severity.<rule> = "off"` 相同。 |
| `denied` | 字串清單 | `[]` | 強制將嚴重性設為 `error`。 |
| `warned` | 字串清單 | `[]` | 強制將嚴重性設為 `warn`。 |
| `allowed` | 字串清單 | `[]` | 靜音（`disabled` 的同義詞；沿用 libtest 慣例）。 |

## 個別規則嚴重性 {#per-rule-severity}

覆寫規則的預設層級而不將其停用：

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # equivalent to disabled = ["todo-in-code"]
```

接受的值為：`error | warn | info | hint | off`。

執行 `verum lint --validate-config` 可驗證參考的規則名稱、`extends` 預設集／群組以及文件原則布林值。

## 個別規則組態 {#per-rule-configuration}

特定規則的資料表位於 `[lint.rules.<rule_name>]` 下方。目前引擎會讀取三個個別規則組態資料表：

```toml
[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.rules.documentation-policy]
public_must_have_doc = true
```

`LintConfig::rule_config` 會使用 `serde::Deserialize` 預設值以寬鬆方式反序列化個別規則資料表；規則資料表內未知的鍵會被忽略，而非遭到拒絕。

## 個別檔案覆寫 {#per-file-overrides}

針對相對路徑進行 Glob（或子字串）比對：

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

每個覆寫項目接受 `allow`、`deny`、`warn` 與 `disable`。

## 設定檔（Profiles） {#profiles}

透過 `verum lint --profile <name>`（或 `VERUM_LINT_PROFILE` 環境變數）選擇具名設定檔。設定檔預設會繼承，並可覆寫 `extends`、嚴重性清單與個別規則嚴重性：

```toml
[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]

[lint.profiles.dev]
extends = "recommended"

[lint.profiles.legacy]
extends  = "relaxed"
disabled = ["public-must-have-doc"]
```

這與 `[verify.profiles.<name>]` 相對應。在 CI 中呼叫 `verum lint` 時，請傳入諸如 `--deny-warnings` 或 `--format sarif` 等 CLI 旗標。

## 架構與分層 {#architecture-layering}

分層與禁用清單會將模組匯入限制轉化為可機械化強制執行的規則：

```toml
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# direction-aware: "X cannot import from Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

解析方式：每個 `mount X.Y.Z` 都會依據匯入端檔案所屬分層的規則以及任何明確禁用規則進行比對。違規行為會以 `architecture-violation` lint 項目回報。

## 命名慣例 {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # FFI types match foreign convention
```

可辨識的值：`snake_case`、`kebab-case`、`PascalCase`、`camelCase`、`SCREAMING_SNAKE_CASE`、`lowercase`、`UPPERCASE`。無法辨識的值屬於組態載入錯誤。

## Verum 獨有原則區塊 {#verum-unique-policy-blocks}

這些區塊是本 linter 的殺手級功能 — 其他語言都沒有這些功能，因為沒有其他語言在型別層級同時公開精化型別、上下文系統、權能以及分層記憶體模型。

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # public fns: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # refined params imply @verify
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="前瞻性 @cap(...) 屬性狀態"}
下方 `[lint.capability_policy]` 結構描述鍵已可於 `verum.toml` 中解析，但 `@cap(...)` 尚未註冊於編譯器的屬性驗證器中（目前使用 `@cap(...)` 會發出 `W0400`；請參閱[參考資料 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry)）。
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ @cap declaration
require_cap_for_ffi      = true
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

`forbid`、`allow`、`forbid_all` 這些鍵採用類似 VPN 的明確清單模式。解析遵循資訊清單區段的 glob 優先順序（較具體的路徑優先）。

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ &checked / &unsafe required
```

由 `cbgr-budget-exceeded` 讀取。當透過 `measurements` 組態有效的剖析檔案時，lint 會將記錄的 `deref_ns_p99` 值與預算進行比較；否則退回使用每次解參考 15 ns 的靜態估算值。

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # public fn ⇒ @verify(...) required
```

## 文件原則 {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
```

## 命名以外的風格原則 {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
```

## 嚴重性／輸出／修復原則 {#severity-output-fix-policy}

輸出格式、自動修正套用、嚴重性門檻以及警告升級為錯誤的設定，是透過 `verum lint` 上的 CLI 旗標來控制，而非透過獨立的 `[lint.policy]` 或 `[lint.output]` 資訊清單資料表：

- `--fix` — 針對提供結構化編輯的規則套用自動修正。
- `--format pretty|human|json|sarif|github-actions|tap` — 選擇輸出格式。
- `--severity error|warn|info|hint` — 最低回報嚴重性。
- `--deny-warnings` / `--max-warnings <N>` — 出現警告時讓 CI 失敗。
- `--color auto|always|never`（或 `NO_COLOR=1`）— 控制終端機色彩。

## 輸出結構描述（Output schemas） {#output-schemas}

每種 `--format` 皆會產生穩定且已記錄於文件的串流格式 — CI 指令碼與儀表板可以仰賴其結構在修補程式版本之間保持不變。

### `--format human` — 區間底線診斷 {#format-human-span-underlined-diagnostics}

每位 Rust / Python / JS 開發者都熟悉的格式：方括號內的規則代碼、帶有 `--> ` 的檔案路徑、出問題的原始碼行、指向問題欄位的插入符號（caret）底線，以及當規則提供建議時的說明行。對於 `Box::new(5)`，配置診斷會出現在第 13 欄。第二則診斷則指向第 16 欄的 `::` 分隔符號。

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

插入符號長度會涵蓋從該欄開始的類識別字權杖，上限為 80 個字元，以免過長的行佔滿螢幕。ANSI 色彩會透過現有的 `--color` 感知路徑加入；設定 `NO_COLOR=1` 則會以單色輸出相同的診斷訊息 — 對於會剝除 ANSI 的 CI 日誌相當實用。

此格式是給人類閱讀的建議預設格式。為相容於現有解析其輸出的指令碼，`pretty` 格式仍然可用（且仍為預設值）。

### `--format json` — 換行分隔 JSON {#format-json-newline-delimited-json}

每行一個問題。每一行皆帶有 `schema_version`，以便取用端在解析欄位前能斷言自己理解該結構。新增欄位屬於非破壞性變更；重新命名或移除欄位則會遞增版本號。下方的配置診斷已展開以便閱讀。

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| 欄位 | 型別 | 備註 |
|-------|------|-------|
| `event` | 字串 | 診斷行固定為 `"lint"` |
| `schema_version` | 整數 | `1` |
| `rule` | 字串 | Kebab-case 規則名稱 |
| `level` | 字串 | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | 字串 | 相對於呼叫目錄的路徑 |
| `line` | 整數 | 以 1 為起始（1-indexed） |
| `column` | 整數 | 以 1 為起始（1-indexed） |
| `message` | 字串 | 人類可讀的摘要 |
| `fixable` | 布林值 | 當 `--fix` 知道如何修復此問題時為 `true` |
| `suggestion` | 字串 | 取代內容／提示文字。當 `fixable` 為 `true` 時存在；也可能出現在不可自動修復的問題上作為手動操作提示 |
| `fix.edits` | 陣列 | 當自動修復可用時的 LSP 風格結構化編輯。僅出現於具有精確取代範圍的 `fixable` 問題。每個元素為 `{start_line, start_column, end_line, end_column, new_text}`，皆以 1 為起始。新增此欄位為非破壞性變更 — `schema_version` 維持為 1；不理解 `fix` 的取用端將其忽略即可 |

#### 串流與排序 {#streaming-ordering}

當執行時既未使用 `--baseline`（讀取或 `--write-baseline`）也未使用 `--fix` 時，`--format json` 會以**串流模式**執行。每個檔案的單檔階段完成時，診斷就會立即刷新至 stdout，跨檔案的發現則會在跨檔案階段結束時輸出。首字節延遲（Time-to-first-byte）從「整個語料庫的延遲」降至「單一檔案的延遲」— 對於希望在後續檔案仍在分析時就呈現首批問題的 IDE／CI 取用端非常實用。

隨之而來的特性是：**輸出順序並非依檔案排序**。串流順序取決於工作執行緒的完成順序，在 rayon 並行處理下屬於非確定性。診斷在結構描述上穩定的識別鍵為 `(rule, file, line, column)` — 需要已排序清單的取用端應在事後依據這些鍵進行排序。

當套用 `--baseline` / `--write-baseline` / `--fix` 中任何一項時，執行器會退回非串流路徑：所有診斷會先經過緩衝、排序、篩選，然後作為單一區塊輸出。結構描述與欄位集合完全相同；只有順序會改變。

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

每次執行輸出一個 JSON 文件，符合 OASIS SARIF 2.1.0 結構描述。供 GitHub Code Scanning、Azure DevOps 與大多數靜態分析彙整工具使用。層級詞彙的對應如下：

| Verum 層級 | SARIF 層級 |
|-------------|-------------|
| error | error |
| warning | warning |
| info, hint | note |
| off | （省略） |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` 後接 `1..N` 計畫以及每個問題一行的 `ok` / `not ok`。錯誤與警告會輸出 `not ok`；資訊與提示則輸出 `ok ... # SKIP info`，以免嚴格的 TAP 取用端因非阻斷性問題而失敗。每個 `not ok` 皆帶有一個包含規則、層級、檔案、行號與欄位的 YAML 診斷區塊。

### `--format github-actions` {#format-github-actions}

每個問題輸出一行工作流程註記：`::error file=path,line=N,col=M,title=<rule><message>`。訊息中的換行符號會編碼為 `%0A`，使多行訊息能通過 GitHub 以行為單位的註記解析器。

## 原始碼內屬性 {#in-source-attributes}

在不更動 `verum.toml` 的情況下針對單一項目進行覆寫。Kebab-case 規則名稱必須以字串字面值加上引號（若不加引號，`unused-import` 會被剖析為減法 `unused - import`）：

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

選用的 `reason = "..."` 引數用於記錄*為何*將某個 lint 靜音，以供閱讀原始碼的審查者參考。

屬性作用範圍：

- 套用於 `fn` → 涵蓋該函式的原始碼範圍（span）
- 套用於 `type` → 涵蓋該型別宣告的原始碼範圍
- 套用於 `theorem`、`lemma`、`corollary` 或 `axiom` → 涵蓋該宣告的原始碼範圍
- 套用於模組（檔案）層級 → 涵蓋檔案中的每一行

## 規則棄用與遷移 {#rule-deprecations-migration}

當規則重新命名（或排定移除）時，它不會立即消失 — 否則會破壞所有參考它的組態。相反地，該規則會轉移至 *Deprecated（已棄用）* 狀態：它不再觸發自己的診斷，但對它的參考（`[lint.severity]`、`@allow / @deny / @warn`、CLI 旗標）在一個次要版本期間內仍可運作，並會發出一則指向替代規則的提示。

棄用週期如下：

1. **標記為已棄用。** 規則會移至 `DEPRECATED_RULES` 輔助對照表，帶有 `since: "<version>"` 與 `replacement: Some(...)`。`--list-rules` 會將其標註為 `[DEPRECATED — use new-name]`。
2. **一個版本的寬限期。** 在此期間內兩個名稱皆有效；舊名稱的抑制設定仍會套用至新規則的觸發。
3. **移除。** 下一個次要版本會從目錄與已棄用對照表中同時移除該項目。仍參考舊名稱的組態在執行 `--validate-config` 時將會失敗。

在有任何規則透過此棄用工作流程重新命名或退役之前，已棄用規則清單為空。

## Lint 群組 {#lint-groups}

`extends` 除了支援四種內建預設集之外，還支援以 `verum::<group>` 識別代號來啟用選擇性加入（opt-in）的規則家族。當您想一次開啟一組具名規則而不想在 `[lint.severity]` 中逐一列舉名稱時，即可使用群組。

```toml
[lint]
extends = "verum::strict"
```

可用的群組如下：

| 群組 | 成員 |
|-------|---------|
| `verum::correctness` | 所有 error 層級的規則。捕捉實際錯誤的最低限度閘門。 |
| `verum::strict` | 所有安全性與驗證規則，加上所有 error 層級的規則。CI 等級。 |
| `verum::pedantic` | 所有 hint 層級的規則。程式碼庫重構模式。 |
| `verum::nursery` | 實驗性規則（`inconsistent-public-doc`、`unused-public`、`mount-cycle-via-stdlib`）。在所有其他預設集中預設關閉。 |
| `verum::deprecated` | 排定移除的規則；當沒有已棄用規則時為空。 |

執行 `verum lint --list-groups` 可印出每個群組及其目前的成員規則 — 登錄表即為唯一真實來源，因此該指令的輸出永遠與二進位檔實際套用的內容一致。

## 自訂規則 {#custom-rules}

有兩種形式：**子字串模式（substring pattern）**規則（透過 `line.contains` 進行字面子字串比對的快速行級文字掃描）與 **AST 模式（AST-pattern）**規則（感知 AST，嚴格而言更精準 — 會走訪已解析的模組，因此不會針對字串字面值或註解內的子字串誤觸）。每條規則必須恰好提供 `pattern` 或 `[lint.custom.ast_match]` 其中之一。

### 模式規則 {#regex-rules}

```toml
[[lint.custom]]
name        = "no-raw-todo"
pattern     = "TODO:"
message     = "TODO must reference an issue: TODO(#XXXX)"
level       = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
suggestion  = "TODO(#XXXX):"   # optional manual hint
```

`pattern` 與 `paths`/`exclude` 皆使用字面子字串比對（`line.contains(&rule.pattern)` 與 `path.contains(p)`），而非 PCRE 正規表示式或 Shell glob。

### AST 模式規則 {#ast-pattern-rules}

```toml
# 1. Method-call match: any `.method(...)` invocation.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Free-call match: dotted path callee.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Attribute match: any item with this @attribute.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Unsafe-block match: any `unsafe { ... }` block.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

這四個 `kind` 值完整涵蓋了多數團隊所需的 AST 形式 — 方法呼叫、自由呼叫、屬性檢查與 `unsafe` 區塊。每條規則皆透過 `verum_ast.Visitor` 走訪已解析的模組，並以其 `name` 發出診斷，因此內建規則所使用的 `[lint.severity]`、個別檔案覆寫、`@allow(...)` 屬性與 `--severity` 篩選條件，皆會一致地套用至使用者自訂規則。

| 欄位 | 必填 | 意義 |
|-------|----------|---------|
| `name` | 是 | 規則名稱（kebab-case，不得與內建規則衝突） |
| `pattern` | pattern / ast_match 擇一 | 逐原始碼行比對的字面子字串（`line.contains`） |
| `ast_match.kind` | pattern / ast_match 擇一 | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | `method_call` 專用 | 方法名稱（例如 `"unwrap"`）；留空則比對任何方法 |
| `ast_match.path` | `call` 專用 | 點分隔的被呼叫端路徑（例如 `"core.unsafe.from_raw"`）；留空則比對任何自由呼叫 |
| `ast_match.name` | `attribute` 專用 | 不含 `@` 的屬性名稱（例如 `"deprecated"`） |
| `message` / `description` | 是 | 要顯示的訊息內容 |
| `level` / `severity` | 否 | `error \| warn \| info \| hint`；預設為 `warn` |
| `paths` | 否 | 路徑子字串包含規則（`path.contains`） |
| `exclude` | 否 | 路徑子字串排除規則（`path.contains`） |
| `suggestion` | 否 | 隨診斷訊息一併顯示的選用提示文字 |

## 預設集 {#presets}

內建的 `extends` 值。每個預設集會依下表填入嚴重性對照表；明確的 `[lint.severity]` 項目永遠優先於預設集的選擇，因此 `extends = "strict"` 搭配 `severity.deprecated-syntax = "warn"` 會在除了該單一規則外的所有地方維持嚴格設定。

| 預設集 | 行為 |
|--------|-----------|
| `minimal` | 僅保留 `Error` 層級的規則為 error；其餘一律為 `Off`。適合將舊有程式碼移植至 Verum 而不被大量警告淹沒時使用。 |
| `recommended` *（預設）* | 每條規則維持其內建層級。未設定預設集時的預設行為。 |
| `strict` | 所有 error 維持 error；**Safety（安全性）**與**Verification（驗證）**警告會*升級為 error*；其餘維持其層級。CI 等級。 |
| `relaxed` | error 維持 error；warning → info；info → hint。適合作為不中斷建置的僅限 IDE「建議模式」。 |

下表顯示各預設集對常見規則的影響。完整目錄請使用 `verum lint --list-rules` 查看。

| 規則 | 類別 | 預設 | minimal | recommended | strict | relaxed |
|------|---------|---------|---------|------------|--------|---------|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

實作方式：請參閱 `lint` 模組中的 `LintPreset.level_for`。

## 優先順序堆疊 {#precedence-stack}

當 `verum lint` 解析 `(rule, file, item)` 的有效嚴重性時，會依下列順序套用規則 — 優先權最高者優先：

1. **原始碼內屬性** — 項目本身或外圍檔案上的 `@allow("rule")`、`@deny("rule")`、`@warn("rule")`（符合的最小行範圍勝出）。`@allow` 會在執行組態嚴重性查詢之前先捨棄符合的診斷；`@deny` 與 `@warn` 則會設定該項目的診斷層級，除非遭檔案或規則組態項目覆寫。
2. **作用中設定檔** — 透過 `--profile <name>` 或 `$VERUM_LINT_PROFILE`（`[lint.profiles.<name>]`）選取，合併於基礎組態之上。
3. **個別檔案覆寫** — `[lint.per_file_overrides]`（最長符合的 glob 模式勝出）。
4. **個別規則嚴重性** — `[lint.severity]`。
5. **allow / deny / warn / disable 清單** — 頂層 `[lint]`（`disabled`、`allowed`、`denied`、`warned`）。
6. **Extends 預設集或群組** — `recommended` / `strict` / `minimal` / `relaxed` 或 `verum::<group>`。
7. **內建預設值** — 規則本身的固有層級。

空項目或未設定項目會向下遞補。明確的 `off`（或 `allow` / `disable`）會在該層抑制規則。個別規則嚴重性解析完成後，接著套用 CLI 執行期選項：`--severity <level>` 將輸出篩選至達到或高於該門檻的診斷、`--baseline` 靜音基準線內的既有問題，而 `--deny-warnings` / `--max-warnings <N>` 則控制結束狀態。

## CLI 介面 {#cli-surface}

除了 `--fix` 與 `--deny-warnings` 之外：

```bash
verum lint --profile ci                  # active profile
verum lint --explain unused-import       # docs + examples for a rule
verum lint --list-rules                  # every known rule + category
verum lint --list-groups                 # every lint group + member rules
verum lint --validate-config             # config-only validation, exits 0/non-0
verum lint --since origin/main           # only files changed vs ref
verum lint --new-only-since origin/main  # only new issues introduced vs ref
verum lint --severity error              # report at this level or higher
verum lint --format human                # span-underlined human output
verum lint --format sarif > x.sarif      # machine-readable
verum lint --format github-actions       # ::warning file=…::msg annotations
verum lint --max-warnings 50             # fail if warnings exceed budget
verum lint --no-cache                    # bypass the per-file digest cache
verum lint --clean-cache                 # wipe target/lint-cache/ and exit
verum lint --watch                       # watch for changes, re-lint on save
verum lint --threads 4                   # worker count (0 = sequential)
```

`verum lint` **不**接受 `-D`、`-W`、`-A` 或 `-F` 旗標 — 那些旗標屬於 `verum build`，用於編譯器建置 lint（例如 `missing_intrinsic`、`missing_docs`、`missing_param_docs` 與 `doc_integrity`）。若要調整個別 `verum lint` 規則，請使用 `[lint.severity]`、`[lint.per_file_overrides]`、`[lint.profiles.*]` 或原始碼內的 `@allow` / `@deny` / `@warn` 屬性。

### `--max-warnings N` 預算 — `verum lint` {#--max-warnings-n-budget}

當（在套用所有篩選器 — `severity_map`、個別檔案覆寫、`--severity`、baseline、`@allow` 之後）發出的警告超過 N 則時，該次執行即失敗。無論 N 為何，error 一律會導致失敗 — 此預算僅針對警告數量。

| 呼叫方式 | 效果 |
|------------|--------|
| `--max-warnings 0` | 任何警告即失敗。相當於 `--deny-warnings`。 |
| `--max-warnings 50` | 警告數 ≤ 50 時通過，> 50 時失敗。 |
| （省略） | 無上限。有設定 `--deny-warnings` 時套用其語意。 |

在漸進式清理期間典型的 CI 閘門：

```bash
verum lint --severity warn --max-warnings 50
```

隨著團隊修復警告，逐步調低預算。一旦有人新增第 51 則警告，建置就會立刻失敗，確保標準絕不倒退。

## 驗證 {#validation}

`verum lint --validate-config` 會執行組態驗證器並以 0／非 0 結束 — 適合用於 pre-commit 掛鉤與 CI。它會檢查：

1. **文件設定** — 驗證布林值，並拒絕在 `[lint]`、`[lint.documentation]` 與 `[lint.rules.documentation-policy]` 之間出現衝突的 `public_must_have_doc` 宣告。
2. **`extends` 預設集／群組** — 確認 `extends` 指定了已知的預設集（`minimal`、`recommended`、`strict`、`relaxed`）或 `verum::<group>`。
3. **規則名稱** — 檢查 `disabled`、`denied`、`allowed`、`warned` 與 `[lint.severity]` 中參考的每條規則是否皆為已知規則（或已棄用別名，此時會發出遷移通知）。

## 設定範例 {#sample-configs}

### 小型程式庫 — 最低繁文縟節 {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### 生產環境應用程式 — 嚴格模式 {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # hot paths must be tier-promoted

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc = true

[lint.profiles.ci]
extends = "strict"
denied  = ["unused-import"]
```

### 研究用程式碼庫 — 僅限 IDE 建議 {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## 另請參閱 {#see-also}

- **[參考資料 → CLI 指令 → verum lint](/zh-tw/docs/reference/cli-commands#verum-lint)** — 所有旗標說明。
- **[參考資料 → verum.toml](/zh-tw/docs/reference/verum-toml)** — 完整資訊清單結構描述。
- **[參考資料 → 屬性登錄表](/zh-tw/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`。
- **[工具 → CLI](/zh-tw/docs/tooling/cli)** — 快速參考。
