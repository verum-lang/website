---
sidebar_position: 21
title: 标准库环架构
description: "Verum core/ 的九环无环依赖架构、内聚环、运行时配置文件以及预编译的 .vbca 归档。"
locale: "zh"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/zh/docs/architecture/stdlib-ring-architecture"
---

# 标准库环架构 {#standard-library-ring-architecture}

Verum 的标准库位于单一的分层目录树 `core/` 中，受 `core/rings.toml` 中经机器检查的依赖律约束，并提前烘焙为嵌入式字节码归档（`runtime.vbca`），附带按需加载的元数据边车文件（`runtime.core_metadata`）。

`core/` 中的每个模块都属于**九个有序环**之一，从 Ring `0` 中的语言基础词汇一直延伸到 Ring `5.5` 中的远程服务集成客户端。其支配法则非常简单：

> **位于环 `N` 中的模块只能依赖于 `< N` 的环，或在环 `N` 内部无环地依赖。绝不允许存在向上依赖边，且除非在显式声明的内聚环中，否则禁止环内循环依赖。**

```verum
// 显式选择性挂载使低环依赖保持诚实：
// 挂载定义子模块会精确指向 Ring 0，而不是 Ring 2 的总括模块。
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## 快速开始 {#quick-start}

在一个可运行的脚本中，结合使用来自预编译 `core/` 归档的 Ring 0 原语 `core.base`、`core.collections.list`、`core.text.text`（Ring 1 存放 `platform` 层——`sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、`simd`、`net.addr`、`base.env`——而 Ring 2 提供 `core.collections` 和 `core.text` 总括模块）：

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. 为何采用单层 `core/` 库 {#single-layered-core}

### 心智模型 {#mental-model}

Verum 没有像某些语言那样将标准库拆分为独立的 `core`、`alloc` 和 `std` crate（那样会导致相同的协议和适配器不得不在 crate 边界之间重复定义），而是将整个标准库组织为**一个统一的 `core/` cog**，编译为 `runtime.vbca`。针对特定目标的能力子集在编译期通过 `@cfg(runtime = ...)` 配置文件进行选择，而不是切换不同的标准库 crate。

### 运行时配置文件（`@cfg(runtime = ...)`） {#runtime-profiles-cfg-runtime}

| 配置文件 | `@cfg` 选择器 | 运行时配置（`core.runtime`） | 能力与目标应用场景 |
|---|---|---|---|
| 完整模式（Full） | `@cfg(runtime = "full")` | `FullRuntime` | 工作窃取异步执行器、CBGR（基于能力与代际的引用）堆分配器、操作系统线程、原生 I/O 驱动（`io_uring` / `kqueue` / `IOCP`） |
| 单线程（Single-thread） | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | 面向 WASM 与受限环境的单线程异步事件循环 |
| 无异步（No-async） | `@cfg(runtime = "no_async")` | `SyncRuntime` | 不含异步调度器的同步阻塞 I/O 与线程 |
| 无堆（No-heap） | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | 不含动态堆的栈、Arena 与固定池分配器（`core.runtime.stack_alloc`） |
| 嵌入式（Embedded） | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | 面向微控制器的极简核心内建函数、静态环形缓冲区与裸机 panic 处理程序 |
| 无运行时（No-runtime） | `@cfg(runtime = "none")`（也称 `no_runtime` 模式） | `core.sys.no_runtime` | 零运行时引导开销的同步桩实现（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |

在默认归档预编译期间，`crates/verum_compiler/src/module_utils.rs` 会排除被门控至精简运行时的文件子模块（`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]`——具体即 `core/sys/embedded.vr` 和 `core/sys/no_runtime.vr`），从而使精简运行时桩永远不会与 `runtime.vbca` 中的完整运行时类型发生冲突。目标操作系统与目标架构门控（`@cfg(target_os = ...)`、`@cfg(target_arch = ...)`）保留在模块图中，以便跨目标编译始终能看到所有平台声明。

### 精选 Prelude 规范 {#curated-prelude-discipline}

`core/mod.vr` 对 `core.prelude` 强制执行一条严格的包含律：**只有当语言语法、类型检查器或 `@derive` 要求某个名称在全局作用域中处处可用时，它才能进入 prelude**。

- prelude 显式重新导出精选的 `base` 子模块（`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、核心 `iterator` 协议与范围构造器、`panic`、`memory`、`cell`、`primitives`、`coercion`）、`Text`、编译器目标调试格式化器（`text.format.{format_debug, format_debug_text}`），以及直接从其 Ring `0` 定义子模块（`collections.{list,map,set}`）挂载的 `List`、`Map`、`Set`。
- 领域工具、同步原语、数学函数以及标准 `context` 服务（`Database`、`Logger`、`Clock`、`FileSystem`）绝不会被隐式环境导出——代码必须显式挂载它们，以遵循 Verum 的显式依赖原则。

---

## 2. 九环依赖律（`core/rings.toml`） {#nine-ring-dependency-law}

`core/` 的分层结构以数据形式声明在 `core/rings.toml` 中。环使用数字索引——包括小数索引（`0.5`、`1.5`、`5.5`）——因为依赖律仅比较数值顺序（`ring(src) < ring(dst)`）。插入一个中间语义边界只需新增一个 TOML 节，而无需重新编号现有各环。

```mermaid
flowchart BT
    R0["Ring 0 · primitive（内聚）<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["Ring 0.5 · contract<br/>context.random, base.serde"]
    R1["Ring 1 · platform（内聚）<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["Ring 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["Ring 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["Ring 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["Ring 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["Ring 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["Ring 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### 完整环清单 {#complete-ring-roster}

`core/rings.toml` 中声明的每一个标准库模块与子模块覆盖条目：

| 环 | 名称 | 内聚 | 声明的模块（`core/rings.toml`） | 架构职责 |
|---|---|---|---|---|
| `0` | `primitive` | 是（`inherited_budget = 40`） | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | 由语法、类型检查器、`@derive` 和 prelude 直接指名的语言基础词汇 |
| `0.5` | `contract` | 否 | `context.random`, `base.serde` | 仅依赖于 Ring `0` 的纯协议与 `context` 契约，不包含平台或 I/O 实现 |
| `1` | `platform` | 是 | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | 硬件、目标元数据、SIMD 原语、系统调用、CBGR 分配器、内存序、进程环境与地址值边界 |
| `1.5` | `byte-primitive` | 否 | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | 字节上的纯计算：摘要、带密钥 MAC、熵源、恒定时间操作、椭圆曲线、KDF、分组密码与 AEAD |
| `2` | `data` | 否 | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | 容器、格式化、序列化、代数数学、字节级 SIMD 辅助函数、URL 解析、中断辅助函数、同步 I/O、挂钟/单调时钟、锁以及值算法 |
| `3` | `runtime` | 否 | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | 执行服务：异步执行器、任务、通道、结构化监督、依赖注入上下文作用域、信号监听、可观测性以及运行时支撑数学 |
| `4` | `language-services` | 否 | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | 编译期元编程、包清单/签名、证明内核桥接、验证 API、嵌入式脚本与诊断 |
| `5` | `domain` | 否 | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | 完整应用子系统：SQLite/Postgres/MySQL 客户端、HTTP/TLS/QUIC 网络、X.509/策略安全、TUI、CLI/shell DSL、适配器 |
| `5.5` | `integration-client` | 否 | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | 严格位于 `net`（Ring `5`）之上、发起网络调用的集成客户端 |

:::tip{title="位置取决于保证，而非主题"}
目录名称反映面向用户的主题分类，而环位置反映的是**依赖保证**。例如，`security.cipher`、`security.aead`、`security.ecc` 和 `security.kdf.{hkdf,pbkdf2}` 因为属于密码学算法而存放在 `core/security/` 下，但它们位于 Ring `1.5`，从而使 `net`（Ring `5`）中的 TLS 和 QUIC 可以加密数据包而不产生 `net <-> security` 循环依赖。相反，`security.x509.crl_client` 和 `ocsp_client` 需要执行 HTTP 往返请求，因此位于 `net` 之上的 Ring `5.5`，而离线证书解析仍保留在 Ring `5`。
:::

---

## 3. 内聚环、`inherited_budget` 与声明的例外 {#cohesive-rings-and-enforcement}

### CI 中的机械强制执行 {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py`（通过 `make check-rings` 调用）解析 `core/**/*.vr` 中的每一条 `mount` 语句，并强制执行四条不变量：

```bash
# 强制执行环律（存在未放置模块、向上依赖边、循环或超出预算时以非零状态码退出）
python3 scripts/ci/check_core_rings.py

# 打印完整的模块间依赖普查结果
python3 scripts/ci/check_core_rings.py --census
```

1. **完备性**：`core/` 下的每一个 `.vr` 文件都必须通过 `core/rings.toml` 中的最长声明前缀解析到某个环。新增顶层模块却未分配其环会导致门控失败。
2. **禁止向上边**：任何从环 `rs` 指向环 `rd` 且满足 `rd > rs` 的 `mount` 都会失败，除非显式列在 `[exceptions]` 下。
3. **环内无环性**：位于*同一*环中两个不同模块之间的边（如 `text -> collections`、`io -> time`）属于合法的横向结构，但在非内聚环中，两个分别放置的单元之间若出现任何循环依赖，门控就会失败。
4. **完整挂载可见性**：
   - **根挂载（`mount core.*;` / `mount core.{...};`）**会被展开为 `core/mod.vr` 重新导出的确切定义子模块，防止根重导出将一条向上边偷渡到数百个文件中。
   - **相对 `super.` 挂载**会对照文件系统进行解析，使跨模块向上攀爬（例如 `mount super.super.mem.allocator.{...};`）与绝对挂载受到完全相同的检查。
   - **区分大小写的路径匹配**确保当符号名称与文件名仅在大小写上不同时（例如 `collections.List` 与 `collections/list.vr`），macOS 与 Linux 计算出完全一致的模块边。

### 为何 Ring `0` 和 Ring `1` 是内聚的 {#why-ring-0-and-ring-1-are-cohesive}

仅当某环的成员因数学或系统层面的必然性而相互依赖、以至于切断循环会迫使出现人为代码重复时，该环才设置 `cohesive = true`：

- **Ring `0`（`primitive`）**：`Maybe.ok_or` 转换为 `Result`，而 `Result.ok` 转换回 `Maybe`；`base` 与 `intrinsics` 彼此依赖；`base` 在核心签名中使用 `List`、`Map`、`Set` 和 `Text`，而 `collections.list` 依赖 `base.{coercion,memory,ordering}`。
- **Ring `1`（`platform`）**：`sync.atomic` 中的阻塞原子操作会调用 `sys.{linux,darwin,windows}.thread` 中的操作系统 futex 系统调用，而 `sys.windows.winsock2` 需要 `AtomicInt` 来保护 Winsock 初始化；`intrinsics.lowlevel` 读取 `sys.linux.auxv` 以探测 CPU 能力，而 `sys` 又构建在底层内建函数之上；`mem` 直接调用 `sys` 虚拟内存系统调用。

环检查**仅**跳过显式标记为 `cohesive = true` 的环。其余每一个环（`0.5`、`1.5`、`2`、`3`、`4`、`5`、`5.5`）都在其已放置单元之间强制执行严格的 DAG（有向无环图）序。

### 最长前缀解析与窄子模块覆盖 {#longest-prefix-resolution-narrow-submodule-overrides}

文件的环通过 `core/rings.toml` 中的**最长声明前缀**来解析。这使单个面向用户的目录能够清晰地跨越多个环：

- **降级覆盖**：`collections.{list,map,set,slice}` 和 `text.{text,char,binary64}` 降至 Ring `0`，而专用容器（`deque`、`btree`、`bloom`）以及正则表达式/格式化保留在 Ring `2`；`sync.atomic` 和 `net.addr` 降至 Ring `1`，而互斥锁保留在 Ring `2`，DNS 解析（`net.resolve`）保留在 Ring `5`；`net.url` 降至 Ring `2`。
- **升级覆盖**：`base.serde` 升至 Ring `0.5`（Ring `0` 不使用的序列化协议），`base.env` 升至 Ring `1`（操作系统环境查询），`simd.bytes`、`sys.interrupt` 以及值算法（`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）升至 Ring `2`，而 `sys.signal` 随 `signal` 一同升至 Ring `3`。

由于前缀解析会把总括模块看作处于其自身所在的环，Ring `0` 文件必须导入定义子模块（`mount core.collections.list.List;`），而不能导入 Ring `2` 总括模块（`mount core.collections.List;`），后者会引入一条向上依赖。

### Ring `0` 的 `inherited_budget` 棘轮机制 {#the-ring-0-inheritedbudget-ratchet}

最长前缀继承意味着在 `core/base/` 或 `core/intrinsics/` 内新建的文件若未显式覆盖，就会静默进入 Ring `0`。为了在不要求为每个基础文件编写样板条目的前提下防止底层膨胀，`[ring.0]` 声明了：

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` 会统计所有仅因继承父前缀而落入 Ring `0` 的模块数量（不包含显式列在 `ring.0.modules` 中的条目）。该计数可以自由下降（且检查器会提示降低预算以锁定缩减成果）；超出 `inherited_budget` 会导致 CI 失败，并要求要么将新文件放置到其真正的环中，要么在 `core/rings.toml` 中充分论证预算增加的理由。

### 声明的例外（`[exceptions]`） {#declared-exceptions-exceptions}

当向任一方向移动一条边都会劣化架构时，`core/rings.toml` 允许在 `[exceptions]` 下添加作用域严格受限的条目。每一条例外都会在**每次运行检查器时醒目打印**（绝不隐藏），并且必须记录为何替代方案更差以及最终将通过何种架构演进将其退役：

| 声明的例外 | 原因 | 退役路径 |
|---|---|---|
| `base.memory -> mem` | Ring `0` 中的 CBGR 引用检查需要 `AllocationHeader`、`HEADER_SIZE` 和 `cbgr_alloc`/`cbgr_dealloc`，而 `mem` 依赖 Ring `1` 中的操作系统 `mmap` 系统调用。 | 将无系统调用的 `mem/header.vr` 拆入 Ring `0`，并通过 CBGR 内建函数直接绑定分配（或将纯引用校验与分配辅助函数分离）。 |
| `random.deterministic -> math.constants` | Ring `1.5` 中的 Box-Muller 正态采样需要 `PI`；提高 `random.deterministic` 的环会破坏 Ring `2` 的 `math.{tensor,simple}`，而降低 `math.constants` 的环则会只为一个调用方而扩大 Ring `1`。 | 如果未来将 Ring `1.5` 收窄为仅含均匀 PRNG，则提取超越分布采样器或提供自包含常量。 |
| `random.deterministic -> math.elementary` | 超越分布（`normal_01`、`exponential`、`gamma`）需要标量 `sqrt`、`log`、`cos`、`sin`、`exp`、`abs` 和 `floor`。 | 与上述 `math.constants` 配套处理。 |

---

## 4. 预编译归档（`.vbca` v1.2）与元数据（`VRMETA2` v51） {#precompiled-archive-and-metadata}

如果在每次执行 `verum check` 或 `verum build` 时从源码编译 `core/` 的全部 53 个顶层模块，将会带来难以接受的冷启动延迟。相反，Verum 在构建工具链时通过独立的 `verum_stdlib_precompiler` 二进制文件（`crates/verum_stdlib_precompiler/src/main.rs`）一次性预编译 `core/`，并将经过验证的产物直接嵌入编译器二进制文件中。

### 构建流水线与严格发布策略 {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` 刻意不携带任何嵌入式归档（从而打破自举先有鸡还是先有蛋的循环）。在常规操作系统工作线程栈上于 `verum_common::memory_budget::BudgetedAllocator` 约束下运行时，`precompile_stdlib`（`crates/verum_compiler/src/precompile.rs`）执行五个原子阶段：

1. **源码快照与请求校验**：将 `core/` 快照到一个隔离的暂存目录中，使并发的工作区编辑不会破坏烘焙过程。
2. **自举 VBC（Verum 字节码）编译**：在全部 53 个顶层模块（以及内联 `prelude`）上运行 `CompilationPipeline::compile_core`，可选地使用按编译器摘要、目标平台、校验模式和模块 AST 键控的持久化 `.vbcm` 每模块缓存。任何编译错误都会中止发布（`!result.errors.is_empty()` 使烘焙失败）。
3. **归档回读与边车生成**：回读并验证暂存的 `runtime.vbca`，然后生成 `runtime.core_metadata`（`VRMETA2\0` v51）和 `runtime.symbol_graph`（用于快速惰性归档查找的预扫描函数/符号索引）。
4. **回执签名与原子发布**：在烘焙回执中记录 BLAKE3 内容摘要，将所有暂存产物原子重命名至目标位置，并对照回执校验已发布的归档。
5. **编译器嵌入**：`crates/verum_compiler/build.rs` 将 `runtime.vbca`、`runtime.core_metadata` 和 `runtime.symbol_graph` 嵌入 `verum` 可执行文件的只读数据段（`.rodata`）。

### 线缆布局：`runtime.vbca`（VBCA v1.2）与 `runtime.core_metadata`（`VRMETA2\0` v51） {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Archive v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): independent zstd-compressed base VbcModule          │
│   PAGE     (tag 1): anchor_id + row table + zstd patches + BLAKE3 (32B) │
│                     (VBCA 1.2 adds reversible 8-byte delta predictor)   │
│   FOLLOWER (tag 2): 4-byte owner page index (non-recursive)             │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (at index_offset)                                                 │
│   Per module: name, data_offset, data_size, content_hash, dep indices   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bytes, zero-copy in .rodata)                                 │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (O(1) readable without decoding)               │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd-compressed MetadataDirectory, decoded < 2 ms)   │
│   Shard TOC (offset, lengths, BLAKE3 digest) + type/protocol/fn indices │
│   + coercion markers + variant ctors + public consts + context decls    │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (contiguous zstd ModuleMetadataShard frames)          │
│   Verified by BLAKE3, bounded-decompressed, cached lock-free (OnceLock) │
└─────────────────────────────────────────────────────────────────────────┘
```

两种格式的关键效率特性：

- **VBCA v1.2 共享页（`crates/verum_vbc/src/archive/compact.rs`）**：多个序列化后的标准库模块共享大段常量池、类型描述符以及相关的 `(FunctionId, StringId)` 表。一个 `PAGE` 帧从单个普通 `FRAME` 锚点借用未改变的字节范围（引用绝不递归），通过尾部的 32 字节 BLAKE3 页指纹校验完整性，并在长相关字面量序列上应用可逆的 8 字节步长增量预测器，而无需解析 VBC 表。每个归档配备一个线程安全的 `PageCache`，缓存已解码的基础帧和页面，使得遍历归档时同一页面绝不会被重复解压。
- **按需加载的 `VRMETA2\0` 模式 v51（`crates/verum_types/src/core_metadata_index.rs`、`crates/verum_compiler/src/embedded_stdlib_metadata.rs`）**：启动时从 `.rodata` 以零拷贝方式打开嵌入式边车，在常数时间内读取 32 字节的 `content_hash`，并**仅**解码 `MetadataDirectory`（耗时预算低于 2 ms，不物化任何模块分片）。类型检查时按需解码单个 `ModuleMetadataShard` 帧——校验每个分片的 BLAKE3 摘要并限制 zstd 解压输出上限（分片上限 32 MiB，目录上限 16 MiB）——从而消除每次调用编译器时对 `core/` 的冗余解析。

---

## 5. 平台与运行时子树边界 {#platform-and-runtime-boundaries}

特定于平台的操作系统接口、特定于架构的 `@llvm_only` 内建函数以及精简运行时桩都隔离在显式的 `@cfg` 模块门控之后，因此可移植的上层环绝不会泄漏特定于操作系统的依赖：

| 子树 | `@cfg` 门控 | 边界职责 |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | 由 `core.sys.{linux,darwin}.signal_watch` 支撑的进程级异步信号监听 |
| `core.sys.linux` | `@cfg(target_os = "linux")` | 直接 `syscall` / `svc #0` 内核 ABI、`io_uring`、`epoll`、`inotify`、`auxv`、futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | 受支持的 `libSystem.B.dylib` ABI、`kqueue`、Darwin `errno`、Mach / `ulock` 线程机制 |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2、IOCP、Windows 同步原语 |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | 裸机栈分配器、静态环形缓冲区、abort/halt panic 处理程序 |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` 与 `@cfg(runtime = "embedded")` | 零运行时同步桩（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512、CPUID、MSR、端口 I/O、特权寄存器（`@llvm_only`） |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE、系统寄存器、内存屏障、缓存操作（`@llvm_only`） |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` 原始终端模式（Darwin LP64 `[Byte; 72]` / Linux `TCGETS` `[Byte; 36]`） |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows 控制台 API 输入/输出模式与句柄等待 |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | 面向异步执行器的共享工作窃取 / 本地任务队列 |

可移植外观直接位于这些受门控的子树之上，使调用方能够通过单一统一 API 选择硬件或操作系统能力：

```verum
// core/intrinsics/lowlevel/mod.vr 与 core/term/raw/mod.vr 中使用的模式：
// 平台子树受 @cfg 门控，而可移植入口点负责清晰分发。
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

请注意，`core.runtime.stack_alloc`（栈、Arena 和固定池分配器）刻意**不**受 `@cfg` 门控：其固定缓冲区分配器没有任何操作系统依赖，在 `full` 运行时配置文件下的确定性延迟作用域中与在 `no_heap` 和 `embedded` 目标上同样可用。

---

## 另请参阅 {#see-also}

- [标准库概览](/zh/docs/stdlib/overview) — 面向用户的模块目录、语义类型速查表和命名约定。
- [标准库模块状态约定](/zh/docs/stdlib/status-convention) — 一致性标签（`complete`、`stable`、`partial`、`regression-only`、`undocumented`、`unverified`）和审计证据规则。
- [内建函数、值拷贝与 ABI 契约](/zh/docs/architecture/intrinsic-and-abi-contracts) — VBC 内建函数分发、返回引用、值拷贝、FFI 字节缓冲区以及目标三元组降级。
- [无 libc 架构](/zh/docs/architecture/no-libc-architecture) — 严格的生成 AOT 平台边界与产物检查。
- [VBC 字节码](/zh/docs/architecture/vbc-bytecode) — VBC 操作码族与指令编码。
- [模块系统](/zh/docs/architecture/module-system) — `mount` 解析、可见性修饰符与 cog 结构。
