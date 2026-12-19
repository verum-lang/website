---
sidebar_position: 4
title: 属性レジストリ
description: "Verum ドキュメント: 属性レジストリ。"
locale: "ja"
canonicalId: "reference/attribute-registry"
canonicalSha256: "684481ebfec38ec2"
slug: "/ja/docs/reference/attribute-registry"
---

# 属性レジストリ {#attribute-registry}

すべての標準属性を目的別に整理した一覧です。各行に属性、有効な適用対象、および 1 行の意味を示しています。

:::caution{title="これらのうち 24 個はまだ存在しません"}
各ドキュメント記載属性を 1 ファイル 1 属性でコンパイラに与え、同一実行内で `@zzq_control_absent` と `@inline` を対照（コントロール）として検証しました:

    92 個のドキュメント記載属性をテスト
    24 個が `warning<W0400>: unknown attribute` を報告

これらはコンパイラの標準属性テーブルにも存在しないため、どこにも実装されていません:

`@access_pattern` `@autopoietic` `@bit_offset` `@branch_probability`
`@cap` `@cpu_dispatch` `@cut_elimination` `@device` `@effect`
`@extract` `@extract_contract` `@extract_witness` `@frequency` `@fuzz`
`@infinity_category` `@lto` `@ludic_design` `@meta_macro` `@no_lto`
`@no_return` `@reduce` `@requires_runtime` `@tactic`
`@vbc_direct_lowering`

未知の属性はエラーではなく**警告**であるため、記述しても暗黙の no-op になります。つまり、コードはコンパイルされ、その属性は何もしません。これが最も問題になるのは `@cap` です — [ケーパビリティ](/ja/docs/stdlib/security/capabilities)に関する注記を参照してください。

### 属性のカバレッジ {#attribute-coverage}

上記の実行では、**この**ページ上の 92 個の属性をテストしました。サイト上のすべての ```verum ブロックを対象に同様の検証を繰り返すと（145 個の属性を 1 プローブファイルずつ、空振りが静かなゼロではなく名前で可視化されるよう各ファイルに `@zzq_control_nonsense` を同梱）、**77 個で警告が発生**し、そのうち 47 個が属性位置に書かれていました（残りの 30 個は `@stringify(x)` のようなメタ関数呼び出しであり、属性ではないため属性として適用すれば警告が出るのが正常です）。47 個のうち 11 個はすでに上で挙げたもので、残りの 36 個は読者に警告を示さない別のページに現れます:

`@admissibility_certificate` `@arch_corpus` `@assign_to`
`@bridge_encoding` `@bridge_foundation` `@bridge_tier`
`@context_adaptive_literal` `@corecursive` `@current_location`
`@declarative` `@deterministic` `@display` `@generated_for_shape`
`@grad` `@interpolation_handler` `@lift` `@meta` `@mtac`
`@mtac_decision` `@plan` `@println` `@proc_macro`
`@proc_macro_attribute` `@proc_macro_derive` `@repeat`
`@retracted_as_of` `@runtime` `@serde` `@specialise_for`
`@suffixed_literal` `@suppress` `@tactic_provider` `@tag` `@theorem`
`@traced` `@trigger`

そのリスト内のある一群は、欠落した属性の集まりではなく借用された語彙です。`@proc_macro`、`@proc_macro_derive`、`@proc_macro_attribute`、`@declarative` はマクロを宣言するための Rust の用語です。Verum では **`meta` 修飾子**を使って宣言し、これは現在そのまま動作します:

```verum
meta fn twice(x: Int) -> Int { x + x }      // 警告なしでコンパイル
```

`grammar/verum.ebnf` にもその旨が明記されており（"User-defined macros (declared with `meta`)"）、`proc_macro` という生成規則は一切存在しません。ソースツリー内にある唯一の `proc_macro_*` は、LLVM バインディングクレート内の **Rust** の derive マクロです。

`@repr` は、対照によって未テストと判定された唯一のプローブでした。関数に対して適用するとターゲットエラーになり、未知属性チェックの前に処理が中断されるためです。本来の適用先である型に対して再実行すると、対照が発火して `@repr(C)` は何も警告を出さないため、既知の属性であることが確認できます。145 個をテストし、未テストはゼロです。

同じ日まで別の理由で未知とされていた属性がさらに 13 個ありました。それらは登録されてはいたもののパーサ自身のリストから漏れていたため、レジストリは知っているのにコンパイラが未知と呼ぶ状態でした。現在それらは動作しており（`@trusted`、`@linkage`、`@section`、`@ownership`、`@visibility`、`@weak`、および他 7 つ）、`make check-parser-attrs` によって 2 つのリストが再び乖離しないよう保たれています。
:::

## 導出 (Derive) {#derive}

| 属性 | 適用対象 | 結果 |
| --- | --- | --- |
| `@derive(Clone)` | 名前付き値型（Nominal value type） | 各構成要素の宣言された操作を使用して値を再構築します。 |
| `@clone(copy)` | `Clone` を導出する型の名前付きフィールド | 格納された値をそのままコピーします。キャリア型に `Copy` を要求し、そのフィールドに宣言された篩制約を保持します。 |
| `@derive(PartialEq)` | 名前付き値型 | フィールドの実装を用いた構造的比較を生成します。 |
| `@derive(Eq)` | 名前付き値型 | 構造的比較を生成し、各構成要素に `Eq` を要求します。 |
| `@derive(Hash)` | 名前付き値型 | フィールド、および直和型の場合はアクティブな判別子をハッシュ化します。 |
| `@derive(Ord)` | 非空のプロジェクトレコード | 辞書式比較を生成します。標準ライブラリは `Ord` に対するブランケット実装を通じて `PartialOrd` を提供します。 |
| `@derive(Default)` | 非空のプロジェクトレコード | 各フィールド型のデフォルト値からレコードを構築します。 |

プロジェクト内でサポートされていない導出を行うと `W0507` が発生します。`Copy`、シリアライズ、表示、またはビルダーを必要とする型では、対応する契約を明示的に実装する必要があります。[導出の例](/ja/docs/language/meta/derives)を参照してください。

## レイアウト (Layout) {#layout}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@repr(C)` | 型 | C 互換レイアウト、フィールドの並べ替えなし |
| `@repr(transparent)` | 型（1 フィールド） | 内部型と同一のレイアウト |
| `@repr(align(N))` | 型 | アライメントを N に強制 |
| `@repr(packed)` | 型 | フィールド間のパディングなし |
| `@repr(u8)`, `@repr(u16)`, `@repr(u32)`, `@repr(u64)` | 直和型 | 判別子（discriminant）のビット幅を選択 |

