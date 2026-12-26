---
sidebar_position: 2
title: 上手第一小时
description: "打开 Studio 工作区，运行程序与脚本，并验证一个有界函数契约。"
locale: "zh"
canonicalId: "getting-started/first-hour"
canonicalSha256: "9c039ec0d42d5b4d"
slug: "/zh/docs/getting-started/first-hour"
---

# Verum 上手第一小时 {#your-first-hour-with-verum}

使用 Studio 编辑并检查源码，然后通过同一套 Verum 工具链运行它并验证函数契约。下面的每个示例都是一个完整的文件。

## 打开工作区 {#open-a-workspace}

[安装 Verum](/zh/docs/getting-started/installation)，创建一个空目录，并打开它：

```bash
mkdir verum-experiments
cd verum-experiments
verum studio .
```

打开命令输出的 URL。请妥善保管其会话凭据，勿向他人泄露。如果你的安装版本不包含 Studio 命令，请按照[独立构建 Studio 的说明](/zh/docs/tooling/studio#start-a-workspace)操作。

Studio 提供文件浏览器、编辑器和结果面板。将鼠标悬停在操作图标上可查看其标签与快捷键。打开设置（Settings）可更改界面语言或键盘绑定。Studio 在本地运行，并以你当前账户的权限执行程序；请仅在受信任代码的工作区中使用。

## 运行完整程序 {#run-a-complete-program}

将以下代码保存为工作区中的 `main.vr`，刷新文件浏览器并打开它：

```verum
fn square(value: Int) -> Int {
    value * value
}

fn main() {
    print(square(7));
}
```

先选择 **Check source**（**Check** 按钮），再选择 **Run source**（**Run**）。程序将输出 `49`。当编辑器处于聚焦状态时，Command/Ctrl + Shift + Enter 会运行 **Check source**，Command/Ctrl + Enter 会运行 **Run source**。这两个操作都会使用当前提交的编辑器缓冲区内容，因此未保存的编辑也会产生对应的结果。使用 Command/Ctrl + S 可将源码保存到磁盘。

对应的终端命令则使用已保存的文件：

```bash
verum check main.vr
verum run --interp main.vr
```

将参数改为 `8` 后再次运行，输出将变为 `64`。在基于先前的结果评估当前代码之前，请先在结果（Results）面板中核对所选运行的源码标识和状态。单次成功运行只能说明在该输入下发生了什么，而不能证明该函数对所有整数都成立。

## 使用脚本进行实验 {#experiment-with-a-script}

将以下内容保存为 `experiment.vr` 并在 Studio 中打开：

```verum
#!/usr/bin/env verum
let answer = 6 * 7;
print(answer);
```

选择 **Run source**（**Run**）后将输出 `42`。shebang 行会触发脚本解析模式，从而允许在没有 `fn main()` 的情况下编写顶层语句。也可以直接运行这个已保存的脚本：

```bash
verum experiment.vr
```

脚本与应用程序共用同一套 Verum 语言特性和标准库。关于参数、权限和执行后端的详情，请参阅[脚本模式](/zh/docs/getting-started/script-mode)。

## 验证有界契约 {#verify-a-bounded-contract}

将下面这个完整程序保存为 `increment.vr`：

```verum
@verify(formal)
fn increment(value: Int) -> Int
    requires value >= 0 && value <= 99
    ensures result > value
{
    value + 1
}

fn main() {
    print(increment(41));
}
```

前置条件将可接受的输入限制在 `0` 到 `99` 之间，在该范围内加一不会导致 `Int` 溢出。后置条件要求返回值大于输入值。在终端中请求验证该函数：

```bash
verum verify increment.vr --function increment --timeout 15
```

摘要行会分别报告各个结果类别——对于该文件，输出为：
`Summary: 1 proved, 0 tactic-checked, 0 assumed, 0 admitted, 0 failed, 0 timeout, 0 skipped, 1 without obligations`
（其中 `1 without obligations` 即 `main`）。请确认 `proved` 为 `1`，且 `failed`、`timeout` 与 `skipped` 均为 `0`。这是在验证器模型下，针对所选函数及其声明契约的形式化验证引擎结果。它并不构成对整个应用程序、编译器或所有运行时行为的证明。超时或被跳过的验证义务不视为证明成功。

将 `value + 1` 替换为 `value - 1`，然后再次运行同一验证命令。此时后置条件会失败，报告将给出反例，且命令以失败状态退出。在继续之前，请恢复原来的实现。

Studio 中的 **Check a declaration** 操作（Alt + Shift + Enter）用于检查**逻辑定理（Logical theorem）**声明和**有限函数契约（Finite function contract）**声明（布尔函数及无字段变体函数）。对于诸如 `increment` 这样的整数算术函数契约，请使用上面的 CLI 命令 `verum verify`；模块检查和程序运行成功都不能替代形式化验证。

## 继续学习 {#continue-learning}

- [语言概览](/zh/docs/getting-started/tour) — 类型、函数与控制流。
- [Studio](/zh/docs/tooling/studio) — 项目导航、诊断信息、受审阅的代理编辑以及绑定源码的执行结果。
- [REPL](/zh/docs/tooling/repl) — 用于简短实验的终端交互会话。
- [渐进式验证](/zh/docs/verification/gradual-verification) — 契约与验证级别。
