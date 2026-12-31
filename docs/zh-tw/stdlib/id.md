---
sidebar_position: 10
title: "id — 唯一識別碼"
description: "UUID（v4 與 v7）、ULID、NanoID 與 64 位元 Snowflake 識別碼產生器、剖析器與選用指南。"
status: partial
status_detail: "UUID、ULID、NanoID 與 Snowflake 剖析、配置、協定實作（Eq/Ord/Clone/Display/Debug）與產生器測試套件在 core-tests/base/{uuid,ulid,nanoid,snowflake} 與所有 core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} 套件上具備部分直譯器涵蓋率；原生 AOT 對等性仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/zh-tw/docs/stdlib/id"
---

# `core.id` — 唯一識別碼 {#core-id-unique-identifiers}

`core.id` 在 **Ring 2（data）** 層提供四種識別碼產生器：RFC 9562 UUID（`uuid`）、Crockford Base32 ULID（`ulid`）、URL 安全 NanoID（`nanoid`）以及 64 位元 Snowflake ID（`snowflake`）。

`core.id` **不提供根目錄重新匯出**——請務必從具體子模組掛載（`core.id.uuid`、`core.id.ulid`、`core.id.nanoid` 或 `core.id.snowflake`）。

## 選擇識別碼格式 {#choosing-an-identifier-format}

| 模組 | 大小 | 標準文字格式 | 時間排序 | 熵來源 | 協調需求 | 最適合場景 |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 位元 | 36 字元（`8-4-4-4-12` 十六進位） | 否 | 作業系統 CSPRNG（122 位元） | 無 | 需要隱藏建立時間的跨系統互通。 |
| `core.id.uuid` (v7) | 128 位元 | 36 字元（`8-4-4-4-12` 十六進位） | 是（毫秒 + 12 位元不可分割計數器） | 作業系統 CSPRNG（62 位元） | 無 | 關聯式資料庫主鍵（B-tree 區域性）與 RFC 9562 互通。 |
| `core.id.ulid` | 128 位元 | 26 字元（Crockford Base32） | 是（48 位元毫秒） | 作業系統 CSPRNG（80 位元） | 無 | 緊湊、URL 安全且便於複製貼上的時間排序鍵。 |
| `core.id.nanoid` | 可組態（預設約 126 位元） | 21 字元（預設 `A-Za-z0-9_-`） | 否 | 作業系統 CSPRNG（拒絕採樣） | 無 | 短網址 slug、公開資源權杖、自訂字母表。 |
| `core.id.snowflake` | 64 位元 | 無號 64 位元整數 | 是（41 位元毫秒 + 12 位元序號） | **無**（時鐘 + 工作節點 + 序號） | 每個節點需具唯一 `worker_id`（`0..=1023`） | 分片機群中緊湊的 8 位元組整數主鍵與分割區鍵。 |

## 快速入門 {#quick-start}

產生單調遞增的 RFC 9562 UUIDv7 識別碼並往返轉換標準文字表示法，同時搭配決定性 Crockford Base32 ULID：

```verum
mount core.id.uuid.{v7, parse};
mount core.id.ulid.{Ulid, from_parts};

fn main() {
    // Time-ordered, intra-millisecond monotonic RFC 9562 UUIDv7
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let wire = a.to_text();
    assert_eq(parse(&wire).unwrap(), a);

    // Deterministic 26-char Crockford Base32 ULID fixture & parse round-trip
    let u = from_parts(1_700_000_000_000, 42);
    let decoded = Ulid.parse(&u.to_text()).unwrap();
    assert_eq(decoded.timestamp_ms(), 1_700_000_000_000_u64);
    assert_eq(decoded, u);
}
```

## `core.id.uuid` — RFC 9562 UUID {#core-id-uuid-rfc-9562-uuids}

`core.id.uuid` 用於產生、格式化、剖析與排序 128 位元 UUID。`Uuid` 私有儲存兩個 64 位元半部並實作 `Clone`、`PartialEq`、`Eq`、`Ord`（依 16 個大端序網路位元組進行字典序排序）、`Display`（標準小寫 `8-4-4-4-12` 十六進位格式）與 `Debug`。

