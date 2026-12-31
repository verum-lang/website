---
sidebar_position: 33
title: "script（指令碼）"
description: "嵌入式指令碼 — 宿主 Verum 程式可在執行期於同一處理程序內、同一部 VBC 直譯器上編譯並執行 Verum 指令碼，支援具型別值封送、宿主回呼、單次編譯工作階段與共享世界。"
status: partial
status_detail: "core-tests/script/engine 中的直譯器一致性測試涵蓋 Engine.{eval, call, load, stdout, last_error_kind}、Session.call、World.eval 與 ErrorKind 分類，同時亦有針對捕獲型與泛型宿主回呼、宿主識別及 Engine 控制代碼生命週期的迴歸測試；完整的沙盒隔離與原生 AOT 對等性仍另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/zh-tw/docs/stdlib/script"
---

# `core.script` — 讓 Verum 成為自身的指令碼語言 {#core-script-verum-as-its-own-scripting-language}

**層級：** Ring 4（`language-services`）· **掛載：** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` 讓宿主 Verum 程式能夠在執行期於同一處理程序內、在宿主自身運行的同一部 VBC（Verum 位元組碼）直譯器上動態編譯並執行 Verum 指令碼——完全不需第二套 VM 執行期。純量（`Nil`、`Bool`、`Int`、`Float`）、`Text`、`List` 與 `Map` 可遞迴封送（marshal）至任意巢狀深度以跨越宿主／指令碼邊界。

當需要在 Verum 宿主處理程序內嵌入使用者提供的外掛、規則引擎或遊戲／工作流程指令碼時，請選用 `core.script`。若要直接從 shell 執行獨立的命令列 `.vr` 指令碼，請參閱[指令碼模式](/zh-tw/docs/getting-started/script-mode)與 [`core.shell.script`](/zh-tw/docs/stdlib/shell#script)。

## 選擇指令碼 API {#choosing-a-scripting-api}

| 需求 | 使用項目 | 主要介面 |
| --- | --- | --- |
| 搭配宿主全域變數與回呼的單次動態求值 | `Engine.new()` | `eval`、`call`、`call_args`、`set_*`、`register`、`stdout` |
| 具記憶體、指令燃料與掛鐘時間上限的受資源限制求值 | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`、`last_error_kind`、`ErrorKind` |
| 單次編譯（單模組或多模組）並於單一共享堆積上重複調用 | `Session` | `Engine.load`、`Engine.link`、`Engine.link2`、`Session.call` |
| 跨完整指令碼執行保存共享全域變數與堆積的具狀態 REPL 或筆記本 | `World` | `World.new`、`World.eval`、`script_set_*`、`script_global_*` |
| 直接從 shell 執行的獨立 CLI `.vr` 指令碼（無需宿主嵌入） | [指令碼模式](/zh-tw/docs/getting-started/script-mode)、[`core.shell.script`](/zh-tw/docs/stdlib/shell#script) | Shebang／前置中繼資料執行器、`args`、`arg`、`bootstrap`、`script_main` |

## 快速開始 {#quick-start}

```verum
mount core.script.{Engine, ScriptValue, ScriptResult};

fn main() {
    let engine = Engine.new();
    match engine.eval("fn main() -> Int { 7 * 6 }") {
        ScriptResult.Ok(ScriptValue.Int(value)) => assert_eq(value, 42),
        ScriptResult.Err(msg) => panic(f"script failed: {msg}"),
        _ => panic("unexpected script return value"),
    }
}
```

## 公開 API 介面（`core.script.engine`） {#public-api-surface-core-script-engine}

`core.script` 從 `core.script.engine` 重新匯出六個主要型別：

| 型別 | 角色 |
| --- | --- |
| `Engine` | `affine` 編譯並執行宿主介面（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`；於 `Drop` 時釋放） |
| `Session` | `affine` 單次編譯控制代碼，涵蓋共用同一堆積的一或多個已連結指令碼（`call(fn_name)`；於 `Drop` 時釋放） |
| `World` | `affine` 持久化求值環境，其共享資料表與堆積會跨完整指令碼求值保存（`new`、`eval(source)`；於 `Drop` 時釋放） |
| `ScriptValue` | 跨邊界封送的值：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown` |
| `ScriptResult` | 求值結果：`Ok(ScriptValue)` 或 `Err(Text)` |
| `ErrorKind` | `Engine.last_error_kind()` 回傳的失敗分類：`NoError` (0)、`Compile` (1)、`Runtime` (2)、`NotFound` (3)、`Unavailable` (4)、`Internal` (5) |

### `Engine`、`Session` 與 `World` 比較 {#engine-vs-session-vs-world}

| 控制代碼 | 編譯模型 | 狀態與堆積生命週期 | 宿主全域變數／回呼 | 最適用於 |
|---|---|---|---|---|
| `Engine` | 每次呼叫 `eval` / `call` / `call_args` 時皆重新編譯 | 每次呼叫皆使用全新堆積；透過 `Engine.sandboxed(...)` 設定限制 | 支援 `set_*` 全域變數與 `register` 回呼 | 單次規則求值、不受信任的指令碼片段，以及建立 `Session` 控制代碼 |
| `Session` | 透過 `Engine.load` / `link` / `link2` 編譯一次，並以 `call(fn_name)` 多次調用 | 在工作階段中的所有 `call` 調用之間共用堆積 | 繼承建立時的引擎全域變數與回呼 | 熱迴圈外掛程式、多模組指令碼與重複呼叫回呼 |
| `World` | 針對現有世界動態編譯每個 `eval(source)` | 持久化堆積與共享資料表會跨完整指令碼求值保存 | 自足的持久化求值狀態 | 互動式 REPL、具狀態筆記本（notebook）與增量式指令碼工作區 |

### `Engine`、`Session` 與 `World` 方法 {#engine-session-and-world-methods}

| 接收器 | 方法 | 簽章 | 行為 |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | 建立具有預設（寬鬆）限制的引擎 |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | 建立受資源限制的引擎（傳入 `0` 表示該項限制不設上限） |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | 植入可透過 `script_global_int` 讀取的 `Int` 宿主全域變數 |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | 植入可透過 `script_global_text` 讀取的 `Text` 宿主全域變數 |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | 植入可透過 `script_global_bool` 讀取的 `Bool` 宿主全域變數 |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | 植入可透過 `script_global_float` 讀取的 `Float` 宿主全域變數 |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | 封送可透過 `script_global_list` 讀取的 `List` 全域變數 |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | 封送可透過 `script_global_map` 讀取的 `Map` 全域變數 |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | 註冊可透過 `script_host_call_int` 呼叫的宿主回呼 |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | 編譯並執行 `source` 中的 `main` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | 編譯 `source` 並調用名為 `fn_name` 的進入點 |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | 編譯 `source` 並以位置純量引數調用 `fn_name` |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | 將單一指令碼一次性編譯為可重複使用的 `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | 將兩個指令碼連結至單一共享堆積的 `Session` |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | 將一串列指令碼連結至單一共享堆積的 `Session` |
| `Engine` | `stdout` | `fn(&self) -> Text` | 引擎最近一次 `eval` 或 `call` 所擷取的標準輸出 |
| `Engine` | `last_error` | `fn(&self) -> Text` | 最近一次失敗的 `link` / `link2` 編譯或連結診斷訊息 |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | 引擎最近一次失敗的結構化分類 |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | 在不重新編譯的情況下調用 `fn_name`，跨呼叫共享狀態 |
| `World` | `new` | `fn() -> World` | 建立空的持久化求值世界 |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | 針對世界的持久化堆積與共享資料表編譯並執行 `main` |

## 實戰範例 {#worked-examples}

### 沙盒執行與結構化錯誤檢視 {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // 限制記憶體上限為 4 MiB、燃料為 50_000 條指令、掛鐘時間為 250 ms。
    let engine = Engine.sandboxed(4 * 1024 * 1024, 50_000, 250);

    match engine.eval(source) {
        ScriptResult.Ok(val) => print(f"ok\n"),
        ScriptResult.Err(msg) => {
            match engine.last_error_kind() {
                ErrorKind.Compile     => print(f"compile error: {msg}\n"),
                ErrorKind.Runtime     => print(f"runtime/limit error: {msg}\n"),
                ErrorKind.NotFound    => print(f"missing entry point: {msg}\n"),
                ErrorKind.Unavailable => print(f"compiler hook unavailable: {msg}\n"),
                ErrorKind.Internal    => print(f"internal error: {msg}\n"),
                ErrorKind.NoError     => {},
            }
        }
    }
}
```

### 傳遞具型別宿主全域變數與擷取 `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn evaluate_pricing() {
    let engine = Engine.new();
    engine.set_int("qty", 4);
    engine.set_float("unit_price", 12.5);
    engine.set_bool("member", true);
    engine.set_text("currency", "USD");

    let script = """
        mount core.intrinsics.runtime.scripting.{
            script_global_int, script_global_float,
            script_global_bool, script_global_text,
        };
        fn main() -> Float {
            let qty = script_global_int("qty") as Float;
            let unit = script_global_float("unit_price");
            let discount = if script_global_bool("member") { 0.9 } else { 1.0 };
            let total = qty * unit * discount;
            let cur = script_global_text("currency");
            print(f"computed {total} {cur}");
            total
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Float(total)) => {
            assert(total > 44.9 && total < 45.1);
            let output: Text = engine.stdout();
            assert(output.contains("USD"));
        }
        _ => panic("pricing script failed"),
    }
}

fn main() {
    evaluate_pricing();
}
```

### 註冊宿主回呼（`register`） {#registering-host-callbacks-register}

`Engine.register(name, callback)` 接受 `fn(Int) -> Int`。已註冊的閉包會保留其捕獲環境與詞法泛型引數（包括巢狀閉包）；註冊過程會保留可呼叫值本身，而非將其扁平化為單純的函式識別碼。

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn run_with_callback() {
    let engine = Engine.new();
    let multiplier = 10;
    engine.register("scale", |x: Int| -> Int { x * multiplier });

    let script = """
        mount core.intrinsics.runtime.scripting.script_host_call_int;
        fn main() -> Int {
            script_host_call_int("scale", 7)
        }
    """;

    match engine.eval(script) {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 70),
        _ => panic("callback script failed"),
    }
}

fn main() {
    run_with_callback();
}
```

回呼繫結於其來源宿主直譯器與模組。外部宿主、已過期宿主或宿主重設皆會使該授權失效，且回呼失敗會回傳並穿過指令碼求值過程。引擎操作使用受檢且由直譯器擁有的控制代碼搭配獨佔執行租約：已失效的控制代碼與對作用中引擎的重入（reentrant）存取皆會遭到拒絕。

### 呼叫具名函式（`call` 與 `call_args`） {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // 透過宿主全域變數 + call() 傳遞資料。
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // 透過 call_args() 傳遞位置純量引數。
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### 單次編譯與多指令碼工作階段（`load`、`link`、`link2`） {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`、`call` 與 `call_args` 每次呼叫皆會重新編譯原始碼。請使用 `load`、`link2` 或 `link` 進行單次編譯並產生 `Session`，其函式可在多次 `Session.call` 調用之間共用同一份堆積。若連結失敗，請檢視 `engine.last_error()` 與 `engine.last_error_kind()` 以取得編譯／連結診斷資訊。

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // 單一指令碼一次性編譯：
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // 將兩個指令碼連結至單一共享工作階段：
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // 任意數量的外掛指令碼串列：
    let plugins = engine.link(List.from([
        "fn step_one() -> Int { 10 }",
        "fn step_two() -> Int { step_one() + 5 }",
    ]));
    match plugins.call("step_two") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 15),
        _ => panic(f"link failed: {engine.last_error()}"),
    }
}
```

### 持久化多輪求值環境（`World.new` 與 `World.eval`） {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` 會在多次獨立的 `World.eval` 呼叫之間保留共享的鍵值表與堆積。其中一個指令碼可透過 `script_set_int` / `script_set_text`（或 `script_set_bool`、`script_set_float`、`script_set_list`、`script_set_map`）寫入值，後續指令碼則透過 `script_global_*` 讀回：

```verum
mount core.script.{World, ScriptResult, ScriptValue};

fn run_shared_world() {
    let world = World.new();

    let producer = """
        mount core.intrinsics.runtime.scripting.{script_set_int, script_set_text};
        fn main() -> Int {
            script_set_int("counter", 99);
            script_set_text("label", "ready");
            1
        }
    """;

    let consumer = """
        mount core.intrinsics.runtime.scripting.{script_global_int, script_global_text};
        fn main() -> Text {
            let n = script_global_int("counter");
            let tag = script_global_text("label");
            f"{tag}:{n}"
        }
    """;

    let _ = world.eval(producer);
    match world.eval(consumer) {
        ScriptResult.Ok(ScriptValue.Text(s)) => assert_eq(s, "ready:99"),
        _ => panic("world consumer failed"),
    }
}

fn main() {
    run_shared_world();
}
```

## 指令碼端宿主內建函式（`core.intrinsics.runtime.scripting`） {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

在 `Engine` 或 `World` 內執行的指令碼透過 `core.intrinsics.runtime.scripting` 宣告的指令碼端內建函式與宿主或共享世界通訊：

| 內建函式 | 簽章 | 行為 |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | 宿主／共享全域變數的動態種類標籤（`0` Nil/缺席、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` 其他） |
| `script_global_int` | `fn(name: Text) -> Int` | 讀取 `Int` 全域變數（缺席或種類不符時回傳 `0`） |
| `script_global_text` | `fn(name: Text) -> Text` | 讀取 `Text` 全域變數（缺席時回傳 `""`） |
| `script_global_bool` | `fn(name: Text) -> Bool` | 讀取 `Bool` 全域變數（缺席或種類不符時回傳 `false`） |
| `script_global_float` | `fn(name: Text) -> Float` | 讀取 `Float` 全域變數（缺席或種類不符時回傳 `0.0`） |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | 在指令碼堆積上重建宿主／世界的 `List<T>` |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | 在指令碼堆積上重建宿主／世界的 `Map<K, V>` |
| `script_set_int` | `fn(name: Text, value: Int)` | 將 `Int` 寫入共享全域變數表 |
| `script_set_text` | `fn(name: Text, value: Text)` | 將 `Text` 寫入共享全域變數表 |
| `script_set_bool` | `fn(name: Text, value: Bool)` | 將 `Bool` 寫入共享全域變數表 |
| `script_set_float` | `fn(name: Text, value: Float)` | 將 `Float` 寫入共享全域變數表 |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | 將 `List<T>` 分享至共享全域變數表 |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | 將 `Map<K, V>` 分享至共享全域變數表 |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | 調用宿主註冊的 `fn(Int) -> Int` 回呼（未註冊時回傳 `0`） |

## 編譯器掛鉤、原生行為與值邊界 {#compiler-hook-native-behavior-and-value-boundaries}

### 編譯器掛鉤需求 {#compiler-hook-requirement}

`Engine` 透過宿主已安裝的編譯器掛鉤（內建於 Verum CLI、REPL 以及任何連結 `verum_compiler` 的宿主）編譯原始碼字串，並在 VBC 直譯器中執行。若缺少該掛鉤，原始碼求值會以 `ErrorKind.Unavailable` 失敗。

在直接使用底層 `core.intrinsics.runtime.scripting` 介面的精簡原生可執行檔中，`script_engine_eval` 會產生一個結果物件，其 `script_outcome_is_ok` 為 `false`，且 `script_engine_last_error_kind` 回傳 `4`（`ErrorKind.Unavailable`）。即使引擎已被釋放，失敗的結果物件仍維持可讀取；請使用 `script_outcome_free` 釋放每個結果物件，並使用 `script_engine_free` 釋放每個引擎。傳入已過期的控制代碼或錯誤種類的控制代碼會觸發執行期錯誤。

### 仿射控制代碼與驗證範疇 {#affine-handles-and-validation-scope}

`Engine`、`Session` 與 `World` 皆宣告為 `affine`，使每個實例獨佔擁有其原生控制代碼，並在 `Drop` 時具決定性地釋放。受檢控制代碼登錄表目前涵蓋 `Engine`；`Session`、`World` 與原始結果控制代碼仍保留原始指標路徑，需要嚴謹的生命週期管理。

### 值封送與權能限制 {#value-marshaling-and-capability-limits}

- 宿主回呼針對其來源宿主直譯器狀態執行，而指令碼求值則在其自身的直譯器狀態中執行；跨邊界的值會經過封送，而不會在不同直譯器之間共享原始指標。
- `Engine.call_args` 支援自給自足的純量引數。請透過 `set_text`、`set_list` 與 `set_map` 傳遞 `Text`、`List` 與 `Map` 值（並在指令碼端使用 `script_global_*` 讀取）。
- 權能強制執行取決於進入點：引擎的結果執行路徑會安裝其權能策略（`ScriptCaps`），但已編譯的工作階段與巢狀世界並不會一致地繼承該授權。單靠重複使用直譯器本身並不足以替不受信任的程式碼建立沙盒隔離——請參閱[指令碼強制限制](/zh-tw/docs/getting-started/script-mode#enforcement-limits)。
- [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) 中的直譯器迴歸測試涵蓋 `Engine` 包裝器、捕獲型與巢狀泛型回呼、宿主身分檢查、回呼失敗與過期控制代碼，但這並不代表已確立完整的模組一致性、不受信任指令碼隔離或原生環境對等性。

## 延伸閱讀 {#see-also}

- [指令碼模式](/zh-tw/docs/getting-started/script-mode) — 帶有 shebang、`// /// script` 前置中繼資料與內容定址快取的獨立 `.vr` 指令碼。
- [`core.shell.script`](/zh-tw/docs/stdlib/shell#script) — 適用於命令列 shell 指令碼的 `args`、`arg`、`exit`、`die`、`bootstrap` 與 `script_main`。
- [`core.cog`](/zh-tw/docs/stdlib/cog) — `.vbca` 封存檔檢視與 cog 資訊清單。
