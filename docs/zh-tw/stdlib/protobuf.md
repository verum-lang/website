---
sidebar_position: 36
title: "core.protobuf — Protocol Buffers 線路格式編解碼器"
description: "低階 Protocol Buffers 線路格式編碼器與串流式 ProtobufCursor 解碼器，支援 varint、ZigZag、固定寬度與有界長度分界原語。"
status: partial
status_detail: "在直譯器下，core-tests/protobuf/wire 為 stable，而 core-tests/protobuf/error 具 partial 涵蓋率；完整的原生 AOT 同等支援仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/protobuf"
canonicalSha256: "c976ed9b284d7204"
slug: "/zh-tw/docs/stdlib/protobuf"
---

# `core.protobuf` — Protocol Buffers 線路格式編解碼器 {#core-protobuf-protocol-buffers-wire-format-codec}

`core.protobuf` 在 **Ring 5（domain）**提供了適用於 [Protocol Buffers 線路格式](https://protobuf.dev/programming-guides/encoding/)的低階編碼器與串流解碼器。它為您提供建構 gRPC/Connect 封套、與外部 protobuf 服務互通，或封裝自訂二進位協定所需的線路原語，而無須引入程式碼產生器。

結構描述驅動的 `.proto` 程式碼產生刻意不包含在此模組內——請直接將 `core.protobuf` 與一般的 Verum 型別自由組合。

## 快速開始：編碼與解碼訊息 {#quick-start}

此範例編碼一則包含 varint、ZigZag 有號整數、字串與 fixed64 欄位的訊息，接著使用 `Cursor`（`ProtobufCursor` 的重新匯出別名）將其解碼並略過未知欄位：

```verum
mount core.protobuf.{
    Cursor, DecodeResult, WireType,
    write_fixed64, write_sint32, write_string, write_tag, write_varint,
};

type Event is {
    id: UInt64,
    delta: Int32,
    label: Text,
    trace_bits: UInt64,
};

fn encode_event(ev: &Event) -> List<Byte> {
    let mut out: List<Byte> = List.new();
    write_tag(&mut out, 1_u32, WireType.Varint);       write_varint(&mut out, ev.id);
    write_tag(&mut out, 2_u32, WireType.Varint);       write_sint32(&mut out, ev.delta);
    write_tag(&mut out, 3_u32, WireType.LengthDelim);  write_string(&mut out, &ev.label);
    write_tag(&mut out, 4_u32, WireType.Fixed64);      write_fixed64(&mut out, ev.trace_bits);
    out
}

fn decode_event(wire: &[Byte]) -> DecodeResult<Event> {
    let mut cursor = Cursor.new(wire);
    let mut ev = Event { id: 0_u64, delta: 0_i32, label: "", trace_bits: 0_u64 };
    while !cursor.at_end() {
        let (field, wt) = cursor.read_tag()?;
        match (field, wt) {
            (1_u32, WireType.Varint)      => { ev.id = cursor.read_varint()?; }
            (2_u32, WireType.Varint)      => { ev.delta = cursor.read_sint32()?; }
            (3_u32, WireType.LengthDelim) => { ev.label = cursor.read_string()?; }
            (4_u32, WireType.Fixed64)     => { ev.trace_bits = cursor.read_fixed64()?; }
            (_, other_wt)                 => { cursor.skip(other_wt)?; }
        }
    }
    Result.Ok(ev)
}

fn main() {
    let orig = Event { id: 42_u64, delta: -7_i32, label: "boot", trace_bits: 0xCAFE_u64 };
    let wire = encode_event(&orig);
    let back = decode_event(wire.as_slice()).unwrap();
    assert_eq(back.id, 42_u64);
    assert_eq(back.delta, -7_i32);
    assert_eq(back.label, "boot");
    assert_eq(back.trace_bits, 0xCAFE_u64);
}
```

## 選擇 protobuf 線路原語 {#choosing-a-protobuf-primitive}

| 需求 | 線路原語 | 說明 |
| --- | --- | --- |
| 非負整數、布林值與列舉（`uint32`/`uint64`/`bool`/`enum`） | `write_varint` / `read_varint`（`WireType.Varint`） | 精簡的 base-128 varint（1–10 位元組）；經常出現負整數時應避免使用 |
| 常見負值的有號整數（`sint32`/`sint64`） | `write_sint32` / `write_sint64`（`read_sint32` / `read_sint64`） | 套用 ZigZag 編碼，使 `-1`、`-2` 等僅需 1 位元組而非 10 位元組 |
| 固定寬度 32/64 位元雜湊、位元集合或 IEEE 浮點數 | `write_fixed32` / `write_fixed64` / `write_float32` / `write_float64` | 固定 4 或 8 位元組小端序配置（`WireType.Fixed32` / `WireType.Fixed64`） |
| UTF-8 字串、位元組區塊、內嵌訊息或緊密重複欄位 | `write_string` / `write_bytes`（`WireType.LengthDelim`） | 具長度前綴的酬載，解碼時受 `MAX_LENGTH_DELIM` 上限約束 |
| 含未知欄位的前向相容解碼 | `cursor.skip(wire_type)` | 略過無法辨識的欄位編號；遇到已棄用的 proto2 群組時以 `UnsupportedGroup` 拒絕 |
| 人類可讀的組態檔或 JSON／Base64／十六進位酬載 | [`core.configuration`](/zh-tw/docs/stdlib/configuration) / [`core.encoding`](/zh-tw/docs/stdlib/encoding) | 當無結構描述的可讀性比二進位線路精簡度更重要時，優先選用文字／組態編解碼器 |

## 模組配置 {#module-layout}

| 模組 | 匯出項目 |
| --- | --- |
| `core.protobuf` | 根目錄重新匯出：`WireType`、`Cursor`（`ProtobufCursor` 的別名）、`tag_value`、`write_tag`、`write_varint`、`write_sint32`、`write_sint64`、`write_fixed32`、`write_fixed64`、`write_float32`、`write_float64`、`write_bool`、`write_string`、`write_bytes`、`read_varint`、`read_sint32`、`read_sint64`、`read_fixed32`、`read_fixed64`、`encode_zigzag_32`、`encode_zigzag_64`、`decode_zigzag_32`、`decode_zigzag_64`、`ProtobufError`、`DecodeResult`。 |
| `core.protobuf.wire` | 定義 `ProtobufCursor`、`WireType`、**`MAX_LENGTH_DELIM`** 以及所有編碼器／解碼器函式的模組。 |
| `core.protobuf.error` | `ProtobufError` 與 `DecodeResult<T> is Result<T, ProtobufError>`。 |

## 線路型別與標籤 {#wire-types-and-tags}

`WireType` 建模了四種現行 protobuf 線路型別，並明確拒絕已棄用的 proto2 群組標籤（`3` 與 `4`）：

| 線路值 | `WireType` 變體 | Protobuf 欄位型別 |
| --- | --- | --- |
| `0` | `WireType.Varint` | `int32`、`int64`、`uint32`、`uint64`、`bool`、`enum`、`sint32`、`sint64` |
| `1` | `WireType.Fixed64` | `fixed64`、`sfixed64`、`double` |
| `2` | `WireType.LengthDelim` | `string`、`bytes`、內嵌訊息、緊密重複欄位 |
| `3`、`4` | *（拒絕）* | 已棄用的 proto2 群組開始／結束 —— `WireType.from_u8` 回傳 `ProtobufError.UnsupportedGroup` |
| `5` | `WireType.Fixed32` | `fixed32`、`sfixed32`、`float` |
| `6+` | *（拒絕）* | `WireType.from_u8` 回傳 `ProtobufError.InvalidWireType(b)` |

方法與標籤輔助函式：

- `WireType.to_u8(&self) -> UInt8`
- `WireType.from_u8(b: UInt8) -> Result<WireType, ProtobufError>`
- `tag_value(field_number: UInt32, wire_type: WireType) -> UInt32` — 計算 `(field_number << 3) | wire_type.to_u8()`
- `write_tag(out: &mut List<Byte>, field_number: UInt32, wire_type: WireType)` — 以 varint 輸出 `tag_value`

欄位編號 `0` 由 protobuf 規格保留；`read_tag` 會以 `ProtobufError.InvalidFieldNumber(0)` 拒絕之。

## 編碼器 API {#encoder-api}

所有編碼器皆以小端序將位元組附加至 `out: &mut List<Byte>`：

| 函式 | 簽章 | 線路編碼 |
| --- | --- | --- |
| `write_varint` | `fn write_varint(out: &mut List<Byte>, value: UInt64)` | Base-128 無號 varint（1–10 位元組）。 |
| `write_sint32` | `fn write_sint32(out: &mut List<Byte>, value: Int32)` | 32 位元 ZigZag + varint。 |
| `write_sint64` | `fn write_sint64(out: &mut List<Byte>, value: Int64)` | 64 位元 ZigZag + varint。 |
| `write_fixed32` | `fn write_fixed32(out: &mut List<Byte>, value: UInt32)` | 4 位元組小端序整數。 |
| `write_fixed64` | `fn write_fixed64(out: &mut List<Byte>, value: UInt64)` | 8 位元組小端序整數。 |
| `write_float32` | `fn write_float32(out: &mut List<Byte>, value: Float)` | 透過 `@intrinsic("f32_to_bits", value as Float32)` + `write_fixed32` 寫入 IEEE 754 `f32` 位元模式。 |
| `write_float64` | `fn write_float64(out: &mut List<Byte>, value: Float)` | 透過 `@intrinsic("f64_to_bits", value)` + `write_fixed64` 寫入 IEEE 754 `f64` 位元模式。 |
| `write_bool` | `fn write_bool(out: &mut List<Byte>, value: Bool)` | Varint `1_u64` 或 `0_u64`。 |
| `write_string` | `fn write_string(out: &mut List<Byte>, value: &Text)` | Varint 位元組長度 + 原始 UTF-8 位元組。 |
| `write_bytes` | `fn write_bytes(out: &mut List<Byte>, value: &[Byte])` | Varint 位元組長度 + 原始位元組。 |

同時匯出純 ZigZag 轉換輔助函式：

- `encode_zigzag_32(n: Int32) -> UInt32` 與 `decode_zigzag_32(n: UInt32) -> Int32`
- `encode_zigzag_64(n: Int64) -> UInt64` 與 `decode_zigzag_64(n: UInt64) -> Int64`

## 無狀態解碼器函式 {#stateless-decoder-functions}

每個低階解碼器皆接受 `buf: &[Byte]` 與位元組偏移量 `pos: Int`，並回傳帶有解碼值與更新後游標位置的 `Result<(T, Int), ProtobufError>`：

| 函式 | 簽章 | 驗證 |
| --- | --- | --- |
| `read_varint` | `fn read_varint(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 上限為 10 位元組；會以 `ProtobufError.VarintOverflow` 拒絕第 10 位元組中的溢位位元（`(b & 0x7F) > 1`），以確保非規範編碼無法與合法 `UInt64` 值產生別名重疊。 |
| `read_sint32` | `fn read_sint32(buf: &[Byte], pos: Int) -> Result<(Int32, Int), ProtobufError>` | Varint + 32 位元 ZigZag 解碼。 |
| `read_sint64` | `fn read_sint64(buf: &[Byte], pos: Int) -> Result<(Int64, Int), ProtobufError>` | Varint + 64 位元 ZigZag 解碼。 |
| `read_fixed32` | `fn read_fixed32(buf: &[Byte], pos: Int) -> Result<(UInt32, Int), ProtobufError>` | 4 位元組小端序讀取；剩餘少於 4 位元組時回傳 `UnexpectedEof`。 |
| `read_fixed64` | `fn read_fixed64(buf: &[Byte], pos: Int) -> Result<(UInt64, Int), ProtobufError>` | 8 位元組小端序讀取；剩餘少於 8 位元組時回傳 `UnexpectedEof`。 |

:::note{title="尚未提供 read_float32 / read_float64 輔助函式"}
`core.protobuf.wire` 提供了 `write_float32` 與 `write_float64`，但目前尚未提供對應的 `read_float32` 與 `read_float64` 讀取器。解碼 IEEE 754 float/double 欄位時，請先以 `read_fixed32` 或 `read_fixed64`（或 `Cursor.read_fixed32` / `Cursor.read_fixed64`）讀取原始位元模式，再於呼叫端程式碼中轉換位元。
:::

## 串流讀取器 — `ProtobufCursor`（`Cursor`） {#streaming-reader-protobufcursor-cursor}

`ProtobufCursor`（於 `core.protobuf` 重新匯出為 `Cursor`）擁有一個複製的 `buf: List<Byte>` 並追蹤 `pos: Int`。**`buf` 與 `pos` 兩者皆為私有**——請透過 `position()` 與 `at_end()` 檢視游標進度，並透過 `read_length_delim_view()` 讀取內嵌切片。

```verum
// 定義於 core.protobuf.wire（欄位皆為私有）：
public type ProtobufCursor is {
    buf: List<Byte>,
    pos: Int,
};
```

| 方法 | 簽章 | 行為 |
| --- | --- | --- |
| `ProtobufCursor.new` | `fn new(buf: &[Byte]) -> ProtobufCursor` | 將 `buf` 複製進內部 `List<Byte>`（`List.from_slice(buf)`），並從 `pos = 0` 開始。 |
| `at_end` | `fn at_end(&self) -> Bool` | 當 `position() >= buf.len()` 時為 `true`。 |
| `position` | `fn position(&self) -> Int` | 距離緩衝區開頭的目前位元組偏移量。 |
| `read_tag` | `fn read_tag(&mut self) -> Result<(UInt32, WireType), ProtobufError>` | 解碼標籤 varint、驗證線路型別，並拒絕欄位編號 `0`。 |
| `read_varint` | `fn read_varint(&mut self) -> Result<UInt64, ProtobufError>` | 讀取無號 64 位元 varint。 |
| `read_sint32` / `read_sint64` | `fn read_sint32(&mut self) -> Result<Int32, ProtobufError>` / `-> Result<Int64, ProtobufError>` | 讀取 ZigZag 有號 varint。 |
| `read_fixed32` / `read_fixed64` | `fn read_fixed32(&mut self) -> Result<UInt32, ProtobufError>` / `-> Result<UInt64, ProtobufError>` | 讀取 4 位元組或 8 位元組小端序整數。 |
| `read_bool` | `fn read_bool(&mut self) -> Result<Bool, ProtobufError>` | 讀取 varint（`0` 為 `false`，非零為 `true`）。 |
| `read_length_delim_view` | `fn read_length_delim_view(&mut self) -> Result<(Int, Int), ProtobufError>` | 依據 `MAX_LENGTH_DELIM` 與緩衝區邊界驗證長度、推進 `pos`，並回傳 `(start, len)` 偏移量而不配置複本。 |
| `read_string` | `fn read_string(&mut self) -> Result<Text, ProtobufError>` | 讀取長度分界切片並驗證 UTF-8（遇到無效位元組回傳 `InvalidUtf8`）。 |
| `read_bytes` | `fn read_bytes(&mut self) -> Result<List<Byte>, ProtobufError>` | 將長度分界切片讀取至擁有權 `List<Byte>`。 |
| `skip` | `fn skip(&mut self, wire_type: WireType) -> Result<(), ProtobufError>` | 略過一個指定線路型別的欄位。 |

### 惡意輸入安全上限（`MAX_LENGTH_DELIM`） {#hostile-input-safety-cap-maxlengthdelim}

`core.protobuf.wire.MAX_LENGTH_DELIM` 為 **`32 * 1024 * 1024`**（32 MiB），且必須從 `core.protobuf.wire` 掛載（未於 `core.protobuf` 根目錄重新匯出）。`read_length_delim_view` 分三層防禦 OOM 與整數溢位攻擊：

1. 拒絕超過 `Int.MAX` 的線路長度（回傳 `declared: -1` 與 `limit: MAX_LENGTH_DELIM` 的 `LengthTooLarge`）。
2. 在任何配置發生前即拒絕超過 `MAX_LENGTH_DELIM` 的線路長度（回傳 `LengthTooLarge`）。
3. 檢查 `pos + len` 是否發生迴繞或超出緩衝區邊界（回傳 `InvalidLength`）。

## 內嵌訊息與未知欄位轉送 {#embedded-messages-and-unknown-field-forwarding}

由於 `ProtobufCursor` 的緩衝區與偏移量欄位皆為私有，在解碼巢狀訊息或逐位元組保留未知欄位時，請將原始的 `wire: &[Byte]` 切片與 `cursor` 一併保留：

```verum
mount core.protobuf.{Cursor, DecodeResult, WireType, write_tag};

/// 在不先複製切片的情況下解碼巢狀的長度分界訊息。
fn decode_embedded(wire: &[Byte], cursor: &mut Cursor) -> DecodeResult<Cursor> {
    let (start, len) = cursor.read_length_delim_view()?;
    Result.Ok(Cursor.new(&wire[start..start + len]))
}

/// 將未知欄位原封不動轉送至外送 protobuf 緩衝區。
fn forward_unknown(
    wire: &[Byte],
    cursor: &mut Cursor,
    out: &mut List<Byte>,
    field: UInt32,
    wt: WireType,
) -> DecodeResult<()> {
    let start = cursor.position();
    cursor.skip(wt)?;
    let end = cursor.position();
    write_tag(out, field, wt);
    out.extend_from_slice(&wire[start..end]);
    Result.Ok(())
}
```

## 錯誤模型 {#error-model}

`ProtobufError` 實作了 `Display`、`Debug`、`PartialEq` 與 `Eq`，且 `DecodeResult<T>` 為 `Result<T, ProtobufError>`：

```verum
public type ProtobufError is
    | UnexpectedEof
    | VarintOverflow
    | InvalidWireType(UInt8)
    | InvalidLength { public declared: Int, public available: Int }
    | LengthTooLarge { public declared: Int, public limit: Int }
    | InvalidUtf8
    | InvalidFieldNumber(UInt64)
    | UnsupportedGroup;
```

| 變體 | 有效負載 | 回傳時機 |
| --- | --- | --- |
| `UnexpectedEof` | *（無）* | 輸入在標籤、varint 或固定長度欄位中途結束。 |
| `VarintOverflow` | *（無）* | Varint 超過 10 位元組，或第 10 位元組攜帶無效的高位元。 |
| `InvalidWireType` | `(UInt8)` | 標籤的低 3 位元落在 `{0, 1, 2, 3, 4, 5}` 之外（特別是 `6` 或 `7`）。 |
| `InvalidLength` | `{ public declared: Int, public available: Int }` | 長度分界有效負載超出緩衝區剩餘位元組。 |
| `LengthTooLarge` | `{ public declared: Int, public limit: Int }` | 宣告的長度超過 `MAX_LENGTH_DELIM`（32 MiB）或 `Int.MAX`。 |
| `InvalidUtf8` | *（無）* | `read_string` 遇到無效的 UTF-8 位元組。 |
| `InvalidFieldNumber` | `(UInt64)` | 標籤解碼為保留的欄位編號 `0`。 |
| `UnsupportedGroup` | *（無）* | 已棄用的 proto2 群組線路型別 `3` 或 `4`。 |

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **undocumented** | 僅根目錄重新匯出。 |
| `error.vr` | **partial** | [core-tests/protobuf/error](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/error) — `ProtobufError` 變體、相等性矩陣、`Display` 與 `Debug`。 |
| `wire.vr` | **stable** | [core-tests/protobuf/wire](https://github.com/verum-lang/verum/tree/main/core-tests/protobuf/wire) — 直譯器下的 `WireType`、規範 10 位元組 varint、ZigZag、固定寬度、`ProtobufCursor`、`MAX_LENGTH_DELIM` 與 `skip`。 |

## 延伸閱讀 {#see-also}

- [`core.encoding`](/zh-tw/docs/stdlib/encoding) — JSON、Base64、十六進位與獨立 varint 編解碼器。
- [`core.net` / HTTP/2](/zh-tw/docs/stdlib/http2) — gRPC 與 Connect 底層使用的 HTTP/2 成幀。
- [`core.compress`](/zh-tw/docs/stdlib/compress) — gzip 與 Zstd 訊息壓縮。
