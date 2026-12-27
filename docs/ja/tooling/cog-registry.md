---
sidebar_position: 21
title: ローカル cog マニフェストレジストリ
description: "Verum ドキュメント：ローカル cog マニフェストレジストリ。"
locale: "ja"
canonicalId: "tooling/cog-registry"
canonicalSha256: "3cb99af0238db98d"
slug: "/ja/docs/tooling/cog-registry"
---

# ローカル cog マニフェストレジストリ {#local-cog-manifest-registry}

`verum cog-registry` は、検証済み数学コンテンツ向けの JSON マニフェストをローカルディレクトリに保存および検索します。
各マニフェストには、cog の情報、宣言された依存関係、再現性エンベロープ、アテステーション（証明記録）、および発見用タグが記述されます。

ネットワークレジストリへのソースパッケージ公開およびプロジェクト依存関係の管理には、
[cog パッケージコマンド](/ja/docs/tooling/cog-packages) を使用してください。
ローカルマニフェストカタログは独自の JSON フォーマットとストレージを持ちます。ソースアーカイブのアップロード、
依存関係のインストール、および依存閉包の検証は行いません。

## クイックスタート {#quick-start}

公開された cog バージョンを `core.base.semver.SemVer` の順序比較で比較し、
マイナーアップグレード間の互換性を検証します：

```verum
mount core.base.semver.{SemVer};

fn main() {
    let min_v = SemVer.parse(&"1.2.0").unwrap();
    let cur_v = SemVer.parse(&"1.5.0").unwrap();
    assert(cur_v >= min_v);
    assert_eq(cur_v.major, min_v.major);
    print(f"cog-registry ok: {cur_v} >= {min_v}");
}
```

## コマンドが検証する内容 {#what-the-commands-verify}

`publish` および `verify` は、エンベロープに記録されたチェーンハッシュを 3 つの構成ハッシュ文字列から
再計算できることを確認します。ソースファイル、ビルド環境、またはコンパイル済み成果物からそれらの構成ハッシュを
再計算することはありません。したがって、整合したエンベロープは保存された値同士の内部的な関係を確立するものであり、
再現性や数学的正当性を確立するものではありません。

アテステーションは提供されたメタデータとしてそのまま保存されます。CLI はアテステーション種別による報告やフィルタリングは
できますが、署名者の認証、Ed25519 署名の検証、証明チェックの実行、または証明書のリプレイは行いません。
アテステーションをまったく持たないマニフェストでも `publish` と `verify` の両方を通過できます。

## コマンドとストレージ {#commands-and-storage}

すべてのサブコマンドは `--output plain|json|markdown` を受け付けます（デフォルトは `plain`）。
以下はコマンド構文です（角括弧内の引数は省略可能）：

```text
verum cog-registry publish --manifest FILE
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry lookup --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry search [--name SUBSTRING] [--paper-doi DOI]
  [--framework TAG] [--theorem NAME] [--require-attestation KIND]
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry verify --name NAME --version VERSION
  [--root DIR] [--registry-id ID] [--output FORMAT]

verum cog-registry consensus --name NAME --version VERSION
  --mirror DIR [--mirror DIR ...] [--output FORMAT]

verum cog-registry seed-demo [--output FORMAT]
```

`--root` はファイルシステム上のディレクトリを選択します。省略した場合、CLI は現在のディレクトリおよびその親ディレクトリから
`Verum.toml`（レガシーな `verum.toml` も許容）を探索し、`<project>/target/.verum_cache/cog-registry` を使用します。
プロジェクト外では明示的にルートを指定してください。ルートを開く際、存在しないディレクトリは（`lookup` や `mirror` コマンドを含め）
自動的に作成されます。

`--registry-id` のデフォルトは `local` です。これはローカルレジストリのラベル付けを行うものであり、ネットワークサービスの選択、
公開者の認証、またはストレージパスの変更を行うものではありません。マニフェストは `<root>/<sanitized-name>/<version>.json` に保存され、ASCII 英数字・`.`・`-`・`_` 以外の文字は `_` に置換されます。

`--version` には `major.minor.patch` と任意の空でない `-prerelease` 接尾辞を指定します。3 つの数値要素は
符号なし 32 ビット整数に収まる必要があります。これらのコマンドは依存関係バージョン範囲ではなく厳密なバージョンを受け付けます。

### `publish` {#publish}

`CogManifest` JSON ファイルを読み込み、選択したルート配下に保存します：

```bash
verum cog-registry publish --manifest cog.json --root ./manifest-registry
```

