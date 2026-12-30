---
sidebar_position: 3
title: text
description: "Text、Char、フォーマット文字列、正規表現、タグ付きリテラル、大文字・小文字のフォールディング、TextBuilder、数値テキスト表現。"
status: partial
status_detail: "テキストおよび文字 API は、インタプリタおよびネイティブで部分的なカバレッジを持っています。カバーされているモジュール管理対象には、コアテキスト、文字、大文字・小文字のフォールディング、ビルダー、フォーマット、正規表現、タグ付きリテラル、バイト列、コピーオンライト、ストレージが含まれます。数値フォーマットおよびプロセス共有の回帰テストケースには依然として制限があります。"
status_defects:
  - area: "text"
    summary: "2 件のピン留めが残っており、いずれも複数のテストがプロセスを共有する場合にのみ発生します。Less を返す比較によるソートと、フォーマット済み文字列を構築する fold です。いずれも単独のプログラムでは再現しません。"
  - area: "char"
    summary: "大文字・小文字を区別しない ASCII 比較と、1 つの一般カテゴリ分類について 2 件のプローブが保持されています。"
  - area: "numeric"
    summary: "decimal はツリー内で最も脆弱なモジュールです — 整数レシーバに対する負符号（negation）がディスパッチされず、それに起因して下流の失敗が連鎖しています。bigint は完全です。"
locale: "ja"
canonicalId: "stdlib/text"
canonicalSha256: "bfc921436386c28b"
slug: "/ja/docs/stdlib/text"
---

# `core.text` — UTF-8 テキスト、Char、フォーマット、正規表現 {#core-text-utf-8-text-char-formatting-regex}

