---
sidebar_position: 2
title: ビルドシステム
description: "Verum ドキュメント：ビルドシステム。"
locale: "ja"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/ja/docs/tooling/build-system"
---

# ビルドシステム {#build-system}

`verum build` は完全なコンパイルパイプライン（[アーキテクチャ](/ja/docs/architecture/compilation-pipeline) を参照）を、
インクリメンタルかつ並列に実行します。

## クイックスタート {#quick-start}

コンパイル時定数（`const`）とソースメタデータ（`@file()`）を用いた最小限のスタンドアロンモジュールを、`verum run --interp` または `verum build` で検証します:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## プロファイル {#profiles}

3 つの組み込みプロファイルがあります：

- **`dev`**（デフォルト） — 高速なコンパイル、デバッグ情報あり、CBGR（ケイパビリティ付き世代参照）有効、`@verify(runtime)`。
- **`release`** — LLVM `-O3`（既定値）、オプションの LTO（`--lto` / `[linker].lto`）、エスケープ昇格済み CBGR（`--cbgr` / `[cbgr]`）。
- **`bench`** — プロファイリング用にデバッグシンボルを保持した release 最適化。

### プロファイルの比較 {#profile-comparison}

| プロファイル | 呼び出しコマンド | 最適化 | デバッグ情報 | CBGR と検証のデフォルト |
|---|---|---|---|---|
| `dev` | `verum build` | 高速コンパイル（`opt_level = 0`） | 有効 | 完全な CBGR チェック、`@verify(runtime)` |
| `release` | `verum build --release` | `-O3`（既定値）+ `--lto` / `[linker].lto` | 無効 | エスケープ昇格済み CBGR |
| `bench` | `verum bench` | `-O3` | 有効（プロファイラ向け） | シンボルテーブル付きの release 最適化 |

`opt_level = 0` でも、`verum build --release` は `[profile.release.linker]` を使い、実行ファイルを `target/release/` に出力します。`dev` プロファイルでは `[profile.dev.linker]` と `target/debug/` を使います。

マニフェストの完全なスキーマ（`[profile.*]`、`[linker]`、`[runtime]`、`[verify]`）については、**[`verum.toml` リファレンス](/ja/docs/reference/verum-toml)** を参照してください。

`verum.toml` でカスタマイズできます（`Profile` からの `[profile.<name>]` フィールド）：

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # 変更ごとにクリーンビルドを強制

[profile.release.linker]
lto           = "thin"         # none | thin | fat（有効な LTO 制御）

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` はマニフェスト互換性のために `lto`、`codegen_units`、および `cbgr_checks` もパースしますが、これら 3 つのプロファイルレベルのキーはまだ `NewCompilerOptions` に接続されていません。LTO は `--lto` または `[linker].lto` / `[profile.release.linker].lto` で、CBGR モードは `--cbgr` または `[cbgr]` で設定してください。

## インクリメンタルコンパイル {#incremental-compilation}

コンパイルキャッシュは `target/` および `.verum/` 配下の専用ディレクトリに分かれて保存されます：

- `target/.verum-cache/core/` — プリコンパイル済み標準ライブラリ（stdlib）コアアーカイブキャッシュ。
- `target/.verum-check-cache/v1.bin` — ソースおよび依存関係のダイジェストをキーとするインクリメンタルチェックキャッシュ。
- `target/aot-object-cache/` — キャッシュされた AOT オブジェクトファイル。
- `.verum/verify-cache` — キャッシュされた SMT 検証判定結果。

正確な無効化ルールについては **[アーキテクチャ → インクリメンタルコンパイル](/ja/docs/architecture/incremental-compilation)** を参照してください。

## 並列実行 {#parallelism}

- **型推論**：`rayon` によるモジュール単位の並列実行。
- **VBC および LLVM コード生成**：モジュール／関数をまたいだ並列ローワリングおよび LLVM バックエンドパス。
- **SMT 検証**：検証義務ごとの並列実行、共有キャッシュ使用。

`verum build -j 16` で並列度を明示的に指定できます。

## クロスコンパイル {#cross-compilation}

`--target <triple>` はコード生成の対象を指定し、`Verum.toml` の `[llvm].target_triple` より優先されます。どちらも省略するとホスト環境が対象になります。`[linker].target` だけではコード生成の対象は変わりません。実行ファイルを作成するにはターゲットに対応したリンカーも必要です。コードを調べたり、ボードメーカーのリンカーを使ったりする場合は、リンクの前にビルドを終了します。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

`verum build --target thumbv7em-none-eabi` で静的な ELF ファームウェアをリンクするには、ボード用の両方のファイルを `Verum.toml` に指定します。相対パスの起点はマニフェストのあるディレクトリです。

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` にはメモリマップを記述します。再配置可能な `startup.o` はターゲットに対応し、リセットハンドラーを公開し、実行可能セクションから `verum_main` を参照する必要があります。ハンドラーは `entry_point`、またはスクリプト内の `ENTRY(Reset_Handler)` で指定します。Thumb ではエントリーアドレスのビット 0 を 1 に設定します。

