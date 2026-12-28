---
sidebar_position: 21
title: "標準ライブラリリングアーキテクチャ"
description: "Verum core/ の 9 層非巡回依存アーキテクチャ、凝集リング、ランタイムプロファイル、および事前コンパイル済み .vbca アーカイブ。"
locale: "ja"
canonicalId: "architecture/stdlib-ring-architecture"
canonicalSha256: "fbbc4570f58539b7"
slug: "/ja/docs/architecture/stdlib-ring-architecture"
---

# 標準ライブラリリングアーキテクチャ {#standard-library-ring-architecture}

Verum の標準ライブラリは単一の階層ツリーである `core/` に配置されており、`core/rings.toml` に定義された機械検証済みの依存則によって統制されています。また、組み込みバイトコードアーカイブ（`runtime.vbca`）として事前コンパイルされ、オンデマンド読み込みされるメタデータサイドカー（`runtime.core_metadata`）とともにパッケージ化されます。

`core/` 内のすべてのモジュールは、リング `0` の言語プリミティブ語彙からリング `5.5` のリモートサービス統合クライアントに至るまで、**9 つの順序付きリング**のいずれかに属します。統制する法則は単純です。

> **リング `N` のモジュールは、リング `< N` にのみ依存するか、あるいはリング `N` 内で非巡回的に依存できます。上向きの依存エッジは決して存在せず、明示的に宣言された凝集リング以外ではリング内循環も禁止されます。**

```verum
// 明示的な選択的マウントにより、低位リングの依存関係を誠実に保ちます：
// リング 2 のアンブレラではなく定義元のサブモジュールをマウントすることで、リング 0 を直接対象にします。
mount core.collections.list.List;
mount core.base.maybe.Maybe;
mount core.base.result.Result;

public fn first_positive(values: &List<Int>) -> Maybe<Int> {
    let mut i = 0;
    while i < values.len() {
        if values[i] > 0 {
            return Maybe.Some(values[i]);
        }
        i += 1;
    }
    Maybe.None
}
```

---

## クイックスタート {#quick-start}

事前コンパイル済み `core/` アーカイブからリング 0 のプリミティブ（`core.base`、`core.collections.list`、`core.text.text`）を組み合わせて単一の実行可能スクリプトとして動作させます（リング 1 は `platform` レイヤー — `sys`、`mem`、`target`、`sync.atomic`、`intrinsics.lowlevel`、`simd`、`net.addr`、`base.env` — を保持し、リング 2 が `core.collections` および `core.text` のアンブレラを提供します）：

```verum
/// Ring 0 (`core.base`, `core.collections.list`, `core.text.text`) working together in one script.
mount core.collections.list.List;

fn join_csv(items: &List<Text>) -> Text {
    let mut out = Text.new();
    let mut i = 0;
    while i < items.len() {
        if i > 0 { out.push_str(","); }
        out.push_str(&items[i]);
        i = i + 1;
    }
    out
}

fn main() {
    let rings: List<Text> = ["base", "collections", "text"];
    let csv = join_csv(&rings);
    assert_eq(csv, "base,collections,text");
    print(f"stdlib-rings csv = {csv}");
}
```

## 1. 単一階層型 `core/` ライブラリを採用する理由 {#single-layered-core}

### メンタルモデル {#mental-model}

同じプロトコルやアダプタをクレート境界をまたいで重複させる必要があるような、別々の `core`、`alloc`、`std` クレートに標準ライブラリを分割する代わりに、Verum はライブラリ全体を `runtime.vbca` へコンパイルされる **1 つの統合された `core/` cog** として編成します。ターゲット固有の機能サブセットは、ライブラリクレートを切り替えるのではなく、`@cfg(runtime = ...)` プロファイルを通じてコンパイル時に選択されます。

### ランタイムプロファイル（`@cfg(runtime = ...)`） {#runtime-profiles-cfg-runtime}

