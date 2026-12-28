---
sidebar_position: 6
title: タクティク DSL
description: "Verum ドキュメント: タクティク DSL。"
locale: "ja"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "8288e313aa223c03"
slug: "/ja/docs/verification/tactic-dsl"
---

# タクティク DSL {#tactic-dsl}

> タクティク（tactic）とは、証明ゴールを変換または閉じるための構造化された証明戦略です。Verum のタクティク DSL は `tactic` キーワードによって文法に直接組み込まれており、代数的コンビネータ層を通じて合成され、`core.proof.tactics` 配下の 8 つのトピック別モジュールにわたる 56 個の標準ライブラリタクティクを備えています。

[証明](./proofs.md)で説明されている組み込みタクティクは DSL のプリミティブを構成します。ユーザーライブラリおよび標準ライブラリは、まったく同じ表層の上により高レベルな戦略を構築します。このページでは、カスタム `tactic` 宣言、証明状態の型、コンビネータ代数、メタプログラミングプリミティブ、および標準ライブラリの構成を解説します。

:::note{title="表層構文と信頼境界"}
カスタムタクティクは属性としてではなく、`tactic` キーワード（`tactic name(...) { ... }`）で宣言します。組み込み、標準ライブラリ、ユーザー作成を問わず、すべてのタクティクは Verum の信頼計算基盤（TCB）の外部に位置します。タクティクが構築した証明項はいずれも `verum_kernel` によって再検査され、SMT バックエンドのタクティクも引き続きソルバの信頼境界に従います（`replay_smt_cert` は不透明なソルバトレースをカーネル導出として受理するのではなく、`Err(KernelError.UnsupportedSmtCertificate)` を返します）。
:::

---

## クイックスタート — カスタムタクティクと検証済み定理 {#quick-start}

`tactic` キーワードで再利用可能なタクティクコンビネータを宣言するとともに、組み込みタクティク（`auto`、`omega`、`cases`、`refl`、`apply`）で解決される `@verify(formal)` 定理を記述します。

```verum
tactic arith_close() {
    first {
        refl;
        ring;
        omega;
        auto
    }
}

@verify(formal)
theorem conjunction_product(n: Int)
    requires n == 7
    ensures n * 6 == 42 && n - 1 == 6
    proof by auto;
```

`verum verify` を実行してタクティク宣言を型チェックし、ソルバおよび証明カーネルを通じて定理を証明します。

```bash
$ verum verify src/identities.vr
  Finished Verification complete
```

:::note{title="現在のタクティク展開の境界"}
ユーザー定義の `tactic` 宣言は、`compile_tactic` / `tactic_laws::normalize()` を通じてパース、型チェック、およびコンパイルされます。`proof by custom_tactic()` からカスタムの名前付きタクティクを直接証明探索へディスパッチする処理は現在 `verum verify` へ組み込み中です。現時点で証明義務をエンドツーエンドで解決するには、組み込みタクティク（`auto`、`omega`、`cases`、`refl`、`apply`）を使用してください。
:::

---

### 実行可能なタクティクの例 {#runnable-tactic-example}

実行可能な `main` 関数とともに、組み込みタクティク `auto` によって証明が閉じられる自己完結型ファイルを実行します。

```verum
/// A theorem closed by the built-in `auto` tactic alongside an executable check.
theorem sum_triangle_bound(a: Int, b: Int)
    requires a >= 0 && a <= 1000 && b >= 0 && b <= 1000
    ensures a + b >= a && a + b >= b
{
    proof by auto
}

fn bounded_add(a: Int, b: Int) -> Int {
    a + b
}

fn main() {
    let s = bounded_add(120, 80);
    assert_eq(s, 200);
    print(f"tactic-dsl verified sum: {s}");
}
```

## 1. 実行モデル {#1-the-execution-model}

タクティクは、型チェッカーが定理の文をエラボレートした後、証明項を検証する前の `verum verify` の証明探索フェーズ中に実行されます。

```mermaid
flowchart LR
    A["定理文<br/>エラボレート済み AST"] --> B["タクティクパーサ<br/>TacticExpr"]
    B --> C["compile_tactic +<br/>tactic_laws::normalize"]
    C --> D["TacticCombinator<br/>エグゼキュータ"]
    D -->|サブゴール| D
    D -->|証明項| E["カーネル検証"]
    E --> F["定理の検査完了"]
```

