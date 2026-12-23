---
id: "page:/zh/blog/architecture-as-types"
slug: "/zh/blog/architecture-as-types"
title: "一次写入何时才算完成？"
description: "Verum 的架构类型可以发现意外引入的网络调用。要知道已确认保存的第 42 版能否经受断电，还得在提交前后分别模拟故障。"
publishedAt: "2026-04-25"
authors: ["Verum 团队"]
tags: ["architecture", "ats-v", "cve", "types", "llm", "verification"]
locale: "zh"
canonicalId: "page:/blog/architecture-as-types"
canonicalSha256: "81df8504bd808143"
---

# 一次写入何时才算完成？ {#architecture-as-types-contracts-that-survive-agent-written-changes}

[Verum 工程博客](/zh/blog) · 2 / 3 · *发布于 2026-04-25 · Verum 团队*

客户端显示“第 42 版已保存”。刷新页面，读到的仍是第 42 版。随后服务器断电。服务恢复后，同一个客户端读到的却是第 41 版。

为了缩短保存时的等待时间，AI 智能体让请求处理函数提前返回成功，省去了等待数据库确认事务已持久化的时间。处理函数和测试都从同一个缓存读取数据。连测试也跑得更快了。

## 服务向客户端承诺了什么？ {#start-with-questions-the-system-must-answer}

假设只有一个客户端能修改这份文档。磁盘上存着第 41 版。客户端发送新的内容，随请求带上键 `k`，之后再也没有人编辑文档。**一旦客户端收到第 42 版保存成功的回复，服务恢复后，新接入的读者就必须能以版本号 42 读到与原请求逐字节相同的内容。** 这里假定存储系统能兑现其持久性承诺，断电后仍会保留已提交的数据。

客户端也可能等到超时。仅凭超时无法判断事务是否已经提交。我们约定，如果事务已经提交，用同一个键 `k` 和相同的字节重试，服务必须返回原来的版本号。如果键相同而内容不同，服务必须拒绝请求。

## 编译器能看到什么？ {#what-the-compiler-actually-checks}

架构类型能帮我们区分执行写入所需的权限和写入方对外作出的承诺。发布模块需要向版本数据库写入数据。要先检查这项声明，`publisher.vr` 文件只需包含以下内容。

```verum
@arch_module(
    requires = [Capability.Write(ResourceTag.Database("versions"))],
    lifecycle = Lifecycle.Definition,
)
module example.publisher;
```

Verum 的架构类型系统（ATS-V）把这项要求记在模块的 `Shape` 中。[参考手册](/zh/docs/architecture-types/primitives)和[类型声明](https://github.com/verum-lang/verum/blob/main/core/architecture/types.vr)区分了模块自身需要的能力和它向外部提供的能力。省略 `requires` 表示没有指定这项约束。显式写成 `requires = []` 则禁止使用受这份清单约束的任何能力。

假设有人在辅助函数里加了一条 HTTP 通知。编译时，[架构分析器](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/ats_v_phase.rs)沿本地调用链追踪能识别的操作，也会利用已有的导入函数摘要。按照上面的清单，一旦检测到对外发送的 HTTP 请求，它就会给出 `CapabilityEscalation` 警告。外部库里的调用可能逃过分析。至于把成功回复提前，原来的权限就够了。

## 对发布模块做三项检查 {#three-axes-three-different-obligations}

分别尝试下面三项改动。每一项都对应[不同的检查](/zh/docs/architecture-types/orthogonality)。

| 改动 | 在哪里发现问题 |
|---|---|
| 让写数据库的模块向外发送 HTTP 请求 | ATS-V 把推断出的能力与显式声明的 `requires` 清单逐项核对。 |
| 在计算版本号的 `pure fn` 中读取存储设备 | 检查函数的计算属性时，会发现 `IO` 与纯函数的要求冲突。 |
| 调用声明了 `using [Database]` 的函数，却没有提供或传递该上下文 | 上下文检查器会在调用处查找提供者。 |

测试可以提供一个 `Database` 的替身，接受每次写入，在进程结束时丢弃全部数据。三项检查仍然可能全部通过。

## 证据究竟支持哪个结论？ {#lifecycle-labels-must-follow-evidence}

运行 `verum arch check publisher.vr --strict --format json`。在 `modules` 中找到 `example.publisher`，确认 `annotated` 为 `true`，并在 `shape.requires` 中核对数据库名称。这条命令检查的是声明。文件里连写入函数都没有，示例照样能通过。

只把 `Lifecycle.Definition` 换成 `Lifecycle.Theorem("1.0")`，再运行一次。命令会报错退出，诊断为 `CveIncomplete`。这份声明缺少构造性见证、验证策略和可执行产物。即使填全了这些字段，审查者仍需追问，证据证明的究竟是哪个命题？

假如契约只要求“返回成功时，写入任务已入队”，开头那个有缺陷的处理函数也可能满足它。[验证流程](/zh/docs/architecture/verification-pipeline)以给定的后置条件为准。这里需要在模型中把回复和键 `k` 对应的持久化记录联系起来，同时核对版本号和字节内容。

## 在提交前后分别模拟故障 {#architectural-analysis-has-a-model-boundary}

用一个事务保存字节、更新当前版本，并把 `k` 映射到 42。依次在以下时刻暂停写入，模拟易失性内存中的数据全部丢失，再清空缓存，通过新连接读取文档。

| 故障时刻 | 预期结果 |
|---|---|
| 提交前，第 42 版只在内存中 | 恢复后读到第 41 版。如果客户端已经收到第 42 版保存成功的回复，就发现了缺陷。 |
| 事务已提交并持久化，回复尚未送达 | 恢复后读到第 42 版。用 `k` 重试仍返回 42，不会创建第 43 版。 |
| 成功回复已送达 | 无须重试即可读到第 42 版和原始字节。 |

再做一次反向验证，故意在第一个时刻就发出成功回复。此时测试必须失败。仅仅重启进程，操作系统的页缓存可能仍然完好。要模拟断电，测试环境必须能丢弃尚未落盘的写入。

## 怎样看审计报告？ {#audit-reports-are-structured-evidence-not-a-blanket-verdict}

在项目目录下分别执行这两条[审计命令](/zh/docs/architecture-types/audit-protocol)。

```sh
verum audit --arch-corpus --format json
verum audit --bundle --format json
```

打开 `target/audit-reports/arch-corpus.json`，查看 `cogs` 以及各项中的 `annotated_mount_count` 和 `violations`。分析器会沿着带注解模块之间能解析出的依赖关系进行检查。解析失败的文件或注解可能被跳过。看到违规数为零，先确认报告确实涵盖了发布模块及其预期依赖。

带 `--bundle` 的命令即使报错退出，也可能写出 `target/audit-reports/bundle.json`。即使 `execution_status` 为 `completed`，也要检查 `checks_passed` 和 `gates` 中各项的错误信息。`proof_status` 的值是 `no_bound_proof_evidence`。这份报告无法证明生产环境中的存储驱动兑现了持久性承诺。

## 审查代码时找到这两处 {#the-direction-less-annotation-stronger-correspondence}

请智能体指出，执行哪一步之后第 42 版就能在故障后恢复，最早又能在哪一行发出成功回复。接着请它交换这两步的顺序，展示测试失败的过程。

[关于端口号的文章](/zh/blog/verum-examined)展示了如何把一个边界情况写成契约。[KT 预测器的例子](/zh/blog/ai-agents-tests-and-proofs#when-the-test-and-the-claim-agree-on-the-wrong-mathematics)则说明了为什么合并一对序列能带来收益，换一对序列却可能得不偿失。