| プロファイル | `@cfg` セレクタ | ランタイム構成（`core.runtime`） | 機能と対象ユースケース |
|---|---|---|---|
| Full | `@cfg(runtime = "full")` | `FullRuntime` | ワークスティーリング型非同期エグゼキュータ、CBGR（ケイパビリティ付き世代参照）ヒープアロケータ、OS スレッド、ネイティブ I/O ドライバ（`io_uring` / `kqueue` / `IOCP`） |
| Single-thread | `@cfg(runtime = "single_thread")` | `SingleThreadRuntime` | WASM およびリソース制約環境向けのシングルスレッド非同期イベントループ |
| No-async | `@cfg(runtime = "no_async")` | `SyncRuntime` | 非同期スケジューラを持たない同期ブロッキング I/O およびスレッド |
| No-heap | `@cfg(runtime = "no_heap")` | `EmbeddedRuntime` | 動的ヒープを使用しないスタック、アリーナ、および固定プールアロケータ（`core.runtime.stack_alloc`） |
| Embedded | `@cfg(runtime = "embedded")` | `EmbeddedRuntime` + `core.sys.embedded` + `core.sys.no_runtime` | マイクロコントローラ向けの最小限のコア組み込み命令、静的リングバッファ、およびベアメタルパニックハンドラ |
| No-runtime | `@cfg(runtime = "none")`（`no_runtime` モードも同様） | `core.sys.no_runtime` | ランタイムのブートストラップがゼロの同期スタブ（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |

デフォルトのアーカイブ事前コンパイル中、`crates/verum_compiler/src/module_utils.rs` は縮小ランタイム向けにゲートされたファイルサブモジュール（`DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` — 具体的には `core/sys/embedded.vr` と `core/sys/no_runtime.vr`）を除外し、縮小ランタイムのスタブが `runtime.vbca` 内のフルランタイムの型と衝突しないようにします。ターゲット OS およびターゲットアーキテクチャのゲート（`@cfg(target_os = ...)`、`@cfg(target_arch = ...)`）はモジュールグラフに残るため、クロスターゲットコンパイルでは常にすべてのプラットフォーム宣言が可視となります。

### 厳選されたプレリュードの規律 {#curated-prelude-discipline}

`core/mod.vr` は `core.prelude` に対して厳格な包含則を強制します。**言語文法、型チェッカ、または `@derive` がすべてのスコープに存在することを要求する場合にのみ、その名前がプレリュードに入ります**。

- プレリュードは、厳選された `base` サブモジュール（`maybe`、`result`、`ordering`、`protocols`、`ops`、`error`、コア `iterator` プロトコルとレンジコンストラクタ、`panic`、`memory`、`cell`、`primitives`、`coercion`）、`Text`、コンパイラ対象のデバッグフォーマッタ（`text.format.{format_debug, format_debug_text}`）、およびリング `0` の定義元サブモジュール（`collections.{list,map,set}`）から直接マウントされた `List`、`Map`、`Set` を明示的に再エクスポートします。
- ドメインユーティリティ、同期プリミティブ、数学関数、および標準の `context` サービス（`Database`、`Logger`、`Clock`、`FileSystem`）は暗黙的にエクスポートされることは決してなく、Verum の明示的依存の原則に従ってコードから明示的にマウントします。

---

## 2. 9 層リング依存則（`core/rings.toml`） {#nine-ring-dependency-law}

`core/` の階層構造は `core/rings.toml` 内にデータとして宣言されています。依存則は数値の順序（`ring(src) < ring(dst)`）のみを比較するため、リングには小数インデックス（`0.5`、`1.5`、`5.5`）を含む数値インデックスが使用されます。これにより、既存のリング番号を振り直すことなく、1 つの TOML セクションを追加するだけで中間的な意味境界を挿入できます。

```mermaid
flowchart BT
    R0["リング 0 · primitive（凝集）<br/>base, types, intrinsics, collections.{list,map,set,slice}, text.{text,char,binary64}"]
    R05["リング 0.5 · contract<br/>context.random, base.serde"]
    R1["リング 1 · platform（凝集）<br/>sys, mem, target, sync.atomic, intrinsics.lowlevel, simd, net.addr, base.env"]
    R15["リング 1.5 · byte-primitive<br/>hash, mac, random, subtle, security.{ecc,cipher,aead,kdf.hkdf,kdf.pbkdf2}"]
    R2["リング 2 · data<br/>collections, text, encoding, math, simd.bytes, logic, io, time, sync, net.url, sys.interrupt, configuration, id, ..."]
    R3["リング 3 · runtime<br/>async, concurrency, runtime, context, control, tracing, metrics, signal, sys.signal, cache, action, eval, ..."]
    R4["リング 4 · language-services<br/>meta, cog, proof, verify, archive, script, diagnostics"]
    R5["リング 5 · domain<br/>database, net, security, term, shell, cli, mesh, storage, redis, protobuf, search, compress, money, ..."]
    R55["リング 5.5 · integration-client<br/>security.{sigstore,tuf,oidc,secrets,transparency_log,spiffe.workload_api,x509.{crl,ocsp,verifier}}, mesh.{xds.client,k8s}"]

    R05 --> R0
    R1 --> R05
    R15 --> R1
    R2 --> R15
    R3 --> R2
    R4 --> R3
    R5 --> R4
    R55 --> R5
```

