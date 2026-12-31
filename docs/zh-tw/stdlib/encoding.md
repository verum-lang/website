---
sidebar_position: 34
title: "encoding（資料編碼）"
description: "純 Verum 資料編碼與序列化，涵蓋 JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint 與 DER。"
status: partial
status_detail: "Varint 在直譯器下為穩定狀態；hex、base64、base32、base58、json、jsonb、value、jcs、json_pointer、json_patch、bson、cbor、msgpack 與 der 具備 partial 直譯器涵蓋；pem 仍為未驗證狀態，原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/encoding"
canonicalSha256: "00383e1bb1efa03a"
slug: "/zh-tw/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**Ring 2（`data`）— 純 Verum 資料編碼與序列化**

`core.encoding` 為文字、二進位與密碼學線路格式提供純 Verum 編碼器、解碼器與正規化公用程式，無須仰賴 C FFI。所有解碼器皆強制實施明確的巢狀深度、長度或大小上限，以防範惡意輸入。

## 選擇格式 {#choosing-a-format}

| 需求 | 子模組 | 備註 |
|------|--------|------|
| 人類可讀組態、REST API、日誌 | `core.encoding.json` | 嚴格 RFC 8259 剖析器，具備受限的 `parse_strict` 與 `decode_bytes_strict` |
| 跨編解碼器的格式無關交換 | `core.encoding.value` | 通用 `Value` ADT，具備明確的有損／無損轉換 |
| 用於簽章或雜湊的決定性 JSON | `core.encoding.jcs` | RFC 8785 UTF-16 鍵排序與精簡輸出 |
| 定址或修補 JSON 子樹 | `core.encoding.json_pointer`、`core.encoding.json_patch` | RFC 6901 指標與原子性 RFC 6902 修補套用 |
| PostgreSQL 二進位 JSONB 線路酬載 | `core.encoding.jsonb` | 帶版本前綴的 UTF-8 JSON 封包（`0x01`）；與 SQLite JSONB 不同 |
| 文件儲存、ObjectId、具型別二進位文件 | `core.encoding.bson` | BSON v1.1，具備保留插入順序與正規化編碼器 |
| 精簡自描述二進位格式、COSE、WebAuthn | `core.encoding.cbor` | RFC 8949 確定／不定長度解碼與 §4.2 決定性編碼 |
| 精簡二進位 JSON 替代方案（RPC、快取） | `core.encoding.msgpack` | 完整 MessagePack 線路型別（包含 `Ext`） |
| URL 安全或標準位元組轉文字傳輸 | `core.encoding.base64`、`core.encoding.hex` | 接收與回傳 `Text` / `&Text` |
| TOTP 密鑰、DNSSEC NSEC3、Bitcoin/IPFS ID | `core.encoding.base32`、`core.encoding.base58` | 接收與回傳 `&[Byte]` / `List<Byte>` |
| X.509 憑證、金鑰、PKIX 結構 | `core.encoding.pem`、`core.encoding.der` | RFC 7468 PEM 封裝與嚴格 X.690 DER 游標／編碼器 |
| 精簡整數線路封裝 | `core.encoding.varint` | SQLite 1–9 位元組 varint 與 QUIC 1/2/4/8 位元組 varint |

**LEB128**（Protocol Buffers 小端序 varint）直接附屬於其線路格式所在的 `core.protobuf.wire`，而不在此重複實作。

## 快速入門 {#quick-start}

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

## 子模組 {#submodules}

| 子模組 | 用途 | 規格 |
|--------|------|------|
| `encoding.json` | 將 JSON 剖析為 `JsonValue` 與序列化 | RFC 8259 |
| `encoding.value` | 通用無綱要（schema-less）`Value` ADT 與 JSON 轉換 | `core.encoding.value` |
| `encoding.jsonb` | PostgreSQL 帶版本前綴的二進位 JSONB 封包 | PostgreSQL wire v1 |
| `encoding.jcs` | JSON 正規化方案（簽章決定性） | RFC 8785 |
| `encoding.json_pointer` | 用於查詢 JSON 子值的路徑語法 | RFC 6901 |
| `encoding.json_patch` | 原子性 JSON Patch 文件轉換 | RFC 6902 |
| `encoding.bson` | 二進位 JSON 文件編解碼器，支援正規化編碼 | BSON v1.1 |
| `encoding.cbor` | 精簡二進位物件表示法（CBOR） | RFC 8949 |
| `encoding.msgpack` | MessagePack 二進位編碼器與解碼器 | MessagePack 規格 |
| `encoding.base64` | Base64 標準與 URL 安全編解碼器（`Text`） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32 Standard 與 ExtendedHex 編解碼器（`List<Byte>`） | RFC 4648 §6 / §7 |
| `encoding.base58` | 比特幣風格 Base58 與 Base58Check（`List<Byte>`） | Base58 / Base58Check |
| `encoding.hex` | 小寫／大寫十六進位編碼器與解碼器（`Text`） | RFC 4648 §8 |
| `encoding.pem` | 用於 DER 位元組資料的 PEM 文字封包 | RFC 7468 |
| `encoding.varint` | SQLite 1–9 位元組 varint 與 QUIC 1/2/4/8 位元組 varint | SQLite / RFC 9000 §16 |
| `encoding.der` | ASN.1 辨別編碼規則（DER）讀取器與編碼器 | X.690 |