表層のタクティク式（`grammar/verum.ebnf` の `tactic_expr`）は `verum_ast::decl::TacticExpr`（内部の `verum_smt::user_tactic::TacticExpr` 表現とは異なります）にパースされ、`compile_tactic` を通じて `TacticCombinator` 木へとコンパイルされ、実行前に `verum_smt::tactic_laws::normalize()` によって正規化されます。

Verum の標準ライブラリレベル（`core.math.tactics`）では、タクティクの実行は `ProofState` と `TacticResult` を通じてモデル化されます。

| バリアント | セマンティクス |
|---|---|
| `TacticResult.Success { remaining_goals }` | タクティクが成功しました。`remaining_goals` リストが空であれば証明が閉じ、非空のエントリは未解決のサブゴールを表します。 |
| `TacticResult.Failure { reason }` | タクティクがゴールを閉じることも進めることもできませんでした。`reason` が診断テキストを保持します。 |

---

## 2. タクティクの記述 {#2-writing-a-tactic}

### 2.1 宣言構文 {#2-1-declaration-grammar}

カスタムタクティクは `tactic` キーワード（`grammar/verum.ebnf` の `tactic_decl`）で宣言します。

```verum
tactic name<T: Bound>(param: Type = default) {
    // let 束縛、if/else、match、fail(...)、およびタクティク式
}
```

パラメータには、タクティク DSL の種類（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`）と、任意の具象 Verum 型（`Float`、`Text`、`List<Expr>`、`Maybe<TacticProp>` など）の双方を指定でき、オプションのデフォルト値を設定できます。

```verum
tactic trivial_close() {
    first {
        refl;
        assumption;
        simp
    }
}

tactic rewrite_then_smt(eq: Expr) {
    rewrite(eq);
    try { simp } else { skip };
    smt
}
```

パラメータ化された多相タクティクは、型パラメータに境界を課し、他の名前付きタクティクを合成できます。

```verum
tactic category_law<C: Category>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}
```

定理の証明ブロック内部では、カスタムタクティクを名前（必要に応じて型引数と括弧を付加）で呼び出します。

```verum
tactic ring_law() {
    ring
}

theorem add_mul_comm(a: Int, b: Int, c: Int):
    a * (b + c) == a * b + a * c
{
    proof by ring_law()
}
```

### 2.2 証明状態とゴール型（`core.math.tactics`） {#2-2-proof-state-and-goal-types-core-math-tactics}

標準ライブラリは `core/math/tactics.vr` において証明状態のデータモデルを公開しています。

```verum
// Source: `core/math/tactics.vr`
public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };

public type Hypothesis is {
    name: Text,
    hyp:  TacticProp,
};

public type Goal is {
    proposition: TacticProp,
    hypotheses:  List<Hypothesis>,
    label:       Maybe<Text>,
};

public type ProofState is {
    goals:       List<Goal>,
    focus_depth: Int,
    dirty:       Bool,
};

