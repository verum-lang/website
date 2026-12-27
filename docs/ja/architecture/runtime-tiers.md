---
sidebar_position: 4
title: "ランタイムティアとプロファイル"
description: "実行モード（インタープリタ vs AOT）、CBGR 安全性ティア、および標準ライブラリを分類する 6 つのランタイムプロファイル — 各軸で実装済みの事項を明記。"
locale: "ja"
canonicalId: "architecture/runtime-tiers"
canonicalSha256: "397d176ebe752b50"
slug: "/ja/docs/architecture/runtime-tiers"
---

# ランタイムティアとプロファイル {#runtime-tiers-and-profiles}

Verum プログラムの実行方法は、互いに独立した 3 つの軸によって決まります。これらはしばしば混同されますが、このページでは明確に区別して説明します。

| 軸                     | 選択する対象                                         | 設定・記述箇所                          |
|------------------------|------------------------------------------------------|-----------------------------------------|
| **実行モード**         | VBC インタープリタ実行 vs AOT コンパイル済みネイティブ実行 | `--interp` / `--aot`、`[codegen].tier` |
| **CBGR 安全性ティア**  | どの程度の実行時メモリ安全性チェックを出力するか       | 参照構文およびコンパイラ解析            |
| **ランタイムプロファイル** | ターゲットがサポートできるランタイムのサブセット   | ビルド時の `@cfg(runtime = "...")`      |

以下、各軸を順に説明したうえで、それらがどのように組み合わさるかを解説します。

## クイックスタート {#quick-start}

同じ決定論的数値カーネルを Tier 0（`verum run --interp`）と Tier 1（`verum run --aot`）の両方で実行し、ランタイムティア間でビット単位で同一の結果が得られることを確認します：

```verum
/// Deterministic workload that produces identical results on Tier 0 (`--interp`) and Tier 1 (`--aot`).
fn dot_product(xs: &List<Int>, ys: &List<Int>) -> Int {
    let mut acc = 0;
    let mut i = 0;
    while i < xs.len() && i < ys.len() {
        acc = acc + xs[i] * ys[i];
        i = i + 1;
    }
    acc
}

fn main() {
    let a = [1, 2, 3, 4];
    let b = [10, 20, 30, 40];
    let dp = dot_product(&a, &b);
    assert_eq(dp, 300);
    print(f"runtime-tiers dot_product = {dp}");
}
```

## 軸 1 — 実行モード {#axis-1-execution-mode}

Verum は VBC（Verum バイトコード）インタープリテーションと先行（AOT）ネイティブコンパイルを提供します。`verum check` はプログラムを実行せずにソースを検査するものであり、第 3 の実行ティアではありません。

| モード | コマンド | 結果 |
|---|---|---|
| インタープリタ | `verum run --interp app.vr` | VBC にコンパイルし、インタープリタで実行します。 |
| AOT | `verum run --aot app.vr` | LLVM を通じてネイティブ実行可能ファイルをコンパイルし、実行します。 |
| チェックのみ | `verum check app.vr` | プログラムを実行せずにソース診断を報告します。 |

プロジェクト実行では、明示的な CLI モード指定が `[codegen].tier` より優先されます。プロジェクトのデフォルト値は、セクションや `tier` キーが省略された場合を含め `"aot"` です。プロジェクトをインタープリタで実行するには、`tier = "interpret"` を設定するか `--interp` を渡してください。`--release` はビルド設定を選択するものであり、設定された実行モードを上書きしません。

`verum run app.vr` のような単一ファイルの明示的呼び出しは、デフォルトでインタープリタになります。バックエンドを比較する際は明示的なフラグを使用してください。

**既知の制限事項:** インタープリタとネイティブの挙動は完全に互換ではありません。ジェネリックな呼び出し可能チェーン、インポートされた型情報、パニック処理、および所有リソースのクリーンアップには依然として失敗するケースがあります。インタープリタでの実行が成功しても、ネイティブプログラムの動作が保証されるわけではありません。保留中のコンパイラ変更は、リリース済みのパリティ保証ではありません。

### インタープリタ — VBC {#interpreter-vbc}

VBC インタープリタは LLVM コンパイルステップを経ずにバイトコードを実行します。対話的な開発、REPL、およびソースレベルのチェックに有用です。起動コストと実行コストは、プログラムおよびロードする標準ライブラリコードの量に依存します。

