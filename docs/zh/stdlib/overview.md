---
sidebar_position: 1
title: 标准库概览
description: "Verum 文档：标准库概览。"
locale: "zh"
canonicalId: "stdlib/overview"
canonicalSha256: "7d6498031071e8fe"
slug: "/zh/docs/stdlib/overview"
---

# 标准库概览 {#standard-library-overview}

Verum 标准库——`core`——完全使用 Verum 编写。它提供语义诚实（semantic-honest）的类型、并发原语、I/O、网络、数学库，以及纯 Verum 实现的数学库（用于替代 libc 的 `libm`）。

## 分层架构 {#layered-architecture}

这种分层并非仅仅是文字描述——它是**受强制约束的数据**。`core/rings.toml` 声明了每个模块所属的环（ring），并且每次 PR 都会通过 `scripts/ci/check_core_rings.py` 对实际的 `mount` 依赖图进行校验。

使用环检查脚本验证本地检出代码：

```sh
python3 scripts/ci/check_core_rings.py
```

根导入（root mount）会被视为对 `core/mod.vr` 中全部重导出集合的依赖。在较低的环中，如果根导入会引入向上依赖，请使用选择性模块导入（selective module mounts）。下方的环声明定义了允许的依赖方向。

```
Ring 5.5  integration-client  客户端侧：sigstore、tuf、oidc、
                              spiffe.workload_api、x509 吊销客户端
Ring 5    domain              net、security、database、storage、term、cli、
                              shell、mesh、redis、search、compress、money、
                              protobuf、architecture、theory_interop
Ring 4    language-services   meta、cog、proof、verify、archive、script、
                              diagnostics
Ring 3    runtime             async、runtime、concurrency、context、control、
                              tracing、metrics、signal、cache、action、eval
Ring 2    data                collections、text、encoding、math、simd、logic、
                              io、time、sync、configuration、id
Ring 1.5  byte-primitive      hash、mac、random、subtle、
                              security.{ecc, cipher, aead, kdf}
Ring 1    platform            sys、mem、target  (内聚层)
Ring 0    primitive           base、types、intrinsics、
                              collections.{list, map, set}、text.text  (内聚层)
```

**核心法则：** 位于第 N 环的模块只能依赖于低于第 N 环的模块。标记为 *内聚层（cohesive）* 的环表示该层成员在设计上相互依赖——`Maybe.ok_or → Result` 与 `Result.ok → Maybe` 是成对的转换；会发生阻塞的原子操作本身就是系统调用，而系统调用层在没有原子操作的情况下无法完成初始化。切断其中任意一条边只会造成一侧的重复实现，并无任何益处，因此显式声明内聚性，环检测仅跳过这些内聚环。

**放置位置取决于实测依赖，而非主题分类。** 读者会注意到以下两个结果：

* `List`、`Map`、`Set` 和 `Text` 位于 Ring 0，而不是与 `collections` 和 `text` 在一起。它们是**语言本身的词汇表**——`base` 在 384 处使用了它们，而 `collections/list.vr` 又依赖于 `base`，构成了真实的双向依赖。`collections` 的其余部分（btree、deque、lru、bloom）以及 `text` 的其余部分（regex、formatter）位于 Ring 2。
* 摘要算法、MAC、熵源、恒定时间操作以及密码算法、AEAD、椭圆曲线和 KDF 位于 Ring 1.5，在 `security` 之下。它们是对字节的计算：布隆过滤器需要的是哈希，而不是对整个加密栈的依赖；而 TLS 若没有 AEAD 也无法加密数据包。

当子模块不适合父模块所在的环时，可以拥有自己的独立环级别——`runtime.{thread, pool}` 位于 Ring 2，因为异步运行时是**构建在它们之上**的；而 `runtime.{spawn, supervisor}` 位于 Ring 3，因为它们构建在异步运行时之上。

## 顶层模块 {#top-level-modules}

