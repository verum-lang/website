---
sidebar_position: 2
title: キーワード
description: Verum の予約キーワード、束縛不可キーワード、および文脈依存キーワードの 3 階層完全リファレンス。
locale: "ja"
canonicalId: "reference/keywords"
canonicalSha256: "d34372ffb1a2f2de"
slug: "/ja/docs/reference/keywords"
---

# キーワード {#keywords}

Verum はコア文法をコンパクトに保ちながら、日常的な識別子に十分な自由度を
確保しています。どの単語を変数名として使用できるかは、次の **3 つの階層**
によって決まります：

1. **コア予約キーワード（3 語）** — `let`、`fn`、`is`。あらゆる場所で予約されています。
2. **束縛位置で拒否されるトークン（追加 51 語、計 54 語が束縛不可）** —
   `let <name> = ...`、関数パラメータ、またはパターン束縛において通常の変数として
   束縛できないトークン（追加の `45` 個の `E071` キーワードと `mut`、`ref`、
   `true`、`false`、`self`、`Self`）。
3. **文脈依存キーワード** — 特定の文法スロットにおいてのみ特別な意味を持ち、
   それ以外の場所では有効な識別子として扱われる単語。

```verum
// Tier 1 および Tier 2 — 束縛位置で拒否される
// let fn = 1;           // error<E071>: 'fn' is a reserved keyword
// let view = 5;         // error<E071>: 'view' is a reserved keyword
// let async = 42;       // error<E071>: 'async' is a reserved keyword
// let checked = true;   // error<E071>: 'checked' is a reserved keyword
// let match = 0;        // error<E071>: 'match' is a reserved keyword

// Tier 3 — 通常の変数として使用可能な文脈依存キーワード
let protocol = 6;        // 問題なし
let result = protocol + 1;
let meta = "header";
let default = 42;
print(f"{protocol}, {result}, {meta}, {default}");
```

:::tip{title="トークン単位の一致"}
キーワードはトークン全体で照合されます。`fn_pointer`、`is_valid`、`view_id`、
`match_count` のようにキーワードで始まる長い識別子は、あらゆる場所で通常の
識別子として扱われます。
:::

---

## クイックスタート {#quick-start}

Verum の 3 つのコア予約キーワード（`let`、`fn`、`is`）を、直和型のパターンマッチおよび文脈依存識別子（`status`、`ready`）とあわせて確認します：

```verum
type Status is Ready | Busy(Int);

fn describe(s: &Status) -> Text {
    match s {
        Status.Ready => "ready",
        Status.Busy(n) => f"busy:{n}",
    }
}

fn main() {
    // Only let, fn, and is are core vocabulary; contextual names remain usable
    let status = Status.Busy(3);
    let ready = status is Status.Ready;
    assert(!ready);
    assert_eq(describe(&status), "busy:3");
    print(f"keywords ok: {describe(&status)}");
}
```

## Tier 1 — コア予約キーワード（3 語） {#tier-1-core-reserved-keywords-3}

これら 3 つのトークンは Verum 構文の構造的な骨格を成しており、いかなる位置でも
識別子として出現させることは**一切できません**：

| キーワード | 役割 |
|---|---|
| `let` | 変数およびパターンの束縛（`let x = ...;`）。 |
| `fn` | 関数およびジェネレータの定義（`fn foo() { ... }`、`fn* gen() { ... }`）。 |
| `is` | 統一された型定義の区切り（`type T is ...;`）およびパターン判定演算子（`x is Some(v)`）。 |

```verum
let fn_pointer = compute;   // 有効 — トークン全体でのみ一致
let is_ready = true;        // 有効
```

---

## Tier 2 — 束縛位置で拒否されるトークン（追加 51 語、計 54 語が束縛不可） {#tier-2-refused-in-binding-position-51-additional-54-total-unbindable}

`let`、`fn`、`is` に加え、実際のパーサ（`crates/verum_fast_parser/src/pattern.rs`）
では変数束縛位置（`let <name> = ...`、関数パラメータ、分配束縛パターン）において
**追加の 51 トークン** を拒否するため、**合計 54 個の束縛不可識別子**が存在します。

### 追加の 45 個の `E071` キーワード {#45-additional-e071-keywords}

