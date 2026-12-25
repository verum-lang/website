---
title: "encoding（資料編碼）"
description: "資料編碼與序列化（JSON、JSONB、BSON、CBOR、MessagePack、Base64/32/58、hex、PEM、JCS、JSON Pointer、JSON Patch、varint、DER）"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/encoding"
canonicalSha256: "2f519de453f15bb4"
slug: "/zh-tw/docs/stdlib/encoding"
---

# `core.encoding` {#core-encoding}

**第 4.7 層 — 資料編碼與序列化**

以純 Verum 實作的編碼器與解碼器，涵蓋生產環境程式碼通常需要的每種傳輸格式（wire format）。本模組涵蓋文字編碼（JSON、Base64/32/58、hex、PEM）、二進位傳輸格式（CBOR、MessagePack、DER、varint），以及疊加於其上、對互通性至關重要的「正規化（canonical）」／「指標（pointer）」子格式。

## 子模組 {#submodules}

| 子模組 | 用途 | 參考標準 |
|-----------|---------|-----------|
| `encoding.json` | 將 JSON 剖析為 `JsonValue` 與序列化 | RFC 8259 |
| `encoding.jsonb` | 具版本前綴的二進位 JSON 封包 | `core.encoding.jsonb` |
| `encoding.value` | JSON 與共用 `Value` 型別之間的轉換 | `core.encoding.value` |
| `encoding.jcs` | JSON 正規化方案（簽章決定性） | RFC 8785 |
| `encoding.json_pointer` | 用於查詢 JSON 子值的路徑語法 | RFC 6901 |
| `encoding.json_patch` | JSON Patch 文件轉換 | RFC 6902 |
| `encoding.bson` | 二進位 JSON 文件編解碼器 | BSON v1.1 |
| `encoding.cbor` | 精簡二進位物件表示法（CBOR） | RFC 8949 |
| `encoding.msgpack` | MessagePack 二進位編碼器／解碼器 | spec.md |
| `encoding.base64` | Base64（含 URL 安全變體） | RFC 4648 §4 / §5 |
| `encoding.base32` | Base32（不區分大小寫、尾隨位元驗證） | RFC 4648 §6 |
| `encoding.base58` | 比特幣風格 Base58 + Base58Check | Satoshi |
| `encoding.hex` | 小寫十六進位編碼器 + 解碼器 | RFC 4648 §8 |
| `encoding.pem` | 用於 DER 二進位資料的 PEM 文字封包 | RFC 7468 |
| `encoding.varint` | SQLite 1–9 位元組 varint 與 QUIC 1/2/4/8 位元組 varint | sqlite.org / RFC 9000 §16 |
| `encoding.der` | ASN.1 辨別編碼規則（DER） | X.690 |

**LEB128**（Protocol Buffers 風格，小端序）隨其傳輸格式位於 `core.protobuf.wire`，而非在此重複實作。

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

