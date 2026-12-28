---
sidebar_position: 4
title: 篩型
description: "Verum ドキュメント: 篩型。"
locale: "ja"
canonicalId: "language/refinement-types"
canonicalSha256: "028137b4615b80f1"
slug: "/ja/docs/language/refinement-types"
---

# 篩型 {#refinement-types}

**篩型**（refinement type）とは、型とその型のすべての値が満たすべき述語とを組み合わせたものです。述語は Verum の篩フラグメント（SMT 層が直接推論できる決定可能サブセット）で記述します。

## クイックスタート {#quick-start}

正値性および非ゼロ除算の事前条件を、コンパイル時に検証される篩型（`Positive`、`NonZero`）として直接表現します:

```verum
type Positive is Int { self > 0 };
type NonZero is Int { self != 0 };

fn safe_div(a: Int, b: NonZero) -> Int {
    a / b
}

fn main() {
    let n: Positive = 24;
    let d: NonZero = 6;
    assert_eq(safe_div(n, d), 4);
    print(f"refinement-types ok: {safe_div(n, d)}");
}
```

## 構文 {#syntax}

以下の 3 つは等価な形式です。

```verum
// 1. 型定義へのインライン記述
type Positive is Int { self > 0 };

// 2. 型式への記述
fn square_area(side: Float { self >= 0.0 }) -> Float { side * side }

// 3. フィールドへの記述
type User is {
    age: Int { 0 <= self && self <= 150 },
};
```

これら 3 つはいずれも同じ中核構成要素、すなわち基底型 `B` と述語 `P(x)` の組（文献では `{x: B | P(x)}` と表記されるもの）へと脱糖（desugar）されます。

## 述語に記述できるもの {#what-can-go-in-a-predicate}

篩言語は意図的に小さく、決定可能に保たれています。

- **比較**: `==`、`!=`、`<`、`<=`、`>`、`>=`
- **ブール結合子**: `&&`、`||`、`!`
- **算術**: `+`、`-`、`*`、`/`、`%`（非線形演算は、より強力な非線形コアを備えるバックエンドへ振り分けられます）
- **ビット演算**: `&`、`|`、`^`、`<<`、`>>`

:::info{title="値を指す名前と、タイプミスが起きた場合の挙動"}
値をどの名前で束縛するかは、述語の形式によって決まります。

- インライン篩では `Int{ it >= 0 }` のように `self` または `it` を使用できます。
- インラインのメタドメインでは、`N: meta USize {N > 0}` のようにパラメータ名自体も使用できます。
- `T where |x| x > 0` のような明示的束縛子（binder）では、`x` のみが束縛されます。この場合 `it` や `self` は束縛されません。

**述語内のそれ以外のすべての名前はスコープ内に存在している必要があります。** 未知の名前があると `error<E100>: unbound variable in refinement predicate` が発生します。たとえば `type P is Int { slef > 0 };` は、`slef` が篩対象の値を指していないため拒否されます。

この検査は**型宣言自身の**述語に対して適用されます。パラメータに付けられた篩では兄弟パラメータを参照できるため（`fn combinations(n: Int{>= 0}, k: Int{>= 0, <= n})` は正しい記述です）、それらの名前は関数ローカルであり、その位置については推測ではなく未判定のまま残されます。
:::

- **フィールドアクセス**: `self.field`、`self.field.subfield`
- **添字アクセス**: `xs[i]`、`xs[i..j]`
- **リフレクション対象関数の呼び出し**: 純粋で単一式のユーザー関数は、定義としてソルバへ反映されます（[篩リフレクション](/ja/docs/verification/refinement-reflection)を参照）。
- **限量子**（有界）: `forall i in 0..n. P(i)`、`exists i in xs. P(i)`
- **組み込み述語**: `self.is_sorted()`、`self.is_empty()`、`self.contains(x)` など

一般的な関数呼び出し、再帰、ミューテーション（破壊的変更）、および I/O は述語内で**許可されません**。

### 依存呼び出しはレキシカルスコープを保持する {#dependent-calls-preserve-lexical-scope}

