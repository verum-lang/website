---
sidebar_position: 3
title: Cog パッケージ
description: "Verum ドキュメント：Cog パッケージ。"
locale: "ja"
canonicalId: "tooling/cog-packages"
canonicalSha256: "c1f8985cd603dcea"
slug: "/ja/docs/tooling/cog-packages"
---

# Cog パッケージ {#cog-packages}

**cog** は Verum におけるパッケージ配布の単位です。パッケージ CLI は、設定された HTTP レジストリへ
ソースアーカイブとメタデータを公開します。コンパイル済み `.vbca` アーカイブには別の
[プリコンパイルワークフロー](/ja/docs/reference/cli-commands#verum-cog-precompile) が用意されています。

リファレンスレジストリはベアラ認証、アーカイブ受け入れ検査、および不変（イミュータブル）なリリース記録を実装しています。
運用者はデフォルトのファイルシステムストアを使用するか、PostgreSQL を選択できます。
ローカルで cog を検証するには `verum package publish --dry-run` を実行してください。

古い標準ライブラリアーカイブでビルドされた macOS 版インタプリタは、TCP ポートをバインドして接続を受け入れても
HTTP レスポンスを返さないことがあります。セルフホスト型インスタンスへパッケージをアップロードする前に、
未認証で `GET /api/v1/cogs/publish` を送信してください。正常に動作する公開ルートは
`Allow: POST` 付きで `405 Method Not Allowed` を返します。これにより HTTP ルートを確認できます。
永続化を確認するには、テスト用レジストリへ公開し、同じストアで再起動したあと、名前とバージョンでリリースを取得してください。

PostgreSQL を使用する場合は、2 つのレジストリスキーママイグレーションを順番に適用し、ランタイムロールに
`public.verum_publications` に対する `SELECT` と `INSERT` 権限を付与して、`VERUM_REGISTRY_STORAGE=postgres` を設定してください。
プロジェクションマイグレーションは既存のレコードが入ったレガシーテーブルを拒否し、欠落しているリリースメタデータを勝手に補完しません。

アダプタは完全なレコードと、その名前・バージョン・インデックスプロジェクションを 1 回の insert で保存します。
同一のリトライは元のバイト列およびプロジェクションと一致している必要があり、同じ座標に異なる内容を送ると競合（コンフリクト）が返ります。
PostgreSQL レベルのチェックでは、並行書き込み、ロールバック、および異常終了後のリカバリを検証しています。
再構築された Verum アダプタおよび公開からインストールまでの HTTP エンドツーエンドワークフローについては、
引き続き統合検証が必要です。[レジストリ設定とテストコマンド](https://github.com/verum-lang/registry/blob/main/README.md) を参照してください。

## クイックスタート {#quick-start}

`Verum.toml` で宣言されたバージョン文字列に一致するセマンティックパッケージバージョンを、
`core.base.semver.SemVer` を使って解析・検査します：

```verum
mount core.base.semver.{SemVer};

fn main() {
    let v = SemVer.parse(&"1.4.2").unwrap();
    assert_eq(v.major, 1);
    assert_eq(v.minor, 4);
    assert_eq(v.patch, 2);
    print(f"cog-packages ok: {v}");
}
```

## レジストリの設定 {#configure-a-registry}

プロジェクトの `Verum.toml` でレジストリのベース URL を明示的に設定します：

```toml
[registry]
index = "https://registry.example.com"
```

例の URL はご自身のレジストリのアドレスに置き換えてください。フィールド名は `index` ですが、
これはベース URL です。パッケージ操作はこの URL の末尾に `/api/v1` と各エンドポイントを付加します。
`index` に `/api/v1` を含めないでください。

`verum package publish`、`search`、`install` はこの設定を使用します。プロジェクトマニフェストが無効な場合、
暗黙的に別のレジストリへフォールバックすることはなくエラーになります。明示的な設定がない場合、
マニフェスト付きの操作とプロジェクト外での操作はともに同じデフォルトベース `https://vcogs.io` を使用します。
セルフホスト型レジストリを使用する場合は URL を設定してください。デフォルトアドレスが選択されることは、
サービスの可用性を保証するものではありません。

[ローカル cog レジストリ](/ja/docs/tooling/cog-registry) は検証マニフェスト用の別個のカタログであり、
独自の `verum cog-registry` コマンド群を持ちます。

## 公開 {#publishing}

cog プロジェクトのディレクトリから次のコマンドを実行します：

```bash
verum package publish --dry-run
verum package publish
```

ドライラン（`--dry-run`）はマニフェストと公開用依存関係を検証し、ソースアーカイブを作成して
SHA-256 ダイジェストを計算し、公開メタデータとサイズ制限をチェックします。アップロードや認証トークンは不要です。
検証後に一時アーカイブは削除されます。

アーカイブ作成時には、tar ストリームの完了、gzip ストリームの完了、および最終出力のフラッシュが検証されます。
これらの段階のいずれかでエラーが発生すると、ドライラン中を含め、アップロード前にコマンドが失敗します。

実際のアップロードでは `VERUM_REGISTRY_TOKEN` または認証情報ファイル
（`<config_dir>/verum/credentials` 内の `token = "..."` 行）を読み込み、
ベアラ認証付きのリクエストを送信します。トークンはシェルまたは CI のシークレット設定から渡してください。
CLI に `login` サブコマンドはありません。

未コミットの変更がある Git 作業ツリーからの公開は、`--allow-dirty` を指定しない限り拒否されます。
ドライランはダーティな作業ツリーでも許可されます。コンパイル、テスト、リント、および以前のリリースとの互換性チェックは
別個の確認事項であり、`publish` コマンドはそれらを実行しません。

クライアントは、リクエストと一致する名前・バージョン・アーカイブチェックサムを含む JSON レシートを
レジストリが返した場合にのみ成功とみなします。公開時のリダイレクトは拒否されます。一致するレシートは
それらのバイト列と座標を受領したことを確認するものであり、ソースの正当性を保証したり、永続ストレージへの保存を
証明したりするものではありません。

### 受け入れと不変リリース {#admission-and-immutable-releases}

リファレンス公開実装は、リリースを書き込む前にアーカイブダイジェスト、完全な gzip / tar ストリーム、
リソース制限、安全な相対パス、およびルート `Verum.toml` と送信されたソースメタデータの一致を検査します。
アーカイブ内のパスは ASCII 大文字・小文字の折りたたみ（case folding）後も一意でなければなりません。
たとえば、`Verum.toml` と `verum.toml` を同じアーカイブに含めることはできません。通常ファイルとディレクトリが
同じパスを占めることもできず、子エントリが親ディレクトリを暗黙的に要求する場合も同様です。
レジストリはリンク、不完全なストリーム、および不一致のメタデータも拒否します。

1 つの不変レコードには、正確なアーカイブ、完全なメタデータ、認証された公開者および権限（authority）、
サーバータイムスタンプが保存されます。ファイルとディレクトリの同期後に成功レシートが返されます。
同じ公開者と権限による同一内容のリトライでは、認証情報のローテーションや再起動の後であっても、元のレコードと
タイムスタンプが維持されます。同じ名前とバージョンに対して、異なるメタデータ、アーカイブバイト列、公開者、
または権限で 2 度目の有効な公開を行うと競合エラーとなります。読み取り不能または破損した保存レコードは
エラーとなり、未存在のリリースとして扱われることはありません。

### ソースアーカイブ {#source-archive}

パッケージコマンドは以下を含む gzip 圧縮 tar アーカイブを作成します：

```text
Verum.toml
src/               # ソースディレクトリが存在する場合のファイル群
README.md          # 存在する場合は最初に見つかった README バリアント
LICENSE            # 存在する場合は最初に見つかった LICENSE バリアント
```

レガシーな小文字ファイル名を使用しているプロジェクトを含め、マニフェストのエントリ名は常に `Verum.toml` です。
`src/` 内またはアーカイブ対象ルートエントリにおけるシンボリックリンクおよび通常ファイル以外のエントリは拒否されます。
コンパイル済みバイトコード、生成された API ドキュメント、および証明証明書はこのコマンドでは生成されません。

公開メタデータには、識別情報、記述フィールド、依存関係、フィーチャー、および正確なアーカイブバイト列の
SHA-256 チェックサムが含まれます。デフォルトのクライアント制限は、シリアライズ済みメタデータが 256 KiB、
アーカイブデータが 64 MiB です。

ソース公開は署名、証明、プロファイル、IPFS、または派生成果物のクレームを受け付けません。それでもパッケージコマンドは
既存の署名鍵を自動的に検出するため、鍵が署名を生成すると公開およびドライランはサポート外のクレーム（unsupported-claims）
エラーで失敗します。署名付き公開にはさらなる統合が必要です。

## 依存関係 {#dependencies}

`[dependencies]` のエントリにはバージョン要件または詳細な宣言を指定できます：

```toml
[dependencies]
codec = "^1.4"
transport = { version = "2.0", features = ["tls"], optional = true, default-features = false }
```

公開メタデータは通常の `[dependencies]` テーブルを射影します。開発用およびビルド用の依存関係テーブルは
アーカイブされたマニフェスト内に残りますが、それらの公開時検証および利用側の処理はまだ統合されていません。
公開処理では `features`、`optional`、`default-features`（明示的な空リストや `false` 値を含む）が保持されます。
マニフェストでは `default_features` も受け付けられます。公開される詳細な依存関係には明示的で有効なバージョン要件が
必須です。明示的な `"*"` は許可されますが、バージョンが欠落している場合はエラーとなります。

[公開時のバージョン要件](/ja/docs/reference/verum-toml#version-requirements)は [`parse_cargo`](/ja/docs/stdlib/base#version-requirements) で検証します。`parse` の拡張構文では、公開時に使えない式も受け付けます。構文を解析するだけでは、依存関係の解決やインストールは行われません。

開発用にはローカルパスおよび Git ソースを宣言できます：

```toml
[dependencies]
utils = { path = "../utils" }
parser = { git = "https://example.com/team/parser.git", rev = "release-branch" }
```

ソース公開フォーマットは `path`、`git`、`branch`、`tag`、または `rev` を表現できません。これらを含む依存関係は、
バージョンが併記されていても公開時に拒否されます。公開前に開発用ソースを明示的にレジストリ依存関係へ
置き換えてください。パスからバージョンへの自動書き換えは行われません。

詳細な依存関係に未知のフィールドがあるとマニフェスト読み込み時にエラーとなります。`ipfs`、`registry`、
`package`、`workspace` などのフィールドは CLI の依存関係スキーマでは受け付けられません。

公開メタデータにフィーチャー宣言を保持することは、利用側で完全なフィーチャー有効化が行われることを確立するものではありません。
オプショナル依存関係、デフォルトフィーチャー、および推移的なフィーチャー統合には、依然としてエンドツーエンドの統合が必要です。
プロジェクトスキーマについては [マニフェストリファレンス](/ja/docs/reference/verum-toml#dependencies-devdependencies-builddependencies) を参照してください。

## 検索とインストール {#search-and-install}

```bash
verum package search codec --limit 10
verum package install codec --version 1.4.2
```

`--version` には正確なバージョンを指定してください。引数はバージョン要件としてパースされますが、
このコマンドは渡されたテキストをそのままバージョンエンドポイントへ送信するため、範囲指定から一致するリリースを
選択することはしません。フラグを省略するとレジストリの最新バージョン（latest-version）エンドポイントが使用されます。

インストール処理では設定されたレジストリからメタデータとアーカイブを取得し、アーカイブのチェックサムを検査し、
メタデータに署名が含まれる場合は署名を検証します。その後、プロジェクトの依存関係とロックファイルを更新します。
アーカイブキャッシュは OS のキャッシュディレクトリ配下の `verum/cogs` に置かれます。

要求された 1 つのパッケージをインストールしただけでは、推移的な依存閉包が解決・検証されたことにはなりません。
依存関係を変更した後はプロジェクトのビルドとテストを実行してください。ダウンロードの成功のみをもってビルド受入とみなしてはなりません。

## 信頼モデル {#trust-model}

チェックサムの比較は、取得したメタデータとの一致を確認するものです。公開者を独立して認証するものではありません。
メタデータに署名が含まれている場合の署名検証も、どの公開者鍵を信頼するかを決定することとは別個の問題です。
信頼された公開者や指定された検証レベルを必須とするパッケージオプションはありません。

アーカイブをダウンロードする前に、インストール処理は選択された cog とバージョンに対する脆弱性レポートを
設定されたレジストリへ要求します。HTTP レスポンスの失敗、トランスポート障害、不正な形式のレポート、または
異なる cog やバージョンを指すレポートが返された場合、インストールは停止します。これらの失敗はアーカイブの
ダウンロードやキャッシュの前、およびプロジェクトマニフェストやロックファイル変更の前に発生します。

アドバイザリを含む有効なレポートが返された場合は警告を出力してインストールを続行します。「No known vulnerabilities」
（既知の脆弱性なし）が出力されるのは、空の一致する有効なレポートを含む成功レスポンスの場合のみです。これは
レジストリが返したレポート内容を説明するものであり、パッケージが安全であることを確立するものではありません。

レポートの検証については [`check_vulnerabilities`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/client.rs) を、
インストールシーケンスについては [`install_from_registry`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs) を参照してください。

## 依存関係の管理 {#dependency-management}

```bash
verum deps add codec --version 1.4.2
verum deps remove codec
verum deps update
verum deps list --tree
verum tree --duplicates --depth 3
```

`deps add` は `--version`（省略時は `"*"` が既定値）および `[dependencies]` の代わりに
`[dev_dependencies]` または `[build_dependencies]` を選択する `--dev` / `--build` を受け付けます。
`deps remove` は `--dev` または `--build` 指定時は選択されたテーブルのみから削除し、
いずれも指定しない場合は 3 つのテーブルすべてから削除します。`deps list` は `[dependencies]` と
`[dev_dependencies]` を出力します（`[build_dependencies]` は対象外）。`deps update` は
`[dependencies]` に対して動作し、オプションで 1 つのパッケージ名を受け付けます。
これらのコマンドには `--require-verification` フラグはありません。

`deps update` には成功するバージョンインデックスレスポンスが必須です。ネットワークや HTTP の失敗、
不正な形式のレスポンス、およびヤンク（yank）されていない一致バージョンの欠如はエラーであり、依存関係が最新であることを
示すものではありません。レジストリの読み取りと解決はコマンドがマニフェストやロックファイルを書き換える前に完了するため、
この段階で失敗しても両ファイルは変更されません。

クライアントは `GET /api/v1/cogs/{name}/index` をリクエストし、設定されたベースパスプレフィックスを保持して
cog 名を単一のパスセグメントとしてエンコードします。HTTP `200`、一致するパッケージ識別子、有効な厳密バージョンと
SHA-256 チェックサム、および完全なフィーチャーとヤンクフィールドが要求されます。重複したバージョンや JSON キー、
部分的なレスポンス、リダイレクトはエラーとなります。レスポンス全体は 1 MiB および 1024 バージョンまでに制限されており、
いずれかを超過すると切り詰められたバージョン集合を返すのではなく失敗します。

リファレンスサーバーはまだ `deps update` が必要とするバージョンインデックスエンドポイントを提供していません。
不変リリースを公開できたとしても、それ自体で依存関係の更新機能が利用可能であることを示すものではありません。

## ワークスペース公開 {#workspace-publishing}

```bash
verum workspace list
verum workspace add path/to/member
verum workspace remove member-name
verum workspace exec -- verum package publish --dry-run
```

これらのコマンドはワークスペースルートから実行してください。正規ファイルである `Verum.toml` を優先して選択し、
存在しない場合にのみレガシーな `verum.toml` へフォールバックします。有効なレガシーファイルが存在していても、
正規マニフェストが無効であればエラーとなります。`workspace add` はパスを追加する前にメンバーを検証し、
`workspace remove` はメンバーのパスまたはパッケージ名を受け付けます。どちらも選択されたワークスペースマニフェストへ
メンバーシップの変更を永続化します。

`workspace exec` は指定されたコマンドを各宣言済みメンバーのディレクトリで順次実行します。メンバーマニフェストの欠落や無効、
コマンドの起動失敗、または子プロセスの非ゼロ終了があると、コマンド全体が失敗します。それでも他のメンバーは試行されるため、
失敗した呼び出しであっても一部のメンバーで作業が完了している場合があります。

`package publish` の各呼び出しは独自のマニフェストおよび依存関係チェックを適用します。メンバー間の依存関係を
書き換えたり、アトミックなマルチパッケージリリースを提供したりすることはありません。

## 実装リファレンス {#implementation-references}

実行可能ファイルのディスパッチは
[`PackageCommands` と `WorkspaceCommands`](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/main.rs) にあります。
[パッケージハンドラ](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/cog.rs) がアーカイブ作成とインストールを担当し、
[公開依存関係の射影](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_dependencies.rs)、
[リクエストエンコード](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication.rs)、
および [レシート検査](https://github.com/verum-lang/verum/blob/main/crates/verum_cli/src/registry/publication_receipt.rs) が
クライアント側の受け入れ境界を定義しています。

## 関連項目 {#see-also}

- [ビルドシステム](/ja/docs/tooling/build-system)
- [マニフェストリファレンス](/ja/docs/reference/verum-toml)
- [Cog ライブラリ API](/ja/docs/stdlib/cog)
- [VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode)
