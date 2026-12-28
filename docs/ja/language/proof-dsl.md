---
sidebar_position: 27
title: 証明 DSL
description: Verum における定理、補題、タクティク、計算証明。
locale: "ja"
canonicalId: "language/proof-dsl"
canonicalSha256: "cdc03b65601071d1"
slug: "/ja/docs/language/proof-dsl"
---

# 証明 DSL {#the-proof-dsl}

Verum の証明 DSL は、篩型や `ensures` 句を超えた形式検証のための言語レベルのサーフェスです。ソースコード内で直接定理を記述・証明し、カスタムタクティクを書き、機械検証可能な証明書を抽出できます。

本ページでは `theorem`、`lemma`、`axiom`、`corollary`、`tactic`、`calc`、および構造化証明（`have`/`show`）の構文と意味論を解説します。タクティクのカタログについては **[reference/tactics](/ja/docs/reference/tactics)** を、エンジンがバックエンドを選択する仕組みについては **[verification/smt-routing](/ja/docs/verification/smt-routing)** を参照してください。

:::caution{title="tactic 本体はパースされるが検査されない"}

名前解決および型検査は `tactic` 本体の内部に入りません。次の同じ2行は `fn` の内部では拒否され、`tactic` の内部では受理されます。

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // 受理される、rc=0
    let best: Int = "not an int";                 // 受理される、rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

パーサ自体は本体に入るため構文エラーのみは検出されます。したがって、タクティクを含むファイルに対するクリーンな `verum check` の結果は、そのタクティク本体が何を参照しているかや型が整合しているかについては何も保証しません。本ページの本体例は形式のイメージを示すものとして読み、独自に記述する際はコンパイラの支援は得られないものと考えてください。

:::

## クイックスタート {#quick-start}

具体的な整数で恒等式を検証する実行可能な `fn main()` とともに、`proof by auto` で自動的に証明が完結する `theorem` と `lemma` を記述します:

```verum
theorem add_zero_right(n: Int): n + 0 == n {
    proof by auto
}

lemma add_comm(a: Int, b: Int): a + b == b + a {
    proof by auto
}

fn main() {
    let a = 14;
    let b = 28;
    assert_eq(a + 0, a);
    assert_eq(a + b, b + a);
    print(f"proof-dsl ok: {a + b}");
}
```

## 5つの宣言形式 {#five-declaration-forms}

### `theorem` — 標準形式 {#theorem-the-canonical-form}

定理（theorem）は、証明を伴う名前付きの命題です。

```verum
theorem add_comm(a: Int, b: Int)
    ensures a + b == b + a
{
    proof by auto
}
```

- パラメータリストは全称量化される変数を与えます。
- `requires` / `ensures` は事前条件と事後条件を記述します。
- 1 つ以上の `ensures` 節の後に `: P` が続く場合、同じ仮定のもとで各事後条件と `P` の両方を証明する必要があります。
- `proof` 本体は証明項（タクティク式、明示的な項、または構造化ブロック）です。

### `lemma` — 補助的結果 {#lemma-auxiliary-results}

構文上は `theorem` と同一であり、他の証明の内部でのみ使われる補助的な定理を意図しています。補題は名前がスコープ内にあるとき、タクティク探索（`auto`、`blast`、`smt`）に参加します。

```verum
lemma mod_periodic(n: Int, k: Int)
    requires k > 0
    ensures (n + k) % k == n % k
{
    proof by omega
}
```

### `axiom` — 未証明の仮定 {#axiom-unproven-assumptions}

`axiom` は証明なしに命題を宣言します。コンパイラはこれを受理しますが、**certified** 検証戦略は推移的に公理に依存する証明の完了を拒否します（これにより公理の使用が可視化され、監査可能になります）。

公理の本体はそれが主張する命題であり、パラメータにわたって全称量化されます。`ensures` を使うのが標準的な記述方法です。

```verum
// forall a, b. a + b == b + a
axiom add_comm(a: Int, b: Int)
    ensures a + b == b + a;

// forall a, b, c. a + (b + c) == (a + b) + c  AND  0 + a == a  AND  a + 0 == a
axiom group_laws(a: Int, b: Int, c: Int)
    ensures (a + b) + c == a + (b + c),
            0 + a == a,
            a + 0 == a;

// forall x. x > 0 → x * x > 0
axiom positive_square(x: Int)
    requires x > 0
    ensures x * x > 0;
```

意味論：

