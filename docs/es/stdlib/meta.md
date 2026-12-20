---
sidebar_position: 1
title: meta
description: "Programación en tiempo de compilación: tokens, AST, reflexión, quote y contextos de capacidades."
status: partial
locale: "es"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/es/docs/stdlib/meta"
---

# `core.meta` — metaprogramación en tiempo de compilación {#core-meta-compile-time-metaprogramming}

`core.meta` proporciona la interfaz de metaprogramación en tiempo de compilación de la biblioteca estándar: flujos de tokens, cuasi-citación, rangos de código fuente, reflexión de tipos y elementos, análisis de atributos y `@cfg`, contextos de capacidades y metaprogramación de tácticas.

## Mapa de módulos {#module-map}

| Módulo | Función | Elementos clave |
|---|---|---|
| `core.meta.token` | Flujos de tokens y árboles léxicos | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Cuasi-citación y constructores de sintaxis | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Reflexión en tiempo de compilación sin sobrecarga | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Metadatos de atributos y `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Rangos y ubicaciones de código fuente | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Contextos de capacidades en compilación y manejadores AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Metaprogramación de tácticas sobre `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Comprobaciones en compilación para `@framework` y `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Atributos informativos de clasificación fundacional | Anotaciones de ejes Diakrisis |
| `core.meta.oracle` | Interfaz experimental de oráculo de sugerencias de prueba | Sugerencias no confiables verificadas antes de su aceptación |

## Leer un predicado de configuración {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` acepta un atributo `cfg`
con un argumento. Un identificador posicional representa una bandera. Una
cadena con nombre representa una clave y su valor. Para `@cfg(target_os = "linux")`,
llamar a `as_key_value()` sobre el predicado analizado devuelve `Maybe.Some` con
el par `("target_os", "linux")`. Los campos permanecen privados. Las banderas y
los predicados compuestos devuelven `Maybe.None` desde este descriptor de acceso.

Al construir metadatos, utilice `AttributeArg.named` con un
`MetaAttributeValue.string` para una condición con nombre. Un identificador con
nombre no puede sustituir a una cadena. Un hijo mal formado invalida toda la
expresión `all`, `any` o `not`. El lector de metadatos acepta como máximo 128
nodos de predicado a lo largo de cualquier ruta, contando la raíz.

## Véase también {#see-also}

- **[Lenguaje → metaprogramación](/es/docs/language/meta/overview)** — superficie de usuario.
- **[Lenguaje → atributos](/es/docs/language/attributes)** — las formas `@` que admite este módulo.
- **[proof](/es/docs/stdlib/proof)** — la reflexión de pruebas consume `TypeInfo` / `FunctionInfo`.
- **[referencia → tácticas](/es/docs/reference/tactics)** — nombres de las tácticas registradas a las que resuelve `Custom`.