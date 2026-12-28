---
sidebar_position: 6
title: コード生成
description: "Verum ドキュメント: コード生成。"
locale: "ja"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/ja/docs/architecture/codegen"
---

# コード生成 {#code-generation}

`verum_codegen` は、2 つの AOT バックエンドを通じて VBC（Verum バイトコード）をネイティブマシンコードへ変換します。
CPU 向け事前コンパイル（Tier 1）用の **LLVM** と、GPU パス（`@device(gpu)` 関数およびテンソルカーネル）用の **MLIR** です。
Verum の 2 つの **本番実行ティア** は、Tier 0 VBC インタプリタと Tier 1 AOT コンパイル済みネイティブバイナリです。
実験的な JIT モード（LLVM `ExecutionEngine` 経由の `CompilationMode::Jit`
および MLIR `ExecutionEngine` 経由の `CompilationMode::MlirJit`）はインタラクティブな開発やホットリロードのために存在し、
本番用の実行可能ファイルを出荷するためのものではありません。

## クイックスタート {#quick-start}

VBC から Tier 0 インタプリタおよび Tier 1 LLVM バックエンドの両方へ同一にローワリングされる純粋な数値ループを実行します：

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM バックエンド {#llvm-backend}

`verum_codegen::llvm` に配置されており、関心事ごとに整理されています：
命令ローワリング（`instruction.rs` および `instruction/`）、VBC 変換（`vbc_lowering.rs`）、
出力側所有の組み込み関数バインディング（`native_intrinsic.rs`）、ランタイム IR ヘルパー（`runtime.rs`）、
FFI トランポリン（`ffi.rs`）、テンソル／SIMD 組み込み関数マッピング（`tensor_ir.rs`、`simd.rs`）、
プラットフォーム固有 IR（`platform_ir.rs`）、システムコールレジストリ（`syscall_registry.rs`）、
およびターゲットトリプルによるゲート制御（`target_triple.rs`）。

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` は VBC 関数を走査し、LLVM IR を生成します。

- **値** は SSA レジスタになります。
- **制御フロー** は LLVM の基本ブロック + `br` / `br-cond` にマッピングされます。
- **関数呼び出し** は `call` / `invoke`（後者は例外伝播コンテキスト向け）にマッピングされます。
- **CBGR（ケイパビリティ付き世代参照）チェック** は `[ptr - 24]` にある `header.generation`
  に対するロード・比較・分岐シーケンスにローワリングされ、その後 LLVM のパスによって最適化されます。
- **Cubical オペコード** は恒等演算／noop（証明消去）にローワリングされます。

### VBC 組み込み関数のローワリングと LLVM `.ll` モジュール {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum はすべての実行ティアにわたって厳格なソース境界を強制しています。
**プロジェクトが独自に記述した C/C++ シムやコンパイル済み C 中間レイヤーは一切用いずに**、
Verum 言語および標準ライブラリのプリミティブを実装します。

- VBC 組み込み関数レジストリ（`crates/verum_vbc/src/intrinsics/`）は、
  すべてのプリミティブの正規の識別子を所有します。
- Tier 0 インタプリタは、VBC ディスパッチハンドラを通じて各プリミティブを直接実行します。
- Tier 1 LLVM バックエンドは、各 VBC 操作をターゲット命令、プログラムで構築された LLVM IR、
  または埋め込み LLVM IR（`.ll`）組み込み関数モジュールへ直接ローワリングします。
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`（`NativeIntrinsicImplementations`）は、
  厳密な LLVM 関数 ABI の一致と単一所有者の一意性を強制しながら、
  各正規組み込み関数識別子を出力されたネイティブ本体にバインドします。

手書きの IR が有効な複雑な低レベルランタイムルーチンは、
`crates/verum_codegen/src/llvm/` 配下の埋め込み LLVM IR モジュールとして保持され、
ローワリングモジュールへ直接リンクされます。

| LLVM `.ll` モジュール | 用途 | ローダーモジュール |
|-------------------|---------|---------------|
| `context_slots.ll` | VBC ランタイムコンテキストスロットのルックアップとフレームバインディング | `platform_ir.rs` |
| `float_math.ll` | 浮動小数点演算組み込み関数 | `instruction/float_math.rs` |
| `x25519.ll` | X25519 楕円曲線スカラー演算 | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux カーネルのシグナル監視ハンドラ接着コード（直接システムコール、アトミックカウンタ） | `linux_signal.rs` |
| `static_initialization.ll` | モジュール static 変数の一回限り初期化の調整 | `static_initialization.rs` |
| `recording_guards.ll` | 自動微分勾配記録ガード | `recording_guards.rs` |
| `dense_hessian.ll` | 密ヘシアン自動微分ヘルパー | `dense_hessian.rs` |
| `reverse_tape.ll` | スカラー逆伝播モード自動微分テープの記録および VJP リプレイ | `dense_hessian.rs` |

組み込み関数ディスパッチの権限、返却参照のキャリア規則、および FFI バイトバッファ契約の全体像については、
**[組み込み関数および ABI 契約](/ja/docs/architecture/intrinsic-and-abi-contracts)**
を参照してください。

### ターゲットトリプルによるゲート制御（クロスコンパイル契約） {#target-triple-gating-cross-compilation-contract}

LLVM IR 出力におけるプラットフォームごとのすべての判断 — システムコール番号、
`sockaddr` レイアウト、errno 関数名、ソケットオプション定数、ネイティブ futex ローワリング、
およびヒープポインタ妥当性下限 — は、`module.get_triple()`（**ターゲット**トリプル）を読み取り、
コンパイルホストの `#[cfg(target_os = "...")]` ディレクティブは**絶対に**使用しません。
ホストの `cfg` ゲートは `verum_codegen` 自体がコンパイルされる時点で確定してしまうため、
クロスビルドを静かに誤コンパイルしてしまいます（たとえば Linux バイナリに Darwin の `libSystem`
呼び出しを出力したり、macOS バイナリに Linux の `syscall` 命令を出力したりする）。

正規の検査 API は `crates/verum_codegen/src/llvm/target_triple.rs` にあります。

- **LLVM モジュール述語**（`module.get_triple()` を読み取る）：
  `target_is_linux`、`target_is_darwin`、`target_is_windows`、
  `target_is_freebsd`、`target_is_bsd`、`target_is_aarch64`、
  `target_is_x86_64`、`target_supports_native_futex`、および `heap_floor`。
- **生トリプル文字列述語**（モジュール生成前のリンカおよびドライバ設定用）：
  `triple_str_is_linux`、`triple_str_is_darwin`、`triple_str_is_windows`、
  `triple_str_is_freebsd`、`triple_str_is_bsd`、および `triple_str_os_family`。

### 配列呼び出し結果のストレージ {#storage-of-array-call-results}

固定サイズの結果型 `[T; N]` は要素型と長さを指定します。
返却された値は、選択された生成元に応じてリストストレージまたはパック数値ストレージのいずれかを使用できます。
推論された呼び出し束縛と明示的に型指定された呼び出し束縛の両方がこの区別を保持します。
シグネチャ単独でパックロードを選択したり、結果を連続バッファにコピーしたりすることはありません。

ネイティブローワリングは、呼び出しに対して選択された最終的な実行可能本体を検査します。
サポートされている直線的なアロケーションと値のムーブを返却レジスタまで追跡できるため、
2 つの関数が同一の配列シグネチャを持っていてもリスト結果とパック結果を区別できます。
添字アクセス、添字代入、および長さ取得も同じストレージ証拠を使用します。
宣言のソース本体フラグは本体の存在を示すものであり、物理的な結果レイアウトを確定するものではありません。

この解析は保守的です。
未知の生成元、別の呼び出しから転送された結果、混在したリターンパス、および選択された本体の曖昧な所有権はストレージの証明を与えません。
ジェネリックな要素または長さアクセスと、分岐やループを含む未サポートの制御フローを持つ関数におけるパックまたは未知の配列結果は、
ネイティブコンパイルを失敗させます。
固定配列パラメータ（その参照を含む）とジェネリックな要素または長さアクセスを組み合わせた関数も、
引数のストレージが確立されるまで拒否されます。
これらの拒否は `Unproven native array storage` を報告し、ゼロ結果を返す成功スタブで置き換えることはできません。

実装は `crates/verum_vbc/src/codegen/statements.rs` および
`crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns` にあります。
ソースおよびデコード済みバイトコードの対照テストは、リスト生成元とパック生成元の両方における推論済みおよび明示的な
`Byte`、`UInt32`、`Float` の結果束縛（添字アクセス、変更、長さを含む）をカバーしています。
通常のインタプリタチェックも、
[エンディアン変換](/ja/docs/stdlib/intrinsics#byte-conversion-limitations) および
[SHA-256 既知解答入力](/ja/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) をカバーしています。
これらの結果は一般的な呼び出し境界変換やデプロイ済みの AOT 実行可能ファイルを保証するものではありません。
パック配列を可変長リストとして返す処理は、
[独自の制限を持つ別の変換](/ja/docs/language/types#returning-an-array-as-a-list) のままです。

### ランタイムサポート {#runtime-support}

`runtime.rs` は次を生成します。
- CBGR ヘルパー関数（ファストパスはインラインにオープンコード展開され、
  スローパスは同一モジュール内の IR ヘルパーとして出力されます）。
- `Heap.new(value)` はヒープアロケータを使用します。その OS 割り当てヘルパーは
  `verum_os_alloc` および `verum_os_free` です。どちらも `platform_ir.rs` によって
  Unix では `mmap` / `munmap` に対して、Windows では `VirtualAlloc` / `VirtualFree` に対して出力されます。
  これらのヘルパーはアロケータの OS 境界を実装するものであり、実行可能ファイル全体の依存関係集合を確定するものではありません —
  **[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。
- コンテキストスタックプリミティブ（push、pop、lookup）。
- パニックおよびアンワインド機構。

### FFI トランポリン {#ffi-trampolines}

`ffi.rs` は `extern "C"` 関数用のトランポリンを出力します。
- 引数マーシャリング（Verum 型 ↔ C 型）。
- 戻り値の処理。
- 例外変換（C errno / リターンコード → Verum `Result`）。
- 外部へ渡すポインタの CBGR ガード（`&unsafe T` としてラップ）。

### テンソルと SIMD {#tensor-and-simd}

`tensor_ir.rs` および `simd.rs` は、テンソルおよび SIMD オペコードを LLVM IR
およびプラットフォーム組み込み関数 — x86_64 上の SSE / AVX / AVX-512、aarch64 上の NEON、
その他のターゲット上のスカラーフォールバック — にマッピングします。
融合ターゲット形式を持つテンソル操作（flash attention、layer norm、RMS norm など）は
最後まで単一の VBC オペレーションとして維持されるため、
プリミティブなループから再構築するのではなく、ターゲット組み込み関数を直接出力できます。

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` は `@kernel` 関数向けに Metal シェーディング言語 IR を出力します。

### インラインアセンブリ {#inline-assembly}

`asm.rs` は、ターゲット固有の命令テンプレートを `@cfg(target_arch = ...)` および
`@llvm_only(...)` と組み合わせて、Verum の `@asm(...)` 属性およびインラインアセンブリ呼び出しを
カーネルやドライバ向けの LLVM インラインアセンブリへ直接ローワリングします：

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

ビットフィールドレイアウトはメモリマップド I/O 向けに `bitfield.rs` によって処理され、
`mmio.rs` および `interrupt.rs` と組み合わされます。

## MLIR バックエンド {#mlir-backend}

`verum_codegen::mlir` に配置されており、GPU パス（`@device(gpu)` 関数およびテンソルカーネル）を処理します。
CPU AOT は LLVM バックエンドが担い、GPU ターゲットファミリーは MLIR が所有します。

本番 AOT ビルド（`verum build`）では、MLIR は厳密に事前実行されます —
GPU カーネルはターゲット IR（PTX、HSACO、SPIR-V、または Metal AIR）へコンパイルされ、
最終的な実行可能ファイルに埋め込まれます。
ランタイムは ID でカーネルを検索し、MLIR を呼び出すことなく起動します。

### ダイアレクトスタック {#dialect-stack}

VBC は固定されたダイアレクトの階段を通じて段階的にローワリングされます。

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU オペコード"]]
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

`passes/` 内のパスが各ローワリングステップを駆動します。
標準ダイアレクト（`arith`、`cf`、`math`、`memref`）が配管処理を担い、
`verum.tensor` は `linalg` へ落とす前に融合パスが実行できるよう高レベルの形状情報を保持します。

### VBC → ダイアレクト対応表（抜粋） {#vbc-dialect-mapping-selected}

すべてのテンソル操作は主オペコード `TensorExtended`（`0xFC`）を通り、
`crates/verum_vbc/src/instruction.rs` で定義された 2 バイト目の `TensorSubOpcode`
でディスパッチされます。`TensorExtSubOpcode` 内のオーバーフロー操作は、
長さプレフィックス付きエンベロープ（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`。
以下ではオペコードプレフィックス `0xFC 0xFF <ext_sub_op>` として表記）内で
予約済みエスケープバイト `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF` を使用します：

| VBC サブオペコード（`TensorExtended`, `0xFC`） | エンコーディング | `verum.tensor` / MLIR オペレーション | ターゲットローワリング |
|-------------------------------------------|----------|--------------------------|-----------------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | 暗黙的 GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | バッチ化 MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | ターゲット固有の縮約 |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | オンライン softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | カスタム | 融合カーネル |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | カスタム | 融合カーネル |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | カスタム | 融合カーネル |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | ベンダー組み込み関数 |

Flash attention（`TensorExtSubOpcode::FlashAttention`、`0xFC 0xFF 0x01`）は
ターゲットまで単一の `verum.tensor.flash_attention` オペレーションとして維持されます —
ローワリングは `linalg` からパターンを再構築するのではなく、ベンダー組み込み関数を直接出力します。

### GPU ターゲット {#gpu-targets}

4 つのバックエンドが MLIR パイプラインを共有しています。
正規のマッピングは `crates/verum_codegen/src/mlir/vbc_lowering.rs` にある `GpuTarget` 列挙型です —
以下の各行は、その列挙型の `target_triple()` / `dialect()` / `memory_space()` アクセサの直接の射影です。

| ターゲット | MLIR ターゲットトリプル        | 主ダイアレクト | memref メモリ空間 |
|--------|---------------------------|-----------------|:-------------------:|
| CUDA (NVIDIA)               | `nvptx64-nvidia-cuda`     | `nvvm`          | 1（デバイスグローバル）   |
| ROCm (AMD)                  | `amdgpu-amd-amdhsa`       | `rocdl`         | 1（デバイスグローバル）   |
| Vulkan                      | `spirv64-unknown-vulkan`  | `spirv`         | 0（ホスト共有）     |
| Metal (Apple)               | `air64-apple-macos`       | `metal`         | 0（ホスト共有）     |

`GpuTarget` サーフェス上の 2 つの自然な区分：

* **デバイスグローバルメモリ**（`memory_space == 1`）：CUDA + ROCm。
  これらのターゲットは独立したデバイスアドレス空間を持ちます。
  memref 属性はアロケーションをデバイスグローバルメモリに固定します。
* **ホスト共有メモリ**（`memory_space == 0`）：Vulkan + Metal。
  アドレス空間 0 がデフォルトであり、ホスト共有モデルでは明示的なコピーなしに CPU と GPU が同じアロケーションにアクセスできます。
  この軸での誤分類は memref 属性を静かに誤コンパイルしてしまいます —
  `crates/verum_codegen/src/mlir/vbc_lowering.rs` の
  `meta_pin_gpu_target_round_trip_unique_and_classification` テストによって固定されています。

行列積（matmul）のタイルサイズは、ターゲットごとに静的に宣言されるのではなく、
検出されたデバイス能力に基づいて MLIR GPU ローワリング中に選択されます —
数値は CUDA SM バージョン、ROCm CDNA バリアント、Vulkan ドライバ、および Metal GPU ファミリーによって異なるため、
ターゲットごとの単一行テーブルとしては列挙できません。

### AOT コンパイル {#aot-compilation}

`aot/` は全パスパイプラインを実行し、LLVM が生成したホストコードと一緒にリンクされるオブジェクトファイルを出力します。
Verum の本番バイナリ内のすべての GPU カーネルはこの方法で生成されます — つまり実行時ではなく `verum build` の間に生成されます。
出力はターゲット固有のバイナリ（PTX、HSACO、SPIR-V、または Metal AIR）であり、
実行可能ファイルに埋め込まれ、最初のカーネル起動時にランタイムによってロードされます。

### キャッシュ {#caching}

コンパイル済みカーネルバイナリは `(vbc_fingerprint, target, opt_level)` をキーとしてキャッシュされるため、
インクリメンタル再ビルドでは実際に VBC が変更されたカーネルのみが処理されます。
初回ビルド時のカーネルコンパイルコストはプログラム実行ごとではなく編集ごとに 1 回だけ支払われます。

### JIT が本番実行ティアではない理由 {#why-jit-is-not-a-production-execution-tier}

Verum の 2 つの **本番** 実行ティアは、Tier 0 VBC インタプリタと Tier 1 AOT コンパイル済みネイティブバイナリです。
コンパイラには実験的な JIT モード — `CompilationMode::Jit`
（`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`）は LLVM の `ExecutionEngine` を使用し、
`CompilationMode::MlirJit`（`crates/verum_codegen/src/mlir/jit/`）は MLIR の `ExecutionEngine` を使用 —
が存在しますが、これらはインタラクティブなホットリロードとインクリメンタル開発を意図したものであり、
本番コードを出荷するためのものでは*ありません*。

JIT を本番ティア一覧に含めない理由：

* Tier 0 インタプリタはすでにミリ秒単位で起動し、
  VBC 命令セット全体（cubical、HoTT、自動微分オペコードを含む）を処理します。
* Tier 1 AOT パスは、完全な LLVM 最適化とゼロのウォームアップレイテンシを備えたネイティブコードを生成します。
* JIT を第 3 の本番ティアに昇格させると、既存の 2 つのティアがすでにカバーしていない本番ワークロードに対応するわけでもないのに、
  バックエンド検証マトリクス（インタプリタ × JIT × AOT、それぞれに独自の CBGR ティアローワリングを伴う）
  が拡大してしまいます。

実験的な JIT エントリポイントは、`CompilationMode::Jit` または `CompilationMode::MlirJit`
を明示的に選択した場合にのみ到達可能です。
正規の `verum run` および `verum build` フローは、
それぞれ Tier 0 インタプリタおよび Tier 1 AOT バックエンドを経由します。

### GPU バイナリ {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` は、GPU ローワリングパイプラインによって出力された
`gpu.binary` および `#gpu.object` 属性に対する MLIR の検査・検証ユーティリティ
（`GpuBinary`、`gpu_binaries`、`outlined_modules`、`verify_emission`）を提供し、
ネイティブリンクの前にアウトライン化されたデバイスモジュールをチェックします。

## 自動微分のローワリング {#autodiff-lowering}

自動微分にはコンパイラとインタプリタで別々のパスがあります。
コンパイラの [`@differentiable` フェーズ](/ja/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)
はソース AST から導関数宣言を構築します。
スカラーのインタプリタ記録は
[`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)
に実装されており、実行された算術演算が勾配テープに操作を寄与します。

選択された数値ソースメソッドは通常のインタプリタ呼び出しを使用し、
[サポートされているスカラーレシーバおよび引数パス](/ja/docs/stdlib/math#scalar-gradients-in-the-interpreter)
に対する勾配接続を保持します。
これは MLIR GPU ローワリングとは独立しています。
CPU AOT、テンソル勾配、および GPU カーネルの微分にはそれぞれ独自の検証が必要です。
スカラーのインタプリタ対照テストは融合やネイティブ勾配サポートを確立するものではありません。

## リンク {#linking}

`link.rs` はインツリー LLD ラッパー（`verum_llvm_sys::lld`）を駆動し、
各プラットフォーム向けの **libc 非依存** リンク設定を定義します。
生成される AOT ランタイムに求められる境界は次のとおりです。

- **Linux**：`lld`（ELF フレーバー）。libc なし、libm なし、libpthread なし —
  ランタイム操作は直接システムコールを使用する必要があります。
- **macOS**：`lld`（Mach-O フレーバー）、Apple がサポートするシステム境界である
  `libSystem.B.dylib` のみをリンクします。
- **Windows**：`lld-link`、`ntdll.dll` + `kernel32.dll` のみをリンク
  — MSVC CRT なし、UCRT なし。
- **FreeBSD**：直接システムコールを用いる `lld`（ELF フレーバー）。
- **クロスコンパイル**：コード生成におけるプラットフォームごとのすべての判断は、
  ホストの `#[cfg(target_os)]` ではなく `target_triple.rs` 経由で**ターゲット**トリプルを読み取ります —
  何が保証され、何がいまだ未対応かについては
  [libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture) を参照してください。
  `verum` は sysroot やクロスリンカをバンドル**しない**ため、
  最終リンクには別途インストールされたターゲット独自のツールチェーンが必要です。

コンパイラドライバのフォールバックは、まだ完全な libc 非依存設定をデフォルトでは有効にしていません。
生成される一部のランタイム操作にも libc 呼び出しが残っています。
最終的な AOT 実行可能ファイルを監査してください。
`NoLibcConfig` が存在することは、すべてのリンクが適合していることの証明にはなりません。
ホストの CLI/インタプリタは、それぞれのクリーンターゲット互換性要件のもとで libc を使用する場合があります。

LTO オプション：
- `thin`（デフォルト）：高速で、良好なインライン化を行います。
- `full`：より低速ですが、最大のモジュール間最適化を行います。

完全なルールセットとプラットフォームごとのリンク監査手順（`readelf` / `otool` / `dumpbin`）については、
**[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** を参照してください。

## デバッグ情報 {#debug-information}

- Linux / macOS 上の **DWARF**。
- Windows 上の **PDB**。
- ソースレベルデバッグ：変数、型、式。
- **CBGR ヘッダー認識**：デバッガは世代とエポックを整形出力できます。

## 成果物レイアウト {#artefact-layout}

```
target/
├── debug/
│   └── <name>         (コンパイル済みネイティブ実行可能ファイル)
├── release/
│   └── <name>         (最適化済みネイティブ実行可能ファイル)
└── cog-vbca/
    └── <name>.vbca    (`verum cog precompile` による事前コンパイル済み cog アーカイブ)
```

テキスト形式の VBC 逆アセンブリ（`<input>.vbc.txt`）は、すべてのビルドで無条件に出力されるのではなく、
`verum build --emit-vbc` によるオプトインです。事前コンパイル済み cog アーカイブ（`.vbca`）は、
モジュール間で再利用できるように VBC バイトコードとメタデータをバンドルします。

## 関連項目 {#see-also}

- **[組み込み関数および ABI 契約](/ja/docs/architecture/intrinsic-and-abi-contracts)**
  — VBC 組み込み関数ディスパッチの権限、ゼロ C シムローワリング、および ABI 契約。
- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — コード生成への入力。
- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — 各バックエンドがいつ実行されるか。
- **[libc 非依存アーキテクチャ](/ja/docs/architecture/no-libc-architecture)** —
  AOT の OS 境界とリンク監査。
- **[言語 → FFI](/ja/docs/language/ffi)** — ユーザー向けの FFI 境界。
