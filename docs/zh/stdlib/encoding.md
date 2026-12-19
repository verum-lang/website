---
title: encoding
description: "数据编码与序列化（JSON、CBOR、MessagePack、Base64 及所涵盖子集、十六进制、PEM、JCS、JSON Pointer、varint、DER）"
status: regression-only
locale: "zh"
canonicalId: "stdlib/encoding"
canonicalSha256: "469ac231d84ef5d5"
slug: "/zh/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**第 4.7 层 —— 数据编码与序列化**

纯 Verum 实现的编码器与解码器，覆盖生产代码通常会用到的每一种线协议格式。本模块涵盖文本编码（JSON、Base64/32/58、十六进制、PEM）、二进制线格式（CBOR、MessagePack、DER、varint），以及构建在其上的、对互操作性至关重要的“规范化（canonical）”/“指针（pointer）”子格式。

## 子模块 {#submodules}

| 子模块 | 用途 | 参考规范 |
|---|---|---|
| `encoding.json` | 将 JSON 解析为 `JsonValue` 并进行序列化 | RFC 8259 |
| `encoding.value` | JSON 与共享 `Value` 类型之间的转换 | `core.encoding.value` |
| `encoding.jcs` | JSON 规范化方案（用于确定性签名） | RFC 8785 |
| `encoding.json_pointer` | 用于 JSON 子值查找的路径语法 | RFC 6901 |
| `encoding.cbor` | 简洁二进制对象表示（CBOR） | RFC 8949 |
| `encoding.msgpack` | MessagePack 二进制编码器/解码器 | spec.md |
| `encoding.base64` | Base64（含 URL 安全变体） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32（大小写不敏感，带尾随位校验） | RFC 4648 §6 |
| `encoding.base58` | 比特币风格 Base58 与 Base58Check | Satoshi |
| `encoding.hex` | 小写十六进制编码器与解码器 | RFC 4648 §8 |
| `encoding.pem` | 用于 DER 二进制块的 PEM 文本封装 | RFC 7468 |
| `encoding.varint` | SQLite 风格 1–9 字节变长整数（varint） | sqlite.org |
| `encoding.der` | ASN.1 可辨别编码规则（DER） | X.690 |

另外两种姊妹 varint 编码直接存放在标准库中需要它们的线格式旁边，此处不再重复：**LEB128** 位于 `core.protobuf.wire`（Protocol Buffers 风格，小端序），**QUIC varint** 位于 `core.net.http3.frame`（1/2/4/8 字节长度前缀，RFC 9000 §16）。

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

`JsonValue` 实现了 `PartialEq`。数组按顺序逐元素比较；对象比较其键及对应的值，与插入顺序无关；字符串按其 Unicode 内容比较。JSON Patch 的 `test` 操作使用相同的比较规则。[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)。

当 `JsonInt` 与 `JsonFloat` 表示相同的数时，它们比较结果相等。例如，整数 `9007199254740993` 与 binary64 值 `9007199254740992.0` 不相等。直接构造的 `JsonFloat(Float.nan())` 与自身比较不相等，即使位于数组或对象内部亦然。比较 JSON 值的泛型代码可以要求 `PartialEq`。

`parse` 读取完整文档并拒绝尾部多余内容、注释、尾随逗号和单引号字符串。重复的对象键保留最后一个值。`decode` 是 `parse` 的别名；`encode` 是 `stringify` 的别名。

`parse_strict` 增加了由调用方提供的字节上限，并以 `DuplicateKey` 拒绝重复的解码键，包括同一对象中诸如 `"name"` 与 `"\u006eame"` 这样的拼写。它会将该规则递归应用到嵌套对象；不同对象中允许使用相同的键。字节上限在构造 JSON 字符串或容器之前统计整个 UTF-8 源码（包括空白符和转义序列）。超大文档返回 `DocumentTooLarge`；负上限返回 `InvalidLimit`；零上限不允许任何非空文档。

两个完整文档解析器均保留解析器的嵌套深度、字符串及集合上限。`parse_value` 读取单个值并允许尾部多余内容，但既不返回剩余输入也不返回偏移量；它不是增量事件解析器。