このコマンドは不整合なエンベロープを拒否します。同じストレージパスに既存のマニフェストが見つかった場合、
異なるチェーンハッシュであれば `VersionConflict` と非ゼロ終了コードを生成します。同じチェーンハッシュであれば
ノーオペレーション（no-op）として受理され、保存されているマニフェスト（説明、タグ、アテステーションを含む）は変更されずに残ります。

この比較は記録されたエンベロープハッシュのみを対象とします。ソースアーカイブの比較やマニフェスト全体のハッシュ計算は行わず、
JSON ファイルはディスク上で通常の編集可能なファイルのまま維持されます。`publish` は宣言された依存関係の解決や検証を行いません。

### `lookup` {#lookup}

厳密な名前とバージョンを指定してマニフェストを読み取ります：

```bash
verum cog-registry lookup --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

エントリの欠落、読み取り不能なファイル、または無効な JSON の場合は非ゼロ終了コードを返します。
成功時の JSON 出力は、`publish --manifest` にそのまま渡せる裸のマニフェストではなく、`"kind": "Found"` と
ネストされた `"manifest"` を持つ検索結果オブジェクトです。`lookup` は有効なエンベロープを要求せず、保存された名前やバージョンが
要求パスと一致するかも確認しません。

### `search` {#search}

任意のフィルタを組み合わせて検索します。指定したすべてのフィルタに一致する必要があります：

| オプション | 一致条件 |
|---|---|
| `--name` | マニフェスト名の大文字・小文字を区別する部分文字列 |
| `--paper-doi` | `tags.paper_doi` 内の厳密一致エントリ |
| `--framework` | `tags.framework_lineage` 内の厳密一致エントリ |
| `--theorem` | `tags.theorem_catalogue` 内の厳密一致エントリ |
| `--require-attestation` | 指定したアテステーション種別の存在 |

```bash
verum cog-registry search --name math --require-attestation verified_ci \
  --root ./manifest-registry
```

フィルタを指定しない場合、`search` は読み取り可能なマニフェストを一覧表示します。読み取り不能または不正な形式のエントリは
スキップされます。`search` は探索操作であり、一致してもエンベロープの有効性やアテステーションの真実性を確立するものではありません。

### `verify` {#verify}

チェーンハッシュを再計算し、どのアテステーション種別が存在するかを報告します：

```bash
verum cog-registry verify --name math.algebra --version 1.2.3 \
  --root ./manifest-registry --output json
```

ルックアップに失敗した場合やエンベロープに不整合がある場合、このコマンドは失敗します。アテステーションが欠落していても
失敗にはなりません。JSON の `attestations` の値は存在を示す真偽値であり、署名検証や証明チェックの結果ではありません。

### `consensus` {#consensus}

複数のローカルディレクトリルート間で記録されたチェーンハッシュを比較します。少なくとも 1 つの `--mirror` を指定してください
（各値は URL ではなくファイルシステムパスです）：

```bash
verum cog-registry consensus --name math.algebra --version 1.2.3 \
  --mirror ./mirror-a --mirror ./mirror-b --output json
