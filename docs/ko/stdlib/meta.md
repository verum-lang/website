---
sidebar_position: 1
title: meta
description: "컴파일 타임 프로그래밍 — 토큰, AST, 리플렉션, 인용(quote), 기능(capability) 컨텍스트."
status: partial
locale: "ko"
canonicalId: "stdlib/meta"
canonicalSha256: "9505b4de26ccf914"
slug: "/ko/docs/stdlib/meta"
---

# `core.meta` — 컴파일 타임 메타프로그래밍 {#core-meta-compile-time-metaprogramming}

`core.meta`는 토큰 스트림, 준인용(quasi-quotation), 소스 스팬(source span), 타입 및 항목 리플렉션, 애트리뷰트 및 `@cfg` 파싱, 기능(capability) 컨텍스트, 전술(tactic) 메타프로그래밍 등 표준 라이브러리의 컴파일 타임 메타프로그래밍 인터페이스를 제공합니다.

## 모듈 맵 {#module-map}

| 모듈 | 역할 | 주요 항목 |
|---|---|---|
| `core.meta.token` | 토큰 스트림 및 어휘 트리 | `TokenStream`, `Token`, `TokenKind`, `TokenTree`, `TokenGroup`, `Delimiter`, `LexError` |
| `core.meta.quote` | 준인용 및 구문 빌더 | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | 오버헤드 없는 컴파일 타임 리플렉션 | `TypeKind`, `FieldInfo`, `VariantInfo`, `ProtocolInfo`, `FunctionInfo`, `GenericParam`, `Visibility`, `OwnershipInfo`, `MethodResolution` |
| `core.meta.attribute` | 애트리뷰트 및 `@cfg` 메타데이터 | `Attribute`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.span` | 소스 스팬 및 위치 정보 | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.contexts` | 컴파일 타임 기능 컨텍스트 및 AST 핸들 | `TypeInfo`, `AstAccess`, `CompileDiag`, `BuildAssets`, `MetaRuntime`, `MacroState`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `StageInfo`, `Hygiene`, `MetaExpr`, `Item`, `Pattern`, `Statement`, `MetaBlock` |
| `core.meta.tactic` | `MetaTerm` 기반 전술 메타프로그래밍 | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_normalise` |
| `core.meta.framework_hygiene` | `@framework` 및 `@enact` 컴파일 타임 검사 | `HygieneSeverity`, `HygieneDiagnostic`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable` |
| `core.meta.diakrisis_attrs` | 권고성 기초 분류(foundational classification) 애트리뷰트 | Diakrisis 축 주석 |
| `core.meta.oracle` | 실험적 증명 제안 오라클 인터페이스 | 수락 전 검증되는 신뢰되지 않은 제안 |

## 구성 술어(Configuration predicate) 읽기 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute`는 인자가 하나인 `cfg` 애트리뷰트를 받습니다. 위치 지정 식별자는 플래그를 나타냅니다. 이름 지정 문자열은 키와 그 값을 나타냅니다. `@cfg(target_os = "linux")`의 경우, 파싱된 술어에서 `as_key_value()`를 호출하면 `("target_os", "linux")` 쌍을 담은 `Maybe.Some`을 반환합니다. 필드는 비공개로 유지됩니다. 플래그와 복합 술어는 이 접근자에서 `Maybe.None`을 반환합니다.

메타데이터를 구성할 때는 이름 지정 조건에 대해 `MetaAttributeValue.string`과 함께 `AttributeArg.named`를 사용하십시오. 이름 지정 식별자는 문자열을 대신할 수 없습니다. 잘못된 형식의 하위 노드는 전체 `all`, `any` 또는 `not` 표현식을 무효화합니다. 메타데이터 리더는 루트를 포함하여 모든 경로에서 최대 128개의 술어 노드만 허용합니다.

## 관련 항목 {#see-also}

- **[언어 → 메타프로그래밍](/ko/docs/language/meta/overview)** — 사용자 인터페이스.
- **[언어 → 애트리뷰트](/ko/docs/language/attributes)** — 이 모듈이 지원하는 `@` 형식.
- **[proof](/ko/docs/stdlib/proof)** — 증명 리플렉션은 `TypeInfo` / `FunctionInfo`를 사용합니다.
- **[참조 → 전술(tactics)](/ko/docs/reference/tactics)** — `Custom`이 해석하는 등록된 전술 이름 목록.