述語は、より前の関数パラメータに依存することができます。呼び出し時にはそれらのパラメータが同時に代入されるため、呼び出し側の式に含まれる変数名が呼び出し先にも現れる場合でも、呼び出し側の式の意味が保たれます。述語自身の対象値は別途束縛されたまま維持されます。ローカルの `let`、クロージャ、`match`、および量子化子の束縛は呼び出し側の変数を捕捉できず、この区別を保つために内部の束縛子がリネームされることがあります。

サポートされていないスコープや依存型トランスポート規則を必要とする構成要素はコンパイルエラーになります。スコープの保持だけでは述語が真であることは証明されません。特に `W0500` は検証義務が証明されておらずその箇所では強制されていないことを意味するため、その警告付きでコンパイルが成功しても、証明や実行時チェックの存在が保証されるわけではありません。

## 篩が検査される箇所 {#where-refinements-get-checked}

篩のない型から篩付きの型へと値が流れるあらゆる箇所で検査されます。

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }

fn caller(x: Int) {
    divide(10, 2);      // 具体的な非ゼロの除数
    if x != 0 {
        divide(10, x);  // OK: フロー感応型篩が x を強化する
    }
}
```

コンパイラのフロー感応型解析（flow-sensitive analysis）が `if` 分岐内で `x` の型を `Int` から `Int { self != 0 }` へ絞り込むため、2 つ目の呼び出しは成功します。

### どの位置で検査が行われるか {#which-positions-carry-a-check}

「篩付きの型へ値が流れるあらゆる箇所」が設計上の意図です。現在この検査が実装されている位置は以下のとおりです。

| 篩が記述される場所 | 検査の有無 |
|---|---|
| パラメータの型 | あり |
| 戻り値の型 | あり |
| レコードフィールドの型 | あり |
| `let` 注釈（分解束縛を含む） | あり |
| バリアントのペイロード — `Consistent(Int{it >= 0})` | あり |
| **名前付き型**の背後 — `type Positive is Int{it > 0}` | あり |
| **ジェネリック引数**の内部 — `Result<Int{it >= 0}, E>`、`List<Int{it > 0}>` | **なし** |

名前付き型の行は、実際のプログラムで最も使われる書き方であるため明記する価値があります。つまり、ドメイン型を一度定義し（`Positive`、`Port`、`NonEmpty`）、その後はあらゆる場所でその名前を書きます。コンパイラが反証できる値はコンパイル時に拒否されます（`error<E500>: refinement constraint failed`）。一方、未解決の検証義務については診断メッセージと検証モードを確認する必要があり、実行時チェックがあると仮定してはなりません。

ライブラリアーカイブは、名前付き篩について宣言された基底表現と元の述語の両方を保持します。メモリレイアウトと所有権には基底型が使われ、型付けと生成される実行時チェックには選択された宣言の述語が使われます。修飾インポートやリネームインポートであっても、別のモジュールが同じ型名を宣言しているかどうかにかかわらず、その所有モジュールが保持されます。基底表現は述語を証明するものではなく、基底型との意味的等価性を確立するものでもありません。VBC（Verum バイトコード）の型同一性クエリは、述語を表現できない場合には基底型の同一性を返すのではなく、篩付きキャリアを拒否します。

バイトコード生成が実行時述語を一度選択した後は、その解決またはコンパイルに失敗するとエラーになります。コンパイラがアサーションを黙って省略することはできません。バリアントのペイロード検査も同様に、選択された型の宣言を必要とします（コンストラクタ名とタグだけでは不十分です）。実行時チェックは両方の暗黙対象名（`it` と `self`）を保持し、明示的束縛子が宣言されている場合はその束縛子のみを保持します。

名前付きのパラメータ、戻り値、および束縛注釈については、実行時ローワリングが宣言されたエイリアスチェーンを辿り、宣言された型引数および値引数の下で各述語を自身のモジュール内で検査します。利用側のローカル変数や同名のヘルパー関数・定数がそれらの束縛を置き換えることはできません。コンパイルされた述語は `Bool` を生成する必要があり、整数やイテレータは真理値になりません。非ジェネリックなバリアントペイロードの述語も宣言モジュールを保持します。

レコード構築とフィールド代入（複合代入を含む）は、完全な宣言済みレコード適用からフィールドを選択します。それらの実行時チェックは所有モジュール内の篩付きフィールドエイリアスを追跡します。コンパイル済みライブラリは、新しい利用側でそれらの検査を実行するために必要な宣言およびヘルパー依存関係を保持しており、宣言や述語が利用できない場合はバイトコード生成が阻止されます。

他の格納済みフィールド値に依存する述語や、完全にインスタンス化されたジェネリックバリアントのペイロードについては、依然として完全な宣言スコープトランスポートが欠けています。名前付き注釈のサポートはこれらの保証を確立するものではありません。

最後の行（「なし」）は、宣言側にそれを示す印が一切ないため特に注意が必要です。つまり、篩自体は構文上受け入れられて保証があるかのように読めますが、チェックがまったく出力されません。これは、宣言自体（`Result<T, E>`）に篩を持たないジェネリクスを*インスタンス化*しているために、述語を保持する宣言箇所が存在しないことに起因します。

その箇所で保証が必要な場合は、検査が運ばれる位置 — すなわち篩付きフィールドを持つ名前付き型、または値を生成する関数の篩付き戻り値型 — に配置してください。

```verum
// 検査されない: 篩が型引数に乗っている
fn stored() -> Result<Int{it >= 0}, Text> { Result.Ok(0) }

