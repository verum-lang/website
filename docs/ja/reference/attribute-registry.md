---
sidebar_position: 4
title: "属性レジストリ"
description: "Verum の宣言属性、有効な対象、引数、および検証ルールの完全なリファレンス。"
locale: "ja"
canonicalId: "reference/attribute-registry"
canonicalSha256: "f23ee3426830ea74"
slug: "/ja/docs/reference/attribute-registry"
---

# 属性レジストリ {#attribute-registry}

すべての標準宣言属性を目的別に整理して示します。各表には属性の綴り、有効な対象、およびセマンティクスを記載しています。

宣言属性はパーサーの属性バリデータ（`crates/verum_fast_parser/src/attr_validation.rs`）および標準属性レジストリ（`crates/verum_types/src/attr/standard.rs`）によって検証されます。`standard.rs` に含まれるすべての属性は、コンパイラが消費する仕様属性および `@builtin_*` プレフィックスとともに `attr_validation.rs` によって認識されます。

:::caution{title="属性検証コードと未登録の属性名"}

パーサーのバリデータは宣言属性に対して 4 種類の診断コードを出力します。

| コード | 意味 |
|--------|------|
| `W0400` | 未知の属性（デフォルトモードでは no-op の警告として受理されます）。 |
| `W0401` | 有効な属性がサポート対象外の対象に配置されています（例: フィールドへの `@inline`、関数への `@value`）。 |
| `W0402` | 単一の項目上に競合する属性ペアがあります（`@cold` + `@hot`、`@cold` + `@inline`、`@likely` + `@unlikely`、`@vectorize` + `@no_vectorize`、`@unroll` + `@no_unroll`）、または厳格モード（`allow_unknown = false`）で未知の属性が拒否されました。 |
| `W0403` | 繰り返し不可の属性が重複しています（`@inline`、`@cold`、`@hot`、`@repr`、`@derive`、`@verify`、`@specialize`、`@align`、`@packed`、`@optimize`、`@test`、`@bench`、`@ignore`、`@profile`、`@feature`）。 |

さらに、関数に対する `@repr` はパイプラインの対象検証（`crates/verum_compiler/src/pipeline/phases_orchestration.rs::diagnose_attribute_targets`、`phase_type_check` から呼び出されます）で無条件にコンパイルエラーとして拒否されます。

**現在未登録の属性（`W0400` を出力）:** 以下の名前は設計レベルの注釈または未サポートの注釈として文書化されており、`attr_validation.rs` には登録**されていません**。

- `@cap` — 組み込みの認可注釈としては未サポートです（[ケイパビリティ](/ja/docs/stdlib/security/capabilities)を参照）。
- `@fuzz` — VCS ファズハーネス用注釈（コンパイラの属性テーブルには含まれません）。
- `@requires_runtime` — 未登録のランタイム機能依存マーカー（未実装、ソース内で `W0400` を出力）。
- `@tactic` — 証明タクティクは属性ではなくタクティク構文で宣言されます。
- `@vbc_direct_lowering` — 内部的なローワリングマーカーであり、登録されたソース属性ではありません。

**Verum の命名規則:** Verum ではマクロを `meta fn`、`meta name(...) { ... }`、`@derive_macro("Name")`、`@tagged_literal("tag")`、`@interpolation_handler("name")` で宣言します。これらはすべて登録されています。正規の綴りである `@noreturn`、`@offset(N)`、`@ignore` を使用してください。

:::

## クイックスタート {#quick-start}

属性レジストリで検証される `@derive(Clone, PartialEq, Eq)`、`@repr(C)`、および `@inline(always)` を、レコード型とヘルパー関数に組み合わせて使用します:

```verum
@derive(Clone, PartialEq, Eq)
@repr(C)
type EndpointId is {
    zone: UInt16,
    node: UInt16,
};

@inline(always)
fn is_primary(ep: &EndpointId) -> Bool {
    ep.node == 0_u16
}

fn main() {
    let ep = EndpointId { zone: 1_u16, node: 0_u16 };
    assert(ep == ep.clone());
    assert(is_primary(&ep));
    print(f"attr-registry ok: {ep.zone}#{ep.node}");
}
```

## Derive {#derive}

| 属性 | 対象 | 結果 |
| --- | --- | --- |
| `@derive(Clone)` | 公称値型 | 各構成要素の宣言された演算を用いて値を再構築します。 |
| `@clone(copy)` | `Clone` を導出する型の名前付きフィールド | 格納された値をそのままコピーします。キャリア型に `Copy` を要求し、フィールドに宣言された篩を保持します。 |
| `@derive(PartialEq)` | 公称値型 | フィールドの実装を用いて構造的比較を生成します。 |
| `@derive(Eq)` | 公称値型 | 構造的比較を生成し、各構成要素に `Eq` を要求します。 |
| `@derive(Hash)` | 公称値型 | フィールドおよび直和型のアクティブな判別子をハッシュ化します。 |
| `@derive(Ord)` | 非空のプロジェクトレコード | 辞書順比較を生成します。標準ライブラリは `Ord` に対するブランケット実装を通じて `PartialOrd` を提供します。 |
| `@derive(Default)` | 非空のプロジェクトレコード | フィールド型のデフォルト値からレコードを構築します。 |

