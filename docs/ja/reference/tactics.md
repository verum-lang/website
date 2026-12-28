---
sidebar_position: 10
title: タクティックカタログ
description: すべての組み込みタクティック — シグネチャ、セマンティクス、使い分けの指針。
locale: "ja"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/ja/docs/reference/tactics"
---

# タクティックカタログ {#tactic-catalogue}

タクティックは Verum の証明 DSL における動詞です。タクティックは証明状態――それぞれ仮定のコンテキストを持つ 0 個以上の未解決ゴール――を新しい証明状態へと変換します。`proof by T` は、`T` が証明状態のゴールを 0 個にしたときに成功します。

このページはすべての**組み込み**タクティックのリファレンスです。DSL の構文については [証明 DSL](/ja/docs/language/proof-dsl) を参照してください。

文法:

```ebnf
tactic_expr  = rewrite_tactic
             | intro_tactic
             | ( 'cases' | 'induction' ) , identifier
             | 'exact' , expression
             | tactic_name , [ type_args ] , [ '(' , [ argument_list ] , ')' ]
             | tactic_expr , ';' , tactic_expr
             | '(' , tactic_expr , ')'
             | '{' , { tactic_expr , [ ';' ] } , '}'
             | 'try' , '{' , tactic_expr , '}' , [ 'else' , '{' , tactic_expr , '}' ]
             | 'repeat' , [ '(' , integer_lit , ')' ] , '{' , tactic_expr , '}'
             | 'first' , '{' , tactic_expr , { ';' , tactic_expr } , '}'
             | 'first' , '[' , tactic_expr , { ',' , tactic_expr } , ']'
             | 'all_goals' , '{' , tactic_expr , '}'
             | 'focus' , '(' , integer_lit , ')' , '{' , tactic_expr , '}' ;

tactic_name  = 'auto' | 'simp' | 'ring' | 'field' | 'omega' | 'blast' | 'smt'
             | 'trivial' | 'assumption' | 'contradiction' | 'induction' | 'cases'
             | 'rewrite' | 'unfold' | 'apply' | 'exact' | 'intro' | 'intros'
             | 'cubical' | 'category_simp' | 'category_law' | 'descent_check'
             | identifier ;
```

## クイックスタート {#quick-start}

実行可能な `fn main()` とともに、`theorem` 宣言内で `proof by auto` を使って算術恒等式を自動的に証明します。

```verum
theorem id_add(x: Int): x + 0 == x {
    proof by auto
}

theorem double_eq(a: Int, b: Int): (a + b) + 0 == b + a {
    proof by auto
}

fn main() {
    assert_eq(12 + 0, 12);
    assert_eq((4 + 9) + 0, 9 + 4);
    print("tactics ok");
}
```

## 自明なタクティック {#trivial-tactics}

### `trivial` {#trivial}

定義上真であるゴール（`true`、`0 <= 0`、`forall x: Unit. x == ()`、単純な反射的等式など）を解きます。

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

ゴールが現在の仮定の 1 つと**厳密に一致する**場合にそのゴールを閉じます。

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

仮定に論理的矛盾（たとえば `h: False` や、`a > b` と `a <= b` の両方など）が含まれている場合、任意のゴールを閉じます。

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## 導入タクティック {#introduction-tactics}

### `intro` {#intro}

ゴールから 1 つの変数または仮定を導入します。

- `forall x: T. P(x)` → コンテキストに `x: T` を追加し、ゴールを `P(x)` にします。
- `P -> Q` → コンテキストに `h: P` を追加し、ゴールを `Q` にします。

