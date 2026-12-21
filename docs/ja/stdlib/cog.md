---
sidebar_position: 9
title: "cog（Cog ツールサブシステム）"
description: "マニフェスト解析、コンパイル済みアーカイブ検査、署名、および依存関係解決のための Verum ライブラリ API。"
status: regression-only
locale: "ja"
canonicalId: "stdlib/cog"
canonicalSha256: "b2b010f2b4e0866e"
slug: "/ja/docs/stdlib/cog"
---

# `core.cog` — Cog ツールサブシステム {#core-cog-cog-tooling-subsystem}

`core.cog` は、マニフェストの解析、コンパイル済み `.vbca` アーカイブの検査、マニフェストとソースバイト列への署名、および依存関係解決のための Verum ライブラリ API を提供します。

ホストパッケージ CLI は [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 内の Rust 実装を使用しており、[パッケージワークフロー](/ja/docs/tooling/cog-packages)を通じてソース tarball を公開します。これらのライブラリ API には個別のスキーマと統合上の制限があり、これらの API が存在することは CLI コマンドやレジストリサービスがそれらを使用していることを確立するものではありません。

## レイアウト {#layout}

| ファイル | 内容 |
|---|---|
| `mod.vr` | 再エクスポート |
| `manifest.vr` | `CogManifest` パーサーおよびフォーマッタ |
| `archive.vr` | `.vbca` ヘッダ、モジュールインデックス、およびペイロード検査 |
| `sign.vr` | マニフェストおよびソースハッシュに対する Ed25519 署名 |
| `resolve.vr` | Pubgrub スタイルの依存関係解決 |

## マニフェスト {#manifest}

ID テーブルは `[package]` ではなく `[cog]` であり、依存関係は自身の名前を持つリストではなく、名前から仕様への「マップ」です。`build`、`publish`、または `workspace` フィールドはありません。

```verum
public type CogManifest is {
    cog:                CogIdentity,               // `[cog]` テーブル
    language:           LanguageConfig,            // `[language]`
    dependencies:       Map<Text, DependencySpec>, // `[dependencies]`
    dev_dependencies:   Map<Text, DependencySpec>,
    build_dependencies: Map<Text, DependencySpec>,
    features:           Map<Text, List<Text>>,
    default_features:   List<Text>,
    meta:               ConfigValue,               // 自由形式の `[meta]`
};

public type CogIdentity is {
    name:          CogName,
    version:       SemVer,
    authors:       List<Text>,
    description:   Maybe<Text>,
    license:       Maybe<Text>,      // SPDX 式
    repository:    Maybe<Text>,
    homepage:      Maybe<Text>,
    documentation: Maybe<Text>,
    keywords:      List<Text>,
    categories:    List<Text>,
    edition:       Text,             // 例: "2025"
};

public type LanguageConfig is { profile: LanguageProfile };

// 名前はマップキーであるため仕様はそれを繰り返さず、path/git/workspace ソースは
// バージョンを暗黙に保持するため、バージョン制約は任意です。
public type DependencySpec is {
    constraint:       Maybe<SemVerConstraint>,
    source:           DependencySource,
    features:         List<Text>,
    optional:         Bool,
    default_features: Bool,
};
```

`parse_text(&source)` は TOML を `Result<CogManifest, ManifestError>` にパースし、`parse_value(&value)` は既存の `ConfigValue` を受け取ります。`format_text(&manifest)` は `Result<Text, ManifestError>` を返し、`format_value(&manifest)` は `ConfigValue` を生成します。必須フィールドが欠落している場合は `ManifestError.MissingField` を返します。`default_features` は `[features]` 内の `"default"` キーから設定され、省略または未認識の `[language].profile` 値は `LanguageProfile.Application` にフォールバックし、`is_valid_cog_name(&name)` は `CogName` の構文を明示的に検査します（`parse_text` はパース済み名に対してこれを自動実行しません）。

ライブラリは `[dev-dependencies]` と `[build-dependencies]` を読み取りますが、[ホスト CLI マニフェスト](/ja/docs/reference/verum-toml#dependencies-devdependencies-builddependencies)ではアンダースコアを使用します。またライブラリは、CLI の依存関係パーサーが拒否する依存関係ごとのレジストリおよびワークスペースソースを表現します。ツールを構築する際はこれらを別個のスキーマとして扱い、両者間で変換を行うにはすべてのフィールドを明示的に検証する必要があります。

ソース：[`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## アーカイブフォーマット（`.vbca`） {#archive-format-vbca}

32 バイトのリトルエンディアンヘッダには、`VBCA` マジック、メジャーバージョンとマイナーバージョン、フラグ、モジュール数、インデックスオフセット、およびインデックスサイズが含まれます。バージョン 1.0 ではモジュールペイロードをヘッダとインデックスの間に格納します。古い 1.0 ライターはインデックスサイズをゼロのままにしていました。リーダーはファイル長からその範囲を特定できます。

各インデックスエントリには、32 ビットのバイト長を前置した UTF-8 名、3 つの符号なし 64 ビットフィールド（ペイロードオフセット、格納サイズ、およびコンテンツハッシュ）、それに続いて 32 ビットの依存関係数と 32 ビットのモジュールインデックス列が含まれます。ライターは元のモジュールの BLAKE3 ダイジェストの先頭 8 バイトから、リトルエンディアンの `UInt64` として解釈してモジュールハッシュを計算します。

| ヘッダフラグ | 値 |
| --- | --- |
| 標準ライブラリ | 0x01 |
| 圧縮ペイロード | 0x02 |
| デバッグ情報 | 0x04 |
| ソースマップ | 0x08 |
| フィールド名除去済み | 0x10 |
| バリアント名除去済み | 0x20 |
| 制約除去済み | 0x40 |
| プロトコル詳細除去済み | 0x80 |

`read_header(&bytes)` は `Result<ArchiveHeader, ArchiveError>` を返します。`read_archive_bytes(&bytes)` は UTF-8 名、重複名、依存関係インデックス、およびペイロード境界を含むインデックスを検証し、`Result<CogArchive, ArchiveError>` を返します。結果の `CogArchive` は `header()` および入力全体の小文字 16 進 SHA-256 である `sha256()` を公開します。`find_module` は `Maybe<&ModuleEntry>` を返し、`module_bytes` は圧縮アーカイブにおける圧縮接頭辞を含め格納されたバイト列を借用する `Maybe<&List<Byte>>` を返します。`total_payload_size` は格納サイズの合計を返します。ヘッダフラグヘルパー `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map`、および `is_stripped` は `ArchiveHeader.flags` を検査します。

`dependency_graph` はモジュール名をその依存関係の名前にマッピングします。`topological_order` は依存先を先頭とする順序で `Result<List<Text>, Text>` を返し、循環を報告します。非同期の `read_archive(&path)` は `core.io.file.read_async` を通じて読み取ります。ファイルエラーは元の `StreamError` を `ArchiveError.IoFailure` 内に保持するため、呼び出し元はその `kind()` を検査できます。

[Verum リーダー](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr)および[アーカイブライター](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 署名 {#ed25519-signing}

署名モジュールは正規マニフェスト JSON バイト列とソースアーカイブバイト列を別々に受け取ります。

```verum
public fn sign_cog(
    seed: &Ed25519Seed,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<CogSignature, CogSignatureError>;

public fn verify_cog(
    sig: &CogSignature,
    manifest_canonical_json: &List<Byte>,
    source_archive: &List<Byte>,
) -> Result<(), CogSignatureError>;
```

`CogSignature` は `public_key`、`signature`、`manifest_sha256`、`source_sha256`、および `signed_at` を保持します。署名対象メッセージは 2 つの生 SHA-256 ダイジェストを連結したものであり、マニフェストダイジェストが先頭になります。呼び出し元が正規 JSON 表現を供給する必要があり、署名関数は JSON の正規化を行いません。タイムスタンプはエンベロープに記録され、署名対象メッセージの一部ではありません。

`verify_cog` は両方のダイジェストを再計算してエンベロープと比較し、その公開鍵を用いて署名を検証します。呼び出し元は、この鍵が認可された公開者に属することを別途確立する必要があります。`verify_cog_precomputed_hashes` は既存の 2 つの `&[Byte; 32]` ダイジェストを受け取り、入力バイト列のハッシュ計算をスキップします。それらのダイジェストの出所は呼び出し元が責任を持ちます。`signing_message` は `sign_cog` が署名する 64 バイトの連結ダイジェストペイロードを計算して返します。

これらのライブラリ署名は、[ソース公開プロトコル](/ja/docs/tooling/cog-packages#source-archive)では受け入れられません。

ソース：[`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 依存関係解決 {#dependency-resolution}

解決は非同期であり、`DependencyProvider` からパッケージ情報を取得します。

```verum
public async fn resolve<P: DependencyProvider>(
    provider: &P,
    root_package: PackageName,
    root_version: SemVer,
) -> Result<Lockfile, ResolveError>;

public type Lockfile is {
    packages: Map<PackageName, SemVer>,
};

public type ResolveError is
    | NoSolution { explanation: List<Text> }
    | Provider(ProviderError);
```

プロバイダは `list_versions` と `get_dependencies` を実装します。パッケージの優先度やバージョンの選択も制御できます。ソルバーはバージョン範囲、制約伝播、および競合の説明を使用して具体的なバージョンを選択します。アーカイブバイト列の取得や認証は行いません。

`range_from_constraint(&requirement, available)` はプロバイダのカタログを値渡しで受け取ります。`matches_default` によって受け入れられる相異なるバージョン優先順位ごとに 1 つの単一要素区間を返します。カタログは未ソートであっても重複を含んでいてもかまいません。たとえば `1.2.*` のような要件に対して、`1.2.1` と `1.2.3` のみを含むカタログはこれら 2 つの点を返します。後から `1.2.2` がリリースされた場合、呼び出し元が更新されたカタログに対して要件を再評価した時点で選択可能になります。プレリリース版の許可は、パースされた要件内の各選択肢に従います。

その `Dependency` レコードにはパッケージとバージョン範囲のみが含まれます。フィーチャの有効化および開発時依存関係ポリシーはそれらのエッジを生成する前に処理する必要があり、返される `Lockfile` には表現されません。また、このライブラリの値はホスト CLI のディスク上のロックファイルスキーマとも異なります。

ソース：[`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## ステータス {#status}

| ファイル | ステータス |
|---|---|
| `mod.vr` | **undocumented** — 再エクスポート — 適合性スイートはまだありません |
| `manifest.vr` | **regression-only** — マニフェスト解析とフォーマット — [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `archive.vr` | **unverified** — アーカイブ読み取り — [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) |
| `sign.vr` | **unverified** — Ed25519 署名 + 検証 — [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `resolve.vr` | **unverified** — プロバイダ駆動の解決；フィーチャおよび開発時依存エッジポリシーは呼び出し元の責務 — [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) |

## 統合境界 {#integration-boundaries}

CLI を操作する際は[ホストマニフェストリファレンス](/ja/docs/reference/verum-toml)および[パッケージコマンド](/ja/docs/tooling/cog-packages)を使用してください。Verum ツールを実装する際はこのライブラリの型およびソース宣言を使用してください。パーサー、アーカイブリーダー、リゾルバ、または署名ヘルパーが独自のチェックに合格しても、完全な公開・インストール・ビルドワークフローが確立されたことにはなりません。