public type ProofContext is {
    module_path: Text,
    verbosity:   Int,
    auto_smt:    Bool,
};
```

`core.math.tactics` のヘルパー関数は `ProofState` を直接操作します。

- `new_proof_state(goals: List<TacticProp>) -> ProofState` — トップレベル命題から初期証明状態を構築します。
- `apply_tactic(state: ProofState, tactic_fn: fn(ProofState) -> TacticResult) -> TacticResult` — 状態変換を行うタクティク関数を適用します。
- `all_solved(state: ProofState) -> Bool` — `state.goals` が空のときに `true` を返します。
- `push_hypothesis(state: ProofState, name: Text, hyp: TacticProp) -> ProofState` — フォーカス中のゴールにローカル仮定を先頭追加します。
- `close_goal(state: ProofState) -> ProofState` — ゴール解消後にフォーカス中のゴールを取り除きます。

### 2.3 タクティクブロック内の制御フロー {#2-3-control-flow-inside-tactic-blocks}

タクティクブロック本体（`grammar/verum.ebnf` の `tactic_stmt`）は、ローカルの `let` 束縛、`if`/`else` 連鎖、`match` ディスパッチ、および明示的な `fail(expr)` 終了をサポートします。

```verum
tactic oracle_checked(goal: TacticProp, confidence: Float = 0.9) {
    let candidates = @llm_oracle(goal);
    let best = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            all_goals {
                try { smt } else {
                    fail("oracle candidate rejected by SMT backend")
                }
            }
        },
        Maybe.None => fail(f"oracle confidence below threshold ({confidence})"),
    }
}
```

:::warning{title="@llm_oracle は登録済みのメタ関数ではありません"}
`@llm_oracle` は `verum_ast::meta_fn::REGISTRY` に登録されていません。通常の式の位置では、未知の `@name(...)` の呼び出しは `error<E0410>: unknown meta-function` で拒否されます。`tactic` 本体の内部では、式位置のメタ関数チェックなしで本体がパースされます。上記のブロックは実行可能なランタイムオラクルではなく、オラクルタクティクの意図された構文形状を示す例として読んでください。
:::

### 2.4 合成とコンビネータ {#2-4-composition-and-combinators}

タクティクは `grammar/verum.ebnf`（`tactic_expr`）で定義されたブロック形式およびリスト形式のコンビネータで合成されます。

```verum
// 候補を順に試し、最初に成功したものを採用する（ブロック形式では `;` を使用）。
tactic try_first_block() {
    first { refl; assumption; simp; smt }
}

// リスト形式では角括弧内で `,` を使用する。
tactic try_first_list() {
    first [refl, assumption, simp, smt]
}

// 逐次合成: 1番目を適用し、その結果生じたサブゴールに2番目を適用する。
tactic split_and_close() {
    split; auto
}

// 明示的なフォールバック付きで試行する。
tactic ring_or_smt() {
    try { ring } else { smt }
}

// 不動点に達するまで繰り返す（`repeat(n)` は grammar/verum.ebnf で予約されており、
// verum_fast_parser ではまだ受理されません）。
tactic simplify_loop() {
    repeat { simp }
}

// 残っているすべての未解決ゴールに適用するか、アクティブなゴールにフォーカスする（`focus(n)`
// は grammar/verum.ebnf で予約されており、verum_fast_parser ではまだ受理されません）。
tactic finish_goals() {
    all_goals { auto };
    focus { assumption }
}
```

---

## 3. タクティクコンビネータ: 代数構造 {#3-tactic-combinators-the-algebra}

内部的には、`compile_tactic` は表層のタクティク式を `TacticCombinator` 木（`Single`、`AndThen`、`OrElse`、`Repeat`、`TryFor`、`WithParams`、`IfThenElse`、`ParOr`）へとローワリングします。

12 個の意味論的法則がこれらのコンビネータを規定しています。完全な一覧は[タクティクカタログ](/ja/docs/tooling/tactic-catalogue#the-12-algebraic-laws)にあり、`crates/verum_smt/src/tactic_laws.rs` によって裏付けられています。これは簡約器、`verum tactic laws` CLI、および `verum_verification::tactic_combinator` のすべてが参照する単一の信頼情報源です。

特に重要な 2 つの代数的単位元があります。

- 逐次合成（`;`）の単位元は **`skip`** です（`Simplify` の 0 回反復: 効果なしで成功します）。
- 選択（`|`）の単位元は **`fail`** です（`Single(Custom("fail"))`: 常に失敗します）。

逐次合成 `(; , skip)` と選択 `(| , fail)` はそれぞれモノイドを形成するため、証明の意味論を変えることなく正準な正規化が可能になります。

---

## 4. 代数的法則と正規化 {#4-algebraic-laws-and-normalization}

`verum_smt::tactic_laws::normalize()` は、`compile_tactic` のすべての `Ok` 出力に対して呼び出される不動点簡約器です。コンパイル済みタクティクがエグゼキュータに到達する時点では、右結合化と単位元除去はすでに完了しています。

### 4.1 基本書換え法則 {#4-1-core-rewrite-laws}

| 法則 | 言明 |
|---|---|
| L1 AndThen 左単位元 | `skip ; t ≡ t` |
| L2 AndThen 右単位元 | `t ; skip ≡ t` |
| L3 AndThen 結合律 | `(a ; b) ; c ≡ a ; (b ; c)`（右結合の正準形） |
| L4 OrElse 左単位元 | `fail \| t ≡ t` |
| L5 OrElse 右単位元 | `t \| fail ≡ t` |
| L6 OrElse 結合律 | `(a \| b) \| c ≡ a \| (b \| c)`（右結合の正準形） |
| L7 Repeat 0 回展開 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 1 回展開 | `Repeat(t, 1) ≡ t` |
| L9 OrElse べき等性 (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

簡約**されない**もの: `t ; t ≡ t`。ソルバトレースの副作用や統計カウンタは呼び出しを重ねるごとに異なる可能性があるため、AndThen のべき等性は意図的に省かれています。L9 は、1 番目の分岐が成功すれば 2 番目の分岐が決して実行されない短絡評価が保証される葉の `Single` タクティクにのみ適用されます。

### 4.2 なぜ正規化が重要なのか {#4-2-why-normalization-matters}

`Quote` や `GoalIntro` などのメタプログラミングノードは、コンビネータ層では `skip` ステップへとコンパイルされます。`compile_tactic` 内で `normalize()` を実行することで冗長な `AndThen(skip, body)` ラッパーが除去され、決定論的な正準コンビネータ木が生成されるため、構造的に等価なタクティクがパッケージ間で等しいものとして比較できるようになります。

---

## 5. メタプログラミングプリミティブ {#5-meta-programming-primitives}

4 つの標準ライブラリメタタクティクが `core/proof/tactics/meta.vr` に置かれており、`verum_smt::user_tactic::TacticExpr` の `Quote`、`Unquote`、および `GoalIntro` バリアントに対応付けられます。

### 5.1 `quote { ... }` {#5-1-quote}

```verum
tactic defer_auto() {
    let handle = quote { auto; simp };
    unquote(handle)
}
```

`quote { ... }` はタクティク式を実行することなくファーストクラスの値として捕捉します（レキサーにバッククォートによる省略記法はなく、`quote { ... }` が文法上の形式です）。コンパイル時には、`Quote(t)` は `skip()` へとローワリングされ、対応する `unquote` が実行されるまで内側のタクティクの効果は発火しません。

### 5.2 `unquote(handle)` {#5-2-unquote-handle}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { unquote(handle) } else { smt }
}
```

