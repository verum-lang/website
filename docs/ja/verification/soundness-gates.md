---
sidebar_position: 30
title: 証明検証における健全性ゲート
description: "Verum ドキュメント: 証明検証における健全性ゲート。"
locale: "ja"
canonicalId: "verification/soundness-gates"
canonicalSha256: "bfb88f99ed2ab752"
slug: "/ja/docs/verification/soundness-gates"
---

# 証明検証における健全性ゲート {#soundness-gates-in-proof-validation}

証明バリデータ（`verum_verification::proof_validator`）は、
ユーザーから供給される証明項とカーネルの間に位置します。
その役割は、「ユーザーを信頼する」あらゆる経路を明示的な検証ゲートに変換し、
正当な理由がある場合にのみ証明を受理し、
そうでなければ診断情報を伴って拒否することです。
このページでは、各証明規則を保護する健全性ゲート、
ゲートが発動した際の挙動、および新しい規則を追加する際の
ゲート群の拡張方法を列挙します。

:::note{title="2つの異なるゲート層"}
ここで説明するゲートは **`proof_validator` ゲート** です。
これは、ユーザーが記述したタクティクと構造化証明を、
カーネルで検査可能な項へとエラボレートする高レベルな証明木チェッカーです。

これとは別に、信頼カーネル自体
（`verum_kernel::proof_checker` +
`verum_kernel::proof_checker_nbe` +
`verum_kernel::kernel_registry::KernelV0Kernel`）の内部に
**第2の**健全性ゲート層が存在します。具体的には、η 完全性、
厳格なユニバースオーバーフロー検査、fuel 制限付き `whnf`、
主張されたすべての型がそれ自体ユニバースとして正しく型付けされているかの検証、
非関数への適用（App）を拒否する `Neutral::NStuck` 検査、および
[3カーネル差分検証](../architecture/three-kernel-differential.md)
によって強制される全会一致コントラクトです。
どちらの層にバグがあっても独立して捕捉され、
2つの層が連携して完全な健全性パイプラインを構成します。
:::

すべてのゲートに共通するアーキテクチャ上の原則は同じです。
**バリデータは、証明項が解消を主張するゴールに構造的に対応していない限り、
状態を前進させません**。
構文的な類似性は数学的性質の証明ではなく、
誤った演算子の下で形が共通していても等価ではありません。

## クイックスタート {#quick-start}

Verum の健全性ゲートと非空虚性（non-vacuity）ゲートを満たす、契約検査付きのバリアント分類器を実行します。

```verum
/// Exhaustive variant check paired with a non-vacuous contract accepted by every soundness gate.
type GateOutcome is Pass(Int) | Reject(Text);

fn evaluate_score(score: Int) -> GateOutcome
    requires score >= 0 && score <= 100
{
    if score >= 80 {
        GateOutcome.Pass(score)
    } else {
        GateOutcome.Reject("below threshold")
    }
}

fn main() {
    let res = evaluate_score(92);
    assert(res is GateOutcome.Pass(92));
    print("soundness-gates passed with score 92");
}
```

## ゲート一覧 {#catalogue-of-gates}

### `apply` — ユーザー定義推論規則 {#apply-user-defined-inference-rules}

パス: `validate_apply` → `apply_inference_rule` → catch-all アーム。

catch-all アームは `lookup_registered_rule` を経由し、
`register_inference_rule(name, premises, conclusion)` で登録された
`self.inference_rules` を参照します。
規則名が未知の場合に「ユーザーを信頼する」
**フォールバックは一切ありません**。ゲートは
`ValidationError::ValidationFailed { "unknown inference rule '<name>'" }`
を返し、対処法として `register_inference_rule` を示すヒントを提示します。

同じゲートでアリティ検査も行われます。
ユーザーは規則スキーマが宣言するのと厳密に同じ数の前提を供給しなければならず、
一致しない場合は `"rule '<name>' expects N premises, got M"` が返されます。

### `forall_elim` / `exists_intro` — 量化子規則 {#forallelim-existsintro-quantifier-rules}

パス: `apply_inference_rule` → `"forall_elim" | "univ_elim"` および
`"exists_intro" | "exist_intro"` アーム。

`forall_elim` ゲートは、`premises[0]` が構文的に
`ExprKind::Forall { .. }` であることを要求します。`exists_intro` ゲートは、
期待される結論が構文的に `ExprKind::Exists { .. }` であることを要求します。
これらのゲートがない状態では、両規則は任意の前提と任意の期待結論を
受理してしまい、catch-all の健全性リークと同様の問題を引き起こしていました。

