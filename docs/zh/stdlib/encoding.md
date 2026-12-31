---
sidebar_position: 34
title: encoding
description: 数据编码与序列化（JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint、DER）
status: partial
status_detail: "varint 在解释器下已达到稳定状态；hex、base64、base32、base58、json、jsonb、value、jcs、json_pointer、json_patch、bson、cbor、msgpack 与 der 具备 partial 解释器覆盖；pem 仍未验证，原生 AOT 一致性单独追踪。"
locale: "zh"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/zh/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Ring 2（`data`）— 纯 Verum 数据编码与序列化**

`core.encoding` 为文本、二进制以及密码学线格式提供纯 Verum 实现的编码器、解码器与规范化工具，不依赖任何 C FFI。所有解码器均强制执行显式的嵌套深度、长度或大小上限，以抵御恶意输入。

## 选择格式 {#choosing-a-format}

| 需求 | 子模块 | 说明 |
|------|--------|------|
| 人类可读的配置、REST API、日志 | `core.encoding.json` | 严格遵循 RFC 8259 的解析器，提供有界的 `parse_strict` 与 `decode_bytes_strict` |
| 跨编解码器的格式无关交换 | `core.encoding.value` | 通用 `Value` ADT，支持显式的有损/无损转换 |
| 用于签名或哈希的确定性 JSON | `core.encoding.jcs` | 遵循 RFC 8785 的 UTF-16 键排序与紧凑输出 |
| 寻址或修补 JSON 子树 | `core.encoding.json_pointer`、`core.encoding.json_patch` | RFC 6901 指针与原子化的 RFC 6902 补丁应用 |
| PostgreSQL 二进制 JSONB 线缆载荷 | `core.encoding.jsonb` | 带版本前缀的 UTF-8 JSON 封套（`0x01`）；不同于 SQLite JSONB |
| 文档存储、ObjectId、类型化二进制文档 | `core.encoding.bson` | 支持按插入顺序编码及规范编码的 BSON v1.1 |
| 紧凑自描述二进制、COSE、WebAuthn | `core.encoding.cbor` | RFC 8949 定长/不定长解码与 §4.2 确定性编码 |
| 紧凑的二进制 JSON 替代方案（RPC、缓存） | `core.encoding.msgpack` | 完整 MessagePack 线类型，包括 `Ext` |
| URL 安全或标准的字节到文本传输 | `core.encoding.base64`、`core.encoding.hex` | 接收并返回 `Text` / `&Text` |
| TOTP 密钥、DNSSEC NSEC3、Bitcoin/IPFS ID | `core.encoding.base32`、`core.encoding.base58` | 接收并返回 `&[Byte]` / `List<Byte>` |
| X.509 证书、密钥、PKIX 结构 | `core.encoding.pem`、`core.encoding.der` | RFC 7468 PEM 分帧与严格的 X.690 DER 游标/编码器 |
| 紧凑整数线缆成帧 | `core.encoding.varint` | SQLite 1–9 字节变长整数与 QUIC 1/2/4/8 字节变长整数 |

**LEB128**（Protocol Buffers 小端变长整数）随其线格式一起位于 `core.protobuf.wire`，此处不再重复。

## 快速开始 {#quick-start}

```verum
mount core.encoding.json.{parse_strict, stringify, JsonError};
mount core.encoding.jcs.{canonicalize_value, JcsError};
mount core.encoding.base64.{encode_url};
mount core.hash.crypto.sha256.{Sha256};

fn canonical_digest_token(raw: &Text) -> Result<Text, JcsError> {
    let parsed = match parse_strict(raw, 65_536) {
        Result.Ok(v) => v,
        Result.Err(e) => return Result.Err(JcsError.JsonParseFailed(e)),
    };
    let canonical = canonicalize_value(&parsed)?;
    let digest = Sha256.digest(canonical.as_bytes());
    Result.Ok(encode_url(&digest))
}

fn main() {
    let a = canonical_digest_token(&"{\"b\":1,\"a\":2}").unwrap();
    let b = canonical_digest_token(&"{ \"a\": 2, \"b\": 1 }").unwrap();
    assert_eq(a, b);
}
```

## 子模块 {#submodules}

| 子模块 | 用途 | 参考规范 |
|--------|------|----------|
| `encoding.json` | 将 JSON 解析为 `JsonValue` 及序列化 | RFC 8259 |
| `encoding.value` | 通用无模式 `Value` ADT 与 JSON 转换 | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL 带版本前缀的二进制 JSONB 封套 | PostgreSQL wire v1 |
| `encoding.jcs` | JSON 规范化方案（签名确定性） | RFC 8785 |
| `encoding.json_pointer` | 用于查找 JSON 子值的路径语法 | RFC 6901 |
| `encoding.json_patch` | 原子化 JSON Patch 文档转换 | RFC 6902 |
| `encoding.bson` | 支持规范编码的二进制 JSON 文档编解码器 | BSON v1.1 |
| `encoding.cbor` | 简明二进制对象表示（CBOR） | RFC 8949 |
| `encoding.msgpack` | MessagePack 二进制编码器与解码器 | MessagePack 规范 |
| `encoding.base64` | Base64 标准与 URL 安全编解码器（`Text`） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard 与 ExtendedHex 编解码器（`List<Byte>`） | RFC 4648 §6 / §7 |
| `encoding.base58` | 比特币风格 Base58 与 Base58Check（`List<Byte>`） | Base58 / Base58Check |
| `encoding.hex` | 小写/大写十六进制编码器与解码器（`Text`） | RFC 4648 §8 |
| `encoding.pem` | 用于 DER 二进制块的 PEM 文本封套 | RFC 7468 |
| `encoding.varint` | SQLite 1–9 字节与 QUIC 1/2/4/8 字节变长整数 | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 辨别编码规则（DER）读取器与编码器 | X.690 |