解析会构建一棵拥有所有权的值树。字符串使用 `Text` 存储；数组和对象使用 `List` 与 `Map` 存储。该解析器不提供零分配保证。其结果始终为 `JsonValue`：记录注解或 `@derive(Deserialize)` 不会改变解析器的返回类型。有关显式字段校验，请参阅 [JSON 实用指南](/zh/docs/cookbook/json)。

`decode_bytes` 在调用 `parse` 之前使用 `Text.from_utf8_lossy` 构造文本。当必须拒绝无效 UTF-8 时，请先使用 `Text.from_utf8` 校验字节并处理其错误，然后再调用 `parse_strict`。

`stringify` 将紧凑输出构建到 `Text` 中；`stringify_pretty` 使用固定的两个空格缩进。两者都不接受写入器（writer sink）或格式化选项。对象成员遵循映射（Map）迭代顺序，不进行规范键排序。序列化前请检查浮点数的有限性；序列化器直接返回 `Text`，不返回校验错误结果。

`JsonError` 暴露了 `kind`、`message`、`line`、`column` 和 `byte_offset`。解析器的行号和列号从 1 开始计数；列号统计从当前行起始位置起的 UTF-8 字节数。字节偏移量从 0 开始，从整个输入的起始位置起算。重复键诊断指向重复键的开引号。位于输入末尾的错误，其偏移量可能等于输入长度。

调用方可以构造和更新这些诊断记录。应用层的字段校验可以使用独立的诊断信息来表达其自身规则。公开签名与解析器行为定义于 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)。

## `value` {#value}

`from_json(&json)` 按源映射的迭代顺序将 JSON 对象转换为 `VMap` 条目。嵌套的对象和数组保留其内容。`to_json(&value)` 返回 `Result`，并对字节、UUID、decimal128 值、时间戳及扩展值报告转换错误。

若 `VMap` 中存在重复的对象名，`to_json` 返回 `CeDuplicateMapKey(name)`。JSONB 的 `encode_value` 函数会在 `JbeBadValue` 中携带此错误。`to_json_lossy` 为每个重复名称保留最后一个值。`to_json_lossy(&value)` 将时间戳表示为整数毫秒值，并将二进制数据写入为带 `bytes:`、`uuid:`、`decimal:` 或 `ext(tag):` 前缀的小写十六进制字符串。例如，字节 `[0_u8, 15_u8, 160_u8, 255_u8]` 会生成 JSON 字符串 `"bytes:000fa0ff"`。

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL 安全字母表
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

默认编码器输出 `=` 填充。URL 安全变体使用 `-_` 替代 `+/` 并省略填充（对 Web 更友好）。

### 规范性 {#canonicality}

两个解码器均强制执行 RFC 4648 §3.5 的尾随位规则：最后一个字符中未使用的低位必须为零。两者同时拒绝非规范填充形状——多个不同输入解码为相同字节会为 JWT / 能力令牌的相等性检查带来可延展性攻击面（malleability surface），因此解码器将非规范填充视为 `Base64Error.InvalidPadding`：

| `n % 4` | 标准 `decode` | URL 安全 `decode_url` |
|---|---|---|
| 0 | 接受（完整块） | 接受 |
| 1 | `InvalidLength` | `InvalidLength`（悬空尾部） |
| 2 | 要求 `==`（`AABB==`）；拒绝 `AA` | 接受 `AA`（无填充）**或** `AA==`；拒绝 `AA=`（半截形状） |
| 3 | 要求 `=`（`AAA=`）；拒绝 `AAA` | 接受 `AAA`（无填充）**或** `AAA=`；拒绝 `AAA==` |

凡是混合不同填充形状的 URL 安全输入（例如 `AA`、`AA=`、`AA==` 全都解码为同一个字节），只要存在任何非规范填充都会被 `InvalidPadding` 拒绝——在修复之前，URL 安全解码器曾接受这三种形式。

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 小写
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

大小写不敏感解码器，小写编码器（符合 RFC 4648 §8）。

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