以下の 45 語（および上記の 3 つの Tier 1 キーワード — **計 48 個の `E071` 語**）の
いずれかを束縛しようとすると、
`error<E071>: '<name>' is a reserved keyword and cannot be used as an identifier here`
で失敗します：

| カテゴリ | キーワード |
|---|---|
| **制御フロー（9）** | `if`, `else`, `match`, `return`, `for`, `while`, `loop`, `break`, `continue` |
| **束縛・キャスト・パターン（6）** | `as`, `in`, `move`, `checked`, `view`, `with` |
| **宣言・可視性（8）** | `type`, `where`, `mount`, `const`, `static`, `pub`, `public`, `private` |
| **非同期・エラー・クリーンアップ（7）** | `async`, `try`, `throw`, `throws`, `defer`, `errdefer`, `finally` |
| **安全性・FFI・インジェクション（4）** | `unsafe`, `ffi`, `extern`, `inject` |
| **型・線形性・再帰（8）** | `affine`, `linear`, `tensor`, `inductive`, `coinductive`, `cofix`, `unknown`, `typeof` |
| **検証・ステージング（3）** | `decreases`, `quote`, `lift` |

:::warning{title="E071 を引き起こす一般的な英単語"}
変数やループ束縛を命名する際は、上表に含まれる短い英語の名詞や形容詞に注意して
ください：`view`、`checked`、`match`、`in`、`as`、`async`、`move`、`type`、
`where`、`with`、`try`、`mount`、`lift`、`quote`、`linear`、`unknown`、および
すべての制御フローキーワード（`if`、`else`、`for`、`while`、`loop`、`break`、
`continue`、`return`）は、束縛位置で `E071` エラーになります。説明的な名詞や
接尾辞を付けて改名してください（例：`view_slice`、`is_checked`、`entry`、`kind`）。
:::

### 6 つの特殊な束縛・リテラル・レシーバートークン {#6-special-binding-literal-and-receiver-tokens}

さらに 6 つのレキサートークンは、専用のパターン、リテラル、またはレシーバーの
意味を持つため、通常の変数として束縛することはできません：

| トークン | 通常の変数として束縛できない理由 |
|---|---|
| `mut` | 可変束縛修飾子（`let mut x = 1;`）。後ろに識別子が必要です。 |
| `ref` | 参照束縛修飾子（`let ref x = v;`）。後ろに識別子が必要です。 |
| `true` | 真偽値リテラル。変数束縛ではなくリテラルパターンとしてパースされます。 |
| `false` | 真偽値リテラル。変数束縛ではなくリテラルパターンとしてパースされます。 |
| `self` | メソッドのレシーバー値および現在モジュールのパスセグメント。`let` 束縛パターンではありません。 |
| `Self` | `protocol` および `implement` ブロック内での実装型。`let` 束縛パターンではありません。 |

```verum
// 6 つすべてが通常の `let` 束縛位置で失敗します：
// let mut = 1;     // expects binding name after `mut`
// let ref = 1;     // expects binding name after `ref`
// let true = 1;    // refutable literal pattern (E429)
// let self = 1;    // unexpected `self` in pattern
// let Self = 1;    // unexpected `Self` in pattern
```

---

## Tier 3 — 文脈依存キーワード {#tier-3-contextual-keywords}

文脈依存キーワードは、それを期待する文法スロットにおいてのみキーワードとしての
意味を持ちます。これらは 2 つのグループに分かれます：パターンパーサが束縛名として
許容する専用のレキサートークンと、レキサーにとっては通常の `Ident` トークンである
パーサ専用の文脈依存識別子です。

### 文脈依存レキサーキーワード（58 トークン） {#contextual-lexer-keywords-58-tokens}

これら 58 個のトークンは `crates/verum_lexer/src/token.rs` で宣言され、
`crates/verum_fast_parser/src/pattern.rs` によって束縛位置で許容されます：

