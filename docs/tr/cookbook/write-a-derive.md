---
title: Bir derive yazma
description: "Bir protokol gerçeklemesi üreten küçük bir `meta fn`."
locale: "tr"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/tr/docs/cookbook/write-a-derive"
---

# Bir derive yazma {#writing-a-derive}

Bir kaydın her alanını yazdıran bir Display gerçeklemesi —
`@derive(DisplayAll)` — oluşturacağız.

### Makro {#the-macro}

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

### Kullanımı {#using-it}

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

### Nasıl çalışır {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** ihtiyacımız olan üç
yetenek bağlamını bildirir:

- `TypeInfo`: türün adını ve alanlarını oku.
- `AstAccess`: üretilen belirteçleri (tokens) `quote` ile oluştur.
- `CompileDiag`: derive yanlış uygulandığında uyarılar yay.

**`TypeInfo.fields_of<T>()`** `List<FieldInfo>` döndürür — her girişte
`.name`, `.type_name`, `.type_kind`, `.visibility` vb. bulunur.

**`quote { … }`** hijyeniktir. Ara değer yerleştirme (interpolation)
biçimleri:

- `${expr}` — `expr` sonucunu (bir `TokenStream`) ekle.
- `$var` — `${var}` için kısa gösterim.
- `$[for x in iter { … }]` — yineleme.
- `$[if cond { … }]` — koşullu.
- `lift(v)` — bir çalışma zamanı değerini (`Text`, `Int`, vb.)
  eklenebilir bir belirtece dönüştür.

### Açılımı hata ayıklama {#debugging-the-expansion}

Bir `verum expand-macros` komutu veya bağımsız makro açılımı dökümü
yoktur. Derleyici tanılarını kullanın ve ortaya çıkan bildirim
davranışını `verum check` ve `verum run` ile denetleyin.

### Daha kullanışlı bir örnek — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Artık `@derive(Getters) type Point is { x: Float, y: Float };`
kendiliğinden `.x()` ve `.y()` metotlarına sahip olur.

### Bir derive'ı test etme {#testing-a-derive}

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

### Derive'lar için en iyi uygulamalar {#best-practices-for-derives}

- **En küçük yetenek kümesini kullanın**. Çoğu derive yalnızca
  `[TypeInfo, AstAccess]` gerektirir; uyarılara ihtiyacınız varsa
  `CompileDiag`, çağrılar arası önbellekleme için `MacroState` ekleyin.
- **Yanlış kullanımda açık tanılar yayın**. Sessizce yanlış kod üreten
  bir derive, gelecekte saatler sürecek bir hata ayıklamadır.
- **`quote` kullanın — Verum kaynak kodunu metin olarak birleştirmeyin**.
  Quote sistemi hijyeni yönetir; metinler yönetmez.
- **Quote içine `format!` yerine `lift(value)` tercih edin**. Daha
  temizdir ve kaynak aralıklarını (spans) doğru korur.

### Ayrıca bkz. {#see-also}

- **[Dil → metaprogramlama](/tr/docs/language/meta/overview)**
- **[meta](/tr/docs/stdlib/meta)** — bağlamlar, yansıma, TokenStream.
