---
sidebar_position: 6
title: コード生成
description: "Verum ドキュメント: コード生成。"
locale: "ja"
canonicalId: "architecture/codegen"
canonicalSha256: "52bf2961d59dbbf7"
slug: "/ja/docs/architecture/codegen"
---

# コード生成 {#code-generation}

`verum_codegen` は、VBC（Verum バイトコード）を 2 つのバックエンド経由でネイティブ機械語へと変換します。事前（AOT）CPU コンパイル用の **LLVM** と、GPU パス（`@device(gpu)` 関数、テンソルカーネル）用の **MLIR** です。いずれも JIT ではありません。Verum には VBC インタプリタと AOT ローワリングされたネイティブバイナリの 2 つだけの実行モードしか存在しません。`verum_codegen` が生成するものはすべて事前にコンパイルされます。

## LLVM バックエンド {#llvm-backend}

`verum_codegen::llvm` に配置されています。関心事ごとに整理されており、命令ローワリング（`instruction.rs`）、VBC 変換（`vbc_lowering.rs`）、ランタイムヘルパ（`runtime.rs`）、FFI トランポリン（`ffi.rs`）、テンソル / SIMD 組み込みマッピング（`tensor_ir.rs`、`simd.rs`）、プラットフォーム固有 IR（`platform_ir.rs`）、ターゲットトリプルによるゲート制御（`target_triple.rs`）で構成されています。

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` は VBC 関数を走査し、LLVM IR を出力します。

- **値**は SSA レジスタになります。
- **制御フロー**は LLVM の基本ブロック + `br` / `br-cond` にマッピングされます。
- **関数呼び出し**は `call` / `invoke` にマッピングされます（後者は例外伝播するコンテキスト用）。
- **CBGR チェック**はロード・比較・分岐の命令列へローワリングされ、その後 LLVM のパスによって最適化されます。
- **キュービカルオペコード**は恒等写像 / noop（証明消去）へローワリングされます。

### 配列呼び出し結果のストレージ {#storage-of-array-call-results}

固定サイズの結果型 `[T; N]` は、要素型と長さを指定します。返却される値は、選択されたプロデューサに応じてリストストレージまたはパック済み数値ストレージを使用できます。型推論された束縛と明示的に型指定された呼び出し束縛の双方がこの区別を保持します。シグネチャ単独では、パック済みロードを選択したり結果を連続バッファへコピーしたりすることはありません。

ネイティブローワリングは、その呼び出しに対して選択された最終的な実行可能本体を検査します。サポートされる直線的（straight-line）なアロケーションと返却レジスタへの値ムーブを追跡でき、2 つの関数が同一の配列シグネチャを持つ場合でもリスト結果とパック済み結果を区別できます。インデックス参照、インデックス付き代入、および長さ取得も同じストレージ証拠を使用します。宣言のソース本体フラグは本体が存在することを示すものであり、物理的な結果レイアウトを確立するものではありません。

この解析は保守的です。未知のプロデューサ、別呼び出しから転送された結果、混在するリターンパス、および選択された本体の曖昧な所有権はストレージ証明を与えません。汎用的な要素アクセスまたは長さアクセスを持ち、分岐やループを含む未サポートの制御フローを伴う関数において、パック済みまたは未知の配列結果が存在する場合、ネイティブコンパイルは失敗します。固定配列パラメータ（その参照を含む）と汎用的な要素アクセスまたは長さアクセスを組み合わせた関数も、その引数のストレージが確定するまで拒否されます。これらの拒否は `Unproven native array storage` を報告し、成功扱いのゼロ結果スタブで置き換えることはできません。

実装は `crates/verum_vbc/src/codegen/statements.rs` と `crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns` にあります。ソースおよびデコード済みバイトコードの対照テストは、リストプロデューサとパック済みプロデューサの双方における、推論および明示的な Byte、UInt32、Float の結果束縛（インデックス参照、変更、長さを含む）をカバーしています。通常のインタプリタチェックでは、[エンディアン変換](/ja/docs/stdlib/intrinsics#byte-conversion-limitations)および [SHA-256 既知解入力](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)もカバーされています。これらの結果は一般的な呼び出し境界変換やデプロイされた AOT 実行可能ファイルを保証するものではありません。パック済み配列を可変長リストとして返す処理は、[独自の制限を伴う別の変換](/ja/docs/language/types#returning-an-array-as-a-list)のままです。

### ランタイムサポート {#runtime-support}

`runtime.rs` は以下を生成します。
- CBGR ヘルパ関数（ファストパスはインライン展開、スローパスは同一モジュール内に IR ヘルパとして出力）。
- `Heap.new(value)` はヒープアロケータを使用します。その OS アロケーションヘルパは `verum_os_alloc` と `verum_os_free` です。双方とも `platform_ir.rs` により、Unix では `mmap` / `munmap`、Windows では `VirtualAlloc` / `VirtualFree` に対して出力されます。これらのヘルパはアロケータの OS 境界を実装するものであり、実行可能ファイル全体の依存集合を確定するものではありません — **[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。
- コンテキストスタックプリミティブ（プッシュ、ポップ、ルックアップ）。
- パニックおよびアンワインド機構。

### FFI トランポリン {#ffi-trampolines}

`ffi.rs` は `extern "C"` 関数向けのトランポリンを出力します。
- 引数のマーシャリング（Verum 型 ↔ C 型）。
- 戻り値の処理。
- 例外変換（C の errno / 戻り値コード → Verum `Result`）。
- 外部へ渡されるポインタの CBGR ガード（`&unsafe T` としてラップ）。

### テンソルと SIMD {#tensor-and-simd}

`tensor_ir.rs` と `simd.rs` は、テンソルおよび SIMD オペコードをプラットフォーム組み込み命令（x86_64 では SSE / AVX / AVX-512、aarch64 では NEON、その他のターゲットではスカラフォールバック）へマッピングします。ターゲット上に融合組み込み形式が存在するテンソル演算（Flash Attention、LayerNorm など）は、プリミティブな linalg から再構築するのではなく、ベンダー組み込み命令を直接出力できるよう最後まで単一演算のまま保持されます。

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` は `@kernel` 関数向けに Metal シェーディング言語 IR を出力します。

