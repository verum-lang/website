---
sidebar_position: 35
title: "core.compress — 壓縮編解碼器"
description: "純 Verum Gzip、原始 DEFLATE、zlib、Brotli、Zstd（支援字典）與 LZ4 編解碼器，具備受限解碼、解壓縮炸彈防護與執行時期演算法派送。"
status: partial
status_detail: "直譯器一致性測試在 mod_gzip、mod_lz4、mod_brotli 與 mod_zstd（stable）下通過，並於 core-tests/compress/mod（partial）涵蓋頂層 Algorithm 與 CompressError 分派介面；完整的原生 AOT 同等支援仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/compress"
canonicalSha256: "e61f74dd6daf6bd2"
slug: "/zh-tw/docs/stdlib/compress"
---

# `core.compress` — 壓縮編解碼器 {#core-compress-compression-codecs}

`core.compress` 在 **Ring 5（domain）** 提供純 Verum 的單次編碼器與受限解碼器，涵蓋 **Gzip**（RFC 1952）、**原始 DEFLATE**（RFC 1951）、**zlib**（RFC 1950）、**Brotli**（RFC 7932）、**Zstandard**（RFC 8878，含原始與經訓練字典）、**LZ4**（有幀與原始區塊），以及 **Identity**（無操作直通）。

每個解碼器皆強制執行明確的正數 `max_output_bytes` 上限以阻擋解壓縮炸彈（decompression bomb），並以交易式方式暫存解碼後的位元組，使任何錯誤皆不會異動呼叫端的目標緩衝區。

## 選擇壓縮編解碼器 {#choosing-a-compression-codec}

| 編解碼器 / API | 模組 | 最適合用於 | 備註 |
| --- | --- | --- | --- |
| **Zstandard (`Zstd`)** | `core.compress.mod_zstd` | 通用儲存、RPC 與小型重複酬載 | 高壓縮比與高速度；支援原始與經訓練字典（`encode_with_dict`） |
| **LZ4 (`Lz4`)** | `core.compress.mod_lz4` | 超高速快取、WAL 訊框與即時管線 | 有幀（搭配 XXH32 的 `encode`/`decode`）或原始區塊（`encode_raw`/`decode_raw`） |
| **Brotli (`Brotli`)** | `core.compress.mod_brotli` | 靜態 HTTP／Web 資源（`Content-Encoding: br`） | 最高的文字／HTML／JS 壓縮比 |
| **Gzip / zlib / DEFLATE** | `core.compress.mod_gzip` | 傳統 HTTP（`gzip`）、`.tar.gz` 封存檔與通用互通 | RFC 1952 Gzip（`Gzip`）、RFC 1950 zlib 與 RFC 1951 原始 DEFLATE |
| **動態派送** | `core.compress.Algorithm` | 於執行時期協商 `Content-Encoding` 標頭 | `Algorithm.from_content_encoding` + 頂層 `encode`/`decode`（含 `Identity`） |

## 快速入門 {#quick-start}

### 解碼 gzip 成員 {#decode-a-gzip-member}

這個完整程式會解碼一個固定的 gzip 成員並驗證輸出（以 `verum run --tier interpret` 執行）：

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // 包含 "hello\n" UTF-8 位元組的單一完整 gzip 成員。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8,
        203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8,
        32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

### 執行時期 `Content-Encoding` 派送與 Zstd 字典 {#runtime-content-encoding-dispatch-and-zstd-dictionaries}