[型レイアウトクエリ](/ja/docs/language/type-properties)は、単一の符号なし 8、16、または 32 ビット表現において、すべてのバリアントにデータを持つ直和型のサイズとアライメントを導出できます。最初のフィールドは次の 8 バイト境界から開始します。

## 検証 (Verification) {#verification}

`@verify` 属性は**意味的戦略**を指定します。背後のソルバ（単一アダプタ、ポートフォリオなど）はケーパビリティルータが選択する実装詳細です。各戦略は狭義単調な ν-順序数ラダー上に配置されています。ラダー全体とその操作的意味論については、**[検証 → 段階的検証](../verification/gradual-verification.md)**を参照してください。

文法が受理する完全な集合は以下の通りです:

| 属性 | 適用対象 | ν-順序数 | 意味 |
|-----------|---------|:---------:|-----------|
| `@verify(runtime)`           | fn, type | 0          | 実行時アサーションチェックのみ。形式的証明は行わない |
| `@verify(static)`            | fn, type | 1          | 静的型レベル検証のみ |
| `@verify(fast)`              | fn, type | 2          | 高速検証向けに最適化（タイムアウトを短縮したケーパビリティルータ）。困難なゴールでは完全性を犠牲にする場合がある |
| `@verify(complexity_typed)`  | fn, type | < ω (n)    | 有界算術検証（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）。多項式時間。CI 予算 ≤ 30 秒。暗号プロトコル、リアルタイム、組み込み用途に使用 |
| `@verify(formal)`            | fn, type | ω          | デフォルト戦略による完全な SMT 検証（推奨される本番用デフォルト） |
| `@verify(proof)`             | fn, type | ω + 1      | ユーザー提供のタクティクブロック。証明カーネルが再検証する。SMT より上位であり帰納法を受理する。定理・基礎補題に使用 |
| `@verify(thorough)`          | fn, type | ω · 2      | 最大限の完全性。延長タイムアウト付きポートフォリオ競争。`decreases` / `invariant` / `frame` が必須 |
| `@verify(reliable)`          | fn, type | ω · 2 + 1  | `thorough` + ソルバ間合意: 2 つの独立したソルバアダプタがともに UNSAT を返す必要があり、不一致の場合は UNKNOWN |
| `@verify(certified)`         | fn, type | ω · 2 + 2  | `reliable` + 証明書の具体化、証明カーネル再検証、マルチフォーマット出力 — `.verum-cert` 出力（Coq / Lean / Dedukti / Metamath）に必須 |
| `@verify(coherent_static)`   | fn, type | ω · 2 + 3  | 弱い操作的コヒーレンス — α-cert + 記号的 ε-主張。`\|P\|·\|φ\|` に関する多項式時間。CI ≤ 60 秒 |
| `@verify(coherent_runtime)`  | fn, type | ω · 2 + 4  | ハイブリッド操作的コヒーレンス — α-cert + 実行時 ε-モニタ。トレース有界。CI ≤ 5 分 |
| `@verify(coherent)`          | fn, type | ω · 2 + 5  | 厳密な操作的コヒーレンス — α/ε 双方向チェック。単一指数時間。CI ≤ 30 分。完全な操作的コヒーレンスを要する安全性重要コードに使用 |
| `@verify(synthesize)`        | fn, type | ≤ ω · 3 + 1 | 合成モード — 仕様を検査するのではなく、仕様を満たす項を生成する。ケーパビリティルータが合成可能なアダプタ（SyGuS ベース）へディスパッチ |
| `@verify(assume)`            | fn, type | —          | エスケープハッチ — プログラマを信頼し、**検証は一切行わない**。ラダー外であり、検証パイプライン外の手段（手動レビュー、外部ツール、基礎公理）で証明責務が確立されている場合にのみ使用。`verum audit --assumptions` により監査追跡される |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 外部フレームワークから借用した信頼済み公理として命題をマークする。`name` はフレームワーク識別子（識別子構文）、文字列は人間が読める出典（論文 / URL / セクション）。サプライチェーンレビューのため `verum audit --framework-axioms` によって出力される |

