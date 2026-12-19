---
sidebar_position: 9
title: メタ関数
description: "`@` 接頭辞を持つコンパイル時関数の完全なレジストリ。"
locale: "ja"
canonicalId: "reference/meta-functions"
canonicalSha256: "f07059fd05e73d0b"
slug: "/ja/docs/reference/meta-functions"
---

# メタ関数 {#meta-functions}

Verum では、**コンパイル時**の構成要素に対して一貫して `@` 接頭辞を使用します。属性（`@derive(Debug)`）、ユーザー定義マクロ（`@sql_query("...")`）、そしてここで説明するコンパイラ組み込みの**メタ関数**がそれに当たります。Rust 風の `!` 接尾辞は言語内のどこにも存在しません。

すべてのメタ関数には以下の特徴があります。

- 実行時ではなく**コンパイル時**に実行されます。
- **実行時コストがゼロ**であり、その結果は出力に畳み込まれます。
- **式が期待される場所ならどこにでも**記述できます（一部は属性位置にも記述できます）。

文法:

```ebnf
meta_function      = '@' , meta_function_name , [ '(' , [ argument_list ] , ')' ] ;
meta_function_name = 'const' | 'error' | 'warning' | 'stringify' | 'concat' | 'cfg'
                   | 'file' | 'line' | 'column' | 'module' | 'function'
                   | 'type_name' | 'type_fields' | 'field_access'
                   | 'type_of' | 'fields_of' | 'variants_of'
                   | 'is_struct' | 'is_enum' | 'is_tuple' | 'implements' ;
```

:::info{title="この生成規則以外の名前はどう扱われるか"}

上記の生成規則は文法上の列挙です。コンパイラはこれより広い集合――数値系（`@abs`、`@sqrt`、`@min`、`@max`、`@clamp`、`@pow`、…）、バックエンドのエスケープハッチ（`@intrinsic`、`@vbc`、`@asm`）、および少数のランタイムヘルパー――を認識しますが、**認識対象外のすべての名前は呼び出し箇所で名前付きで拒否されます。**

```verum
let v = @zzznotathing(1);
// error<E0410>: unknown meta-function `@zzznotathing`: no compiler builtin
//               and no `meta` declaration of that name is in scope
```

アリティ（引数の個数）と引数の種類も同様に検査されます。

```verum
@abs(1, 2, 3)   // error<E0443>: `@abs` takes exactly 1 argument, but 3 were given
@abs()          // error<E0443>: `@abs` takes exactly 1 argument, but 0 were given
@sqrt("text")   // error<E0444>: `@sqrt` argument 1 must be a number, but it is `Text`
```

言語が予約しているものの、コンパイラがまだローワリングできない名前も同様に拒否され、2 つのうちのどちらであるかが示されます。

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

:::

:::note{title="以前の動作と、この変更が重要である理由"}

これが修正されるまで、上記の 4 つの呼び出しはいずれもビルドを停止させませんでした。パーサーは `warning<E0410>: unknown meta-function` を出力し、式は `Unit` 型を取り、呼び出しは `nil` にローワリングされていました。

`nil` は正当な結果と区別がつかないため、問題が表面化するのはたまたま `Unit` 型が適合しない場合だけでした。

```verum
const REV: Text = @project_git_revision();
// warning: unknown meta-function `@project_git_revision`
// error<E400>: Type mismatch: expected 'Text', found 'Unit'
```

表面化するのはその半分のケースにすぎませんでした。もう半分の静かなケースでは 2 行目のエラーすら出ません。*文（statement）*の位置では `Unit` こそがまさに求められる型であるため、型の不一致は起きず、何も報告されませんでした。

```verum
// 現在のスレッドを譲るための直接記述された Linux システムコール:
@cfg(target_arch = "x86_64")  { @syscall(24); }
@cfg(target_arch = "aarch64") { @syscall(124); }
// warning: unknown meta-function `@syscall`
// …それ以外の出力はなし。両方の分岐が空にコンパイルされたため、
// yield_now を呼ぶスピンループがスケジューラに制御を譲ることはなく、
// クラッシュも誤った値も出ず、誰も読まない警告だけが残りました。
```

同じ沈黙によって `File.size()` も答えを失っていました。`core/io/file.vr` はメタ関数ではない `@zeroed()` で `fstat(2)` バッファを構築していたため、バッファは 0 バイトのオブジェクトとして FFI に渡されていたのです。

:::