```

CLI はライブラリのデフォルトポリシーを使用しており、`Found` として返されたマニフェストのみを比較します。その結果の境界は次のとおりです：

| ミラーのルックアップ結果 | `consensus` | `agreed_chain_hash` |
|---|---|---|
| 見つかったすべてのマニフェストが同じチェーンハッシュを持つ | `true` | そのハッシュ |
| 見つかったマニフェストが異なるチェーンハッシュを持つ | `false` | `null` |
| どのミラーにもマニフェストが見つからない | `true` | `null` |

`NotFound` およびミラー単位のルックアップエラーは、見つかったマニフェスト間の合意を妨げません。開けないルートがある場合は
比較前にコマンドが失敗します。`consensus` が false の場合、コマンドは非ゼロ終了コードを返しますが、すべてが見つからない場合でも
終了ステータスは成功になり得ます。出力を利用可能の証拠として扱う前に、`per_mirror` を確認して期待される `Found` 結果が得られているか
確かめてください。

この比較では、エンベロープの有効性、保存された名前・バージョンの同一性、署名、または最小成功ミラー数はチェックされません。
ハッシュの一致のみでは、すべてのミラーにパッケージが存在することやその内容が信頼できることは確立されません。
クォーラム（定足数）や信頼された公開者鍵を指定する CLI フラグはありません。

### `seed-demo` {#seed-demo}

```bash
verum cog-registry seed-demo --output json
```

メモリ上でサンプルを作成し、そのルックアップ結果を出力します。ローカルレジストリルートには何も書き込まれません。
このサンプルは合成データとプレースホルダのアテステーションデータを使用しており、メタデータのデモンストレーション用です。
`lookup` と同様に、JSON は `Found` 結果の内部にマニフェストをラップします。

## 再現性エンベロープ {#reproducibility-envelope}

作成者は `input_hash`、`build_env_hash`、`output_hash` が表すバイト列を提供します。これらのフィールドはそれぞれ入力、
ビルド環境、出力を記述することを意図しています。ライブラリの `CogReproEnvelope::compute` ヘルパーは、渡された各バイト列を
BLAKE3 でハッシュ化し、小文字の 16 進文字列としてエンコードします。ファイルの探索やツールチェーン記録の組み立ては行いません。

チェーンハッシュは、改行文字を区切りとして末尾に改行を置かずに連結した UTF-8 構成文字列に対して計算されます：

```text
chain_hash = hex(BLAKE3(
  UTF8(input_hash) || "\n" || UTF8(build_env_hash) || "\n" || UTF8(output_hash)
))
```

CLI のエンベロープ検査は、この数式をマニフェスト内の文字列に適用します。文字列の 16 進形式を個別に検証したり、
元のバイト列を再計算したりはしません。依存関係やアテステーションを含む他のマニフェストフィールドは、この数式には直接含まれません。

## マニフェスト JSON {#manifest-json}

以下はマニフェストの構造であり、ハッシュや署名は説明用のプレースホルダです。`publish` で使用する前に、
実際のコンテンツに対して生成した値に置き換えてください。

```json
{
  "name": "math.algebra",
  "version": { "major": 1, "minor": 2, "patch": 3, "prerelease": null },
  "description": "Commutative ring algebra",
  "authors": ["maintainer@example.org"],
  "license": "Apache-2.0",
  "dependencies": [
    { "name": "core.proof", "version_constraint": ">=1.0,<2.0" }
  ],
  "envelope": {
    "input_hash": "<input hash>",
    "build_env_hash": "<build environment hash>",
    "output_hash": "<output hash>",
    "chain_hash": "<chain hash derived with newline separators>"
  },
  "attestations": [
    {
      "kind": "verified_ci",
      "signer": "ci@example.org",
      "signature": "<hex Ed25519 signature>",
      "timestamp": 1714478400
    }
  ],
  "tags": {
    "paper_doi": [],
    "framework_lineage": [],
    "theorem_catalogue": ["ring_identity"]
  },
  "published_at": 1714478400
}
```

タイムスタンプはマニフェストで指定された Unix 秒です。依存関係制約は単なる保存文字列であり、このコマンド群のいずれも
制約の解決、依存関係の走査、または依存閉包の検査を行いません。

### アテステーション種別 {#attestation-kinds}

受け入れられる種別名は、公開者が宣言した証拠のカテゴリを表します：

| 種別 | 宣言された証拠カテゴリ |
|---|---|
| `verified_ci` | CI における検証 |
| `honesty` | 証明の誠実性監査 |
| `coord` | 検証・フレームワーク注釈の整合性 |
| `cross_format` | クロスフォーマット検証またはエクスポート検査 |
| `framework_soundness` | フレームワークの健全性監査 |

種別、署名者ラベル、署名、およびタイムスタンプは保存された値に過ぎません。これらのレコードを公開しても、
記載された監査が実行されるわけではありません。`--require-attestation` 検索フィルタは種別名のみを確認します。

Rust ライブラリを統合する呼び出し元向けには、明示的に渡された鍵による Ed25519 操作を提供する
`sign_attestation` および `verify_attestation` が用意されています。また、`MultiMirrorClient::lookup_with_consensus_policy` は
明示的なクォーラム、アイデンティティ、およびアテステーション鍵の要件を受け付けます。これらは別個のライブラリ API であり、
上記の CLI コマンドではこれらのチェックは有効化されません。

## 関連ツールと実装 {#related-tools-and-implementation}

- [Cog パッケージ](/ja/docs/tooling/cog-packages) では、ソースパッケージコマンドとプロジェクト依存関係について説明しています。
- [SMT 証明書の検査](/ja/docs/tooling/cert-replay) では、別個の証明書検査ツールについて説明しています。ローカルマニフェストカタログはそれらを呼び出しません。
- [CLI ハンドラ](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/commands/cog_registry.rs) が
  コマンドの検証、出力、および終了動作を定義しています。
- [レジストリライブラリ](https://github.com/verum-lang/verum/blob/main/crates/verum_verification/src/cog_registry.rs) が
  `CogManifest`、エンベロープ計算、ローカルストレージ、およびミラーポリシーを定義しています。