複数の戦略を連鎖（`@verify([proof, static, runtime])`）させて検証の*フォールバックチェーン*を表現できます。最初に成功した戦略が採用され、後続の戦略は先行する戦略が解消できなかった証明責務に対するセーフティネットとして機能します。チェーンは左から最も信頼度の高い順に記述します。証明カーネル側の戦略ラダーは狭義単調性を強制するため、`@verify([runtime, proof])` は不正なチェーンとして拒否されます（実行時フォールバックが証明を強化することは決してできないためです）。

## 安全性 (Safety) {#safety}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@trusted` | fn | unsafe 操作を含むにもかかわらず検証済み安全としてマークする（監査追跡対象） |
| `@unsafe_fn` | fn | unsafe コンテキストを要求する関数としてマークする |
| `@must_use` | fn, type, param | 戻り値が使用されていない場合に警告する |
| `@unreachable` | match arm, expr | このコードパスが到達不能であることを文書化する |
| `@deterministic_fp` | fn | ビット単位で再現可能な浮動小数点セマンティクス。丸めモードを round-to-nearest-even に固定し、FMA 縮約を禁止し（FMA 対応ターゲット上でもコード生成は個別の乗算と加算を出力する）、libm 呼び出しを `core.math.ieee754_deterministic`（CORE-MATH 由来の正確丸め超越関数）に制限する。デフォルトでは非決定性 FP 呼び出し先に対して警告を出す（段階的導入を容易にするため）。 |
| `@deterministic_fp(strict)` | fn | 厳格モード: 非決定性 FP 関数へのいかなる呼び出しも警告ではなくコンパイル時エラーとなる。コンセンサス経路、CPTP ステップの Lindblad ダイナミクス、STARK トレース生成に必須。 |

注: 純粋関数の指定には、属性ではなく関数シグネチャの **`pure fn`** キーワード形式（0 ns のコンパイル時特性として `verum_types::computational_properties` によって検査される）を使用します。正規の構文については**[言語 → 属性](/ja/docs/language/attributes)**を参照してください。

## プログラム抽出 (Program extraction) {#program-extraction}