### インラインアセンブリ {#inline-assembly}

`asm.rs` はカーネルやドライバ向けの `@llvm_only unsafe asm!(...)` をサポートします。メモリマップド I/O 向けのビットフィールドレイアウトは `bitfield.rs` が処理します。

## MLIR バックエンド {#mlir-backend}

`verum_codegen::mlir` に配置されており、GPU パス（`@device(gpu)` 関数とテンソルカーネル）を処理します。LLVM バックエンドが CPU AOT を担当し、MLIR が GPU ターゲットファミリを担当します。

MLIR は **AOT コンパイル時にのみ** 呼び出されます。Verum には JIT コンパイルは存在しません — GPU カーネルは `verum build` の実行中にターゲット IR（PTX、HSACO、SPIR-V、Metal AIR）へコンパイルされ、最終的な実行可能ファイルに埋め込まれます。ランタイムは ID によってカーネルを検索して起動するだけで、MLIR を呼び出すことは決してありません。

### ダイアレクトスタック {#dialect-stack}

VBC は固定されたダイアレクトの階層を段階的にローワリングされます。

```mermaid
flowchart TD
    VBC[["VBC テンソル / SIMD オペコード"]]
    VT["verum.tensor<br/><i>カスタム · Verum セマンティクスを保持</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

`passes/` 内のパスが各ローワリングステップを駆動します。標準ダイアレクト（`arith`、`cf`、`math`、`memref`）が配管処理を担い、`verum.tensor` は `linalg` へ落とす前に融合パスが実行できるよう高レベルなシェイプ情報を保持します。

### VBC → ダイアレクトマッピング（抜粋） {#vbc-dialect-mapping-selected}

| VBC オペコード | `verum.tensor` | `linalg` | ターゲットローワリング |
|----------------|----------------|----------|------------------------|
| `TENSOR_MATMUL` (0xE8) | `verum.matmul` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TENSOR_CONV` (0xEA) | `verum.conv2d` | `linalg.conv_2d_nhwc` | implicit GEMM |
| `TENSOR_SOFTMAX` (0xF4) | `verum.softmax` | `scf.for` + `arith` | online softmax |
| `TENSOR_LAYERNORM` (0xF5) | `verum.layer_norm` | カスタム | 融合カーネル |
| `TENSOR_BATCHNORM` (0xF6) | `verum.batch_norm` | カスタム | 融合カーネル |
| `TENSOR_EINSUM` (0xEC) | `verum.einsum` | `linalg.generic` | ターゲット固有 |
| `TENSOR_FLASH_ATTENTION` (0xFC) | `verum.attention` | — | 組み込み命令 |

Flash Attention はターゲットまで単一演算のまま維持されます — ローワリングは `linalg` からパターンを再構築するのではなく、ベンダー組み込み命令を直接出力します。

### GPU ターゲット {#gpu-targets}

