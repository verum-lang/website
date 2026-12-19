---
sidebar_position: 1
title: base
description: "Verum 预导入模块（prelude）—— Maybe、Result、Iterator、运算符协议、panic、env 与内部可变性单元。"
status: partial
locale: "zh"
canonicalId: "stdlib/base"
canonicalSha256: "c6bdfcb18e1bb275"
slug: "/zh/docs/stdlib/base"
---

# `core.base` — 基础类型与协议 {#core-base-foundational-types-and-protocols}

`core.base` 中的所有内容都会由预导入模块（prelude）自动加载——你无需显式使用 `mount` 导入。它包含了所有其他模块共同依赖的核心类型与协议。

本页列举了**全部**公开项。

| 文件 | 包含内容 |
|---|---|
| `maybe.vr` | `Maybe<T>`、`MaybeIter<T>`、`collect_maybe`、`flatten_maybe` |
| `result.vr` | `Result<T,E>`、`ResultIter<T>`、`Error` |
| `ordering.vr` | `Ordering` |
| `ops.vr` | `ControlFlow<B,C>`、`Try`、`FromResidual`、`Never`、`Drop` |
| `protocols.vr` | 运算符与能力协议（Eq、Ord、Hash、Clone、Copy、Default、Debug、Display、Send、Sync、Add..Shr、From/Into、Deref/AsRef、Numeric 等） |
| `iterator.vr` | `Iterator` 协议 + 30 余个适配器 |
| `cell.vr` | `Cell`、`RefCell`、`OnceCell`、`LazyCell`、`Ref`、`RefMut` |
| `memory.vr` | `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>`、`Pin<P>`、`ManuallyDrop<T>`、`MaybeUninit<T>` |
| `panic.vr` | `panic`、`assert`、`unreachable`、`todo`、`catch_unwind`、`PanicInfo` |
| *（uuid、ulid、nanoid、snowflake）* | **已迁移** | 标识符生成器现已移至 [`core.id`](/zh/docs/stdlib/id)。由于它们需要读取挂钟时间并抽取熵源，并不属于语言原语——此前 `core.base.snowflake` 却把 Snowflake ID 放在了 `Maybe` 和 `Result` 旁边。 |
| `env.vr`             | **部分完成（partial）** | 进程参数、环境变量、退出状态及标准位置。[环境一致性测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/env)。 |
| `data.vr` | `Data`（类似 JSON 的动态类型值）、`parse_json` |
| `serde.vr` | `Serialize`、`Deserialize`、`Serializer`、`Deserializer` |
| `error.vr` | `StackFrame`、`Backtrace`、`ErrorProtocol`、`ErrorChain` |
| `log.vr` | `LogLevel`、`Logger`、`LogRecord`、`trace`/`debug`/`info`/`warn`/`error` |
| `coinductive.vr` | 共递归分析（`CorecursiveCall`、`check_productivity`、`bisimilar_up_to`） |
| `primitives.vr` | `Int`、`Float`、`Bool`、`Char`、`Byte` 的固有方法 |

## 模块状态 {#module-status}

