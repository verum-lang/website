---
sidebar_position: 10
title: "id — 一意識別子"
description: "UUID、ULID、NanoID、Snowflake。言語のプリミティブではありません — クロックを読み取り、エントロピーを取得します。"
status: partial
locale: "ja"
canonicalId: "stdlib/id"
canonicalSha256: "6ec048fdc6e4c68d"
slug: "/ja/docs/stdlib/id"
---

# `core.id` — 一意識別子 {#core-id-unique-identifiers}

衝突してはならない識別子のためのジェネレータ群です。

これらは標準ライブラリのリング則（ring law）がその帰結を測定するまで `core/base/` に置かれていました。`base` はリング 0（言語自身の語彙）である一方、これらのモジュールは `core.time.system_time`（リング 2）をマウントします。`core.base.snowflake` は、あたかも Snowflake ID が `Maybe` や `Result` と並ぶ言語のプリミティブであるかのように主張していたのです。実際にはそうではありません — それはタイムスタンプ、マシン ID、およびシーケンス番号です。

| モジュール | 形式 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 辞書順ソート可能なタイムスタンプ接頭辞付き形式（Crockford Base32） |
| `core.id.nanoid` | 短く URL セーフなエントロピーのみの形式 — 21 文字、126 ビット |
| `core.id.snowflake` | 64 ビット: タイムスタンプ + マシン + シーケンス |

## NanoID アルファベット {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` は最大 256 個のシンボルを含む UTF-8 バイトスライスを受け取ります。サンプリングされる各シンボルは 1 つの完全な Unicode スカラーです。アルファベットを `é`、要求長を 4 とすると、結果は `éééé` になります。不正な形式またはサイズ超過のアルファベットが渡された場合、ジェネレータがエントロピーを要求する前にパニックします。空のアルファベットまたは 0 以下の要求長は空のテキストを返します。

## ULID テキスト形式 {#ulid-text-format}

`Ulid.parse` および `parse` は同じ 26 桁の Crockford Base32 文字列を読み取ります。どちらも小文字入力およびエイリアス（`1` に対する `I` と `L`、`0` に対する `O`）を受け付けます。先頭桁は 0 から 7 の範囲にデコードされなければなりません。それより大きい値は `UlidError.Overflow` を返します。フォーマッタは大文字の桁で、タイムスタンプに続いて 10 バイトすべてのエントロピーをネットワークバイト順で出力します。[ULID 仕様](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

```verum
mount core.id.ulid.{Ulid, UlidError};

fn main() {
    let value = Ulid.parse(&"014d2pf2db20s58xmrqbefw492").unwrap();
    assert(value.timestamp_ms() == 0x0123456789ab);
    assert(value.to_text().eq("014D2PF2DB20S58XMRQBEFW492"));
    assert(Ulid.parse(&"80000000000000000000000000") is Result.Err(UlidError.Overflow));
}
```

## UUID の順序付け {#uuid-ordering}

`Uuid` は `Clone`、`Eq`、および `Ord` を実装します。比較は 16 バイトのネットワークバイト順表現を辞書順で検査します。たとえば、`7fffffff-ffff-ffff-ffff-ffffffffffff` は `80000000-0000-0000-0000-000000000000` より前に並べられます。MySQL GTID セットで UUID がソースを識別する際も同じ順序が適用されます。

## Snowflake のデコード {#snowflake-decoding}

`parse(id, epoch_ms)` は 64 ビットの Snowflake 識別子を、フィールドが非公開の `SnowflakeParts` 値へデコードします。呼び出し元は公開の読み取り専用アクセサ `parts.timestamp_ms()`、`parts.worker_id()`、および `parts.sequence()` を通じてデコード済みコンポーネントを参照します。フィールドへの直接の読み取りや変更は可視性チェック（`E202`）で失敗します。`SnowflakeParts` は `PartialEq`、`Eq`、および `Debug` を実装しています。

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

## 識別子は秘密情報ではありません {#an-identifier-is-not-a-secret}

4 つすべてが [`core.random.secure`](/ja/docs/stdlib/random) から乱数を取得するため、エントロピーは健全です。ただし、それはジェネレータの性質であり、フォーマットの性質ではありません。`ulid` および `snowflake` は設計上タイムスタンプを埋め込むため、それらを保持する誰に対しても作成時刻を明かします。観察者が相関付けできない値が必要な場合は、構造を持たない `nanoid` を使用するか、あるいはバイト列を直接生成してください。

これらはいずれもハッシュではありません。コンテンツアドレッシングには [`core.hash.crypto`](/ja/docs/stdlib/hash) を、鍵付きタグには [`core.mac`](/ja/docs/stdlib/mac) を参照してください。

## モジュール別ステータス {#per-module-status}

| ファイル | ステータス | 詳細 |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` および `Uuid.from_bytes` は安定しています。 |
| `ulid.vr` | **partial** | `Ulid.new()`、`Ulid.now()`、および `generate()` はシステムクロックと 10 バイトの OS エントロピーを読み取ります。エントロピー取得に失敗すると生成は停止します。インタプリタは生成、フォーマット、パース、およびパーツからの明示的構築をサポートしています。`Ulid.from_parts` における固定長配列引数のネイティブコンパイルには、その引数ストレージのサポートが必要です。[ULID 適合性テスト](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID テスト](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) はデフォルトの URL セーフなアルファベットと長さをカバーしています。カスタムジェネレータは UTF-8 アルファベットを検証し、出力位置ごとに 1 文字ずつサンプリングします。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — ユニット、プロパティ、統合、および回帰スイートがインタプリタとネイティブ AOT の両方でパスしています。カバー対象には `Snowflake.new` の検証、レイアウト定数、`SnowflakeError` バリアントとその等値性、パースしてから再構築する恒等性、ならびに `SnowflakeParts` の読み取り専用アクセサと等値性が含まれます。 |
