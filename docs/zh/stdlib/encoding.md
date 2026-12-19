---
title: encoding
description: 数据编码与序列化（JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint、DER）
status: regression-only
locale: "zh"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/zh/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**第 4.7 层 — 数据编码与序列化**

采用纯 Verum 实现的编码器与解码器，覆盖生产代码通常会用到的每一种传输格式。该模块涵盖文本编码（JSON、Base64/32/58、hex、PEM）、二进制传输格式（CBOR、MessagePack、DER、varint），以及构建在其上的、对互操作性至关重要的“规范化”/“指针”子格式。

## 子模块 {#submodules}

| 子模块 | 用途 | 参考规范 |
|-----------|---------|-----------|
| `encoding.json` | 将 JSON 解析为 `JsonValue` 及序列化 | RFC 8259 |
| `encoding.jsonb` | 带版本前缀的二进制 JSON 封套格式 | `core.encoding.jsonb` |
| `encoding.value` | JSON 与共享 `Value` 类型之间的转换 | `core.encoding.value` |
| `encoding.jcs` | JSON 规范化方案（满足签名确定性要求） | RFC 8785 |
| `encoding.json_pointer` | 用于查找 JSON 子值的路径语法 | RFC 6901 |
| `encoding.json_patch` | JSON Patch 文档转换 | RFC 6902 |
| `encoding.bson` | 二进制 JSON 文档编解码器 | BSON v1.1 |
| `encoding.cbor` | 简明二进制对象表示（CBOR） | RFC 8949 |
| `encoding.msgpack` | MessagePack 二进制编码器/解码器 | spec.md |
| `encoding.base64` | Base64（含 URL 安全变体） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32（不区分大小写，带尾随位校验） | RFC 4648 §6 |
| `encoding.base58` | 比特币风格 Base58 + Base58Check | Satoshi |
| `encoding.hex` | 小写十六进制编码器 + 解码器 | RFC 4648 §8 |
| `encoding.pem` | 用于 DER 二进制块的 PEM 文本封套 | RFC 7468 |
| `encoding.varint` | SQLite 1–9 字节变长整数与 QUIC 1/2/4/8 字节变长整数 | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 唯一编码规则（DER） | X.690 |

**LEB128**（Protocol Buffers 风格，小端序）与其所属的传输格式一同放置在 `core.protobuf.wire`，而不在此重复提供。

## `json` {#json}

```verum
mount core.encoding.json.*;

public type JsonValue is
      JsonNull
    | JsonBool(Bool)
    | JsonInt(Int)
    | JsonFloat(Float)
    | JsonString(Text)
    | JsonArray(List<JsonValue>)
    | JsonObject(Map<Text, JsonValue>);

public type JsonMap is Map<Text, JsonValue>;

public fn parse(source: &Text) -> Result<JsonValue, JsonError>;
public fn parse_strict(source: &Text, max_bytes: Int) -> Result<JsonValue, JsonError>;
public fn parse_value(source: &Text) -> Result<JsonValue, JsonError>;
public fn decode_bytes(source: &[Byte]) -> Result<JsonValue, JsonError>;
public fn stringify(value: &JsonValue) -> Text;
public fn stringify_pretty(value: &JsonValue) -> Text;
```

`JsonValue` 实现了 `PartialEq`。数组按顺序逐元素比较；对象无论插入顺序如何，均比较其键与对应的值；字符串按其 Unicode 内容比较。JSON Patch 的 `test` 操作也使用相同的比较规则。[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)。

当 `JsonInt` 与 `JsonFloat` 表示同一数值时，它们比较相等。例如，整数 `9007199254740993` 与 binary64 值 `9007199254740992.0` 并不相等。直接构造的 `JsonFloat(Float.nan())` 与自身比较不相等，即使位于数组或对象内部亦然。比较 JSON 值的泛型代码可以要求 `PartialEq` 约束。

`parse` 读取完整文档，并拒绝尾部多余内容、注释、尾随逗号和单引号字符串。重复的对象键仅保留最后一个值。`decode` 是 `parse` 的别名；`encode` 是 `stringify` 的别名。

`parse_strict` 增加了调用方指定的字节数上限，并以 `DuplicateKey` 拒绝重复的解码键，包括同一对象中诸如 `"name"` 和 `"\u006eame"` 的不同拼写形式。该规则同样适用于嵌套对象；不同对象中出现相同的键则是允许的。字节上限在构造 JSON 字符串或容器之前统计整个 UTF-8 源文本（包括空白字符与转义序列）。超出大小的文档返回 `DocumentTooLarge`；负数的上限返回 `InvalidLimit`；零上限不允许任何非空文档。

