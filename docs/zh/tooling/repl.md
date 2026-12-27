---
sidebar_position: 6
title: "REPL"
description: "基于完整类型检查器、标准库、脚本预导入和 VBC 解释器的 Verum 交互式终端会话。"
locale: "zh"
canonicalId: "tooling/repl"
canonicalSha256: "703157d07efc84f1"
slug: "/zh/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` 提供由完整 Verum 编译管线、内置标准库、按需脚本预导入和 VBC 解释器驱动的交互式终端会话。如需包含项目导航、编辑器诊断和记录结果的图形工作区，请使用 [Studio](/zh/docs/tooling/studio)。

## 快速开始 {#quick-start}

在文件中运行此独立函数，或将 `fib` 直接粘贴到 `verum repl` 中以交互式求值表达式：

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

## 启动 {#launching}

```bash
verum repl
```

在提示符下直接输入表达式、绑定或声明：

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

纯表达式会自动求值并显示结果。显式输出调用（`print(...)`、`println(...)`）和控制流语句不会重复打印。

## 表达式、绑定与重定义 {#expressions-bindings-and-redefinition}

- **持久化运行时绑定**：`let` 绑定（`let x = ...`、`let mut count = 0`）可在多次提示之间保存任意运行时值（`List`、`Map`、`Text`、记录、闭包以及经 `?` 展开的值），无需强制类型标注。重新输入 `let x = ...` 会干净地遮蔽先前绑定。
- **可重定义声明**：顶层 `fn`、`type`、`protocol`、`const`、`static`、`implement`、`context` 与 `mount` 会在会话中持续有效。重新定义具名 `fn`、`type`、`protocol`、`const` 或 `static` 会替换旧定义，而不会触发重复符号错误。
- **错误不会污染会话**：语法、类型或运行时错误会回滚失败单元，同时保留之前全部有效绑定和声明。
- **按需脚本预导入**：脚本常用能力（`args`、`env`、`read_file`、`write_file`、`json`、`toml`、`Regex`、`sh#"..."`、`glob`、`Duration`、`Instant`、`Http1Client`）无需手动 `mount` 即可直接使用。

## 交互编辑与多行输入 {#interactive-editing-and-multi-line-input}

在交互式 Unix 终端中，`verum repl` 内置行编辑功能：

- **光标与行编辑**：左右方向键、行首（`Ctrl-A`）、行尾（`Ctrl-E`）、Backspace、Delete、删至行尾（`Ctrl-K`）、删至行首（`Ctrl-U`）、删除单词（`Ctrl-W`）、清屏（`Ctrl-L`）以及取消当前行（`Ctrl-C`）。
- **持久化历史**：上下方向键可浏览跨会话保存在 `~/.verum/repl_history` 中的命令历史。
- **Tab 补全**：支持补全 `:命令`、Verum 关键字、脚本预导入名称以及当前会话的绑定和声明。
- **非 TTY 回退**：当标准输入来自文件或管道时，REPL 自动切换为不输出转义序列的普通按行读取模式。

当圆括号 `()`、方括号 `[]` 或花括号 `{}` 尚未闭合时，提示符会自动切换为 `...`（自动忽略字符串字面量与注释中的分隔符）。使用 `:clear` 或 `Ctrl-C` 可清空未完成的多行缓冲区。

## 命令（`:`） {#commands}

| 命令 | 作用 |
| --- | --- |
| `:help`, `:h` | 显示命令帮助与示例。 |
| `:quit`, `:q`, `:exit` | 退出 REPL 会话并保存历史记录。 |
| `:type`, `:t <expr>` | 使用类型检查器推导并显示 `<expr>` 的 Verum 类型。 |
| `:load`, `:l <file>` | 解析、校验并将 `.vr` 文件中的声明加载到当前会话。 |
| `:time <expr>` | 求值 `<expr>` 并报告编译耗时与执行耗时。 |
| `:bindings`, `:b` | 列出当前会话中生效的 `mount`、声明和 `let` 绑定。 |
| `:history` | 显示当前会话最近的命令历史。 |
| `:source` | 打印当前组装后的会话源码。 |
| `:status` | 显示编译管线状态与会话摘要。 |
| `:clear`, `:c` | 丢弃待提交的多行输入缓冲区。 |
| `:reset`, `:r` | 清空所有会话绑定、声明和输入缓冲区。 |

REPL 求值成功仅表示运行时执行结果，不构成形式化证明。形式化验证函数契约请使用 [CLI 验证](../verification/gradual-verification.md)。

## CLI 选项与语言特性覆盖 {#cli-options-and-language-feature-overrides}

```bash
verum repl [--preload FILE] [--skip-verify] [LANGUAGE_FEATURE_FLAGS...]
```

| 标志 | 作用 |
| --- | --- |
| `--preload FILE` | 在显示首个提示符之前解析、校验并加载 `FILE` 中的声明。 |
| `--skip-verify` | 以运行时验证模式而非自动验证模式启动会话，跳过静态证明消解以加快交互式迭代。 |
| `--tier interpret\|aot\|check` | 覆盖 `[codegen].tier`。 |
| `--cbgr managed\|checked\|mixed\|unsafe` | 覆盖 `[runtime].cbgr_mode`。 |
| `--scheduler single_threaded\|multi_threaded\|work_stealing` | 覆盖 `[runtime].async_scheduler`。 |
| `--gpu` / `--no-gpu`、`--gpu-backend metal\|cuda\|rocm\|vulkan\|auto` | 切换 GPU 代码生成开关与后端选择。 |
| `--no-refinement`、`--no-cubical`、`--no-dependent`、`--universe-poly` | 切换类型系统特性门控（`[types]`）。 |
| `--no-unsafe`、`--capabilities`、`--mls public\|secret\|top_secret` | 覆盖安全性约束（`[safety]`）。 |
| `--no-compile-time`、`--no-derive` | 禁用编译期求值或 `@derive(...)` 展开（`[meta]`）。 |
| `--dap` / `--no-dap`、`--dap-port PORT` | 配置 DAP 集成标志（`[debug]`）。 |
| `-Z KEY=VAL` / `--set KEY=VAL` | 可重复使用的清单风格覆盖项，在高层标志之上生效（例如 `-Z types.universe_polymorphism=true` 或 `-Z runtime.cbgr_mode=checked`）。 |

`verum repl` 会构造一套 Application 配置基线特性集，并依次应用高层标志与 `-Z` 覆盖项（发生冲突时以 `-Z` 为准）。

## 预加载文件 {#preloading-files}

在首次提示前通过 `--preload` 加载声明，或在会话中使用 `:load` 动态加载：

```bash
verum repl --preload helpers.vr --skip-verify
```

```text
verum[1]> :load helpers.vr
✓ Preloaded: helpers.vr
```

## 在 REPL 之外运行脚本 {#running-scripts-outside-the-repl}

对于单行命令、`stdin` 管道或独立脚本文件，请使用 `verum -e '<expr>'`、`verum -`、`verum script.vr` 或 `verum watch script.vr`。参见[脚本模式](../getting-started/script-mode.md)与[第一个小时](../getting-started/first-hour.md)。

## 另请参阅 {#see-also}

- [Studio](./studio.md)
- [CLI 参考](../reference/cli-commands.md)
- [脚本模式](../getting-started/script-mode.md)
