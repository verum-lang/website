---
sidebar_position: 6
title: REPL
description: 用于 Verum 声明与显式程序输出的终端会话。
locale: "zh"
canonicalId: "tooling/repl"
canonicalSha256: "4c70a1e390832041"
slug: "/zh/docs/tooling/repl"
---

# REPL {#repl}

`verum repl` 提供一个面向行的终端会话，底层由 VBC（Verum 字节码）编译器与解释器驱动。若需包含项目导航、编辑器诊断和结果记录的图形化工作区，请使用 [Verum Studio](/zh/docs/tooling/studio)。

## 启动 {#launching}

```bash
verum repl
```

输入一条声明，然后在后续提示符中使用它：

```text
verum[1]> fn twice(value: Int) -> Int { value * 2 }
✓ 1 item(s) defined
verum[2]> print(twice(21));
42
verum[3]> :quit
Goodbye!
```

请使用显式的 `print(...)` 语句检查结果。目前裸表达式在执行后不会自动显示其返回值。

## 表达式与定义 {#expressions-and-definitions}

声明会以源码形式累积，并在后续操作时重新编译。成功的声明会对后续提示符可见；失败的声明不会被加入会话。

提示符层级的 `let` 会被提升为会话声明：无类型标注的绑定会成为 `const`，而带显式类型的绑定会成为 `static`。这并不会提供一个跨越多个提示符的普通可变局部变量。当执行顺序与持久化运行时状态很重要时，请使用脚本或应用程序。

## 多行输入 {#multi-line-input}

当分隔符尚未闭合时，提示符会变为 `...`。补全输入即可提交，或使用 `:clear` 丢弃待处理缓冲区。这仅是基础的行输入功能，而非完整编辑器；图形化编辑工作流请使用 Verum Studio。

## 命令（`:`） {#commands}

| 命令 | 操作 |
| --- | --- |
| `:help`, `:h` | 显示命令帮助。 |
| `:quit`, `:q`, `:exit` | 结束会话。 |
| `:clear`, `:c` | 丢弃待处理的多行缓冲区。 |
| `:reset`, `:r` | 清空已累积的声明与待处理缓冲区。 |
| `:source` | 打印已累积的声明源码。 |
| `:status` | 显示管线与会话信息。 |

此终端 REPL 中没有 `:verify`、`:load`、`:save`、`:type` 或性能分析命令。如需验证函数契约，请保存完整程序并使用 [CLI 验证](../verification/gradual-verification.md)。一次成功的 REPL 求值只是执行证据，而非形式化证明。

## 会话回放 {#session-replay}

若要在首个提示符出现前加载声明，请将以下内容保存为 `helpers.vr`：

```verum
fn twice(value: Int) -> Int {
    value * 2
}
```

```bash
verum repl --preload helpers.vr
```

随后输入 `print(twice(21));` 即可打印 `42`。预加载会校验并添加该模块的声明；它并不是笔记本回放或历史运行记录。

## 运行脚本（无需 REPL） {#running-a-script-no-repl}

对于以脚本 shebang 开头的文件，请使用 `verum script.vr`；对于声明了 `fn main()` 的应用程序，请使用 `verum run --interp app.vr`。完整示例请参阅[脚本模式](../getting-started/script-mode.md)与[您的第一个小时](../getting-started/first-hour.md)。

## 以编程方式使用 REPL {#using-the-repl-programmatically}

终端 REPL 由 Rust 组件 `verum_compiler::Repl` 实现。不存在供 Verum 程序挂载的标准库 `core.eval.repl` 模块。

## 另请参阅 {#see-also}

- [Verum Studio](./studio.md)
- [CLI 参考](../reference/cli-commands.md)
- [脚本模式](../getting-started/script-mode.md)
