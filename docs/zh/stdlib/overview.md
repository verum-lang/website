---
sidebar_position: 1
title: 标准库概览
description: "统一连贯的 Verum 标准库——按 9 环依赖层次组织的 53 个核心模块、快速任务索引、语义类型与运行时可用性。"
locale: "zh"
canonicalId: "stdlib/overview"
canonicalSha256: "314c0b33537e9c15"
slug: "/zh/docs/stdlib/overview"
---

# 标准库概览 {#standard-library-overview}

Verum 仅提供一个标准库——**`core`**——采用 Verum 编写，并编译为嵌入式预编译 VBC（Verum 字节码）归档（`runtime.vbca`）。**不存在 `core` 与 `std` 的割裂**：基础词汇（`Maybe`、`Result`、`List`、`Text`）、直接操作系统接口、结构化并发、网络、数据库、密码学、纯 Verum 数学库（替代 libc 的 `libm`）以及验证原语全部位于 `core/` 之下。

Verum 没有沿分配器边界拆分库，而是按 `@cfg(runtime = "...")` 运行时配置文件（`full`、`single_thread`、`no_async`、`no_heap`、`embedded` 与 `no_runtime`（`"none"`））组织能力，并从 `runtime.vbca` 中依据 `mount` 依赖图的可达性按需延迟加载模块。

## 快速开始 {#quick-start}

```verum
mount core.time.Duration;

fn main() {
    // 语言基础词汇（Maybe、Result、List、Map、Set、Text、Heap、assert）
    // 会通过 core.prelude 自动引入；`print` 是编译器内置函数。
    let mut tags: List<Text> = List.new();
    tags.push("systems".clone());
    tags.push("verified".clone());

    let budget = Duration.from_millis(25);
    print(f"Loaded {tags.len()} tags (budget: {budget.as_millis()} ms)");
}
```

## 我想要…… — 快速任务索引 {#i-want-to-quick-task-index}

