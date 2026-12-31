---
sidebar_position: 9
title: "cog（Cog ツールサブシステム）"
description: "Cog マニフェスト（verum.toml）、コンパイル済み .vbca アーカイブ検査、Ed25519 署名エンベロープ、および PubGrub 依存関係解決のための Verum ライブラリ API。"
status: partial
status_detail: "core.cog.{manifest,sign,resolve} 全体でインタプリタ適合性テストがパスしています（マニフェストのパースと TOML ラウンドトリップ、Ed25519 の署名／検証と CogSignature アクセサ、および Dependency を用いた PubGrub の VersionRange/Term/PartialSolution 代数）。インタプリタ上での完全な .vbca read_header デコードおよび非同期 resolve() ループは別途追跡されており、これらのライブラリ API はホスト CLI の Rust 実装とは独立したままです。"
locale: "ja"
canonicalId: "stdlib/cog"
canonicalSha256: "16c2b8abc68fe341"
slug: "/ja/docs/stdlib/cog"
---

# `core.cog` — Cog ツールサブシステム {#core-cog-cog-tooling-subsystem}

**レイヤー:** Ring 4（`language-services`） · **マウント:** `mount core.cog.*;` またはサブモジュール単位で `mount core.cog.{manifest, archive, sign, resolve}.*;`

`core.cog` は、Cog マニフェストの解析と整形、コンパイル済み `.vbca` バイトコードアーカイブの検査、マニフェストおよびソースアーカイブに対する Ed25519 署名エンベロープの作成と検証、および PubGrub スタイルの依存関係リゾルバの実行を行うための純粋 Verum ライブラリ API を提供します。