プロジェクト内で未サポートの derive を使用すると `W0507` が出力されます。`Copy`、シリアライズ、表示、またはビルダーを必要とする型では、ツール登録済みの derive ジェネレータで構築する場合を除き、対応するコントラクトの明示的な実装が必要です。[導出されたプロトコル実装](/ja/docs/language/meta/derives)を参照してください。

## レイアウト {#layout}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@repr(C)` | type | C 互換レイアウト（フィールドの並べ替えなし） |
| `@repr(transparent)` | type（単一フィールド） | 内部フィールドと同一のレイアウト |
| `@repr(align(N))` | type | アライメントを `N` バイトに強制 |
| `@repr(packed)` | type | フィールド間のパディングを除去 |
| `@repr(UInt8)`, `@repr(UInt16)`, `@repr(UInt32)`, `@repr(UInt64)` | 直和型 | 判別子のビット幅を選択（符号付き `Int8`..`Int64`、`Byte`、`USize`/`ISize`、および `u8`..`u64` のような小文字エイリアスも受理されます） |
| `@align(N)` | type, field | アライメントを `N` バイトに強制 |
| `@packed` | type | フィールド間のパディングを除去（`@bitfield` と競合） |
| `@bitfield` | type | パックされたビットフィールドコンテナを宣言（`@repr` および `@packed` と競合） |
| `@bits(N)` | field | `@bitfield` 型内のフィールドのビット幅 `N` を指定 |
| `@offset(N)` | field | スパースな `@bitfield` レイアウトで明示的なビットオフセット `N` を指定 |
| `@endian(big \| little \| native)` | type, field | マルチバイトビットフィールドおよびシリアライズ時のバイトオーダーを指定 |
| `@register_block` | type | メモリマップドハードウェアレジスタブロックとしてマーク |
| `@used` | static, const | シンボルのデッドコード削除を抑止 |

[型レイアウトクエリ](/ja/docs/language/type-properties)は、すべてのバリアントにデータを持つ直和型について、単一の符号なし 8 ビット・16 ビット・32 ビット表現に対するサイズとアライメントを導出できます。最初のフィールドは次の 8 バイト境界から開始されます。

## 検証 {#verification}

`@verify` 属性は**意味的戦略**を受け取ります。基盤となるソルバ（単一アダプタ、ポートフォリオなど）はケイパビリティルーターによって選択される実装詳細です。戦略は厳密に単調な ν-順序数の階段上に配置されます。階段全体とその操作的意味論については **[検証 → 段階的検証](../verification/gradual-verification.md)** を参照してください。

文法で受理される完全な一覧は次のとおりです。

| 属性 | 対象 | ν-順序数 | セマンティクス |
|------|------|:--------:|--------------|
| `@verify(runtime)` | fn, type | 0 | 実行時アサーション検査のみ。形式的証明は行わない |
| `@verify(static)` | fn, type | 1 | 静的型レベル検証のみ |
| `@verify(fast)` | fn, type | 2 | 高速検証向けに最適化（タイムアウトを短縮したケイパビリティルーター）。困難なゴールでは完全性を犠牲にする場合がある |
| `@verify(complexity_typed)` | fn, type | < ω (n) | 有界算術検証（V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀）。多項式時間、CI 予算 ≤ 30 秒。暗号プロトコル、リアルタイム、組み込み用途向け |
| `@verify(formal)` | fn, type | ω | デフォルト戦略による完全な SMT 検証（本番環境での推奨デフォルト） |
| `@verify(proof)` | fn, type | ω + 1 | ユーザー指定のタクティクブロック。カーネルが再検査を行う。SMT を優越し帰納法を受理する。定理・基礎補題向け |
| `@verify(thorough)` | fn, type | ω · 2 | 最大の完全性。延長タイムアウト付きポートフォリオ競争。`decreases` / `invariant` / `frame` が必須 |
| `@verify(reliable)` | fn, type | ω · 2 + 1 | `thorough` + ソルバ間合意: 2 つの独立したソルバアダプタがいずれも UNSAT を返す必要があり、不一致の場合は UNKNOWN となる |
| `@verify(certified)` | fn, type | ω · 2 + 2 | `reliable` + 証明書の具体化、カーネル再検査、マルチフォーマット出力 — `.verum-cert` 出力（Coq / Lean / Dedukti / Metamath）に必須 |
| `@verify(coherent_static)` | fn, type | ω · 2 + 3 | 弱操作的整合性 — α-証明書 + 記号的 ε-主張。`\|P\|·\|φ\|` に対して多項式時間、CI ≤ 60 秒 |
| `@verify(coherent_runtime)` | fn, type | ω · 2 + 4 | ハイブリッド操作的整合性 — α-証明書 + 実行時 ε-モニタ。トレース有界、CI ≤ 5 分 |
| `@verify(coherent)` | fn, type | ω · 2 + 5 | 厳密な操作的整合性 — α/ε 双方向検査。単一指数時間、CI ≤ 30 分。完全な操作的整合性を要する安全性重視コード向け |
| `@verify(synthesize)` | fn, type | ≤ ω · 3 + 1 | 合成モード — 仕様を検査するのではなく、仕様を満たす項を生成する。ケイパビリティルーターが合成対応アダプタ（SyGuS ベース）へディスパッチする |
| `@framework(name, "citation")` | axiom, theorem, lemma | — | 外部フレームワークから借用した信頼公理として文をマークする。`verum audit --framework-axioms` によって検出される |
| `@framework_translate(src, dst, "citation")` | axiom, theorem, lemma | — | フレームワーク間変換ブリッジの引用 |