以下で **Not yet callable（未対応）** と記されているセクションはこの状態にあります。組み込み機能自体はコンパイラに実装されていますが、まだどの表記法からも到達できません。現在これらを呼び出すと、暗黙に `nil` になるのではなく、その名前を明示したエラーになります。

:::

## 評価と診断 {#evaluation-and-diagnostics}

### `@const(expr)` {#const-expr}

式のコンパイル時評価を強制します。定数性が要求される文脈（配列サイズ、篩型など）でコンパイラが自動的に定数畳み込みを行っていない場合に有用です。

```verum
const MAX_WINDOW: Int = @const(compute_max_window(128, 16));

type Buffer is [Byte; @const(max_size())];
```

`@const` は、*意味的に*純粋であり、かつコンパイル時入力のみで評価可能な式にのみ適用できます。状態を読み取る呼び出し（`&mut`、IO、ティックカウンタなど）はコンパイルエラーになります。

### `@error("msg")` {#error-msg}

指定したメッセージでコンパイル時エラーを出力し、コンパイルを中止します。

```verum
@cfg(target_endian = "big")
@error("verum_foo requires little-endian");
```

サポートされていないビルドを防ぐため、`@cfg(...)` の下で条件付きで使われることが多くあります。

### `@warning("msg")` {#warning-msg}

コンパイル時警告を出力しますが、コンパイルは続行します。メッセージは `verum build` の出力に `[W]` マーカー付きで表示されます。

```verum
@warning("Deprecated: use the new API");
```

## トークン操作 {#token-manipulation}

### `@stringify(tokens)` {#stringify-tokens}

任意のトークン列を受け取り、そのソース形式を（空白を正規化したうえで）そのまま `Text` リテラルとして返します。

```verum
let lhs = @stringify(x + 2 * y);       // "x + 2 * y"
```

主にマクロ内部で人間が読めるエラーメッセージを生成するために使われます。

### `@concat(a, b, ...)` {#concat-a-b}

引数（すべてリテラル）をコンパイル時に単一の `Text`、`Ident`、または整数へ連結します。

```verum
const GREETING: Text = @concat("Hello, ", "world!");
```

マクロ内部で新しい識別子を合成するために使われます。

```verum
meta fn getter(name: ident) -> TokenStream {
    let g = @concat("get_", name);
    quote { fn $g(&self) -> Self.$name { self.$name } }
}
```

## ビルド設定 {#build-configuration}

### `@cfg(condition)` {#cfg-condition}

**コンパイル時**の設定述語を評価し、`Bool` を返します。

条件では以下を検査できます。

- ビルドフラグ:    `@cfg(feature = "async")`
- ターゲット:      `@cfg(target_os = "linux")`
- プロファイル:    `@cfg(profile = "release")`
- 論理積:          `@cfg(all(unix, feature = "foo"))`
- 否定:            `@cfg(not(windows))`
- 論理和:          `@cfg(any(debug, test))`

```verum
fn handle(duration: Int) {
    if @cfg(feature = "metrics") {
        record_metric("request", duration);
    }
}

// コンパイル時分岐 — 到達不能コードは除去される:
@cfg(target_os = "linux")
type Backend is EpollBackend;
@cfg(target_os = "macos")
type Backend is KqueueBackend;
```

属性としての `@cfg` は、それが注釈する宣言を選択します。ファイル全体の選択にはファイルの `module` ヘッダに記述し、`mount` に付けた条件はそのインポートのみを選択します。選択にはコンパイルターゲットが使われ、シグネチャの収集時やインクリメンタルな本体のコンパイル時も同様です。非アクティブな親は子を有効にできず、偽と評価される条件の後であっても不正な形式のモジュール条件はエラーになります。

`@cfg` 条件の完全な形式については [reference/attribute-registry](/ja/docs/reference/attribute-registry) を参照してください。

## ソース位置 {#source-location}

これらのメタ関数は**引数を取らず**、呼び出し箇所の位置を返します。

:::caution{title="`@line()` と `@column()` は 0 を返し、`@file()` はモジュール名を返す"}

配布されているコンパイラでの計測結果として、`@line()` と `@column()` はどこでも **0** を返し、`@file()` はパスではなく外側の関数のモジュール接頭辞を返します。コード生成が呼び出しのソース位置を保持しておらず、これら 3 つの背後にあるアクセサ本体が `Placeholder` となっているためです。