| 模块 | 用途 |
|---|---|
| [`base`](/zh/docs/stdlib/base) | `Maybe`、`Result`、`Iterator`、运算符协议、panic、环境信息 |
| [`collections`](/zh/docs/stdlib/collections) | `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet` |
| [`text`](/zh/docs/stdlib/text) | `Text`、`Char`、格式化、正则表达式、带标签字面量 |
| [`mem`](/zh/docs/stdlib/mem) | CBGR（基于能力与代际的引用）分配器、`Heap`、`Shared`、引用原语 |
| [`intrinsics`](/zh/docs/stdlib/intrinsics) | 编译器内建指令（SIMD、原子操作、内存、CPU） |
| [`hash`](/zh/docs/stdlib/hash) | 按保障级别分组的摘要算法：`checksum` / `fast` / `crypto` / `legacy` |
| [`mac`](/zh/docs/stdlib/mac) | 带密钥的消息认证——HMAC、Poly1305 |
| [`random`](/zh/docs/stdlib/random) | `secure`（平台 CSPRNG）与 `deterministic`（可复现随机数） |
| [`subtle`](/zh/docs/stdlib/subtle) | 恒定时间比较、不会被编译器优化消除的清零操作 |
| [`id`](/zh/docs/stdlib/id) | 唯一标识符——UUID、ULID、NanoID、Snowflake |
| [`io`](/zh/docs/stdlib/io) | 文件、路径、标准输入输出、进程、`Read`/`Write` 协议 |
| [`time`](/zh/docs/stdlib/time) | `Duration`、`Instant`、`SystemTime`、定时器 |
| [`sys`](/zh/docs/stdlib/sys) | V-LLSI 内核引导（直接系统调用） |
| [`term`](/zh/docs/stdlib/term) | 7 层 TUI 框架 |
| [`async`](/zh/docs/stdlib/async) | `Future`、`Task`、`Channel`、执行器、生成器 |
| [`sync`](/zh/docs/stdlib/sync) | 原子操作、互斥锁、读写锁、条件变量、屏障 |
| [`runtime`](/zh/docs/stdlib/runtime) | 运行时配置、监督树（supervision trees） |
| [`net`](/zh/docs/stdlib/net) | TCP、UDP、HTTP、TLS、DNS |
| [`math`](/zh/docs/stdlib/math) | 纯 Verum 数学库（libm 替代）、线性代数、自动微分、张量、神经网络 |
| [`simd`](/zh/docs/stdlib/simd) | 可移植 SIMD 类型与操作 |
| [`meta`](/zh/docs/stdlib/meta) | 编译期编程（词元、AST、quote、反射） |
| [`proof`](/zh/docs/stdlib/proof) | 携带证明的代码（PCC）、反射协议 |
| [`theory_interop`](/zh/docs/stdlib/theory-interop) | 理论注册表、翻译、一致性审计、JSON-RPC 交互协议 |
| [`context`](/zh/docs/stdlib/context) | 作用域、提供者、上下文层 |
| [`security`](/zh/docs/stdlib/security) | 安全标签、安全域 |
| [`database`](/zh/docs/stdlib/database) | SQLite（"loom"——纯 Verum 重写实现）、Postgres、MySQL 适配器；仿射 `Transaction`、在线备份、钩子、类型化 pragma、BLOB I/O、`LISTEN/NOTIFY`、COPY |
| [`action`](/zh/docs/stdlib/action) | AC/OC 对偶性——articulations、enactments、ε-原语、单子、ludics |
| [`architecture`](/zh/docs/stdlib/architecture) | ATS-V 架构类型系统——规范类型、反模式、MTAC |
| [`archive`](/zh/docs/stdlib/archive) | 统一打包函子下的 tar / zip / ar / cpio；可与 `compress` 组合 |
| [`cache`](/zh/docs/stdlib/cache) | `CacheBackend` 协议与适配器（目前支持 Redis） |
| [`cli`](/zh/docs/stdlib/cli) | 类型化参数协议、`AppBuilder`、组合子解析器、sysexits 退出码 |
| [`cog`](/zh/docs/stdlib/cog) | 清单解析、`.vbca` 读取、Ed25519 签名、依赖解析 |
| [`compress`](/zh/docs/stdlib/compress) | 统一的 `Codec`，覆盖 gzip / deflate / zlib / brotli / zstd / lz4 |
| [`concurrency`](/zh/docs/stdlib/concurrency) | π-演算进程与会话类型（session types） |
| [`configuration`](/zh/docs/stdlib/configuration) | 跨 TOML、YAML、JSON、INI、环境变量的解析 / 校验 / 转换 / 合并 |
| [`control`](/zh/docs/stdlib/control) | 定界延续（delimited continuations）——`shift` / `reset` |
| [`encoding`](/zh/docs/stdlib/encoding) | JSON、CBOR、MessagePack、Base64、十六进制、PEM、JCS、varint、DER |
| [`eval`](/zh/docs/stdlib/eval) | 按值推入调用（call-by-push-value）项代数 |
| [`logic`](/zh/docs/stdlib/logic) | 模态（Kripke）逻辑与线性逻辑——会话类型背后的元理论 |
| [`mesh`](/zh/docs/stdlib/mesh) | 服务网格——Envoy xDS、Kubernetes Gateway API |
| [`metrics`](/zh/docs/stdlib/metrics) | 无锁计数器 / 仪表盘 / 直方图、Prometheus 文本格式 |
| [`money`](/zh/docs/stdlib/money) | ISO 4217 最小货币单位、币种安全算术、公平分摊 |
| [`protobuf`](/zh/docs/stdlib/protobuf) | 规范 Protocol Buffers 线格式、流式读取器 |
| [`redis`](/zh/docs/stdlib/redis) | RESP3 客户端、命令集、发布/订阅、流、事务、脚本 |
| [`script`](/zh/docs/stdlib/script) | 宿主程序在进程内编译并运行 Verum 脚本 |
| [`search`](/zh/docs/stdlib/search) | `SearchIndex` 协议与适配器（目前支持 MeiliSearch） |
| [`shell`](/zh/docs/stdlib/shell) | `sh#"…"` 字面量、类型化管道、Git / Docker 命令 DSL |
| [`storage`](/zh/docs/stdlib/storage) | `ObjectStore` 协议与适配器（目前支持 S3 兼容存储） |
| [`tracing`](/zh/docs/stdlib/tracing) | Span、采样器、处理器、导出器、W3C Trace Context |
| [`types`](/zh/docs/stdlib/types) | 多态种类（polymorphic kinds）、QTT、2LTT——验证器构建于其上的词汇表 |
| [`verify`](/zh/docs/stdlib/verify) | 面向用户代码的一等验证 API |