### 完全なリング一覧 {#complete-ring-roster}

`core/rings.toml` で宣言されているすべての標準ライブラリモジュールおよびサブモジュール上書きの一覧です。

| リング | 名前 | 凝集 | 宣言されたモジュール（`core/rings.toml`） | アーキテクチャ上の役割 |
|---|---|---|---|---|
| `0` | `primitive` | はい（`inherited_budget = 40`） | `base`, `types`, `intrinsics`, `collections.list`, `collections.map`, `collections.set`, `collections.slice`, `text.text`, `text.char`, `text.binary64` | 文法、型チェッカ、`@derive`、およびプレリュードが参照する言語語彙 |
| `0.5` | `contract` | いいえ | `context.random`, `base.serde` | プラットフォーム実装や I/O 実装を持たず、リング `0` のみに依存する純粋なプロトコルおよび `context` 契約 |
| `1` | `platform` | はい | `sys`, `mem`, `target`, `sync.atomic`, `intrinsics.lowlevel`, `simd`, `net.addr`, `base.env` | ハードウェア、ターゲットメタデータ、SIMD プリミティブ、システムコール、CBGR（ケイパビリティ付き世代参照）アロケータ、メモリ順序、プロセス環境、およびアドレス値の境界 |
| `1.5` | `byte-primitive` | いいえ | `hash`, `mac`, `random`, `subtle`, `security.ecc`, `security.kdf.hkdf`, `security.kdf.pbkdf2`, `security.cipher`, `security.aead` | バイト列に対する純粋な計算：ダイジェスト、鍵付き MAC、エントロピ、定数時間演算、楕円曲線、KDF、暗号、および AEAD |
| `2` | `data` | いいえ | `collections`, `text`, `encoding`, `math`, `simd.bytes`, `logic`, `io`, `time`, `sync`, `net.url`, `sys.interrupt`, `configuration`, `math.frameworks.msfs.key_symbols`, `id`, `base.semver`, `base.semver_constraint`, `base.glob`, `base.string_distance`, `base.data`, `base.log`, `base.retry`, `base.coinductive` | コンテナ、フォーマット、シリアライズ、代数数学、バイト単位 SIMD ヘルパー、URL 解析、割り込みヘルパー、同期 I/O、ウォールクロック／単調増加クロック、ロック、および値アルゴリズム |
| `3` | `runtime` | いいえ | `async`, `concurrency`, `runtime`, `context`, `control`, `tracing`, `metrics`, `signal`, `sys.signal`, `cache`, `action`, `eval`, `math.distributed`, `math.random_vec`, `math.stack_model`, `theory_interop.coord`, `runtime.thread`, `runtime.pool` | 実行サービス：非同期エグゼキュータ、タスク、チャネル、構造化スーパービジョン、DI コンテキストスコープ、シグナル監視、可観測性、およびランタイム支援数学 |
| `4` | `language-services` | いいえ | `meta`, `cog`, `proof`, `verify`, `archive`, `script`, `diagnostics` | コンパイル時メタプログラミング、パッケージマニフェスト／署名、証明カーネルブリッジ、検証 API、組み込みスクリプト、および診断 |
| `5` | `domain` | いいえ | `database`, `net`, `security`, `term`, `shell`, `cli`, `mesh`, `storage`, `math.frameworks`, `math.foundations`, `cache.adapters`, `redis`, `protobuf`, `search`, `compress`, `money`, `architecture`, `theory_interop` | 完全なアプリケーションサブシステム：SQLite/Postgres/MySQL クライアント、HTTP/TLS/QUIC ネットワーキング、X.509/ポリシーセキュリティ、TUI、CLI/シェル DSL、アダプタ |
| `5.5` | `integration-client` | いいえ | `security.spiffe.workload_api`, `security.x509.crl_client`, `security.x509.ocsp_client`, `security.x509.verifier`, `security.sigstore`, `security.tuf`, `security.oidc`, `security.transparency_log`, `security.secrets`, `mesh.xds.client`, `mesh.k8s` | `net`（リング `5`）の厳密に上位に位置するネットワーク呼び出し統合クライアント |