以下のシグネチャは仕様上の契約であり、実際の返り値はまだその契約を満たしていません。変更履歴ではなくここに記しているのは、`@line()` をログ出力して `0` が返ってきた読者が、自身のプログラムではなくコンパイラ側の挙動であると把握できるようにするためです。

`@module()` と `@function()` は正しく動作します。

:::

### `@file()` {#file}

ソースファイルのパスを `Text` として返します。

```verum
print(f"logged from {@file()}");       // src/foo.vr からのログ
```

### `@line()` {#line}

ソースの行番号を `Int` として返します。

```verum
print(f"at line {@line()}");           // 42 行目
```

### `@column()` {#column}

列番号（1 始まり）を `Int` として返します。

### `@module()` {#module}

現在のモジュールのドット区切りパスを `Text` として返します。

```verum
@module()   // "crate.net.server"
```

### `@function()` {#function}

現在の関数名を `Text` として返します。

```verum
fn handle(req: Request) -> Response {
    log(@function(), req);   // "handle"
    ...
}
```

## 数値 {#numeric}

13 個の数値メタ関数は、それぞれ単一の VBC（Verum バイトコード）命令に畳み込まれます。これらは文法の `meta_function_name` 生成規則には含まれず、任意のパスを受け入れる `meta_call` を経由して式位置に到達しますが、コンパイラはすべてを実装しています。

`@abs`、`@min`、`@max`、`@clamp`、`@pow` は `Ord` に対して多相であるため、整数引数には整数値を返します。残りは浮動小数点数を受け取り浮動小数点数を返します。

```verum
@abs(0 - 5)          // 5
@min(3, 7)           // 3
@max(3, 7)           // 7
@clamp(9, 1, 5)      // 5
@pow(2, 3)           // 8

@sqrt(4.0)           // 2.0
@floor(1.7)          // 1.0
@ceil(1.2)           // 2.0
@round(1.5)          // 2.0
@sin(x) @cos(x) @tan(x) @log(x) @exp(x)
```

この多相な結果型によって、よくある記述パターンがそのまま動きます――`Int` 上の動的計画法の漸化式は `Int` のまま保たれます。

```verum
dp[i][j] = @max(dp[i - 1][j], dp[i][j - 1]);
```

各関数のアリティは固定かつ検査されます。`@pow(2)` や `@clamp(9, 1)` は暗黙のデフォルト値補完ではなくエラーになります。

メタ関数を値として渡すことはできません――`integrate(@sin, a, b, n)` は拒否されます。診断メッセージが案内するように、ラムダでラップしてください。

```verum
integrate(|x| @sin(x), 0.0, 3.14159265, 100000)
```

0 引数の名前は例外であり、それらについては括弧なしの形式そのものが呼び出しを意味します。`@file` と `@file()` は同じ意味です。

## 型イントロスペクション {#type-introspection}

:::caution{title="未対応（呼び出し不可）"}

このセクションのすべての名前は**予約されており、呼び出しは拒否されます**。コンパイラは各名前を認識していますが（文法自身の `meta_function_name` 生成規則に含まれています）、いずれについてもローワリングを持っていません。ローワリングには型チェッカーが把握している引数の情報をコード生成へ引き継ぐ仕組みが必要であり、その経路がまだ存在しないためです。

```verum
@type_name(Int)
// error<E0442>: `@type_name` is not implemented: the grammar's
//               `meta_function_name` production lists it, but no lowering
//               exists, so the call has no value to produce
```

以下のシグネチャは意図された動作を記述しており、実装が満たすべき契約です。実装されるまでは、名前を明示した拒否が正直な応答となります――以前はこれらが暗黙に `nil` へと評価されていました。

:::

コンパイル時型イントロスペクションにより、マクロは型の構造を検査できます。これらはすべて `meta fn` 本体の内部で使用されるコンパイル時値を返します。

### `@type_name<T>()` {#typename}

`T` の正規名を `Text` として返します。`T.name` と等価です（[型プロパティ](/ja/docs/language/type-properties)を参照してください）。

```verum
@type_name<User>()            // "crate.models.User"
@type_name<List<Int>>()       // "core.collections.List<core.base.Int>"
```

### `@type_of(expr)` {#typeof-expr}

`expr` の型をコンパイル時型値として返します。

```verum
let t = @type_of(user.email);       // Text
if @is_struct(@type_of(x)) { ... }
```

### `@type_fields<T>()` {#typefields}