- **版本 4（`Uuid.new_v4` / `v4`）：** 122 位元的作業系統 CSPRNG 熵值，加上 RFC 9562 版本位元（`0b0100`）與變體位元（`0b10`）。
- **版本 7（`Uuid.new_v7` / `v7`）：** 48 位元 Unix 毫秒時間戳記（取自 `SystemTime.now()`）、4 位元版本（`0b0111`）、**12 位元全行程不可分割單調計數器**（`rand_a`，依 RFC 9562 §6.2 Method 1）、2 位元變體（`0b10`），以及 62 位元 CSPRNG 隨機位元（`rand_b`）。在同一毫秒內鑄造的 ID 會保留鑄造順序；若掛鐘時間往回跳動，儲存的毫秒數會保持不變並推進計數器直到時鐘追上為止。若單一毫秒內超過 4,096 個 v7 ID，產生器會重新讀取時鐘並等待下一毫秒，而不會消耗 `rand_b` 位元。

### UUID API 參考 {#uuid-api-reference}

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | 使用 `core.sys.common.random_bytes` 產生隨機 v4 UUID。 |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | 產生依時間排序、毫秒內單調遞增的 v7 UUID。 |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | 回傳全零的 nil UUID（`00000000-0000-0000-0000-000000000000`，RFC 9562 §5.9）。 |
| `Uuid.max` / `max` | `fn max() -> Uuid` | 回傳全一的 max UUID（`ffffffff-ffff-ffff-ffff-ffffffffffff`，RFC 9562 §5.10）。 |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | 檢查所有 128 位元是否全為零（`nil`）或全為一（`max`）。 |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | 從 16 個大端序位元組建構。 |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | 剖析標準 36 字元含連字號十六進位字串（大小寫皆可）。要求在位元組偏移量 8、13、18 與 23 處為 `-`。 |
| `Uuid.version` | `fn version(&self) -> Int` | 擷取 4 位元版本半位元組（`0..=15`；v4 為 `4`，v7 為 `7`）。 |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 序列化為 16 個大端序位元組。 |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | 格式化為標準小寫帶連字號的 `8-4-4-4-12` 十六進位格式。 |
| `UuidError` | `{ position: Int, message: Text }`（私有欄位） | 實作 `Display`、`Debug`、`PartialEq` 與 `Eq` 的剖析錯誤。 |

### UUID 範例 {#uuid-example}

```verum
mount core.id.uuid.{Uuid, v4, v7, parse};

fn main() {
    let a = v7();
    let b = v7();
    assert_eq(a.version(), 7);
    assert(a < b);

    let token = v4();
    let wire = token.to_text();
    let decoded = parse(&wire).unwrap();
    assert_eq(token, decoded);

    // 字典序位元組排序：0x7f... 排在 0x80... 之前
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULID {#core-id-ulid-crockford-base32-ulids}

ULID 將 48 位元 Unix 毫秒時間戳記與 80 位元作業系統 CSPRNG 隨機數打包為 128 位元，並呈現為 26 個大寫 Crockford Base32 字元（`0-9`、`A-Z`，排除 `I`、`L`、`O`、`U`）。

`Ulid.parse` 與 `parse` 接受不區分大小寫的 Crockford Base32 輸入，並將別名 `I`/`L` 對應至 `1`、將 `O` 對應至 `0`。首字元必須解碼為 `0..=7`；依 [ULID 規格](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)，數值 `8..=31` 會超過 128 位元並回傳 `UlidError.Overflow`。

### ULID API 參考 {#ulid-api-reference}

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | 標準 32 位元組 Crockford Base32 字母表。 |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | 從 `SystemTime.now()` 與 10 個作業系統 CSPRNG 位元組產生新的 ULID。 |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | 解碼 26 字元的 Crockford Base32 字串。 |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | 從明確的 48 位元時間戳記與 10 位元組隨機載荷建構。若 `timestamp_ms > 0xFFFFFFFFFFFF_u64` 則觸發 panic。 |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | 決定性測試建構子，將 `rand_seed` 的 8 個小端序位元組放入前 8 個隨機位元組（最後 2 位元組為零）。 |
| `from_parts` *（獨立函式）* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | `Ulid.from_parts_seeded` 的獨立函式別名（將負輸入夾限至 `0_u64`）。 |
| `Ulid.nil` | `fn nil() -> Ulid` | 回傳全零的 nil ULID（`00000000000000000000000000`）。 |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | 若且唯若所有 128 位元皆為零時回傳 `true`。 |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | 從 16 個大端序位元組（6 位元組時間戳記 + 10 位元組隨機數）建構。 |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 序列化為 16 個大端序位元組。 |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | 擷取 48 位元 Unix 毫秒時間戳記。 |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | 格式化為 26 個大寫 Crockford Base32 字元（亦供 `Display` 使用）。 |
| `UlidError` | `InvalidLength(Int)`、`InvalidCharacter(Byte)` 或 `Overflow` | 實作 `Display`、`Debug`、`PartialEq` 與 `Eq` 的剖析錯誤。 |

`Ulid` 實作 `Clone`、`PartialEq`、`Eq`、`Ord`（與 Crockford Base32 一致的 128 位元大端序字典序）、`Display` 與 `Debug`。

:::caution{title="Ulid.from_parts 與獨立函式 from_parts 的區別"}
靜態方法 `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` 接收明確的 10 位元組隨機陣列，而獨立函式 `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` 則轉發至 `Ulid.from_parts_seeded`。
:::

### ULID 範例 {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // 透過具種子獨立函式建立決定性測試夾具：
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — 緊湊型 URL 安全識別碼 {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` 使用無偏差的 2 的冪次位元遮罩拒絕採樣，對作業系統 CSPRNG 位元組（`core.sys.common.random_bytes`）產生短隨機字串。預設的 21 字元 URL 安全字母表（`A-Z`、`a-z`、`0-9`、`_`、`-`）提供 126 位元熵值。

