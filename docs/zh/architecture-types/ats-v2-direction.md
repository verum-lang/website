---
sidebar_position: 90
title: "ATS-V-2 — 推论优先架构"
description: "推论优先的架构类型化：计算得到的能力行、固定意图、双向判定、有界协议接缝以及 verum arch query 契约。"
locale: "zh"
canonicalId: "architecture-types/ats-v2-direction"
canonicalSha256: "5949aad80f6b36bd"
slug: "/zh/docs/architecture-types/ats-v2-direction"
---

# ATS-V-2 — 推论优先 {#ats-v-2-inference-first}

本节通篇介绍的 ATS-V-1 是一个*声明式*系统：作者编写 `@arch_module(...)`，编译器审计该声明。声明式注解的实践暴露出这种方向容易诱发的失效模式——未被持续与真实代码比对的注解层会不断积累“言之凿凿的谬误”（参见[架构即类型博客文章](/zh/blog/architecture-as-types)中的更新说明）。

ATS-V-2 将真相的方向倒转过来：编译器先直接从代码推导出能力事实，再把推导结果与作者撰写的任意 `@arch_module(...)` 固定声明进行比对。

## 两层法则 {#the-two-layer-law}

1. **推导形状（Inferred Shape）。** 编译器为已识别的操作收集能力事实，并沿已解析的调用链（包括互递归辅助函数）进行传播。编译会话可提供已编译模块的摘要；单文件查询则会列出未能解析的挂载被调方；高阶函数摘要可为回调保留开放行，直到调用方传入实际参数。
2. **固定形状（Pinned Shape）。** 模块可通过 `requires` 约束所需能力。比对过程会识别超出该约束的推导能力（`escalations`）；当所有被追踪调用边与行变量均已解析时，还会识别未出现在提取事实中的已声明权限（`dead_rights`）。省略 `requires` 不对该表面施加约束；`requires: []` 则显式允许零所需能力。`exposes` 独立声明对外提供的表面，并不授予模块体内部行使这些能力的权限。

每条事实都携带来源标记。`computed` 事实直接来自函数体分析；`cited` 事实依托于已声明上界（例如协议的 `@max_shape` 或 FFI 注解）。递归调用链中任意位置出现的引用都会传播给依赖它的所有调用方。缺失回调实参会让其行保持开放；要将回调闭合为纯函数，实际参数必须提供空行。

## 有界接缝 {#bounded-seams}

- **协议声明 `@max_shape(...)`**——用于标明所有实现的能力上界（例如 `@max_shape(requires: [Capability.Network(NetProtocol.Tcp, NetDirection.Outbound)])`）。经由协议类型参数发起的调用将该上界作为引用事实贡献进来，并使调用方摘要保持闭合。类型擦除不能洗白权限：向协议类型槽位写入同样受该上界裁决。
- **Extern / FFI** 绝不跨外部边界推导，必须携带强制固定声明，并在作者背书下记录为 `cited`。

## 进程级强制边界 {#process-level-enforcement-boundary}

ATS-V-2 的进一步设计目标是将声明的能力形状编译为操作系统级强制执行——由 Shape 派生出进程级系统调用过滤器，并结合静态跨域值流检查，在编译期拒绝携带目标域所禁止权限的数据载荷。由于操作系统系统调用过滤器只能收窄权限，放宽权限必须通过新的进程边界实现，而非修改现有过滤器。

**当前限制：** 进程级系统调用过滤器生成与跨域能力流强制执行仍处于设计规范阶段，尚未由编译器生成。静态推导、协议 `@max_shape` 接缝以及 `verum arch query` 比对构成了当前已实现的表面。

## 当前查询与推导表面 {#what-ships-today}

- **`verum arch query --at FILE [--json]`**——报告推导出的能力表面、作者固定声明、逐原子来源（`computed` 或 `cited: <source>`）、逐函数摘要（`function`、`atoms`、`open_over`）以及 `unresolved_calls`。在 JSON 输出中：
  - `comparison` 区分 `unpinned`、`partial`、`ground_match` 与 `ground_difference`。
  - `partial` 结果保留已知的 `escalations`，并将 `dead_rights` 置为 `null`（存在开放行或未解析调用时无法断言某权限未被使用）。
  - `pinned` 报告作者撰写的 `requires` 约束，`pinned_exposes` 单独报告 `exposes`。两个字段中 `null` 表示省略，`[]` 表示显式为空；仅填写非能力元数据不会制造空约束。
  - 无效的 `@arch_module(...)` 声明会使查询失败。
  - `ground_match` 表示提取出的能力事实与 `requires` 约束匹配，并不证明行为等价，也不校验 `exposes` 表面。
- **编译器 ATS-V 阶段的传递性跨模块推导**（`crates/verum_compiler/src/pipeline/ats_v_phase.rs`），驱动本节所述的 `ATS-V-AP-001`（`CapabilityEscalation`）诊断。
- **协议 `@max_shape` 声明**，按模块收集进编译会话并在协议类型调用接缝处强制生效。