`T` のフィールド――名前、型、オフセット、属性――を記述するコンパイル時の `List<FieldDescriptor>` を返します。

```verum
meta fn describe<T>() {
    for field in @type_fields<T>() {
        @println(f"  {field.name}: {field.type_name}");
    }
}
```

### `@field_access<T>(instance, field_name)` {#fieldaccess-instance-fieldname}

型 `T` の値に対して指定した名前のフィールドへアクセスする式を生成します。`instance.field_name` と等価ですが、マクロ内部でコンパイル時に計算できます。

### `@fields_of<T>()` {#fieldsof}

`T` のフィールド名を（宣言順で）格納したコンパイル時の `List<Text>` を返します。レコード型およびタプル様の型に対応します。

### `@variants_of<T>()` {#variantsof}

バリアント型（直和型）のバリアント名をコンパイル時の `List<Text>` として返します。

```verum
type Event is Click | Keypress | Tick;

const NAMES: List<Text> = @variants_of<Event>();   // ["Click", "Keypress", "Tick"]
```

### `@is_struct<T>()` {#isstruct}

`T` がレコード型かどうかをコンパイル時の `Bool` として返します。

### `@is_enum<T>()` {#isenum}

`T` がバリアント型（直和型）かどうかを返します。

### `@is_tuple<T>()` {#istuple}

`T` がタプル型かどうかを返します。

### `@implements(T, P)` {#implements-t-p}

`T` がプロトコル `P` を実装しているかどうかを返します。

```verum
meta fn debug_if_possible<T>(x: T) {
    if @implements(T, Debug) {
        @println("{x:?}");
    } else {
        @println("<{@type_name<T>()}>");
    }
}
```

## ビルドアセットの埋め込み {#build-asset-embedding}

:::caution{title="未対応（呼び出し不可）"}

`@embed`、`@embed_glob`、`@codegen` はコンパイラの組み込みレジストリに実装されていますが、どの `@` 表記からも到達できません。記載どおりに記述すると `E0410` の警告が出て `Unit` に評価されます。このセクションで説明する動作は設計上の仕様であり、コードブロックは動作する例ではなく意図された表面構文として扱ってください。

この両面はそれぞれ 1 つのコマンドで確認できるため、この注記の内容は信じるのではなく実際に検証できます。

```
grep -c '"embed"'  crates/verum_compiler/src/meta/builtins/build_assets.rs
grep -rc '"@embed"' crates/ --include='*.rs'     # 0 — シジル形式
```

1 つ目のコマンドで登録が見つかり、2 つ目のコマンドでは何も見つかりません。
:::

コンパイル時のファイル読み込みは、`BuildAssets` コンテキストの背後にサンドボックス化されています。すべてのパスはプロジェクトルートおよび設定されたアセットディレクトリに制限され、絶対パスや `..` によるトラバーサルはメタエラーで拒否されます。

### `@embed(path)` — ファイルバイト列リテラル {#embed-path-file-bytes-literal}

`path`（プロジェクトルートからの相対パス）にあるファイルを読み込み、そのバイト列を AST 内の `Bytes` 定数として置換します。`meta fn` の内部から `include_bytes(path)` を呼び出すのと等価ですが、定数宣言と自然に組み合わせられるよう属性風のマクロ呼び出しとして記述します。

```verum
const ICON: Bytes = @embed("assets/icon.png");
const FONT: Bytes = @embed("fonts/Inter-Regular.ttf");
```

このマクロ呼び出しはコンパイル時に評価され、結果のバイト列はバイナリに焼き込まれます。パストラバーサル（`..`）および絶対パスはファイルシステムに到達する前にコンパイルエラーになります。

### `@embed_glob(pattern)` — 複数一致バイト列リテラル {#embedglob-pattern-match-many-bytes-literal}

プロジェクトツリーを走査し、パターンに一致するすべてのファイルを相対パスをキーとした `List<(Text, Bytes)>` として返します。

```verum
// assets/icons/ 直下の子ファイル
const ICONS: List<(Text, Bytes)> = @embed_glob("assets/icons/*.png");

// assets/ 配下の任意の深さにあるすべての PNG
const ALL_IMAGES: List<(Text, Bytes)> = @embed_glob("assets/**/*.png");

// プロジェクト内の任意の深さにあるすべてのファイル
const ALL_FILES: List<(Text, Bytes)> = @embed_glob("**");
```

パターン文法:

| トークン | 意味 |
|---------|------|
| `*`     | 単一パス構成要素内の 0 個以上の文字（`/` を跨がない） |
| `?`     | 単一パス構成要素内のちょうど 1 文字 |
| `**`    | 0 個以上のパス構成要素 — 再帰降下。独立した構成要素でなければならない（`a**b` は拒否される） |
| リテラル | そのままの一致 |

生成されるバイトコードが `readdir` の順序に依存せずプラットフォーム間で再現可能になるよう、出力は相対パスで辞書順にソートされます。シンボリックリンクによる循環でスタックが枯渇しないよう、走査の深さは 64 階層に制限されています。

サンドボックス: 絶対パスおよび `..` トラバーサルはファイルシステム走査の開始前に拒否されます。プロジェクトルートを跨ぐシンボリックリンクはファイルごとの `resolve_path` 事前検査で拒否されます。

### `include_bytes(path)` — meta fn 形式 {#includebytes-path-meta-fn-form}

```verum
meta fn embed_icon(name: Text) -> Bytes using [BuildAssets] {
    let path = text_concat("icons/", name, ".png");
    include_bytes(path)
}
```

`@embed` と同じディスパッチャを使用します。周囲のコードとより自然に組み合わせられる形式を選んでください。パスが計算される場合（ループ、cog 情報に基づく接頭辞など）には `meta fn` 形式が適しており、リテラルの定数宣言には `@embed` が適しています。

### `load_text(path)` / `include_str(path)` — UTF-8 テキスト {#loadtext-path-includestr-path-utf-8-text}

ファイルを `Bytes` ではなく `Text` として読み込みます。どちらの名前も同じディスパッチャに登録されています。呼び出し箇所で読みやすい方を選んでください。

```verum
meta fn load_template(name: Text) -> Text using [BuildAssets] {
    let path = text_concat("templates/", name, ".html");
    include_str(path)
}
```

### `@codegen(path)` / `load_toml(path)` — 宣言的仕様のパース {#codegen-path-loadtoml-path-declarative-spec-parsing}

コンパイル時に TOML ドキュメントをパースし、後続の `meta fn` で利用できるよう `Map<Text, Any>` にリフトします。これは `@codegen` によるユーザー `meta fn` 呼び出しの MVP 基盤です。`meta fn` がパース済みの仕様を `Map` として受け取れれば、そのデータから必要な任意の宣言――スキーマテーブルからのレコード型、システムコール一覧からの組み込みスタブ、設定ファイルからのルックアップテーブルなど――を構築できます。

```verum
const SPEC: Map<Text, Any> = @codegen("schemas/users.toml");
// SPEC["table"]   == Text("users")
// SPEC["columns"] == Array([Map{name=..., kind=...}, ...])
```

| TOML の形式          | `MetaValue` の形式               |
|----------------------|----------------------------------|
| string               | `Text`                           |
| integer              | `Int`                            |
| float                | `Float`                          |
| boolean              | `Bool`                           |
| datetime (RFC 3339)  | `Text`（Display 形式）           |
| array                | `Array<MetaValue>`               |
| table                | `Map<Text, MetaValue>`           |

ルートドキュメントは最上位テーブルで**なければなりません**。生の値（`name = "x"` は 1 つのキーを持つテーブルですが、ドキュメント全体としての `[42, 43]` など）は明確な診断メッセージとともに拒否されます。

`load_toml`（関数呼び出し形式）と `codegen`（マクロ呼び出し属性形式）はどちらも同じディスパッチャに解決されます。呼び出し箇所で読みやすい方を選んでください。どちらも標準の `BuildAssets` サンドボックスを継承しており、絶対パス、`..` トラバーサル、プロジェクトルートを跨ぐシンボリックリンクはすべてファイルシステムに触れる前に失敗します。

### アセットクエリ {#asset-queries}

| 関数                    | シグネチャ                                           | 説明                              |
|-------------------------|------------------------------------------------------|-----------------------------------|
| `asset_exists(path)`    | `(Text) -> Bool`                                     | ファイルが存在する場合に真        | 未対応 |
| `asset_list_dir(path)`  | `(Text) -> List<Text>`                               | ディレクトリエントリを列挙        | 未対応 |
| `asset_metadata(path)`  | `(Text) -> (UInt, UInt, Bool, Bool, Bool)`           | サイズ、更新時刻 ns、ディレクトリ/ファイル/シンボリックリンク判定 | 未対応 |