上表将各库模块链接至其对应的 API 参考文档。`core/target` 存放的是构建产物，而非库模块。

## 语义诚实类型——速查表 {#semantic-honest-types-the-cheat-sheet}

| 在 Verum 中使用 | 而不是（其他语言中的写法） |
|---|---|
| `List<T>` | `Vec<T>`、`vector<T>`、`ArrayList<T>` |
| `Text` | `String`、`str` |
| `Map<K,V>` | `HashMap<K,V>`、`dict`、`std.map` |
| `Set<T>` | `HashSet<T>`、`set<T>` |
| `BTreeMap<K,V>` | `TreeMap<K,V>`、`std.map` |
| `Heap<T>` | `Box<T>`、`unique_ptr<T>` |
| `Shared<T>` | `Arc<T>`、`Rc<T>`、`shared_ptr<T>`（原子引用计数；受 CBGR 追踪） |
| `Cow<T>` | `Cow<T>`（写时克隆借用，修改时转为拥有所有权） |
| `Maybe<T>` | `Option<T>` |
| `Result<T, E>` | `Result<T, E>`、`expected<T, E>` |
| `Deque<T>` | `VecDeque<T>`、`deque<T>` |
| `BinaryHeap<T>` | `BinaryHeap<T>`、`priority_queue<T>` |

## 命名约定 {#naming-conventions}

- 类型：`UpperCamelCase`（`List`、`MutexGuard`）。
- 协议：`UpperCamelCase`，偏动词风格（`Clone`、`Display`、`Iterator`）。
- 函数：`snake_case`。
- 常量：`UPPER_SNAKE_CASE`。
- 模块：`lower_snake_case`。

## 运行时与外部依赖 {#zero-ffi}

虽然标准库源码是用 Verum 编写的，但其内建原语（intrinsics）仍需要解释器或原生后端的实现。生成的 AOT 程序必须在 Linux/FreeBSD 上使用直接系统调用，在 macOS 上使用 libSystem，在 Windows 上使用 kernel32/ntdll。部分生成路径中的运行时代码目前仍存在违反该无 libc（zero-libc）边界的情况。宿主 CLI 和解释器可以使用 libc 及其他基础系统库，但必须能够在无需单独安装第三方依赖的干净受支持操作系统上运行。仅用 Verum 编写 API 本身并不能确定任一构建产物的依赖边界。