傘狀模組 `core.encoding` 跨子模組重新匯出核心型別與錯誤定義，包括 `JsonValue`、`JsonError`、`JsonErrorKind`、`parse`、`parse_value`、`stringify`、`stringify_pretty`、`Value`、`ConvertError`、`JsonbValue`、`JsonbError`、`JSONB_VERSION_1`、`BsonValue`、`BsonDocument`、`BsonDocumentBuilder`、`BsonObjectId`、`BsonBinary`、`BsonRegex`、`BsonTimestamp`、`BsonError`、`CborValue`、`CborError`、`MAX_CBOR_NESTING`、`Base64Error`、`Base64ErrorKind`、`Base32Error`、`Base58Error`、`HexError`、`HexErrorKind`、`VarintError`、`VarintErrorKind`、`QUIC_VARINT_MAX`、`DerReader`、`DerError`、`DerErrorKind`、`Tag`、`TagClass`、`BitString` 與 `Time`（`DerTime` 之重新匯出）。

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

### 函式、存取子與建構器 {#functions-accessors-and-builders}

| 項目 | 簽章 | 備註 |
|------|------|------|
| `parse` / `decode` | `fn(&Text) -> Result<JsonValue, JsonError>` | 完整文件；拒絕尾隨語彙基元；重複鍵採最後出現者 |
| `parse_strict` | `fn(&Text, max_bytes: Int) -> Result<JsonValue, JsonError>` | 在配置前強制執行位元組上限，並拒絕解碼後重複的鍵（`DuplicateKey`） |
| `decode_bytes` | `fn(&[Byte]) -> Result<JsonValue, JsonError>` | 透過 `Text.from_utf8_lossy` 進行有損 UTF-8 轉換後執行 `parse` |
| `decode_bytes_strict` | `fn(&[Byte], max_bytes: Int) -> Result<JsonValue, JsonError>` | 拒絕無效 UTF-8（於精確位元組位置回報 `InvalidUnicode`）、強制執行 `max_bytes`，並拒絕重複鍵 |
| `parse_value` | `fn(&Text) -> Result<JsonValue, JsonError>` | 剖析單一前導 JSON 值並忽略尾隨輸入 |
| `stringify` / `encode` | `fn(&JsonValue) -> Text` | 依對映表疊代順序進行精簡序列化 |
| `stringify_pretty` | `fn(&JsonValue) -> Text` | 以兩個空格縮排的序列化 |
| `JsonValue` 存取子 | `is_null`、`as_bool`、`as_int`、`as_float`、`as_string`、`as_array`、`as_array_mut`、`as_object`、`as_object_mut` | 回傳 `Bool` 或 `Maybe<...>` 以進行具型別擷取 |
| 建構器 | `json_null`、`json_bool`、`json_int`、`json_number`、`json_float`、`json_string`、`json_array`、`json_object` | 用於建立 `JsonValue` 的自由函式建構子 |

### 語意與內建限制 {#semantics-and-built-in-limits}

`JsonValue` 實作 `PartialEq` 並衍生 `Clone`（`CborValue`、`Base32Alphabet` 與 `DerTime` 亦衍生 `Clone`，且每個 `core.encoding` 錯誤型別皆實作 `Display`、`Debug`、`PartialEq` 與 `Eq`）。陣列依序逐元素比較；物件不分插入順序比較鍵與對應值；字串依 Unicode 內容比較。當 `JsonInt` 與 `JsonFloat` 表示完全相同的數學數值時，兩者比較為相等（`9007199254740993` 與 `9007199254740992.0` 不相等）。直接建構的 `JsonFloat(Float.nan())` 與自身比較為不相等，即使位於陣列或物件內部亦然。

