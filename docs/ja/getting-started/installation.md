---
sidebar_position: 1
title: インストール
description: Verum をインストール — Linux、macOS、Windows 向けの日次ビルド済み dev バイナリの取得、またはソースからのビルド方法を解説します。
locale: "ja"
canonicalId: "getting-started/installation"
canonicalSha256: "25bb3711960fa006"
slug: "/ja/docs/getting-started/installation"
---

# インストール {#installation}

Verum は**単一のバイナリ** `verum` として配布されており、この中にコンパイラ、バイトコードインタープリタ、LLVM AOT バックエンド、LSP サーバ、Verum Studio、フォーマッタ、およびテストランナーがすべて含まれています。

## クイックインストール（30 秒） {#quick-install-30-seconds}

ローリングリリース [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) から日次ビルド済みバイナリをダウンロードし、`verum --version` で動作確認を行います。

**macOS (Apple Silicon):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

**Linux (x86_64):**

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

**Windows PowerShell**、**Linux ARM64**、**Intel macOS**、または SHA-256 検証コマンドが必要な場合は、**[dev ビルド（ローリングリリース）](#dev-builds-rolling-release)** へ進んでください。ツールチェーンを自分でコンパイルしたい場合は、**[ソースからのビルド](#build-from-source)** へ進んでください。クリーンな OS インストール環境での共有ライブラリ要件については、**[依存関係のステータス](#what-the-verum-binary-itself-links-against)** を参照してください。

:::info{title="プレリリースですが、毎日ビルド済みバイナリを公開しています"}

Verum はまだバージョン付きの `0.1.0` リリースをタグ付けしておらず、現在も活発な開発段階にあります。その代わり、継続的インテグレーション（CI）ジョブが**ローリング `dev` リリース**を公開しています。プラットフォームマトリクス全体が毎日定時で再ビルドされ、単一の [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) タグが新しくビルドされたコミットへ強制移動（force-move）されるため、そのアセットは常に最新の `main` コミットを反映しています。これらは最先端の開発ビルドであり、日ごとに急速な変更が入る可能性があります。詳細は下の **[dev ビルド](#dev-builds-rolling-release)** を参照してください。

バージョン付きアーカイブ（`verum-v0.1.0-<triple>.tar.gz`）は、最初の `v*` タグが付けられた際に[リリースワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)から配布されます。[バージョン付きリリース](#versioned-releases-once-tagged)セクションは、そのフローの将来のリファレンスとして残されています。
:::

## サポートされているプラットフォーム {#supported-platforms}

ローリング `dev` リリースでは、毎日 **6 つ**のターゲットトリプルをビルドしています。そのうち 5 つは非実験的（non-experimental）サポートであり、Windows-on-ARM はベストエフォートでビルドされるため、日によってはアセットが存在しない場合があります。

| プラットフォーム | ターゲットトリプル | dev ビルド |
|---|---|---|
| Linux x86_64 | `x86_64-unknown-linux-gnu` | ✅ 毎日 |
| Linux aarch64 | `aarch64-unknown-linux-gnu` | ✅ 毎日 |
| macOS Apple Silicon | `aarch64-apple-darwin` | ✅ 毎日 |
| macOS Intel | `x86_64-apple-darwin` | ✅ 毎日 |
| Windows x64 | `x86_64-pc-windows-msvc` | ✅ 毎日 |
| Windows ARM64 | `aarch64-pc-windows-msvc` | ⚠️ 実験的 |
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
| 組み込み / ベアメタル | OS ランタイムなし | `Reset_Handler` |
| WASM-WASI | WASI ホストインポート | `_start` |

`NoLibcConfig` はネイティブリンカの構成を記述しますが、一部のコンパイラドライバリンクでは依然としてデフォルトライブラリが使用される場合があり、終端パスにはターゲット固有の移行作業が残っています。通常の数値出力では現在、独自実装のフォーマッタと共通のターゲット認識ライタが使用されていますが、特定の生成コードのチェックによってすべてのランタイムパスや公開バイナリが保証されるわけではありません。したがって、AOT や `--static-link` を選択しただけでは libc 非依存（no-libc）への適合性は証明されません。[検証手順](/ja/docs/architecture/no-libc-architecture#5-verification-procedure)を用いて実際の出力を監査してください。静的 ELF であるという主張には、ターゲットトリプルやコンパイル成功からの推測ではなく、生成された ELF の検査が必要です。

## dev ビルド（ローリングリリース） {#dev-builds-rolling-release}

現在 Verum を実行する最速の方法は、ローリングリリース [`dev`](https://github.com/verum-lang/verum/releases/tag/dev) からビルド済みバイナリをダウンロードすることです。ダウンロードしたアセットを利用するために LLVM や Verum をコンパイルする必要はありませんが、[共有ライブラリ要件](#what-the-verum-binary-itself-links-against)は引き続き適用されます。

**`dev` リリースの仕組み:** GitHub Actions ジョブが **1 日 1 回（06:00 UTC）**、および重要な修正後のオンデマンド実行で 6 トリプルのプラットフォームマトリクス全体を再ビルドし、単一の `dev` タグをビルド済みコミットへ強制移動してすべてのアセットを置き換えます。したがって、リリースには常に日次更新された最新の `main` コミット 1 つ分のバイナリのみが保持されます。言語が `0.1.0` 未満である間は、新しいリリースオブジェクトが積み上がることはありません。

:::caution{title="これらは開発スナップショットです"}
`dev` バイナリは `main` の先端を追跡しているため、日ごとに挙動が変わる可能性があります。言語を試したり進捗を追ったりするには最適ですが、プロジェクトのために安定した基準点が必要な場合はソースビルドをピン留めしてください。dev ビルド間の後方互換性はまだ保証されていません。
:::

各実行では、トリプルごとに `verum-dev-<triple>.tar.gz`（Linux / macOS）または `verum-dev-<triple>.zip`（Windows）アーカイブと、対応する `.sha256` が公開されます。内部のバイナリは[上記](#what-the-verum-binary-itself-links-against)で説明した `verum` ツールチェーンです。

### Linux (x86_64) {#linux-x8664}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
shasum -a 256 -c verum-dev-x86_64-unknown-linux-gnu.tar.gz.sha256
tar xzf verum-dev-x86_64-unknown-linux-gnu.tar.gz
sudo install -Dm755 verum /usr/local/bin/verum
verum --version
```

Linux ARM64 の場合は、すべての URL で `x86_64-unknown-linux-gnu` → `aarch64-unknown-linux-gnu` に置き換えてください。

### macOS (Apple Silicon) {#macos-apple-silicon}

```bash
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz
curl -LO https://github.com/verum-lang/verum/releases/download/dev/verum-dev-aarch64-apple-darwin.tar.gz.sha256
shasum -a 256 -c verum-dev-aarch64-apple-darwin.tar.gz.sha256
tar xzf verum-dev-aarch64-apple-darwin.tar.gz
# Gatekeeper がダウンロード済みバイナリを隔離するため、xattr を削除します:
xattr -d com.apple.quarantine verum 2>/dev/null || true
sudo install -m755 verum /usr/local/bin/verum
verum --version
```

Intel macOS の場合は、`aarch64-apple-darwin` → `x86_64-apple-darwin` に置き換えてください。

### Windows (x64) {#windows-x64}

[`dev` リリース](https://github.com/verum-lang/verum/releases/tag/dev)から `verum-dev-x86_64-pc-windows-msvc.zip` とその `.sha256` をダウンロードして検証し、`verum.exe` を `PATH` に配置します。

```powershell
$base = "https://github.com/verum-lang/verum/releases/download/dev"
$asset = "verum-dev-x86_64-pc-windows-msvc.zip"
Invoke-WebRequest "$base/$asset" -OutFile $asset
Invoke-WebRequest "$base/$asset.sha256" -OutFile "$asset.sha256"
# 検証（2 つのハッシュを比較します）:
(Get-FileHash $asset -Algorithm SHA256).Hash.ToLower()
Get-Content "$asset.sha256"
Expand-Archive $asset -DestinationPath $env:USERPROFILE\verum
# $env:USERPROFILE\verum を PATH に追加してから以下を実行します:
verum --version
```

Windows-on-ARM（`aarch64-pc-windows-msvc`）はベストエフォートでビルドされるため、日によっては欠落している場合があります。アセットが見当たらない場合は（WSL2 経由で）ソースビルドにフォールバックしてください。

### 最新版の維持 {#staying-current}

`verum upgrade` コマンドはありません。最新の dev ビルドへ移行するには、お使いのプラットフォーム向けのアーカイブを再ダウンロードしてバイナリを上書きしてください。上記の `dev` URL は常に最新の日次ビルドを指します。すでに実行中のプロセスは、再起動するまで古い inode を開き続けます。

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
- 完全なデフォルト機能セット（`verification`、`parallel-compilation`、`incremental`、`profiling`、`distributed-cache`、`redis-cache`、`ipfs`）を有効にした全ワークスペースクレートのコンパイル

ユーザー向けのすべての機能はデフォルトで ON になっています — `--features verification` のようなオプトインを覚えておく必要はありません。制限されたバイナリを配布する特別な理由がある場合にのみ、個別の機能を無効化してください（例: 検証機能なしのビルドには `--no-default-features --features parallel-compilation`）。

1 回限りの LLVM ビルドに加えて、Rust ワークスペース自体のビルドに **10〜25 分**かかります。2 回目以降のビルドでは変更されていない依存関係が再利用されます。コンパイラまたは標準ライブラリを変更すると組み込み標準ライブラリアーカイブが再ビルドされる場合があるため、インクリメンタルビルドでも相応の時間がかかることがあります。

### 4. 動作確認 {#4-verify}

```bash
verum --version
verum info --all
```

`verum info --all` の出力にバージョン `0.1.0` と `LLVM-linked-21.x` の行が表示されるはずです。

### 機能を削ったビルド（選択した機能の省略） {#stripped-builds-omit-selected-features}

デフォルトのビルドにはユーザー向けのすべての機能が含まれています。特定の機能を外す明確な理由がある場合（SMT ソルバなしの CI コンテナ、組み込みツールチェーンなど）は、`--no-default-features` を渡し、実際に必要なサブセットだけを再有効化してください。

```bash
# 検証機能なしのビルド — `verum verify` と篩検査を除外します。
# `verum run` / `check` / `test` / REPL は引き続き動作します。
cargo build --release -p verum_cli \
    --no-default-features \
    --features parallel-compilation,incremental,profiling
```

LLVM は常にリンクされます（コード生成バックエンドは機能フラグの後ろにはありません）。現在、LLVM ビルドを完全にスキップするには、`VERUM_LLVM_DIR` でビルド済み LLVM を指定するか、ビルド済みバイナリのタグを待つ必要があります。

## バージョン付きリリース（タグ付け後） {#versioned-releases-once-tagged}

最初の `v*` タグがプッシュされると、[リリースワークフロー](https://github.com/verum-lang/verum/blob/main/.github/workflows/release.yml)によって通常の（プレリリースではない）GitHub リリースが生成されたリリースノートとともに公開され、dev ビルドと同じ 6 プラットフォームマトリクスおよびパッケージングを用いてトリプルごとに 1 つのアーカイブが配布されます（ファイル名中のバージョン文字列のみが変わります）。

```
verum-<tag>-<triple>.tar.gz      # Linux / macOS（例: verum-v0.1.0-x86_64-unknown-linux-gnu.tar.gz）
verum-<tag>-<triple>.zip         # Windows
```

各アーカイブには対応する `.sha256` が付属し、さらにリリースには統合された `SHA256SUMS` ファイルも含まれます。インストール手順は上記の [dev ビルドの手順](#dev-builds-rolling-release)と同一で、`dev` の URL をバージョン付き URL（`.../releases/download/<tag>/verum-<tag>-<triple>...`）に置き換えるだけです。最初のタグが作成されるまでは dev ビルドまたはソースビルドを使用してください。バージョン付き URL は 404 を返します。

## インストールの確認 {#verify-the-install}

```bash
$ verum --version
verum 0.1.0
```

ビルド、バックエンド、および機能の詳細全体を確認するには `verum info --all` を使用します。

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

必要に応じて、`verum info --features` および `verum info --llvm` で出力を特定の項目だけに絞り込めます。

### インストールの健全性チェック {#check-installation-health}

```bash
verum doctor
```

これにより、コンパイラバージョン、ユーザーディレクトリ、キャッシュ、コンテンツストア、パーミッション文法、および（存在する場合は）プロジェクトロックファイルが検査されます。機械可読なレポートが必要な場合は `verum doctor --json` を使用してください。[CLI の健全性チェックと診断](/ja/docs/tooling/cli#health-diagnostics-verum-doctor)も参照してください。

### 検証スタックの診断 {#diagnose-the-verification-stack}

ソルバの診断には **`verum smt-info`** を使用します。

```bash
verum smt-info
```

これにより、SMT ソルバの可用性、フォールバックルーティング、および現在のモジュール単位のタイムアウト設定が報告されます。篩の検証や `@verify(formal)` の検証義務が期待通りに動作しない場合は、まずここから確認してください。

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

コンパイラは `verum build` で `--target <triple>` フラグを受け付け、指定されたトリプルをそのまま LLVM コード生成器へ渡します。

```bash
verum build --target aarch64-unknown-linux-gnu
verum build --target x86_64-apple-darwin --release
```

現在、**`verum target list`** / **`verum target add`** / **`verum sdk install`** に相当するコマンドはありません。実務上これは次のことを意味します。

- トリプル文字列は CLI によって検証されないため、バックエンドが認識しないトリプルを渡すと LLVM からエラーが出力されます。
- 最終リンクには、プラットフォームのリンカ（`ld`、`lld`、またはプラットフォーム標準のリンカ）およびそのターゲットが必要とする SDK/sysroot が必要です。これらは `verum` には含まれないため、システムのパッケージマネージャや通常のクロスコンパイル環境構築手順を通じて導入してください。
- 組み込み / WASM 向けには、`verum.toml` の `[cross_compile]` と `[llvm]`（下記参照）を設定してターゲット CPU と機能を固定してください。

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
default_strategy = "static"      # runtime | static | fast | complexity_typed | formal | proof | thorough | reliable | certified | coherent_static | coherent_runtime | coherent | synthesize
solver_timeout_ms = 5000

[llvm]
target_triple  = "x86_64-unknown-linux-gnu"  # 任意 — ホスト設定を上書き
target_cpu     = "native"
target_features = []

[build]
# ビルド時の調整パラメータ
```

その他の実際のセクションには `[dev_dependencies]`、`[build_dependencies]`、`[features]`、`[profile]`、`[workspace]`、`[lsp]`、`[registry]`、`[optimization]`、`[lto]`、`[pgo]`、`[cross_compile]`、`[types]`、`[runtime]`、`[codegen]`、`[meta]`、`[protocols]`、`[context]`、`[safety]`、`[test]`、`[debug]` があります。上書きしたいフィールドのみを記述すればよく、デフォルト値は組み込まれています。

マニフェスト内で特定の `verum` バージョンをピン留めする機能はまだ実装されていないため、インストール層でバイナリを固定してください。

## IDE 連携 {#ide-integration}

### VS Code {#vs-code}

**Verum Language Support** 拡張機能をインストールします。

```
ext install verum-lang.verum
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

インストール時に使用した方法でコンパイラを削除します。

```bash
# cargo install でインストールした場合:
cargo uninstall verum_cli

# /usr/local/bin にコピーした場合:
sudo rm /usr/local/bin/verum
```

コンパイラを削除しても、ユーザーディレクトリ `~/.verum/` は残ります。ここには設定、署名鍵、検証統計、キャッシュ（コンパイル済みスクリプト実行ファイルを含む）、および `verum stdlib install` でインストールしたオプションの標準ライブラリソース SDK が含まれる場合があります。このディレクトリを削除する前に、必要な設定や鍵を退避してください。プロジェクトのソースファイルはそれぞれのディレクトリに保存されています。

## トラブルシューティング {#troubleshooting}

### リリースアーカイブ URL で `404: Not Found` が発生する {#404-not-found-on-the-release-archive-url}

**バージョン付き** URL（`.../releases/download/v0.1.0/...`）が 404 になる場合、そのタグはまだ存在しません（`v*` リリースはまだ作成されていません）。代わりに **[dev ビルド](#dev-builds-rolling-release)** または **[ソースからのビルド](#build-from-source)** を使用してください。

**dev** URL（`.../releases/download/dev/verum-dev-<triple>...`）が 404 になる場合は、ファイル名内のトリプルがお使いのプラットフォームと厳密に一致しているか確認してください（`linux-x86_64` ではなく `x86_64-unknown-linux-gnu` のように、アセット名には完全な LLVM ターゲットトリプルが使用されます）。また、実験的な `aarch64-pc-windows-msvc` アセットは、その日のビルドが失敗した場合に実際に存在しないことがあります。その場合はソースビルドにフォールバックしてください。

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

Verum 互換の LLVM 21 ツリー（`llvm/llvm.toml` の project / target / `MinSizeRel` 構成に一致するもの）をすでにお持ちの場合は、`VERUM_LLVM_DIR` をエクスポートして自動ビルドをスキップできます。

```bash
VERUM_LLVM_DIR=/path/to/your/llvm/install \
  cargo build --release -p verum_cli
```

指定するディレクトリには `bin/llvm-config` が含まれている必要があります。ビルドは起動時にメジャーバージョンを検査し、21 未満のものはすべて拒否します。

### Linux: `GLIBC_2.xx not found` {#linux-glibc2-xx-not-found}

このエラーは、ダウンロードしたホスト実行ファイルの依存関係に関するものです。`readelf --version-info` と `readelf -d` でそのアセット自体を検査してください。すべてのローリングビルドに対して普遍的な glibc 最小バージョンが確立されているわけではありません。互換性のあるホストビルドを使用するか、システムのツールチェーンを使って[ソースからビルド](#build-from-source)してください。現在のリリースマトリクスは GNU/Linux トリプルであり、独立した musl アセットはありません。ホスト CLI の libc 依存は許可されていますが、そのシンボルバージョンは対象 OS ベースラインと一致している必要があります。これは[生成された AOT プログラムに対する厳格な libc 非依存要件](/ja/docs/architecture/no-libc-architecture)とは別の話です。

### macOS: "cannot be opened because the developer cannot be verified" {#macos-cannot-be-opened-because-the-developer-cannot-be-verified}

（ビルド済みアーカイブの配布時の問題です。）Gatekeeper がダウンロードしたバイナリをブロックしています。隔離属性を消去してください。

```bash
xattr -d com.apple.quarantine /usr/local/bin/verum
```

### `verum: command not found` {#verum-command-not-found}

バイナリが `$PATH` 上にありません。`/usr/local/bin`（Linux・macOS の両方でデフォルトの `$PATH` に含まれます）へ再インストールするか、配置したディレクトリを PATH に追加してください。

```bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
source ~/.zshrc
```

### SMT 検証がタイムアウトする {#smt-verification-times-out}

マニフェストで検証義務ごとのタイムアウトを引き上げます。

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
