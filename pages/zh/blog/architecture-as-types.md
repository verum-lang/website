---
id: "page:/zh/blog/architecture-as-types"
slug: "/zh/blog/architecture-as-types"
title: "缓存里是第 42 版，重启后还剩什么？"
description: "在 Verum 测试中移动一行代码，让程序提前确认写入成功。再试着只丢掉请求键，看看为什么一次重试就会创建第 43 版。"
publishedAt: "2026-04-25"
authors: ["Verum 团队"]
tags: ["architecture", "ats-v", "testing", "recovery"]
locale: "zh"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "067be108e9dd1c08"
---

# 缓存里是第 42 版，重启后还剩什么？ {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum 工程博客](/zh/blog) · 2 / 3 · *发布于 2026-04-25 · Verum 团队*

```text
queued cache=42 recovered=41 ack=true
```

这行输出来自一次失败的 Verum 测试。客户端已经收到第 42 版保存成功的确认。通过缓存读取，拿到的也会是第 42 版。可如果只能读取已提交的那行数据，拿到的就是第 41 版。

只需移动一行代码，就能造成这样的差异。我们先把确认写入的时机从提交后移到提交前。再试另一处改动，让文档得以保留，却丢掉处理重试所需的信息。整个实验都在内存中运行，每次中断后保留哪些状态，由我们明确指定。

## 我们向客户端承诺了什么？ {#start-with-questions-the-system-must-answer}

设有一份文档，只有一个进程负责写入。第 41 版的正文是 `"red"`。一个键为 7 的请求要求将正文改为 `"blue"`。此后没有其他编辑操作。我们有三项要求。

- 客户端一旦收到成功响应，故障恢复后就必须能读到第 42 版，正文为 `"blue"`。
- 如果请求已经提交，但客户端没有收到响应，用相同的键和正文重试时，必须复用第 42 版。如果键相同而内容不同，就必须报告冲突。
- 如果处理过程没有中断，客户端就必须实际收到响应。否则，只要始终不回复，就能轻易满足第一项要求。

在模型中，版本号、请求键和正文通过一次原子操作一起提交。缓存保存准备写入的那行数据。模拟中断后，写入方只保留 `saved`。客户端用 `ack` 单独记录自己是否收到了成功响应。即使写入方发生故障，也无法抹去客户端已经收到的承诺。

## 在写入过程中的三个位置模拟中断 {#architectural-analysis-has-a-model-boundary}

在空目录下创建 `tests/recovery.vr`。每次调用 `probe`，都要看一下如果写入在此处中断，通过两种途径读取数据会分别得到什么。随后程序继续执行，这样一次运行就能检查下一个中断点。处理重试的函数只接收中断后保留下来的那行数据和本次请求，返回值说明下一步该怎么做。

```verum
type Row is { version: Int, key: Int, body: Text };
type Plan is Append(Int) | Reuse(Int) | Conflict;

fn retry(saved: Row, key: Int, body: Text) -> Plan {
    if saved.key != key {
        Plan.Append(saved.version + 1)
    } else if saved.body == body {
        Plan.Reuse(saved.version)
    } else {
        Plan.Conflict
    }
}

fn probe(point: Text, cache: Row, saved: Row, ack: Bool) {
    let warm = cache.version;
    let cold = saved.version;
    print(f"{point} cache={warm} recovered={cold} ack={ack}");
    assert(warm == 42);
    if ack {
        assert(cold == 42);
        assert(saved.body == "blue");
    }
}

fn main() {
    let mut saved = Row { version: 41, key: 6, body: "red" };
    let cache = Row { version: 42, key: 7, body: "blue" };
    let mut ack = false;

    probe("queued", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Append(42));

    saved = cache;
    probe("committed", cache, saved, ack);
    assert(retry(saved, 7, "blue") is Plan.Reuse(42));
    assert(retry(saved, 7, "red") is Plan.Conflict);

    ack = true;
    probe("delivered", cache, saved, ack);
    assert(ack);
}
```

```sh
verum check tests/recovery.vr
verum run --interp tests/recovery.vr
```

解释器输出三行后正常退出。

```text
queued cache=42 recovered=41 ack=false
committed cache=42 recovered=42 ack=false
delivered cache=42 recovered=42 ack=true
```