```verum
mount core.compress.{Algorithm, CompressError, decode, encode};
mount core.compress.mod_zstd.Zstd;

fn roundtrip_http_body(header: &Text, payload: &[Byte]) -> Result<List<Byte>, CompressError> {
    let algo = Algorithm.from_content_encoding(header).unwrap_or(Algorithm.Identity);
    let mut compressed: List<Byte> = List.new();
    let _ = encode(algo, payload, 6, &mut compressed)?;

    let mut restored: List<Byte> = List.new();
    let _ = decode(algo, compressed.as_slice(), 1024 * 1024, &mut restored)?;
    Result.Ok(restored)
}

fn roundtrip_zstd_dict(payload: &[Byte], dict: &[Byte]) -> Result<List<Byte>, CompressError> {
    let mut wire: List<Byte> = List.new();
    let _ = Zstd.encode_with_dict(payload, dict, 3, &mut wire)?;

    let mut plain: List<Byte> = List.new();
    let _ = Zstd.decode_with_dict(wire.as_slice(), dict, 1024 * 1024, &mut plain)?;
    Result.Ok(plain)
}
```

### LZ4 框架與原始區塊 {#lz4-frames-vs-raw-blocks}

當需要帶有區塊與內容 XXH32 核對和的自描述有幀串流時，請使用 `Lz4.encode` / `Lz4.decode`；當外層容器已自行提供分幀與完整性檢查時，則使用 `Lz4.encode_raw` / `Lz4.decode_raw`：

```verum
mount core.compress.CompressError;
mount core.compress.mod_lz4.Lz4;

fn roundtrip_lz4(payload: &[Byte]) -> Result<(List<Byte>, List<Byte>), CompressError> {
    let mut framed: List<Byte> = List.new();
    let _ = Lz4.encode(payload, 1, &mut framed)?;
    let mut from_frame: List<Byte> = List.new();
    let _ = Lz4.decode(framed.as_slice(), 1024 * 1024, &mut from_frame)?;

    let mut raw: List<Byte> = List.new();
    let _ = Lz4.encode_raw(payload, &mut raw)?;
    let mut from_raw: List<Byte> = List.new();
    let _ = Lz4.decode_raw(raw.as_slice(), 1024 * 1024, &mut from_raw)?;

    Result.Ok((from_frame, from_raw))
}
```

## 選擇編解碼器 {#choosing-a-codec}

| 編解碼器 | 完整性檢查 | 字典支援 | 典型使用情境 |
| --- | --- | --- | --- |
| `Gzip` | CRC-32 + ISIZE（加上選用標頭 CRC-16） | 無 | HTTP `Content-Encoding: gzip`、`.tar.gz` 封存檔、可攜式工具互通。 |
| `Deflate` | 無 | 無 | 置於較高層容器內的原始 RFC 1951 串流（WebSocket permessage-deflate、zip）。 |
| `Zlib` | Adler-32 | 拒絕（`DictionaryMismatch`） | PNG `IDAT` 串流與 RFC 1950 分幀酬載。 |
| `Brotli` | 位元串流驗證 | 內嵌 RFC 7932 靜態字典 | 用於 HTML、CSS、JavaScript 與 JSON 資源的 HTTP `Content-Encoding: br`。 |
| `Zstd` | 選用 XXH64（解碼時驗證） | 原始歷史前綴或經訓練的 RFC 8878 字典 | `.tar.zst` 封裝、RPC 酬載、資料庫頁面、小型訊息字典。 |
| `Lz4` | XXH32（有幀模式）／無（原始模式） | 拒絕（`DictionaryMismatch`） | 延遲敏感管線、IPC/RDMA 緩衝區、日誌區塊。 |
| `Identity` | 無 | 無 | 具備相同 `max_output_bytes` 防護的直通協商後備方案。 |

## 模組配置 {#module-layout}

