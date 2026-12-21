---
sidebar_position: 33
title: script
description: 嵌入式脚本——宿主 Verum 程序在运行时、同进程内，并在同一 VBC 解释器上编译与运行 Verum 脚本。
status: partial
status_detail: "解释器回归测试覆盖了捕获型与泛型宿主回调、宿主身份以及 Engine 句柄生命周期。Session、Outcome 与 World 仍保留旧版原始句柄路径；这并不构成完整的沙箱隔离或原生端对等能力。"
locale: "zh"
canonicalId: "stdlib/script"
canonicalSha256: "ecb42bd2b82df6a2"
slug: "/zh/docs/stdlib/script"
---

# `core.script` — 将 Verum 作为自身的脚本语言 {#core-script-verum-as-its-own-scripting-language}

宿主 Verum 程序可以在运行时、同一进程内，并在宿主自身所运行的同一个 VBC（Verum 字节码）解释器上编译并运行 Verum **脚本**。

`Engine` 通过宿主安装的编译器钩子编译源码，并在解释器中运行。若缺少该钩子，源码求值将报告 `CompilerUnavailable`；执行已编译模块则属于单独的操作。原生端嵌入需要其自身的编译器/运行时集成。

在原生代码中，底层的 `core.intrinsics.runtime.scripting` 引擎会直接报告该失败。`script_engine_eval` 会产生一个 outcome，其中 `script_outcome_is_ok` 为 false，且引擎上的 `script_engine_last_error_kind` 返回 `4`（`ErrorKind.Unavailable`）。即使在引擎被释放后，每个失败的 outcome 仍可读取。请使用 `script_outcome_free` 释放每个 outcome，使用 `script_engine_free` 释放每个引擎。传入已过期的句柄或错误类型的句柄会触发运行时错误。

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

## 公共 API 接口 {#public-api-surface}

`core.script` 从 `core.script.engine` 重导出了六个主要类型：

| 类型 | 职责 |
|---|---|
| `Engine` | 仿射（affine）编译并运行的宿主接口（`new`、`sandboxed`、`set_*`、`register`、`eval`、`call`、`call_args`、`load`、`link`、`link2`、`stdout`、`last_error`、`last_error_kind`）。 |
| `Session` | 覆盖一个或多个共享堆的已链接脚本的仿射单次编译句柄（`Session.call(fn_name)`）。 |
| `World` | 仿射持久化求值环境，其共享表与堆在多次 `World.eval(source)` 调用之间持续保留（`World.new`、`World.eval`）。 |
| `ScriptValue` | 跨宿主/脚本边界封送（marshal）的值：`Nil`、`Bool(Bool)`、`Int(Int)`、`Float(Float)`、`Text(Text)`、`List(List<ScriptValue>)`、`Map(List<(ScriptValue, ScriptValue)>)`、`Unknown`。 |
| `ScriptResult` | 求值结果：`Ok(ScriptValue)` 或 `Err(Text)`。 |
| `ErrorKind` | 由 `Engine.last_error_kind()` 返回的结构化失败类别：`NoError`、`Compile`、`Runtime`、`NotFound`、`Unavailable`、`Internal`。 |

使用 `Engine.sandboxed(memory_limit, instruction_limit, time_limit_ms)` 可创建受资源限制的引擎（传入 `0` 表示不对该单项设限）。在调用 `eval` 或 `call` 之前，可通过 `set_int`、`set_text`、`set_bool`、`set_float`、`set_list` 和 `set_map` 将宿主值传入脚本，并通过 `engine.stdout()` 检查捕获的脚本输出。

## 宿主回调 {#host-callbacks}

`Engine.register(name, callback)` 接受 `fn(Int) -> Int`。回调会保留其捕获的环境以及函数体所需的词法泛型参数，包括嵌套闭包。注册操作会保留可调用值本身，而不会将闭包转换为裸函数标识符。

回调绑定到其源宿主解释器和模块。外部宿主、已过期宿主或宿主重置都会使该权限失效。回调错误会通过脚本求值传播回调用方。引擎操作使用由解释器持有的句柄与独占执行租约：过期句柄以及对活动引擎的重入访问都会被拒绝。

## 三个仿射句柄 {#the-three-affine-handles}

`Engine`、`Session` 和 `World` 均声明为 `affine`。`Engine` 是编译并运行的入口界面。通过 `load`、`link` 或 `link2` 获取的 `Session` 会在多次 `Session.call` 调用之间保留已编译的脚本及其共享状态，无需重新编译。`World` 在多次整脚本 `World.eval` 调用之间提供持久化的共享求值环境。

这些声明本身并不保证运行时的句柄安全性。受检句柄注册表覆盖 `Engine`；`Session`、`World` 及 outcome 接口使用原始句柄路径，需要独立的生命周期验证。

## 值边界与验证范围 {#value-boundaries-and-validation-scope}

宿主回调针对其源宿主状态运行。脚本求值使用其自身的解释器状态；共享执行模型并不意味着所有值都能在不经转换的情况下跨堆传递。

`Engine.call_args` 支持自包含的标量参数。`Text`、`List` 和 `Map` 参数需要在脚本侧重新构建（或通过宿主全局设置方法 `set_text`、`set_list` 和 `set_map` 传入）。通过共享 `World` 可见的值使用另一套接口，并不代表 `call_args` 支持复合位置参数。

能力强制执行也取决于入口点。引擎的 outcome 执行路径会安装其能力策略（`ScriptCaps`）；已编译的会话与嵌套的 world 不会统一继承该权限。复用解释器并不足以建立沙箱隔离。参见[脚本强制执行限制](/zh/docs/getting-started/script-mode#enforcement-limits)。

解释器回调与句柄回归测试位于 [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)。它们覆盖 `Engine` 包装器、捕获型与嵌套泛型回调、无效宿主所有权、回调失败以及过期句柄。它们并未证明完整的模块一致性、不可信脚本的隔离性，或与原生嵌入的对等性。

## 独立脚本与 Shell 辅助工具 {#standalone-scripts-and-shell-helpers}

`core.script` 用于在运行中的 Verum 宿主程序内嵌入脚本执行。如需编写独立命令行脚本——通过 `#!/usr/bin/env verum` shebang 或 `// /// script` TOML frontmatter 启动的零样板 `.vr` 文件，可在 Tier-0 解释器或 Tier-1 AOT 中执行，并使用按内容寻址的 `ScriptCache` 缓存（`~/.verum/script-cache/` 与 `~/.verum/script-aot-cache/`）——请参阅[脚本模式](/zh/docs/getting-started/script-mode)。

如需在 Shell 脚本中使用进程参数、退出辅助函数以及 frontmatter 权限引导（`args`、`arg`、`args_count`、`exit`、`exit_success`、`exit_failure`、`die`、`bootstrap`、`bootstrap_from_file`、`script_main`），请使用 `core.shell.script`——详见 [`core.shell`](/zh/docs/stdlib/shell)。
