---
id: "page:/zh/blog/verum-examined"
slug: "/zh/blog/verum-examined"
title: "为什么 Verum 有时允许端口号为 0，有时却不允许？"
description: "对比标准库中的两个函数，找出端口号为 65535 时才会暴露的错误，再看看为什么一个拒绝所有端口的函数也能通过验证。"
publishedAt: "2026-04-17"
authors: ["Verum 团队"]
tags: ["scripting", "testing", "contracts", "verification"]
locale: "zh"
canonicalId: "page:/blog/verum-examined"
canonicalSha256: "d9c57ff91a5882ba"
---

# 为什么 Verum 有时允许端口号为 0，有时却不允许？ {#verum-examined-making-program-intent-checkable}

[Verum 工程博客](/zh/blog) · 1 / 3 · *发布于 2026-04-17 · Verum 团队*

在 Verum 标准库中，构造 IPv4 套接字地址时可以把端口号设为 0，读出来的值也是 0。把同一个整数传给 shell 配置解析器，却会得到一个错误。编写配置校验函数时，该以哪一个为准？

我们需要一个用来指定**固定端口**的配置项。这样一来，规则就明确了。接受 1 到 65535 之间的所有整数，包括两个端点，拒绝其他一切值。我们先写一个简短的函数，与标准库的实现做比较，再故意改错一位数字。最后，我们会给验证器一个错误更严重的实现，看看它为什么仍能证明这段代码符合契约。

## 哪个操作允许端口号为 0？ {#a-language-surface-that-exposes-intent}

[`SocketAddrV4.new`](https://github.com/verum-lang/verum/blob/main/core/net/addr.vr) 用来构造地址，允许的端口号范围包含 0。[`PortNumber.parse`](https://github.com/verum-lang/verum/blob/main/core/shell/verify.vr) 接收一个整数，返回一个 `Result`，允许的最小值是 1。调用这两个函数都不需要打开套接字。

将下面的代码保存为 `ports.vr`。第一行启用[脚本模式](/zh/docs/getting-started/script-mode)，因此可以把函数调用和函数声明写在同一层级。

```verum
#!/usr/bin/env verum
mount core.shell.verify.{PortNumber};
mount core.net.addr.{Ipv4Addr, SocketAddrV4};

fn valid_port(n: Int) -> Bool { n > 0 && n < 65536 }

fn sample(n: Int, expected: Bool) {
    let parsed = PortNumber.parse(n).is_ok();
    let ours = valid_port(n);
    print(f"{n} parser={parsed} policy={ours}");
    assert(parsed == expected);
    assert(ours == expected);
}

let addr = SocketAddrV4.new(Ipv4Addr.localhost(), 0);
assert(addr.port() == 0);
sample(443, true);
sample(-1, false);
sample(0, false);
sample(1, true);
sample(65534, true);
sample(65535, true);
sample(65536, false);
```

```sh
verum check ports.vr
verum run --interp ports.vr
```

检查地址中端口号的断言通过了。解释器打印以下几行后正常退出。

```text
443 parser=true policy=true
-1 parser=false policy=false
0 parser=false policy=false
1 parser=true policy=true
65534 parser=true policy=true
65535 parser=true policy=true
65536 parser=false policy=false
```

既然有两份实现可以相互对照，为什么还要传入 `expected`？假如两者都接受 0，结果就会完全一致，却都违反了配置规则。这里的两条断言分别把各自的结果与测试用例中写明的预期值进行比较。

## 断言失败前的最后一行输出 {#verification-results-have-different-meanings}

只在 `valid_port` 中把 `n < 65536` 改成 `n < 65535`，再执行同样的命令。改动前后表达式的类型都是 `Bool`，所以 `check` 依然通过。解释器输出的最后两行如下。

```text
65534 parser=true policy=true
65535 parser=true policy=false
```

`sample` 中的第二条断言失败，进程以退出码 1 结束。读测试报告时，要留意缺失的那一行。文件里虽然写了 65536 这个用例，这次运行却没能执行到它。现在把比较表达式改回原样。

## 让验证器找出违反规则的输入 {#types-and-contracts-make-requirements-inspectable}

把这个谓词单独放进 `policy.vr` 文件。在[后置条件](/zh/docs/verification/contracts)中按需求写出包含两端的范围，函数体中保留不含上界的写法。

```verum
fn valid_port(n: Int) -> Bool
    ensures result == (1 <= n && n <= 65535)
{
    n > 0 && n < 65536
}
```

```sh
verum check policy.vr
verum verify policy.vr
```

验证报告显示 `1 proved`。要证明存在违规情况，验证器需要找到一个整数，使函数体的返回值不满足后置条件。严格小于 65536 的最大整数是 65535，另一端严格大于 0 的最小整数是 1。无论在范围内还是范围外，两个表达式的值都一致。

在 `policy.vr` 的函数体中重做刚才的改动，保持 `ensures` 不变。这次 `verify` 以失败状态退出，并给出以下反例。

```text
n = 65535
result = false
```

我们交给验证器的是一个函数和一条关于返回值的断言，没有提供用作样本的端口号列表。如果验证超时，或报告中没有任何证明义务，就仍然无法判断这条断言是否成立。

## 拒绝所有端口的函数也能通过验证 {#packages-and-foundations-need-an-auditable-trust-boundary}

代码审查时，同事可能会提醒你，所有通过校验的端口号都必须在允许的范围内。我们把这条要求原样写进 `weak.vr`。

```verum
fn valid_port(n: Int) -> Bool
    ensures !result || (1 <= n && n <= 65535)
{
    false
}
```

```sh
verum verify weak.vr
```

报告再次显示 `1 proved`。从左往右读 `!result || …`。只要函数拒绝某个端口，左边就已经为真了。对这个实现来说，无论输入是什么，都用不着计算右边的表达式。

只把 `!result ||` 换成 `result ==`，重新验证文件。恢复原来的双向约束后，我们这次得到的反例是 `n = 1`、`result = false`。允许范围内的任何整数都能暴露同一个问题。

## 测试套件里应该保留什么？ {#dependencies-computation-and-architecture-answer-different-questions}

把端口号为 0 的用例和两次标准库调用放在一起，就能看出哪个 API 符合这个配置项的要求。保留 65535 这个用例，它能区分两种上界写法。审查新契约时，试着把函数体换成一个常量。如果证明仍然通过，就检查一下契约规定了哪个方向的蕴含关系。

`policy.vr` 中的证明涵盖了这个整数谓词。脚本用 7 个输入测试了解析器。这两项检查都没有解析配置字符串，也没有尝试把套接字绑定到地址。部署时仍需实际尝试绑定，并处理端口已被占用的情况。

[下一篇](/zh/blog/architecture-as-types)讨论写入方何时可以确认变更已完成。[第三篇](/zh/blog/ai-agents-tests-and-proofs)分析一次代码修改。修改后所有输出都保持不变，但有一次调用违反了前置条件。
