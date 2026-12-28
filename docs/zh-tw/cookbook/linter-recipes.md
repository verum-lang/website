---
sidebar_position: 36
title: "Linter 實戰範例"
description: "Verum 文件：Linter 實戰範例。"
locale: "zh-tw"
canonicalId: "cookbook/linter-recipes"
canonicalSha256: "4ebb9511484db5e5"
slug: "/zh-tw/docs/cookbook/linter-recipes"
---

# Linter 實戰範例 {#linter-recipes}

可直接複製貼上使用的片段，協助你將 `verum lint` 順暢整合進日常開發工作流。關於 `[lint]` 結構定義請參閱 **[參考手冊 → Lint 設定](/zh-tw/docs/reference/lint-configuration)**；關於個別規則語意請參閱 **[參考手冊 → Lint 規則](/zh-tw/docs/reference/lint-rules)**。

## 快速入門 {#quick-start}

在執行 `verum lint` 之前，先從一個符合 lint 規範的 Verum 模組開始——具備明確的細化型別（refinement）、窮盡分支，且不含任何未使用的繫結：

```verum
type LintScore is Int { 0 <= self && self <= 100 };

fn grade(score: LintScore) -> Text {
    if score >= 90 {
        "pass"
    } else if score >= 70 {
        "warn"
    } else {
        "fail"
    }
}

fn main() {
    let clean: LintScore = 98;
    let borderline: LintScore = 75;
    assert_eq(grade(clean), "pass");
    assert_eq(grade(borderline), "warn");
    print(f"linter ok: {grade(clean)}");
}
```

## 本機「目前哪裡有問題」 {#local-what-s-broken-right-now}

```bash
verum lint                        # 以預設嚴重性執行所有內建規則
verum lint --format human         # 附帶底線標記、色彩與人類可讀格式
verum lint --format json | jq .   # NDJSON 格式，便於臨時分析
verum lint --explain todo-in-code # 查看單一規則的完整說明文件
verum lint --explain todo-in-code --open  # 在瀏覽器中開啟該規則的文件頁面
verum lint --list-rules           # 列出執行檔支援的所有規則
verum lint --list-groups          # 列出 verum::strict / verum::nursery / verum::pedantic 等群組
verum lint --watch                # 存檔時自動重新檢查（去抖動 300 ms）
```

`--format human` 的輸出格式對於熟悉 rust / clippy / ruff 的使用者而言毫不陌生 — 方括號內含規則代碼、以 `--> ` 標示檔案路徑、以插入符號（caret）畫出底線的原始碼行，以及修正建議。在 CI 日誌中可設定 `NO_COLOR=1`。

## 透過基準線漸進採用嚴格模式 — `verum lint` {#adopting-strict-mode-incrementally-with-a-baseline}

在已經存在 200 個警告的程式碼庫中開啟更嚴格的 lint 預設集，往往會落入「*構想很好，但永遠無法落實*」的經典困境。`--write-baseline` 會將目前狀態快照並存成一個納入版本控制的 JSON 檔案；之後的執行只會針對**不在**基準線中的新問題失敗。

```bash
# 1. 對目前的 N 個問題建立快照，並提交該檔案。
verum lint --write-baseline
git add .verum/lint-baseline.json
git commit -m "chore: seed lint baseline"

# 2. 從現在起，CI 僅會因「新增」的問題而失敗。既有的 200 個
#    警告會暫時靜音，直到團隊有餘裕逐一處理為止。
verum lint --severity warn --max-warnings 0
```

當有人修復了某個舊警告後，該規則就不會再觸發，因此下一次執行 `--write-baseline` 時會自動將該筆紀錄從基準線移除（未出現在當前執行結果中的項目會自動遭到修剪）。

比對原則：
- `(rule, file, message_hash)` 三者必須完全一致。
- 行號位置允許在 ±5 行內浮動 — 將一則 TODO 註解往下移動三行並不會解除抑制。超過 ±5 行則會被視為新觸發的問題。

CLI 旗標：

