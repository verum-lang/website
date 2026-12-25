---
sidebar_position: 1
title: meta
description: "Derleme zamanı programlama — belirteçler, AST, yansıma (reflection), quote, yetki bağlamları."
status: partial
locale: "tr"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/tr/docs/stdlib/meta"
---

# `core.meta` — Derleme zamanı metaprogramlama {#core-meta-compile-time-metaprogramming}

`core.meta`, standart kütüphanenin derleme zamanı metaprogramlama yüzeyini
sağlar: belirteç akışları (token streams), yarı-alıntılama (quasi-quotation),
kaynak aralıkları (source spans), tür ve öğe yansıması (reflection), öznitelik
ve `@cfg` ayrıştırma, yetki bağlamları ve taktik metaprogramlama.

## Modül haritası {#module-map}

| Modül | Rol | Temel öğeler |
|---|---|---|
| `core.meta.token` | Belirteç akışları ve sözcüksel ağaçlar | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Yarı-alıntılama ve sözdizimi oluşturucular | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Sıfır ek maliyetli derleme zamanı yansıması | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Öznitelik ve `@cfg` üst verisi | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Kaynak aralıkları ve konumları | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Derleme zamanı yetki bağlamları ve AST tutamaçları | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | `MetaTerm` üzerinde taktik metaprogramlama | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | `@framework` ve `@enact` için derleme zamanı denetimleri | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Tavsiye niteliğinde temel sınıflandırma öznitelikleri | Diakrisis eksen açıklamaları |
| `core.meta.oracle` | Deneysel kanıt önerisi kâhin (oracle) arayüzü | Kabul edilmeden önce doğrulanan güvenilmeyen öneriler |

## Yapılandırma yüklemi okuma {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute`, tek argümanlı bir `cfg`
özniteliğini kabul eder. Konumsal bir tanımlayıcı bir bayrağı temsil eder.
Adlandırılmış bir dizge ise bir anahtarı ve değerini temsil eder. `@cfg(target_os = "linux")`
için ayrıştırılan yüklem üzerinde `as_key_value()` çağrısı, `("target_os", "linux")`
çiftini içeren `Maybe.Some` döndürür. Alanlar gizli (private) kalır. Bayraklar
ve bileşik yüklemler bu erişimciden `Maybe.None` döndürür.

Üst veri oluştururken, adlandırılmış bir koşul için `AttributeArg.named` ile
birlikte `MetaAttributeValue.string` kullanın. Bir dizge yerine adlandırılmış
bir tanımlayıcı kullanılamaz. Bozuk bir alt öğe, tüm `all`, `any` veya `not`
ifadesini geçersiz kılar. Üst veri okuyucusu, kök dahil herhangi bir yol
boyunca en fazla 128 yüklem düğümünü kabul eder.

## Ayrıca bakınız {#see-also}

- **[Dil → metaprogramlama](/tr/docs/language/meta/overview)** — kullanıcı yüzeyi.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — bu modülün desteklediği `@` biçimleri.
- **[proof](/tr/docs/stdlib/proof)** — kanıt yansıması `TypeInfo` / `FunctionInfo` kullanır.
- **[başvuru → taktikler](/tr/docs/reference/tactics)** — `Custom` ifadesinin çözümlendiği kayıtlı taktiklerin adları.