伞形模块 `core.encoding` 重导出了各子模块的核心类型与错误定义，包括 `JsonValue`、`JsonError`、`JsonErrorKind`、`parse`、`parse_value`、`stringify`、`stringify_pretty`、`Value`、`ConvertError`、`JsonbValue`、`JsonbError`、`JSONB_VERSION_1`、`BsonValue`、`BsonDocument`、`BsonDocumentBuilder`、`BsonObjectId`、`BsonBinary`、`BsonRegex`、`BsonTimestamp`、`BsonError`、`CborValue`、`CborError`、`MAX_CBOR_NESTING`、`Base64Error`、`Base64ErrorKind`、`Base32Error`、`Base58Error`、`HexError`、`HexErrorKind`、`VarintError`、`VarintErrorKind`、`QUIC_VARINT_MAX`、`DerReader`、`DerError`、`DerErrorKind`、`Tag`、`TagClass`、`BitString` 与 `Time`（`DerTime` 的重导出）。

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

public type JsonError is {
    public kind: JsonErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
};

public type JsonErrorKind is
      UnexpectedEof
    | UnexpectedChar
    | InvalidEscape
    | InvalidNumber
    | InvalidUnicode
    | DepthLimit
    | StringTooLong
    | ArrayTooLarge
    | ObjectTooLarge
    | TrailingGarbage
    | DuplicateKey
    | DocumentTooLarge
    | InvalidLimit;
```

### 函数、访问器与构造器 {#functions-accessors-and-builders}

| 项 | 签名 | 说明 |
|----|------|------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | 解析完整文档；拒绝尾部多余标记；存在重复键时后出现的键覆盖前者 |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | 在分配内存前强制执行字节上限，并拒绝解码后的重复键（`DuplicateKey`） |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | 通过 `Text.from_utf8_lossy` 执行有损 UTF-8 转换后再调用 `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | 拒绝无效 UTF-8（在精确字节偏移处返回 `InvalidUnicode`）、强制 `max_bytes` 并拒绝重复键 |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | 解析单个前导 JSON 值并忽略后续输入 |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | 按映射迭代顺序进行紧凑序列化 |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | 两空格缩进序列化 |
| `JsonValue` 访问器 | `is_null`、`as_bool`、`as_int`、`as_float`、`as_string`、`as_array`、`as_array_mut`、`as_object`、`as_object_mut` | 返回 `Bool` 或 `Maybe<...>` 用于类型化提取 |
| 构造器 | `json_null`、`json_bool`、`json_int`、`json_number`、`json_float`、`json_string`、`json_array`、`json_object` | `JsonValue` 的自由函数构造器 |

### 语义与内置上限 {#semantics-and-built-in-limits}

`JsonValue` 实现了 `PartialEq` 并派生了 `Clone`（`CborValue`、`Base32Alphabet` 与 `DerTime` 同样派生了 `Clone`，且 `core.encoding` 中的每个错误类型均实现了 `Display`、`Debug`、`PartialEq` 与 `Eq`）。数组按顺序逐元素比较；对象按键及对应值比较，与插入顺序无关；字符串按 Unicode 内容比较。当 `JsonInt` 与 `JsonFloat` 表示完全相同的数学数值时两者相等（`9007199254740993` 与 `9007199254740992.0` 不相等）。直接构造的 `JsonFloat(Float.nan())` 与其自身不相等，包括在数组或对象内部的情况。

所有解析器入口点都强制执行内部安全上限：嵌套深度 256（`DepthLimit`）、单个字符串长度 32 MiB（`StringTooLong`）、数组长度 1,000,000 项（`ArrayTooLarge`）以及对象大小 1,000,000 个键（`ObjectTooLarge`）。`parse_strict` 与 `decode_bytes_strict` 还会额外拒绝负上限（`InvalidLimit`）、超出 `max_bytes` 的输入（`DocumentTooLarge`）以及重复键——即使通过 Unicode 转义以不同形式拼写（例如 `"name"` 与 `"\u006eame"`）。

`JsonError` 记录从 1 开始的 `line`、从 1 开始的 UTF-8 字节 `column` 以及从 0 开始的 `byte_offset`。解析会构造拥有所有权的值树（`Text`、`List`、`Map`）并始终生成 `JsonValue`；显式字段校验模式请参阅 [JSON 实战指南](/zh/docs/cookbook/json)。在调用 `stringify` 或 `stringify_pretty` 之前，请先校验浮点数是否为有限值。

## `value` {#value}

`core.encoding.value` 定义了在各编码器之间共享的通用无模式 `Value` ADT，使转换与校验流水线无需提前绑定到单一的线缆表示。

```verum
mount core.encoding.value.*;

public type Value is
      VNull
    | VBool(Bool)
    | VInt(Int)
    | VFloat(Float)
    | VText(Text)
    | VBytes(List<Byte>)
    | VArray(List<Value>)
    | VMap(List<(Text, Value)>)
    | VTimestamp(Int)
    | VUuid(List<Byte>)
    | VDecimal(List<Byte>)
    | VExtension { tag: Int, payload: List<Byte> };

public type ConvertError is
      CeUnsupportedVariant(Text)
    | CeIntegerOutOfRange { value: Int, target: Text }
    | CeBytesNotUuid(Int)
    | CeBytesNotDecimal(Int)
    | CeDuplicateMapKey(Text)
    | CeMapKeyNotText
    | CeExtensionUnsupported(Int);
```

