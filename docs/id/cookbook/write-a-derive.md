---
title: Menulis derive
description: "Sebuah meta fn kecil yang menghasilkan implementasi protokol."
locale: "id"
canonicalId: "cookbook/write-a-derive"
canonicalSha256: "65222e1531722c2c"
slug: "/id/docs/cookbook/write-a-derive"
---

# Menulis derive {#writing-a-derive}

Kita akan membangun `@derive(DisplayAll)` — sebuah implementasi `Display` yang
mencetak setiap bidang dari suatu rekaman.

### Makronya {#the-macro}

:::note{title="Status ekspansi saat ini untuk derive buatan pengguna"}
Pendaftaran penangan derive kustom menggunakan `@derive_macro("Name")` pada `meta fn`.
Pada jalur kompilasi biasa saat ini, `@derive(...)` mengirimkan ke derive bawaan
(`Clone`, `PartialEq`, `Eq`, `Hash`, `TypedRow`, `MysqlTypedRow`,
`Debug`, `Default`, `Serialize`, `Deserialize`, `Display`, `Error`, `Builder`,
`ShellRender`, `Command`), sedangkan penangan `@derive_macro` buatan pengguna
terdaftar di `MetaRegistry` dan menghasilkan `W0507` saat tidak diterapkan. Lihat
[Bahasa → Meta → Derive](/id/docs/language/meta/derives).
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

    // Hitung pernyataan pemformatan per bidang dalam kode meta: `$[for ...]`
    // melakukan iterasi atas pengidentifikasi polos yang terikat ke daftar/tupel,
    // dan kondisional berjalan di kode meta sebelum disisipkan ke `quote { ... }`.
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

### Menggunakannya {#using-it}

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

### Cara kerjanya {#how-it-works}

**`@derive_macro("DisplayAll")` + `public meta fn`** mendaftarkan penangan
derive waktu kompilasi berdasarkan nama di `MetaRegistry` (menyisipkan nama
`Text` ke posisi tipe atau bidang menggunakan `Token.ident(...)` sehingga
memancarkan token pengidentifikasi alih-alih literal string).

**`using [TypeInfo, AstAccess, CompileDiag]`** mendeklarasikan tiga
konteks kapabilitas yang disediakan kompilator yang kita perlukan:

- `TypeInfo`: membaca nama dan bidang-bidang tipe.
- `AstAccess`: menyusun token yang dihasilkan dengan `quote`.
- `CompileDiag`: memancarkan diagnostik waktu kompilasi (`emit_warning(message, span)`,
  `emit_error(message, span)`, `emit_note(message, span)`, `emit_help(message, span)`),
  dengan meneruskan `MetaSpan` seperti `MetaSpan.call_site()` atau `field.span`.

**`TypeInfo.fields_of<T>()`** mengembalikan `List<FieldInfo>` — setiap entri
memiliki `.name`, `.index`, `.type_name`, `.type_kind`, `.visibility`,
`.is_mutable`, `.attributes`, `.doc`, dan `.span`.

**`quote { … }`** bersifat higienis. Bentuk interpolasinya:

- `${expr}` — menyisipkan hasil `expr` (sebuah `TokenStream`).
- `$var` — bentuk singkat dari `${var}`.
- `$[for x in list { … }]` — pengulangan atas pengidentifikasi polos yang terikat ke daftar, larik, atau tupel (hitung kondisional dan transformasi dalam kode meta sebelum menyisipkan).
- `lift(v)` — mengonversi nilai waktu kompilasi (`Text`, `Int`, dll.)
  menjadi token yang dapat disisipkan.

### Men-debug ekspansi {#debugging-the-expansion}

Tidak ada perintah `verum expand-macros` atau dump ekspansi makro mandiri.
Gunakan diagnostik kompilator (`CompileDiag`) dan periksa perilaku deklarasi
yang dihasilkan dengan `verum check` dan `verum run`.

### Contoh yang lebih berguna — `@derive(Getters)` {#a-more-useful-example-derive-getters}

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

Sekarang `@derive(Getters) type Point is { x: Float, y: Float };` mengilustrasikan
pola pengakses `.x()` dan `.y()` yang dihasilkan.

### Menguji sebuah derive {#testing-a-derive}

`verum test` menemukan fungsi `@test` tingkat atas dalam berkas `.vr` di bawah
`tests/` (bukan `@cfg(test) module tests` sebaris di dalam `src/`). Letakkan
pengujian derive di `tests/derives_test.vr`:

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

### Praktik terbaik untuk derive {#best-practices-for-derives}

- **Gunakan himpunan kapabilitas minimum**. Sebagian besar derive memerlukan
  `[TypeInfo, AstAccess]`; tambahkan `CompileDiag` jika Anda perlu peringatan atau
  galat; `MacroState` untuk caching di seluruh pemanggilan.
- **Pancarkan diagnostik yang jelas saat salah penggunaan**. Derive yang diam-diam
  menghasilkan kode yang salah berarti berjam-jam debugging di masa depan.
- **Gunakan `quote` — jangan menggabungkan string kode sumber Verum**. Sistem quote
  menangani higienitas; string tidak.
- **Utamakan `lift(value)` daripada interpolasi string (`f"..."`) ke dalam quote**.
  Lebih bersih, dan menjaga asal-usul `MetaSpan`.

### Lihat juga {#see-also}

- **[Bahasa → Metapemrograman](/id/docs/language/meta/overview)**
- **[meta](/id/docs/stdlib/meta)** — konteks, refleksi, `MetaSpan`, `TokenStream`.