| 任务 | 从这里开始 |
| --- | --- |
| 使用 `Maybe`、`Result`、`Iterator`、`Heap`、`Shared`、`Cow`、`Cell`、重试、semver 或通配符 glob | [`core.base`](/zh/docs/stdlib/base) |
| 使用 `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BinaryHeap`、LRU 缓存或图结构 | [`core.collections`](/zh/docs/stdlib/collections) |
| 处理 UTF-8 `Text`、格式化、正则表达式，或精确 `Decimal` / `BigInt` 数值 | [`core.text`](/zh/docs/stdlib/text), [`core.text.numeric.decimal`](/zh/docs/stdlib/decimal) |
| 读写文件、操作路径、使用标准输入输出，或派生子进程 | [`core.io`](/zh/docs/stdlib/io) |
| 度量 `Duration`、单调时钟 `Instant` 或挂钟时间 `SystemTime` | [`core.time`](/zh/docs/stdlib/time) |
| 编写结构化并发（`Future`、任务、nursery、通道、`select`、定时器、生成器） | [`core.async`](/zh/docs/stdlib/async) |
| 线程同步（`Atomic*`、`Mutex`、`RwLock`、`Once`、`Barrier`、`WaitGroup`） | [`core.sync`](/zh/docs/stdlib/sync) |
| 配置执行器、线程池、栈/区域（arena）分配器或 OTP 监督树 | [`core.runtime`](/zh/docs/stdlib/runtime) |
| 注入运行时服务（`context`、`provide`、`using [...]`、作用域、提供者） | [`core.context`](/zh/docs/stdlib/context) |
| 构建 HTTP/1.1、HTTP/2、HTTP/3、TLS、WebSocket 或 REST 服务器（Weft） | [`core.net`](/zh/docs/stdlib/net), [`core.net.weft`](/zh/docs/stdlib/net/weft/overview), [`core.net.http2`](/zh/docs/stdlib/http2), [`QUIC 与 HTTP/3`](/zh/docs/stdlib/quic-http3) |
| 解析 JSON、CBOR、MessagePack、Base64、Hex、DER、PEM、Protobuf 或 TOML/YAML/INI 配置 | [`core.encoding`](/zh/docs/stdlib/encoding), [`core.configuration`](/zh/docs/stdlib/configuration), [`core.protobuf`](/zh/docs/stdlib/protobuf) |
| 通过仿射事务查询 SQLite（纯 Verum 引擎）、PostgreSQL 或 MySQL | [`core.database`](/zh/docs/stdlib/database), [`postgres`](/zh/docs/stdlib/database-postgres), [`mysql`](/zh/docs/stdlib/database-mysql) |
| 连接 Redis、S3 兼容对象存储、缓存或 MeiliSearch | [`core.redis`](/zh/docs/stdlib/redis), [`core.storage`](/zh/docs/stdlib/storage), [`core.cache`](/zh/docs/stdlib/cache), [`core.search`](/zh/docs/stdlib/search) |
| 压缩数据（`gzip`、`zstd`、`brotli`、`lz4`）或读写 `tar` / `zip` 归档 | [`core.compress`](/zh/docs/stdlib/compress), [`core.archive`](/zh/docs/stdlib/archive) |
| 计算哈希、MAC、安全/确定性随机值或常量时间比较 | [`core.hash`](/zh/docs/stdlib/hash), [`core.mac`](/zh/docs/stdlib/mac), [`core.random`](/zh/docs/stdlib/random), [`core.subtle`](/zh/docs/stdlib/subtle) |
| 加密、签名（Ed25519/RSA）、验证 X.509/JWT/OIDC/TUF/Sigstore 或获取密钥 | [`core.security`](/zh/docs/stdlib/security), [`安全概览`](/zh/docs/stdlib/security/overview) |
| 构建 CLI 工具、Shell 管道（`sh#"..."`）或交互式终端 UI | [`core.cli`](/zh/docs/stdlib/cli), [`core.shell`](/zh/docs/stdlib/shell), [`core.term`](/zh/docs/stdlib/term) |
| 发送 OpenTelemetry 链路追踪、Prometheus 指标、处理 Unix 信号或检查 panic 转储 | [`core.tracing`](/zh/docs/stdlib/tracing), [`core.metrics`](/zh/docs/stdlib/metrics), [`core.signal`](/zh/docs/stdlib/signal), [`core.diagnostics`](/zh/docs/stdlib/diagnostics) |
| 计算线性代数、自动微分、张量、可移植 SIMD 或精确 ISO 4217 货币运算 | [`core.math`](/zh/docs/stdlib/math), [`core.simd`](/zh/docs/stdlib/simd), [`core.money`](/zh/docs/stdlib/money) |
| 生成 UUID/ULID/NanoID/Snowflake ID、嵌入 Verum 脚本或检查 `.vbca` cog | [`core.id`](/zh/docs/stdlib/id), [`core.script`](/zh/docs/stdlib/script), [`core.cog`](/zh/docs/stdlib/cog) |
| 编写编译期元程序、形式化证明、验证 API 或 ATS-V 检查 | [`core.meta`](/zh/docs/stdlib/meta), [`core.proof`](/zh/docs/stdlib/proof), [`core.verify`](/zh/docs/stdlib/verify), [`core.architecture`](/zh/docs/stdlib/architecture) |

## 顶层模块 {#top-level-modules}

`core/` 对外发布 **53 个顶层模块**（51 个模块目录以及 `core/diagnostics.vr` 和 `core/signal.vr`），按如下 12 个领域分组。

### 1. 核心词汇表与内存 {#1-core-vocabulary-memory}

| 模块 | 用途 |
| --- | --- |
| [`core.base`](/zh/docs/stdlib/base) | `Maybe`、`Result`、`Ordering`、`Iterator`、运算符与能力协议、`Heap`、`Shared`、`Cow`、`Cell`/`RefCell`、`panic`/`assert`、`env`、`serde`、`semver`、`glob`、`retry` |
| [`core.collections`](/zh/docs/stdlib/collections) | `List`、`Map`、`Set`、`Deque`、`BTreeMap`、`BTreeSet`、`BinaryHeap`、`LruCache`、`BloomFilter`、`Graph` |
| [`core.text`](/zh/docs/stdlib/text) | UTF-8 `Text`、`Char`、`TextBuilder`、格式化、纯 Verum `Regex`、标签字面量、大小写折叠、精确数值（[`Decimal`](/zh/docs/stdlib/decimal)、`BigInt`、`BigDecimal`、`Rational`、`modular`） |
| [`core.mem`](/zh/docs/stdlib/mem) | CBGR（基于能力与代际的引用）分配器、32 字节 `AllocationHeader`、`ThinRef`/`FatRef`、能力（capabilities）、代际（epochs）、险象指针（hazard pointers）、区域（arenas） |
| [`core.intrinsics`](/zh/docs/stdlib/intrinsics) | 编译器内建函数：算术、位运算、浮点、内存、原子操作、SIMD、运行时以及 `@llvm_only` 架构专用底层操作 |

