---
sidebar_position: 10
title: 策略目錄
description: 所有內建策略 — 簽章、語意，以及何時選用何種策略。
locale: "zh-tw"
canonicalId: "reference/tactics"
canonicalSha256: "e7bddbc931fd1977"
slug: "/zh-tw/docs/reference/tactics"
---

# 策略目錄 {#tactic-catalogue}

策略（Tactics）是 Verum 證明 DSL 中的動詞。策略會將一個證明狀態（零個或多個開放目標，每個目標皆帶有假設上下文）轉換為新的證明狀態。當 `T` 將證明狀態推導至零個目標時，`proof by T` 即告成功。

本頁是所有**內建**策略的參考手冊。關於 DSL 語法，請參見 [證明 DSL](/zh-tw/docs/language/proof-dsl)。

文法：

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

## 快速開始 {#quick-start}

在 `theorem` 宣告中使用 `proof by auto` 自動解除算術恆等式，並搭配可執行的 `fn main()`：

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

## 平凡策略 {#trivial-tactics}

### `trivial` {#trivial}

解決依定義即為真的目標：`true`、`0 <= 0`、`forall x: Unit. x == ()`，以及簡單的反身等式（reflexive equalities）。

```verum
theorem t_zero() ensures 0 == 0 { proof by trivial }
```

### `assumption` {#assumption}

當目標**恰好**是目前的其中一個假設時關閉該目標。

```verum
theorem h(p: Bool) requires p ensures p { proof by assumption }
```

### `contradiction` {#contradiction}

若假設中包含邏輯矛盾（例如 `h: False`，或同時存在 `a > b` 與 `a <= b`），則關閉任何目標。

```verum
theorem ex_falso(p: Bool)
    requires p, !p
    ensures forall x: Int. x == x
{
    proof by contradiction
}
```

## 引入策略 {#introduction-tactics}

### `intro` {#intro}

從目標中引入一個變數或假設：

- `forall x: T. P(x)` → 目標變為 `P(x)`，且上下文中新增 `x: T`。
- `P -> Q` → 目標變為 `Q`，且上下文中新增 `h: P`。

```text
// 目標：forall n: Int. n == n
proof {
    intro n;
    // 現在：n: Int，目標：n == n
    exact Eq.refl(n)
}
```

### `intros` {#intros}

重複執行 `intro`，直到目標不再是 `forall` 或蘊含（implication）。這是常見的起手式。

### `exact(term)` {#exact-term}

提供精確的證明項 — 當呼叫端手邊已有見證（witness）時使用。

```verum
theorem refl_eq<T>(x: T): HottPath<T>(x, x)
{
    proof by exact(refl(x))
}
```

### `apply(lemma)` {#apply-lemma}

套用一個引理或假設。將目標與引理的結論進行比對；剩餘的前提會成為新的子目標。策略後端會將同一組推斷出的引數代入結論與每一個前提中。僅能推斷已宣告的引理參數；函式與述詞名稱維持固定。明確傳入的引數會保留其運算式結構，且必須符合所宣告的參數數量，不能為了湊合目標而被替換為其他推斷值。存在量詞繫結變數（existential binders）並非可普遍實例化的引理參數。

```text
// 目標：0 <= n * n
proof {
    apply square_nonneg;    // square_nonneg: forall n. 0 <= n * n
}
```

## 化簡策略 {#simplification-tactics}

### `simp` {#simp}

基於重寫（rewrite-based）的化簡器。套用內建的化簡引理集合以及作用範圍內的等式，直到達到固定點（fixed point）為止。

```text
proof by simp
```

面對代數恆等式、平凡容器與標準程式庫引理時，`simp` 是首選的嘗試策略。

Verum 沒有具名引數呼叫語法；若要為化簡提供額外引理，請使用 `simp_with([lemma1, lemma2])`。在策略後端能夠驗證特定假設的轉換之前，它會拒絕 `simp at hypothesis`；它不會以展開定義或化簡目標來替代所請求的操作。

### `unfold(name)` {#unfold-name}

將定義展開一步。當 `simp` 因不透明性（opacity）而拒絕化簡時特別有用：

```text
proof {
    unfold is_sorted;          // 展開該述詞
    simp;
    omega
}
```

### `rewrite(eq)` {#rewrite-eq}

依指定的等式由左至右重寫目標（`rewrite` 或其簡寫別名 `rw`）。若要由右至左（反向）重寫，請在等式項之前加上 `<`（`rewrite < eq`）。在證明後端支援的情況下，選用的 `at hyp` 子句可指定某個假設作為目標：