所有剖析器進入點皆強制執行內部安全上限：巢狀深度 256（`DepthLimit`）、單一字串長度 32 MiB（`StringTooLong`）、陣列長度 1,000,000 個項目（`ArrayTooLarge`），以及物件大小 1,000,000 個鍵（`ObjectTooLarge`）。`parse_strict` 與 `decode_bytes_strict` 另會拒絕負數上限（`InvalidLimit`）、超過 `max_bytes` 的輸入（`DocumentTooLarge`），以及即使透過 Unicode 跳脫字元拼寫不同但實質重複的鍵（例如 `"name"` 與 `"\u006eame"`）。

`JsonError` 記錄從 1 起算的 `line`、從 1 起算的 UTF-8 位元組 `column`，以及從 0 起算的 `byte_offset`。剖析會建置擁有所有權的值樹狀結構（`Text`、`List`、`Map`）並一律產生 `JsonValue`；關於明確的欄位驗證，請參閱 [JSON 實戰手冊](/zh-tw/docs/cookbook/json)。呼叫 `stringify` 或 `stringify_pretty` 前，請先驗證浮點數是否為有限值。

## `value` {#value}

`core.encoding.value` 定義了跨編碼器共用的通用無綱要 `Value` ADT，使轉換與驗證管線無須綁定單一線路表示法。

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

| 項目 | 簽章 | 行為 |
|------|------|------|
| 建構子 | `Value.null`、`bool_`、`int_`、`float_`、`text`、`bytes`、`array`、`map`、`timestamp_ms`、`extension` | 直接建構 `Value` 變體 |
| 驗證建構子 | `Value.uuid(List<Byte>) -> Maybe<Value>`、`Value.decimal128(List<Byte>) -> Maybe<Value>` | 要求恰好 16 位元組；否則回傳 `Maybe.None` |
| 檢視 | `is_null(&self) -> Bool`、`is_scalar(&self) -> Bool`、`type_name(&self) -> Text` | 對於 `VArray` 與 `VMap`，純量檢查為 false |
| `value_equals` | `fn(&Value, &Value) -> Bool` | 結構等價性；浮點數依 IEEE-754 位元樣式（`to_bits()`）比較，且 `VMap` 依項目順序比較 |
| `from_json` | `fn(&JsonValue) -> Value` | 無損轉換；`JsonObject` 項目保留來源對映表的疊代順序 |
| `to_json` | `fn(&Value) -> Result<JsonValue, ConvertError>` | 拒絕重複的 `VMap` 鍵（`CeDuplicateMapKey`）、`VBytes`/`VTimestamp`/`VUuid`/`VDecimal`（`CeUnsupportedVariant`）以及 `VExtension`（`CeExtensionUnsupported`） |
| `to_json_lossy` | `fn(&Value) -> JsonValue` | 保留最後一個重複的對映表鍵；將 `VTimestamp` 對應為 `JsonInt` 毫秒數，並將二進位變體呈現為帶有 `bytes:`、`uuid:`、`decimal:` 或 `ext(tag):` 前綴的小寫十六進位字串 |

例如，`VBytes([0_u8, 15_u8, 160_u8, 255_u8])` 在 `to_json_lossy` 下會轉成 `JsonString("bytes:000fa0ff")`。

## `jsonb` {#jsonb}

`core.encoding.jsonb` 實作 **PostgreSQL** 二進位 JSONB 線路封包：1 位元組的版本前綴（`0x01`），後接 UTF-8 JSON 文字。它由 `core.database.postgres.wire.codec` 直接使用。

:::note{title="PostgreSQL JSONB 與 SQLite JSONB"}
PostgreSQL JSONB 與 SQLite JSONB 僅名稱相同，線路格式並不相通。SQLite 的二進位 JSONB 使用帶標籤的半位元組（nibble）標頭且無版本前綴，位於 `core.database.sqlite.native.jsonb_binary_format`。請僅針對 PostgreSQL 帶版本前綴的線路佈局使用 `core.encoding.jsonb`。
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

| 項目 | 簽章 | 行為 |
|------|------|------|
| `JsonbValue.new` | `fn(json_text: Text) -> JsonbValue` | 以 `JSONB_VERSION_1` 包裝文字 |
| `JsonbValue` 方法 | `version(&self) -> Int`、`as_text(&self) -> &Text`、`parse(&self) -> Result<JsonValue, JsonError>`、`equals(&self, &JsonbValue) -> Bool` | 存取封包欄位或剖析酬載 |
| `encode` | `fn(json_text: &Text) -> List<Byte>` | 直接加上 `0x01` 前綴，不重新剖析或重新排版 JSON 文字 |
| `decode` | `fn(bytes: &[Byte]) -> Result<JsonbValue, JsonbError>` | 驗證版本位元組（`1`）與 UTF-8；延後 JSON 剖析 |
| `encode_json` / `decode_json` | `fn(&JsonValue) -> List<Byte>` / `fn(&[Byte]) -> Result<JsonValue, JsonbError>` | 直接與 `JsonValue` 來回轉換 |
| `encode_value` / `decode_value` | `fn(&Value) -> Result<List<Byte>, JsonbError>` / `fn(&[Byte]) -> Result<Value, JsonbError>` | 透過 `core.encoding.value.Value` 來回轉換；將 `ConvertError` 包裝在 `JbeBadValue` 中回報 |