:::tip{title="配置はトピックではなく保証に従う"}
ディレクトリ名はユーザー向けのトピックを反映していますが、リング配置は**依存関係の保証**を反映しています。たとえば、`security.cipher`、`security.aead`、`security.ecc`、および `security.kdf.{hkdf,pbkdf2}` は暗号アルゴリズムであるため `core/security/` 配下に置かれていますが、`net`（リング `5`）の TLS や QUIC が `net <-> security` の循環を作らずにパケットを暗号化できるように、リング `1.5` に配置されています。逆に、`security.x509.crl_client` と `ocsp_client` は HTTP ラウンドトリップを実行するため `net` より上のリング `5.5` に配置され、オフラインの証明書パースはリング `5` に残ります。
:::

---

## 3. 凝集リング、`inherited_budget`、および宣言済み例外 {#cohesive-rings-and-enforcement}

### CI における機械的強制 {#mechanical-enforcement-in-ci}

`scripts/ci/check_core_rings.py`（`make check-rings` 経由で呼び出されます）は、`core/**/*.vr` 全体にわたるすべての `mount` 文を解析し、4 つの不変条件を強制します。

```bash
# リング則を強制する（未配置モジュール、上向きエッジ、循環、またはバジェット超過で非ゼロ終了）
python3 scripts/ci/check_core_rings.py

# モジュール間依存関係の全数調査を出力する
python3 scripts/ci/check_core_rings.py --census
```

1. **完全性**: `core/` 配下のすべての `.vr` ファイルは、`core/rings.toml` 内の最長宣言プレフィックスによっていずれかのリングに解決されなければなりません。リングを割り当てずに新しいトップレベルモジュールを追加するとゲートに失敗します。
2. **上向きエッジの禁止**: `rd > rs` であるリング `rs` からリング `rd` へのあらゆる `mount` は、`[exceptions]` の下に明示的に記載されていない限り失敗します。
3. **リング内非巡回性**: *同じ*リング内の 2 つの異なるモジュール間のエッジ（`text -> collections`、`io -> time`）は正当な水平構造ですが、非凝集リング内の個別に配置された 2 つのユニット間の循環はゲートに失敗します。
4. **マウントの完全な可視性**:
   - **ルートマウント（`mount core.*;` / `mount core.{...};`）**は、`core/mod.vr` によって再エクスポートされる正確な定義元サブモジュールに展開され、ルート再エクスポートが数百のファイルへ上向きエッジを密輸入することを防ぎます。
   - **相対 `super.` マウント**はファイルシステムに対して解決されるため、`mount super.super.mem.allocator.{...};` のようなモジュール横断的な遡上も絶対マウントと同様にチェックされます。
   - **大文字・小文字を区別するパス照合**により、シンボル名とファイル名が大文字・小文字のみ異なる場合（例：`collections.List` 対 `collections/list.vr`）でも、macOS と Linux が同一のモジュールエッジを計算することを保証します。

### リング `0` とリング `1` が凝集である理由 {#why-ring-0-and-ring-1-are-cohesive}

あるリングが `cohesive = true` を設定するのは、そのメンバーが数学的またはシステム的な必然性によって相互に依存しており、循環を断ち切ると不自然なコード重複を強制することになる場合のみです。