// 戻り値の型そのものに篩がある
fn count() -> Int{it >= 0} { 0 }
```

### 複合値の読み取りと置き換え {#reading-and-replacing-compound-values}

篩は、そのキャリア型が持つ読み取り可能な構造を保持します。`.0` や `.1` などのタプル射影は、名前付き篩、エイリアス、および全 3 ティアの参照を通じて機能します。インデックスと結果型はキャリアに対して検査されるため、スカラーに対する篩によってそのスカラーがタプルになることはありません。

フィールドの読み取りは、それを囲む値を変更する権限を与えません。射影代入や可変フィールド借用が篩付きキャリアの一部をミューテーション向けに露出させる場合、それらは拒否されます。代わりに、宣言された型を満たす別の値で値全体を置き換えてください。この制限はエイリアスや関数から返された参照を通じた場合にも適用されます。コンパイラはまだ任意のフィールド更新に対する不変条件の保存を証明していません。

エイリアスを通じて選択されたメソッドは、宣言された計算特性（computational properties）とジェネリック制約を保持します。純粋（pure）な呼び出し元がエイリアスを経由して非純粋なメソッドを呼び出す権限を獲得することはできません。

## よく使われるパターン {#common-patterns}

### 非ゼロ・正の数 {#nonzero-positive}

```verum
type NonZero<T: Numeric>  is T { self != T.zero() };
type Positive<T: Numeric> is T { self > T.zero() };
type NonNeg<T: Numeric>   is T { self >= T.zero() };
```

### 有界区間 {#bounded-intervals}

```verum
type Percentage   is Float { 0.0 <= self && self <= 100.0 };
type Probability  is Float { 0.0 <= self && self <= 1.0 };
type Octet        is Int   { 0 <= self && self <= 255 };
```

### 長さ篩付きコレクション {#length-refined-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };
```

### ソート済み・構造制約 {#sortedness-structure}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len().
        forall j in (i + 1)..self.len().
            self[i] != self[j]
};
type Palindrome     is Text    { self == self.reverse() };
```

### テキスト形状 {#textual-shape}

`Bool` を返す明示的なバリデータを使用してください。`Text.matches` は部分文字列イテレータであって正規表現述語ではないため、テキスト篩を確立することはできません。標準ライブラリの[設定識別子](/ja/docs/stdlib/configuration#error-taxonomy)では、有界な ASCII 命名文法に対してバイトバリデータを使用しています。

## 構築時の篩の証明 {#proving-the-refinement-at-construction}

篩付きの値を作成する際には、SMT ソルバが述語の成立を証明できなければなりません。

```verum
fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]   // 安全: xs.len() > 0 なので xs[0] は well-defined
}

