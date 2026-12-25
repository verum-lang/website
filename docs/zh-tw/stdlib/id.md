---
sidebar_position: 10
title: "id — 唯一識別碼"
description: "UUID、ULID、NanoID 與 Snowflake。非語言內建原語 — 它們會讀取時鐘並擷取熵值。"
status: partial
locale: "zh-tw"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/zh-tw/docs/stdlib/id"
---

# `core.id` — 唯一識別碼 {#core-id-unique-identifiers}

用於產生不可碰撞之識別碼的產生器。

這些模組原本位於 `core/base/`，直到標準程式庫的環層級法則（ring law）檢視其影響：`base` 屬於環層級 0（ring 0），即語言自身的詞彙層，而這些模組掛載了 `core.time.system_time`（環層級 2）。將其置於 `core.base.snowflake` 等同於主張 Snowflake ID 是與 `Maybe`、`Result` 並列的**語言**原語。事實並非如此 — 它是由時間戳記、機器 ID 與序號組成的結構。

| 模組 | 形態 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 可依字典序排序、帶時間戳記前綴（Crockford Base32） |
| `core.id.nanoid` | 簡短、URL 安全、僅含熵值 — 21 個字元，126 位元 |
| `core.id.snowflake` | 64 位元：時間戳記 + 機器 + 序號 |

## NanoID 字元集 {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` 接受最多 256 個符號的 UTF-8 位元組切片。每次取樣的符號皆為一個完整的 Unicode 純量值。若字元集為 `é` 且要求長度為 4，結果即為 `éééé`。格式錯誤或超過上限的字元集會在產生器請求熵值之前觸發 panic；空字元集或非正數的請求長度則回傳空文字。

## ULID 文字格式 {#ulid-text-format}

`Ulid.parse` 與 `parse` 讀取相同的 26 個 Crockford Base32 數字。兩者皆接受小寫輸入，以及將 `I` 與 `L` 視為 `1`、將 `O` 視為 `0` 的別名規則。第一個數字的解碼值必須為 0 到 7；更大的數值會回傳 `UlidError.Overflow`。格式化器會輸出大寫數字，並依網路位元組序將時間戳記接續全部 10 個熵值位元組輸出。參閱 [ULID 規格書](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)。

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

`Uuid` 實作了 `Clone`、`Eq` 與 `Ord`。比較時會依網路位元組序對 16 個位元組進行字典序比較。例如，`7fffffff-ffff-ffff-ffff-ffffffffffff` 會排在 `80000000-0000-0000-0000-000000000000` 之前。當 UUID 在 MySQL GTID 集合中用於識別來源時，亦採用相同的排序方式。

## Snowflake 解碼 {#snowflake-decoding}

`parse(id, epoch_ms)` 會將 64 位元 Snowflake 識別碼解碼為欄位皆為私有的 `SnowflakeParts` 值。呼叫者透過公開的唯讀存取子 `parts.timestamp_ms()`、`parts.worker_id()` 與 `parts.sequence()` 檢視解碼後的元件；直接讀取或修改欄位會在可見性檢查時失敗（`E202`）。`SnowflakeParts` 實作了 `PartialEq`、`Eq` 與 `Debug`。

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut generator = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = generator.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);
    let again = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert(parts.worker_id() == 7_u64);
    assert(parts.sequence() == 0_u64);
    assert(parts == again);
}
```

## 識別碼並非機密 {#an-identifier-is-not-a-secret}

這四種產生器皆從 [`core.random.secure`](/zh-tw/docs/stdlib/random) 取材，因此其熵值來源是可靠的。但這是**產生器**的性質，而非格式的性質：`ulid` 與 `snowflake` 刻意嵌入了時間戳記，會向任何持有該識別碼的人揭露其建立時間。若您需要讓觀察者無法關聯的數值，`nanoid` 不帶有任何結構 — 或者您也可以自行抽取隨機位元組。

這些識別碼都不是雜湊值。若需內容定址，請參閱 [`core.hash.crypto`](/zh-tw/docs/stdlib/hash)；若需帶金鑰的驗證標籤，請參閱 [`core.mac`](/zh-tw/docs/stdlib/mac)。

## 各模組狀態 {#per-module-status}

| 檔案 | 狀態 | 詳細說明 |
|---|---|---|
| `uuid.vr`            | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` 與 `Uuid.from_bytes` 表現穩定。 |
| `ulid.vr` | **partial** | `Ulid.new()`、`Ulid.now()` 與 `generate()` 會讀取系統時鐘與 10 位元組的作業系統熵值。熵值失敗會中止產生。直譯器支援產生、格式化、剖析及從各部分顯式建構。`Ulid.from_parts` 中固定陣列參數的原生編譯，仍需對其參數儲存配置提供支援。[ULID 一致性測試](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID 測試](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid)涵蓋預設的 URL 安全字元集與長度。自訂產生器會檢查其 UTF-8 字元集，並為每個輸出位置取樣一個字元。 |
| `snowflake.vr`       | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — 單元、性質、整合與迴歸測試套件皆在直譯器與原生 AOT 下通過。涵蓋的行為包含 `Snowflake.new` 驗證、版面配置常數、`SnowflakeError` 變體及其相等性、剖析後重建恆等性，以及 `SnowflakeParts` 唯讀存取子與相等性。 |