> **ステータス凡例。** [標準ライブラリのステータスバッジ体系](/ja/docs/stdlib/overview#stdlib-status-badge-system) を参照してください。
>
> `Text` レシーバは標準ライブラリの中で `Int` に次いで最も広く使われる型であるため、
> `Text` の不具合はいずれも広範囲に波及します。`core-tests/text/` にある適合性スイートでは、
> すべての公開 API の振る舞いを `@test` で、すべての代数的法則を `@property`／網羅スイープで、
> すべての標準ライブラリ横断統合を `@test` で、そして未解決の不具合を `@ignore` 付きの
> 回帰テストで固定（ピン留め）しています。不具合が解消されたら、`@ignore` を外すことで
> テストが即座にグリーンになる設計です。

`Text` は Verum の UTF-8 文字列型です。`&mut` を通じてインプレースで可変操作が可能であり、短い値にはスモールストリングストレージを使用します。ソース上のフィールドは `{ptr: &unsafe Byte, len: Int, cap: Int}` です。ランタイムはストレージの所有権も追跡しているため、キャパシティ（`cap`）だけではアロケータを特定したりバッファを解放したりすることはできません。これらのフィールドはポータブルな外部 ABI を定義するものではありません。

- **リング配置（`core/rings.toml`）:** `text.text`、`text.char`、および `text.binary64`（IEEE 754 10 進数から binary64 へのパース）は **Ring 0（`primitive`）** に位置し、`Text` は `core.prelude` によって自動的に再エクスポートされます。`core.text` アンブレラおよび `format`、`regex`、`builder`、`case_fold`、`tagged_literals`、`numeric` は **Ring 2（`data`）** に位置します。
- **マウントパス:** `Text` はマウントなしで利用できます。追加のヘルパーは `core.text.{...}`、`core.text.prelude.*`、または特定のサブモジュール（`core.text.regex`、`core.text.builder`、`core.text.case_fold`、`core.text.numeric.*`）からマウントしてください。

### テキスト API の選択 {#choosing-a-text-api}

| 用途 | API / サブモジュール | 理由 |
|---|---|---|
| 一般的な UTF-8 文字列 | `Text`（`core.prelude`） | `&mut` によるインプレース可変操作、スモールストリングストレージ、完全な UTF-8 スライスおよびイテレータ |
| ループ内での段階的な組み立て | `TextBuilder`（`core.text.builder`） | 追記時の二乗オーダーの再割り当てを回避する事前確保バッファ |
| パターンマッチングおよび抽出 | `Regex`（`core.text.regex`） | 純粋 Verum で実装されたティア非依存の正規表現エンジン |
| 文字列補間およびカスタムフォーマット | `f"..."` / `core.text.format` | コンパイル時フォーマットリテラルに加え、`Formatter`、基数変換、および `Display`/`Debug` ヘルパー |
| 大文字・小文字を区別しない ASCII 比較 | `core.text.case_fold` | SQLite 互換の ASCII `NOCASE` フォールディングおよび比較 |
| 任意精度の数値文字列 | `core.text.numeric.{bigint, decimal, rational}` | 正確な整数（`BigInt`）、十進小数（`Decimal`、`BigDecimal`）、および有理数 |

## クイックスタート {#quick-start}

```verum
mount core.text.builder.TextBuilder;
mount core.text.regex.Regex;

fn main() {
    let mut b = TextBuilder.with_capacity(32);
    b.push(&"hello, ");
    b.push(&"verum");
    let greeting = b.into_text();

    let re = Regex.new("v[a-z]+").unwrap();
    assert_eq(re.find(greeting), Maybe.Some("verum".clone()));
}
```

### 変換早見表 {#text-conversions}

| 変換元 → 変換先 | イディオマティックな式 | 注記 |
|---|---|---|
| `Text` → `&Text` | `&s`（または `&"literal"`） | ゼロコピー借用；`&Text` パラメータで必須 |
| `Text` → `&[Byte]` | `s.as_bytes()` | アロケーションなしの UTF-8 バイトスライス |
| `&[Byte]` → `Result<Text, Utf8Error>` | `Text.from_utf8(bytes)` | UTF-8 の妥当性を検証 |
| 繰り返し連結 → `Text` | `TextBuilder.with_capacity(n)` → `.push(&part)` → `.into_text()` | ループ内での二乗オーダーの再割り当てを回避 |
| `Text` → `Int` / `Float` | `s.parse_int()` / `s.parse_float()` | `Result` を返すチェック付きパース |
| 任意精度整数 / 十進小数 | `core.text.numeric.{bigint, decimal}` | `BigInt`（`complete`）および `Decimal` |

| ファイル | 内容 | ステータス |
|---|---|---|
| [`text.vr`](#text) | `Text` UTF-8 API、イテレータ（`Chars`、`ByteIter`、`CharIndices`、`Lines`、`TextMatches`、`TextMatchIndices`）、`Utf8Error`、`Utf16Error` | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` 分類、UTF-16 エンコーディング、`CharPattern`、`GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`、`FormatSpec`、`TextAlignment`、`Sign`、`FmtResult`、`DebugStruct`/`Tuple`/`List`/`Map`、`WriteError`/`WriteErrorKind`、`LowerHex`/`UpperHex`/`Binary`/`Octal`/`LowerExp`/`UpperExp`、`int_to_text`/`int_to_text_radix`、`print`/`println`/`eprint`/`eprintln`、`dbg`、`format_display`、`format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`、`RegexError` — 純粋 Verum エンジン（`regex_engine.vr`）上の 7 つの操作、ティア非依存 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` ランタイムバリデータ | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase`（ASCII のみの SQLite `NOCASE`） | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — インクリメンタルな文字列構築 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`、`BigInt`、`BigDecimal`、`Rational`、`modular` | **stable / partial**（`BigInt`、`modular`、`Rational` は stable、`Decimal`、`BigDecimal` は partial） — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

ステータス語彙 — 適合性インベントリ（`core-tests/INVENTORY.md`）と共通です。上の表および [適合性と既知の制限事項](#conformance-defects) のすべてのモジュール行は、対応する適合性スイートフォルダへ直接リンクしています：

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての条件に加え、適合性インベントリが最高評価に設定するカバレッジ基準を満たしています。具体的には、代数的法則がプロパティテストで固定され、標準ライブラリ横断の統合が検証され、モジュールの監査指摘事項がすべて解消またはルーティングされています。**stable** なモジュールはこれらが整った段階で **complete** に昇格します — 両者は同義ではありません。 |
| **stable** | すべての公開メソッドが適合性テスト済みです。代数的法則は網羅テストまたは大規模ドメインのプロパティテストで固定されています。標準ライブラリ横断の統合が検証済みです。インタプリタと AOT がすべてのテストで一致します。本番環境で依存しても安全です。 |
| **partial** | 公開 API のサブセットが適合性テスト済みで安定しています。残りの部分は `regression_test.vr` において、カバレッジを阻害する特定の不具合を固定する `@ignore` テストを通じて検証されています。ignore されていない API サーフェスは安全に使用できます。それ以外の箇所はモジュールごとの「適合性と既知の制限事項」に文書化されています。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの不具合によってモジュールがブロックされています。公開 API テストはまだ通過せず、バグの形状を固定するための `@ignore` 回帰テストのみが存在します。昇格するまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンスのドキュメントが規範となりますが、モジュールはまだ `core-tests/` の適合性スイートを通過していません。現在のページはソースコードに基づく最善のスナップショットであり、ランタイムの挙動と乖離している可能性があります。 |
| **unverified** | このモジュールに対して適合性スイートがまだ実行されていないため、行に記載された内容は実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` にルーティング済みですが、実行結果を要求する生存確認チェック以降、結果がまだ記録されていません。 |

`Text` は次のプロトコルを実装しています：`Clone`、`Drop`、`PartialEq`、`Eq`、`Ord`、`Hash`、`Default`、
`Length`、`Debug`、`Display`、`AsRef<[Byte]>`、`Unpin`、`Add`、`Add<&Text>`、
`AddAssign<Text>`、`AddAssign<&Text>`、`From<&Text>`、`From<Char>`、
`FromStr`（および `Text` 経由でのすべてのプリミティブ型に対する `FromStr`）、`FromIterator<Char>`、
`Extend<Char>`、`Extend<Text>`。

---

## `Text` {#text}

### 構築 {#construction}

```verum
let s: Text = "hello";                 // 静的リテラル (cap = 0)
let s2 = Text.new();                   // 空の Text
let s3 = Text.with_capacity(64);       // 事前確保; len() == 0
let s4 = Text.try_with_capacity(1024); // 失敗可能な版
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 のエイリアス（互換エイリアス）
let s6 = Text.from_utf8_lossy(bytes);  // 不正な UTF-8 を U+FFFD に置換
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // 不対サロゲートを U+FFFD に置換
let s9 = Text.from_char('A');          // 単一文字の Text
let sa = Text.from_int(42);            // "42"
let sb = Text.from_float(3.14);        // "3.14"
let sc = Text.from_bool(true);         // "true"
let sd = f"x={x}, y={y + 1}";          // フォーマットリテラル
```

### 長さとキャパシティ {#length-capacity}

```verum
mount core.text.text.Text;

fn byte_extents(text: &Text) -> (Int, Int) {
    (text.len(), text.capacity())
}
```

`len()` は埋め込まれた NUL バイトを含め、初期化済みの UTF-8 バイト数をカウントします。
`char_count()` は Unicode スカラー値の数をカウントします。`as_bytes()` は初期化済みバイト列を借用します。
予備のキャパシティおよび末尾の NUL 終端文字はそのビューの範囲外です。

#### キャパシティの追跡 {#capacity-tracking}

`capacity()` は現在のストレージが保持できるバイト数です。固定テキスト値は自身のバイト長を報告します。
`Text.with_capacity(n)` は、`n` が正の場合に少なくとも `n` バイトを格納できる空のテキストを生成します。
非正の値を指定すると、キャパシティ 0 の空のテキストが生成されます。

予約されたキャパシティを超えて追記すると、同じテキスト値が拡張されます。たとえば、`Text.with_capacity(1)` に対して `'a'` と `'b'` のバイトをプッシュすると、値 `"ab"`、バイト長 2 になります。

`Text.try_with_capacity(n)` は、割り当て失敗を `AllocError` で報告します。
終端文字を加えるとオーバーフローする場合は、割り当てを行う前に `AllocError.CapacityOverflow { requested: n }` を返します。
`Text.with_capacity(n)` は割り当て失敗時にパニックします。

所有権付きのコピーは初期化済みのバイト列を保持します。予備のキャパシティは個々のバッファに固有のものです。
コピーにより多くのバイトを格納する領域が必要な場合は、`reserve` を使用してください。

ネイティブのコピーは、生存しており有効な `Text` レコードとバッキングバッファを前提としており、任意の unsafe ポインタを検証することはありません。
所有権付きのローカル変数および仮引数は、割り当て操作によって提供されるストレージ所有権を用いた型付きクリーンアップを使用します。
所有権付きのローカル変数やレコードフィールドへの代入は、以前のストレージを解放します。プールされたリテラルバイト列は共有されたままになります。
すべてのコンテナおよび例外終了経路にわたる完全な回収は、まだ検証されていません。
[所有値のコピー](../language/references.md#copying-owned-values) を参照してください。

### インデックス参照（バイト単位・文字単位） {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 生のバイト
s.char_at(byte_idx)  -> Maybe<Char>            // byte_idx から始まる文字
s.nth_char(n)        -> Maybe<Char>            // n 番目の Unicode スカラー値
s.byte_index_of_char(n) -> Maybe<Int>          // n 番目の文字のバイトオフセット
s.is_char_boundary(idx) -> Bool                // 安全なバイト分割位置かどうか
```

`Text` は文字単位のインデックス参照を**サポートしません** — `s[i]` は UTF-8 において曖昧になるため、意図的に提供されていません。

### イテレーション {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> ('\n' で分割)
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 下記参照
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 下記参照
s.to_chars()     -> List<Char>     // リスト収集のショートカット（実体化）
```

返されるリストには、ソース順で Unicode スカラー値ごとに 1 つの要素が含まれます。たとえば、`"Aλ🙂".to_chars()` は `['A', 'λ', '🙂']` を返します。空のテキストは空のリストを返します。

:::danger{title="Tier 0 で matches と match_indices が空を返す"}
確認済みであり、クラッシュではなく誤った結果を返す不具合です。

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 0 回しか実行されない
```

イテレータを手動で駆動すると、最初の `next()` の時点ですでに `Maybe.None` を返しますが、その本体が実行する 2 つのステップ — `slice` と `find` — は、同じプログラム内の呼び出し元に直接書けば両方とも成功します。そのため、出現回数を数える呼び出し元は 0 を受け取ってそのまま処理を続行してしまいます。

この問題が修正されるまでは、ループ内で `find` を使い、各ヒットの先に位置を進めながら処理してください。
:::

`lines`、`matches`、`match_indices` は `&Text` ではなく所有権付きの `Text` を返します — `Lines.next` の戻り値は `Maybe<Text>` です。各行が新たに割り当てられるため、大きなファイルを行単位に分割するとファイル全体分のコストが改めて発生します。レシーバは `&self` であり、イテレータの生存期間中は借用されたままになりますが、各**要素**は所有された値となります。

4 種類のコア・イテレータ型（`Chars`、`ByteIter`、`CharIndices`、`Lines`）は `Iterator`、`IntoIterator`、および `FusedIterator` を実装し、`TextMatches` と `TextMatchIndices` は `Iterator` と `IntoIterator` を実装しています。

### スライス {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // バイト範囲
s.substring(start_byte, end_byte) -> Text      // バイト範囲（slice に委譲）
s.split_at(mid: Int) -> (Text, Text)           // バイト位置で分割
```

`slice(start_byte, end_byte)` はバイト範囲（`0 <= start <= end <= s.len()`）と両端点の UTF-8 文字境界の両方を検証し、どちらかのインデックスが範囲外であるかマルチバイトコードポイントの途中に位置する場合はパニックします。

```verum
fn main() {
    let s: Text = "hello";
    assert_eq(s.slice(1, 3), "el");
    assert_eq(s.slice(0, s.len()), "hello");
}
```

### 述語 {#predicates}

```verum
s.starts_with(prefix: &Text) -> Bool
s.ends_with(suffix: &Text) -> Bool
s.contains(needle: &Text) -> Bool
s.contains_any(chars: &List<Char>) -> Bool
s.is_empty() -> Bool
s.is_ascii() -> Bool
s.is_numeric() -> Bool                 // すべての文字が is_numeric
s.is_alphabetic() -> Bool              // すべての文字が is_alphabetic
s.is_alphanumeric() -> Bool
s.is_whitespace() -> Bool              // すべての文字が is_whitespace; "" → false
s.is_blank() -> Bool                   // 空または空白文字のみ
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### 検索 {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // 最初に見つかったバイトインデックス (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // 最後に見つかったバイトインデックス
s.find_char(ch: Char) -> Maybe<Int>            // 指定文字の最初のバイト位置
s.index_of(needle: &Text) -> Maybe<Int>        // find のエイリアス
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 重複しない出現回数
s.count_matches(pattern: &Text) -> Int         // count のエイリアス
```

### 分割 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 末尾側から順に分割（右から左）
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 右から左の順; 未分割の残りは最後の要素
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // 区切り文字を保持
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace のエイリアス
s.lines() -> Lines
```

> **`rsplit` の順序契約。**
> `"a,b,c".rsplit(&",")` → `["c", "b", "a"]`、および
> `"a,b,c,d".rsplitn(2, &",")` → `["d", "a,b,c"]` — 業界標準の
> 右から左（末尾優先）の順序であり、
> `core-tests/text/text/regression_test.vr` の `regression_z_rsplit*` コントロールテストで固定されています。

### トリムと接頭辞・接尾辞の除去 {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.trim_matches_char(ch: Char) -> Text          // 1 文字分の Text を割り当てない単一 Char 版
s.trim_start_matches_char(ch: Char) -> Text
s.trim_end_matches_char(ch: Char) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // 一致時は Some(残り)、不一致時は None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // 一致時は残り、不一致時は self
s.remove_suffix(suffix: &Text) -> Text
```

### 大文字・小文字の変換 {#case-conversion}

```verum
s.to_uppercase() -> Text                       // 完全な Unicode 対応
s.to_lowercase() -> Text
s.to_upper() -> Text                           // エイリアス
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // より高速; ASCII のみ
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // 先頭文字を大文字化
s.to_title_case() -> Text                      // 各単語をタイトルケース化
s.swapcase() -> Text                           // 大文字↔小文字を反転
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // インプレース, &mut self
s.make_ascii_lowercase()
```

> **インプレースの大文字・小文字変換。** `make_ascii_*` は再構築して代入する形式（`*self = self.to_ascii_*()`）で実装されており、すべての `Text` 表現形式（SSO インライン値、静的リテラル、ヒープレコード）に対して正しく動作します。
> カバレッジでは `regression_z_make_ascii_*`（表現クラスごとに 1 つのガード）を通じて各表現形式を区別して検証しています。

### 置換 {#replacement}

`Text.replace` は左から右へ検索し、各一致箇所の後ろへスキップして処理を続けます。
たとえば、`"ababa".replace(&"aba", &"X")` は `"Xba"` を返します。空のパターンは入力をそのまま保持します。
置換後テキストのサイズをアロケータが拒否した場合、呼び出しは割り当てパニックを発生させます。

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // すべての一致箇所を置換
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### ミューテーション（`&mut self`） {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 現在のバッファに符号付き 10 進数の数字列を追加します。 |
| `s.push_byte(b: Byte)` | 有効な UTF-8 コンテキストを前提とします |
| `s.push_str(other: &Text)` |  |
| `s.insert(idx: Int, ch: Char)` |  |
| `s.insert_str(idx: Int, other: &Text)` |  |
| `s.truncate(new_len: Int)` |  |
| `s.clear()` |  |
| `s.pop() -> Maybe<Char>` |  |
| `s.remove(idx: Int) -> Char` |  |
| `s.retain(predicate: fn(Char) -> Bool)` |  |
| `s.reserve(additional: Int)` |  |
| `s.shrink_to_fit()` |  |
| `s.shrink_to(min_capacity: Int)` |  |

### パディングとセンタリング {#padding-centering}

`pad_left`、`pad_right`、`pad_center` は幅を Unicode スカラー値の数で計測します。各パディング位置は 1 つの完全な `Char` を保持します。`é7` の左側を `界` で幅 4 までパディングすると `界界é7` になります。

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 右寄せ、左側を埋める
s.pad_right(width: Int, fill: Char) -> Text    // 左寄せ、右側を埋める
s.pad_start(width: Int, fill: Char) -> Text    // pad_left のエイリアス
s.pad_end(width: Int, fill: Char) -> Text      // pad_right のエイリアス
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 数値向けにゼロ埋め
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size 個のスペース
```

### 連結 / 結合 / 繰り返し / 反転 {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // Unicode スカラー単位で反転
```

### パースと変換 {#parsing-conversion}

```verum
s.parse_int() -> Result<Int, ParseError>
s.parse_int_radix(radix: Int) -> Result<Int, ParseError>
s.parse_float() -> Result<Float, ParseError>
s.parse_bool() -> Result<Bool, ParseError>

s.try_to_int() -> Maybe<Int>
s.try_to_float() -> Maybe<Float>
s.to_int() -> Int                              // 無効な場合はパニック
s.to_float() -> Float

s.into_bytes() -> List<Byte>                   // 消費する
s.encode_utf16() -> List<Int>
```

`parse_float()` は、省略可能な小数点および指数部を持つ完全な符号付き 10 進数を受け付けます。最も近い binary64 値に丸められ、ちょうど中間点にある場合は仮数部が偶数になるように丸めます。たとえば、`"0.75"` は正確に表現され、`"5e-324"` は最小の正の非正規化数に丸められます。オーバーフロー閾値を超える値は符号付き無限大に丸められます。

`to_float()` は、先頭の空白の後ろにある 10 進数プレフィックスを読み取ります。たとえば、`"  +.75tail".to_float()` は `0.75` を返します。同じ入力を `parse_float()` に渡すと `ParseError` になります。

`FromStr` は `Int`、`Int8`、`Int16`、`Int32`、`Int128`、
`UInt8`、`UInt16`、`UInt32`、`UInt64`、`UInt128`、`Float`、`Float32`、
`Bool`、および `Text` 自体に対して実装されています（`Int64`/`ISize`、`USize`、および `Float64`
はそれぞれのプロトコルコヒーレンスエイリアス `Int`、
`UInt64`、および `Float` を通じて `FromStr` を継承します）。

### 構築（インクリメンタル） {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // AddAssign 経由

// 大量の連結を行う場合は TextBuilder の使用を推奨（下記参照）
```

### 落とし穴 {#pitfalls}

- **バイトインデックス ≠ 文字インデックス** — `s.find(&"…") -> Maybe<Int>` はバイトオフセットを返します。文字オフセットでスライスするには `byte_index_of_char` または `char_indices()` が必要です。
- **リテラルストレージは共有される** — `truncate` はリテラルをバッキングとする値を短縮する前に、所有されたストレージを作成します。UTF-8 文字境界を保持し、負の長さを拒否します。`clear` も同じ切り詰め操作を使用します。
- **可変な `Text` への挿入・ポップ** — `&mut Char` の参照外しを伴う文字の挿入・削除メソッドには一部のディスパッチ経路で既知の制限があります。文字列を段階的に構築する場合は `TextBuilder` またはスライスベースの構築を推奨します。

### エラー型 {#error-types}

```verum
public type Utf8Error  is { public valid_up_to: Int }; // Display, Debug, Eq を実装
public type Utf16Error is { index: Int };              // Display, Debug, Eq を実装
public type ParseError is { public message: Text };    // Display, Debug, Eq を実装
```

---

## `Char` {#char}

`Char` は Unicode スカラー値（サロゲートを除く `U+10FFFF` まで）を表します。

### ASCII 分類 {#ascii-classification}

```verum
c.is_ascii()                c.is_ascii_alphabetic()    c.is_ascii_uppercase()
c.is_ascii_lowercase()      c.is_ascii_digit()         c.is_ascii_hexdigit()
c.is_ascii_alphanumeric()   c.is_ascii_whitespace()    c.is_ascii_control()
c.is_ascii_punctuation()    c.is_ascii_graphic()
```

### Unicode 分類 {#unicode-classification}

```verum
c.is_alphabetic()      c.is_numeric()      c.is_alphanumeric()
c.is_whitespace()      c.is_control()
c.is_uppercase()       c.is_lowercase()
c.is_digit(radix)
c.is_valid_unicode()
```

### 変換 {#conversion}

```verum
c.to_ascii_uppercase()       c.to_ascii_lowercase()
c.to_uppercase()             c.to_lowercase()                   // 完全な Unicode 対応
c.make_ascii_uppercase()                                        // &mut self, インプレース
c.make_ascii_lowercase()
c.eq_ignore_ascii_case(other: &Char) -> Bool

c.to_digit(radix: Int) -> Maybe<Int>
Char.from_digit(digit: Int, radix: Int) -> Maybe<Char>
```

### UTF-8 / UTF-16 エンコーディング {#utf-8-utf-16-encoding}

```verum
c.len_utf8() -> Int                  // 1, 2, 3, または 4
c.len_utf16() -> Int                 // 1 または 2
c.encode_utf8(buf: &mut [Byte]) -> Int      // 書き込んだバイト数を返す
c.encode_utf16(buf: &mut [Int])  -> Int     // 書き込んだコード単位数を返す
```

### Unicode カテゴリ {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` は、Unicode 17.0 で定義された 30 個のカテゴリのうち 1 つを返します。
たとえば、`'ǅ'` はタイトルケース文字（`GeneralCategory.Lt`）であり、`'Ⅻ'` は文字数字（`GeneralCategory.Nl`）です。`Cs` カテゴリはサロゲートコードポイントを表し、有効な `Char` 値の範囲外です。
[Unicode General_Category データ](https://www.unicode.org/Public/17.0.0/ucd/extracted/DerivedGeneralCategory.txt)

```verum
type GeneralCategory is
    | Lu | Ll | Lt | Lm | Lo                      // 文字 (Letter)
    | Mn | Mc | Me                                // 記号/結合文字 (Mark)
    | Nd | Nl | No                                // 数字 (Number)
    | Pc | Pd | Ps | Pe | Pi | Pf | Po            // 句読点 (Punctuation)
    | Sm | Sc | Sk | So                           // シンボル (Symbol)
    | Zs | Zl | Zp                                // 区切り (Separator)
    | Cc | Cf | Cs | Co | Cn;                     // その他 (Other)
```

グループ述語（`public pure fn`）：`is_letter()`、`is_mark()`、
`is_number()`、`is_punctuation()`、`is_symbol()`、`is_separator()`、
`is_other()`。`Debug` を実装しています。

### `CharPattern` — 文字述語プロトコル {#charpattern-character-predicate-protocol}

`CharPattern` は `Char`（自身に一致）、`fn(Char) -> Bool`（任意の述語）、`AnyChar`（`char_any_of(&[c1, c2, ...])` で構築）、および `CharRange`（`char_range(start, end)` で構築）によって実装されています。

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // エイリアス
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// CharPattern による個別文字のテスト:
let ws = char_any_of(&[' ', '\t', '\n']);
assert(ws.matches('\t'));

// Text.trim_matches は &Text を取る; 単一の Char には trim_matches_char を使用:
let clean = "---hello---".trim_matches(&"-");
let trimmed = "///path///".trim_matches_char('/');
```

---

## フォーマット文字列 — `f"..."` {#format-strings-f}

```verum
let msg = f"x = {x}, y = {y + 1}";
let deb = f"{value:?}";                  // Debug フォーマット
let hex = f"{byte:02X}";                 // 2 桁の大文字 16 進数
let pct = f"{ratio:.2%}";                // 小数点以下 2 桁のパーセント
let pad = f"{name:>20}";                 // 幅 20 で右寄せ
let lz  = f"{n:05}";                     // 幅 5 でゼロ埋め
```

### フォーマット指定子文法 {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| フィールド | 値 |
|---|---|
| `fill` | 任意の文字（デフォルト：スペース） |
| `align` | `<` 左寄せ、`>` 右寄せ、`^` 中央寄せ |
| `sign` | `+` 常に符号付き、`-` 負のみ（デフォルト）、スペースで正の数の先頭に空白 |
| `#` | 代替形式（16 進数は `0x`、2 進数は `0b` など） |
| `0` | 数値のゼロ埋め |
| `width` | 整数、または次の引数から読み取る `*` |
| `precision` | 整数。浮動小数点数の桁数または文字列の切り詰めを制御 |
| `type` | `?` Debug、`x`/`X` 16 進数、`o` 8 進数、`b` 2 進数、`e`/`E` 指数表記、`%` パーセント |

### 使用例 {#examples}

```verum
f"{123:+}"         // "+123"
f"{-5:+}"          // "-5"
f"{0xFF:#x}"       // "0xff"
f"{0xFF:#X}"       // "0xFF"
f"{255:08b}"       // "11111111"
f"{3.14159:.3}"    // "3.142"
f"{0.85:.1%}"      // "85.0%"
f"{42:>10}"        // "        42"
f"{name:.5}"       // 5 文字に切り詰め
```

---

## フォーマット {#formatting-write}

:::note{title="バイトシンク Write プロトコル"}
`core.text.format` は独自の `Write` プロトコルを定義していません — 標準ライブラリ全体における単一のバイトシンクプロトコルは [`core.io.protocols.Write`](/ja/docs/stdlib/io) です。`core.text.format` は `WriteError` / `WriteErrorKind` を提供し、`core.base.protocols` から正規のフォーマット型を再エクスポートし、特殊な数値フォーマットプロトコルおよび出力ヘルパーを定義します。
:::

### `WriteError` と `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { public kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

implement WriteError {
    public fn io()           -> WriteError;
    public fn buffer_full()  -> WriteError;
}
```

`WriteError.io()` および `WriteError.buffer_full()` は公開コンストラクタです。
`WriteErrorKind` と `WriteError` はどちらも `PartialEq`、`Eq`、`Display`、および `Debug` を実装しています。

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // デフォルトは Left
public type Sign is Minus | Plus | Space;                 // デフォルトは Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    public fill: Char,
    public align: TextAlignment,
    public sign: Sign,
    public width: Maybe<Int>,
    public precision: Maybe<Int>,
    public alternate: Bool,
    public format_type: Maybe<Char>,
};
```

| 操作 | 結果 |
|---|---|
| `FormatSpec.new()`, `FormatSpec.default()` | 左寄せ、スペース埋め、負数へのマイナス符号、10 進整数出力。 |
| `spec.with_width(w)` | 最小フィールド幅を設定します。 |
| `spec.with_precision(p)` | 精度を設定します。 |
| `spec.with_align(a)` | 左寄せ、右寄せ、または中央寄せを選択します。 |
| `spec.with_fill(c)` | パディング文字を選択します。 |
| `spec.zero_padded()` | 右寄せおよびゼロ埋めを選択します。 |
| `spec.with_type(t)` | `'b'`、`'o'`、`'x'`、`'X'` で整数の基数を選択します。 |
| `spec.alternate_form()` | ゼロの場合も含め、基数プレフィックスを出力に含めます。 |

各ビルダーメソッドは更新された仕様を返します。たとえば、`FormatSpec.new().with_type('x').alternate_form()` を使用するフォーマッタは、ゼロに対して `0x0`、`Int.MIN` に対して `-0x8000000000000000` を書き込みます。

### `Formatter` / `TextFormatter` {#formatter-textformatter}

すべての `Display` / `Debug` 実装におけるレシーバです（`TextFormatter` は `core.base.protocols` で定義され `core.text.format` から再エクスポートされる `Formatter` のエイリアスです）。`Formatter` は固有の書き込みメソッド（`write_str`、`write_char`、`write_bytes`、`write_int`、`write_float`）、仕様アクセサ（`width`、`precision`、`align`、`fill`、`alternate`）、および構造化デバッグビルダー（`debug`、`debug_struct`、`debug_tuple`、`debug_list`、`debug_map`）を提供します。

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> FmtResult {
        f.write_str(&f"({self.x}, {self.y})")
    }
}
```

### 特殊なフォーマットプロトコル {#specialized-formatting-protocols}

`core.text.format` は代替数値表現向けに 6 つの特殊なフォーマットプロトコルを定義しています：

| プロトコル | フォーマット指定子 | メソッド | 組み込み実装 |
|---|---|---|---|
| `LowerHex` | `{:x}` | `fn fmt_lower_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `UpperHex` | `{:X}` | `fn fmt_upper_hex(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Binary` | `{:b}` | `fn fmt_binary(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `Octal` | `{:o}` | `fn fmt_octal(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Int` |
| `LowerExp` | `{:e}` | `fn fmt_lower_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |
| `UpperExp` | `{:E}` | `fn fmt_upper_exp(&self, f: &mut Formatter) -> Result<(), FormatError>` | `Float` |

`core.text.format` の簡易フォーマット関数：

```verum
int_to_text(n: Int) -> Text                      // 10 進数; Int.MIN も安全に処理
int_to_text_radix(n: Int, radix: Int) -> Text    // 基数 2..=36、小文字の数字
format_hex(value: &Int) -> Text
format_binary(value: &Int) -> Text
format_octal(value: &Int) -> Text
format_lower_exp(value: &Float) -> Text          // デフォルト精度 6
format_upper_exp(value: &Float) -> Text          // デフォルト精度 6
```

### デバッグヘルパー {#debug-helpers}

ビルダーはフォーマットが完了するまで出力先を借用します。構造体またはタプルには `field`、リストまたはマップには `entry` を使用し、`finish()` で表現を書き込みます。メンバーの出力順序は値を追加した順序と同じです。

| ビルダー | メンバー | 出力例 |
|---|---|---|
| `DebugStruct` | ラベル付きフィールド | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 位置フィールド | `Pair(12, 7)` |
| `DebugList` | 値 | `[start, a, bc]` |
| `DebugMap` | キーと値のペア | `{left: 1, right: 2}` |

たとえば、可変のタプルビルダーを受け取り、それぞれの `Debug` 実装を通じて両方の座標をフォーマットする関数を書くことができます。

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

`let mut fields = out.debug_tuple("Pair")` でビルダーを作成し、`&mut fields` と 2 つの座標を `pair_fields` に渡します。

`DebugList.entries` は、要素が `Debug` を実装する `Iterator` を受け付けます。
マップビルダーは各キーをその値より先にフォーマットします。メンバーが `FormatError` を返した場合、ビルダーはそのエラーを保持し、以降のメンバーをスキップして `finish()` からそのエラーを返します。出力先は以前のテキストを保持します。
成功した場合、出力先フォーマッタは書き込む各要素にアクティブなフォーマット仕様を適用します。

### 出力関数（`[IO]` が必要） {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 純粋関数
format_debug_text(s: &Text) -> Text                   // 純粋関数; 引用符付き・エスケープ済み Text
format_display<T: Display>(value: &T) -> Text         // 純粋関数
dbg<T: Debug>(value: T) -> T                          // stderr に出力し、値をそのまま返す
```

`FmtResult` は `Result<(), FormatError>` であり、`Display.fmt` および `Debug.fmt_debug` の正規の戻り値型です。

### モジュール定数と `core.text.prelude` {#module-constants-and-core-text-prelude}

`core/text/mod.vr` で定義されています：

```verum
public const SSO_CAPACITY: Int = 23;                // インライン小文字列のバイト容量
public const MAX_UTF8_BYTES: Int = 4;               // 1 Char あたりの最大 UTF-8 バイト数
public const REPLACEMENT_CHARACTER: Char = '\u{FFFD}';
```

フォーマットや stdout/stderr 出力を多用するファイルでは、`mount core.text.prelude.*;` を用いることで 1 回のマウントで `Text`、`Chars`、`print`、`println`、`eprint`、`eprintln`、`dbg`、`Formatter`、および `FormatSpec` をスコープに取り込めます。

---

## 正規表現 {#regex}

`Regex.new(pattern)` はパターンを一度コンパイルし、`Result<Regex, RegexError>` を返します。パースエラーはパースが停止したバイトオフセットを報告します。複数のテキストを検索したり、同じテキストに複数の操作を適用したりする場合は、`Regex` 値を保持して再利用してください。

| メソッド | 結果 | 意味 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | 一致箇所が存在するかどうか |
| `find(text)` | `Maybe<Text>` | 最初の一致 |
| `find_all(text)` | `List<Text>` | 重複しないすべての一致 |
| `replace(text, replacement)` | `Text` | 最初の一致を置換 |
| `replace_all(text, replacement)` | `Text` | すべての一致を置換 |
| `split(text)` | `List<Text>` | 一致箇所の間のテキスト断片 |
| `captures(text)` | `Maybe<List<Text>>` | 一致全体とそれに続く番号付きキャプチャ |
| `as_str()` | `Text` | 元のパターン |

### エンジン {#engine}

7 つのマッチング操作はすべて、同じコンパイル済みプログラムを借用します。[マッチャは Verum で記述されています](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr)。

マッチャは次の構文をサポートしています。

| 機能 | 備考 |
|---------|-------|
| リテラル、`\.` `\$` `\\` `\n` `\t` `\r` | エスケープされたリテラル |
| `[a-z]`、`[^…]` | 範囲および文字クラス内エスケープ |
| `\d \w \s` / `\D \W \S` | ASCII セマンティクス |
| `.` | `\n` 以外の任意のバイト |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 貪欲（greedy）、グループを含む任意のアトムに適用可能 |
| `(…)` | 位置キャプチャ。グループの量指定子は最後の反復でのキャプチャを使用 |
| `a\|b`（トップレベルおよびグループ内） | 左端優先（leftmost-first）の選択 |
| `^` `$` | アンカー |

マッチャはバックトラッキングを使用します。曖昧な繰り返しを含むパターンでは、入力長に対して指数時間がかかる場合があります。

### 置換構文 {#replacement-syntax}

両方の置換メソッドは、`$0` を一致全体、`$1`、`$2` 以降の番号をキャプチャグループ、`$$` を 1 つのリテラルなドル記号として読み取ります。グループ番号では連続するすべての 10 進数字を消費します。存在しないグループやマッチに関与しなかったグループは空文字列になります。`$x` のように通常のテキストが続くドル記号はそのままリテラルとして残ります。

### キャプチャグループ {#capture-groups}

```verum
mount core.text.regex.Regex;

fn main() {
    let regex = Regex.new("(ab)+").unwrap();
    let groups = regex.captures("xabab").unwrap();
    assert_eq(groups[0], "abab");
    assert_eq(groups[1], "ab");
    assert_eq(regex.replace_all("abxab", "($1)"), "(ab)x(ab)");
}
```

マッチに関与しなかったグループは空文字列になります。

---

## タグ付きリテラル {#tagged-literals}

タグ付き文字列リテラルのためのコンパイル時およびランタイムバリデータです。認識されるタグは以下のとおりです（それぞれ `validate_<tag>(literal_text)` ランタイムチェックにコンパイルされ、`false` の場合はパニックします）。

```verum
json#"{ \"x\": 1 }"                            // → JsonValue
sql#"""SELECT * FROM users WHERE id = ${id}""" // → SqlQuery
html#"""<div>${content}</div>"""               // → Html（デフォルトでエスケープ）
url#"https://example.com/search?q=${q}"        // → Url（URL エンコード）
yaml#"..."   toml#"..."   xml#"..."
rx#"..."     re#"..."     // Regex
```

### ランタイムバリデータ {#runtime-validators}

```verum
public fn validate_json(s: Text) -> Bool   // { } / [ ] / " " で始まる必要がある
public fn validate_sql(s: Text)  -> Bool   // SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH で始まる必要がある（大文字・小文字を区別しない）
public fn validate_uri(s: Text)  -> Bool   // :// を含む必要がある
```

これらのバリデータは**構造的形状**のチェックであり、完全なパーサではありません — 明らかに不正な入力を拒否しますが、構文的な妥当性を保証するものではありません。完全な検証を行うには、専用のパーサ（`json.parse(&t)`、`sql.parse(&t)` など）に値を通してください。

未知のタグは `@meta_macro` を通じてユーザー定義タグとして扱うことができます — [メタプログラミング](/ja/docs/language/meta/overview) を参照してください。

---

## `TextBuilder` {#textbuilder}

繰り返しメモリ割り当てを行わないインクリメンタルなテキスト構築です。単一の伸長可能な `Text` バッファに裏付けられており、1 バイトあたり償却 O(1) で動作します。

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // '\n' を追加

let s = b.build();                       // バッファをクローン（ビルダーは再利用可能）
let s2 = b.into_text();                  // ビルダーを消費
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_byte(b: Byte)
b.push_line(text: &Text)                   // text + '\n' を追加
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // クローン
b.into_text() -> Text                      // 消費
b.clone()     -> TextBuilder
```

`Debug`、`Display`、`Clone`、`Default`、`Length` を実装しています。

---

## 大文字・小文字を区別しないフォールディング比較 {#case-folded-comparison}

ASCII サブセットの大文字・小文字フォールディング — SQLite で文書化されている `NOCASE` 照合順序のセマンティクスに一致します。非 ASCII バイトは変更されずにそのまま通過します。完全な Unicode ケースフォールディング（`CaseFolding.txt`、status = C+S+T）が必要な場合は、`cog.verum.collation-icu` パッケージをオプトインしてください。

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// フォールディング
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello");     // "hello"

// 比較 — メモリ割り当てなし; バイト単位で大文字・小文字を区別しない
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 関数 | 振る舞い |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`。それ以外は恒等変換 |
| `fold_byte_ascii(b)` | Byte バリアント — 呼び出し側で ASCII（`b < 0x80`）を事前検証済み |
| `fold_text_ascii(s)` | 文字列全体の ASCII 小文字化。非 ASCII は変更なし |
| `compare_ascii_nocase(a, b)` | `Ordering` — フォールディング済みバイト列に対する辞書順比較 |
| `equal_ascii_nocase(a, b)` | ブール値での等価判定（早期終了あり） |

`core.database.sqlite.native.l2_record.collation.NOCASE` で使用されており、これはネイティブ SQLite ポートが標準で公開している照合順序です。

---

## 数値テキスト表現 {#numeric-text-representations}

`core.text.numeric` 配下の 5 つのサブモジュール（完全なリファレンスは [`core.text.numeric`](./decimal.md) を参照）：

| モジュール | 型 | 用途 |
|---|---|---|
| `decimal` | `Decimal` *(非公開 `coefficient`、`scale`)* | 固定精度（スケール 0..=18、64 ビット符号付き `Int` 仮数）。PostgreSQL `NUMERIC` コーデック。金融系ワークロード向け。 |
| `bigint` | `BigInt { public sign: Bool, public digits: List<Int> }` | 任意精度符号付き整数（基数 `10^9` チャンク、リトルエンディアン）。 |
| `bigdecimal` | `BigDecimal` *(非公開 `coefficient`、`scale`)* | `BigInt` を仮数とする `Decimal` の兄弟型。スケール上限は 1024。 |
| `rational` | `Rational` *(非公開 `numerator`、`denominator`)* | 正規既約形式（ユークリッドの互除法による GCD）での厳密有理数演算。 |
| `modular` | （フリー関数群） | `gcd`、`lcm`、`ext_gcd`、`mod_pow`、`mod_inverse`、`mod_sqrt`、`is_probable_prime`、`crt`、`crt2` |

`core.text.numeric` 全体の標準プロトコルカバレッジ：

- `Decimal` は `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています。
- `RoundingMode` は `Clone`、`Copy`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。
- `BigInt`、`BigDecimal`、および `Rational` はそれぞれ `Clone`、`Display`、`Debug`、`PartialEq`、`Eq`、および `Ord` を実装しています。
- 5 つのエラー型すべて（`DecimalError`、`BigIntError`、`BigDecimalError`、`RationalError`、`ModularError`）が `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しています。

### `Decimal` {#decimal}

```verum
mount core.text.numeric.decimal.{
    Decimal, DecimalError, RoundingMode, MAX_SCALE,
    HalfEven, HalfUp, HalfDown, Truncate,
    parse_decimal,
};

Decimal.zero()                                  // (0, 0)
Decimal.one()                                   // (1, 0)
Decimal.from_int(n)                             // (n, 0)
Decimal.from_parts(coef, scale) -> Result<Decimal, DecimalError>

d.is_zero()    d.is_negative()    d.is_positive()
d.abs()    d.neg()
d.add(other)  -> Result<Decimal, DecimalError>
d.sub(other)  -> Result<Decimal, DecimalError>
d.mul(other)  -> Result<Decimal, DecimalError>
d.div(other, precision: Int, mode: RoundingMode) -> Result<Decimal, DecimalError>

parse_decimal(text: &Text) -> Result<Decimal, DecimalError>
```

`MAX_SCALE = 18`。`RoundingMode` は `HalfEven | HalfUp | HalfDown | Truncate` です。

`DecimalError` は次のいずれかです：
`ParseEmpty | ParseInvalidChar { byte_offset, byte } | ParseInvalidShape { reason } | ScaleOutOfRange { scale } | Overflow { op } | DivByZero`。

### `BigInt` {#bigint}

```verum
mount core.text.numeric.bigint.{
    BigInt, BigIntError, BIGINT_BASE, BIGINT_DIGITS_PER_CHUNK,
    parse_bigint,
};

BigInt.zero()                          // (sign=false, digits=[])
BigInt.one()                           // (sign=false, digits=[1])
BigInt.from_int(n)

b.is_zero()  b.is_negative()  b.is_positive()
b.is_even()  b.is_odd()
b.abs()  b.neg()
b.add(other)  b.sub(other)  b.mul(other)
b.div_rem(other) -> Result<(BigInt, BigInt), BigIntError>

parse_bigint(text: &Text) -> Result<BigInt, BigIntError>
```

定数：`BIGINT_BASE = 10^9`、`BIGINT_DIGITS_PER_CHUNK = 9`。
乗算は筆算方式 O(N×M)、除算は Knuth のアルゴリズム D を使用します。

### `BigDecimal` {#bigdecimal}

`Decimal` と同じ API サーフェスを持ちますが、仮数に `BigInt` を使用します。`MAX_SCALE_BIG = 1024`。

### `Rational` {#rational}

厳密有理数演算です。常に正規形式（GCD 約分済み）を保ちます。API には `add` / `sub` / `mul` / `div` / `reciprocal` および `parse_rational` が含まれます。

### `modular` {#modular}

`BigInt` 上の数論フリー関数群です：

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // a*x + b*y = g を満たす (g, x, y)
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 実装上の注意 {#implementation-notes}

- **ストレージ**：インタプリタは最大 6 バイトの UTF-8 データを値の中に直接エンコードできます。それより大きい値は記述子とバイトストレージを使用します。ネイティブストレージは別の表現を持ちますが、いずれのレイアウトもポータブルなソースレベル ABI ではありません。
- **UTF-8 デコード。** 失敗時、`from_utf8` は有効なプレフィックスのバイト長を `valid_up_to()` で返す `Utf8Error` を返します。
  `from_utf8_lossy` は不正なシーケンスの極大部分列ごとに 1 つの `U+FFFD` を出力します。たとえば、`E2 82 41` は `�A` にデコードされ、`FF FF` は `��` にデコードされます。公開メソッド `push_byte` は呼び出し側が有効な UTF-8 を維持することを前提としています。任意のバイト列にはバイトコレクションを使用してください。
  [Unicode Standard §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` と `Text`**：`&Text` は借用形式（受け渡しが低コスト）であり、`Text` は所有権付きです。`AsRef<Text>` のようなプロトコルにより、ほとんどの API はどちらでも受け取ることができます。
- **連結コスト**：`s + &t` は新しい `Text` を割り当てます。大量の文字列構築には `TextBuilder` を使用してください。

## 例 — 単語頻度カウンタ {#example-word-frequency-counter}

```verum
fn word_freq(text: &Text) -> Map<Text, Int> {
    let mut freq = Map.new();
    for w in text.split_whitespace() {
        let k = w.to_ascii_lowercase();
        *freq.entry(k).or_insert(0) += 1;
    }
    freq
}
```

## 適合性と既知の制限事項 {#conformance-defects}

`core-tests/text/` スイートが各サブモジュールの契約を検証しています。

| サブモジュール | ステータス | 適合性スイートと現在の注記 |
|---|---|---|
| `text/text` | **partial** | [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) — AOT ユーザーコードにおける `core.text.ParseError` と `core.cli.error.ParseError` のマウントスコープ名解決は引き続き制限があります。 |
| `text/char` | **partial** | [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) — 基本的な Unicode 分類およびエンコードはインタプリタで通過します。軽微な境界ケースの回帰テストは引き続き追跡中です。 |
| `text/case_fold` | **stable** | [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) — ASCII のみのケースフォールディング（SQLite `NOCASE` セマンティクス；非 ASCII バイトは変更されず通過）がインタプリタで通過します。 |
| `text/builder` | **stable** | [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) — インクリメンタルなテキスト構築がインタプリタで通過します。 |
| `text/format` | **stable** | [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) — `&Primitive` フォーマットヘルパーでは明示的なローカル参照外し束縛を使用しています（下記参照）。 |
| `text/regex` | **stable** | [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) — 純粋 Verum 正規表現のコンパイル、検索、キャプチャ、分割、および置換がインタプリタで通過します。 |
| `text/tagged_literals` | **stable** | [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) — JSON、SQL、および URI タグ付きリテラルの構造バリデータがインタプリタで通過します。 |
| `text/numeric/decimal` | **partial** | [core-tests/text/numeric/decimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal) — 算術符号反転および依存演算は部分的です。 |
| `text/numeric/bigint` | **stable** | [core-tests/text/numeric/bigint](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint) — 任意精度整数演算がインタプリタで通過します。 |
| `text/numeric/bigdecimal` | **partial** | [core-tests/text/numeric/bigdecimal](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal) — コンストラクタと符号ガードは通過します。加算と乗算は部分的です。 |
| `text/numeric/rational` | **stable** | [core-tests/text/numeric/rational](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational) — 厳密な既約有理数演算がインタプリタで通過します。 |
| `text/numeric/modular` | **stable** | [core-tests/text/numeric/modular](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular) — GCD、冪剰余／逆元／平方根、素数判定、および CRT がインタプリタで通過します。 |

### 主なコンパイラおよびランタイムの制限事項 {#highest-leverage-open-defects}

2 つのコンパイラレベルの制限事項が `core.text` の利用者に影響します。

| 領域 | 現在の制限事項 |
|---|---|
| AOT のマウントスコープ名解決 | ネイティブ AOT ビルドでは、ユーザーコード内の非修飾 `ParseError` が `core.text.ParseError` と `core.cli.error.ParseError` の間で衝突する場合があります。両方のモジュールをマウントする場合はパスを明示的に修飾してください。 |
| プリミティブに対する参照の自動参照外し | `&Primitive` パラメータに対して値レシーバメソッドを直接呼び出す（`value.to_hex()`）と、参照外しされたスカラー値ではなく参照ビットが渡される場合があります。`core.text.format` は明示的なローカル参照外し束縛でこれを回避しています。 |

#### フォーマット契約 {#formatting-contract}

`public fn f(value: &Primitive)` の形状を持ち、`value` に対して値レシーバ（value-self）メソッドを呼び出す標準ライブラリのフリー関数は、ローカル束縛を介して参照外しを実体化します。

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 新しい Int レジスタへ実体化
    v.to_hex()
}
```

`value.to_hex()` を直接呼び出すと参照外しされた `Int` 値ではなく CBGR 参照レジスタが渡され、`(*value).to_hex()` もインタプリタでは同じディスパッチ形式へ畳み込まれます。`let v: Int = *value;` として実体化することでスカラー値が正しく渡されます（`float_to_exp(*value, 6, false)` を用いる `format_lower_exp` および `format_upper_exp` と同じパターンです）。

#### プリミティブメソッドディスパッチ契約 {#architectural-rule-pinned-by-the-b-close}

基盤となる NaN ボクシングされたランタイム種別を共有するプリミティブ型（`Char → Int`、`Byte → Int`、`Float32 → Float`）では、動的メソッドディスパッチがレシーバのランタイム種別をキーにするため、通常のユーザーメソッド呼び出し箇所（`ch.encode_utf8(...)` など）で `@intrinsic("...")` ローワリングが発動しない `&mut` 引数メソッドについて、明示的なメソッドディスパッチハンドラが必要になります。

## 関連項目 {#see-also}

- [`base`](/ja/docs/stdlib/base) — `Display`、`Debug`、`FromStr`、`ToString` プロトコル。
- [`io`](/ja/docs/stdlib/io) — ストリーミングテキスト I/O のための `Read` / `Write`。
- [`collections`](/ja/docs/stdlib/collections) — `Map<Text, V>`、`Set<Text>`。
- [言語 → 篩型](/ja/docs/language/refinement-types) — 例：`Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`。