複数の戦略を連鎖させ（`@verify([proof, static, runtime])`）、検証の*フォールバックチェーン*を表現できます。最初に成功した戦略が採用され、後続の戦略は先行する戦略で解消できなかった義務に対するセーフティネットとして機能します。チェーンは左から最も信頼性の高い順に記述します。カーネル側の戦略階段は厳密な単調性を強制するため、`@verify([runtime, proof])` は不正なチェーンとして拒否されます。

## 安全性 {#safety}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@trusted` | fn | unsafe 操作を含むにもかかわらず安全性が検証済みとして関数をマーク（監査追跡対象） |
| `@unsafe_fn` | fn | unsafe コンテキストを要求する関数としてマーク |
| `@must_use` / `@must_use("msg")` | fn, type | 戻り値が未使用の場合に警告 |
| `@must_consume` | type | `type linear` のエイリアス — 値は厳密に 1 回だけ消費される必要がある |
| `@must_handle` | type | 呼び出し側が処理しなければならないエラー／結果型 |
| `@noescape` | param | マネージドな仮引数借用を同期呼び出し内に制限 |
| `@unreachable` | match arm, expr | このコードパスが到達不能であることを明示 |
| `@pure` | fn | 副作用がないことを表明する属性エイリアス（`pure fn` 修飾子の使用を推奨） |
| `@deterministic_fp` | fn | ビット単位で再現可能な浮動小数点セマンティクス。丸めモードを最近接偶数丸めに固定し、FMA 短縮を禁止し、libm 呼び出しを `core.math.ieee754_deterministic` に制限する。デフォルトでは非決定的呼び出し先に対して警告を出す |
| `@deterministic_fp(strict)` | fn | 厳格モード: 非決定的 FP な呼び出し先へのあらゆる呼び出しを警告ではなくコンパイル時エラーとする |
| `@constant_time` | fn | 暗号コードパスを定数時間としてマーク |

注: 純粋関数の指定には `@pure` ではなく、関数シグネチャにおける **`pure fn`** キーワード修飾子（`verum_types::computational_properties` によりコンパイル時にゼロ実行時オーバーヘッドで追跡される）を正規に使用します。**[言語 → 属性](/ja/docs/language/attributes)** を参照してください。

## プログラム抽出 {#program-extraction}

`@extract*` 属性は、構成的証明や定理を `verum extract` による**プログラム抽出**の対象としてマークします。出力ファイルには選択されたターゲット言語における関数の*計算内容*が含まれます。これは外部証明器による再検査用の*証明証明書*を出力する `verum export` とは異なります。

### 引数文法 {#argument-grammar}

```text
extract_attr_call    = "(" extract_args? ")"
extract_args         = ( extract_target | realize_kwarg )
                     | extract_target "," realize_kwarg
extract_target       = "verum" | "ocaml" | "lean" | "coq"
realize_kwarg        = "realize" "=" string_literal
```

`realize=` キーワード引数は本体合成パスを短絡します。エミッタは指定されたネイティブ関数へ委譲する薄いラッパーを生成します。これにより、検証済みの表層シグネチャを保持したまま、抽出されたスキャフォールドを手書きのランタイムプリミティブ（暗号スタブ、組み込みラッパー、外部システムコール）にバインドできます。

