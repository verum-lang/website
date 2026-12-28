---
sidebar_position: 6
title: "キュービカル型理論と HoTT"
description: "Verum ドキュメント: キュービカル型理論と HoTT。"
locale: "ja"
canonicalId: "verification/cubical-hott"
canonicalSha256: "9efc95f8a7766588"
slug: "/ja/docs/verification/cubical-hott"
---

# キュービカル型理論と HoTT {#cubical-type-theory-and-hott}

Verum の型システムには**キュービカル（cubical）**フラグメント — パス型（path types）、高次帰納型（higher-inductive types）、および計算的ユニヴァレンス（computational univalence）が含まれています。これにより、通常の SMT では表現できない等式推論が可能になります。

:::caution{title="パス演算の実行について"}

バイトコードインタプリタは、いずれかの区間端点において反射パス（reflexive path）を評価します。整数の点に対して、この関数は `54` を返します。

```verum
mount core.math.hott.refl;

public fn probe_scalar_point() -> Int {
    @builtin_path_app(refl(54), @builtin_i0)
}
```

その点自体が関数である場合、インタプリタでパス適用の結果を呼び出すと `callable ownership requires a declared function carrier` が発生します。ネイティブ AOT ローワリング（`crates/verum_codegen/src/llvm/instruction.rs`）では、`CubicalSubOpcode::PathRefl` はネイティブ IR（`lower_value_identity`）へ直接ローワリングされる一方、`CubicalSubOpcode::PathApp` は未解決のリンクシンボルを出力するのではなく、LLVM ローワリング中に `LlvmLoweringError::unsupported` で明示的に失敗します。

ソースチェッカーはクロージャ本体を含む `@builtin_*` 式のオペランドを検査します。結果が呼び出し元の外へ持ち出し得る借用を追跡します。たとえば、ローカル変数 `x` への参照として `@builtin_refl(&x)` を返すことは拒否されます。

なお、ソースチェッカーは `HottPath<Int>(2, 5)` 型の入力を `HottPath<Int>(5, 2)` 型の結果として受け入れることがあります。対称性の証明にはパスの反転が必要です。
:::

関数 `core.math.hott.happly<A: Copy, B>(f, g, p, x)` は、2 つの関数間のパスを受け取り、`A` 型の点 `x` で適用します。パスの評価ではその点を繰り返し使用することがあります。`Copy` 境界は、排他参照が結果を通じて複製されるのを防ぎます。

`core.math.cubical.Square<A>` の引数は、4 つの角 `a00, a01, a10, a11` から始まります。上辺は `a00` から `a01` へ、下辺は `a10` から `a11` へ、左辺は `a00` から `a10` へ、右辺は `a01` から `a11` へ向かいます。ソースチェッカーはこの境界で反転した辺を受け入れます。

## クイックスタート {#quick-start}

`core.math.hott` の `refl(x)` を使って、`HottPath<T>(x, x)` を証言する反射パスを構築します。

```verum
mount core.math.hott.{HottPath, refl};

fn identity_path<T>(x: T) -> HottPath<T>(x, x) {
    refl(x)
}

fn main() {
    let _p = identity_path(42);
    assert_eq(42, 42);
    print("cubical ok");
}
```

## なぜキュービカルなのか {#why-cubical}

従来の等価性は次のいずれかでした。
- **命題的（Propositional）**: `a == b` は命題であり、証明は別の宇宙（universe）に置かれます。
- **定義的（Definitional）**: 同じ正規形に簡約される場合に `a ≡ b` となりますが、粗すぎます。

**パス等価性（Path equality）**はより優れています。`HottPath<A>(a, b)` は型 `A` における `a` から `b` への*連続パス*です。パスは合成・反転・値のトランスポートができ、計算的であるため、`transport refl x` は実際に `x` へと簡約されます。

## パス型 {#path-types}

標準ライブラリの `core/math/hott.vr` がこの型とその導入・除去形式を宣言しています。以下はその正規シグネチャであり、コンパイラは `verum_vbc::codegen::expressions::try_compile_builtin` の `@builtin_refl` / `@builtin_transport` / `@builtin_sym` / `@builtin_trans` アームを通じて各 `@builtin_*` を `CubicalExtended` VBC（Verum バイトコード）サブ命令へバインドします。