4 つのバックエンドが MLIR パイプラインを共有しています。正規のマッピングは `crates/verum_codegen/src/mlir/vbc_lowering.rs` の `GpuTarget` enum にあり、以下の各行はその enum の `target_triple()` / `dialect()` / `memory_space()` アクセサの直接的な射影です。

| ターゲット    | MLIR ターゲットトリプル   | 主要ダイアレクト | memref メモリ空間 |
|---------------|---------------------------|------------------|:-------------------:|
| CUDA (NVIDIA) | `nvptx64-nvidia-cuda`     | `nvvm`           | 1（デバイスグローバル） |
| ROCm (AMD)    | `amdgcn-amd-amdhsa`       | `rocdl`          | 1（デバイスグローバル） |
| Vulkan        | `spirv64-unknown-vulkan`  | `spirv`          | 0（ホスト共有）     |
| Metal (Apple) | `air64-apple-macos`       | `metal`          | 0（ホスト共有）     |

`GpuTarget` サーフェスには 2 つの自然な分割があります。

* **デバイスグローバルメモリ**（`memory_space == 1`）: CUDA + ROCm。
  これらのターゲットは独立したデバイスアドレス空間を持ち、memref 属性がアロケーションをデバイスグローバルメモリにピン留めします。
* **ホスト共有メモリ**（`memory_space == 0`）: Vulkan + Metal。
  アドレス空間 0 がデフォルトであり、ホスト共有モデルにより CPU と GPU が明示的なコピーなしで同じアロケーションにアクセスできます。この軸での分類誤りは memref 属性を静かに誤コンパイルするため、ローワリングクレートの `meta_pin_gpu_target_round_trip_unique_and_classification` テストによって固定されています。

行列積（matmul）のタイルサイズは、ターゲットごとに静的に宣言されるのではなく、検出されたデバイス能力に基づいて `gpu.lower-matmul-tile` MLIR パスによって起動ごとに選択されます。数値は CUDA SM バージョン、ROCm CDNA バリアント、Vulkan ドライバ、Metal GPU ファミリによって異なるため、ターゲットごと 1 行の表として列挙することはできません。

### AOT コンパイル {#aot-compilation}

`aot/` は完全なパスパイプラインを実行し、LLVM が生成したホストコードとともにリンクされるオブジェクトファイルを出力します。Verum バイナリ内のすべての GPU カーネルは、実行時ではなく `verum build` の間にこの方法で生成されます。出力はターゲット固有のバイナリ（PTX、HSACO、SPIR-V、または Metal AIR）となり、実行可能ファイルに埋め込まれて初回カーネル起動時にランタイムによってロードされます。

### キャッシュ {#caching}

コンパイル済みカーネルバイナリは `(vbc_fingerprint, target, opt_level)` をキーとしてキャッシュされるため、インクリメンタルリビルドでは VBC が実際に変更されたカーネルのみが再コンパイルされます。初回ビルド時間はターゲットによって異なりますが（最新のハードウェア上の NVPTX でカーネルあたり約 50 ms）、プログラム実行ごとではなく編集ごとに 1 回だけ支払われます。

### JIT が本番実行ティアではない理由 {#why-jit-is-not-a-production-execution-tier}

Verum の 2 つの **本番** 実行ティアは、VBC インタプリタ（Tier 0）と AOT コンパイルされたネイティブバイナリ（Tier 1）です。MLIR `ExecutionEngine` をバックエンドとする JIT は **実験的な `CompilationMode::MlirJit` モード**（`pipeline.rs::CompilationMode` + `pipeline/mlir.rs::JitEngine` を参照）として存在しますが、その主な用途はインタラクティブ開発中のホットリロードやインクリメンタルリビルドであり、本番コードの出荷 *ではありません*。

JIT を本番ティアの一覧から外している理由は次のとおりです。

  * インタプリタはすでにミリ秒単位で起動し、VBC 命令セット全体（型チェッカが変更されるたびに JIT が再コンパイルを強いられるキュービカル、HoTT、自動微分オペコードを含む）を処理します。
  * AOT パスはウォームアップ後の JIT のピーク性能と同等以上のネイティブコードを生成します — AOT ステップなしでの役割をインタプリタが担っているため、回避すべきウォームアップが存在しません。
  * JIT を第 3 の本番ティアへ昇格させると、既存の 2 つがすでにカバーしていないユースケースを対象とすることなく、バックエンドの組み合わせ空間（インタプリタ × JIT × AOT、それぞれ独自の CBGR ティアローワリングを伴う）が倍増してしまいます。