インタープリタは構築時に信頼仮定を宣言します。**緩和（lenient）**ロードは同一プロセス内でコンパイラから出力されたばかりのバイトコード向けであり、**検証済み（validated）**ロードはディスク、ネットワーク、または共有 cog アーカイブから読み込まれるバイトコードに対して命令ごとのバイトコード検証およびコンテンツ／依存関係ハッシュの検証を実行します。**[VBC バイトコード → モジュールロードの信頼境界](/ja/docs/architecture/vbc-bytecode#module-load-trust-boundary)** を参照してください。

#### ネイティブインターセプトレイヤー {#native-intercept-layer}

インタープリタは特定の標準ライブラリ呼び出しについて、そのバイトコード本体を実行する前にネイティブ側で解決します。このレイヤーを通過するサーフェスは次の 2 種類です。

  - *システムコール形状のサーフェス* — ファイル I/O、環境変数操作、stdin / stdout、シェルプロセス起動、ネットワーキング。インタープリタはこれらの呼び出しをホスト側のランタイムハンドラで処理します。一部はネットワーキングを含め Rust `std` および libc を使用します。これは、クリーンターゲットでの CLI 互換性と AOT との API セマンティクスの一致を条件として、ホストインタープリタでは許可されています。ネイティブインターセプトは直接システムコールを意味するわけではありません。[ホスト契約と AOT 契約の分離](/ja/docs/architecture/no-libc-architecture) を参照してください。
  - *標準ライブラリのカノニカルファクトリ* — 契約が固定された既知のコンストラクタ（`Path.new`、`Text.new`、`Text.with_capacity`、`Text.from_str`、`Text.from_char` など）。インタープリタは標準ライブラリ本体を再実行せずに正規の値を返します。

ネイティブインターセプトレイヤーで処理されるサーフェスは次のとおりです。

| サーフェス        | 例                                                     |
|-------------------|--------------------------------------------------------|
| シェル            | `sh#"..."`、`sh_check`、`sh`                           |
| ファイルシステム  | `core.io.fs.*` 自由関数                                |
| 環境変数          | `core.env.var`、`set_var`、`remove_var`                |
| 標準入力          | `read_line`、`read_int`、`read_to_end`                 |
| Path / PathBuf    | `Path.new`、`PathBuf.from`、固有のパス関連メソッド     |
| Text ファクトリ   | `Text.new`、`Text.with_capacity`、`Text.from_str` など |
| プロセス          | `Process.spawn`、`Command.*`                           |

これらのインターセプトは、バイトコード本体と同一の API 契約を実装することを意図しています。それでもインタープリタの結果はネイティブコードとは異なる実装を経由している場合があるため、差異が重要な場面では双方を検証してください。

:::note{title="インタープリタフォールバック対象"}

設計上、インタープリタはネイティブツールチェーンを必要とする次の 3 つの機能群に対して `NotImplemented` を返します。

- **GPU ディスパッチ** — 実際の `@device(GPU)` カーネル起動。`verum run --aot --gpu`、または適切な GPU バックエンド（`metal`、`cuda`、`rocm`、`vulkan`）を指定した `verum build` を使用してください。
- **動的 FFI 解決** — `dlopen`/`LoadLibrary` スタイルのシンボル解決。リンク時に解決される静的な `extern "C"` 宣言は AOT で動作します。
- **ML `vmap` / `pmap`** — ベクトル化／並列マップされたカーネル JIT。テンソル演算コンパイルパスを備えた AOT を使用してください。

その他の機能にもバックエンド固有の検証が必要です。特に、現在の [非同期評価契約](/ja/docs/language/async-concurrency#async-functions) を参照してください。

:::

### AOT — LLVM {#aot-llvm}

ネイティブパスは LLVM を介して VBC をローワリングし、実行可能ファイルをリンクします。ネイティブデプロイ、コード生成、およびリソース挙動の評価に使用します。LLVM の最適化、ターゲットサポート、リンク設定については [コード生成](/ja/docs/architecture/codegen) で説明しています。

**検証済みの挙動:** AOT 実行が明示的に要求された場合、コンパイルが失敗するとソースをインタープリタで実行するのではなくエラーを返します。ネイティブの受け入れ検証では、終了ステータスと診断メッセージを確認し、新たにコンパイルされた実行可能ファイルが実行されたことを確かめてください。古いビルドにおけるインタープリタフォールバックの出力ではネイティブパスは検証されません。

## デュアルパスコンパイル（CPU vs GPU） {#dual-path-compilation-cpu-vs-gpu}

MLIR は実行ティアではありません。**GPU パス専用**に使用されます。CPU コードは直接 LLVM を通じてローワリングされます。

```mermaid
flowchart TD
    VBC[["VBC バイトコード"]]
    CPU["CPU パス<br/>VBC → LLVM IR → ネイティブ x86_64 / aarch64"]
    GPU["GPU パス<br/>VBC → MLIR (verum.tensor → linalg → gpu → …)<br/>→ PTX / HSACO / SPIR-V / Metal"]
    CPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_native_compilation<br/>verum_codegen::llvm::VbcToLlvmLowering"/]
    GPUIMPL[/"verum_compiler::pipeline::CompilationPipeline::run_mlir_aot<br/>verum_codegen::mlir::VbcToMlirGpuLowering<br/><b>トリガ:</b> @device(GPU) またはテンソル演算しきい値"/]

    VBC --> CPU --> CPUIMPL
    VBC --> GPU --> GPUIMPL
```

MLIR ダイアレクトスタックとターゲットごとのタイルサイズについては **[コード生成](/ja/docs/architecture/codegen)** を参照してください。

## なぜ 2 つの実行モードなのか {#why-two-execution-modes}

インタープリタ実行はネイティブコンパイルを伴わない開発パスを提供し、AOT はターゲットプラットフォーム向けの実行可能ファイルを生成します。これらがサポートされた CLI 実行選択肢です。双方が利用可能であることは、すべての言語機能が同一のバックエンドカバレッジを持つことを意味するものではありません。

実験的な MLIR JIT は内部開発用に保持されています。これは第 3 の `--tier` 選択肢ではありません。コンパイラパスとターゲットバックエンドについては [コード生成](/ja/docs/architecture/codegen) を参照してください。

## 軸 2 — CBGR 安全性ティア {#axis-2-cbgr-safety-tiers}

参照の安全性は、インタープリタ実行かネイティブ実行かとは独立しています。コンパイラの `ReferenceTier` および `CbgrTier` は次の 3 つのバリアントを使用します。

| 参照 | コンパイラティア | 安全性の義務 |
|---|---|---|
| `&T`、`&mut T` | Tier 0 | 静的解析で除去できない箇所における実行時 CBGR（ケイパビリティ付き世代参照）検証。 |
| `&checked T`、`&checked mut T` | Tier 1 | コンパイラによって証明されたライフタイムおよびアクセスの妥当性。 |
| `&unsafe T`、`&unsafe mut T` | Tier 2 | プログラマが安全性論拠を提供する。 |

したがって、実行ティアにおける「Tier 1」はネイティブコンパイルを意味し、参照ティアにおける「Tier 1」はコンパイラにより証明された参照を意味します。AOT を選択したからといって、すべての参照が checked 参照になるわけではありません。

標準ライブラリには `core/runtime/env.vr` 内にビルド全体のポリシー列挙型もあり、`MemoryContext.cbgr_tier` を通じて公開されています。その 4 つの名前（`Tier0_Full`、`Tier1_Epoch`、`Tier2_Gen`、および `Tier3_Unchecked`）はそのランタイム構造体に属するものです。これらはコンパイラの参照ごとの選択とは異なるものであり、`&checked T` や `&unsafe T` の解釈に用いるべきではありません。

### コンパイラでのティア選択 {#tier-selection-in-the-compiler}

CBGR 解析はエスケープ、ライフタイム、エイリアシング、および制御フローの事実を考慮します。管理された参照（managed reference）は、それらの事実によって使用の安全性が証明された場合に格上げできます。解析が決定できない場合は実行時チェックが維持されます。

`&checked T` は証明要件を表し、`&unsafe T` は義務をプログラマへ委譲します。どちらの注釈も所有権やリソースクリーンアップを保証するものではありません。構文および現在のライフタイム制限については [参照](/ja/docs/language/references) を参照してください。

## 軸 3 — ランタイムプロファイル {#axis-3-runtime-profiles}

第 3 の軸は、あるコードが使用を意図している**ランタイムのサブセット**を指定します。標準ライブラリはこれらのグループを `@cfg(runtime = "…")` 属性でマークしています。

:::caution{title="ランタイムプロファイルの選択について"}

**既知の制限事項:** 標準ライブラリは `@cfg(runtime = "...")` 属性でモジュールに注釈を付けていますが、`verum_cli` はプロファイルセレクタを公開していません。`TargetConfig::matches` は `target_os`、`target_arch`、`target_family`、`target_pointer_width`、`target_endian`、`target_env`、`target_vendor`、および `feature` を評価し、その他のすべてのキーは `CompilerOptions::with_cfg_custom` 経由でのみ設定される `custom` マップへ委譲します。`verum_cli` には `--cfg` フラグが存在せず、`Verum.toml` の `[build]` にも `runtime` フィールドはありません（そのフィールドは `target`、`opt_level`、`incremental`、`lto`、`codegen_units`、`panic`、`windows_subsystem`、および `strict_codegen` です）。

標準ライブラリのプリコンパイル時、`verum_compiler::module_utils` 内の `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` が属性値に基づいてこれら 2 つのプロファイルタグを持つファイルを除外し、残りの 4 つのプロファイルはアーカイブにコンパイルされたまま残ります。
:::

| プロファイル     | エグゼキュータ          | ヒープ           | スレッド      | I/O ドライバ                 | 用途                                 |
|------------------|-------------------------|------------------|---------------|------------------------------|--------------------------------------|
| `full`           | ワークスティーリング    | システムアロケータ | OS スレッド   | `io_uring` / `kqueue` / IOCP | サーバー、CLI、デスクトップアプリ    |
| `single_thread`  | 協調的（Cooperative）   | システムアロケータ | 現在スレッドのみ | シングルスレッドリアクタ     | WASM、ブラウザ、組込みシングルコア   |
| `no_async`       | —                       | システムアロケータ | OS スレッド   | ブロッキング POSIX / Windows | バッチツール、Future なしの CLI      |
| `no_heap`        | 協調的（Cooperative）   | スタックのみ     | 現在スレッドのみ | ポーリングのみ               | リアルタイム、セーフティクリティカル |
| `embedded`       | —                       | スタックのみ     | 現在スレッドのみ | MMIO / レジスタのみ          | マイクロコントローラ、フリースタンディング |
| `none`           | —                       | スタックのみ     | 現在スレッドのみ | なし                         | ランタイム一切なし — `core/sys/no_runtime.vr` |

`no_heap` のもとで推移的な `Heap<T>` 割り当てのリンクを拒否するといったビルド時のプロファイル強制は、`verum build` では行われません。`verum.toml` の `[build]` 配下に `runtime = "..."` と記述しても効果はなく、`core/collections` は別の `core/stack` モジュールに置き換えられるのではなく、除外対象以外のすべてのプロファイルでコンパイルされます。

## 非同期スケジューラ {#async-scheduler}

ランタイムはワークスティーリングエグゼキュータを使用します。

- **コアごとのワーカースレッド**: デフォルトではスレッド数 = `num_cpus()`（`[runtime]` 内の `async_worker_threads = 0`）。
- 各ワーカーは自身の最新タスクをポップします。スティール（thief）を行う側は最も古いタスクを取得します。取り出しに成功するとタスクの所有権が呼び出し側に移り、ワーカースロットが破棄された後も呼び出し側が保持できます。ローカルキューが満杯のときは、プッシュ操作が投入されたタスクを呼び出し側へ返します。
- **グローバルキュー**: エグゼキュータ外部から `spawn` されたタスク用。
- **I/O リアクタ**: `io_uring`（Linux）/ `kqueue`（macOS/BSD）/ `IOCP`（Windows）を駆動する 1 つのスレッド。

タスクランタイムはタスク境界を跨いで実行コンテキストを引き継ぎます。これと直接的な `async fn` 評価は区別してください。先行（eager）呼び出しが `.await` の隣に現れたからといって、中断可能なタスクになるわけではありません。[非同期と並行性](/ja/docs/language/async-concurrency) を参照してください。

## メモリ: 統合 CBGR アリーナ {#memory-unified-cbgr-arena}

メモリ管理モデルは、割り当てと参照の妥当性を追跡するために CBGR メタデータを使用します。同じモデルを共有しているからといって、任意のインタープリタ値とネイティブ値が ABI 互換になるわけではありません。ランタイム境界を跨ぐ際は、宣言された組み込み（embedding）境界または FFI 境界を使用してください。[割り当て内部構造](/ja/docs/language/memory-model#allocation-internals) を参照してください。

## 実行モードの選択 {#selecting-the-execution-mode}

### 呼び出しごとの指定 {#per-invocation}

```bash
verum run --interp app.vr
verum run --aot app.vr
verum run --tier interpret app.vr
verum run --tier aot app.vr
verum check app.vr
verum build --release             # 現在のプロジェクトをビルド
```

`--interp`、`--aot`、および `--tier` は代替可能なセレクタです。受け付けられる `--tier` の名前は `interpret`（`interpreter` も可）および `aot` です。`--tier check` は拒否されます — 代わりに `check` コマンドを使用してください。

### プロジェクトごとの設定（`verum.toml`） {#per-project-verum-toml}

```toml
[codegen]
tier = "aot"                     # verum run 用の interpret | aot
```

明示的な CLI セレクタはこの値を上書きします。セクションまたは `tier` キーを省略した場合もデフォルトの `"aot"` が選択されます。古い `[profile.dev].tier` および `[profile.release].tier` 設定は、有効な codegen 値が認識されない場合にのみ参照され、キーを省略してもそのフォールバックは有効になりません。`[build].tier` は実行モードの設定ではありません。

設定モデル自体は `"check"` も認識しますが、`verum run` はチェック専用ビルドを実行できないため `[codegen].tier = "check"` を拒否します。

## 実行モード別の CBGR チェックのコスト {#cost-of-a-cbgr-check-by-execution-mode}

参照チェック、バイトコードディスパッチ、およびプログラムが行う実処理はそれぞれ異なるコストです。参照チェックの除去が重要かどうかを判断する前に、選択したバックエンドでワークロード全体を測定してください。

### インタープリタ {#interpreter}

インタープリタは命令ディスパッチとランタイムのブックキーピングを実行します。CBGR ファストパスのネイティブマイクロベンチマークから、インタープリタ実行時のフィールドアクセスやメソッド呼び出しのコストを予測することはできません。

### AOT {#aot}

ティア認識ローワリングは、安全性が証明された参照に対する実行時検証を省略できます。残存する管理された参照（managed reference）のチェックは引き続き検証を実行します。除去される処理の量は、そのプログラムに対して解析が何を証明できたかに依存し、デバッグプロファイルやリリースプロファイルによって一律の割合が決まるわけではありません。

### ティアを跨ぐ遷移 {#cross-tier-transitions}

組み込み API はインタープリタ／ネイティブ境界を跨ぐことがあります。双方の呼び出し規約、値レイアウト、および参照ライフタイム規則が一致していなければなりません。両バックエンドが VBC を消費するという事実から、ゼロコスト遷移が成り立つと推測してはなりません。

## ティアを跨ぐメモリコスト {#memory-costs-across-tiers}

両バックエンドは Verum のメモリ管理モデルを使用しますが、ローワリングとランタイム表現が割り当ておよびアクセスコストに影響します。1 つの割り当てや参照外しのタイミングを言語保証として扱うのではなく、ターゲットプラットフォームとワークロードでベンチマークを行ってください。

### 共有状態 vs ティアごとの状態 {#shared-vs-per-tier-state}

コードキャッシュと特殊化状態は実行バックエンドに依存します。どのランタイムリソースが共有されるかは、選択した API によって決まります。ランタイム構造体については [実行環境](/ja/docs/architecture/execution-environment)、所有権と割り当てについては [メモリモデル](/ja/docs/language/memory-model) を参照してください。

## 関連項目 {#see-also}

- **[VBC バイトコード](/ja/docs/architecture/vbc-bytecode)** — 両ティアが共有する IR。
- **[コード生成](/ja/docs/architecture/codegen)** — AOT LLVM パイプラインおよび MLIR デュアルパス GPU。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — ティアを跨ぐ参照、0x70–0x77 オペコード行。
- **[Stdlib → ランタイム](/ja/docs/stdlib/runtime)** — ランタイム設定。
- **[リファレンス → verum.toml](/ja/docs/reference/verum-toml)** — `[codegen] tier`、`[profile.*] tier`、`[runtime]`。