```verum
// 型 A における a から b へのパス。概念的には区間 [0, 1] から A への
// 関数であり、p(i0) = a かつ p(i1) = b を満たします。
public type HottPath<A>(a: A, b: A) is @builtin_path;

// 反射律
public pure fn refl<A>(x: A) -> HottPath<A>(x, x) {
    @builtin_refl(x)
}

// 逆パス（対称律）
public pure fn sym<A>(a: A, b: A, p: HottPath<A>(a, b)) -> HottPath<A>(b, a) {
    @builtin_sym(p)
}

// 連結（推移律）
public pure fn trans<A>(a: A, b: A, c: A, p: HottPath<A>(a, b), q: HottPath<A>(b, c)) -> HottPath<A>(a, c) {
    @builtin_trans(p, q)
}
```

`@builtin_path` 宣言は 1 つのキャリア型と 2 つの端点をバインドします。両方の端点型は、宣言モジュール内でそのキャリア型に解決される必要があります。透過的（transparent）な型エイリアスでキャリアに名前を付けることもできます。

どちらの形式もそれぞれのコード生成アームに到達し、対応する `CubicalExtended` サブ命令を出力します。型チェッカーは `builtin_` 名前空間を受け入れ、ローワリングは選択された演算を保持する必要があります。

## 区間 `I` {#the-interval-i}

`core.math.hott` は 2 つの閉端点 `i0` と `i1` を提供します。反転（reversal）はそれらを入れ替えます。ミート（meet）は下側の端点を、ジョイン（join）は上側の端点を選択します。これらの演算はいずれも `I` 型の座標を取ります。

```verum
mount core.math.hott.{I, i0, i1};
mount core.math.cubical.{interval_eq, join as interval_join, meet, rev};

fn endpoint_laws() -> Bool {
    interval_eq(rev(i0), i1) && interval_eq(meet(i1, i0), i0)
        && interval_eq(interval_join(i0, i1), i1)
}
```

`interval_eq` は 2 つの端点を比較して `Bool` を返します。

## トランスポート {#transport}

トランスポートは型レベルのパスに沿って値を移動します。

```verum
public pure fn transport<A, B>(p: HottPath<Type>(A, B), x: A) -> B {
    @builtin_transport(p, x)
}
```

重要な性質として、`transport(refl(A), x) ≡ x` は定義的に簡約されます。非 `refl` パスに沿ったトランスポートは、そのパスにエンコードされた計算を実行します — ユニヴァレンス・パスの場合は、同値関数そのものになります。

## 高次帰納型（HIT） {#higher-inductive-types}

HIT ではパスコンストラクタを記述できます。

```verum
// 円: 1 つの点と 1 つの非自明なループ。
type Circle is
    | Base
    | Loop() = Base..Base;

// 区間: 2 つの端点とその間の 1 つのパス。
type Interval is
    | Zero
    | One
    | Seg() = Zero..One;

// 命題的切り詰め（Propositional truncation）: 任意の 2 要素がパス等価。
type Truncate<A> is
    | inj(A)
    | squash(x: Truncate<A>, y: Truncate<A>) = x..y;
```

HIT に対するパターンマッチでは、値コンストラクタとパスコンストラクタの双方を処理する必要があり、コンパイラがコヒーレンスをチェックします。

```verum
fn circle_map<B>(base: B, loop_proof: HottPath<B>(base, base), c: Circle) -> B {
    match c {
        Circle.Base   => base,
        Circle.Loop() => loop_proof,
    }
}
```

## 計算的ユニヴァレンス {#computational-univalence}

ユニヴァレンス公理は「*型の同値は型の等価性を導く*」と述べます。Verum のキュービカル正規化器はこれを計算的に実装しています。`ua` は `core/math/hott.vr` で Verum 公理として宣言されています。

```verum
public axiom ua<A, B>(e: Equiv<A, B>) -> HottPath<Type>(A, B)
    ensures forall x: A. transport(result, x) == (e.forward)(x);
```

`ua` は `core/math/hott.vr` において `@framework(...)` 属性なしで宣言されているため、`verum audit --framework-axioms`（`@framework` 注釈付きの宣言を列挙するツール）によって報告されません。具体的な同値が与えられると、`ua(e)` に沿ったトランスポートはキュービカル正規化器の規則（`verum_smt/src/cubical_tactic.rs` に実装）によって簡約されます。

