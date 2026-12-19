---
sidebar_position: 33
title: script
description: 嵌入式脚本——宿主 Verum 程序在运行时、同进程内，并在同一 VBC 解释器上编译与运行 Verum 脚本。
status: partial
status_detail: "解释器回归测试覆盖了捕获型与泛型宿主回调、宿主身份以及 Engine 句柄生命周期。Session、Outcome 与 World 仍保留旧版原始句柄路径；这并不构成完整的沙箱隔离或原生端对等能力。"
locale: "zh"
canonicalId: "stdlib/script"
canonicalSha256: "0f2aada33186dd21"
slug: "/zh/docs/stdlib/script"
---

# `core.script` — 将 Verum 作为自身的脚本语言 {#core-script-verum-as-its-own-scripting-language}

宿主 Verum 程序可以在运行时、同一进程内，并在宿主自身所运行的同一个 VBC（Verum 字节码）解释器上编译并运行 Verum **脚本**。

`Engine` 通过宿主安装的编译器钩子编译源码，并在解释器中运行。若缺少该钩子，源码求值将报告 `CompilerUnavailable`；执行已编译模块则属于单独的操作。原生端嵌入需要其自身的编译器/运行时集成。

在原生代码中，底层的 `core.intrinsics.runtime.scripting` 引擎同样可能报告该失败。`script_engine_eval` 会产生一个 outcome，其中 `script_outcome_is_ok` 为 false，且引擎上的 `script_engine_last_error_kind` 返回 4。即使在引擎被释放后，每个失败的 outcome 仍可读取。请使用 `script_outcome_free` 释放每个 outcome，使用 `script_engine_free` 释放每个引擎。传入已过期的句柄或错误类型的句柄会触发运行时错误。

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

## 宿主回调 {#host-callbacks}

`Engine.register(name, callback)` 接受 `fn(Int) -> Int`。回调会保留其捕获的环境以及函数体所需的词法泛型参数，包括嵌套闭包。注册操作会保留可调用值本身，而不会将闭包转换为裸函数标识符。

回调绑定到其源宿主解释器和模块。外部宿主、已过期宿主或宿主重置都会使该权限失效。回调错误会通过脚本求值传播回调用方。引擎操作使用由解释器持有的句柄与独占执行租约：过期句柄以及对活动引擎的重入访问都会被拒绝。

## 三个仿射句柄 {#the-three-affine-handles}

`Engine`、`Session` 和 `World` 均声明为仿射类型（affine）。`Engine` 是编译并运行的入口界面。通过 `load`、`link` 或 `link2` 获取的 `Session` 会在多次调用间保留已编译的脚本及其状态。`World` 提供共享环境。

这些声明本身并不保证运行时的句柄安全性。目前已检查句柄注册表仅覆盖 `Engine`；`Session`、`World` 及 outcome 接口仍包含原始句柄路径，需要独立的生命周期验证。

## 值边界与验证范围 {#value-boundaries-and-validation-scope}

宿主回调针对其源宿主状态运行。脚本求值使用其自身的解释器状态；共享执行模型并不意味着所有值都能在不经转换的情况下跨堆传递。

`Engine.call_args` 目前支持自包含的标量参数。`Text`、`List` 和 `Map` 参数需要在脚本侧重新构建。通过共享 `World` 可见的值属于另一套接口，并不代表 `call_args` 已支持这些参数类型。

能力强制执行也取决于入口点。引擎的 outcome 执行路径会安装其能力策略；已编译的会话与嵌套的 world 尚未统一继承该权限。复用解释器并不足以建立沙箱隔离。参见[脚本强制执行限制](/zh/docs/getting-started/script-mode#enforcement-limits)。

解释器回调与句柄回归测试位于 [`script_host_callable.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/script_host_callable.rs)。它们涵盖实际的 `Engine` 包装器、捕获型与嵌套泛型回调、无效宿主所有权、回调失败以及过期句柄。它们并未证明完整的模块一致性、不可信脚本的隔离性，或与原生嵌入的对等性。