`@extract*` 属性は、構成的証明や定理を `verum extract` による**プログラム抽出**の対象としてマークします。出力されるファイルには、選択されたターゲット言語における関数の*計算的内容*が含まれます。これは、外部証明器による再検証用の*証明証明書*を出力する `verum export` とは異なります。

### 引数の文法 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` キーワード引数は本体合成パスを短絡します。エミッタは、指定されたネイティブ関数へ委譲する薄いラッパを生成します。これにより、抽出されたスキャフォールドを手書きのランタイムプリミティブ（暗号スタブ、組み込みラッパ、外部システムコール）に結び付けながら、検証済みの表層シグネチャを保持できます。

### 属性一覧表 {#attribute-table}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@extract` | fn, theorem, lemma, corollary | デフォルトターゲット（`verum`）で実行可能なプログラムとして抽出する。 |
| `@extract(<target>)` | 同上 | `verum` \| `ocaml` \| `lean` \| `coq` へ抽出する。 |
| `@extract(realize="fn")` | 同上 | 合成する代わりに、検証済みインターフェースをネイティブ関数 `fn` にバインドする。デフォルトターゲット = `verum`。 |
| `@extract(<target>, realize="fn")` | 同上 | 明示的なターゲット指定とネイティブバインディングの組み合わせ。 |
| `@extract_witness` | theorem | 構成的存在証明から存在証人（existential witness）のみを出力する。証明責務は Verum 検証ラダー内で解消され、再出力はされない。 |
| `@extract_witness(<target>)` | theorem | 明示的なターゲット指定を伴う同上の抽出。 |
| `@extract_witness(realize="fn")` | theorem | ネイティブ関数への証人バインディング。 |
| `@extract_witness(<target>, realize="fn")` | theorem | 完全な組み合わせ。 |
| `@extract_contract` | 篩型付き fn | 抽出されたコードにおいて、篩制約を実行時契約チェックとして保持する。 |
| `@extract_contract(<target>)` | 同上 | 明示的なターゲット指定付き。 |
| `@extract_contract(realize="fn")` | 同上 | ネイティブプリミティブにバインドされた契約ラッパ。 |
| `@extract_contract(<target>, realize="fn")` | 同上 | 完全な組み合わせ。 |

1 つの宣言に複数の `@extract*` 属性を付与でき、それぞれが対応するターゲットのディレクトリに個別のファイルを出力します。

### 出力パス {#output-paths}

`verum extract` は (宣言, ターゲット) の組ごとに 1 ファイルを出力します:

| ターゲット | パス | 再検証コマンド |
|--------|------|-----------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

親ディレクトリは `verum extract --output <dir>` で上書きできます。

### 例 {#examples}

```verum
// デフォルトの Verum 抽出 — `verum check` で再検証可能。
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 本体をすべて含む OCaml 抽出。
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 証人のみの抽出（Coq）。
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    where (Int { result * result <= n })
{ ... }

// FFI 境界を越えて契約を保持する抽出。
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 検証済み仕様をランタイム組み込みラッパにバインドする。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq ターゲットとネイティブバインディングの組み合わせ。
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 1 つの検証済み定義をマルチターゲットへ展開する。
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

カバレッジマトリクス、監査証跡、よくある落とし穴、ビルドパイプライン統合などの完全なガイドについては、**[検証 → プログラム抽出](/ja/docs/verification/program-extraction)**を参照してください。

プロジェクト全体のデフォルト設定とモジュール単位の上書き設定は、`verum.toml` の `[verify]` セクションにあります — **[リファレンス → verum.toml](/ja/docs/reference/verum-toml#verify-formal-verification)** を参照してください。

## FFI {#ffi}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@extern("C")` | fn, extern block | C リンケージ |
| `@extern("C", calling_convention = "X")` | fn | 呼び出し規約の上書き |
| `@ownership(transfer_to = "caller" \| "callee")` | ffi item | 境界における所有権の移転 |
| `@ownership(borrow = [...])` | ffi item | パラメータは移転ではなく借用される |

