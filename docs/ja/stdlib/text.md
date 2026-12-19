---
sidebar_position: 3
title: "text（テキスト）"
description: Text、Char、フォーマット文字列、正規表現、タグ付きリテラル、大文字・小文字の折りたたみ、TextBuilder、数値テキスト表現。
status: partial
status_detail: "Text および文字 API は、インタプリタおよびネイティブでのカバレッジが部分的です。カバーされているモジュール管理対象には、コアテキスト、文字、大文字・小文字の折りたたみ、ビルダー、フォーマット、正規表現、タグ付きリテラル、バイト列、コピーオンライト、およびストレージが含まれます。数値フォーマットおよびプロセス共有回帰ケースには制限が残っています。範囲外のスライス呼び出しは、宣言された境界契約を強制する代わりに暗黙的にクランプされます。「スライス」セクションを参照してください。"
status_defects:
  - area: "テキスト"
    summary: "2 つのピン留めが残っており、どちらも複数のテストが 1 つのプロセスを共有する場合にのみ発生します。Less を返す比較を通じたソートと、フォーマット済み文字列を構築する fold です。いずれも単体プログラムでは再現しません。"
  - area: "文字"
    summary: "大文字・小文字を区別しない ASCII 比較と、1 つの一般カテゴリ分類について、2 つのプローブが保持されています。"
  - area: "数値"
    summary: "`decimal` はツリー内で最も弱いモジュールです。整数レシーバに対する負号演算がディスパッチされず、その下流の失敗はそれに起因します。`bigint` は完了しています。"
locale: "ja"
canonicalId: "stdlib/text"
canonicalSha256: "1403ba6c408636d6"
slug: "/ja/docs/stdlib/text"
---

# `core.text` — UTF-8 テキスト、Char、フォーマット、正規表現 {#core-text-utf-8-text-char-formatting-regex}

