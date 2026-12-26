---
title: derive を書く
description: "プロトコル実装を生成する小さな `meta fn` です。"
locale: "ja"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "a0014ed7cadf27d1"
slug: "/ja/docs/cookbook/write-a-derive"
---

# derive を書く {#writing-a-derive}

レコードのすべてのフィールドを出力する `Display` 実装として、`@derive(DisplayAll)` を作成します。

### マクロ本体 {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            f"DisplayAll has nothing to display for unit type {name}",
            MetaSpan.call_site(),
        );
    }

    quote {
        implement Display for ${name} {
            fn fmt(&self, f: &mut Formatter) -> FmtResult {
                f.write_str(&f"${lift(name)} {{")?;
                $[for (i, field) in fields.iter().enumerate() {
                    $[if i > 0 {
                        f.write_str(&", ")?;
                    }]
                    f.write_str(&${lift(field.name.clone())})?;
                    f.write_str(&": ")?;
                    self.${field.name}.fmt(f)?;
                }]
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

**`public meta fn`** はコンパイル時関数を直接マークします — 追加のマクロ宣言属性は不要です。

**`using [TypeInfo, AstAccess, CompileDiag]`** は、必要となるコンパイラ提供の 3 つのケイパビリティコンテキストを宣言します。

- `TypeInfo`: 型の名前とフィールドを読み取ります。
- `AstAccess`: `quote` を使って生成されるトークンを構築します。
- `CompileDiag`: `MetaSpan.call_site()` や `field.span` などの `MetaSpan` を渡して、コンパイル時診断（`emit_warning(message, span)`、`emit_error(message, span)`、`emit_note(message, span)`、`emit_help(message, span)`）を出力します。

**`TypeInfo.fields_of<T>()`** は `List<FieldInfo>` を返します。各要素には `.name`、`.index`、`.type_name`、`.type_kind`、`.visibility`、`.is_mutable`、`.attributes`、`.doc`、および `.span` が含まれます。

**`quote { … }`** は衛生的（hygienic）です。補間構文は次のとおりです。

- `${expr}` — `expr` の評価結果（`TokenStream`）を埋め込みます。
- `$var` — `${var}` の短縮形です。
- `$[for x in iter { … }]` — 繰り返しを展開します。
- `$[if cond { … }]` — 条件付きで展開します。
- `lift(v)` — コンパイル時の値（`Text`、`Int` など）を埋め込み可能なトークンに変換します。

### 展開結果のデバッグ {#debugging-the-expansion}

`verum expand-macros` コマンドや単体のマクロ展開ダンプ機能はありません。コンパイラの診断メッセージ（`CompileDiag`）を活用し、生成された宣言の挙動を `verum check` と `verum run` で確認してください。

### より実用的な例 — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
mount core.meta.*;

public meta fn derive_getters<T>() -> TokenStream
    using [TypeInfo, AstAccess]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    let getters: List<TokenStream> = fields.iter().map(|f| {
        quote {
            public fn ${f.name}(&self) -> ${f.type_name} {
                self.${f.name}.clone()
            }
        }
    }).collect();

    quote {
        implement ${name} {
            $[for g in getters { ${g} }]
        }
    }
}
```

これで、`@derive(Getters) type Point is { x: Float, y: Float };` に対して `.x()` メソッドと `.y()` メソッドが自動的に生成されます。

### derive のテスト {#testing-a-derive}

```verum
@cfg(test)
module tests {
    @derive(DisplayAll)
    type Pair is { a: Int, b: Int };

    @test
    fn renders_pair() {
        let p = Pair { a: 1, b: 2 };
        assert_eq(f"{p}", "Pair {a: 1, b: 2}");
    }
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
