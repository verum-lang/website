---
sidebar_position: 10
title: id — 唯一标识符
description: UUID、ULID、NanoID 与 Snowflake。它们并非语言原语——它们需要读取时钟并提取熵。
locale: "zh"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/zh/docs/stdlib/id"
---

# `core.id` — 唯一标识符 {#core-id-unique-identifiers}

用于生成不可冲突的标识符的生成器。

它们曾位于 `core/base/` 中，直到标准库的分环规则评估了其影响：`base` 属于第 0 环（ring 0），即语言自身的核心词汇，而这些模块引入了 `core.time.system_time`（第 2 环）。`core.base.snowflake` 相当于把 Snowflake ID 宣称为语言本身的原语，与 `Maybe` 和 `Result` 并列。实际上它并不是——它只是时间戳、机器 ID 与序列号的组合。

| 模块 | 形式 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 按字典序可排序、带时间戳前缀（Crockford Base32 编码） |
| `core.id.nanoid` | 短小、URL 安全、纯熵——21 个字符，126 位 |
| `core.id.snowflake` | 64 位：时间戳 + 机器 ID + 序列号 |

## NanoID 字母表 {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` 接受最多包含 256 个符号的 UTF-8 字节切片。每次采样的符号都是一个完整的 Unicode 标量值。若字母表为 `é` 且请求长度为 4，则结果为 `éééé`。畸形或过大的字母表会在生成器请求熵之前触发 panic。空字母表或非正的请求长度将返回空文本。

## ULID 文本格式 {#ulid-text-format}

`Ulid.parse` 和 `parse` 读取相同的 26 个 Crockford Base32 数字。两者均接受小写输入，以及别名 `I`、`L`（表示 `1`）和 `O`（表示 `0`）。第一个字符必须解码为 `0` 到 `7` 之间的值，更大的值将返回 `UlidError.Overflow`。格式化输出会生成大写字符，时间戳在前，随后按网络字节序排列全部 10 个熵字节。[ULID 规范](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` 实现了 `Clone`、`Eq` 和 `Ord`。比较操作按字典序逐字节检查网络字节序的 16 个字节。例如，`7fffffff-ffff-ffff-ffff-ffffffffffff` 排在 `80000000-0000-0000-0000-000000000000` 之前。当在 MySQL GTID 集合中用 UUID 标识数据源时，同样采用此排序规则。

## 标识符不是密钥 {#an-identifier-is-not-a-secret}

这四个模块均从 [`core.random.secure`](/zh/docs/stdlib/random) 提取随机数，因此其熵源是可靠的。但这是**生成器**的属性，而非**格式**的属性：`ulid` 和 `snowflake` 按设计内嵌了时间戳，会向任何持有者暴露其创建时间。如果你需要观察者无法关联的值，`nanoid` 不携带任何结构信息——或者你也可以自行直接抽取随机字节。

以上均非哈希函数。如需内容寻址请参见 [`core.hash.crypto`](/zh/docs/stdlib/hash)；如需带密钥的认证标签请参见 [`core.mac`](/zh/docs/stdlib/mac)。

## 各模块状态 {#per-module-status}

| 文件 | 状态 | 详情 |
|---|---|---|
| `uuid.vr`            | **部分实现（partial）** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) —— `Uuid.parse` 和 `Uuid.from_bytes` 已稳定。 |
| `ulid.vr` | **部分实现（partial）** | `Ulid.new()`、`Ulid.now()` 和 `generate()` 读取系统时钟与 10 字节操作系统熵。熵获取失败会中止生成。解释器支持生成、格式化、解析及从各组成部分显式构造。`Ulid.from_parts` 中定长数组参数的原生编译尚需对其参数存储提供支持。[ULID 一致性测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **部分实现（partial）** | [NanoID 测试](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) 覆盖了默认的 URL 安全字母表和长度。自定义生成器会校验其 UTF-8 字母表，并为每个输出位置采样一个字符。 |
| `snowflake.vr`       | **部分实现（partial）** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) —— 单元、属性、集成与回归测试套件在解释器下均已通过。数据接口已完整覆盖：`Snowflake.new` 校验、布局常量、`SnowflakeError` 变体及其相等性、解析后重建恒等性、`SnowflakeParts` 构造及各访问器。 |