```verum
let p = ua(int_to_nat_equiv);
let n: Nat = transport(p, 42);
// 1. transport(refl, x)        ↦ x
// 2. transport(ua(e), x)       ↦ e.fwd(x)
// 3. transport(sym(ua(e)), x)  ↦ e.bwd(x)
// 4. hcomp(base, refl(sides))  ↦ base
// 5. (λi. body) @ endpoint     ↦ body[i := endpoint]
// 6. refl(x) @ _               ↦ x
// 7. sym(refl(x))              ↦ refl(x)
// 8. ua(id_equiv)              ↦ refl(Type)
```

名前付きカーネルは、`crates/verum_kernel/src/support.rs::normalize_core` において反射性に対する通常の `Transport` および反射的 `PathOver` 簡約を実装しています。これらの規則は、完全な Kan フィブレーション性（Kan-fibrancy）の義務を確立するものではありません。

生の名前付き `CoreTerm::HComp` と `CoreTerm::Glue` は `UnsupportedCubical` エラーで拒否されます。診断情報のために構文は保持されていますが、型付けも正規化も変数名を面証拠（face evidence）として解釈せず、任意の `CoreTerm::HComp` や `CoreTerm::Glue` 項に一般規則を割り当てることもありません。抽象的なエクスポート規則スキーマやカタログ項目だけでは、名前付きカーネルによる受理は確立されません。

`crates/verum_kernel/src/cofibration.rs` の面代数（face algebra）は、正規の有限ジョイン、ミート、含意、および端点制限を提供します。その不変正規形は、矛盾、重複節、吸収節を除去します。検証パーサーは、簡約中に消滅する次元も含め、言及されたすべての次元を明示的なスコープに対してチェックした後にのみ、この共有代数へローワリングします。これは面論理式をチェックするものであり、キュービカル項の残りの義務を解決するものではありません。特に、`(i = 0) ∨ (i = 1)` は区間全体ではありません。

`crates/verum_kernel/src/interval.rs` は独立したド・モルガン区間代数（端点、次元、ミート、ジョイン、対合、代入）を提供します。その正規式は `i ∧ ~i ≠ 0` および `i ∨ ~i ≠ 1` を保持します。区間を真偽値として扱うとキュービカル推論が無効になるためです。端点射影は区間式を共有面代数へ写像します。`Context::extend_dimension` と `Context::check_interval` は `crates/verum_kernel/src/ctx.rs` 内の独立した次元名前空間をチェックします。`Context::assume_face` はスコープ付き面仮定を追加し、`entails_face` は被覆性を、`intervals_equal` は仮定のすべての選言肢のもとでの区間等価性をチェックします。自由次元は完全なド・モルガン構造を保持し、端点のみでの一致では不十分です。矛盾する仮定のもとでもスコープエラーは拒否されます。面上の一般区間代入は端点射影と可換です。

生の `CoreTerm::Glue` とは別に、`crates/verum_kernel/src/total_glue.rs` は有界な `Pi`/`Sigma`/`Path` フラグメント（入力あたり最大 256 AST ノード、ネスト深さ最大 16、空の公理レジストリ、および一致する閉じた宇宙レベル）に対する**導出厳密 Glue 規則**を提供します。

- **全面（`GlueIndex` / `TotalGlue`）:** `GlueIndex::introduce` は無矛盾な `Context` 内で含意される面上の厳密同型（`f : T → A`、`g : A → T`、定義的切断、レトラクション、および三角コヒーレンス）をチェックし、チェック済みの `Sigma`-グラフ証人を返します。その `TotalGlue::unglue` および `GlueIndex::unglue_function` は通常の `Pi`/`Sigma`/`Path` 判断を通じてリプレイされます。`GlueIndex::unglue_from_equivalence` は、特殊化された `GlueEquivalence` のすべてのフィールド（`forward`、`backward`、`fwd`、`bwd`、およびネストされた `GlueHalfAdjoint` の `proof`）を厳密な定義的パスに対して検証した上で `T → A` を導出します。
- **有限部分被覆（`GlueCover` / `PartialGlue`）:** `GlueCover::introduce` は、スコープ付きの面を被覆する有限の壁システム（合計最大 8 節、節あたり最大 16 リテラル）を伴う大域的なキャリアおよび基底をチェックし、正確な壁被覆と、空でないすべての壁の交差にわたるファイバー・両写像・点上のペアワイズ重複一致を検証します。また、リプレイ可能な `GlueAgreement` パスを備えた大域射影（`project`）、単一壁制限（`restrict`）、区間再添字付け（`reindex`）、パラメータ抽象化（`unglue_function`）、および項インスタンス化（`instantiate`）をサポートします。

