---
sidebar_position: 6
title: タクティク DSL
description: "Verum ドキュメント: タクティク DSL。"
locale: "ja"
canonicalId: "verification/tactic-dsl"
canonicalSha256: "2625c56638b7ed1a"
slug: "/ja/docs/verification/tactic-dsl"
---

# タクティク DSL {#tactic-dsl}

> タクティクとは、証明ゴールを受け取り、カーネル項 — または 0 個以上のより小さなゴール — を生成する小さなプログラムです。Verum のタクティク DSL はファーストクラスかつリフレクティブです。タクティクは Verum 自身で（`@tactic meta fn` として）記述され、ゴールをイントロスペクション可能なデータとして扱い、カーネルが検証する `CoreTerm` 値を出力します。

[証明](./proofs.md) で説明されている組み込みタクティクは DSL の核にすぎません。ユーザーが書けるものは、標準ライブラリでも書けるのです。このページはカスタムタクティクの作成者 — ライブラリ開発者、フレームワーク統合担当者、および標準セットに含まれない証明パターンを必要とするすべての人 — を対象としています。

:::note
タクティク DSL は複数の粒度で合成可能です。表層のタクティク式（`auto; simp`）、再利用可能な名前付きタクティクのための `@tactic` 宣言、そしてゴールの形状を検査・操作するメタプログラムされたタクティクのための `@tactic meta fn` があります。quote/unquote の往復変換は命題項および一階項に対して構造的に強制されており、依存型（Π/Σ/Path）項に対するより豊かなクォート機能はその自然な拡張となります。
:::

---

## 1. 実行モデル {#1-the-execution-model}

タクティクは**ステージ 1** — メタプログラミングステージ — で実行されます。型チェッカーが定理の文をエラボレートした後、カーネルが証明項を検証する前の `verum verify` の証明探索フェーズ中に実行されます。

```mermaid
flowchart LR
    A["定理文<br/>エラボレート済み AST"] --> B["証明探索オーケストレータ"]
    B --> C["タクティク DSL ランタイム"]
    C --> D{"タクティク出力"}
    D -->|1つのサブゴール| B
    D -->|複数のサブゴール| B
    D -->|解消済み| E["CoreTerm 値"]
    E --> F["カーネル検証"]
    F --> G["定理の受理"]
```

タクティクランタイムは各タクティクに以下を供給します。

- **Goal.** 現在の証明義務: `Proposition` と `Hypothesis` 仮定のリスト。
- **Context.** スコープ情報 — スコープ内の型パラメータ、利用可能なリフレクト済み述語、列挙可能なフレームワーク公理。
- **Cache.** すでに証明されたサブゴールのメモテーブル（この証明探索にスコープ限定）。

タクティクは次の4つの結果のいずれかを返します。

| 結果 | セマンティクス |
|---------------|----------------------------------------------------------------|
| `Closed(ct)` | タクティクが証明を発見しました。`ct` はカーネルが検証する `CoreTerm` です。 |
| `Subgoals(g)` | タクティクがゴールを 0 個以上のサブゴールに分解しました。 |
| `Unknown` | タクティクはこのゴールに適用できません。次のものを試行します。 |
| `Failed(r)` | タクティクは適用可能ですが続行できません。`r` は診断情報です。 |

---

## 2. タクティクの記述 {#2-writing-a-tactic}

```verum
@tactic
meta fn my_tactic(goal: &Goal) -> TacticResult {
    // イントロスペクションを行い、Subgoals または Closed を出力する
}
```

`meta fn` は関数をステージ 1 のメタプログラムとしてマークします。`@tactic` はそれを証明探索オーケストレータに登録し、`proof by my_tactic` で名前により参照できるようにします。

### 2.1 ゴールのイントロスペクション {#2-1-goal-introspection}

`Goal` には3つのアクセサがあります。