`unquote(handle)` はクォートされたタクティクを現在の証明コンテキストへスプライスして実行します。往復不変条件 `Unquote(Quote(t)) ≡ t` は `compile_tactic` によって構造的に強制され、冗長な quote/unquote ラッパーが直接取り除かれます。

### 5.3 `goal_intro` と `hypotheses_intro` {#5-3-goalintro-and-hypothesesintro}

```verum
tactic dispatch_by_shape() {
    let g = goal_intro;
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(0)
    } else {
        smt
    }
}
```

`goal_intro` は現在の証明ゴールを、検査したりヘルパータクティクへ渡したりできるローカルハンドルへとスナップショット捕捉します。`hypotheses_intro` はローカル仮定リストをスナップショット捕捉します。後続のタクティクが証明状態を変換しても、以前のスナップショットが遡及的に変更されることはありません。

---

## 6. フレームワーク公理対応の証明とタクティク {#6-framework-axiom-aware-tactics}

`@framework(id, "citation")` 属性は `axiom`、`theorem`、`lemma`、または `corollary` 宣言に付与します（`verum_fast_parser` は現在 `tactic` 項目上の外側属性を破棄し、`verum audit --framework-axioms` は `Theorem`、`Lemma`、`Corollary`、および `Axiom` 宣言を検査します）：

```verum
@framework(baez_dolan, "HDA §4.2")
axiom baez_dolan_aut_g2() -> Bool;

tactic g2_symmetry() {
    by_axiom("baez_dolan_aut_g2")
}
```

`@framework(id, "citation")` のフレームワーク識別子は、文字列リテラルではなく引用符なしの識別子です。プロジェクト全体のすべてのフレームワーク引用を検査し、特定の公理にどの定理が依存しているかを追跡するには、次を実行します。

```bash
verum audit --framework-axioms
verum audit --dependent-theorems baez_dolan_aut_g2
```

信頼モデルと引用規則については[フレームワーク公理](./framework-axioms.md)を参照してください。

---