比较前两行。对正在等待响应的客户端来说，两种情况看起来一样。对从缓存读取数据的一方来说也是如此。但重试时要做的事不同。提交前需要新增第 42 版，提交后则要复用已有的第 42 版。测试如果只检查重试返回的版本号，就可能漏掉这个区别。所以断言既要检查变体，也要检查它携带的值，区分 `Append(42)` 和 `Reuse(42)`。

## 为什么读缓存会让人误以为写入成功 {#three-axes-three-different-obligations}

把 `ack = true;` 从 `main` 末尾移到 `probe("queued", cache, saved, ack);` 的正前方。保留后面的两次探测，重新运行刚才的命令。

代码依然能通过 `check`。解释器打印本文开头的那行输出，然后以退出码 1 结束。对 `warm` 的断言通过了。由于 `cold` 仍然是 41，`if ack` 中的第一条断言失败。恰好在这段时间内，一旦发生故障，客户端手里的成功响应就可能还在，而确认已保存的数据却丢了。

要把这个例子保留为[项目测试](/zh/docs/tooling/testing)，请在与 `tests` 目录同级的位置创建 `Verum.toml` 文件。

```toml
[cog]
name = "recovery"
version = "0.1.0"
```

```sh
verum test --interp --test-threads 1
```

测试运行器把整个文件识别为一项测试。提前回复时，它会报告 `probe` 中的失败。把那行代码移回原位，再跑一次测试，报告中应该有一项通过。如果缺少清单文件，测试运行器会在查找测试时停止，程序根本不会运行。

## 只丢掉请求键 {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

从能通过测试的版本开始，把 `saved = cache;` 换成 `saved = Row { version: 42, key: 6, body: "blue" };`。重新运行解释器。前两行输出与测试通过时完全相同，但这次期望得到 `Reuse(42)` 的断言失败了。

中断后保留下来的那行数据里存着上一次请求的键。键为 7 的请求再次到达时，`retry` 会进入第一个分支，给出 `Append(43)`。即使重新从存储中读取数据，只核对版本号和正文也察觉不到请求键已经丢失。这就是要把请求记录和处理结果一起提交的原因。

恢复原来的赋值语句，试着把 `ack = true;` 整行删掉。三次 `probe` 调用都能顺利结束，最后的 `assert(ack)` 却会失败。这条断言检查的是这段程序中正常完成写入的那条执行路径。要验证真实客户端的等待时间是否有上限，还需要单独测试。

## 架构声明能说明什么？ {#what-the-compiler-actually-checks}

前面两处改动分别涉及操作顺序和一行数据的内容。做这两处改动都无需改变写入权限。要了解[架构类型](/zh/docs/architecture-types/primitives)能检查到哪里，请把下面的声明单独保存为 `publisher.vr`。

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

```sh
verum arch check publisher.vr --strict --format json
```

在 `modules` 数组里找到 `example.publisher`。它的 `annotated` 标志为真，`shape.requires` 记录了对 `versions` 数据库的写入权限。即使文件中完全没有实现写入逻辑，也能通过检查。

把 `Lifecycle.Definition` 改成 `Lifecycle.Theorem("1.0")`，再次运行命令。检查器会报告 `CveIncomplete`。这个生命周期阶段要求提供构造性见证、验证策略和可执行产物。只改标签无法补齐这些材料。你还需要说明这些证据应当证明写入方的哪一项性质。

## 真实系统中应该在哪里中断写入？ {#the-direction-less-annotation-stronger-correspondence}

在模型里，执行一次赋值后，整行数据就都能恢复了。测试实际存储系统时，要先确定针对你关心的故障，哪项操作的契约提供了同样的保证。分两次运行，分别在这项操作的前一刻和后一刻暂停写入进程。在该进程之外记录收到的响应，再中断写入进程。随后用新的读取实例核对版本号和正文，并检查重试时做出的决定。还要覆盖提交后响应丢失的情况。

这个例子没有调用 `fsync`，也没有写文件。重启进程后，操作系统缓存的写入数据可能依然完好。要验证断电时的行为，测试环境必须能丢弃尚未刷入持久存储的数据。另外，一旦允许后续编辑，只保留最近一次请求的键就不足以识别更早请求的重试了。

[端口号的例子](/zh/blog/verum-examined)说明，看似合理的契约也可能让一个毫无用处的函数通过验证。[下一篇](/zh/blog/ai-agents-tests-and-proofs)将讨论审查代码时即使核对了每一个返回值，仍可能遗漏什么。