完全な高階マッチング（ある t について expected = body[x := t] であることの検証）は
別個に追跡されています。現在の形状ゲートは、量化されていない項に
これらの規則を適用するという典型的な誤用を捕捉します。

### `Hypothesis { id, formula }` — 仮定の参照 {#hypothesis-id-formula-referencing-a-hypothesis}

パス: `validate_hypothesis`。

次の3つのゲートが発動します。

1. **妥当性（Sanity）**: `formula == expected`（ユーザーの論理式が
   主張と一致していること）。
2. **参照（Reference）**: `h{id}` がスコープ内にあること。
3. **内容（Content）**: `h{id}` にある仮定が、その命題として実際に
   `formula` を保持していること。このゲートがなければ、`Q == expected`
   が構文的に成り立つたびに、ユーザーは仮定 `h0 : P` を `Q` の証明として
   ラベル付けし直すことができてしまいます。

(3) の不一致では
`ValidationError::PropositionMismatch { expected, actual }` が返されます。

### `Rewrite { hypothesis, ... }` — 等式による置換 {#rewrite-hypothesis-substitution-via-equality}

パス: `proof_search` 内の `try_rewrite`（ゴールおよび仮定の双方の書き換えを処理するため `target: Option<&Text>` を取ります）。

指定された仮定は `find_hypothesis_index` を通じて解決されます。
解決された仮定は構造的に `Binary { op: Eq, .. }` でなければならず、
そうでなければゲートは
`"rewrite: hypothesis '<name>' is not an equality"` を返します。
名前を無視して最初の等式を走査するようなフォールバックはありません。
その選択が誤っている場合の診断情報を含め、ユーザーの仮定選択が尊重されます。

再帰的ウォーカー `try_rewrite_once` は ExprKind の形状全体
（Call、MethodCall、Field、TupleIndex、Index、Tuple、Array、
Cast、Pipeline、NullCoalesce、Try）をカバーしているため、
部分項マッチングは算術式やブール式だけでなく、
関数呼び出しや構造化リテラルの内部にも到達します。

### `Exact { term }` — 項の提示による解消 {#exact-term-discharging-by-exhibition}

パス: `apply_exact`（tactic_evaluation）。

項が次のいずれかを満たす場合にのみゴールを解消します。

1. その名前が、ゴールと構造的に等しい命題を持つ仮定に解決される
   `Path` — 典型的な `exact h` の形式。
2. 構造的等価性によるゴール式そのもの（リテラル `true ⊢ true`、
   反射的等式、およびゴールのそのままの再陳述をカバーします）。

それ以外のものはすべて、証明項の形状と解消に失敗したゴール名を示す
`TacticError::Failed` を返します。

### `Commutativity { left, right }` — 代数等式 {#commutativity-left-right-algebraic-equation}

パス: `validate_commutativity` → `is_commutative_pair`。

演算子は数学的に可換な演算子のホワイトリスト
（`Add`、`Mul`、`And`、`Or`、`Eq`、`Ne`、`BitAnd`、`BitOr`、
`BitXor`）に含まれていなければなりません。それ以外（特に `Sub`、`Div`、
`Imply`、`Lt`、`Le`、`Gt`、`Ge`、`Concat`、`Shl`、`Shr`、`In`）は、
オペランドが構文的に入れ替わっていても構造的マッチャーから false が返されます。
このゲートがなければ、`5 - 3 = 3 - 5` の「可換性」証明が
受理されてしまっていました。

`is_commutative_pair` の Call アームは無条件で false を返します。
任意のユーザー定義関数がバリデータによって可換とみなされることはありません。
特定の可換関数の登録は将来の拡張として位置づけられています。

### `QuickExplain { unsat_core, explanation }` — unsat コアによる結論 {#quickexplain-unsatcore-explanation-unsat-core-conclusion}

パス: `validate_quick_explain`。

QuickExplain のセマンティクスは、`unsat_core` の連言が充足不能であるため
規則が `false` を結論づけるというものです。結論はコアのサイズにかかわらず
リテラル `false` でなければなりません。ゲートは空コアと非空コアの双方に対して
統一的に `expr_eq(make_false(), expected)` を検査し、非空の `unsat_core` リストから
任意の命題を主張しようとする試みをすべて拒否します。不一致の場合は、
コアのサイズとユーザーが主張した内容を示す診断情報が返されます。