```verum
// Source: `core/math/tactics.vr`.
public type Goal is {
    /// 証明すべき命題
    proposition: TacticProp,
    /// スコープ内のローカル仮定（名前をキーとする）
    hypotheses:  List<Hypothesis>,
    /// 対話モードで使用されるオプションの表示ヒント
    label:       Maybe<Text>,
};

public type Hypothesis is { name: Text, hyp: TacticProp };

public type TacticProp is (Int);

public type TacticResult is
    | Success { remaining_goals: List<TacticProp> }
    | Failure { reason: Text };
```

:::caution{title="このブロックはすべてのフィールドでライブラリと一致していませんでした"}
以前は `prop: Proposition`、`hyps: List<Hypothesis>`、および `scope: ScopeInfo` と書かれていました。宣言されている名前は `proposition`、`hypotheses`、`label` です。宣言されている型は `TacticProp`（下記で説明する豊かな `Proposition` 直和型ではなく `Int` 上のニュータイプ）であり、**`ScopeInfo` はどこにも宣言されていません** — `core/` にもこのページにも存在しないため、ブロックをコピーした読者は存在しない型を参照するフィールドを抱えることになっていました。`Hypothesis` も同様に3つではなく2つのフィールド（`name`、`hyp`）を持ち、`HypSource` は存在しません。

次のブロックに示す `Proposition` 直和型は、現在 `Goal` が保持している型ではなく、より豊かな命題ビューの**設計スケッチ**です。DSL が目指している形状として読んでください。現在タクティクが受け取るのは `TacticProp` です。
:::

`Proposition` は `CoreTerm` 上の判別可能なビューです。

```verum
public type Proposition is
    | Eq(Proposition, Proposition)         // 命題的等価性
    | And(List<Proposition>)
    | Or(List<Proposition>)
    | Imp(Proposition, Proposition)
    | ForAll(Text, Ty, Proposition)
    | Exists(Text, Ty, Proposition)
    | Atomic(CoreTerm);                    // エスケープハッチ
```

`@quote` は Verum 式を `CoreTerm` へとリフトします。

```verum
@tactic
meta fn refl_if_identical(goal: &Goal) -> TacticResult {
    match goal.prop {
        Eq(lhs, rhs) if prop_eq(lhs, rhs) => {
            TacticResult.Closed(quote { refl(?{goal.ty}) })
        }
        _ => TacticResult.Unknown
    }
}
```

`quote { expr }` は `?{…}` 補間を置換した `expr` を表す `CoreTerm` を構築します。`prop_eq` は命題上の構造的等価性を判定する標準ライブラリヘルパーです。

### 2.2 サブゴールの出力 {#2-2-subgoal-emission}

構造的タクティクはゴールを分解します。

```verum
@tactic
meta fn split_conjunction(goal: &Goal) -> TacticResult {
    match goal.prop {
        And(conjuncts) => {
            let subgoals = conjuncts.iter().map(|p| Goal {
                prop: p.clone(),
                hyps: goal.hyps.clone(),
                scope: goal.scope.clone(),
            }).collect();
            TacticResult.Subgoals(subgoals)
        }
        _ => TacticResult.Unknown
    }
}
```

サブゴールリストはオーケストレータによって消費され、各サブゴールは残りのタクティクスクリプトによって証明されます。

### 2.3 合成 {#2-3-composition}

タクティクはコンビネータを介して合成されます。

```verum
// 各タクティクを順に試し、最初に成功したものを採用する。
proof by first(refl_if_identical, split_conjunction, smt)

// 1番目を適用し、その結果生じた各サブゴールに2番目を適用する。
proof by split_conjunction; auto

// それ以上進まなくなるまで適用する。
proof by repeat(split_conjunction)

// 最大 N 回まで適用する。
proof by repeat(n: 5, simp)
```

コンビネータ自体もタクティクです。組み込みのセット（[証明](./proofs.md) §"Combinators" を参照）は拡張できます。