> **ステータスの凡例。** [標準ライブラリステータスバッジシステム](/ja/docs/stdlib/overview#stdlib-status-badge-system)を参照してください。
>
> `Text` レシーバは標準ライブラリ内で `Int` の次に最もよく使われる型であるため、`Text` の欠陥は広範囲に波及します。`core-tests/text/` にある適合性スイートは、すべての公開 API の振る舞いを `@test` で、すべての代数的法則を `@property`／網羅的スイープで、すべての標準ライブラリ横断統合を `@test` で、そしてすべてのアクティブな欠陥を `@ignore` 付きの回帰テストでピン留めしています。欠陥が解消されたときは、`@ignore` を削除すれば即座にテストがグリーンになるはずです。

`Text` は Verum の文字列型です。UTF-8 エンコードで、`&mut` を通じてインプレースでミュータブルであり、短い値にはスモールストリングストレージを使用します。ソース上のフィールドは `{ptr: &unsafe Byte, len: Int, cap: Int}` です。ランタイムはストレージの所有権も追跡します。キャパシティだけではアロケータを特定したりバッファを解放したりすることはできません。これらのフィールドはポータブルな外部 ABI を定義するものではありません。

| ファイル | 内容 | ステータス |
|---|---|---|
| [`text.vr`](#text) | `Text` と 100 以上のメソッド API 群 | **partial** — [core-tests/text/text](https://github.com/verum-lang/verum/tree/main/core-tests/text/text) |
| [`char.vr`](#char) | `Char` と分類、変換、`CharPattern`、`GeneralCategory` | **partial** — [core-tests/text/char](https://github.com/verum-lang/verum/tree/main/core-tests/text/char) |
| [`format.vr`](#formatting-write) | `Formatter`、`FormatSpec`、`Alignment`、`Sign`、`DebugStruct`/`Tuple`/`List`/`Map`、`Write`、`print`/`println`/`eprint`/`eprintln`、`dbg`、`format_display`、`format_debug` | **stable** — [core-tests/text/format](https://github.com/verum-lang/verum/tree/main/core-tests/text/format) |
| [`regex.vr`](#regex) | `Regex`、`RegexError` — 純粋 Verum エンジン（`regex_engine.vr`）上の 7 つの操作、ティア非依存 | **stable** — [core-tests/text/regex](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex) |
| [`tagged_literals.vr`](#tagged-literals) | `validate_json` / `validate_sql` / `validate_uri` ランタイムバリデータ | **stable** — [core-tests/text/tagged_literals](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals) |
| [`case_fold.vr`](#case-folded-comparison) | `fold_char_ascii` / `fold_byte_ascii` / `fold_text_ascii` / `compare_ascii_nocase` / `equal_ascii_nocase`（SQLite NOCASE） | **stable** — [core-tests/text/case_fold](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold) |
| [`builder.vr`](#textbuilder) | `TextBuilder` — 段階的な文字列構築 | **stable** — [core-tests/text/builder](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder) |
| [`numeric/`](#numeric-text-representations) | `Decimal`、`BigInt`、`BigDecimal`、`Rational`、`Modular` | **unverified** — [core-tests/text/numeric](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric) |

ステータス用語は `core-tests/` で使われているものと同じです。上記の行には適合性フォルダへのリンクが含まれていないため、他の標準ライブラリページとは異なり、ここではスイート自身の記録と照合することはできません。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての条件に加えて、適合性インベントリが最高評価のために定めるカバレッジ基準（プロパティテストによる代数的法則のピン留め、標準ライブラリ横断統合の検証、およびモジュールの監査指摘事項の着地またはルーティング）を満たしています。**stable** モジュールはそれらが着地したときに **complete** へ昇格します。この 2 つは同義ではありません。 |
| **stable** | すべての公開メソッドが適合性テスト済みです。代数的法則は網羅的または大規模ドメインのプロパティテストでピン留めされています。標準ライブラリ横断統合が検証済みです。すべてのテストでインタプリタと AOT が一致します。本番環境で安全に依存できます。 |
| **partial** | 公開 API の一部が適合性テスト済みで安定しています。残りは `regression_test.vr` において、カバレッジをブロックしている特定の欠陥をピン留めする `@ignore` 付きテストで検証されています。無視されていない API サーフェスは安全です。それ以外はモジュールごとの「未解決の欠陥」に記載されています。 |
| **regression-only** | モジュールが上流の標準ライブラリ／言語レベルの欠陥によってブロックされています。公開 API テストはまだパスしておらず、バグの形状を固定するための `@ignore` 付き回帰テストのみが存在します。昇格するまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンスのドキュメントが権威ある情報源ですが、モジュールはまだ `core-tests/` 適合性スイートを通過していません。現在のページはソースに基づくベストエフォートのスナップショットであり、ランタイムの振る舞いと乖離している可能性があります。 |
| **unverified** | このモジュールに対して適合性スイートが実行されていないため、その行の内容はいずれも実測値ではありません。**undocumented** とは異なり、モジュールは `core-tests/` にルーティング済みですが、実行を要求するようになった生存チェック以降、結果が記録されていません。 |

`Text` は以下を実装します：`Clone`、`Drop`、`Eq`、`Ord`、`Hash`、`Default`、`Length`、`Debug`、`Display`、`AsRef<[Byte]>`、`Add`、`Add<&Text>`、`AddAssign<Text>`、`AddAssign<&Text>`、`From<&str>`、`From<Char>`、`FromStr`（および `Text` 経由のすべてのプリミティブ型に対する `FromStr`）、`FromIterator<Char>`、`Extend<Char>`、`Extend<Text>`。

---

## `Text` {#text}

### 生成 {#construction}

```verum
let s: Text = "hello";                 // 静的リテラル (cap = 0)
let s2 = Text.new();                   // 空
let s3 = Text.with_capacity(64);       // 事前確保; len() == 0
let s4 = Text.try_with_capacity(1024); // 失敗可能な対応版
let s5 = Text.from_utf8(bytes)?;       // Result<Text, Utf8Error>
let s5a = Text.from_bytes(bytes)?;     // from_utf8 のエイリアス（互換エイリアス）
let s6 = Text.from_utf8_lossy(bytes);  // 不正な UTF-8 を U+FFFD に置換
let s7 = Text.from_utf16(units)?;      // Result<Text, Utf16Error>
let s8 = Text.from_utf16_lossy(units); // 不対サロゲートを U+FFFD に置換
let s9 = Text.from_char('A');          // 1 文字の Text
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

`len()` は埋め込まれた NUL バイトを含む初期化済み UTF-8 バイト数を数えます。`char_count()` は Unicode スカラー値を数えます。`as_bytes()` は初期化済みバイト列を借用します。予備のキャパシティと末尾の NUL 終端文字はそのビューには含まれません。

#### キャパシティの追跡 {#capacity-tracking}

`capacity()` は現在のストレージが保持できるバイト数です。固定テキスト値は自身のバイト長を報告します。`Text.with_capacity(n)` は、`n` が正のとき少なくとも `n` バイト分の領域を持つ空テキストを生成します。非正の要求ではキャパシティ 0 の空テキストが生成されます。

予約されたキャパシティを超えて追記すると、同じテキスト値が拡張されます。たとえば、`Text.with_capacity(1)` に `a` と `b` のバイトをプッシュすると、値は `"ab"` に等しくなり、バイト長は 2 になります。

`Text.try_with_capacity(n)` はメモリ割り当ての失敗を `AllocError` で報告します。終端文字を追加するとオーバーフローする場合は、割り当ての前に `AllocError.CapacityOverflow { requested: n }` を返します。`Text.with_capacity(n)` はメモリ割り当て失敗時にパニックします。

所有コピーは初期化済みバイト列を保持します。予備のキャパシティは特定のバッファに属します。コピー側でさらにバイト数を収容する領域が必要な場合は `reserve` を使用してください。

ネイティブでのコピーは生存している有効な `Text` レコードとバッキングバッファを前提としており、任意のアンセーフポインタを検証しません。所有ローカル変数とパラメータは、割り当て操作によって提供されるストレージ所有権を伴う型付きクリーンアップを使用します。所有ローカル変数およびレコードフィールドへの代入は以前のストレージを解放しますが、プールされたリテラルバイト列は共有されたままになります。すべてのコンテナおよび例外終了にわたる完全な回収はまだ未検証です。[所有値のコピー](../language/references.md#copying-owned-values)を参照してください。

### インデックスアクセス（バイト単位および文字単位） {#indexing-byte-and-char-based}

```verum
s.byte_at(i)         -> Maybe<Byte>            // 生バイト
s.char_at(byte_idx)  -> Maybe<Char>            // byte_idx から始まる文字
s.nth_char(n)        -> Maybe<Char>            // n 番目の Unicode スカラー
s.byte_index_of_char(n) -> Maybe<Int>          // n 番目の文字のバイトオフセット
s.is_char_boundary(idx) -> Bool                // 安全なバイト分割点
```

`Text` は文字インデックスでは**アクセスできません** — UTF-8 上で `s[i]` は曖昧になるため、意図的に提供されていません。

### イテレーション {#iteration}

```verum
s.chars()         -> Chars         // Iterator<Char>
s.bytes()         -> ByteIter      // Iterator<Byte>
s.char_indices()  -> CharIndices   // Iterator<(Int, Char)>
s.lines()         -> Lines         // Iterator<Text> ('\n' で分割)
s.matches(pat)    -> TextMatches       // Iterator<Text>       — 下記参照
s.match_indices(pat) -> TextMatchIndices  // Iterator<(Int, Text)> — 下記参照
s.to_chars()     -> List<Char>     // リストへの収集ショートカット（実体化）
```

このリストには、ソース順に各 Unicode スカラー値ごとに 1 つの要素が含まれます。たとえば、`"Aλ🙂".to_chars()` は `['A', 'λ', '🙂']` を返します。空テキストでは空リストが生成されます。

:::danger{title="Tier 0 で `matches` と `match_indices` が空を返す"}
確認済みであり、クラッシュではなく誤った結果を返します。

```verum
let hay = "abcabcabc";
hay.find(&"bc")                    // Some(1)
hay.contains(&"bc")                // true
for _ in hay.matches(&"bc") { … }  // 0 回実行される
```

イテレータを手動で駆動すると、最初の `next()` ですでに `Maybe.None` を返しますが、その本体が実行する 2 つのステップ（`slice` の後に `find`）は、同じプログラム内の呼び出し箇所で直接書いた場合には両方とも成功します。そのため、出現回数を数える呼び出し元は 0 を得てそのまま処理を続行してしまいます。

修正されるまでは、ループ内で `find` を使い、各ヒットの後ろへ進める方法を使用してください。
:::

`lines`、`matches`、および `match_indices` は `&Text` ではなく所有 `Text` を返します — `Lines.next` は `Maybe<Text>` を返します。各行が新しく割り当てられるため、大きなファイルを行に分割するとファイル全体分のコストがもう一度かかります。レシーバは `&self` であり、イテレータの生存期間中借用されたままになりますが、各要素（アイテム）は所有されます。

これら 4 種類のイテレータ型はすべて `Iterator`、`IntoIterator`、および `FusedIterator` を実装しています。

### スライス {#slicing}

```verum
s.slice(start_byte, end_byte) -> Text          // バイト範囲
s.substring(start_char, end_char) -> Text      // 文字範囲
s.split_at(mid: Int) -> (Text, Text)           // バイト分割
```

:::warning

**既知の制限:** `slice` はインタプリタ実行時に自身の境界契約を強制しません。宣言された本体では `assert(end >= start && end <= len, "slice end out of bounds")` とアサートしていますが、インタプリタは代わりに暗黙的にクランプします。

```verum
fn main() {
    let s: Text = "hello";
    print(f"1..3  -> {s.slice(1, 3)}");
    print(f"1..99 -> {s.slice(1, 99)}");
    print(f"9..99 -> {s.slice(9, 99)}");
    print(f"3..1  -> {s.slice(3, 1)}");
}
```

```text
1..3  -> el
1..99 -> ello
9..99 ->
3..1  ->
```

後ろの 3 つはすべて範囲外ですが、いずれもエラーを出しません。ミスを検出するためにアサートに頼るのではなく、ご自身で `s.len()` に対してインデックスを確認してください。期待される失敗モードはパニックではなく、要求より短いスライスが黙って返されることです。

:::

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
s.is_blank() -> Bool                   // 空、または空白文字のみ
s.is_uppercase() -> Bool
s.is_lowercase() -> Bool
```

### 検索 {#searching}

```verum
s.find(needle: &Text) -> Maybe<Int>            // 最初のバイトインデックス (KMP)
s.rfind(needle: &Text) -> Maybe<Int>           // 最後のバイトインデックス
s.find_char(ch: Char) -> Maybe<Int>            // 文字の最初のバイト位置
s.index_of(needle: &Text) -> Maybe<Int>        // find のエイリアス
s.index_of_any(chars: &List<Char>) -> Maybe<Int>
s.count(needle: &Text) -> Int                  // 重複なしの出現回数
s.count_matches(pattern: &Text) -> Int         // count のエイリアス
```

### 分割 {#splitting}

```verum
s.split(sep: &Text) -> List<Text>
s.splitn(n: Int, sep: &Text) -> List<Text>
s.rsplit(sep: &Text) -> List<Text>        // 末尾側から順に分割したパーツ
s.rsplitn(n: Int, sep: &Text) -> List<Text> // 末尾側から順; 分割されない残余が最後の要素
s.split_whitespace() -> List<Text>
s.split_ascii_whitespace() -> List<Text>
s.split_inclusive(sep: &Text) -> List<Text>    // 区切り文字を保持
s.split_once(sep: &Text) -> Maybe<(Text, Text)>
s.rsplit_once(sep: &Text) -> Maybe<(Text, Text)>
s.words() -> List<Text>                        // split_whitespace のエイリアス
s.lines() -> Lines
```

> **`rsplit` の順序契約。**
> `"a,b,c".rsplit(",")` → `["c", "b", "a"]`、および `"a,b,c,d".rsplitn(2, ",")` → `["d", "a,b,c"]` となり、業界標準の末尾優先（rightmost-first）順に従います。`core-tests/text/text/regression_test.vr::regression_z_rsplit*` によってピン留めされています。

### トリムとストリップ {#trimming-stripping}

```verum
s.trim() -> Text
s.trim_start() -> Text
s.trim_end() -> Text
s.trim_matches(pattern: &Text) -> Text
s.trim_start_matches(pattern: &Text) -> Text
s.trim_end_matches(pattern: &Text) -> Text
s.strip_prefix(prefix: &Text) -> Maybe<Text>   // 一致時は Some(rest)、それ以外は None
s.strip_suffix(suffix: &Text) -> Maybe<Text>
s.remove_prefix(prefix: &Text) -> Text         // 一致時は rest、それ以外は self
s.remove_suffix(suffix: &Text) -> Text
```

### 大文字・小文字変換 {#case-conversion}

```verum
s.to_uppercase() -> Text                       // 完全 Unicode 対応
s.to_lowercase() -> Text
s.to_upper() -> Text                           // エイリアス
s.to_lower() -> Text
s.to_ascii_uppercase() -> Text                 // より高速; ASCII のみ
s.to_ascii_lowercase() -> Text
s.capitalize() -> Text                         // 最初の文字を大文字化
s.to_title_case() -> Text                      // すべての単語を大文字化
s.swapcase() -> Text                           // 大文字↔小文字を入れ替え
s.eq_ignore_case(other: &Text) -> Bool

s.make_ascii_uppercase()                       // インプレース, &mut self
s.make_ascii_lowercase()
```

> **インプレースの大文字・小文字変換。** `make_ascii_*` は再構築して代入する形式（`*self = self.to_ascii_*()`）で実装されており、あらゆる `Text` 表現形式（SSO インライン値、静的リテラル、ヒープレコード）に対して正しく動作します。カバレッジは `regression_z_make_ascii_*`（表現クラスごとに 1 つのガード）を通じて各表現を区別しています。

### 置換 {#replacement}

`Text.replace` は左から右へ検索し、各一致の後ろへスキップして進みます。たとえば、`"ababa".replace(&"aba", &"X")` は `"Xba"` を返します。空のパターンは入力をそのまま保持します。置換後テキストのサイズをアロケータが拒否した場合、呼び出しはメモリ割り当てパニックを発生させます。

```verum
s.replace(pattern: &Text, replacement: &Text) -> Text       // すべての一致
s.replacen(pattern: &Text, replacement: &Text, count: Int) -> Text
s.replace_range(start: Int, end: Int, replacement: &Text)   // &mut self
s.remove_matches(pattern: &Text)                            // &mut self
```

### ミューテーション（`&mut self`） {#mutation-mut-self}

| | |
|---|---|
| `s.push(ch: Char)` |  |
| `s.push_int(n: Int)` | 符号付き 10 進数字を現在のバッファに追記します。 |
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

### パディングと中央寄せ {#padding-centering}

`pad_left`、`pad_right`、および `pad_center` は幅を Unicode スカラー値単位で計測します。各パディング位置は完全な 1 つの `Char` を保持します。`é7` を幅 4 になるよう左側から `界` でパディングすると `界界é7` になります。

```verum
s.pad_left(width: Int, fill: Char) -> Text     // 右寄せ、左側を埋める
s.pad_right(width: Int, fill: Char) -> Text    // 左寄せ、右側を埋める
s.pad_start(width: Int, fill: Char) -> Text    // pad_left のエイリアス
s.pad_end(width: Int, fill: Char) -> Text      // pad_right のエイリアス
s.center(width: Int, fill: Char) -> Text
s.zfill(width: Int) -> Text                    // 数値的にゼロ埋め
s.expand_tabs(tab_size: Int) -> Text           // '\t' → tab_size 個のスペース
```

### 連結 / 結合 / 反復 / 反転 {#concat-join-repeat-reverse}

```verum
s.concat(other: &Text) -> Text
Text.join(parts: &[Text], sep: &Text) -> Text
s.repeat(n: Int) -> Text
s.reverse() -> Text                            // Unicode スカラー単位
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

s.into_bytes() -> List<Byte>                   // 所有権を消費
s.encode_utf16() -> List<Int>
```

`parse_float()` は、オプションの小数点と指数部を持つ完全な符号付き 10 進数を受け付けます。最も近い binary64 値に丸められ、ちょうど中間点では偶数の仮数が選ばれます。たとえば、`"0.75"` は厳密に表現され、`"5e-324"` は最小の正の非正規化数に丸められます。オーバーフローしきい値を超える値は符号付き無限大に丸められます。

`to_float()` は先頭の空白の後ろにある 10 進数プレフィックスを読み取ります。たとえば、`"  +.75tail".to_float()` は `0.75` を返します。同じ入力は `parse_float()` では `ParseError` になります。

`FromStr` はすべてのプリミティブ型に対して実装されています：`Int`、`Int8`、`Int16`、`Int32`、`Int64`、`Int128`、`UInt8`、`UInt16`、`UInt32`、`UInt64`、`UInt128`、`ISize`、`USize`、`Float`、`Float32`、`Float64`、`Bool`、および `Text` 自身。

### 構築（段階的） {#building-incremental}

```verum
let mut s = Text.with_capacity(128);
s.push_str(&"hello ");
s.push('w');
s.push_str(&"orld");
s += "!";                                      // AddAssign 経由

// 大量の連結には TextBuilder を推奨（下記参照）
```

### 落とし穴 {#pitfalls}

- **バイトインデックス ≠ 文字インデックス** — `s.find("…") -> Maybe<Int>` はバイトオフセットを返します。文字オフセットでスライスするには `byte_index_of_char` または `char_indices()` が必要です。
- **リテラルストレージは共有される** — `truncate` はリテラルをバッキングとする値を短縮する前に所有ストレージを作成します。UTF-8 文字境界を保持し、負の長さを拒否します。`clear` も同じ切り詰め操作を使用します。
- **ミュータブルな `Text` に対する挿入／ポップは `&mut Char` 参照外しを呼び出す** — アクティブな欠陥クラスについては `core-tests/text/char/audit.md §A` を参照してください。

### エラー型 {#error-types}

```verum
public type Utf8Error  is { valid_up_to: Int };       // Display, Debug, Eq を実装
public type Utf16Error is { index: Int };             // Display, Debug, Eq を実装
public type ParseError is { message: Text };          // Display, Debug, Eq を実装
```

---

## `Char` {#char}

`Char` は Unicode スカラー値（サロゲートを除く `U+10FFFF` まで）です。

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
c.to_uppercase()             c.to_lowercase()                   // 完全 Unicode 対応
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
c.encode_utf8(buf: &mut [Byte]) -> Int      // 書き込まれたバイト数を返す
c.encode_utf16(buf: &mut [Int])  -> Int     // 書き込まれたコード単位数を返す
```

### Unicode カテゴリ {#unicode-categories}

```verum
c.general_category() -> GeneralCategory
c.escape_debug() -> Text
c.escape_unicode() -> Text
c.escape_default() -> Text
```

### `GeneralCategory` {#generalcategory}

`Char.general_category()` は Unicode 17.0 で定義された 30 個のカテゴリのいずれかを返します。たとえば、`'ǅ'` はタイトルケース文字（`GeneralCategory.Lt`）、`'Ⅻ'` は文字数字（`GeneralCategory.Nl`）です。`Cs` カテゴリはサロゲートコードポイントを表し、有効な `Char` 値の範囲外です。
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

グループ述語：`is_letter()`、`is_mark()`、`is_number()`、`is_punctuation()`、`is_symbol()`、`is_separator()`、`is_other()`。`Debug` を実装しています。

### `CharPattern` — 述語トレイト {#charpattern-predicate-trait}

`CharPattern` は、`Char`（自身に一致）、`fn(Char) -> Bool`（任意の述語）、`AnyChar`（`char_any_of(&[c1, c2, ...])` から構築）、および `CharRange`（`char_range(start, end)` から構築）によって実装されます。

```verum
type AnyChar is { chars: &[Char] };
type CharRange is { start: Char, end: Char };

public fn char_any_of(chars: &[Char]) -> AnyChar;
public fn any_of(chars: &[Char]) -> AnyChar;        // エイリアス
public fn char_range(start: Char, end: Char) -> CharRange;

pattern.matches(c: Char) -> Bool

// Text.trim_matches, Text.split などで使用
s.trim_matches(char_any_of(&[' ', '\t', '\n']))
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

### フォーマット指定子の文法 {#format-specifier-grammar}

```
[fill][align][sign][#][0][width][.precision][type]
```

| フィールド | 値 |
|---|---|
| `fill` | 任意の文字（デフォルト: スペース） |
| `align` | `<` 左寄せ、`>` 右寄せ、`^` 中央寄せ |
| `sign` | `+` 常に表示、`-` 負数のみ（デフォルト）、スペース（正数の先頭にスペース） |
| `#` | 代替形式（16 進数の `0x`、2 進数の `0b` など） |
| `0` | 数値をゼロ埋め |
| `width` | 整数、または次の引数から読み取る `*` |
| `precision` | 整数; 浮動小数点数の桁数／文字列の切り詰め長を制御 |
| `type` | `?` Debug、`x`/`X` 16 進数、`o` 8 進数、`b` 2 進数、`e`/`E` 指数表記、`%` パーセント |

### 例 {#examples}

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

## フォーマットと `Write` {#formatting-write}

### `Write` プロトコル {#write-protocol}

フォーマットの出力先を表します。

```verum
public type Write is protocol {
    fn write(&mut self, bytes: &[Byte]) -> IoResult<Int>;
    fn write_str(&mut self, s: &Text)   -> IoResult<()>;       // デフォルト実装
    fn write_char(&mut self, c: Char)   -> IoResult<()>;       // デフォルト実装
    fn flush(&mut self)                 -> IoResult<()>;
};
```

### `WriteError` と `WriteErrorKind` {#writeerror-writeerrorkind}

```verum
public type WriteError      is { kind: WriteErrorKind };
public type WriteErrorKind  is Io | BufferFull | Encoding;

WriteError.io()           -> WriteError
WriteError.buffer_full()  -> WriteError
```

`WriteErrorKind` は `Eq`、`Display`、`Debug` を実装します。`WriteError` は `Eq`、`Display`、`Debug` を実装します。

### `TextAlignment` / `Sign` {#textalignment-sign}

```verum
public type TextAlignment is Left | Center | Right;       // デフォルト Left
public type Sign is Minus | Plus | Space;                 // デフォルト Minus
```

### `FormatSpec` {#formatspec}

```verum
public type FormatSpec is {
    fill: Char,
    align: TextAlignment,
    sign: Sign,
    width: Maybe<Int>,
    precision: Maybe<Int>,
    alternate: Bool,
    format_type: Maybe<Char>,
};
```

| 操作 | 結果 |
|---|---|
| `FormatSpec.new()`、`FormatSpec.default()` | 左寄せ、スペース埋め、負数のみマイナス符号、10 進整数出力。 |
| `spec.with_width(w)` | 最小フィールド幅を設定します。 |
| `spec.with_precision(p)` | 精度を設定します。 |
| `spec.with_align(a)` | 左寄せ、右寄せ、または中央寄せを選択します。 |
| `spec.with_fill(c)` | パディング文字を選択します。 |
| `spec.zero_padded()` | 右寄せとゼロ埋めを選択します。 |
| `spec.with_type(t)` | `'b'`、`'o'`、`'x'`、または `'X'` で整数の基数を選択します。 |
| `spec.alternate_form()` | ゼロの場合でも基数プレフィックスを含めます。 |

各ビルダーは更新された指定子を返します。たとえば、`FormatSpec.new().with_type('x').alternate_form()` を使用するフォーマッタは、ゼロに対して `0x0`、`Int.MIN` に対して `-0x8000000000000000` を出力します。

### `Formatter` / `TextFormatter` {#formatter-textformatter}

すべての `Display` / `Debug` 実装におけるレシーバです。`Write` を実装します。

```verum
implement Display for Point {
    fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
        f.write_str(&f"({self.x}, {self.y})")
    }
}

```

### デバッグヘルパー {#debug-helpers}

ビルダーはフォーマットが完了するまで出力先を借用します。構造体やタプルには `field`、リストやマップには `entry` を使用し、表現を書き出すために `finish()` を呼び出します。メンバーの順序は値を追加した順序になります。

| ビルダー | メンバー | 出力例 |
|---|---|---|
| `DebugStruct` | ラベル付きフィールド | `Rect { x: 12, y: 7 }` |
| `DebugTuple` | 位置指定フィールド | `Pair(12, 7)` |
| `DebugList` | 値 | `[start, a, bc]` |
| `DebugMap` | キーと値のペア | `{left: 1, right: 2}` |

たとえば、ミュータブルなタプルビルダーを受け取り、両方の座標をそれぞれの `Debug` 実装を通じてフォーマットする関数を記述できます。

```verum
mount core.base.protocols.{Formatter, FormatError};
mount core.text.format.DebugTuple;

fn pair_fields(fields: &mut DebugTuple, first: &Int, second: &Int) -> Result<(), FormatError> {
    fields.field(first).field(second).finish()
}
```

`let mut fields = out.debug_tuple("Pair")` でビルダーを作成し、`&mut fields` と 2 つの座標を `pair_fields` に渡します。

`DebugList.entries` はアイテムが `Debug` を実装する `Iterator` を受け取ります。マップビルダーは値より先に各キーをフォーマットします。あるメンバーが `FormatError` を返すと、ビルダーはそのエラーを保持して後続のメンバーをスキップし、`finish()` からそのエラーを返します。出力先はそれ以前のテキストを保持します。成功した場合、出力先のフォーマッタは書き込む各コンポーネントに現在のフォーマット指定子を適用します。

### 出力関数（`[IO]` が必要） {#print-functions-require-io}

```verum
print(s: &Text)
println(s: &Text)
println_empty()
eprint(s: &Text)
eprintln(s: &Text)

format_debug<T: Debug>(value: &T) -> Text             // 純粋関数
format_display<T: Display>(value: &T) -> Text         // 純粋関数
dbg<T: Debug>(value: T) -> T                          // stderr に出力し、値をそのまま返す
```

`FormatResult` は `Result<(), FormatError>` であり、`Display.fmt` と `Debug.fmt_debug` の正規の戻り値型です。

---

## 正規表現 {#regex}

`Regex.new(pattern)` はパターンを一度だけコンパイルします。戻り値は `Result<Regex, RegexError>` です。パースエラーはパースが停止したバイトオフセットを報告します。複数のテキストを検索したり、同じテキストに複数の操作を適用したりするには、`Regex` 値を保持してください。

| メソッド | 結果 | 意味 |
|--------|--------|---------|
| `is_match(text)` | `Bool` | マッチが存在するかどうか |
| `find(text)` | `Maybe<Text>` | 最初のマッチ |
| `find_all(text)` | `List<Text>` | 重複しないすべてのマッチ |
| `replace(text, replacement)` | `Text` | 最初のマッチを置換 |
| `replace_all(text, replacement)` | `Text` | すべてのマッチを置換 |
| `split(text)` | `List<Text>` | マッチ間のテキスト断片 |
| `captures(text)` | `Maybe<List<Text>>` | マッチ全体とそれに続く番号付きキャプチャ |
| `as_str()` | `Text` | 元のパターン |

### エンジン {#engine}

7 つのマッチング操作はすべて、同じコンパイル済みプログラムを借用します。[マッチャーは Verum で記述されています](https://github.com/verum-lang/verum/blob/main/core/text/regex_engine.vr)。

マッチャーは以下の構文要素をサポートしています。

| 機能 | 備考 |
|---------|-------|
| リテラル、`\.` `\$` `\\` `\n` `\t` `\r` | エスケープされたリテラル |
| `[a-z]`、`[^…]` | 範囲 + クラス内エスケープ |
| `\d \w \s` / `\D \W \S` | ASCII セマンティクス (v1) |
| `.` | `\n` を除く任意のバイト |
| `*` `+` `?` `{m}` `{m,}` `{m,n}` | 貪欲（greedy）、グループを含む任意のアトムに適用可能 |
| `(…)` | 位置キャプチャ; グループ量指定子は最後の反復をキャプチャ |
| `a\|b`（トップレベルおよびグループ内） | 左端優先（leftmost-first）の選択 |
| `^` `$` | アンカー |

マッチャーはバックトラッキングを使用します。曖昧な反復は入力長に対して指数時間がかかる場合があります。

### 置換構文 {#replacement-syntax}

どちらの置換メソッドも、`$0` をマッチ全体、`$1`、`$2` 以降の番号をキャプチャグループ、`$$` を 1 つのリテラルドル記号として解釈します。グループ番号では連続する 10 進数字をすべて消費します。存在しないグループやマッチに参加しなかったグループは空文字列になります。`$x` のように通常のテキストが続くドル記号はそのままリテラルとして残ります。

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

マッチに参加しなかったグループは空文字列になります。

---

## タグ付きリテラル {#tagged-literals}

タグ付き文字列リテラルのためのコンパイル時およびランタイムバリデータです。認識されるタグは以下の通りです（それぞれ `validate_<tag>(literal_text)` のランタイムチェックにコンパイルされ、`false` の場合はパニックします）。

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
public fn validate_sql(s: Text)  -> Bool   // SELECT/INSERT/UPDATE/DELETE/CREATE/DROP/ALTER/WITH（大文字・小文字不問）で始まる必要がある
public fn validate_uri(s: Text)  -> Bool   // :// を含む必要がある
```

これらのバリデータは**構造的な形状**のチェックであり、完全なパーサではありません — 明らかに不正な形式の入力は拒否しますが、構文的な妥当性を保証するものではありません。完全な検証を行うには、専用パーサ（`json.parse(&t)`、`sql.parse(&t)` など）に値を渡してください。

未知のタグは `@meta_macro` を通じてユーザー定義が可能になります — [メタプログラミング](/ja/docs/language/meta/overview)を参照してください。

---

## `TextBuilder` {#textbuilder}

繰り返しのメモリ割り当てを行わずに段階的にテキストを構築します。単一の伸長可能な `Text` バッファをバックエンドに持ち、1 バイトあたり償却 O(1) で動作します。

```verum
let mut b = TextBuilder.new();
b.push(&"hello ");
b.push_char('w');
b.push(&"orld");
b.push_line(&"!");                       // '\n' を追記

let s = b.build();                       // バッファを複製（ビルダーは再利用可能）
let s2 = b.into_text();                  // ビルダーを消費
```

### API {#api}

```verum
TextBuilder.new()                          -> TextBuilder
TextBuilder.with_capacity(cap: Int)        -> TextBuilder
TextBuilder.default()                      -> TextBuilder

b.push(text: &Text)                        // &mut self
b.push_char(ch: Char)
b.push_line(text: &Text)                   // text + '\n' を追記
b.clear()
b.len()       -> Int
b.is_empty()  -> Bool
b.build()     -> Text                      // クローン
b.into_text() -> Text                      // 消費
b.clone()     -> TextBuilder
```

`Debug`、`Display`、`Clone`、`Default`、`Length` を実装します。

---

## 大文字・小文字を区別しない比較 {#case-folded-comparison}

ASCII サブセットの大文字・小文字の折りたたみ（case folding）です — SQLite の文書化された `NOCASE` 照合順序セマンティクスと一致します。非 ASCII バイトは変更されずにそのまま通過します。完全な Unicode 大文字・小文字の折りたたみ（`CaseFolding.txt`、ステータス = C+S+T）には、`cog.verum.collation-icu` パッケージをオプトインしてください。

```verum
mount core.text.case_fold.{
    fold_char_ascii, fold_byte_ascii, fold_text_ascii,
    compare_ascii_nocase, equal_ascii_nocase,
};

// 折りたたみ
let lower: Char = fold_char_ascii('A'.into());          // 'a'
let lb: Byte    = fold_byte_ascii(0x41 as Byte);        // 0x61
let ls: Text    = fold_text_ascii(&"Hello".into());     // "hello"

// 比較 — メモリ割り当てなし; バイト単位で大文字・小文字を区別しない
let cmp: Ordering = compare_ascii_nocase(&a, &b);
let eq:  Bool     = equal_ascii_nocase(&a, &b);
```

| 関数 | 振る舞い |
|----------|-----------|
| `fold_char_ascii(c)` | `A..Z` → `a..z`; それ以外は恒等変換 |
| `fold_byte_ascii(b)` | バイト版 — 呼び出し元が ASCII（`b < 0x80`）であることを事前検証 |
| `fold_text_ascii(s)` | 文字列全体の ASCII 小文字化; 非 ASCII はそのまま |
| `compare_ascii_nocase(a, b)` | `Ordering` — 折りたたみ後のバイト列に対する辞書順比較 |
| `equal_ascii_nocase(a, b)` | ブール値の等値判定、早期終了あり |

`core.database.sqlite.native.l2_record.collation.NOCASE` によって使用されており、ネイティブ SQLite ポートが標準で公開する照合順序です。

---

## 数値テキスト表現 {#numeric-text-representations}

`core.text.numeric` 配下の 5 つのサブモジュールです。

| モジュール | 型 | 用途 |
|---|---|---|
| `decimal` | `Decimal { coefficient: Int, scale: Int }` | 固定精度（スケール 0..=18、i64 係数）。PG `NUMERIC` コーデック。金融ワークロード向け。 |
| `bigint` | `BigInt { sign: Bool, digits: List<Int> }` | 任意精度符号付き整数（基数 `10^9` チャンク、リトルエンディアン）。 |
| `bigdecimal` | `BigDecimal { coefficient: BigInt, scale: Int }` | `BigInt` 係数を持つ `Decimal` の兄弟型。スケールは最大 1024。 |
| `rational` | `Rational { num: BigInt, den: BigInt }` | 正規既約形式（ユークリッド互除法 GCD）での厳密有理数演算。 |
| `modular` | （フリー関数群） | gcd, lcm, ext_gcd, mod_pow, mod_inverse, mod_sqrt, is_probable_prime, crt, crt2 |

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
乗算は筆算法 O(N×M)、除算は Knuth のアルゴリズム D を使用します。

### `BigDecimal` {#bigdecimal}

`BigInt` 係数を持つ点以外は `Decimal` と同じ API サーフェスです。`MAX_SCALE_BIG = 1024`。

### `Rational` {#rational}

厳密有理数演算です。常に正規化（GCD による約分済み）されます。API には `add` / `sub` / `mul` / `div` / `inv` に加え、`parse_rational` が含まれます。

### `modular` {#modular}

`BigInt` 上の数論的フリー関数群です。

```verum
gcd(a: &BigInt, b: &BigInt) -> BigInt
lcm(a: &BigInt, b: &BigInt) -> BigInt
ext_gcd(a: &BigInt, b: &BigInt) -> (BigInt, BigInt, BigInt)   // (g, x, y) ただし a*x + b*y = g
mod_pow(base: &BigInt, exp: &BigInt, modulus: &BigInt) -> Result<BigInt, ModularError>
mod_inverse(a: &BigInt, m: &BigInt) -> Result<BigInt, ModularError>
mod_sqrt(a: &BigInt, p: &BigInt) -> Result<BigInt, ModularError>
is_probable_prime(n: &BigInt, witnesses: &List<BigInt>) -> Bool
crt(residues: &List<BigInt>, moduli: &List<BigInt>) -> Result<BigInt, ModularError>
crt2(r1: &BigInt, m1: &BigInt, r2: &BigInt, m2: &BigInt) -> Result<BigInt, ModularError>
```

---

## 実装上の注意 {#implementation-notes}

- **ストレージ**: インタプリタは最大 6 バイトの UTF-8 を値の中に直接エンコードできます。それより大きい値はディスクリプタとバイトストレージを使用します。ネイティブストレージには別の表現があり、どちらのレイアウトもポータブルなソースレベル ABI ではありません。
- **UTF-8 デコード。** 失敗時、`from_utf8` は `Utf8Error` を返し、その `valid_up_to()` は有効なプレフィックスのバイト長を返します。`from_utf8_lossy` は不正なシーケンスの各極大サブパート（maximal subpart）ごとに 1 つの `U+FFFD` を出力します。たとえば、`E2 82 41` は `�A` に、`FF FF` は `��` にデコードされます。公開メソッド `push_byte` は呼び出し元が有効な UTF-8 を維持することを前提としています。任意の入力にはバイトコレクションを使用してください。
  [Unicode Standard, §3.9](https://www.unicode.org/versions/Unicode17.0.0/core-spec/chapter-3/)
- **`&Text` vs `Text`**: `&Text` は借用形式（渡すコストが低い）であり、`Text` は所有形式です。`AsRef<Text>` のようなプロトコルにより、ほとんどの API でどちらかを受け取ることができます。
- **連結コスト**: `s + &t` は新しい `Text` を割り当てます。大量の構築には `TextBuilder` を使用してください。

## 例 — 単語出現頻度カウンタ {#example-word-frequency-counter}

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

## 適合性と欠陥 {#conformance-defects}

`core-tests/text/` スイートが契約をピン留めしています。各サブモジュールには、未解決の欠陥と乖離箇所を記録した独自の `audit.md` があります。

| サブモジュール | ステータス | ゲート要因 | 監査 |
|---|---|---|---|
| `text/text` | **partial** | Tier 1 で §Y が未解決のまま残っています。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) |
| `text/char` | **partial** | 2 つの軽微な `@ignore` ピン — §B の残余と §D プローブ。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/char/audit.md) |
| `text/case_fold` | **stable** | 上流の `Text.eq` カスケードを除きグリーンです。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/case_fold/audit.md) |
| `text/builder` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/builder/audit.md) |
| `text/format` | **stable** | 監査資料に §H の回避策が記載されています。対応するコード生成の回帰テストは `@ignore` のままです。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) |
| `text/regex` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/regex/audit.md) |
| `text/tagged_literals` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/tagged_literals/audit.md) |
| `text/numeric/decimal` | **partial** | §A の `Int.neg` ディスパッチ、その後に §B / §C のカスケード。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/decimal/audit.md) |
| `text/numeric/bigint` | **stable** | — | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigint/audit.md) |
| `text/numeric/bigdecimal` | **stable** | コンストラクタと符号ガードは成立。`add` / `mul` は `bigint` のクローズに連動します。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/bigdecimal/audit.md) |
| `text/numeric/rational` | **stable** | `bigint` のクローズに連動します。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/rational/audit.md) |
| `text/numeric/modular` | **stable** | §A の推移的ブロックの外側です。 | [audit.md](https://github.com/verum-lang/verum/tree/main/core-tests/text/numeric/modular/audit.md) |

### 最も影響度の高い未解決欠陥 {#highest-leverage-open-defects}

AOT のマウントスコープ欠陥を解消すると、AOT パス上の残りのテストギャップにも波及して解消されます。

| ID | 対象領域 | 推定工数 | ブロック解除されるテスト数 |
|---|---|---|---:|
| §Y | AOT 型チェッカーがマウントスコープ付きの名前を尊重し、ユーザーコード内で `core.text.ParseError` が `core.cli.error.ParseError` に勝つようにする | 中（`crates/verum_types/src/infer/modules.rs`） | 1 + その他不明（AOT パス） |
| §H | `compile_method_call` における基本的な `(&Primitive).value_self_method()` の自動参照外し（標準ライブラリには回避策を適用済み。コード生成の修正は `regression_h_ref_int_to_hex_auto_deref_pinned` として `@ignore` 済み） | 複数セッションの VBC（Verum バイトコード）コード生成 | 1（かつ標準ライブラリ全体での let バインディング参照外し規律の義務を解消） |

インタプリタの管理対象と残りのバックエンド制限は [`core-tests/text/text/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/text/audit.md) に記録されています。AOT マウントスコープの仮説については §Y を、参照の自動参照外し欠陥については [`core-tests/text/format/audit.md`](https://github.com/verum-lang/verum/tree/main/core-tests/text/format/audit.md) §H を参照してください。後者についてライブラリはローカルな let バインディングによる回避策を使用していますが、それによってコンパイラの問題が解消されるわけではありません。

#### フォーマット契約 {#formatting-contract}

`public fn f(value: &Primitive)` の形状を持ち、`value` に対して値受け取り（value-self）メソッドを呼び出す標準ライブラリのすべてのフリー関数は、ローカルバインディングを介して参照外しを実体化しなければなりません（MUST）。

```verum
public fn format_hex(value: &Int) -> Text {
    let v: Int = *value;   // 新しい Int レジスタに実体化
    v.to_hex()
}
```

裸の `value.to_hex()` 形式は、CBGR（ケイパビリティ付き世代参照）ポインタビット列を `self: Int` 引数として暗黙的に渡してしまい（ディスパッチャが参照レジスタを値レジスタとして扱うため）、不正な値を生成します — `format_hex(&255)` は `"ff"` ではなく `"-6c00000002"` を返しました。`(*value).to_hex()` という短縮記法は現在の Tier-0 コード生成によって裸のレシーバディスパッチへ畳み込まれてしまい、維持されません。兄弟パターンはすでに `format_lower_exp` / `format_upper_exp`（`float_to_exp(*value, 6, false)` を使用）で確立されています。

#### §B クローズによって固定されたアーキテクチャ規則 {#architectural-rule-pinned-by-the-b-close}

異種の `Value` に NaN ボクシングされるすべてのプリミティブ型（`Char → Int`、`Byte → Int`、`Float32 → Float` など）は、組み込み命令オペコードへのローワリングが通常のユーザー側メソッド呼び出し箇所から発火しないすべての `&mut` 引数メソッドについて、`CallM` パスのインターセプトを登録しなければなりません（MUST）。`CharSubOpcode` / `ByteSubOpcode` / … の組み込みパスはインラインローワリングされた呼び出し形状（`@intrinsic("…")` 宣言）をカバーしますが、通常のユーザー側 `ch.encode_utf8(...)` は `CallM` にローワリングされ、これはレシーバのランタイム種別をキーとします — そして `Char` のランタイム種別は `Int` です。インターセプトがないと、そのような呼び出しはすべて `"method '…' not found on receiver of runtime kind 'Int'"` でパニックします。確認方法：`crates/verum_vbc/src/interpreter/dispatch_table/handlers/` 内のすべての `<Foreign>SubOpcode::<Method>` アームを grep し、その兄弟が `method_dispatch::handle_call_method` インターセプトチェーンに配置されていることを確認してください。

## 関連項目 {#see-also}

- [`base`](/ja/docs/stdlib/base) — `Display`、`Debug`、`FromStr`、`ToString` プロトコル。
- [`io`](/ja/docs/stdlib/io) — ストリーミングテキスト I/O 向けの `Read` / `Write`。
- [`collections`](/ja/docs/stdlib/collections) — `Map<Text, V>`、`Set<Text>`。
- [言語仕様 → 篩型](/ja/docs/language/refinement-types) — 例：`Email is Text { self.matches(rx#"^[^@]+@[^@]+$") }`。