## 7. 診断情報とプロファイリング {#7-diagnostics-and-profiling}

### 7.1 タクティク失敗時の診断 {#7-1-tactic-failure-diagnostics}

タクティクがゴールを閉じるのに失敗すると、ベリファイアは失敗したタクティクステップとともに残余ゴールおよびスコープ内の仮定を報告します。

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |     ensures is_sorted(result)
18 | {
19 |     proof by split; all_goals { induction_on(xs) }
   |                                 ^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }
```

### 7.2 検証時間のプロファイリング {#7-2-profiling-verification-time}

定理証明および契約検査を含む検証義務ごとの検証時間を調べるには `--profile-obligation` を、ソルバおよび理論ごとの集計統計には `verum smt-stats` を使用します。

```bash
verum verify src/sort.vr --profile-obligation --export report.json
verum smt-stats
verum smt-stats --json
```

---

## 8. モジュール化されたタクティクのパッケージング {#8-modular-tactic-packaging}

ドメイン固有のタクティク群をモジュールや cog 間で共有するには、専用のモジュールでパラメータ化された `tactic` 項目を宣言し、`public mount` で再エクスポートします。

```verum
module my_cog.ring_tactics;

public tactic apply_ring_law(law: Expr) {
    rewrite(law);
    simp
}

public tactic ring_normalize() {
    repeat {
        first {
            rewrite(ring_add_comm);
            rewrite(ring_mul_comm);
            rewrite(ring_distributive_left);
        }
    };
    simp
}
```

下流のモジュールは、`core.proof.tactics` が 8 つのサブモジュールを再エクスポートするのと同様に、`mount my_cog.ring_tactics.*;` でそのファミリー全体を取り込めます。

---

## 9. タクティクのテスト {#9-testing-tactics}

標準の `@test` 関数で証明状態ヘルパー関数をテストし、代表的な `theorem` 宣言上でカスタム `tactic` 宣言を実行して検証します。

```verum
mount core.math.tactics.{
    TacticProp, TacticResult, ProofState,
    new_proof_state, close_goal, all_solved,
};

@test
fn test_close_single_goal() {
    let st = new_proof_state([TacticProp(1)]);
    assert(!all_solved(st));
    let done = close_goal(st);
    assert(all_solved(done));
}

