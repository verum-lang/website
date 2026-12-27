---
sidebar_position: 2
title: 篩リフレクション
description: "純粋関数が SMT 定義になることで、篩型や定理がプログラムですでに使われている語彙を使って記述できるようになります。"
locale: "ja"
canonicalId: "verification/refinement-reflection"
canonicalSha256: "a1d0957597ec9ee6"
slug: "/ja/docs/verification/refinement-reflection"
---

# 篩リフレクション {#refinement-reflection}

篩型の述語や定理のゴールでは、ユーザー自身が定義した関数を呼び出すことができます — しかし、検証エンジンが呼び出しの*意味*を理解するには、その関数が SMT 論理へ**リフレクション（reflection）**されていなければなりません。リフレクションは、プログラムがすでに定義している述語によって Verum が篩型の語彙を拡張するための仕組みです。

このページでは、何がリフレクションの対象になるのか、リフレクションされた関数が何に変換されるのか、そしてリフレクションの境界がどこにあるのかを説明します。

## クイックスタート {#quick-start}

純粋でコンテキストフリーな述語（`is_even`）を定義し、`@verify(formal)` の事後条件（`where ensures is_even(result)`）内で直接使用します。

```verum
public pure fn is_even(n: Int) -> Bool {
    n % 2 == 0
}

@verify(formal)
fn make_even(n: Int) -> Int
    where ensures is_even(result)
{
    if is_even(n) { n } else { n + 1 }
}

fn main() {
    assert(is_even(make_even(7)));
    assert_eq(make_even(7), 8);
    assert_eq(make_even(10), 10);
    print(f"reflection ok: {make_even(7)}");
}
```

## 課題 {#the-problem}

篩型言語は、意図的に決定可能な範囲（算術、ブール値、比較）に留められています。そのため、`self.len() > 0` のような記述には追加の注釈が不要です。

一方で現実的な不変条件には、ドメイン固有の述語が必要になります。証人（witness）は完全か、木は平衡しているか、設定はレイヤー条件を満たしているか — これらはユーザー独自の概念であり、検証エンジンに伝えない限り検証エンジンはそれを知りません。

*どのように*伝えるかが重要です。リフレクションされていない `p(w)` は、定義公理を持たない不透明な適用として検証エンジンに渡されます。それに言及するゴールは真でも偽でもなく未制約となり、たとえその事実が仮説としてそのまま与えられていても、未証明のゴールとして現れます。

## リフレクションの対象 {#what-gets-reflected}

リフレクションは自動的に行われます — 書くべき属性はありません。モジュール内のすべての関数がリフレクタに提示され、次の条件を満たすものが定義公理を受け取ります。

- **コンテキストフリー（Context-free）** — コンテキストを宣言していないこと（`using [...]` があると結果が注入された状態に依存しうるため対象外になります）。
- **本体を持つパラメータ化関数（Parameterised with a body）** — 引数なしの関数は展開される定義ではなく定数とみなされ、本体を持たない宣言には展開する対象がありません。
- **単一の式へ畳み込み可能（Foldable into a single expression）** — 本体が単一の式であるか、`let` 束縛、ローカルに導入された変数への通常の `=` 再代入、早期リターンガード（`if c { return e; }`）、および定数反復回数の `while` ループ（畳み込みの上限である 256 文およびノード数上限 `VERUM_FOLD_TERM_BUDGET`（デフォルト 200,000 ノード）の範囲内で展開）のみから構成され末尾式で終わるブロックであること。
- **表現可能（Expressible）** — 畳み込まれた本体が下記の SMT-LIB フラグメントへ変換できること。

