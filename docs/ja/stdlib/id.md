---
sidebar_position: 10
title: "id — 一意識別子"
description: "UUID（v4 および v7）、ULID、NanoID、および 64 ビット Snowflake 識別子のジェネレータ、パーサ、および選択指針。"
status: partial
status_detail: "UUID、ULID、NanoID、および Snowflake のパース、レイアウト、プロトコル実装（Eq/Ord/Clone/Display/Debug）、およびジェネレータスイートは core-tests/base/{uuid,ulid,nanoid,snowflake} とすべての core-tests/id/{protocols,nanoid,snowflake,ulid,uuid} スイートにわたって部分的なインタプリタカバレッジを持ちます。ネイティブ AOT パリティは引き続き追跡対象です。"
locale: "ja"
canonicalId: "stdlib/id"
canonicalSha256: "318608bda4b7e641"
slug: "/ja/docs/stdlib/id"
---

# `core.id` — 一意識別子 {#core-id-unique-identifiers}

`core.id` は **Ring 2（data）** において 4 種類の識別子ジェネレータを提供します。具体的には RFC 9562 UUID（`uuid`）、Crockford Base32 ULID（`ulid`）、URL セーフ NanoID（`nanoid`）、および 64 ビット Snowflake ID（`snowflake`）です。

`core.id` には**ルートでの再エクスポートはありません** — 常に特定のサブモジュール（`core.id.uuid`、`core.id.ulid`、`core.id.nanoid`、または `core.id.snowflake`）からマウントしてください。

## 識別子形式の選択 {#choosing-an-identifier-format}

| モジュール | サイズ | 正規テキスト形式 | 時間順 | エントロピー源 | 調整（Coordination） | 最適な用途 |
| --- | --- | --- | --- | --- | --- | --- |
| `core.id.uuid` (v4) | 128 ビット | 36 文字（`8-4-4-4-12` 16 進数） | いいえ | OS CSPRNG（122 ビット） | 不要 | 生成時刻を秘匿する必要があるシステム間相互運用。 |
| `core.id.uuid` (v7) | 128 ビット | 36 文字（`8-4-4-4-12` 16 進数） | はい（ms + 12 ビットアトミックカウンタ） | OS CSPRNG（62 ビット） | 不要 | リレーショナルデータベースの主キー（B-tree 局所性）および RFC 9562 相互運用。 |
| `core.id.ulid` | 128 ビット | 26 文字（Crockford Base32） | はい（48 ビット ms） | OS CSPRNG（80 ビット） | 不要 | コンパクトで URL セーフ、コピー＆ペーストしやすい時間順ソート可能キー。 |
| `core.id.nanoid` | 設定可能（既定 ~126 ビット） | 21 文字（既定 `A-Za-z0-9_-`） | いいえ | OS CSPRNG（棄却サンプリング） | 不要 | 短縮 URL スラッグ、公開リソースのトークン、カスタムアルファベット。 |
| `core.id.snowflake` | 64 ビット | 符号なし 64 ビット整数 | はい（41 ビット ms + 12 ビットシーケンス） | **なし**（クロック + ワーカー + シーケンス） | ノードごとに一意な `worker_id`（`0..=1023`） | シャーディングされたフリートにおけるコンパクトな 8 バイト整数主キーおよびパーティションキー。 |

## クイックスタート {#quick-start}

単調増加する RFC 9562 UUIDv7 識別子を生成して正規テキスト表現との往復変換を行い、決定論的な Crockford Base32 ULID と併せて利用します。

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

`core.id.uuid` は 128 ビット UUID の生成、フォーマット、パース、および順序付けを行います。`Uuid` は 2 つの 64 ビット半分値を非公開に保持し、`Clone`、`PartialEq`、`Eq`、`Ord`（16 個のビッグエンディアンネットワークバイト順バイト列全体での辞書順）、`Display`（正規の小文字 `8-4-4-4-12` 16 進数）、および `Debug` を実装しています。

