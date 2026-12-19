---
sidebar_position: 10
title: "id — 一意識別子"
description: "UUID、ULID、NanoID、Snowflake。言語のプリミティブではなく、クロックを読み取りエントロピーを取得して生成されます。"
locale: "ja"
canonicalId: "stdlib/id"
canonicalSha256: "db0576f53a03454f"
slug: "/ja/docs/stdlib/id"
---

# `core.id` — 一意識別子 {#core-id-unique-identifiers}

衝突してはならない識別子のためのジェネレーター群です。

これらは標準ライブラリのリング規則（ring law）がその帰結を測定するまで `core/base/` に置かれていました。`base` はリング 0（言語自身の語彙）であり、これらのモジュールは `core.time.system_time`（リング 2）をマウントします。`core.base.snowflake` は、Snowflake ID が `Maybe` や `Result` と並ぶ**言語**のプリミティブであると主張しているようなものでした。実際にはそうではなく、タイムスタンプ、マシン ID、およびシーケンス番号の組み合わせです。

| モジュール | 形式 |
|---|---|
| `core.id.uuid` | RFC 9562 UUID |
| `core.id.ulid` | 辞書順ソート可能、タイムスタンプ先頭付与（Crockford Base32） |
| `core.id.nanoid` | 短く URL セーフ、エントロピーのみ — 21 文字、126 ビット |
| `core.id.snowflake` | 64 ビット: タイムスタンプ + マシン + シーケンス |

## NanoID アルファベット {#nanoid-alphabets}

`generate_with_alphabet(alphabet, n)` は、最大 256 個のシンボルを含む UTF-8 バイトスライスを受け取ります。サンプリングされる各シンボルは 1 つの完全な Unicode スカラー値です。アルファベットが `é` で要求長が 4 の場合、結果は `éééé` となります。不正またはサイズ超過のアルファベットが渡された場合、ジェネレーターがエントロピーを要求する前にパニックが発生します。空のアルファベットまたは 0 以下の要求長が渡された場合は、空のテキストを返します。

## ULID テキスト形式 {#ulid-text-format}

`Ulid.parse` と `parse` は、同じ 26 桁の Crockford Base32 文字列を読み取ります。どちらも小文字の入力に加え、1 に対するエイリアス I・L、0 に対するエイリアス O を受け付けます。先頭桁は 0 から 7 にデコードされる必要があります。それより大きい値の場合は `UlidError.Overflow` を返します。フォーマッターは、タイムスタンプの後に 10 バイトすべてのエントロピーをネットワークバイト順で続けた大文字の文字列を出力します。[ULID 仕様](https://github.com/ulid/spec#overflow-errors-when-parsing-base32-strings)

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

`Uuid` は `Clone`、`Eq`、および `Ord` を実装しています。比較はネットワークバイト順の 16 バイトを辞書順に検査します。たとえば、`7fffffff-ffff-ffff-ffff-ffffffffffff` は `80000000-0000-0000-0000-000000000000` より前にソートされます。MySQL GTID セットで UUID がソースを識別する際にも同じ順序が適用されます。

## 識別子はシークレットではない {#an-identifier-is-not-a-secret}

4 つのモジュールはすべて [`core.random.secure`](/ja/docs/stdlib/random) から取得するため、エントロピー自体は健全です。ただしそれは**ジェネレーター**の性質であり、フォーマットの性質ではありません。`ulid` と `snowflake` は設計上タイムスタンプを埋め込んでいるため、それを保持する誰に対しても生成時刻が明らかになります。観測者が相関付けられない値が必要な場合は、構造を持たない `nanoid` を使用するか、自前でバイト列を生成してください。

これらはいずれもハッシュではありません。コンテンツアドレッシングには [`core.hash.crypto`](/ja/docs/stdlib/hash) を、鍵付きタグには [`core.mac`](/ja/docs/stdlib/mac) を参照してください。

## モジュール別のステータス {#per-module-status}

| ファイル | ステータス | 詳細 |
|---|---|---|
| `uuid.vr` | **partial** | [core-tests/base/uuid](https://github.com/verum-lang/verum/tree/main/core-tests/base/uuid) — `Uuid.parse` および `Uuid.from_bytes` は安定しています。 |
| `ulid.vr` | **partial** | `Ulid.new()`、`Ulid.now()`、および `generate()` はシステムクロックと 10 バイトの OS エントロピーを読み取ります。エントロピー取得の失敗時は生成を停止します。インタプリタは生成、フォーマット、パース、およびパーツからの明示的な構築をサポートしています。`Ulid.from_parts` の固定配列引数のネイティブコンパイルには、その引数ストレージのサポートが必要です。[ULID 適合性テスト](https://github.com/verum-lang/verum/tree/main/core-tests/base/ulid) |
| `nanoid.vr` | **partial** | [NanoID テスト](https://github.com/verum-lang/verum/tree/main/core-tests/base/nanoid) はデフォルトの URL セーフなアルファベットと長さをカバーしています。カスタムジェネレーターはその UTF-8 アルファベットを検証し、出力位置ごとに 1 文字をサンプリングします。 |
| `snowflake.vr` | **partial** | [core-tests/base/snowflake](https://github.com/verum-lang/verum/tree/main/core-tests/base/snowflake) — ユニット、プロパティ、統合、およびリグレッションの各スイートがインタプリタ上で成功しています。データ面は完全にカバーされています: `Snowflake.new` の検証、レイアウト定数、`SnowflakeError` バリアントとその等価性、パース後構築の恒等性、`SnowflakeParts` の構築、およびアクセサです。 |
