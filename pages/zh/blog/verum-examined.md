---
id: "page:/zh/blog/verum-examined"
slug: "/zh/blog/verum-examined"
title: "对于一个端口号，Verum 能证明什么？"
description: "用 Verum 写一段脚本，找出上限 65535 处一位数字之差造成的错误，看看测试、契约和证明重放各自能验证什么。"
publishedAt: "2026-04-17"
authors: ["Verum 团队"]
tags: ["design", "philosophy", "verification", "llm", "types", "memory"]
locale: "zh"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "64173d0d8e3501cc"
---

# 对于一个端口号，Verum 能证明什么？ {#verum-examined-making-program-intent-checkable}

[Verum 工程博客](/zh/blog) · 1 / 3 · *发布于 2026-04-17 · Verum 团队*

同事修改了配置校验逻辑。开发环境中的服务器依旧能在端口 443 上启动，使用端口 65535 的客户却再也部署不了同一个服务。两个团队都用自己平时的端口做了测试。怎样才能在发布前发现这个差异？

我们的服务需要监听一个**固定端口，端口号从 1 到 65535，包含两端**。在有些系统上，传入零可以让操作系统自动分配空闲端口。这里的客户端需要提前知道连接地址，所以我们明确排除这种用法。

## 从脚本开始 {#a-language-surface-that-exposes-intent}

Verum 也可以用作脚本语言。将下面的代码保存为 `port.vr`，把以 `#!` 开头的那一行放在文件最前面。

```verum
#!/usr/bin/env verum
fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }
assert(!valid_port(0));
assert(valid_port(1));
assert(valid_port(443));
assert(valid_port(65535));
assert(!valid_port(65536));
print("ports checked");
```

```bash
verum port.vr
```

运行成功时，脚本会输出 `ports checked`，退出码为 0。每条 `assert` 都会在条件为假时停止脚本。`!` 表示逻辑取反，所以第一条断言要求函数拒绝零。

Verum 根据第一行识别脚本，按顺序执行各条语句。你无须编写项目清单或 `main` 函数。[脚本指南](/zh/docs/getting-started/script-mode)还介绍了如何通过命令行和标准输入传入代码。

这五个例子各有用途。443 是常见端口。对于上下两端，我们都选了一个合法值和紧挨着它的非法值。试着把 `n < 65536` 改为 `n < 65535`。第四条断言恰好能发现客户遇到的问题。试完后把比较式改回去。

## 把需求写成契约 {#types-and-contracts-make-requirements-inspectable}

把下面的声明单独保存为 `policy.vr`。这个文件里只有一个函数，便于脱离脚本单独验证。

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

参数的类型是 `Int`，因此函数也能接收那些应当拒绝的数值。返回类型 `Bool` 告诉调用者，答案只有真和假两种。`ensures` 后面的[后置条件](/zh/docs/verification/contracts)准确规定了何时应当返回真。这里的等号很关键。如果只要求“所有被接受的端口都在范围内”，那么一个拒绝所有端口的函数也能满足要求。

函数体用小于号表示上限。契约照着需求写，明确包含上限值。审查代码时，可以直接把契约与需求对照，再让验证器判断两个表达式是否等价。

## 确认检查真的能发现错误 {#verification-results-have-different-meanings}

```bash
verum check policy.vr
verum verify policy.vr
```

`check` 检查语法和类型错误。`verify` 尝试证明，对于模型涵盖的所有输入，后置条件都成立。对原版 `valid_port` 运行验证后，报告应显示一项证明义务已完成。如果求解器不可用、验证超时，或者根本没有检查任何证明义务，就还不能下结论。

再次改动最后一位数字，这次**只改 `policy.vr` 的函数体**，保持 `ensures` 不变。表达式的类型仍是 `Bool`。这时 `verify` 会给出反例，`n = 65535`，`result = false`。你可以手算核对。函数体判断 65535 是否小于它自己，契约却允许相等。如果验证器接受了这两个版本，就需要查明原因。继续之前，请恢复原来的函数体。