| 模組 | 匯出內容 | 核對和 / 分幀 |
| --- | --- | --- |
| `core.compress` | `Algorithm`、`CompressError`、`Codec` 協定、自由函式 `encode` 與 `decode`。 | 橫跨所有編解碼器與 `Identity` 的執行時期派送器。 |
| `core.compress.mod_gzip` | `Gzip`、`Deflate`、`Zlib`。 | 共用 DEFLATE 編解碼器；gzip 使用 CRC-32 + ISIZE，zlib 使用 Adler-32。 |
| `core.compress.mod_brotli` | `Brotli`（`encode`、`encode_with`、`decode`）。 | RFC 7932 位元串流 + 內嵌靜態字典。 |
| `core.compress.mod_zstd` | `Zstd`（`encode`、`decode`、`encode_with_dict`、`decode_with_dict`）。 | RFC 8878 訊框、XXH64 內容核對和驗證、原始與經訓練字典。 |
| `core.compress.mod_lz4` | `Lz4`（`encode`、`decode`、`encode_raw`、`decode_raw`）。 | LZ4 標準／可略過訊框（XXH32 區塊與內容核對和）+ 原始區塊。 |

## `Algorithm` 與 HTTP 協商 {#algorithm-and-http-negotiation}

`Algorithm` 具有七個變體，並實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：

| 變體 | `content_encoding(self)` | `Algorithm.from_content_encoding(token)` | 備註 |
| --- | --- | --- | --- |
| `Algorithm.Gzip` | `"gzip"` | 符合 `"gzip"`（ASCII 不區分大小寫） | 包裝 DEFLATE 的 RFC 1952 容器。 |
| `Algorithm.Deflate` | `"deflate"` | 符合 `"deflate"` | 原始 RFC 1951 DEFLATE（無包裝器）。 |
| `Algorithm.Zlib` | `"deflate"` | *（請明確選用 `Algorithm.Zlib`）* | RFC 1950 zlib 容器；與 `Deflate` 共用 HTTP 權杖。 |
| `Algorithm.Brotli` | `"br"` | 符合 `"br"` | RFC 7932 高密度文字最佳化編解碼器。 |
| `Algorithm.Zstd` | `"zstd"` | 符合 `"zstd"` | RFC 8878 可調速度／壓縮比編解碼器。 |
| `Algorithm.Lz4` | `"lz4"` | 符合 `"lz4"` | 高速訊框／區塊編解碼器。 |
| `Algorithm.Identity` | `"identity"` | 符合 `"identity"` | 無操作直通。 |

未知權杖會回傳 `Maybe.None`。由於 HTTP 的 `"deflate"` 權杖具有歧義，`from_content_encoding` 會將其對應至原始 `Algorithm.Deflate`；當對端使用 zlib 分幀時，請明確選用 `Algorithm.Zlib`。

## `Codec` 協定與單元編解碼器結構 {#codec-protocol-vs-unit-codec-structs}

`core.compress` 定義了一個單次使用的 `Codec` 協定以及自由執行時期派送函式：

```verum
public type Codec is protocol {
    const ALGORITHM: Algorithm;
    fn encode(input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
    fn decode(input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
};

public fn encode(algo: Algorithm, input: &[Byte], level: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
public fn decode(algo: Algorithm, input: &[Byte], max_output_bytes: Int, out: &mut List<Byte>) -> Result<Int, CompressError>;
```

:::note{title="內建單元編解碼器結構上的固有方法"}
內建編解碼器單元型別（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）將 `ALGORITHM`、`encode`、`decode` 與編解碼器專屬擴充功能公開為固有項目（inherent items），而非透過 `implement Codec for ...` 區塊。當演算法於編譯期已知時請直接呼叫（例如 `Gzip.encode(...)`），若需執行時期派送則請使用 `core.compress.encode(algo, ...)` 與 `core.compress.decode(algo, ...)`。
:::

## 編解碼器方法與壓縮等級 {#codec-methods-and-compression-levels}

所有編碼器皆回傳 `Result<Int, CompressError>`，攜帶附加至 `out` 的位元組數。所有解碼器皆接收 `input: &[Byte]`、正數 `max_output_bytes: Int` 與 `out: &mut List<Byte>`，並回傳附加的已解碼位元組計數。