unsat コアの完全な健全性 — 連言が本当に充足不能であることを SMT で
再確認すること — は別個に追跡されています。

### `ApplyDef { def_proof, original, name }` — 定義の展開 {#applydef-defproof-original-name-definition-unfolding}

パス: `validate_apply_def`。

この規則のセマンティクスは「`original` 内の定義 `name` を展開して
`expected` を得る」ことです。ゲートは `def_proof.conclusion()` が
`Binary { op: Eq, .. }`（定義等式 `name == body` の形状）であることを要求し、
`expected` と一致するかどうかにかかわらず、結論が定義等式でない証明を拒否します。

完全な apply-def の健全性 — `expected = original[name := body]` を
検証すること — には置換機構が必要であり、別個に追跡されています。
この形状ゲートは、そもそも `def_proof` が等式を結論づけていないという
誤用を捕捉します。

### `SkHack { formula, skolemized }` — スコーレム化前提の形状 {#skhack-formula-skolemized-skolemization-premise-shape}

パス: `validate_sk_hack`。

スコーレム化は `∃x. P(x) → P(f(free_vars))` という変換です。
ゲートは `formula.kind` が `ExprKind::Exists { .. }` であることを要求し、
`skolemized == expected` が構文的に一致する場合であっても、リテラル `true` や
算術式などの非存在論理式のスコーレム化を拒否します。

完全なスコーレム化の健全性 — ある新しい `f` について
`skolemized = body[x := f(free_vars)]` を検証すること — には
高階置換が必要であり、別個に追跡されています。この形状ゲートは、
入力論理式が純粋に存在限量子であることを保証します。

### `PullQuantifier` / `PushQuantifier` / `ElimUnusedVars` — 量化子書き換え {#pullquantifier-pushquantifier-elimunusedvars-quantifier-rewrites}

パス: `validate_pull_quantifier`、`validate_push_quantifier`、
`validate_elim_unused_vars`。

各規則は、`result == expected` に加えて入力論理式に対する構造的な前提条件を検証します。

- **Pull**: `(∀x.P) ∧ Q → ∀x.(P ∧ Q)` は、入力が
  `Binary { left, right, .. }` であり、かつ少なくとも一方のオペランドが
  量化子であることを要求します。そうでなければ外に引き出せるものがありません。
- **Push**: `∀x.(P ∧ Q) → (∀x.P) ∧ (∀x.Q)` は、本体が
  `Binary { .. }` である量化子を要求します。そうでなければ量化子を
  押し込むべき内部構造がありません。
- **ElimUnusedVars**: `∀x.P → P`（x ∉ FV(P) のとき）は、
  入力が量化子であることを要求します。量化されていない論理式には
  除去すべきものがありません。

各規則は、形状検査に失敗した論理式を示す診断情報とともに、
形状不一致の入力（リテラル `true` や非量化項など）を拒否します。
完全な自由変数検査およびフレッシュ性検査は別個に追跡されています。

### `IffOEq { iff_proof, left, right }` — 双条件から有向等式へ {#iffoeq-iffproof-left-right-biconditional-to-oriented-equality}

パス: `validate_iff_oeq`。

`iff_proof` を内部的に検証し、主張の形状 `(left = right) == expected` を
検査した後、ゲートは `iff_proof.conclusion()` が構造的に
`Binary { op: Iff | Eq, left: l, right: r }` であり、かつ `l == left` かつ
`r == right` であることを検証します。これにより、妥当な `P <=> Q` の
iff 証明を無関係な等式主張 `A = B` と組み合わせることが拒否されます。

対称性は暗黙には推論**されません**。等式が可換であっても、`B <=> A` は
`A = B` の主張を満たしません。これはゲートが意味的等価性ではなく
構造的形状を検査しているためであり、明示的な対称性は別の証明ステップから
導く必要があります。

### `Distributivity { formula }` — 代数等式 {#distributivity-formula-algebraic-equation}

パス: `validate_distributivity` → `is_distributivity_shape`。

論理式は、認識された（外側、内側）演算子ペアのいずれかに対する
標準的な分配法則の形状に構造的に一致しなければなりません。

