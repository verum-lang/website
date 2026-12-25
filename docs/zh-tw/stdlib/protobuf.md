---
title: "core.protobuf — Protocol Buffers 線路格式編解碼器"
description: "適用於標準 Protocol Buffers 線路格式（Google google.protobuf）的低階編碼器 / 解碼器。具備 tag / varint / 固定長度 / 長度分界編碼，以及串流 Cursor 讀取器與零拷貝檢視輔助函式。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c78847b78dd5578a"
slug: "/zh-tw/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 線路格式編解碼器 {#core-protobuf-protocol-buffers-wire-format-codec}

用於標準 Protocol Buffers 線路格式的低階編碼器 / 解碼器。足以滿足手動建構 gRPC 或 Connect 用戶端與伺服器的訊息版面配置、與支援 protobuf 的外部服務整合，或是實作重用 varint / 長度分界成幀詞彙的特定二進位協定。

本模組不提供從 `.proto` 檔案進行的結構描述驅動程式碼產生；`core.protobuf` 刻意維持在線路層（wire layer），讓呼叫端能將它與任意自訂的代數資料型別（ADT）自由組合。

## 規格對齊 {#spec-alignment}

| 項目 | 依據標準 |
|---------|-----------|
| 線路格式 | [Google Protocol Buffers 線路格式規格](https://protobuf.dev/programming-guides/encoding/) |
| Varint 編碼 | 小端序 base-128；最高有效位元（MSB）= 延續位元 |
| ZigZag 有號整數編碼 | `(n << 1) ^ (n >> 31)`（32 位元）、`(n << 1) ^ (n >> 63)`（64 位元） |
| Fixed32 / Fixed64 | 針對 `float` / `double` 的 IEEE 754 `bitcast`；小端序 |
| 長度分界（Length-delimited） | Varint 長度前綴，接著 `len` 個原始位元組 |
| 群組線路型別（3、4） | 予以拒絕——僅限 proto2，已遭規格棄用 |

## 模組配置 {#module-layout}

| 子模組 | 用途 |
|-----------|---------|
| `core.protobuf.wire` | `WireType`、varint / ZigZag / 固定長度 / 長度分界編解碼器、`Cursor` |
| `core.protobuf.error` | `ProtobufError`、`DecodeResult<T> = Result<T, ProtobufError>` |

## 線路型別 {#wire-types}

| 線路值 | 變體 | 用途 |
|------------|---------|----------|
| 0 | `WireType.Varint` | `int32`、`int64`、`uint32`、`uint64`、`bool`、`enum`、`sint32`、`sint64` |
| 1 | `WireType.Fixed64` | `fixed64`、`sfixed64`、`double` |
| 2 | `WireType.LengthDelim` | `string`、`bytes`、內嵌訊息、packed 重複欄位 |
| 3 | *（無變體——予以拒絕）* | proto2 群組起點；`WireType` 不對其建模，且 `WireType.from_u8` 會回傳 `ProtobufError.UnsupportedGroup` |
| 4 | *（無變體——予以拒絕）* | proto2 群組終點；同上 |
| 5 | `WireType.Fixed32` | `fixed32`、`sfixed32`、`float` |

```verum
public type WireType is
    | Varint
    | Fixed64
    | LengthDelim
    | Fixed32;
```

## 標籤（Tag）編碼 {#tag-encoding}

標籤是一個等於 `(field_number << 3) | wire_type` 的 varint：

```verum
public fn tag_value(field_number: UInt32, wire_type: WireType) -> UInt32;
public fn write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType);
```

欄位編號 `0` 為保留值（解碼時會以 `ProtobufError.InvalidFieldNumber(0)` 拒絕）。

## 編碼器 API {#encoder-api}

```verum
public fn write_varint(out: &mut List<Byte>, value: UInt64);

public fn write_sint32(out: &mut List<Byte>, value: Int32);   // ZigZag + varint
public fn write_sint64(out: &mut List<Byte>, value: Int64);

public fn write_fixed32(out: &mut List<Byte>, value: UInt32);
public fn write_fixed64(out: &mut List<Byte>, value: UInt64);

public fn write_float32(out: &mut List<Byte>, value: Float);
public fn write_float64(out: &mut List<Byte>, value: Float);

public fn write_bool(out: &mut List<Byte>, value: Bool);

public fn write_string(out: &mut List<Byte>, value: &Text);
public fn write_bytes(out: &mut List<Byte>, value: &[Byte]);
```

規則：

- `write_string` / `write_bytes` 會在前面加上長度 varint，接著附加原始位元組（寫入時不重複驗證 UTF-8——`Text` 介面在建構時即保證為 UTF-8）。
- `write_float32` / `write_float64` 透過 `to_bits` + `write_fixed32 / _64` 發出 IEEE 754 位元模式——零別名（zero-aliasing），且不需經過 `Text` 往返轉換。
- 組合完整訊息嚴格遵循「先標籤後酬載（tag-then-payload）」的順序：

```verum
// message M { int32 f1 = 1; string f2 = 2; fixed64 f3 = 3; }
let mut out: List<Byte> = [];
write_tag(&mut out, 1, WireType.Varint);       write_varint(&mut out, 150_u64);
write_tag(&mut out, 2, WireType.LengthDelim);  write_string(&mut out, &"hello");
write_tag(&mut out, 3, WireType.Fixed64);      write_fixed64(&mut out, 0xDEAD_BEEF_u64);
```

## ZigZag 有號 varint 編碼 {#zigzag-signed-varint-encoding}

```text
encoded = (n << 1) ^ (n >> 31)     // sint32
encoded = (n << 1) ^ (n >> 63)     // sint64
```

由四個純函式實作：

```verum
public fn encode_zigzag_32(n: Int32) -> UInt32;
public fn encode_zigzag_64(n: Int64) -> UInt64;
public fn decode_zigzag_32(n: UInt32) -> Int32;
public fn decode_zigzag_64(n: UInt64) -> Int64;
```

`write_sint32` / `write_sint64` 將 `encode_zigzag_*` 與 `write_varint` 組合；`read_sint32` / `read_sint64` 則組合其反函式。

## 解碼器 API（低階） {#decoder-api-low-level}

```verum
public fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
public fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>;
public fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>;
public fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>;
public fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>;
```

每個函式皆傳回 `(decoded_value, new_pos)`，讓呼叫端能針對同一個緩衝區串接讀取，而無需手動維護明確的位置變數。`new_pos - pos` 即為消耗的位元組數。

## 串流讀取器 — `Cursor` {#streaming-reader-cursor}

```verum
public type Cursor is {
    buf: &[Byte],
    pos: Int,
};

let mut cursor = Cursor.new(&buf);
while !cursor.at_end() {
    let (field, wire_type) = cursor.read_tag()?;
    match (field, wire_type) {
        (1, WireType.Varint)      => handle_f1(cursor.read_varint()?),
        (2, WireType.LengthDelim) => handle_f2(cursor.read_string()?),
        (3, WireType.Fixed64)     => handle_f3(cursor.read_fixed64()?),
        (_, wt)                   => cursor.skip(wt)?,   // 轉送未知欄位
    }
}
```

Cursor 方法參考：

| 方法 | 傳回值 |
|--------|---------|
| `read_tag()` | `(field_number: UInt32, wire_type: WireType)` |
| `read_varint()` / `read_sint32` / `read_sint64` | 解碼後的整數 |
| `read_fixed32` / `read_fixed64` | 小端序解碼值 |
| `read_bool()` | 從 varint 轉換的 `Bool`（`0` ↔ `false`，非零 ↔ `true`） |
| `read_string()` | 經 UTF-8 驗證的 `Text`（無效輸入會產生 `InvalidUtf8`） |
| `read_bytes()` | 具所有權的 `List<Byte>` |
| `read_length_delim_view()` | `(offset: Int, len: Int)` —— 指向 `buf` 的零拷貝檢視 |
| `skip(wire_type)` | 跳過未知形狀的欄位 |
| `at_end()` | `Bool` —— 當 `pos == buf.len()` 時為 true |

`read_length_delim_view` 介面是零拷貝 gRPC / Connect 解碼器的效能關鍵路徑——呼叫端可以直接對來源緩衝區進行切片，而無需配置新的 `List<Byte>`。

## 錯誤模型 {#error-model}

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { declared: Int, available: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | LengthTooLarge { declared: Int, limit: Int }
    | UnsupportedGroup;

public type DecodeResult<T> is Result<T, ProtobufError>;
```

| 變體 | 發生時機 |
|---------|------|
| `UnexpectedEof` | 讀取器在欄位中途抵達緩衝區結尾 |
| `VarintOverflow` | Varint 延續位元組鏈超過 10 個位元組（規格上限） |
| `InvalidWireType { bits }` | 低 3 位元非 `{0,1,2,3,4,5}` |
| `InvalidLength { declared, available }` | 長度分界前綴大於剩餘緩衝區大小 |
| `InvalidUtf8` | `read_string` 未通過 Unicode 純量值驗證 |
| `InvalidFieldNumber(0)` | 欄位編號 0（規格保留值） |
| `UnsupportedGroup` | 線路型別 3 或 4（已棄用的 proto2 群組） |

## 效能注意事項 {#performance-notes}

- Varint 的讀寫是一個上限為 10 個位元組的緊密迴圈（避免 `UInt64` 溢位的規格上限）。若惡意輸入在超過 10 個位元組後仍持續設定延續位元，將觸發 `VarintOverflow`。
- 固定寬度的讀寫為單一小端序載入/儲存指令；在 x86-64 上會編譯為單一 `MOV`（AOT 路徑）或 4/8 位元組的記憶體拷貝（解譯器）。
- `read_length_delim_view` 傳回 `(offset, len)` 配對，使呼叫端無需拷貝即可切片輸入緩衝區——這是零拷貝 gRPC 的熱路徑。
- `read_string` 中的 UTF-8 驗證使用與 `core.text.text.from_utf8` 相同的 DFA；純 ASCII 輸入會走快速路徑。

## 轉送未知欄位 {#unknown-field-forwarding}

實作結構描述版本 N 的 gRPC 伺服器必須將連入請求中的未知欄位原封不動地轉送至上游服務。`Cursor.skip(wire_type)` 呼叫會跳過任意欄位而不檢查其酬載——搭配執行中的緩衝區範圍擷取，這讓呼叫端得以在回應中重新發出原始的未知位元組。

```verum
fn forward_unknown(cursor: &mut Cursor, out: &mut List<Byte>, field: UInt32, wt: WireType) -> DecodeResult<()> {
    let start = cursor.pos;
    cursor.skip(wt)?;
    let raw = &cursor.buf[start..cursor.pos];
    write_tag(out, field, wt);
    for b in raw { out.push(*b); }
    Ok(())
}
```

## 延伸閱讀 {#see-also}

- [`stdlib/encoding`](/zh-tw/docs/stdlib/encoding) — 當線路格式並非 protobuf 時使用的 JSON / CBOR / MessagePack / Base64 / varint 編解碼器。
- [`stdlib/http2`](/zh-tw/docs/stdlib/http2) — gRPC / Connect 所承載的傳輸層。
- Google 的 [protobuf 語言指南](https://protobuf.dev/programming-guides/proto3/)，說明 `.proto` 結構描述慣例。