4 つすべてにおいて `meta fn` 内では `using [BuildAssets]` が必要です。属性形式（`@embed`、`@include_str`）は同じサンドボックスを自動的に継承します。

### サンドボックスの保証 {#sandbox-guarantees}

- **絶対パスは拒否されます。** `/etc/passwd` などは、ファイルシステムのシステムコールが発行される前に事前検査で失敗します。
- **`..` トラバーサルは不可です。** `..` を含むパスは `MetaError.Other("Path traversal …")` を返します。
- **ルート境界を越えるシンボリックリンクは不可です。** プロジェクトルート配下にありルート外へ解決されるシンボリックリンクは同じ事前検査で失敗します。
- **環境変数の展開は行われません。** パスは文字どおりのソース相対パスとして扱われます。

## バージョンスタンプ {#version-stamping}

:::caution{title="未対応（呼び出し不可）"}

`@version_stamp`、`@project_git_revision`、`@project_build_time_ms` はコンパイラの組み込みレジストリに実装されていますが、どの `@` 表記からも到達できません。記載どおりに記述すると `E0410` の警告が出て `Unit` に評価されます。実際の計測出力はこのページ冒頭の注記にありますが、その理由の 2 つの側面はそれぞれ 1 回の `grep` で確認できます。

```
grep -rn '"version_stamp"\|"project_git_revision"\|"project_build_time_ms"' crates/ --include='*.rs'
# 3 件ヒット、すべて verum_compiler/src/meta/builtins/project_info.rs 内
#   — 実装自体は存在する

grep -c 'version_stamp\|project_git_revision\|project_build_time_ms' crates/verum_fast_parser/src/expr.rs
# 0 — そしてそのファイル内の KNOWN_META_FUNCTIONS がパーサーの参照する
#     リストであるため、どの `@` 表記もこれら 3 つの実装に到達できない
```

2 つのレジストリが存在し、片方に名前があって他方にない状態がまさにこの不具合です。以下のコードブロックは意図された表面構文として扱ってください。

:::

ビルドにネットワークアクセスや環境変数アクセスを引き込ませることなく、（cog バージョン、git リビジョン、ビルド時刻）をコンパイル時に埋め込みます。パイプラインドライバが基礎となるデータ基盤（`ProjectInfoData.git_revision`、`build_time_unix_ms`）を設定し、組み込み関数がそれを読み取ります。

### `@version_stamp()` — 正規の 3 つ組 {#versionstamp-canonical-triple}

```verum
const STAMP: (Text, Text, UInt) = @version_stamp();
// (cog バージョン, git SHA-1, UNIX エポックからのビルド時刻 ms)
```

この 3 つ組が正規の形式です。`git` が PATH 上にあるかどうかや `--no-version-stamp` 再現可能モードでビルドを実行しているかどうかにかかわらず生成されるバイトコードが同一になるよう、各要素には決定論的なフォールバックが用意されています。

| 要素 | 取得元 | フォールバック |
|------|--------|----------------|
| バージョン | `Verum.toml` の `version` フィールド | そのフィールド自身（cog はバージョンを宣言しなければならない） |
| git リビジョン | パイプライン開始時の `git rev-parse HEAD` | 空文字列 `""` |
| ビルド時刻 ms | パイプライン開始時の `SystemTime.now()` | `0` |

### `@project_git_revision()` — SHA 単体 {#projectgitrevision-bare-sha}

```verum
const REV: Text = @project_git_revision();
```

SHA-1 のみ（利用できない場合は空文字列）を返します。ログバナー、HTTP の `User-Agent`、パニックハンドラのパンくず情報など、リビジョンのみが必要でバージョンやタイムスタンプを含めるとノイズになる場合に有用です。

### `@project_build_time_ms()` — タイムスタンプ単体 {#projectbuildtimems-bare-timestamp}

```verum
const BUILT_AT: UInt = @project_build_time_ms();
```

ミリ秒単位のスタンプのみ（抑制されている場合は `0`）を返します。

## マクロでの使用 {#usage-in-macros}

メタ関数は `meta fn` 本体の内部で最も威力を発揮し、`quote { ... }` と連携して動作します。

```verum
meta fn derive_display<T>() -> TokenStream {
    let name = @type_name<T>();
    let fields = @type_fields<T>();

    quote {
        implement Display for $T {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write(f"{$name} {{");
                $[for field in fields {
                    f.write(f"  {${field.name}}: {self.${field.name}}");
                }]
                f.write("}")
            }
        }
    }
}
```

