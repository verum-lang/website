---
title: Menulis derive
description: "Sebuah `meta fn` kecil yang menghasilkan implementasi protokol."
locale: "id"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "4ef4f7d40ac1dc0e"
slug: "/id/docs/cookbook/write-a-derive"
---

# Menulis derive {#writing-a-derive}

Kita akan membangun `@derive(DisplayAll)` — sebuah implementasi Display yang mencetak setiap
bidang dari suatu rekaman.

### Makronya {#the-macro}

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

### Menggunakannya {#using-it}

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

### Cara kerjanya {#how-it-works}

**`using [TypeInfo, AstAccess, CompileDiag]`** mendeklarasikan tiga
konteks kapabilitas yang kita perlukan:

- `TypeInfo`: membaca nama dan bidang-bidang tipe.
- `AstAccess`: menyusun token yang dihasilkan dengan `quote`.
- `CompileDiag`: memancarkan peringatan jika derive salah diterapkan.

**`TypeInfo.fields_of<T>()`** mengembalikan `List<FieldInfo>` — setiap
entri memiliki `.name`, `.type_name`, `.type_kind`, `.visibility`, dll.

**`quote { … }`** bersifat higienis. Bentuk interpolasinya:

- `${expr}` — menyisipkan hasil `expr` (sebuah `TokenStream`).
- `$var` — bentuk singkat dari `${var}`.
- `$[for x in iter { … }]` — pengulangan.
- `$[if cond { … }]` — kondisional.
- `lift(v)` — mengonversi nilai runtime (`Text`, `Int`, dll.) menjadi token
  yang dapat disisipkan.

### Men-debug ekspansi {#debugging-the-expansion}

Tidak ada perintah `verum expand-macros` atau dump ekspansi makro mandiri.
Gunakan diagnostik kompilator dan periksa perilaku deklarasi yang dihasilkan dengan
`verum check` dan `verum run`.

### Contoh yang lebih berguna — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Sekarang `@derive(Getters) type Point is { x: Float, y: Float };` mendapatkan
metode `.x()` dan `.y()` secara otomatis.

### Menguji sebuah derive {#testing-a-derive}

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

### Praktik terbaik untuk derive {#best-practices-for-derives}

- **Gunakan himpunan kapabilitas minimum**. Sebagian besar derive hanya memerlukan
  `[TypeInfo, AstAccess]`; tambahkan `CompileDiag` jika Anda perlu peringatan;
  `MacroState` untuk caching di seluruh pemanggilan.
- **Pancarkan diagnostik yang jelas saat salah penggunaan**. Derive yang diam-diam
  menghasilkan kode yang salah berarti berjam-jam debugging di masa depan.
- **Gunakan `quote` — jangan menggabungkan string kode sumber Verum**. Sistem quote
  menangani higienitas; string tidak.
- **Utamakan `lift(value)` daripada `format!` ke dalam quote**. Lebih bersih,
  dan menjaga span tetap tepat.

### Lihat juga {#see-also}

- **[Bahasa → Metapemrograman](/id/docs/language/meta/overview)**
- **[meta](/id/docs/stdlib/meta)** — konteks, refleksi, TokenStream.