| 项 | 签名 | 行为 |
|----|------|------|
| 构造器 | `Value.null`、`bool_`、`int_`、`float_`、`text`、`bytes`、`array`、`map`、`timestamp_ms`、`extension` | 直接构造 `Value` 变体 |
| 校验构造器 | `Value.uuid(List<Byte>) -> Maybe<Value>`、`Value.decimal128(List<Byte>) -> Maybe<Value>` | 要求精确为 16 字节；否则返回 `Maybe.None` |
| 检查方法 | `is_null(&self) -> Bool`、`is_scalar(&self) -> Bool`、`type_name(&self) -> Text` | 对于 `VArray` 和 `VMap`，标量检查返回 `false` |
| `value_equals` | `fn(&Value, &Value) -> Bool` | 结构相等性；浮点数按 IEEE-754 位模式（`to_bits()`）比较，`VMap` 按条目顺序比较 |
| `from_json` | `fn(&JsonValue) -> Value` | 无损转换；`JsonObject` 条目保留源映射的迭代顺序 |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | 拒绝重复的 `VMap` 键（`CeDuplicateMapKey`）、`VBytes`/`VTimestamp`/`VUuid`/`VDecimal`（`CeUnsupportedVariant`）以及 `VExtension`（`CeExtensionUnsupported`） |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | 保留最后一个重复映射键；将 `VTimestamp` 映射为 `JsonInt` 毫秒数，并将二进制变体渲染为带 `bytes:`、`uuid:`、`decimal:` 或 `ext(tag):` 前缀的小写十六进制字符串 |

例如，`VBytes([0_u8, 15_u8, 160_u8, 255_u8])` 在 `to_json_lossy` 下会转换为 `JsonString("bytes:000fa0ff")`。

## `jsonb` {#jsonb}

`core.encoding.jsonb` 实现了 **PostgreSQL** 二进制 JSONB 线缆封套格式：1 字节版本前缀（`0x01`）后接 UTF-8 JSON 文本。该模块由 `core.database.postgres.wire.codec` 直接使用。

:::note{title="PostgreSQL JSONB 与 SQLite JSONB 的区别"}
PostgreSQL JSONB 与 SQLite JSONB 仅名称相同，线格式完全不同。SQLite 的二进制 JSONB 使用无版本前缀的带标签半字节头部，位于 `core.database.sqlite.native.jsonb_binary_format`。请仅在面向 PostgreSQL 带版本前缀的线缆布局时使用 `core.encoding.jsonb`。
:::

```verum
mount core.encoding.jsonb.*;

public const JSONB_VERSION_1: Int = 1;

public type JsonbValue is {
    public version: Int,
    public json_text: Text,
};

public type JsonbError is
      JbeEmpty
    | JbeUnsupportedVersion(Int)
    | JbeBadUtf8
    | JbeBadJson(JsonError)
    | JbeBadValue(ConvertError);
```

| 项 | 签名 | 行为 |
|----|------|------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | 使用 `JSONB_VERSION_1` 包装文本 |
| `JsonbValue` 方法 | `version(&self) -> Int`、`as_text(&self) -> &Text`、`parse(&self) -> Result<JsonValue, JsonError>`、`equals(&self, &JsonbValue) -> Bool` | 访问封套字段或解析载荷 |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | 直接在前面添加 `0x01`，不重新解析或重新格式化 JSON 文本 |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | 校验版本字节（`1`）和 UTF-8；延迟 JSON 解析 |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | 直接与 `JsonValue` 往返转换 |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | 通过 `core.encoding.value.Value` 往返转换；在 `JbeBadValue` 中暴露 `ConvertError` |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON 规范化方案（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` 为密码学签名（JWS-on-JSON、W3C 可验证凭据、DID、Matrix 事件与已签名构建清单）生成确定性 JSON。`canonicalize` 直接输出规范的 UTF-8 字节序列；`canonicalize_value` 将字节包装为 `Text`；`canonicalize_str` 在规范化之前会先执行 `parse_strict`（即使跨越不同 Unicode 转义拼写，也会拒绝重复键）。

| 规则 | RFC 8785 | 效果 |
|------|----------|------|
| 按 UTF-16 代码单元对对象键排序 | §3.2.3 | `{"b":1,"a":2}` 变为 `{"a":2,"b":1}`（`O(n log n)` 归并排序） |
| 标记之间无空白符 | §3.2.4 | 紧凑输出 |
| 安全整数范围内的整数值浮点数折叠 | §3.2.2.1 | `1.0` 变为 `1` |
| 最小化字符串转义 | §3.2.1 | 仅转义 `"`、`\` 与控制字符 U+0000..U+001F |

辅助平面码位（U+10000+）在键比较前会展开为 UTF-16 代理对，从而使排序与标准 ECMAScript UTF-16 排序一致。非有限浮点数（`NaN`、±Inf）返回 `JcsError.UnsupportedValue`。

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON 指针（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, JsonPointerError, MAX_JSON_POINTER_BYTES,
    parse, format_json_pointer, resolve,
};

public const MAX_JSON_POINTER_BYTES: Int = 64 * 1024;

public type JsonPointer is {
    tokens: List<Text>,
};

public type JsonPointerError is
      Malformed(Text)
    | InvalidEscape(Text)
    | PointerTooLong { public limit_bytes: Int };

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

