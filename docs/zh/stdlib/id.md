---
sidebar_position: 10
title: id — 唯一标识符
description: "UUID（v4 与 v7）、ULID、NanoID 以及 64 位 Snowflake 标识符生成器、解析器与选型指南。"
status: partial
status_detail: "UUID、ULID、NanoID 与 Snowflake 的解析、布局、协议实现（Eq/Ord/Clone/Display/Debug）及生成器测试套件在 core-tests/base/{uuid,ulid,nanoid,snowflake} 与全部 core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} 套件中具备 partial 解释器覆盖；原生 AOT 一致性仍在持续跟进中。"
locale: "zh"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/zh/docs/stdlib/id"
---

# `core.id` — 唯一标识符 {#core-id-unique-identifiers}

`core.id` 在 **Ring 2（data）** 提供了四种标识符生成器：RFC 9562 UUID（`uuid`）、Crockford Base32 ULID（`ulid`）、URL 安全 NanoID（`nanoid`）以及 64 位 Snowflake ID（`snowflake`）。

`core.id` **没有根目录重导出** —— 请始终从具体子模块（`core.id.uuid`、`core.id.ulid`、`core.id.nanoid` 或 `core.id.snowflake`）显式挂载导入。

## 选择标识符格式 {#choosing-an-identifier-format}

| 模块 | 位数 | 规范文本格式 | 时间有序 | 熵源 | 协调需求 | 最适用场景 |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 位 | 36 个字符（`8-4-4-4-12` 十六进制） | 否 | 操作系统 CSPRNG（122 位） | 无 | 需要隐藏创建时间的跨系统互操作场景。 |
| `core.id.uuid` (v7) | 128 位 | 36 个字符（`8-4-4-4-12` 十六进制） | 是（毫秒 + 12 位原子计数器） | 操作系统 CSPRNG（62 位） | 无 | 关系型数据库主键（B 树局部性）与 RFC 9562 互操作。 |
| `core.id.ulid` | 128 位 | 26 个字符（Crockford Base32） | 是（48 位毫秒） | 操作系统 CSPRNG（80 位） | 无 | 紧凑、URL 安全、便于复制粘贴的时间有序键。 |
| `core.id.nanoid` | 可配置（默认约 126 位） | 21 个字符（默认 `A-Za-z0-9_-`） | 否 | 操作系统 CSPRNG（拒绝采样） | 无 | 短 URL 别名、公共资源令牌、自定义字母表。 |
| `core.id.snowflake` | 64 位 | 无符号 64 位整数 | 是（41 位毫秒 + 12 位序列号） | **无**（时钟 + worker + 序列号） | 每个节点唯一的 `worker_id`（`0..=1023`） | 分片集群中紧凑的 8 字节整数主键与分区键。 |

## 快速开始 {#quick-start}