## ターゲットとディスパッチ {#target-dispatch}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@device(cpu)` | fn | CPU 上で実行（デフォルト、通常は暗黙） |
| `@device(gpu)` | fn | MLIR GPU パイプライン経由でルーティング — Phase 7 で `VbcToMlirGpuLowering` をトリガ |
| `@kernel` | fn | GPU カーネルとしてマーク（`@device(gpu)` を含意）し、カーネル起動セマンティクスを付与 |
| `@differentiable` | fn | Phase 4a 自動微分で VJP コンパニオンを合成 |
| `@thread_local` | static | スレッドローカルストレージ |
| `@naked` | fn | プロローグ／エピローグなし（アセンブリトランポリン専用） |
| `@intrinsic("name")` | fn | コンパイラ提供のプリミティブ（前方宣言） |

## 最適化 (Optimisation) {#optimisation}

### インライン化 {#inlining}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@inline`            | fn | インライン化を提案（コンパイラが判断 — `@inline(suggest)` と等価） |
| `@inline(always)`    | fn | すべての呼び出し箇所でインライン化を強制 |
| `@inline(never)`     | fn | インライン化を禁止（例: コールドなエラーパス用） |
| `@inline(release)`   | fn | リリースビルドでのみインライン化。デバッグビルドでは `suggest` として扱われる |
| `@hot`               | fn | ホットパスとしてマークし、最適化／レイアウトを優先 |
| `@cold`              | fn | コールドパスとしてマークし、最適化／レイアウトから退避 |
| `@likely`            | branch | 分岐予測ヒント — 分岐成立（taken）が起きやすい |
| `@unlikely`          | branch | 分岐予測ヒント — 分岐成立（taken）が起きにくい |

### ループとベクトル化 {#loops-vectorisation}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@unroll`             | loop | 引数なし形式は完全展開を要求 — `@unroll(full)` と等価 |
| `@unroll(N)`          | loop | ちょうど `N` 回反復を展開 |
| `@unroll(full)`       | loop | ループを完全に展開 |
| `@no_unroll`          | loop | ループ展開を抑止 |
| `@vectorize`          | loop | 自動ベクトル化を有効化（デフォルト — `@vectorize(auto)` と等価） |
| `@vectorize(force)`   | loop | ベクトル化を強制し、ループをベクトル化できない場合は診断メッセージを出力 |
| `@simd(prefer)`       | loop | ベクトル化を試み、安全でない場合はスカラーにフォールバック |
| `@simd(never)` / `@no_vectorize` | loop | ベクトル化を完全に無効化 |
| `@vectorize(width: N)` | loop | オプションのベクトル幅ヒント（例: 4、8、16）。モードとは直交 |
| `@no_alias`           | loop | ループ本体内のポインタがエイリアスしないことを表明 |
| `@ivdep`              | loop | 反復間のデータ依存関係がないことを表明（Intel スタイルのヒント） |
| `@parallel`           | loop | 自動並列化の対象としてマーク |
| `@reduce(op)`         | loop | リダクション演算子を宣言（`add` / `multiply` / `min` / `max` / `bitand` / `bitor` / `bitxor` / `and` / `or`。演算子形式 `+` / `*` / `&` / `|` / `^` / `&&` / `||` も同じバリアントに構文解析される） |
| `@prefetch(read \| write, locality: N)` | expr | キャッシュプリフェッチヒント。`locality` は 0〜3（0 = ストリーミング／時間的局所性なし、3 = 高い時間的局所性） |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | レイアウト／プリフェッチ最適化のためにアクセスパターンを宣言 |

