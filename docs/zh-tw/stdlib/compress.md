---
title: "core.compress — 壓縮編解碼器"
description: "Gzip、原始 DEFLATE、zlib、LZ4、Brotli 與 Zstd 壓縮、受限解碼以及編解碼器選擇。"
status: regression-only
locale: "zh-tw"
canonicalId: "stdlib/compress"
canonicalSha256: "4a47c0ada1a1a414"
slug: "/zh-tw/docs/stdlib/compress"
---

# `core.compress` — 壓縮編解碼器 {#core-compress-compression-codecs}

Gzip、原始 DEFLATE、zlib、LZ4、Brotli 與 Zstd 提供以 Verum 撰寫的編碼器與受限解碼器。`Identity` 則在不壓縮的情況下直接複製位元組。

## 解碼單一 gzip 成員 {#decode-one-gzip-member}

這個完整程式會解碼一個固定的 gzip 成員並驗證其輸出。在專案中可使用 `verum run --tier interpret` 執行。

```verum
mount core.compress.mod_gzip.Gzip;

fn main() {
    // 包含 "hello\n" UTF-8 位元組的單一完整 gzip 成員。
    let wire: List<Byte> = [
        31_u8, 139_u8, 8_u8, 0_u8, 0_u8, 0_u8, 0_u8, 0_u8, 2_u8, 19_u8, 203_u8, 72_u8, 205_u8, 201_u8, 201_u8, 231_u8, 2_u8, 0_u8, 32_u8, 48_u8, 58_u8, 54_u8, 6_u8, 0_u8, 0_u8, 0_u8,
    ];
    let mut output: List<Byte> = List.new();
    let count = Gzip.decode_single(wire.as_slice(), 1024, &mut output).unwrap();
    assert_eq(count, 6);
    assert_eq(Text.from_utf8(output.as_slice()).unwrap(), "hello\n");
    print("gzip verified");
}
```

此範例僅驗證直譯器執行，並不代表每個壓縮操作皆具備原生 AOT 支援。

## 解碼契約 {#decoding-contract}

下方的解碼方法接收 `input: &[Byte]`、正數 `max_output_bytes: Int` 與 `out: &mut List<Byte>`，並回傳 `Result<Int, CompressError>`，成功時包含附加的位元組數量。

| 方法 | 接受的輸入 |
|---|---|
| `Gzip.decode` | 一個或多個連續的完整 gzip 成員。 |
| `Gzip.decode_single` | 恰好一個完整的 gzip 成員。 |
| `Deflate.decode` | 一個無容器封裝的完整原始 DEFLATE 串流。 |
| `Zlib.decode` | 具備有效視窗、標頭與 Adler-32 總和檢查碼的單一 zlib 串流。 |
| `Lz4.decode` | 完整的 LZ4 訊框，包含可略過訊框（skippable frames）與相依區塊（dependent blocks）。 |
| `Lz4.decode_raw` | 單一原始 LZ4 區塊。 |
| `Brotli.decode` | 恰好一個完整的 Brotli 串流。 |
| `Zstd.decode` | 完整的 Zstandard 訊框，包含串接訊框與可略過訊框。 |
| `Zstd.decode_with_dict` | 具備共享歷史前綴或已訓練字典的 Zstandard 訊框。 |

此上限套用於跨所有成員或訊框所附加的位元組總和。先前已存在的輸出位元組會予以保留。失敗時會維持 `out` 不變，即使較早的成員解碼正確而後續成員失敗亦同。解碼器在附加至目的端前會先暫存其輸出，因此應同時為解碼緩衝區與目的端編列記憶體預算，而不應將此 API 視為串流讀取器。

Gzip 解碼會驗證標頭、選用的標頭欄位、標頭 CRC（若存在）、酬載 CRC32 與 ISIZE。DEFLATE 支援未壓縮（stored）、固定霍夫曼（fixed-Huffman）與動態霍夫曼（dynamic-Huffman）區塊。無效的編碼樹、保留符號、不可能的反向參考以及截斷輸入都會遭到拒絕。尾隨位元組（包含零填充）均會被拒絕；`decode_single` 亦會拒絕第二個 gzip 成員。CRC 與長度檢查可偵測資料損毀，但不驗證傳送端身分。

