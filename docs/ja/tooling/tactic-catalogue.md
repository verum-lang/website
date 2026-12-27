---
sidebar_position: 11
title: タクティックカタログ
description: "Verum ドキュメント: タクティックカタログ。"
locale: "ja"
canonicalId: "tooling/tactic-catalogue"
canonicalSha256: "ba2483b3f0e466ad"
slug: "/ja/docs/tooling/tactic-catalogue"
---

# `verum tactic` — 産業グレードのタクティックコンビネータカタログ {#verum-tactic-industrial-grade-tactic-combinator-catalogue}

このページは、これまで定理を証明したことがない開発者向けに書かれた、Verum タクティックシステムの完全リファレンスです。まず第一原理（タクティックとは*何か*、なぜ必要なのか）から始めて、ゴールスタックのメンタルモデルを構築し、そのうえで 15 の標準コンビネータとその代数的法則に踏み込みます。

最後まで読めば、次のことが理解できます。

- 証明ゴールとは何か、また Verum がそれをどう表現するか。
- カーネルがすべてのステップを検証しながら、なぜ証明が 1 タクティックずつ構築されるのか。
- あらゆる Verum の証明へと合成できる 15 の標準コンビネータ。
- 証明簡約器（proof simplifier）がタクティック式を正規化するために使用する 12 の代数的法則。
- `verum tactic list / explain / laws` がカタログをプログラムからどう公開するか。

