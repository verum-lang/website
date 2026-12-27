---
sidebar_position: 6
title: REPL
description: 由完整型別檢查器、標準程式庫、指令碼前導程式庫與 VBC（Verum 位元組碼）直譯器支援的互動式 Verum 終端機工作階段。
locale: "zh-tw"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/zh-tw/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` 提供一個互動式終端機工作階段，其背後由完整的 Verum 編譯管線、內嵌標準程式庫、按需載入的指令碼前導程式庫（script prelude）以及 VBC（Verum 位元組碼）直譯器所支援。若您需要具備專案導覽、編輯器診斷與記錄結果的圖形化工作區，請使用 [Studio](/zh-tw/docs/tooling/studio)。

## 快速開始 {#quick-start}

在檔案中執行此獨立函式，或直接將 `fib` 貼入 `verum repl` 中進行互動式運算式求值：

```verum
fn fib(n: Int) -> Int {
    let mut a = 0;
    let mut b = 1;
    for _ in 0..n {
        let next = a + b;
        a = b;
        b = next;
    }
    a
}

fn main() {
    assert_eq(fib(0), 0);
    assert_eq(fib(10), 55);
    print(f"repl ok: fib(10)={fib(10)}");
}
```

## 啟動 {#launching}

```bash
verum repl
```

直接在提示字元輸入運算式、繫結或宣告：

```text
verum[1]> 1 + 2 * 3
7
verum[2]> let xs = [10, 20, 30]
✓ bound xs
verum[3]> xs.len() * 10
30
verum[4]> :type xs
xs : List<Int>
verum[5]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[6]> twice(21)
42
verum[7]> :quit
Goodbye!
```

純運算式會自動求值並顯示其結果。明確的輸出呼叫（`print(...)`、`println(...)`）與控制流程陳述式會正常執行而不會重複印出。

## 運算式、繫結與重新定義 {#expressions-bindings-and-redefinition}

- **持久執行期繫結**：`let` 繫結（`let x = ...`、`let mut count = 0`）會在多個提示字元之間持續保留，適用於任何執行期值（`List`、`Map`、`Text`、記錄、閉包及透過 `?` 解包的值），且無需型別標註。重新輸入 `let x = ...` 會乾淨地遮蔽先前的繫結。
- **可重新定義的宣告**：頂層的 `fn`、`type`、`protocol`、`const`、`static`、`implement`、`context` 與 `mount` 項目會在工作階段中持續保留。重新定義已命名的 `fn`、`type`、`protocol`、`const` 或 `static` 會乾淨地取代舊有定義，而不會產生重複符號錯誤。
- **失敗的輸入不會污染工作階段**：語法、型別或執行期錯誤會將失敗的儲存格（cell）回滾，同時完整保留先前所有有效的繫結與宣告。
- **按需載入的指令碼前導程式庫**：指令碼輔助功能（`args`、`env`、`read_file`、`write_file`、`json`、`toml`、`Regex`、`sh#"..."`、`glob`、`Duration`、`Instant`、`Http1Client`）無需手動撰寫 `mount` 陳述式即可自動使用。

## 互動式編輯與多行輸入 {#interactive-editing-and-multi-line-input}

在互動式 Unix 終端機上，`verum repl` 提供內建的行編輯功能：

- **游標與行編輯**：左／右方向鍵、行首（`Ctrl-A`）、行尾（`Ctrl-E`）、Backspace、Delete、刪除至行尾（`Ctrl-K`）、刪除至行首（`Ctrl-U`）、刪除單字（`Ctrl-W`）、清除螢幕（`Ctrl-L`），以及取消目前輸入行（`Ctrl-C`）。
- **持久歷史紀錄**：上／下方向鍵可瀏覽跨工作階段儲存在 `~/.verum/repl_history` 中的命令歷史紀錄。
- **Tab 自動補全**：可補全 `:commands`、Verum 關鍵字、指令碼前導程式庫名稱，以及目前作用中的工作階段繫結或宣告。
- **非 TTY 退回機制**：當標準輸入來自檔案或 shell 命令的管線時，REPL 會自動切換為純文字逐行讀取模式，不使用任何跳脫序列。