### 2. 系统、I/O 与时间 {#2-system-i-o-time}

| 模块 | 用途 |
| --- | --- |
| [`core.sys`](/zh/docs/stdlib/sys) | V-LLSI 内核引导：直接操作系统系统调用（Linux）、`libSystem`（macOS）、`kernel32`/`ntdll`（Windows）、`IOEngine`、MMIO、中断、`embedded`/`no_runtime` |
| [`core.io`](/zh/docs/stdlib/io) | `Read`/`Write`/`BufRead` 协议、`File`、`Path`、文件系统操作、标准输入输出、子进程 |
| [`core.time`](/zh/docs/stdlib/time) | `Duration`、单调时钟 `Instant`、挂钟时间 `SystemTime` |
| [`core.signal`](/zh/docs/stdlib/signal) | 异步 Unix（`linux` / `macos`）信号订阅（`ctrl_c`、`terminate`、`signal_stream`、`SignalStream`） |

### 3. 并发、运行时与上下文 {#3-concurrency-runtime-contexts}

| 模块 | 用途 |
| --- | --- |
| [`core.sync`](/zh/docs/stdlib/sync) | `Atomic*`、`Mutex`、`RwLock`、`Once`、`OnceLock`、`Condvar`、`Semaphore`、`Barrier`、`WaitGroup` |
| [`core.async`](/zh/docs/stdlib/async) | `Future`、`Task`、结构化 nursery、通道、`select`、`join`、异步间隔/定时器、生成器、取消机制 |
| [`core.runtime`](/zh/docs/stdlib/runtime) | 模块化运行时配置文件、工作窃取执行器、OS 线程与线程池、`ExecutionEnv`、恢复策略、OTP 监督树、栈/区域分配器 |
| [`core.context`](/zh/docs/stdlib/context) | 支撑 `context`、`provide` 与 `using [...]` 的运行时依赖注入：作用域、提供者、上下文错误、标准服务契约 |

### 4. 网络与服务网格 {#4-networking-service-mesh}

| 模块 | 用途 |
| --- | --- |
| [`core.net`](/zh/docs/stdlib/net) | IP/CIDR 地址、DNS、TCP/UDP/Unix 套接字、TLS 1.3、HTTP/1.1、[HTTP/2](/zh/docs/stdlib/http2)、[QUIC 与 HTTP/3](/zh/docs/stdlib/quic-http3)、WebSocket、[proxy](/zh/docs/stdlib/proxy)、[Weft](/zh/docs/stdlib/net/weft/overview) 服务器框架 |
| [`core.mesh`](/zh/docs/stdlib/mesh) | 无代理服务网格集成：Envoy xDS v3 (ADS) 客户端与 Kubernetes Gateway API v1 客户端/CRD |

### 5. 数据格式、压缩与配置 {#5-data-formats-compression-configuration}

| 模块 | 用途 |
| --- | --- |
| [`core.encoding`](/zh/docs/stdlib/encoding) | JSON (RFC 8259)、JSON Pointer、JCS、CBOR、MessagePack、Base64、Base32、Hex、PEM、DER、varint |
| [`core.protobuf`](/zh/docs/stdlib/protobuf) | Protocol Buffers 线格式编解码器与流式读取器 |
| [`core.compress`](/zh/docs/stdlib/compress) | 面向 gzip、deflate、zlib、brotli、zstd 与 lz4 的统一 `Codec` |
| [`core.archive`](/zh/docs/stdlib/archive) | 可与 `core.compress` 组合使用的容器格式（`tar`/USTAR/PAX、`zip`、`ar`、`cpio`） |
| [`core.configuration`](/zh/docs/stdlib/configuration) | 跨 TOML、YAML、JSON、INI 与环境变量源的统一 `ConfigValue` 树，支持跨格式转换与 `LossPolicy` |

### 6. 数据库、缓存与存储 {#6-databases-caching-storage}