| 編解碼器 | 方法 | 等級（預設 / 超出範圍後備值） | 解碼行為 |
| --- | --- | --- | --- |
| `Gzip` | `encode`、`decode`、`decode_single` | `0` 為儲存、`1..=9` 為搜尋深度（預設與後備值為 `6`）。 | `decode` 讀取 1 個以上連續完整的 gzip 成員；`decode_single` 僅接受單一成員。驗證標頭 CRC16（若有）、酬載 CRC-32 與 ISIZE。拒絕包含零填補在內的尾隨位元組。 |
| `Deflate` | `encode`、`decode` | `0` 為儲存、`1..=9` 為搜尋深度（預設與後備值為 `6`）。 | 解碼單一完整的原始 DEFLATE 串流（儲存、固定霍夫曼與動態霍夫曼區塊）；拒絕尾隨位元組。 |
| `Zlib` | `encode`、`decode` | `0` 為儲存、`1..=9` 為搜尋深度（預設與後備值為 `6`）。 | 解碼單一 zlib 串流，驗證 CMF/FLG 檢查位元與 Adler-32 尾部。帶有預設字典的串流會以 `DictionaryMismatch` 失敗。 |
| `Brotli` | `encode`、`encode_with(input, level, window_bits, out)`、`decode` | `0..=11`（預設與後備值為 `4`）；`window_bits` `10..=24`（預設與後備值為 `22`）。 | 使用內嵌靜態字典解碼單一完整的 RFC 7932 串流；拒絕非零最終填補位元與尾隨位元組。 |
| `Zstd` | `encode`、`decode`、`encode_with_dict`、`decode_with_dict` | `1..=22` 與負數快速等級 `-131072..=-1`（預設、`0` 與後備值為 `3`）。 | 解碼串接的標準與可略過訊框，當存在時驗證宣告的內容大小與 XXH64 核對和。編碼器每個壓縮區塊至多寫入一個比對並省略選用核對和。 |
| `Lz4` | `encode`、`decode`、`encode_raw`、`decode_raw` | `1..=12`（預設與後備值為 `1`）。 | `encode` 寫入帶有區塊與內容 XXH32 核對和的獨立 64 KiB 區塊。`decode` 讀取標準與可略過訊框（含相依區塊）；預設字典 ID 會以 `DictionaryMismatch` 失敗。`encode_raw`/`decode_raw` 操作於單一無幀區塊。 |

### Zstandard 字典 {#zstandard-dictionaries}