### 属性一覧 {#attribute-table}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@extract` | fn, theorem, lemma, corollary | デフォルトターゲット（`verum`）で実行可能なプログラムとして抽出 |
| `@extract(<target>)` | 同上 | `verum` \| `ocaml` \| `lean` \| `coq` へ抽出 |
| `@extract(realize="fn")` | 同上 | 合成する代わりに検証済み表層をネイティブ関数 `fn` へバインド（デフォルトターゲット = `verum`） |
| `@extract(<target>, realize="fn")` | 同上 | 明示的ターゲットとネイティブバインディングの併用 |
| `@extract_witness` | theorem | 構成的存在証明から存在証人のみを出力。証明義務は Verum の検証階段で解消され、再出力されない |
| `@extract_witness(<target>)` | theorem | 同上（明示的ターゲット指定） |
| `@extract_witness(realize="fn")` | theorem | ネイティブ関数への証人バインディング |
| `@extract_witness(<target>, realize="fn")` | theorem | 完全な組み合わせ |
| `@extract_contract` | 篩型付き fn | 抽出後のコードで篩を実行時契約検査として保持 |
| `@extract_contract(<target>)` | 同上 | 明示的ターゲット指定付き |
| `@extract_contract(realize="fn")` | 同上 | ネイティブプリミティブにバインドされた契約ラッパー |
| `@extract_contract(<target>, realize="fn")` | 同上 | 完全な組み合わせ |

単一の宣言に複数の `@extract*` 属性を付与でき、それぞれが対応するターゲットのディレクトリに別個のファイルとして出力されます。

### 出力パス {#output-paths}

`verum extract` は（宣言, ターゲット）の組ごとに 1 ファイルを書き出します。

| ターゲット | パス | 再検査ツール |
|------------|------|--------------|
| `verum` | `extracted/<name>.vr` | `verum check` |
| `ocaml` | `extracted/<name>.ml` | `dune build` / OCaml 5.x |
| `lean`  | `extracted/<name>.lean` | `lake build` / Lean 4 |
| `coq`   | `extracted/<name>.v` | `coqc` / Coq 8.x |

親ディレクトリは `verum extract --output <dir>` で上書きできます。

### 例 {#examples}

```verum
// デフォルトの Verum 抽出 — `verum check` で再検査可能。
@extract
public theorem add_comm(a: Int, b: Int) -> Int { a + b }

// 本体を含む OCaml 抽出。
@extract(ocaml)
public fn double(n: Int) -> Int { n + n }

// 証人のみの抽出（Coq）。
@extract_witness(coq)
public theorem isqrt(n: Int { n >= 0 }) -> Int
    ensures result * result <= n
{ ... }

// FFI 境界を跨ぐ契約保持抽出。
@extract_contract(ocaml)
public fn safe_divide(a: Int, b: Int { b != 0 }) -> Int { a / b }

// 検証済み仕様をランタイム組み込みラッパーへバインド。
@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519(scalar: [Byte; 32], u: [Byte; 32]) -> [Byte; 32] { ... }

// Coq ターゲット + ネイティブバインディングの併用。
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }

// 単一の検証済み定義のマルチターゲット展開。
@extract(verum)
@extract(coq)
@extract(lean)
public theorem div_uniqueness(
    a: Int,
    b: Int { b != 0 }
) -> Int { a / b }
```

カバレッジマトリクス、監査証跡、よくある落とし穴、ビルドパイプライン統合を含む完全なガイドについては **[検証 → プログラム抽出](/ja/docs/verification/program-extraction)** を参照してください。

