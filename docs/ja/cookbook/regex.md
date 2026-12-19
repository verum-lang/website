---
title: "正規表現マッチング"
description: "コンパイル時チェック付き正規表現 — マッチ、キャプチャ、置換、反復、フラグ、Unicode。"
locale: "ja"
canonicalId: "cookbook/regex"
canonicalSha256: "b86931339ec79336"
slug: "/ja/docs/cookbook/regex"
---

# 正規表現 {#regex}

:::danger{title="rx#&quot;...&quot; は現在動作しません — Regex.new を使用してください"}

同一プログラム内で同じパターンの 2 つの書き方を検証した結果です：

```verum
Regex.new("abc")?.find("xabcy")     // Some(abc)   正常
rx#"abc".find("xabcy")              // None        誤り（かつサイレント）
rx#"abc".is_match("xabcy")          // クラッシュ: ヌルポインタ参照外し
```

このリテラルは型チェック上は `Regex` になりますが、実行時には単なる `Text` であるため、`.find` は `Text.find` に解決され、パターン文字列の中から対象文字列（SUBJECT）を検索してしまいます。両者を入れ替えると「動く」ことからそれが分かります：`rx#"xabcy".find("abc")` は通常の文字列 `"xabcy".find("abc")` とバイト単位で同一の `Some(1)` を返します。

**一般的な呼び出しではこれがサイレントに発生します。** マッチしないはずの入力に対してテストされたパターンは、誤った理由で正しい答えを返します。不具合はマッチするはずの入力でしか表面化しません。

修正されるまでは、`Result` を返すコンストラクタ経由で正規表現を構築してください：

```verum
mount core.text.regex.{Regex};

match Regex.new("^[^@\s]+@[^@\s]+\.[^@\s]+$") {
    Result.Ok(rx)  => { if rx.is_match(input) { print("valid"); } }
    Result.Err(e)  => { print("bad pattern"); }
}
```

このページの各 `rx#` コードブロックは意図された構文で記述されたまま残しています。API が本来目指している形状として読み取り、実際に実行するコードでは `Regex.new` を使用してください。
:::

Verum におけるすべての正規表現は本来、`rx#` タグ付きリテラルの背後に置かれ、**コンパイル時**にパターンを検証するように設計されています。不正な正規表現は実行時例外ではなくコンパイルエラーになります。

