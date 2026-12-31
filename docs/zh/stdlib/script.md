---
sidebar_position: 33
title: script
description: "嵌入式脚本——宿主 Verum 程序在运行时、同进程内，并在同一 VBC 解释器上编译与运行 Verum 脚本，支持类型化值封送、宿主回调、一次编译会话与共享世界。"
status: partial
status_detail: "core-tests/script/engine 中的解释器一致性测试覆盖了 Engine.{eval, call, load, stdout, last_error_kind}、Session.call、World.eval 与 ErrorKind 分类，同时还有针对捕获型与泛型宿主回调、宿主身份与 Engine 句柄生命周期的回归测试；完整的沙箱隔离与原生 AOT 对等性仍另行跟踪。"
locale: "zh"
canonicalId: "stdlib/script"
canonicalSha256: "26d5c33f1d8fabd0"
slug: "/zh/docs/stdlib/script"
---

# `core.script` — 将 Verum 作为自身的脚本语言 {#core-script-verum-as-its-own-scripting-language}

**层级：** Ring 4（`language-services`） · **导入：** `mount core.script.{Engine, Session, World, ScriptValue, ScriptResult, ErrorKind};`

`core.script` 允许宿主 Verum 程序在运行时、同一进程内，并在宿主自身所运行的同一个 VBC（Verum 字节码）解释器上动态编译并执行 Verum 脚本——无需任何第二虚拟机运行时。标量（`Nil`、`Bool`、`Int`、`Float`）、`Text`、`List` 与 `Map` 均可跨宿主/脚本边界递归封送至任意嵌套深度。