这两个完整文档解析器均保留解析器自身的嵌套深度、字符串长度与集合大小限制。`parse_value` 读取单个值并允许存在尾部内容，但既不返回剩余输入也不返回偏移量；它不是增量事件解析器。

解析会构建拥有所有权的值树。字符串使用 `Text` 存储；数组和对象使用 `List` 和 `Map` 存储。该解析器不提供零分配保证。其返回结果始终是 `JsonValue`：记录类型注解或 `@derive(Deserialize)` 并不会改变解析器的返回类型。有关显式字段校验，请参阅 [JSON 实用指南](/zh/docs/cookbook/json)。

`decode_bytes` 在调用 `parse` 之前先通过 `Text.from_utf8_lossy` 构造文本。当必须拒绝无效 UTF-8 时，请先使用 `Text.from_utf8` 校验字节并处理该错误，然后再调用 `parse_strict`。

`stringify` 在 `Text` 中生成紧凑输出；`stringify_pretty` 使用固定的两空格缩进。两者均不接受写入目标或格式化选项。对象成员遵循映射表的迭代顺序，不会按键进行规范排序。请在序列化前检查浮点数是否为有限值；该序列化器直接返回 `Text`，不会返回校验错误结果。

`JsonError` 暴露 `kind`、`message`、`line`、`column` 和 `byte_offset`。解析器的行号与列号均从 1 开始；列号统计自当前行起始位置起经过的 UTF-8 字节数。字节偏移量从 0 开始，从整个输入的起始位置算起。重复键诊断信息指向重复键的起始引号。位于输入末尾的错误，其偏移量可能等于输入长度。

调用方可以构造并更新这些诊断记录。应用层的字段校验可以使用独立的诊断信息来实现自身规则。公开签名与解析器行为定义于 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)。

## `value` {#value}

`from_json(&json)` 按源映射表的迭代顺序将 JSON 对象转换为 `VMap` 条目。嵌套对象和数组保留其内容。`to_json(&value)` 返回一个 `Result`，并对字节、UUID、decimal128 值、时间戳以及扩展值报告转换错误。

如果 `VMap` 中出现重复的对象键名，`to_json` 返回 `CeDuplicateMapKey(name)`。JSONB 的 `encode_value` 函数会将该错误封装在 `JbeBadValue` 中。`to_json_lossy` 对每个重复键名保留最后一个值。`to_json_lossy(&value)` 将时间戳表示为整毫秒数，并将二进制数据输出为带前缀的小写十六进制字符串，前缀分别为 `bytes:`、`uuid:`、`decimal:` 或 `ext(tag):`。例如，字节序列 `[0_u8, 15_u8, 160_u8, 255_u8]` 会生成 JSON 字符串 `"bytes:000fa0ff"`。

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL 安全字母表
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

默认编码器会输出 `=` 填充。URL 安全变体使用 `-_` 替代 `+/` 并省略填充（适合 Web 场景）。

### 规范性 {#canonicality}

两个解码器均强制执行 RFC 4648 §3.5 尾随位规则：最后一个字符中未使用的低位必须为零。两者同时拒绝非规范填充形式 —— 多个不同输入解码出相同字节会为 JWT / 能力令牌的相等性检查带来可延展性（malleability）攻击面，因此解码器将非规范填充视为 `Base64Error.InvalidPadding`：

| `n % 4` | 标准 `decode` | URL 安全 `decode_url` |
|---------|-------------------|------------------------|
| 0 | 接受（完整块） | 接受 |
| 1 | `InvalidLength` | `InvalidLength`（悬空尾部） |
| 2 | 必须为 `==`（`AABB==`）；拒绝 `AA` | 接受 `AA`（无填充）**或** `AA==`；拒绝 `AA=`（半截形式） |
| 3 | 必须为 `=`（`AAA=`）；拒绝 `AAA` | 接受 `AAA`（无填充）**或** `AAA=`；拒绝 `AAA==` |

包含畸形填充形式（例如 `AA=` 或 `AAA==`）的 URL 安全输入将被拒绝并返回 `InvalidPadding`。

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 小写
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

解码器不区分大小写，编码器输出小写（符合 RFC 4648 §8）。