```verum
mount core.encoding.jsonb.{encode, decode_json, JsonbError};

fn round_trip_jsonb() -> Result<Bool, JsonbError> {
    let raw = "{\"role\":\"admin\",\"level\":3}";
    let wire = encode(&raw);
    let doc = decode_json(wire.as_slice())?;
    Result.Ok(doc.as_object().is_some())
}
```

## `jcs` — JSON 正規化方案（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

```verum
mount core.encoding.jcs.{canonicalize, canonicalize_value, canonicalize_str, JcsError};

public type JcsError is
      JsonParseFailed(JsonError)
    | UnsupportedValue(Text);

public fn canonicalize(v: &JsonValue) -> Result<List<Byte>, JcsError>;
public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

`core.encoding.jcs` 為密碼學簽章（JWS-on-JSON、W3C 可驗證憑證、DID、Matrix 事件與已簽章建置清單）產生決定性的 JSON。`canonicalize` 直接輸出正規的 UTF-8 位元組序列；`canonicalize_value` 將位元組包裝為 `Text`；`canonicalize_str` 則會先執行 `parse_strict`（即使跨越 Unicode 跳脫拼寫亦拒絕重複鍵），再進行正規化。

| 規則 | RFC 8785 | 效果 |
|------|----------|------|
| 依 UTF-16 編碼單元排序物件鍵 | §3.2.3 | `{"b":1,"a":2}` 變為 `{"a":2,"b":1}`（`O(n log n)` 合併排序） |
| 語彙基元間無空白字元 | §3.2.4 | 精簡輸出 |
| 安全整數範圍內的整數值浮點數折疊 | §3.2.2.1 | `1.0` 變為 `1` |
| 最簡字串跳脫 | §3.2.1 | 僅跳脫 `"`、`\` 與控制字元 U+0000..U+001F |

星界平面（astral-plane）碼點（U+10000+）在鍵比較前會展開為 UTF-16 代理對（surrogate pairs），使排序順序符合標準 ECMAScript UTF-16 排序。非有限浮點數（`NaN`、±Inf）會回傳 `JcsError.UnsupportedValue`。

```verum
mount core.encoding.jcs.{canonicalize_str, JcsError};
mount core.hash.crypto.sha256.{Sha256};

fn hash_canonical(raw_json: &Text) -> Result<[Byte; 32], JcsError> {
    let canonical = canonicalize_str(raw_json)?;
    Result.Ok(Sha256.digest(canonical.as_bytes()))
}
```

## `json_pointer` — JSON Pointer（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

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

| 語彙基元語法 | 意義 |
|--------------|------|
| `""` | 文件根節點 |
| `"/foo"` | 屬性 `"foo"` |
| `"/foo/0"` | 陣列 `"foo"` 的索引 `0` |
| `"/a~1b"` | 屬性 `"a/b"`（`~1` 反跳脫為 `/`） |
| `"/m~0n"` | 屬性 `"m~n"`（`~0` 反跳脫為 `~`） |

`JsonPointer` 提供不可變建構與檢視方法：`root()`、`from_tokens(&[Text])`、`is_root(&self) -> Bool`、`depth(&self) -> Int`、`push(&self, token: Text) -> JsonPointer` 與 `parent(&self) -> JsonPointer`。

依據 RFC 6901 §4，陣列索引語彙基元禁止前導零（`"0"` 本身除外），在讀取時拒絕 `"-"`（`resolve` 回傳 `Maybe.None`），並防範 64 位元整數溢位。超過 `MAX_JSON_POINTER_BYTES`（64 KiB）的指標會回傳 `JsonPointerError.PointerTooLong`。

```verum
mount core.encoding.json_pointer.{JsonPointer, format_json_pointer};

let p = JsonPointer.root()
    .push("users")
    .push("0")
    .push("name");
let text = format_json_pointer(&p); // "/users/0/name"
```

## `json_patch` — JSON Patch（RFC 6902） {#jsonpatch-json-patch-rfc-6902}

`core.encoding.json_patch` 使用 RFC 6901 JSON Pointer 剖析並原子性套用 RFC 6902 修補陣列。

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