`Zstd.encode_with_dict(input, dict, level, out)` 與 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)` 同時接受經訓練的 [RFC 8878 字典](https://www.rfc-editor.org/rfc/rfc8878.html#section-5)（帶有魔數 `0xec30a437`、非零字典 ID、熵表與重複偏移量）或原始歷史前綴：

- 經訓練字典會將其 ID 嵌入訊框標頭；遺失或不匹配的 ID 會產生 `CompressError.DictionaryMismatch`。
- 原始前綴不攜帶 ID；呼叫端必須在編碼與解碼兩端提供完全相符的位元組切片。

## 解壓縮炸彈防護與交易式語意 {#decompression-bomb-protection-and-transactional-semantics}

每個解碼器皆強制執行三項安全不變量：

1. **強制性正數上限：** `max_output_bytes <= 0` 會立即以 `CompressError.OutputTooLarge { limit: max_output_bytes }` 失敗。此上限限制跨所有串接成員或訊框所附加的總位元組數。
2. **交易式輸出：** 解碼器會先在內部緩衝區暫存解碼後的位元組，唯有在所有分幀、核對和與尾隨位元組檢查皆成功後才附加至 `out`。任何失敗——即使發生在先前成員已成功之後的第二個成員上——皆會維持 `out` 原有位元組不變。
3. **隔離的歷史記錄：** 呼叫前已存在於 `out` 中的位元組對 LZ77 反向參考（back-reference）永遠不可見。

:::caution{title="記憶體預算與分層限制"}
由於解碼器會在附加至 `out` 前暫存解碼輸出，解碼期間的峰值記憶體用量最高可達已解碼酬載大小的兩倍。解碼前請務必限制壓縮輸入的大小、選擇切合實際的 `max_output_bytes`，且針對如 `.tar.gz` 等壓縮封存檔，在解壓縮後請搭配[嚴格 tar 讀取器](/zh-tw/docs/stdlib/archive#strict-complete-stream-reading)及其自身的 `TarReadLimits`。核對和（CRC-32、Adler-32、XXH32、XXH64）僅能偵測資料損毀，無法鑑別不可信的傳送端。
:::

## 錯誤分類 {#error-taxonomy}

`CompressError` 實作 `Display`、`Debug`、`PartialEq` 與 `Eq`：

| 變體 | 公開欄位 / 酬載 | 回傳時機 |
| --- | --- | --- |
| `CorruptInput` | `(Text)` | 錯誤的魔數、無效的標頭／樹／反向參考、截斷、核對和不符、非零填補或尾隨位元組。 |
| `OutputTooLarge` | `{ public limit: Int }` | `max_output_bytes <= 0`、解壓後超過 `max_output_bytes` 或輸出串列大小溢位。 |
| `DictionaryMismatch` | *（無）* | 遺失／不匹配的 Zstd 字典 ID，或 zlib／LZ4 串流中設定了預設字典旗標。 |
| `UnsupportedAlgorithm` | `(Algorithm)` | 為不可用的演算法宣告的錯誤。 |
| `BufferTooSmall` | `{ public need: Int, public have: Int }` | 為固定輸出儲存空間不足宣告的錯誤。 |
| `InvalidLevel` | `{ public algo: Algorithm, public level: Int }` | 為無效編碼器等級宣告的錯誤。 |
| `IoFailure` | `(Text)` | I/O 錯誤或大小上限溢位（例如 `Zstd.encode` 大小檢查）。 |

## 目前限制 {#current-limitations}

- **Brotli 原生 AOT 原始碼建置診斷：** 在直譯器下，`Brotli` 可正常編解碼參考串流。透過 LLVM 後端編譯 `core/compress/mod_brotli.vr` 中的 `br_compressed` 時可能會回報 `Unproven native array storage`；受影響的專案請以 `verum run --tier interpret` 執行。
- **單次緩衝 API：** 尚未提供串流式 `Read`/`Write` 包裝配接器；編解碼器操作於完整的記憶體內切片與 `List<Byte>` 緩衝區。

## 狀態 {#status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `mod.vr` | **partial** | [core-tests/compress/mod](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod) — `Algorithm` 權杖、不區分大小寫剖析與 `CompressError` 涵蓋。 |
| `mod_gzip.vr` | **stable** | [core-tests/compress/mod_gzip](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_gzip) — 直譯器下的原始 DEFLATE、多成員 gzip、CRC/ISIZE 失敗與 zlib。 |
| `mod_lz4.vr` | **stable** | [core-tests/compress/mod_lz4](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_lz4) — 直譯器下的原始區塊、有幀串流、上限、損毀偏移量與 XXH32 核對和。 |
| `mod_brotli.vr` | **stable** | [core-tests/compress/mod_brotli](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_brotli) — 直譯器下的靜態字典轉換、區塊上下文、解碼上限與畸形串流。 |
| `mod_zstd.vr` | **stable** | [core-tests/compress/mod_zstd](https://github.com/verum-lang/verum/tree/main/core-tests/compress/mod_zstd) — 直譯器下的核對和、原始／經訓練字典、串接訊框、霍夫曼／FSE 解碼與上限。 |

## 另請參閱 {#see-also}

- [`core.archive`](/zh-tw/docs/stdlib/archive) — 建構於 `core.compress` 之上的 tar 封裝。
- [`core.encoding`](/zh-tw/docs/stdlib/encoding) — JSON、Base64、hex 與 varint 編解碼器。
- [`core.net`](/zh-tw/docs/stdlib/net) — HTTP `Content-Encoding` 傳輸整合。
