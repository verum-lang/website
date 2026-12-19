---
sidebar_position: 11
title: configuration
description: "汎用設定サブシステム — 各フォーマット（TOML / YAML / JSON / INI / env）を横断したパース / シリアライズ / 検証 / 変換 / マージ / 補間。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/configuration"
canonicalSha256: "e4996773e2ccfa4c"
slug: "/ja/docs/stdlib/configuration"
---

# `core.configuration` — 汎用設定サブシステム {#core-configuration-universal-configuration-subsystem}

サポートされている任意のフォーマットで、設定のパース、シリアライズ、検証、変換、マージ、および補間を行うための統一されたインタフェースです。

## アーキテクチャ概要 {#architecture-summary}

```
┌──────────────────────────────────────────────────────────┐
│ Layer 4 — 本モジュール: Configuration<T>::load*          │
├──────────────────────────────────────────────────────────┤
│ Layer 3 — schema, path, merge, env, convert              │
├──────────────────────────────────────────────────────────┤
│ Layer 2 — フォーマットプロトコル + レジストリ、エラー    │
├──────────────────────────────────────────────────────────┤
│ Layer 1 — フォーマットアダプタ（TOML および JSON）       │
├──────────────────────────────────────────────────────────┤
│ Layer 0 — 値（ConfigValue ADT — 圏論的ハブ）             │
└──────────────────────────────────────────────────────────┘
```

**圏論的位置づけ**: 本モジュールは `ConfigValue` 上の**スライス圏**であり、その対象は型付きレコード `T`、射は篩を保存するロード／セーブアダプタです。`Configuration<T>` 型はその普遍閉包であり、`@derive(ConfigSchema)` を備えた任意の `T` は、登録済みのすべてのフォーマットに対して同一の呼び出し側構文で自動的にロードおよびセーブ可能になります。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポートおよび `Configuration<T>::load*` ユーザー API |
| `value.vr` | `ConfigValue` ADT — 全フォーマットのための圏論的ハブ |
| `format.vr` | `ConfigFormat`、オプション、ケイパビリティ、フォーマットレジストリ |
| `convert.vr` | `ConfigValue ↔ Verum 型` 変換 |
| `error.vr` | `ConfigError` 分類体系 |
| `toml.vr` | TOML パーサ、ライタ、設定アダプタ |
| `json.vr` | `core.encoding.json` 上に構築された JSON アダプタ |

## ConfigValue — 圏論的ハブ {#configvalue-the-categorical-hub}

```verum
// すべてのバリアントには `Config` 接頭辞が付き、全部で 14 個あります。
// 4 種類の TOML 日時形式が個別のアームとして用意されており、バイト列、
// 期間、タグ付きラッパーもモデルの一部となっています。
public type ConfigValue is
      ConfigNull
    | ConfigBool(Bool)
    | ConfigInt(Int)
    | ConfigFloat(Float)
    | ConfigString(Text)
    | ConfigBytes(List<Byte>)
    | ConfigOffsetDateTime(Rfc3339Time)
    | ConfigLocalDateTime(Rfc3339Time)
    | ConfigLocalDate(Rfc3339Time)
    | ConfigLocalTime(Rfc3339Time)
    | ConfigDuration(Duration)
    | ConfigArray(List<ConfigValue>)
    | ConfigTable(Map<Text, ConfigValue>)
    | ConfigTagged(Text, Heap<ConfigValue>);
```

フォーマットレジストリは登録された各アダプタを保持します。`get_format` は登録済みの識別子を検索し、同一アダプタへのハンドルを返します。パスおよび MIME の検出は大文字・小文字を区別せずに比較し、レジストリの読み取りロックを解放した後にアダプタを呼び出します。識別子、拡張子、または MIME タイプが見つからない場合は `Maybe.None` を返します。同じ識別子を 2 回登録するとエラーが返されます。

現在のインタプリタは、検索およびアダプタ呼び出しに成功した後、登録済みの `dyn ConfigFormat` の最後の共有所有者が破棄される際にエラーを報告します。

アダプタはソーステキストを `ConfigValue` にパースし、サポートされた値をテキストにシリアライズします。呼び出し側は、あるアダプタが生成した値を別のアダプタへ渡すことができます。

## フォーマットプロトコルとオプション {#format-protocol-and-options}

`ConfigFormat` は `format_id()`、`display_name()`、`extensions()`、および `mime_types()` を通じてアダプタを識別します。`parse` メソッドと `stringify` メソッドはテキストと `ConfigValue` の間で相互変換を行います。対応する `parse_with_options` と `stringify_with_options` は `&ConfigFormatOptions` 引数を受け取ります。