組み込みの ELF リンカー LLD を使い、環境変数 `VERUM_USE_SYSTEM_LINKER` を解除します。ライブラリ、検索パス、エクスポート、`extra_flags`、リンク時の LTO、`--strip` は指定できません。リンク時に ELF 構造が検査されます。起動とメモリの初期化は実機で確認してください。

[インストール → Verum プログラムのクロスコンパイル](/ja/docs/getting-started/installation#cross-compiling-verum-programs)

## ビルドスクリプト — 意図的に用意されていない仕組み {#build-scripts-there-are-none-on-purpose}

Verum には `build.vr` もビルドスクリプトのフェーズもありません。ビルドスクリプトとは
型チェッカから見えない別のプログラムであり、標準出力の規約を通じてビルドとやり取りするものです。
通常ビルドスクリプトが使われる 2 つの用途は、Verum では第一級の言語構文として提供されています。

**ネイティブライブラリ**は使用する箇所で宣言し、リンク行はその宣言から自動的に導出されます：

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**コンパイル時のアセット読み込みとコード生成**は `meta` 関数で行います。`meta` 関数はコンパイル中に
実行され、他の関数と同様に型検査されます。`BuildAssets` は読み取り専用でプロジェクトディレクトリ内に
制限されており、`CompileDiag` は入力の欠落をプロセス失敗ではなく正式な診断エラーへと変換します：

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

`meta` 関数がいつ実行されるかについては [meta/staging](/ja/docs/language/meta/staging) を、
データ読み込みではなくコード生成を行う場合については [meta/token-api](/ja/docs/language/meta/token-api) を参照してください。

## フィーチャー {#features}

Cargo スタイルのフィーチャーフラグです：

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## リンク {#linking}

一般的なケースは CLI フラグで指定でき、プラットフォームごとの上書きはマニフェストの `[linker]` セクションで扱います。

**簡易トグル**（CLI フラグと 1 対 1 で対応）：

```bash
verum build --lto thin            # リンク時最適化（thin LTO）
verum build --lto full            # 最大の最適化効果、リンク時間は増加
verum build --static-link         # 静的リンクを要求（出力を確認すること）
verum build --strip               # すべてのシンボルを除去
verum build --strip-debug         # デバッグ情報のみを除去し名前は保持
```

**マニフェストセクション**：

```toml
[linker]
# グローバルのデフォルト
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# プラットフォームごとの上書き — 一致するターゲットでグローバル設定とマージされます。
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

明示的に要求された外部ライブラリは、引き続きプログラムの依存関係として残ります。
`--static-link` も外部ライブラリの静的リンクも、それ自体で
[libc 非依存の適合性](/ja/docs/architecture/no-libc-architecture) を証明するものではありません。

プロファイルスコープの上書き（本番向けの最適化設定を `release` のみに適用する例）：

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

特定ビルドにおける優先順位：`CLI フラグ > [profile.<active>.linker] > [linker.<os>] > [linker] > デフォルト`。

## 中間成果物の出力 {#emitting-intermediate-artefacts}

コンパイラの出力を段階ごとに検査したい場合に使用します：

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    （人間可読な LLVM IR）
verum build --emit-bc       # → *.bc    （外部 LTO 用の LLVM ビットコード）
verum build --emit-types    # → ソースと同階層の *.vtyp（制限付き型スナップショット）
verum build --emit-vbc      # → *.vbc.txt（VBC 逆アセンブリ）
verum build --keep-temps    # ビルド後に一時ファイルを削除しない
```

`-o` または `--output` を省略すると、単一ファイルではソースと同じ場所に `.o` または `.s` が生成されます。プロジェクトでは `--emit-obj` は `target/debug/<cog>.o` または `target/release/<cog>.o` を、`--emit-asm` は `src/` ディレクトリと同じ階層に `src.s` を生成します。

`--emit-obj` と `--emit-asm` はそれぞれリンク前にビルドを終了します。`--emit-obj` は `--emit-asm`、`--emit-llvm`、`--emit-bc`、`--emit-vbc` と別に実行してください。`--emit-llvm` または `--emit-bc` の場合はリンクまで進むことがあります。

`--emit-types` は入力ソースの横にオプションの `.vtyp` スナップショットを出力します。
そのソース抽出器がサポートするのは、明示的な型注釈の制限されたサブセットのみです。
ジェネリック宣言やコンテキスト依存の宣言、推論された戻り値型、インポートされた宣言の同一性など、
保持できないコントラクトに対してはエラーを報告します。暗黙のプレリュードもインポートの一種であるため、
それを使用する通常のモジュールはまだこのエクスポーターではサポートされていません。エクスポートエラーを
成功したスナップショットとして扱ってはなりません。標準ライブラリの VBC（Verum バイトコード）アーカイブと
その型検査メタデータは別のフォーマットを使用します。

## 縮退はビルドエラーとなる {#degradation-is-a-build-error}

コンパイラが処理を適切に完遂できない場合、リンクは通るものの実行時に奇妙な挙動を示すような生成物を
作ることはせず、ビルドを停止します。2 つの例を挙げます：単相化に失敗するとジェネリック呼び出し箇所が
消去された本体（erased body）を参照する状態になり、シグネチャの衝突が起きると本体を持たない関数宣言が
残ります。どちらもバイナリ自体はリンクできてしまい、呼び出し時に不正な状態を踏みます。したがって、
いずれもビルドを失敗させ、エラーメッセージで該当箇所を明示します。

上流の変更を二分探索（bisect）している場合や、特定の縮退箇所を把握・許容したうえでビルドを出荷したい場合など、
以前の寛容な挙動が必要なときは、明示的に次のように指定してください：

```bash
verum build --lenient          # 縮退箇所を失敗ではなく警告にする
```

このフラグはプロセス全体に適用される意図的な指定です。基本は報告された箇所を修正することを優先し、
`--lenient` は今回限りの例外として縮退が許容可能と判断したケースに留めてください。

## 出力 {#output}

```
target/
├── debug/
│   ├── myprog                     # 実行ファイル
│   └── deps/                      # 依存関係の成果物
├── release/
│   └── myprog                     # 最適化済みネイティブバイナリ
├── bench/drivers/                 # `verum bench --aot` で合成されたドライバ
├── test/
│   └── pbt-regressions.json       # PBT リグレッションデータベース
├── aot-object-cache/              # AOT オブジェクトファイルキャッシュ
├── .verum-cache/core/             # プリコンパイル済み標準ライブラリコアキャッシュ
└── .verum-check-cache/v1.bin      # インクリメンタルチェックキャッシュ
```

`verum test --coverage` は、`target/test/coverage/` 配下に LLVM の `.profraw` / `.profdata` ファイルを出力するのではなく、`__verum_coverage_counters` を介してメモリ上に分岐および行カウンタを収集します。

## `cargo` 風ワークスペース {#cargo-like-workspace}

```toml
# ワークスペースルートの verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig`（`verum workspace`）は現在 `members` と `exclude` を読み込みます。`default-members` や `[workspace.dependencies]` などのキーはまだ `Config::load` に接続されていません。ワークスペースメンバーはロックファイルを共有します。

## 関連項目 {#see-also}

- **[Cog パッケージ](/ja/docs/tooling/cog-packages)** — パッケージ配布。
- **[verum.toml リファレンス](/ja/docs/reference/verum-toml)** — マニフェストスキーマ。
- **[アーキテクチャ → コンパイルパイプライン](/ja/docs/architecture/compilation-pipeline)**
  — `verum build` が実際に実行する処理の詳細。