| 模块 | 用途 |
| --- | --- |
| [`core.database`](/zh/docs/stdlib/database) | Spindle DB 客户端框架：纯 Verum SQLite 引擎、[PostgreSQL](/zh/docs/stdlib/database-postgres) 与 [MySQL](/zh/docs/stdlib/database-mysql) 适配器，支持仿射 `Transaction`、在线备份、钩子、BLOB I/O、`LISTEN/NOTIFY` 与 `COPY` |
| [`core.redis`](/zh/docs/stdlib/redis) | RESP3 客户端、类型化命令、发布/订阅、流、事务与 Lua 脚本 |
| [`core.cache`](/zh/docs/stdlib/cache) | 抽象 `CacheBackend` 协议，附带内存、Redis 与多层缓存适配器 |
| [`core.storage`](/zh/docs/stdlib/storage) | 抽象 `ObjectStore` 协议，附带线程安全的 `MemoryObjectStore` 与 S3 兼容（SigV4）适配器 |
| [`core.search`](/zh/docs/stdlib/search) | 抽象 `SearchIndex` 协议，附带分面查询代数、线程安全的 `MemorySearchIndex` 与 Meilisearch 适配器 |
| [`core.money`](/zh/docs/stdlib/money) | ISO 4217 `Currency` 描述符、最小货币单位精确的 `Money` 运算与公平拆分 |

### 7. 密码学、安全与身份 {#7-cryptography-security-identity}

| 模块 | 用途 |
| --- | --- |
| [`core.hash`](/zh/docs/stdlib/hash) | 按安全保证分组的摘要算法：`checksum`（CRC-32/32C）、`fast`（XXH64/MurmurHash3/FNV）、`crypto`（SHA-2、SHA-3/SHAKE、BLAKE3）、`legacy`（SHA-1） |
| [`core.mac`](/zh/docs/stdlib/mac) | 带密钥的消息认证：HMAC-SHA-1/256/384/512 与 Poly1305，支持常量时间校验 |
| [`core.random`](/zh/docs/stdlib/random) | `secure`（平台 CSPRNG）与 `deterministic`（可复现 PRNG 与分布） |
| [`core.subtle`](/zh/docs/stdlib/subtle) | 常量时间比较与防编译器优化清零 |
| [`core.id`](/zh/docs/stdlib/id) | 唯一标识符：UUID、ULID、NanoID、Snowflake |
| [`core.security`](/zh/docs/stdlib/security) | 集成安全套件（[概览](/zh/docs/stdlib/security/overview)）：KDF（HKDF、PBKDF2）、对称密码（AES、ChaCha20）、AEAD（AES-GCM、ChaCha20-Poly1305）、ECC（Ed25519、X25519、P-256、ECVRF、BLS12-381）、RSA、HPKE、后量子密码（ML-KEM、ML-DSA、SLH-DSA/SPHINCS+）、ZK（Halo2、STARK）、X.509/PKI、JWT/COSE/OTP/WebAuthn/OIDC、TUF/Sigstore/SLSA/透明日志、SPIFFE 工作负载身份、密钥管理器（Vault、AWS、GCP）、信息流标签、内存区域以及运行时能力 |

### 8. 可观测性与诊断 {#8-observability-diagnostics}

| 模块 | 用途 |
| --- | --- |
| [`core.tracing`](/zh/docs/stdlib/tracing) | 兼容 OpenTelemetry 的 `TraceId`/`SpanId`、`Span`、采样器、处理器、导出器以及 W3C Trace Context 传播 |
| [`core.metrics`](/zh/docs/stdlib/metrics) | 无锁 `Counter`、`UpDownCounter`、`Gauge`、`Histogram`、有界基数 `Registry`、EWMA 仪表与 Prometheus 文本格式 |
| [`core.diagnostics`](/zh/docs/stdlib/diagnostics) | 只读运行时自省总览模块：`PanicReport`、`MemHeaderView`、`CallFrame`、CBGR 能力审计环（`CapEvent`）与异步 `TaskInfo` |

### 9. CLI、Shell 与终端 UI {#9-cli-shell-terminal-ui}

| 模块 | 用途 |
| --- | --- |
| [`core.cli`](/zh/docs/stdlib/cli) | 声明式 argv 解析、精化类型参数、`AppBuilder`、自适应帮助、Shell 补全/man 手册、`sysexits` 退出码 |
| [`core.shell`](/zh/docs/stdlib/shell) | `sh#"..."` 标签字面量、安全转义、类型化流式管道、Git 与 Docker 命令 DSL、受保护信号处理 |
| [`core.term`](/zh/docs/stdlib/term) | 7 层 TUI 框架：原始 I/O（`termios`/`wincon`）、事件、样式、单元格渲染、布局引擎、组件、Elm 架构应用 |