- **バージョン 4（`Uuid.new_v4` / `v4`）:** 122 ビットの OS CSPRNG エントロピーに加え、RFC 9562 バージョンビット（`0b0100`）とバリアントビット（`0b10`）。
- **バージョン 7（`Uuid.new_v7` / `v7`）:** 48 ビットの Unix ミリ秒タイムスタンプ（`SystemTime.now()` 由来）、4 ビットバージョン（`0b0111`）、**12 ビットのプロセス全体アトミック単調カウンタ**（`rand_a`、RFC 9562 §6.2 Method 1 準拠）、2 ビットバリアント（`0b10`）、および 62 個の CSPRNG ランダムビット（`rand_b`）。同じミリ秒内に発行された ID は発行順を保持します。ウォールクロックが逆行した場合、格納されているミリ秒は固定されたままクロックが追いつくまでカウンタが進みます。1 ミリ秒あたり 4,096 個を超える v7 ID が要求された場合、ジェネレータは `rand_b` ビットを消費するのではなくクロックを再読み取りして次のミリ秒を待機します。

### UUID API リファレンス {#uuid-api-reference}

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `Uuid.new_v4` / `v4` | `fn new_v4() -> Uuid` | `core.sys.common.random_bytes` を使用してランダムな v4 UUID を生成します。 |
| `Uuid.new_v7` / `v7` | `fn new_v7() -> Uuid` | 時間順でミリ秒内単調増加する v7 UUID を生成します。 |
| `Uuid.nil` / `nil` | `fn nil() -> Uuid` | オールゼロの nil UUID（`00000000-0000-0000-0000-000000000000`、RFC 9562 §5.9）を返します。 |
| `Uuid.max` / `max` | `fn max() -> Uuid` | オールワンの max UUID（`ffffffff-ffff-ffff-ffff-ffffffffffff`、RFC 9562 §5.10）を返します。 |
| `Uuid.is_nil` / `Uuid.is_max` | `fn ...(&self) -> Bool` | 128 ビットすべてがゼロ（`nil`）または 1（`max`）であるかを判定します。 |
| `Uuid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Uuid` | 16 個のビッグエンディアンバイト列から構築します。 |
| `Uuid.parse` / `parse` | `fn parse(s: &Text) -> Result<Uuid, UuidError>` | 正規の 36 文字ハイフン区切り 16 進数（大文字・小文字両対応）をパースします。バイトオフセット 8、13、18、23 に `-` が必要です。 |
| `Uuid.version` | `fn version(&self) -> Int` | 4 ビットのバージョンニブル（`0..=15`；v4 は `4`、v7 は `7`）を抽出します。 |
| `Uuid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16 個のビッグエンディアンバイト列にシリアライズします。 |
| `Uuid.to_text` | `fn to_text(&self) -> Text` | 正規の小文字ハイフン区切り `8-4-4-4-12` 16 進数としてフォーマットします。 |
| `UuidError` | `{ position: Int, message: Text }`（非公開フィールド） | `Display`、`Debug`、`PartialEq`、および `Eq` を実装するパースエラー。 |

### UUID の例 {#uuid-example}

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

    // 辞書順バイト順序: 0x7f... は 0x80... より前に並びます
    let lo = Uuid.parse(&"7fffffff-ffff-ffff-ffff-ffffffffffff").unwrap();
    let hi = Uuid.parse(&"80000000-0000-0000-0000-000000000000").unwrap();
    assert(lo < hi);
}
```

## `core.id.ulid` — Crockford Base32 ULID {#core-id-ulid-crockford-base32-ulids}

ULID は 48 ビットの Unix ミリ秒タイムスタンプに続いて 80 ビットの OS CSPRNG 乱数を 128 ビットにパックし、26 文字の大文字 Crockford Base32（`I`、`L`、`O`、`U` を除く `0-9`、`A-Z`）として描画します。

`Ulid.parse` と `parse` は大文字・小文字を区別しない Crockford Base32 入力を受け付け、エイリアス `I`/`L` を `1` に、`O` を `0` にマッピングします。先頭桁は `0..=7` にデコードされなければなりません。`8..=31` の値は 128 ビットを超過するため、[ULID 仕様](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)に従い `UlidError.Overflow` を返します。