| 操作 | 必要欄位 | 行為 |
|------|----------|------|
| `add` | `path`、`value` | 設定物件成員、替換根節點 `""`，或寫入／附加（`"-"`）陣列元素 |
| `remove` | `path` | 刪除既有的物件鍵或陣列元素；若不存在則以 `TargetNotFound` 失敗 |
| `replace` | `path`、`value` | 替換既有的目標；若不存在則以 `TargetNotFound` 失敗 |
| `move` | `from`、`path` | 讀取並移除 `from`，然後寫入至 `path` |
| `copy` | `from`、`path` | 讀取 `from` 並將複本寫入至 `path` |
| `test` | `path`、`value` | 使用 `JsonValue` 的 `PartialEq` 檢查等價性；不相符時以 `TestFailed` 失敗 |

**原子性（RFC 6902 §5）：** `apply` 會在執行操作序列前對 `doc` 進行深層複製。若任一操作回傳錯誤，`*doc` 會還原至修補前的快照，使呼叫端僅在整個修補成功時才會觀測到變更。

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

## `bson` — 二進位 JSON（BSON v1.1） {#bson-binary-json-bson-v1-1}

`core.encoding.bson` 以純 Verum 實作 BSON v1.1 二進位文件編解碼器，支援所有標準元素型別、小端序分幀、流暢的文件建構，以及用於內容雜湊的決定性鍵排序編碼。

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

### 函式與型別 {#functions-and-types}

| 項目 | 簽章 / 方法 | 備註 |
|------|-------------|------|
| `encode` | `fn(doc: &BsonDocument) -> List<Byte>` | 保留欄位插入順序 |
| `encode_canonical` | `fn(doc: &BsonDocument) -> List<Byte>` | 依原始 UTF-8 位元組的字典序排序文件鍵，以利內容決定性雜湊 |
| `decode` | `fn(bytes: &[Byte]) -> Result<BsonValue, BsonError>` | 回傳 `BsonV_Document(Heap<BsonDocument>)`；拒絕尾隨位元組（`BsonE_TrailingBytes`） |
| `bson_value_equals` | `fn(&BsonValue, &BsonValue) -> Bool` | 結構等價性；浮點數依 `to_bits()` 比較 |
| `BsonObjectId` | `from_bytes(List<Byte>) -> Maybe<BsonObjectId>`、`as_bytes(&self)`、`timestamp_seconds(&self) -> Int`、`compare(&self, &BsonObjectId) -> Int`、`equals(&self, &BsonObjectId) -> Bool` | 12 位元組 ObjectId；前 4 位元組為大端序紀元秒數 |
| `BsonDocument` | `empty()`、`from_pairs(List<(Text, BsonValue)>)`、`len(&self) -> Int`、`get(&self, key: &Text) -> Maybe<&BsonValue>`、`equals(&self, &BsonDocument) -> Bool` | 區分順序的欄位串列 |
| `BsonDocumentBuilder` | `new()`、`with_capacity(n: Int)`、`add(mut self, key: Text, value: BsonValue)`、具型別輔助函式 `add_double`、`add_string`、`add_int32`、`add_int64`、`add_bool`、`add_null`、`add_datetime`、`add_object_id`、`add_binary`、`add_document`、`add_array`、`add_regex`、`add_code`、`add_min_key`、`add_max_key` 與 `build(self) -> BsonDocument` | 流暢的文件組裝介面 |
| 線路常數 | 型別標籤 `BSON_DOUBLE`（`0x01`）至 `BSON_MAX_KEY`（`0x7F`）與 `BSON_MIN_KEY`（`0xFF`）；二進位子型別 `BSON_BIN_GENERIC`（`0x00`）至 `BSON_BIN_SENSITIVE`（`0x08`） | 符合 BSON v1.1 線路規格 |

已棄用的線路標籤（`0x06` Undefined、`0x0C` DBPointer、`0x0E` Symbol、`0x0F` Code-with-scope）在 `decode` 時會被接受並對應至現代替代項目（`BsonV_Null`、`BsonV_String` 或捨棄 scope 的 `BsonV_Code`）；重新編碼時一律輸出標準替代標籤。`BsonDocument.equals` 會區分鍵的順序；若需不區分鍵順序的等價比較，請比較由 `encode_canonical` 產生的位元組。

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

## `cbor` — 精簡二進位物件表示法（RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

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

精簡的自描述二進位格式，用於 COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn 認證與 CoAP 酬載。`from_signed(v)` 將非負值編碼為 `CborUint`（主要型別 0），將負值編碼為 `CborNint((-1 - v) as UInt64)`（主要型別 1），其中酬載 `0` 代表 `-1`。

`CborValue` 公開回傳 `Maybe` 的讀取存取子：