- **リング `0`（`primitive`）**: `Maybe.ok_or` は `Result` へ変換し、`Result.ok` は `Maybe` へ戻します。`base` と `intrinsics` は互いに依存し合います。`base` はコアシグネチャで `List`、`Map`、`Set`、`Text` を使用する一方、`collections.list` は `base.{coercion,memory,ordering}` に依存します。
- **リング `1`（`platform`）**: `sync.atomic` 内のブロッキングアトミック操作は `sys.{linux,darwin,windows}.thread` 内の OS futex システムコールを呼び出し、一方で `sys.windows.winsock2` は Winsock 初期化を保護するために `AtomicInt` を必要とします。`intrinsics.lowlevel` は CPU 機能を調べるために `sys.linux.auxv` を読み取り、一方で `sys` は低レベル組み込み命令の上に構築されています。`mem` は `sys` の仮想メモリシステムコールを直接呼び出します。

循環チェックは、明示的に `cohesive = true` とマークされたリング*のみ*をスキップします。その他のすべてのリング（`0.5`、`1.5`、`2`、`3`、`4`、`5`、`5.5`）では、配置されたユニット間で厳密な DAG 順序が強制されます。

### 最長プレフィックス解決と限定的なサブモジュール上書き {#longest-prefix-resolution-narrow-submodule-overrides}

ファイルのリングは `core/rings.toml` 内の**最長宣言プレフィックス**によって解決されます。これにより、単一のユーザー向けディレクトリが複数のリングにまたがってきれいに展開できます。

- **下位への上書き**: `collections.{list,map,set,slice}` と `text.{text,char,binary64}` はリング `0` に下がる一方で、特殊なコンテナ（`deque`、`btree`、`bloom`）および正規表現／フォーマットはリング `2` に残ります。`sync.atomic` と `net.addr` はリング `1` に下がる一方で、ミューテックスはリング `2` に、DNS 解決（`net.resolve`）はリング `5` に残ります。`net.url` はリング `2` に下がります。
- **上位への上書き**: `base.serde` はリング `0.5`（リング `0` では使われないシリアライズプロトコル）に上がり、`base.env` はリング `1`（OS 環境変数クエリ）に上がり、`simd.bytes`、`sys.interrupt`、および値アルゴリズム（`base.semver`、`base.semver_constraint`、`base.glob`、`base.string_distance`、`base.data`、`base.log`、`base.retry`、`base.coinductive`）はリング `2` に上がり、`sys.signal` は `signal` と並んでリング `3` に上がります。

プレフィックス解決ではアンブレラがそれ自身のリングとして認識されるため、リング `0` のファイルは、上向き依存を引き起こすリング `2` のアンブレラ（`mount core.collections.List;`）ではなく、定義元サブモジュール（`mount core.collections.list.List;`）をインポートする必要があります。

### リング `0` の `inherited_budget` ラチェット {#the-ring-0-inheritedbudget-ratchet}

最長プレフィックス継承により、`core/base/` または `core/intrinsics/` 内に作成された新しいファイルは、明示的な上書きが与えられない限り暗黙的にリング `0` に入ります。すべてのプリミティブファイルに定型エントリを要求することなく基盤の肥大化を防ぐため、`[ring.0]` は次のように宣言しています。

```toml
[ring.0]
name = "primitive"
cohesive = true
inherited_budget = 40
```

`check_core_rings.py` は、親プレフィックスの継承のみによってリング `0` に配置されたすべてのモジュールをカウントします（`ring.0.modules` に明示的に記載されたエントリは除外されます）。このカウントは自由に減らすことができ（チェッカは削減を定着させるためにバジェットの引き下げを促します）、`inherited_budget` を超えると CI が失敗し、新しいファイルを本来のリングに配置するか、`core/rings.toml` でバジェット増加の正当性を示すことが求められます。

### 宣言済み例外（`[exceptions]`） {#declared-exceptions-exceptions}

いずれの方向へのエッジ移動もアーキテクチャを劣化させる場合、`core/rings.toml` は `[exceptions]` の下に限定的なスコープのエントリを許可します。すべての例外は**チェッカの実行ごとに目立つ形で出力され**（決して隠されません）、代替案がなぜ劣るのか、およびどのようなアーキテクチャ変更によって将来解消されるのかの両方を文書化しなければなりません。