```text
proof {
    rewrite add_comm(a, b);    // 將 `a + b` 替換為 `b + a`
    rewrite < add_zero(a);     // 反向重寫
    simp
}
```

## 算術策略 {#arithmetic-tactics}

### `omega` {#omega}

**Presburger 算術**的決策程序 — 支援 `+`、`−`、乘以常數、`<`、`≤`、`=`、`≠` 與量詞的線性整數算術。

可解決：

```text
ensures 2 * (a + b) == 2 * a + 2 * b
ensures forall i in 0..n. 0 <= i && i < n
```

**無法**解決非線性目標（`a * b == b * a` 可能會失敗，`a * a >= 0` 會失敗）。這類情況請使用 `ring`。

### `ring` {#ring}

判定交換環（commutative rings）中的等式 — 包含 `Int`、`Float`、`Rational` 以及使用者自訂環中的多項式恆等式。

```verum
proof by ring          // 適用於 (a + b)² = a² + 2ab + b²
```

### `field` {#field}

類似 `ring`，但運作於體（fields）之上 — 允許除以非零值。需要分母非零的假設作為前提。

```verum
theorem div_dist(a: Float, b: Float, c: Float)
    requires c != 0.0
    ensures (a + b) / c == a / c + b / c
{
    proof by field
}
```

## 結構策略 {#structural-tactics}

### `induction(target)` {#induction-target}

舊版策略後端支援有號整數歸納法。它會在零、非負 `k` 的 `k + 1` 與非正 `k` 的 `k - 1` 處產生義務（obligations）。定理的前置條件會代入每一個目標；不會在無關的前驅值上授予前置條件。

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

每一個產生的義務都需要對應的分支。無論原始目標是否可自動判定，所撰寫的分支證明都會接受檢查。`have` 必須從實際產生的上下文中加以證明；不能憑空捏造歸納假設。具名建構子模式、一般結構歸納、強歸納與良基歸納（well-founded induction）需要此後端尚未提供的已檢查型別化消去子（eliminators），因此會被明確拒絕。

### `cases(target)` {#cases-target}

具名策略可分割布林參數或析取（disjunctive）假設。結構化分支採用無繫結的字面模式或明確述詞。它們必須證明守衛覆蓋性，並在每一個分支中確立原始結論。繫結變數與建構子模式需要額外的型別化對應證據。

```verum
theorem excluded_middle(b: Bool): b || !b
    proof by cases on b {
        case true => trivial,
        case false => trivial
    };
```

### `blast` {#blast}

強力結構搜尋 — 嘗試 `intros`、`cases`、`simp`、`assumption` 與有界的引理套用集合。最適合用於 `auto` 力有未逮、但目標仍屬命題邏輯或簡單量化範圍的情況。

## 自動化 {#automation}

### `auto` {#auto}

主力策略。組合 `intros`、`simp`、`assumption`、`omega` 以及對作用範圍內引理的有界搜尋。這也是 `@verify(formal)` 函式未指定策略時的預設策略。

`auto` **不接受參數** — `tactic auto() { auto }`。沒有 `depth`、`lemmas` 或 `timeout` 設定可傳入，且語言中完全沒有具名引數的呼叫形式：`grammar/verum.ebnf` 中的 `arg_list` 是一串運算式清單，因此 `auto(depth = 8)` 會將 `depth = 8` 解析為指派運算式，並以 `unbound variable: depth` 失敗。

標準程式庫提供策略變體的方式是透過**獨立的策略**，而非選項包 — 例如 `simp()` 旁有 `simp_with(lemmas)`、`intro()` 旁有 `intro_as(name)`、`destruct(var)` 旁有 `destruct_as(...)`。若要將額外引理帶入搜尋，請明確列出它們：

```text
proof by { simp_with([my_lemma, other]); auto }
```

### `smt` {#smt}

將目標交由 SMT 層處理 — 由路由器選定單一配接器或組合（portfolio）。參見 [驗證 / SMT 路由](/zh-tw/docs/verification/smt-routing)。

```text
proof by smt
```

`smt` 同樣不接受參數 — `tactic smt() { smt }`。後端、邏輯與逾時皆由路由器決定，而非呼叫引數；關於引導路由的因素，請參見 [驗證 / SMT 路由](/zh-tw/docs/verification/smt-routing)。

## 立方型別論 {#cubical-type-theory}