### コード生成 {#code-generation}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@optimize(none \| size \| speed \| balanced)` | fn | この関数に対してグローバルな最適化レベルを上書き |
| `@multiversion`         | fn | CPU 機能ディスパッチ用に複数バージョンを出力 |
| `@cpu_dispatch(features)` | fn | ターゲット機能ごとのディスパッチテーブル |
| `@target_cpu("name")`   | fn, module | 特定のターゲット CPU を強制（例: `"znver3"`、`"apple-m1"`） |
| `@target_feature("+f1,-f2")` | fn | 特定の CPU 機能を有効化／無効化 |
| `@black_box`            | fn, expr | 最適化バリア — 値を通じた定数畳み込みを防止 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | それぞれコンパイル時評価の強制／最適化に伴う畳み込み／積極的伝播 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | ビット単位で再現可能な浮動小数点セマンティクス — [安全性 (Safety)](#safety) を参照 |

### LTO とリンケージ {#lto-linkage}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@no_lto`              | fn, module | リンク時最適化（LTO）から除外 |
| `@lto(always)`         | fn, module | デバッグビルドでも LTO を強制 |
| `@lto(thin)`           | fn, module | このユニットに Thin LTO を使用 |
| `@visibility(hidden \| default \| protected)` | fn, static | シンボルの可視性 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn, static | きめ細かなリンケージ。`weak` / `linkonce*` / `common` は複数定義を許容し（リンカでマージ）、それ以外は単一定義を要求する。 |
| `@weak`                | fn, static | `@linkage(weak)` の省略記法 |
| `@naked`               | fn | プロローグ／エピローグを出力しない（アセンブリレベルの制御） |
| `@used`                | fn, static | 参照されていないように見えてもシンボルを保持 |
| `@no_return`           | fn | 関数が決して戻らない（パニック／アボート／無限ループ） |
| `@link_section("name")` | fn, static | 指定した ELF / Mach-O / PE セクションに配置 |
| `@no_mangle`           | fn, static | 名前マングリングを無効化 |
| `@link_name("name")`   | fn, static | リンカ名を上書き |

### PGO（プロファイルガイド最適化） {#pgo-profile-guided-optimisation}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@profile`                   | fn | プロファイリング対象としてマーク（計装パスが実行回数を収集） |
| `@profile("name")`           | fn | 指定したバケット名の下でプロファイル（ホット／コールドのレポートを分離） |
| `@frequency(N)`              | fn | 手動で指定する 1 秒あたりの期待呼び出し回数。PGO データが利用できない場合、最適化器はこれをオラクルとして扱う |
| `@branch_probability(P)`     | branch | 手動で指定する分岐成立確率（`0.0`〜`1.0`） |

### メモリレイアウト {#memory-layout}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@align(N)`            | type, field | アライメントを `N` バイトに強制 |
| `@bit_offset(N)` / `@bits(N)` | bitfield | ビット単位の配置／幅 |
| `@endian(little \| big)` | type, field | シリアライズ時のバイトオーダ |
| `@section(idx)`        | static | デフォルト以外のリンカセクションインデックスに配置 |
| `@register_block` / `@register_offset(N)` | type | メモリマップド I/O レイアウト |
| `@bitfield`            | type | パックドビットフィールドレコードを宣言 |

### 層規律 {#tier-discipline}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@vbc_direct_lowering` | fn (intrinsic) | 通常のコールフレームを介さず VBC オペコードへ直接ローワリングされる組み込み関数。`core/intrinsics/runtime/` の時刻／CPU／スリーププリミティブで使用されるため、ユーザーが手動で付与すべきではありません。 |
| `@llvm_only`           | fn | VBC インタープリタ（Tier 0）では実行できない関数。コンパイラはこの関数に到達する `--tier=interpret` 実行を拒否します。 |
| `@requires_runtime`    | fn | 特定のランタイム機能依存（非同期ランタイム、GPU ディスパッチなど）を宣言します。提供されない場合は型付きのリンク時診断メッセージを出力します。 |

## テスト (Testing) {#testing}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@test` | fn (引数なし) | ユニットテストとして登録。パニックせずに戻った場合にのみ合格 |
| `@property` | fn (型付きパラメータ) | プロパティベーステスト — ハーネスは呼び出しごとに N 個のランダム入力（デフォルト 100）を与え、失敗時には統合シュリンキングを実行。**[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照。 |
| `@property(runs = N)` | fn | プロパティごとの反復回数を上書き（正の整数）。 |
| `@property(seed = 0x…)` | fn | 単一の決定論的シードを固定 — CI や特定失敗の再現に有用。 |
| `@test_case(args…)` | fn (位置パラメータ) | テストをパラメータ化。属性を繰り返すと関数が `fn_name[0]`, `fn_name[1]`, … に展開され、各ケースが独立したテストエントリとして実行される。引数には `Int`, `Bool`, `Text`, `Float` リテラル（および負数形式）を指定可能。 |
| `@ignore` / `@ignored` | fn | 通常実行ではスキップ。`--format pretty` で `… ignored` として表示。`--include-ignored`（すべて）または `--ignored`（無視されたもののみ）で再有効化。 |
| `@bench` | fn | ベンチマークとして登録 — ハーネスフラグ（`--warm-up-time`、`--measurement-time`、ベースラインなど）については **[ツール → ベンチマーク](/ja/docs/tooling/testing#benchmarking)** を参照。 |
| `@bench(group)` | fn | ベンチマークを名前付きグループに関連付け（レポートに表示され、JSON/CSV 出力にも保持）。 |
| `@fuzz` | fn | ファズターゲットとして登録（VCS ファジング基盤 — PBT とは別）。 |


## 条件付きコンパイル {#conditional-compilation}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@cfg(feature = "X")` | 任意 | フィーチャ X が有効な場合に含める |
| `@cfg(target_os = "X")` | 任意 | OS ガード |
| `@cfg(target_arch = "X")` | 任意 | アーキテクチャガード |
| `@cfg(debug_assertions)` | 任意 | デバッグ専用 |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | 任意 | 条件の合成 |

## パラメータとフィールド {#parameters-fields}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@unused` | param | 未使用パラメータ警告を抑制 |
| `@must_use` | fn, type, field | 結果が破棄された場合に警告 |
| `@validate(min = X, max = Y)` | field | 篩制約を導出 |
| `@validate(matches = rx#"...")` | field | 正規表現バリデーション |
| `@serialize(rename = "...", skip, skip_if_null)` | field | シリアライズ制御 |
| `@deserialize(default, alias = "...")` | field | デシリアライズ制御 |

## メタ {#meta}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@const expr` | expr | コンパイル時評価を強制 |
| `@meta_macro` | meta fn | `@name(...)` として呼び出し可能なマクロとして公開 |
| `@tactic` | meta fn | 証明タクティクとして公開 |
| `@llvm_only` | fn | VBC（Verum バイトコード）インタープリタでは実行不可 |
| `@requires_runtime` | fn | 特定のランタイム機能が必要 |

## ドキュメント {#documentation}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@doc("...")` | 任意 | ドキュメントコメント |
| `@doc(hidden)` | 任意 | 生成されるドキュメントから除外 |
| `@deprecated(since = "...", note = "...")` | 任意 | 非推奨としてマーク |

## その他 {#miscellaneous}

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@std` | 任意 | 標準ライブラリマーカー |
| `@internal` | 任意 | 内部専用（`verum doc` により無視される） |
| `@specialize` | impl | 特殊化インスタンス |
| `@universe_poly` | fn, type | 宇宙多相（universe polymorphism）を有効化 |
| `@cap(name = "X", domain = "Y")` | fn | 組み込みの認可アノテーションとしては未サポート。[ケーパビリティの制限事項](/ja/docs/stdlib/security/capabilities)を参照。 |

## リントの抑制／昇格 {#lint-suppression-promotion}

`verum lint` に対するソース内での重要度上書きです。第 1 引数は**文字列リテラル**のルール名（ケバブケースで `[lint.severity]` のキーと厳密に一致）であり、`reason = "..."` は現在オプションですが指定を推奨します。

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@allow("rule", reason = "...")` | fn, type, theorem/lemma/corollary, axiom, モジュールレベル | そのアイテムのソーススパン内全体で、指定ルールの診断を抑制する |
| `@deny("rule")` | 同上 | アイテムのスパン内全体で、そのルールを強制的に**エラー**にする |
| `@warn("rule")` | 同上 | 強制的に**警告**にする |

例:

```verum
@allow("redundant-refinement", reason = "ドキュメント目的で保持")
type Always is Int{ true };

@deny("todo-in-code")
public fn release_critical() { … }

@warn("deprecated-syntax")
fn experimental() { … }
```

重複がある場合は最も具体的（ソーススパンが最小）な抑制が優先されます。ソース内属性は常に `[lint.severity]` および CLI フラグより優先されます。**[リファレンス → リント設定 → 優先順位スタック](/ja/docs/reference/lint-configuration#precedence-stack)**を参照してください。

## Diakrisis Part B アドバイザリ属性 {#diakrisis-part-b-advisory-attributes}

これらの属性は、関数／定理／型に Diakrisis 基礎軸に沿ったアノテーションを付与します。これらは*アドバイザリ（助言的）*なものであり、コンパイラはこれらに基づいてディスパッチを行いません。代わりに `core/meta/diakrisis_attrs.vr` 内のメタ関数によって検証され、文法を肥大化させることなく下流ツール（監査、IDE、将来の検証ラダー）へ引き渡されます。

| 属性 | 適用対象 | 意味 |
|-----------|---------|-----------|
| `@effect(<kind>)` | fn, theorem | 計算エフェクト分類子。種別: `pure` \| `io` \| `state` \| `async` \| `exception`（エイリアス `exn`）\| `nondet`（エイリアス `non_det`）\| `quantum`。 |
| `@infinity_category(<level>)` | type | (∞,∞)-圏論的レベル。レベル: 整数 \| `omega` \| `omega_omega`。 |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-不動点座標 + 有限深さ近似予算（定理 141.T）。 |
| `@ludic_design` | type, value | 値をルディクス設計（遅延評価される証明木）としてマークする。 |
| `@cut_elimination[(bound = <int>)]` | fn, theorem | カット除去ステップ上限。デフォルト 1000。 |

例:

```verum
// IO を実行する関数として分類。
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

// (∞, 1)-圏の型マーカー（Lurie HTT レベル）。
@infinity_category(omega)
public type Topos is { ... };

// 深さ 32 の打ち切りを持つオートポイエーシス再帰計算。
@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

// デフォルトのカット除去上限（1000）を持つルディクス証明設計。
@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

// 予算の厳しい CI 向けに明示的に低い上限を設定。
@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

**アーキテクチャ上の注記**: これらの属性はアドバイザリマーカーであり、コンパイラディスパッチのプリミティブではありません。「*型付き属性はコンパイラ内部ディスパッチ用に予約される*」という原則に従い、メタシステム内に配置されています。検証処理はメタ関数 `parse_effect_attr`、`parse_infinity_category`、`parse_autopoietic`、`parse_ludic_design`、`parse_cut_elimination`（すべて `core/meta/diakrisis_attrs.vr` 内）に置かれています。

### アドバイザリ属性の読み取り {#reading-advisory-attributes}

名前とソーススパンは `Attribute.name()` および `Attribute.span()` を通じて読み取ります。`first_arg()` と `get_arg(index)` はソース順で引数を借用します。引数が存在しない場合、負のインデックスの場合、または末尾を超えたインデックスの場合は `Maybe.None` を返します。`AttributeArg.is_named()` は名前付き引数と位置引数を区別します。`has_name(name)`、`as_ident()`、`as_string()`、`as_int()` は引数の実際の名前と値の種別をチェックします。

`get_named_arg(name)` は最初に一致した引数を借用します。`named_args()` と `positional_args()` はそれぞれ、重複を含めて一致するエントリの順序を保持します。`as_key_values()` は所有された名前と借用された値を返します。属性がスコープを抜けた後も完全なキーと値のペアを保持するには、`into_key_values()` で所有権を消費します。どちらの操作も重複した名前を保持し、位置エントリを省略します。

`as_ident_list()` は、位置引数および名前付き引数の識別子値をソース順でコピーします。繰り返された識別子はその位置を保持します。文字列リテラルと数値はスキップされます。返された名前は属性がスコープを抜けた後も利用可能です。

アドバイザリパーサは渡されたソーススパンを保持します。たとえば、`parse_effect_attr` に識別子 `ExN` を渡すと正規の種別 `DiakrisisEffectKind.Exception` が得られます。同じスペルの文字列リテラルを渡すと `Maybe.None` になります。検証済みの値は属性に応じて `kind()`、`level()`、`epsilon()` と `depth()`、または `bound()` で読み取ります。

## カスタム属性 {#custom-attributes}

`@meta_macro` を通じてユーザー定義できます（**[言語 → メタプログラミング](/ja/docs/language/meta/overview)**を参照）。

上記の Diakrisis Part B アドバイザリ属性自体もこの同じメタマクロ基盤を通じて実装されており、ユーザーはコンパイラを変更することなく兄弟メタモジュール内に独自の分類子を追加できます。

## 関連項目 {#see-also}

- **[言語 → 属性](/ja/docs/language/attributes)** — 利用者向けガイド。
- **[言語 → メタプログラミング](/ja/docs/language/meta/overview)** — 独自属性の作成方法。
- **[リファレンス → 文法](/ja/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — 属性の完全な分類（コンパイラ内部 vs メタシステム）。