生成单调递增的 RFC 9562 UUIDv7 标识符并往返转换规范文本表示，同时使用确定性 Crockford Base32 ULID：

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — RFC 9562 UUID {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` 用于生成、格式化、解析与排序 128 位 UUID。`Uuid` 私有存储两个 64 位半字，并实现了 `Clone`、`PartialEq`、`Eq`、`Ord`（按 16 个大端网络字节序字节进行字典序排序）、`Display`（规范的小写 `8-4-4-4-12` 十六进制格式）与 `Debug`。

- **版本 4（`Uuid.new_v4` / `v4`）：** 122 位操作系统 CSPRNG 熵加上 RFC 9562 版本位（`0b0100`）与变体位（`0b10`）。
- **版本 7（`Uuid.new_v7` / `v7`）：** 48 位 Unix 毫秒时间戳（来自 `SystemTime.now()`）、4 位版本位（`0b0111`）、**12 位进程级原子单调计数器**（`rand_a`，依据 RFC 9562 §6.2 方法 1）、2 位变体位（`0b10`）以及 62 位 CSPRNG 随机位（`rand_b`）。同一毫秒内签发的 ID 保持签发顺序；若挂钟发生回拨，存储的毫秒值保持不变并递增计数器，直至时钟追上为止。若单毫秒内请求超过 4,096 个 v7 ID，生成器会重读时钟并等待下一毫秒，而不会消耗 `rand_b` 位。

### UUID API 参考 {#uuid-api-reference}

| 项 | 签名 | 说明 |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | 使用 `core.sys.common.random_bytes` 生成随机 v4 UUID。 |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | 生成时间有序且毫秒内单调递增的 v7 UUID。 |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | 返回全零空 UUID（`00000000-0000-0000-0000-000000000000`，RFC 9562 §5.9）。 |
| `Uuid.max` / `max` | `fn max() -> Uuid` | 返回全一最大 UUID（`ffffffff-ffff-ffff-ffff-ffffffffffff`，RFC 9562 §5.10）。 |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | 检查全部 128 位是否全为零（`nil`）或全为一（`max`）。 |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | 从 16 个大端字节构造。 |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | 解析规范的 36 字符带连字符十六进制字符串（大写或小写均可）。要求在字节偏移 8、13、18 与 23 处出现 `-`。 |
| `Uuid.version` | `fn version(&self) -> Int` | 提取 4 位版本半字节（`0..=15`；v4 为 `4`，v7 为 `7`）。 |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 序列化为 16 个大端字节。 |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | 格式化为规范的小写带连字符 `8-4-4-4-12` 十六进制字符串。 |
| `UuidError` | `{ position: Int, message: Text }`（私有字段） | 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq` 的解析错误。 |

### UUID 示例 {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // 字典序字节排序：0x7f... 排在 0x80... 之前
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULID {#core-id-ulid-crockford-base32-ulids}

ULID 将一个 48 位 Unix 毫秒时间戳以及随后的 80 位操作系统 CSPRNG 随机数打包进 128 位中，渲染为 26 个大写 Crockford Base32 字符（`0-9`、`A-Z`，排除 `I`、`L`、`O`、`U`）。

`Ulid.parse` 与 `parse` 接受不区分大小写的 Crockford Base32 输入，并将别名 `I`/`L` 映射为 `1`、`O` 映射为 `0`。首字符必须解码为 `0..=7`；依据 [ULID 规范](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)，`8..=31` 会超出 128 位范围并返回 `UlidError.Overflow`。

### ULID API 参考 {#ulid-api-reference}

| 项 | 签名 | 说明 |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | 规范的 32 字节 Crockford Base32 字母表。 |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | 基于 `SystemTime.now()` 与 10 个操作系统 CSPRNG 字节生成全新的 ULID。 |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | 解码 26 字符的 Crockford Base32 字符串。 |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | 从显式的 48 位时间戳与 10 字节随机载荷构造。若 `timestamp_ms > 0xFFFFFFFFFFFF_u64` 则触发 panic。 |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | 确定性测试构造器，将 `rand_seed` 的 8 个小端字节写入前 8 个随机字节（最后 2 字节置零）。 |
| `from_parts` *(自由函数)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | `Ulid.from_parts_seeded` 的自由函数别名（负输入钳制为 `0_u64`）。 |
| `Ulid.nil` | `fn nil() -> Ulid` | 返回全零空 ULID（`00000000000000000000000000`）。 |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | 当且仅当全部 128 位均为零时返回 `true`。 |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | 从 16 个大端字节（6 字节时间戳 + 10 字节随机数）构造。 |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 序列化为 16 个大端字节。 |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | 提取 48 位 Unix 毫秒时间戳。 |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | 格式化为 26 个大写 Crockford Base32 字符（亦由 `Display` 使用）。 |
| `UlidError` | `InvalidLength(Int)` 或 `InvalidCharacter(Byte)` 或 `Overflow` | 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq` 的解析错误。 |

`Ulid` 实现了 `Clone`、`PartialEq`、`Eq`、`Ord`（与 Crockford Base32 匹配的 128 位大端字典序）、`Display` 与 `Debug`。

:::caution{title="Ulid.from_parts 与自由函数 from_parts"}
静态方法 `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` 接收显式的 10 字节随机数组，而自由函数 `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` 则转发给 `Ulid.from_parts_seeded`。
:::

### ULID 示例 {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // 通过带种子的自由函数构造确定性测试夹具：
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — 紧凑 URL 安全 ID {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` 使用基于操作系统 CSPRNG 字节（`core.sys.common.random_bytes`）的无偏 2 的幂位掩码拒绝采样生成短随机字符串。默认的 21 字符 URL 安全字母表（`A-Z`、`a-z`、`0-9`、`_`、`-`）提供 126 位熵。

### NanoID API 参考 {#nanoid-api-reference}

| 项 | 签名 | 说明 |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | 默认长度（在 64 个符号上取 21 个字符 = 126 位）。 |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | 默认 URL 安全字母表（`A-Za-z0-9_-`）。 |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | 指向 `NANOID_ALPHABET` 的引用别名。 |
| `generate` | `fn generate() -> Text` | 生成一个 21 字符的 URL 安全 ID。 |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | 生成一个 `n` 字符的 URL 安全 ID。 |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | 从最多包含 256 个标量（至多 1024 原始字节）的 UTF-8 `alphabet` 中均匀采样 `n` 个 Unicode 标量。 |

**字母表校验规则：**

- 空 `alphabet` 或 `n <= 0` 直接返回空 `Text`，不请求熵源。
- 非法 UTF-8、原始字节长度超过 `1024` 或 Unicode 标量数超过 `256` 会在请求熵源前触发 panic。
- 每次采样的位置输出一个完整的 Unicode 标量；例如，`generate_with_alphabet("é".as_bytes(), 4)` 返回 `"éééé"`。

### NanoID 示例 {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64 位时间有序 ID {#core-id-snowflake-64-bit-time-ordered-ids}

Snowflake ID **不使用随机熵**，而是将三个无符号字段打包进一个正的 64 位整数：

```text
bit 63      : 0（按有符号 Int64 读取时始终非负）
bits 62..22 : 自配置的 epoch_ms 起的 41 位毫秒偏移（约 69.7 年）
bits 21..12 : 10 位 worker_id（0..=1023）
bits 11..0  : 12 位每毫秒序列号（0..=4095）
```

若系统时钟发生回拨（`now_ms < last_ts_ms`），`next_id` 会返回 `SnowflakeError.ClockRegressed(delta_ms)`，而不会发出非单调的 ID。若系统时钟早于配置的纪元（`now_ms < epoch_ms`），`next_id` 会返回 `SnowflakeError.ClockBeforeEpoch(delta_ms)`。当同一毫秒内的全部 4,096 个序列槽位耗尽时，`next_id` 会忙等待直至下一毫秒到来。

### Snowflake API 参考 {#snowflake-api-reference}

| 项 | 签名 / 值 | 说明 |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12`（`Int`） | worker ID 与序列号字段的位宽。 |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64`（`UInt64`） | worker ID 与每毫秒序列号的闭区间上界。 |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64`（`UInt64`） | 64 位 ID 内的位移偏移量。 |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | 默认 Twitter 纪元（`2010-11-04T01:42:54.657Z`）。 |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | 使用自定义纪元构造生成器；拒绝 `worker_id > 1023`。 |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | 使用 `DEFAULT_EPOCH_MS` 构造。 |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | 发出下一个严格递增的 64 位 ID。 |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | 读取生成器绑定的 worker ID 或纪元时间。 |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | 将 64 位 ID 拆解为时间戳、worker ID 与序列号。 |
| `SnowflakeParts` | `timestamp_ms()`、`worker_id()`、`sequence()`（`-> UInt64`） | 只读解码视图（私有字段；实现 `PartialEq`、`Eq`、`Debug`）。 |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` 或 `ClockRegressed(UInt64)` 或 `ClockBeforeEpoch(UInt64)` | 实现了 `Display`、`Debug`、`PartialEq` 与 `Eq` 的错误类型。 |

### Snowflake 示例 {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## 安全边界：标识符不是秘密 {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="熵源与信息泄漏"}
- `uuid`、`ulid` 与 `nanoid` 直接通过 `core.sys.common.random_bytes` 从操作系统 CSPRNG 获取随机字节；若内核熵不可用则会直接 **panic**，而不会产出零熵标识符。
- `snowflake` **不抽取任何随机熵** —— 其输出完全由挂钟时间、worker ID 与序列号决定。
- `uuid` v7、`ulid` 与 `snowflake` 按设计内嵌创建时间戳；任何持有该 ID 的人都可以读取其签发时间（对于 `snowflake`，还可以推断 worker 拓扑与签发速率）。
- 切勿将任何 `core.id` 格式用作密码学密钥、MAC 或密码重置密钥。秘密材料请使用 [`core.random.secure`](/zh/docs/stdlib/random)，内容寻址请使用 [`core.hash`](/zh/docs/stdlib/hash)，消息认证标签请使用 [`core.mac`](/zh/docs/stdlib/mac)。
:::

## 子模块状态 {#per-module-status}

| 文件 | 状态 | 备注 |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) 与 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — 解释器下已覆盖 `Uuid.parse`、`from_bytes`/`to_bytes`、`nil`/`max`、`Display`/`Debug`、排序与 v4/v7 生成。 |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) 与 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — 解释器覆盖生成、格式化、解析、`nil`/`from_bytes`/`to_bytes` 以及 `Clone`/`Eq`/`Ord`/`Display`/`Debug`；定长数组参数的原生 AOT 一致性仍在持续跟进中。 |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — 覆盖默认 URL 安全字母表、自定义长度以及 UTF-8 字母表校验。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — 单元、属性、集成与回归测试套件覆盖了 `Snowflake.new` 校验、布局常量、`SnowflakeError`、解析/构建恒等式以及 `SnowflakeParts` 访问器。 |

## 另请参阅 {#see-also}

- [`core.random`](/zh/docs/stdlib/random) —— 操作系统 CSPRNG 字节（`secure`）与可复现 PRNG（`deterministic`）。
- [`core.hash`](/zh/docs/stdlib/hash) —— 用于内容寻址的密码学哈希与快速哈希。
- [`core.mac`](/zh/docs/stdlib/mac) —— 带密钥的消息认证码。
- [`core.time`](/zh/docs/stdlib/time) —— 挂钟 `SystemTime` 与单调 `Instant`。