ホストパッケージ CLI は [`crates/verum_cli`](https://github.com/verum-lang/verum/tree/main/crates/verum_cli) 内の Rust 実装を使用しており、[パッケージワークフロー](../tooling/cog-packages.md) を通じてソース tarball を公開します。これらのライブラリ API は独立したスキーマと統合境界を持っており、これらが存在することは CLI コマンドやレジストリサービスが直接呼び出していることを意味するものではありません。

## Cog API の選択 {#choosing-a-cog-api}

| 用途 | 使用するもの | モジュール |
| --- | --- | --- |
| 純粋 Verum で `verum.toml` の `[cog]` マニフェストを解析・検証・整形する | `CogManifest`、`parse_text`、`format_text`、`is_valid_cog_name` | `core.cog.manifest` |
| コンパイル済み `.vbca` アーカイブのヘッダ、モジュールテーブル、および依存関係グラフを検査する | `ArchiveHeader`、`ModuleEntry`、`.vbca` リーダー | `core.cog.archive` |
| マニフェストおよびソースアーカイブの SHA-256 ダイジェストに対する Ed25519 エンベロープを署名・検証する | `CogSignature`、署名・検証ヘルパー | `core.cog.sign` |
| PubGrub の範囲代数と競合説明を用いてバージョン制約を解決する | `VersionRange`、`Term`、`PartialSolution`、`Dependency` | `core.cog.resolve` |
| コマンドラインからパッケージをビルド・テスト・公開する | ホスト `verum` CLI（[パッケージワークフロー](../tooling/cog-packages.md)） | ホストツールチェーン（`verum_cli`） |

## クイックスタート {#quick-start}

```verum
mount core.cog.manifest.{parse_text, format_text, is_valid_cog_name};

fn inspect_manifest(source: &Text) -> Result<Text, core.cog.manifest.ManifestError> {
    let manifest = parse_text(source)?;
    assert(is_valid_cog_name(&manifest.cog.name));
    format_text(&manifest)
}

fn main() {
    let toml = "[cog]\nname = \"demo_service\"\nversion = \"1.2.3\"\n";
    let rendered = inspect_manifest(&toml).unwrap();
    assert(rendered.contains(&"demo_service"));
    print("cog manifest round-trip ok\n");
}
```

## モジュール構成 {#module-layout}

| サブモジュール | 目的 |
| --- | --- |
| `core.cog`（`mod.vr`） | `manifest`、`archive`、`sign`、および `resolve` のフラットな再エクスポート |
| `core.cog.manifest` | `CogManifest` TOML / `ConfigValue` パーサー、バリデータ、およびフォーマッタ |
| `core.cog.archive` | `.vbca` ヘッダ、モジュールインデックス、ペイロード、および依存関係グラフ検査 |
| `core.cog.sign` | マニフェストとソースアーカイブの SHA-256 ダイジェストに対する Ed25519 署名エンベロープ |
| `core.cog.resolve` | PubGrub 依存関係ソルバ、バージョン範囲集合代数、および競合説明 |

## マニフェスト {#manifest}

ID テーブルは `[package]` ではなく `[cog]` であり、依存関係はパッケージ名から `DependencySpec` へのマップです。トップレベルの `build`、`publish`、または `workspace` フィールドはありません。

```verum
public type CogName is Text { is_valid_cog_name(&self) };

public type LanguageProfile is Application | Systems | Research;

public type GitRevision is Branch(Text) | Tag(Text) | Commit(Text) | Default;

public type DependencySource is
    | Registry { public registry_url: Maybe<Text> }
    | Path     { public rel_path: Text }
    | Git      { public url: Text, public revision: GitRevision }
    | Workspace;

public type DependencySpec is {
    public constraint:       Maybe<SemVerConstraint>,
    public source:           DependencySource,
    public features:         List<Text>,
    public optional:         Bool,
    public default_features: Bool,
};

public type LanguageConfig is { public profile: LanguageProfile };

public type CogIdentity is {
    public name:          CogName,
    public version:       SemVer,
    public authors:       List<Text>,
    public description:   Maybe<Text>,
    public license:       Maybe<Text>,
    public repository:    Maybe<Text>,
    public homepage:      Maybe<Text>,
    public documentation: Maybe<Text>,
    public keywords:      List<Text>,
    public categories:    List<Text>,
    public edition:       Text,
};

public type CogManifest is {
    public cog:                CogIdentity,
    public language:           LanguageConfig,
    public dependencies:       Map<Text, DependencySpec>,
    public dev_dependencies:   Map<Text, DependencySpec>,
    public build_dependencies: Map<Text, DependencySpec>,
    public features:           Map<Text, List<Text>>,
    public default_features:   List<Text>,
    public meta:               ConfigValue,
};
```

### マニフェスト関数とエラー {#manifest-functions-and-errors}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `parse_text` | `fn(source: &Text) -> Result<CogManifest, ManifestError>` | `core.configuration.toml` 経由で TOML テキストをパースし、`parse_value` に委譲 |
| `parse_value` | `fn(value: &ConfigValue) -> Result<CogManifest, ManifestError>` | 既存の `ConfigValue` テーブルを `CogManifest` にデコード |
| `format_text` | `fn(m: &CogManifest) -> Result<Text, ManifestError>` | `CogManifest` を整形済み TOML としてフォーマット（コメントは保持されない） |
| `format_value` | `fn(m: &CogManifest) -> ConfigValue` | `CogManifest` を `ConfigValue` へシリアライズ（正規のレジストリ仕様には短縮文字列形式を使用） |
| `is_valid_cog_name` | `fn(name: &Text) -> Bool` | `^(@[a-z0-9][a-z0-9-]{0,63}/)?[a-z][a-z0-9_-]{0,63}$` を明示的に検査（`parse_text` は自動実行しない） |
| `language_profile_tag` | `fn(p: &LanguageProfile) -> Text` | `"application"`、`"systems"`、または `"research"` を返す |
| `parse_language_profile` | `fn(s: &Text) -> Maybe<LanguageProfile>` | プロファイルタグをパース（`parse_value` は欠落または未知のタグをデフォルトで `LanguageProfile.Application` にする） |

| `ManifestError` バリアント | トリガ |
| --- | --- |
| `InvalidToml(Text)` | TOML 構文エラーまたはシリアライズ失敗 |
| `MissingField(Text)` | 必須テーブルまたはフィールドの欠落（`cog`、`cog.name`、`cog.version`） |
| `TypeMismatch { public field, public expected, public found }` | 値が誤った `ConfigValue` 型を持つ（`ManifestError` は `Display` および `Debug` を実装する） |
| `InvalidName(Text)` | 不正な Cog 名 |
| `InvalidVersion(Text)` | `cog.version` における `SemVer.parse` 失敗 |
| `InvalidConstraint(Text)` | 依存関係上の無効な `SemVerConstraint` |
| `InvalidLanguageProfile(Text)` | 無効な言語プロファイル |
| `InvalidDependencySource(Text)` | 不正な依存関係ソース |
| `InvalidLicense(Text)` | 無効な SPDX ライセンス式 |

パースセマンティクスに関する注記：

- `default_features` は `[features]` 内の `"default"` キーから抽出されます。
- テーブル形式の依存関係仕様では、ソースの優先順位は `path` > `git`（`branch` > `tag` > `rev` > `Default`） > `workspace = true` > `registry` です。
- ライブラリは `[dev-dependencies]` と `[build-dependencies]`（ハイフン区切り）を読み取るのに対し、[ホスト CLI マニフェスト](../reference/verum-toml.md#dependencies-devdependencies-builddependencies) はアンダースコアを使用し、依存関係ごとの registry/workspace フィールドを拒否します。ツール間を橋渡しする際は、これらを別のスキーマとして扱ってください。

ソース: [`core/cog/manifest.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/manifest.vr)。

## アーカイブ形式（`.vbca`、`core.cog.archive`） {#archive-format-vbca-core-cog-archive}

VBCA v1.0 アーカイブは、32 バイトのリトルエンディアンヘッダ、格納されたモジュールペイロード、および末尾のモジュールインデックスで構成されます。各インデックスエントリには、32 ビットの UTF-8 名前長と名前バイト列、3 つの 64 ビット符号なしフィールド（ペイロードオフセット、格納サイズ、コンテンツハッシュ — 先頭 8 バイトの BLAKE3 ダイジェストをリトルエンディアン `UInt64` として解釈したもの）、および 32 ビットの依存関係数とそれに続く 32 ビットモジュールインデックスが格納されます。古い v1.0 ライターは `index_size` を `0` にしており、その場合はインデックスが EOF まで続きます。

### 定数とフラグ {#constants-and-flags}

| 定数 | 値 | 意味 |
| --- | --- | --- |
| `ARCHIVE_MAGIC` | `[0x56, 0x42, 0x43, 0x41]` | ASCII `"VBCA"` |
| `ARCHIVE_VERSION_MAJOR` | `1` | サポートされるメジャー形式バージョン |
| `ARCHIVE_VERSION_MINOR` | `0` | サポートされるマイナー形式バージョン |
| `ARCHIVE_HEADER_SIZE` | `32` | バイト単位の固定ヘッダサイズ |
| `FLAG_IS_STDLIB` | `0x01` | 標準ライブラリアーカイブ |
| `FLAG_COMPRESSED` | `0x02` | ペイロードが圧縮フレーミングを保持 |
| `FLAG_HAS_DEBUG_INFO` | `0x04` | デバッグメタデータを含む |
| `FLAG_HAS_SOURCE_MAP` | `0x08` | ソースマップを含む |
| `FLAG_STRIP_FIELD_NAMES` | `0x10` | レコードフィールド名を削除 |
| `FLAG_STRIP_VARIANT_NAMES` | `0x20` | 直和型バリアント名を削除 |
| `FLAG_STRIP_CONSTRAINTS` | `0x40` | 制約を削除 |
| `FLAG_STRIP_PROTOCOL_DETAILS` | `0x80` | プロトコル詳細を削除 |

### 型とエラーバリアント {#types-and-error-variants}

| 型 | フィールド / メソッド |
| --- | --- |
| `ArchiveHeader` | `public magic: [Byte; 4]`、`public version_major: Int { >= 0, <= 65535 }`、`public version_minor: Int { >= 0, <= 65535 }`、`public flags: Int { >= 0, <= 4294967295 }`、`public module_count: Int { >= 0 }`、`public index_offset: Int { >= 0 }`、`public index_size: Int { >= 0 }`（`Debug`、`Eq`、`Clone`） |
| `ModuleEntry` | `public name: Text`、`public data_offset: Int { >= 0 }`、`public data_size: Int { >= 0 }`、`public content_hash: UInt64`、`public dependencies: List<Int>`（`Debug`、`Eq`、`Clone`） |
| `CogArchive` | `header(&self) -> &ArchiveHeader`、`sha256(&self) -> &Text`（アーカイブ全体の 64 文字小文字 16 進 SHA-256）（`Debug`、`Clone`） |
| `ArchiveError` | `InvalidMagic { public expected, public found }`、`UnsupportedVersion { public major, public minor }`、`TruncatedHeader { public expected, public found }`、`TruncatedIndex { public offset, public size, public total }`、`TruncatedModule { public module, public offset, public size, public total }`、`InvalidIndexEncoding(Text)`、`IoFailure(StreamError)`（`Display`、`Debug`、メソッド `io_error_kind(&self) -> Maybe<IoErrorKind>`） |

### アーカイブ関数 {#archive-functions}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `read_header` | `fn(bytes: &List<Byte>) -> Result<ArchiveHeader, ArchiveError>` | 低コストなヘッダのみの検証（マジック、バージョン、モジュール数上限） |
| `read_archive_bytes` | `fn(bytes: &List<Byte>) -> Result<CogArchive, ArchiveError>` | 完全なインデックス（UTF-8、重複名、依存関係境界、ペイロード境界）を検証し、格納ペイロードをコピーしてアーカイブの SHA-256 を計算 |
| `read_archive` | `async fn(path: &Path) -> Result<CogArchive, ArchiveError>` | `core.io.file.read_async` 経由でファイルを非同期読み取りしてデコード；I/O エラーは `ArchiveError.IoFailure` に現れる |
| `find_module` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&ModuleEntry>` | 完全修飾モジュール名による線形ルックアップ |
| `module_bytes` | `fn(archive: &CogArchive, @noescape name: &Text) -> Maybe<&List<Byte>>` | 格納済みペイロードバイト列を借用（`FLAG_COMPRESSED` が立っている場合は圧縮プレフィックスを含む） |
| `total_payload_size` | `fn(archive: &CogArchive) -> Int` | 全モジュールエントリの `data_size` を合計 |
| `dependency_graph` | `fn(archive: &CogArchive) -> Map<Text, List<Text>>` | インデックスベースの依存関係をモジュール名へ解決 |
| `topological_order` | `fn(archive: &CogArchive) -> Result<List<Text>, Text>` | 依存先優先のトポロジカルソート；循環がある場合はその循環名を挙げて `Result.Err` を返す |
| フラグヘルパー | `is_stdlib`、`is_compressed`、`has_debug_info`、`has_source_map`、`is_stripped`（`(&ArchiveHeader) -> Bool`） | `ArchiveHeader.flags` 上のビットマスク検査 |

ソース: [`core/cog/archive.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/archive.vr) および [`crates/verum_vbc/src/archive.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/archive.rs)。

## Ed25519 署名（`core.cog.sign`） {#ed25519-signing-core-cog-sign}

`core.cog.sign` は、64 バイトの連結 `SHA-256(manifest_canonical_json) || SHA-256(source_archive)` に対する単一の Ed25519 署名によってマニフェストとソースアーカイブを結び付けます。呼び出し側は正規 JSON 表現を供給する必要があり、`sign_cog` は JSON の正規化を行いません。`signed_at` タイムスタンプはエンベロープ内に格納されるメタデータであり、署名対象メッセージの一部ではありません。

### 型 {#types}

```verum
@derive(Serialize, Deserialize, Eq)
public type CogSignature is {
    public_key:      Text { self.len() == 64 },   // private; Ed25519 公開鍵 (16 進)
    signature:       Text { self.len() == 128 },  // private; Ed25519 署名 (16 進)
    manifest_sha256: Text { self.len() == 64 },   // private; 正規マニフェスト JSON の SHA-256
    source_sha256:   Text { self.len() == 64 },   // private; ソースアーカイブの SHA-256
    signed_at:       Rfc3339Time,                 // private
};
```

`CogSignature` は `Clone` も実装しており、読み取り専用アクセサ `public_key(&self) -> &Text`、`signature(&self) -> &Text`、`manifest_sha256(&self) -> &Text`、`source_sha256(&self) -> &Text`、および `signed_at(&self) -> &Rfc3339Time` を公開しています。`CogSignatureError` は `Display` および `Debug` を実装しています。

| `CogSignatureError` バリアント | 意味 |
| --- | --- |
| `InvalidPublicKey(Text)` | 16 進鍵の長さ不正または無効な 16 進文字列 |
| `InvalidSignature(Text)` | 16 進署名の長さ不正または無効な 16 進文字列 |
| `InvalidManifestHash(Text)` | 不正なマニフェストダイジェスト |
| `InvalidSourceHash(Text)` | 不正なソースダイジェスト |
| `HashMismatch { public expected, public computed }` | 再計算または供給されたダイジェストがエンベロープと一致しない |
| `SignatureFailed(Ed25519Error)` | 基盤の Ed25519 署名エラー |
| `VerificationFailed` | 暗号学的 Ed25519 検証に失敗 |
| `EncodingError(Text)` | エンベロープエンコードエラー |

### 関数 {#functions}

| 関数 | シグネチャ | 振る舞い |
| --- | --- | --- |
| `sign_cog` | `fn(seed: &Ed25519Seed, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<CogSignature, CogSignatureError>` | 両方の SHA-256 ダイジェストを計算し、64 バイト連結に署名して `now_utc()` を刻印 |
| `verify_cog` | `fn(sig: &CogSignature, manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> Result<(), CogSignatureError>` | 両ダイジェストを独立に再計算し、`HashMismatch` を検査し、16 進鍵／署名をデコードして厳格な Ed25519 検証を実行 |
| `verify_cog_precomputed_hashes` | `fn(sig: &CogSignature, manifest_sha256: &[Byte; 32], source_sha256: &[Byte; 32]) -> Result<(), CogSignatureError>` | 入力バイト列を再ハッシュせずに呼び出し側が供給した 32 バイトダイジェストに対してエンベロープを検証 |
| `signing_message` | `fn(manifest_canonical_json: &List<Byte>, source_archive: &List<Byte>) -> List<Byte>` | `sign_cog` によって署名される正確な 64 バイト連結ダイジェストペイロードを返す |

呼び出し側は、暗号学的検証とあわせて `sig.public_key()` を固定済みまたは信頼済みの発行者鍵と比較することで、発行者の信頼性を独立して確認する必要があります。これらのライブラリエンベロープは [ソース公開プロトコル](../tooling/cog-packages.md#source-archive) とは別物です。

ソース: [`core/cog/sign.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/sign.vr)。

## 依存関係解決（`core.cog.resolve`） {#dependency-resolution-core-cog-resolve}

`core.cog.resolve` は非同期の PubGrub 制約ソルバを実装しています：正規化されたバージョン範囲集合代数、正／負の項、バックジャンプを伴う競合駆動型の非整合性導出、および構造化された競合説明を提供します。

### コア型とプロトコル {#core-types-and-protocol}

| 型 | 形状 / バリアント | 役割 |
| --- | --- | --- |
| `PackageName` | `(Text)`（`Eq`、`Hash`、`Clone`、`Debug`、`Display`） | 不透明パッケージ識別子（裸の名前または `@scope/name`） |
| `Bound` | `Included(SemVer)`、`Excluded(SemVer)`、`Unbounded` | 区間端点 |
| `Interval` | `{ lo: Bound, hi: Bound }` | 単一の連続バージョン区間 |
| `VersionRange` | `{ public intervals: List<Interval> }` | 互いに素で非隣接な区間の正規ソート済みリスト |
| `Term` | `{ package: PackageName, range: VersionRange, positive: Bool }` *（プライベートフィールド）* | 正（`range` 内に含まれるべき）または負（`range` 外にあるべき）制約 |
| `Cause` | `Root`、`NoVersions { package, term }`、`DependencyOf { dependent, dependent_version }`、`Derived { left: Heap<Incompatibility>, right: Heap<Incompatibility> }` *（プライベートバリアントフィールド）* | 人間が読める競合説明のための導出木ノード |
| `Incompatibility` | `{ terms: List<Term>, cause: Shared<Cause> }` *（プライベートフィールド）* | 競合節（同時に成立し得ない項の連言） |
| `Assignment` | `Decision { package, version, level }`、`Derivation { term, level, cause: Heap<Incompatibility> }` *（プライベートバリアントフィールド）* | 部分解スタックのエントリ |
| `PartialSolution` | `{ assignments: List<Assignment>, decision_level: Int }` *（プライベートフィールド）* | ソルバの決定と単位伝播導出の実行時記録 |
| `Dependency` | `{ public package: PackageName, public constraint: VersionRange }`（`Clone`、`Eq`、`Debug`、コンストラクタ `Dependency.new(package, constraint)`） | プロバイダが返す単一の依存関係エッジ |
| `Dependencies` | `Available(List<Dependency>)`、`Unknown`、`Unavailable(Text)` | `package@version` に対するプロバイダの応答 |
| `ProviderError` | `NetworkError(Text)`、`NotFound { package }`、`Internal(Text)`（`Display`、`Debug`） | `ResolveError.Provider` 内に現れるプロバイダ失敗 |
| `DependencyProvider` | プロトコル：`async fn list_versions(&self, &PackageName) -> Result<List<SemVer>, ProviderError>`、`async fn get_dependencies(&self, &PackageName, &SemVer) -> Result<Dependencies, ProviderError>`、デフォルト `fn priority(&self, &PackageName, &VersionRange) -> Int`（`0`）、デフォルト `fn choose_version(&self, &PackageName, &List<SemVer>) -> Maybe<SemVer>`（許可される最高バージョン） | 純粋なソルバロジックとパッケージインデックス／キャッシュとの境界 |
| `Lockfile` | アクセサ `packages(&self) -> &Map<PackageName, SemVer>`、`version_of(&self, package: &PackageName) -> Maybe<SemVer>`、`len(&self) -> Int`、`is_empty(&self) -> Bool` | 解決された推移的パッケージ対バージョンのマップ（ルートを除く） |
| `ResolveError` | `NoSolution { explanation: List<Text> }`、`Provider(ProviderError)`（`Display`、`Debug`） | 充足不能な依存関係グラフまたはプロバイダ失敗 |

### 代数とソルバ関数 {#algebra-and-solver-functions}

| グループ | 関数 |
| --- | --- |
| 範囲コンストラクタ | `range_empty()`、`range_full()`、`range_exact(v)`、`range_higher_than(v)`（`>= v`）、`range_strictly_higher(v)`（`> v`）、`range_lower_than(v)`（`< v`）、`range_at_most(v)`（`<= v`）、`range_between(lo, hi)`（`[lo, hi)`）、`range_from_constraint(&c, available: List<SemVer>)` |
| 範囲述語と演算 | `range_to_text(&r)`、`range_is_empty(&r)`、`range_is_full(&r)`、`range_contains(&r, &v)`、`range_intersect(&a, &b)`、`range_union(&a, &b)`、`range_complement(&r)`、`range_subtract(&a, &b)` |
| 項 | `term_positive(pkg, r)`、`term_negative(pkg, r)`、`term_negate(&t)`、`term_satisfies(&a, &b)`、`term_intersect(&a, &b) -> Maybe<Term>`、`term_allowed(&t) -> VersionRange` |
| 非整合性 | `incompat_root(t)`、`incompat_no_versions(pkg, term)`、`incompat_dependency(dependent, dependent_version, self_term, dep_term)` |
| 部分解 | `partial_solution_empty()`、`partial_solution_decide(&mut sol, pkg, ver)`、`partial_solution_derive(&mut sol, term, cause)`、`partial_solution_backtrack(&mut sol, target_level)`、`partial_solution_term(&sol, &pkg) -> Maybe<Term>`、`partial_solution_satisfies(&sol, &t)`、`partial_solution_has_decision(&sol, &pkg)` |
| トップレベルソルバ | `public async fn resolve<P: DependencyProvider>(provider: &P, root_package: PackageName, root_version: SemVer) -> Result<Lockfile, ResolveError>` |

`range_from_constraint(&requirement, available)` はプロバイダのカタログを値で受け取り（未ソートリストや重複は正規化されます）、分岐ごとのプレリリース規則を保持しつつ、`matches_default` によって受理される個別の優先順位ごとに 1 つの単集合区間を生成します。

```verum
mount core.cog.resolve.{
    DependencyProvider, Dependency, Dependencies, Lockfile,
    PackageName, ProviderError, ResolveError,
    range_higher_than, range_contains, resolve,
};
mount core.base.semver.SemVer;

fn check_version_range() {
    let v1_0 = SemVer.parse(&"1.0.0").unwrap();
    let v1_2 = SemVer.parse(&"1.2.0").unwrap();
    let range = range_higher_than(v1_0);
    assert(range_contains(&range, &v1_2));
}
```

`Dependency` はパッケージ名と `VersionRange` のみを保持するため、フィーチャーの単一化および dev-dependency のフィルタリングはエッジを生成する前に呼び出し側が適用する必要があり、`Lockfile` はアーカイブバイト列の取得や検証を行いません。

ソース: [`core/cog/resolve.vr`](https://github.com/verum-lang/verum/blob/main/core/cog/resolve.vr)。

## ステータス {#status}

| サブモジュール | ステータス | 適合性スイート |
| --- | --- | --- |
| `core.cog`（`mod.vr`） | **partial** | —（検証済みサブモジュールのアンブレラ再エクスポート） |
| `core.cog.manifest` | **partial** | [core-tests/cog/manifest](https://github.com/verum-lang/verum/tree/main/core-tests/cog/manifest) |
| `core.cog.archive` | **regression-only** | [core-tests/cog/archive](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive) および [core-tests/cog/archive_error](https://github.com/verum-lang/verum/tree/main/core-tests/cog/archive_error) — ワイヤ定数、フラグ、および `IoFailure`/`io_error_kind` をカバー；インタプリタ上での完全な `.vbca` `read_header` デコードは別途追跡 |
| `core.cog.sign` | **partial** | [core-tests/cog/sign](https://github.com/verum-lang/verum/tree/main/core-tests/cog/sign) |
| `core.cog.resolve` | **partial** | [core-tests/cog/resolve](https://github.com/verum-lang/verum/tree/main/core-tests/cog/resolve) — `Bound`、`VersionRange`、`Term`、`Incompatibility`、`PartialSolution`、および `Dependency` をカバー；インタプリタ上での非同期 `resolve()` ループは別途追跡 |

## 統合境界 {#integration-boundaries}

`verum` CLI を操作する際は [ホストマニフェストリファレンス](../reference/verum-toml.md) と [パッケージコマンド](../tooling/cog-packages.md) を使用してください。Verum ネイティブのツール、レジストリ、またはバリデータを構築する際は `core.cog` を使用してください。個別のパーサー、アーカイブリーダー、署名ヘルパー、またはリゾルバの単体チェックがパスしても、エンドツーエンドの公開・インストール・ビルドワークフローが確立されるわけではありません。

## 関連項目 {#see-also}

- [Cog マニフェストリファレンス（`verum.toml`）](../reference/verum-toml.md) — ホスト CLI マニフェストスキーマ。
- [Cog パッケージ](../tooling/cog-packages.md) — CLI による公開およびインストールワークフロー。
- [`core.configuration`](./configuration.md) — `core.cog.manifest` が使用する `ConfigValue` および TOML アダプタ。
- [`core.security`](./security.md) — `core.cog.sign` が使用する Ed25519 プリミティブ。
- [`core.hash`](./hash.md) — `core.cog.archive` および `core.cog.sign` が使用する SHA-256 ハッシュ。
