---
sidebar_position: 14
title: プログラム抽出
description: "構成的証明を実行可能コード（Verum / OCaml / Lean / Coq）へ Curry-Howard 持ち上げし、realize= によるネイティブバインディングラッパーを生成する機能。"
locale: "ja"
canonicalId: "verification/program-extraction"
canonicalSha256: "2464196067b288f7"
slug: "/ja/docs/verification/program-extraction"
---

# プログラム抽出 {#program-extraction}

`verum extract` はプロジェクト内のすべての `@extract` / `@extract_witness` / `@extract_contract` マーカーを走査し、マークされた各宣言の**計算内容（computational content）**を実行可能なターゲット言語コードとして出力します。これは `verum export`（`typed-ir` と `owl2-fs` をエクスポートし、外部証明支援系証明書形式は終了コード `106` で拒否する。[証明エクスポート](./proof-export.md)を参照）と対をなす操作上の補完機能です。

## クイックスタート {#quick-start}

実行時に証明義務が消去される形式検証済みの純粋関数から、実行可能コードを直接抽出します:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. 理論的基盤 — Curry-Howard 対応 {#1-theoretical-underpinning-the-curry-howard-correspondence}

型理論における*証明*と*プログラム*の根本的な同一視こそが、抽出（Extraction）を可能にする基盤です。

```text
                  論理側                       計算側
      ----------------------------       ------------------------------
      命題                A              型                        A
      A の証明            a : A          型 A の項                 a : A
      含意                A → B          関数型                    A → B
      連言                A ∧ B          積型                      A × B
      選言                A ∨ B          和型                      A + B
      全称限量子          ∀ x:A. P(x)    依存関数             Π x:A. P(x)
      存在限量子          ∃ x:A. P(x)    依存対               Σ x:A. P(x)
      否定                ¬A             ⊥ への関数                A → Empty
      等価性 (HoTT)       a = b          パス型              Path<A>(a,b)
      篩型                {x:A | P(x)}   Bool 上の Sigma      Σ x:A. P(x)
```

したがって `∀x. ∃y. P(x, y)` の証明は、任意の `x` を受け取ると、`y` と `P(x, y)` が成り立つ証拠の両方を返す関数です。*計算内容*とは関数 `λ x → y` そのものであり、それ以外の部分はベリファイアの証拠にすぎません。

`verum extract` は出力ヘッダコメントに抽出種別（`@extract` / `@extract_witness` / `@extract_contract`）をタグ付けし、選択したターゲット向けのスキャフォールドを出力します（現在のエミッタでは、3 つのマーカーはすべて同じ `emit_scaffold` による本体ローワリングを使用しており、`@extract_contract` に対する実行時契約アサーションの合成や `@extract_witness` に対する証明本体の抽出は行いません）。

### 実務上これが重要な理由 {#why-this-matters-in-practice}

- 本番環境にデプロイされるコードは、Verum のベリファイアによって*すでに正しさが証明済み*です。抽出は別個の証明ステップではなく、検証済み項の実行可能サーフェスへの射影です。
- 抽出されたコードは実行時に Verum に依存しません。OCaml / Lean / Coq をコンパイルできる環境、あるいは Verum を直接実行できる任意の環境へ出荷できます。
- バグの潜在領域が*ロワラー（lowerer）*、*ターゲットコンパイラ*、*ランタイム*のみに縮小され、そのいずれも証明 TCB（信頼計算基盤）には含まれません。

## 2. 3 つの抽出モード {#2-the-three-extraction-modes}

| マーカー | 出力されるもの | 主な用途 |
|----------|----------------|----------|
| `@extract` | 宣言本体（ローワリングされた純粋コアまたはスキャフォールド） | 検証済みの事前条件・事後条件を備えた具体的なアルゴリズム |
| `@extract_witness` | 宣言の命題式（ヘッダに `@extract_witness` としてタグ付け） | 構成的存在仕様 |
| `@extract_contract` | ヘッダに `@extract_contract` としてタグ付けされた宣言本体（実行時契約アサーションの合成はまだ出力されません） | 契約保持対象としてマークされた境界宣言 |

各マーカーは以下の引数を取れます。

- 任意の位置引数 **target**: `verum`（デフォルト）、`ocaml`、`lean`、または `coq`。
- 任意のキーワード引数 **`realize="<fn_name>"`**: 本体を合成する代わりに、手書きのネイティブ関数へ委譲します。

単一の宣言に複数の `@extract` マーカーを付与することも可能で、すべてのターゲットが単一のフラットな出力ディレクトリ（`extracted/<decl>.<ext>`）に書き出されます。

### 2.1 `@extract` — 本体全体の抽出 {#2-1-extract-full-body-extraction}

関数や定理が実行可能コードとして意味のある計算内容を持つ場合に使用します。

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

`verum extract` の実行後、`extracted/factorial.vr` には Verum ターゲットのスキャフォールドが出力されます。Verum 以外のターゲット（`ocaml`、`lean`、`coq`）については、`emit_scaffold` は現在、パラメータリストや戻り値型をローワリングせずに 0 引数のユニットスキャフォールド（`let factorial () = …`、`def factorial : Unit := …`、`Definition factorial := … .`）を出力するため、パラメータ付きの宣言を `dune`、`lake`、`coqc` でコンパイルするには事前にパラメータを接続する必要があります。

### 2.2 `@extract_witness` — 証拠のみの抽出 {#2-2-extractwitness-witness-only-extraction}

構成的定理を証拠抽出対象としてマークするために使用します。現在のエミッタでは、`collect_extract_requests` は `proof` 本体から実行可能な証拠（witness）を合成するのではなく、定理の `proposition` 式を `@extract_witness` がタグ付けされた 0 引数のスキャフォールドへとローワリングします:

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

### 2.3 `@extract_contract` — 契約保持抽出 {#2-3-extractcontract-contract-preserving-extraction}

FFI 境界や型付けの弱い境界で篩型を実行時に検査することを意図した宣言をマークします:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

現在のエミッタ（`emit_scaffold`）では、`@extract_contract` はファイルヘッダコメントにマーカー種別を記録し、`@extract` と同じローワリング済み本体スキャフォールドを出力します — 自動的な実行時アサーションの挿入はまだ生成されません。

## 3. ターゲットとターゲットごとの規約 {#3-targets-and-per-target-conventions}

| ターゲット | 拡張子 | コメント | ブロック構文 | モジュール形式 |
|------------|--------|----------|--------------|----------------|
| `verum` | `.vr` | `//` | `{ … }` | `verum check` で再検証 |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

出力先のデフォルトは `<project>/extracted/<decl-name>.<ext>` です。`--output <dir>` で上書きできます。

### 3.1 カバレッジマトリクス {#3-1-coverage-matrix}

OCaml / Lean / Coq のロワラーは*設計上、部分的カバレッジ（partial-coverage）*になっています — 純粋関数型のコアを各言語に自然なイディオムへ変換し、語彙の範囲外の形状についてはメタデータコメントの足場（scaffold）へフォールバックします。`verum` ターゲットは構造的（シグネチャ + 本体をそのまま出力）であり、`verum check` が受理するすべての構文を網羅します。

| 構文要素 | Verum | OCaml | Lean 4 | Coq |
|----------|:-----:|:-----:|:------:|:---:|
| リテラル (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| 変数 / パス | ✓ | ✓ (マングリング済み) | ✓ | ✓ |
| 二項演算 (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| 比較 (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| ビット演算 (&, \|, ^, <<, >>) | ✓ | `land` / `lor` 等 | `&&&` / `\|\|\|` | ✗ (プレフィックスのみ) |
| 論理演算 && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| 連結 `++` | ✓ | `@` | `++` | `++` |
| 単項 `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| 関数呼び出し | ✓ | ✓ | ✓ | ✓ |
| メソッド呼び出し `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| フィールドアクセス `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| パイプライン `\|>` | ✓ | ✓ (ネイティブ) | ✓ (ネイティブ) | `(f x)` (書き換え) |
| タプル `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| タプル添字 `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| 添字アクセス `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (デフォルト値が必要) |
| Null 合体 `a ?? b` | ✓ | Option 上の match | `some` 上の match | `Some` 上の match |
| Match 式 | ✓ | ✓ | ✓ | ✓ |
| クロージャ `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Match アームガード | ✓ | ✗ | ✗ | ✗ |
| `async` / `move` / コンテキスト付きクロージャ | ✓ | ✗ | ✗ | ✗ |
| `<T>` 付きジェネリックメソッド | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| 破壊的変更、async、await | ✓ | ✗ | ✗ | ✗ |
| レコードパターン / スライス / レンジ | ✓ | ✗ | ✗ | ✗ |

未対応のサブ形状に遭遇すると、ロワラーは `None` を返し、エミッタは手動翻訳のために元の Verum ソースを含むメタデータコメントへフォールバックします。

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

これにより、誤ったコードを暗黙のうちに出力することなく、ファイルが構造的に整形式（スタブとしてコンパイル可能）な状態に保たれます。

### 3.2 識別子のマングリング {#3-2-identifier-mangling}

OCaml には Verum よりも厳しい識別子ルールがあります。

- 英数字 + アンダースコアからなる Verum の識別子は、そのまま OCaml でも有効です。
- 数字で始まる Verum 名には先頭に `_` が付与されます（例: `1foo` → `_1foo`）。
- ユーザー定義名に含まれる非英数字文字は `_` に写像されます（例: `plus.comm` → `plus_comm`）。
- トップレベルの OCaml バインディング名（`mangle_ocaml_ident`）は、先頭が ASCII 大文字の名前に `_` を前置して先頭文字を小文字化します（例: `Foo` → `_foo`）。一方、式レベルの `ocaml_lower::mangle_ident` は大文字のバリアントコンストラクタをそのまま保持します。

Lean と Coq のエミッタは識別子をマングリングしません。

### 3.3 文字列のエスケープ {#3-3-string-escaping}

各ターゲットのクォートおよびエスケープ規約が尊重されます。

| ターゲット | `"` | `\` | 改行 | 非 ASCII |
|------------|-----|-----|------|----------|
| OCaml      | `\"` | `\\` | `\n` | そのまま通過 (UTF-8) |
| Lean       | `\"` | `\\` | `\n` | そのまま通過 (UTF-8) |
| Coq        | `""` | そのまま通過 | そのまま通過 | そのまま通過 |

## 4. `realize="<fn_name>"` ディレクティブ {#4-the-realize-directive}

`realize=` は本体合成パスを短絡します。証明項をローワリングする代わりに、指定されたネイティブ関数へ委譲する薄いラッパーをエミッタが生成します。検証済みの公開シグネチャは保持され、本体は単一の委譲呼び出しになります。

これは、検証済み仕様をランタイム組み込み関数、外部システムコールラッパー、または手書きの SIMD / アセンブリプリミティブに結び付けつつ、境界における証明検査済みの型を失わないための標準的なパターンです。

### 4.1 使用する場面 {#4-1-when-to-use-it}

- 証明が、別のランタイム（libc、OpenSSL、ハードウェア組み込み関数）にすでに存在するプリミティブの*契約*を捉えている場合。
- Verum 本体がプレースホルダまたは擬似コードであり、意図された実行時パスではない場合。
- 呼び出し箇所ではベリファイアに篩型を強制させつつ、実際の計算は手動チューニングされた実装へ到達させたい場合。

### 4.2 ターゲットごとのラッパー形式 {#4-2-per-target-wrapper-shapes}

| ターゲット | ラッパー |
|------------|----------|
| Verum      | `@extracted public fn name(...) { native_fn() }` |
| OCaml      | `let name () = native_fn ()` |
| Lean       | `def name : Unit := native_fn ()` |
| Coq        | `Definition name := native_fn tt.` |

### 4.3 実例 — ネイティブ `realize` バインディング {#4-3-worked-example-x25519-binding}

```verum
// X25519 スカラー乗算ラッパー向けの `@extract(ocaml, realize = ...)`
// バインディング例（標準ライブラリでは、`core/security/ecc/x25519.vr` は
// `@extract` ではなく `@intrinsic("verum.x25519.scalar_mult")` 経由で
// 直接バインドします）。`ocaml` を明示的に指定すると `.ml` 出力が選択され、
// ターゲットを省略するとデフォルトで `verum`（`.vr`）になります。

@extract(ocaml, realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // 本体はプレースホルダ — 抽出時に realize バインディングが引き継ぐ。
    // ベリファイアは依然としてサーフェスを型検査するため、呼び出し側は
    // Verum 内の参照移植のコストを払うことなく証明検査済みのシグネチャを得られる。
    ...
}
```

`verum extract` 実行後の OCaml 出力は次のようになります。

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(ocaml)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

明示的なターゲットと `realize=` を組み合わせることもできます。

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 複数ターゲット、単一バインディング {#4-4-multiple-targets-one-binding}

`@extract` マーカーを積み重ねることで、単一の realize バインディングを複数のターゲットファミリーに展開できます。

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. CLI ワークフロー — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| 引数 | 意味 |
|------|------|
| （引数なし） | マニフェストディレクトリ配下のすべての `.vr` を走査する |
| `<file.vr>` | 指定したファイルのみをスキャンする |
| `--output <dir>` | `<dir>/` に書き出す（デフォルトは `extracted/`） |

終了コード:

- `0` — 完了まで実行された（マーカーが見つからなかった場合や、個別の構文解析不能ファイルが `skipped` としてカウントされた場合を含む）。
- 非ゼロ — IO エラーまたは重大な CLI 引数エラー。

`discover_vr_files` は `walkdir::WalkDir` を介してプロジェクトツリーを走査し（ソート順ではなくファイルシステム順）、抽出された宣言ごとに 1 ファイルを `<output>/<decl>.<ext>` に書き出します。

## 6. 監査証跡と信頼境界 {#6-audit-trail-and-trusted-boundary}

出力されるすべてのファイルには、次の 5 点を明記したヘッダが付与されます。

1. 抽出種別（`@extract` / `@extract_witness` / `@extract_contract`）。
2. ターゲット。
3. 宣言の由来となった元の `.vr` ファイル。
4. `realize=` バインディングが有効かどうか、およびバインドされたネイティブ関数名。
5. 本体のローワリングが成功したか、それともメタデータコメントの足場にフォールバックしたか。

これら 5 行は安定的かつ機械可読であり、下流の監査者が `grep` で検索できるように設計されています。

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

Realize バインディングは信頼境界の一部です — ベリファイアが証明したのは*サーフェス*であり、ネイティブ実装ではありません。サプライチェーン監査において明示的に追跡してください。

## 7. 比較 — extract と export の違い {#7-comparison-extract-vs-export}

| 軸 | `verum extract` | `verum export` |
|----|-----------------|----------------|
| 出力 | 実行可能コード / スキャフォールド | バージョン付き型付き IR (`typed-ir`) または OWL 2 Functional Syntax オントロジー (`owl2-fs`) |
| デフォルトターゲット | Verum（再検証可能） | なし（`--to` の指定が必須） |
| サポート対象ターゲット | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs`（外部証明支援系形式 `dedukti`、`coq`、`lean`、`agda`、`metamath` は書き出し前に終了コード `106` で拒否） |
| 宣言ごとのドライバ | `@extract*` 型付き属性 | 単一の検証済みファイル (`typed-ir`) またはプロジェクトの `@owl2_*` 属性 (`owl2-fs`) |
| デフォルト出力パス | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) または `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| `realize=` サポート | あり | なし |

検証済み宣言から導出された**実行可能コード**が欲しいときは `verum extract` を使用してください。型付き AST や OWL 2 オントロジー成果物には `verum export --to typed-ir` または `--to owl2-fs` を使用します。チェック済みのネイティブ証明証明書（`verum-native/1` / `.vproof`）については、[証明エクスポート](./proof-export.md)および[ネイティブ証明リプレイ](../tooling/native-proof-replay.md)を参照してください。

## 8. 一般的なパターンとレシピ {#8-common-patterns-and-recipes}

### 8.1 マルチターゲット抽出 {#8-1-multi-target-extraction}

`@extract` マーカーを重ねることで、同じ検証済み定義を複数のターゲット言語へ出力できます。

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

CI パイプライン（Verum 以外のユニットスキャフォールドへパラメータシグネチャを接続した後）:

```bash
verum extract --output build/extracted
verum check build/extracted/safe_div.vr
```

### 8.2 `@extract_contract` による FFI エクスポートのマーク付け {#82-refinement-preserving-ffi-export}

境界宣言に `@extract_contract` をタグ付けすることで、下流のレビューやツールに対してその篩型が契約を担っていることを明示します（なお、現在の `emit_scaffold` は実行時アサーションをまだ合成せず、ヘッダコメントに `@extract_contract` を記録するのみである点に留意してください）:

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

### 8.3 検証済み仕様と手動チューニング実装 {#8-3-verified-spec-hand-tuned-implementation}

証明検査済みのシグネチャを失うことなく、検証済みサーフェスを手動チューニングされたルーチンに固定します。

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Verum 本体は事後条件を証明し、realize バインディングは
    // 実行時の呼び出しを SIMD プリミティブへルーティングする。
    ...
}
```

### 8.4 選択的抽出 {#8-4-selective-extraction}

1 つのファイルのみを走査します:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

プロジェクト全体の走査が過剰となる高速な内部 CI ループで有用です。

## 9. よくある落とし穴 {#9-common-pitfalls}

- **ロワラーのフォールバックは失敗ではありません。** OCaml / Lean / Coq 出力におけるメタデータコメントの足場は、構文が部分カバレッジのサブセット外に出たことを意味しており、検証済みの Verum ソースはコメント内に保持されています。手動で翻訳するか、Verum ターゲットのまま使用してください。
- **`realize=` は本体のローワリングを完全にスキップします。** `realize="..."` を指定すると、本体は無条件に委譲ラッパーへ置き換えられ、ロワラーは一切呼び出されません。明示的にバインディングを*望む*場合のみ使用してください。
- **ターゲット構文は文字どおりの Verum ではなく、各ターゲットに自然な形式になります。** `Eq` は OCaml では `=` に、Lean では `==`（Decidable な実行時等価性）に、Coq では `=?`（mathcomp Bool 等価性）にローワリングされます。特定のサーフェスに依存する前に、§3.1 のカバレッジ表を確認してください。
- **マングリングされた識別子（OCaml のみ）。** トップレベルの OCaml 出力では `plus.comm` が `plus_comm` に、先頭が大文字の `Foo` が `_foo` にマングリングされます。Lean と Coq のエミッタは Verum の識別子名をマングリングせずそのまま保持します。
- **Match ガードではフォールバックします。** `when` ガードを持つ `match` アームはロワラーから `None` を返します（安全なフォールバック）。部分的ロワラーで処理させたい場合は、本体内でネストした `if` として書き直してください。

## 10. 関連項目 {#10-see-also}

- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#program-extraction)** — 完全な属性テーブル。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands#verum-extract-file-output-dir)** — フラグのリファレンス。
- **[検証 → 証明エクスポート](/ja/docs/verification/proof-export)** — （プログラム内容ではなく）*証明証明書*のエクスポート。
- **[検証 → CLI ワークフロー](/ja/docs/verification/cli-workflow)** — 検証 CLI サーフェス全体。
- **[言語仕様 → 属性](/ja/docs/language/attributes)** — 属性の利用ガイド。