fn try_first<T: Copy>(xs: &List<T>) -> Maybe<T> {
    if xs.len() > 0 {
        // この分岐内で xs の篩が昇格される
        let nonempty: &NonEmpty<T> = xs;  // 証明完了: xs.len() > 0 ✓
        Maybe.Some(first(nonempty))
    } else {
        Maybe.None
    }
}
```

## 篩としての事後条件 {#postconditions-as-refinements}

`where ensures P` は戻り値の型に対する篩です。

```verum
fn abs(x: Int) -> Int { self >= 0 }
    where ensures result == if x >= 0 { x } else { -x }
{
    if x >= 0 { x } else { -x }
}
```

戻り値の型の篩にある `self` は戻り値を指します。`ensures` 句の中では `result` も使用できます。

## 自動含意検査 {#automatic-implication-checks}

部分型チェッカは、ソルバを呼び出すことなく直接の `Int` 篩どうしの含意関係を証明できます。これはブールリテラル、論理積（conjunction）、論理和（disjunction）、および篩の対象値と `Int` で表現可能な接尾辞なし整数リテラルとの比較をサポートしています。また、記録された束縛を保持します。`self` と `it` は暗黙の対象値を指し、明示的束縛子は自身の対象値のみを指します。

先頭の比較では対象値を省略できます。通常の演算子優先順位が適用されるため、`== 1 || == 2 && > 1` は `it == 1 || (it == 2 && it > 1)` を意味します。値 `1` は最初の選択肢を満たします。

```verum
fn keep(x: Int { self == 1 }) -> Int { == 1 || == 2 && > 1 } { x }
```

このチェッカは有界なブール導出を構築し、その証明書を厳密な式と含意の向きに対して照合します。数値の弱化（weakening）では端点値でオーバーフローを起こさない整数比較規則を使用します。関数呼び出し、自由変数、対象値に対する算術、カスタム比較、および浮動小数点述語は別の検証メカニズムを必要とし、ソーステキストが似て見えるという理由だけで有効になることはありません。

未証明の含意や探索予算を使い切った場合は何の証拠も得られません。特に、値が型 `Int` を持つという事実だけでは、任意の `Int` の篩は確立されません。この自動パスは SMT バックエンドによる検証義務とは独立しており、あらゆる言語位置で篩が強制されることを確立するものではありません。後述の制限事項は引き続き適用されます。

## プロトコルの証拠 {#protocol-evidence}

プロトコル実装はその正確なレシーバ型に属します。篩型からそのキャリア型への値変換はプロトコルの証拠（witness）を引き継ぎません。逆に、キャリア型に対する実装があっても、値を生成する関数や変更メソッドが篩を保存することは証明されません。必要な実装は篩型そのものに対して宣言して検査してください。

キャリア型と篩型の実装では異なる関連出力（associated output）を持つ場合があり、検証義務は一致する実装の出力を検査します。記号的なレシーバは、自身の境界から得られる証拠なしに具象的な篩の証拠を借用することはできません。

## SMT との関係 {#relation-to-smt}

篩は次の段階を経ます。
- Verum の式構文で**記述**され、
- コンパイル時に SMT-LIB へ**翻訳**され、
- SMT 層（ケイパビリティルータがアダプタを選択）によって**証明（discharge）**され、
- 最終的なバイナリからは**消去**されます。

コンパイラが静的に既知の値に対して直接の篩を反証した場合（たとえば `b: Int { self != 0 }` に `0` を渡した場合）、`verum check` は `error<E500>: refinement constraint failed` でその呼び出しを拒否します。関数の契約節（`requires` / `ensures`）は `verum verify` によって証明（discharge）され、関数ごとの判定結果を報告し、失敗時には違反した検証義務を特定します。たとえば、`requires b != 0` を持つ関数を `0` で呼び出すと、`verum verify` は `Violates: call to '...' requires b != 0 (precondition)` で失敗します。

## 制限事項 {#limitations}

- **決定可能フラグメント外の述語は拒否ではなく報告されます。** コンパイラは述語を構文解析し、その箇所では制約が強制されないことを示す `warning<W0500>` を出力して処理を続行します（Verum の段階的検証モデルに沿った挙動です）。決定される検査と決定不能な述語を区別できるよう、違反する値と満たす値の両方を以下に示します。

  | 述語 | 違反時 | 充足時 |
  |---|---|---|
  | `Int{it >= 10}` | `error<E500>` | エラーなし |
  | `Int{it * 2 >= 10}` | `error<E500>` | エラーなし |
  | `Int{(it, 0).0 >= 10}` | `error<E500>` | エラーなし |
  | `Int{f"{it}" == "…"}` | `error<E500>` | エラーなし |
  | `Int{[it][0] >= 10}` | `warning<W0500>` | `warning<W0500>` |
  | `Int{twice(it) >= 10}` | `warning<W0500>` | `warning<W0500>` |

  最初の 4 つの述語は決定可能であり、違反する値を拒否し、満たす値を受理します。最後の 2 つは決定不能であり、推測する代わりに両極性で警告します。ソルバが展開できない関数を呼び出したり、リストを添字参照したりする述語は、構文解析されたうえで強制されないまま残されます。負の値や括弧付きのコンパイル時既知値（`-5`、`(5)`）や、裸の述語名（`Int{is_positive}` や `Int where is_positive`）に対しても同じ `W0500` 警告が発生します。

  警告では述語の名とともに取るべき対処が示されます。

  > 篩 `{… >= 10}` はコンパイル時に既知の値に対して検証されませんでした（SMT ソルバが unknown を返しました）。そのため、この制約はここでは強制されません — ソルバが決定できる形（比較、算術、`&&`/`||`/`!`）で述語を表現するか、コード内で明示的にチェックしてください

  篩に依存する場合、2 つの重要な帰結があります。警告なしでコンパイルが通った述語は*検査済み*であり、`W0500` とともにコンパイルが通った述語は*構文解析のみ*が行われた状態です。さらに、この警告は値がコンパイル時に既知である箇所でのみ発生します。ソルバはまだ見ていない値に対するあらゆる述語について `unknown` を返すため、関数パラメータ上の篩は宣言箇所ではこのような警告を出しません。

- **再帰述語はリフレクションされません**: `decreases` で検査される再帰エンコーディングが存在しないため、自己呼び出しを行う関数は未解釈のまま残り、そのゴールは制約されません。
- **ミューテーションは表現できません**: 篩述語は純粋であり、`self.is_sorted()` は継続的な不変条件ではなく、ある時点のスナップショットについて述べるものです。

ミューテーションを跨ぐ不変条件については、**[契約](/ja/docs/verification/contracts)**および**[関数](/ja/docs/language/functions)**のループ不変条件を参照してください。

## 実践例 {#worked-examples}

### 篩付き銀行口座レコード（システム境界） {#a-refined-bank-account-record-system-boundaries}

```verum
type Positive  is Float { self >= 0.0 };
type BankAccount is {
    balance: Positive,
    account_number: Text { self.len() == 10 },
    owner: Text { !self.is_empty() },
};