| 旗標 | 效果 |
|------|------|
| `--baseline FILE` | 從指定 FILE 讀取抑制清單（若 `.verum/lint-baseline.json` 存在則預設使用）。 |
| `--no-baseline` | 本次執行停用基準線查詢。 |
| `--write-baseline` | 將本次執行產生的問題集快照寫入 FILE；即使存在問題仍以 0 結束。 |

預設基準線路徑會自動偵測 — 只要 `.verum/lint-baseline.json` 存在，無須任何旗標就會自動套用。因此在建立基準線之後，直接執行 `verum lint` 就會照預期運作。

## Pre-commit 掛鉤 {#pre-commit-hook}

最快的作法 — 一行指令即可完成，無須複製貼上：

```bash
verum hooks install
```

這會寫入 `.git/hooks/pre-commit`，在提交前執行 `verum lint --since HEAD --severity error` 與 `verum fmt --check`。該指令碼內含標頭識別記號，因此 `verum hooks uninstall` 只會移除我們寫入的掛鉤 — 手動撰寫的掛鉤絕不會被無聲覆寫清除。

```bash
verum hooks status            # 檢查掛鉤是否已安裝，以及是否由本工具建立
verum hooks install --force   # 覆寫既有的掛鉤
verum hooks uninstall         # 移除（僅限由我們管理的掛鉤）
```

當你需要自訂掛鉤（例如額外檢查或專案專屬閘門）時，可使用以下手動設定範例：

```bash
#!/usr/bin/env bash
set -euo pipefail

# 若沒有任何 .vr 檔案異動，立即以 0 結束
if ! git diff --cached --name-only | grep -q '\.vr$'; then
    exit 0
fi

# 1. 結構設定驗證 — 若 verum.toml 格式有誤立即失敗
verum lint --validate-config

# 2. 僅以 error 嚴重性執行 linter — 警告或資訊不會
#    阻擋提交，但仍會顯示於編輯器中。
verum lint --severity error

# 3. 選用：設定警告數量預算以利漸進式清理
verum lint --severity warn --max-warnings 50
```

將其儲存為 `.git/hooks/pre-commit` 並執行 `chmod +x`。

## 將專案釘選至「strict」模式 {#pin-a-project-to-strict-mode}

`verum.toml`：

```toml
[lint]
extends = "strict"

# 針對已知模式允許少數例外項目。
[lint.severity]
todo-in-code = "warn"        # 不讓 TODO 導致 CI 失敗

[lint.per_file_overrides]
"tests/**"   = { allow = ["unused-result", "todo-in-code"] }
"benches/**" = { allow = ["redundant-clone"] }
```

`extends = "strict"` 會將所有安全性／驗證相關警告提升為錯誤。透過覆寫設定將 `tests/` 與 `benches/` 排除在外，可避免測試專用寫法中斷建置。

## 僅針對 PR 回報問題 {#pr-only-issue-reporting}

`--since GIT_REF` 只會檢查自 REF 以來有異動的檔案，但會回報這些檔案中的**所有**問題 — 原本就存在的問題也會一併顯示。若要實作「*保持此 PR 乾淨*」的閘門，你通常只想看到由本次差異所引入的**新**問題，這正是 `--new-only-since` 的用途：

```yaml
# .github/workflows/lint-pr.yml
- name: 僅檢查新增的問題
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human
```

運作方式如下：

1. 針對 HEAD（PR 分支）執行 lint → 得到集合 A。
2. 在暫存目錄建立 `git worktree add --detach <REF>`，並對其執行 lint → 得到集合 B。
3. 回報 A − B（依據規則、檔案、行號與訊息雜湊進行比對）。
4. 清理該 worktree。

採用 worktree 的方式意味著不會干擾使用者的索引（index）或暫存區，且工作樹上的並行編輯也不會在執行中途改變結果。此旗標與 `--since` 互斥。

## CI 閘門（GitHub Actions） {#ci-gate-github-actions}