### ULID API リファレンス {#ulid-api-reference}

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `ULID_ALPHABET` | `const ULID_ALPHABET: [Byte; 32]` | 正規の 32 バイト Crockford Base32 アルファベット。 |
| `Ulid.new` / `Ulid.now` / `generate` | `fn new() -> Ulid` | `SystemTime.now()` と 10 バイトの OS CSPRNG 乱数から新しい ULID を生成します。 |
| `Ulid.parse` / `parse` | `fn parse(s: &Text) -> Result<Ulid, UlidError>` | 26 文字の Crockford Base32 文字列をデコードします。 |
| `Ulid.from_parts` | `fn from_parts(timestamp_ms: UInt64, rand: &[Byte; 10]) -> Ulid` | 明示的な 48 ビットタイムスタンプと 10 バイトのランダムペイロードから構築します。`timestamp_ms > 0xFFFFFFFFFFFF_u64` の場合はパニックします。 |
| `Ulid.from_parts_seeded` | `fn from_parts_seeded(timestamp_ms: UInt64, rand_seed: UInt64) -> Ulid` | `rand_seed` の下位 8 リトルエンディアンバイトを最初の 8 ランダムバイトに配置する決定論的テストコンストラクタ（末尾 2 バイトはゼロ）。 |
| `from_parts` *(自由関数)* | `fn from_parts(timestamp_ms: Int, rand_seed: Int) -> Ulid` | `Ulid.from_parts_seeded` への自由関数エイリアス（負の入力は `0_u64` にクランプ）。 |
| `Ulid.nil` | `fn nil() -> Ulid` | オールゼロの nil ULID（`00000000000000000000000000`）を返します。 |
| `Ulid.is_nil` | `fn is_nil(&self) -> Bool` | 128 ビットすべてがゼロである場合に限り `true` を返します。 |
| `Ulid.from_bytes` | `fn from_bytes(buf: &[Byte; 16]) -> Ulid` | 16 個のビッグエンディアンバイト列（6 バイトのタイムスタンプ＋10 バイトの乱数）から構築します。 |
| `Ulid.to_bytes` | `fn to_bytes(&self) -> [Byte; 16]` | 16 個のビッグエンディアンバイト列にシリアライズします。 |
| `Ulid.timestamp_ms` | `fn timestamp_ms(&self) -> UInt64` | 48 ビットの Unix ミリ秒タイムスタンプを抽出します。 |
| `Ulid.to_text` | `fn to_text(&self) -> Text` | 26 文字の大文字 Crockford Base32 文字列としてフォーマットします（`Display` でも使用されます）。 |
| `UlidError` | `InvalidLength(Int)` or `InvalidCharacter(Byte)` or `Overflow` | `Display`、`Debug`、`PartialEq`、および `Eq` を実装するパースエラー。 |

`Ulid` は `Clone`、`PartialEq`、`Eq`、`Ord`（Crockford Base32 に一致する 128 ビットビッグエンディアン辞書順）、`Display`、および `Debug` を実装しています。

:::caution{title="Ulid.from_parts と自由関数 from_parts の違い"}
静的メソッド `Ulid.from_parts(timestamp_ms: UInt64, rand: &[Byte; 10])` が明示的な 10 バイトのランダム配列を受け取るのに対し、自由関数 `core.id.ulid.from_parts(timestamp_ms: Int, rand_seed: Int)` は `Ulid.from_parts_seeded` に転送します。
:::

### ULID の例 {#ulid-example}

```verum
mount core.id.ulid.{Ulid, UlidError, from_parts};

fn main() {
    let parsed = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert_eq(parsed.timestamp_ms(), 0x0123456789ab_u64);
    assert_eq(parsed.to_text(), "014D2PF2DB20S58XMRQBEFW492");
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));

    // シード付き自由関数を用いた決定論的テストフィクスチャ:
    let zero = from_parts(0, 0);
    assert_eq(zero.to_text(), "00000000000000000000000000");
}
```

## `core.id.nanoid` — コンパクトな URL セーフ ID {#core-id-nanoid-compact-url-safe-ids}

`core.id.nanoid` は、OS CSPRNG バイト列（`core.sys.common.random_bytes`）に対するバイアスのない 2 のべき乗ビットマスク棄却サンプリングを用いて短いランダム文字列を生成します。既定の 21 文字 URL セーフアルファベット（`A-Z`、`a-z`、`0-9`、`_`、`-`）は 126 ビットのエントロピーを提供します。

