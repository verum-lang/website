---
sidebar_position: 10
title: id — 唯一标识符
description: UUID、ULID、NanoID 与 Snowflake。它们并非语言原语 —— 而是需要读取时钟并获取熵源。
status: partial
locale: "zh"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/zh/docs/stdlib/id"
---

# `core.id` — 唯一标识符 {#core-id-unique-identifiers}

用于生成不得发生碰撞的标识符的生成器。

它们曾位于 `core/base/` 下，直到标准库的分层定律（ring law）指出了其中的问题：`base` 属于 Ring 0，即语言自身的基础词汇，而这些模块需要挂载导入 `core.time.system_time`（Ring 2）。`core.base.snowflake` 当时等于宣称 Snowflake ID 是语言本身与 `Maybe`、`Result` 并列的原语——其实并不是，它只是时间戳、机器 ID 与序列号的组合。

| 模块 | 形态 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 按字典序可排序、带时间戳前缀（Crockford Base32） |
| `core.id.nanoid` | 短小、URL 安全、纯熵生成 —— 21 个字符、126 位 |
| `core.id.snowflake` | 64 位：时间戳 + 机器标识 + 序列号 |

## NanoID 字母表 {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` 接受最多包含 256 个符号的 UTF-8 字节切片。每次采样的符号是一个完整的 Unicode 标量。若字母表为 `é` 且请求长度为 4，则结果为 `éééé`。格式错误或超出长度限制的字母表会在生成器请求熵之前触发 panic。空字母表或非正数的请求长度会返回空文本。

## ULID 文本格式 {#ulid-text-format}

`Ulid.parse` 与 `parse` 读取相同的 26 个 Crockford Base32 数字字符。两者均接受小写输入，以及将 I 和 L 作为 1、将 O 作为 0 的别名。首个字符必须解码为 0 到 7；更大的值会返回 `UlidError.Overflow`。格式化器按网络字节序输出大写字符，前段为时间戳，后接全部 10 个熵字节。[ULID 规范](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID 排序 {#uuid-ordering}

`Uuid` 实现了 `Clone`、`Eq` 和 `Ord`。比较会按字典序逐个检查 16 个网络序字节。例如，`7fffffff-ffff-ffff-ffff-ffffffffffff` 排在 `80000000-0000-0000-0000-000000000000` 之前。当在 MySQL GTID 集合中用 UUID 标识源时，也适用同样的顺序。

## Snowflake 解码 {#snowflake-decoding}

`parse(id, epoch_ms)` 将 64 位 Snowflake 标识符解码为字段私有的 `SnowflakeParts` 值。调用方通过公开的只读访问器 `parts.timestamp_ms()`、`parts.worker_id()` 和 `parts.sequence()` 读取解码后的各个组成部分；直接读取或修改字段会在可见性检查中失败（`E202`）。`SnowflakeParts` 实现了 `PartialEq`、`Eq` 和 `Debug`。

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## 标识符不是密钥 {#an-identifier-is-not-a-secret}

这四种标识符都从 [`core.random.secure`](/zh/docs/stdlib/random) 获取随机性，因此熵源本身是可靠的。但这只是生成器的性质，而不是格式的性质：`ulid` 和 `snowflake` 按设计嵌入了时间戳，会向任何持有它们的人暴露创建时间。如果你需要观察者无法关联的值，`nanoid` 不携带任何结构信息 —— 或者也可以自行提取随机字节。

这些都不是哈希函数。用于内容寻址请参阅 [`core.hash.crypto`](/zh/docs/stdlib/hash)；用于带密钥的认证标签请参阅 [`core.mac`](/zh/docs/stdlib/mac)。

## 各模块状态 {#per-module-status}

| 文件 | 状态 | 详情 |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) —— `Uuid.parse` 和 `Uuid.from_bytes` 已稳定。 |
| `ulid.vr` | **partial** | `Ulid.new()`、`Ulid.now()` 和 `generate()` 读取系统时钟与 10 字节操作系统熵。熵源失败会中止生成。解释器支持生成、格式化、解析以及按组件显式构造。`Ulid.from_parts` 中定长数组参数的原生编译需要对其参数存储提供支持。[ULID 一致性测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID 测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) 覆盖了默认的 URL 安全字母表和长度。自定义生成器会校验其 UTF-8 字母表，并在每个输出位置采样一个字符。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) —— 单元测试、属性测试、集成测试与回归测试套件在解释器和原生 AOT 下均全部通过。覆盖范围包括 `Snowflake.new` 校验、布局常量、`SnowflakeError` 变体及其相等性、解析后再构建的恒等性，以及 `SnowflakeParts` 的只读访问器与相等性。 |