當圓括號 `()`、方括號 `[]` 或大括號 `{}` 尚未閉合時（會忽略字串常值與註解內的分隔符號），提示字元會切換為 `...`。使用 `:clear` 或 `Ctrl-C` 可捨棄待處理的多行緩衝區。

## 命令（`:`） {#commands}

| 命令 | 動作 |
| --- | --- |
| `:help`, `:h` | 顯示命令說明與範例。 |
| `:quit`, `:q`, `:exit` | 結束 REPL 工作階段並儲存歷史紀錄。 |
| `:type`, `:t <expr>` | 使用型別檢查器推論並顯示 `<expr>` 的 Verum 型別。 |
| `:load`, `:l <file>` | 解析、驗證並將 `.vr` 檔案中的宣告載入至工作階段。 |
| `:time <expr>` | 求值 `<expr>` 並回報編譯與執行耗時。 |
| `:bindings`, `:b` | 列出作用中的工作階段掛載、宣告與 `let` 繫結。 |
| `:history` | 印出近期的專案工作階段命令歷史紀錄。 |
| `:source` | 印出組裝後的完整工作階段原始碼。 |
| `:status` | 顯示編譯管線與工作階段摘要。 |
| `:clear`, `:c` | 捨棄待處理的多行緩衝區。 |
| `:reset`, `:r` | 清除所有工作階段繫結、宣告與待處理輸入。 |

成功的 REPL 求值僅代表執行期執行證據，而非形式化證明。若要形式化驗證函式契約，請使用 [CLI 驗證](../verification/gradual-verification.md)。

## CLI 選項與語言功能覆寫 {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| 旗標 | 效果 |
| --- | --- |
| `--preload FILE` | 在顯示第一個提示字元之前，先剖析、驗證並載入來自 `FILE` 的宣告。 |
| `--skip-verify` | 以執行期驗證模式而非自動驗證模式啟動工作階段，略過靜態證明解除以加快互動式迭代速度。 |
| `--tier interpret\|aot\|check` | 覆寫 `[codegen].tier`。 |
| `--cbgr managed\|checked\|mixed\|unsafe` | 覆寫 `[runtime].cbgr_mode`。 |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | 覆寫 `[runtime].async_scheduler`。 |
| `--gpu` / `--no-gpu`, `--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | 切換 GPU 程式碼產生與後端選擇。 |
| `--no-refinement`, `--no-cubical`, `--no-dependent`, `--universe-poly` | 切換型別系統功能閘門（`[types]`）。 |
| `--no-unsafe`, `--capabilities`, `--mls public\|secret\|top_secret` | 覆寫安全性約束（`[safety]`）。 |
| `--no-compile-time`, `--no-derive` | 停用編譯時期求值或 `@derive(...)` 展開（`[meta]`）。 |
| `--dap` / `--no-dap`, `--dap-port PORT` | 組態 DAP 整合旗標（`[debug]`）。 |
| `-Z KEY=VAL` / `--set KEY=VAL` | 可重複使用的資訊清單風格覆寫，套用於高階旗標之上（例如 `-Z types.universe_polymorphism=true` 或 `-Z runtime.cbgr_mode=checked`）。 |

`verum repl` 會合成一組 Application 設定檔的基準功能集，並依序套用任何高階旗標與 `-Z` 覆寫（發生衝突時由 `-Z` 勝出）。

## 預先載入檔案 {#preloading-files}

使用 `--preload` 可在第一個提示字元出現前預先載入宣告，或在工作階段內透過 `:load` 動態載入：

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## 在 REPL 之外執行指令碼 {#running-scripts-outside-the-repl}

若想執行單行運算式、標準輸入管線或檔案指令碼而無須進入互動式工作階段，請使用 `verum -e '<expr>'`、`verum -`、`verum script.vr` 或 `verum watch script.vr`。請參閱[指令碼模式](../getting-started/script-mode.md)與[第一個小時指南](../getting-started/first-hour.md)。

## 另請參閱 {#see-also}

- [Studio](./studio.md)
- [CLI 參考](../reference/cli-commands.md)
- [指令碼模式](../getting-started/script-mode.md)