| 方法 | 回傳型別 | 備註 |
|------|----------|------|
| `as_int(&self)` | `Maybe<Int>` | 當數值可容納於有號 `Int` 時，同時處理 `CborUint` 與 `CborNint` |
| `as_text(&self)` | `Maybe<Text>` | 複製 `CborText` |
| `as_map(&self)` | `Maybe<List<(CborValue, CborValue)>>` | 擷取 `CborMap` 項目 |
| `as_array(&self)` | `Maybe<List<CborValue>>` | 擷取 `CborArray` 項目 |
| `as_bytes(&self)` | `Maybe<List<Byte>>` | 複製 `CborBytes` |
| `as_bool(&self)` | `Maybe<Bool>` | 擷取 `CborBool` |

解碼器同時接受確定長度與不定長度形式；編碼器則一律依 RFC 8949 §4.1 輸出確定長度編碼。半精度（`f16`）與單精度（`f32`）酬載透過位元精確轉換擴展為 `CborF64`。畸形的 UTF-8 文字字串 — 包括將多位元組 Unicode 純量值拆跨區塊邊界的不定長度區塊 — 會回傳 `CborError.InvalidUtf8`。`encode_canonical` 依 RFC 8949 §4.2 按照編碼後位元組順序排序對映表鍵，以實現決定性簽章。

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

編碼器會自動為每個整數與容器選擇最小的線路表示法。解碼器處理所有固定、8 位元、16 位元與 32 位元長度變體，對 `Str` 進行嚴格 UTF-8 驗證（`InvalidUtf8`），同時在 `Bin` 與 `Ext` 中保留任意位元組序列，並拒絕根值之後的尾隨位元組（`TrailingBytes`）。全部六個 `MAX_MSGPACK_*` 上限皆會限制不可信輸入的記憶體配置與遞迴深度。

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

`encode` 使用標準的 `+`/`/` 字母表並加上 `=` 填補。`encode_url`（及其明確別名 `encode_url_no_pad`）使用不含填補的 URL 安全 `-`/`_` 字母表，符合 JOSE/JWT 慣例。`decode_url_no_pad` 是 `decode_url` 的別名。

### 正規性 {#canonicality}

兩個解碼器皆強制執行 RFC 4648 §3.5：最後一個字元中未使用的尾隨位元必須為零（否則回報 `Base64ErrorKind.InvalidPadding`）。兩者亦拒絕非正規的填補形態，使不同的編碼字串無法在權杖或指紋檢查中別名化同一份位元組酬載：

| `n % 4` | 標準 `decode` | URL 安全 `decode_url` |
|---------|---------------|-----------------------|
| 0 | 接受（驗證填補數為 0、1 或 2 且尾隨群組相符） | 接受（若存在 `=` 則套用相同規則） |
| 1 | `Base64ErrorKind.InvalidLength` | `Base64ErrorKind.InvalidLength`（懸置字元） |
| 2 | 要求 `==`（`AABB==`）；拒絕 `AA`（`InvalidLength`） | 接受 `AA`（無填補）或 `AA==`；拒絕 `AA=`（`InvalidLength`） |
| 3 | 要求 `=`（`AAA=`）；拒絕 `AAA`（`InvalidLength`） | 接受 `AAA`（無填補）或 `AAA=`；拒絕 `AAA==`（`InvalidLength`） |

在 4 的倍數長度的字串中，格式錯誤的填補（例如超過兩個 `=` 字元、`A===` 或非零尾隨位元）會回報 `Base64Error { kind: Base64ErrorKind.InvalidPadding, position, message }`。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

:::note{title="位元組切片 API（&[Byte] / List<Byte>）"}
不同於編碼為 `Text` 並從 `&Text` 解碼的 `core.encoding.base64` 與 `core.encoding.hex`，**`core.encoding.base32` 與 `core.encoding.base58` 操作於 `&[Byte]` 並回傳 `List<Byte>`**。與 `Text` 互通時，請使用 `.as_bytes()` 或 `Text.from_utf8(...)` 轉換。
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

`Standard` 字母表（`A-Z`、`2-7`）用於 TOTP/HOTP 密鑰與 onion v3 位址。`ExtendedHex` 字母表（`0-9`、`A-V`）保留逐位元組排序順序，並用於 DNSSEC NSEC3 雜湊擁有者名稱。編碼器輸出大寫並以 `=` 填補至 8 位元組的倍數；解碼器則不區分大小寫。

### 正規性 {#canonicality-1}

最後一個五位組（quintet）中未使用的低位元必須為零（`Base32Error.TrailingBits`）。僅接受 RFC 4648 正規填補數量 `{0, 1, 3, 4, 6}`；非正規數量會以 `Base32Error.InvalidLength(pad)` 失敗：

