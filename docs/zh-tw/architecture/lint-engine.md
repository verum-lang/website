---
sidebar_position: 19
title: Lint 引擎
description: "說明 verum lint 如何結合具剖析容錯能力的文字掃描引擎與 verum_fast_parser AST 遍歷引擎，並搭配宣告式自訂規則與逐檔摘要快取。"
locale: "zh-tw"
canonicalId: "architecture/lint-engine"
canonicalSha256: "fee8d297b37b46e9"
slug: "/zh-tw/docs/architecture/lint-engine"
---

# Lint 引擎架構 {#lint-engine-architecture}

`verum lint` 在同一個二進位檔中提供**兩個協同運作的引擎**，兩者皆由 `commands::lint::lint_file` 呼叫：

1. **文字掃描引擎（Text-scan engine）** —— 快速、基於行掃描、成本低廉。專門捕捉「Rust 習慣殘留」（`Box::new`、`Vec`、`String` 等）以及任何證據形式為正規表示式模式的規則。於 `lint` 模組中就地實作。
2. **AST 引擎** —— 透過 `verum_lexer` + `verum_fast_parser`（`verum_fast_parser::VerumParser`）將檔案直接剖析為編譯器 AST（`verum_ast::Module`），接著使用正式環境的 `verum_ast::Visitor` trait 走訪產生的 `Module`。凡是需要結構性知識的規則皆由它負責：精化述詞、屬性清單、`using [...]` 子句、mount 路徑與型別簽章。實作於 `lint_engine` 模組中。

   無損紅綠語法樹（`verum_parser` / `verum_syntax`）僅供 IDE/LSP（`verum_lsp`）使用，不用於 `verum lint` 或編譯器管線。

兩個引擎彼此正交 —— 文字掃描規則看不見 AST，AST 規則也沒有字串檢視視角。兩者各自針對每個檔案獨立執行，再將診斷合併為單一問題清單，並依 `LintConfig::effective_level` 過濾。

## 快速開始 {#quick-start}

執行一個精簡的精化函式，同時通過快速語法 lint pass 與語意精化／CBGR lint pass：

```verum
/// Clean code obeying refinement clarity and explicit borrow discipline checked by the lint engine.
type Limit is Int{>= 1 && <= 1000};

fn take_prefix_len(total: Int, cap: Limit) -> Int {
    if total < cap { total } else { cap }
}

fn main() {
    let n = take_prefix_len(250, 100);
    assert_eq(n, 100);
    print(f"lint-engine prefix_len = {n}");
}
```

## 為何採用雙引擎 {#why-two-engines}

文字掃描的強項在於：

- 對照正規表示式進行模式比對（`\.unwrap\(\)`），
- 極快的速度（無需剖析 —— 單次掃描、逐行處理），
- 能夠處理尚未能通過語法剖析的檔案（IDE 編輯到一半的狀態）。

AST 的強項在於：

- 屬性內省（是否存在 `@verify`？是否存在 `@hot`？），
- 型別形狀檢查（`TypeKind::Refined { predicate, .. }`），
- 掌握名稱的*綁定作用域*（已使用與未使用的匯入、遮蔽偵測、精化述詞中的 `it` 解析），
- 對誤報免疫（字串常值中的 `TODO` 在 AST 中並*不是*一則 TODO 註解）。

若要打造單一引擎並同時兼顧兩者完整能力，要嘛必須重建一套具剖析器容錯能力的文字掃描器（clippy 的作法 —— 而 clippy 住在 rustc 內部），要嘛就會犧牲文字掃描的韌性。Verum 的雙引擎切分讓兩者各自發揮最佳長處。

## Lint Pass 介面 {#the-lint-pass-interface}

每一條 AST 規則都是一個 *pass*。一個 pass 是個小型單元，對外公開五項自身資訊以及一個執行它的單一進入點：

| 項目            | 角色 |
|-----------------|------|
| `name`          | `[lint]` 設定中所參考的穩定識別碼。 |
| `description`   | 由 `verum lint --explain` 顯示的單行使用者摘要。 |
| `default_level` | 當使用者未覆寫時，該 pass 所發出的預設嚴重度。 |
| `category`      | 供預設組（preset）使用的分類桶（`naming`、`architecture`、`refinement-policy`、`cbgr-budget`、`capability`、`style` 等）。 |
| `check(ctx)`    | 針對逐檔上下文執行該 pass，並傳回其原始發現結果。 |

