---
sidebar_position: 1
title: 实用指南
description: 面向任务的实用配方——常见 Verum 任务的真实代码。
slug: "/zh/docs/cookbook"
locale: "zh"
canonicalId: "cookbook/overview"
canonicalSha256: "35790df41e9c447a"
---

# 实用指南 {#cookbook}

简短而聚焦的配方，解决你在实际开发中真正会遇到的需求。每个配方都是自包含的——你可以直接将其复制到项目中作为起点。

想要更完整的引导式构建项目？请参阅 **[教程](/zh/docs/tutorials)**。

## 快速开始 {#quick-start}

实用指南中的每一个配方都是自包含的，可以直接通过 `verum run` 运行：

```verum
/// Quick taste of the Verum Cookbook style: complete, self-contained, runnable `fn main()`.
fn filter_above(values: &List<Int>, cutoff: Int) -> List<Int> {
    let mut kept: List<Int> = List.new();
    for v in values {
        if *v > cutoff {
            kept.push(*v);
        }
    }
    kept
}

fn main() {
    let readings = [12, 45, 8, 63, 29];
    let high = filter_above(&readings, 25);
    assert_eq(high.len(), 3);
    print(f"cookbook-overview kept {high.len()} readings above 25");
}
```

## 数据输入 {#getting-data-in}

- **[逐行读取文件](/zh/docs/cookbook/file-io)** —— `BufReader`、异步变体以及安全写入。
- **[解析与验证 JSON](/zh/docs/cookbook/json)** —— 严格运行期解析为 `JsonValue`、显式类型化记录解码、错误处理与 JSON Lines。
- **[在边界处进行校验](/zh/docs/cookbook/validation)** —— 系统边界处的精化类型；带类型的错误响应。
- **[正则表达式](/zh/docs/cookbook/regex)** —— 使用 `Regex.new` 编译模式、匹配与捕获提取、替换以及分割。

## 与外部世界通信 {#talking-to-the-world}

- **[HTTP 客户端](/zh/docs/cookbook/http-client)** —— 强类型响应、重试与 TLS 配置。
- **[HTTP 服务器](/zh/docs/cookbook/http-server)** —— 带路由、基于上下文的依赖注入（DI）以及测试 Mock 的最小化强类型服务器。
- **[TCP 套接字](/zh/docs/cookbook/tcp)** —— 回显服务器、帧定界与半关闭处理。
- **[DNS 查询](/zh/docs/cookbook/dns)** —— A/AAAA 记录、SRV、MX 与超时设置。
- **[QUIC 客户端](/zh/docs/cookbook/quic-client)** —— QUIC 客户端通告与传输参数编码。
- **[QUIC 服务器](/zh/docs/cookbook/quic-server)** —— QUIC 服务器传输参数与监听器 API。
- **[HTTP/3 客户端](/zh/docs/cookbook/h3-client)** —— 基于 QUIC 的 `H3Client` 配置、请求与响应。
- **[HTTP/3 服务器](/zh/docs/cookbook/h3-server)** —— 使用回调或异步 HTTP/3 处理程序的 UDP 端点。

## 运行代码 {#running-code}

- **[异步基础](/zh/docs/cookbook/async-basics)** —— `spawn`、`.await`、`select` 与取消。
- **[通道](/zh/docs/cookbook/channels)** —— MPSC、广播以及带背压的一次性通道。
- **[生成器](/zh/docs/cookbook/generators)** —— 同步 `fn*` 与异步 `async fn*` 迭代器。
- **[使用 `nursery` 的结构化并发](/zh/docs/cookbook/nursery)** ——
  并行抓取、有界并行与取消语义。
- **[弹性容错](/zh/docs/cookbook/resilience)** —— 重试、熔断器与监督策略。
- **[调度器](/zh/docs/cookbook/scheduler)** —— `TimerInterval` 与 `Interval` 循环、带抖动定时器、`CronExpr` 调度以及截止时间堆。

## 集合与状态 {#collections-state}

- **[集合习惯用法](/zh/docs/cookbook/collections)** —— 分组、计数、排序与 `Map.entry` 模式。
- **[内部可变性](/zh/docs/cookbook/interior-mutability)** ——
  `Cell` / `RefCell` / `OnceCell` / `LazyCell` 决策树。
- **[跨任务共享状态](/zh/docs/cookbook/shared-state)** ——
  `Shared<T>`、原子类型、`Mutex<T>`、`RwLock<T>` 与基于通道的 Actor。
- **[共享所有权](/zh/docs/cookbook/shared-ownership)** —— `Shared<T>` 语义与使用 `Weak<T>` 打破循环引用。

## 能够证明性质的类型 {#types-that-prove-things}

- **[精化模式](/zh/docs/cookbook/refinements)** —— 正数 / 非零 / 范围约束、长度索引集合、模式校验文本与跨参数精化。
- **[形状安全的数组](/zh/docs/cookbook/shape-safe)** ——
  带编译期维度检查的 `StaticVector` / `StaticMatrix` 以及运行时确定形状的 `DynTensor<T>`。
- **[`calc` 证明](/zh/docs/cookbook/calc-proofs)** —— 函数体内的等式推理。
- **[添加 `@verify(formal)`](/zh/docs/cookbook/adding-verification)** ——
  将运行时检查提升为 SMT 证明的不变量。
- **[反射友好的谓词](/zh/docs/cookbook/logic-functions)** —— 编写验证器可自动展开的纯函数。
- **[调试 SMT 失败](/zh/docs/cookbook/smt-debug)** —— 反例诊断、超时与策略升级。
- **[OWL 2 推理](/zh/docs/cookbook/owl2-reasoning)** —— 本体分类、一致性检查、`count_o` 与函数式语法（Functional-Style Syntax）往返转换。

## 内存 {#memory}

- **[引用实践](/zh/docs/cookbook/references)** —— 何时使用 `&T`、`&checked T` 与 `&unsafe T`。
- **[内存池（Arena）](/zh/docs/cookbook/arenas)** —— `GenerationalArena`、快照与批量重置、`MemStackAllocator` 以及作用域分配上下文。

## 元编程 {#metaprogramming}

- **[编写 `@derive(...)`](/zh/docs/cookbook/write-a-derive)** ——
  `@derive(DisplayAll)` 与 `@derive(Getters)` 的完整演练。

## 系统编程 {#systems}

- **[CLI 工具](/zh/docs/cookbook/cli-tool)** —— `core.cli` 应用与子命令、TOML 配置文件、错误链、退出码与旋转指示器（spinner）。
- **[使用 Elm 循环构建 TUI](/zh/docs/cookbook/tui)** —— 7 层终端框架、场景与事件处理。
- **[FFI](/zh/docs/cookbook/ffi)** —— 调用 C 语言库、边界契约与所有权转移。
- **[Shell 脚本编程](/zh/docs/cookbook/shell-scripting)** —— 类型安全转义、结构化并发与强类型命令 DSL。

## 测试与静态检查 {#testing-linting}

- **[测试配方](/zh/docs/cookbook/testing-recipes)** —— `@property` 测试、`@test_case`、模拟上下文、`catch_unwind` 与基准基线对比。
- **[Linter 使用指南](/zh/docs/cookbook/linter-recipes)** —— 基线、pre-commit 钩子、仅 PR 门禁与自定义 AST 规则。

## 另请参阅 {#see-also}

- **[教程](/zh/docs/tutorials)** —— 更长篇的端到端实战项目，涵盖短链接服务、解析器组合子、经验证的数据结构、ETL 流水线与 MNIST 分类器。
- **[指南](/zh/docs/guides/best-practices)** —— 常见问题、性能、安全性与故障排查。