| グループ | キーワード |
|---|---|
| **可視性（2）** | `internal`, `protected` |
| **モジュール・宣言（12）** | `module`, `link`, `implement`, `protocol`, `extends`, `context`, `using`, `provide`, `layer`, `pattern`, `cog`, `super` |
| **修飾子・ステージング（4）** | `pure`, `volatile`, `meta`, `stage` |
| **非同期・ストリーム・内包表記（9）** | `await`, `spawn`, `select`, `nursery`, `recover`, `yield`, `stream`, `set`, `gen` |
| **契約・検証（4）** | `requires`, `ensures`, `invariant`, `result` |
| **証明 DSL・量化子（18）** | `theorem`, `lemma`, `axiom`, `corollary`, `proof`, `calc`, `have`, `show`, `suffices`, `obtain`, `by`, `qed`, `induction`, `cases`, `contradiction`, `forall`, `exists`, `implies` |
| **組み込み証明タクティク（9）** | `auto`, `blast`, `simp`, `smt`, `ring`, `field`, `omega`, `trivial`, `assumption` |

:::note{title="文および句の先頭トークンに対する式位置での注意点"}
上記の 58 トークンはすべて `pattern.rs` でのパターンパースを通過しますが、宣言や句の
先頭となる一部の語 — `await`、`axiom`、`corollary`、`implement`、`lemma`、`module`、
`provide`、`pure`、`theorem`、`using` — は単独の一次式（primary expression）としては
パース**されません**。また、`spawn`、`yield`、`forall`、`exists` は式の先頭に
現れるとそれぞれの式構文を開始します。これら 14 語をローカル変数名として使うのは
避けてください。一方で、`protocol`、`context`、`meta`、`result`、`layer`、
`pattern`、`field`、`stage`、`link`、`set`、`gen`、`stream`、`select`、
`nursery`、`recover`、`internal`、`protected`、`volatile`、`cases`、`proof`、
`ring`、`auto`、`requires` といった日常的な文脈依存名は、束縛としても式としても
問題なく機能します。
:::

主な文脈依存トークンに関する補足：

- **`cog`**：正規のルートモジュールキーワード（`cog.math.Vector`、`public(cog)`）。
  レキサーは互換性のための別名として `crate` も受け付け、同一の `TokenKind::Cog`
  トークンを生成しますが、Verum における正規の表記は `cog` です。
- **`link`**：`mount_stmt` において `mount` の同義語として受け入れられます。新しい
  コードでは `mount` を優先してください。
- **`layer`**：`provide` 文を合成可能なコンテキストレイヤーへまとめます
  （`layer AppLayer { provide Db = db; }`、`layer Full = DbLayer + LogLayer;`）。
- **`volatile`**：メモリマップド I/O 用のポインタ型修飾子（`*volatile UInt32`、
  `*volatile mut UInt32`）。
- **`set`、`gen`、`stream`**：内包表記およびストリームの接頭辞
  （`set{x for x in xs}`、`gen{x for x in xs}`、`stream[0..100]`）。後ろに `{`
  または `[` が続かない場合は通常の識別子として使用できます。
- **`select`、`nursery`、`calc`**：後ろに `{`（またはオプションと `{`）が続く場合は
  式構文となり、それ以外の場合は通常の識別子となります（例：`select(fd)`）。
- **`result`**：`ensures` 事後条件の内部では戻り値を参照し、それ以外の場所では
  正当なローカル変数名として使えます。

### パーサ専用の文脈依存識別子 {#parser-only-contextual-identifiers}

これらの単語は、レキサーにとっては**通常の識別子**（`TokenKind::Ident`）です。
パーサが特定の 1 つの構文位置においてのみ綴りを検査するため、それ以外のあらゆる
場所では変数名、パラメータ名、関数名として一切の制限なく使用できます：

