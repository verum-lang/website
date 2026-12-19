---
sidebar_position: 2
title: 篩リフレクション
description: "純粋関数が SMT 定義になることで、篩型や定理がプログラムですでに使われている語彙を使って記述できるようになります。"
locale: "ja"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "7f76ea8b58aa56e3"
slug: "/ja/docs/verification/refinement-reflection"
---

# 篩リフレクション {#refinement-reflection}

篩型の述語や定理のゴールでは、ユーザー自身が定義した関数を呼び出すことができます — しかし、ソルバーが呼び出しの*意味*を理解するには、その関数が SMT 論理へ**リフレクション（reflection）**されていなければなりません。リフレクションは、プログラムがすでに定義している述語によって Verum が篩型の語彙を拡張するための仕組みです。

このページでは、何がリフレクションの対象になるのか、リフレクションされた関数が何に変換されるのか、そして現在の境界がどこにあるのかを説明します。

## 課題 {#the-problem}

篩型言語は、意図的に決定可能な範囲（算術、ブール値、比較）に留められています。そのため、`self.len() > 0` のような記述には特別な工夫が不要です。

一方で現実的な不変条件には、ドメイン固有の述語が必要になります。証人（witness）は完全か、木は平衡しているか、設定はレイヤー条件を満たしているか — これらはユーザー独自の概念であり、ソルバーに伝えない限りソルバーはそれを知りません。

*どのように*伝えるかが重要です。リフレクションされていない `p(w)` は、定義公理を持たない不透明な適用としてソルバーに渡されます。それに言及するゴールは真でも偽でもなく未制約となり、たとえその事実が仮説としてそのまま与えられていても、未証明のゴールとして現れます。

## リフレクションの対象 {#what-gets-reflected}

リフレクションは自動的に行われます — 書くべき属性はありません。モジュール内のすべての関数がリフレクタに提示され、次の条件を満たすものが受理されます。

- **純粋（Pure）** — コンテキストを宣言していないこと（`using [...]` があると結果は注入された状態に依存しうるため対象外になります）。
- **直線的（Straight-line）** — 本体が単一の式であるか、`let` 束縛と末尾式で終わる早期リターンガードから構成されるブロックであること。それ以外の要素（ループ、ペイロードパターン付きの `match`、ミューテーション）があると、一部だけリフレクションするのではなく、リフレクション全体が却下されます。
- **パラメータ化（Parameterised）** — 引数なしの関数は展開する価値のある定義ではなく定数とみなされます。
- **表現可能（Expressible）** — 本体が下記の SMT フラグメントへ変換できること。

これらのいずれかを満たさない関数は単にリフレクションされず、未解釈記号のまま残ります。誤った公理が出力されることは決してありません — 変換器は近似を行うのではなく拒否します。

```verum
// リフレクション対象: 純粋、単一式、パラメータ化されている。
public pure fn is_positive(n: Int) -> Bool {
    n > 0
}

// リフレクション対象: `let` 束縛は末尾の式へ畳み込まれる。
public pure fn doubled_differs(n: Int) -> Bool {
    let d = n + n;
    d != n + 1
}

// リフレクション対象: 早期リターンガードはネストされた `if … else` になり、
// これは辞書式比較の記述そのままの形である。
public pure fn older(a: &Version, b: &Version) -> Bool {
    if a.major != b.major {
        return a.major < b.major;
    }
    if a.minor != b.minor {
        return a.minor < b.minor;
    }
    a.patch < b.patch
}

// リフレクション対象: レコード証人に対するフィールドアクセス。
public pure fn pnt_predicate(w: &Witness) -> Bool {
    w.pnt_asymptotic
}

// リフレクション対象: 他のリフレクション済み関数に対する集約。
public pure fn chain_predicate(w: &Witness) -> Bool {
    pnt_predicate(w) && w.zeta_bridge
}
```

## 変換器が表現できるもの {#what-the-translator-expresses}

`verum_smt::expr_to_smtlib` が対応している構文は次のとおりです。