| 宣言済み例外 | 理由 | 解消パス |
|---|---|---|
| `base.memory -> mem` | リング `0` の CBGR（ケイパビリティ付き世代参照）参照チェックは `AllocationHeader`、`HEADER_SIZE`、および `cbgr_alloc`/`cbgr_dealloc` を必要とし、一方で `mem` はリング `1` の OS `mmap` システムコールに依存します。 | システムコール非依存の `mem/header.vr` をリング `0` に分離し、割り当てを CBGR（ケイパビリティ付き世代参照）組み込み命令経由で直接バインドします（あるいは純粋な参照検証を割り当てヘルパーから分離します）。 |
| `random.deterministic -> math.constants` | リング `1.5` の Box-Muller 正規分布サンプリングは `PI` を必要とします。`random.deterministic` を上げるとリング `2` の `math.{tensor,simple}` が壊れ、`math.constants` を下げると 1 つの利用者のためにリング `1` が広がってしまいます。 | リング `1.5` を一様 PRNG のみに限定する場合には、超越関数サンプラーを抽出するか、自己完結した定数を提供します。 |
| `random.deterministic -> math.elementary` | 超越分布（`normal_01`、`exponential`、`gamma`）はスカラーの `sqrt`、`log`、`cos`、`sin`、`exp`、`abs`、および `floor` を必要とします。 | 上記の `math.constants` と対になっています。 |

---

## 4. 事前コンパイル済みアーカイブ（`.vbca` v1.2）とメタデータ（`VRMETA2` v51） {#precompiled-archive-and-metadata}

`verum check` または `verum build` を実行するたびに `core/` の 53 のトップレベルモジュールすべてをソースからコンパイルすると、コールドスタートのレイテンシが法外に大きくなります。代わりに、Verum はツールチェーンのビルド時にスタンドアロンの `verum_stdlib_precompiler` バイナリ（`crates/verum_stdlib_precompiler/src/main.rs`）を介して `core/` を一度だけ事前コンパイルし、検証済みの出力をコンパイラバイナリに直接埋め込みます。

### ビルドパイプラインと厳格な公開ポリシー {#build-pipeline-strict-publication-policy}

`verum_stdlib_precompiler` は意図的に埋め込みアーカイブを持ちません（ブートストラップの鶏と卵の循環を断ち切るため）。通常の OS ワーカースタック上で `verum_common::memory_budget::BudgetedAllocator` のもとで動作し、`precompile_stdlib`（`crates/verum_compiler/src/precompile.rs`）は 5 つのアトミックなステージを実行します。

1. **ソースのスナップショットとリクエスト検証**: 並行するワークスペース編集によってベイク処理が破損しないよう、`core/` を隔離されたステージングディレクトリにスナップショットします。
2. **ブートストラップ VBC（Verum バイトコード）コンパイル**: コンパイラダイジェスト、ターゲット、検証モード、およびモジュール AST をキーとするオプションの永続的 `.vbcm` モジュール単位キャッシュを使用しながら、53 のトップレベルモジュールすべて（およびインラインの `prelude`）に対して `CompilationPipeline::compile_core` を実行します。コンパイルエラーが 1 つでもあると公開は中止されます（`!result.errors.is_empty()` でベイクが失敗します）。
3. **アーカイブの再読み込みとサイドカー生成**: ステージングされた `runtime.vbca` を読み戻して検証し、その後 `runtime.core_metadata`（`VRMETA2\0` v51）および `runtime.symbol_graph`（高速な遅延アーカイブ参照のための事前スキャン済み関数／シンボルインデックス）を出力します。
4. **レシート署名とアトミック公開**: ベイクレシートに BLAKE3 コンテンツダイジェストを記録し、ステージングされたすべての出力を所定の位置へアトミックにリネームし、レシートに対して公開されたアーカイブを検証します。
5. **コンパイラへの埋め込み**: `crates/verum_compiler/build.rs` が `runtime.vbca`、`runtime.core_metadata`、および `runtime.symbol_graph` を `verum` 実行可能ファイルの読み取り専用データセグメント（`.rodata`）に埋め込みます。