| 単語 | キーワードとして機能する文法スロット |
|---|---|
| `default` | `implement` ブロック内のオーバーライド可能な要素修飾子（`default fn fmt(&self) -> Text`）。 |
| `codata` | レコード形式の余帰納型（coinductive type）定義（`type Str<A> is codata { head: A, tail: Str<A> };`）。 |
| `impl` | 静的プロトコル型における `implement` の文脈依存別名（`fn f(x: impl Display)`）。 |
| `biased` | 優先度順 `select` 式（`select biased { ... }`）。 |
| `on_cancel` | `nursery` ブロックに付随するキャンセルハンドラ（`nursery { ... } on_cancel { ... }`）。 |
| `tactic` | カスタム証明タクティク宣言（`tactic my_tactic(...) { ... }`）。 |
| `from` | `obtain`、`corollary`、および定理契約における前提または証人の出典。 |
| `given` | `theorem` および `lemma` 宣言における仮説句。 |
| `ghost` | `theorem` および `lemma` 宣言における証明専用の消去される契約句の接頭辞。 |
| `some` | 存在型の接頭辞（`some I: Iterator<Item = Int>`）。 |
| `dyn` | 動的プロトコルオブジェクト型の接頭辞（`dyn Display`）。 |
| `universe` | ジェネリクスにおける宇宙レベルパラメータ（`fn retain_at<universe u>(value: Type(u)) -> Type(u)`）。 |
| `Type` | 型宇宙（`Type`、`Type(0)`、`Type(u)`）およびカインド注釈（`F: Type -> Type`）。 |
| `Prop` | 証明無関係な命題の宇宙（`Prop : Type(1)`）。 |
| `Level` | 宇宙レベルのカインド注釈（`u: Level`）。 |
| `max` | 宇宙レベルの最大値（`Type(max(u, v))`）。 |

```verum
implement Display for Item {
    default fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&self.name)
    }
}

let default = 42;       // `implement` の外側では通常の識別子
let tactic = "greedy";  // tactic 宣言の外側では通常の識別子
let from = 0;           // 証明句の外側では通常の識別子
```

---

## 組み込みプレリュードバリアントトークン（4 語） {#built-in-prelude-variant-tokens-4}

大文字で始まる 4 つのプレリュードバリアント名も、`Maybe<T>` と `Result<T, E>` の
パターンおよび式を曖昧さなく直接パースできるよう、`crates/verum_lexer/src/token.rs`
で専用トークンとして字句解析されます：

```
Some    None    Ok    Err
```

これらを合わせると、レキサーの `TokenKind` 列挙型は **116** 個のキーワードおよび
バリアントトークンを定義しています（コア予約 **3** ＋ 追加の束縛不可 **51** ＋
文脈依存レキサーキーワード **58** ＋ プレリュードバリアントトークン **4**）。

---

## キーワードではないトークン {#tokens-that-are-not-keywords}

他の言語でよく見られる記号や単語のいくつかは、Verum ではキーワードでは**ありません**：

- **`!`**：式における演算子トークン（論理否定）および型位置における never / ボトム型
  （`fn diverge() -> !`）。Verum には `!` 接尾辞マクロはありません。
- **`null`**：キーワードではありません。安全なコードでは `Maybe.None` を使用し、
  生ポインタには `core.intrinsics.memory.null_ptr<T>()` / `null_ptr_mut<T>()` を
  使用してください。
- **`Pi`**：キーワードではありません。依存関数は通常の `fn` 宣言として記述します
  （`fn replicate<T>(n: Int { self >= 0 }, x: T) -> [T; n]`）。
- **`imax`**：宇宙レベル式ではサポートされていません（`max(u, v)` を使用してください）。
- **`struct`、`enum`、`trait`**：Verum のキーワードではありません — Verum では
  統一された `type Name is ...;` 定義を使用します（`type Point is { ... };`、
  `type Option<T> is None | Some(T);`、`type Display is protocol { ... };`）。

---

## 文法リファレンス {#grammar-reference}

正規のキーワード生成規則は、[文法（EBNF）](/ja/docs/reference/grammar-ebnf)
仕様にあります：

```ebnf
keyword = reserved_keyword | primary_keyword | control_flow
        | async_keywords | modifiers | ffi_keywords
        | module_keywords | additional_keywords | proof_keywords
        | lexer_only_reserved ;
```

## 関連項目 {#see-also}

- **[文法（EBNF）](/ja/docs/reference/grammar-ebnf)** — 完全な字句および構文の生成規則。
- **[構文](/ja/docs/language/syntax)** — Verum 構文のガイド付きツアー。
- **[演算子](/ja/docs/reference/operators)** — 演算子の優先順位と結合性。
- **[組み込み関数](/ja/docs/reference/builtins)** — `!` を伴わないコンパイラ提供の関数。