## 重新加载配置会怎样？ {#memory-safety-has-an-explicit-cost-model}

函数按值接收一个整数。即使服务在调用后立刻替换了配置，函数也能完成自己的工作。假如我们保留的是指向旧配置的引用，重新加载后还要使用它，又会怎样？

Verum 的 [CBGR 机制](/zh/docs/language/cbgr)将引用与内存分配的代次和访问权限关联起来。即便新对象复用了同一个地址，旧引用也不会因此重新生效。普通引用 `&T` 可能需要运行时检查。对于 `&checked T`，编译器必须通过静态分析确定其安全性。使用 `&unsafe T` 时，程序员要自己承担相应的安全责任。只传端口号，就能让校验函数独立于配置对象的生命周期。

## 把判定和实际操作分开 {#dependencies-computation-and-architecture-answer-different-questions}

端口号在允许的范围内，端口也可能已经被占用。请把检查范围的逻辑与打开套接字的代码分开。后者需要访问操作系统，还要能报告端口绑定失败。Verum 的 `using [...]` 子句可以声明这段代码需要哪些上下文提供者。

分开之后，复现问题更容易。检查 65535 这个数字时，完全可以不打开套接字。要了解另一个进程占用端口时服务如何响应，可以在目标系统上运行集成测试。

## 用两种方式运行同一个脚本 {#one-compilation-architecture-separately-validated-executions}

```bash
verum run --interp port.vr
verum run --aot port.vr
```

[编译器](/zh/docs/architecture/compilation-pipeline)生成 Verum 字节码（VBC）。解释器执行这些指令。采用提前编译（AOT）时，编译器通过 LLVM 将指令转换为原生代码。比较两次运行的输出和退出码。再次引入刚才的错误，两次运行都应停在同一条 `assert` 上。这样可以比较两种执行方式在你的机器上如何处理这段脚本用到的操作。

## 缩小问题，再重放证明 {#packages-and-foundations-need-an-auditable-trust-boundary}

假设已经分别做完了下限和上限的比较。两个布尔值只有四种组合。把下面的模型单独保存为 `decision.vr`。

```verum
fn accept(lower: Bool, upper: Bool) -> Bool
    ensures result == (lower && upper)
{
    if lower { upper } else { false }
}
```

在已配置源码证明工作进程的 [Verum Studio](/zh/docs/tooling/studio) 中打开 **Execution options**。在 **Proof scope** 下选择 **Finite function contract**，在 **Proof declaration** 中输入 `accept`，然后点击 **Check a declaration**。[重放证明](/zh/docs/tooling/native-proof-replay)时，内核会针对声明转换得到的形式化表示检查证明。把 `else { false }` 改成 `else { true }` 后，只要 `lower` 为假，契约就会被违反。

模型连两个比较结果都为假的组合也涵盖了，尽管这里没有任何整数能产生这种组合。另一方面，模型中没有 1 和 65535 这两个边界值。因此，即使 `accept` 的证明通过了检查，调用前的数值比较仍可能有误。

## 与智能体一起审查改动 {#the-platform-we-are-building}

请先在 Studio 中创建检查点，再让 AI 智能体修改端口校验逻辑。把边界用例交给它，请它先提供一个能复现错误的例子。对照检查点审查改动。如果智能体把比较式和预期答案一起改了，就要确认需求本身是否也发生了变化。

假设服务确认已保存第 42 版配置。此时突然断电，重启后会加载哪个版本？[第二篇文章](/zh/blog/architecture-as-types)会沿着数据库的写入流程，探讨何时可以确认保存成功。[第三篇文章](/zh/blog/ai-agents-tests-and-proofs)则讨论一个容易忽略的问题。所有测试都返回了预期值，这时该如何独立审查智能体的改动？