### `cubical` {#cubical}

透過立方推理（cubical reasoning）解決等式：包含立方型別論中的 `transport`、`hcomp` 與一致性律（coherence laws）。涉及 `HottPath<T>(a, b)` 路徑的證明皆需要此策略。

參見 [驗證 / 立方 HoTT](/zh-tw/docs/verification/cubical-hott)。

```verum
theorem transport_roundtrip<A, B>(p: HottPath<Type>(A, B), x: A)
    ensures transport(sym_type(p), transport(p, x)) == x
{
    proof by cubical
}
```

## 範疇論 {#category-theory}

### `category_simp` {#categorysimp}

化簡交換圖與範疇恆等式。熟知 `id ; f = f`、`f ; (g ; h) = (f ; g) ; h`、函子律（functor laws）、單子律（monad laws）與伴隨律（adjunction laws）。

```verum
theorem unit_law<F<_>: Monad, T>(m: F<T>)
    ensures m.bind(F.pure) == m
{
    proof by category_simp
}
```

### `category_law` {#category_lawname}

在 `core.math.tactics` 中宣告為 `tactic category_law<C: Category>()`（無值參數）。會依據範疇論目標自動分派——無需傳入定律名稱引數即可套用單位律、結合律以及函子／單子律。

### `descent_check` {#descentcheck}

驗證覆蓋範疇（category of covers）上的建構是否一致 — 用於層論（sheaf-theoretic）與概形論（scheme-theoretic）的驗證上下文。

## 組合子 {#combinators}

### `;`（循序執行） {#sequencing}

依序執行策略。常見慣用法：

```text
proof {
    intros;
    simp;
    omega
}
```

### `try { t } else { t2 }` {#try-t-else-t2}

若 `t` 失敗（目標未變或發生錯誤），則改為執行 `t2`。

```text
proof by try { auto } else { smt }
```

### `try { t }` {#try-t}

為 `try { t } else { trivial }` 的簡寫 — 即使 `t` 沒有產生任何效果也絕不會失敗。

### `repeat { t }` 與 `repeat(n) { t }` {#repeat-t-and-repeat-n-t}

`repeat { t }` 會反覆套用 `t`，直到不再取得進展為止（`TacticExpr::Repeat(Heap<TacticExpr>)`）。有界的 `repeat(n) { t }` 形式在 `grammar/verum.ebnf` 中為保留語法，目前尚未被 `verum_fast_parser` 或策略求值器接受。

```text
proof by repeat { simp; rewrite some_rule }
```

### `first { t1 ; t2 ; t3 }` {#first-t1-t2-t3}

依序嘗試每一個 `t_i`；第一個成功者勝出。若全部失敗，`first` 即失敗。

```text
proof by first {
    omega ;         // 成本低，通常有效
    ring ;
    smt             // 最後的高成本手段
}
```

### `all_goals { t }` {#allgoals-t}

將 `t` 套用於前一個策略所產生的每一個子目標：

```verum
theorem nonnegative_double(n: Int) requires n >= 0 : n * 2 >= 0
    proof by { induction n; all_goals { auto } };
```

### `focus { t }` {#focus-t}

目前已實作的無索引形式會將 `t` 套用於目前作用中的目標。此策略介面尚不支援跨越顯式目標堆疊的索引選取；請勿依賴 `focus(i)` 來選取分支。當不同分支需要不同證據時，請使用明確的已檢查分支主體。

## 使用者自訂策略 {#user-defined-tactics}

:::caution{title="tactic 主體會經過解析，但不會進行檢查"}

名稱解析與型別檢查不會進入 `tactic` 主體。同樣的兩行程式碼在 `fn` 內會被拒絕，但在 `tactic` 內則會通過：

```
tactic probe(goal: Prop) {
    let x: Int = deliberately_unbound_probe(7);   // accepted, rc=0
    let best: Int = "not an int";                 // accepted, rc=0
}

fn probe() -> Int {
    let best: Int = "not an int";                 // error<E400>, rc=101
}
```

只有語法損毀會被捕捉 — 解析器確實會進入主體。因此，在包含策略的檔案上取得無錯誤的 `verum check` 結果，並不代表策略主體的參照或型別是一致的。請將本頁的策略主體視為結構形狀的示意範例，在自行撰寫策略時請預期編譯器不會提供檢查協助。

:::