当需要在 Verum 宿主进程内部嵌入用户提供的插件、规则引擎或游戏/工作流脚本时，请选择 `core.script`。若要直接从 Shell 运行独立的命令行 `.vr` 脚本，请参阅[脚本模式](/zh/docs/getting-started/script-mode)与 [`core.shell.script`](/zh/docs/stdlib/shell#script)。

## 选择脚本 API {#choosing-a-scripting-api}

| 需求 | 使用 | 主要接口 |
| --- | --- | --- |
| 携带宿主全局变量与回调的一次性动态求值 | `Engine.new()` | `eval`、`call`、`call_args`、`set_*`、`register`、`stdout` |
| 带有内存、燃料与挂钟超时上限的资源受限求值 | `Engine.sandboxed(...)` | `Engine.sandboxed(mem, fuel, ms)`、`last_error_kind`、`ErrorKind` |
| 一次编译（单模块或多模块）并在同一共享堆上重复调用 | `Session` | `Engine.load`、`Engine.link`、`Engine.link2`、`Session.call` |
| 跨整段脚本运行保留共享全局变量与堆的有状态 REPL 或笔记本 | `World` | `World.new`、`World.eval`、`script_set_*`、`script_global_*` |
| 直接从 Shell 运行的独立 CLI `.vr` 脚本（无需宿主嵌入） | [脚本模式](/zh/docs/getting-started/script-mode)、[`core.shell.script`](/zh/docs/stdlib/shell#script) | Shebang / 前置元数据运行器、`args`、`arg`、`bootstrap`、`script_main` |

## 快速开始 {#quick-start}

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

## 公共 API 接口（`core.script.engine`） {#public-api-surface-core-script-engine}

`core.script` 从 `core.script.engine` 重导出六个核心类型：

| 类型 | 职责 |
| --- | --- |
| `Engine` | `affine` 编译并运行宿主接口（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`；在 `Drop` 时释放） |
| `Session` | `affine` 一次编译句柄，覆盖共享同一堆的一个或多个已链接脚本（`call(fn_name)`；在 `Drop` 时释放） |
| `World` | `affine` 持久化求值环境，其共享表与堆在整段脚本求值之间持续保留（`new`、`eval(source)`；在 `Drop` 时释放） |
| `ScriptValue` | 跨边界封送值：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown` |
| `ScriptResult` | 求值结果：`Ok(ScriptValue)` 或 `Err(Text)` |
| `ErrorKind` | 由 `Engine.last_error_kind()` 返回的失败类别：`NoError` (0)、`Compile` (1)、`Runtime` (2)、`NotFound` (3)、`Unavailable` (4)、`Internal` (5) |

### `Engine` vs `Session` vs `World` {#engine-vs-session-vs-world}

| 句柄 | 编译模型 | 状态与堆生命周期 | 宿主全局变量 / 回调 | 最适合 |
|---|---|---|---|---|
| `Engine` | 每次 `eval` / `call` / `call_args` 均重新编译 | 每次调用使用独立新堆；通过 `Engine.sandboxed(...)` 设置资源上限 | 支持 `set_*` 全局变量与 `register` 回调 | 一次性规则求值、不受信任代码片段以及创建 `Session` 句柄 |
| `Session` | 通过 `Engine.load` / `link` / `link2` 一次性编译，随后使用 `call(fn_name)` 多次调用 | 会话内所有 `call` 调用共享同一个堆 | 继承创建时引擎中的全局变量与回调 | 热路径插件、多模块脚本与高频回调调用 |
| `World` | 针对已有世界动态编译每次 `eval(source)` | 跨整段脚本求值持续保留的堆与共享表 | 自包含的持久化求值状态 | 交互式 REPL、有状态笔记本与增量脚本工作区 |

### `Engine`、`Session` 与 `World` 方法 {#engine-session-and-world-methods}

| 接收者 | 方法 | 签名 | 行为 |
| --- | --- | --- | --- |
| `Engine` | `new` | `fn() -> Engine` | 使用默认（宽松）限制创建引擎 |
| `Engine` | `sandboxed` | `fn(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64) -> Engine` | 创建受资源限制的引擎（`0` 表示该项限制不设上限） |
| `Engine` | `set_int` | `fn(&self, name: Text, value: Int)` | 预置可通过 `script_global_int` 读取的 `Int` 宿主全局变量 |
| `Engine` | `set_text` | `fn(&self, name: Text, value: Text)` | 预置可通过 `script_global_text` 读取的 `Text` 宿主全局变量 |
| `Engine` | `set_bool` | `fn(&self, name: Text, value: Bool)` | 预置可通过 `script_global_bool` 读取的 `Bool` 宿主全局变量 |
| `Engine` | `set_float` | `fn(&self, name: Text, value: Float)` | 预置可通过 `script_global_float` 读取的 `Float` 宿主全局变量 |
| `Engine` | `set_list<T>` | `fn(&self, name: Text, value: List<T>)` | 封送可通过 `script_global_list` 读取的 `List` 全局变量 |
| `Engine` | `set_map<K: Hash + Eq, V>` | `fn(&self, name: Text, value: Map<K, V>)` | 封送可通过 `script_global_map` 读取的 `Map` 全局变量 |
| `Engine` | `register` | `fn(&self, name: Text, f: fn(Int) -> Int)` | 注册可通过 `script_host_call_int` 调用的宿主回调 |
| `Engine` | `eval` | `fn(&self, source: Text) -> ScriptResult` | 编译并运行 `source` 中的 `main` |
| `Engine` | `call` | `fn(&self, source: Text, fn_name: Text) -> ScriptResult` | 编译 `source` 并调用具名入口 `fn_name` |
| `Engine` | `call_args<T>` | `fn(&self, source: Text, fn_name: Text, args: List<T>) -> ScriptResult` | 编译 `source` 并以位置标量参数调用 `fn_name` |
| `Engine` | `load` | `fn(&self, source: Text) -> Session` | 将单个脚本一次性编译为可复用的 `Session` |
| `Engine` | `link2` | `fn(&self, source_a: Text, source_b: Text) -> Session` | 将两个脚本链接到一个共享堆 `Session` 中 |
| `Engine` | `link` | `fn(&self, sources: List<Text>) -> Session` | 将一组脚本链接到一个共享堆 `Session` 中 |
| `Engine` | `stdout` | `fn(&self) -> Text` | 引擎最近一次 `eval` 或 `call` 捕获的标准输出 |
| `Engine` | `last_error` | `fn(&self) -> Text` | 最近一次失败的 `link` / `link2` 的编译/链接诊断信息 |
| `Engine` | `last_error_kind` | `fn(&self) -> ErrorKind` | 引擎最近一次失败的结构化类别 |
| `Session` | `call` | `fn(&self, fn_name: Text) -> ScriptResult` | 在不重新编译的情况下调用 `fn_name`，跨调用共享状态 |
| `World` | `new` | `fn() -> World` | 创建一个空的持久化求值世界 |
| `World` | `eval` | `fn(&self, source: Text) -> ScriptResult` | 针对该世界的持久化堆与共享表编译并运行 `main` |

## 实用示例 {#worked-examples}

### 沙箱执行与结构化错误检查 {#sandboxed-execution-and-structured-error-inspection}

```verum
mount core.script.{Engine, ErrorKind, ScriptResult};

fn run_untrusted(source: Text) {
    // 将内存限制为 4 MiB、指令燃料限制为 50_000 条、挂钟超时限制为 250 ms。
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

### 传递类型化宿主全局变量并捕获 `stdout()` {#passing-typed-host-globals-and-capturing-stdout}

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

### 注册宿主回调（`register`） {#registering-host-callbacks-register}

`Engine.register(name, callback)` 接收 `fn(Int) -> Int`。已注册的闭包会保留其捕获的环境及词法泛型参数（包括嵌套闭包）；注册操作保留的是可调用值本身，而不是将其展平为裸函数标识符。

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

回调与其源宿主解释器及模块绑定。外部宿主、已过期宿主或宿主重置都会使该权限失效，且回调失败会向脚本求值传回。引擎操作使用受检的解释器自有句柄并带有独占执行租约：过期句柄以及对活动引擎的重入访问均会被拒绝。

### 调用具名函数（`call` 与 `call_args`） {#calling-named-functions-call-and-callargs}

```verum
mount core.script.{Engine, ScriptResult, ScriptValue};

fn invoke_named_entries() {
    let engine = Engine.new();
    let source = """
        mount core.intrinsics.runtime.scripting.script_global_int;
        fn add_offset() -> Int { script_global_int("base") + 5 }
        fn add_pair(a: Int, b: Int) -> Int { a + b }
    """;

    // 通过宿主全局变量 + call() 传递数据。
    engine.set_int("base", 37);
    match engine.call(source, "add_offset") {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call failed"),
    }

    // 通过 call_args() 传递位置标量参数。
    match engine.call_args(source, "add_pair", List.from([19, 23])) {
        ScriptResult.Ok(ScriptValue.Int(v)) => assert_eq(v, 42),
        _ => panic("call_args failed"),
    }
}
```

### 一次编译与多脚本会话（`load`、`link`、`link2`） {#compile-once-and-multi-script-sessions-load-link-link2}

`Engine.eval`、`call` 与 `call_args` 在每次调用时都会编译源码。使用 `load`、`link2` 或 `link` 可将脚本一次性编译为一个 `Session`，其函数在多次 `Session.call` 调用之间共享同一堆。若链接失败，请检查 `engine.last_error()` 与 `engine.last_error_kind()` 以获取编译/链接诊断信息。

```verum
mount core.script.{Engine, ErrorKind, ScriptResult, ScriptValue};

fn run_session() {
    let engine = Engine.new();

    // 一次编译单个脚本：
    let single = engine.load("fn ping() -> Int { 1 } fn pong() -> Int { 2 }");
    assert(engine.last_error_kind() is ErrorKind.NoError);
    match single.call("pong") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 2),
        _ => panic(f"session call failed: {engine.last_error()}"),
    }

    // 将两个脚本链接为一个共享会话：
    let mod_a = "fn base_rate() -> Int { 15 }";
    let mod_b = "fn doubled() -> Int { base_rate() * 2 }";
    let linked = engine.link2(mod_a, mod_b);
    match linked.call("doubled") {
        ScriptResult.Ok(ScriptValue.Int(n)) => assert_eq(n, 30),
        _ => panic(f"link2 failed: {engine.last_error()}"),
    }

    // 任意插件脚本列表：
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

### 持久化多次求值环境（`World.new` 与 `World.eval`） {#persistent-multi-eval-environments-world-new-and-world-eval}

`World` 在多次独立的 `World.eval` 调用之间保留一张共享键/值表与堆。一个脚本通过 `script_set_int` / `script_set_text`（或 `script_set_bool`、`script_set_float`、`script_set_list`、`script_set_map`）写入值，后续脚本则通过 `script_global_*` 将其读回：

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

## 脚本侧宿主内建原语（`core.intrinsics.runtime.scripting`） {#script-side-host-intrinsics-core-intrinsics-runtime-scripting}

在 `Engine` 或 `World` 内部运行的脚本通过声明在 `core.intrinsics.runtime.scripting` 中的脚本侧内建原语与宿主或共享世界通信：

| 内建原语 | 签名 | 行为 |
| --- | --- | --- |
| `script_global_kind` | `fn(name: Text) -> Int` | 宿主/共享全局变量的动态类型标签（`0` Nil/缺失、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` 其他） |
| `script_global_int` | `fn(name: Text) -> Int` | 读取 `Int` 全局变量（缺失或类型不符时返回 `0`） |
| `script_global_text` | `fn(name: Text) -> Text` | 读取 `Text` 全局变量（缺失时返回 `""`） |
| `script_global_bool` | `fn(name: Text) -> Bool` | 读取 `Bool` 全局变量（缺失或类型不符时返回 `false`） |
| `script_global_float` | `fn(name: Text) -> Float` | 读取 `Float` 全局变量（缺失或类型不符时返回 `0.0`） |
| `script_global_list<T>` | `fn(name: Text) -> List<T>` | 在脚本堆上重建宿主/世界 `List<T>` |
| `script_global_map<K: Hash + Eq, V>` | `fn(name: Text) -> Map<K, V>` | 在脚本堆上重建宿主/世界 `Map<K, V>` |
| `script_set_int` | `fn(name: Text, value: Int)` | 向共享全局表写入一个 `Int` |
| `script_set_text` | `fn(name: Text, value: Text)` | 向共享全局表写入一个 `Text` |
| `script_set_bool` | `fn(name: Text, value: Bool)` | 向共享全局表写入一个 `Bool` |
| `script_set_float` | `fn(name: Text, value: Float)` | 向共享全局表写入一个 `Float` |
| `script_set_list<T>` | `fn(name: Text, value: List<T>)` | 向共享全局表分享一个 `List<T>` |
| `script_set_map<K: Hash + Eq, V>` | `fn(name: Text, value: Map<K, V>)` | 向共享全局表分享一个 `Map<K, V>` |
| `script_host_call_int` | `fn(name: Text, arg: Int) -> Int` | 调用宿主注册的 `fn(Int) -> Int` 回调（未注册时返回 `0`） |

## 编译器钩子、原生行为与值边界 {#compiler-hook-native-behavior-and-value-boundaries}

### 编译器钩子要求 {#compiler-hook-requirement}

`Engine` 通过宿主安装的编译器钩子（存在于 Verum CLI、REPL 以及任何链接了 `verum_compiler` 的宿主中）编译源码字符串，并在 VBC 解释器中执行它们。若缺少该钩子，源码求值会失败并返回 `ErrorKind.Unavailable`。

在直接使用底层 `core.intrinsics.runtime.scripting` 接口的精简原生可执行文件中，`script_engine_eval` 会返回一个 outcome，其中 `script_outcome_is_ok` 为 `false`，且 `script_engine_last_error_kind` 返回 `4`（`ErrorKind.Unavailable`）。在引擎被释放后，失败的 outcome 仍然可读；请使用 `script_outcome_free` 释放每个 outcome，使用 `script_engine_free` 释放每个引擎。传入已过期的句柄或错误类型的句柄会触发运行时错误。

### 仿射句柄与验证范围 {#affine-handles-and-validation-scope}

`Engine`、`Session` 与 `World` 均声明为 `affine`，以便各自独占其原生句柄并在 `Drop` 时确定性地释放。受检句柄注册表当前覆盖 `Engine`；`Session`、`World` 与原始 outcome 句柄仍保留需要严谨管理生命周期的原始指针路径。

### 值封送与能力限制 {#value-marshaling-and-capability-limits}

- 宿主回调针对其源宿主解释器状态运行，而脚本求值则在其自身的解释器状态中运行；跨边界的值会被封送，而不会在无关解释器之间共享原始指针。
- `Engine.call_args` 支持自包含的标量参数。`Text`、`List` 与 `Map` 值请通过 `set_text`、`set_list` 与 `set_map` 传递（并在脚本侧通过 `script_global_*` 读取）。
- 能力强制执行取决于入口点：引擎的 outcome 执行路径会安装其能力策略（`ScriptCaps`），而编译后的会话与嵌套世界并不统一继承该权限。复用解释器本身并不构成针对不可信代码的沙箱隔离——请参阅[脚本强制执行限制](/zh/docs/getting-started/script-mode#enforcement-limits)。
- [`crates/verum_vbc/tests/script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs) 中的解释器回归测试覆盖了 `Engine` 包装器、捕获型与嵌套泛型回调、宿主身份检查、回调失败与过期句柄。它们并不确立完整的模块一致性、不可信脚本隔离或原生端对等能力。

## 另请参阅 {#see-also}

- [脚本模式](/zh/docs/getting-started/script-mode) —— 带有 shebang、`// /// script` 前置元数据与内容寻址缓存的独立 `.vr` 脚本。
- [`core.shell.script`](/zh/docs/stdlib/shell#script) —— 面向命令行 Shell 脚本的 `args`、`arg`、`exit`、`die`、`bootstrap` 与 `script_main`。
- [`core.cog`](/zh/docs/stdlib/cog) —— `.vbca` 归档检查与 cog 清单。