| 存在する句                      | 主張される命題                       |
|---------------------------------|--------------------------------------|
| `ensures E₁, …, Eₙ`             | `E₁ ∧ … ∧ Eₙ`                        |
| `requires R` + `ensures E`      | `R → E`                              |
| `requires R₁, …, Rₖ` (レガシー) | `R₁ ∧ … ∧ Rₖ`（ensures として扱う）  |
| どちらもない                    | `true`                               |

使用は最小限にとどめてください — 各公理は信頼モデルの抜け穴となります。

#### プロトコルレベルの公理 {#protocol-level-axioms}

公理はプロトコル本体の内部にも配置できます。それらはプロトコルの**理論（theory）**の一部となり、そのプロトコルに対するすべての `implement` ブロックは各公理に対する証明義務を負うことで、プロトコルのモデル理論的解釈を強制します。

> `implement P for T` ブロックが理論 `P` のモデル**である**とは、`P` のすべての公理が `T` の具象演算に対して成り立つ場合をいう（かつその場合に限る）。

```verum
type Group is protocol {
    type Elem;
    fn unit() -> Self.Elem;
    fn mul(a: Self.Elem, b: Self.Elem) -> Self.Elem;
    fn inv(a: Self.Elem) -> Self.Elem;

    axiom assoc(a: Self.Elem, b: Self.Elem, c: Self.Elem)
        ensures Self.mul(Self.mul(a, b), c) == Self.mul(a, Self.mul(b, c));
    axiom left_unit(x: Self.Elem)
        ensures Self.mul(Self.unit(), x) == x;
    axiom left_inv(x: Self.Elem)
        ensures Self.mul(Self.inv(x), x) == Self.unit();
};
```

検証時、すべての `implement P for T` ブロックは `P` の各公理を `T` の具象演算に対してインスタンス化し、フェイルクローズで検査します。

- `implement` ブロック内の明示的な `proof <name> by <tactic>;` 句は、`P` で宣言された公理と一致している必要があり（未知の名前は拒否されます）、許可されていない `admit` / `sorry` を用いずにすべてのサブゴールを閉じなければなりません。
- 明示的な `proof` 句を持たないプロトコル公理は検証バックエンド（`auto`）によって自動的に証明（discharge）され、法則に違反する実装は暗黙的に受理されるのではなく反例をもって反証されます。

### `corollary` — 系 {#corollary-consequences}

系（corollary）は、ある帰結を明示的な命題または事後条件として記述します。その証明は定理や補題と同じ検査済みメカニズムを用います。`corollary` という名前だけでは仮定や他の宣言への依存関係は導入されません。

```verum
corollary add_zero_right(a: Int)
    ensures a + 0 == a
{
    proof by simp
}
```

### `tactic` — カスタム証明戦略 {#tactic-custom-proof-strategies}

ユーザー定義タクティクは既存のタクティクを組み合わせて新しい戦略を構成します。

```verum
tactic arith_closure(n: Int) {
    simp;
    rewrite mod_periodic(n);
    omega
}
```

名前付きタクティクは任意の場所の `by` 位置に配置できます。

```verum
theorem closure_test(n: Int, k: Int)
    requires k > 0
    ensures (n * 2 + k) % k == (n * 2) % k
{
    proof by arith_closure(n * 2)
}
```

タクティクは**ジェネリック**で**型付き**かつ**構造化**されています。1つのタクティク宣言で以下を行えます。

- 型変数を開く — `tactic category_law<C>() { … }`（`category_law<F.Source>()` で呼び出す）
- デフォルト値付きの型付きパラメータを取る — `oracle(goal: Prop, confidence: Float = 0.9)`
- モナド的合成およびパターン駆動の証明探索のために、本体内で `let`、`match`、`if`/`else`、`fail` を使用する

```verum
tactic oracle(goal: Prop, confidence: Float = 0.9) {
    let candidates: Giry<Prop> = @llm_oracle(goal);
    let best: Maybe<Prop>      = sample_above(candidates, confidence);
    match best {
        Maybe.Some(proof_term) => {
            apply(proof_term);
            try { smt } else { fail("oracle candidate rejected by SMT") }
        },
        Maybe.None => fail("oracle confidence below threshold"),
    }
}
```

:::warning{title="@llm_oracle はコンパイラに登録されたメタ関数ではない"}

式位置にあるすべての `@name(...)` は、型推論の前に単一の `verum_ast::meta_fn::REGISTRY` 権威に対して検査されます。`@llm_oracle` はコンパイラに登録されたメタ関数でもスコープ内の `meta` 宣言でもないため、検査対象コードで呼び出すと、`Unit` として型付けされたり `nil` にローワリングされたりするのではなく、即座に

    error<E0410>: unknown meta-function `@llm_oracle`