```yaml
- name: 驗證 lint 設定
  run: verum lint --validate-config

- name: 執行 linter（於 PR 顯示行內註解）
  run: verum lint --format github-actions

- name: 產生供程式碼掃描用的 SARIF
  if: github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

`--format github-actions` 會輸出 `::error file=…,line=N,col=M,title=<rule>::<msg>` 格式的註解，直接**行內顯示於 GitHub UI 的 PR diff 上** — 不需要額外的回報步驟。

## CI 閘門（GitLab） {#ci-gate-gitlab}

```yaml
lint:
  script:
    - verum lint --validate-config
    - verum lint --format json > lint.json
  artifacts:
    when: always
    reports:
      codequality: lint.json
```

## 完整 CI 實戰配置（正式環境） {#comprehensive-ci-recipe-production}

這套管線依建議順序結合了所有穩定旗標，適合嚴謹的正式環境 CI：

```yaml
- name: 驗證 lint 設定檔本身
  run: verum lint --validate-config

- name: 僅限 PR 閘門 — 僅因新增問題而失敗
  if: github.event_name == 'pull_request'
  run: |
    git fetch origin "$GITHUB_BASE_REF":"$GITHUB_BASE_REF"
    verum lint --new-only-since "$GITHUB_BASE_REF" \
               --severity error \
               --format human

- name: 全程式碼庫警告預算
  run: |
    verum lint --severity warn \
               --max-warnings 50 \
               --baseline .verum/lint-baseline.json \
               --format human

- name: 上傳 SARIF 供程式碼掃描使用
  if: always() && github.event_name == 'pull_request'
  run: verum lint --format sarif > target/lint.sarif
- uses: github/codeql-action/upload-sarif@v3
  if: always() && github.event_name == 'pull_request'
  with: { sarif_file: target/lint.sarif }
```

每一步所帶來的效益：

- **validate-config** — 若 `verum.toml` 格式錯誤便快速失敗，執行成本極低。
- **--new-only-since** — 僅因 PR 新增的問題而阻擋合併，避免既有的歷史雜訊卡住每次變更。
- **--max-warnings + --baseline** — 在 PR 閘門之後進行全程式碼庫檢查。基準線會將既有的 200 個問題靜音，而警告預算則確保團隊不會再新增更多問題。
- **SARIF 上傳** — 即使前面步驟失敗仍會執行（`if: always()`），讓 GitHub Code Scanning 無論建置結果為何都能收到報告。

## 遷移舊有程式碼庫 {#migrating-a-legacy-codebase}

步驟 1 — 先從 `minimal` 開始，僅讓嚴重錯誤浮現：

```toml
[lint]
extends = "minimal"
```

步驟 2 — 逐一開啟各項規則：

```toml
[lint]
extends = "minimal"

[lint.severity]
unused-import          = "warn"        # 準備好清理匯入項目時再開啟
deprecated-syntax      = "error"       # 在 minimal 中原已設為 error
empty-refinement-bound = "error"       # 由 AST 驅動，零誤報
```

步驟 3 — 一旦程式碼庫清理完畢，切換至 `recommended`：

```toml
[lint]
extends = "recommended"
```

## 自動修正簡單問題 {#auto-fix-the-easy-wins}

```bash
verum lint --fix                  # 套用所有可自動修正規則的建議
verum lint --fix && git diff      # 檢視修改結果
```

舉例來說，`--fix` 可以將 `Vec<T>` 替換為 `List<T>`。而針對 Rust 的 `Box::new(x)` 呼叫，`deprecated-syntax` 診斷會建議手動修改為 `Heap.new(x)`。

## 抑制單一問題 {#suppressing-one-issue}

針對需要在呼叫點就近處理的情境，請在原始碼中使用 `@allow / @deny / @warn` — 讓抑制設定與它所解釋的程式碼待在一起，而非放在遙遠的設定檔中：

```verum
@allow("unused-import", reason = "needed by derive macro to see it")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn release_critical_path() { /* … */ }