| 外側（Outer） | 内側（Inner） | 領域 |
|---|---|---|
| `Mul` | `Add` | 算術 |
| `And` | `Or` | 論理 |
| `Or` | `And` | 論理（双対） |
| `BitAnd` | `BitOr` | ビット演算 |
| `BitOr` | `BitAnd` | ビット演算（双対） |

左分配法則 `a OUTER (b INNER c) = (a OUTER b) INNER (a OUTER c)` と
右分配法則 `(a INNER b) OUTER c = (a OUTER c) INNER (b OUTER c)` の双方が
検査されます。部分式の比較には `expr_eq` が使われるため、任意の部分式が
機能します — この規則はリテラルではなく構造的です。
`BoolLit(true)` のような論理式はいずれの形状にも一致せず拒否されます。

### 書き換え規則の条件 — `discharge_rewrite_condition` {#rewrite-rule-conditions-dischargerewritecondition}

パス: `validate_rewrite_rule_application` → 各 `rule.conditions[i]`
に対して: `discharge_rewrite_condition`。

条件付き書き換え（例: `b ≠ 0` を要求する `safe_div(a, b) → a / b`）は、
インスタンス化された各条件が成り立つときにのみ健全です。
ゲートは次の4つの形状を厳密に受理します。

1. リテラル `true`。
2. 反射的等式 `x == x`。
3. 条件が登録済みの公理に一致する。
4. 条件が現在スコープ内にある仮定に一致する。

それ以外のものはすべて、その条件を示した
`ValidationError::RewriteError { "unverified condition" }` を返します。
暗黙の受理は一切なく、これらの構造的一致のいずれかがなければ、
書き換えは `register_axiom` / `add_hypothesis` を示す
対処ヒントとともに拒否されます。

### `recheck_with_smt` — 仮定の変換 {#recheckwithsmt-translating-hypotheses}

パス: `recheck_with_smt`。

スコープ内の各仮定は共有トランスレータを介して SMT 式に変換され、
不透明なプレースホルダ用のブール値をアサートするのではなく、仮定が保持する実際の
命題を保持したままソルバにアサートされます。きれいに変換できない仮定は
保守的にスキップされます（空虚な真をアサートするのではなく、その仮定なしで動作します）。

### `recheck_with_smt` — 自由変数のソート追跡 {#recheckwithsmt-sort-tracking-for-free-variables}

パス: `interpolation::quantifier_eliminate`。

`collect_typed_variables_from_bool` を介して論理式の AST を走査し、
各変数の実際のソート（`Int`、`Bool`、`Real`、…）を収集します。
束縛変数の構築には `Dynamic::fresh_const(name, &sort)` を使用するため、
存在量化子は本体に自由に出現する厳密な SMT 定数（名前とソートの双方に一致するもの）を束縛し、
不一致なソート間での空虚な量化を防ぎます。

## 仮定コンテキスト {#hypothesis-context}

`HypothesisContext::iter_propositions` はすべてのスコープ内の
すべての仮定を走査し、対象の命題がどの名前に束縛されていたかにかかわらず
現在仮定されていることを O(n) で認識する手段を健全性検査コードに提供します。
これは `discharge_rewrite_condition` のほか、インスタンス化された条件が
すでにコンテキスト内にあることを認識する必要のあるアドホックなゲートで使用されます。

## Bool 型仮定 {#bool-typed-hypotheses}

証明探索エンジンは、外部からデータが格納される
`bool_typed_hypotheses: HashSet<Text>` レジストリを保持しています。
呼び出し元は `register_bool_hypothesis(name)` を介して仮定を Bool として
登録します。`cases_on h` フローがこの集合内の名前を持つ Path 形状の仮定に
遭遇すると、2つのサブゴールに分割されます。一方は `hyp == true`、
もう一方は `hyp == false` を導出された仮定として持ちます
（単なるブールリテラルではなく、等式によって選択された分岐が
解析対象の変数へと結び付けられます）。

エンジン出荷時のレジストリは空であり、「この名前は Bool のように見える」
といったハードコードされたヒューリスティックはありません。
Bool であることは呼び出し元の型付けコンテキストから与えられます。

## バリアント型メタデータ {#variant-type-metadata}

`register_variant_type(type_name, ctors)` を通じて格納される単一のレジストリ
`variant_map: HashMap<TypeName, Vec<CtorName>>` が、複数のゲートを駆動します。