### ワイヤレイアウト：`runtime.vbca`（VBCA v1.2）と `runtime.core_metadata`（`VRMETA2\0` v51） {#wire-layout-runtime-vbca-vbca-v1-2-runtime-coremetadata-vrmeta2-0-v51}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.vbca — VBC Archive v1.2 (crates/verum_vbc/src/archive.rs)       │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (32 bytes)                                                       │
│   magic: "VBCA" (4B) | version: 1.2 (2B+2B) | flags: ArchiveFlags (4B)  │
│   module_count (4B)  | index_offset (8B)    | index_size (8B)           │
├─────────────────────────────────────────────────────────────────────────┤
│ MODULE FRAMES & COMPACT SHARED PAGES (ArchiveFlags::SHARED_BASE)        │
│   FRAME    (tag 0): independent zstd-compressed base VbcModule          │
│   PAGE     (tag 1): anchor_id + row table + zstd patches + BLAKE3 (32B) │
│                     (VBCA 1.2 adds reversible 8-byte delta predictor)   │
│   FOLLOWER (tag 2): 4-byte owner page index (non-recursive)             │
├─────────────────────────────────────────────────────────────────────────┤
│ INDEX (at index_offset)                                                 │
│   Per module: name, data_offset, data_size, content_hash, dep indices   │
└─────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────┐
│ runtime.core_metadata — VRMETA2\0 v51 (core_metadata_index.rs)          │
├─────────────────────────────────────────────────────────────────────────┤
│ HEADER (64 bytes, zero-copy in .rodata)                                 │
│   magic: "VRMETA2\0" (8B) | version: 51 (4B LE) | flags: 0 (4B)         │
│   content_hash: [u8; 32] (O(1) readable without decoding)               │
│   dir_offset (8B) | dir_comp_len (4B) | dir_uncomp_len (4B)             │
├─────────────────────────────────────────────────────────────────────────┤
│ COMPACT DIRECTORY (zstd-compressed MetadataDirectory, decoded < 2 ms)   │
│   Shard TOC (offset, lengths, BLAKE3 digest) + type/protocol/fn indices │
│   + coercion markers + variant ctors + public consts + context decls    │
├─────────────────────────────────────────────────────────────────────────┤
│ PER-MODULE SHARDS (contiguous zstd ModuleMetadataShard frames)          │
│   Verified by BLAKE3, bounded-decompressed, cached lock-free (OnceLock) │
└─────────────────────────────────────────────────────────────────────────┘
```

両フォーマットの主な効率性特性は以下のとおりです。

- **VBCA v1.2 共有ページ（`crates/verum_vbc/src/archive/compact.rs`）**: シリアライズされた複数の標準ライブラリモジュールは、定数プール、型記述子、および相関のある `(FunctionId, StringId)` テーブルの広い範囲を共有します。`PAGE` フレームは単一の通常の `FRAME` アンカーから変更されていないバイト範囲を借用し（参照は決して再帰しません）、末尾の 32 バイト BLAKE3 ページフィンガープリントで整合性を検証し、VBC テーブルをパースすることなく相関のある長いリテラル列に対して可逆な 8 バイトストライドのデルタ予測器を適用します。アーカイブごとのスレッドセーフな `PageCache` がデコードされたベースとページをキャッシュするため、アーカイブの走査で同じページを二度展開することはありません。
- **オンデマンド読み込みされる `VRMETA2\0` スキーマ v51（`crates/verum_types/src/core_metadata_index.rs`、`crates/verum_compiler/src/embedded_stdlib_metadata.rs`）**: 起動時に `.rodata` からゼロコピーで埋め込みサイドカーを開き、32 バイトの `content_hash` を定数時間で読み取り、`MetadataDirectory` **のみ**をデコードします（2 ms 未満のバジェット、モジュールシャードの実体化はゼロ）。型検査は必要に応じて個々の `ModuleMetadataShard` フレームをデコードし（各シャードの BLAKE3 ダイジェストを検証し、zstd 出力をシャード上限 32 MiB、ディレクトリ上限 16 MiB に制限）、コンパイラ呼び出しごとの `core/` の冗長なパースを排除します。

---

## 5. プラットフォームとランタイムのサブツリー境界 {#platform-and-runtime-boundaries}

プラットフォーム固有の OS インターフェース、アーキテクチャ固有の `@llvm_only` 組み込み命令、および縮小ランタイムのスタブは明示的な `@cfg` モジュールゲートの背後に隔離されているため、移植性の高い上位リングが OS 固有の依存関係を漏洩することはありません。

| サブツリー | `@cfg` ゲート | 境界の責務 |
|---|---|---|
| `core.signal` | `@cfg(any(target_os = "linux", target_os = "macos"))` | `core.sys.{linux,darwin}.signal_watch` に裏付けられたプロセス所有の非同期シグナル監視 |
| `core.sys.linux` | `@cfg(target_os = "linux")` | 直接 `syscall` / `svc #0` カーネル ABI、`io_uring`、`epoll`、`inotify`、`auxv`、futex |
| `core.sys.darwin` | `@cfg(target_os = "macos")` | サポートされた `libSystem.B.dylib` ABI、`kqueue`、Darwin `errno`、Mach / `ulock` スレッディング |
| `core.sys.windows` | `@cfg(target_os = "windows")` | `kernel32.dll` + `ntdll.dll` + Winsock2、IOCP、Windows 同期プリミティブ |
| `core.sys.embedded` | `@cfg(runtime = "embedded")` | ベアメタルスタックアロケータ、静的リングバッファ、abort/halt パニックハンドラ |
| `core.sys.no_runtime` | `@cfg(runtime = "none")` および `@cfg(runtime = "embedded")` | ゼロランタイム同期スタブ（`block_on`、`spawn_sync`、`SyncChannel<T>`、`NoOpMutex<T>`） |
| `core.intrinsics.lowlevel.x86_64` | `@cfg(target_arch = "x86_64")` | SSE / AVX / AVX-512、CPUID、MSR、ポート I/O、特権レジスタ（`@llvm_only`） |
| `core.intrinsics.lowlevel.aarch64` | `@cfg(target_arch = "aarch64")` | NEON / SVE、システムレジスタ、メモリバリア、キャッシュ操作（`@llvm_only`） |
| `core.term.raw.termios` | `@cfg(any(target_os = "linux", target_os = "macos"))` | POSIX `termios` ローターミナルモード（Darwin LP64 の `[Byte; 72]` / Linux `TCGETS` の `[Byte; 36]`） |
| `core.term.raw.wincon` | `@cfg(target_os = "windows")` | Windows Console API の入出力モードおよびハンドル待機 |
| `core.runtime.task_queue` | `@cfg(any(runtime = "full", runtime = "single_thread"))` | 非同期エグゼキュータ向けの共有ワークスティーリング／ローカルタスクキュー |

