---
title: "正規表現マッチング"
description: "core.text.regex による正規表現 — マッチ、検索、キャプチャ、置換、分割、およびサポートされる構文。"
locale: "ja"
canonicalId: "cookbook/regex"
canonicalSha256: "d6dddd2a6f34073d"
slug: "/ja/docs/cookbook/regex"
---

# 正規表現 {#regex}

Verum の正規表現は `core.text.regex` に配置されています。コンパイル済みパターンは `Regex.new(pattern)` で構築します。この関数は構文を検証し、再利用可能な `RxProg` マッチングプログラムを 1 回だけコンパイルして `Result<Regex, RegexError>` を返します。

:::caution{title="実行可能なコードでは rx# リテラルではなく Regex.new を使用してください"}

`rx#"..."` タグ付きリテラルは型チェック上は `Regex` になりますが、実行時には `Regex.new` を呼び出す代わりに通常の `Text` 定数へローワリングされます。そのため、`rx#"..."` リテラルに対して `.find` を呼び出すと `Text.find` にディスパッチされ（パターン文字列の中から対象文字列を検索する）、`.is_match` は実行時に失敗します。

実行するコードでは、常に `Regex.new` でパターンを構築してください：

```verum
mount core.text.regex.{Regex};

fn check_email(input: Text) {
    match Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$") {
        Result.Ok(rx) => {
            if rx.is_match(input) {
                print("valid");
            }
        }
        Result.Err(e) => {
            print(f"bad pattern: {e}");
        }
    }
}
```