`ConfigFormatOptions.payload` は公開の `ConfigValue` です。`empty_options()` は空のテーブルを構築します。このデフォルトのみを受け付けるアダプタは `options.require_empty(format_id)` を呼び出します。空でないテーブルやその他の値が渡された場合、そのフォーマット識別子、ゼロのソース位置座標、およびパス `Maybe.None` を伴う `ConfigErrorKind.UnsupportedFeature` を返します。

`capabilities()` は `FormatCapabilities` を返し、呼び出し側は変換前にその公開フィールドを検査できます。`default_capabilities()` は `has_null`、`has_heterogeneous_arrays`、および `single_root` を `true` に設定します。コメント保持、バイト列、オフセット付き日時・ローカル日時、期間、参照、およびキー順の保持はデフォルトで `false` です。各アダプタは自身のコーデックがサポートするケイパビリティを提供します。

TOML アダプタは `has_heterogeneous_arrays` を `true` として報告します。たとえば `parse_table` は `items = [1, true, "two"]` を整数、真偽値、文字列の順に読み込みます。TOML テーブルは `Map` を使用するため、`preserves_key_order` は `false` です。

TOML ライタはテーブル名とキーをソート順で出力し、テーブル配列を含む配列要素の順序を保持します。

JSON アダプタは整数、浮動小数点数、文字列、真偽値、null、配列、およびオブジェクトを保持します。ライタは非有限の浮動小数点数に対して `InvalidNumber` を、バイト列・日付・期間などの値に対して `UnsupportedFeature` を返します。不正な形式のドキュメントには、JSON パーサの行番号、列番号、バイトオフセットが付与されます。

フォーマット横断変換では、`convert_value_to_text` が変換先の宣言されたケイパビリティを適用します。`LossPolicy.AcceptWithWarnings` を指定すると、JSON 向けのバイト値は標準のパディング付き Base64 アルファベットによる文字列になります。返される `ConvertedDocument` は `text` と `warnings` を公開します。各警告は元の `feature`、変換後の表現 `coerced_to`、およびソースドキュメント内の `path` を特定します。変換先が値を直接表現できない場合にエラーを返すには、`LossPolicy.Reject` を使用してください。

## 型付き `Configuration<T>` {#typed-configuration}

```verum
public type Configuration<T> is { value: T };

public fn load_str<T: ConfigSchema>(
    source: &Text,
    format: &Text,
) -> Result<Configuration<T>, ConfigError>;

public fn load_file<T: ConfigSchema>(
    path: &Text,
) -> Result<Configuration<T>, ConfigError>;  // 拡張子からフォーマットを推論

public fn save_str<T: ConfigSchema>(
    config: &Configuration<T>,
    format: &Text,
) -> Result<Text, ConfigError>;

public fn save_file<T: ConfigSchema>(
    config: &Configuration<T>,
    path: &Text,
) -> Result<(), ConfigError>;
```

任意のレコード型に `@derive(ConfigSchema)` を付与すると、`ConfigValue ↔ T` の変換が生成されます。篩型は往復変換を通じて保持されます。たとえば `port: Int { > 0 && < 65536 }` はロード時に範囲外の値を拒否し、`kind` が `ConfigErrorKind.RefinementViolation` で、`path` にフィールドパス、`message` に人間が読める理由を含む構造化された `ConfigError` を返します。

## エラー分類体系 {#error-taxonomy}

`ConfigError` はエラーを報告したフォーマット、構造化された種類（kind）、およびメッセージを保持します。呼び出し側は各フィールドを直接読み取ることができます。ソース内の位置を持つエラーでは、`line` と `column` は 1 から始まります。`column` は行頭からの UTF-8 バイト数を数えます。`byte_offset` はドキュメント先頭からのバイト数を 0 から数えます。

```verum
public type ConfigError is {
    public format_id: FormatId,
    public kind: ConfigErrorKind,
    public line: Int,
    public column: Int,
    public byte_offset: Int,
    public message: Text,
    public path: Maybe<Text>,
};
```

`config_err` は `path` を `Maybe.None` に設定してエラーを構築します。`with_path(error, path)` はフォーマット、種類、ソース位置、およびメッセージを保持したまま、そのドキュメントパスを設定したエラーを返します。JSON からの診断情報には `format_id_json()` を使用します。`core.configuration.json.from_json_error` はパーサの診断情報を設定エラー分類体系に変換し、報告された位置座標とメッセージを保持します。