fn transfer(from: &mut BankAccount, to: &mut BankAccount, amount: Positive)
    requires from != to
    requires from.balance >= amount
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{
    from.balance -= amount;
    to.balance   += amount;
}
```

呼び出し元が `from != to` および `from.balance >= amount` を確立している限り、SMT ソルバが事後条件を証明（discharge）します。

### 検証済みソート済みリスト不変条件 {#a-verified-sorted-list-invariant}

```verum
public pure fn is_sorted<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..xs.len() - 1. xs[i] <= xs[i + 1]
}

type Sorted<T: Ord> is List<T> { is_sorted(&self) };

@verify(formal)
fn insert<T: Ord>(xs: Sorted<T>, x: T) -> Sorted<T>
    where ensures is_sorted(&result)
{
    let mut out = xs.clone();
    let pos = out.partition_point(|y| *y < x);
    out.insert(pos, x);
    out
}
```

[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)では、ループ不変条件とマージを含めてこの完全な例を順を追って解説しています。

## 信頼カーネルとの関係 {#relation-to-the-trusted-kernel}

篩型は `verum_kernel::CoreTerm` 内の `Refine { base, binder, predicate }` コンストラクタとしてカーネルに到達します。カーネルの規則は次のとおりです。

> `base` はある `Universe(u)` に属し、`predicate` は拡張されたコンテキスト `ctx ∪ binder : base` の下で正しく型付けされ、その篩自身も同じ `Universe(u)` に属する。

述語が構文的に自明でない場合、SMT による証明は信頼できる計算基盤（TCB）の外側で実行されます。`SmtCertificate` は `verum_kernel::cert` で定義されており（`verum_verification::cert_replay` にも対になる証明書レコードがあります）、`verum_kernel` の `replay_smt_cert` は現在、ソルバ出力を暗黙的に信頼したり外部の SMT 証明から `CoreTerm` 証拠（witness）を再構築したりするのではなく、フェイルクローズ（`Err(KernelError::UnsupportedSmtCertificate)`）します。

`Refine` 規則とそれを囲む信頼モデルの全体像については、**[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)**を参照してください。

## コンパイラ設定項目（Rust クレート内部） {#configuration-knobs}

コンパイラの `verum_types` クレートにおいて、`RefinementConfig`（`RefinementChecker::new` に渡されます）は 4 つの設定フィールドを公開しており、すべてチェッカによって尊重されます。

| フィールド       | デフォルト | 制御対象                                                |
|------------------|------------|---------------------------------------------------------|
| `enable_smt`     | `true`     | SMT ベースの部分型包含検査のマスタースイッチ。`false` の場合、構文チェッカのみが動作し、SMT が必要な検証義務は `Unknown` を返します。 |
| `timeout_ms`     | `100`      | クエリごとの SMT タイムアウト。**すべての `check` 呼び出しの前に** `SmtBackend::set_timeout_ms(ms)` を通じてバックエンドへ渡されます。バックエンドはクエリごとのタイムアウト予算を下層のソルバへ伝播します。 |
| `enable_cache`   | `true`     | 検証条件 (VC) のメモ化。キャッシュキーは `hash(predicate, value)` であり、同一の検証義務は短絡評価されます。 |
| `max_cache_size` | `10000`    | キャッシュがこのエントリ数に達すると、下位 1/10 を退避させます（LRU スタイルのトリミング）。 |

コンパイラ内部のカスタムソルバアダプタは `verum_smt` 内の Rust `SmtBackend` トレイトを実装し、クエリごとの時間予算を転送するために `set_timeout_ms` をオーバーライドできます（オーバーライドしない場合はソース互換のデフォルトの no-op 実装を継承します）。

## 相互参照 {#cross-references}

- **[クックブック → 篩パターン](/ja/docs/cookbook/refinements)** — 実際に多用されるイディオム。
- **[クックブック → バリデーション](/ja/docs/cookbook/validation)** — システム境界における篩の活用。
- **[クックブック → リフレクション対応述語](/ja/docs/cookbook/logic-functions)** — 篩語彙の拡張方法。
- **[クックブック → SMT デバッグ](/ja/docs/cookbook/smt-debug)** — ソルバが検証義務を証明できないときの対処法。
- **[検証済みデータ構造チュートリアル](/ja/docs/tutorials/verified-data-structure)** — ループ不変条件を用いたエンドツーエンドの活用。
- **[検証 → 段階的検証](/ja/docs/verification/gradual-verification)** — 9 つの運用戦略（`runtime`、`static`、`formal`、`proof`、`fast`、`thorough`、`reliable`、`certified`、`synthesize`）と 2 層ディスパッチアーキテクチャ。
- **[検証 → 篩リフレクション](/ja/docs/verification/refinement-reflection)** — リフレクションされるフラグメントと、不良な葉がモジュール全体を汚染するのを防ぐ閉包ゲート。
- **[検証 → フレームワーク公理](/ja/docs/verification/framework-axioms)** — 外部数学（Petz 量子計量単調性、Bures 境界など）から篩に関連する結果を公理として導入する方法。
- **[アーキテクチャ → 信頼カーネル](/ja/docs/architecture/trusted-kernel)** — `Refine` 規則と、SMT 証明を TCB 外に保つ仕組み。