タグ付きリテラルの字句文法については、[language/tagged-literals](/ja/docs/language/tagged-literals#pattern-matching) を参照してください。
:::

## クイックスタート {#quick-start}

`Regex.new` で正規表現をコンパイルし、入力文字列に対するマッチを検査します：

```verum
mount core.text.regex.{Regex};

fn main() {
    let email = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    assert(email.is_match("dev@verum-lang.org"));
    assert(!email.is_match("not-an-email"));

    let digits = Regex.new("^[0-9]+$").unwrap();
    assert(digits.is_match("2026"));
    assert(!digits.is_match("2026a"));
    print("regex ok");
}
```

## 基本的なマッチ {#basic-match}

`is_match` は、入力 `Text` のいずれかの箇所でパターンがマッチするかをテストします。文字列全体の一致を要求する場合は `^` と `$` でアンカー指定します。

```verum
mount core.text.regex.{Regex};

fn check_lines(line: Text) -> Result<Bool, Text> {
    let anywhere = Regex.new("error").map_err(|e| e.message)?;
    let at_start = Regex.new("^error").map_err(|e| e.message)?;
    let at_end = Regex.new("error$").map_err(|e| e.message)?;
    let exact = Regex.new("^error$").map_err(|e| e.message)?;

    let _a = anywhere.is_match(line.clone());  // 行が "error" を含む場合に true
    let _b = at_start.is_match(line.clone());  // 行が "error" で始まる場合に true
    let _c = at_end.is_match(line.clone());    // 行が "error" で終わる場合に true
    Result.Ok(exact.is_match(line))            // 行が "error" と完全一致する場合のみ true
}
```

## 検索 — 最初の一致 {#find-first-match}

`find` は最初にマッチした部分文字列を含む `Maybe<Text>` を返し、マッチしない場合は `Maybe.None` を返します：

```verum
mount core.text.regex.{Regex};

fn first_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(matched) = date.find(text) {
        print(f"matched date: {matched}");
    }
}
```

## キャプチャ {#captures}

`captures` は `text` に対してパターンを実行し、最初の一致に対する `Maybe<List<Text>>` を返します：

- `caps[0]` — マッチ全体。
- `caps[i]`（`i >= 1`） — *i* 番目の位置指定キャプチャグループ（1 始まり）。
- マッチに関与しなかった省略可能グループは、空の `Text` 値（`""`）として現れます。

```verum
mount core.text.regex.{Regex};

fn parse_date(text: Text) {
    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    if let Maybe.Some(caps) = date.captures(text) {
        let year = caps[1];   // 例: "2026"
        let month = caps[2];  // 例: "04"
        let day = caps[3];    // 例: "15"
        print(f"{year}/{month}/{day}");
    }
}
```

## 名前付きキャプチャ {#named-captures}

名前付きキャプチャグループ（`(?<name>...)` および `(?P<name>...)`）はパターンパーサーによって拒否されます。エンジンがサポートするのは位置指定キャプチャグループのみであり、グループ `0` がマッチ全体、`1..N` が括弧で囲まれたグループとして `captures` が返す `List<Text>` からインデックスで読み取られます。

## すべての一致を反復する {#iterate-all-matches}

`find_all` は入力全体を先行評価で走査し、重複しないすべての一致を `List<Text>` として返します：

```verum
mount core.text.regex.{Regex};

fn print_tokens(text: Text) {
    let tokens = Regex.new("\\w+").unwrap();
    for token in tokens.find_all(text) {
        print(f"token: {token}");
    }
}
```

`Regex` は 9 つのメソッドを公開します：`new`、`is_match`、`find`、`find_all`、`captures`、`replace`、`replace_all`、`split`、`as_str`。`find_all` と `split` はいずれも `List<Text>` を先行評価で割り当て、`captures` は最初の一致のみのグループを返します。すべての一致からキャプチャグループを抽出するには、`find_all` を実行し、マッチした各部分文字列に対して `captures` を呼び出してください。

## 置換 {#replace}

`replace` は最初の一致を書き換え、`replace_all` は重複しないすべての一致を書き換えます。どちらも、1 始まりの位置指定キャプチャ後方参照（`$1`、`$2`、…）をサポートする置換用 `Text` を受け取ります：

```verum
mount core.text.regex.{Regex};

fn rewrite_examples(input: Text, date_text: Text) {
    let word = Regex.new("foo").unwrap();
    let _first = word.replace(input.clone(), "bar");
    let _all = word.replace_all(input, "bar");

    let date = Regex.new("(\\d{4})-(\\d{2})-(\\d{2})").unwrap();
    let _reformatted = date.replace_all(date_text, "$3/$2/$1");
}
```

### カスタム置換ロジック {#custom-replacement-logic}

`Regex` が提供するのは文字列ベースの置換のみ（`replace` および `replace_all`）であり、クロージャベースの置換コールバックはありません。一致ごとに計算を行う書き換えが必要な場合は、`find_all`（または `captures`）が返す一致結果を反復処理し、Verum コード内で出力文字列を組み立ててください。

## 分割 {#split}

`split` はすべての一致箇所で入力を分割し、`List<Text>` を返します：

```verum
mount core.text.regex.{Regex};

fn split_fields(text: Text) -> List<Text> {
    let sep = Regex.new("[\\s,]+").unwrap();
    let mut tokens: List<Text> = List.new();
    for part in sep.split(text) {
        if !part.is_empty() {
            tokens.push(part);
        }
    }
    tokens
}
```

## 入力文字列の検証 {#validating-input-strings}

`Text.matches` は正規表現述語を評価するのではなくリテラル `Text` の出現箇所を反復処理するものであり、コンパイル時の篩検査は述語内の任意の実行時関数呼び出しを解消しません。構造化された文字列は、プログラムの境界で `Regex.new` により `Regex` を構築し、`is_match` でテストして検証してください：

```verum
mount core.text.regex.{Regex};

fn is_valid_slug(candidate: Text) -> Bool {
    let slug = Regex.new("^[a-z0-9]+(-[a-z0-9]+)*$").unwrap();
    slug.is_match(candidate)
}
```

## サポートされるパターン構文とフラグ {#supported-pattern-syntax-and-flags}

`core.text.regex_engine` のパターンパーサーは以下を受理します：

- リテラルおよびエスケープされたリテラル（`\.`、`\$`、`\\`、`\n`、`\t`、`\r`）。
- 範囲指定とクラス内エスケープを含む文字クラス `[a-z]` および否定文字クラス `[^...]`。
- ASCII 短縮文字クラス `\d`、`\w`、`\s` およびそれらの否定 `\D`、`\W`、`\S`。
- `\n` 以外の任意のバイトにマッチする `.`。
- キャプチャグループを含む任意のアトムに対する貪欲量指定子 `*`、`+`、`?`、`{m}`、`{m,}`、`{m,n}`（最後の反復のキャプチャセマンティクスとゼロ幅反復保護付き）。
- トップレベルおよびグループ内の選択 `|`（最左優先）。
- 行アンカー `^` および `$`。
- 位置指定キャプチャグループ `(...)`。

不正な形式や未対応の構文は、パースが停止したバイトオフセットを報告する `Result.Err(RegexError)` を返します。

:::caution{title="インラインフラグはサポートされていません"}

インラインフラグ指示子（`(?i)`、`(?m)`、`(?s)`、`(?x)`、`(?-u)`）は `Regex.new` によって拒否されます：

| パターン | 結果 |
|---|---|
| `(?i)hello` | `Result.Err`（拒否） |
| `(?m)^start` | `Result.Err`（拒否） |
| `(?s).` | `Result.Err`（拒否） |
| `(?x)a b` | `Result.Err`（拒否） |
| `(?-u)\d+` | `Result.Err`（拒否） |
| `hello` | `Result.Ok`（マッチ） |

大文字・小文字を区別しないマッチを行うには、マッチ前に入力の大文字・小文字を正規化するか、`[Hh]ello` のように文字クラス内に選択肢を列挙してください。
:::

## Unicode サポート {#unicode-support}

純粋 Verum 製の正規表現エンジンは**バイト指向**であり、その短縮文字クラス（`\d`、`\w`、`\s`、`\D`、`\W`、`\S`）は **ASCII のみ**です。Unicode プロパティクラス（`\p{...}`、`\P{...}`）は `Regex.new` によって拒否され、`.` は `\n` 以外の任意の 1 バイトにマッチします。

```verum
mount core.text.regex.{Regex};

fn ascii_demo() {
    let word = Regex.new("\\w+").unwrap();
    assert(!word.is_match("привет"));
    assert(word.is_match("abc"));
}
```

非 ASCII テキストをマッチさせるには、明示的なリテラルにマッチさせるか、正規表現エンジンを呼び出す前に文字を正規化・分類してください。

## 非キャプチャグループ {#non-capturing-groups}

非キャプチャグループ `(?:...)` はパターンパーサーによって拒否されます。キャプチャした値が不要な場合に選択や量指定子をグループ化するには、通常の括弧グループ `(...)` を使用してください：

```verum
mount core.text.regex.{Regex};

let words = Regex.new("(word1|word2|word3)").unwrap();
```

## 先読み・後読み {#lookaround}

先読みおよび後読みアサーション（`(?=...)`、`(?!...)`、`(?<=...)`、`(?<!...)`）は `Regex.new` によって拒否されます。周囲のコンテキストをマッチの一部として表現して内側のキャプチャグループを抽出するか、判定を 2 つのマッチに分割してください。

## パフォーマンス上の注意 {#performance-notes}

- **`Regex.new` で 1 回だけコンパイルされます。** `Regex.new` はパターンを内部の `RxProg` プログラムへ 1 回だけパースし、各メソッドは再パースせずに `&self.program` を借用します。`Regex` 値は一度構築して、繰り返しの検索で再利用してください。
- **バックトラック計算量。** エンジンはバックトラックマッチャーであり、ネストした量指定子や曖昧な量指定子を含むパターンでは最悪計算量が指数時間になります。信頼できないパターンの実行や、信頼できない入力に対するネストした量指定子の使用は避けてください。
- **バイト指向の ASCII マッチング。** 短縮文字クラスは ASCII バイト範囲にマッチします。
- **リテラル `Text` 操作を優先してください。** 固定の部分文字列や接頭辞を調べるだけでよい場合は、正規表現を構築する代わりに `Text.contains`、`Text.starts_with`、`Text.ends_with` を優先してください。

## 落とし穴 {#pitfalls}

### メタ文字のエスケープ {#metacharacter-escaping}

通常の文字列リテラル（`"..."`）内ではバックスラッシュが文字列エスケープ規則に従うため、正規表現のエスケープには二重バックスラッシュが必要です（`"\\d+"`、`"\\s+"`、`"\\."`）。

### アンカー指定 {#anchoring}

- `Regex.new("\\d+")` は文字列内の**任意の箇所**の数字にマッチします。
- `Regex.new("^\\d+$")` は文字列全体が数字である場合**のみ**マッチします。
- `Regex.new("^\\d+")` は先頭に数字が現れる場合のみマッチします。

### 構造化フォーマット {#structured-formats}

ネストした HTML、JSON、SQL を正規表現でパースしないでください。再帰的な文法には専用のパーサーや標準ライブラリの構造化デコーダを使用してください。

### 貪欲な量指定子 {#greedy-quantifiers}

量指定子（`*`、`+`、`?`、`{m,n}`）は貪欲です — `"<.+>"` は `"<a><b>"` に対して最初の `<` から最後の `>` までにマッチします。代わりに `"<[^>]+>"` のように文字クラスを制限してください。

## 関連項目 {#see-also}

- **[language/tagged-literals](/ja/docs/language/tagged-literals)** — `rx#` を含むタグ付きリテラルの字句構文。
- **[`stdlib/text`](/ja/docs/stdlib/text)** — `Text` 操作および `Regex`。
- **[バリデーション](/ja/docs/cookbook/validation)** — 境界バリデーションパターン。
- **[篩型パターン](/ja/docs/cookbook/refinements)** — 検証済みドメイン値のための篩型。