### 10. 数学与向量计算 {#10-math-vector-compute}

| 模块 | 用途 |
| --- | --- |
| [`core.math`](/zh/docs/stdlib/math) | 纯 Verum 数学库（替代 `libm`）、初等/特殊函数、线性代数、自动微分、常微分方程（ODE）、优化、张量、神经网络、HoTT/立方体类型论与形式化框架 |
| [`core.simd`](/zh/docs/stdlib/simd) | 可移植 SIMD 类型与操作：`Vec<T, N>`、`Mask<N>`、聚合读取/分散写入（gather/scatter）、归约、混洗（shuffle） |

### 11. 元编程、工具链与验证 {#11-metaprogramming-tooling-verification}

| 模块 | 用途 |
| --- | --- |
| [`core.meta`](/zh/docs/stdlib/meta) | 编译期编程：`TokenStream`、AST 反射、`TypeInfo`、`BuildAssets`、`quote { ... }`、`@derive` |
| [`core.cog`](/zh/docs/stdlib/cog) | 包工具：类型化 `CogManifest`、`.vbca` 归档读取器、Ed25519 签名信封、依赖解析器 |
| [`core.script`](/zh/docs/stdlib/script) | 嵌入式脚本：在进程内于 VBC 解释器上编译并执行 Verum 脚本 |
| [`core.proof`](/zh/docs/stdlib/proof) | 携带证明的代码（proof-carrying code）、内核桥接、反射协议与策略构建块 |
| [`core.verify`](/zh/docs/stdlib/verify) | 一等验证 API：验证级别、证明尝试、证书、一致性（coherence）检查 |
| [`core.architecture`](/zh/docs/stdlib/architecture) | 架构类型系统（ATS-V）：`@arch_module` 词汇（`Foundation`、`MsfsStratum`、`Lifecycle`）、规范类型、反模式目录、MTAC |

### 12. 形式语义与类型论基础 {#12-formal-semantics-type-theory-foundations}

| 模块 | 用途 |
| --- | --- |
| [`core.types`](/zh/docs/stdlib/types) | 多态种类（polymorphic kinds）、定量类型论（QTT）与双层类型论（2LTT） |
| [`core.logic`](/zh/docs/stdlib/logic) | 模态（Kripke）、线性与分离逻辑内核 |
| [`core.concurrency`](/zh/docs/stdlib/concurrency) | 类型化并发模型：π-演算进程与会话类型 |
| [`core.control`](/zh/docs/stdlib/control) | 定界续延（`shift` / `reset`） |
| [`core.eval`](/zh/docs/stdlib/eval) | 按值推入调用（Call-by-push-value, CBPV）项代数 |
| [`core.action`](/zh/docs/stdlib/action) | 行动/存在二元性（Actic/Ontic duality）：衔接、施行、ε-原语、计算单子、博弈交互设计（ludics designs）、规范一致性（gauge coherence） |
| [`core.theory_interop`](/zh/docs/stdlib/theory-interop) | 理论注册表、Kan 扩张翻译、下降一致性审计与 JSON-RPC 互换协议 |

:::info{title="关于 core.prelude 与 core/target"}
- **`core.prelude`** 内联定义在 `core/mod.vr` 中，并自动导入到每个 Verum 模块中（除非使用 `@no_implicit_prelude` 抑制）。它遵循严格的**语言包含律**：仅重导出语法、类型检查器以及 `@derive(...)` 所必需的条目（`Maybe`、`Result`、`Ordering`、核心协议/运算符/错误、`Iterator` 模型与范围构造器、`panic`/`assert` 辅助函数、`Heap`/`Shared`/`Cow`/`Cell`/`RefCell`、基础类型方法、强制类型转换、`Text`、`format_debug`/`format_debug_text`，以及直接来自其 Ring 0 定义模块的 `List`/`Map`/`Set`）。`print` 是编译器内置函数而非 prelude 重导出项，而诸如 `io`、`sync`、`time`、`math` 与标准 `context` 服务等库始终需要显式挂载。
- **`target`** 在 `core/rings.toml` 中被分配到 Ring 1，用于平台目标描述符；而磁盘上的 `core/target/` 目录用于存放本地构建与审计产物，并非公开发布的顶层标准库模块。
:::

## 分层架构 {#layered-architecture}