### 2.4 書き換え {#2-4-rewriting}

書き換えタクティクは補題を左から右への書き換えとして適用します。

```verum
@tactic
meta fn rewrite_with(goal: &Goal, lemma_name: &Text) -> TacticResult {
    // 補題の文を検索する。
    let lemma_prop = goal.scope.lookup_lemma(lemma_name)?;
    // 等式 l == r であることを期待する。
    let (lhs, rhs) = match lemma_prop {
        ForAll(_, _, Eq(l, r)) => (l, r),
        Eq(l, r) => (l, r),
        _ => return TacticResult.Failed("lemma_name is not an equality"),
    };
    // ゴール内の lhs の出現箇所を見つけ、rhs に置換する。
    let rewritten = goal.prop.replace(lhs, rhs);
    if rewritten == goal.prop {
        TacticResult.Unknown   // 書き換えるものがない
    } else {
        TacticResult.Subgoals([Goal { prop: rewritten, ..goal.clone() }])
    }
}
```

Verum の組み込み `rewrite` はこのパターンの特殊化であり、ユーザー定義の変種（一方向、深さ制限付き、条件付き）も同じレシピに従います。

---

## 3. タクティクコンビネータ: 代数構造 {#3-tactic-combinators-the-algebra}

オーケストレータはタクティクを小さな代数を備えた `Tactic` 型の値として扱います。

```text
Tactic ::= atomic        -- 任意の @tactic meta fn
        |  Tactic ; Tactic     -- 逐次合成（sequence）
        |  Tactic | Tactic     -- 選択（choice、最初の成功が優先）
        |  repeat(Tactic)
        |  try(Tactic)         -- 決して失敗しない; Failed 時に Unknown
        |  all(Tactic)         -- すべてのサブゴールに適用
        |  first(ts: List<Tactic>)
        |  then(Tactic, Tactic)
        |  orelse(Tactic, Tactic)  -- Failed → 2番目を試行
        |  fail(msg: Text)     -- 決して成功しない
```