区間式はファイブラント宇宙における通常の項ではありません。これらの導出厳密 Glue 規則は、有界な `Pi`/`Sigma`/`Path` フラグメントにおける厳密同型のみをカバーするものであり、一般的なキュービカルパス束縛子、一般的な `HComp` Kan 合成、任意の依存同値、あるいは生の `CoreTerm::Glue` や VBC ランタイム値に対する型付け規則・簡約規則を提供するものではありません。

名前付き項 `Transport(p, x)` は `p : Path(Type(u), A, B)` および `x : A` を要求し、`B` 型の項を返します。`p` が `Refl(A)` に正規化される場合にのみ `x` へ簡約されます。中立パス（neutral paths）は明示的なまま残ります。`i1`、`true`、`1` などのローカル名は計算上の権限を持ちません。シリアライズされた名前付き項は `path` と `value` フィールドを持つ `Transport` タグを使用し、正則性引数を持つレガシーな `Transp` ペイロードは拒否されます。

この演算は一般化されたキュービカル `transp` を実装するものではありません。その演算には、[Cubical Agda transport rules](https://agda.readthedocs.io/en/latest/language/cubical.html#transport) に記述されているような型付き区間と指定された面上の定数性判断が必要です。名前付きカーネルはその判断を提供していません。その反射性規則は通常の同一性除去（identity elimination）に属するものであり、Cubical Agda の定義的等価性として提示してはなりません。

`PathOver(M, p, x, y)` について、名前付きカーネルは証拠 `p : Path(B, a, b)`、族 `M : B → U`、および端点 `x : M(a)`、`y : M(b)` を要求します。パス型アノテーションでパス証拠を代用することはできません。`PathOver(M, Refl(a), x, y)` は同質パス `Path(M(a), x, y)` に簡約されます。それ以外では中立なループの端点が一致していても、この簡約は許可されません。これは [A Cubical Approach to Synthetic Homotopy Theory](https://dlicata.wescreates.wesleyan.edu/pubs/lb15cubicalsynth/lb15cubicalsynth.pdf) で記述されている依存パスの反射的ケースです。高次帰納的除去は、そのパスコヒーレンス証拠がチェックされるまで引き続き拒否されます。[現在の制限事項](/ja/docs/architecture/verification-pipeline#current-limitations)を参照してください。

## Cubical Agda インベントリ {#cubical-agda-inventory}

エクスポートされた `verification/external/agda/KernelSoundness.agda` は構文を記述し、サポートされる規則名と省略事項を列挙しています。Agda の cubical モードはこれらの宣言をチェックできます。この成果物には、Verum のチェッカー向けのトランスポート、合成、または接着（gluing）の導出は含まれていません。ネイティブチェッカーは、境界証拠が必要となる箇所で `HComp` と `Glue` を拒否します。CLI リプレイは Lean、Coq、および Isabelle を実行します。[外部証明器による検証](/ja/docs/architecture/external-prover-verification)を参照してください。

応用例：
- **商型（Quotient types）**: `Q = A / R` を HIT として表現し、普遍性を証明して、それを計算的に利用する。
- **エフェクトエンコーディング**: プログラム断片間の同値性としてのフリーモナドとエフェクトハンドラ。
- **数学の形式化**: 「同値」と「等しい」が乖離すべきでない群、環、圏。

## 証明消去 {#proof-erasure}

キュービカル機構は VBC（Verum バイトコード）コード生成時（`verum_compiler::phases::proof_erasure`）に**消去**されます。パス、トランスポート、および HIT のパスケースは、恒等演算またはパススルー演算へとコンパイルされます。コードはフルスピードで実行され、これらの型はコンパイル時のツールとして機能します。

## `Equiv<A, B>` {#equiv}

同値（equivalence）とは、両側逆写像および完全な HoTT コヒーレンスパッケージと対になった関数 `A → B` です。標準ライブラリの `core/math/hott.vr` はこの型を次のように宣言しています。

```verum
public type Equiv<A, B> is {
    forward:  pure fn(A) -> B,
    backward: pure fn(B) -> A,
    fwd:      pure fn(A) -> B,
    bwd:      pure fn(B) -> A,
    proof:    IsEquiv<A, B>,
};
```

このレコード型は 4 つの独立した純粋関数値を格納します。`core.math.hott` の内部では、`(e.forward)(a)` が `e.forward` に格納された関数を `a` に適用します。インポート側のモジュールはこれらの非公開フィールドを読むことはできません。`proof` フィールドは準逆写像（quasi-inverse）の証人 `IsEquiv<A, B>` を保持します。

```verum
public type IsEquiv<A, B> is {
    forward:    pure fn(A) -> B,
    inverse:    pure fn(B) -> A,
    section:    pure fn(b: B) -> HottPath<B>(forward(inverse(b)), b),
    retraction: pure fn(a: A) -> HottPath<A>(inverse(forward(a)), a),
    coherence:  /* HoTT コヒーレンス — f(g(f(a))) = f(a) を示す
                   2 通りの方法が一致する */
};
```

`core.math.hott` 内部での構築では、4 つの関数すべてと証明レコードを提供します。フィールド型により、これら 4 つの関数を独立して与えることができます。

## キュービカル向けタクティク {#tactics-for-cubical}

文法は `tactic_name` 生成規則において 3 つのキュービカル固有タクティク（`cubical`、`category_simp`、`category_law`）に加え、降下検証器 `descent_check` を公開しています。

```verum
theorem circle_loop_squared_is_refl():
    HottPath<Circle>(trans(Base, Base, Base, Loop, Loop), refl(Base))
{
    proof by cubical
}
```

`by cubical` はキュービカル正規化器（`verum_smt::cubical_tactic`）へディスパッチされ、`CubicalNorm` 上の `lhs == rhs` 等式を正規化します — これにはパス簡約（上記の 8 規則）および `refl` / `ua(e)` / `sym(ua(e))` に沿ったトランスポート正規化が含まれます。一般的な HIT パスケースのコヒーレンスチェックおよび `Glue` / `Unglue` 簡約は `verum_smt::cubical_tactic` には実装されていません（厳密な導出 Glue 規則は `verum_kernel::total_glue` に別途実装されています）。

ルーティングについては `verum_smt/src/cubical_tactic.rs` を参照してください。

## 制限事項 {#limitations}

- **決定可能な等価性**はキュービカルフラグメント全体では普遍的ではありません。一部のパスゴールには `by auto` ではなく証明項が必要です。
- **HIT パターンマッチ**ではパスコンストラクタに対する分岐にコヒーレンス証明が必要です — 証明義務が構文的な場合はコンパイラが出力し、それ以外の場合はユーザーに要求します。
- **パフォーマンス**: 重度に商型を用いたコードでは、キュービカル簡約のコンパイル時コストが高くなることがあります。キャッシングによって緩和されます。
- **出荷されている標準ライブラリサーフェスは `Unit` を報告します。** 上記の宣言は自分で書き下した場合は動作します — ローカルの `type MyPath<A>(a, b) is @builtin_path;` とその `@builtin_refl` コンストラクタはコンパイルおよび実行できます。アーカイブ済みのものを呼び出すと動作しません：`mount core.math.hott.{refl}; let x: Int = refl(7);` は `expected 'Int', found 'Unit'` と応答するため、アーカイブは `refl` の宣言された戻り値型を保持していません。このページのそれ以外の要素 — 公理、正規化器、サブ命令 — はすべて存在し、チェックされています。

## 使用すべき場面 {#when-to-use}

- 代数構造（群、モノイド、環）の形式化。
- 実際に計算可能でなければならない商型。
- 書き換え規則として利用したいエフェクトやプログラムの同値性。
- 研究 — 各自の領域における HoTT の応用。

大半の Verum コード — CRUD、プロトコル、システムロジック — においては篩型と依存型で十分です。キュービカルは必要なときに備えて用意されています。

## 関連項目 {#see-also}

- **[依存型](/ja/docs/language/dependent-types)** — サーフェスレベルでの Σ、Π、パス。言語の他の部分との組み合わせ方。
- **[証明](/ja/docs/verification/proofs)** — タクティク DSL と、すべてのキュービカル証明項を再チェックするカーネルの役割。
- **[フレームワーク公理](/ja/docs/verification/framework-axioms)** — 機械化がスコープ外である HoTT 隣接領域の外部結果（Lurie HTT ∞-トポス、Baez–Dolan コヒーレンス、Schreiber DCCT 超連接性）の公理化。
- **[アーキテクチャ → SMT 統合](/ja/docs/architecture/smt-integration)** — キュービカルタクティクのディスパッチ。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** — サポートされるパス規則とネイティブ証明受理の境界。