## `varint` — SQLite 风格 {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite 文件格式中广泛使用的大端序 1–9 字节格式（参见 [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) 中的 "Varint" 一节）。第 1–8 字节在最高有效位（MSB）携带延续位，其余 7 位为数据位；第 9 字节（若存在）存放剩余 8 位且无延续位。整个有符号 i64 范围均可表示 —— 由于负数的最高位始终置位，因此负数始终采用 9 字节形式，不同于会先进行 ZigZag 编码的 LEB128。

错误类型（`VarintErrorKind`）：

| 变体 | 触发时机 |
|------|------|
| `Truncated` | 输入缓冲区在 varint 中途或第 9 字节之前结束 |
| `Overflow` | 保留用于未来扩展；没有任何 i64 输入会触发此错误 |

## `jcs` — JSON 规范化方案（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` 要求 JSON 成员名称唯一。即使其中一种拼写使用了 Unicode 转义，重复的键也会被拒绝。规范化后的对象会按 UTF-16 代码单元对其成员名称进行排序，嵌套对象亦然。

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

签名工作流所需的确定性 JSON 序列化 —— 无论映射表键的插入顺序如何，都能输出逐字节一致的结果，从而使签名方和验证方生成完全相同的输入。

| 规则 | 章节 | 效果 |
| ---- | --- | ------ |
| 按 UTF-16 代码单元排序键 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 无空白字符 | 3.2.4 | 紧凑形式 |
| 整数值浮点数折叠 | 3.2.2.1 | `1.0` → `1` |
| 最小化字符串转义 | 3.2.1 | 仅转义 `"`、`\`、U+0000..U+001F |

用于 JWS-on-JSON、W3C 可验证凭证（Verifiable Credentials）、DID、Matrix 房间事件以及签名构建清单。

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

星界平面字符（U+10000+）在比较前会被解码为 UTF-16 代理对，从而使排序顺序与其他 JCS 实现使用的 `JSON.stringify(sorted)` 形式保持一致。`NaN` / ±Inf 值会返回 `UnsupportedValue` —— JSON 无法表示它们。

## `json_pointer` — JSON Pointer（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

用于在 JSON 文档内引用特定子值的路径语法，也是 JSON Patch（RFC 6902）、OpenAPI `$ref`、JSON Schema 遍历以及 CRDT 操作变换背后的基础构建块。

| 标记 | 示例 | 含义 |
| ----- | ------- | ------- |
| `""` | root | 整个文档 |
| `"/foo"` | `document["foo"]` | 按名称访问属性 |
| `"/foo/0"` | `document["foo"][0]` | 数组索引 |
| `"/a~1b"` | `document["a/b"]` | 转义后的 `/` |
| `"/m~0n"` | `document["m~n"]` | 转义后的 `~` |

用于编程式构造的构建器 API：

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — 简明二进制对象表示（RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

当解码后的值能够放入 `Int` 时，`CborValue.as_int()` 对任一 CBOR 整数主类型都返回 `Maybe.Some(Int)`；其他值类型及超出范围的整数返回 `Maybe.None`。载荷为 0 的负整数表示 −1。

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

一种紧凑的自描述二进制格式，广泛用于 COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn 证明、IoT / CoAP 载荷，以及 Verum 自身的标准库磁盘缓存头。

类型覆盖范围：无符号/负整数、字节串、文本串、数组、映射表、带标签值、布尔/null/undefined、半精度/单精度/双精度浮点数。解码器同时接受定长和不定长形式；编码器仅输出定长形式（遵循 §4.1 建议）。f16/f32 载荷通过位精确的手动转换扩展为 f64 —— 不依赖浮点转换内建函数。

格式错误的文本串会返回 `CborError.InvalidUtf8`。不定长文本串的每个分块都必须包含完整的 Unicode 标量；将单个标量的字节拆分跨越两个分块也会返回此错误。

`encode_canonical` 按编码后字节的字典序对映射表键进行排序，以实现确定性签名（COSE 所要求的形式）。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

用于 Redis RESP3、Pinterest MySQL 适配器、PyPy 以及 Erlang / Ruby / Python msgpack 库的 JSON 二进制替代格式。完整类型覆盖：nil / bool / int（u64 / i64 范围，自动采用最小容器编码）/ float32 / float64 / str / bin / array / map / ext。编码器为每个值自动选择最紧凑的传输形式；解码器处理所有固定长度以及 8/16/32 位长度变体。

嵌套深度受限于 `MAX_MSGPACK_NESTING = 128`；病态输入会返回 `NestingTooDeep` 而非导致栈溢出。完整值之后的尾部多余字节会返回 `TrailingBytes` —— 绝不静默执行部分解析。

解码格式错误的字符串载荷会返回 `MsgPackError.InvalidUtf8`。二进制载荷保留任意字节，包括 0xFF。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 标准字母表
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex 字母表
};
```