```text
// ゴール: forall n: Int. n == n
proof {
    intro n;
    // 現在: n: Int, ゴール: n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

ゴールが `forall` でも含意でもなくなるまで `intro` を繰り返します。よく使われる導入の初手です。

### `exact(term)` {#exact-term}

厳密な証明項を直接与えます。呼び出し側が証拠項（ウィットネス）をすでに持っている場合に使用します。

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

補題または仮定を適用します。ゴールを補題の結論と照合し、残りの前提が新しいサブゴールになります。タクティックバックエンドは、推論された同じ引数を結論およびすべての前提に代入します。推論できるのは宣言された補題パラメータのみであり、関数名や述語名は固定のままです。明示的な引数はその式構造を保持し、宣言されたアリティと一致しなければなりません。ゴールに合わせるために別の推論値へ置き換えることはできません。存在束縛子は全称インスタンス化可能な補題パラメータではありません。

```text
// ゴール: 0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## 簡約タクティック {#simplification-tactics}

### `simp` {#simp}

書き換えに基づく簡約器です。組み込みの簡約補題集合とスコープ内の等式を、不動点に達するまで適用します。

```text
proof by simp
```

`simp` は代数的な恒等式、自明なコンテナ操作、標準ライブラリの補題に対して最初に試すべきタクティックです。

Verum には名前付き引数呼び出しの構文がありません。簡約に追加の補題を渡すには `simp_with([lemma1, lemma2])` を使用してください。タクティックバックエンドは、特定の仮定の変換を検証できるようになるまで `simp at hypothesis` を拒否します。要求された操作の代わりに定義展開やゴール簡約を代用することはありません。

### `unfold(name)` {#unfold-name}

定義を 1 ステップ展開します。不透明性（opacity）のために `simp` が進まないときに有用です。

```text
proof {
    unfold is_sorted;          // 述語を展開する
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

与えられた等式によってゴールを左から右へ書き換えます（`rewrite` またはその短縮エイリアス `rw`）。右から左（逆方向）への書き換えには、等式項の前に `<` を置きます（`rewrite < eq`）。証明バックエンドでサポートされている場合は、任意の `at hyp` 句で仮定を対象にできます。

```text
proof {
    rewrite add_comm(a, b);    // `a + b` を `b + a` に置換
    rewrite < add_zero(a);     // 逆方向
    simp
}
```

## 算術タクティック {#arithmetic-tactics}

### `omega` {#omega}

**プレスバーガー算術**――+、−、定数倍、＜、≤、＝、≠、および限量子を含む線形整数算術――の決定手続きです。

次のものを解きます。

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

非線形なゴールは解き**ません**（`a * b == b * a` は失敗する場合があり、`a * a >= 0` は失敗します）。それらには `ring` を使用してください。

### `ring` {#ring}

可換環における等式――`Int`、`Float`、`Rational`、およびユーザー定義の環における多項式恒等式――を決定します。

```verum
proof by ring          // (a + b)² = a² + 2ab + b² などに対して
```

### `field` {#field}

`ring` と同様ですが体（field）上で動作し、非ゼロ元による除算を許容します。分母が非ゼロであることを示す仮定が必要です。

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## 構造的タクティック {#structural-tactics}

### `induction(target)` {#induction-target}

レガシータクティックバックエンドは符号付き整数帰納法をサポートしています。0 における証明義務、非負の `k` に対する `k + 1` における証明義務、非正の `k` に対する `k - 1` における証明義務を生成します。定理の事前条件は各ターゲットに代入されます。無関係な先行値に対しては付与されません。

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
    proof by induction on n {
        case _ => auto,
        case _ => auto,
        case _ => auto
    };
```

生成されるすべての証明義務には分岐が必要です。記述された分岐証明は、元のゴールが自動的に決定可能であるかどうかにかかわらず検査されます。`have` は実際に生成されたコンテキストから証明されなければならず、帰納法の仮定を勝手に捏造することはできません。名前付きコンストラクタパターン、一般的な構造的帰納法、累積帰納法（strong induction）、整礎帰納法にはこのバックエンドがまだ提供していない検査済み型付き除去子が必要であり、明示的に拒否されます。

### `cases(target)` {#cases-target}