用于整个 SQLite 文件格式中的大端序 1–9 字节格式（参见 [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) 中的 “Varint” 一节）。第 1–8 字节各自携带 7 个数据位以及位于最高有效位（MSB）的延续位；第 9 字节（若存在）存放其余 8 位且无延续位。覆盖完整的有符号 `i64` 范围——负值使用 9 字节形式，因为其最高位始终置位，不像 LEB128 那样先做 zig-zag 编码。

错误类型（`VarintErrorKind`）：

| 种类 | 触发条件 |
|---|---|
| `Truncated` | 输入缓冲区在 varint 中途或第 9 字节之前结束 |
| `Overflow` | 为未来扩展保留；没有任何 `i64` 输入会触发该错误 |

## `jcs` — JSON 规范化方案（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` 要求 JSON 成员名唯一。即使某个拼写使用了 Unicode 转义，重复键也会被拒绝。规范对象按 UTF-16 代码单元对成员名进行排序，包括嵌套对象。

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

签名工作流所需的确定性 JSON 序列化——无论映射键的插入顺序如何，输出均逐字节完全一致，从而确保签名方与验证方产生完全相同的输入。

| 规则 | 章节 | 效果 |
|---|---|---|
| 按 UTF-16 代码单元对键排序 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 无空白符 | 3.2.4 | 紧凑格式 |
| 整数值浮点折叠 | 3.2.2.1 | `1.0` → `1` |
| 最小字符串转义 | 3.2.1 | 仅转义 `"`、`\`、U+0000..U+001F |

用于 JWS-on-JSON、W3C 可验证凭证（Verifiable Credentials）、DID、Matrix 房间事件以及已签名构建清单。

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

辅助平面字符（U+10000 及以上）在比较前会被解码为 UTF-16 代理对，因此排序顺序与其他 JCS 实现使用的 `JSON.stringify(sorted)` 形式一致。`NaN` / ±Inf 值返回 `UnsupportedValue`——JSON 无法表示这些值。

## `json_pointer` — JSON Pointer（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

用于引用 JSON 文档内特定子值的路径语法。它是 JSON Patch（RFC 6902）、OpenAPI `$ref`、JSON Schema 遍历以及 CRDT 操作变换背后的构建基石。

| 标记 | 示例 | 含义 |
|---|---|---|
| `""` | 根 | 整个文档 |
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

## `cbor` — 简洁二进制对象表示（CBOR，RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

当解码值可容纳于 `Int` 时，`CborValue.as_int()` 对两种 CBOR 整数主类型均返回 `Maybe.Some(Int)`；其他值类型及超范围整数返回 `Maybe.None`。载荷为零的负整数表示 −1。

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

紧凑的自描述二进制格式，被 COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn 认证声明、IoT / CoAP 载荷以及 Verum 自身的标准库磁盘缓存头所使用。

类型覆盖范围：无符号/负整数、字节串、文本串、数组、映射、带标签值、布尔/null/undefined、半精度/单精度/双精度浮点数。解码器同时接受定长和不定长形式；编码器仅输出定长形式（遵循 §4.1 建议）。f16/f32 载荷通过位精确的手动转换拓宽为 f64——不依赖浮点转型内建函数。

格式错误的文本串返回 `CborError.InvalidUtf8`。不定长文本串的每个分块都必须包含完整的 Unicode 标量值；将单个标量值的字节拆分到不同分块中同样会返回此错误。

`encode_canonical` 按编码后的字节字典序对映射键进行排序，以实现确定性签名（COSE 所要求的形式）。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

JSON 的二进制替代方案，被 Redis RESP3、Pinterest MySQL 适配器、PyPy 以及 Erlang / Ruby / Python 的 msgpack 库所使用。完整类型覆盖：nil / bool / int（u64 / i64 范围，采用最小容器编码）/ float32 / float64 / str / bin / array / map / ext。编码器自动为每个值选择最紧凑的线协议形式；解码器处理所有定长以及 8/16/32 位长度变体。

嵌套深度受限于 `MAX_MSGPACK_NESTING = 128`；病态输入会返回 `NestingTooDeep` 而非导致栈溢出。完整值之后的尾部多余字节会返回 `TrailingBytes`——绝不静默部分解析。

解码格式错误的字符串载荷返回 `MsgPackError.InvalidUtf8`。二进制载荷保留任意字节，包括 0xFF。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 标准字母表
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex 字母表
};
```