すでに Coq / Lean / Isabelle をご存じの場合は、**[15 の標準コンビネータ](#the-15-canonical-combinators)** へ直接読み飛ばして構いません。証明を書くのが初めての方は、ここから始めてください。

---

## クイックスタート {#quick-start}

実行可能な `fn main()` と同じモジュール内で、2 つの代数的恒等式の定理を
`proof by auto` によって証明（discharge）します：

```verum
theorem add_zero_left(x: Int): 0 + x == x {
    proof by auto
}

theorem mul_one_right(x: Int): x * 1 == x {
    proof by auto
}

fn main() {
    assert_eq(0 + 19, 19);
    assert_eq(19 * 1, 19);
    print("tactic-catalogue ok");
}
```

## タクティックとは何か {#what-is-a-tactic}

**定理（theorem）**とは主張のことです（例：「すべての整数 `x` について、`x > 0` ならば `succ(x) > 0` である」）。**証明（proof）**とは、その主張を正当化する構成物のことです。

証明サポートのないプログラミング言語では、主張は単なるコメントにすぎません。Verum では定理をその証明と並べて記述し、**カーネル**（Verum の小さく信頼された中核）がすべての推論ステップが妥当である場合にのみ証明を受理します。カーネルが受理すれば、その定理は永続的にコーパスの一部となり、将来のいかなる編集もそれを覆すことはできません。

しかし、どのようにして証明を*構築*するのでしょうか。証明項（proof term）全体を手書きすることもできます — あらゆる変数束縛、あらゆる型昇格、あらゆるカーネル規則の呼び出しを記述するのです。1 行の定理であればそれでも構いませんが、実用的なコーパスでは記述不可能です。典型的な Verum の定理は、内部で数十ものカーネル規則適用を生成します。

**タクティック（tactic）**とは、「現在のゴールに対してこの証明ステップを実行せよ」と指示する小さな命令です。例を挙げます。

- `intro` — 「ゴールが `forall x. P(x)` ならば、`x` を導入してゴールを `P(x)` に簡約せよ。」
- `apply succ_pos` — 「補題 `succ_pos` が証明している結論は私のゴールと一致する。これを使え。」
- `auto` — 「標準的な自動化（簡約、反射律、決定手続きなど）を試みよ。」

あなたは**タクティックの列**として証明を記述します。カーネルは各タクティックを辿ってその効果を検証し、受理（ゴールが解消された）または拒否（何が誤っているかを伝えるエラー）のいずれかを返します。生の証明項を直接構築する必要は一切ありません — タクティックがそれを代行します。

```verum
@verify(formal)
public theorem succ_pos(x: Int)
    requires x > 0
    ensures succ(x) > 0
    proof by {
        intro                    // x と仮定 x > 0 を導入
        apply add_pos_pos        // succ(x) = x + 1 であり、両方の加数が正
        auto                     // 残った自明なゴールをすべて解消
    };
```

3 つのタクティック → カーネル受理済みの定理。生の証明項は一切表に出ません。

---

## ゴールスタックモデル {#the-goal-stack-model}

カーネルが証明のチェックを開始すると、まず 1 つの**ゴール**が提示されます。それは、証明しようとしている定理（`ensures` 節と、ローカルコンテキスト — 変数、仮定、スコープ内の補題 — を合わせたもの）です。

各タクティックは次の 3 つのうちのいずれかを行います。

1. **ゴールを閉じる** — カーネルはこのゴールの証明完了を記録します。新たな作業は増えません。
2. **ゴールをより小さなゴールに置き換える** — 例として、`P -> Q` に対する `intro` はゴールを `Q` に減らします（`P` は仮定コンテキストへ移されます）。
3. **ゴールを複数のゴールに分割する** — 例として、`A ∧ B` に対する `split` は `A` と `B` の 2 つのゴールを生成します。それぞれを個別に解消する必要があります。

したがって、任意の時点における証明状態は**未解決ゴールのスタック**です。証明本体はスタックが空になった状態で終了しなければなりません。あるタクティックが 3 つのゴールのうち 1 つを閉じれば残りは 2 つになり、次のタクティックはスタックの先頭に対して作用します。

これが後述する**フォーカスコンビネータ**（`all_goals`、`index_focus`、`named_focus`、`per_goal_split`）の基盤です。これらを使うことで、先頭だけでなく未解決ゴールスタック全体に注意を向けることができます。

---

## 「カーネルで検証済み」とはどういう意味か {#what-does-kernel-checked-mean}

Verum は **LCF 原則**に従っています。すなわち、証明項を構築するうえで信頼されるのは小さな中核（カーネル）のみです。どれだけ巧妙なタクティックであっても、最終的にはカーネル規則の適用を出力し、カーネルがそれを検証します。カーネルが拒否すればタクティックは失敗します — 誤った証明を確定させる術はありません。

このことは次を意味します。

- バグのあるユーザー定義タクティックは明確に失敗することはあっても、偽の定理を生み出すことはできません。
- LLM が生成した証明ステップ（**[LLM タクティックプロトコル](/ja/docs/tooling/llm-tactic)** を参照）もカーネルによって再チェックされるため、LLM のハルシネーションがコーパスを汚染することはありません。
- 設定を誤った自動化（`auto` が誤った項を返す場合など）も、証明が確定した後ではなく境界で捕捉されます。

カーネルは小さく保たれています（固定された推論規則の集合 — 可搬なネイティブ `proof_checker` では 17 個の型付け・変換規則、`verum audit --kernel-rules` で列挙される監査済み規則が 25 個、`verum_kernel::proof_tree::KernelRule` には 38 個の型付きバリアントがあります。**[信頼カーネル](/ja/docs/verification/trusted-kernel)** を参照してください）。このページで解説するすべての要素 — タクティック、コンビネータ、簡約器、証明探索 — はカーネルの**外側**にあります。カーネルはどのタクティックが項を生成したかを気にせず、その項が整形式（well-formed）であることだけを検証します。この分離こそが、Verum の信頼境界（trust boundary）を強固にしている理由です。

---

## なぜコンビネータなのか {#why-combinators}

少数のタクティックは個々のゴールを処理できますが、それらを組み合わせる手段が必要です。「これを行い、次にそれを行う」「これを試し、失敗したらそれを試す」「ゴールが変化しなくなるまで繰り返す」「残っているすべてのゴールに対してこれを行う」といった合成が**コンビネータ（combinator）**です。

Verum が厳密に 15 個の標準コンビネータを提供しているのは、重複も隙間もなくあらゆる合成パターンを網羅できるからです。

| 目的 | コンビネータ |
|---|---|
| 2 つのタクティックを順番に実行する | `seq` (`a ; b`) |
| `a` を試し、失敗したら `b` を試す | `orelse` (`a \|\| b`) |
| 複数の選択肢を試し、最初に成功したものを採用する | `first_of` (`first { … }`) |
| 不動点に達するまでタクティックを繰り返す | `repeat` |
| 同じことを回数上限付きで行う | `repeat_n` |
| タクティックを試し、失敗しても何もしない | `try` |
| ゴールを完全に閉じることを確約する | `solve` |
| 何もせず常に成功するタクティック | `skip` |
| 常に失敗するタクティック | `fail` |
| すべての未解決ゴールに対してタクティックを実行する | `all_goals` |
| i 番目の未解決ゴールにフォーカスする | `index_focus` |
| ラベルでゴールにフォーカスする | `named_focus` |
| 未解決ゴールへ分岐を 1 対 1 で割り当てる | `per_goal_split` |
| 前向き推論スタイルの中間事実を導入する | `have` |
| 明示的な引数を指定して補題を適用する | `apply_with` |

これらが合わさって小さく完全な代数を形成します。証明簡約器は後述の代数的法則を用いて、カーネルが受け取る前にタクティック式を正規化します — `skip ; t` は `t` になり、`(t || u) || v` は `t || (u || v)` になります。

---

## 一気通貫の実例 {#end-to-end-worked-example}

標準コンビネータのみを使って、ゼロから定理を証明してみましょう。

主張：**すべての整数 x について、x が正ならば x + 1 も正である**。

```verum
mount core.proof.tactics.*;          // 標準タクティックをスコープに取り込む

@verify(formal)
public theorem succ_pos_explicit(x: Int)
    requires x > 0
    ensures x + 1 > 0
    proof by {
        // ステップ 1: 仮定 `x > 0` を名前付き仮定 `h` として
        // ローカルコンテキストに導入する。
        intro h

        // ステップ 2: 単純な算術を使ってゴールを書き換える。
        // `linarith` は整数上の線形算術に対する決定手続きであり、
        // `h : x > 0` を認識して `x + 1 > 0` を証明する。
        linarith
    };
```

2 つのタクティックです。カーネルは次のように辿ります。

- `intro h` — エラボレートされたゴール `forall x. x > 0 -> x + 1 > 0` を受け取り、`x` を導入して `x > 0` を `h` として束縛し、新しいゴールを `x + 1 > 0` とします。
- `linarith` — スコープ内の `h : x > 0` とともにゴール `x + 1 > 0` を受け取り、線形算術の決定手続きを実行して閉じた証明を生成します。これでゴールスタックは空になります。

証明完了です。カーネルが証明書を出力し、閉包ハッシュ（closure hash）が記録され（**[インクリメンタルキャッシュ](/ja/docs/tooling/incremental-cache)** を参照）、その定理は永続的にコーパスの一部となります。

もし誤ったタクティック — たとえば `apply some_nonsense_lemma` — を書いた場合、カーネルはどのステップがなぜ失敗したかを伝える構造化された拒否応答を返します。それらの拒否を実行可能な修正案に変換する構造化提案エンジンについては、**[証明修復](/ja/docs/tooling/proof-repair)** を参照してください。

---

## 15 の標準コンビネータ {#the-15-canonical-combinators}

このカタログは Verum タクティックシステムにおける**信頼できる唯一の情報源（single source of truth）**です。IDE 補完、ドキュメントジェネレータ、証明簡約器、および CI での形状固定はすべてこのカタログを参照します。`verum tactic` サブコマンドはこのカタログをプログラムから利用できるように公開します。

### カテゴリ {#categories}

15 のコンビネータは 5 つの概念的カテゴリに分類されます。

| カテゴリ | メンバー | 役割 |
|---|---|---|
| **identity** | `skip`, `fail` | `seq` / `orelse` の単位元（代数的中立要素）。 |
| **composition** | `seq`, `orelse`, `first_of` | 複数のタクティックを 1 つに結合する。 |
| **control** | `repeat`, `repeat_n`, `try`, `solve` | 評価フローを制御する（ループ、ソフトフェイル、完全解消ガード）。 |
| **focus** | `all_goals`, `index_focus`, `named_focus`, `per_goal_split` | 未解決ゴールスタック全体に注意を向ける。 |
| **forward** | `have`, `apply_with` | Lean / SSReflect スタイルの前向き連鎖。 |

`verum tactic list --category <C>` はカテゴリでフィルタリングし、`verum tactic explain <name>` は単一コンビネータの完全なドキュメントを表示します。

### 単位元（Identity） {#identity}

#### `skip` {#skip}

恒等タクティックです。常に成功し、証明状態を変更しません。`seq` の単位元：`skip ; t ≡ t ≡ t ; skip`。

`skip` を単体で書くことはまずありませんが、条件付きコンビネータにおいて不可欠な役割を果たします。

```verum
if has_hypothesis(h) { intro } else { skip }
```

`h` がスコープ内にあれば `intro` が実行され、そうでなければ条件分岐は何もしない操作へと簡約されます。

#### `fail` {#fail}

常に失敗するタクティックです。`orelse` の単位元：`fail || t ≡ t`。「何もしない」にフォールバックするとバグになるような連鎖において、成功する分岐の提供を強制します。

```verum
first { specialised_tactic; fail }
//      ^^^^^^^^^^^^^^^^^^  ^^^^
//      ゴールを必ず閉じなければならない。フォールバックなし。
```

### 合成（Composition） {#composition}

#### `seq` (`t1 ; t2`) {#seq-t1-t2}

逐次合成：`t1` を実行し、その結果生じたすべてのサブゴールに対して `t2` を実行します。結合的であり、簡約器は右結合に正規化します。

```verum
intro ; split ; auto
```

これは `intro` を実行し、次に各未解決ゴール上で `split` を実行し、さらにその結果生じた各ゴール上で `auto` を実行します。

#### `orelse` (`t1 || t2`) {#orelse-t1-t2}

選択：まず `primary` を試し、失敗したら `fallback` を試します。最初の成功が採用されます。ディスパッチ連鎖で多用されます。

```verum
ring || nlinarith
```

`ring` は高速ですが環の恒等式しか扱えません。`nlinarith` は低速ですがより汎用的です。まず `ring` を試し、失敗したらフォールバックします。

#### `first_of` (`first { t1; t2; … }`) {#firstof-first-t1-t2}

リスト上の最初の成功を選択します。ネストされた `orelse` と等価ですが、3 つ以上の選択肢がある場合に読みやすくなります。単一要素形式は縮退します：`first_of([t]) ≡ t`。

```verum
tactic pick_solver() {
    first { refl; assumption; auto; smt }
}

// カンマ区切りのリスト形式も受理します:
tactic pick_solver_list() {
    first [ refl, assumption, auto, smt ]
}
```

### 制御（Control） {#control}

#### `repeat` {#repeat}

無制限の繰り返しです。不動点に達するか、本体が失敗／進捗しなくなった時点で停止します。停止性は証明状態マネージャの「ゴール不変」検出器によって保証されます — 状態を前進させないタクティックはループを停止させます。

```text
repeat { simp ; rewrite_with(assoc) }
```

項が安定するまで簡約と書き換えを繰り返します。

#### `repeat_n` (`repeat_n(count, body)`) {#repeatn-repeatn-count-body}

回数制限付きの繰り返しであり、`body` を最大 `count` 回実行します。簡約器は次の 2 つの代数的ショートカットを利用します。

- `repeat_n(0, t) ≡ skip` — 0 回の反復は何も作業を行えないため縮退します。
- `repeat_n(1, t) ≡ t` — 1 回だけの反復は本体そのものであり、ループのオーバーヘッドは `n ≥ 2` でのみ観測されます。

#### `try` (`try { t }`) {#try-try-t}

ソフトフェイルです。`body` を実行し、失敗しても証明状態は変更せず `try` 自体は成功します。`t || skip` に脱糖（desugar）されます。

```verum
try { norm_num } ; auto
```

適用できれば `norm_num` を実行し、そうでなければ状態をそのままにして次へ進みます。「あると望ましい」前処理として便利です。

#### `solve` (`solve { t }`) {#solve-solve-t}

**完全解消ガード（Total-discharge guard）。** `body` を実行し、1 つでもゴールが未解決のまま残っていればタクティック全体を**失敗**させます。これはコンビネータが宣言できる最も強い契約であり、フォーカス中のゴールを完全に閉じることを確約します。

```verum
solve { intro ; auto }   // ゴールを完全に閉じることを確約
```

代数的法則：未解決ゴールが空でない限り `solve { skip } ≡ fail`。完全な解消を期待する証明の葉（leaf）で `solve` を使用してください — 「自動化」が誤ってゴールを開いたまま残した場合、`solve` は証明を黙って半成功させる代わりに問題を即座に表面化させます。

### フォーカス（Focus） {#focus}

#### `all_goals` (`all_goals { t }`) {#allgoals-allgoals-t}

すべての未解決ゴールに対して独立に `body` を適用します。いずれかのゴールで `body` が失敗すると全体が失敗します。分岐タクティックと組み合わせてよく使われます。

```verum
split ; all_goals { auto }
```

`split` が 2 つのゴール（`A` と `B`）を生成した後、`all_goals { auto }` はそれぞれに対して `auto` を実行します。

`all_goals { skip } ≡ skip` — すべてのゴールに `skip` を適用するのは実質的に何もしない操作です。

#### `index_focus` (`i: t`) {#indexfocus-i-t}

`i` 番目のゴール（1 始まり）にフォーカスします。そのゴールに対してのみ `body` を実行し、他のゴールは後のために保持します。

```text
split ; 1: { auto } ; 2: { ring }
```

`split` が 2 つのゴールを生成した後、1 番目に `auto` を、2 番目に `ring` を実行します。

#### `named_focus` (`case label => t`) {#namedfocus-case-label-t}

`label` というラベルの付いたゴールにフォーカスします。ゴールラベルは `intro_as` / `case` の導入によって付与されます。

```text
destruct h ;
  case left  => { auto } ;
  case right => { contradiction }
```

`destruct h` が 2 つの名前付きゴール（`left` と `right`）を生成したとき、各ハンドラは自身のラベル付き分岐に対してのみ実行されます。

#### `per_goal_split` (`[t1; t2; t3]`) {#pergoalsplit-t1-t2-t3}

未解決ゴールに対して分岐を 1 対 1 で割り当てます。ゴール数と分岐数が一致しない場合は失敗します — この厳密な一致チェックは意図的なものです。ゴール数が想定より少ないときに分岐を黙って切り捨てると、論理エラーが隠蔽されてしまうためです。

```verum
split ; [ auto ; ring ]
```

最初の分岐が最初のゴールを処理し、2 番目の分岐が 2 番目のゴールを処理します。もし `split` が 2 つではなく 3 つのゴールを生成していた場合、タクティックは即座に失敗します。

### 前向き推論（Forward） {#forward}

前向きスタイルのコンビネータは、証明の残りの部分から名前で参照できる中間事実を導入します。これはゴールから逆向きに推論する後ろ向き連鎖（`intro` / `apply`）と対照的です。

#### `have` (`have h : T := { proof }`) {#have-have-h-t-proof}

前向きスタイルの仮定導入です。`proof` によって `T` を証明し、それを `h` として束縛したうえで元のゴールを続行します。

```text
have h : x > 0 := { norm_num } ; rewrite_with(h)
```

これにより、`h` は証明の後半で参照できる仮定になります。`proof` が `T` を解消できなければ失敗します — 束縛された名前は成功した場合にのみスコープに入ります。

#### `apply_with` (`apply X with [a, b, …]`) {#applywith-apply-x-with-a-b}

明示的インスタンス化による補題適用です。型推論が適切な証人（witness）を選べない場合に使用します。引数は宣言順で補題の型変数に代入され、アリティが一致しない場合は即座に失敗します。

```text
apply add_comm with [a, b]
```

概念的には `apply add_comm; instantiate(a); instantiate(b)` と同等ですが、1 行で記述できます。

---

## 12 の代数的法則 {#the-12-algebraic-laws}

証明簡約器は、評価の前にこれらの恒等式を利用してタクティック式を正規化します。証明項を読んだりデバッグしたりする際、簡約器が記述した内容を書き換えている場合があるため、これらを理解しておくと役立ちます。

| 法則 | 命題 |
|---|---|
| `seq-left-identity` | `skip ; t                     ≡ t` |
| `seq-right-identity` | `t ; skip                     ≡ t` |
| `seq-associative` | `(t ; u) ; v                  ≡ t ; (u ; v)` |
| `orelse-left-identity` | `fail \|\| t                  ≡ t` |
| `orelse-right-identity` | `t \|\| fail                  ≡ t` |
| `orelse-associative` | `(t \|\| u) \|\| v            ≡ t \|\| (u \|\| v)` |
| `repeat-zero-is-skip` | `repeat_n(0, t)               ≡ skip` |
| `repeat-one-is-body` | `repeat_n(1, t)               ≡ t` |
| `try-equals-orelse-skip` | `try { t }                    ≡ t \|\| skip` |
| `solve-of-skip-fails-when-open` | `solve { skip }               ≡ fail (when goals open)` |
| `first-of-singleton-collapses` | `first_of([t])                ≡ t` |
| `all-goals-of-skip-is-skip` | `all_goals { skip }           ≡ skip` |

すべての法則は、以下の JSON スキーマ内で関与するコンビネータに紐づけられています。

:::note{title="これらの法則における「成り立つ（holds）」の意味"}
12 個のうち 8 個には、コンビネータ木の構造的等価性に基づいて判定する専用の述語（`crates/verum_smt/src/tactic_laws.rs` 内の `check_andthen_left_identity` とその兄弟関数）があります。残りの 4 個は `normalize()` を通じて検証されます。プリミティブタクティックに対する単体テストスイートがこれらをカバーしており、そのうち 2 つのテストはインベントリ自体（`SIMPLIFIER_APPLIES` が厳密に 12 個のエントリを持つこと、およびすべてのカタログ法則がその中に含まれること）を固定しているため、法則がいつの間にかドキュメントのみの存在になってしまうことはありません。

これらは、簡約器が利用するレベルである**コンビネータ代数上の書き換え規則の恒等式**としてチェックされています。証明状態上の意味論的等価性として機械検証されているわけではありません。現時点ではタクティックコンビネータに Verum 側の証明コーパスはなく、`core/proof/tactics/` には `theorem` が含まれていません。
:::

---

## CLI サーフェス {#cli-surface}

```bash
verum tactic list    [--category <C>] [--format plain|json]
verum tactic explain <name>           [--format plain|json]
verum tactic laws                     [--format plain|json]
```

### `verum tactic list` {#verum-tactic-list}

標準カタログ内のすべてのコンビネータを 1 行のセマンティクス要約とともに表示します。JSON 出力は安定したスキーマで提供されます。

```json
{
  "schema_version": 1,
  "count": 15,
  "entries": [
    {
      "name": "solve",
      "category": "control",
      "signature": "solve(body: Tactic)",
      "semantics": "Total-discharge guard. Runs `body`; if any open goal remains, the whole tactic FAILS.",
      "example": "solve { intro ; auto }   // commits to fully closing the goal",
      "doc_anchor": "tactic-solve",
      "laws": ["solve-of-skip-fails-when-open"]
    }
  ]
}
```

`--category` を指定しない場合、`count` は常に 15 です。`--category <C>` を指定した場合、`count` はそのカテゴリの要素数になります。5 つのカテゴリの合計は 15 です。

### `verum tactic explain <name>` {#verum-tactic-explain}

単一コンビネータの完全なドキュメントを表示します：シグネチャ、セマンティクス、例、このコンビネータが関与する代数的法則（`lhs ≡ rhs` 形式の描画と根拠付き）、およびドキュメントジェネレータが使用する安定した `doc_anchor` が含まれます。

```bash
$ verum tactic explain seq
seq — composition category
─────────────────────────

Signature : seq(first: Tactic, then: Tactic)
Semantics : Sequential composition: run `first`, then run `then`
            on every resulting subgoal.

Example:
    intro ; split ; auto

Algebraic laws:
  • seq-left-identity
      skip ; t ≡ t
  • seq-right-identity
      t ; skip ≡ t
  • seq-associative
      (t ; u) ; v ≡ t ; (u ; v)

Doc anchor: #tactic-seq
```

不明な名前を指定すると非ゼロで終了します。

```text
unknown tactic 'X' — run `verum tactic list` for the full catalogue
```

### `verum tactic laws` {#verum-tactic-laws}

12 の標準代数的法則を構造化リストとして表示します。コンビネータのエントリから参照されるすべての法則は、必ずこのインベントリに含まれていなければなりません — カタログはドキュメントジェネレータと証明簡約器の双方にとって信頼できる唯一の情報源です。

```json
{
  "schema_version": 1,
  "count": 12,
  "laws": [
    {
      "name": "seq-left-identity",
      "lhs": "skip ; t",
      "rhs": "t",
      "rationale": "skip is the left identity for sequential composition...",
      "participants": ["skip", "seq"]
    }
  ]
}
```

---

## 標準ライブラリのマウントツリー {#standard-library-mount-tree}

Verum 標準ライブラリは `core.proof.tactics` 配下に 8 つのトピック別モジュールを提供しています。各モジュールは、標準コンビネータをドメイン固有の名前でラップした `tactic` 宣言をエクスポートします。

```verum
mount core.proof.tactics.basic;        // refl, assumption, trivial, exact, by_axiom
mount core.proof.tactics.arithmetic;   // omega, linarith, nlinarith, ring, field, norm_num
mount core.proof.tactics.logical;      // intro, intro_as, split, left, right, witness,
                                       // auto, smt, blast, by_contradiction
mount core.proof.tactics.structural;   // induction, destruct, destruct_as, case, cases,
                                       // induction_on
mount core.proof.tactics.rewrite;      // simp, simp_with, rewrite, rewrite_reverse,
                                       // unfold, fold, change, symm, trans, congr
mount core.proof.tactics.combinators;  // skip, fail, seq, orelse, repeat_n,
                                       // repeat_until_done, first_of, all_goals,
                                       // focus, try_tactic, solve, case_focus,
                                       // per_goal_split
mount core.proof.tactics.forward;      // have, apply_with
mount core.proof.tactics.meta;         // quote, unquote, goal_intro, hypotheses_intro
```

glob マウントを使うとライブラリ全体をスコープに取り込めます。

```verum
mount core.proof.tactics.*;
```

ラップされたすべてのタクティックについて、基盤となるコンビネータはこのページで解説しています。ラッパー自体の詳細は **[リファレンス → タクティック](/ja/docs/reference/tactics)** のモジュール別リファレンスを参照してください。

---

## 独自コンビネータの合成 {#composing-your-own-combinators}

`tactic` で宣言されたユーザー定義タクティックはファーストクラスであり、他のタクティックを引数に取ったり、カタログ内の任意のコンビネータを呼び出したりできます。

```verum
// ドメイン固有のショートカット: ring、linarith、auto の順に試す。
tactic algebra_try() {
    first { ring; linarith; auto }
}

// auto の完全解決または失敗バリアント。
tactic auto_solve() {
    solve { auto }
}

// 最大 2 つの引数を推論して補題を適用する。
tactic apply_or_apply_with(lem: Tactic) {
    apply(lem) || try { apply_with(lem, []) }
}
```

簡約器は実行前にすべてのタクティック式へ 12 の代数的法則を適用するため、`algebra_try() ; skip` は自動的に単なる `algebra_try()` へと縮約されます。

---

## CI での利用 {#ci-usage}

カタログの形状を固定することが標準的な CI ゲートとなります。

```bash
# ツールチェーンの他の箇所を更新せずにコンビネータを追加・削除する
# 将来のコミットをブロックする。
verum tactic list --format json | jq '.count' | grep -q '^15$'
verum tactic laws --format json | jq '.count' | grep -q '^12$'
```

これにより、簡約器やドキュメントパイプラインが追従しないままタクティックサーフェスだけが変化してしまう種類のバグを捕捉できます。

---

## メンタルモデルのまとめ {#mental-model-summary}

- **タクティック**とは、1 つの証明ステップに対する小さな命令です。
- **証明本体**とは、未解決ゴールスタックが空になるまで進めるタクティックの列です。
- **カーネル**がすべてのステップを検証するため、カーネル外にあるタクティックが偽の定理を構築することはできません。
- **コンビネータ**はタクティックを合成します：逐次実行、選択、反復、フォーカス、前向き連鎖。
- Verum は 15 の標準コンビネータと 12 の代数的法則を提供しており、すべて `verum tactic` 経由で公開されています。
- カタログが信頼できる唯一の情報源であり、IDE / ドキュメント / 簡約器 / CI のすべてがこれを参照します。

---

## 相互参照 {#cross-references}

- **[検証 → タクティック DSL](/ja/docs/verification/tactic-dsl)** — カスタムタクティックを*記述する*ための表面構文とマクロレベルのセマンティクス。
- **[検証 → 証明](/ja/docs/verification/proofs)** — 証明本体の文法と、タクティックがカーネルとどう関係するか。
- **[リファレンス → タクティック](/ja/docs/reference/tactics)** — `core.proof.tactics.*` に含まれるすべての `tactic` に関する完全な個別リファレンス。
- **[自動論文ジェネレータ](/ja/docs/tooling/auto-paper)** — 異なる出力形式間での安定したハイパーリンクのために `doc_anchor` フィールドを使用します。
- **[証明ドラフト](/ja/docs/tooling/proof-drafting)** — ゴールで行き詰まった際、次にどのタクティックを適用すべきかを提案エンジンに問い合わせます。
- **[証明修復](/ja/docs/tooling/proof-repair)** — カーネルがタクティックを拒否した際、ランク付けされた構造化修正案を修復エンジンに問い合わせます。
- **[LLM タクティックプロトコル](/ja/docs/tooling/llm-tactic)** — カーネルの信頼境界を損なうことなく、LLM にタクティックを提案させる LCF スタイルのフェイルクローズループ。
- **[インクリメンタルキャッシュ](/ja/docs/tooling/incremental-cache)** — 一度証明が受理されると、その閉包ハッシュがキャッシュされ、以降の実行ではカーネルの再チェックがスキップされます。
