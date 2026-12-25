---
sidebar_position: 33
title: "script（指令碼）"
description: "嵌入式指令碼 — 宿主 Verum 程式可在執行期於同一處理程序內、同一部 VBC 直譯器上編譯並執行 Verum 指令碼。"
status: partial
status_detail: "直譯器迴歸測試涵蓋捕獲型與泛型宿主回呼、宿主識別與 Engine 控制代碼生命週期。Session、Outcome 與 World 仍保留舊版原始控制代碼路徑；這並不代表已建立完整的沙盒隔離或原生環境對等性。"
locale: "zh-tw"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/zh-tw/docs/stdlib/script"
---

# `core.script` — 讓 Verum 成為自身的指令碼語言 {#core-script-verum-as-its-own-scripting-language}

宿主 Verum 程式可以在執行期於同一處理程序內、在宿主自身運行的同一部 VBC（Verum 位元組碼）直譯器上編譯並執行 Verum **指令碼**。

`Engine` 透過宿主已安裝的編譯器掛鉤（hook）編譯原始碼，並在直譯器中執行。若缺少該掛鉤，原始碼評估會回報 `CompilerUnavailable`；執行已編譯好的模組則是另一項獨立操作。原生嵌入則需要其專屬的編譯器／執行階段整合。

在原生程式碼中，底層的 `core.intrinsics.runtime.scripting` 引擎會直接回報此失敗。`script_engine_eval` 會產生一個結果物件，其 `script_outcome_is_ok` 為 false，且該引擎上的 `script_engine_last_error_kind` 會回傳 `4`（`ErrorKind.Unavailable`）。即使引擎已被釋放，每個失敗的結果物件仍可讀取。請使用 `script_outcome_free` 釋放每個結果物件，並使用 `script_engine_free` 釋放每個引擎。傳入已過期的控制代碼或錯誤種類的控制代碼會觸發執行期錯誤。

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 42 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert(value == 42),
        _ => panic("script failed"),
    }
}
```

## 公開 API 介面 {#public-api-surface}

`core.script` 從 `core.script.engine` 重新匯出六個主要型別：

| 型別 | 角色 |
|---|---|
| `Engine` | 仿射（affine）編譯並執行的宿主介面（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`）。 |
| `Session` | 仿射一次編譯控制代碼，涵蓋一個或多個共用堆積（heap）的已連結指令碼（`Session.call(fn_name)`）。 |
| `World` | 仿射持久評估環境，其共用表與堆積會跨 `World.eval(source)` 呼叫保留（`World.new`、`World.eval`）。 |
| `ScriptValue` | 封送的宿主／指令碼邊界值：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown`。 |
| `ScriptResult` | 評估結果：`Ok(ScriptValue)` 或 `Err(Text)`。 |
| `ErrorKind` | 由 `Engine.last_error_kind()` 回傳的結構化失敗分類：`NoError`、`Compile`、`Runtime`、`NotFound`、`Unavailable`、`Internal`。 |

使用 `Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` 可建立受資源限制的引擎（傳入 `0` 表示該項限制不設上限）。在呼叫 `eval` 或 `call` 之前，可用 `set_int`、`set_text`、`set_bool`、`set_float`、`set_list` 與 `set_map` 將宿主值傳入指令碼，並透過 `engine.stdout()` 檢視捕獲的指令碼輸出。

## 宿主回呼 {#host-callbacks}

`Engine.register(name, callback)` 接受 `fn(Int) -> Int`。回呼會保留其捕獲環境以及函式本體所需的詞法泛型引數，包含巢狀閉包。註冊操作會保留可呼叫值，而不會將閉包轉換成裸函式識別碼。

回呼與其來源宿主直譯器及模組綁定。外部宿主、已過期的宿主或宿主重設都會使該權限失效。回呼錯誤會透過指令碼評估向上傳播。引擎操作使用直譯器擁有的控制代碼與獨佔執行租約：系統會拒絕過時控制代碼以及對作用中引擎的重新進入存取。

## 三個仿射控制代碼 {#the-three-affine-handles}

`Engine`、`Session` 與 `World` 皆宣告為 `affine`。`Engine` 是編譯並執行的介面。透過 `load`、`link` 或 `link2` 取得的 `Session` 會在多次 `Session.call` 呼叫之間保留已編譯的指令碼與共用狀態，無需重新編譯。`World` 則在多次完整指令碼 `World.eval` 呼叫之間提供持久的共用評估環境。

這些宣告本身並不會自動建立執行期控制代碼安全性。受檢的控制代碼登錄表涵蓋 `Engine`；而 `Session`、`World` 與結果介面則使用原始控制代碼路徑，需要另外進行生命週期驗證。

## 值邊界與驗證範圍 {#value-boundaries-and-validation-scope}

宿主回呼會針對其來源宿主狀態執行。指令碼評估使用自己的直譯器狀態；共用的執行模型並不代表每個值都能不經轉換就跨越堆積。

`Engine.call_args` 支援自足的純量引數。`Text`、`List` 與 `Map` 引數則需要在指令碼端重建（或透過宿主全域設定函式 `set_text`、`set_list` 與 `set_map` 傳遞）。透過共用 `World` 可見的值使用另一套介面，並不代表 `call_args` 已支援複合位置引數。

權能強制執行也取決於進入點。引擎的結果執行路徑會安裝其權能原則（`ScriptCaps`）；已編譯的會話與巢狀世界不會統一繼承該權限。單純重複使用直譯器不足以建立沙盒隔離。詳見[指令碼強制執行限制](/zh-tw/docs/getting-started/script-mode#enforcement-limits)。

直譯器回呼與控制代碼迴歸測試位於 [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)。這些測試涵蓋 `Engine` 包裝器、捕獲型與巢狀泛型回呼、無效宿主擁有權、回呼失敗與過時控制代碼，但不代表完整的模組一致性、不受信任指令碼的隔離，或與原生嵌入的對等性。

## 獨立指令碼與殼層輔助函式 {#standalone-scripts-and-shell-helpers}

`core.script` 用於在執行中的 Verum 宿主程式內嵌入指令碼執行。若要使用獨立的命令列指令碼 — 亦即以 `#!/usr/bin/env verum` shebang 或 `// /// script` TOML 前置中繼資料啟動的零樣板 `.vr` 檔案，於 Tier 0 直譯器或 Tier 1 AOT 中執行並搭配內容定址的 `ScriptCache` 快取（`~/.verum/script-cache/` 與 `~/.verum/script-aot-cache/`）— 請參閱[指令碼模式](/zh-tw/docs/getting-started/script-mode)。

若要在殼層指令碼內處理程序引數、結束輔助函式與前置中繼資料權限啟動（`args`、`arg`、`args_count`、`exit`、`exit_success`、`exit_failure`、`die`、`bootstrap`、`bootstrap_from_file`、`script_main`），請使用 `core.shell.script` — 說明文件位於 [core.shell](/zh-tw/docs/stdlib/shell)。