Pass 集合是一份**靜態登錄表**：引擎在編譯期就內建所有可用的 pass，不設外掛載入器。新增規則只需在登錄表中附加一個項目，並在規則表中新增一個描述子 —— 無需建置指令碼，也無需註冊巨集。

Pass 通常是無狀態的 —— 每次呼叫的狀態都存活於 pass 在 `check` 內部建立的新 visitor 之中。該 visitor 即是 `verum_ast` 所匯出的正式環境 AST visitor；lint 引擎不會另外維護平行的走訪器。新的 pass 只需覆寫與其關注點相關的 visit 方法，其餘所有節點都會依預設自行走訪。

## Lint 上下文 {#the-lint-context}

每個 pass 會收到包含三個欄位的逐檔上下文：

| 欄位     | 角色 |
|----------|------|
| `file`   | 正在檢查的檔案路徑，用於診斷位置標示。 |
| `source` | 原始原始碼文字，供需要位元組層級查詢的 pass 使用。 |
| `module` | 已完成剖析的 AST。 |

Pass 永遠看到的是**已剖析完成**的模組 —— 檔案 I/O 與剖析在每個檔案上只發生一次，而不是每個 pass 各自執行一次。新增 pass 的額外成本幾乎為零。

## Span → (行, 欄) {#span-line-column}

Verum 的 span 是位元組區間。Lint 診斷需要提供 `(行, 欄)` 給編輯器，因此引擎內建一個輔助函式，每次呼叫只走訪一次原始碼（與檔案大小呈線性關係）。就典型的 lint 基數（每個檔案數十個問題）而言，這項成本微不足道。

## 引擎整合 {#engine-integration}

`lint_file` 會依序執行兩個引擎：

1. **讀取**檔案一次。
2. **文字掃描規則**在原始文字上執行，使用由單次原始碼掃描產生的輕量級行基礎描述子。此階段具備剖析容錯能力且永遠會觸發。
3. **AST pass** 僅在檔案能乾淨通過語法剖析時才執行。剖析完成的模組會透過 lint 上下文共享給每一個 pass。
4. **彙總**產生的問題清單並回傳給呼叫端。

若剖析失敗，AST pass 單純不會觸發 —— 文字掃描的結果仍會照常回報。這讓 linter 在面對編輯到一半的檔案時，也能保有 IDE 所期待的強健度。

## 嚴重度解析 {#severity-resolution}

兩個引擎都會先以每條規則的*預設*層級發出問題。過濾發生在蒐集**之後**：針對每一個原始問題，系統會走訪優先序堆疊來計算有效層級，並依解析後的層級發出該問題；若規則被設定為關閉，則將其捨棄。

