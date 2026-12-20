---
title: derive を書く
description: "プロトコル実装を生成する小さな `meta fn` です。"
locale: "ja"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/ja/docs/cookbook/write-a-derive"
---

# derive を書く {#writing-a-derive}

レコードのすべてのフィールドを出力する Display 実装として、`@derive(DisplayAll)` を作成します。

### マクロ本体 {#the-macro}

`src/derives.vr`:

```verum
mount core.meta.*;

@meta_macro
public meta fn derive_display_all<T>() -> TokenStream
    using [TypeInfo, AstAccess, CompileDiag]
{
    let name = TypeInfo.name_of<T>();
    let fields = TypeInfo.fields_of<T>();

    if fields.is_empty() {
        CompileDiag.emit_warning(
            Span.call_site(),
            &f"DisplayAll has nothing to display for unit type {name}",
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
mount .self.derives.derive_display_all;

@derive(DisplayAll)
type User is { id: Int, name: Text, email: Text };

fn main() {
    let u = User { id: 42, name: "Alice".to_string(), email: "a@b.c".to_string() };
    println(&f"{u}");
    // => User {id: 42, name: Alice, email: a@b.c}
}
```

### 仕組み {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** は、必要となる 3 つのケイパビリティコンテキストを宣言します。

- `TypeInfo`: 型の名前とフィールドを読み取ります。
- `AstAccess`: `quote` を使って生成されるトークンを構築します。
- `CompileDiag`: derive が誤って適用された場合に警告を出します。

**`TypeInfo.fields_of<T>()`** は `List<FieldInfo>` を返します。各要素には `.name`、`.type_name`、`.type_kind`、`.visibility` などが含まれます。

**`quote { … }`** は衛生的（hygienic）です。補間構文は次のとおりです。

- `${expr}` — `expr` の評価結果（`TokenStream`）を埋め込みます。
- `$var` — `${var}` の短縮形です。
- `$[for x in iter { … }]` — 繰り返しを展開します。
- `$[if cond { … }]` — 条件付きで展開します。
- `lift(v)` — 実行時の値（`Text`、`Int` など）を埋め込み可能なトークンに変換します。

### 展開結果のデバッグ {#debugging-the-expansion}

`verum expand-macros` コマンドや単体のマクロ展開ダンプ機能はありません。コンパイラの診断メッセージを活用し、生成された宣言の挙動を `verum check` と `verum run` で確認してください。

### より実用的な例 — `@derive(Getters)` {#a-more-useful-example-derive-getters}

```verum
@meta_macro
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
        assert_eq(f"{p}", "Pair {a: 1, b: 2}".to_string());
    }
}
```

### derive 実装のベストプラクティス {#best-practices-for-derives}

- **最小限のケイパビリティセットを使用する**: ほとんどの derive は `[TypeInfo, AstAccess]` のみで十分です。警告を出す場合は `CompileDiag` を、呼び出し間でキャッシュする場合は `MacroState` を追加してください。
- **誤用時には明確な診断メッセージを出す**: 黙って誤ったコードを生成する derive は、将来の長いデバッグ作業につながります。
- **`quote` を使用し、Verum ソースを文字列連結で組み立てない**: クォートシステムは衛生性（hygiene）を保証しますが、文字列連結では保証されません。
- **`quote` 内への展開には `format!` よりも `lift(value)` を優先する**: コードが簡潔になり、スパン情報も正しく保たれます。

### 関連項目 {#see-also}

- **[言語仕様 → メタプログラミング](/ja/docs/language/meta/overview)**
- **[meta](/ja/docs/stdlib/meta)** — コンテキスト、リフレクション、TokenStream。