`pure` と宣言された関数（かつ `async`、ジェネレータ、`extern`、`throws` のいずれでもない関数）の本体が畳み込めない、あるいは変換できない場合 — たとえば動的な上限を持つループや未対応の演算子を含む場合 — リフレクションは定義公理を持たない**不透明宣言（opaque declaration）** `(declare-fun f (S…) R)` を出力します。これにより合同性（`f(x) == f(x)`）が保持され、不健全な公理を生むリスクを冒すことなく `f` に言及するゴールを整形式に保つことができます。非 `pure` 関数、引数なし関数、本体なし宣言、またはコンテキストを持つ関数は完全に却下されます。誤った公理が出力されることは決してありません — 変換器は近似を行うのではなく拒否するか不透明なままに留めます。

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
| 整数に対する `& \| ^` | 64 ビット符号付き `int2bv` / `bv2nat` ラウンドトリップ |
| `== != < <= > >=` | `= (not (= …)) < <= > >=` |
| `&& \|\| ! =>` | `and or not =>` |
| `if c { t } else { e }` | `(ite c t e)` |
| `f(a, b)` | `(f a b)` |
| 引数なしバリアントに対する `match k { K.A => …, K.B => … }` | `(= k path_K.A)` でガードされた右から左への `ite` 連鎖 |
| ペイロードを束縛する `match r { K.A(x) => … }` | `(Verum!is!K!A r)` でガードされ、`x` は `(Verum!payload!K!A!0 r)` に束縛 |
| `let x = e; …` および通常のローカル再代入 `x = e;` | 後続の式へ代入 |
| `if c { return t; } rest` | `(ite c t rest)` |
| 定数反復回数の `while` ループ | 現在の束縛に対して条件を定数畳み込みして展開 |
| `w.field` | `(Verum!proj!W!field w)` |
| `a.0`（タプルまたはニュータイプの位置アクセス） | `(Verum!tuple!Verum!<T>!0 a)` |
| `xs[i]`（インデックス参照） | `(Verum!index!<Sort> xs i)` |
| `p.method(args)`（メソッドチェーンを含む） | `(Verum!method!P!method p args…)` |
| `e as T`（拡大変換キャスト） | `e` を直接変換 |

ペイロードを持つコンストラクタは定数ではないため、その分岐では定数との等価性をテストできません。代わりに、そのコンストラクタには**判別子（discriminant）**（被検査式上の述語）が与えられ、各ペイロード位置には**射影（projection）**が与えられます。さらに、「いずれかのコンストラクタが成り立つ」「2 つのコンストラクタが同時には成り立たない」「引数なしコンストラクタの判別子はまさにその定数との等価性に等しい」という 3 つの事実も生成されます。最後の性質により、両方の種類の分岐が混在する `match` でも自己整合性を保つことができます。

レコード、位置アクセス、インデックス参照、およびメソッドの行は、**レコード証人**、**ニュータイプ**、または**プロトコルレシーバ**に対する述語をそもそもリフレクション可能にするための仕組みです。これらはいずれもレシーバのソートに対する未解釈の射影記号へとローワリングされます。検証エンジンはフィールドの*値*そのものについては何も知りませんが、1 つのレシーバが常に 1 つの値へ射影されることだけは把握します — これは、フィールドの連言からなる本体と、同じレシーバに関する仮説とを結び合わせるためにちょうど必要な情報です。

このフラグメントの範囲外にある構文 — 反復回数が定数でない `while` ループ、複合代入（`+=`）、フィールドやインデックスへの書き込み、分配束縛（destructuring）を伴う `let` パターン、ガード付き match 分岐、単なる 1 つの値の返却以上のことを行う `if` ブロック、あるいは畳み込み上限を超える本体 — は、誤変換するのではなく不透明宣言（`pure` 関数の場合）にフォールバックするかリフレクションを却下します。関数がどのゲートに該当したかを確認するには `VERUM_LOG=debug` を付けて実行してください。

```text
reflection declared `dynamic_sum` OPAQUE: body has a statement that is neither a `let`, an assignment to a local, nor an early-return guard — signature only, no body axiom
```

`let`、ローカル再代入、およびガードの行は、その後検証エンジンが信頼することになる本体への代入であるため、それらの**順序**も契約の一部です。ガードはその前に書かれた束縛を用いて畳み込まれ、後に書かれた束縛は含みません。ガードに続く束縛はそのガードが発火しなかった場合にのみ到達されるためであり、それはまさしくそのガードが変換されて生じる else 分岐そのものだからです。

## ソート {#sorts}

リフレクションされたシグネチャは、ゴール側が名付けるのと同じソートを名付けなければなりません。そうでなければ両者が矛盾する記号を出力してしまい、検証エンジンはそれらを無関係なものとして扱います。そのため、両方の変換器は単一の典拠から応答します。