| Verum | SMT-LIB |
|---|---|
| 整数・真偽値・浮動小数点リテラル | `42`、`true`、`3.5` |
| パラメータおよび変数 | 裸の記号 |
| `+ - * / %` | `+ - * div mod` |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 引数なしバリアントに対する `match k { K.A => …, K.B => … }` | `(= k path_K.A)` でガードされた右から左への `ite` 連鎖 |
| ペイロードを束縛する `match r { K.A(x) => … }` | `(Verum!is!K!A r)` でガードされ、`x` は `(Verum!payload!K!A!0 r)` に束縛 |
| `let x = e; …` | 後続の式へ代入 |
| `if c { return t; } rest` | `(ite c t rest)` |
| `w.field` | `(Verum!proj!W!field w)` |
| `p.method(args)`（メソッドチェーンを含む） | `(Verum!method!P!method p args…)` |

ペイロードを持つコンストラクタは定数ではないため、その分岐では定数との等価性をテストできません。代わりに、そのコンストラクタには**判別子（discriminant）**（被検査式上の述語）が与えられ、各ペイロード位置には**射影（projection）**が与えられます。さらに、「いずれかのコンストラクタが成り立つ」「2 つのコンストラクタが同時には成り立たない」「引数なしコンストラクタの判別子はまさにその定数との等価性に等しい」という 3 つの事実も生成されます。最後の性質により、両方の種類の分岐が混在する `match` でも自己整合性を保つことができます。

上記のレコードの行は、**レコード証人**や**プロトコルレシーバ**に対する述語をそもそもリフレクション可能にするための仕組みです。どちらもレシーバのソートに対する未解釈の射影記号へとローワリングされます。ソルバーはフィールドの*値*そのものについては何も知りませんが、1 つのレシーバが常に 1 つの値へ射影されることだけは把握します — これは、フィールドの連言からなる本体と、同じレシーバに関する仮説とを結び合わせるためにちょうど必要な情報です。

それ以外の構文 — ループ、ガード付き match 分岐、単なる値の返却以上のことを行う `if` ブロック、`..` 残余パターン — が含まれる場合、誤変換するのではなく関数は非リフレクション扱いになります。関数がどのゲートで落ちたかを確認するには `VERUM_LOG=debug` を付けて実行してください。

```text
reflection declined `a_guard`: body does not translate: field access
on a value whose named type is unknown to reflection: .None
```

`let` の行とガードの行は、その後ソルバーが信頼することになる本体への代入であるため、それらの**順序**も契約の一部です。ガードはその前に書かれた束縛を用いて畳み込まれ、後に書かれた束縛は含みません。ガードに続く束縛はそのガードが発火しなかった場合にのみ到達されるためであり、それはまさしくそのガードが変換されて生じる else 分岐そのものだからです。

## ソート {#sorts}

リフレクションされたシグネチャは、ゴール側が名付けるのと同じソートを名付けなければなりません。そうでなければ両者が矛盾する記号を出力してしまい、ソルバーはそれらを無関係なものとして扱います。そのため、両方の変換器は単一の典拠から応答します。

| Verum の型 | ソート |
|---|---|
| `Int` および整数型ファミリー | `Int` |
| `Float` ファミリー | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T` | `T` のソート — 参照はその参照先の事実を引き継ぐ |
| プログラム内で宣言されたレコード型またはバリアント型 | 未解釈ソート `Verum!<Name>` |
| バリアント定数 `K.A` | `Verum!K` — そのパラメータが持つソートと同じ |
| `List<T>` などのジェネリック型を含むその他すべて | `Int` |

プログラムが宣言した型は、スカラーではなく**自身の名前のもとで不透明**になります。この区別は極めて重要です。レコードを `Int` に置き換えてしまうと、射影が無意味な算術演算に変わってしまい、ソルバーがそれについて誤った「証明」をできてしまいます。

最後の行はそのもう半分の理由です。`List<Authority>` は検証器が形状を知っている名前ではなく、すべてのジェネリック型に不透明ソートを与えると互いに同じソートへ潰れてしまいます — そのため `Int` のままに留められます。ゴール側もそのような値に `Int` を与えるため、両者が一致します。

モジュールが `mount` する型も宣言済みとして数えられます。形状は検証対象のファイルだけでなく、検査がロードしたすべてのモジュールから取得されます。

## リフレクションされた関数の出力 {#what-a-reflected-function-becomes}

関数ごとに 2 行と、その本体が必要とする宣言が出力されます。

```smt2
; 本体が依存する宣言
(declare-sort Verum!Witness 0)
(declare-fun Verum!proj!Witness!pnt_asymptotic (Verum!Witness) Bool)