名前付きタクティックは、ブール値パラメータまたは選言的な仮定を場合分けできます。構造化ケースでは束縛を含まないリテラルパターンまたは明示的な述語を使用します。これらはガードの網羅性を証明し、すべての分岐で元の結論を確立しなければなりません。束縛子やコンストラクタパターンには、別途型付き対応証拠が必要です。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

強力な構造的探索です。`intro`、場合分け（`cases`）、`simp`、`assumption`、および有界な補題適用を試みます。`auto` では力不足だが、ゴールが依然として命題論理的または単純な限量子構造である場合に最適です。

## 自動化 {#automation}

### `auto` {#auto}

主力タクティックです。`intros`、`simp`、`assumption`、`omega`、およびスコープ内の補題に対する有界探索を組み合わせます。`@verify(formal)` 関数でタクティックが指定されていない場合のデフォルトです。

`auto` は**パラメータを取りません** — `tactic auto() { auto }`。`depth`、`lemmas`、`timeout` といった設定を渡すことはできず、言語には名前付き引数呼び出しの構文自体が存在しません。`grammar/verum.ebnf` における `arg_list` は式のリストであるため、`auto(depth = 8)` と書くと `depth = 8` が代入としてパースされ、`unbound variable: depth` で失敗します。

ライブラリ側でタクティックにバリエーションを持たせる方法は、オプションの受け渡しではなく**別のタクティック**を用意することです（`simp()` に対する `simp_with(lemmas)`、`intro()` に対する `intro_as(name)`、`destruct(var)` に対する `destruct_as(...)`）。探索に追加の補題を含めるには、次のように明示的に名前を指定します。

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

ゴールを SMT レイヤー（単一のアダプタ、またはルーターによって選択されたポートフォリオ）に渡します。[verification/smt-routing](/ja/docs/verification/smt-routing) を参照してください。

```text
proof by smt
```

`smt` も同様にパラメータを取りません — `tactic smt() { smt }`。バックエンド、論理（logic）、タイムアウトは呼び出し引数ではなくルーターの判断に委ねられます。それを制御する仕組みについては [verification/smt-routing](/ja/docs/verification/smt-routing) を参照してください。

## キュービカル型理論 {#cubical-type-theory}

### `cubical` {#cubical}

キュービカル型理論における `transport`、`hcomp`、およびコヒーレンス法則を用いたキュービカル推論によって等式を解きます。パス `HottPath<T>(a, b)` を含む証明に必要です。

[verification/cubical-hott](/ja/docs/verification/cubical-hott) を参照してください。

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## 圏論 {#category-theory}

### `category_simp` {#categorysimp}

可換図式および圏論的恒等式を簡約します。`id ; f = f`、`f ; (g ; h) = (f ; g) ; h`、関手則、モナド則、随伴則を認識します。

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

`core.math.tactics` において `tactic category_law<C: Category>()`（値パラメータなし）として宣言されています。圏論的ゴールに対して自動的にディスパッチし、法則名の引数を取らずに恒等射則、結合則、および関手則・モナド則を適用します。

### `descent_check` {#descentcheck}

被覆の圏上の構成が整合する（cohere）ことを検証します。層理論的（sheaf-theoretic）およびスキーム理論的（scheme-theoretic）な検証コンテキストで使用されます。

## コンビネータ {#combinators}

### `;`（順次実行） {#sequencing}

タクティックを順番に実行します。よく使われるイディオム:

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

`t` が失敗した（ゴールを変更せずに残した、またはエラーになった）場合に、代わりに `t2` を実行します。

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

`try { t } else { trivial }` の短縮形です。`t` が何もしなくても決して失敗しません。

### `repeat { t }` と `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` は進展が止まるまで `t` を適用します（`TacticExpr::Repeat(Heap<TacticExpr>)`）。上限付きの `repeat(n) { t }` 形式は `grammar/verum.ebnf` で予約されており、`verum_fast_parser` およびタクティック評価器ではまだ受理されません。

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