### NanoID API 參考 {#nanoid-api-reference}

| 項目 | 簽章 | 說明 |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | 預設長度（在 64 個符號上取 21 字元 = 126 位元）。 |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | 預設 URL 安全字母表（`A-Za-z0-9_-`）。 |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | 指向 `NANOID_ALPHABET` 的參考別名。 |
| `generate` | `fn generate() -> Text` | 產生 21 字元的 URL 安全識別碼。 |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | 產生 `n` 字元的 URL 安全識別碼。 |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | 從最多 256 個 Unicode 純量值（原始位元組上限 1024）的 UTF-8 `alphabet` 中均勻抽樣 `n` 個純量值。 |

**字母表驗證規則：**

- 空的 `alphabet` 或 `n <= 0` 會直接回傳空 `Text`，不會請求熵值。
- 無效的 UTF-8、原始位元組長度超過 `1024` 或超過 `256` 個 Unicode 純量值，會在請求熵值前觸發 panic。
- 每次採樣位置會輸出一個完整的 Unicode 純量值；例如 `generate_with_alphabet("é".as_bytes(), 4)` 會回傳 `"éééé"`。

### NanoID 範例 {#nanoid-example}

```verum
mount core.id.nanoid.{generate, generate_len, generate_with_alphabet};

fn main() {
    let slug = generate();
    assert_eq(slug.len(), 21);

    let short = generate_len(10);
    assert_eq(short.len(), 10);

    let hex_id = generate_with_alphabet(b"0123456789abcdef", 16);
    assert_eq(hex_id.len(), 16);
}
```

## `core.id.snowflake` — 64 位元時間排序識別碼 {#core-id-snowflake-64-bit-time-ordered-ids}

Snowflake ID 將三個無號欄位打包進一個正 64 位元整數中，**不使用任何隨機熵值**：

```text
bit 63      : 0（以有號 Int64 讀取時恆為非負值）
bits 62..22 : 自設定的 epoch_ms 起算之 41 位元毫秒偏移量（約 69.7 年）
bits 21..12 : 10 位元 worker_id (0..=1023)
bits 11..0  : 12 位元每毫秒序號 (0..=4095)
```

若系統時鐘倒退（`now_ms < last_ts_ms`），`next_id` 會回傳 `SnowflakeError.ClockRegressed(delta_ms)`，而不會發出非單調 ID。若系統時鐘早於設定的紀元時間（`now_ms < epoch_ms`），`next_id` 會回傳 `SnowflakeError.ClockBeforeEpoch(delta_ms)`。當同一毫秒內的所有 4,096 個序號槽位皆耗盡時，`next_id` 會忙碌自旋（busy-spin）直到下一個毫秒刻度。

### Snowflake API 參考 {#snowflake-api-reference}

