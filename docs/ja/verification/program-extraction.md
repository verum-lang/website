---
sidebar_position: 14
title: プログラム抽出
description: "構成的証明を実行可能コード（Verum / OCaml / Lean / Coq）へ Curry-Howard 持ち上げし、realize= によるネイティブバインディングラッパーを生成する機能。"
locale: "ja"
canonicalId: "verification/program-extraction"
canonicalSha256: "138abd368521dffd"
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

`verum extract` はその証拠を破棄するか（`@extract` / `@extract_witness`）、あるいは実行時契約として保持し（`@extract_contract`）、選択したターゲット言語で関数を出力します。

### 実務上これが重要な理由 {#why-this-matters-in-practice}

- 本番環境にデプロイされるコードは、Verum のベリファイアによって*すでに正しさが証明済み*です。抽出は別個の証明ステップではなく、検証済み項の実行可能サーフェスへの射影です。
- 抽出されたコードは実行時に Verum に依存しません。OCaml / Lean / Coq をコンパイルできる環境、あるいは Verum を直接実行できる任意の環境へ出荷できます。
- バグの潜在領域が*ロワラー（lowerer）*、*ターゲットコンパイラ*、*ランタイム*のみに縮小され、そのいずれも証明 TCB（信頼計算基盤）には含まれません。

## 2. 3 つの抽出モード {#2-the-three-extraction-modes}

| マーカー | 出力されるもの | 主な用途 |
|----------|----------------|----------|
| `@extract` | 関数本体全体または証明項 | 検証済みの事前条件・事後条件を備えた具体的なアルゴリズム |
| `@extract_witness` | 存在証拠（witness）のみ | 構成的存在証明（決定手続き） |
| `@extract_contract` | 関数本体 + 篩型から生成された実行時契約 | FFI 境界や型付けの弱い境界を越えるコード |

各マーカーは以下の引数を取れます。

- 任意の位置引数 **target**: `verum`（デフォルト）、`ocaml`、`lean`、または `coq`。
- 任意のキーワード引数 **`realize="<fn_name>"`**: 本体を合成する代わりに、手書きのネイティブ関数へ委譲します。

単一の宣言に複数の `@extract` マーカーを付与することも可能で、その場合は各ターゲットのディレクトリに別々のファイルが出力されます。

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

`verum extract` の実行後、`extracted/factorial.vr` は `verum check` によって再検証できます。ターゲットを `lean` に切り替えれば、`lake` で再検証可能な Lean 4 ファイルが得られます。

### 2.2 `@extract_witness` — 証拠のみの抽出 {#2-2-extractwitness-witness-only-extraction}

値の*存在*自体が証明であり、下流で必要なのがその値そのものだけである場合に使用します。証明義務は Verum の検証ラダーで解消され、ターゲットファイルには再出力されません。

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

Coq の出力は整数平方根を返す単一の `Definition` となり、`ensures` 節の証明義務は Verum の証明コーパス側に留まります。

### 2.3 `@extract_contract` — 契約保持抽出 {#2-3-extractcontract-contract-preserving-extraction}

篩型が実行時にも不可欠な場合 — 典型的には FFI 境界や、呼び出し側がベリファイアを実行できない環境 — に使用します。

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

OCaml の出力では、契約違反時に発火するアサーションで本体をガードします。通常の `@extract`（`_contract` なし）の出力では篩型は消去されますが、`_contract` 形式では安全網が維持されます。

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
- 先頭が大文字の名前はそのまま保持されます（OCaml ではバリアントコンストラクタとして受理されます）。

Lean と Coq では、Verum のレキサが受理する識別子に対してマングリングは不要です。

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

### 4.3 実例 — X25519 バインディング {#4-3-worked-example-x25519-binding}

```verum
// `core/security/ecc/x25519.vr` は X25519 スカラー乗算の検証済みサーフェスを
// 提供しています。実際の点演算はランタイム組み込み関数 `verum.x25519.scalar_mult`
// によって提供され、ランタイムがターゲットごとに選択します（デフォルトは
// fiat-crypto、対応 CPU ではハードウェア AES バリアント）。

@extract(realize = "verum_runtime_x25519_scalar_mult")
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
(* Extraction kind:    @extract(verum)                              *)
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

- `0` — 完了まで実行された（マーカーが見つからなかった場合も含む。その場合は `info: no @extract markers found` メッセージが出力されます）。
- 非ゼロ — IO エラー、構文解析エラー、または重大な CLI 引数エラー。

この CLI はインクリメンタルビルドに適しています。変更のないソースに対して再実行すると、バイト単位で同一の出力が再生成されます（ファイル走査および出力スキャフォールドの順序が決定的）。通常の `make` スタイルの依存関係としてビルドグラフに組み込むことができます。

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

CI パイプライン:

```bash
verum extract --output build/extracted
coqc build/extracted/safe_div.v
lake build build/extracted/safe_div.lean
verum check build/extracted/safe_div.vr
```

### 8.2 篩型を保持した FFI エクスポート {#8-2-refinement-preserving-ffi-export}

利用側がベリファイアを実行できない場合は、`@extract_contract` を使用して篩型を実行時チェックへ変換します。

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

OCaml ファイルは実行時に境界をアサートします — 型付けの弱い環境からの呼び出し側は、未定義動作（UB）ではなく明確なパニックを受け取ります。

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
- **マングリングされた識別子。** OCaml 出力では `plus.comm` が `plus_comm` にマングリングされます。外部の Coq / Lean から抽出された名前を参照する場合は、マングリング後の形式を使用してください。
- **Match ガードではフォールバックします。** `when` ガードを持つ `match` アームはロワラーから `None` を返します（安全なフォールバック）。部分的ロワラーで処理させたい場合は、本体内でネストした `if` として書き直してください。

## 10. 関連項目 {#10-see-also}

- **[リファレンス → 属性レジストリ](/ja/docs/reference/attribute-registry#program-extraction)** — 完全な属性テーブル。
- **[リファレンス → CLI コマンド](/ja/docs/reference/cli-commands#verum-extract-file-output-dir)** — フラグのリファレンス。
- **[検証 → 証明エクスポート](/ja/docs/verification/proof-export)** — （プログラム内容ではなく）*証明証明書*のエクスポート。
- **[検証 → CLI ワークフロー](/ja/docs/verification/cli-workflow)** — 検証 CLI サーフェス全体。
- **[言語仕様 → 属性](/ja/docs/language/attributes)** — 属性の利用ガイド。
