---
title: derive を書く
description: "プロトコル実装を生成する小さな meta fn です。"
locale: "ja"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/ja/docs/cookbook/write-a-derive"
---

# derive を書く {#writing-a-derive}

レコードのすべてのフィールドを出力する `Display` 実装として、`@derive(DisplayAll)` を作成します。

### マクロ本体 {#the-macro}

:::note{title="ユーザー定義 derive の現在の展開状況"}
カスタム derive ハンドラを登録するには、`meta fn` に `@derive_macro("Name")` を付与します。現在の通常のコンパイルパスでは、`@derive(...)` は組み込みの derive（`Clone`、`PartialEq`、`Eq`、`Hash`、`TypedRow`、`MysqlTypedRow`、`Debug`、`Default`、`Serialize`、`Deserialize`、`Display`、`Error`、`Builder`、`ShellRender`、`Command`）にディスパッチされる一方、ユーザー定義の `@derive_macro` ハンドラは `MetaRegistry` に登録され、未適用の場合は `W0507` を出力します。[言語仕様 → Meta → Derive](/ja/docs/language/meta/derives) を参照してください。
:::

`src/derives.vr`:

```verum
mount core.base.fmt.{FormatError, Formatter};
mount core.meta.*;
mount core.meta.contexts.{AstAccess, CompileDiag, TypeInfo};
mount core.meta.token.Token;

@derive_macro("DisplayAll")
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name_text = TypeInfo.name_of<T>();
    let name_ident = Token.ident(name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name_text}",
            MetaSpan.call_site(),
        );
    }

    // フィールドごとのフォーマット文をメタコード内で計算する: `$[for ...]` は
    // リスト／タプルに束縛された裸の識別子を反復し、条件分岐は `quote { ... }` へ
    // 展開する前にメタコード側で実行する。
    let mut field_stmts: List<TokenStream> = List.new();
    let mut i = 0;
    for field in fields.iter() {
        let fname = Token.ident(field.name.clone());
        let label = if i > 0 { f", {field.name}: " } else { f"{field.name}: " };
        field_stmts.push(quote {
            f.write_str(&${lift(label)})?;
            self.$fname.fmt(f)?;
        });
        i += 1;
    }

    quote {
        implement Display for $name_ident {
            fn fmt(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(&${lift(name_text.clone())})?;
                f.write_str(&" {")?;
                $[for stmt in field_stmts { ${stmt} }]
                f.write_str(&"}")?;
                Result.Ok(())
            }
        }
    }
}
```

### 使用例 {#using-it}

```verum
mount self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice", email: "a@b.c" };
    print(f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### 仕組み {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** はコンパイル時の derive ハンドラを名前付きで `MetaRegistry` に登録します（`Text` の名前を型やフィールドの位置へスプライスする場合は、文字列リテラルではなく識別子トークンを出力するために `Token.ident(...)` を使用します）。

**`using [TypeInfo, AstAccess, CompileDiag]`** は、必要となるコンパイラ提供の 3 つのケイパビリティコンテキストを宣言します。

- `TypeInfo`: 型の名前とフィールドを読み取ります。
- `AstAccess`: `quote` を使って生成されるトークンを構築します。
- `CompileDiag`: `MetaSpan.call_site()` や `field.span` などの `MetaSpan` を渡して、コンパイル時診断（`emit_warning(message, span)`、`emit_error(message, span)`、`emit_note(message, span)`、`emit_help(message, span)`）を出力します。

**`TypeInfo.fields_of<T>()`** は `List<FieldInfo>` を返します。各要素には `.name`、`.index`、`.type_name`、`.type_kind`、`.visibility`、`.is_mutable`、`.attributes`、`.doc`、および `.span` が含まれます。

**`quote { … }`** は衛生的（hygienic）です。補間構文は次のとおりです。

- `${expr}` — `expr` の評価結果（`TokenStream`）を埋め込みます。
- `$var` — `${var}` の短縮形です。
- `$[for x in list { … }]` — リスト、配列、またはタプルに束縛された裸の識別子に対する繰り返しを展開します（条件分岐や変換処理は展開前にメタコード側で計算してください）。
- `lift(v)` — コンパイル時の値（`Text`、`Int` など）を埋め込み可能なトークンに変換します。

### 展開結果のデバッグ {#debugging-the-expansion}

`verum expand-macros` コマンドや単体のマクロ展開ダンプ機能はありません。コンパイラの診断メッセージ（`CompileDiag`）を活用し、生成された宣言の挙動を `verum check` と `verum run` で確認してください。

### より実用的な例 — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;
mount core.meta.contexts.{AstAccess, TypeInfo};
mount core.meta.token.Token;

@derive_macro("Getters")
public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name_ident = Token.ident(TypeInfo.name_of<T>());
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        let fname = Token.ident(f.name.clone());
        let ftype = Token.ident(f.type_name.clone());
        quote {
            public fn $fname(&self) -> $ftype {
                self.$fname.clone()
            }
        }
    }).collect();

    quote {
        implement $name_ident {
            $[for g in getters { ${g} }]
        }
    }
}
```

これで、`@derive(Getters) type Point is { x: Float, y: Float };` は生成される `.x()` および `.y()` アクセサパターンを示す例になります。

### derive のテスト {#testing-a-derive}

`verum test` は（`src/` 内のインラインな `@cfg(test) module tests` ではなく）`tests/` 配下の `.vr` ファイルにあるトップレベルの `@test` 関数を検出します。derive のテストは `tests/derives_test.vr` に配置してください：

```verum
// tests/derives_test.vr
@derive(Debug, Clone, PartialEq)
type Pair is { a: Int, b: Int };

@test
fn derives_clone_and_eq() {
    let p = Pair { a: 1, b: 2 };
    assert_eq(p.clone(), Pair { a: 1, b: 2 });
}
```

### derive 実装のベストプラクティス {#best-practices-for-derives}

- **最小限のケイパビリティセットを使用する**: ほとんどの derive は `[TypeInfo, AstAccess]` のみで十分です。警告やエラーを出す場合は `CompileDiag` を、呼び出し間でキャッシュする場合は `MacroState` を追加してください。
- **誤用時には明確な診断メッセージを出す**: 黙って誤ったコードを生成する derive は、将来の長いデバッグ作業につながります。
- **`quote` を使用し、Verum ソースを文字列連結で組み立てない**: クォートシステムは衛生性（hygiene）を保証しますが、文字列連結では保証されません。
- **`quote` 内への展開には文字列補間（`f"..."`）よりも `lift(value)` を優先する**: コードが簡潔になり、`MetaSpan` の来歴情報も保たれます。

### 関連項目 {#see-also}

- **[言語仕様 → メタプログラミング](/ja/docs/language/meta/overview)**
- **[meta](/ja/docs/stdlib/meta)** — コンテキスト、リフレクション、`MetaSpan`、`TokenStream`。