プロジェクト全体のデフォルト設定とモジュール単位の上書き設定は `verum.toml` の `[verify]` セクションにあります。**[リファレンス → verum.toml](/ja/docs/reference/verum-toml#verify-formal-verification)** を参照してください。

## FFI とプラットフォーム {#ffi-and-platform}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@extern("C")` | fn, extern block | C リンケージ |
| `@extern("C", calling_convention = "X")` | fn | 呼び出し規約を上書き |
| `@export` / `@export("C")` | fn | FFI 向けにシンボルをエクスポート |
| `@import(from = "lib", name = "sym")` | fn | 外部シンボルをインポート |
| `@link(name = "lib", kind = static \| dylib)` | module | 外部ライブラリをリンク |
| `@calling_convention(C \| stdcall \| ...)` | fn | 関数の呼び出し規約を指定 |
| `@no_mangle` | fn, static | リンク用にシンボル名を保持 |
| `@link_name("name")` | fn | リンカシンボル名を上書き |
| `@link_section("name")` | fn | 指定名の ELF / Mach-O / PE セクションにシンボルを配置 |
| `@ownership(transfer_to = "ptr")` / `@ownership(transfer_from = "ptr")` | ffi item | 境界での所有権移転 |
| `@ownership(borrow)` / `@ownership(shared)` | ffi item | 境界を跨ぐ借用または共有所有権 |
| `@console` | `fn main` | Windows PE `/SUBSYSTEM:CONSOLE`（デフォルト。非 Windows では無視） |
| `@gui` | `fn main` | Windows PE `/SUBSYSTEM:WINDOWS`（コンソールウィンドウなし。非 Windows では無視） |

## ターゲット、ディスパッチ、および並行性 {#target-dispatch-and-concurrency}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@device(cpu)` | fn | CPU 上で実行（デフォルト） |
| `@device(gpu)` | fn | GPU ローワリング経由で実行 |
| `@kernel` | fn | カーネル起動セマンティクスを持つ GPU カーネルとしてマーク |
| `@differentiable(wrt = "x, y", mode = ...)` | fn | 自動微分を有効化（実験的） |
| `@thread_local` | static, const | スレッドローカル記憶域 |
| `@lock_level(level = N)` | type | デッドロック防止用のロック順序レベルを宣言 |
| `@deadlock_detection(enabled = ..., timeout = ...)` | fn, module | 実行時デッドロック検出を有効化 |
| `@naked` | fn | 関数のプロローグとエピローグを省略（アセンブリトランポリン専用） |
| `@interrupt` | fn | 割り込みハンドラとしてマーク |
| `@intrinsic("name")` | fn | 宣言をコンパイラ提供の VBC（Verum バイトコード）組み込み命令にバインド |

## 最適化 {#optimisation}

### インライン化 {#inlining}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@inline` | fn | インライン化を提案（コンパイラが判断 — `@inline(suggest)` と等価） |
| `@inline(always)` | fn | すべての呼び出し箇所でインライン化を強制 |
| `@inline(never)` | fn | インライン化を禁止（コールドなエラーパス向け） |
| `@inline(release)` | fn | リリースビルドでのみインライン化。デバッグビルドでは `suggest` として扱う |
| `@hot` | fn | ホットパスとしてマークし、最適化／レイアウトを優先（`@cold` と競合） |
| `@cold` | fn | コールドパスとしてマークし、最適化の優先度を低下（`@hot` および `@inline` と競合） |
| `@likely` | expr, match arm | 分岐予測ヒント — 分岐成立側を高確率と指定（`@unlikely` と競合） |
| `@unlikely` | expr, match arm | 分岐予測ヒント — 分岐不成立側を高確率と指定（`@likely` と競合） |

### ループとベクトル化 {#loops-vectorisation}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@unroll(N)` | loop | ループを `N` 回展開（`@no_unroll` と競合） |
| `@unroll(full)` | loop | ループを完全に展開 |
| `@no_unroll` | loop | ループ展開を抑止（`@unroll` と競合） |
| `@vectorize` | loop, fn | 自動ベクトル化を有効化（デフォルト — `@vectorize(auto)` と等価） |
| `@vectorize(force)` | loop, fn | ベクトル化を強制。ループをベクトル化できない場合は診断メッセージを出力 |
| `@vectorize(width: N)` | loop, fn | オプションの SIMD 幅ヒント（例: 4、8、16）。モードとは直交 |
| `@simd` / `@simd(prefer)` / `@simd(never)` | loop, fn | `@vectorize` に対する SIMD ベクトル化エイリアス |
| `@no_vectorize` | loop, fn | ベクトル化を完全に無効化（`@vectorize` と競合） |
| `@no_alias` | loop, fn, param | ポインタ同士がエイリアスしないことを表明 |
| `@ivdep` | loop | 反復間のデータ依存関係がないことを表明 |
| `@parallel` | loop | 並列ループ実行の対象としてマーク |
| `@reduce(op)` | loop | リダクション演算子を宣言（`add`、`multiply`、`min`、`max`、`bitand`、`bitor`、`bitxor`、`and`、`or`、または対応する演算子トークン） |
| `@prefetch(access = read \| write, locality = N)` | stmt, expr | キャッシュプリフェッチのヒント。`locality` は 0–3（0 = ストリーミング、3 = 高い時間的局所性） |
| `@assume(expr)` | stmt, expr | 最適化の前提述語を供給 |
| `@access_pattern(sequential \| random \| streaming)` | field, expr | レイアウト／プリフェッチ最適化のためのアクセスパターンを宣言 |

### コード生成 {#code-generation}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@optimize(none \| size \| speed \| balanced)` | fn, module | 最適化レベルを上書き |
| `@multiversion` | fn | CPU 機能ディスパッチ用に複数バージョンを生成 |
| `@cpu_dispatch(features)` | fn | ターゲット機能ごとのディスパッチテーブル |
| `@target_cpu("name")` | fn, module | 特定の CPU をターゲット指定（例: `"native"`、`"znver3"`、`"apple-m1"`） |
| `@target_feature("+f1,-f2")` | fn | 特定の CPU 機能を有効化または無効化 |
| `@black_box` | expr | ベンチマーク値に対する定数畳み込みを防ぐ最適化バリア |
| `@optimize_barrier` | stmt | 文を跨いだコンパイラの命令並べ替えを抑止 |
| `@const_eval` / `@const_fold` / `@const_prop` | fn | コンパイル時の評価／畳み込み／伝播を強制 |
| `@deterministic_fp` / `@deterministic_fp(strict)` | fn | ビット単位で再現可能な浮動小数点セマンティクス — [安全性](#safety)を参照 |

### LTO とリンケージ {#lto-linkage}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@no_lto` | fn, module | リンク時最適化（LTO）から除外 |
| `@lto(always)` | fn, module | デバッグビルドでも LTO を強制 |
| `@lto(thin)` | fn, module | この単位に対して Thin LTO を使用 |
| `@visibility(hidden \| default \| protected)` | fn | シンボルの可視性 |
| `@linkage(external \| internal \| private \| weak \| linkonce \| linkonce_odr \| common \| available_externally)` | fn | きめ細かいリンケージ指定（`weak` / `linkonce*` / `common` は重複をマージ） |
| `@weak` | fn | `@linkage(weak)` の短縮形 |
| `@noreturn` | fn | 関数が制御を返さないことを示す（パニック、アボート、または無限ループ） |
| `@section("name")` | fn | 指定名のリンカセクションにシンボルを配置 |

### PGO（プロファイルガイド最適化）とモジュール制御 {#pgo-profile-guided-optimisation-and-module-control}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@profile(application \| systems \| research)` | module | モジュールの言語プロファイルを宣言 |
| `@feature(enable: ["..."])` | module | モジュールでオプトインの言語機能を有効化 |
| `@no_implicit_prelude` | module | 暗黙のプレリュードインポートを無効化 |
| `@frequency(N)` | fn | PGO データが利用できない場合に手動で指定する 1 秒あたりの想定呼び出し回数 |
| `@branch_probability(P)` | expr, match arm | 手動で指定する分岐成立確率（`0.0`–`1.0`） |

### Tier 規律 {#tier-discipline}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@llvm_only` / `@llvm_only(reason = "...")` | fn | Tier 0 VBC（Verum バイトコード）インタプリタでは実行できない関数。`--tier=interpret` はこれに到達する呼び出しを拒否する |
| `@vbc_direct_lowering` | fn (intrinsic) | 未登録の内部マーカー（ユーザー向け属性ではなく、ソース内で `W0400` を出力） |
| `@requires_runtime` | fn | 未登録のマーカー（未実装、ソース内で `W0400` を出力） |

## テスト {#testing}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@test` | fn (no args) | ユニットテストとして登録。パニックせずに返った場合（かつその場合に限り）成功 |
| `@property` | fn (typed params) | プロパティベーステスト — ハーネスがランダム入力（デフォルト 256 回）を与え、失敗時に縮約（shrink）する。**[ツール → プロパティテスト](/ja/docs/tooling/property-testing)** を参照。 |
| `@property(runs = N)` | fn | プロパティ単位の反復回数を上書き（正の整数）。 |
| `@property(seed = 0x…)` | fn | CI や再現用に単一の決定論的シードを固定。 |
| `@test_case(args…)` | fn (positional params) | テストをパラメータ化。属性を繰り返し付与すると、`Int`、`Bool`、`Text`、`Float` リテラルを受け取る個別のテストケースに展開される。 |
| `@ignore` / `@ignore("reason")` | fn | 通常実行ではスキップ。`--include-ignored` または `--ignored` で再有効化。 |
| `@should_panic` / `@should_panic(expected = "...")` | fn | パニックした場合のみテスト成功（オプションでメッセージの部分文字列一致を指定可能）。 |
| `@bench` / `@bench(group)` | fn | ベンチマークとして登録 — **[ツール → ベンチマーク](/ja/docs/tooling/testing#benchmarking)** を参照。 |
| `@fuzz` | fn | VCS ファズハーネス用マーカー（パーサーのバリデータには未登録、`W0400` を出力）。 |

## 条件付きコンパイル {#conditional-compilation}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@cfg(feature = "X")` | any | 機能 `X` が有効な場合に組み込む |
| `@cfg(target_os = "X")` | any | ターゲット OS ガード（`"linux"`、`"macos"`、`"windows"`、…） |
| `@cfg(target_arch = "X")` | any | ターゲットアーキテクチャガード（`"x86_64"`、`"aarch64"`、…） |
| `@cfg(debug_assertions)` / `@cfg(debug)` / `@cfg(test)` | any | デバッグビルドまたはテストビルドのガード |
| `@cfg(not(X))`, `@cfg(any(...))`, `@cfg(all(...))` | any | ブール述語コンビネータ |

## 引数、シリアライズ、および検証 {#parameters-serialization-and-validation}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@unused` | param, field, item | 未使用警告を抑止 |
| `@must_use` | fn, type | 結果が破棄された場合に警告 |
| `@validate(min_length = N, max_length = N, min = X, max = Y)` | type, field | バリデーション制約 |
| `@range(min = X, max = Y)` | field | 数値範囲制約 |
| `@length(min = N, max = N, exact = N)` | field | テキストまたはコレクションの長さ制約 |
| `@pattern("regex")` | field | 正規表現制約 |
| `@custom(validator_path)` | type, field | カスタムバリデータ関数 |
| `@serialize(rename = "...", as = ..., with = path)` | type, field, variant | シリアライズをカスタマイズ |
| `@deserialize(rename = "...", default = ..., with = path)` | type, field | デシリアライズをカスタマイズ |
| `@skip_serialize` | field | シリアライズからフィールドを除外 |
| `@skip_deserialize` | field | デシリアライズからフィールドを除外 |
| `@rename(name = "...")` | field, variant | シリアライズ時の代替名 |
| `@flatten` | field | シリアライズ時にネストしたフィールドをインライン展開 |
| `@default` / `@default(expr)` | field, variant | デシリアライズ時に欠落している場合のデフォルト値 |
| `@flag("-x")` / `@positional` | field | `ShellRender` コマンドライン引数マーカー |

## メタシステム登録 {#meta-system-registration}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@derive_macro("Name")` | `meta fn` | カスタム derive マクロハンドラを登録 |
| `@tagged_literal("tag")` | `meta fn` | コンパイル時タグ付きリテラルハンドラを登録（`tag#"..."`） |
| `@interpolation_handler("name")` | `meta fn` | 安全な文字列補間ハンドラを登録（`name"..."`） |
| `@const_eval` | fn | コンパイル時評価を強制 |
| `@llvm_only` | fn | VBC インタプリタでは実行不可 |

## ドキュメンテーション {#documentation}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@doc("...")` | any (repeatable) | ドキュメントコメント（`///` は `@doc` に脱糖される） |
| `@deprecated(since = "...", use = "...", reason = "...")` | any | 項目を非推奨としてマーク |
| `@experimental` | any | API を実験的／不安定としてマーク |
| `@todo` / `@todo("...")` | any (repeatable) | 未完成の実装をマーク |

## プロトコルおよびその他 {#protocols-and-miscellaneous}

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@std` / `@std(Group)` | fn | 標準コンテキストの自動プロビジョニング |
| `@specialize` / `@specialize(negative = ..., rank = N)` | impl | プロトコル実装の特殊化 |
| `@marker` | protocol | プロトコルをマーカープロトコル（メソッドなし）としてマーク |
| `@auto` | protocol | 条件を満たす型に対してプロトコルを自動実装 |
| `@sealed` | protocol, type | 外部からの実装や拡張を禁止 |
| `@prototype` | fn, module | 高速プロトタイピング向けに緩和された型推論を有効化 |
| `@internal` | any | 内部専用（生成ドキュメントから除外） |
| `@universe_poly` | fn, type | 宣言を宇宙多相（universe-polymorphic）としてマーク |
| `@sync_cleanup` | type | 同期クリーンアップセマンティクス |
| `@cap(name = "X", domain = "Y")` | fn | 未登録／組み込み認可注釈としては未サポート。[ケイパビリティの制限事項](/ja/docs/stdlib/security/capabilities)を参照。 |

## リント抑制／昇格 {#lint-suppression-promotion}

`verum lint` 用のソース内重要度上書きです。第 1 引数はルール名（`[lint.severity]` のキーと一致）で、`reason = "..."` は省略可能ですが指定が推奨されます。

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@allow("rule", reason = "...")` | any (repeatable) | 項目のスパン内で指定ルールの診断を抑制 |
| `@deny("rule")` | any (repeatable) | 項目のスパン内で指定ルールを **error** に強制 |
| `@warn("rule")` | any (repeatable) | 指定ルールを **warning** に強制 |

例:

```verum
@allow("redundant-refinement", reason = "kept for documentation")
type Always is Int{ self >= 0 || self < 0 };

@deny("todo-in-code")
public fn release_critical() { ... }

@warn("deprecated-syntax")
fn experimental() { ... }
```

重複がある場合は最も具体的（ソーススパンが最小）な抑制が優先されます。ソース内属性は常に `[lint.severity]` および CLI フラグより優先されます。**[リファレンス → リント設定 → 優先順位スタック](/ja/docs/reference/lint-configuration#precedence-stack)** を参照してください。

## Diakrisis アドバイザリ属性 {#diakrisis-advisory-attributes}

これらの属性は Diakrisis の基礎軸に沿って関数、定理、および型に注釈を付けます。これらは*アドバイザリ*であり、コンパイラはハードコードされたディスパッチを行わずにこれらを受理し、意味解析は `core/meta/diakrisis_attrs.vr` に配置されているため、下流のツール（監査、IDE、検証階段）が検査できます。

ここでの `@effect(<kind>)` は Diakrisis のアドバイザリ分類子であり、Verum が推論する**計算特性**（`Pure`、`IO`、`Async`、`Fallible`、`Mutates`）および実行時**コンテキスト**（`using [...]`）とは別個である点に注意してください。

| 属性 | 対象 | セマンティクス |
|------|------|--------------|
| `@effect(<kind>)` | fn, theorem | Diakrisis アドバイザリ分類子。種別: `pure` \| `io` \| `state` \| `async` \| `exception`（エイリアス `exn`） \| `nondet`（エイリアス `non_det`） \| `quantum`。 |
| `@infinity_category(<level>)` | type | (∞,∞)-圏レベル: 整数 \| `omega` \| `omega_omega`。 |
| `@autopoietic(epsilon = <str>, depth = <int>)` | fn | ε-不動点座標 + 有限深さ近似バジェット。 |
| `@ludic_design` | type, value | 値をリュディクスデザイン（遅延評価される証明木）としてマーク。 |
| `@cut_elimination` / `@cut_elimination(bound = <int>)` | fn, theorem | カット除去ステップ上限（デフォルト 1000）。 |

例:

```verum
@effect(io)
public fn read_config() -> Result<Config, Error> { ... }

@infinity_category(omega)
public type Topos is { ... };

@autopoietic(epsilon = "ε_construct", depth = 32)
public fn fold_autonomy(seed: Genome) -> Organism { ... }

@ludic_design
@cut_elimination
public theorem cut_admissible() -> Bool { ... }

@cut_elimination(bound = 100)
public theorem fast_cut() -> Bool { ... }
```

### アドバイザリ属性の読み取り {#reading-advisory-attributes}

`Attribute.name()` と `Attribute.span()` を通じて属性名とソーススパンを読み取ります。`first_arg()` および `get_arg(index)` は引数をソース順で借用します。引数が欠落している場合、負のインデックス、または末尾を超えたインデックスの場合は `Maybe.None` を返します。`AttributeArg.is_named()` は名前付き引数と位置引数を区別します。`has_name(name)`、`as_ident()`、`as_string()`、および `as_int()` は引数の名前と値の種別を検査します。

`get_named_arg(name)` は最初に一致した引数を借用します。`named_args()` および `positional_args()` は重複を含めてソース順を保持します。`as_key_values()` は所有された名前と借用された値を返し、`into_key_values()` は属性を消費して所有されたキーと値のペアを生成します。いずれも重複する名前を保持し、位置引数エントリを省略します。

`as_ident_list()` は位置引数と名前付き引数から識別子値をソース順でコピーし、文字列リテラルや数値はスキップします。

`core.meta.diakrisis_attrs` のアドバイザリパーサー（`parse_effect_attr`、`parse_infinity_category`、`parse_autopoietic`、`parse_ludic_design`、`parse_cut_elimination`）は渡されたソーススパンを保持します。たとえば、`parse_effect_attr` に識別子 `ExN` を渡すと `DiakrisisEffectKind.Exception` が得られ、同じ綴りの文字列リテラルを渡すと `Maybe.None` になります。検証済みの値は `kind()`、`level()`、`epsilon()` と `depth()`、または `bound()` で読み取ります。

## カスタム属性 {#custom-attributes}

ユーザー定義のコンパイル時ハンドラは `meta fn` で記述し、`@derive_macro("Name")`、`@tagged_literal("tag")`、または `@interpolation_handler("name")` で登録します（**[言語 → メタプログラミング](/ja/docs/language/meta/overview)** を参照）。アドバイザリ分類子も `core.meta.diakrisis_attrs` と同様に `core.meta.attribute` を用いて `Attribute` 値から直接解析できます。

## 関連項目 {#see-also}

- **[言語 → 属性](/ja/docs/language/attributes)** — 使用レベルのガイド。
- **[言語 → メタプログラミング](/ja/docs/language/meta/overview)** — メタ関数およびハンドラの記述方法。
- **[リファレンス → メタ関数](/ja/docs/reference/meta-functions)** — 式位置の `@name(...)` 関数。
- **[リファレンス → 文法](/ja/docs/reference/grammar-ebnf#2-2-visibility-and-attributes)** — 属性の文法生成規則。