标准字母表为 `A-Z` + `2-7`，解码时大小写不敏感，使用 `=` 填充至 8 个字符的倍数。ExtendedHex 字母表为 `0-9` + `A-V`（用于 NSEC3 哈希所有者名称——保持与底层字节一致的排序顺序）。

### 规范性 {#canonicality-1}

尾随位校验：最后一个五位组（quintet）中未使用的低位必须为零（非零则返回 `TrailingBits`）。此外，解码器会拒绝非规范的填充数量。RFC 4648 §6 将填充数固定为 `pad ∈ {0, 1, 3, 4, 6}`（分别编码 5 / 4 / 3 / 2 / 1 个字节）；其他数量会让攻击者得以通过翻转未使用的真实字符，为同一个 TOTP 密钥或洋葱地址伪造多个不同编码。解码器将这些情况报告为 `Base32Error.InvalidLength(pad)`：

| 填充数 | 是否有效 | 编码字节数 |
|---|---|---|
| 0 | 是 | 5（完整块） |
| 1 | 是 | 4 |
| 2 | **否** | 非规范 |
| 3 | 是 | 3 |
| 4 | 是 | 2 |
| 5 | **否** | 非规范 |
| 6 | 是 | 1 |
| 7, 8 | **否** | 非规范 |

`decode_no_pad` / `decode_hex_no_pad` 接受省略填充的二维码风格输入——用于 TOTP 密钥分享（Google Authenticator）。合成后的填充始终落入规范集合，因此同样适用该校验门禁。

## `base58` — 比特币风格 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

字母表为 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`（省略了 `0`、`O`、`I`、`l`，以避免人工复制粘贴时混淆）。前导零字节映射为前导 `1`（经典的比特币规则）。`encode_check` / `decode_check` 附加 4 字节的双重 SHA-256 校验后缀——单个字符翻转通过校验的概率仅为 2^-32。

用于比特币传统地址（P2PKH / P2SH）、Solana 公钥、Stellar StrKey、IPFS v0 CID 以及 Monero 子地址。

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` 负责对带标签的块进行编码与解码。每个 `PemBlock` 暴露其标签及解码后的字节。`encode_block` 和 `encode_bundle` 按每行 64 个字符对 Base64 进行换行。

`decode_all` 校验整个捆绑包并按输入顺序返回所有块。`decode_one` 同样校验捆绑包并返回其第一个块。如需增量读取，请使用 `PemReader.new(&text)` 创建 `PemReader`。每次调用 `next_block()` 会返回一个块、输入结束标志或 `PemError`。读取器在逐块读取时会跳过前导序言文本，并检查匹配的标签、Base64 数据及大小限制。

## `der` {#der}

`DerReader.peek_tag()` 返回下一个 ASN.1 标签并保持游标位置不变。`read_tag_length()` 返回标签与载荷长度，并将游标推进至首个载荷字节。`Tag` 字面量拥有三个公开字段：`class_` 持有 `TagClass`，`constructed` 为构造标志位，`number` 为解码后的 `UInt32` 标签号。

`DerReader.new(input)` 将输入切片拷贝到一个拥有所有权的字节列表中。使用 `position()` 观察读取器当前的字节偏移量。另一模块中的解析器可以构造包含 `kind`、`position` 和 `message` 的 `DerError` 记录，并在解码器返回错误时读取这些字段。

`read_utc_time()` 和 `read_generalized_time()` 会校验公历日期、当日时间及末尾的 UTC 标记。解析后的 `DerTime` 暴露 `unix_seconds()`。UTCTime 的年份 50 至 99 表示 1950–1999 年，00 至 49 表示 2000–2049 年。1970 年之前的日期生成负的 Unix 时间戳。X.509 调用方可以使用 `CertValidity.unix_bounds()` 读取两个闭区间端点。

`DerReader.skip_element()` 会消费一个完整的标签、长度和载荷。截断的元素返回 `DerError`。解码后的 `BitString` 提供 `into_parts()` 方法，返回其字节以及最后一个字节中未使用的位数。

## 示例 — JSON 往返 {#example-json-round-trip}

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