各 `t_i` を順番に試し、最初に成功したものが採用されます。すべて失敗した場合、`first` は失敗します。

```text
proof by first {
    omega ;         // 軽量で、多くの場合成功する
    ring ;
    smt             // 重いが最後の手段
}
```

### `all_goals { t }` {#allgoals-t}

直前のタクティックによって生成された各サブゴールに `t` を適用します。

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

実装されているインデックスなしの形式は、アクティブなゴールに `t` を適用します。明示的なゴールスタックに対するインデックス指定の選択はこのタクティック表面構文ではサポートされていないため、分岐を選択する目的で `focus(i)` に依存しないでください。分岐ごとに異なる証拠が必要な場合は、明示的な検査済み `case` 本体を使用してください。

## ユーザー定義タクティック {#user-defined-tactics}

:::caution{title="tactic 本体はパースされるが検査されない"}

名前解決と型検査は `tactic` 本体の内部に入りません。次の同じ 2 行は `fn` 内では拒否され、`tactic` 内では受理されます。

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // 受理される、rc=0
    let best: Int = "not an int";                 // 受理される、rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

捕捉されるのは構文上の破損のみです（パーサーは本体内部を処理するため）。したがって、`tactic` を含むファイルに対して `verum check` がエラーなしで通っても、タクティック本体が何を参照しているかや型が整合しているかについては何も保証しません。このページの本体例はその構造を示すイラストとして読み、独自のタクティックを書く際はコンパイラの支援が期待できない前提で記述してください。

:::

`tactic name<generics>(params) { body }` は、組み込みタクティックとユーザー定義タクティックを合成するタクティックを宣言します。タクティックは多相・型付き・構造化されており、デフォルト値付きの型付きパラメータや開いた型変数を取り、通常のコンビネータに加えて `let`、`match`、`if`、`fail` を用いて証明探索を構築できます。

### 最小形式 {#minimal-form}

```verum
tactic arith_full(x: Int) {
    try { simp };
    try { unfold definition_of_foo };
    first { omega ; ring ; smt }
}

theorem use_it(a: Int, b: Int)
    ensures 2 * (a + b) == 2 * a + 2 * b
{
    proof by arith_full(a + b)
}
```

### ジェネリックタクティック {#generic-tactics}

タクティックは型によってパラメータ化できます。一度書いて理論のすべてのモデルに適用するために不可欠です。

```verum
tactic category_law<C>() {
    repeat {
        first {
            rewrite(C.assoc);
            rewrite(C.id_left);
            rewrite(C.id_right);
        }
    };
    simp
}

tactic functor_law<F>() {
    repeat {
        first {
            rewrite(F.map_id);
            rewrite(F.map_compose);
        }
    };
    category_law<F>()
}
```

呼び出し箇所では山括弧で型引数を渡します: `category_law<C>()`、`functor_law<F.Source>()`。

### 型付きパラメータ {#typed-parameters}