标准字母表为 `A-Z` + `2-7`，解码时不区分大小写，并使用 `=` 填充至 8 个字符的倍数。ExtendedHex 字母表为 `0-9` + `A-V`（用于 NSEC3 哈希属主名称 —— 可保持与底层字节一致的排序顺序）。

### 规范性 {#canonicality-1}

尾随位校验：最后一个五元组中未使用的低位**必须**为零（非零 → `TrailingBits`）。此外，解码器拒绝非规范的填充数量。RFC 4648 §6 将合法填充数固定为 `pad ∈ {0, 1, 3, 4, 6}`（分别对应编码 5 / 4 / 3 / 2 / 1 字节）；其他数量会让攻击者通过翻转未使用的有效字符来为同一 TOTP 密钥 / onion 地址伪造多种不同编码。解码器将这些情况报告为 `Base32Error.InvalidLength(pad)`：

| 填充数 (`pad`) | 是否合法 | 编码字节数 |
|-----|-------|---------------|
| 0 | 是 | 5（完整块） |
| 1 | 是 | 4 |
| 2 | **否** | 非规范 |
| 3 | 是 | 3 |
| 4 | 是 | 2 |
| 5 | **否** | 非规范 |
| 6 | 是 | 1 |
| 7, 8 | **否** | 非规范 |

`decode_no_pad` / `decode_hex_no_pad` 接受省略填充的二维码风格输入 —— 用于 TOTP 密钥共享（如 Google Authenticator）。系统合成的填充始终落在规范集合内，因此适用相同的校验规则。

## `base58` — 比特币风格 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

字母表为 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`（省略了 `0`、`O`、`I`、`l`，以避免人工复制粘贴时混淆）。前导零字节映射为前导 `1`（经典的比特币规则）。`encode_check` / `decode_check` 附加 4 字节的双重 SHA-256 校验后缀 —— 单字符翻转通过校验的概率仅为 2^-32。

用于比特币传统地址（P2PKH / P2SH）、Solana 公钥、Stellar StrKey、IPFS v0 CID 以及 Monero 子地址。

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` 用于编码和解码带标签的数据块。每个 `PemBlock` 暴露其标签和解码后的字节。`encode_block` 与 `encode_bundle` 会将 Base64 输出按每行 64 个字符换行。

`decode_all` 会校验整个包并按输入顺序返回所有块。`decode_one` 同样会校验整个包并返回其首个块。如需增量读取，可通过 `PemReader.new(&text)` 创建 `PemReader`。每次调用 `next_block()` 会返回一个数据块、输入结束标志或 `PemError`。读取器在读取每个块时会跳过前导文本，并校验匹配的标签、Base64 数据及大小限制。

## `der` {#der}

`DerReader.peek_tag()` 返回下一个 ASN.1 标签并保持游标位置不变。`read_tag_length()` 返回标签和载荷长度，并将游标推进到第一个载荷字节。`Tag` 字面量包含三个公开字段：其 `class_` 保存 `TagClass`，`constructed` 为构造位标志，`number` 为解码后的 `UInt32` 标签号。

`DerReader.new(input)` 将输入切片复制为一个拥有所有权的字节列表。使用 `position()` 可观测读取器当前的字节偏移量。其他模块中的解析器可以构造包含 `kind`、`position` 与 `message` 字段的 `DerError` 记录，并在解码器返回错误时读取这些字段。

`read_utc_time()` 与 `read_generalized_time()` 会校验公历日期、一天中的时间以及末尾的 UTC 标记。解析后的 `DerTime` 暴露 `unix_seconds()`。UTCTime 年份 50 到 99 表示 1950–1999，年份 00 到 49 表示 2000–2049；早于 1970 年的日期产生负的 Unix 时间戳。X.509 调用方可以使用 `CertValidity.unix_bounds()` 读取包含两端的边界。

`DerReader.skip_element()` 会消费一个完整的标签、长度和载荷；遇到截断的元素会返回 `DerError`。解码后的 `BitString` 提供 `into_parts()` 方法，返回其字节数据以及最后一个字节中未使用的位数。

## 示例 — JSON 往返转换 {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## 示例 — Bearer 令牌编码 {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