| Verum の型 | ソート |
|---|---|
| `Int` および整数型ファミリー | `Int` |
| `Float` ファミリー | `Real` |
| `Bool` | `Bool` |
| `Text` | `String` |
| `&T`、`&checked T`、`&unsafe T` | `T` のソート — 3 つの参照ティアはいずれも参照先の事実を引き継ぐ |
| 篩型 `T{ ... }` | `T` のソート |
| レコード、バリアント、ニュータイプ、またはジェネリック具象化（`Witness`、`Hash<32>`、`List<T>`） | 未解釈ソート `Verum!<Name>` |
| バリアント定数 `K.A` | `Verum!K` — そのパラメータが持つソートと同じ |
| `fn f<T>(x: T)` における関数自身の裸の型パラメータ `T` | `Int` |
| その他の無名構造型 | `Verum!<Tag>` — ゴール変換器と共有される形状タグ |

プログラムが宣言した型は、スカラーではなく**自身の名前のもとで不透明**になります。この区別は極めて重要です。レコードを `Int` に置き換えてしまうと、射影が無意味な算術演算に変わってしまい、証明解消エンジンがそれについて無関係なことを「証明」できてしまいます。`Hash<32>` や `List<Authority>` のようなジェネリック具象化は基底コンストラクタの不透明ソート（`Verum!Hash`、`Verum!List`）を共有するため、フィールドやメソッドの射影が具象化をまたいで解決されます。

関数自身の裸の型パラメータ（`fn ident<T>(x: T) -> T` における `T`）はそのもう半分の仕組みです。これはモジュール内で宣言された公称型ではなく呼び出し元の型を表すため、リフレクションされたシグネチャとゴール側の両方がこれを `Int` へ写像することで、あらゆる呼び出し箇所で両者が一致するようにしています。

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

ソート宣言はそれらを使用する関数よりも前に出力され、複数の関数から生じる同一の宣言は 1 度だけ出力されます。不透明な `pure` 関数では `(declare-fun …)` 行と必要な `(declare-sort …)` 行のみが出力され、`(assert (forall …))` 公理は出力されません。

## 閉包ゲート {#the-closure-gate}

ブロック内で一度も宣言されていない記号を参照する本体があると、検証エンジンはその問題のある 1 つだけでなくモジュール内の**ブロック全体**（すべてのリフレクション）を拒否します。したがって、レジストリはコールグラフの下で閉包をとります。宣言もリフレクションもされていないものを参照するエントリは除外され、1 つのエントリを除外するとその呼び出し元が開かれる（同様に未宣言参照となる）可能性があるため、不動点に達するまで反復します。

除外は黙って行われるのではなく、すべて報告されます。

```text
warning: refinement reflection: skipping `chain_predicate` — its body
references `helper`, which is neither a parameter nor another reflected
function; reflecting it would invalidate the module's entire SMT block.
Other reflections are unaffected.
```

この警告を「集約関数がリフレクション不可能である」と読み取るのは誤った結論です — 警告は失敗した*葉（leaf）*を名指しています。その葉をリフレクション可能にする（または `pure` を付けて不透明宣言を受け取るようにする）ことで、集約関数も続いてリフレクション可能になります。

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

## リフレクションの境界 {#current-boundary}

リフレクションは**非再帰**です。本体が自分自身を呼び出す関数は展開されず、`decreases` 検査付きの再帰的エンコーディングもありません。そのため、再帰的データ構造に対する構造的述語（木の平衡性や cons リストの整列性など）は、定義を展開するのではなく、プロトコルメソッドまたはレコードフィールドとして記述し、それらの射影を通じて推論します。

定数でない反復回数を持つループ、ガード付き match 分岐、複合代入、フィールドやインデックスへの書き込み、および縮小整数キャストも同様に、展開対象のフラグメントの範囲外です。述語にこれらが必要な場合は、その関数を非リフレクション（または `pure` による不透明宣言）のままにしておき、それが保証する事実を、使用する関数や定理上の明示的な `requires` / `ensures` 契約として記述してください。

## 関連項目 {#related}

- **[段階的検証](/ja/docs/verification/gradual-verification)** —
  13 の戦略と、その階層内で SMT レイヤーが占める位置。
- **[SMT ルーティング](/ja/docs/verification/smt-routing)** — 検証ルーティングが証明義務をどのようにディスパッチするか、そしてその理由。
- **[証明の誠実性](/ja/docs/verification/proof-honesty)** — 判定が何を主張してよいか、そしてその出所をどのように明示しなければならないか。
