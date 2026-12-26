---
sidebar_position: 13
title: モジュール
description: "Verum ドキュメント: モジュール。"
locale: "ja"
canonicalId: "language/modules"
canonicalSha256: "d338e9cce382e97a"
slug: "/ja/docs/language/modules"
---

# モジュール {#modules}

デフォルトでは、Verum のモジュールパスはディレクトリ構造に従います。各 `.vr` ファイルが 1 つのモジュールであり、`mod.vr` を含む各ディレクトリが 1 つのモジュールです。インポートは `mount` を用いて明示的に行います。

## ファイル = モジュール {#file-module}

```
src/
├── main.vr           // モジュール `my_cog.main`（アプリケーションのエントリ）
├── lib.vr            // モジュール `my_cog.lib`
├── util.vr           // モジュール `my_cog.util`
├── http/
│   ├── mod.vr        // モジュール `my_cog.http`
│   ├── client.vr     // モジュール `my_cog.http.client`
│   └── server.vr     // モジュール `my_cog.http.server`
```

マニフェストの cog 名が名前空間プレフィックスを提供します。ハイフンはアンダースコアになります。`mod.vr` という名前でない限り、ファイルは自身のベース名（拡張子を除いた名前）をパスに提供し、`mod.vr` の場合はそれを含むディレクトリがモジュールパスを提供します。エントリ関数は自身のファイルのモジュール内で検査され、兄弟モジュールと同じ可視性規則が適用されます。[2 ファイル構成の例を試す](/ja/docs/getting-started/project-structure#mounting-modules)。

`my_cog.http` は `src/http.vr` と `src/http/mod.vr` のどちらか一方で定義してください。両方のファイルでこのモジュールを定義すると、`verum check` と `verum run` は `E_MODULE_PATH_COLLISION` エラーを報告して停止します。定義を一つだけ残すか、もう一方を別のモジュールパスに移してください。

明示的かつ完全修飾された `module` 宣言は、そのファイルの宣言済み名前空間を提供します。エントリファイルはこの識別子をインポートおよびプロトコルコヒーレンスのために一貫して使用します。同じ宣言済みモジュール識別子の下で別の読み込み済みソースを置き換えることはできません。

ソースの型チェックは、標準ライブラリコードとプロジェクトコードの両方に対して同じ規則を使用します。`core/` 配下にファイルを配置しても（`mod.vr` を含むディレクトリを含む）、型エラーが抑制されたり、未解決のメソッドやフィールドが受理されたりすることはありません。依存関係は、その使用箇所を検査する前に宣言へ解決される必要があります。1 つのソースファイルの検査が成功しても、ライブラリ全体のアーカイブがビルドおよび検証されたことを意味するわけではありません。

## `mount` — インポート {#mount-import}

名前付き mount はモジュールから宣言を選択します。`my-project` という名前の cog では、`mount my_project.model.{read};` により、model の `read` 関数が呼び出し元から利用可能になります。関数を mount すると、そのシグネチャ内の型も保持されます。それらの型は、関数を宣言しているファイル内で（そのファイル自身の mount を含む形で）解決されます。呼び出し元の同名の型で戻り値型を置き換えることはできません。

ユーザーモジュールには、非公開の暗黙的な `mount core.prelude.*;` が付与されます。これにより、エントリファイルおよびインポートされたプロジェクトモジュールの両方で、`Result` などの名前が再エクスポートされることなく提供されます。ファイルに対して暗黙の mount を無効にするには、モジュールヘッダの直前に `@no_implicit_prelude` を配置します。

```verum
@no_implicit_prelude
module example;

fn answer() -> Int { 42 }
```

明示的な mount はそのモジュール内でも引き続き有効です。その他のライブラリアイテムについては、その宣言を所有するモジュールから mount してください。`mount core.*;` のようなグロブはルート全体のエクスポートを要求するため、コンパイル作業を大幅に増加させる可能性があります。

パッケージ化されたチェッカーは、prelude 外のいくつかの公開アーカイブ定数も解決できます。例えば、`fn main() { print(WAL_MAGIC_LE); }` は mount なしで型チェックに通ります。依存関係を明示する必要がある場合は、名前付き mount を使用してください。ファイルの mount リストだけを見ると、これらの暗黙的に利用可能な名前を見落とす可能性があります。

## 可視性 {#visibility}

ソースで定義された関連定数は、インポートや名前変更された束縛を通じても、元の宣言型と可視性を保持します。型をインポートしても、その非公開定数は公開されません。型名と同じ名前を持つローカル値は優先されます。その場合、メンバアクセスは型コンストラクタではなくその値を使用します。

[レコードの各フィールド](/ja/docs/language/types#field-visibility)には個別の可視性があります。型やモジュールの別名を使っても、ファクトリから値を受け取っても、フィールドのアクセス権は変わりません。`pub(in path)` の相対パスは、フィールドの宣言元モジュールを起点とします。

可視性修飾子は個々の宣言に適用されます。`public` と `pub` は同等の表記であり、修飾子のない宣言は非公開（private）です。文法では制限付きの公開形式である `internal`、`protected`、および明示的な `private` も受理されます。

現在のモジュールアクセスチェッカーは、エクスポートされたアイテムが到達した際に以下の規則を適用します。

| 修飾子 | モジュールアクセスチェッカーにおける規則 |
|--------|------------------------------------------|
| （なし）または `private` | 定義元モジュールのみ。 |
| `pub(super)` | 直接の親モジュールのみ。兄弟モジュールやより遠い祖先モジュールへのアクセスは許可しません。 |
| `pub(in path)` | 指定されたモジュールおよびそのサブツリー。 |
| `pub(cog)` | 同じ cog 内のモジュール。 |
| `public` または `pub` | 任意のモジュール。 |
| `internal` | 現在の実装では定義元モジュールのみ。 |
| `protected` | 現在の実装では定義元モジュールのみ。 |

**実装上の制限:** `internal` は `pub(cog)` のエイリアスではなく、独立した修飾子としてパースされます。cog 内での可視性を意図した表現ではありますが、モジュールチェッカーは `pub(cog)` と同じアクセス権を付与しません。同様に、`protected` はこのチェックを通じてサブモジュールや実装する型へのアクセスを許可しません。詳細は[可視性パーサ](https://github.com/verum-lang/verum/blob/main/crates/verum_fast_parser/src/decl.rs)、[宣言モデル](https://github.com/verum-lang/verum/blob/main/crates/verum_ast/src/decl.rs)、および [`VisibilityChecker`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/visibility.rs) を参照してください。

:::caution{title="インポートの可視性はコンパイラ経路間で均一ではありません"}

通常のソースエクスポート抽出では、制限された宣言とそのアクセスポリシーが保持されます。名前付きインポートと直接のワイルドカードインポートは、インポート側モジュールにそれらのポリシーを適用します。つまり、`public(cog)` ヘルパーはその cog 内では利用可能ですが、別の cog からはアクセスできないままとなります。1 つの公開関数をインポートしても、そのモジュールの非公開関数が呼び出し元の裸の名前（bare-name）スコープに持ち込まれることはありません。

コンパイル済みライブラリも、公称型（nominal types）および型エイリアスの宣言されたスコープを保持します。`core` 配下の兄弟モジュールは、`public(in core)` 型を修飾パスで指定したり、ローカルエイリアスとして mount したりできます。`core` 外部のモジュールがいずれかの表記を用いた場合は、可視性エラーまたはインポートエラーとなります。

コンパイラは、ソース cog の依存関係およびファイル横断モジュール登録に対して、この宣言保持型の抽出を使用します。一方で、別のプロジェクトファイル読み込み経路では、それ以外の非公開宣言をエクスポートテーブルに public として配置します。したがって、ある経路でインポートが受理されたとしても、すべてのコンパイル経路で非公開ヘルパーが隠蔽されたままであるとは限りません。これらは現在の実装上の制限です。

関連する境界は、[`extract_exports_with_policy`](https://github.com/verum-lang/verum/blob/main/crates/verum_modules/src/exports.rs)、[依存関係およびプロジェクトファイル読み込み](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/loading.rs)、および[ファイル横断登録](https://github.com/verum-lang/verum/blob/main/crates/verum_compiler/src/pipeline/cross_file.rs)です。

また、[コード生成器](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/codegen/mod.rs)には独立した名前解決フォールバックが存在します。失敗した修飾ルックアップが、代わりに裸の名前（bare name）へ束縛されることがあります。`[mount-fallback]` 警告がこの経路を識別します。この経路を通じて呼び出しが成功しても、記述されたモジュールパスやその可視性が尊重された証拠にはなりません。

:::

## プロトコルコヒーレンス {#protocol-coherence}

あらゆる `implement P for T` について、`P` または `T` の少なくとも一方は、その実装を提供する cog 内で定義されていなければなりません。これが**オーファンルール（orphan rule）**です。このルールがなければ、2 つの cog がそれぞれ `implement Display for ThirdPartyType` を提供できてしまい、下流のユーザーがどのインスタンスを呼び出すべきか曖昧になってしまいます。

Verum の `CoherenceChecker` は、`[protocols].coherence`（デフォルトは `strict`、他に `lenient` と `unchecked` を選択可能）の下でコンパイル時に 4 つの保証を検査します。

1. **オーファン（Orphan）** — 上記の `P`/`T` 同一箇所配置ルール。現在、重複しないオーファン実装はコンパイルを失敗させるのではなく `[coherence]` 警告を報告します。
2. **重複検出（Overlap detection）** — `@specialize` なしで同じ具象型に適用され得る 2 つの `implement` ブロックは、デフォルトの `strict` モードでは `error<E405>` で拒否されます（`lenient` モードでは警告に格下げされます）。
3. **特殊化検査（Specialisation checking）** — `implement<T: A> P for List<T>` とより具体的な `implement<T: A + B> P for List<T>` は整礎な階層を形成します。ダイヤモンド継承は警告されます。
4. **cog 間競合検出（Cross-cog conflict detection）** — 2 つの依存 cog がどちらも実装を提供している場合、リンカは黙ってどちらか一方を選ぶのではなく競合を報告します。

外部の型を外部のプロトコルで拡張する必要がある場合は、その型をニュータイプでラップしてください。

```verum
mount third_party.some.Foreign;
mount third_party.other.Protocol;

type MyWrapper is (Foreign);

implement Protocol for MyWrapper {
    /* ... */
}
```

## 再エクスポート {#re-exports}

```verum
public mount .self.internal.Tool;    // `Tool` をこのモジュールの API の一部にする
public mount .self.util.*;            // `util` 内の公開アイテムをすべて再エクスポートする
```

再エクスポートにより、より深い内部構造からフラットな公開 API を構築できます。

再エクスポートは、ジェネリックパラメータを含め、元の公称型の同一性を保持します。VBC（Verum バイトコード）ソースコンパイルでは、名前空間 mount または名前空間エイリアスを用いて、その公開 API を通じて公開された型を修飾できます。インポートの名前を変更しても、型が変わったり非公開宣言が公開になったりすることはありません。別のモジュールが同じ短縮名を宣言していても、欠落している、あるいは曖昧なエクスポート型は拒否されます。ライブラリメタデータは、名前付きインポート、ワイルドカードインポート、および再エクスポートチェーンを通じて、正規の宣言元モジュールを保持します。宣言を再読み込みする際は、呼び出し元で型名を解決するのではなくそれらの束縛を使用します。未解決の明示的再エクスポートを、2 つ目のワイルドカードインポート由来の同名型で置き換えることはできません。なお、上記のローダ固有の可視性制限は引き続き適用されます。

グロブは — mount されたか再エクスポートされたかにかかわらず — ターゲットの公開型、プロトコル、定数、および自由関数を運びます。

* `mount core.prelude.*` の後に `range(0, 5)` — 動作します。
* `mount core.base.iterator.*` の後に `range(0, 5)` — 動作します。
* `mount core.text.format.*` の後に `println_empty()` — 動作します。

上記で説明したローダ固有の可視性制限は引き続き適用されます。

## mount せずに名前を使用する {#using-a-name-without-mounting-it}

完全修飾パスは式であるため、スコープにまったく持ち込むことなく一度だけ名前を使用できます。

```verum
print(core.hash.crypto.sha256.OUTPUT_SIZE);   // 32
```

これは `mount` が実行するのと同じ解決処理を、その 1 回の出現に対してのみ行うものです。モジュールが読み込まれ、アイテムは mount の場合とまったく同様に解決されますが、短縮名は**その後バインドされたままになりません**。`core.a.b.NAME` を一度書いても、次の行で `NAME` が見えるようにはなりません — そのようにしたい場合は mount してください。

名前を複数回使用する場合は `mount` を優先してください。修飾形式は、1 回しか参照しないにもかかわらずファイルが実際には持っていない依存関係のように読めるインポートを強制されてしまう場面で真価を発揮します。

どちらの表記も同じモジュールを読み込み、同じ時間でコンパイルされるため、選択は可読性のみの問題です。

```verum
mount core.base.iterator.*;

fn main() {
    let r = range(0, 5);      // グロブによりスコープ内にある自由関数
    let e: Range<Int> = r;    // 同様に型
}
```

固有メソッド（`List.push` など）はモジュールレベルの名前ではなく、mount によって導入されることもありません — これらはレシーバを通じて到達します。

## モジュールレベルのアイテム {#module-level-items}

モジュールスコープでは以下のアイテムが有効です。

- `type T is ...` — 型定義。
- `fn ...` — 関数。
- `const X: T = v;` — 定数。
- `static X: T = v;` — 静的変数（`mut` には `unsafe` が必要）。
- `implement ...` — プロトコル実装。
- `module M { ... }` — インラインサブモジュール。
- `extern "C" { ... }` — FFI 宣言。
- `context ...` — コンテキスト定義。
- `mount ...` — インポート。
- `public mount ...` — 再エクスポート。

## 循環モジュール {#cyclic-modules}

循環 `mount` は許可されています — コンパイラは宣言順序の推論と遅延エラボレーションによって循環を解決します。実用上の制限として、循環する**型**定義では、無限サイズの循環を断ち切るために間接参照（`Heap<T>` または `Shared<T>`）が必要です。

```verum
type Tree is
    | Leaf
    | Node { left: Heap<Tree>, right: Heap<Tree>, value: Int };
```

循環を解決できない場合、診断には実際の依存関係グラフから導出された**解消戦略（break strategies）**の順位付きリストが含まれます。

| 戦略                | コンパイラが提案する対処法 |
|---------------------|----------------------------|
| `ExtractInterface`  | 共通のプロトコルを、双方が依存する新しいモジュールへ切り出します。 |
| `InvertDependency`  | 直接インポートする代わりに、コールバックまたはプロバイダを渡します。 |
| `LazyInit`          | 初回使用時のヘルパーへと初期化を遅延させます。 |
| `MergeModules`      | 密結合した 2 つのモジュールを 1 つに統合します。 |
| `MoveItems`         | 問題のアイテムを移動して依存エッジを断ち切ります。 |
| `RuntimeDependency` | 実行時ディスパッチ（dyn / `@injectable`）を用いて循環を受け入れます。 |

戦略はリファクタリングの複雑度に基づいて 1〜4 でランク付けされており（`MoveItems` が 1、`LazyInit` と `MergeModules` が 2、`ExtractInterface` と `InvertDependency` が 3、`RuntimeDependency` が 4）、状況に合う最もコストの低い選択肢を選べます。

## 条件付きモジュール {#conditional-modules}

モジュールは `@cfg` 属性でゲート制御できます。ローダは述語が偽と評価されるゲート付きモジュールをスキップし、パース自体を行わないため、依存関係グラフを最小限に保てます。

```verum
@cfg(feature = "gpu")
module gpu_backend;

@cfg(target_os = "linux")
module linux_specific;

@cfg(all(feature = "async", not(runtime = "embedded")))
module async_runtime;
```

これを、IFDEF スタイルのノイズなしに、オプショナルなバックエンド、プラットフォーム固有コード、およびランタイム Tier 固有実装の切り替えに使用してください。

## 言語プロファイル {#language-profiles}

各 cog は、適用される言語機能および検証のデフォルトを制約する**プロファイル（profile）**を選択します。プロファイルは `Verum.toml`（レガシーな小文字の `verum.toml` も受理）の `[language]` 配下で宣言され、cog のすべてのモジュールに伝播します。

| プロファイル  | `unsafe` | 検証デフォルト | 典型的なターゲット |
|---------------|----------|----------------|--------------------|
| `application` | デフォルトで禁止 | 実行時検査 + 篩型 | サービス、CLI ツール、アプリ |
| `systems`     | 許可     | 実行時検査 + 篩型 | アロケータ、ドライバ、エンジン |
| `research`    | デフォルトで禁止 | 形式検証が有効 | 依存型、`cubical`・`hott` を伴う証明中心コード |

ベアメタルおよびランタイムレスのターゲットは、第 4 の `[language]` プロファイル値ではなく、ターゲット／ランタイム設定および `@cfg(runtime = "embedded")` のような条件付きコンパイル属性によって個別に構成されます。

## インクリメンタル読み込みと並列読み込み {#incremental-and-parallel-loading}

モジュールローダはパース済みソースをキャッシュし、コンパイラ解析はモジュールの依存関係とアイテムハッシュを個別に追跡します。標準ライブラリのコンパイルでは、`verum stdlib precompile --threads N` で指定した境界付きワーカープールを用いて、独立したソースモジュールを検査できます。アーカイブ出力前に選択されたすべてのソースが検査に合格する必要があり、最終的な診断はソース順序を保持します。

これらは別個のステージです。並列読み込みは、すべてのコンパイラパスが並列実行されることや、一定の高速化を保証するものではありません。キャッシュ境界、ワーカー制御、およびプロファイリングについては、[インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)を参照してください。

## プライバシーはファイル単位ではなくアイテム単位 {#privacy-is-by-item-not-by-file}

`public` は宣言の意図された公開 API を示します。そのモジュールも解決され、アイテムがエクスポートテーブルに到達する必要があります。ソースインポートとプロジェクトファイル読み込みの現在の違いについては、[可視性の制限](#visibility)を参照してください。修飾子単独では、すべての修飾アクセスパスが同じ境界を強制することを保証しません。

## `cog` — パッケージ {#cog-the-package}

cog は配布の単位です。cog は `Verum.toml`（レガシーな小文字の `verum.toml` も受理）に記述されます。詳細は **[Cog パッケージ](/ja/docs/tooling/cog-packages)** および **[verum.toml リファレンス](/ja/docs/reference/verum-toml)** を参照してください。

修飾パスでは、`cog` は現在のパッケージのルートから始まります。例えば、`cog.api` はその `api` アイテムを指します。値式における裸の `cog` はその名前のローカル束縛を読み取るため、`&cog` はそれを借用します。同じ区別は、裸の `super` と親モジュールから始まるパス（`super.api` など）にも当てはまります。

## 予約済みモジュール名 {#reserved-module-names}

- `core` — 組み込みの標準ライブラリ。
- `std` — コンパイル時における `core` のエイリアス。
- `meta` — コンパイル時標準ライブラリ。
- `intrinsics` — コンパイラ組み込み関数（intrinsics）。

これらの名前はシャドウイングできません。

## シャドウイングと非推奨の警告 {#shadowing-and-deprecation-warnings}

| コード | 意味 |
|--------|------|
| W001 | `PreludeShadowing` — ローカル宣言が同名の prelude アイテムをシャドウイングしている |
| W002 | `UnusedImport` — インポートによって使用されるものが何もない |
| W003 | `GlobImportShadowing` — 2 つのグロブ mount から同じ名前が到達している |
| W004 | `DeprecatedItem` — インポートされたアイテムに `@deprecated` が付いている |
| W005 | `SelfShadowing` — 定義が外側スコープの同名定義をシャドウイングしている |
| W006 | `ModuleNameCollision` — 1 つのモジュール名がファイルとインラインの両方で宣言されている |

各コードは、対象のモジュールまたはアイテムに `@allow(W0NN)` を付けることで個別に抑制できます。

## 関連項目 {#see-also}

- **[ツール → cog パッケージ](/ja/docs/tooling/cog-packages)** — モジュールが配布単位にどのように対応付けられるか。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — プロファイル宣言、フィーチャーゲート、依存関係構文。
- **[アーキテクチャ → インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** — キャッシュおよび並列読み込みの機構。
- **[クックブック → 検証の追加](/ja/docs/cookbook/adding-verification)** — モジュール横断の篩契約。