- **コンストラクタの場合分け**（`try_cases_on`）: 先頭がいずれかの
  登録済みバリアントにある `Call` は、そのバリアントの登録済みコンストラクタごとに
  1つのサブゴールを生成します。
- **変数型推論**（`infer_variable_type`）: `var == Ctor(...)` 形状について
  ゴール/仮定を走査し、`variant_map` で Ctor を引いて親型を返します。
  名前のヒューリスティックも、"Nat" へのデフォルトもありません。
- **帰納法のためのコンストラクタ検索**（`get_type_constructors`）:
  レジストリからコンストラクタ名を読み取ります。再帰的引数のメタデータは、
  `register_variant_recursion` を介して格納される並行レジストリ
  `variant_recursive_args` から取得されます。

証明エンジンには標準ライブラリ型名のハードコードされた知識はありません。
バリアント型を認識するすべての判断はレジストリを経由します。

## 健全性診断の読み方 {#reading-a-soundness-diagnostic}

ゲートが発動すると、診断情報には違反している証明ステップと対処法を
特定するのに十分な情報が含まれます。典型的な形式は次のとおりです。

- `unknown inference rule '<name>'. Register it via ProofValidator::register_inference_rule before referencing it in a proof.`
- `rule '<name>' expects N premises, got M`
- `rewrite: hypothesis '<name>' is not an equality (got <kind>)`
- `rewrite rule '<name>' has unverified condition '<expr>' — register it as an axiom or introduce it as a hypothesis before rewriting`
- `commutativity: expressions are not commutative variants`
- `distributivity: formula <expr> does not match a canonical distributivity shape`
- `induction: type '<name>' is not registered. Call ProofSearchEngine::register_variant_type first.`
- `induction: cannot infer type of variable '<var>'. Register the variant type via register_variant_type, or attach the type to a hypothesis like '<var> == SomeCtor(...)'.`

各診断メッセージは、何が失敗したか、なぜ失敗したか、そしてそれを修正する
API 呼び出しを示します。バリデータは汎用的な "proof failed" を決して
出力しません。ユーザーのタクティクが誤っている場合、どのゲートが発動したかがわかります。

## 新しい規則の追加 {#adding-a-new-rule}

`validate_<new_rule>` を実装する際は次のようにします。

1. その規則が依存する**構造的前提**を特定します
   （例: 「論理式は2つの半分を持つ等式でなければならない」
   「前提は量化されていなければならない」）。
2. その前提を独立した `is_<shape>` 述語として実装し、
   テストで単独に実行できるようにします。
3. バリデータ関数は最初に `is_<shape>(args)` を呼び出し、
   不一致の場合は実際の形状と期待される形状を示す診断情報とともに
   `ValidationError::ValidationFailed` を返します。
4. no-op パスの後に `Ok(expected.clone())` を**絶対に**返さないでください。
   `apply_inference_rule` の catch-all アームが複数の健全性リークの
   原因となったのは（`inference_rule_soundness.rs` および
   `commutativity_soundness.rs` 回帰スイートを参照）、
   まさにこの近道を取ったためです。

## 回帰テストコーパス {#regression-test-corpus}

各ゲートは、不正な形式または不一致の証明項を構築し、バリデータがそれを
拒否することをアサートする負の回帰テストによって固定されています。
コーパスは `crates/verum_verification/tests/` 配下にあります。

- `inference_rule_soundness.rs` — 未知の規則 + アリティ + 量化子形状ゲート。
- `hypothesis_content_check.rs` — 仮定内容ゲート。
- `rewrite_condition_soundness.rs` — 条件付き書き換えゲート。
- `recheck_smt_hypothesis_translation.rs` — SMT 再検査コンテキスト。
- `expr_eq_alpha_equivalence.rs` — `expr_eq_with_binding` における α 等価性。
- `commutativity_soundness.rs` — 可換演算子ホワイトリスト。
- `exact_tactic_soundness.rs` — `exact` の構造的検証。
- `vcgen_errdefer_normal_path.rs` — 通常パスにおける errdefer の no-op 性。
- `iff_oeq_soundness.rs` — `IffOEq` における iff_proof と主張ペアの関連付け。
- `apply_def_soundness.rs` — `ApplyDef` における def_proof は等式を結論づけなければならないというゲート。

コーパス全体を通じて、ソース内で文書化された
「当面はユーザーを信頼する」すべての経路には、
健全性ゲートを検証する少なくとも1つの負のテストが存在します。