; 関数本体
(declare-fun pnt_predicate (Verum!Witness) Bool)
(assert (forall ((w Verum!Witness))
  (= (pnt_predicate w) (Verum!proj!Witness!pnt_asymptotic w))))
```

ソート宣言はそれらを使用する関数よりも前に出力され、複数の関数から生じる同一の宣言は 1 度だけ出力されます。

## 閉包ゲート {#the-closure-gate}

ブロック内で一度も宣言されていない記号を参照する本体があると、ソルバーはその問題のある 1 つだけでなくモジュール内の**ブロック全体**（すべてのリフレクション）を拒否します。したがって、レジストリはコールグラフの下で閉包をとります。宣言もリフレクションもされていないものを参照するエントリは除外され、1 つのエントリを除外するとその呼び出し元が開かれる（同様に未宣言参照となる）可能性があるため、不動点に達するまで反復します。

除外は黙って行われるのではなく、すべて報告されます。

```
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

この警告を「集約関数がリフレクション不可能である」と読み取るのは誤った結論です — 警告は失敗した*葉（leaf）*を名指しています。その葉をリフレクション可能にすれば、集約関数も続いてリフレクション可能になります。

## 何が起きたかを確認する {#seeing-what-happened}

ゴールが閉じないとき、証明器はその理由を説明します。

```bash
$ VERUM_TRACE_PROOFS=1 verum verify src/witness.vr
[proof-trace] apply_with lemma=`grounding` args=["w"] goal=`pnt_predicate(w)`
[proof-trace] instantiate_lemma `grounding` args=["w"] targets=["w"]: premises=0 conclusion=`pnt_predicate(w)`
[proof-trace] apply_with unified; emitting 0 premise subgoal(s)
[proof-trace] tactic Apply { … } on `pnt_predicate(w)` -> OK, 0 subgoal(s)
```

トレースは、タクティク名、対象となったゴール、補題の具体化方法、そして単一化が失敗した場合には失敗の両辺を出力します。この規律の全体像については **[証明の誠実性](/ja/docs/verification/proof-honesty)** を参照してください。

## 現在の境界 {#current-boundary}

現在のリフレクションは**非再帰**です。本体が自分自身を呼び出す関数は受理されず、`decreases` 検査付きの再帰的エンコーディングもありません。そのため、再帰的データ構造に対する構造的述語（木の平衡性や cons リストの整列性など）は、定義を展開するのではなく、プロトコルメソッドまたはレコードフィールドとして表現し、それらの射影を通じて推論します。

複数文からなる本体、ループ、およびペイロードを持つバリアントパターンも同様にフラグメントの範囲外です。述語にこれらが必要な場合の誠実な書き方は、その関数を非リフレクションのままにしておき、それが保証する事実を、使用する定理上の明示的な `requires` / `ensures` として記述することです。

## 関連項目 {#related}

- **[段階的検証](/ja/docs/verification/gradual-verification)** —
  13 の戦略と、その階層内で SMT レイヤーが占める位置。
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — どのソルバーが証明義務を受け取るか、そしてその理由。
- **[証明の誠実性](/ja/docs/verification/proof-honesty)** — 判定が何を主張してよいか、そしてその出所をどのように明示しなければならないか。