`JsonValue` 實作了 `PartialEq`。陣列會依序逐一比較元素；物件會比較其鍵與對應的值，而不受插入順序影響；字串則依其 Unicode 內容進行比較。JSON Patch 的 `test` 操作亦採用相同的比較方式。[RFC 6902 §4.6](https://www.rfc-editor.org/rfc/rfc6902#section-4.6)。

當 `JsonInt` 與 `JsonFloat` 代表相同的數值時，兩者視為相等。例如，整數 `9007199254740993` 與 binary64 值 `9007199254740992.0` 並不相同。直接建構的 `JsonFloat(Float.nan())` 與其自身比較為不相等，即使在陣列或物件內部亦然。比較 JSON 值的泛型程式碼可要求 `PartialEq` 約束。

`parse` 會讀取完整文件並拒絕尾隨內容、註解、尾隨逗號及單引號字串。重複的物件鍵會保留最後一個值。`decode` 為 `parse` 的別名；`encode` 為 `stringify` 的別名。

`parse_strict` 額外加入由呼叫端指定的位元組上限，並以 `DuplicateKey` 拒絕解碼後重複的鍵，包含同一物件中諸如 `"name"` 與 `"\u006eame"` 的不同拼寫。此規則同樣適用於巢狀物件；不同物件中出現相同鍵則是允許的。位元組上限會在建構 JSON 字串或容器之前，先計算整個 UTF-8 來源（包含空白字元與跳脫序列）。超過大小的文件會回傳 `DocumentTooLarge`；負數上限會回傳 `InvalidLimit`；上限為零則不允許任何非空文件。

兩個完整文件剖析器皆保留剖析器的巢狀深度、字串與集合上限。`parse_value` 會讀取單一值並允許尾隨內容，但既不回傳剩餘輸入，也不回傳偏移量。它並非遞增式事件剖析器（incremental event parser）。

剖析會建構具備所有權的值樹。字串使用 `Text` 儲存空間；陣列與物件使用 `List` 與 `Map` 儲存空間。剖析器不提供零配置保證。其結果一律為 `JsonValue`：記錄型別註解或 `@derive(Deserialize)` 都不會改變剖析器的回傳型別。如需明確的欄位驗證，請參閱 [JSON 食譜](/zh-tw/docs/cookbook/json)。

`decode_bytes` 會先透過 `Text.from_utf8_lossy` 建構文字再呼叫 `parse`。當必須拒絕無效的 UTF-8 時，請先使用 `Text.from_utf8` 驗證位元組並處理該錯誤，再呼叫 `parse_strict`。

`stringify` 會在 `Text` 中建構精簡輸出；`stringify_pretty` 使用固定的雙空白縮排。兩者皆不接受寫入端槽（writer sink）或格式化選項。物件成員依循對映表（map）的疊代順序，不進行正規鍵排序。請在序列化前檢查浮點數值的有限性；序列化器僅回傳 `Text`，不會回傳驗證錯誤結果。

`JsonError` 公開了 `kind`、`message`、`line`、`column` 與 `byte_offset`。剖析器的行號與欄號皆從 1 開始。欄數計算自該行開頭以來的 UTF-8 位元組數。位元組偏移量從 0 開始，計算自整個輸入開頭起算的位元組數。重複鍵診斷會指向重複鍵的起始引號。位於輸入結尾的錯誤，其偏移量可能等於輸入長度。

呼叫端可以建構並更新這些診斷記錄。應用程式的欄位驗證可使用獨立的診斷資訊來處理自身規則。公開簽章與剖析器行為定義於 [`core/encoding/json.vr`](https://github.com/verum-lang/verum/blob/main/core/encoding/json.vr)。

## `value` {#value}

`from_json(&json)` 會依來源對映表的疊代順序將 JSON 物件轉換為 `VMap` 項目。巢狀物件與陣列會保留其內容。`to_json(&value)` 回傳 `Result`，並對位元組、UUID、decimal128 值、時間戳記與擴充值回報轉換錯誤。

若 `VMap` 重複了物件名稱，`to_json` 會回傳 `CeDuplicateMapKey(name)`。JSONB 的 `encode_value` 函式會將此錯誤承載於 `JbeBadValue` 中。`to_json_lossy` 會為每個重複名稱保留最後一個值。`to_json_lossy(&value)` 會將時間戳記表示為整數毫秒。它會將二進位資料寫為帶有前綴 `bytes:`、`uuid:`、`decimal:` 或 `ext(tag):` 的小寫十六進位字串。例如，位元組 `[0_u8, 15_u8, 160_u8, 255_u8]` 會產生 JSON 字串 `"bytes:000fa0ff"`。

## `base64` {#base64}

```verum
mount core.encoding.base64.*;

public fn encode(input: &[Byte]) -> Text;              // RFC 4648 §4
public fn encode_url(input: &[Byte]) -> Text;          // §5 URL 安全字母表
public fn decode(input: &Text) -> Result<List<Byte>, Base64Error>;
public fn decode_url(input: &Text) -> Result<List<Byte>, Base64Error>;
```

預設編碼器會輸出 `=` 填補字元。URL 安全變體則以 `-_` 取代 `+/` 並省略填補（適合網頁環境）。

### 正規性 {#canonicality}

兩個解碼器皆強制執行 RFC 4648 §3.5 的尾隨位元規則：最後一個字元未使用的低位元必須為零。兩者亦拒絕非正規的填補形態 — 由於多個不同輸入解碼出相同位元組會成為 JWT／權能權杖（capability-token）相等性檢查的可塑性攻擊面（malleability surface），因此解碼器將非正規填補視為 `Base64Error.InvalidPadding`：

| `n % 4` | 標準 `decode` | URL 安全 `decode_url` |
|---------|-------------------|------------------------|
| 0 | 接受（完整區塊） | 接受 |
| 1 | `InvalidLength` | `InvalidLength`（懸空尾端） |
| 2 | 需要 `==`（`AABB==`）；拒絕 `AA` | 接受 `AA`（無填補）**或** `AA==`；拒絕 `AA=`（半截形態） |
| 3 | 需要 `=`（`AAA=`）；拒絕 `AAA` | 接受 `AAA`（無填補）**或** `AAA=`；拒絕 `AAA==` |

具有畸形填補形態（例如 `AA=` 或 `AAA==`）的 URL 安全輸入會以 `InvalidPadding` 拒絕。

## `hex` {#hex}

```verum
mount core.encoding.hex.*;

public fn encode(input: &[Byte]) -> Text;                 // 小寫
public fn decode(input: &Text) -> Result<List<Byte>, HexError>;
```

解碼器不區分大小寫，編碼器輸出小寫（符合 RFC 4648 §8）。

## `varint` — SQLite 風格 {#varint-sqlite-style}

```verum
mount core.encoding.varint.*;

public fn sqlite_encoded_len(value: Int64) -> Int;
public fn sqlite_encode_into(out: &mut List<Byte>, value: Int64) -> Int;
public fn sqlite_encode(value: Int64) -> List<Byte>;
public fn sqlite_decode(buf: &[Byte], start: Int) -> Result<(Int64, Int), VarintError>;
public fn sqlite_decode_first(buf: &[Byte]) -> Result<(Int64, Int), VarintError>;
public fn sqlite_skip(buf: &[Byte], start: Int) -> Result<Int, VarintError>;
```

遍及整個 SQLite 檔案格式的大端序 1–9 位元組形式（參閱 [sqlite.org/fileformat2.html](https://www.sqlite.org/fileformat2.html) 的「Varint」一節）。第 1–8 位元組承載 7 個資料位元與位於最高有效位元（MSB）的接續位元；第 9 位元組（若存在）則存放剩餘 8 個位元且無接續位元。涵蓋完整的有號 i64 範圍 — 負值會使用 9 位元組形式，因為其最高位元恆為 1，不同於先進行 zig-zag 編碼的 LEB128。

錯誤（`VarintErrorKind`）：

| 種類 | 時機 |
|------|------|
| `Truncated` | 輸入緩衝區在 varint 中途或第 9 位元組前結束 |
| `Overflow` | 保留供未來擴充；沒有任何 i64 輸入會觸發此錯誤 |

## `jcs` — JSON 正規化方案（RFC 8785） {#jcs-json-canonicalization-scheme-rfc-8785}

`canonicalize_str` 要求唯一的 JSON 成員名稱。即使其中一種拼寫使用了 Unicode 跳脫序列，重複的鍵仍會被拒絕。正規物件會依據 UTF-16 編碼單元排序其成員名稱，包含巢狀物件在內。

```verum
mount core.encoding.jcs.{canonicalize_value, canonicalize_str};

public fn canonicalize_value(v: &JsonValue) -> Result<Text, JcsError>;
public fn canonicalize_str(input: &Text) -> Result<Text, JcsError>;
```

簽章工作流程所需的決定性 JSON 序列化 — 無論對映表鍵的插入順序為何，皆產生位元組完全一致的輸出，使簽章端與驗證端產生相同的輸入。

| 規則 | §   | 效果 |
| ---- | --- | ------ |
| 依 UTF-16 編碼單元排序鍵 | 3.2.3 | `{"b":1,"a":2}` → `{"a":2,"b":1}` |
| 無空白字元 | 3.2.4 | 精簡形式 |
| 整數值的浮點數折疊 | 3.2.2.1 | `1.0` → `1` |
| 最簡字串跳脫 | 3.2.1 | 僅 `"`、`\`、U+0000..U+001F |

用於 JWS-on-JSON、W3C 可驗證憑證（Verifiable Credentials）、DID、Matrix 聊天室事件與已簽章建置清單。

```verum
let canonical = jcs.canonicalize_str(&raw_json)?;
let digest = sha256(canonical.as_bytes());
```

星界平面（astral-plane）字元（U+10000+）在比較前會解碼為 UTF-16 代理對（surrogate pairs），使排序順序與其他 JCS 實作所採用的 `JSON.stringify(sorted)` 形式一致。`NaN` / ±Inf 值會回傳 `UnsupportedValue` — JSON 無法表示這些值。

## `json_pointer` — JSON Pointer（RFC 6901） {#jsonpointer-json-pointer-rfc-6901}

```verum
mount core.encoding.json_pointer.{
    JsonPointer, parse, format_json_pointer, resolve,
};

public fn parse(s: &Text) -> Result<JsonPointer, JsonPointerError>;
public fn format_json_pointer(p: &JsonPointer) -> Text;
public fn resolve(p: &JsonPointer, doc: &JsonValue) -> Maybe<JsonValue>;
```

用於參考 JSON 文件內特定子值的路徑語法。是 JSON Patch（RFC 6902）、OpenAPI `$ref`、JSON Schema 走訪與 CRDT 操作轉換背後的基礎構件。

| 權杖（Token） | 範例 | 意義 |
| ----- | ------- | ------- |
| `""` | 根節點 | 整份文件 |
| `"/foo"` | `document["foo"]` | 依名稱存取屬性 |
| `"/foo/0"` | `document["foo"][0]` | 陣列索引 |
| `"/a~1b"` | `document["a/b"]` | 跳脫 `/` |
| `"/m~0n"` | `document["m~n"]` | 跳脫 `~` |

用於程式化建構的建構器 API：

```verum
let p = JsonPointer.root()
    .push(Text.from("users"))
    .push(Text.from("0"))
    .push(Text.from("name"));
let s = json_pointer.format_json_pointer(&p);   // "/users/0/name"
```

## `cbor` — 精簡二進位物件表示法（RFC 8949） {#cbor-concise-binary-object-representation-rfc-8949}

當解碼後的值適合 `Int` 時，`CborValue.as_int()` 會為任一種 CBOR 整數主要型別回傳 `Maybe.Some(Int)`。其他值型別與超出範圍的整數則回傳 `Maybe.None`。負整數承載值為零代表 −1。

```verum
mount core.encoding.cbor.{CborValue, encode, decode, encode_canonical};

public fn encode(v: &CborValue) -> List<Byte>;
public fn decode(bytes: &[Byte]) -> Result<CborValue, CborError>;
public fn encode_canonical(v: &CborValue) -> List<Byte>;   // §4.2
```

精簡的自描述二進位格式，用於 COSE（RFC 9052）、CWT（RFC 8392）、WebAuthn 認證、IoT / CoAP 承載，以及 Verum 自身的標準程式庫磁碟快取標頭。

型別涵蓋範圍：無號／負整數、位元組字串、文字字串、陣列、對映表、帶標籤值、布林／null／undefined，以及半精度／單精度／雙精度浮點數。解碼器接受確定長度與不定長度形式；編碼器僅輸出確定長度（依 §4.1 建議）。f16/f32 承載會透過位元精確的手動轉換擴展為 f64 — 不依賴浮點轉型內建函式。

畸形的文字字串會回傳 `CborError.InvalidUtf8`。不定長度文字字串的每個區塊（chunk）都必須包含完整的 Unicode 純量值（scalars）。將單一純量值的位元組拆散至不同區塊同樣會回傳此錯誤。

`encode_canonical` 會依編碼後位元組的字典序排序對映表鍵，以實現決定性簽章（COSE 所要求的格式）。

## `msgpack` — MessagePack {#msgpack-messagepack}

```verum
mount core.encoding.msgpack.{MsgPackValue, encode, decode};
```

JSON 的二進位替代方案，用於 Redis RESP3、Pinterest MySQL 配接器、PyPy、Erlang / Ruby / Python 的 msgpack 程式庫。完整型別涵蓋：nil / bool / int（具備最小容器編碼的 u64 / i64 範圍）/ float32 / float64 / str / bin / array / map / ext。編碼器會自動為每個值選擇最精簡的傳輸形式；解碼器處理每種固定長度與 8/16/32 位元組長度變體。

巢狀深度受 `MAX_MSGPACK_NESTING = 128` 保護；病理性的輸入會回傳 `NestingTooDeep`，而非造成堆疊溢位。完整值之後若仍有尾隨位元組，會回傳 `TrailingBytes` — 不會發生靜默的部分剖析。

解碼畸形的字串承載會回傳 `MsgPackError.InvalidUtf8`。二進位承載則完整保留任意位元組，包含 0xFF。

## `base32` — RFC 4648 §6 / §7 {#base32-rfc-4648-6-7}

```verum
mount core.encoding.base32.{
    encode, decode, decode_no_pad,                    // §6 標準字母表
    encode_hex, decode_hex, decode_hex_no_pad,        // §7 ExtendedHex 字母表
};
```

標準字母表為 `A-Z` + `2-7`，解碼時不區分大小寫，以 `=` 填補至 8 字元的倍數。ExtendedHex 字母表為 `0-9` + `A-V`（用於 NSEC3 雜湊擁有者名稱 — 保留與底層位元組相同的排序順序）。

### 正規性 {#canonicality-1}

尾隨位元驗證：最後一個五位組（quintet）中未使用的低位元**必須**為零（非零 → `TrailingBits`）。除此之外，解碼器亦拒絕非正規的填補數量。RFC 4648 §6 固定 `pad ∈ {0, 1, 3, 4, 6}`（分別編碼 5 / 4 / 3 / 2 / 1 個位元組）；其他數量會讓攻擊者得以透過切換未使用的實質字元來偽造同一個 TOTP 密鑰／onion 位址的多個不同編碼。解碼器將這些情形回報為 `Base32Error.InvalidLength(pad)`：

| pad | 有效 | 編碼的位元組數 |
|-----|-------|---------------|
| 0 | 是 | 5（完整區塊） |
| 1 | 是 | 4 |
| 2 | **否** | 非正規 |
| 3 | 是 | 3 |
| 4 | 是 | 2 |
| 5 | **否** | 非正規 |
| 6 | 是 | 1 |
| 7, 8 | **否** | 非正規 |

`decode_no_pad` / `decode_hex_no_pad` 接受省略填補的 QR Code 風格輸入 — 用於 TOTP 密鑰分享（Google Authenticator）。合成出來的填補數量永遠落在正規集合內，因此適用相同的驗證閘門。

## `base58` — 比特幣風格 {#base58-bitcoin-style}

```verum
mount core.encoding.base58.{
    encode, decode, encode_check, decode_check, BASE58_ALPHABET,
};
```

字母表 `123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz`（省略 `0`、`O`、`I`、`l` 以避免複製貼上時的人為混淆）。前綴零位元組對應至前導 `1`（經典的比特幣規則）。`encode_check` / `decode_check` 附加 4 位元組的雙重 SHA-256 後綴 — 單一字元翻轉通過檢查的機率僅為 2^-32。

用於比特幣傳統位址（P2PKH / P2SH）、Solana 公鑰、Stellar StrKey、IPFS v0 CID 與 Monero 子位址。

## `pem` — RFC 7468 {#pem-rfc-7468}

`core.encoding.pem` 用於編碼與解碼帶標籤的區塊。每個 `PemBlock` 會公開其標籤與解碼後的位元組。`encode_block` 與 `encode_bundle` 會將 Base64 以每行 64 字元換行。

`decode_all` 會驗證整個組合並依輸入順序回傳所有區塊。`decode_one` 同樣驗證組合並回傳第一個區塊。若需遞增讀取，請使用 `PemReader.new(&text)` 建立 `PemReader`。每次呼叫 `next_block()` 會回傳一個區塊、輸入結尾或 `PemError`。讀取器會在讀取每個區塊時略過前導文字，並檢查相符的標籤、Base64 資料與大小上限。

## `der` {#der}

`DerReader.peek_tag()` 會回傳下一個 ASN.1 標籤並保留游標位置。`read_tag_length()` 會回傳標籤與承載長度，並推進至第一個承載位元組。`Tag` 字面值擁有三個公開欄位：其 `class_` 持有 `TagClass`、`constructed` 為建構位元（constructed bit），而 `number` 為解碼後的 `UInt32` 標籤編號。

`DerReader.new(input)` 會將輸入切片複製到具備所有權的位元組串列中。使用 `position()` 可觀察讀取器目前的位元組偏移量。其他模組的剖析器可以建構帶有 `kind`、`position` 與 `message` 的 `DerError` 記錄型別，並在解碼器回傳錯誤時讀取這些欄位。

`read_utc_time()` 與 `read_generalized_time()` 會檢查格里曆日期、當日時間與結尾的 UTC 標記。剖析後的 `DerTime` 提供 `unix_seconds()`。UTCTime 年份 50 至 99 代表 1950–1999，年份 00 至 49 代表 2000–2049。1970 年之前的日期會產生負的 Unix 時間戳記。X.509 呼叫端可使用 `CertValidity.unix_bounds()` 讀取兩個包含端點的時間邊界。

`DerReader.skip_element()` 會消耗一個完整的標籤、長度與承載。截斷的元素會回傳 `DerError`。解碼後的 `BitString` 具備 `into_parts()` 方法，可回傳其位元組以及最後一個位元組中未使用的位元數。

## 範例 — JSON 來回轉換 {#example-json-round-trip}

```verum
mount core.encoding.json.{parse, stringify, JsonValue, JsonError};

fn round_trip() -> Result<Text, JsonError> {
    let raw = "{\"id\": 42, \"tags\": [\"a\", \"b\"]}";
    let value = parse(&raw)?;
    Result.Ok(stringify(&value))
}
```

## 範例 — Bearer 權杖編碼 {#example-bearer-token-encoding}

```verum
mount core.encoding.base64.encode_url;
mount core.hash.crypto.sha256.Sha256;

fn bearer_from_secret(secret: &[Byte]) -> Text {
    let digest = Sha256.digest(secret);
    encode_url(&digest)
}
```