## Brotli 串流 {#brotli-streams}

對於以 `br` 編碼的 HTTP 內容，請使用 `Algorithm.Brotli`。解碼器會自動使用 [RFC 7932 靜態字典](https://www.rfc-editor.org/rfc/rfc7932.html#section-8)。在串流的視窗內，反向參考可跨越後設區塊（meta-block）邊界。早已存在於 `out` 中的位元組永遠不會進入該歷史記錄。

`max_output_bytes` 上限會限制所有後設區塊的合併輸出大小。`Brotli.decode` 會在附加任何位元組前檢查最終填充。截斷、非零填充位元與尾隨資料（包含第二個串流）都會產生 `CorruptInput`。發生錯誤時，`out` 會保留其原始內容。

直譯器可讀取來自參考 Brotli 工具的串流，並寫出這些工具可解碼的串流。從原始碼編譯解碼器時，LLVM 後端可能會針對 [`br_compressed`](https://github.com/verum-lang/verum/blob/main/core/compress/mod_brotli.vr) 中的緊湊陣列讀取回報 `Unproven native array storage`。若遇到此診斷訊息，請改用 `verum run --tier interpret` 執行專案。

## Zstandard 訊框與字典 {#zstandard-frames-and-dictionaries}

一般訊框請使用 `Algorithm.Zstd`。解碼器接受原始區塊、重複位元組區塊與壓縮區塊。它會檢查宣告的內容大小，並在 XXH64 總和檢查碼存在時驗證其低 32 位元。每個訊框皆從全新的歷史記錄開始；目的端先前的內容無法用來滿足反向參考。

針對字典壓縮，請呼叫 `Zstd.encode_with_dict(input, dict, level, out)` 與 `Zstd.decode_with_dict(input, dict, max_output_bytes, out)`，並在兩端傳入相同的位元組切片作為 `dict`。已訓練的 [Zstandard 字典](https://www.rfc-editor.org/rfc/rfc8878.html#section-5) 包含識別碼、熵表與初始比對距離。當訊框指定了非零字典識別碼時，缺少識別碼或識別碼不符會產生 `DictionaryMismatch`。原始歷史記錄沒有識別碼，因此請自行追蹤正確的前綴，因為解碼器無法可靠地偵測不同的原始前綴。

## 限制與錯誤 {#limits-and-errors}

在呼叫解碼器前應限制已壓縮輸入的大小，並為應用程式選擇切合實際的輸出預算。正數的展開上限並不能取代對傳入請求大小、並行請求數或解碼位元組內部格式的限制。針對 gzip 壓縮的 tar 封存檔，請先解碼，再搭配其自身的資源策略呼叫[嚴格 tar 讀取器](/zh-tw/docs/stdlib/archive#strict-complete-stream-reading)。

| 錯誤 | 含義 |
|---|---|
| `CorruptInput(Text)` | 無效的訊框格式、截斷、總和檢查碼錯誤或壓縮資料損毀。 |
| `OutputTooLarge { limit }` | 非正數的輸出上限，或展開後超過預算。 |
| `UnsupportedAlgorithm(Algorithm)` | 為不可用演算法宣告的錯誤。 |
| `BufferTooSmall { need, have }` | 為固定輸出儲存空間不足宣告的錯誤。 |
| `InvalidLevel { algo, level }` | 為無效編碼器層級宣告的錯誤。 |
| `DictionaryMismatch` | 不相容或不可用的字典。 |
| `IoFailure(Text)` | I/O 錯誤或大小溢位承載（例如 `Zstd.encode` 的大小檢查）。 |

zlib 與 LZ4 介面不接受預設字典；宣告使用字典的串流會以 `DictionaryMismatch` 失敗。

## 選擇壓縮層級 {#choose-a-compression-level}

對 `Gzip.encode`、`Deflate.encode` 與 `Zlib.encode` 而言，層級 0 會不經壓縮直接儲存區塊。層級 1 至 9 設定重複序列的搜尋深度。編碼器會寫出未壓縮或固定霍夫曼區塊。超出範圍的層級將選用層級 6。

`Lz4.encode` 會寫出上限為 64 KiB 的獨立區塊，並附帶區塊與內容總和檢查碼。層級 1 至 12 控制搜尋投入程度；其他值則選用層級 1。當外圍格式已提供訊框封裝且讀取器預期單一區塊時，請使用 `Lz4.encode_raw`。

`Brotli.encode` 接受層級 0 至 11，並使用 22 位元視窗。較高的層級允許使用更大的搜尋表與更短的比對。超出範圍的層級將選用層級 4。請使用 `Brotli.encode_with(input, level, window_bits, out)` 將視窗設為 10 至 24 位元；其他視窗設定將選用 22。

`Zstd.encode` 使用原始區塊、重複位元組區段，以及針對較早位元組的比對。每個壓縮區塊至多寫入一次比對。層級 1–5 與 6–22 分別選用兩種搜尋表大小。低至 −131072 的負數層級會選用較小的表，且搜尋步幅上限為 64 位元組。層級 0 與超出此範圍的值會選用層級 3。該編碼器會省略選用的內容總和檢查碼。層級數字並不代表與其他編碼器相同的壓縮率。

## 模組配置 {#module-layout}

| 模組 | 型別與操作 |
|---|---|
| `core.compress` | `Algorithm`、`CompressError`、`Codec`、`encode`、`decode`。 |
| `core.compress.mod_gzip` | `Gzip`、`Deflate`、`Zlib`。具 gzip 與 zlib 訊框封裝的共用 DEFLATE 編碼器與解碼器。 |
| `core.compress.mod_brotli` | `Brotli.encode`、`Brotli.encode_with` 與 `Brotli.decode`。 |
| `core.compress.mod_zstd` | Zstandard 訊框、原始歷史記錄與已訓練字典。 |
| `core.compress.mod_lz4` | LZ4 訊框與原始區塊。 |

Verum 實作在 gzip 使用 CRC32、在 zlib 使用 Adler-32、在 LZ4 使用 XXH32，並在 Zstandard 訊框使用 XXH64。請分別檢查每個原生可執行檔的相依性。

## 演算法選擇 {#algorithm-selection}

`Algorithm` 包含 `Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4` 與 `Identity`。`content_encoding()` 會回傳 HTTP 權杖；`Algorithm.from_content_encoding(&Text)` 會不區分大小寫地解析權杖，對未知權杖則回傳 `Maybe.None`。

| 演算法 | 權杖 |
|---|---|
| `Gzip` | `gzip` |
| `Deflate`, `Zlib` | `deflate` |
| `Brotli` | `br` |
| `Zstd` | `zstd` |
| `Lz4` | `lz4` |
| `Identity` | `identity` |

此輔助函式會將模稜兩可的 `deflate` 權杖對應至原始 `Deflate`。當協定需要 zlib 訊框封裝時，請明確選擇 `Algorithm.Zlib`。

## 協定與分派 {#protocol-and-dispatch}

`Codec` 宣告了一個 `ALGORITHM` 關聯常數以及 `encode` 與 `decode` 方法。編碼接受一個層級；解碼接受一個輸出上限。兩者皆接受一個位元組切片與可變輸出列表，並透過 `Result<Int, CompressError>` 回傳附加的位元組數量。內建編解碼器單元型別（`Gzip`、`Deflate`、`Zlib`、`Brotli`、`Zstd`、`Lz4`）將 `ALGORITHM`、`encode` 與 `decode` 公開為固有項目（inherent items），而非 `implement Codec for ...` 區塊。

將 `Algorithm` 傳入自由函式 `encode` 與 `decode` 可於執行時期選擇編解碼器。使用 `Algorithm.Identity` 時，兩個函式都會將輸入位元組附加至既有的目的端。解碼需要正數上限；若輸入超過該上限，可比對 `CompressError.OutputTooLarge { limit }` 以讀取所提供的上限值，目的端仍會完整保留其先前的位元組。

## 延伸閱讀 {#see-also}

- [封存打包](/zh-tw/docs/stdlib/archive) — 已解碼位元組內的具名項目。
- [編碼格式](/zh-tw/docs/stdlib/encoding) — 資料表示法，包含 JSON 與 Base64。
- [網路通訊](/zh-tw/docs/stdlib/net) — HTTP 整合與傳輸。
- [解碼器實作](https://github.com/verum-lang/verum/blob/main/core/compress/mod_gzip.vr)
