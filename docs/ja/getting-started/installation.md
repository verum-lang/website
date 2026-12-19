---
sidebar_position: 1
title: インストール
description: Verum をインストールします — Linux、macOS、Windows 向けの日次ビルド済み dev ビルドを取得するか、ソースからビルドします。
locale: "ja"
canonicalId: "getting-started/installation"
canonicalSha256: "1058f77556469e78"
slug: "/ja/docs/getting-started/installation"
---

# インストール {#installation}

Verum は**単一バイナリ** `verum` として配布されており、その中にコンパイラ、インタプリタ、LSP サーバー、Studio、フォーマッタ、テストランナーがすべて含まれています。リリースアーカイブはその実行ファイルをパッケージ化したものです。現在のビルドではシステムまたはサードパーティの共有ライブラリが引き続き必要な場合があります。下記の[依存関係の現状](#what-the-verum-binary-itself-links-against)を参照してください。

入手方法は 2 つあります。

- **[dev ビルド](#dev-builds-rolling-release)** — サポート対象全 6 プラットフォーム向けのビルド済みバイナリです。**毎日**自動的にリビルドされ、ローリングの `dev` リリースに公開されます。ツールチェーンの準備もコンパイルも不要なため、Verum を試す最速の方法です。
- **[ソースからのビルド](#build-from-source)** — ツールチェーンを自分でコンパイルします。ビルド済みマトリクスに含まれないプラットフォーム向けの場合や、コンパイラ自体を開発したい場合に必要です。

:::info{title="プレリリースですが、毎日ビルド済みバイナリが提供されます"}

Verum はまだバージョン付きの `0.1.0` リリースをタグ付けしていません。言語自体が現在も活発な開発途上にあります。その代わり、継続的インテグレーションのジョブが**ローリング `dev` リリース**を公開しています。日次スケジュールで全プラットフォームマトリクスがリビルドされ、単一の [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) タグが新しくビルドされたコミットへ強制移動されるため、アセットは常に直近の `main` コミットの 1 つを反映しています。これらは最先端の開発版ビルドであり、日々急速に変化する点にご注意ください。下記の **[dev ビルド](#dev-builds-rolling-release)** を参照してください。

最初の `v*` タグが打たれた際には、[リリースワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)からバージョン付きアーカイブ（`verum-v0.1.0-<triple>.tar.gz`）が配布されます。[バージョン付きリリース](#versioned-releases-once-tagged)セクションは、そのフローに向けた将来のリファレンスとして残しています。
:::

## サポート対象プラットフォーム {#supported-platforms}

ローリング `dev` リリースでは、毎日 **6 つ**のターゲットトリプルをビルドしています。そのうち 5 つは非実験的（通常サポート）であり、Windows-on-ARM はベストエフォートでビルドされるため、日によってはアセットに含まれない場合があります。

| プラットフォーム | ターゲットトリプル | dev ビルド |
|----------|---------------|-----------|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ 毎日 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ 毎日 |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ 毎日 |
| macOS Intel | `x86_64-apple-darwin` | ✅ 毎日 |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ 毎日 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ 実験的 |
| Linux musl / その他 | — | ソースからビルド |

このマトリクス以外の環境では、[ソースからのビルド](#build-from-source)が必要です。

### `verum` バイナリ自体がリンクする対象 {#what-the-verum-binary-itself-links-against}

**ホスト側の `verum` CLI およびそのインタプリタは、libc およびベースラインのシステムライブラリを使用する場合があります**。デプロイ上の要件は、ダウンロードしたツールがドキュメント化されたサポート対象 OS のクリーンなインストール環境上で、別途サードパーティライブラリをインストールすることなく動作することです。厳格な libc 非依存（no-libc）コントラクトが適用されるのは、[生成された AOT プログラム](#what-programs-compiled-by-verum-build-link-against)に対してです。

再利用可能な [バイナリビルドワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/build-verum.yml) は、通常の Rust GNU/Linux および MSVC/Windows ホストターゲットを使用しています。これにより汎用的な最小 glibc バージョンが保証されたり、クリーン環境でのポータビリティが証明されたりするわけではありません。依存関係は実際のアセットごとに確認する必要があります。

| プラットフォーム | CLI 互換性チェック |
|----------|-------------------------|
| Linux | ELF インタプリタ、`NEEDED` ライブラリ、シンボルバージョン（`readelf -l`、`readelf -d`、`readelf --version-info`）をサポート対象のディストリビューションベースラインと比較します。 |
| macOS | `otool -L` のインポートとデプロイメントターゲットを確認します。システムライブラリは使用可能ですが、クリーンなインストール環境で外部の Homebrew パスが必須になってはいけません。 |
| Windows | PE インポート（`dumpbin /imports`）をサポート対象の Windows ベースラインと照合して確認します。CLI での CRT 使用は許可されていますが、インポートされる各ランタイムコンポーネントの可用性を検証する必要があります。 |

リリース固有の依存関係調査結果は[アーティファクト検査レポート](https://github.com/verum-lang/verum/blob/main/docs/architecture/no-libc-dev-artifacts-2026-10-04.json)に記録されており、検査対象のダウンロード物が特定されています。ローリングアセットは変化する可能性があるため、配布予定の正確なバイナリを確認してください。パッケージ化された実行ファイルが存在すること自体は、クリーン OS との互換性を証明しません。

絶対パスの Homebrew インポートがあると、クリーン macOS 要件を満たせません。Linux では、要求される glibc シンボルバージョンおよび他の共有ライブラリを対象ディストリビューションと比較してください。Windows では、サポート対象のベースライン環境における CRT の可用性を確認してください。別途再頒布可能パッケージのインストールを要求する場合は、デプロイ要件に違反します。

ソースビルドには[後述](#build-from-source)のホストツールが必要ですが、それらのビルドツールはエンドユーザーの実行時要件ではありません。[アーキテクチャページ](/ja/docs/architecture/no-libc-architecture)では、CLI の互換性チェックと生成された AOT プログラムの厳格なチェックを区別して解説しています。

SMT バックエンドはバイナリ内に同梱されており、機能プロファイル（[SMT ルーティング](/ja/docs/verification/smt-routing)）経由でルーティングされます。デフォルトのワークフローでは別途ソルバーをインストールする必要はありません。`verum audit --external-prover-replay` を実行する場合は、選択した外部証明器をインストールしてください。デフォルトの選択は Lean 4、Coq / Rocq、および Isabelle/HOL です。[外部証明器による検証](/ja/docs/architecture/external-prover-verification)

### `verum build` でコンパイルされたプログラムがリンクする対象 {#what-programs-compiled-by-verum-build-link-against}

生成された AOT プログラムは、以下の厳格なランタイム境界に従う必要があります。

| ターゲット | 必須ランタイム境界 | エントリーポイント |
|--------|---------------------------|-------------|
| Linux | 直接カーネルシステムコール、libc 非依存 | `_start` |
| macOS | `libSystem.B.dylib`。明示的に使用する GPU フレームワークは依存関係を追加 | `main` |
| Windows | `ntdll.dll` + `kernel32.dll`、MSVC CRT / UCRT 非依存 | `mainCRTStartup` |
| FreeBSD | 直接カーネルシステムコール、libc 非依存 | `_start` |
| 組み込み / ベアメタル | OS ランタイムなし | `Reset_Handler` |
| WASM-WASI | WASI ホストインポート | `_start` |

`NoLibcConfig` はネイティブリンカ構成を記述していますが、一部のコンパイラドライバリンクでは引き続きデフォルトライブラリが使用される場合があり、ターミナル出力パスにもターゲット固有の移行作業が残っています。通常の数値出力では現在、独自実装のフォーマッタと共通のターゲット対応ライターが使用されていますが、限定的な生成コードチェックによってすべてのランタイムパスや公開バイナリが保証されるわけではありません。したがって、AOT や `--static-link` を選択しただけでは libc 非依存の適合性は証明されません。[検証手順](/ja/docs/architecture/no-libc-architecture#5-verification-procedure)に従って実際の出力を監査してください。静的 ELF であることを主張するには、ターゲットトリプルやコンパイル成功から推測するのではなく、生成された ELF 自体を検査する必要があります。

## dev ビルド（ローリングリリース） {#dev-builds-rolling-release}

現時点で Verum を実行する最も手軽な方法は、ローリング [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) リリースからビルド済みバイナリをダウンロードすることです。ダウンロードしたアセットを使用するために LLVM や Verum をコンパイルする必要はありませんが、[共有ライブラリの要件](#what-the-verum-binary-itself-links-against)は引き続き適用されます。

**`dev` リリースの仕組み:** GitHub Actions のジョブが全 6 トリプルのプラットフォームマトリクスを**毎日 1 回（06:00 UTC）** — および重要な修正後にオンデマンドで — リビルドし、単一の `dev` タグをそのビルド済みコミットへ強制移動してすべてのアセットを置き換えます。そのため、このリリースには常に直近の `main` コミット 1 つ分のバイナリが格納され、毎日更新されます。`0.1.0` リリース前の段階では、新しいリリースオブジェクトが際限なく蓄積することはありません。

:::caution{title="これらは開発スナップショットです"}
`dev` バイナリは `main` の先端を追跡しているため、日によって動作が変わることがあります。言語を試したり進捗を追いかけたりするには最適ですが、プロジェクトで安定した基準点が必要な場合はソースビルドでコミットを固定してください。dev ビルド間での後方互換性はまだ保証されていません。
:::

各実行ではトリプルごとに `verum-dev-<triple>.tar.gz`（Linux / macOS）または `verum-dev-<triple>.zip`（Windows）アーカイブと、対応する `.sha256` が公開されます。内部に含まれるバイナリが、[上述](#what-the-verum-binary-itself-links-against)の `verum` ツールチェーンです。

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Linux ARM64 の場合は、すべての URL 内の `x86_64-unknown-linux-gnu` を `aarch64-unknown-linux-gnu` に置き換えてください。

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper がダウンロード済みバイナリを検疫するため、拡張属性を解除:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Intel macOS の場合は、`aarch64-apple-darwin` を `x86_64-apple-darwin` に置き換えてください。

### Windows (x64) {#windows-x64}

[`dev` リリース](https://github.com/verum-lang/verum/releases/tag/dev)から `verum-dev-x86_64-pc-windows-msvc.zip` とその `.sha256` をダウンロードして検証し、`verum.exe` を `PATH` に通します。

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# 検証（2つのハッシュを比較）:
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# $env:USERPROFILE\verum を PATH に追加してから実行:
verum --version
```

Windows-on-ARM（`aarch64-pc-windows-msvc`）はベストエフォートでビルドされるため、日によっては存在しないことがあります。アセットがない場合は（WSL2 経由の）ソースビルドにフォールバックしてください。

### 最新版の維持 {#staying-current}

`verum upgrade` コマンドはありません。最新の dev ビルドへ更新するには、お使いのプラットフォーム向けのアーカイブを再度ダウンロードし、既存のバイナリを置き換えてください。上記の `dev` URL は常に最新の日次ビルドを指しています。すでに実行中のプロセスは、再起動するまで古い inode を開いたまま保持します。

## ソースからのビルド {#build-from-source}

この手順ではツールチェーンを自分でコンパイルします。[ビルド済みマトリクス](#supported-platforms)に含まれないプラットフォーム向けの場合、安定した固定バージョンの参照が必要な場合、あるいはコンパイラ自体をハックする場合に使用します。Verum コンパイラはホスト言語で記述されており、**nightly** ツールチェーンを必要とする不安定（unstable）機能を使用しています。下記のホスト前提ツールをインストールした後は、`cargo build` がコンパイラのビルドと LLVM の準備を自動的に管理します。このビルド自動化は、生成された実行ファイルに共有ライブラリ依存関係がないことを意味するものではありません。

### 1. 前提ツールのインストール {#1-install-prerequisites}

Verum のビルドに必要なのは Rust ツールチェーンと標準的な C/C++ ビルド環境だけです。初回ビルド時に、それ以外のすべて（LLVM のソースビルドを含む）を `cargo build` が自動的に取得します。

| ツール | バージョン | 備考 |
|------|---------|-------|
| **Rust nightly** | [`rust-toolchain.toml`](https://github.com/verum-lang/verum/blob/main/rust-toolchain.toml) で固定されている正確なチャンネル | 初回ビルド時に `cargo` がツールチェーンファイルを読み込み、適切な nightly を自動的にダウンロードします。 |
| **C++ コンパイラ** | clang 12+、gcc 9+、または MSVC 2019+ | |
| **CMake** | 3.20+ | |
| **Ninja** | 推奨（Make でも動作） | ビルドが大幅に高速化されます。 |
| **Git** | 2.30+ | サブモジュールの取得および自動クローンされるネイティブ依存関係に使用します。 |
| **ディスク空き容量** | 約 50 GB | 大半は一時的なビルド状態であり、最終的なツリーは約 3 GB に落ち着きます。 |
| **RAM** | 16 GB 推奨 | リンク工程のピーク時には約 12–14 GB を使用します。 |

#### プラットフォーム別のインストール {#per-platform-install}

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

Apple Command Line Tools が `clang`、`make`、`ar` などを提供し、残りを Homebrew で補います。macOS には `git` と `curl` が標準で含まれています。

**Windows:**

ネイティブの MSVC ビルドはリポジトリ内のネイティブビルドスクリプトではサポートされていません。上記の Linux 手順のいずれかを用いた **WSL2**（推奨）か、以下のパッケージを入れた **MSYS2 / Git-Bash** を使用してください。

```bash
pacman -S --needed mingw-w64-x86_64-gcc mingw-w64-x86_64-cmake \
    mingw-w64-x86_64-ninja git pkgconf zstd
```

Windows 上でリポジトリ内 LLVM ビルドを完全に回避したい場合は、`VERUM_LLVM_DIR` 環境変数でビルド済みの LLVM ツリーを指定してください（[トラブルシューティング](#troubleshooting)を参照）。

#### rustup + nightly のインストール {#install-rustup-nightly}

まだ `rustup` をインストールしていない場合は次を実行します。

```bash
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source $HOME/.cargo/env
```

`rustup` をインストールすると、初回ビルド時に `cargo` がリポジトリルートの `rust-toolchain.toml` を読み込み、適切な nightly チャンネルを自動的にダウンロードします。手動で `rustup default nightly` を実行する必要はありません。ツールチェーンファイルでは適切なコンポーネント（`rustfmt`、`clippy`、`rust-src`、`rust-analyzer`）も固定されているため、追加設定なしでエディタ統合が動作します。

### 2. サブモジュール付きでクローン {#2-clone-with-submodules}

リポジトリには同梱の SMT ソルバーソースやいくつかのネイティブ依存関係が Git サブモジュールとして含まれています。それらも同時に取得するため、`--recursive` 付きでクローンしてください。

```bash
git clone --recursive https://github.com/verum-lang/verum
cd verum
```

すでに `--recursive` なしでクローン済みの場合は次を実行します。

```bash
git submodule update --init --recursive
```

### 3. Verum コンパイラのビルドとインストール {#3-build-install-the-verum-compiler}

どちらの方法でも同じバイナリが生成されます。違いは、`cargo` が自動的に `$PATH` の通った場所へ配置するかどうかだけです。

**方法 A — `cargo install`（推奨）:** `~/.cargo/bin`（`rustup` によってすでに `$PATH` に追加されています）にバイナリを配置します。

```bash
cargo install --path crates/verum_cli --force
```

`--force` は以前インストールされたバイナリを新しくビルドしたバイナリで上書きします。初回実行時はフラグを省略しても構いません。

**方法 B — `cargo build` + 手動インストール:** バイナリを `target/release/` 配下に生成し、任意の場所へ手動でコピーします。

```bash
cargo build --release -p verum_cli
sudo install -m755 ./target/release/verum /usr/local/bin/verum

# sudo を使わない場合:
mkdir -p ~/.local/bin
install -m755 ./target/release/verum ~/.local/bin/verum
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc   # または ~/.zshrc
```

どちらの方法でも、初回はエンドツーエンドで同じ作業が行われます。

- 同梱の SMT ソルバーがコンパイルされ、静的リンクされます。
- ネイティブの LLVM 依存関係がリポジトリ内で自動的にビルド・インストールされます（4 コア環境で約 30–60 分かかり、cargo の `warning:` 行以外は出力されません）。
- すべてのワークスペースクレートが完全なデフォルト機能セット（`verification`、`parallel-compilation`、`incremental`、`profiling`、`distributed-cache`、`redis-cache`、`ipfs`）付きでコンパイルされます。

ユーザーから利用可能なすべての機能はデフォルトで有効になっているため、`--features verification` のような指定を覚えておく必要はありません。機能を限定したバイナリを配布する特別な理由がある場合にのみ、個別の機能を無効化してください（例: 検証機能なしのビルドには `--no-default-features --features parallel-compilation`）。

1 回限りの LLVM ビルドに加えて、Rust ワークスペース自体のビルドに **10–25 分**かかります。2 回目以降のビルドでは変更されていない依存関係が再利用されます。コンパイラまたは標準ライブラリに変更があると組み込みの標準ライブラリアーカイブがリビルドされる可能性があるため、インクリメンタルビルドでも相応の時間がかかる場合があります。

### 4. 動作確認 {#4-verify}

```bash
verum --version
verum info --all
```

`verum info --all` の出力にバージョン `0.1.0` と LLVM-linked-21.x の行が表示されるはずです。

### 機能限定ビルド（選択した機能を除外する） {#stripped-builds-omit-selected-features}

デフォルトビルドにはユーザーから利用可能なすべての機能が含まれています。特定の理由（SMT ソルバーなしの CI コンテナ、組み込みツールチェーンなど）で一部を除外したい場合は、`--no-default-features` を渡し、実際に必要なサブセットだけを再度有効にしてください。

```bash
# 検証機能なしのビルド — `verum verify` と篩型チェックを除外します。
# `verum run` / `check` / `test` / REPL は引き続き動作します。
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM は常にリンクされます（コード生成バックエンドは機能フラグの背後にはありません）。LLVM ビルド自体を完全にスキップするには、現在 `VERUM_LLVM_DIR` でビルド済み LLVM を指定するか、ビルド済みバイナリのタグ公開を待つ必要があります。

## バージョン付きリリース（タグ付け後） {#versioned-releases-once-tagged}

最初の `v*` タグがプッシュされると、[リリースワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)によって自動生成のリリースノートを含む通常（非プレリリース）の GitHub リリースが公開され、dev ビルドと同じ 6 プラットフォームマトリクスとパッケージ形式でトリプルごとに 1 つのアーカイブが提供されます。変更されるのはファイル名内のバージョン文字列だけです。

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS（例: verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz）
verum-<tag>-<triple>.zip         # Windows
```

各アーカイブには対応する `.sha256` が付属し、リリース全体には統合された `SHA256SUMS` ファイルも含まれます。インストール手順は上記の [dev ビルド手順](#dev-builds-rolling-release) と同じです。`dev` URL の代わりにバージョン付き URL（`.../releases/download/<tag>/verum-<tag>-<triple>...`）を使用してください。最初のタグが打たれるまでは dev ビルドまたはソースビルドを使用してください。バージョン付き URL は 404 になります。

## インストールの確認 {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

ビルド、バックエンド、機能の詳細全体を確認するには `verum info --all` を使用します。

```bash
$ verum info --all
Verum Compiler Information
==================================================
Version: 0.1.0
Repository: https://github.com/verum-lang/verum

Features:
  ✓ Refinement types with SMT verification
  ✓ CBGR memory management (<15ns overhead)
  ✓ Bidirectional type checking
  ✓ Stream comprehensions
  ✓ Context system (DI)

LLVM Backend:
  Status: linked against LLVM 21.x

Components:
  Lexer:        verum_lexer v0.1.0
  Parser:       verum_parser + verum_fast_parser v0.1.0
  Type Checker: verum_types v0.1.0
  Kernel:       verum_kernel v0.1.0   (LCF-style trusted checker)
  SMT Solver:   solver-adapter pool (via verum_smt capability router)
  CBGR Runtime: verum_cbgr v0.1.0

Usage:
  Project commands: verum build, verum run, verum test
  Single file commands: verum run <file.vr>, verum check <file.vr>
  Verification: verum verify, verum audit --framework-axioms
  For help: verum --help
```

必要に応じて、`verum info --features` や `verum info --llvm` で出力を特定の項目だけに絞り込めます。

### インストールの健全性チェック {#check-installation-health}

```bash
verum doctor
```

このコマンドはコンパイラのバージョン、ユーザーディレクトリ、キャッシュ、コンテンツストア、パーミッション文法、および（存在する場合は）プロジェクトのロックファイルを検査します。機械可読なレポートを得るには `verum doctor --json` を使用してください。[CLI の健全性と診断](/ja/docs/tooling/cli#health-diagnostics-verum-doctor)を参照してください。

### 検証スタックの診断 {#diagnose-the-verification-stack}

ソルバーの診断には **`verum smt-info`** を使用します。

```bash
verum smt-info
```

SMT ソルバーの可用性、フォールバックルーティング、現在のモジュールごとのタイムアウト設定が報告されます。篩型の検証や `@verify(formal)` の検証義務が期待どおりに動かない場合は、まずここから確認してください。

## シェル補完 {#shell-completions}

```bash
# bash
verum completions bash | sudo tee /etc/bash_completion.d/verum > /dev/null

# zsh — $fpath 上のいずれかのディレクトリに1度インストール
verum completions zsh > "${fpath[1]}/_verum"

# fish
verum completions fish > ~/.config/fish/completions/verum.fish

# PowerShell
verum completions powershell >> $PROFILE
```

`verum completions` は `bash`、`zsh`、`fish`、`powershell`、`elvish` のいずれかを受け付けます。インストール済みのバイナリがサポートしている選択肢を確認するには `verum completions --help` を実行してください。

## Verum プログラムのクロスコンパイル {#cross-compiling-verum-programs}

コンパイラは `verum build` で `--target <triple>` フラグを受け付け、そのトリプルを LLVM コード生成器へそのまま渡します。

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

現在、**`verum target list`** / **`verum target add`** / **`verum sdk install`** コマンドはありません。実務上これは次のことを意味します。

- トリプル文字列は CLI によって検証されないため、バックエンドが認識しないトリプルを渡すと LLVM からエラーが返されます。
- 最終的なリンクには、プラットフォームのツール（`ld`、`lld`、またはそのプラットフォームのリンカ）とそのターゲットに必要な SDK/sysroot が必要です。これらは `verum` からは提供されないため、システムのパッケージマネージャや通常のクロスコンパイル環境を通じてインストールしてください。
- 組み込み / WASM の場合は、`verum.toml` 内の `[cross_compile]` と `[llvm]`（下記参照）を設定してターゲット CPU と機能を固定してください。

## プロジェクトマニフェスト（`verum.toml`） {#project-manifest-verum-toml}

プロジェクトでは `verum.toml` マニフェストを使用します（大文字・小文字を区別するファイルシステム上では先頭大文字の `Verum.toml` も受け付けられます）。トップレベルセクションは `[verum]` ではなく `[cog]` です。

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
default_strategy = "static"      # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # 任意 — ホストを上書き
target_cpu     = "native"
target_features = []

[build]
# ビルド時の調整項目
```

その他に実際にサポートされているセクションには、`[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]` があります。上書きしたいフィールドのみ記述すればよく、デフォルト値は組み込まれています。

マニフェスト内で特定の `verum` バージョンを固定する機能はまだ実装されていません。代わりにインストール層でバイナリを固定してください。

## IDE 統合 {#ide-integration}

### VS Code {#vs-code}

**Verum Language Support** 拡張機能をインストールします。

```
ext install verum-lang.verum
```

拡張機能は `$PATH` 上の `verum` を自動検出し、任意の `.vr` ファイルで `verum lsp` を起動します。機能の完全な一覧、コマンド、設定、トラブルシューティングについては **[VS Code 拡張機能](/ja/docs/tooling/vscode-extension)** を参照してください。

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

インストール時に使用した方法でコンパイラを削除します。

```bash
# cargo install でインストールした場合:
cargo uninstall verum_cli

# /usr/local/bin にコピーした場合:
sudo rm /usr/local/bin/verum
```

コンパイラを削除した後も、ユーザーディレクトリ `~/.verum/` は残ります。このディレクトリには設定、署名鍵、検証統計、キャッシュ（コンパイル済みスクリプト実行ファイルを含む）、および `verum stdlib install` でインストールした任意の標準ライブラリソース SDK が含まれる場合があります。ディレクトリを削除する前に、必要な設定や鍵を退避してください。プロジェクトのソースファイルはそれぞれのプロジェクトディレクトリに保存されています。

## トラブルシューティング {#troubleshooting}

### リリースアーカイブ URL での `404: Not Found` {#404-not-found-on-the-release-archive-url}

**バージョン付き** URL（`.../releases/download/v0.1.0/...`）が 404 になる場合は、そのようなタグがまだ存在していません（`v*` リリースはまだ作成されていません）。代わりに **[dev ビルド](#dev-builds-rolling-release)** または **[ソースからのビルド](#build-from-source)** を使用してください。

**dev** URL（`.../releases/download/dev/verum-dev-<triple>...`）が 404 になる場合は、ファイル名内のトリプルがご使用のプラットフォームと完全に一致しているか確認してください（例: `linux-x86_64` ではなく `x86_64-unknown-linux-gnu`）。アセット名には完全な LLVM ターゲットトリプルが使用されます。また、実験的な `aarch64-pc-windows-msvc` アセットは、その日のビルドが失敗した場合に実際に存在しないことがあります。その場合はソースからのビルドにフォールバックしてください。

### `error: failed to download \`rustc nightly-...\`` {#error-failed-to-download-rustc-nightly}

リポジトリの `rust-toolchain.toml` は nightly チャンネルを固定しており、`rustup` は初回ビルド時にそのダウンロードを試みます。ダウンロードに失敗した場合は次を確認してください。

* `rustup` がインストールされていること（`rustup --version`）。
* `rustup` が `https://static.rust-lang.org` に到達できること（プロキシや企業ファイアウォールによる制限がないこと）。
* 手動インストールを試すこと: `rustup toolchain install nightly`。

### ネイティブビルドが途中で失敗する {#native-build-fails-partway-through}

初回の `cargo build` ではリポジトリ内 LLVM ビルドが自動的に実行されます。これが失敗する場合、通常は Verum のバグではなく前提ツールの不足が原因です。よくある失敗とインストールすべきものは次のとおりです。

* `cmake: command not found` — ステップ 1 のプラットフォーム別手順に従って CMake（3.20+）をインストールしてください。
* `ninja: command not found` — Ninja をインストールしてください（あるいは `gmake` / `make` を使用してください。CMake がフォールバックします）。
* `c++: command not found` / `error: invalid C++ compiler` — プラットフォームの C++ ツールチェーンをインストールしてください（Debian 系では `build-essential`、macOS では `xcode-select --install`、Windows では MSYS2 の `mingw-w64-x86_64-gcc`）。
* `No space left on device` — LLVM ビルドには約 50 GB の一時ディスク容量が必要です。`target/` と `llvm/build/` を削除して空き容量を確保してください。
* リンク中に OOM Killer でビルドが強制終了する — `cargo build` の前に `CMAKE_BUILD_PARALLEL_LEVEL=2`（またはそれ以下）を設定し、並列リンク工程のメモリ使用量を抑えてください。

LLVM のインストールは完了したにもかかわらずビルドがエラーになる場合は次を確認してください。

```bash
ls llvm/install/bin/llvm-config   # 存在するはずです
```

自動ビルド後に `llvm-config` が見つからない場合、スクリプトが途中で終了したことを意味します。`llvm/build.log` で原因を確認し、修正した後に再度 `cargo build` を実行してください。ビルドは停止した箇所から再開されます。

### ビルド済み LLVM を指定してビルドする {#pointing-the-build-at-a-prebuilt-llvm}

すでに Verum 互換の LLVM 21 ツリー（`llvm/llvm.toml` のプロジェクト / ターゲット / `MinSizeRel` 構成に一致するもの）をお持ちの場合は、`VERUM_LLVM_DIR` をエクスポートして自動ビルドをスキップできます。

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

そのディレクトリには `bin/llvm-config` が含まれている必要があります。ビルドは起動時にメジャーバージョンを検証し、21 未満のものは拒否します。

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

このエラーは、ダウンロードしたホスト実行ファイルの依存関係に関する問題を示しています。該当のアセットを `readelf --version-info` と `readelf -d` で検査してください。すべてのローリングビルドに共通の汎用最小 glibc バージョンが定められているわけではありません。互換性のあるホストビルドを使用するか、お使いのシステムツールチェーンで[ソースからビルド](#build-from-source)してください。現在のリリースマトリクスには GNU/Linux トリプルのみが含まれており、別途 musl アセットはありません。ホスト CLI の libc 依存自体は許可されていますが、そのシンボルバージョンは公開されている OS ベースラインと一致している必要があります。これは[生成された AOT プログラムに対する厳格な libc 非依存要件](/ja/docs/architecture/no-libc-architecture)とは別の話です。

### macOS: "cannot be opened because the developer cannot be verified"（開発元を検証できないため開けません） {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

（ビルド済みアーカイブ配布時）Gatekeeper がダウンロードしたバイナリをブロックします。検疫用の拡張属性を解除してください。

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

バイナリが `$PATH` 上にありません。`/usr/local/bin`（Linux と macOS の両方でデフォルトの `$PATH` に含まれています）へ再インストールするか、使用したディレクトリを `$PATH` に追加してください。

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### SMT 検証がタイムアウトする {#smt-verification-times-out}

マニフェストで検証義務ごとのタイムアウト値を引き上げます。

```toml
[verify]
solver_timeout_ms = 10000
```

または、単一の関数に対して指定します。

```verum
@verify(formal, timeout_ms = 10000)
fn hard_to_prove() { ... }
```

### 企業プロキシがダウンロードをブロックする {#corporate-proxy-blocks-the-download}

`curl` は `https_proxy` / `HTTPS_PROXY` を参照します。

```bash
https_proxy=http://proxy.corp:3128 \
  curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
```

同じことが `cargo` / `rustup` にも当てはまります。どちらもクレートやツールチェーンを取得する際に標準の `HTTPS_PROXY` 環境変数を参照します。

## 次のステップ {#next-steps}

- **[Hello, World](/ja/docs/getting-started/hello-world)** — 最初のプログラムを書いて実行します。
- **[言語ツアー](/ja/docs/getting-started/tour)** — 主要な機能を文脈の中で把握します。
- **[プロジェクト構造](/ja/docs/getting-started/project-structure)** — `verum.toml`、モジュール、cog パッケージ、ワークスペースレイアウト。
- **[CLI リファレンス](/ja/docs/reference/cli-commands)** — すべての実際のサブコマンドとフラグ。