| `pad` | 有效 | 編碼的位元組數 |
|-------|------|----------------|
| 0 | 是 | 5（完整區塊） |
| 1 | 是 | 4 |
| 2 | 否 | 非正規 |
| 3 | 是 | 3 |
| 4 | 是 | 2 |
| 5 | 否 | 非正規 |
| 6 | 是 | 1 |
| 7, 8 | 否 | 非正規 |

`decode_no_pad` 與 `decode_hex_no_pad` 會忽略 ASCII 空白字元，並在套用相同的正規性與尾隨位元檢查前接受未填補的輸入（例如驗證器 QR 密鑰）。

## `base58` — 比特幣風格 Base58 與 Base58Check {#base58-bitcoin-style-base58-and-base58check}

如同 `base32`，`core.encoding.base58` 操作於 `&[Byte]` 輸入並回傳 `List<Byte>` 輸出，而非 `Text`。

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

字母表 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz` 省略了 `0`、`O`、`I` 與 `l`，以避免視覺抄寫錯誤。前導 `0x00` 位元組一對一對應至前導 `'1'` 位元組。`encode_check` / `decode_check` 會附加並驗證 4 位元組的雙重 SHA-256 尾部核對和。

由於 58 進位轉換使用具備 `O(N^2)` 解碼複雜度的大整數算術，`decode` 強制執行 `MAX_BASE58_INPUT_BYTES`（64 KiB），並以 `Base58Error.InputTooLong` 拒絕更大的輸入。大量二進位酬載請改用 `base64`。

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

`encode` 輸出小寫數字（`0-9`、`a-f`）；`encode_upper` 輸出大寫（`0-9`、`A-F`）。`decode` 同時接受大小寫，並以 `HexError { kind: HexErrorKind.InvalidLength, position, message }` 拒絕奇數長度的輸入，以及以 `HexErrorKind.InvalidChar` 拒絕無效字元。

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

`encode_block` 與 `encode_bundle` 會輸出正規的 `-----BEGIN <LABEL>-----` / `-----END <LABEL>-----` 封包，並將 Base64 以每行 64 字元換行。`decode_all` 會依序驗證每個區塊，並依照 RFC 7468 §2 略過區塊之間的前導文字（當沒有任何區塊時回傳空 `List`）。`decode_one` 會驗證整個組合並回傳其第一個區塊（或 `PemError.NoBlockFound`）。若要在不掃描其餘組合內容的情況下進行漸進串流讀取，請以 `PemReader.new(&text)?` 建構 `PemReader` 並呼叫 `reader.next_block()` 直至回傳 `Maybe.None`。

## `varint` — SQLite 與 QUIC varint {#varint-sqlite-and-quic-varints}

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

### SQLite 1–9 位元組 varint {#sqlite-1-9-byte-varints}

```verum
public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

SQLite 檔案格式所使用的大端序 1–9 位元組編碼：第 1–8 位元組攜帶 7 個資料位元加上 1 個最高有效位元（MSB）延續位元，而第 9 位元組（若有使用）則攜帶 8 個資料位元且無延續位元。涵蓋完整的有號 `Int64` 範圍；負值因為設定了第 63 位元，一律使用 9 位元組形式。

### QUIC 1/2/4/8 位元組 varint（RFC 9000 §16） {#quic-1-2-4-8-byte-varints-rfc-9000-16}