`tactic name<generics>(params) { body }` 宣告一個組合內建策略與使用者自訂策略的新策略。策略具備多型、型別化與結構化特性 — 除了常見的組合子之外，它們還可接受具預設值的型別化參數、開放型別變數，並以 `let`、`match`、`if` 與 `fail` 建構證明搜尋。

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

### 泛型策略 {#generic-tactics}

策略可依型別參數化 — 這對於「撰寫一次，套用至理論的每一個模型」至關重要：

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

型別引數於呼叫點以角括號傳入：`category_law<C>()`、`functor_law<F.Source>()`。

### 型別化參數 {#typed-parameters}

參數同時接受古典的 *kind* 形式（`Expr`、`Type`、`Tactic`、`Hypothesis`、`Int`、`Prop`）以及任何具體型別。可使用 `= expr` 提供選擇性預設值：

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

:::warning{title="@llm_oracle 並非已註冊的元函式"}

`@llm_oracle` 並未註冊於 `verum_ast::meta_fn::REGISTRY` 中。在一般運算式位置呼叫未知的 `@name(...)` 會遭到 `error<E0410>: unknown meta-function` 拒絕。而在 `tactic` 主體內（例如使用 `TacticProp` 的 `core/math/tactics.vr`），主體僅經過語法剖析而不進行型別檢查。請將上方區塊視為預期的預言機（oracle）策略形狀；下方的參數種類表不受影響。
:::

| 參數種類       | 含義                                                        |
|----------------|-------------------------------------------------------------|
| `Expr`         | 任意運算式 — 按原樣繫結並代入主體中                         |
| `Type`         | 型別運算式                                                  |
| `Tactic`       | 高階策略（接受其他策略作為引數的策略）                      |
| `Hypothesis`   | 參照作用範圍內某個假設的簡單識別字                          |
| `Int`          | 整數字面                                                    |
| `Prop`         | 一級命題                                                    |
| *任意型別*     | 任意型別化參數 — `Float`、`List<T>`、`Maybe<U>` 等          |

### 結構化策略主體 {#structured-tactic-bodies}

策略主體不僅僅是組合子的序列 — 它們還可以傳遞區域狀態並依值進行分支：

- `let name: T = expr;` — 區域繫結，類似於 Lean 的單子 `let x ← …`。繫結後的值可供策略序列的其餘部分使用。
- `match scrutinee { P => tactic, … }` — 模式導向分支；每個分支都是一個完整的策略運算式。
- `if cond { t1 } else { t2 }` — 條件式策略執行。
- `fail("reason")` — 伴隨診斷訊息中止此證明分支；可被外層的 `try`/`first` 組合子捕捉以進行復原。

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

## 速查表：何時選用哪個策略 {#cheat-sheet-when-to-reach-for-which}

| 目標種類                                    | 首選嘗試        | 後備策略           |
|---------------------------------------------|-----------------|--------------------|
| 平凡等式                                    | `trivial`       | —                  |
| `H ⊢ H`                                     | `assumption`    | —                  |
| 線性整數算術                                | `omega`         | `smt`              |
| 多項式恆等式                                | `ring`          | `field`、`smt`     |
| 有號整數歸納法                              | `induction`     | 對每個產生的義務使用 `auto` |
| 單次情況分割                                | `cases`         | `blast`            |
| 依已知引理重寫                              | `rewrite`       | `simp_with([...])` |
| 展開具名定義                                | `unfold`        | `simp`             |
| 未知 — 一般 SMT 理論                        | `smt`           | `auto`             |
| 立方路徑 / HoTT                             | `cubical`       | —                  |
| 範疇 / 函子 / 單子律                        | `category_simp` | `category_law`     |
| 「我手上有見證」                            | `exact`         | `apply`            |
| 「消去全稱量詞與蘊含」                      | `intros`        | `auto`             |
| 不確定 — 直接交給引擎嘗試                   | `auto`          | `smt`、`blast`     |

## 延伸閱讀 {#see-also}

- **[證明 DSL](/zh-tw/docs/language/proof-dsl)** — `theorem`/`lemma`/`axiom` 宣告、`calc` 與結構化證明。
- **[驗證 / SMT 路由](/zh-tw/docs/verification/smt-routing)** — `smt` 如何在單一配接器與組合（portfolio）之間進行選擇。
- **[驗證 / 立方 HoTT](/zh-tw/docs/verification/cubical-hott)** — 深入介紹 `cubical` 策略。
- **[實戰手冊 / 計算式證明](/zh-tw/docs/cookbook/calc-proofs)** — 計算鏈（calc-chain）範例。
