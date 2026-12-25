---
sidebar_position: 1
title: meta
description: Programação em tempo de compilação — tokens, AST, reflexão, quote, contextos de capacidade.
status: partial
locale: "pt-br"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/pt-br/docs/stdlib/meta"
---

# `core.meta` — Metaprogramação em tempo de compilação {#core-meta-compile-time-metaprogramming}

`core.meta` fornece a superfície de metaprogramação em tempo de compilação da
biblioteca padrão: fluxos de tokens, quasiquotação, spans de código-fonte, reflexão
de tipos e itens, análise de atributos e `@cfg`, contextos de capacidade e
metaprogramação de táticas.

## Mapa de módulos {#module-map}

| Módulo | Papel | Itens principais |
|---|---|---|
| `core.meta.token` | Fluxos de tokens e árvores léxicas | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | Quasiquotação e construtores de sintaxe | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Reflexão em tempo de compilação com custo zero | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | Metadados de atributos e `@cfg` | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | Spans de código-fonte e localizações | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | Contextos de capacidade em tempo de compilação e handles de AST | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | Metaprogramação de táticas sobre `MetaTerm` | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | Verificações em tempo de compilação para `@framework` e `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | Atributos consultivos de classificação fundacional | Anotações de eixo Diakrisis |
| `core.meta.oracle` | Interface experimental de oráculo de sugestão de provas | Sugestões não confiáveis verificadas antes da aceitação |

## Ler um predicado de configuração {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` aceita um atributo `cfg`
com um argumento. Um identificador posicional representa uma flag. Uma string nomeada
representa uma chave e seu valor. Para `@cfg(target_os = "linux")`, chamar
`as_key_value()` no predicado analisado retorna `Maybe.Some` contendo
o par `("target_os", "linux")`. Os campos permanecem privados. Flags e
predicados compostos retornam `Maybe.None` a partir desse acessor.

Ao construir metadados, use `AttributeArg.named` com um
`MetaAttributeValue.string` para uma condição nomeada. Um identificador nomeado
não pode substituir uma string. Um filho malformado invalida toda a
expressão `all`, `any` ou `not`. O leitor de metadados aceita no máximo
128 nós de predicado ao longo de qualquer caminho, contando a raiz.

## Veja também {#see-also}

- **[Linguagem → metaprogramação](/pt-br/docs/language/meta/overview)** — superfície para o usuário.
- **[Linguagem → atributos](/pt-br/docs/language/attributes)** — as formas com `@` suportadas por este módulo.
- **[proof](/pt-br/docs/stdlib/proof)** — a reflexão de provas consome `TypeInfo` / `FunctionInfo`.
- **[referência → táticas](/pt-br/docs/reference/tactics)** — nomes das táticas registradas às quais `Custom` resolve.