| 項目 | 簽章／值 | 說明 |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | 工作節點 ID 與序號欄位的位元寬度。 |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | 工作節點 ID 與每毫秒序號的含端點上限。 |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | 64 位元 ID 中的位元位移量。 |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | 預設 Twitter 紀元時間（`2010-11-04T01:42:54.657Z`）。 |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | 以自訂紀元建構產生器；拒絕 `worker_id > 1023`。 |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | 使用 `DEFAULT_EPOCH_MS` 建構。 |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | 發出下一個嚴格遞增的 64 位元 ID。 |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | 讀取產生器繫結的工作節點 ID 或紀元時間。 |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | 將 64 位元 ID 拆解為時間戳記、工作節點 ID 與序號。 |
| `SnowflakeParts` | `timestamp_ms()`、`worker_id()`、`sequence()` (`-> UInt64`) | 唯讀解碼檢視（私有欄位；實作 `PartialEq`、`Eq`、`Debug`）。 |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)`、`ClockRegressed(UInt64)` 或 `ClockBeforeEpoch(UInt64)` | 實作 `Display`、`Debug`、`PartialEq` 與 `Eq` 的錯誤型別。 |

### Snowflake 範例 {#snowflake-example}

```verum
mount core.id.snowflake.{Snowflake, parse, DEFAULT_EPOCH_MS};

fn main() {
    let mut gen = Snowflake.using_default_epoch(7_u64).unwrap();
    let id = gen.next_id().unwrap();
    let parts = parse(id, DEFAULT_EPOCH_MS);

    assert(parts.timestamp_ms() >= DEFAULT_EPOCH_MS);
    assert_eq(parts.worker_id(), 7_u64);
    assert_eq(parts.sequence(), 0_u64);
}
```

## 安全性邊界：識別碼並非秘密 {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="熵來源與資訊洩漏"}
- `uuid`、`ulid` 與 `nanoid` 直接透過 `core.sys.common.random_bytes` 從作業系統 CSPRNG 抽取隨機位元組，若核心熵不可用則會觸發 **panic**，絕不發出零熵識別碼。
- `snowflake` 抽取**零隨機熵值**——其輸出完全由掛鐘時間、工作節點 ID 與序號決定。
- `uuid` v7、`ulid` 與 `snowflake` 在設計上即內嵌建立時間戳記；任何持有者都能讀出其簽發時間（對於 `snowflake` 還能推斷工作節點拓撲與簽發速率）。
- 請勿將任何 `core.id` 格式作為密碼學金鑰、MAC 或重設密碼秘密使用。秘密素材請使用 [`core.random.secure`](/zh-tw/docs/stdlib/random)，內容定址請使用 [`core.hash`](/zh-tw/docs/stdlib/hash)，驗證標籤請使用 [`core.mac`](/zh-tw/docs/stdlib/mac)。
:::

## 各模組狀態 {#per-module-status}

| 檔案 | 狀態 | 備註 |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) 與 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — 直譯器涵蓋 `Uuid.parse`、`from_bytes`/`to_bytes`、`nil`/`max`、`Display`/`Debug`、排序與 v4/v7 產生。 |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) 與 [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — 直譯器涵蓋產生、格式化、剖析、`nil`/`from_bytes`/`to_bytes` 以及 `Clone`/`Eq`/`Ord`/`Display`/`Debug`；固定陣列引數的原生 AOT 對等性仍在追蹤中。 |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — 涵蓋預設 URL 安全字母表、自訂長度與 UTF-8 字母表驗證。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — 單元、性質、整合與迴歸測試套件涵蓋 `Snowflake.new` 驗證、佈局常數、`SnowflakeError`、剖析／建構恆等性與 `SnowflakeParts` 存取子。 |

## 延伸閱讀 {#see-also}

- [`core.random`](/zh-tw/docs/stdlib/random) — 作業系統 CSPRNG 位元組（`secure`）與可重現 PRNG（`deterministic`）。
- [`core.hash`](/zh-tw/docs/stdlib/hash) — 用於內容定址的密碼學與快速雜湊。
- [`core.mac`](/zh-tw/docs/stdlib/mac) — 具金鑰的訊息驗證碼。
- [`core.time`](/zh-tw/docs/stdlib/time) — 掛鐘 `SystemTime` 與單調 `Instant`。