`FormatId` は 1〜32 バイトの ASCII 文字列を受け付けます。先頭は小文字の `a`〜`z` でなければならず、残りは小文字、数字、`_`、または `-` を使用できます。これは明示的な `PartialEq`、`Eq`、`Hash`、および `Debug` 実装を持つ篩付きの `Text` です。比較とハッシュ化は読み取り専用借用を通じて基礎となるテキストを参照します。等しい識別子は、そのテキストキャリアと同じハッシュ値を持ちます。デバッグ書式化ではテキストフォーマッタを用いて識別子を引用符で囲みエスケープします。

`kind` は具体的な失敗原因を識別します。

| グループ | 種類（Kind） |
|---|---|
| 構文（Syntactic） | `UnexpectedEof` `UnexpectedChar` `InvalidEscape` `InvalidNumber` `InvalidUnicode` `InvalidDateTime` `InvalidDuration` `InvalidIndent` `InvalidEncoding` `TrailingGarbage` |
| 構造（Structural） | `EmptyKey` `DuplicateKey` `KeyAfterValue` `RedefineSuperTable` `TypeMismatchInArray` `UnclosedBlock` |
| 制限（Limits） | `DepthLimit` `StringTooLong` `TableTooLarge` `ArrayTooLarge` `TotalSizeExceeded` |
| 型付きローダ（Typed loader） | `SchemaViolation` `RefinementViolation` `UnknownField` `ValueOutOfRange` |
| 参照（References） | `InvalidReference` `CircularReference` |
| 変換（Conversion） | `LossyConversion` `UnsupportedFeature` |
| I/O | `IoFileNotFound` `IoPermissionDenied` `IoOther` |

## マージ + 補間 {#merge-interpolation}

```verum
public fn merge(base: ConfigValue, overlay: ConfigValue) -> ConfigValue;
public fn interpolate(value: &mut ConfigValue, env: &Map<Text, Text>)
    -> Result<(), ConfigError>;
```

マージは再帰的ディープマージです。`Table` のキーは再帰的に和集合をとり、`Array` はオーバーレイ側で置換され、スカラー値はオーバーレイ側が優先されます。補間は指定された環境変数マップに対して `${ENV_VAR}` / `${ENV_VAR:-default}` 構文を展開します。

## ステータス {#status}

| ファイル | ステータス |
|---|---|
| `mod.vr` | **undocumented** — 完全なロード／セーブ公開インタフェース — 適合性テストスイートはまだありません |
| `value.vr` | 14 種類の値バリアント — [core-tests/configuration/value](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/value) |
| `format.vr` | オプションとケイパビリティフィールドには実行可能なカバレッジがあります。レジストリのライフタイムと初期化は検証中です。[フォーマットテスト](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/format) |
| `convert.vr` | **unverified** — ConfigValue ↔ T（篩の保持を含む）— [core-tests/configuration/convert](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/convert) |
| `error.vr` | **regression-only** — 完全な分類体系 — [core-tests/configuration/error](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/error) |
| `toml.vr` | ネストされたテーブル、テーブル配列、順序付き出力、型付きエラー、往復変換。[TOML テスト](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/toml) |
| `json.vr` | ネストされたオブジェクトの往復変換、識別子、エラー位置座標、未サポートオプションのハンドリング。[JSON テスト](https://github.com/verum-lang/verum/tree/main/core-tests/configuration/json) |

## 合成の例 {#composition-example}

この関数は、JSON 互換の値を含む TOML ドキュメントを変換します。たとえば `answer = 42` は `{"answer":42}` を生成します。いずれかの操作が失敗した場合、呼び出し側はパースまたはシリアライズのエラーを受け取ります。

```verum
mount core.configuration.error.ConfigError;
mount core.configuration.format.ConfigFormat;
mount core.configuration.json.json_format;
mount core.configuration.toml.toml_format;

fn toml_to_json(source: &Text) -> Result<Text, ConfigError> {
    let value = toml_format().parse(source)?;
    json_format().stringify(&value)
}
```

プロセス環境のスナップショットを読み取るには `core.base.env.vars()` を使用します。各反復では、名前とその値を含む `(Text, Text)` ペアが得られます。

```verum
mount core.base.env.{vars};

for (key, value) in vars() {
    // マージ戦略に応じて独自のオーバーレイへ畳み込む
}
```

このイテレータから型付きオーバーレイへ直接変換する既製の `configuration.from_env::<T>()` ブリッジや、パス・パース・マージを 1 回の呼び出しにまとめた `Configuration<T>::load*` ユーティリティは用意されていません。アプリケーションコードがこれらのプリミティブからデフォルト値、ファイル、環境変数の各オーバーレイを組み立てます。

圏論的基盤（`ConfigValue` 上のスライス圏）により、これらの合成は結合的かつ恒等元を保存することが保証されます。つまり、デフォルト + ユーザー設定 + 環境変数をマージした結果はグループ化の仕方に依存しません。