`rx#"..."` の完全な字句文法については、[language/tagged-literals](/ja/docs/language/tagged-literals#pattern-matching) を参照してください。

## 基本的なマッチ {#basic-match}

```verum
let email = rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$";

if email.is_match(input) {
    print("valid");
}
```

`matches` は入力**全体**がパターンを満たすか（アンカー付きマッチ相当）をテストします。部分一致には `is_match` を使用します。

```verum
rx#"error".is_match(line)           // 行が "error" を含む場合に true
rx#"^error".is_match(line)          // 行が "error" で始まる場合のみ
rx#"error$".is_match(line)          // 行が "error" で終わる場合のみ
```

## 検索 — 最初の一致 {#find-first-match}

```verum
let date = rx#"(\d{4})-(\d{2})-(\d{2})";

if let Maybe.Some(m) = date.find(&text) {
    print(f"match at {m.start()}..{m.end()}: {m.as_str()}");
}
```

`find` は `Maybe<Match>` を返します。`Match` は以下を持ちます：

- `.start() -> Int` — マッチ開始位置のバイトオフセット。
- `.end() -> Int` — マッチ終了直後のバイトオフセット。
- `.as_str() -> &Text` — マッチした部分文字列。
- `.range() -> Range<Int>` — `start()..end()` のショートカット。

## キャプチャ {#captures}

```verum
if let Maybe.Some(caps) = date.captures(&"Event on 2026-04-15 today") {
    let year  = caps.get(1).unwrap().as_str();      // "2026"
    let month = caps.get(2).unwrap().as_str();      // "04"
    let day   = caps.get(3).unwrap().as_str();      // "15"
}
```

番号付きグループ：

- `caps.get(0)` — マッチ全体。
- `caps.get(n)` — *n* 番目のキャプチャグループ（1 始まり）。
- `caps.len()` — グループ数 + 1（全体マッチ分）。

## 名前付きキャプチャ {#named-captures}

:::danger{title="パーサーに受理されません — 位置指定グループを使用してください"}

`(?P<name>...)` と `(?<name>...)` はどちらもコンパイル時に拒否される一方、`([0-9]{4})` は受理されます。エンジンが宣言しているのは位置指定キャプチャグループのみであり、グループ 0 が全体マッチとなります。

```verum
// 意図された構文（現在は拒否される）
let pat = rx#"(?<year>\d{4})-(?<month>\d{2})-(?<day>\d{2})";

// 受理される構文
let pat = rx#"(\d{4})-(\d{2})-(\d{2})";
```

`captures` はグループを順番に返すため、位置で読み取ってください。
:::

## すべての一致を反復する {#iterate-all-matches}

```verum
// `find_all` は先行評価で `List<Text>` を返す — `find_iter` は存在せず、
// 各要素はすでに Text であるため `.as_str()` は不要。
let tokens = rx#"\w+";
for m in tokens.find_all(text) {
    print(f"token: {m}");
}

// `captures` は最初の一致のみに対して `Maybe<List<Text>>` を返す —
// グループ 0 が全体マッチ、1.. が各グループ。`captures_iter` や
// `.get(i)` を持つ `Captures` オブジェクトは存在しない。
let pairs = rx#"(\w+)\s*=\s*(\w+)";
match pairs.captures(config) {
    Maybe.Some(caps) => apply(caps[1], caps[2]),
    Maybe.None       => {}
}
```

:::caution{title="どちらも遅延評価ではなく、全一致のキャプチャもありません"}

`Regex` が持つのは `as_str` / `captures` / `find` / `find_all` / `is_match` / `new` / `replace` / `replace_all` / `split` です。`find_all` は返却前に `List<Text>` 全体を構築するため、大きな入力に対しては結果を消費するかどうかに関係なくすべての一致を割り当てます。このセクションでは以前、両方の形式が遅延評価であると主張していましたが、それは存在しないメソッドに関するパフォーマンス上の約束でした。

現在、**すべて**の一致のキャプチャを走査するには、自分でループを記述する必要があります：まず `find_all` で一致テキストを取得し、それぞれに対して `captures` を呼び出します。

:::

## 置換 {#replace}

```verum
// 最初の一致を置換:
let first = rx#"\bfoo\b".replace(&s, "bar");

// すべて置換:
let all = rx#"\bfoo\b".replace_all(&s, "bar");

// 置換文字列内でのグループ参照（番号付き）:
let reformat = rx#"(\d{4})-(\d{2})-(\d{2})".replace_all(&text, "$3/$2/$1");

// 置換文字列内での名前付きグループ:
let rewritten = rx#"(?<year>\d{4})-(?<month>\d{2})"
    .replace_all(&text, "${month}-${year}");
```

### 関数を使った置換 {#replace-with-a-function}

置換内にロジックを含める場合：

```verum
let censored = rx#"\b\w{8,}\b".replace_all_with(&text, |m| {
    m.as_str().chars().map(|_| '*').collect<Text>()
});
```

クロージャは各 `Match` を受け取り、置換後の `Text` を返します。

## 分割 {#split}

```verum
let sep = rx#"[\s,]+";
let tokens: List<Text> = sep
    .split(&text)
    .filter(|s| !s.is_empty())
    .map(|s| s.to_text())
    .collect();
```

`split` は正規表現で区切られた部分文字列のイテレータを返します。

### 上限付きの分割 {#split-with-a-limit}

```verum
let first_three: List<Text> = sep.splitn(&text, 3).collect();
// 最大 3 要素；残りのテキストはすべて最後の要素に入る。
```

## 型述語として {#as-a-type-predicate}

これが設計上意図されている形状であり、そのまま記述しています：

```verum
type Email  is Text { self.matches(rx#"^[^@\s]+@[^@\s]+\.[^@\s]+$") };
type UUIDv4 is Text { self.matches(rx#"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$") };
type Slug   is Text { self.matches(rx#"^[a-z0-9]+(-[a-z0-9]+)*$") };
type Phone  is Text { self.matches(rx#"^\+?\d[\d\s-]{7,}$") };
```

:::warning{title="現在はどれも強制されませんが、このページでは以前そのように説明していました"}

3 つの独立した理由が確認されており、そのうち 1 つだけでも強制されない十分な理由になります：

* `Text.matches(&self, pattern: &Text) -> TextMatches` は **`Text`** を受け取り、**イテレータ**を返します（`Bool` ではありません）。述語ではなく、正規表現も受け取りません。
* `rx#"..."` は実行時には `Text` であるため（冒頭の囲みを参照）、引数も正規表現ではありません。
* 関数を**呼び出す**篩述語はソルバーによって決定されません — 制約が強制されないことを示す `W0500` を伴ってコンパイルされます。その警告が正直なシグナルであり、型自体はあらゆる値を受け入れてしまいます。

上記の `Slug` の行では `(?:` も取り除かれています。非キャプチャグループはエンジンのパーサーによって拒否されるためです。ここでは通常の `(` グループで同じ役割を果たし、受理されます。

1 つ目の理由は自分でも確認できます — 宣言自体が引数と戻り値を明示しています：

```bash
grep -n 'public fn matches' core/text/text.vr
```

これが実装されるまではコード内で検証してください — 値がプログラムに入る境界で `Regex.new` を使って正規表現を構築し、`is_match` をチェックしてください。
:::

## フラグ {#flags}

:::danger{title="エンジンはインラインフラグを一切受け付けません"}

以下のすべてがパターンパーサーによって**拒否**されます — フラグなしのパターンを対照群として `Regex.new` で検証済みです：

| 記述 | 判定 |
|---|---|
| `(?i)hello` | コンパイル時に拒否 |
| `(?m)^start` | コンパイル時に拒否 |
| `(?s).` | コンパイル時に拒否 |
| `(?x)…` | コンパイル時に拒否 |
| `(?-u)\d+` | コンパイル時に拒否 |
| `hello`（対照） | マッチする |

ご自身で実行してみてください — 最終行の対照群があることで、「フラグが未対応」なのか「テストハーネスが壊れている」のかを切り分けられます：

```verum
mount core.text.regex.{Regex};

fn probe(pat: Text, subj: Text) {
    match Regex.new(pat) {
        Result.Ok(r)  => { print(f"{pat} -> {r.is_match(subj)}"); }
        Result.Err(_) => { print(f"{pat} -> rejected at compile"); }
    }
}

fn main() {
    probe("(?i)hello", "HELLO");
    probe("hello", "hello");       // 対照群
}
```

非キャプチャグループ `(?:…)` も拒否されます。キャプチャが不要な場合は、通常の `(…)` グループが受理され、同じ働きをします。

エンジンが宣言上サポートしているのは、リテラルおよびエスケープされたリテラル、範囲指定と否定を含む文字クラス、グループを含む任意のアトムに対する貪欲量指定子 `*` `+` `?` `{m}` `{m,}` `{m,n}`、トップレベルおよびグループ内の選択 `|`、アンカー `^` と `$`、および位置指定キャプチャグループです。`\d` `\w` `\s` とその否定は **ASCII** であり、`.` は改行以外の任意のバイトにマッチします。

大文字・小文字を区別しないマッチを行うには、マッチ前に対象文字列を小文字化するか、文字クラスに選択肢を書き下してください：`[Hh]ello`。
:::

## Unicode サポート {#unicode-support}

:::danger{title="非対応です — エンジンはバイト指向であり、文字クラスは ASCII のみです"}

このセクションは以前は逆のことを書いていました。

```verum
Regex.new("\\w+")?.is_match("привет")   // false
Regex.new("\\w+")?.is_match("abc")      // true   — 対照群
Regex.new("\\p{L}+")                    // コンパイル時に拒否
```

`\d` `\w` `\s` とその否定は ASCII です。`.` は改行以外の任意のバイトにマッチします。すべての `\p{...}` / `\P{...}` 形式はパーサーによって拒否され、`(?-u)` も同様です — オフにすべき Unicode モード自体が存在しません。

非 ASCII テキストにマッチさせるには、求めるバイトや文字を文字クラスに書き並べるか、正規表現に渡す前に入力を絞り込んでください。
:::

## 非キャプチャグループ {#non-capturing-groups}

:::danger{title="(?:...) はパーサーによって拒否されます"}

`(?:abc)+` はコンパイル時に拒否される一方、`(abc)+` は受理されます。キャプチャが不要な箇所では通常のグループを使って無視してください — 選択や量指定子は同じように動作します。

```verum
// 意図された構文（現在は拒否される）
let words = rx#"(?:word1|word2|word3)";

// 受理される構文
let words = rx#"(word1|word2|word3)";
```
:::

## 先読み・後読み {#lookaround}

:::danger{title="先読み・後読みは受け付けられず、線形時間であるという記述も誤りでした"}

`(?=...)`、`(?!...)`、`(?<=...)`、`(?<!...)` はすべてコンパイル時に拒否されます。

このセクションでは以前、先読み・後読みの制限により「エンジンが線形時間（RE2 クラス）に保たれるため、破滅的バックトラックは起きない」とも書かれていました。エンジン自身の宣言はその逆を述べています。つまり、あらゆるバックトラッカーと同様に最悪計算量が指数時間となるバックトラックマッチャーです。信頼できない入力に対してパターンを実行する場合は、その前提で扱ってください。

どちらもそれぞれ 1 つのコマンドで確認できます：

```bash
# パーサーの判定 — 上記フラグ欄の probe を "foo(?=bar)" で実行
# 計算量に関するエンジン自身の記述:
grep -n 'backtrack' core/text/regex_engine.vr
```

周囲のコンテキストをマッチの一部として表現して後でトリミングするか、判定を 2 つのマッチに分割してください。
:::

## ビルダーを使った置換 {#substitution-in-a-builder}

:::caution{title="クロージャによる置換は利用できません"}
`RegexReplaceBuilder`、`with_closure`、`replace_all_with` は存在しません。`Regex` が提供するのは 2 つの置換メソッドのみで、どちらも置換用の**文字列**を受け取ります：

```verum
rx.replace(text, replacement)        // 最初の一致
rx.replace_all(text, replacement)    // すべての一致
```

一致ごとの計算を行うには、開発者自身で一致を反復処理して出力を構築してください — エンジンが開発者のコードをコールバックすることはありません。
:::

大文字・小文字の変換、マークアップでの囲み、またはコンテキストに応じた書き換えに役立ちます。

## パフォーマンス上の注意 {#performance-notes}

エンジン自身の宣言および `core/text/regex.vr` に照らし合わせて確認済みです。このセクションに以前含まれていた 5 つの主張のうち 3 つは誤りであり、その 3 つはいずれも読者に実害を与える方向の誤りでした。

- **コンパイルは 1 回ではなく、呼び出しごとに行われます。** すべてのメソッドが生のパターンをエンジンに渡し、エンジンが毎回再パースします。正規表現を `const` や `static` に束縛しても保存されるのはパターン文字列であり、コンパイル済みプログラムではありません — このセクションでは以前それを高速化手法として推奨していましたが、何の効果もありません。
- **RE2 ではなくバックトラッカーです。** エンジンは「あらゆるバックトラッカーと同様に最悪ケースは指数時間」と宣言しています。適合性コーパスや通常のバリデーションパターンではおおよそ線形時間で動作しますが、それは保証ではありません。**信頼できないソースからのパターンを実行しないでください。また、信頼できない入力に対するネストした量指定子には注意してください。**
- **Unicode ではなく ASCII です。** 上記の Unicode サポートのセクションを参照してください。
- **リテラル一致を優先してください**：単に「含む」または「で始まる」だけを判定したい場合は、`Text.contains` / `Text.starts_with` を使用してください。この助言自体は有効ですが、その横に添えられていた「10 倍高速」という数値は、リポジトリ内にそれを測定するものが一切ないため撤回されました。

## 落とし穴 {#pitfalls}

### メタ文字のエスケープ {#metacharacter-escaping}

生複数行リテラル（`rx#"""..."""`）では、バックスラッシュを二重にする必要はありません：

```verum
rx#"""\d+"""                   // 1 つ以上の数字にマッチ
rx#"\d+"                        // 同じ、1 行形式
```

単一引用の `rx#"..."` では、バックスラッシュは通常の文字列ルールに従ってエスケープされるため、`\\d+` はエスケープ処理後に `\d+` になります。複雑なパターンには三重引用を推奨します。

### アンカー指定 {#anchoring}

- `rx#"\d+"` — 数字が現れる**任意の箇所**にマッチします。
- `rx#"^\d+$"` — 文字列全体が数字である場合**のみ**マッチします。
- `rx#"^\d+"` — 先頭に数字が現れる場合のみマッチします。

文字列全体の判定には `matches()`、任意箇所の判定には `is_match()` を使用してください。

### HTML/JSON/SQL のパースに正規表現を使わない {#don-t-use-regex-for-html-json-sql-parsing}

代わりにタグ付きリテラル（`html#`、`json#`、`sql#`）を使用してください — これらは実際の文法でパースを行い、ネストやコメントを正しく処理し、型付きアクセスを提供します。正規表現は真に正規言語的なパターンにのみ使用してください。

### `\b` は Unicode 対応 {#b-is-unicode-aware}

デフォルトでは `\b` は Unicode の単語境界を使用します。これは ASCII のみの場合より低速です。入力が ASCII であることが分かっている場合は `(?-u)\b` を使用してください。

### デフォルトで貪欲（Greedy） {#greedy-by-default}

`rx#"<.+>"` は*可能な限り長く*マッチします — `<a><b>` に対しては文字列全体にマッチします。非貪欲マッチには `<.+?>`、文字クラスによる除外には `<[^>]+>` を使用してください。

## 関連項目 {#see-also}

- **[language/tagged-literals](/ja/docs/language/tagged-literals)** —
  `rx#` ファミリー。
- **[`stdlib/text`](/ja/docs/stdlib/text)** — `Regex`、`Match`、
  `Captures`、`RegexBuilder`。
- **[バリデーション](/ja/docs/cookbook/validation)** — 正規表現チェックを組み込んだ篩型ベースのバリデーション。
- **[篩型パターン](/ja/docs/cookbook/refinements)** — 篩型における正規表現。
