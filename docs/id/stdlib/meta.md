---
sidebar_position: 1
title: meta
description: "Pemrograman waktu kompilasi — token, AST, refleksi, quote, konteks kapabilitas."
status: partial
locale: "id"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/id/docs/stdlib/meta"
---

# `core.meta` — Metaprogramming waktu kompilasi {#core-meta-compile-time-metaprogramming}

`core.meta` menyediakan permukaan metaprogramming waktu kompilasi dari pustaka
standar: aliran token, kuasi-kuotasi (quasi-quotation), rentang sumber,
refleksi tipe dan item, penguraian atribut dan `@cfg`, konteks kapabilitas,
serta metaprogramming taktik.

## Peta modul {#module-map}

| Modul | Peran | Item utama |
|---|---|---|
| `core.meta.token` | Aliran token dan pohon leksikal | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Kuasi-kuotasi dan pembangun sintaksis | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Refleksi waktu kompilasi tanpa overhead | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Metadata atribut dan `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Rentang dan lokasi sumber | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Konteks kapabilitas waktu kompilasi dan handle AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Metaprogramming taktik atas `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Pemeriksaan waktu kompilasi untuk `@framework` dan `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Atribut klasifikasi fondasional yang bersifat penasihat | Anotasi sumbu Diakrisis |
| `core.meta.oracle` | Antarmuka oracle saran bukti eksperimental | Saran tak tepercaya diverifikasi sebelum diterima |

## Membaca predikat konfigurasi {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` menerima atribut `cfg` dengan
satu argumen. Pengenal posisional merepresentasikan sebuah flag. String bernama
merepresentasikan sebuah kunci beserta nilainya. Untuk
`@cfg(target_os = "linux")`, pemanggilan `as_key_value()` pada predikat yang
diurai mengembalikan `Maybe.Some` yang berisi pasangan
`("target_os", "linux")`. Bidang-bidangnya tetap privat. Flag dan predikat
majemuk mengembalikan `Maybe.None` dari pengakses ini.

Saat membangun metadata, gunakan `AttributeArg.named` dengan
`MetaAttributeValue.string` untuk kondisi bernama. Pengenal bernama tidak
dapat menggantikan string. Anak yang cacat membatalkan keseluruhan ekspresi
`all`, `any`, atau `not`. Pembaca metadata menerima paling banyak 128 simpul
predikat di sepanjang jalur mana pun, termasuk akar.

## Lihat juga {#see-also}

- **[Bahasa → metaprogramming](/id/docs/language/meta/overview)** — permukaan pengguna.
- **[Bahasa → atribut](/id/docs/language/attributes)** — bentuk `@` yang didukung modul ini.
- **[proof](/id/docs/stdlib/proof)** — refleksi bukti mengonsumsi `TypeInfo` / `FunctionInfo`.
- **[referensi → taktik](/id/docs/reference/tactics)** — nama-nama taktik terdaftar yang dirujuk oleh `Custom`.