标准库的依赖层次是**在每次 Pull Request 上强制校验的声明式数据**。`core/rings.toml` 将每个模块（及细化子模块）分配到 **9 个环（ring）**（`0`、`0.5`、`1`、`1.5`、`2`、`3`、`4`、`5`、`5.5`）之一，而 `scripts/ci/check_core_rings.py` 会对照它检查实际的 `mount` 图：

```sh
python3 scripts/ci/check_core_rings.py
```

根挂载（`mount core.*;`）会被视为依赖 `core/mod.vr` 中的完整重导出表面。较低环使用指向定义模块的选择性挂载，从而绝不会产生向上依赖边。

| 环（Ring） | 层名称 | 成员（`core/rings.toml`） |
| --- | --- | --- |
| **0** | `primitive` *（内聚层）* | `base`, `types`, `intrinsics`, `collections.{list, map, set, slice}`, `text.{text, char, binary64}` |
| **0.5** | `contract` | `context.random`, `base.serde` |
| **1** | `platform` *（内聚层）* | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` |
| **1.5** | `byte-primitive` | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.{hkdf, pbkdf2}`, `security.cipher`, `security.aead` |
| **2** | `data` | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.{semver, semver_constraint, glob, string_distance, data, log, retry, coinductive}` |
| **3** | `runtime` | `async`, `concurrency`, `runtime` (including `runtime.thread`, `runtime.pool`), `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.{distributed, random_vec, stack_model}`, `theory_interop.coord` |
| **4** | `language-services` | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` |
| **5** | `domain` | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.{frameworks, foundations}`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` |
| **5.5** | `integration-client` | `security.spiffe.workload_api`, `security.x509.{crl_client, ocsp_client, verifier}`, `security.{sigstore, tuf, oidc, transparency_log, secrets}`, `mesh.xds.client`, `mesh.k8s` |

**环律（ring law）：**位于环 *N* 的模块只能依赖严格低于 *N* 的环。其中两个环被标记为*内聚层（cohesive）*，因为其内部的相互依赖属于本质耦合而非意外耦合：在 Ring 0 中，`Maybe` ↔ `Result` 与 `base` ↔ `intrinsics` / `collections.list` 共同构成不可分割的语言基础词汇；在 Ring 1 中，由 futex 支撑的 `sync.atomic` 调用 `sys`，而 `sys` 初始化会使用原子操作，同时 `intrinsics.lowlevel` 读取 `sys` CPU 特性表，而 `sys` 又构建在内建函数之上。

**分层位置遵循实际依赖边，而非主题分类：**

- **位于 Ring 0 的语言词汇：**`collections.{list, map, set, slice}` 与 `text.{text, char, binary64}` 位于 Ring 0，因为 `base` 与 prelude 直接依赖它们；而 `collections` 的其余部分（B 树、双端队列、LRU 缓存、布隆过滤器）和 `text`（正则表达式、格式化器）则留在 Ring 2。
- **位于 Ring 0.5 的无依赖契约：**`context.random` 与 `base.serde` 仅基于 Ring 0 类型声明协议与 `context` 签名，从而使 Ring 2 的数学与编码模块无需向上依赖 Ring 3 服务即可引用它们。
- **位于 Ring 1 的平台边界：**`sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、可移植 `simd`、值级 `net.addr` 与 `base.env` 共同构成操作系统与硬件边界；更高层的字节扫描 `simd.bytes`、`net.url` 与 `sys.interrupt` 位于 Ring 2，而 `sys.signal` 位于 Ring 3。
- **位于 Ring 1.5 的字节原语：**摘要、MAC、熵源、常量时间操作、椭圆曲线、KDF（`hkdf`、`pbkdf2`）、密码与 AEAD 位于 Ring 2 与 Ring 5 之下，使 `collections`、`encoding`、`cog` 以及 TLS/QUIC 永远不必向上依赖完整的 `security` 协议栈。
- **位于 Ring 3 的运行时服务：**`runtime.thread`、`runtime.pool`、`signal` 与 `sys.signal` 与 `async`、`runtime` 一同位于 Ring 3，而网络客户端部分（`sigstore`、`tuf`、`oidc`、`secrets`、`x509` 吊销客户端、`spiffe.workload_api`、`mesh.xds.client`、`mesh.k8s`）则位于 `net` 之上的 Ring 5.5。

有关完整环律、已声明例外与 CI 强制执行规则，请参阅[标准库环架构](/zh/docs/architecture/stdlib-ring-architecture)。

## 语义诚实的类型 — 速查表 {#semantic-honest-types-the-cheat-sheet}

| 使用此类型 | 而非此类型（其他语言中的命名） |
| --- | --- |
| `List<T>` | `Vec<T>`, `vector<T>`, `ArrayList<T>` |
| `Text` | `String`, `str` |
| `Map<K, V>` | `HashMap<K, V>`, `dict`, `std::map` |
| `Set<T>` | `HashSet<T>`, `set<T>` |
| `BTreeMap<K, V>` | `TreeMap<K, V>`, `std::map` |
| `Heap<T>` | `Box<T>`, `unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`, `Rc<T>`, `shared_ptr<T>`（原子引用计数；受 CBGR 追踪） |
| `Cow<T>` | `Cow<T>`（写时克隆借用，变更时转为自有） |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`, `expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`, `deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`, `priority_queue<T>` |