`crates/verum_codegen/src/mlir/jit/` 配下に保持されている JIT インフラ（エンジン、ホットリロード、インクリメンタル、REPL、シンボルリゾルバ）は、実験的な `MlirJit` コンパイルモードを明示的に選択した場合のみ到達可能であり、標準の `verum run` / `verum build` フローはそれぞれインタプリタ / AOT を経由します。

### GPU バイナリ {#gpu-binaries}

`gpu_binary.rs` は MLIR でローワリングされたカーネルから Metal `.metallib`、SPIR-V モジュール、または PTX / HSACO ブロブをアセンブルし、リンカの `__TEXT,__const` セクション（macOS）または専用の `.rodata.verum_gpu` セクション（Linux / Windows）を介して最終的な実行可能ファイルに埋め込みます。ランタイムは起動時にカーネル ID でこれらを検索するため、起動パスはライブな MLIR コンテキストに依存しません。

## 自動微分ローワリング {#autodiff-lowering}

自動微分にはコンパイラパスとインタプリタパスが別々に存在します。コンパイラの [`@differentiable` フェーズ](/ja/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)はソース AST から導関数宣言を構築します。スカラのインタプリタ記録は [`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs) に実装されており、実行された算術演算が勾配テープに操作を記録します。

選択された数値ソースメソッドは通常のインタプリタ呼び出しを使用し、[サポートされるスカラレシーバおよび引数パス](/ja/docs/stdlib/math#scalar-gradients-in-the-interpreter)に対して勾配接続を保持します。これは MLIR GPU ローワリングとは別物です。CPU AOT、テンソル勾配、および GPU カーネル微分にはそれぞれ独自の検証が必要であり、スカラインタプリタの対照テストは融合やネイティブ微分サポートを確立するものではありません。

## リンク {#linking}

`link.rs` はインツリー LLD ラッパ（`verum_llvm_sys::lld`）を駆動し、各プラットフォーム向けの **libc 非依存（no-libc）** リンク設定を定義します。生成される AOT ランタイム境界の要件は次のとおりです。

- **Linux**: `lld`（ELF フレーバー）。libc なし、libm なし、libpthread なし — ランタイム操作は直接システムコールを使用する必要があります。
- **macOS**: `lld`（Mach-O フレーバー）で Apple のサポート対象システム境界である `libSystem.B.dylib` のみをリンク。
- **Windows**: `lld-link` で `ntdll.dll` + `kernel32.dll` のみをリンク — MSVC CRT なし、UCRT なし。
- **FreeBSD**: `lld`（ELF フレーバー）で直接システムコールを使用。
- **クロスコンパイル**: プラットフォームごとのコード生成の判断はすべて、ホストの `cfg(target_os)` ではなく **ターゲット** トリプルを読み取ります — それが保証する範囲と未対応の課題については [libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture) を参照してください。`verum` は sysroot やクロスリンカを **同梱しません**。最終リンクには別途インストールされたターゲット自身のツールチェインが必要です。

コンパイラドライバのフォールバックは、まだデフォルトで完全な libc 非依存設定を有効にしていません。生成される一部のランタイム操作にも libc 呼び出しが残存しています。最終的な AOT 実行可能ファイルを監査してください。`NoLibcConfig` が存在することは、すべてのリンクが準拠していることの証明にはなりません。ホストの CLI / インタプリタは、それぞれのクリーンターゲット互換性要件のもとで libc を使用できます。

LTO オプション:
- `thin`（デフォルト）: 高速で良好なインライン化。
- `full`: 低速だがモジュール横断の最大最適化。

完全なルールセットとプラットフォーム別のリンク監査手順（`readelf` / `otool` / `dumpbin`）については、**[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。

## デバッグ情報 {#debug-information}

- Linux / macOS では **DWARF**。
- Windows では **PDB**。
- ソースレベルデバッグ: 変数、型、式。
- **CBGR ヘッダ認識**: デバッガが世代とエポックをプリティプリント可能。

## アーティファクトレイアウト {#artefact-layout}

```
target/
├── debug/
│   ├── <name>         (実行可能ファイルまたは .cog)
│   ├── <name>.vbc     (バイトコード、常に出力)
│   └── <name>.dwarf
└── release/
    └── <name>         (LTO 適用済み、strip 済み)
```

`.cog` はライブラリ用のアーティファクトです（VBC + メタデータ + オプションの証明証書）。

## 関連項目 {#see-also}

- **[VBC（Verum バイトコード）](/ja/docs/architecture/vbc-bytecode)** — コード生成への入力。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — 各バックエンドが実行されるタイミング。
- **[言語仕様 → FFI](/ja/docs/language/ffi)** — ユーザー向けの FFI 境界。