優先序堆疊記錄於[Lint 設定 → 優先序堆疊](/zh-tw/docs/reference/lint-configuration#precedence-stack)：`severity_map` → 預設組（preset）→ disabled / denied / allowed / warned → default。

## 借鑑經驗 {#lessons-borrowed}

| 來源 | 借鑑之處 |
|--------|--------------|
| **rustc / clippy**（LateLintPass） | 「pass 走訪 AST」的慣用法與 visitor 預設走訪模式。我們的差異在於沒有 MIR 對等層 —— 所有 pass 皆為單階段 AST。 |
| **scalafix**（規則探索） | 以靜態登錄表取代外掛載入器。新增規則等於在切片（slice）尾端附加項目；沒有建置指令碼，也沒有註冊巨集。 |
| **biome / oxc**（JS/TS） | 結果彙總機制 —— pass 發出原始結果，引擎於下游依嚴重度過濾，這與我們的 `LintLevel::Off` 短路處理一致。 |
| **golangci-lint** | *以共享檔案狀態執行多個 linter* 的概念。我們的雙引擎切分呼應了此作法；每個 pass 共享已剖析的 `Module`，而非逐條規則重複剖析。 |

## 新增規則 {#adding-a-new-rule}

1. 在 `lint_engine` 模組中新增一個實作 `LintPass` 的 struct。
2. 在 `lint.rs` 的 `LINT_RULES` 常數中新增一筆 `LintRule { name, level, description, category }` 項目，使 `--list-rules`、`--explain` 與 `--validate-config` 都能看見它。
3. 將該 struct 加入 `lint_engine::passes()` 的 `PASSES` 切片。
4. 在[Lint 規則 → 分類](/zh-tw/docs/reference/lint-rules)下補上文件說明。

就這樣 —— 無需修改其他檔案。CLI、JSON / GitHub Actions 格式化器、嚴重度對映表 / 預設組 / `--validate-config` 管線全部都會自動生效。

## 使用者自訂的 AST 規則 {#user-authored-ast-rules}

內建 pass 並非新增結構性 lint 的唯一方式 —— `[[lint.custom]]` 接受 `[lint.custom.ast_match]` 區塊，以宣告方式描述 AST 形狀。`CustomAstRulesPass` 會從載入的 `LintConfig` 讀取每一條使用者規則，並對每個檔案的已剖析模組執行一個精巧的 `Visitor`。

為何用單一 pass 處理*所有*使用者 AST 規則，而不是每條規則一個 pass：

- 使用者規則名稱位於 `LintConfig` 中，而非靜態 `PASSES` 登錄表 —— 它們是在執行期探索，而非編譯期。
- 每條使用者規則的比對器皆為四種固定形狀之一 —— 沒有使用者提供的程式碼邏輯，只有資料。因此單一 pass 搭配一個針對 `spec.kind` 的 match 即可涵蓋全部規則。
- 每個檔案只使用一個 visitor，將所有規則折疊其中，無論定義了多少條使用者規則，AST 都只會走訪一次。

使用者 AST 規則正好支援四種 `kind` 值，各自比對一種明確定義的 AST 形狀：

| `kind`         | 比對對象 |
|----------------|-----------------|
| `method_call`  | 方法呼叫運算式（`receiver.name(args)`）。 |
| `call`         | 函式呼叫運算式。 |
| `attribute`    | 附加於模組層級項目的屬性。 |
| `unsafe_block` | `unsafe { ... }` 運算式區塊。 |

使用者規則是資料，而非程式碼：比對器只能是上述四種形狀之一，且引擎純粹依 `kind` 欄位進行分派。每條使用者規則的診斷都會標上其設定的 `name`，並自動為所有下游格式化器所支援。

使用者規則免費享有所有下游功能：`[lint.severity]`、逐檔覆寫、`@allow(...)` 屬性、`--severity` 過濾、`--format sarif|tap|json|github-actions`。

## 逐檔摘要快取 {#per-file-digest-cache}

由於在給定的 `(source, LintConfig, verum_cli version)` 下 lint 診斷具有決定性，linter 會將逐檔結果持久化至 `target/lint-cache/<config-hash>/<source-hash>.json`，並搭配頂層 `index.json`（實作於 `commands::lint_cache`）。只要 `[lint]` 設定、預設組、自訂規則或 `verum_cli` 版本有所變更，就會產生新的 `<config-hash>` 目錄；逐檔鍵會同時納入檔案路徑與原始碼位元組，使對路徑敏感的規則能精準失效。

關於獨立的編譯與驗證快取目錄，請參閱**[增量編譯](/zh-tw/docs/architecture/incremental-compilation)**。

## 效能契約 {#performance-contract}

Linter 針對互動式單檔執行與平行儲存庫掃描，以可預測的延遲預算為設計目標：

| 情境 | 目標 | 成本概況 |
|----------|--------|--------------|
| 單一檔案（約 1,000 行，啟用全部規則） | `< 5 ms` | 單次原始碼讀取、單次逐行掃描，以及跨所有已註冊 pass 的單一共用 AST 走訪 |
| 100 個檔案冷儲存庫掃描（8 執行緒） | `< 500 ms` | 逐檔工作分散至背景工作執行緒，無共用的可變 AST 狀態 |
| 100 個檔案熱快取儲存庫掃描（8 執行緒） | `< 50 ms` | 經組態與原始碼摘要檢查後，直接由 `target/lint-cache/` 提供結果 |
| 多檔案平行擴展性（200 個檔案） | 相較循序執行達 `>= 1.5x` 加速 | 隨檔案數量呈線性擴展，防止意外的二次方時間掃描 |

CI 會在單檔與多檔工作負載上持續對這些預算進行迴歸測試，使意外的 `O(n²)` 效能退化在發布前即被攔截。

## 另請參閱 {#see-also}

- **[參考 → Lint 規則](/zh-tw/docs/reference/lint-rules)** —— linter 目前檢查的每一條規則。
- **[參考 → Lint 設定](/zh-tw/docs/reference/lint-configuration)** —— `[lint]` 結構描述。
- `lint_engine` 模組 —— AST 引擎原始碼。
- `lint` 模組 —— 文字掃描引擎 + `LintConfig` + 預設組。