| 标记语法 | 含义 |
|----------|------|
| `""` | 文档根 |
| `"/foo"` | 属性 `"foo"` |
| `"/foo/0"` | 数组 `"foo"` 的索引 `0` |
| `"/a~1b"` | 属性 `"a/b"`（`~1` 反转义为 `/`） |
| `"/m~0n"` | 属性 `"m~n"`（`~0` 反转义为 `~`） |

`JsonPointer` 提供不可变构造与检查方法：`root()`、`from_tokens(&[Text])`、`is_root(&self) -> Bool`、`depth(&self) -> Int`、`push(&self, token: Text) -> JsonPointer` 以及 `parent(&self) -> JsonPointer`。

根据 RFC 6901 §4，数组索引标记禁止前导零（`"0"` 本身除外），读取时拒绝 `"-"`（`resolve` 返回 `Maybe.None`），并防范 64 位整数溢出。超过 `MAX_JSON_POINTER_BYTES`（64 KiB）的指针返回 `JsonPointerError.PointerTooLong`。

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON 补丁（RFC 6902） {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` 使用 RFC 6901 JSON 指针解析并原子地应用 RFC 6902 补丁数组。

```verum
mount core.encoding.json_patch.{
    JsonPatch, JsonPatchOp, JsonPatchError, parse, apply,
};

public type JsonPatchOp is
      Add     { path: JsonPointer, value: JsonValue }
    | Remove  { path: JsonPointer }
    | Replace { path: JsonPointer, value: JsonValue }
    | Move    { from: JsonPointer, path: JsonPointer }
    | Copy    { from: JsonPointer, path: JsonPointer }
    | Test    { path: JsonPointer, value: JsonValue };

public type JsonPatch is {
    ops: List<JsonPatchOp>,
};

public type JsonPatchError is
      Malformed(Text)
    | BadPointer(Text)
    | MissingField(Text)
    | TargetNotFound(Text)
    | TestFailed(Text)
    | InvalidOp(Text);

public fn parse(patch_text: &Text) -> Result<JsonPatch, JsonPatchError>;
public fn apply(doc: &mut JsonValue, patch: &JsonPatch) -> Result<(), JsonPatchError>;
```

| 操作 | 必需字段 | 行为 |
|------|----------|------|
| `add` | `path`、`value` | 设置对象成员、替换根 `""`，或者写入/追加（`"-"`）数组元素 |
| `remove` | `path` | 删除现有对象键或数组元素；若不存在则失败并返回 `TargetNotFound` |
| `replace` | `path`、`value` | 替换现有目标；若不存在则失败并返回 `TargetNotFound` |
| `move` | `from`、`path` | 读取并移除 `from`，然后写入 `path` |
| `copy` | `from`、`path` | 读取 `from` 并将副本写入 `path` |
| `test` | `path`、`value` | 使用 `JsonValue` 的 `PartialEq` 检查相等性；不匹配时失败并返回 `TestFailed` |

**原子性（RFC 6902 §5）：**`apply` 在执行操作序列之前会对 `doc` 进行深克隆。如果任何操作返回错误，`*doc` 会恢复为应用补丁前的快照，因此只有当整个补丁全部成功时调用方才会看到修改。

```verum
mount core.encoding.json.{parse as parse_json, stringify};
mount core.encoding.json_patch.{parse as parse_patch, apply, JsonPatchError};

fn patch_config(doc_text: &Text, patch_text: &Text) -> Result<Text, JsonPatchError> {
    let mut doc = match parse_json(doc_text) {
        Result.Ok(v) => v,
        Result.Err(_) => return Result.Err(JsonPatchError.Malformed("invalid target document")),
    };
    let patch = parse_patch(patch_text)?;
    apply(&mut doc, &patch)?;
    Result.Ok(stringify(&doc))
}
```

## `bson` — 二进制 JSON（BSON v1.1） {#bson-binary-json-bson-v1-1}

`core.encoding.bson` 以纯 Verum 实现 BSON v1.1 二进制文档编解码器，支持所有规范元素类型、小端成帧、流式文档构建以及用于内容哈希的确定性按键排序编码。

```verum
mount core.encoding.bson.*;

public const MAX_BSON_DOCUMENT_BYTES: Int = 16_777_216;
public const MAX_BSON_NESTING: Int = 100;
public const MAX_BSON_FIELDS: Int = 1_000_000;

public type BsonObjectId is { public bytes: List<Byte> };
public type BsonBinary is { subtype: Byte, data: List<Byte> };
public type BsonRegex is { pattern: Text, options: Text };
public type BsonTimestamp is { increment: UInt32, seconds: UInt32 };
public type BsonDocument is { public fields: List<(Text, BsonValue)> };
public type BsonDocumentBuilder is { fields: List<(Text, BsonValue)> };

public type BsonValue is
      BsonV_Double(Float)
    | BsonV_String(Text)
    | BsonV_Document(Heap<BsonDocument>)
    | BsonV_Array(List<BsonValue>)
    | BsonV_Binary(BsonBinary)
    | BsonV_ObjectId(BsonObjectId)
    | BsonV_Bool(Bool)
    | BsonV_Datetime(Int)
    | BsonV_Null
    | BsonV_Regex(BsonRegex)
    | BsonV_Code(Text)
    | BsonV_Int32(Int)
    | BsonV_Timestamp(BsonTimestamp)
    | BsonV_Int64(Int)
    | BsonV_Decimal128(List<Byte>)
    | BsonV_MinKey
    | BsonV_MaxKey;

public type BsonError is
      BsonE_Truncated(Int)
    | BsonE_BadType(Byte)
    | BsonE_BadLength(Int)
    | BsonE_BadUtf8
    | BsonE_NestingTooDeep
    | BsonE_TooManyFields(Int)
    | BsonE_DocumentTooLarge(Int)
    | BsonE_BadDecimal128
    | BsonE_TrailingBytes(Int)
    | BsonE_MissingDocumentTerminator;
```

### 函数与类型 {#functions-and-types}

| 项 | 签名 / 方法 | 说明 |
|----|-------------|------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | 保留字段插入顺序 |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | 按原始 UTF-8 字节字典序排序文档键，以支持内容确定性哈希 |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | 返回 `BsonV_Document(Heap<BsonDocument>)`；拒绝尾部多余字节（`BsonE_TrailingBytes`） |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | 结构相等性；浮点数按 `to_bits()` 比较 |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`、`as_bytes(&self)`、`timestamp_seconds(&self) -> Int`、`compare(&self, &BsonObjectId) -> Int`、`equals(&self, &BsonObjectId) -> Bool` | 12 字节 ObjectId；前 4 字节为大端纪元秒数 |
| `BsonDocument` | `empty()`、`from_pairs(List<(Text, BsonValue)>)`、`len(&self) -> Int`、`get(&self, key: &Text) -> Maybe<&BsonValue>`、`equals(&self, &BsonDocument) -> Bool` | 对顺序敏感的字段列表 |
| `BsonDocumentBuilder` | `new()`、`with_capacity(n: Int)`、`add(mut self, key: Text, value: BsonValue)`、类型化辅助方法 `add_double`、`add_string`、`add_int32`、`add_int64`、`add_bool`、`add_null`、`add_datetime`、`add_object_id`、`add_binary`、`add_document`、`add_array`、`add_regex`、`add_code`、`add_min_key`、`add_max_key`，以及 `build(self) -> BsonDocument` | 流式文档装配 |
| 线格式常量 | 类型标签 `BSON_DOUBLE`（`0x01`）至 `BSON_MAX_KEY`（`0x7F`）和 `BSON_MIN_KEY`（`0xFF`）；二进制子类型 `BSON_BIN_GENERIC`（`0x00`）至 `BSON_BIN_SENSITIVE`（`0x08`） | 匹配 BSON v1.1 线格式规范 |

已弃用的线标签（`0x06` Undefined、`0x0C` DBPointer、`0x0E` Symbol、`0x0F` Code-with-scope）在 `decode` 时会被接受并映射为现代替代项（`BsonV_Null`、`BsonV_String` 或丢弃作用域的 `BsonV_Code`）；重新编码时始终发出规范的替代标签。`BsonDocument.equals` 对键顺序敏感；若需要与键顺序无关的等价性判断，请比较由 `encode_canonical` 生成的字节序列。

```verum
mount core.encoding.bson.{
    BsonDocumentBuilder, BsonValue, BsonError,
    encode_canonical, decode,
};

fn round_trip_bson() -> Result<Bool, BsonError> {
    let doc = BsonDocumentBuilder.with_capacity(3)
        .add_string("user", "alice")
        .add_int64("seq", 42)
        .add_bool("active", true)
        .build();
    let wire = encode_canonical(&doc);
    let decoded = decode(wire.as_slice())?;
    Result.Ok(decoded is BsonValue.BsonV_Document(_))
}
```

## `cbor` — 简明二进制对象表示（RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

```verum
mount core.encoding.cbor.*;

public const MAX_CBOR_NESTING: Int = 128;
public const MAX_CBOR_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_CBOR_MAP_ENTRIES: Int = 1_000_000;

public type CborValue is
      CborUint(UInt64)
    | CborNint(UInt64)
    | CborBytes(List<Byte>)
    | CborText(Text)
    | CborArray(List<CborValue>)
    | CborMap(List<(CborValue, CborValue)>)
    | CborTag { tag: UInt64, value: Heap<CborValue> }
    | CborBool(Bool)
    | CborNull
    | CborUndefined
    | CborF64(Float);

public type CborError is
      Truncated(Int)
    | InvalidHeader(Byte)
    | InvalidUtf8
    | InvalidIndefinite
    | NestingTooDeep
    | ArrayTooLarge
    | MapTooLarge
    | TrailingBytes(Int);

public fn from_signed(v: Int) -> CborValue;
public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;
```

用于 COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn 认证与 CoAP 载荷的紧凑自描述二进制格式。`from_signed(v)` 将非负值编码为 `CborUint`（主类型 0），将负值编码为 `CborNint((-1 - v) as UInt64)`（主类型 1），其中载荷 `0` 表示 `-1`。

`CborValue` 公开返回 `Maybe` 的读取访问器：

| 方法 | 返回类型 | 说明 |
|------|----------|------|
| `as_int(&self)` | `Maybe<Int>` | 当数值可放入有符号 `Int` 时，同时处理 `CborUint` 与 `CborNint` |
| `as_text(&self)` | `Maybe<Text>` | 克隆 `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | 提取 `CborMap` 条目 |
| `as_array(&self)` | `Maybe<List<CborValue>>` | 提取 `CborArray` 项 |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | 克隆 `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | 提取 `CborBool` |

解码器同时接受定长和不定长形式；编码器始终按照 RFC 8949 §4.1 输出定长编码。半精度（`f16`）和单精度（`f32`）载荷通过逐位精确转换扩展为 `CborF64`。格式错误的 UTF-8 文本字符串——包括不定长分块中将多字节 Unicode 标量值跨越块边界拆分的情况——返回 `CborError.InvalidUtf8`。`encode_canonical` 按照 RFC 8949 §4.2 按编码字节序对映射键排序，以支持确定性签名。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.*;

public const MAX_MSGPACK_NESTING: Int = 128;
public const MAX_MSGPACK_ARRAY_ITEMS: Int = 1_000_000;
public const MAX_MSGPACK_MAP_ENTRIES: Int = 1_000_000;
public const MAX_MSGPACK_STRING_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_BIN_BYTES: Int = 32 * 1024 * 1024;
public const MAX_MSGPACK_EXT_BYTES: Int = 32 * 1024 * 1024;

public type MsgPackValue is
      Nil
    | Bool(Bool)
    | PositiveInt(UInt64)
    | NegativeInt(Int)
    | Float32(Float)
    | Float64(Float)
    | Str(Text)
    | Bin(List<Byte>)
    | Array(List<MsgPackValue>)
    | Map(List<(MsgPackValue, MsgPackValue)>)
    | Ext { type_id: Int, data: List<Byte> };

public type MsgPackError is
      Truncated(Int)
    | InvalidPrefix(Byte)
    | InvalidUtf8
    | NestingTooDeep
    | ArrayTooLarge { declared: Int, limit: Int }
    | MapTooLarge { declared: Int, limit: Int }
    | StringTooLong { declared: Int, limit: Int }
    | BinTooLong { declared: Int, limit: Int }
    | ExtTooLong { declared: Int, limit: Int }
    | TrailingBytes(Int);

public fn encode(v: &MsgPackValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<MsgPackValue, MsgPackError>;
```

编码器会为每个整数与容器自动选择最小的线缆表示。解码器处理所有固定长度以及 8 位、16 位和 32 位长度变体，严格校验 `Str` 的 UTF-8（`InvalidUtf8`），同时在 `Bin` 和 `Ext` 中保留任意字节序列，并拒绝根值之后的尾部多余字节（`TrailingBytes`）。全部六个 `MAX_MSGPACK_*` 限制用于约束不受信任输入引发的内存分配和递归深度。

## `base64` — RFC 4648 §4 / §5 {#base64-rfc-4648-4-5}

```verum
mount core.encoding.base64.*;

public type Base64Error is {
    public kind: Base64ErrorKind,
    public position: Int,
    public message: Text,
};

public type Base64ErrorKind is
      InvalidChar
    | InvalidLength
    | InvalidPadding;

public fn encode(input: &[Byte]) -> Text;
public fn encode_url(input: &[Byte]) -> Text;
public fn encode_url_no_pad(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url_no_pad(input: &Text) -> Result<List<Byte>, Base64Error>;
```

`encode` 使用标准的 `+`/`/` 字母表及 `=` 填充。`encode_url`（及其显式别名 `encode_url_no_pad`）使用无填充的 URL 安全 `-`/`_` 字母表，符合 JOSE/JWT 约定。`decode_url_no_pad` 是 `decode_url` 的别名。

### 规范性 {#canonicality}

两个解码器均强制执行 RFC 4648 §3.5：最后一个字符中的非有效尾随比特必须为零（否则返回 `Base64ErrorKind.InvalidPadding`）。两者同样拒绝非规范的填充形态，从而确保不同的编码字符串在令牌或指纹校验中无法指向同一个字节载荷：

| `n % 4` | 标准 `decode` | URL 安全 `decode_url` |
|---------|---------------|-----------------------|
| 0 | 接受（校验 0、1 或 2 个填充符以及尾组匹配） | 接受（若存在 `=` 则适用相同规则） |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength`（悬空字符） |
| 2 | 要求 `==`（`AABB==`）；拒绝 `AA`（`InvalidLength`） | 接受 `AA`（无填充）或 `AA==`；拒绝 `AA=`（`InvalidLength`） |
| 3 | 要求 `=`（`AAA=`）；拒绝 `AAA`（`InvalidLength`） | 接受 `AAA`（无填充）或 `AAA=`；拒绝 `AAA==`（`InvalidLength`） |

长度为 4 的倍数但填充格式错误的字符串（例如超过两个 `=` 字符、`A===` 或非零尾随比特）会报告 `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="字节切片 API（&[Byte] / List<Byte>）"}
与编码为 `Text` 并从 `&Text` 解码的 `core.encoding.base64` 和 `core.encoding.hex` 不同，**`core.encoding.base32` 与 `core.encoding.base58` 直接在 `&[Byte]` 上运行并返回 `List<Byte>`**。与 `Text` 互操作时请使用 `.as_bytes()` 或 `Text.from_utf8(...)` 进行转换。
:::

```verum
mount core.encoding.base32.{
    Base32Alphabet, Base32Error,
    encode, decode, decode_no_pad,
    encode_hex, decode_hex, decode_hex_no_pad,
};

public type Base32Alphabet is
      Standard
    | ExtendedHex;

public type Base32Error is
      InvalidCharacter(Byte)
    | InvalidLength(Int)
    | TrailingBits;

public fn encode(src: &[Byte]) -> List<Byte>;
public fn decode(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn encode_hex(src: &[Byte]) -> List<Byte>;
public fn decode_hex(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
public fn decode_hex_no_pad(src: &[Byte]) -> Result<List<Byte>, Base32Error>;
```

`Standard` 字母表（`A-Z`、`2-7`）用于 TOTP/HOTP 密钥与 onion v3 地址。`ExtendedHex` 字母表（`0-9`、`A-V`）保留逐字节排序顺序，用于 DNSSEC NSEC3 哈希所有者名称。编码器输出大写字母并使用 `=` 填充至 8 字节的倍数；解码器不区分大小写。

### 规范性 {#canonicality-1}

末尾五元组中未使用的低位比特必须为零（`Base32Error.TrailingBits`）。仅接受 RFC 4648 规范的填充数量 `{0, 1, 3, 4, 6}`；非规范计数会失败并返回 `Base32Error.InvalidLength(pad)`：

| `pad` | 是否有效 | 编码的字节数 |
|-------|----------|--------------|
| 0 | 是 | 5（完整块） |
| 1 | 是 | 4 |
| 2 | 否 | 非规范 |
| 3 | 是 | 3 |
| 4 | 是 | 2 |
| 5 | 否 | 非规范 |
| 6 | 是 | 1 |
| 7, 8 | 否 | 非规范 |

`decode_no_pad` 与 `decode_hex_no_pad` 会忽略 ASCII 空白符，并在执行相同的规范性与尾随比特校验之前接受无填充输入（例如身份验证器 QR 密钥）。

## `base58` — 比特币风格 Base58 与 Base58Check {#base58-bitcoin-style-base58-and-base58check}

与 `base32` 类似，`core.encoding.base58` 在 `&[Byte]` 输入上操作并返回 `List<Byte>` 输出，而非 `Text`。

```verum
mount core.encoding.base58.{
    BASE58_ALPHABET, MAX_BASE58_INPUT_BYTES, Base58Error,
    encode, decode, encode_check, decode_check,
};

public const BASE58_ALPHABET: [Byte; 58] = ...;
public const MAX_BASE58_INPUT_BYTES: Int = 64 * 1024;

public type Base58Error is
      InvalidCharacter(Byte)
    | ChecksumMismatch
    | TruncatedChecksum
    | InputTooLong { public len: Int, public limit: Int };

public fn encode(input: &[Byte]) -> List<Byte>;
public fn decode(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
public fn encode_check(payload: &[Byte]) -> List<Byte>;
public fn decode_check(input: &[Byte]) -> Result<List<Byte>, Base58Error>;
```

字母表 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` 省去了 `0`、`O`、`I` 和 `l`，以避免视觉抄写错误。前导 `0x00` 字节与前导 `'1'` 字节一一对应。`encode_check` / `decode_check` 会附加并校验 4 字节的双 SHA-256 尾部校验和。

由于 58 进制转换使用解码复杂度为 `O(N^2)` 的大整数算术，`decode` 强制执行 `MAX_BASE58_INPUT_BYTES`（64 KiB）上限，对更大的输入返回 `Base58Error.InputTooLong`。对于大块二进制载荷请使用 `base64`。

## `hex` — RFC 4648 §8 {#hex-rfc-4648-8}

```verum
mount core.encoding.hex.*;

public type HexError is {
    public kind: HexErrorKind,
    public position: Int,
    public message: Text,
};

public type HexErrorKind is
      InvalidChar
    | InvalidLength;

public fn encode(input: &[Byte]) -> Text;
public fn encode_upper(input: &[Byte]) -> Text;
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

`encode` 输出小写数字（`0-9`、`a-f`）；`encode_upper` 输出大写（`0-9`、`A-F`）。`decode` 同时接受大小写，对奇数长度输入返回 `HexError { kind: HexErrorKind.InvalidLength, position, message }`，对无效字符返回 `HexErrorKind.InvalidChar`。

## `pem` — RFC 7468 {#pem-rfc-7468}

```verum
mount core.encoding.pem.*;

public const PEM_MAX_BODY_BYTES: Int = 16 * 1024 * 1024;
public const PEM_MAX_INPUT_BYTES: Int = 64 * 1024 * 1024;
public const PEM_MAX_LABEL_BYTES: Int = 256;

public type PemBlock is {
    public label: Text,
    public contents: List<Byte>,
};

public type PemError is
      NoBlockFound
    | MismatchedLabels(Text)
    | Base64Failed
    | Malformed(Text)
    | TooLarge(Int);

public type PemReader is { ... };

public fn encode_block(label: &Text, contents: &[Byte]) -> Text;
public fn encode_bundle(blocks: &List<PemBlock>) -> Text;
public fn decode_one(input: &Text) -> Result<PemBlock, PemError>;
public fn decode_all(input: &Text) -> Result<List<PemBlock>, PemError>;
```

`encode_block` 与 `encode_bundle` 输出规范的 `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` 封套，其中 Base64 每 64 个字符换行。`decode_all` 按顺序校验每个块并按照 RFC 7468 §2 跳过块间序言文本（当不存在块时返回空 `List`）。`decode_one` 校验整个捆绑包并返回其第一个块（或返回 `PemError.NoBlockFound`）。若需在不扫描捆绑包其余部分的情况下进行增量流式读取，请使用 `PemReader.new(&text)?` 构造 `PemReader`，并循环调用 `reader.next_block()` 直至返回 `Maybe.None`。

## `varint` — SQLite 与 QUIC 变长整数 {#varint-sqlite-and-quic-varints}

```verum
mount core.encoding.varint.*;

public const QUIC_VARINT_MAX: UInt64 = 0x3FFFFFFFFFFFFFFF_u64;

public type VarintError is {
    kind: VarintErrorKind,
    position: Int,
    message: Text,
};

public type VarintErrorKind is
      Truncated
    | Overflow;
```

### SQLite 1–9 字节变长整数 {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite 文件格式使用的大端 1–9 字节编码：第 1–8 字节携带 7 个数据比特和 1 个 MSB 延续位，到达第 9 字节时携带 8 个数据比特且无延续位。覆盖完整的有符号 `Int64` 范围；由于第 63 位被置位，负值始终使用 9 字节形态。

### QUIC 1/2/4/8 字节变长整数（RFC 9000 §16） {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

首字节的高两位选择线缆宽度：`00` = 1 字节（6 比特，`< 64`）、`01` = 2 字节（14 比特，`< 16,384`）、`10` = 4 字节（30 比特，`< 1,073,741,824`）、`11` = 8 字节（62 比特，最高至 `QUIC_VARINT_MAX = 2^62 - 1`）。编码器输出最短形式；解码器接受任何有效的 RFC 9000 §16 宽度。

:::warning{title="元组返回约定与溢出行为"}
- `sqlite_decode(buf, start)` 返回 `(value, bytes_consumed)`（1..9），而 `quic_decode(buf, start)` 返回 `(value, next_pos)`（`start + len`）。`sqlite_skip` 和 `quic_skip` 均返回下一个游标位置 `start + len`。
- 若 `value > QUIC_VARINT_MAX`，`quic_encode_into` 与 `quic_encode` 会**触发 panic**。在不受信任的协议边界处请使用 `quic_try_encode_into`，它会返回 `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`。
:::

## `der` — ASN.1 辨别编码规则（X.690） {#der-asn-1-distinguished-encoding-rules-x-690}

```verum
mount core.encoding.der.*;

public type TagClass is Universal | Application | ContextSpecific | Private;

public type Tag is {
    public class_: TagClass,
    public constructed: Bool,
    public number: UInt32,
};

public type DerErrorKind is
      UnexpectedEndOfInput
    | MalformedDer
    | UnexpectedTag
    | LengthOverflow
    | TrailingBytes
    | InvalidOid
    | InvalidBoolean
    | InvalidInteger
    | InvalidBitString
    | InvalidTime;

public type DerError is {
    public kind: DerErrorKind,
    public position: Int,
    public message: Text,
};
```

通用标签常量涵盖 X.509/PKIX 集合：`TAG_BOOLEAN`（`0x01`）、`TAG_INTEGER`（`0x02`）、`TAG_BIT_STRING`（`0x03`）、`TAG_OCTET_STRING`（`0x04`）、`TAG_NULL`（`0x05`）、`TAG_OID`（`0x06`）、`TAG_UTF8_STRING`（`0x0C`）、`TAG_SEQUENCE`（`0x10`）、`TAG_SET`（`0x11`）、`TAG_PRINTABLE_STRING`（`0x13`）、`TAG_T61_STRING`（`0x14`）、`TAG_IA5_STRING`（`0x16`）、`TAG_UTC_TIME`（`0x17`）、`TAG_GENERALIZED_TIME`（`0x18`）、`TAG_VISIBLE_STRING`（`0x1A`）、`TAG_UNIVERSAL_STRING`（`0x1C`）和 `TAG_BMP_STRING`（`0x1E`）。

### `DerReader` 与编码器 {#derreader-and-encoders}

| 类别 | API | 说明 |
|------|-----|------|
| 构造与游标 | `DerReader.new(input: &[Byte])`、`remaining()`、`is_at_end()`、`position()`、`skip_to_end()`、`expect_end()` | `new` 将输入复制到一个拥有所有权的 `List<Byte>` 中 |
| 窥视与跨度 | `peek_tag()`、`peek_is_context(tag: UInt32)`、`peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`、`buffer_copy_region(start, end)` | 在不推进游标的前提下检查后续元素或提取原始 TBS 字节 |
| 分帧 | `read_tag_length()`、`skip_element()`、`read_universal(tag, constructed)`、`read_sequence()`、`read_set()`、`read_explicit(context_tag)` | `read_sequence`/`read_set`/`read_explicit` 返回带边界的子读取器 |
| 原语 | `read_boolean()`、`read_integer_raw()`、`read_int64()`、`read_null()`、`read_octet_string()`、`read_bit_string() -> Result<BitString, DerError>`、`read_oid() -> Result<List<UInt32>, DerError>` | 严格的 DER 检查（规范布尔值 `0x00`/`0xFF`、最短整数编码、有效未使用比特 `0..=7`） |
| 字符串与时间 | `read_printable_string()`、`read_utf8_string()`、`read_ia5_string()`、`read_utc_time()`、`read_generalized_time()` | `DerTime.unix_seconds()` 返回有符号 `Int64` UTC 纪元秒数（UTCTime `50..=99` → 1950–1999，`00..=49` → 2000–2049） |
| 编码器 | `encode_sequence(elements: &[Byte])`、`encode_bit_octets(bits: &[Byte])`、`encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | 输出规范 DER TLV 元素 |

`BitString.into_parts(self)` 消耗比特串并返回包含载荷八位字节与尾部未使用比特计数的 `(List<Byte>, UInt8)`。X.509 调用方可以通过 `core.security.x509` 中的 `CertValidity.unix_bounds()` 检查有效期窗口。

## 另请参阅 {#see-also}

- [`core.hash`](/zh/docs/stdlib/hash) — 与 JCS、Base58Check 及 BSON 规范化配合使用的密码学与非密码学摘要
- [`core.security.auth-primitives`](/zh/docs/stdlib/security/auth-primitives) — JWT（URL 安全 Base64 + JSON）与 COSE（CBOR 规范编码）
- [`core.database.postgres`](/zh/docs/stdlib/database-postgres) — 使用 `core.encoding.jsonb` 的 PostgreSQL 驱动
- [JSON 实战指南](/zh/docs/cookbook/json) — 基于 `JsonValue` 的模式校验与类型化提取模式