每个 `core.base.*` 模块都带有明确的一致性状态标识，以便你了解当前哪些功能可稳定依赖、哪些仍在完善中。该状态是模块公开 API 表面在 `verum test --interp`（Tier 0 VBC（Verum 字节码）解释器）与 `verum test --aot`（Tier 2 LLVM AOT）下由 `core-tests/base/<module>/` 验证得到的真值表。同一份源文件必须同时通过两者——解释器与 AOT 之间的行为分歧本身即视为测试失败（发现契约详见 [`core-tests/`](https://github.com/verum-lang/verum/tree/main/core-tests)）。

| 状态 | 含义 |
|---|---|
| **complete** | 满足 **stable** 的全部要求，并达到一致性清单为其最高评级设定的覆盖标准：代数定律由基于属性的测试（property tests）锁定、跨标准库集成已验证、且模块的审计发现均已落地或完成分流。**stable** 模块在这些条件落地后方能晋升为 **complete**——二者并非同义词。 |
| **stable** | 每个公开方法均在 `--interp` 与 `--aot` 下完成一致性测试；代数定律由穷举或大域属性测试锁定；跨标准库集成已验证；可在生产环境中安全依赖。 |
| **partial** | 公开 API 的部分子集已通过一致性测试且稳定；其余部分在 `regression_test.vr` 中通过标记为 `@ignore` 的测试锁定阻碍覆盖的具体缺陷。未被忽略的 API 表面可安全使用，其余问题均在各模块的“已知缺陷”下记录。 |
| **regression-only** | 模块受限于上游标准库或语言级缺陷（如函数 ID 重映射、基于归档的默认方法分派、返回 `&Text` 上的 CBGR（基于能力与代际的引用）代际追踪等）。公开 API 测试尚不能通过——仅存在 `@ignore` 回归测试以锁定缺陷形态。在升级状态前应避免在生产中使用。 |
| **undocumented** | 本参考文档具有权威性，但该模块尚未接入 `core-tests/` 一致性测试套件。当前页面为基于源码的尽力快照，可能与运行时行为存在偏差。 |
| **unverified** | 一致性测试套件尚未针对该模块运行，因此该行不代表任何实测结果。与 **undocumented** 不同之处在于：该模块**已经**接入 `core-tests/`，但自活跃性检查开始要求记录结果以来尚未产生过测试记录。 |

| 模块 | 状态 | 一致性测试套件 |
|---|---|---|
| `maybe.vr`           | **partial** | [core-tests/base/maybe](https://github.com/verum-lang/verum/tree/main/core-tests/base/maybe) —— 单元、属性与集成测试套件在解释器下全部通过。`Maybe<T>` 实现了 `Deref`，且裸 `None` 会依据期望类型解析，而非依据最先注册的父类型。 |
| `result.vr`          | **partial** | [core-tests/base/result](https://github.com/verum-lang/verum/tree/main/core-tests/base/result) —— 单元、属性、集成、`try` 块与 `Try` 协议测试套件在解释器下全部通过。 |
| `ordering.vr`        | **partial** | [core-tests/base/ordering](https://github.com/verum-lang/verum/tree/main/core-tests/base/ordering) —— 分派器内联处理 `Int.cmp`、`Float.cmp`（`NaN` 比较结果为 `Equal`）、`Bool.cmp`（`false` &lt; `true`）与 `Text.cmp`。通过引用进行的比较（如 `xs[0].cmp(&xs[1])`、`a.cmp(&record.f)`）与对值进行的比较走同一路径。当存在用户定义的 `implement Display for T` 时，`f"{x}"` 会路由至该实现。 |
| `ops.vr`             | **partial** | [core-tests/base/ops](https://github.com/verum-lang/verum/tree/main/core-tests/base/ops) —— 单元、属性、集成与回归测试套件在解释器下全部通过，覆盖整个 `ControlFlow<B, C>` / `Try` / `FromResidual` / `Never` / `Drop` 表面。 |
| `protocols.vr`       | **partial** | [core-tests/base/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/base/protocols) —— 单元、属性、集成与协议无关测试套件在解释器下全部通过，覆盖运算符与能力协议：`Eq`、`Ord`、`Hash`、`Clone`、`Copy`、`Default`、`Debug`、`Display`、`From`、`Into` 以及 `Add` 至 `Shr`。 |
| `iterator.vr`        | **partial** | [core-tests/base/iterator](https://github.com/verum-lang/verum/tree/main/core-tests/base/iterator) —— 基础、属性、集成、协议无关与回归测试套件在解释器下全部通过；单元测试套件中有一批已记录的延后用例。**转换器（Transducer）端到端可用。** `Transducer.map`、`.filter`、`.filter_map`、`.take_while`、`.identity`、`.inspect` 与 `.compose2` 均可通过 `.transduce(…)` 正确驱动，`.take`、`.drop`、`.drop_while` 与 `.dedupe` 可通过 `.transduce_stateful(…)` 正确驱动——以 `[1, 2, 3, 4]` 实测，`compose2(map(x*2), filter(>4))` 返回 `6 8`。`Range.reduce_with` 可正常返回结果。**延后事项：** 当迭代器的 `Iterator` 实现位于声明该协议的模块之外时，调用 `reduce_with` 会被拒绝——`xs.iter()`、`xs.into_iter()`、`Deque.iter()` 与 `"ab".chars()` 会报告归约器返回类型不匹配，而 `(1..4)` 及所有适配器（`.map`、`.take`、`.rev`、`.filter`）均可正常返回。在被拒绝的接收者之上插入任意适配器即可绕过该问题。 |
| `cell.vr`            | **partial** | [core-tests/base/cell](https://github.com/verum-lang/verum/tree/main/core-tests/base/cell) —— `Cell` 家族状态稳定，且解引用 `RefCell` 守卫即可得到内部值：对持有 `42` 的 `RefCell<Int>` 执行 `*rc.borrow()` 返回 `42`。目前**尚不支持**的是不写 `*` 而直接穿透守卫调用方法：类似 `guard.some_method()` 的调用会针对守卫类型而非内部值类型解析，因此在修复前请显式写出解引用。`LazyCell` 现已同样支持解引用——`*cell` 在首次读取时计算值并在后续返回缓存值，且初始化器仅调用一次——因此不再只能通过按值返回（从而要求 `T: Clone`）的 `force()` 访问。 |
| `memory.vr`          | **partial** | 解释器与原生后端均已验证 `Heap<T>` 构造、载荷借用与修改、裸指针所有权转移及销毁。[Heap 生命周期测试](https://github.com/verum-lang/verum/blob/main/crates/verum_codegen/tests/heap_lifecycle.rs) · [内存一致性套件](https://github.com/verum-lang/verum/tree/main/core-tests/base/memory) |
| `panic.vr`           | **partial** | [core-tests/base/panic](https://github.com/verum-lang/verum/tree/main/core-tests/base/panic) —— 一致性测试套件在解释器下全部通过。涵盖 95 个单元 + 28 个属性 + 11 个集成 + 9 个回归固定测试（其中 4 个标记为 `@ignore`）。完整覆盖 panic / abort / exit / unreachable / todo 与 assert 家族（`assert`、`assert_eq`、`assert_ne`、`assert_some`、`assert_none`、`assert_ok`、`assert_err`、`assert_approx_eq`、`assert_between`、`assert_is_sorted`、`assert_contains`、`assert_panics`）、3 字段的 `Location` 记录、2 字段的 `PanicInfo` 记录以及 `catch_unwind` / `CatchResult` / `PanicHook` 表面。4 个 `@ignore` 用例用于锁定 **`Formatter.write_int` 宽松存根缺陷**：整数转字节路径引用了在 `text.vr:455` 中曾为私有的 `Text.from_utf8_unchecked`；该修复（`unsafe fn` → `public unsafe fn`）已合入 ulid 相关提交，将在下一次预编译标准库刷新时生效。在此之前，所有 `loc.fmt_debug(&mut formatter)` / `Display.fmt` 调用最终都会触发 `write_int` 并发生 panic。 |
| `env.vr`             | **partial** | [core-tests/base/env](https://github.com/verum-lang/verum/tree/main/core-tests/base/env) —— 一致性测试套件在解释器下全部通过。涵盖 31 个单元 + 属性 + 集成 + 8 个回归固定测试（其中 3 个标记为 `@ignore`）。完整覆盖进程参数 + 环境变量 + 退出码 + 标准辅助函数表面（`args` / `arg` / `args_count` / `args_os` / `var` / `var_opt` / `set_var` / `remove_var` / 2 变体的 `VarError` / `exit` / `exit_success` / `exit_failure` / `home_dir` / `user` / `path` / `temp_dir` / `shell` / `locale`）。3 个 `@ignore` 用例用于锁定 **`argv` 管线不一致问题**：`args_count()` 返回值 > 0，但 `arg(0)` 返回 `None`——原因是 `init_process_args` 未被调用，或 `args_count` 与 `arg(i)` 读取自不同的数据源。 |
| `data.vr`            | **partial** | [core-tests/base/data](https://github.com/verum-lang/verum/tree/main/core-tests/base/data) —— 一致性测试套件在解释器下全部通过。涵盖 60+ 单元 + 属性 + 集成 + 10 个回归固定测试（其中 2 个标记为 `@ignore`）。完整覆盖 `Data` 7 变体 ADT（Null/Bool/Int/Float/Text/Array/Object）+ `DataBuilder`（new / set / push / build）+ `parse_json` + `to_json` + 路径遍历表面。2 个 `@ignore` 用例锁定链式 `DataBuilder` 返回值缺陷——`.new().set(...).set(...).build()` 后紧跟 `.len()` 会错误路由（与 `base/log` §A 及 `base/mod` §A 属同一根因家族：链式构建器通过 `.build()` 返回时的类型追踪问题）。 |
| `serde.vr`           | **partial** | [core-tests/base/serde](https://github.com/verum-lang/verum/tree/main/core-tests/base/serde) —— 一致性测试套件在解释器下全部通过。涵盖 5 个单元 + 6 个属性 + 7 个集成 + 9 个回归固定测试。完整覆盖 `SerdeError` 工厂方法表面（new / unexpected_type / missing_field / unknown_field）+ `SerdeResult<T>` 别名 + 协议形态（Serialize / Deserialize / Serializer / Deserializer）。后端往返测试位于 `core-tests/encoding/<backend>/`（cbor / hex / base64 / base32 / json_pointer / varint）。 |
| `error.vr`           | **partial** | [core-tests/base/error](https://github.com/verum-lang/verum/tree/main/core-tests/base/error) —— 54/89 通过。`StackFrame.new` / `Eq` / 格式化稳定；其余失败源于变体载荷偏移以及通过 `f"{...}"` 触发的 Display/Debug 格式化器分派问题。 |
| `log.vr`             | **partial** | [core-tests/base/log](https://github.com/verum-lang/verum/tree/main/core-tests/base/log) —— 一致性测试套件在解释器下全部通过。涵盖 4 个单元 + 10 个属性 + 8 个集成 + 9 个回归固定测试（其中 1 个因 §A 标记为 `@ignore`）。完整覆盖 `LogLevel` ADT（Trace/Debug/Info/Warn/Error，严重级别 0..=4，规范全大写名称，全序，`Default = Info`）、`level_*()` 自由函数构造器、`LogRecord` 构建器（.new / .simple / .with_*）、`LogRecordBuilder` 流式链式调用以及 `NullLogger` 空操作后端。1 个 `@ignore` 用例用于锁定**链式构建器返回值字段访问缺陷**：`let rec = LogRecordBuilder.new().level(L).message(M).field(...).build(); rec.level.name()` 会错误解析 `.level` 的偏移量（与下文下标情形属同一字段索引根因，只不过经由链式构建器的返回值触发）。`integration_test` 中的规避方案：仅做长度断言；并已记录通过带类型局部变量绑定的写法。 |
| `coinductive.vr`     | **partial** | [core-tests/base/coinductive](https://github.com/verum-lang/verum/tree/main/core-tests/base/coinductive) —— 一致性测试套件在解释器下全部通过。`core/base/coinductive.vr` 已增量扩展，新增符合习惯的方法形式构造器与访问器（`CorecursiveCall.is_guarded()` / `.new`、`ProductivityResult.is_productive()` / `.is_non_productive()` / `.unguarded_names()`、`Observation.new(label, payload)`、`ObservationTrace.new` / `.from_list` / `.len` / `.is_empty` / `.get(i)` / `.prefix(n)`）。`integration_test.vr` 已按实际 API 端到端重写（16 项测试）；`regression_test.vr` 为新增文件，含 6 个固定测试。1 个 `@ignore` 用例（`§E`）用于锁定 `t.steps[i].payload` 上的字段访问缺陷（字段索引解析器在经由 `List<Observation>[i]` 下标访问时会丢失 `Observation` 类型；需先绑定为带类型的局部变量）。方法形式表面依赖下一次预编译标准库刷新生效。 |
| `primitives.vr`      | **partial** | [core-tests/base/primitives](https://github.com/verum-lang/verum/tree/main/core-tests/base/primitives) —— `Int.checked_add` / `checked_sub`、`wrapping_*` 与 `saturating_*` 家族均已稳定，常量亦然——`Int.MAX`、`Int.BITS`、`Float.BITS`、`Float.NAN`、`Float.INFINITY`、`Float.PI`、`Float.MAX`、`Float.MIN`、`Float.EPSILON`、`Float.NEG_INFINITY`。在类型转换接收者上调用方法，如 `(n as Byte).count_ones()`，会保留转换后类型的语义，而不会退回到 `Int`。**限制：** 已支持的端序解释器检查并不意味着 AOT 转换已完整支持；详见[字节转换限制](/zh/docs/stdlib/intrinsics#byte-conversion-limitations)。定长整数经由 `saturating_add` 的位宽传播以及 `let` 绑定转换的折叠也尚未完整。 |
| `glob.vr`            | **partial** | [core-tests/base/glob](https://github.com/verum-lang/verum/tree/main/core-tests/base/glob) —— 一致性测试套件在解释器下全部通过。涵盖 13 个单元 + 5 个属性 + 11 个集成 + 8 个回归固定测试（0 个 `@ignore`）。修复前的 `integration_test` 曾使用虚构的 `GlobOptions.new().case_insensitive(true)` API 并对 `Result<GlobPattern, _>` 直接调用 `.matches`；现已端到端重写为使用 `compile_with(pattern, case_sensitive: Bool)` 与 `compile(...).unwrap().matches_path(...)`。完整覆盖 POSIX glob 表面：`*`（段内匹配）/ `**`（跨段匹配）/ `?`（单字符）/ `[abc]` / `[a-z]` / `[!abc]` / `\*` `\?`（转义）以及区分大小写与不区分大小写的编译模式。 |
| `coercion.vr`        | **complete** | [core-tests/base/coercion](https://github.com/verum-lang/verum/tree/main/core-tests/base/coercion) —— 1/2。`IntCoercible` / `Indexable` / `RangeLike` / `TensorLike` / `BytewiseFfi` 标记协议从 `.vr` 加载；`numeric_field_coercion` 受字段索引漂移阻塞。 |
| `mod.vr`             | **partial** | [core-tests/base/mod](https://github.com/verum-lang/verum/tree/main/core-tests/base/mod) —— 一致性测试套件在解释器下全部通过。涵盖 16 个单元 + 9 个属性 + 13 个集成 + 9 个预导入 + 14 个回归固定测试（其中 2 个标记为 `@ignore`）。预导入重导出（Maybe / Result / Ordering / List / Map / Set / Heap）、类型别名（Byte / Bytes / TextResult）、VERSION / VERSION_MAJOR / _MINOR / _PATCH 常量以及 Eq / Ord / Clone 协议的可访问性全部通过。2 个 `@ignore` 用例：(a) `(1..=10).sum()` 返回 45 而非 55——`..=` 闭区间丢弃了上界（缺陷位于脱糖阶段或 `Range.sum()` 默认方法体中）；(b) `take(&mut x)` 能正确返回值，但未将 `x` 重置为 `T.default()`。两者均需数日的标准库与 VBC 代码生成联合修复。 |
| `string_distance.vr` | **partial** | [core-tests/base/string_distance](https://github.com/verum-lang/verum/tree/main/core-tests/base/string_distance) —— 一致性测试套件在解释器下全部通过。涵盖 27 个单元 + 9 个属性 + 11 个集成 + 7 个回归固定测试。完整覆盖全量与有界 Levenshtein 距离（Wagner-Fischer 算法、滚动窗口）、Jaro 与 Jaro-Winkler 相似度以及 `closest_text` / `closest_n`“你是不是想找……”自动纠错 API。所有非 `@ignore` 测试均已通过。修复前各测试文件使用了虚构 API（`&str.chars()`、`StringDistanceOptions`、`"x".bytes()` → `Bytes`、`[].to_bytes()`、双参数 `closest_text`）；现已端到端重写为使用 `Text.as_bytes()` 与显式 `max_distance`。1 个 `@ignore` 用例（`§G`）锁定通过 `List<(Text, Int)>[i].0` / `.1` 下标访问元组字段时丢失元素类型的问题（属同一字段索引根因；需先克隆并通过带类型局部变量解构）。 |
| `semver.vr`          | **partial** | [core-tests/base/semver](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver) —— 单元、属性、集成与回归测试套件在解释器下全部通过；数据表面——5 字段的 `SemVer` 记录、依据规范优先级规则的排序以及 4 变体的 `SemVerError`——已完整覆盖。 |
| `semver_constraint.vr` | **partial** | [core-tests/base/semver_constraint](https://github.com/verum-lang/verum/tree/main/core-tests/base/semver_constraint) —— 单元、属性、集成与回归测试套件在解释器下全部通过。完整覆盖整个约束代数：9 变体的 `SemVerConstraint`（`Any`、`Empty`、`Eq`、`Gt`、`Gte`、`Lt`、`Lte`、`And`、`Or`）、便捷构造器（`exact`、`caret`、`tilde`、`tilde_major`、`tilde_minor`、`x_range_major`、`x_range_minor`）、经由 `and` / `or` 的扁平化与吸收组合，以及严格模式与允许预发布版本模式下的 `MatchOptions`。 |
| `retry.vr`           | **partial** | [重试一致性测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/retry)。重试辅助函数返回首次成功的结果，或返回中止该操作的尝试所产生的错误。错误类型无需实现 `Clone` 即可使用。 |

状态表代表运行时实测真值，而非文件中的 `lifecycle` 注解——`lifecycle: Lifecycle.Theorem("v0.1")` 是*规范*生命周期（即契约所承诺的能力），而上表则是*实现*生命周期（即运行时当前实际交付的能力）。当二者出现分歧时，调用方应以上表为准。

## 重试行为 {#retry-behavior}

`max_attempts` 参数包含首次调用，且必须至少为 1。当仍有后续重试机会时，`retry_with_strategy` 会以当前错误的引用调用谓词。若谓词返回 `false`，则立即返回该错误；若返回 `true`，则应用配置的延迟并再次调用该操作。首次延迟使用尝试索引 `0`。在最后一次失败的尝试上，该辅助函数会直接返回该次尝试的错误。

当编译器在单态化（specialization）过程中丢失回调函数的调用约定（calling convention）时，重试操作的原生编译可能会失败。

## 观测轨迹 {#observation-traces}

`ObservationTrace.prefix(n)` 返回一个拥有所有权的轨迹，其中最多包含前 `n` 条观测记录。每条被选中的观测记录都拥有各自独立的标签与载荷文本。在所返回的 `prefix` 仍在使用期间，源轨迹可以继续被读取或离开作用域。长度为 0 的 `prefix` 不包含任何观测记录。

## 方法分派机制 {#method-dispatch-surface}

解释器的方法分派流程结合了多种机制——每种机制各自支撑一类用户代码所依赖的行为。了解特定调用点会触发哪种机制，有助于缩小运行时“method not found（找不到方法）”诊断信息的排查范围。

| 层级 | 分派内容 | 示例 |
|---|---|---|
| **已声明的数值方法体** | 带有源码方法体的精确解析数值方法，会先于原生位宽分派保留其声明契约。 | `USize` 与 `UInt64` 可以为同名方法声明不同的返回类型。 |
| **Tier-0 内联** | 当没有已选定的数值源码方法体优先匹配时，由解释器直接处理的内置原始方法（`Int.cmp`、`Bool.lt`、`Float.partial_cmp`、`Text.eq`、`List.len`、`Map.get` 等）。 | `42.cmp(&43) == Less` |
| **基于接收者类型的限定查找** | 在函数表中查找 `<TypeName>.<method>`；通过接收者堆头部（heap-header）的 `TypeId` 恢复类型名称。 | `MyError.message(&err)` |
| **内置 TypeId → 规范名称回退** | 当接收者携带硬编码的内置 `TypeId`（Range/List/Map/Set/Maybe/Result/...），但 `self.types` 中不存在对应的 `TypeDescriptor` 时，分派器将该 `TypeId` 映射为规范名称（例如 `TypeId(517)` 映射为 `Range`）并重试查找。 | `range.collect()`，其中 `range` 具有 `TypeId::RANGE` |
| **接收者类型覆写（限定名不匹配）** | 当代码生成发出 `T.method`，但运行时接收者实际为另一类型（别名或类型推断漂移）时，分派器改用 `<actual>.<bare>` 重试。 | 在 `Result` 接收者上被代码生成为 `Text.is_err` 的 `r.is_err()` |
| **协议默认方法回退** | 遍历接收者的 `TypeDescriptor.protocols`；对每个实现，尝试调用协议的默认方法体（`<ProtocolName>.<method>`）。 | 在用户定义的 `MyError` 上调用 `err.message()`，其中 `MyError` 执行了 `implement ErrorProtocol` 但未覆写 `message` |
| **Deref 协议自动解引用** | 当堆接收者上的方法分派失败时，沿着 `Deref` 链（最大深度为 4）调用 `deref()` 解包内部值，随后按限定名重试分派。 | 在 `RefMut<List<T>>` 上调用 `refmut.push(item)` |
| **目标类型感知的 `.into()` 重写** | 在代码生成期，若函数表中存在 `T.from`，则将 `let x: T = expr.into()` 重写为 `T.from(expr)`。 | `let opt: Maybe<Int> = 42.into()` → `Some(42)` |
| **唯一裸后缀匹配** | 当裸方法名在整个函数表中唯一存在时（即仅有一个以 `.<name>` 结尾的函数）使用的最后兜底机制；若存在歧义则跳过。 | 未限定的 `it.next()` 解析到唯一的 `*.next` |

数值类型的存储位宽并不决定其方法声明。例如，`USize.to_be_bytes` 声明返回 `List<Byte>`，而 `UInt64.to_be_bytes` 声明返回 `[Byte; 8]`。没有源码方法体的前向声明会保留既有的内置回退实现。这些声明规则保证了每个选定调用的返回契约。源码与解码字节码的 LLVM/JIT 控制同时覆盖可增长列表与紧凑定长数组；常规 AOT 支持仍受[字节转换限制](/zh/docs/stdlib/intrinsics#byte-conversion-limitations)约束。

上表概括了各类分派机制；实际顺序还取决于接收者以及编译器所选定的调用形式。协议默认方法与 `Deref` 转发负责处理未直接解析的调用。“method not found”诊断信息可能意味着所需模块尚未加载、缺少协议实现，或调用名称与归档中的声明不一致。

---

## `Maybe<T>` — 可选值 {#maybe-optional-value}

```verum
type Maybe<T> is None | Some(T);
```

Verum 中对应 `Option` 的类型。用于任何值可能缺失的场景。

### 构造 {#constructing}

```verum
let a: Maybe<Int> = Maybe.Some(42);
let b: Maybe<Int> = Maybe.None;

let parsed = "42".parse_int();  // 返回 Maybe<Int>
```

### 检查 {#inspecting}

```verum
m.is_some() -> Bool
m.is_none() -> Bool
m.contains(&value) -> Bool                 // 要求 T: Eq
m.is_some_and(f: fn(&T) -> Bool) -> Bool
m.is_none_or(f: fn(&T) -> Bool) -> Bool
```

### 解包 {#unwrapping}

```verum
m.unwrap()                 // 若为 None 则 panic
m.expect("must exist")     // 携带消息并 panic
m.unwrap_or(default)
m.unwrap_or_else(|| compute())
m.unwrap_or_default()      // 要求 T: Default
```

若 `Maybe<&T>` 中包含一个引用，则 `expect` 返回该引用，其生命周期源于所存储的值。错误消息可以是局部的 `Text`，并在调用方使用该引用之前离开作用域。

### 转换 {#transforming}

| | |
|---|---|
| `m.map(\|x\| x + 1)` | Maybe<U> |
| `m.and_then(\|x\| if x > 0 { Some(x) } else { None })` |  |
| `m.or_else(\|\| compute_fallback())` |  |
| `m.map_or(default, \|x\| x + 1)` |  |
| `m.map_or_else(\|\| default(), \|x\| x + 1)` |  |
| `m.filter(\|x\| *x > 0)` |  |
| `m.flatten()` | `Maybe<Maybe<T>> → Maybe<T>`。任一层缺失均产生 `None`。 |

### 组合 {#combining}

```verum
m.and(other)     // Maybe<U>: Some(_).and(x) = x; None.and(_) = None
m.or(other)      // Maybe<T>: Some(x).or(_) = Some(x); None.or(y) = y
m.xor(other)     // 互斥：Some/None 或 None/Some
m.zip(other)     // Maybe<(T, U)>
m.zip_with(other, |a, b| a + b)
```

### 与 Result 互操作 {#result-interop}

```verum
m.ok_or(error)           // Maybe<T> -> Result<T, E>
m.ok_or_else(|| make_error())
```

### 可变操作 {#mutating}

```verum
m.take()                       // -> Maybe<T>，将 *self 置为 None
m.replace(value)               // -> Maybe<T>，将 *self 置为 Some(value)
m.insert(value)                // -> &mut T
m.get_or_insert(value)         // -> &mut T
m.get_or_insert_with(|| compute())
m.get_or_insert_default()      // T: Default
m.take_if(|x| should_take(x))
```

所存储的引用在经历 `take()` 后仍保留其原始被引用对象。如果将仿射资源（affine resource）放回该槽位，丢弃该 `Maybe` 时会恰好执行一次该资源的析构函数。

### 迭代 {#iteration}

```verum
for x in m.iter() { ... }       // 0 或 1 个元素
for x in m.iter_mut() { ... }
```

### 模块级辅助函数 {#module-level-helpers}

`collect_maybe` 消费一个 `ConsumingIterator<Item = Maybe<T>>`。遇到首个缺失项即返回 `None`；空游标则返回包含空列表的 `Some`。`flatten_maybe_iter` 将同类型的游标消费至耗尽，跳过缺失项并保留存在值的顺序。向任一辅助函数传入 `items.into_iter()` 即可转移列表。

`flatten_maybe(&items)` 借用 `List<Maybe<T>>`，并将每个存在的元素克隆到输出列表中。它要求 `T: Clone`。

### `?` 运算符 {#operator}

在局部 `try` 块之外，`?` 会从最近的返回 `Maybe` 的函数或闭包中向上传播 `None`：

```verum
fn first_word(text: &Text) -> Maybe<Text> {
    let space = text.find(" ")?;       // 提前返回 None
    Maybe.Some(text.slice(0, space))
}
```

### 常见陷阱 — 意外吞掉缺失状态 {#pitfall-accidental-swallowing}

`m.unwrap_or(default)` 会丢弃“值原本缺失”这一信息。当缺失可能意味着程序错误时，应优先使用 `expect`（并附上精确的说明消息），使 panic 携带诊断价值。

---

## `Result<T, E>` — 可失败值 {#result-fallible-value}

```verum
type Result<T, E> is Ok(T) | Err(E);
```

标准的错误处理类型。按照惯例，`E` 是一个专用的错误和类型（`type ParseError is …`），或在快速原型代码中使用 `Text`。

### 构造 {#constructing-1}

```verum
let r: Result<Int, Text> = Result.Ok(42);
let r: Result<Int, Text> = Result.Err("bad");
```

### 检查 {#inspecting-1}

```verum
r.is_ok() -> Bool
r.is_err() -> Bool
r.is_ok_and(|v| *v > 0)
r.is_err_and(|e| matches(e, Error.Timeout))
```

### 转换 {#conversion}

```verum
r.ok()       // Result<T,E> -> Maybe<T>
r.err()      // Result<T,E> -> Maybe<E>
```

### 解包 {#unwrapping-1}

| | |
|---|---|
| `r.unwrap()` | E: Debug；遇到 Err 时 panic |
| `r.unwrap_err()` | T: Debug；遇到 Ok 时 panic |
| `r.expect("must succeed")` |  |
| `r.expect_err("must fail")` |  |
| `r.unwrap_or(default)` |  |
| `r.unwrap_or_else(\|e\| recover(e))` |  |
| `r.unwrap_or_default()` | T: Default |

### 变换 {#transforming-1}

```verum
r.map(|t| t + 1)                       // Result<U,E>
r.map_err(|e| ApiError.wrap(e))       // Result<T,F>
r.map_or(default, |t| t + 1)
r.map_or_else(|e| handle_err(e), |t| t + 1)
r.and_then(|t| further(t))             // 对 Ok 执行 flatmap
r.or_else(|e| recover(e))              // 对 Err 执行 flatmap
r.and(other)                           // (Ok(_), x) -> x; (Err(e), _) -> Err(e)
r.or(other)
r.flatten()                            // Result<Result<T,E>,E> -> Result<T,E>
```

嵌套 `Result` 的内外两层必须使用相同的错误类型才能调用 `flatten()`。任一层的错误都会原样透传。

### 借用与检查 {#borrowing-inspection}

```verum
r.as_ref()         // Result<T,E> -> Result<&T, &E>
r.as_mut()         // -> Result<&mut T, &mut E>
r.inspect(|t| log(t))      // 在 Ok 上执行副作用并透传
r.inspect_err(|e| log(e))  // 在 Err 上执行副作用并透传
```

### 迭代 {#iteration-1}

```verum
for v in r.iter() { ... }       // Err 时为 0 个元素，Ok 时为 1 个元素
for v in r.iter_mut() { ... }
```

### `Error`（轻量级通用错误） {#error-lightweight-catch-all}

```verum
type Error is { message: Text };
let e = Error.new("something broke");
```

实现了 `Debug + Display + Describable + Eq + Clone`。当你尚未建立起带类型的错误体系时非常实用。一旦失败模式趋于稳定，应替换为专用的错误枚举（如 `type MyError is | NotFound | Timeout(Duration)`）。

### `?` 运算符 {#operator-1}

在返回 `Result<_, E>` 的函数或闭包中，`?` 会解包 `Ok`，或在局部 `try` 块之外提前返回错误。当操作数的错误类型为 `F` 且需要转换时，要求 `E: From<F>`；返回的错误为 `E.from(error)`。记录字段及其他表达式类型提示不会改变外层可调用对象的返回类型。

```verum
fn load_config() -> Result<Config, Error> {
    let bytes = fs.read("config.toml")?;
    let text  = Text.from_utf8(&bytes)?;
    toml.parse(&text)
}
```

### 常见陷阱 — 在库代码中使用 `unwrap` {#pitfall-unwrap-in-libraries}

在测试和原型中可以使用 `unwrap`。在库代码中，请优先使用 `?` 并将决策权交给调用方。当你能够明确说明为何 panic 是唯一合理的响应时，使用 `expect("invariant: …")` 是可以接受的。

---

## `Ordering` {#ordering}

```verum
type Ordering is Less | Equal | Greater;
```

`cmp` 的返回结果，表示全序关系的原语。

```verum
o.is_less() / o.is_equal() / o.is_greater()
o.is_le() / o.is_ge()
o.reverse()                 // Less <-> Greater
o.then(other)               // 字典序链式比较
o.then_with(|| compute())   // 惰性链式比较
o.to_int()                  // -1 / 0 / 1
Ordering.from_int(n)        // 从 -1/0/1 解析
```

字典序比较惯用法：

```verum
fn cmp(a: &Person, b: &Person) -> Ordering {
    a.last.cmp(&b.last)
        .then_with(|| a.first.cmp(&b.first))
        .then_with(|| a.age.cmp(&b.age))
}
```

---

## `ControlFlow<B, C>` 与 `Try` {#controlflow-and-try}

```verum
type ControlFlow<B, C> is Continue(C) | Break(B);
```

`?` 运算符背后的协议。你极少需要直接书写它，但它支撑着自定义的提前返回类型：

```verum
type Try is protocol {
    type Output;
    type Residual;
    fn from_output(output: Output) -> Self;
    fn branch(self) -> ControlFlow<Residual, Output>;
};

type FromResidual<R> is protocol {
    fn from_residual(residual: R) -> Self;
};
```

`Try.branch` 将成功输出与失败残余（residual）分离。若要支持提前返回，最近外层函数或闭包的返回类型必须提供匹配的 `FromResidual` 转换；仅为操作数实现 `Try` 本身并不会提供该转换。

标准库在 [`maybe.vr`](https://github.com/verum-lang/verum/blob/main/core/base/maybe.vr) 与 [`result.vr`](https://github.com/verum-lang/verum/blob/main/core/base/result.vr) 中声明了以下失败转换：

| 操作数 | 可调用对象返回类型 | 传播的失败值 | 所需约束 |
|---|---|---|---|
| `Maybe<_>` | `Maybe<_>` | `Maybe.None` | — |
| `Result<_, E>` | `Result<_, E>` | `Result.Err(error)` | — |
| `Result<_, F>` | `Result<_, E>` | `Result.Err(E.from(error))` | `E: From<F>` |
| `Maybe<_>` | `Result<_, E>` | `Result.Err(E.default())` | `E: Default` |
| `Result<_, E>` | `Maybe<_>` | `Maybe.None`；错误值被丢弃 | — |

同一个可调用对象内的 `try` 会提供一个局部恢复边界。嵌套闭包保留其自身的返回类型与处理器，不会继承外层可调用对象的恢复作用域。详见[嵌套可调用对象与恢复](/zh/docs/language/error-handling#nested-callables-and-recovery)。

`Never`（别名 `!`）是底类型（bottom type），它可以隐式转换为任意类型，由 `panic`、`exit`、无限循环等返回。

---

## 运算符协议 {#operator-protocols}

实现以下协议即可让你的类型支持相应的语法。定义于 `protocols.vr`：

| 协议 | 语法 | 方法 |
|---|---|---|
| `PartialEq` | `==`、`!=` | `eq(&self, other: &Self) -> Bool` |
| `Eq` | （标记协议） | 继承自 `PartialEq` |
| `PartialOrd` | `<`、`<=`、`>`、`>=` | `partial_cmp(&self, other: &Self) -> Maybe<Ordering>` |
| `Ord` | （可排序） | `cmp(&self, other: &Self) -> Ordering`；`min`、`max`、`clamp` |
| `Hash` | 哈希计算 | `hash<H: Hasher>(&self, h: &mut H)` |
| `Clone` | `.clone()` | `clone(&self) -> Self` |
| `Copy` | 隐式按位复制 | 继承自 `Clone`；仅作标记 |
| `Default` | `T.default()` | `default() -> Self` |
| `Debug` | `{:?}` | `fmt_debug(&self, f: &mut Formatter) -> FmtResult` |
| `Display` | `{}` | `fmt(&self, f: &mut Formatter) -> FmtResult` |
| `Drop` | 离开作用域 | `drop(&mut self)` |
| `Add<Rhs>` | `a + b` | `add(self, rhs: Rhs) -> Self.Output` |
| `Sub`、`Mul`、`Div`、`Rem`、`Neg` | 算术运算 | 同理 |
| `BitAnd`、`BitOr`、`BitXor`、`Not`、`Shl`、`Shr` | 位运算 | 同理 |
| `AddAssign`..`ShrAssign` | `a += b` 等 | 原地复合赋值 |
| `Index<Idx>` | `xs[i]` | `index(&self, i: Idx) -> &Self.Output` |
| `IndexMut<Idx>` | `xs[i] = …` | `index_mut(&mut self, i: Idx) -> &mut Self.Output` |
| `Deref` | 自动解引用 | `deref(&self) -> &Self.Target` |
| `DerefMut` | 可变自动解引用 | `deref_mut(&mut self) -> &mut Self.Target` |
| `From<T>` | `T.from(x)` | `from(x: T) -> Self` |
| `Into<T>` | `x.into()` | `into(self) -> T` |
| `TryFrom<T>` / `TryInto<T>` | 可失败转换变体 | 带有 `Error` 关联类型 |
| `AsRef<T>` | `&Self -> &T` | `as_ref(&self) -> &T` |
| `AsMut<T>` | `&mut Self -> &mut T` | `as_mut(&mut self) -> &mut T` |
| `Borrow<B>` / `BorrowMut<B>` | 哈希键借用 | `borrow(&self) -> &B` |

诸如 `target = source.clone()` 的赋值语句会检查旧值是否可以被丢弃。若要保留旧值的所有权，请调用 `core.base.memory.replace(&mut target, replacement)` 并使用其返回值。对于已有的 `Text` 缓冲区，当容量充足时，`target.clone_from(&source)` 会复用其现有内存分配。

克隆 `TypeId` 会保留完整的 64 位标识符，同时也满足 `List<TypeId>` 对元素的 `Clone` 约束。

### 数值协议 {#numeric-protocols}

| 协议 | 父协议 | 含义 |
|---|---|---|
| `Zero` | — | 加法单位元：`zero()` 与 `is_zero()` |
| `One` | — | 乘法单位元：`one()` 与 `is_one()` |
| `Numeric` | `Copy + Sized` | 原始整数与浮点数算术运算 |
| `SignedNumeric` | `Numeric` | 有符号算术运算 |
| `Integer` | `Numeric` | 整数算术运算（包括 128 位整数） |
| `SignedInteger` | `Integer` | 有符号整数算术运算 |
| `Atomic` | `Copy + Sized` | 原子操作所允许的底层表示 |

`Integer` 并不蕴含 `Atomic`。泛型原子算术与位运算需要同时具备两个约束：`T: Atomic + Integer`。目标平台支持情况仍需单独判断：请使用 `target_has_atomic<T>()` 查询当前选定的执行目标。

### 能力协议 {#capability-protocols}

| 协议 | 含义 |
|---|---|
| `Sized` | 显式固定内存布局能力 |
| `Send` | 可安全跨线程转移所有权 |
| `Sync` | 可安全跨线程共享 `&Self` |
| `Unpin` | 未被结构化固定（pin） |
| `Any` | 通过 `type_id(&self) -> TypeId` 获取运行时类型标识 |

`Send` 和 `Sync` 会自动派生；在泛型约束中可通过 `!Send` / `!Sync` 显式退出（`fn f<T: Send + !Sync>(x: T)`）。

`Sized` 实现随原始类型一同声明。记录类型并不会仅仅因为其字段具有已知大小而自动获得该协议。

### 错误协议 {#error-protocols}

```verum
type Describable is protocol { fn description(&self) -> Text; }
type ErrorSource is protocol extends Describable {
    fn source(&self) -> Maybe<&dyn ErrorSource>;
}
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
type FromStr  is protocol { fn from_str(s: &Text) -> Result<Self, ParseError>; }
type ToString is protocol { fn to_string(&self) -> Text; }
```

### 标准库提供的实现 {#implementations-the-stdlib-provides}

| 协议 | 适用类型 |
|---|---|
| `Numeric` | 所有原始整数类型 + 所有 `Float*` |
| `Integer` | 所有原始整数类型 |
| `SignedInteger` | `Int8..Int128`、`Int`、`ISize` |
| `Atomic` | 8、16、32 与 64 位原始整数及其别名，以及 `Bool`；不包含 128 位整数 |
| `Hasher` | `DefaultHasher`（基于 FxHash，核心为 `wrapping_mul`） |

自定义 `Hasher` 只需实现 `write_byte` 以更新内部状态，并实现 `finish` 以读取哈希值。默认的 `write` 按顺序处理字节切片；默认的 `write_int` 按小端序依次喂入全部八个字节。批量实现可以特化 `write`，同时保持与连续调用 `write_byte` 完全一致的结果。

### Display + Debug + Eq 三元组 — 错误类型契约 {#the-display-debug-eq-triple-error-type-contract}

标准库中每个名称以 `Error` 结尾的公开类型（以及所有跨模块边界传递的状态机 / 状态 / 结果类型）均同时实现 `Display`、`Debug` 和 `Eq` **这三项协议**。该契约在约 280 个标准库错误类型中得到强制执行，涵盖 async、base、collections、compress、database/{common,sqlite,mysql,postgres}、encoding、intrinsics、io、mem、mesh/{k8s,xds}、meta、net/{dns,h3,http,http2,http3,proxy,quic,tls,tls13,url,websocket}、runtime、security、sys/{common,linux,darwin,windows,signal}、text 与 time。

为什么必须同时具备这三者：

  * **`Display`** —— 面向用户的消息，路由至 `print(...)`、`panic(...)`、错误渲染器、日志行以及网络协议错误正文。应为小写/句首大写的自然语言消息，不包含内部符号名。例如 `"connection refused: 127.0.0.1:5432"`。

  * **`Debug`** —— 结构化日志载荷，路由至 `core.base.log.{trace,debug,info,warn,error}`、`f"{:?}"`、快照序列化器与类似 gdb 的调试转储。采用可往返还原为源码字面量构造器的符号形式表示。例如 `"DbError.ConnectionRefused { host: \"127.0.0.1\", port: 5432 }"`。

  * **`Eq`** —— 模式测试纪律：测试中的 `assert_eq(err, ExpectedKind)`、重试逻辑中的 `if err == NetworkError.Timeout { … }`、以及去重工作流中的 `Set<MyError>`。

按错误类型形态分类的实现配方（四种规范模式）：

```verum
// 模式 1 — 全单元变体。使用整数标签辅助函数，避免在单变体类型上
// 使用成对 match 时遇到的路径类型混淆问题。
fn my_err_tag(e: &MyError) -> Int {
    match e {
        Foo => 0,
        Bar => 1,
        Baz => 2,
    }
}
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        my_err_tag(self) == my_err_tag(other)
    }
}

// 模式 2 — 单元变体与带载荷变体混合。直接成对匹配，
// 对载荷分支重命名绑定字段，并用通配分支兜底跨变体情况。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        match (self, other) {
            (MyError.Timeout, MyError.Timeout) => true,
            (MyError.Other(a), MyError.Other(b)) => a == b,
            _ => false,
        }
    }
}

// 模式 3 — 单变体单元类型。平凡 Eq；刻意避开 `(SoleVariant, SoleVariant) => true`
// 写法，以免类型检查器将裸变体名当作路径类型查找。
implement Eq for MyError {
    fn eq(&self, _other: &MyError) -> Bool { true }
}

// 模式 4 — 多字段记录形式错误。逐字段比较，实现结构相等性。
implement Eq for MyError {
    fn eq(&self, other: &MyError) -> Bool {
        self.code == other.code
            && self.message == other.message
            && self.span    == other.span
    }
}
```

何时**不应**添加 `Eq`：

  * 错误类型包装了协议对象（`Heap<dyn Error>`、`List<Heap<dyn Error>>`）。`Error` 协议有意不继承 `Eq`——通过 `.message()` 文本比较两个协议对象会把伪装成结构相等性的预言机泄漏（oracle leak）引入系统。请延后实现 `Eq` 并附上行内理由注释。

  * 错误携带了 `Span` 类型的载荷（或任何 `Eq` 实现不稳定、依赖位置的类型），导致结构化的 span 比较在重新解析之间产生假阴性。应仅比较有意义的字段，并在注释中说明省略原因。

---

## `Iterator` 与适配器 {#iterator-and-adapters}

```verum
type Iterator is protocol {
    type Item;
    fn next(&mut self) -> Maybe<Self.Item>;
    fn size_hint(&self) -> (Int, Maybe<Int>);
    // ... 60 余个默认方法
}
```

### 消费型方法（终端操作） {#consuming-methods-terminal}

默认的 `collect<C>()` 会消费游标并调用选定的 `C.from_iter` 实现。双端队列（deque）会保留游标产出元素的顺序。例如，将 `12`、`40` 和 `21` 收集到 `Deque<Int>` 中，会按该顺序得到这些值。只要原始被引用对象依然存活，引用的集合就可以比游标活得更久。保留元素的工厂不能返回指向已消费游标字段的引用；忽略游标的工厂则可以返回自身的空集合。

`last()` 会消费其游标。空游标返回 `Maybe.None`。对于诸如 `[8, 13]` 的列表，`list.iter().last()` 返回指向最后一个元素 `13` 的引用；在使用该引用期间，列表必须保持存活。自定义游标同样可以返回从调用方接收到的引用。指向被消费游标自身所拥有存储的引用不能逃逸该调用。泛型函数可以跨模块边界转发这一操作，调用方必须保证提供最后一个元素的存储继续存活。

```verum
fn last_item<I: Iterator>(cursor: I) -> Maybe<I.Item> { cursor.last() }
fn forward_last<I: Iterator>(cursor: I) -> Maybe<I.Item> { last_item(cursor) }
```

默认的 `fold(initial, step)` 对空游标返回 `initial`。对于每个元素，它以当前累加器与该元素调用 `step`，并将返回值传递到下一次调用。因此，`fold` 可以返回来自初始累加器、某个元素或回调捕获值的引用；提供该引用的存储必须在结果使用期间保持存活。

对于产出调用方所提供引用的 `OneItem` 类型游标，下面的 `fold` 会选出最后一个元素：

```verum
fn latest(acc: &Int, item: &Int) -> &Int { item }

fn from_item(initial: &Int, item: &Int) -> &Int {
    OneItem { item: item, emitted: false }.fold(initial, latest)
}
```

默认的 `reduce(step)` 会调用一次 `next()`。若游标为空，结果为 `Maybe.None`；否则将第一个元素与 `step` 传给游标的 `fold`，并将结果包装在 `Maybe.Some` 中返回。自行实现了 `fold` 的游标将由其自身的 `fold` 控制剩余元素的合并方式。

```verum
fn reduce_item(item: &Int) -> Maybe<&Int> {
    let cursor = OneItem { item: item, emitted: false };
    cursor.reduce(latest)
}
```

默认的 `try_fold(initial, step)` 对空游标返回 `Result.Ok(initial)`。成功的步骤会提供下一个累加器；遇到首个 `Result.Err` 时，该方法立即返回该错误，不再请求下一个元素。只要被引用对象的生命周期长于返回结果，错误值中也可以携带来自元素的引用。

默认的 `partition(predicate)` 使用 `Default.default()` 创建两个累加器。第一个累加器接收满足谓词的元素，第二个接收其余元素。每个被接受的元素都通过 `extend_one` 添加。

默认的 `unzip()` 使用 `Default.default()` 启动两个累加器。对于每一对元素，它用第一个值对左累加器调用 `extend_one`，用第二个值对右累加器调用 `extend_one`。两个累加器均按游标顺序接收各自的元素。

自由函数 `unzip(cursor)` 返回两个列表。它直接轮询游标，并按输入顺序将每个分量移入对应列表；而调用 `cursor.unzip()` 则会使用为该游标选定的实现。对于遍历 `(Int, &Int)` 对的拥有所有权的列表游标，第一个列表包含整数，第二个包含原始引用，其被引用对象必须在这些引用使用期间保持存活。

默认的 `try_collect()` 对每个 `Result.Ok` 元素调用 `extend_one`，并在游标耗尽时将累加器包装在 `Result.Ok` 中返回。收集过程在遇到首个错误时停止，并在 `Result.Err` 中返回该错误值。

默认的 `sum()` 从 `Self.Item.zero()` 开始按顺序累加每个元素；默认的 `product()` 从 `Self.Item.one()` 开始按顺序累乘每个元素。空游标返回相应的单位元。两者都会直接调用 `next()`，即使在覆写了 `fold` 的游标上也是如此。

默认的 `sum_by(map)` 与 `product_by(map)` 会按游标顺序以每个元素的共享引用调用一次 `map`，并从结果类型的加法或乘法单位元开始计算。对于产出 `4, 3, 2, 1` 的游标，下面的映射器会得到和 `14` 与积 `120`；空整数游标分别返回 `0` 和 `1`。

```verum
fn next_value(item: &Int) -> Int { *item + 1 }
```

映射器可以转发早已存储在元素中的引用（只要其被引用对象长于结果生命周期），但指向临时元素自身字段的引用不能逃逸该调用。携带共享引用的自定义累加器记录在 `sum_by` 期间在解释器中仍可能触发类型化的析构错误。

```verum
.count()                 // -> Int
.last()                  // -> Maybe<Item>
.nth(n)                  // -> Maybe<Item>
.advance_by(n)           // -> Result<(), Int>
.collect<C>()          // -> 任意 C: FromIterator<Item>
.fold(init, |acc, x| ...)   // -> B
.reduce(|a, b| max(a,b))    // -> Maybe<Item>
.try_fold(init, |acc, x| ...)
.scan(state, |st, x| ...)
.all(|x| pred(x))        // -> Bool（遇到 false 短路）
.any(|x| pred(x))        // -> Bool（遇到 true 短路）
.find(|x| pred(x))       // -> Maybe<Item>
.find_map(|x| ...)       // -> Maybe<U>
.position(|x| pred(x))   // -> Maybe<Int>
.sum()                   // -> Item: Add + Zero
.product()               // -> Item: Mul + One
.min() / .max()          // -> Maybe<Item> (Item: Ord)
.min_by_key(|x| key(x)) / .max_by_key
.min_by(|a,b| cmp) / .max_by
```

传入 `try_find` 的谓词按输入顺序借用每个元素一次。返回 `true` 时产出 `Result.Ok(Maybe.Some(item))`；游标耗尽时返回 `Result.Ok(Maybe.None)`。首个错误会立即终止搜索。只要目标对象依然存活，错误中可以携带早已存储在元素中的引用；但若错误借用了临时元素的内联字段，即便调用方立即读取该错误，编译器也会拒绝。

单结果极值方法返回具有胜出值或键的首个元素。空游标返回 `Maybe.None`。单元素游标无需调用比较器或键函数即可直接返回其元素。对于之后的每个元素，`min_by` 和 `max_by` 会将候选元素作为第一参数、当前胜出元素作为第二参数传入；按键方法则分别为这两个元素计算键进行比较。

例如，考虑依次具有键 `2, 1, 4, 1, 4` 的五条记录。按常规顺序，`min()` 返回第二条记录，`max()` 返回第三条记录；若比较器按从大到小排序，则结果反转。比较器在这五条记录上共运行四次。

游标可以产出包含外部数据引用的记录。只要被引用对象生命周期长于结果，极值方法就能返回该记录；类型检查器会拒绝返回借用自被消费游标自身字段的元素。

`List<Int>.iter()` 产出 `&Int`，因此该游标的键函数接收 `&&Int`。需两次解引用以比较整数。在下面的列表中，`low` 为 `1`，`high` 为 `3`。

```verum
let l: List<Int> = List.from([3, 1, 2]);
let low = match l.iter().min_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
let high = match l.iter().max_by_key(|x| *(*x)) { Maybe.Some(v) => *v, Maybe.None => -1 };
```

同一游标的比较器接收两个 `&&Int` 参数。例如，`l.iter().min_by(|a, b| (*(*a)).cmp(*b))` 比较底层整数并返回指向 `l` 的引用；列表的生命周期必须长于该引用。

在双端迭代器上，`items.rev().fold(initial, combine)` 会调用 `items.rfold(initial, combine)`；反向同理，`items.rev().rfold(initial, combine)` 会调用 `items.fold(initial, combine)`。反转迭代器将初始值与回调传递给选定的方法。对于产出数字 `1, 2, 3` 的默认折叠迭代器，使用初始值 `0` 和回调 `|acc, digit| acc * 10 + digit` 对反转迭代器执行折叠将得到 `321`。

默认的 `is_sorted()`、`is_sorted_by(compare)` 与 `is_sorted_by_key(key)` 会在遇到首对乱序元素时停止。空迭代器视为已排序。比较器先接收较早的元素。键函数会对每一对相邻元素的两个成员各运行一次，因此对于输入 `1, 3, 2`，它会依次见到 `1, 3, 3, 2`。默认的 `is_partitioned(predicate)` 会在遇到首个“紧跟在不匹配元素之后的匹配元素”时停止。

默认的 `min_max_by_key(f)` 通过 `Ord.cmp` 比较缓存的键。键相等时保留输入顺序中靠前的元素。对于非空游标，它对第一个元素调用两次 `f`，对之后每个元素调用一次；空游标完全不调用 `f`。缓存键中的任何引用都必须在游标推进期间保持有效。对于包含字段 `score: &Int` 和 `serial: Int` 的记录，包含 `reading.score` 的键保留原始引用；而包含 `&reading.serial` 的键会被搜索操作拒绝，因为它可能在元素被丢弃后仍持有该键。

默认的 `min_max()` 在一次遍历中同时找出两个极值。对于整数 `7, 2, 6, 9, 1, 4`，它返回 `Maybe.Some((1, 9))`。仅含 `7` 的游标返回 `Maybe.Some((7, 7))`，空游标返回 `Maybe.None`。

```verum
.min_max()               // -> Maybe<(Item, Item)>
```

### 适配器方法（惰性 — 返回新迭代器） {#adapter-methods-lazy-return-new-iterators}

构造循环迭代器（cycle）会调用游标的 `clone()`，并将原始游标与副本一同保存。游标可以复制指向外部数据的引用；若其 `clone` 获取了原始游标内联字段的地址，编译器将拒绝构造。泛型重启步骤在替换当前活动游标时，目前还无法通过严格类型检查。

```verum
.map(|x| f(x))                // MappedIter
.filter(|x| pred(x))          // FilterIter
.filter_map(|x| ...)          // FilterMapIter
.flat_map(|x| produce_seq(x)) // FlatMapIter
.flatten()                    // FlattenIter — 外层元素需实现 IntoIterator
.take(n)                      // TakeIter
.skip(n)                      // SkipIter
.take_while(|x| pred(x))      // TakeWhileIter
.skip_while(|x| pred(x))      // SkipWhileIter
.chain(other_iter)            // ChainIter
.zip(other_iter)              // ZipIter
.enumerate()                  // EnumerateIter — 产出 (Int, Item)
.peekable()                   // PeekableIter — 增加 .peek()
.dedup()                      // DedupIter — 去除连续重复项
.interleave(other_iter)       // InterleaveIter
.step_by(stride)              // StepByIter
.inspect(|x| log(x))          // InspectIter — 附带副作用的透传
.fuse()                       // FuseIter — 遇到 None 后始终保持 None
.cycle()                      // CycleIter
.cloned() / .copied()         // Iter<&T> -> Iter<T>
.chunks(n)                    // ChunksIter — 最多 n 个元素的不重叠分组
.windows(n)                   // WindowsIter — 滑动窗口
.intersperse(separator)       // IntersperseIter
.intersperse_with(|| sep())   // IntersperseWithIter
.pairwise()                   // PairwiseIter — 产出 (Item, Item)
.zip_longest(other)           // ZipLongestIter
.map_while(|x| ...)           // MapWhileIter — 遇到 None 即停止
.by_ref()                     // ByRef — 借用迭代而不消费原迭代器
```

`take_while` 会丢弃首个未通过谓词的元素并在该处结束；若其源游标返回 `Maybe.None`，它同样结束。`skip_while` 会产出首个未通过谓词的元素及其后的所有元素；跳过期间遇到的暂时性结束仍会使谓词保持激活状态。

`successors(first, f)` 从 `first` 开始依次产出元素。每一步以当前元素的共享引用调用一次 `f`，保存后继值并按值产出当前元素。空种子不产出任何元素。对已耗尽的游标执行后续轮询不会再调用回调。丢弃部分消费的游标会同时丢弃其待产出的元素。只要目标依然存活，后继元素可以携带早已存储在前驱元素中的引用。

`dedup()` 产出每段连续相等元素的第一个元素，保存一份克隆用于比较，并丢弃被跳过的元素。一旦产出一个元素，下界大小即降为 0，因为剩余所有元素都可能与已保存的元素相等。

`pairwise()` 在构造时轮询其源游标一次。每对结果包含保存的前一个元素以及来自源游标的下一个元素，随后游标会克隆该下一个元素供下一对使用。空源和单元素源不会产出任何元素对。

`map_while(f)` 在源游标或回调首次返回空结果时结束。之后的轮询将保持为空，且绝不会再调用源游标或回调。

当 `chain` 向前推进至第一个游标末尾时，它会丢弃第一个游标并继续消费第二个游标；从后端推进时则先轮询第二个游标。`fuse` 在任一端首次遇到空轮询时即丢弃内部游标，后续轮询始终保持为空。

`peekable().peek()` 借用下一个元素，而 `peek_mut()` 允许调用方修改它。重复窥视会复用同一个元素；下一次调用 `next()` 将取走缓存元素及其当前值。空轮询同样会被缓存；在 `next()` 交付该空结果后，后续轮询会恢复底层游标。丢弃适配器时会同时丢弃仍在其缓存中的元素。

`chunks(n)` 将连续元素移入最多包含 `n` 个元素的列表中，并在最后产出一次可能不足 `n` 个的收尾分组。当源游标首次返回 `Maybe.None` 后，游标保持耗尽状态。块大小 `n` 必须为正数。

若元素类型实现了 `Clone`，可使用 `windows(n)` 从游标读取包含 `n` 个元素的重叠分组。每个完整窗口会将其元素克隆到一个新列表中；首个窗口之后，每个新源元素使窗口向前滑动一个位置。短于窗口长度的源游标返回 `Maybe.None`。

`zip_longest(other)` 独立轮询两个游标。一旦某一方结束，其在后续每一对中的位置均填充为 `Maybe.None`；当双方都结束时，拉链游标结束。

`step_by(n)` 产出首个元素并丢弃两次产出之间跳过的元素。`inspect(f)` 按调用方读取的顺序将每个产出的元素借出给回调一次，回调返回后调用方收到同一元素。

`cloned()` 对从任一端产出的每个引用调用一次元素的 `Clone.clone`；空轮询跳过克隆。`cycle()` 会保存起始游标的一份克隆；当当前游标结束时，它丢弃该游标并对新克隆执行一次轮询，若该轮询为空则返回 `Maybe.None`。

`enumerate().next_back()` 在从后端轮询前会读取内部游标的精确长度（即使在空游标上也是如此）。反向读取保留与正向读取相同的从零开始的索引。

`scan(state, f)` 在内部游标产出元素时调用 `f`。回调可以修改保存的状态并返回 `Maybe.None`，后续轮询将继续使用更新后的状态。

`filter(predicate)` 持续测试元素直到找到满足条件的一项进行产出。谓词接收每个被访问元素的共享引用。在双端游标上，`next_back()` 按逆序测试元素。

当内部游标为双端且具有精确大小时，`take(n).next_back()` 会产出前 `n` 个元素中剩余的最后一个元素，并在返回前丢弃超出该前缀的任何元素。若 `skip(n)` 在跳过期间遇到 `Maybe.None`，该次轮询也会计入 `n`，后续调用会继续跳过剩余次数。

`flat_map(f)` 按顺序读取 `f` 返回的每个游标。每当到达一个外层元素时运行一次回调；当当前内层游标首次返回 `Maybe.None` 时，再读取下一个外层元素。若外层游标已 fused（耗尽后恒空），则生成的游标同样是 fused 的。

`flatten()` 对每个外层元素调用 `into_iter()` 并按顺序产出内层元素。内层游标首次返回 `Maybe.None` 即结束该内层游标。即使内层游标在 `Maybe.None` 后仍可恢复，已 fused 的外层游标也会使扁平化后的游标保持 fused。

`intersperse(separator)` 返回的游标会在每对相邻元素之间克隆一次所存储的分隔符；`intersperse_with(make_separator)` 则在相同位置调用所提供的工厂函数。空输入和单元素输入不使用分隔符。两个适配器均会在产出分隔符前读取下一个元素，并将其保留供下一次调用使用。

`interleave` 先从第一个游标读取，再从第二个游标读取，在两者均有元素产出时交替进行；当其中一个耗尽时，另一个提供剩余元素。两个元素类型相同的 fused 游标会产出一个 fused 游标。例如，将 `1, 2, 3` 与 `7` 交织将产出 `1, 7, 2, 3`。

### 惯用链式调用 {#idiomatic-chains}

```verum
// 0..100 中奇数的平方和
let s: Int = (0..100).filter(|x| x % 2 == 1).map(|x| x * x).sum();

// 大于 1000 的第一个质数
let p = (1001..).find(|n| is_prime(n));

// 对已排序列表去重并以逗号拼接
let csv: Text = sorted.iter().dedup().map(|x| x.to_string())
    .intersperse(",".to_string()).collect();

// 按长度分组生成 Map<Int, List<Text>>
let by_len: Map<Int, List<Text>> = words.iter()
    .fold(Map.new(), |mut m, w| {
        m.entry(w.len()).or_insert_with(List.new).push(w.clone());
        m
    });
```

### 常见陷阱 — 重复使用已消费的迭代器 {#pitfall-re-using-a-consumed-iterator}

除非实现了 `Clone`，否则迭代器只能消费一次。若只想消费迭代器的一部分并在之后继续迭代，请使用 `.by_ref()`。

---

## Cell（内部可变性） {#cells-interior-mutability}

### `Cell<T>` — 基于复制，`!Sync` {#cell-copy-based-sync}

```verum
let c = Cell.new(0);
c.set(42);
c.get();             // 要求 T: Clone
c.replace(100);      // 返回旧值
c.take();            // 返回值并留下 Default（要求 T: Default）
c.update(|v| v + 1); // 原地应用函数
```

### `RefCell<T>` — 运行时借用检查，`!Sync` {#refcell-runtime-borrow-checked-sync}

```verum
let rc = RefCell.new(List.new());
{
    let mut w = rc.borrow_mut();   // 若存在任何活跃借用则 panic
    w.push(1);
}
{
    let r = rc.borrow();           // 若存在活跃的可变借用则 panic
    print(f"{r.len()}");
}

// 不会 panic 的变体：
match rc.try_borrow_mut() {
    Result.Ok(mut w) => { w.push(2); }
    Result.Err(_)    => log("contended"),
}
```

### `OnceCell<T>` — 单次写入 {#oncecell-write-once}

```verum
let cfg: OnceCell<Config> = OnceCell.new();
cfg.set(load_config()).unwrap();
let value = cfg.get_or_init(|| load_config());
```

### `LazyCell<T>` — 惰性求值 {#lazycell-lazy-computation}

```verum
let computed: LazyCell<HeavyResult> = LazyCell.new(|| compute_once());
let result = computed.force();   // 首次调用时计算并缓存
```

### 协议实现 {#protocol-implementations}

| 类型 | Eq | Ord | Hash | Clone | Default | Debug | Display |
|---|---|---|---|---|---|---|---|
| `Cell<T>` | `T: Clone+Eq` | `T: Clone+Ord` | —（内部可变性） | `T: Clone` | `T: Clone+Default` | `T: Clone+Debug` | `T: Clone+Display` |
| `RefCell<T>` | `T: Eq` | — | —（内部可变性） | `T: Clone` | `T: Default` | `T: Debug` | `T: Display` |
| `OnceCell<T>` | `T: Clone+Eq` | — | `T: Clone+Hash` | `T: Clone` | 是 | `T: Clone+Debug` | `T: Clone+Display` |

`Cell` 和 `RefCell` 刻意**省略了 `Hash`**——内部可变性会让包含的值（进而其哈希值）在插入与查找 `Map<Cell<T>, V>` 的间隙发生变化，从而破坏映射表的不变式。这与 Rust 中 `Cell<T>: !Hash` / `RefCell<T>: !Hash` 的策略相同。`OnceCell<T>` 是单次写入的：一旦 `set()` 成功，`Eq` 和 `Hash` 看到的将永远是同一个值，因此 `Hash–Eq` 不变式成立，`Map<OnceCell<T>, V>` 是健全的。

`Cell` / `OnceCell` 的 `Display` 会透明委托给内部值的 `Display`；这层包装对面向用户的渲染不可见。`RefCell` 的 `Display` 在没有活跃可变借用时行为相同，否则会回退到哨兵文本 `<borrowed>`（因为与可变借用并发地发出用于 `fmt` 的共享借用会违反动态借用检查；打印哨兵文本优于在格式化器机制内部直接 panic）。

线程安全的对应类型请参阅 [`sync`](/zh/docs/stdlib/sync)（`AtomicCell`、`Mutex`、`RwLock`、`OnceLock`）。

---

## Heap、Shared、Cow 与 Pin {#heap-shared-cow-pin}

| 类型 | 语义 |
|---|---|
| `Heap<T>` | 独占堆分配；受 CBGR 追踪 |
| `Shared<T>` | 原子引用计数；若 `T: Send + Sync` 则实现 `Send + Sync` |
| `Weak<T>` | 指向 `Shared<T>` 的非拥有型引用（用于打破引用环） |
| `Cow<T>` | 写时克隆（clone-on-write）—— 在调用 `.to_mut()` 前保持借用 `&T` |
| `Pin<T>` | 包装一个值并提供对其的共享访问 |
| `ManuallyDrop<T>` | 包装 `T` 以阻止自动调用析构函数（drop） |
| `MaybeUninit<T>` | 包装可能未初始化的内存；用于安全初始化 |

### `Heap<T>` {#heap}

一个 `Heap<T>` 拥有一处堆分配。按值传递该所有者会转移所有权。要借用其载荷，`as_ref()` 和 `as_mut()` 会将所有者中存储的代际（generation）和纪元（epoch）与分配头部进行比对，不匹配则会触发 panic。

**构造**

```verum
Heap.new(value: T) -> Heap<T>                          // 内存不足时 panic
Heap.new_default() -> Heap<T>                          // T: Default
Heap.new_zeroed() -> Heap<T>                           // 按全 0 位模式初始化
Heap.try_new(value: T) -> Result<Heap<T>, AllocError>  // 不触发 panic
```

`Heap.new_default()` 与 `Heap<T>` 的 `Default` 实现会分配由 `T.default()` 返回的值。记录类型可以通过其 `Default` 实现提供各自的初始字段值。

**解引用（受 CBGR 检查）**

```verum
h.as_ref() -> &T
h.as_mut() -> &mut T
*h            // 通过 Deref 协议隐式解引用 — 执行相同的 CBGR 检查
```

**取出或转移载荷**

```verum
h.into_inner() -> T
h.into_raw() -> &unsafe mut T
Heap.from_raw(p: &unsafe mut T) -> Heap<T>
h.leak() -> &mut T
```

`into_inner()` 将值移出并释放堆分配。`into_raw()` 使堆分配保持存活并将释放责任转移给调用方；要重新收回所有权，请在 `unsafe` 块中使用 `into_raw()` 返回的指针调用一次 `Heap.from_raw(p)`。`leak()` 消费所有者并返回一个可变引用；所有者离开作用域后，该分配依然保持存活。

**CBGR 自省**

使用以下方法检查所有者及其分配头部：

```verum
h.generation()         -> UInt32     // 构造时缓存的代际值
h.epoch()              -> UInt16     // 构造时缓存的纪元值
h.is_valid()           -> Bool       // gen 与 epoch 均与头部一致
h.is_allocated()       -> Bool       // header.generation != 0
h.is_freed()           -> Bool       // header.generation != h.generation
h.header_generation()  -> UInt32     // 以原子语义（Acquire）重读头部
h.current_epoch()      -> UInt16     // 从头部重读纪元
h.header_epoch()       -> UInt32     // current_epoch 的别名（UInt32 形态）
h.capabilities()       -> UInt16     // 头部能力位
h.header_size()        -> Int        // CBGR 头部字节大小 — 当前为 32
```

`generation()` 与 `epoch()` 读取所有者上存储的值；`header_generation()` 与 `current_epoch()` 则以 acquire 内存序从分配头部读取相应的值。

**协议实现**

| 协议 | 约束 | 行为 |
|---|---|---|
| `Deref` / `DerefMut` | 始终实现 | `*h` 调用 `as_ref` / `as_mut`（受 CBGR 检查） |
| `Drop` | 始终实现 | 销毁所拥有的载荷，随后释放其堆分配。 |
| `Clone` | `T: Clone` | `Heap.new((**self).clone())` —— 独立的堆分配 |
| `Debug` | `T: Debug` | 包装渲染为 `Heap(<inner>)` |
| `Display` | `T: Display` | 透明转发 —— 委托给 `T.fmt`，包装层不可见 |
| `Eq` | `T: Eq` | `**self == **other` |
| `Ord` | `T: Ord` | `(**self).cmp(&**other)` |
| `Hash` | `T: Hash` | `(**self).hash(hasher)` |
| `Default` | `T: Default` | `Heap.new_default()` |

### `Shared<T>` 与 `Weak<T>` {#shared-and-weak}

```verum
// `new` 是此处唯一的关联函数；其余均为方法。
Shared.new(value)       s.clone()          s.downgrade() -> Weak<T>
weak.upgrade() -> Maybe<Shared<T>>
s.strong_count() / s.weak_count()
```

对弱引用句柄进行值复制与显式调用 `clone()` 都会各自增加一个弱引用观察者。将该句柄存入记录也会为该记录赋予独立的观察者。在最后一个强所有者被丢弃后，现有观察者仍可被复制，且它们的 `upgrade()` 调用会返回 `Maybe.None`。

`Weak<T>` 具备基于身份的 **`Eq`** 与 **`Hash`**——当且仅当两个 `Weak<T>` 源自同一个 `Shared<T>` 分配（匹配的 `pointer + generation + epoch`）时，它们才判定为相等。这是弱引用句柄唯一健全的相等性定义：若要比较内部值，就需要先升级再解引用，但在比较中途如果有另一线程丢弃了最后一个 `Shared`，升级就可能失败，从而破坏传递性。基于身份的相等性让 `Map<Weak<T>, V>` 能够正常工作（用于打破循环的缓存、弱键观察者注册表等）。`Weak<T>` 的 `Debug` 输出渲染为 `Weak { gen: N, epoch: M, alive }` 或 `… dropped }`，以便在事后转储中不泄漏裸指针。

### `Cow<T>` {#cow}

```verum
let c: Cow<List<Int>> = Cow.Borrowed(&xs);
let owned: &mut List<Int> = c.to_mut();   // 若处于 Borrowed 状态则克隆
```

### `Pin<T>` {#pin}

`pin.set(value)` 要求 `T: Unpin`。它写入新值并返回旧值。调用方接管旧值的所有权，且当 `T` 为线性类型时必须消费它。调用 `pin.into_inner()` 会将内部值的所有权转移给调用方。

载荷内联存储在包装器中；移动包装器可能会改变载荷的地址。

### 裸指针辅助函数 {#raw-pointer-helpers}

```verum
ptr_read(p)        ptr_write(p, value)         // unsafe
drop_in_place(p)   forget(value)               // 内存泄漏
is_null(p)         null_ptr<T>()
ptr_offset(p, n)
```

### 协议实现 — Display 透明转发，Debug 保留包装 {#protocol-implementations-display-is-transparent-debug-is-wrapped}

`core.base.memory` 中的智能指针类型在 **Display** 与 **Debug** 之间刻意保持如下不对称性：

| 类型 | `Display<T>` | `Debug<T>` |
|---|---|---|
| `Heap<T: Display>` | `(**self).fmt(f)` —— 包装不可见 | `Heap(<inner>)` |
| `Shared<T: Display>` | `(**self).fmt(f)` —— 包装不可见 | `Shared(<inner>)` |
| `Cow<T: Clone + Display>` | `self.as_ref().fmt(f)` —— 不可见 | `Borrowed(<inner>)` / `Owned(<inner>)` |

**设计理由**：

  * `Display` 面向**用户端渲染**——`print(x)`、`f"…{x}…"`、网络协议错误正文、日志行。盒式指针在这一层概念上应当不可见：`print(Heap.new(42))` 应当输出 `42`，而不是 `Heap(42)`。

  * `Debug` 面向**结构化日志载荷**——`core.base.log.{trace,debug,info,warn,error}`、`f"…{x:?}…"`、类似 gdb 的转储、快照序列化器。在此处包装层**本身就是信息**：区分 `Heap("hello")` 与裸 `"hello"` 能够在故障分析时分辨出该值究竟是“堆上拥有”还是栈上值。

这种划分呼应了 Rust 中 `Display for Box<T>` 与 `Debug for Box<T>` 的约定，并与上文的 [Display + Debug + Eq 三元组契约](#the-display-debug-eq-triple-error-type-contract)保持一致——如今每个公开的标准库指针类型均提供 `Display + Debug + Eq + Hash + Clone + Default + Ord`（受内部类型的约束控制）。

完整的内存原语请参阅 [`mem`](/zh/docs/stdlib/mem)。

---

## `panic` 与断言 {#panic-and-assertions}

### 触发 Panic {#panicking}

```verum
panic("invariant violated") -> !
panic_at("oops", "src/foo.vr", 12, 4) -> !
abort() -> !            // 立即中止；不执行栈展开
exit(code) -> !
```

### 断言 {#assertions}

核心断言——始终启用，失败时触发 panic：

```verum
assert(cond, "message")
assert_eq(left, right, "message")     // T: Eq + Debug
assert_ne(left, right, "message")
assert_some(maybe, "expected Some")
assert_none(maybe, "expected None")
assert_ok(result, "expected Ok")
assert_err(result, "expected Err")
```

扩展断言（为高质量参考测试而引入——见 **[工具链 → 测试](/zh/docs/tooling/testing)**）：

```verum
// 带容差的浮点数比较 —— 请用它替代对 Float 类型值的 assert_eq；
// 在算术运算之后，直接的 IEEE-754 精确相等几乎从来不是你想要的。
assert_approx_eq(left: Float, right: Float, tolerance: Float = 1e-9, msg: Text)

// 闭区间检查：若 v < lo 或 v > hi 则失败。
assert_between<T: Ord>(v: T, lo: T, hi: T, msg: Text)

// 对 &List<T> 进行升序排序检查。O(n)。
assert_is_sorted<T: Ord>(list: &List<T>, msg: Text)

// 成员包含检查。O(n) 线性扫描。
assert_contains<T: Eq>(list: &List<T>, needle: &T, msg: Text)

// 期望闭包触发 panic。当且仅当它 panic 时成功；若闭包正常返回则断言失败。
// 基于 catch_unwind 实现。
assert_panics<T>(f: fn() -> T, msg: Text)
```

仅调试模式变体——在 release 构建中会被剥离：

```verum
debug_assert(cond, "msg")
debug_assert_eq(a, b, "msg")
debug_assert_ne(a, b, "msg")
```

### 标记函数 {#markers}

```verum
unreachable("dead branch") -> !
unreachable_unchecked("dead in release; UB hint") -> !
unimplemented("phase 2") -> !
todo("write me") -> !
```

### 捕获 Panic {#catch-panics}

```verum
catch_unwind(|| risky()) -> Result<T, PanicInfo>
resume_unwind(panic_info) -> !
```

当回调内部需要 `await` 异步工作时，请使用 `catch_unwind_async`。正常返回产出 `Result.Ok(value)`；若 panic 沿该回调栈展开，则会产出与同步操作相同的消息与源码位置。

```verum
mount core.base.panic.{catch_unwind_async, PanicInfo};

async fn sample() -> Int { 37 }

async fn checked_sample() -> Result<Int, PanicInfo> {
    catch_unwind_async(async || -> Int { sample().await }).await
}
```

### 编译期辅助宏 {#compile-time-helpers}

| | |
|---|---|
| `@file()` |  |
| `@line()` |  |
| `@column()` |  |
| `@function()` |  |
| `@module()` |  |
| `@current_location()` |  |

在启用栈展开的情况下，当回调触发 panic 时，`catch_unwind` 返回 `Result.Err(PanicInfo)`。对于由 `panic_at` 触发的 panic，`info.location()` 会以 `Maybe.Some` 返回记录的文件、行号与列号；对于 `panic(message)`，则返回 `Maybe.None`。`resume_unwind` 会保留原始消息与位置。

不安全函数 [`core.sys.init.set_panic_handler`](./sys.md#initialization) 用于注册一个在 panic 开始时运行一次的回调函数。它通过 `&SysInitPanicInfo` 接收消息、文件、行号与列号。编译器必须能够证明该调用以及对任何捕获值的清理均会在不挂起的情况下完成。默认处理器会将 panic 详情写入标准错误输出。

### `dbg` — 打印并透传 {#dbg-print-and-pass-through}

```verum
let total = dbg(items.iter().filter(|x| x.is_active()).count());
// stderr: [src/foo.vr:42] items.iter().filter(...).count() = 17
```

---

## `env` — 进程环境 {#env-process-environment}

### 命令行参数 {#cli-arguments}

`args()` 以 `List<Text>` 形式返回程序名称及其后的参数列表。在解释器中，索引 0 为输入文件路径；在原生可执行文件中，它是由操作系统提供的程序名。传入程序的空参数与字面量 `--` 各自占据一个位置。

`args_count()` 返回条目数量。`arg(i)` 以 `Maybe<Text>` 读取单个条目，索引越界时返回 `Maybe.None`。`args_os()` 以文本形式迭代相同的条目；在操作系统边界处，非法的 UTF-8 序列会使用标准替换字符解码。

### 环境变量 {#environment-variables}

```verum
var(key) -> Result<Text, VarError>
var_opt(key) -> Maybe<Text>
set_var(key, value)
remove_var(key)
vars() -> Vars                  // 遍历 (Text, Text) 的迭代器
vars_list() -> List<(Text, Text)>
```

`VarError` 为 `NotPresent | NotUnicode(List<Byte>)`。

`vars()` 会对进程环境拍摄一次快照。每对元素包含变量名及其值，包括空值或值内部包含的任意 `=` 字符。在调用之后所做的修改将对新创建的迭代器可见。

### 标准目录与路径 {#standard-locations}

```verum
home_dir() -> Maybe<Text>       // HOME 或 USERPROFILE
user() -> Maybe<Text>           // USER 或 USERNAME
path() -> Maybe<Text>           // PATH
shell() -> Maybe<Text>          // SHELL 或 COMSPEC
locale() -> Maybe<Text>         // LANG / LC_*
temp_dir() -> Text              // TMPDIR/TMP/TEMP 或 /tmp
```

### 平台信息 {#platform-info}

```verum
os_name() -> Text       // "macos"、"linux"、"windows"
arch() -> Text          // "aarch64"、"x86_64" 等
os_family() -> Text     // "unix" 或 "windows"
```

### 退出进程 {#exit}

```verum
exit(code) -> !
exit_success() -> !     // 0
exit_failure() -> !     // 1
```

### 路径工具 {#path-utilities}

```verum
split_paths(path_str) -> List<Text>   // 拆分 PATH 风格的字符串
```

---

## `Data` — 动态类型值 {#data-dynamic-typed-value}

当你确实无法预先得知数据结构（例如读取任意 JSON 配置）时，`Data` 就是类似 JSON 的动态类型值：

```verum
type Data is
    | Null
    | Bool(Bool)
    | Int(Int)
    | Float(Float)
    | Text(Text)
    | Array(List<Data>)
    | Object(Map<Text, Data>);
```

### 构造与解析 {#construction-parsing}

| | |
|---|---|
| `Data.null()` |  |
| `Data.from_int(42)` |  |
| `Data.from_text("hi")` |  |
| `Data.empty_object()` |  |
| `Data.empty_array()` |  |
| `parse_json(input) -> Result<Data, DataError>` |  |

### 类型谓词与访问器 {#type-predicates-and-accessors}

```verum
d.is_null()  d.is_bool()  d.is_int()  d.is_float()  d.is_text()
d.is_array()  d.is_object()  d.is_number()
d.as_bool()  d.as_int()  d.as_float()  d.as_text()
d.as_array()  d.as_object()
d.as_array_mut()  d.as_object_mut()
d.type_name() -> Text
```

### 对象与数组访问 {#object-and-array-access}

对象使用 `Text` 键，数组使用 `Int` 索引。方括号会选中存储的 `Data` 值，因此像 `root["items"][0]` 这样的表达式可以逐层追踪嵌套值。缺失的键、越界的索引或容器类型不匹配都会触发 panic。

在 macOS 上，原生代码在构造一个同时包含数组与第二个字段的 `Data` 对象时，可能在第一次查找之前就发生中止；而解释器能够正常构造并索引同一对象。

| 操作 | 结果 |
|---|---|
| `value.get(key)`、`value.at(index)` | 当槽位存在时，以 `Maybe.Some` 返回共享引用。 |
| `value.get_mut(key)`、`value.at_mut(index)` | 以 `Maybe.Some` 返回可变引用；通过它写入会更新容器。 |
| `value.keys()`、`value.values()` | 返回来自对象的可选键列表或值列表。 |

对于缺失的键、负数或越界索引，或非对应类型的容器，可选查找会返回 `Maybe.None`。包含 `Data.Null` 的槽位仍会返回 `Maybe.Some`。

### 合并与文本输出 {#merging-and-text-output}

`value.merge(&other)` 与 `value.deep_merge(&other)` 用于合并值。`value.to_json()` 渲染 JSON 文本，`value.to_json_pretty()` 则添加缩进。对象键和文本值会被加上引号并转义。`value.to_string()` 对文本值返回原始字符，对其他变体使用紧凑 JSON 形式。

### `DataError` {#dataerror}

```verum
type DataError is
    | TypeMismatch { expected: Text, actual: Text }
    | KeyNotFound { key: Text }
    | IndexOutOfBounds { index: Int, length: Int }
    | ParseError { message: Text }
    | InvalidCast { from: Text, to: Text };
```

对于具有固定模式的数据，请优先使用带有 `@derive(Serialize, Deserialize)` 的专用记录类型——见下文的 [`serde.vr`](#serialisation-serialize-deserialize)。

---

## 序列化 — `Serialize` / `Deserialize` {#serialisation-serialize-deserialize}

```verum
type Serialize is protocol {
    fn serialize<S: Serializer>(&self, s: &mut S) -> Result<S.Ok, S.Error>;
}
type Deserialize is protocol {
    fn deserialize<D: Deserializer>(d: &mut D) -> Result<Self, D.Error>;
}
```

具体格式由一对对偶协议 `Serializer` / `Deserializer` 的实现提供（每种格式各有一套：JSON、TOML、YAML 等）。大多数用户类型只需标注 `@derive(Serialize, Deserialize)`，再由外部 cog（例如 `toml` 或等效于 `serde_json` 的库）驱动格式序列化即可。

辅助构建器：

| | |
|---|---|
| `ListSerializer.serialize_element(&value)` |  |
| `MapSerializer.serialize_key(&k)` |  |
| `MapSerializer.serialize_value(&v)` |  |
| `RecordSerializer.new(serializer, field_count)` | 格式驱动在开始写入一条记录时借用其活动的序列化器。 |
| `RecordSerializer.serialize_field(name, &value)` | 写入字段名，随后要求该值将自身序列化到同一格式中。 |
| `RecordSerializer.end()` | 消费写入器并返回该格式 `serialize_none()` 的输出。 |

名称写入错误会在格式收到字段值之前中止该字段的写入；值序列化错误则在字段名写入之后返回给调用方。仅保存标量计数器的格式可以在字段写入成功或处理完字段错误后，对同一写入器调用 `end()` 收尾。如果格式保留了指向某个字段值的引用，则该值必须在格式使用它的整个期间保持存活。

`SerdeError` 是通用错误类型：构造器包括 `unexpected_type(expected, found)`、`missing_field(name)` 与 `unknown_field(name)`。

---

## `error` — 回溯栈与错误链 {#error-backtraces-and-chains}

`StackFrame` 暴露了函数名、文件名、行号与列号。通过 `frames()` 可以按从最内层到最外层的顺序读取 `Backtrace` 中的栈帧。

```verum
let frame = StackFrame.new("parse", "config.vr", 7, 3);
assert_eq(frame.function, "parse");
assert_eq(frame.line, 7);
```

| 方法 | 结果 |
|---|---|
| `Backtrace.capture()` | 在解释器中捕获当前 VBC 调用栈；原生代码返回空回溯栈。 |
| `Backtrace.from_frames(frames)` | 按顺序保留所提供的栈帧。 |
| `bt.frames()` | 借用栈帧列表。 |
| `bt.is_empty()`、`bt.len()` | 分别报告列表是否为空以及包含多少个栈帧。 |

### `ErrorProtocol` {#errorprotocol}

```verum
type ErrorProtocol is protocol extends ErrorSource {
    fn message(&self) -> Text;
    fn backtrace(&self) -> Maybe<Backtrace>;
}
```

### 错误链渲染 {#chain-rendering}

`format_error_chain(&error)` 返回第一条描述信息，随后对每个错误源附加一行以 `caused by: ` 开头的文本。`ErrorChain.new(&error)` 按相同顺序产出这些描述；每次调用 `next()` 前进到下一个起因，一旦迭代器返回 `Maybe.None`，后续调用将始终返回 `Maybe.None`。

```verum
match result {
    Result.Err(e) => eprint(format_error_chain(&e)),
    Result.Ok(_)  => (),
}
```

---

## `log` — 结构化日志协议 {#log-structured-logging-protocol}

```verum
type LogLevel is Trace | Debug | Info | Warn | Error;

context type Logger is protocol {
    fn log(&self, level: LogLevel, message: &Text);
    fn is_enabled(&self, level: LogLevel) -> Bool;
};

type LogRecord is {
    level: LogLevel,
    message: Text,
    fields: List<(Text, Text)>,
    module_path: Maybe<Text>,
    file: Maybe<Text>,
    line: Maybe<Int>,
};

type LogRecordBuilder is { /* opaque */ };
```

### 级别构造函数（自由函数） {#level-constructors-free-functions}

适用于更偏好自由函数风格而非 `LogLevel.Trace` 的 `mount` 导入场景：

```verum
mount core.base.log.{
    LogLevel, LogRecord, LogRecordBuilder,
    level_trace, level_debug, level_info, level_warn, level_error,
};

let l: LogLevel = level_warn();
```

`LogLevel` 本身实现了 `Eq`、`Ord`、`Clone`、`Copy`、`Hash`、`Display`、`Debug` 与 `Default`（默认为 `Info`）；`severity()` → `0..4` 与 `name()` → `"TRACE".."ERROR"` 是最常用的访问器。

### `LogRecord` 构造 {#logrecord-construction}

*可链式调用的构建器方法（每次返回一个新记录）：*

| | |
|---|---|
| `LogRecord.new(level, message, fields)` | 规范的三参数形式 |
| `LogRecord.simple(level, message)` | 快捷形式，`fields = []` |
| `rec.with_field(key, value)` |  |
| `rec.with_module_path(path)` |  |
| `rec.with_file(file)` |  |
| `rec.with_line(line)` |  |

### `LogRecordBuilder` — 命令式构建器 {#logrecordbuilder-imperative-builder}

适用于需要跨控制流路径组装记录的场景（例如在最终定稿前按条件附加字段）：

```verum
let rec = LogRecordBuilder.new()
    .level(level_warn())
    .message("disk full".to_text())
    .field("disk".to_text(),    "/var".to_text())
    .field("free_gb".to_text(), "0".to_text())
    .module_path("daemon::disk".to_text())
    .file("disk.vr".to_text())
    .line(142)
    .build();
```

默认值：`Info` / 空消息 / 无字段 / 无源码位置。

### 通过提供者记录日志 {#logging-with-a-provider}

`trace`、`debug`、`info`、`warn` 与 `error` 会将日志级别与消息转发给当前作用域中的日志记录器。在使用这些操作的函数上声明 `using [Logger]`，并通过 `provide` 提供后端实现。

```verum
mount core.base.log.{Logger, NullLogger, info};

fn announce(message: &Text) using [Logger] {
    info(message);
}

fn main() {
    provide Logger = NullLogger.new() in {
        announce(&"ready");
    }
}
```

`NullLogger` 会丢弃所有消息。若要提供应用级后端，请为其类型实现 `Logger.log` 与 `Logger.is_enabled`。嵌套的 `provide Logger` 会在该块内选中内层后端，并在块结束时恢复外层后端。[上下文提供者](./context.md)

---

## `coinductive` — 生产性与互模拟分析 {#coinductive-productivity-bisimulation-analysis}

使用 `corec_call` 记录一次共递归调用及其守卫深度（guard depth）；`check_productivity` 会报告未受守卫保护的调用名称。若要表示可观测行为，请使用 `trace` 从带标签的观测值构建观测轨迹。

`bisimilar_up_to(left, right, depth)` 按顺序比较标签与载荷。`Distinct.divergence_at` 是首个出现差异的观测值的从零开始索引，包括仅在一侧存在的观测值。`Bisimilar.observed_depth` 统计在请求边界内达成一致的观测数量；边界为 0 时不会检查任何一条轨迹。

```verum
module cog;
mount core.base.coinductive.{BisimulationResult, bisimilar_up_to, observation, trace};

fn probe_first_difference() -> Int {
    let left = trace([observation("read", "a"), observation("read", "b")]);
    let right = trace([observation("read", "z")]);
    match bisimilar_up_to(left, right, 2) {
        BisimulationResult.Distinct { divergence_at } => divergence_at + 1,
        BisimulationResult.Bisimilar { .. } => 0,
    }
}

fn main() { assert(probe_first_difference() == 1); }
```

---

## 原始类型方法（`primitives.vr`） {#primitive-methods-primitives-vr}

内置数值与字符类型上的固有方法。此处列出精选要点——完整清单请参阅源码。

对于有符号与无符号整数接收者，`x.min(y)` 与 `x.max(y)` 使用接收者的整数序选出较小或较大的操作数。当 `lo <= hi` 时，`x.clamp(lo, hi)` 在低于区间时返回 `lo`、高于区间时返回 `hi`、在区间内时返回 `x`。这三个方法均保留完整的整数位宽，包括 `Int128` 与 `UInt128`。

数值的 `value.format_width(width, fill)` 渲染默认十进制文本并在左侧填充指定字符。负号计入宽度。例如，宽度为 4、填充字符为 `.` 时，`-7` 会渲染为 `..-7`；当宽度小于或等于数字文本长度时，会完整保留每一位数字。

数值方法 `to_ne_bytes` 与 `from_ne_bytes` 使用编译目标的字节序。每个值占用其完整的存储位宽。例如，`Int` 产出 8 元素的 `List<Byte>`，`UInt128` 产出 16 元素的 `List<Byte>`；这些列表拥有独立所有权且可变。`Int32`、`UInt32` 与浮点类型使用定长字节数组。`ISize` 与 `USize` 使用长度与目标指针字节宽度一致的 `List<Byte>`。传入 `from_ne_bytes` 的列表必须精确包含接收者类型所需的字节数。

### `Int`（64 位有符号整数） {#int-64-bit-signed}

```
常量:         Int.MIN  Int.MAX  Int.BITS
谓词:         is_positive, is_negative, is_zero, is_power_of_two
算术:         abs, signum, pow(n), min, max, clamp
检查运算:     checked_add, checked_sub, checked_mul, checked_div, ...
回绕运算:     wrapping_add, wrapping_sub, wrapping_mul, ...
饱和运算:     saturating_add, saturating_sub, saturating_mul
溢出运算:     overflowing_add (-> (T, Bool)), ...
位操作:       leading_zeros, trailing_zeros, count_ones, count_zeros,
              swap_bytes, reverse_bits, rotate_left, rotate_right
字节序:       to_le_bytes, to_be_bytes, from_le_bytes, from_be_bytes
转换:         to_float, to_binary, to_hex, to_octal, to_text, parse_int
欧几里得除法: div_euclid, rem_euclid
范围与对数:   in_range, ilog2, ilog10, abs_diff
```

当需要确保绝对值大小对每一个 `Int` 都能容纳时，请使用 `n.unsigned_abs()`。它的 `UInt64` 结果会将 `Int.MIN` 的绝对值精确表示为 `9223372036854775808_u64`。

### `Float`（64 位浮点数） {#float-64-bit}

```
常量:         Float.MIN  Float.MAX  Float.MIN_POSITIVE  Float.NAN
              Float.INFINITY  Float.NEG_INFINITY
分类:         is_nan, is_infinite, is_finite, is_normal,
              is_sign_positive, is_sign_negative
算术:         abs, signum, trunc, fract, round, ceil, floor,
              sqrt, cbrt, pow(n), exp, log, log10, log2
三角函数:     sin, cos, tan, asin, acos, atan, atan2
双曲函数:     sinh, cosh, tanh, asinh, acosh, atanh
运算:         min, max, clamp, copysign, fma, hypot
转换:         to_int, to_bits, from_bits, to_string, parse_float
```

`Float32` 采用 IEEE 754 binary32 精度。从 `Float` 进行的类型转换、`f32` 字面量以及赋值给 `Float32` 绑定的字面量都会舍入到该精度。例如，`16777217.0 as Float32` 扩展回 `Float` 后为 `16777216.0`。`Float32.to_bits()` 返回 `UInt32`；`1.0f32` 的编码为 `0x3f800000`，而 `1e-40` 在 binary32 中属于次正规数（subnormal）。

### `Bool` {#bool}

```
.count()                // 切片中 `true` 的计数（扩展惯用法）
.to_int()               // 0 或 1
.to_text()              // "true" / "false"
parse_bool(text)
```

### `Char` {#char}

```
分类:     is_alphabetic, is_numeric, is_whitespace, is_control,
          is_uppercase, is_lowercase
大小写:   to_uppercase, to_lowercase
编码:     encode_utf8, escape_debug
常量:     Char.MIN  Char.MAX  Char.UNICODE_LIMIT
```

### `Byte` {#byte}

```
is_ascii, is_ascii_digit, is_ascii_alphabetic, is_ascii_whitespace
to_int, to_char, to_text
Byte.from_int(n)
```

---

## 标识符与版本控制 {#ids-and-versioning}

### `uuid` — RFC 4122 / 9562 {#uuid-rfc-4122-9562}

```verum
let v4 = Uuid.new_v4();                // 122 位随机位
let v7 = Uuid.new_v7();                // 48 位 Unix 毫秒时间戳 + 74 位随机位
let text: Text = v7.to_text();
let back = Uuid.parse(&text)?;
```

v7 是按时间排序的——字典序排序与时间顺序一致，非常适合用作数据库主键（可避免 B 树碎片化）。其 48 位时间戳前缀来自 `core.time.system_time.SystemTime.now().timestamp_millis()`（挂钟时间，Unix 上为 `clock_gettime(CLOCK_REALTIME)`）；其余 74 位随机位通过 `core.sys.common.random_bytes` 取自平台密码学安全伪随机数生成器（CSPRNG）。

### `snowflake` — Twitter 64 位 ID {#snowflake-twitter-64-bit-ids}

```verum
let mut gen = Snowflake.new(DEFAULT_EPOCH_MS, worker_id)?;
let id: UInt64 = gen.next_id()?;

// 拆解。
let parts = snowflake.parse(id, DEFAULT_EPOCH_MS);
// { timestamp_ms, worker_id, sequence }
```

位布局：`[ 0 | 41 位 unix-ms | 10 位 worker | 12 位 seq ]`。在同一 worker 内单调递增；生成器会显式抛出两种不同的时钟回拨错误，从而确保非单调的挂钟绝不会静默生成非单调的 ID：

- `ClockRegressed(delta_ms)` —— 挂钟相对于该生成器上一次发出的 ID 发生了向后回拨。
- `ClockBeforeEpoch(delta_ms)` —— 挂钟**早于**配置的纪元时间（例如未设置 RTC 的嵌入式系统读取到 1970 年而配置了 2010 年的 Twitter 纪元，或者使用了未来纪元的测试）。在修复之前，底层的减法会在 `UInt64` 上静默下溢，随后的移位运算会生成损坏且不可排序的 ID，却不报任何错误。

挂钟数据源为 `core.time.system_time.SystemTime.now().timestamp_millis()`——Linux/macOS 上为 `clock_gettime(CLOCK_REALTIME)`，Windows 上为 `GetSystemTimePreciseAsFileTime`。

每个 worker 的吞吐上限为每秒 400 万个 ID（12 位序列号每毫秒归零重计）。

跨系统互操作应选用 UUID v4/v7；需要显式 worker 分片的紧凑数据库主键则选用 Snowflake。

### `nanoid` — URL 安全短 ID {#nanoid-url-safe-short-ids}

```verum
let id = nanoid.generate();                                 // 21 个字符 ≈ 126 位
let short = nanoid.generate_len(10);
let hex = nanoid.generate_with_alphabet(b"0123456789abcdef", 16);
```

与 JS/Go/Rust/Python 的 `nanoid` 库逐字节精确兼容。通过在覆盖字母表的最小 2 的幂掩码上执行拒绝采样（rejection sampling），消除了取模偏差。默认长度下的生日碰撞概率约为每 2.4 × 10¹⁸ 个 ID 发生一次。

### `semver` — 语义化版本 2.0.0 {#semver-semantic-versioning-2-0-0}

```verum
let v = semver.parse(&Text.from("1.0.0-beta.1+build.5"))?;
// v.major = 1, v.pre_release = ["beta", "1"], v.build_meta = ["build", "5"]

let a = semver.parse(&Text.from("1.0.0-alpha"))?;
let b = semver.parse(&Text.from("1.0.0"))?;
assert(semver.cmp(&a, &b) < 0);      // 正式版 > 预发布版（§11.3）
```

严格的 §9 解析器——拒绝数值标识符中的前导零。完整的 §11 全序关系：主版本/次版本/修订号 → 预发布版对比正式版 → 纯数字 < 字母数字 → 当公共前缀相同时，标识符更少者 < 更多者。构建元数据在优先级比较中予以忽略（§10）。

### `glob` — Shell 风格模式匹配 {#glob-shell-style-pattern-matching}

```verum
glob.matches("src/**/*.rs", "src/foo/bar.rs")    // true
glob.matches("*.rs", "src/lib.rs")               // false — * 不跨越 /

let pat = glob.compile("target/**")?;
pat.matches_path("target/debug/verum")           // true
```

| 形式 | 匹配规则 |
| ---- | ------- |
| `*` | 非分隔符字符序列 |
| `**` | 任意数量的路径段 |
| `?` | 单个非分隔符字符 |
| `[abc]` / `[a-z]` / `[!abc]` | 字符类 / 范围 / 取反字符类 |
| `\c` | 字面字符 `c` |

`**` 遵循 `fnmatch(FNM_PATHNAME \| FNM_LEADING_DIR)`——即 Bazel / Cargo / Jest / `.gitignore` 所采用的约定。

---

## 另请参阅 {#see-also}

- **[collections](/zh/docs/stdlib/collections)** —— `List`、`Map`、`Set`、`Deque`、`BinaryHeap`、`BTreeMap`、`BTreeSet`。
- **[text](/zh/docs/stdlib/text)** —— `Text`（UTF-8 字符串）、`Char`、格式化器、正则表达式、带标签字面量。
- **[mem](/zh/docs/stdlib/mem)** —— CBGR 分配器及 `Heap` / `Shared` 的底层实现。
- **[sync](/zh/docs/stdlib/sync)** —— `Cell` 的线程安全对应类型、原子类型、`Mutex`、`RwLock`。
- **[语言 → 模式匹配](/zh/docs/language/patterns)** —— 与 `Maybe` / `Result` 配合使用的模式语法。
- **[语言 → 错误处理](/zh/docs/language/error-handling)** —— `Result`/`Maybe`/`?`/`throws`/`try`/`recover`。