```verum
public fn quic_encoded_len(value: UInt64) -> Int;
public fn quic_encode_into(out: &mut List<Byte>, value: UInt64) -> Int;
public fn quic_encode(value: UInt64) -> List<Byte>;
public fn quic_try_encode_into(out: &mut List<Byte>, value: UInt64) -> Result<Int, VarintError>;
public fn quic_decode(buf: &[Byte], start: Int) -> Result<(UInt64, Int), VarintError>;
public fn quic_decode_first(buf: &[Byte]) -> Result<(UInt64, Int), VarintError>;
public fn quic_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

第一位元組的最高兩個位元決定線路寬度：`00` = 1 位元組（6 位元，`< 64`）、`01` = 2 位元組（14 位元，`< 16,384`）、`10` = 4 位元組（30 位元，`< 1,073,741,824`），以及 `11` = 8 位元組（62 位元，最高可達 `QUIC_VARINT_MAX = 2^62 - 1`）。編碼器輸出最短形式；解碼器則接受任何有效的 RFC 9000 §16 寬度。

:::warning{title="元組回傳慣例與溢位行為"}
- `sqlite_decode(buf, start)` 回傳 `(value, bytes_consumed)`（1..9），而 `quic_decode(buf, start)` 回傳 `(value, next_pos)`（`start + len`）。`sqlite_skip` 與 `quic_skip` 兩者皆回傳下一個游標位置 `start + len`。
- 若 `value > QUIC_VARINT_MAX`，`quic_encode_into` 與 `quic_encode` 會**觸發 panic**。在不可信的協定邊界上，請改用 `quic_try_encode_into`，該函式會回傳 `Result.Err(VarintError { kind: VarintErrorKind.Overflow, ... })`。
:::

## `der` — ASN.1 辨別編碼規則（X.690） {#der-asn-1-distinguished-encoding-rules-x-690}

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

通用標籤常數涵蓋 X.509/PKIX 集合：`TAG_BOOLEAN`（`0x01`）、`TAG_INTEGER`（`0x02`）、`TAG_BIT_STRING`（`0x03`）、`TAG_OCTET_STRING`（`0x04`）、`TAG_NULL`（`0x05`）、`TAG_OID`（`0x06`）、`TAG_UTF8_STRING`（`0x0C`）、`TAG_SEQUENCE`（`0x10`）、`TAG_SET`（`0x11`）、`TAG_PRINTABLE_STRING`（`0x13`）、`TAG_T61_STRING`（`0x14`）、`TAG_IA5_STRING`（`0x16`）、`TAG_UTC_TIME`（`0x17`）、`TAG_GENERALIZED_TIME`（`0x18`）、`TAG_VISIBLE_STRING`（`0x1A`）、`TAG_UNIVERSAL_STRING`（`0x1C`）與 `TAG_BMP_STRING`（`0x1E`）。

### `DerReader` 與編碼器 {#derreader-and-encoders}

| 類別 | API | 備註 |
|------|-----|------|
| 建構與游標 | `DerReader.new(input: &[Byte])`、`remaining()`、`is_at_end()`、`position()`、`skip_to_end()`、`expect_end()` | `new` 會將輸入複製到具備所有權的 `List<Byte>` 中 |
| 預覽與範圍 | `peek_tag()`、`peek_is_context(tag: UInt32)`、`peek_element_span() -> Result<(Tag, Int, Int, Int), DerError>`、`buffer_copy_region(start, end)` | 在不推進游標的情況下檢視下一個元素或擷取原始 TBS 位元組 |
| 分幀 | `read_tag_length()`、`skip_element()`、`read_universal(tag, constructed)`、`read_sequence()`、`read_set()`、`read_explicit(context_tag)` | `read_sequence` / `read_set` / `read_explicit` 回傳受邊界限制的子讀取器 |
| 原語 | `read_boolean()`、`read_integer_raw()`、`read_int64()`、`read_null()`、`read_octet_string()`、`read_bit_string() -> Result<BitString, DerError>`、`read_oid() -> Result<List<UInt32>, DerError>` | 嚴格 DER 檢查（正規布林值 `0x00`/`0xFF`、最小整數表示、有效未使用位元數 `0..=7`） |
| 字串與時間 | `read_printable_string()`、`read_utf8_string()`、`read_ia5_string()`、`read_utc_time()`、`read_generalized_time()` | `DerTime.unix_seconds()` 回傳有號 `Int64` UTC 紀元秒數（UTCTime `50..=99` → 1950–1999，`00..=49` → 2000–2049） |
| 編碼器 | `encode_sequence(elements: &[Byte])`、`encode_bit_octets(bits: &[Byte])`、`encode_oid(arcs: &[UInt32]) -> Result<List<Byte>, DerError>` | 輸出正規的 DER TLV 元素 |

`BitString.into_parts(self)` 會消耗該位元字串並回傳 `(List<Byte>, UInt8)`，包含酬載八位元組與尾隨未使用位元數。X.509 呼叫端可透過 `core.security.x509` 中的 `CertValidity.unix_bounds()` 檢視有效時間窗口。

## 另請參閱 {#see-also}

- [`core.hash`](/zh-tw/docs/stdlib/hash) — 與 JCS、Base58Check 與 BSON 正規化搭配使用的密碼學與非密碼學摘要
- [`core.security.auth-primitives`](/zh-tw/docs/stdlib/security/auth-primitives) — JWT（URL 安全 Base64 + JSON）與 COSE（CBOR 正規化編碼）
- [`core.database.postgres`](/zh-tw/docs/stdlib/database-postgres) — 使用 `core.encoding.jsonb` 的 PostgreSQL 驅動程式
- [JSON 實戰手冊](/zh-tw/docs/cookbook/json) — 基於 `JsonValue` 的綱要驗證與具型別擷取模式