## まとめ {#summary}

**ステータス**列は計画ではなくコンパイラ自身の応答を示しています。*拒否*と記された名前は、その名前を明示した診断メッセージにより呼び出し箇所で拒否されます。

| 関数                | 返り値                   | 段階    | ステータス |
|---------------------|--------------------------|---------|------------|
| `@const(e)`         | `e` の値                 | compile | 動作する |
| `@error(msg)`       | `!`（中止）              | compile | 動作する |
| `@warning(msg)`     | `()`                     | compile | 動作する |
| `@stringify(t)`     | `Text`                   | compile | 動作する |
| `@concat(a, b, …)`  | リテラル                 | compile | 動作する |
| `@cfg(cond)`        | `Bool`                   | compile | 動作する |
| `@file()`           | `Text`                   | compile | モジュール名を返す |
| `@line()`           | `Int`                    | compile | 0 を返す |
| `@column()`         | `Int`                    | compile | 0 を返す |
| `@module()`         | `Text`                   | compile | 動作する |
| `@function()`       | `Text`                   | compile | 動作する |
| `@abs(x)`           | `Int` または `Float`     | compile | 動作する |
| `@min(a, b)`        | `Int` または `Float`     | compile | 動作する |
| `@max(a, b)`        | `Int` または `Float`     | compile | 動作する |
| `@clamp(v, lo, hi)` | `Int` または `Float`     | compile | 動作する |
| `@pow(a, b)`        | `Int` または `Float`     | compile | 動作する |
| `@sqrt(x)` `@sin` `@cos` `@tan` `@log` `@exp` `@floor` `@ceil` `@round` | `Float` | compile | 動作する |
| `@size_of(T)` / `@align_of(T)` | `Int` | compile | 拒否（型プロパティを使用） |
| `@type_name<T>()`   | `Text`                   | compile | 拒否 |
| `@type_of(e)`       | 型                       | compile | 拒否 |
| `@type_fields<T>()` | `List<FieldDescriptor>`  | compile | 拒否 |
| `@fields_of<T>()`   | `List<Text>`             | compile | 拒否 |
| `@variants_of<T>()` | `List<Text>`             | compile | 拒否 |
| `@is_struct<T>()`   | `Bool`                   | compile | 拒否 |
| `@is_enum<T>()`     | `Bool`                   | compile | 拒否 |
| `@is_tuple<T>()`    | `Bool`                   | compile | 拒否 |
| `@implements(T,P)`  | `Bool`                   | compile | 拒否 |
| `@field_access<T>(e, f)` | 式                  | compile | 拒否 |
| `@embed(path)`      | `Bytes`                  | compile (BuildAssets) | 未対応 |
| `@embed_glob(pat)`  | `List<(Text, Bytes)>`    | compile (BuildAssets) | 未対応 |
| `@codegen(p)` / `load_toml(p)` | `Map<Text, Any>` | compile (BuildAssets) | 未対応 |
| `include_bytes(p)`  | `Bytes`                  | compile (BuildAssets, meta-fn 形式) | 未対応 |
| `load_text(p)` / `include_str(p)` | `Text`     | compile (BuildAssets) | 未対応 |
| `asset_exists(p)`   | `Bool`                   | compile (BuildAssets) | 未対応 |
| `asset_list_dir(p)` | `List<Text>`             | compile (BuildAssets) | 未対応 |
| `asset_metadata(p)` | `(UInt, UInt, Bool, Bool, Bool)` | compile (BuildAssets) | 未対応 |
| `@version_stamp()`  | `(Text, Text, UInt)`     | compile (ProjectInfo) | 未対応 |
| `@project_git_revision()` | `Text`             | compile (ProjectInfo) | 未対応 |
| `@project_build_time_ms()` | `UInt`            | compile (ProjectInfo) | 未対応 |

## 関連項目 {#see-also}

- **[属性](/ja/docs/language/attributes)** — `@derive`、`@verify`、`@repr` など。
- **[メタプログラミング](/ja/docs/language/meta/overview)** — `meta fn`、`quote`、ステージドマクロ。
- **[組み込み関数](/ja/docs/reference/builtins)** — 実行時の対応関数（`print`、`assert`、`panic`）。
- **[型プロパティ](/ja/docs/language/type-properties)** — `T.name`、`T.size`、実行時リフレクションメタデータ。