theorem ring_smoke(a: Int, b: Int): a + b == b + a {
    proof by ring_law()
}
```

単体テストは `verum test`（`--filter` で絞り込み）で実行し、タクティクによって解消される定理は `verum verify` で検証します。

```bash
verum test --filter test_close_single_goal
verum verify src/tactics_test.vr
```

---

## 10. 作成ガイドライン {#10-authoring-guidelines}

次の 5 つの実践的なルールに従うことで、カスタムタクティクを予測可能で保守しやすい状態に保てます。

1. **`repeat` ループをガードする。** 無制限の `repeat { smt }` は決定不能なゴールで回転し続ける可能性があります。停止する簡約ステップを優先するか、失敗し得るステップを `try { ... } else { ... }` で囲んでください（上限付きの `repeat(n)` は EBNF で予約されており、まだパースされない点に注意してください）。
2. **壊れやすい仮定名への依存を避ける。** ユーザーはローカル束縛の名前を変更するため、ローカル変数名をハードコードするのではなく、命題の形状で探索するタクティク（`assumption`、`contradiction`、`rewrite`）を優先してください。
3. **タクティクを純粋に保つ。** タクティクは証明のエラボレーションと探索時に実行されます。外部 I/O や隠れた可変状態に依存しないでください。
4. **明確な失敗理由を提供する。** `fail(...)` を呼び出す際は、呼び出し側が診断に対処できるよう、不足している前提や未対応のゴール形状を含めてください。
5. **フレームワーク公理には必ず出典を明記する。** すべての `@framework(id, "citation")` マーカーには空でない引用文字列が必要です。不正な形式のマーカーは `verum audit --framework-axioms` で失敗します。

---

## 11. 標準ライブラリタクティクの構成 {#11-stdlib-tactic-library-layout}

標準タクティクライブラリ（`core/proof/tactics/`）は、**56 個**のタクティクを宣言する **8 つ**のトピック別ファイルに整理されています（すべて `core/proof/tactics/mod.vr` によって公開再エクスポートされます）。

| ファイル | タクティク | 件数 |
|---|---|:---:|
| `basic.vr` | `refl`, `assumption`, `trivial`, `exact`, `by_axiom` | 5 |
| `arithmetic.vr` | `omega`, `linarith`, `nlinarith`, `ring`, `field`, `norm_num` | 6 |
| `logical.vr` | `intro`, `intro_as`, `split`, `left`, `right`, `witness`, `auto`, `smt`, `blast`, `by_contradiction` | 10 |
| `structural.vr` | `induction`, `destruct`, `destruct_as`, `case`, `cases`, `induction_on` | 6 |
| `rewrite.vr` | `simp`, `simp_with`, `rewrite`, `rewrite_reverse`, `unfold`, `fold`, `change`, `symm`, `trans`, `congr` | 10 |
| `combinators.vr` | `skip`, `fail`, `seq`, `orelse`, `repeat_n`, `repeat_until_done`, `first_of`, `all_goals`, `focus`, `try_tactic`, `solve`, `case_focus`, `per_goal_split` | 13 |
| `forward.vr` | `have`, `apply_with` | 2 |
| `meta.vr` | `quote`, `unquote`, `goal_intro`, `hypotheses_intro` | 4 |

合計: **8 ファイル**にわたる **56 個の宣言済みタクティク**。
`mount core.proof.tactics.*;` はライブラリ全体をスコープに取り込みます。1 つのファミリーのみが必要な場合は、`mount core.proof.tactics.arithmetic.*;` のようなトピック別のインポートが慣用的です。

ドメイン固有の代数的、圏論的、および HoTT タクティク（`ring_law`、`field_law`、`group_law`、`lattice_law`、`category_law`、`category_simp`、`functor_law`、`cubical`、`descent_check`、`topos_simp`、`homotopy`、`oracle`、`norm_num`、`decide`、`assumption`、`contradiction`）は、さらに `core.math.tactics` に配置されています。

---

## 12. タクティクパッケージレジストリ {#12-tactic-package-registry}

`verum_smt::tactic_registry::TacticPackageRegistry` は、ハードコードされたコンパイラ組み込み関数としてではなく、cog 依存関係レイヤーでタクティク名を束縛します。これは 4 つのコンシューマスコープにサービスを提供します。

1. **標準ライブラリ（`Stdlib` スコープ）** — `core.proof.tactics.*`。
2. **ユーザープロジェクト（`Project` スコープ）** — 現在のプロジェクトの `.vr` ファイル内のローカル `tactic` 宣言。
3. **インポートされた cog（`ImportedCog` スコープ）** — プロジェクトマニフェストに追加されたサードパーティ製タクティクパッケージ（例: `verum deps add <package>` 経由）。
4. **Verifier CLI** — 証明スクリプト内のタクティク参照の名前解決。

### 12.1 シャドウイング {#12-1-shadowing}

検索は決定論的な優先順位でスコープを探索します。

```text
Project > ImportedCog (登録順) > Stdlib
```

最初の一致が優先されます。プロジェクトローカルのタクティクは同名のインポート済み cog や標準ライブラリタクティクをシャドウイングし、インポート済み cog 同士の間では先に登録されたパッケージが決定論的に優先されます。

### 12.2 重複登録とスコープ競合 {#12-2-duplicate-registration-and-scope-conflicts}

同じ `(package, name)` の組を 2 回登録すると `E701 duplicate_tactic_registration` が返されます。1 つのパッケージを 2 つの異なるスコープ（たとえば一度は `Project`、もう一度は `Stdlib`）で登録すると `E702 package_scope_conflict` が返されます。

---

## 13. 関連項目 {#13-see-also}

- [証明](./proofs.md) — 組み込みタクティクおよび構造化証明構文。
- [ツール → タクティクカタログ](../tooling/tactic-catalogue.md) — 12 の代数的コンビネータ法則および `verum tactic` CLI サブコマンド。
- [信頼カーネル](./trusted-kernel.md) — ネイティブ証明項を検査するカーネル規則。
- [フレームワーク公理](./framework-axioms.md) — コーパス全体で監査される明示的な信頼引用。
- [リファレンス → タクティク](../reference/tactics.md) — `proof by …` ブロックの構文リファレンス。