パラメータには古典的な*カインド*形式（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`）および任意の具象型の両方を指定できます。省略可能なデフォルト値は `= expr` で与えます。

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop> = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else {
                fail("oracle candidate rejected by SMT backend")
            }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle は登録されたメタ関数ではない"}

`@llm_oracle` は `verum_ast::meta_fn::REGISTRY` に登録されていません。通常の式位置では、未知の `@name(...)` の呼び出しは `error<E0410>: unknown meta-function` で拒否されます。（`TacticProp` を使用する `core/math/tactics.vr` などの）`tactic` 本体の内部では、本体は型検査なしでパースされます。上のブロックはオラクルタクティックの意図された構造として読んでください。以下のパラメータカインド表は影響を受けません。
:::

| パラメータカインド | 意味                                                        |
|--------------------|-------------------------------------------------------------|
| `Expr`             | 任意の式 — そのまま束縛され、本体に代入される               |
| `Type`             | 型式                                                        |
| `Tactic`           | 高階タクティック（タクティックを受け取るタクティック）      |
| `Hypothesis`       | スコープ内の仮定を指す単一の識別子                          |
| `Int`              | 整数リテラル                                                |
| `Prop`             | 第一級命題                                                  |
| *任意の型*         | 任意の型付きパラメータ — `Float`、`List<T>`、`Maybe<U>`、…  |

### 構造化されたタクティック本体 {#structured-tactic-bodies}

タクティック本体は単なるコンビネータの列ではなく、ローカル状態を引き回したり値によって分岐したりできます。

- `let name: T = expr;` — ローカル束縛（Lean のモナディックな `let x ← …` に相当）。束縛された値は後続のタクティック列で利用できます。
- `match scrutinee { P => tactic, … }` — パターンに基づく分岐。各アームは完全なタクティック式です。
- `if cond { t1 } else { t2 }` — 条件付きタクティック実行。
- `fail("reason")` — 診断メッセージとともにこの証明分岐を中止します。リカバリのために外側の `try`/`first` コンビネータへ制御を渡します。

### 文法 {#grammar}

```ebnf
tactic_decl =
    'tactic' , identifier , [ generics ] ,
    '(' , [ tactic_param_list ] , ')' ,
    [ where_clause ] , tactic_body ;

tactic_param  = identifier , ':' , tactic_param_type ,
                [ '=' , expression ] ;

tactic_param_type = 'Expr' | 'Type' | 'Tactic' | 'Hypothesis' | 'Int'
                  | 'Prop' | type_expr ;

tactic_body   = tactic_expr | '{' , { tactic_stmt } , '}' ;

tactic_stmt =
      'let'   , identifier , [ ':' , type_expr ] , '=' , expression , ';'
    | 'if'    , expression , '{' , tactic_expr , '}' ,
                [ 'else' , ( 'if' , expression , '{' , tactic_expr , '}'
                           | '{' , tactic_expr , '}' ) ]
    | 'match' , expression , '{' ,
                match_arm , { ( ',' | ';' ) , match_arm } , [ ',' | ';' ] , '}'
    | 'fail'  , '(' , expression , ')'
    | tactic_expr , [ ';' ] ;
```

## 早見表：どれをいつ使うか {#cheat-sheet-when-to-reach-for-which}

| ゴールの種類                                | まず試すもの    | フォールバック                      |
|---------------------------------------------|-----------------|-------------------------------------|
| 自明な等式                                  | `trivial`       | —                                   |
| `H ⊢ H`                                     | `assumption`    | —                                   |
| 線形整数算術                                | `omega`         | `smt`                               |
| 多項式恒等式                                | `ring`          | `field`, `smt`                      |
| 符号付き整数帰納法                          | `induction`     | 生成された各証明義務に対して `auto` |
| 1 回限りの場合分け                          | `cases`         | `blast`                             |
| 既知の補題による書き換え                    | `rewrite`       | `simp_with([...])`                  |
| 名前付き定義の展開                          | `unfold`        | `simp`                              |
| 不明 — 一般の SMT 理論                      | `smt`           | `auto`                              |
| キュービカルパス / HoTT                     | `cubical`       | —                                   |
| 圏 / 関手 / モナド則                        | `category_simp` | `category_law`                      |
| 「証拠項（ウィットネス）を持っている」      | `exact`         | `apply`                             |
| 「全称限量子と含意を除去する」              | `intros`        | `auto`                              |
| 分からない — エンジンに試させる             | `auto`          | `smt`, `blast`                      |

## 関連項目 {#see-also}

- **[証明 DSL](/ja/docs/language/proof-dsl)** — theorem/lemma/axiom 宣言、`calc`、構造化証明。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** — `smt` が単一アダプタとポートフォリオをどう選択するか。
- **[verification/cubical-hott](/ja/docs/verification/cubical-hott)** — `cubical` タクティックの詳細。
- **[cookbook/calc-proofs](/ja/docs/cookbook/calc-proofs)** — calc チェーンの例。
