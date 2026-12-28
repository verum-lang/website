---
title: Bir derive yazma
description: "Bir protokol gerçeklemesi üreten küçük bir meta fn."
locale: "tr"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/tr/docs/cookbook/write-a-derive"
---

# Bir derive yazma {#writing-a-derive}

Bir kaydın her alanını yazdıran bir `Display` gerçeklemesi —
`@derive(DisplayAll)` — oluşturacağız.

### Makro {#the-macro}

:::note{title="Kullanıcı tanımlı türetmeler için mevcut genişletme durumu"}
Özel bir derive işleyicisi kaydetmek için bir `meta fn` üzerinde `@derive_macro("Name")`
kullanılır. Bugün olağan derleme yolunda `@derive(...)` yerleşik türetmelere
(`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`) yönlendirilirken, kullanıcı tanımlı `@derive_macro` işleyicileri
`MetaRegistry` defterine kaydedilir ve uygulanmadığında `W0507` üretir. Bkz.
[Dil → Meta → Türetmeler](/tr/docs/language/meta/derives).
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

    // Alan başına biçimlendirme deyimlerini meta kodda hesaplayın: `$[for ...]`
    // bir liste/demete bağlı çıplak bir tanımlayıcı üzerinde yineler ve koşullar
    // `quote { ... }` içine eklenmeden önce meta kodda çalışır.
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

### Kullanımı {#using-it}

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

### Nasıl çalışır {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`**, derleme zamanı derive
işleyicisini adıyla `MetaRegistry` defterine kaydeder (`Text` adlarını tür
veya alan konumlarına eklerken, dize değişmezleri yerine tanımlayıcı
belirteçleri yaymaları için `Token.ident(...)` kullanılır).

**`using [TypeInfo, AstAccess, CompileDiag]`** ihtiyacımız olan ve
derleyici tarafından sağlanan üç yetenek bağlamını bildirir:

- `TypeInfo`: türün adını ve alanlarını oku.
- `AstAccess`: üretilen belirteçleri (tokens) `quote` ile oluştur.
- `CompileDiag`: `MetaSpan.call_site()` veya `field.span` gibi bir
  `MetaSpan` geçirerek derleme zamanı tanılamaları yay (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`,
  `emit_help(message, span)`).

**`TypeInfo.fields_of<T>()`** `List<FieldInfo>` döndürür — her girişte
`.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc` ve `.span` bulunur.

**`quote { … }`** hijyeniktir. Ara değer yerleştirme (interpolation)
biçimleri:

- `${expr}` — `expr` sonucunu (bir `TokenStream`) ekle.
- `$var` — `${var}` için kısa gösterim.
- `$[for x in list { … }]` — bir liste, dizi veya demete bağlı çıplak bir tanımlayıcı üzerinde yineleme (eklemeden önce koşulları ve dönüşümleri meta kodda hesaplayın).
- `lift(v)` — bir derleme zamanı değerini (`Text`, `Int`, vb.)
  eklenebilir bir belirtece dönüştür.

### Açılımı hata ayıklama {#debugging-the-expansion}

Bir `verum expand-macros` komutu veya bağımsız makro açılımı dökümü
yoktur. Derleyici tanılarını (`CompileDiag`) kullanın ve ortaya çıkan
bildirim davranışını `verum check` ve `verum run` ile denetleyin.

### Daha kullanışlı bir örnek — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Artık `@derive(Getters) type Point is { x: Float, y: Float };` üretilen
`.x()` ve `.y()` erişimci örüntüsünü gösterir.

### Bir derive'ı test etme {#testing-a-derive}

`verum test`, `tests/` altındaki `.vr` dosyalarında bulunan üst düzey `@test`
işlevlerini keşfeder (`src/` içindeki satır içi `@cfg(test) module tests`
bloklarını değil). Derive testlerini `tests/derives_test.vr` içine koyun:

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

### Derive'lar için en iyi uygulamalar {#best-practices-for-derives}

- **En küçük yetenek kümesini kullanın**. Çoğu derive yalnızca
  `[TypeInfo, AstAccess]` gerektirir; uyarılara veya hatalara
  ihtiyacınız varsa `CompileDiag`, çağrılar arası önbellekleme için
  `MacroState` ekleyin.
- **Yanlış kullanımda açık tanılar yayın**. Sessizce yanlış kod üreten
  bir derive, gelecekte saatler sürecek bir hata ayıklamadır.
- **`quote` kullanın — Verum kaynak kodunu metin olarak birleştirmeyin**.
  Quote sistemi hijyeni yönetir; metinler yönetmez.
- **Quote içine dize enterpolasyonu (`f"..."`) yerine `lift(value)` tercih edin**.
  Daha temizdir ve `MetaSpan` kökenini korur.

### Ayrıca bkz. {#see-also}

- **[Dil → metaprogramlama](/tr/docs/language/meta/overview)**
- **[meta](/tr/docs/stdlib/meta)** — bağlamlar, yansıma, `MetaSpan`, `TokenStream`.