## 命名规范 {#naming-conventions}

- **类型：**`UpperCamelCase`（`List`、`MutexGuard`、`PanicReport`）。
- **协议：**`UpperCamelCase`，动词或能力形态（`Clone`、`Display`、`Iterator`、`Read`）。
- **函数与方法：**`snake_case`。
- **常量：**`UPPER_SNAKE_CASE`。
- **模块：**`lower_snake_case`。

## 运行时与外部依赖 {#zero-ffi}

标准库采用 Verum 编写，其 VBC 内建函数会降级为解释器处理程序（Tier 0）或原生目标代码（Tier 1）。生成的 AOT 程序直接面向操作系统接口，除有文档记录的 macOS `libSystem` ABI 外不依赖任何 libc：在 Linux 与 FreeBSD 上使用直接系统调用，在 macOS 上使用 `libSystem.B.dylib`，在 Windows 上使用 `kernel32.dll` + `ntdll.dll`。部分生成运行时路径仍存在违反该边界的记录在案情况。宿主 CLI 与解释器可链接基线操作系统库，同时在干净的受支持操作系统上无需额外安装第三方组件即可自包含运行。

完整的边界契约请参阅 [AOT 无 libc 架构](/zh/docs/architecture/no-libc-architecture)与[交叉编译要求](/zh/docs/tooling/build-system#cross-compilation)。

## 运行时可用性与平台注意事项 {#tier-specific-availability}

全部 **53 个顶层模块**均能干净地编译进嵌入式 `runtime.vbca` 归档中。各个子模块在运行时的可用性取决于目标 OS/架构门控、运行时配置文件以及当前的运行时绑定覆盖范围。

### 运行时配置文件（`@cfg(runtime = "...")`） {#runtime-profiles-cfg-runtime}

标准库围绕六种运行时配置文件组织：

| 配置文件 | 异步执行器 | 堆 | 线程 | 典型目标平台 |
| --- | --- | --- | --- | --- |
| `full` | 工作窃取 | 系统分配器 | OS 线程 | 服务器、CLI、桌面应用 |
| `single_thread` | 协作式 | 系统分配器 | 单线程 | WASM、单核主机 |
| `no_async` | 无（阻塞 I/O） | 系统分配器 | OS 线程 | 同步批处理工具 |
| `no_heap` | 协作式 | 栈 / 固定区域 | 单线程 | 实时、安全关键系统 |
| `embedded` | 无 | 栈 / 固定区域 | 单线程 | 微控制器、裸机 |
| `no_runtime` (`"none"`) | 桩实现 | 无 | 单线程 | 独立 / 无 OS 运行时 |

:::note{title="当前配置文件选择行为"}
默认的 `runtime.vbca` 归档烘焙会排除 `embedded` 与 `none`（`no_runtime`）模块（`core/sys/embedded.vr` 和 `core/sys/no_runtime.vr`），同时将其余配置文件一并编译。目前尚不支持通过 `verum.toml` 或 CLI 标志选择自定义 `@cfg(runtime = "...")` 配置文件接入 `verum build`；详情请参阅[运行时配置文件](/zh/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。
:::

### 平台门控（`@cfg`）子树 {#platform-gated-cfg-subtrees}

| 子树 | 门控条件 | 说明 |
| --- | --- | --- |
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | 仅限 Unix 信号流。 |
| `core.sys.{linux, darwin, windows}` | `@cfg(target_os = "...")` | 操作系统专用的系统调用 / ABI 绑定。 |
| `core.sys.{embedded, no_runtime}` | `@cfg(runtime = "embedded")` / `@cfg(runtime = "none")` | 独立栈分配器与无运行时桩实现。 |
| `core.intrinsics.lowlevel.{x86_64, aarch64}` | `@cfg(target_arch = "...")` | 架构专用内建函数；标记 `@llvm_only` 的条目需要 Tier 1 AOT。 |
| `core.term.raw.{termios, wincon}` | `@cfg(any(target_os = "linux", target_os = "macos"))` / `@cfg(target_os = "windows")` | 平台原生终端后端。 |

### 纯 Verum 领域实现与其余部分降级 {#pure-verum-domain-implementations-and-remaining-partial-lowerings}

直接编译进 `runtime.vbca` 的纯 Verum 领域实现包括：

- **`core.security`**：纯 Verum 实现的 BLS12-381 双线性配对与门限签名、ML-KEM（FIPS 203）、ML-DSA（FIPS 204）、SLH-DSA / SPHINCS+（FIPS 205）、Halo2 + KZG10、STARK + FRI、SPIFFE Workload API（基于 Unix 域套接字的 gRPC/HTTP/2），以及密钥管理客户端。
- **`core.net`**：纯 Verum 实现的 QUIC（`core.net.quic`）与 HTTP/3（`core.net.h3`、`core.net.http3`）传输协议栈、帧编解码、QPACK 以及 TLS 1.3 记录/握手层。
- **`core.mesh`**：纯 Verum 实现的 Envoy xDS v3 ADS 客户端（`core.mesh.xds.client`，构建于 `core.net.http2` + `core.protobuf.wire` 之上）与 Kubernetes REST / Gateway API v1 客户端（`core.mesh.k8s`，构建于 `core.net.http1_client` + `core.net.tls` + `core.encoding.json` 之上）。

其余仍为部分运行时降级的子树：

| 模块 | 部分降级子树 | 当前状态 |
| --- | --- | --- |
| [`core.math`](/zh/docs/stdlib/math) | [`core.math.cubical`](/zh/docs/reference/meta-functions#empty-face-glue) | 在空面上，`@builtin_glue_empty` 保存全局基值，`@builtin_unglue` 返回该值。不支持在非空面上构造。 |
| [`core.net`](/zh/docs/stdlib/net) | `core.net.quic.transport.batch_io` | 可选的操作系统批量 UDP（`sendmmsg`/`recvmmsg`）快速路径内建函数仍为部分实现；标准的单数据报 QUIC I/O 以纯 Verum 运行。 |

在依赖特定后端路径之前，请查阅[状态约定](/zh/docs/stdlib/status-convention)及各模块的状态面板。

## 浏览标准库 {#browsing-the-stdlib}

```bash
verum doc --open                   # 为当前项目生成并打开 HTML 文档
verum doc --format json            # 机器可读输出
```

:::warning{title="受支持的 verum doc 标志"}
`verum doc` 根据文档注释为当前项目（`verum.toml` + `src/`）生成文档，不接受位置模块参数，并支持 `--open`、`--format`、`--no-deps` 与 `--document-private-items`。不存在 `verum api` 子命令，且 `verum doc` 不支持 `--search` 标志。标准库源码位于 `core/`。
:::

## 标准库状态徽章系统 {#stdlib-status-badge-system}

模块的状态面板概述了其一致性覆盖情况。请结合 API 与后端详情以及已知限制共同阅读状态信息。解释器测试结果不能证明与原生后端等效，构造函数成功也不能证明资源清理或生命周期的正确性。

### 状态关键字 {#status-keywords}

[状态约定](/zh/docs/stdlib/status-convention#status-keywords)定义了各个标签。`unaudited` 表示尚未针对该接口发布一致性评估；一致性清单中将其称为 `undocumented`。`unverified` 表示未断言通过或失败的结果。

### 覆盖范围详情 {#coverage-details}

面板可能会描述已覆盖的 API 并按领域列出具体限制。模块正文及关联的一致性审计报告提供了复现与执行范围。模块表格区分了生命周期声明、后端覆盖范围与测试套件的存在性；这些属于相互独立的事实。

### 更新状态 {#updating-status}

状态覆盖范围的变更需要在模块的一致性审计报告中提供证据，随后同步更新清单及本参考文档。仅凭标签本身并不能确立新行为。请参阅[更新流程](/zh/docs/stdlib/status-convention#update-procedure)。