@warn("deprecated-syntax")
fn experimental_path() { /* … */ }
```

第一個參數是**字串字面值**（因為規則名稱採用 kebab-case，無法解析為 Verum 識別字）。抑制作用域為該項目的原始碼範圍；若發生重疊，以最具體（最小範圍）的匹配為準；原始碼中的屬性永遠優先於 `[lint.severity]` 與 CLI 旗標。請參閱 **[參考手冊 → 屬性登錄表 → Lint 抑制](/zh-tw/docs/reference/attribute-registry#lint-suppression-promotion)**。

你也可以透過設定檔在規則層級進行抑制：

```toml
[lint.severity]
unused-import = "off"       # 全域關閉
```

⋯或者在雜訊集中在已知路徑集合（如舊有模組、自動產生的膠水程式碼、整合測試）時，以個別檔案為單位進行設定：

```toml
[lint.per_file_overrides]
"src/legacy/**"  = { allow = ["unused-import", "deprecated-syntax"] }
"tests/**"       = { allow = ["unused-result", "todo-in-code"] }
"src/codegen/glue.vr" = { allow = ["unused-import"] }
```

Glob 模式支援 `**`、`**/`, `/**`、`*`（單一路徑區段）以及一般子字串 `*`。當多個模式同時符合同一個檔案時，以最具體（最長）的規則為準。

## 捕捉精化型別陷阱 {#catching-refinement-type-traps}

兩條由 AST 驅動的規則能找出其他 linter 看不到的錯誤：

```verum
type Always is Int{ true };                  // 提示：redundant-refinement
type Empty  is Int{ it > 100 && it < 50 };   // 錯誤：empty-refinement-bound
//                                              範圍 `101..=49` 為空集合
```

`Empty` 無法被建構 — 任何以為自己擁有 `Empty` 型別值的呼叫點都是死碼。在 lint 階段捕捉此問題，遠比在執行期才發現要划算得多。

## 撰寫專案本機 AST 規則 {#author-a-project-local-ast-rule}

想在不撰寫 Rust pass 的情況下禁止正式環境程式碼中使用 `.unwrap()` 嗎？`[lint.custom.ast_match]` 能以宣告式方式描述 AST 結構：

```toml
# verum.toml
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/"]
exclude     = ["src/legacy/"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"
```

其他開箱即用的結構形式：

```toml
# 禁止所有直接的 `panic(...)` 呼叫。
[[lint.custom]]
name        = "no-direct-panic"
severity    = "warn"
description = "panics belong behind a refinement-checked precondition"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 找出所有 `@deprecated` 項目 — 適合在發佈版本前使用。
[[lint.custom]]
name        = "no-deprecated"
severity    = "warn"
description = "@deprecated items must be removed before release"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 禁止在應用程式層中使用任何 `unsafe { ... }` 區塊。
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
severity    = "error"
description = "unsafe is reserved for the runtime / FFI bridges"
paths       = ["src/app/"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

AST 模式規則比正規表示式規則精確得多 — 它們透過 `verum_ast::visitor::Visitor` 走訪已解析的模組，因此不會誤判字串字面值或註解內的文字。請注意，`[[lint.custom]]` 的 `paths` 與 `exclude` 是比對字面路徑子字串（例如 `"src/"` 或 `"src/legacy/"`），這與使用 glob 模式的 `[lint.per_file_overrides]` 不同。自訂規則與內建規則一樣，完全支援 `[lint.severity]`、個別檔案覆寫以及 `@allow(...)`。

## 以程式方式讀取 lint 輸出 {#reading-lint-output-programmatically}

```bash
verum lint --format json \
  | jq -c 'select(.event == "lint" and .level == "error")' \
  | jq -s '. | length'   # 計算錯誤數量
```

此輸出結構跨版本保持穩定 — 請參閱 [lint 設定 § 輸出格式](/zh-tw/docs/reference/lint-configuration#severity-output-fix-policy) 一節。

## 延伸閱讀 {#see-also}

- **[參考手冊 → Lint 設定](/zh-tw/docs/reference/lint-configuration)** — 完整結構定義。
- **[參考手冊 → Lint 規則](/zh-tw/docs/reference/lint-rules)** — 每條規則說明與範例。
- **[架構 → Lint 引擎](/zh-tw/docs/architecture/lint-engine)** — 內部實作（文字掃描 + AST）。
- **[工具 → CLI](/zh-tw/docs/tooling/cli)** — `verum lint` 快速參考。