12個の意味論的法則が成り立ちます。これらは [タクティクカタログ](/ja/docs/tooling/tactic-catalogue#the-12-algebraic-laws) に一括記載されており、これは `crates/verum_smt/src/tactic_laws.rs` から生成されます — 簡約器、`verum tactic laws` CLI、および `verum_verification::tactic_combinator` のすべてが参照する単一の信頼できる情報源（single source of truth）です。

ここでタクティクを読む際に重要な点が2つあります。

- 単位元は `ok` ではなく **`skip`** です。`skip` は恒等簡約の 0 回反復です。
- 逐次合成と `orelse` はそれぞれモノイドを形成します。`;` は単位元 `skip`、`||` は単位元 `fail` を持ちます。これによりオーケストレータは共通プレフィックスの括り出しと選択チェーンの平坦化を行えます。

`tactic_laws::normalize()` は `SIMPLIFIER_APPLIES` 内のすべての法則を適用する不動点書き換えであり、すべてのユーザータクティクはコンパイル時にこれを通じて正規化されます — そのため、実際に実行されるのはあなたが書いたままの形ではなく正規形です。

---

## 4. 標準ライブラリタクティク {#4-stdlib-tactics}

標準ライブラリには複数のタクティクファミリーが同梱されています。すべて `core.proof.tactics` にあります。

| ファミリー | ファイル | 目的 |
|-----------------------|------------------------------|----------------------------------------------|
| `basic` | `basic.vr` | refl、assumption、intro、split、left、right。 |
| `decision` | `decision.vr` | auto、smt、omega、ring、field、simp、blast。 |
| `structural` | `structural.vr` | exists、witness、case、induction。 |
| `cubical` | `cubical.vr` | transport、path、glue、hcomp。 |
| `combinators` | `combinators.vr` | first、repeat、try、all、fail、orelse。 |
| `scaffolding` | `scaffolding.vr` | have、show、suffices、let、obtain、calc。 |
| `unfolding` | `unfolding.vr` | rewrite、unfold、reduce。 |

各ファイルは独立してレビュー可能です。ユーザー作成のタクティクはユーザーの cog に配置され、「標準」とするに値するタクティクは標準ライブラリ RFC プロセスを経ます。

---

## 5. フレームワーク公理対応タクティク {#5-framework-axiom-aware-tactics}

タクティクはその終了ステップとして `@framework` 公理を引用できます。

```verum
@tactic
@framework("baez_dolan", "HDA §4.2")
meta fn g2_symmetry(goal: &Goal) -> TacticResult {
    // Baez-Dolan 定理をアサート済み公理として出力する。
    let axiom_term = quote { baez_dolan_aut_g2 };
    TacticResult.Closed(axiom_term)
}
```

タクティク上の `@framework` 属性は、そのタクティクが閉じるすべての定理に**継承**されます — すなわち、`proof by g2_symmetry` で終わる任意の定理はその証明書に `baez_dolan` フレームワーク依存を保持します。`verum audit --framework-axioms --cone <mod>` はこれを自動的に検出します。

信頼モデルについては [フレームワーク公理](./framework-axioms.md) を参照してください。

---

## 6. 診断情報 {#6-diagnostics}

### 6.1 タクティク失敗時の診断 {#6-1-tactic-failure-diagnostic}

`Failed(reason)` がトップまで伝播すると、ビルドエラーには失敗したタクティクとその残余ゴールが含まれます。

```text
error<E501>: tactic failed
  --> core/math/proofs/sort.vr:19:18
   |
17 |   ensures is_sorted(result)
18 | {
19 |     proof by split; all(induction_on_length)
   |                         ^^^^^^^^^^^^^^^^^^^^^ this tactic failed on subgoal 2
20 | }

Tactic stack:
    1. split               (produced 3 subgoals)
    2. all                 (applied induction_on_length to each)
    3. induction_on_length (failed at subgoal 2)

Residual goal:
    forall xs: List<Int>, x: Int.
        is_sorted(xs) -> length(xs) == 3
        -> is_sorted(insert_sorted(x, xs))

Hypotheses in scope:
    * xs: List<Int>         (from forall)
    * x: Int                (from forall)
    * h_sorted: is_sorted(xs)
    * h_len: length(xs) == 3

Suggested next tactics:
    - proof by split; cases(xs); all(auto)   (base + step manually)
    - proof by smt                           (brute force; may timeout)
    - proof by rewrite(insert_sorted_length); auto
```

「Suggested next tactics」は `tactic_heuristics.rs` からのヒューリスティックであり、ゴールを閉じることを保証するものではありません — あくまで人間のための出発点です。

### 6.2 テレメトリ {#6-2-telemetry}

`verum smt-stats --tactics` はタクティクごとの使用状況の内訳を表示します。

```text
Tactic telemetry — session 2026-04-24
    auto           3,421  avg 12 ms
    smt              897  avg 847 ms
    induction        142  avg 312 ms
    rewrite          421  avg  8 ms
    simp             89   avg 4 ms
    ...
```

どのタクティクに最適化の労力を注ぐべきかを判断したり、新しいタクティクの使用状況から広く採用されつつあることを把握したりするのに役立ちます。

---

## 7. オーケストレータの拡張 {#7-extending-the-orchestrator}

単一の `@tactic meta fn` では不十分なまれなケース（例: バックトラッキングを必要とする協調的なマルチステップ探索）では、**タクティクプロバイダ（tactic provider）** — コンパイル時に複数のタクティクを登録するステージ 1 メタ関数 — を登録できます。

```verum
@tactic_provider
meta fn register_ring_axioms() {
    for law in RING_LAWS {
        register_tactic(
            format("ring_{}", law.name),
            rewrite_one_way(law.lhs, law.rhs),
        );
    }
}
```

プロバイダは証明探索の初期化フェーズ中に実行され、その登録内容は後続のタクティクスクリプトから可視になります。ステージのセマンティクスについては [メタプログラミング → ステージング](../language/meta/staging.md) を参照してください。

---

## 8. タクティクのテスト {#8-testing-tactics}

タクティクは他の Verum コードと同様にテスト可能です。

```verum
@test
fn test_split_conjunction() {
    let goal = Goal {
        prop: And([Atomic(quote { true }), Atomic(quote { true })]),
        hyps: List.new(),
        scope: ScopeInfo.empty(),
    };
    match split_conjunction(&goal) {
        TacticResult.Subgoals(sub) => assert_eq(sub.len(), 2),
        _ => panic("expected Subgoals"),
    }
}
```

タクティクテストは `verum test --meta` を通じてステージ 1（メタ実行）で実行され、ランタイムバイナリは生成しません。

---

## 9. アンチパターン {#9-anti-patterns}

タクティクを作成する際に避けるべき5つのパターンです。

:::caution{title="現在これらを警告するリンタはありません"}
`verum_smt` にも `verum_verification` にもこれらの形状についてタクティク木を検査する機能はなく、`W501` はどのエラーコードレジストリにも存在しません。コンパイラ内でその文字列が出現するのは1つのファイル内のドキュメントコメントのみであり、それもソフトフェイルフォールバック警告 — まったく別の診断 — を指しています。

```
grep -rn W501 crates/ --include='*.rs'
# verum_verification/src/level.rs:181, :264, :305 — 3つとも /// です
```

この一覧はコンパイラが自動的に捕捉してくれるものではなく、作成者向けのガイダンスとしてお読みください。
:::

1. **進捗チェックのない無制限の `repeat`** — `repeat(smt)` は unknown ゴールに対して永遠にループする可能性があります。常に `repeat(n: 10, smt)` のように上限を定めるか、`try(repeat(smt))` を使用してください。
2. **絶対的な仮定名に依存するタクティク** — ユーザーは仮定の名前を変更するため、タクティクが静かに壊れます。代わりに `hyps.find(|h| h.ty == expected_ty)` を使用してください。
3. **`@tactic meta fn` からの副作用** — メタ関数は定義上純粋でなければなりません。I/O やミューテーションはステージング違反となります。ステージチェッカーは不純なタクティク本体を拒否します。
4. **`Failed` 時に診断情報を持たないタクティク** — 常に理由文字列を含めてください。「failed」だけでは役に立ちません。
5. **引用元のない `@framework` 属性** — 引用元が空であると信頼境界を列挙できなくなります。`verum audit` はこれをリグレッションとして報告します。

---

## 10. メタプログラミングプリミティブ {#10-meta-programming-primitives}

3つのメタプログラミング用タクティク式バリアントが、Ltac2 スタイルの証明スクリプト生成におけるコンパイル時の基盤を形成します。

### 10.1 `Quote` / `` ` `` {#10-1-quote}

```verum
fn build() {
    let handle = quote { auto; simp };
}
```

バッククォートによる省略記法はありません。`` `(auto; simp) `` はレキサーが認識するトークンではなく、`quote { … }` が文法で定義され `core/` の 105 ファイルで使用されている形式です。

`Quote(t)` は、`t` を実行する*ことなく* `t` を表すファーストクラスの値を返します。そのハンドルはユーザー定義タクティクへの引数として渡したり、他のハンドルと合成したり、後で `Unquote` を介して呼び出したりできます。コンパイル時には、Quote ノードは `skip_strategy()` コンビネータへとコンパイルされます — 内側のタクティクの副作用は、対応する Unquote が実行されるまで発火しません。

意味的コントラクト: `Quote(t)` は `t`-不活性です。ソルバは Unquote されるまで `t` の効果を観測しません。

### 10.2 `Unquote` / `$(…)` {#10-2-unquote}

```verum
tactic run_with_fallback(handle: Tactic) {
    try { handle } else { smt }
}
```

`Unquote(handle)` は内側のタクティクを現在の証明コンテキストにスプライスして実行します。往復不変条件 `Unquote(Quote(t)) ≡ t` は構造的に強制されます — `compile_tactic` は `Unquote(Quote(_))` をパターンマッチして中間のラッピングを取り除き、`t` を直接コンパイルした場合と同一のコンビネータ層出力を生成します。

### 10.3 `GoalIntro` / `goal_intro()` {#10-3-goalintro-goalintro}

```verum
tactic meta dispatch_by_shape() {
    let g = goal_intro();
    if g is Forall(_) {
        intro
    } else if g is Exists(_) {
        witness(...)
    } else {
        smt
    }
}
```

`goal_intro()` は現在のゴールの式のスナップショットを捕捉し、メタタクティクが構造分解や検査を行ったり、別のメタタクティクに渡したりできるハンドルを返します。後続のタクティクがゴールを変更しても、スナップショットが遡及的に更新されることはありません — これはビューではなく値です。

---

## 11. 代数的法則と正規化 {#11-algebraic-laws-and-normalization}

`verum_smt::tactic_laws` は、すべてのコンビネータが従う代数的法則と、ホットパス上で `compile_tactic` を経由して適用される `normalize()` 不動点簡約器を提供します。コンパイルされたすべてのタクティクは、エグゼキュータに到達する時点で正規形になっています。

### 11.1 法則一覧 {#11-1-the-laws}

| 法則 | 言明 |
|-----|-----------|
| L1 AndThen 左単位元 | `skip ; t ≡ t` |
| L2 AndThen 右単位元 | `t ; skip ≡ t` |
| L3 AndThen 結合律 | `(a;b);c ≡ a;(b;c)`（正規形: 右結合） |
| L4 OrElse 左単位元 | `fail \| t ≡ t` |
| L5 OrElse 右単位元 | `t \| fail ≡ t` |
| L7 Repeat 0回展開 | `Repeat(t, 0) ≡ skip` |
| L8 Repeat 1回展開 | `Repeat(t, 1) ≡ t` |
| L9 OrElse べき等性 (Single) | `Single(k) \| Single(k) ≡ Single(k)` |

適用**されない**もの: `t ; t ≡ t`。ソルバトレースの副作用は呼び出しごとに異なる可能性があるため、AndThen のべき等性は安全ではありません。L9 は、実際には 2 回目の呼び出しが決して実行されない葉の Single にのみ適用されます（OrElse は成功時に短絡評価するため）。

### 11.2 なぜ正規化が重要なのか {#11-2-why-normalization-matters}

ユーザーが記述したタクティク `Seq(GoalIntro, body)` は、パッチ適用前は `AndThen(skip, body)` にコンパイルされ、エグゼキュータは `body` の前に no-op の skip ステップをディスパッチしていました。normalize が組み込まれたことで、すべてのコンパイル出力は skip/fail の単位元が除去された右結合の形になり、エグゼキュータが見る形状とユーザーが書いた形状が一致します。

### 11.3 単位元 {#11-3-identity-elements}

  * `skip()` — Simplify の 0 回反復 Repeat（成功し、効果なし）
  * `fail()` — `Single(Custom("fail"))`（常に失敗する）

`skip` と `fail` が意図的に異なる形状をしているのは、それぞれが*異なる*モノイド（AndThen と OrElse）の吸収元／単位元であるためです。

---

## 12. 標準ライブラリタクティクの構成 {#12-stdlib-tactic-library-layout}

標準タクティクライブラリは、`core.proof.tactics` 配下の7つのトピック別ファイルに整理されています。

| ファイル | タクティク | 件数 |
|------|---------|-------|
| `basic.vr` | `refl`、`assumption`、`trivial`、`exact`、`by_axiom` | 5 |
| `arithmetic.vr` | `omega`、`linarith`、`nlinarith`、`ring`、`field`、`norm_num` | 6 |
| `logical.vr` | `intro`、`intro_as`、`split`、`left`、`right`、`witness`、`auto`、`smt`、`blast`、`by_contradiction` | 10 |
| `structural.vr` | `induction`、`destruct`、`destruct_as`、`case`、`cases`、`induction_on` | 6 |
| `rewrite.vr` | `simp`、`simp_with`、`rewrite`、`rewrite_reverse`、`unfold`、`fold`、`change`、`symm`、`trans`、`congr` | 10 |
| `combinators.vr` | `skip`、`fail`、`seq`、`orelse`、`repeat_n`、`repeat_until_done`、`first_of`、`all_goals`、`focus`、`try_tactic` | 10 |
| `meta.vr` | `quote`、`unquote`、`goal_intro`、`hypotheses_intro` | 4 |

合計: 51 個の宣言済みタクティク。`mount core.proof.tactics.*` はライブラリ全体を取り込みます。サブセットのみが必要な場合は、トピック別の `mount core.proof.tactics.arithmetic.*` が慣用的です。

---

## 13. タクティクパッケージレジストリ {#13-tactic-package-registry}

cog レベルのタクティクパッケージレジストリは、組込み層ではなく依存関係層でタクティク名を束縛します。4つのコンシューマクラスがあります。

  1. **標準ライブラリ**（`Stdlib` スコープ） — `core.proof.tactics.*`
  2. **ユーザープロジェクト**（`Project` スコープ） — ローカルの `@tactic` 宣言
  3. **インポートされた cog**（`ImportedCog` スコープ） — サードパーティ製タクティクパッケージ
  4. **verify CLI** — すべての DSL 参照に対する名前検索

### 13.1 シャドウイング {#13-1-shadowing}

検索順序:

```
Project > ImportedCog (登録順) > Stdlib
```

最初の一致が優先されます。プロジェクトローカルのタクティクは、同じ名前の標準ライブラリやインポートされた cog を常にシャドウイングします。シャドウイングは偶発的ではなく明示的です — どちらも `auto` を定義する2つのインポート済み cog は競合せず、先に登録された cog が決定論的に優先されます。

### 13.2 重複登録 {#13-2-duplicate-registration}

同じ `(package, name)` を2回登録すると `E701 duplicate_tactic_registration` で失敗します。あるパッケージを2つの異なるスコープ（例: 一方を `Project`、もう一方を `Stdlib`）に登録すると `E702 package_scope_conflict` で失敗します — 通常はマニフェストマージのバグです。

---

## 14. 拡張ポイント {#14-extension-points}

- **cog マニフェスト経由のタクティクパッケージ**: `cog add @math/ring-proofs` はインポートされたタクティクパッケージを `ImportedCog` スコープに自動的に組み込みます。
- **SyGuS 駆動のタクティク合成**: `synthesize` 戦略は、関数本体の合成からタクティク合成全体の提案へと拡張されます。
- **依存型向けの Quote/unquote**: 現在のクォートは命題と一階項をサポートしています。Π / Σ / Path 項に対するより豊かなクォートがその自然な拡張です。
- **タクティクプロファイリング**: 証明実行からタクティクごとのフレームグラフを生成し、証明探索時間を支配しているタクティクを特定します。

---

## 11. 関連項目 {#11-see-also}

- [証明](./proofs.md) — 組み込みタクティクリファレンス。
- [信頼カーネル](./trusted-kernel.md) — すべてのタクティクが最終的に生成するもの。
- [フレームワーク公理](./framework-axioms.md) — タクティクが継承する信頼タグシステム。
- [メタプログラミング](../language/meta/overview.md) — タクティクを実行するステージ 1 実行モデル。
- [リファレンス → タクティク](../reference/tactics.md) — `proof by …` ブロックの構文リファレンス。