として拒否されます（未展開のローカル `meta` 宣言への呼び出しも同様に `error<E0441>` で拒否されます）。`tactic` 本体の内部では（上記のように）型検査が本体に入らないため、そこではパーサの `E0410` 警告のみが適用されます。`core/math/tactics.vr` では、`tactic oracle` に（`@cfg` 機能ゲートではなく）`@verify(formal)` がテンプレートタクティクとして付与されています。上記のコードブロックは実行可能なコードではなく、オラクルタクティクの意図された形を示すものとして読んでください。
:::

完全な文法、パラメータ種別表、およびコンビネータのリファレンスについては **[reference/tactics — User-defined tactics](/ja/docs/reference/tactics#user-defined-tactics)** を参照してください。

## 3つの証明本体形式 {#three-proof-body-shapes}

```ebnf
proof_body       = 'proof' , ( proof_by_tactic | proof_by_term | proof_structured ) ;
proof_by_tactic  = 'by' , tactic_expr ;
proof_by_term    = '=' , expression ;
proof_structured = '{' , { proof_step } , '}' ;
```

### `proof by tactic` {#proof-by-tactic}

コンパクトな形式です。タクティク式には単一のタクティク、シーケンス（`t1; t2`）、または任意のコンビネータを指定できます。

```verum
theorem distributivity(a: Int, b: Int, c: Int)
    ensures a * (b + c) == a * b + a * c
{
    proof by ring
}
```

構造化された `proof by induction`、`proof by cases`、または `proof by contradiction` メソッドは独自の分岐証明を所有します。このようなメソッドの後ろにさらにタクティクを続けることは拒否されます（後続のタクティクが破棄されることはないためです）。分岐の証拠はそのメソッド内部に記述してください。`induction path; exact(base)` のようなケースブロックを持たない名前付き消去タクティクは通常のタクティクシーケンスのままです。サポート状況は選択された証明バックエンドに依存します。

証明構文は、提供された証拠を破棄することなく検査されます。強帰納法（strong induction）および整礎帰納法（well-founded induction）はそれぞれ固有のメソッド識別子を保持し、整礎帰納法には `ordered_by` 関係が必要です。レガシーのタクティクバックエンドは、検査済みの消去子（eliminator）および整礎性の証拠がない場合、両メソッドを拒否し、通常の帰納法で代替することはありません。未知のメソッド名は拒否されます。個々の構造化証明ステップとして使用されるネストされたメソッド本体や項本体、`using` 修飾子、および未対応のタクティク設定ブロックも拒否されます。名前付き仮説には通常の型付き定理パラメータを使用し、系の結論は明示的に記述してください。`verum_fast_parser` はレガシーな `given` 句および `from` 句（古い `grammar/verum.ebnf` 生成規則にのみ残存）を拒否し、`proof by cases on <expr> { case ... }` を受理します。

構造化証明の `let` 束縛に対する型注釈は構文木に保持されます。保持と検証は別であり、レガシーのタクティクバックエンドはスコープ、型付け、および定義可能性（definedness）を検査しないため、ローカル定義、存在記号の証人抽出、およびパターン束縛演算を拒否します。計算された値を仮定された命題に変換したり、既存の自由名に関する等式を導入したりしてはなりません。チェック済み証明書を生成する形式については、[ソース証明プロファイル](../tooling/proof-repl.md)で規定されています。

### `proof = term` {#proof-term}

証明項 — 命題の型を持つ明示的な式です。すでに構成的な証人（constructive witness）を持っている場合に使用します。

```verum
mount core.math.hott.{HottPath, refl};

theorem eq_refl<T>(x: T) -> HottPath<T>(x, x)
{
    proof = refl(x)
}
```

証明項は依存型と相互運用でき、本体は型レベルの通常の式になります。

### 構造化証明 — `proof { ... }` {#structured-proofs-proof}

人間が読みやすい、中間事実に名前を付けながら段階的に進める証明です。

```verum
theorem nonnegative_double(n: Int)
    requires n >= 0
    : n * 2 >= 0
{
    proof {
        have lower_bound: n >= 0 by assumption;
        show n * 2 >= 0 by omega;
    }
}
```

- `have name: prop by ...` は中間命題を検証してからコンテキストに追加します。正当化理由を省略しても帰納法の仮定は付与されません。
- `show prop by ...` は宣言された命題を検証します。外側の証明も自身の結論を閉じる必要があります。
- 単独のタクティクは現在のアクティブなゴールに対して検査されます。他のタクティクであれば定理を証明できたとしても、失敗はエラーになります。
- `obtain` はパースされますが、スコープ付き証人導入が未検査であるため、レガシーバックエンドはこれを拒否します。

### ケース網羅性と帰納法の証明義務 {#case-coverage-and-induction-obligations}

ガード付きケースは、まずガードが元のコンテキストを網羅していることを証明し、次に各ガードの下で元の結論を検査します。パターンと `where` ガードは連言（論理積）で結合されます。重複するガードは許可されますが、網羅性の欠如は許可されません。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

レガシーのタクティクバックエンドでは、整数帰納法は「ゼロ」「非負の後者ステップ」「非正の前者ステップ」の3つの義務を使用します。定理 `H(n) → P(n)` に対して、ステップ仮定は `H(n) → P(n)` であり、事前条件はステップの実際のターゲットで検査されます。これは負の値を含む数学的整数領域全体をカバーします。固定幅のマシン算術との対応関係を確立するものではありません。

生成された帰納法の証明義務はワイルドカード分岐を順番に受理します。名前付きコンストラクタパターンには型付き対応証拠が必要であり、このバックエンドでは拒否されます。完全な例については[タクティクリファレンス](/ja/docs/reference/tactics#induction-target)を参照してください。レガシーバックエンドは、リプレイされたネイティブカーネル証明書ではなく、タクティク／SMT による証明完了（discharge）を報告します。ソース証明プロファイルは、サポートされる独自のフラグメントと独立したリプレイ要件を保持します。

## 計算証明 — `calc` {#calculational-proofs-calc}

それぞれが正当化された関係の連鎖であり、代数的な式変形に有用です。

```verum
theorem chain(a: Int, b: Int)
    ensures (a + b) * (a + b) == a * a + 2 * a * b + b * b
{
    proof {
        calc {
            (a + b) * (a + b)
            == { by ring }           a * a + a * b + b * a + b * b
            == { by simp }           a * a + a * b + a * b + b * b
            == { by ring }           a * a + 2 * a * b + b * b
        }
    }
}
```

関係には `==`、`!=`、`<`、`<=`、`>`、`>=` のいずれかを使用できます。各ステップの正当化理由は、指定されたタクティクまたは補題に引き渡されます。

## タクティクコンビネータ {#tactic-combinators}

タクティク文法は、より大きな戦略を構築するための5つのコンビネータをサポートしています。

| コンビネータ                         | 意味                                                      |
|--------------------------------------|-----------------------------------------------------------|
| `t1 ; t2`                            | `t1` を適用し、残りのゴールに `t2` を適用する。           |
| `try { t } else { t2 }`              | `t` を実行し、失敗した場合は `t2` にフォールバックする。  |
| `try { t }`                          | `t` を実行し、失敗しても何もしない。                      |
| `repeat { t }`                       | 失敗するまで `t` を繰り返す（回数制限付きは `repeat(n) { t }`）。 |
| `first { t1 ; t2 ; t3 }`             | 成功する最初の `t*` を適用する。                          |
| `all_goals { t }`                    | 未解決のすべてのゴールに `t` を適用する。                 |
| `focus(i) { t }`                     | 未解決の *i* 番目のゴールにのみ `t` を適用する。          |

例：

```verum
tactic cleanup() {
    try { simp };
    all_goals {
        first {
            omega;
            ring;
            assumption
        }
    }
}
```

## 組み込みタクティクカタログ {#built-in-tactic-catalogue}

簡潔な概要です — シグネチャと反例については [reference/tactics](/ja/docs/reference/tactics) を参照してください。

| グループ      | タクティク                                                              |
|---------------|-------------------------------------------------------------------------|
| 自明 (Trivial) | `trivial`, `assumption`, `contradiction`                                |
| 導入          | `intro`, `intros`, `exact`, `apply`                                     |
| 簡約          | `simp`, `unfold`, `rewrite`                                             |
| 算術          | `omega` (Presburger 算術), `ring` (可換環), `field`                     |
| 構造的        | `induction`, `cases`, `blast`                                           |
| 自動化        | `auto`, `smt`                                                           |
| キュービカル  | `cubical`                                                               |
| 圏論          | `category_simp`, `category_law`, `descent_check`                        |

`auto` は主力タクティクであり、`simp`、`assumption`、およびスコープ内の仮定や補題にわたる有界探索を組み合わせます。

`smt` は**ケイパビリティルータ**によって選ばれたバックエンドとともに SMT エンジンへディスパッチします — [verification/smt-routing](/ja/docs/verification/smt-routing) を参照してください。

## `@verify` との連携 {#interaction-with-verify}

`@verify(formal)` と `ensures` 句を持つ関数は、その関数の境界に無名の定理を生成することと等価です。

```verum
@verify(formal)
fn add(a: Int, b: Int) -> Int
    where ensures result == a + b
{
    a + b
}
```

これは検証器にとって次と同じです。

```verum
theorem _add_post(a: Int, b: Int)
    ensures add(a, b) == a + b
{
    proof by auto
}
```

`@verify(formal)` が失敗した場合は、明示的な `theorem` 形式に落とし込んで構造化証明を書き、`auto` がゴールを閉じられなかった理由を診断できます。

### 定理における `@verify` の配置 {#verify-placement-on-theorems}

`theorem` の前の宣言属性位置に加えて、属性を**パラメータリストと契約句の間**に配置することもできます — これは HoTT / ∞-トポス標準ライブラリで使われている記法です。

```verum
theorem day_conv_symmetric<C: Category<Int, Int>>(
    base: Int, f: Presheaf<C>, g: Presheaf<C>, c: Int,
)
    @verify(formal)
    ensures day_conv(base, f, g).base_cat
         == day_conv(base, g, f).base_cat
    proof by auto;
```

この例は Day 畳み込みモジュール内部からの抜粋です。その契約は、前層（presheaf）を入れ替えても保持されている基底圏ハンドルが不変であることを検査します。

パーサは宣言途中の `@attr(args)` 属性を先頭の属性と並べて宣言の属性リストに付与するため、検証アドミッションはどちらの配置であっても要求されたモード（`formal | certified | runtime`）を同一に尊重します。

## 量化子 {#quantifiers}

量化子式は、仕様、篩型、タクティク引数など、式が期待される場所ならどこにでも出現できます。

```verum
theorem additive_identity(): forall n: Int. n + 0 == n
    proof by smt;

theorem zero_exists(): exists n: Int. n == 0
    proof by smt;
```

これらはソルバによって証明される文です。存在前提はその記述された制約のみを提供します。非負の証人が存在するからといって、任意の上界未満の証人が存在するわけではありません。バックエンドが補題をインスタンス化する際、型付きまたはガード付きの量化子を消去することもできません。

完全な文法については[量化子](/ja/docs/language/quantifiers)を参照してください。

## 信頼境界と証明書 {#trust-boundaries-and-certificates}

検証注釈はモードを要求するものであり、証明が検査されたことの証拠ではありません。ソルバによる証明完了、ネイティブ証明検査、外部変換、および実行可能コードとの対応関係は、それぞれ異なる信頼境界を持ちます。

[ネイティブソースプロファイル](/ja/docs/tooling/native-proof-replay)は、両方のネイティブ検査アルゴリズムを用いてサポート対象のソース判断を検査します。論理プロファイルは依存型と同一性証明を保持し、有限関数プロファイルはサポート対象の関数本体、ヘルパー呼び出し、および契約を接続します。各プロファイルには明示的な受け入れ上限があります。未サポートの構文やリソース枯渇は証明済みの文とはみなされません。独立した Lean リプレイはサポート対象の証明書に対する個別の検査を提供しますが、Rust コンパイラ全体の証明ではありません。

プロジェクトエクスポータは完全な型付きソース文を保持しないため、外部の証明ターゲットを拒否します。サポートされている `verum check --export-proofs` の証明書ショートカットは存在しません。保持されたレンダラコンポーネントはサポート対象の明示的引数を保持し、変換できない命題・束縛・ジェネリックインスタンス化を含む証明本体を拒否します。フォールバックや未完成のスカフォールドは証明書ではありません。アーティファクトの意味および外部の証明ターゲットに必要な条件については、[Proof Export](/ja/docs/verification/proof-export) を参照してください。

## 関連項目 {#see-also}

- **[reference/tactics](/ja/docs/reference/tactics)** — タクティクカタログ。
- **[verification/gradual-verification](/ja/docs/verification/gradual-verification)** — 段階的検証の全体像。
- **[verification/smt-routing](/ja/docs/verification/smt-routing)** — ソルバアダプタの選択方法。
- **[verification/proofs](/ja/docs/verification/proofs)** — 実践チュートリアル。
- **[verification/cubical-hott](/ja/docs/verification/cubical-hott)** — キュービカルタクティクとパス型。
- **[language/quantifiers](/ja/docs/language/quantifiers)** — `forall`、`exists`。