请参阅 [AOT 无 libc 状态与宿主兼容性要求](/zh/docs/architecture/no-libc-architecture) 以及 [交叉编译要求](/zh/docs/tooling/build-system#cross-compilation)。编译器构建工具、宿主部署依赖、AOT 链接输入以及显式请求的外部库必须分开核算。

## `core` 与 `std`——分配器边界 {#core-vs-std-the-allocator-boundary}

标准库沿着**分配器边界**一分为二：

- **`core`**（即*根* cog）是**无分配器的（allocator-free）**。它不包含 `Heap<T>`、不包含 `Shared<T>`、不包含动态 `List<T>`，也不包含堆分配的 `Text`。所有数据都驻留在栈上或静态存储区中。`core` 可以链接进仅有 16 KiB 镜像预算的裸机目标平台。
- **`std`**（在导入中也写作 `core.*`）则是其余全部内容——包括 CBGR 分配器、`List`、`Map`、`Set`、`Text`、异步运行时、I/O、网络、TUI、张量等。`std` 依赖于 `core`；而 `core` 仅依赖于编译器内建原语，不依赖任何其他内容。

| 特性 | 位于 `core` | 位于 `std` |
|---|---|---|
| 基础类型（`Int`、`Float` 等） | ✓ | — |
| `Maybe<T>`、`Result<T, E>`、`Ordering` | ✓ | — |
| `Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`Drop`、`Send`、`Sync`、`Sized` | ✓ | — |
| 运算符协议（`Add`、`Sub` … `Try`） | ✓ | — |
| `MaybeUninit<T>`、`@intrinsic("...")` | ✓ | — |
| Panic 处理（基于中止 / abort） | ✓ | — |
| `Heap<T>`、`Shared<T>`、`Weak<T>` | — | ✓ |
| `List<T>`、`Text`、`Map<K,V>`、`Set<T>` | — | ✓ |
| 异步运行时、通道、定时器 | — | ✓ |
| I/O、网络、TLS、DNS | — | ✓ |
| `math`、`simd`、`tensor`、`gpu` | — | ✓ |

嵌入式和 `no_heap` 目标会自动仅使用 `core` 编译；如果尝试 `mount` 仅属于 `std` 的模块，将会触发一个明确指出配置不匹配的编译期错误，而不是产生晦涩难懂的链接错误。

## 分级可用性 {#tier-specific-availability}

某些标准库特性需要相应的运行时提供支持：

| 运行时类型 | 异步 | 堆 | 线程数 |
|---|---|---|---|
| `full` | ✓ | ✓ | ✓ |
| `single_thread` | ✓ | ✓ | 1 |
| `no_async` | 编译为同步 | ✓ | 可选 |
| `embedded` | 无 | 仅栈内存 | 1 |
| `no_runtime` | 存根（stubs） | 无 | 1 |

通过 `verum.toml` 进行配置：

```toml
[runtime]
kind = "full"
```

## 浏览标准库 {#browsing-the-stdlib}

```bash
$ verum doc --open core                # 生成并打开文档
$ verum doc --format json              # 机器可读输出
$ verum doc --search "Iterator"        # 尚未实现——见下方说明
$ verum api --signature "fn map"       # 尚未实现——见下方说明
```

:::warning{title="`verum api` 并不存在"}
经核实：`verum api --help` 会返回 `error: unrecognized subcommand`，而 `verum doc --search` 会返回 `error: unexpected argument '--search' found`。目前不存在任何形式的搜索功能。`verum doc` 用于生成文档——支持 `--open`、`--format`、`--no-deps`、`--document-private-items`——这是当前已发布的最接近功能。
:::

源码位于 `core/` 目录。

## 标准库状态徽章体系 {#stdlib-status-badge-system}

模块的状态面板概述了其一致性覆盖范围。请结合 API 与后端细节以及已知限制共同阅读该状态。解释器上的测试结果不能证明原生后端具有同等的表现，而构造函数执行成功也不能证明资源清理或生命周期管理是正确的。

### 状态关键词 {#status-keywords}

[状态约定](/zh/docs/stdlib/status-convention#status-keywords) 定义了各个标签的含义。`unaudited` 表示该接口尚未发布一致性评估；一致性清单（conformance inventory）将其称作 `undocumented`。`unverified` 表示尚未断言任何通过或失败的验证结果。

### 覆盖详情 {#coverage-details}

面板可能会描述已覆盖的 API，并按领域列出具体的限制。模块正文及关联的一致性审计提供了复现方法与执行范围。模块表格会分别标明生命周期声明、后端覆盖情况以及是否存在测试套件；这些都是相互独立的事实。

### 更新状态 {#updating-status}

状态的覆盖变更需要首先在该模块的一致性审计中提供证据，随后再更新清单文件与本参考文档。仅修改标签本身并不能确立新的行为保证。请参阅[更新流程](/zh/docs/stdlib/status-convention#update-procedure)。
