---
sidebar_position: 1
title: インストール
description: "安定版の提供状況を確認し、Linux、macOS、Windows 向けの開発版をインストールする方法や、ソースから Verum をビルドする方法を紹介します。"
locale: "ja"
canonicalId: "getting-started/installation"
canonicalSha256: "93ec1a249a9e1180"
slug: "/ja/docs/getting-started/installation"
---

# インストール {#installation}

Verum は**単一のバイナリ** `verum` として配布されており、この中にコンパイラ、バイトコードインタープリタ、LLVM AOT バックエンド、LSP サーバ、Verum Studio、フォーマッタ、およびテストランナーがすべて含まれています。

## 安定版のダウンロード {#stable-downloads}

このページには、確認済みの安定版アーカイブはまだありません。[開発版をインストールする](#quick-install-30-seconds)か、[ソースからビルド](#build-from-source)してください。

## 開発版のダウンロード {#quick-install-30-seconds}

[dev リリース](https://github.com/verum-lang/verum/releases/tag/dev)を開き、[プラットフォーム一覧](#supported-platforms)で Verum を実行するマシンに合うアーカイブを選びます。アーカイブと、そのファイル名の末尾に `.sha256` が付いたファイルを空のフォルダーにダウンロードしてください。ファイル名は変更しません。

お使いの環境に合わせて [Linux](#linux-x8664)、[macOS](#macos-apple-silicon)、[Windows](#windows-x64) の検証手順に進んでください。[安定版](#stable-downloads)でも同じコマンドを使えます。

`dev` のビルドは毎日 06:00 UTC にスケジュールされており、手動でも実行できます。ビルドに失敗した環境のアーカイブは公開されないことがあります。同じタグのファイルが更新されるため、インストールを再現するには[固定バージョン](#versioned-releases-once-tagged)を選んでください。

:::tip{title="30 秒でインストールを検証する"}
`verum` を展開またはビルドしたら、次の 3 つのコマンドを実行してツールチェーン、バンドルされた SMT ソルバ、およびインタプリタの準備ができていることを確認します：

```bash
verum --version              # 有効なバイナリバージョンを確認
verum doctor                 # ツールチェーン、stdlib アーカイブ、環境の健全性を確認
verum run --interp hello.vr  # 最小スクリプトを実行（Hello World を参照）
```

CI で警告を失敗として扱うには `verum doctor --strict` を、機械可読な出力には `verum doctor --json` を使用してください。
:::

## サポートされているプラットフォーム {#supported-platforms}

Linux では `uname -m` を実行します。x64 には `x86_64`、ARM64 には `aarch64` を選びます。macOS では「この Mac について」でチップまたはプロセッサを確認してください。Windows では「設定 → システム → バージョン情報」でシステムの種類を確認します。Windows ARM64 のサポートは実験的です。

| プラットフォーム | ターゲットトリプル | dev ビルド |
|---|---|---|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | 毎日 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | 毎日 |
| macOS Apple Silicon | `aarch64-apple-darwin` | 毎日 |
| macOS Intel | `x86_64-apple-darwin` | 毎日 |
| Windows x64 | `x86_64-pc-windows-msvc` | 毎日 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | 実験的 |
| Linux musl / その他 | — | ソースからビルド |

このマトリクス以外の環境では[ソースからのビルド](#build-from-source)が必要です。

### `verum` バイナリ自体がリンクする対象 {#what-the-verum-binary-itself-links-against}

**ホスト上の `verum` CLI およびそのインタープリタは、libc と基本システムライブラリを使用することが許可されています。** デプロイメント上の要件は、ダウンロードしたツールが、記載されたサポート対象 OS のクリーンなインストール環境上で、別途サードパーティライブラリをインストールすることなく動作することです。厳格な libc 非依存（no-libc）契約は、[生成された AOT プログラム](#what-programs-compiled-by-verum-build-link-against)に適用されます。

再利用可能な[バイナリビルドワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml)は、通常の Rust GNU/Linux および MSVC/Windows ホストターゲットを使用しています。これにより普遍的な最小 glibc バージョンが保証されたり、クリーン環境での可搬性が証明されたりするわけではありません。依存関係は実際のアセットごとに確認する必要があります。

| プラットフォーム | CLI 互換性チェック |
|---|---|
| Linux | ELF インタープリタ、`NEEDED` ライブラリ、シンボルバージョン（`readelf -l`、`readelf -d`、`readelf --version-info`）をサポート対象のディストリビューションベースラインと比較します。 |
| macOS | `otool -L` のインポートとデプロイメントターゲットを確認します。システムライブラリは使用可能ですが、クリーンインストール環境で外部 Homebrew パスを必要としてはなりません。 |
| Windows | サポート対象の Windows ベースラインに対して PE インポート（`dumpbin /imports`）を確認します。CLI での CRT 使用は許可されていますが、インポートされた各ランタイムコンポーネントが利用可能であることを検証する必要があります。 |

リリース固有の依存関係調査結果は[アーティファクト検査レポート](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)に記載されており、検査対象のダウンロードが特定されています。ローリングアセットは変化する可能性があるため、配布予定の正確なバイナリを確認してください。パッケージ化された実行ファイルがあるだけでは、クリーンな OS との互換性は証明されません。

Homebrew の絶対パスへのインポートがあると、クリーンな macOS 要件を満たせません。Linux では、要求される glibc シンボルバージョンおよびその他の共有ライブラリを対象ディストリビューションと比較してください。Windows では、サポート対象ベースライン上での CRT の利用可能性を確認してください。別途再頒布可能パッケージのインストールを要する場合、デプロイメント要件を満たしません。

ソースからのビルドには[以下](#build-from-source)に挙げるホストツールが必要ですが、それらのビルドツールはエンドユーザーの実行時要件ではありません。[アーキテクチャページ](/ja/docs/architecture/no-libc-architecture)では、CLI の互換性チェックと生成された AOT プログラムの厳格なチェックを明確に区別しています。

SMT バックエンドはバイナリ内にバンドルされており、ケイパビリティプロファイル経由でルーティングされます（[SMT ルーティング](/ja/docs/verification/smt-routing)）。デフォルトのワークフローでは別途ソルバをインストールする必要はありません。`verum audit --external-prover-replay` を実行する場合は、選択した外部証明器をインストールしてください。デフォルトの選択は Lean 4、Coq / Rocq、および Isabelle/HOL です。[外部証明器による検証](/ja/docs/architecture/external-prover-verification)も参照してください。

### `verum build` によってコンパイルされたプログラムがリンクする対象 {#what-programs-compiled-by-verum-build-link-against}

生成された AOT プログラムは、以下の厳格なランタイム境界に従う必要があります。

| ターゲット | 必須ランタイム境界 | エントリポイント |
|---|---|---|
| Linux | 直接カーネルシステムコール、libc 非依存 | `_start` |
| macOS | `libSystem.B.dylib`（明示的に使用される GPU フレームワークは依存関係を追加） | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`、MSVC CRT / UCRT 非依存 | `mainCRTStartup` |
| FreeBSD | 直接カーネルシステムコール、libc 非依存 | `_start` |
| 組み込み / ベアメタル | OS ランタイムなし | ボード定義（リンカスクリプトの `ENTRY` または `[linker].entry_point`） |
| WASM-WASI | WASI ホストインポート | `_start` |

`NoLibcConfig` はネイティブリンカの構成を記述しますが、一部のコンパイラドライバリンクでは依然としてデフォルトライブラリが使用される場合があり、終端パスにはターゲット固有の移行作業が残っています。通常の数値出力では、独自実装のフォーマッタと共通のターゲット認識ライタが使用されていますが、特定の生成コードのチェックによってすべてのランタイムパスや公開バイナリが保証されるわけではありません。したがって、AOT や `--static-link` を選択しただけでは libc 非依存（no-libc）への適合性は証明されません。[検証手順](/ja/docs/architecture/no-libc-architecture#5-verification-procedure)を用いて実際の出力を監査してください。静的 ELF であるという主張には、ターゲットトリプルやコンパイル成功からの推測ではなく、生成された ELF の検査が必要です。

## アーカイブの検証と展開 {#dev-builds-rolling-release}

2 つのファイルを保存したフォルダーでターミナルを開き、該当する OS のコマンドを実行します。アーカイブの SHA-256 とファイル名を照合し、新しい `verum-bin` フォルダーに展開して、その実行ファイルを直接起動します。これにより、`PATH` にある古いバージョンを誤って確認するのを防げます。

チェックサムが一致しない場合は作業を中止し、同じリリースから両方のファイルをダウンロードし直してください。チェックサムが一致すればファイルの完全性を確認できますが、それだけで発行元を特定することはできません。

### Linux (x86-64, ARM64) {#linux-x8664}

```bash
(
  set -e
  set -- verum-*-*-unknown-linux-gnu.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(sha256sum "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### macOS (Apple Silicon, Intel) {#macos-apple-silicon}

```bash
(
  set -e
  set -- verum-*-*-apple-darwin.tar.gz
  [ "$#" = 1 ] && [ -f "$1" ] || { echo "Expected one archive"; exit 1; }
  hash=$(shasum -a 256 "$1")
  hash=${hash%% *}
  entry=$(cat "$1.sha256")
  entry=${entry%$'\r'}
  [ "$entry" = "$hash  $1" ] || [ "$entry" = "$hash *$1" ] || {
    echo "SHA-256 mismatch"
    exit 1
  }
  mkdir verum-bin
  tar -xzf "$1" -C verum-bin verum
  ./verum-bin/verum --version
)
```

### Windows (PowerShell, x64, ARM64) {#windows-x64}

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $files = @(Get-ChildItem -File -Filter 'verum-*-*-pc-windows-msvc.zip')
    if ($files.Count -ne 1) { throw 'Expected one archive' }
    $name = $files[0].Name
    $hash = (Get-FileHash -LiteralPath $name -Algorithm SHA256).Hash.ToLowerInvariant()
    $entry = (Get-Content -LiteralPath "$name.sha256" -Raw).TrimEnd()
    if ($entry -cnotin @("$hash  $name", "$hash *$name")) {
        throw 'SHA-256 mismatch'
    }
    New-Item -ItemType Directory -Path verum-bin | Out-Null
    Expand-Archive -LiteralPath $name -DestinationPath verum-bin
    & .\verum-bin\verum.exe --version
}
```

### PATH の設定と Verum の更新 {#staying-current}

安定版の `--version` は、タグの先頭の `v` を除いたバージョンを `verum X.Y.Z` の形式で表示します。どのフォルダーからでも `verum` を実行するには、`verum-bin` の絶対パスを `PATH` に追加し、新しいターミナルを開きます。

Linux と macOS では `command -v verum`、PowerShell では `Get-Command verum -All` を実行します。別のバージョンが先に見つかる場合は `PATH` のディレクトリの順序を調整し、`verum --version` を再実行します。

更新時は新しいフォルダーで同じ手順を繰り返し、新しいバージョンが起動することを確認してから `PATH` を変更します。

## ソースからのビルド {#build-from-source}

この手順ではツールチェーンを自分でコンパイルします。[ビルド済みマトリクス](#supported-platforms)外のプラットフォームを使用する場合、安定した固定リファレンスが必要な場合、またはコンパイラ自体を開発する場合に利用してください。Verum コンパイラはホスト言語で記述されており、**nightly** ツールチェーンを必要とする不安定な機能を使用しています。以下のホスト前提条件をインストールした後、`cargo build` がコンパイラのビルドと LLVM の準備を管理します。このビルド自動化は、生成される実行ファイルに共有ライブラリ依存関係がないことを意味するものではありません。

### 1. 前提条件のインストール {#1-install-prerequisites}

Verum のビルドに必要なのは Rust ツールチェーンと標準の C/C++ ビルド必須ツールのみです。初回ビルド時に `cargo build` がその他すべて（LLVM のソースビルドを含む）を自動的に取得します。

| ツール | バージョン | 備考 |
|---|---|---|
| **Rust nightly** | [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) で固定された厳密なチャネル | 初回ビルド時に `cargo` がツールチェーンファイルを読み取り、正しい nightly を自動的にダウンロードします。 |
| **C++ コンパイラ** | clang 12+、gcc 9+、または MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 推奨（Make でも動作します） | ビルドが大幅に高速化されます。 |
| **Git** | 2.30+ | サブモジュールの取得および自動クローンされるネイティブ依存関係に使用します。 |
| **ディスク** | 空き約 50 GB | 大半は一時的なビルド状態であり、最終的なツリーは約 3 GB 程度に収まります。 |
| **RAM** | 16 GB 推奨 | ピーク時のリンクステップで約 12〜14 GB を使用します。 |

#### プラットフォームごとのインストール {#per-platform-install}

**Ubuntu / Debian (22.04+):**

```bash
sudo apt update
sudo apt install -y \
    build-essential cmake ninja-build git pkg-config \
    libzstd-dev libxml2-dev libssl-dev curl
```

**Fedora / RHEL 9+:**

```bash
sudo dnf install -y \
    @development-tools cmake ninja-build git pkgconf-pkg-config \
    libzstd-devel libxml2-devel openssl-devel curl
```

**Arch Linux:**

```bash
sudo pacman -S --needed base-devel cmake ninja git pkgconf zstd libxml2 openssl curl
```

**macOS (Homebrew):**

```bash
xcode-select --install        # Apple の C/C++ ツールチェーン
brew install cmake ninja git zstd
```

Apple Command Line Tools が `clang`、`make`、`ar` などを提供し、残りを Homebrew で補います。macOS には `git` と `curl` が最初から含まれています。

**Windows:**

ネイティブ MSVC ビルドは、リポジトリ内のネイティブビルドスクリプトでサポートされていません。上記のいずれかの Linux レシピとともに **WSL2** を使用するか（推奨）、以下のパッケージを入れた **MSYS2 / Git-Bash** を使用してください。

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Windows でツリー内 LLVM ビルドを完全に回避したい場合は、`VERUM_LLVM_DIR` 環境変数でビルド済み LLVM ツリーを指定してください（[トラブルシューティング](#troubleshooting)を参照）。

#### rustup + nightly のインストール {#install-rustup-nightly}

まだ `rustup` をインストールしていない場合:

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

`rustup` をインストールすると、初回ビルド時に `cargo` がリポジトリルートの `rust-toolchain.toml` を読み取り、正しい nightly チャネルを自動的にダウンロードするため、手動で `rustup default nightly` を実行する必要はありません。ツールチェーンファイルでは適切なコンポーネント（`rustfmt`、`clippy`、`rust-src`、`rust-analyzer`）も固定されているため、エディタ連携も追加設定なしで動作します。

### 2. サブモジュールを含めてクローンする {#2-clone-with-submodules}

リポジトリにはバンドルされた SMT ソルバのソースやいくつかのネイティブ依存関係が Git サブモジュールとして含まれています。これらも同時に取得されるよう `--recursive` を付けてクローンしてください。

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

すでに `--recursive` なしでクローンしてしまった場合:

```bash
git submodule update --init --recursive
```

### 3. Verum コンパイラのビルドとインストール {#3-build-install-the-verum-compiler}

以下のどちらの方法を選んでも同じバイナリが生成されます。違いは `cargo` が `$PATH` 上に配置してくれるかどうかだけです。

**方法 A — `cargo install`（推奨）:** `~/.cargo/bin`（`rustup` によってすでに `$PATH` に追加されています）へバイナリを配置します。

```bash
cargo install --path crates/verum_cli --force
```

`--force` は既存のインストールを新しくビルドしたバイナリで上書きします。初回実行時はこのフラグを省略してください。

**方法 B — `cargo build` + 手動インストール:** バイナリを `target/release/` 以下に保持し、任意の場所へコピーします。

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# または sudo を使わない場合:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # または ~/.zshrc
```

どちらの方法でも、初回は以下のエンドツーエンドの処理が同じように実行されます。

- バンドルされた SMT ソルバのコンパイルと静的リンク
- ネイティブ LLVM 依存関係のツリー内での自動ビルドおよびインストール（4 コア環境で約 30〜60 分、cargo の `warning:` 行以外は出力なし）
- 完全なデフォルト機能セット（`default = ["runtime", "embedded-aot", "embedded-studio"]`。ここで `runtime` は `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache`、および `ipfs` を有効にします）を有効にした全ワークスペースクレートのコンパイル

バンドルされた SMT エンジン（`verum_smt`）、埋め込み LLVM AOT コード生成（`embedded-aot`）、および埋め込み Verum Studio（`embedded-studio`）を含め、ユーザー向けのすべての機能はデフォルトで ON になっています。`embedded-aot` または `embedded-studio` を除外すると、組み込みの AOT コンパイルや Studio を持たない CLI がビルドされ、それらの機能が引き続き必要な場合は対となる `verum-aot` / `verum-studio` バイナリが必要になります。

1 回限りの LLVM ビルドに加えて、Rust ワークスペース自体のビルドに **10〜25 分**かかります。2 回目以降のビルドでは変更されていない依存関係が再利用されます。コンパイラまたは標準ライブラリを変更すると組み込み標準ライブラリアーカイブが再ビルドされる場合があるため、インクリメンタルビルドでも相応の時間がかかることがあります。

### 4. 動作確認 {#4-verify}

```bash
verum --version
verum info --all
```

`verum info --all` がリンクされた LLVM 23.1.8 のバージョンとコンポーネント概要を出力することを確認してください。

### カスタム Cargo 機能ビルド {#custom-cargo-feature-builds}

`verum_cli` は `default = ["runtime", "embedded-aot", "embedded-studio"]` を定義しており、`runtime` によって `parallel-compilation`、`incremental`、`profiling`、`verification`、`distributed-cache`、`redis-cache`、および `ipfs` が有効になります。形式検証エンジン（`verum_smt`）は `verum_cli` の無条件な依存関係である一方、LLVM AOT コード生成（`verum_codegen`、`verum_llvm`、`verum_llvm_sys`、`verum_compiler/aot`）は `embedded-aot` の背後でオプショナルになっており、Verum Studio（`verum_workbench`）は `embedded-studio` の背後でオプショナルになっています。`embedded-aot` または `embedded-studio` を除外すると、組み込みの AOT コンパイルや Studio を持たない CLI がビルドされます（これらのワークフローを使用する場合は兄弟バイナリの `verum-aot` / `verum-studio` が必要になります）。

組み込みの AOT コード生成と Studio を維持したまま、オプションの分散キャッシュ、Redis、および IPFS 機能を除外するには、`--no-default-features` を渡し、必要な機能だけを有効にしてください。

```bash
cargo build --release -p verum_cli \
    --no-default-features \
    --features embedded-aot,embedded-studio,parallel-compilation,incremental,profiling
```

LLVM なしのインタプリタ専用ホスト CLI を意図的に構築したい場合は `embedded-aot` を外してください。あるいは `embedded-aot` を維持したまま `VERUM_LLVM_DIR` でビルド済み LLVM 23.1.8 インストールを指定して、ツリー内 LLVM ビルドをスキップすることもできます。

## リリースの選び方 {#versioned-releases-once-tagged}

[Verum のリリース一覧](https://github.com/verum-lang/verum/releases)から `vX.Y.Z` 形式の固定バージョンを選びます。`-rc.1` などの接尾辞はプレリリースを示します。`dev` の内容は更新されるため、同じ環境を再現するには正確なタグ、ターゲットトリプル、アーカイブのチェックサムを記録してください。

リリースに `downloads.json` が含まれる場合は、`channel` が `stable` であり、`tag` が選んだバージョンと一致することを確認します。`downloads` から OS と CPU アーキテクチャに合う項目を選びます。`experimental: true` のプラットフォームは安定版でも実験的サポートの対象です。

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS
verum-<tag>-<triple>.zip         # Windows
```

`filename` に記載されたファイルをダウンロードし、展開前に SHA-256 を `sha256` または `SHA256SUMS` と照合します。`stdlib_sha256` は実行ファイルに組み込まれた標準ライブラリのハッシュです。`<filename>.stdlib.json` にはアーカイブの検査結果、スクリプトの実行結果、誤りを加えたスクリプトの診断結果が記録されます。

## インストールの確認 {#verify-the-install}

`PATH` から実行したバージョンが展開直後に確認したものと一致するか確認します。`verum info --all` にはコンパイラの構成要素、機能、リンクされた LLVM のバージョンが表示されます。出力を絞るには `verum info --features` または `verum info --llvm` を使います。

```bash
verum --version
verum info --all
```

### インストールの健全性チェック {#check-installation-health}

プロジェクトのディレクトリで `verum doctor` を実行します。インストール状態、キャッシュ、コンテンツストア、権限の構文を確認できます。`verum.lock` は現在のディレクトリでのみ検索します。ファイルがない場合、`project_lockfile` は `pass` になり、検査を省略したことが表示されます。

```bash
verum doctor
verum doctor --json --strict
```

CI では各行を個別の JSON オブジェクトとして読み取ります。各検査には `id`、`status`、`summary` があり、`hint` が付くこともあります。`verum.lock` を読み取れない場合など、警告のみのときの終了コードは通常 `0`、`--strict` を指定すると `1` です。検査に失敗した場合はどちらも `2` を返します。

[CLI の健全性チェックと診断](/ja/docs/tooling/cli#health-diagnostics-verum-doctor)

### 検証スタックの診断 {#diagnose-the-verification-stack}

`verum smt-info` で利用可能なエンジン、機能、戦略を確認できます。`verum smt-info --json` は単一の JSON オブジェクトを返します。必要な機能がない場合は、まず `engines` と `capabilities` を確認してください。このコマンドはプロジェクトの証明を検査せず、タイムアウトの設定も表示しません。

```bash
verum smt-info
verum smt-info --json
```

## シェル補完 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — $fpath 上の任意のディレクトリに一度だけインストールします
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` は `bash`、`zsh`、`fish`、`powershell`、`elvish` のいずれかを受け付けます。インストール済みバイナリでサポートされている選択肢を確認するには `verum completions --help` を実行してください。

## Verum プログラムのクロスコンパイル {#cross-compiling-verum-programs}

プロジェクトでは `--target`、`--target-cpu`、`--target-features` がそれぞれ `[llvm]` の対応するフィールドを上書きします。`[cross_compile]` はターゲット、sysroot、リンカーを選択しません。

リンクの前に再配置可能なオブジェクトを調べるには `--emit-obj` を使います。WASI の例ではオブジェクトの生成までを行います。実行可能なモジュールを作るには、適切な起動コードを使って別途リンクする必要があります。

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target wasm32-wasi --emit-obj -o target/wasi.o
```

ベアメタル用の静的 ELF には、ボード専用のリンカースクリプトと起動オブジェクトが必要です。「[クロスコンパイル](/ja/docs/tooling/build-system#cross-compilation)」を参照してください。

## プロジェクトマニフェスト（`verum.toml`） {#project-manifest-verum-toml}

プロジェクトでは `verum.toml` マニフェストを使用します（大文字小文字を区別するファイルシステムでは先頭が大文字の `Verum.toml` も受け付けます）。トップレベルセクションは `[verum]` ではなく `[cog]` です。

```toml
[cog]
name = "my-project"
version = "0.1.0"
description = "Example project"

[language]
profile = "application"          # application | systems | research

[dependencies]
# 例: http = "1.0"

[verify]
default_strategy = "static"      # runtime | static | fast | formal | proof | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
# target_triple = "riscv32-unknown-elf"
# target_cpu = "generic-rv32"
# target_features = "+m,+c"

[profile.release]
# opt_level = 3
# verification = "runtime"
```

その他のアクティブなセクションには `[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[linker]`（`[linker].lto = "thin" | "full"` を含む）、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、および `[debug]` があります。上書きしたいフィールドのみを記述すればよく、デフォルト値は組み込まれています。

マニフェストパーサーは `[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`、および将来を見据えた `[build]` キー（`target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`）も受理しますが、これらは現在コード生成では機能しません — アクティブな最適化、ターゲット、および LTO の制御には `[profile.*]`、`[llvm].target_triple`（または CLI の `--target`）、および `[linker].lto` を使用してください。`[build]` 内では、`strict_codegen` と `windows_subsystem` がビルドパイプラインに実際に組み込まれています。

`verum.toml` 内で特定の `verum` ツールチェーンバージョンをピン留めする機能はサポートされていません。インストール層でバイナリを固定してください。

## IDE 連携 {#ide-integration}

### VS Code {#vs-code}

Marketplace から [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) をインストールするか、ターミナルで次のコマンドを実行します。VS Code 1.150 以降が必要です。

```bash
code --install-extension MaximSereda.verum-vscode
```

拡張機能は `$PATH` 上の `verum` を自動検出し、任意の `.vr` ファイルで `verum lsp` を起動します。機能一覧、コマンド、設定、およびトラブルシューティングの詳細は **[VS Code 拡張機能](/ja/docs/tooling/vscode-extension)** を参照してください。

### Neovim (nvim-lspconfig) {#neovim-nvim-lspconfig}

```lua
require('lspconfig').verum = {
  default_config = {
    cmd = { 'verum', 'lsp' },
    filetypes = { 'verum' },
    root_dir = require('lspconfig.util').root_pattern('Verum.toml', 'verum.toml'),
    settings = {
      verum = {
        verify = { strategy = 'static' },
        inlayHints = { refinements = true, contexts = true },
      },
    },
  },
}

vim.filetype.add({ extension = { vr = 'verum' } })
```

### Emacs (lsp-mode) {#emacs-lsp-mode}

```elisp
(add-to-list 'lsp-language-id-configuration '(verum-mode . "verum"))
(lsp-register-client
 (make-lsp-client :new-connection (lsp-stdio-connection '("verum" "lsp"))
                  :major-modes '(verum-mode)
                  :server-id 'verum))
```

### Helix {#helix}

```toml
# ~/.config/helix/languages.toml
[[language]]
name = "verum"
file-types = ["vr"]
language-servers = ["verum-lsp"]

[language-server.verum-lsp]
command = "verum"
args = ["lsp"]
```

## アンインストール {#uninstall}

アーカイブからインストールした場合は、`PATH` から `verum-bin` のパスを削除します。フォルダーを削除する前に、展開したファイル以外に何もないことを確認します。Cargo でインストールした場合は `cargo uninstall verum_cli` を実行します。手動でコピーした場合はパスを確認し、そのコピーだけを削除してください。

コンパイラを削除しても、ユーザーディレクトリ `~/.verum/` は残ります。ここには設定、署名鍵、検証統計、キャッシュ（コンパイル済みスクリプト実行ファイルを含む）、および `verum stdlib install` でインストールしたオプションの標準ライブラリソース SDK が含まれる場合があります。このディレクトリを削除する前に、必要な設定や鍵を退避してください。プロジェクトのソースファイルはそれぞれのディレクトリに保存されています。

## トラブルシューティング {#troubleshooting}

### リリースアーカイブ URL で `404: Not Found` が発生する {#404-not-found-on-the-release-archive-url}

[リリースページ](https://github.com/verum-lang/verum/releases)でタグとファイル名を確認します。タグが存在しても該当のアーカイブがない場合があります。その場合は[ソースからビルド](#build-from-source)してください。

### `error: failed to download \`rustc nightly-...\`` が発生する {#error-failed-to-download-rustc-nightly}

リポジトリの `rust-toolchain.toml` が nightly チャネルを固定しており、初回ビルド時に `rustup` がダウンロードを試みます。ダウンロードに失敗する場合は、以下を確認してください。

* `rustup` がインストールされていること（`rustup --version`）。
* `rustup` が `https://static.rust-lang.org` に到達できること（プロキシ / 企業ファイアウォールの制限を確認）。
* 手動インストールを試すこと: `rustup toolchain install nightly`。

### ネイティブビルドが途中で失敗する {#native-build-fails-partway-through}

初回の `cargo build` はツリー内 LLVM ビルドを自動的に実行します。ここで失敗する場合、通常は Verum のバグではなく前提条件の不足を示しています。よくある失敗原因とインストールすべきものは以下のとおりです。

* `cmake: command not found` — ステップ 1 のプラットフォーム別レシピに従って CMake（3.20+）をインストールしてください。
* `ninja: command not found` — Ninja をインストールしてください（または `gmake` / `make` を使用すれば CMake がフォールバックします）。
* `c++: command not found` / `error: invalid C++ compiler` — プラットフォームの C++ ツールチェーン（Debian 系では `build-essential`、macOS では `xcode-select --install`、Windows では MSYS2 の `mingw-w64-x86_64-gcc`）をインストールしてください。
* `No space left on device` — LLVM ビルドには約 50 GB の一時ディスク容量が必要です。`target/` と `llvm/build/` を掃除して空き容量を確保してください。
* リンク中に OOM killer によってビルドが強制終了される — `cargo build` の前に `CMAKE_BUILD_PARALLEL_LEVEL=2`（またはそれ以下）を設定して、並列リンクステップのメモリ使用量を制限してください。

LLVM のインストールが完了したにもかかわらずビルドがエラーになる場合:

```bash
ls llvm/install/bin/llvm-config   # 存在するはずです
```

自動ビルド後に `llvm-config` が見つからない場合、スクリプトが途中で終了したことを意味します。`llvm/build.log` で原因を確認し、問題を解決したうえで再度 `cargo build` を実行してください。ビルドは停止した箇所から再開されます。

### ビルド済み LLVM をビルドに指定する {#pointing-the-build-at-a-prebuilt-llvm}

Verum 互換の LLVM 23.1.8 ツリー（`llvm/llvm.toml` の project / target / `MinSizeRel` 構成に一致するもの）をすでにお持ちの場合は、`VERUM_LLVM_DIR` をエクスポートして自動ビルドをスキップできます。

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

`VERUM_LLVM_DIR` にインストール先の絶対パスを指定します。そのディレクトリで `bin/llvm-config --version` を実行し、出力が正確に `23.1.8` であることを確認してください。ヘッダー、静的ライブラリ、ツールは同じリリースのものを使います。外部ツールでビットコードを処理する場合は、同じバージョンの `llvm-link`、`opt`、`llc` が入った別のディレクトリを `VERUM_LLVM_BIN_DIR` に指定できます。

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

このエラーは、ダウンロードしたホスト実行ファイルの依存関係に関するものです。`readelf --version-info` と `readelf -d` でそのアセット自体を検査してください。すべてのローリングビルドに対して普遍的な glibc 最小バージョンが確立されているわけではありません。互換性のあるホストビルドを使用するか、システムのツールチェーンを使って[ソースからビルド](#build-from-source)してください。現在のリリースマトリクスは GNU/Linux トリプルであり、独立した musl アセットはありません。ホスト CLI の libc 依存は許可されていますが、そのシンボルバージョンは対象 OS ベースラインと一致している必要があります。これは[生成された AOT プログラムに対する厳格な libc 非依存要件](/ja/docs/architecture/no-libc-architecture)とは別の話です。

### macOS: "cannot be opened because the developer cannot be verified" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

Gatekeeper は有効なままにしてください。macOS が開発元を確認できない場合は [Apple のガイド](https://support.apple.com/en-us/102445)を参照してください。入手元を確認できないファイルは開かず、[ソースからビルド](#build-from-source)してください。

### `verum: command not found` {#verum-command-not-found}

`./verum-bin/verum --version`、PowerShell では `.\verum-bin\verum.exe --version` で展開したファイルを確認します。実行できた場合は [PATH の設定](#staying-current)を確認してください。

### SMT 検証がタイムアウトする {#smt-verification-times-out}

マニフェストで検証義務ごとのタイムアウトを引き上げます。

```toml
[verify]
solver_timeout_ms = 10000
```

または、CLI でより長いタイムアウトを秒単位で指定する（`verum verify --timeout 180`、デフォルトは `120` 秒）か、単一の関数に `timeout`（ミリ秒単位）を付与します。

```verum
@verify(formal, timeout = 10000)
fn hard_to_prove() { ... }
```

### 企業プロキシがダウンロードをブロックする {#corporate-proxy-blocks-the-download}

`curl` は `https_proxy` / `HTTPS_PROXY` を尊重します。

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

`cargo` / `rustup` についても同様で、どちらもクレートやツールチェーンの取得時に標準の `HTTPS_PROXY` 環境変数を尊重します。

## 次のステップ {#next-steps}

- **[Hello, World](/ja/docs/getting-started/hello-world)** — 最初のプログラムを書いて実行します。
- **[メンタルモデルとロゼッタストーン](/ja/docs/getting-started/mental-model)** — Rust、TypeScript、Go、C++ との並置構文マップと 5 つの主要なパラダイムシフト。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 文脈の中で主要機能を概観します。
- **[プロジェクト構造](/ja/docs/getting-started/project-structure)** — `verum.toml`、モジュール、cog パッケージ、ワークスペースレイアウト。
- **[CLI リファレンス](/ja/docs/reference/cli-commands)** — 実装されているすべてのサブコマンドとフラグ。