これらのゲートされたサブツリーの直上には移植可能なファサードが配置されており、呼び出し元は 1 つの統一された API を通じてハードウェアまたは OS の機能を選択できます。

```verum
// core/intrinsics/lowlevel/mod.vr と core/term/raw/mod.vr で使われているパターン：
// プラットフォームのサブツリーは @cfg でゲートされ、移植可能なエントリポイントはきれいにディスパッチされます。
@cfg(target_arch = "x86_64")
public module x86_64;

@cfg(target_arch = "aarch64")
public module aarch64;

public fn preferred_simd_bits() -> Int {
    @cfg(target_arch = "x86_64") {
        return 256;
    }
    128
}
```

なお、`core.runtime.stack_alloc`（スタック、アリーナ、および固定プールアロケータ）は意図的に `@cfg` ゲートされて**いません**。その固定バッファアロケータは OS 依存を一切持たず、`no_heap` や `embedded` のターゲットだけでなく、`full` ランタイムプロファイル下の決定的レイテンシスコープでも同様に利用できます。

---

## 関連項目 {#see-also}

- [標準ライブラリ概要](/ja/docs/stdlib/overview) — ユーザー向けモジュールディレクトリ、意味的型のチートシート、および命名規則。
- [標準ライブラリモジュールのステータス規約](/ja/docs/stdlib/status-convention) — 適合性ラベル（`complete`、`stable`、`partial`、`regression-only`、`undocumented`、`unverified`）および監査証跡ルール。
- [組み込み関数、値コピー、および ABI 契約](/ja/docs/architecture/intrinsic-and-abi-contracts) — VBC（Verum バイトコード）組み込みディスパッチ、戻り値参照、値コピー、FFI バイトバッファ、およびターゲットトリプル低下。
- [libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture) — 厳格な生成 AOT プラットフォーム境界と成果物検査。
- [VBC バイトコード](/ja/docs/architecture/vbc-bytecode) — VBC オペコードファミリと命令エンコーディング。
- [モジュールシステム](/ja/docs/architecture/module-system) — `mount` 解決、可視性修飾子、および cog 構造。