### NanoID API リファレンス {#nanoid-api-reference}

| 項目 | シグネチャ | 説明 |
| --- | --- | --- |
| `NANOID_DEFAULT_LENGTH` / `DEFAULT_LEN` | `const ...: Int = 21` | 既定長（64 シンボルで 21 文字 = 126 ビット）。 |
| `NANOID_ALPHABET` | `const NANOID_ALPHABET: [Byte; 64]` | 既定の URL セーフアルファベット（`A-Za-z0-9_-`）。 |
| `NANOID_DEFAULT_ALPHABET` | `const NANOID_DEFAULT_ALPHABET: &[Byte; 64]` | `NANOID_ALPHABET` への参照エイリアス。 |
| `generate` | `fn generate() -> Text` | 21 文字の URL セーフ ID を生成します。 |
| `generate_len` / `generate_with_length` | `fn generate_len(n: Int) -> Text` | `n` 文字の URL セーフ ID を生成します。 |
| `generate_with_alphabet` | `fn generate_with_alphabet(alphabet: &[Byte], n: Int) -> Text` | 最大 256 個のスカラー（生バイト最大 1024 バイト）からなる UTF-8 `alphabet` から `n` 個の Unicode スカラーを一様にサンプリングします。 |

**アルファベット検証ルール:**

- 空の `alphabet` または `n <= 0` は、エントロピーを要求せずに空の `Text` を返します。
- 無効な UTF-8、`1024` を超える生バイト長、または `256` を超える Unicode スカラー数は、エントロピーが要求される前にパニックを引き起こします。
- サンプリングされた各位置は 1 つの完全な Unicode スカラーを出力します。たとえば `generate_with_alphabet("é".as_bytes(), 4)` は `"éééé"` を返します。

### NanoID の例 {#nanoid-example}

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

## `core.id.snowflake` — 64 ビット時間順 ID {#core-id-snowflake-64-bit-time-ordered-ids}

Snowflake ID は**ランダムエントロピーを一切使用せず**、3 つの符号なしフィールドを正の 64 ビット整数へパックします。

```text
bit 63      : 0（符号付き Int64 として読み取っても常に非負）
bits 62..22 : 設定された epoch_ms からの 41 ビットミリ秒オフセット（約 69.7 年）
bits 21..12 : 10 ビット worker_id（0..=1023）
bits 11..0  : 12 ビット ミリ秒内シーケンス（0..=4095）
```

システムクロックが逆行した場合（`now_ms < last_ts_ms`）、`next_id` は非単調な ID を出力する代わりに `SnowflakeError.ClockRegressed(delta_ms)` を返します。システムクロックが設定されたエポックより前の時刻を指している場合（`now_ms < epoch_ms`）、`next_id` は `SnowflakeError.ClockBeforeEpoch(delta_ms)` を返します。1 ミリ秒内の 4,096 個のシーケンススロットすべてが消費されると、`next_id` は次のミリ秒ティックまでビジースピンします。

### Snowflake API リファレンス {#snowflake-api-reference}

| 項目 | シグネチャ / 値 | 説明 |
| --- | --- | --- |
| `WORKER_BITS` / `SEQUENCE_BITS` | `10` / `12` (`Int`) | ワーカー ID およびシーケンスフィールドのビット幅。 |
| `MAX_WORKER` / `MAX_SEQUENCE` | `1023_u64` / `4095_u64` (`UInt64`) | ワーカー ID およびミリ秒あたりシーケンスの包含上限。 |
| `WORKER_SHIFT` / `TIMESTAMP_SHIFT` | `12_u64` / `22_u64` (`UInt64`) | 64 ビット ID 内のビットシフトオフセット。 |
| `DEFAULT_EPOCH_MS` | `1_288_834_974_657_u64` | 既定の Twitter エポック（`2010-11-04T01:42:54.657Z`）。 |
| `Snowflake.new` / `with_epoch` | `fn new(epoch_ms: UInt64, worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | カスタムエポックでジェネレータを構築します。`worker_id > 1023` は拒否されます。 |
| `Snowflake.using_default_epoch` / `using_default_epoch` | `fn using_default_epoch(worker_id: UInt64) -> Result<Snowflake, SnowflakeError>` | `DEFAULT_EPOCH_MS` を使用して構築します。 |
| `Snowflake.next_id` | `fn next_id(&mut self) -> Result<UInt64, SnowflakeError>` | 次の狭義単調増加 64 ビット ID を発行します。 |
| `Snowflake.worker_id` / `epoch_ms` | `fn ...(&self) -> UInt64` | ジェネレータにバインドされたワーカー ID またはエポックを読み取ります。 |
| `parse` | `fn parse(id: UInt64, epoch_ms: UInt64) -> SnowflakeParts` | 64 ビット ID をタイムスタンプ、ワーカー ID、およびシーケンスへ分解します。 |
| `SnowflakeParts` | `timestamp_ms()`, `worker_id()`, `sequence()` (`-> UInt64`) | 読み取り専用のデコード済みビュー（非公開フィールド；`PartialEq`、`Eq`、`Debug` を実装）。 |
| `SnowflakeError` | `WorkerIdOutOfRange(UInt64)` or `ClockRegressed(UInt64)` or `ClockBeforeEpoch(UInt64)` | `Display`、`Debug`、`PartialEq`、および `Eq` を実装するエラー型。 |

### Snowflake の例 {#snowflake-example}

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

## セキュリティ境界: 識別子は秘密情報ではありません {#security-boundary-an-identifier-is-not-a-secret}

:::warning{title="エントロピー源と情報漏洩"}
- `uuid`、`ulid`、および `nanoid` は `core.sys.common.random_bytes` 経由で OS CSPRNG から直接ランダムバイト列を取得し、カーネルエントロピーが利用できない場合はエントロピーゼロの識別子を出力するのではなく**パニック**します。
- `snowflake` は**ランダムエントロピーを一切使用しません** — その出力はウォールクロック時刻、ワーカー ID、およびシーケンス番号によって完全に決定されます。
- `uuid` v7、`ulid`、および `snowflake` は設計上、生成タイムスタンプを埋め込みます。これらを保持する誰もが発行時刻を読み取ることができます（さらに `snowflake` の場合はワーカートポロジや発行レートも推測できます）。
- いかなる `core.id` 形式も暗号鍵、MAC、またはパスワードリセット用シークレットとして使用しないでください。秘密マテリアルには [`core.random.secure`](/ja/docs/stdlib/random)、内容アドレス指定には [`core.hash`](/ja/docs/stdlib/hash)、認証タグには [`core.mac`](/ja/docs/stdlib/mac) を使用してください。
:::

## モジュール別ステータス {#per-module-status}

| ファイル | ステータス | 備考 |
| --- | --- | --- |
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) および [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — `Uuid.parse`、`from_bytes`/`to_bytes`、`nil`/`max`、`Display`/`Debug`、順序付け、および v4/v7 生成がインタプリタ下でカバーされています。 |
| `ulid.vr` | **partial** | [core-tests/base/ulid](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) および [core-tests/id/protocols](https://github.com/verum-lang/verum/tree/main/core-tests/id/protocols) — インタプリタは生成、フォーマット、パース、`nil`/`from_bytes`/`to_bytes`、および `Clone`/`Eq`/`Ord`/`Display`/`Debug` をカバーしています。固定長配列引数に対するネイティブ AOT パリティは引き続き追跡対象です。 |
| `nanoid.vr` | **partial** | [core-tests/base/nanoid](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) — 既定の URL セーフアルファベット、カスタム長、および UTF-8 アルファベット検証をカバーしています。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — ユニット、プロパティ、統合、およびリグレッションの各スイートが `Snowflake.new` の検証、レイアウト定数、`SnowflakeError`、パース／構築の恒等性、および `SnowflakeParts` アクセサをカバーしています。 |

## 関連項目 {#see-also}

- [`core.random`](/ja/docs/stdlib/random) — OS CSPRNG バイト列（`secure`）と再現可能 PRNG（`deterministic`）。
- [`core.hash`](/ja/docs/stdlib/hash) — 内容アドレス指定向けの暗号学的および高速ハッシュ。
- [`core.mac`](/ja/docs/stdlib/mac) — 鍵付きメッセージ認証コード。
- [`core.time`](/ja/docs/stdlib/time) — ウォールクロック `SystemTime` と単調増加 `Instant`。
