---
sidebar_position: 1
title: meta
description: "컴파일 타임 메타프로그래밍 — 기능(capability) 컨텍스트, 토큰 스트림, 준인용(quasi-quotation), 리플렉션, 애트리뷰트, 스팬, 전술(tactic) 메타프로그래밍 및 위생(hygiene)."
status: partial
status_detail: "인터프리터 적합성 테스트는 core.meta 전반의 순수 데이터 표면을 다룹니다(attribute, quote, span, token, contexts는 partial; mod, reflection, tactic, oracle, diakrisis_attrs, framework_hygiene는 regression-only). 컴파일러가 제공하는 컨텍스트 디스패처는 독립 실행형 런타임 라이브러리가 아니라 컴파일러의 컴파일 타임 메타 평가기 내부에서 실행됩니다."
locale: "ko"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/ko/docs/stdlib/meta"
---

# `core.meta` — 컴파일 타임 메타프로그래밍 {#core-meta-compile-time-metaprogramming}

`core.meta`는 컴파일 타임 메타프로그래밍을 위한 Verum 표준 라이브러리 인터페이스입니다.
표준 라이브러리 계층 아키텍처(`core/rings.toml`)의 **Ring 4 (`language-services`)**에
위치하며, 런타임 오버헤드 없이 컴파일 타임에만 실행되고 `@cfg(runtime = "embedded")` 및
`@cfg(runtime = "no_runtime")`를 포함한 모든 런타임 프로필에서 동일하게 동작합니다.

컴파일 타임 코드 생성, `@derive` 매크로, 타입이나 레이아웃 인트로스펙션, 빌드 타임
에셋 임베딩, AST 변환, 컴파일 타임 진단, N단계 스테이지드(staged) 메타프로그래밍
또는 전술(tactic) 메타프로그래밍이 필요할 때 `core.meta`를 사용하십시오. 매개변수적
다형성으로 충분한 경우에는 일반 제네릭과 프로토콜을 먼저 사용하고, 런타임 의존성
주입에는 `core.context`를 사용하시기 바랍니다.

## 빠른 시작 {#quick-start}

컴파일 타임 매크로 확장 없이 순수 소스 위치와 토큰 스트림을 검사할 수 있습니다:

```verum
mount core.meta.span.{SourceLocation};
mount core.meta.token.{TokenStream};

fn main() {
    let loc = SourceLocation.new("src/main.vr", 12, 5, 180);
    assert_eq(loc.display(), "src/main.vr:12:5");
    let ts = TokenStream.empty();
    assert(ts.is_empty());
    assert_eq(ts.len(), 0);
    print(f"meta ok: loc={loc.display()}, tokens={ts.len()}\n");
}
```

## 아키텍처 및 컨텍스트 계층 {#architecture-and-context-hierarchy}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    META PROGRAMMING ARCHITECTURE                        │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  CAPABILITY CONTEXTS (compiler-provided, 0 ns runtime overhead)         │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ BuildAssets │ │ TypeInfo │ │ AstAccess │ │ CompileDiag │ │Hygiene │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐ ┌────────┐ │
│  │ MetaRuntime │ │MacroState│ │ StageInfo │ │ CodeSearch  │ │ Schema │ │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘ └────────┘ │
│  ┌─────────────┐ ┌──────────┐ ┌───────────┐ ┌─────────────┐            │
│  │ ProjectInfo │ │SourceMap │ │ DepGraph  │ │  MetaBench  │            │
│  └─────────────┘ └──────────┘ └───────────┘ └─────────────┘            │
│                                  │                                      │
│                                  ▼                                      │
│  TOKEN & AST PIPELINE                                                   │
│  TokenStream ──► parse_*() ──► AST Nodes ──► to_tokens() ──► Output    │
│  quote { ... } ($ident, ${expr}, $[for ...]) ──► TokenStream            │
└─────────────────────────────────────────────────────────────────────────┘
```

메타 기능은 순수 연산부터 전체 빌드 타임 도구의 영역까지 계층화되어 있습니다:

- **Level 0 — 순수 연산**: `meta fn` 내부의 산술, `Text`, 컬렉션, 제어 흐름 및 패턴 매칭에는 컨텍스트가 필요하지 않습니다.
- **Level 1 — 타입 인트로스펙션**: `TypeInfo`는 필드, 배리언트, 제네릭, 프로토콜, 메모리 레이아웃, 소유권 의미론 및 메서드를 검사합니다.
- **Level 2 — 구문 및 위생(hygiene)**: `AstAccess`, `Hygiene`, `TokenStream` 및 `quote { ... }`는 Verum 코드를 위생적으로 파싱, 변환, 포맷팅 및 생성합니다.
- **Level 3 — 빌드 리소스 및 진단**: `BuildAssets`는 읽기 전용 프로젝트 파일을 로드하며, `CompileDiag`는 오류, 경고, 참고 및 구조화된 수정 제안을 내보냅니다.
- **Level 4 — 메타 런타임, 스테이징 및 도구**: `MetaRuntime`, `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph` 및 `MetaBench`는 메모이제이션, N단계 스테이징, 코드베이스 검색, 스키마 검증 및 컴파일 타임 프로파일링을 지원합니다.

### 메타 컨텍스트 선택하기 {#choosing-a-meta-context}

| `meta fn` 내부 작업 | 컨텍스트 (`core.meta.contexts`) | 대표적인 연산 |
|---|---|---|
| 구조체 필드, 열거형 배리언트 또는 레이아웃 검사 | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| 입력 구문 파싱 또는 순회 | `AstAccess` | 토큰 스트림을 불투명 AST 핸들로 파싱합니다 |
| 충돌 없는 로컬 식별자 생성 | `Hygiene` | `Hygiene.gensym("guard")` |
| 컴파일 타임 오류, 경고 또는 수정 힌트 방출 | `CompileDiag` | `MetaSpan`에 고정된 구조화된 진단 정보 |
| 빌드 타임 파일 및 스키마 임베딩 또는 검증 | `BuildAssets`, `Schema`, `ProjectInfo` | 읽기 전용 에셋 로딩 및 매니페스트 조회 |
| 스테이지드 평가 간 상태 유지 | `MacroState`, `StageInfo`, `MetaRuntime` | 메모이제이션 및 N단계 스테이징 제어 |

### 런타임 컨텍스트와의 동형성 {#isomorphism-with-runtime-contexts}

메타 컨텍스트는 `core.context`의 런타임 컨텍스트와 동일한 `using` 구문 및 대수적 규율을 공유하지만, 컴파일러가 암묵적으로 제공합니다:

| 측면 | 런타임 컨텍스트 (`core.context`) | 메타 컨텍스트 (`core.meta.contexts`) |
|---|---|---|
| 선언 | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| 제공자 | 명시적 `provide C = value` | 컴파일러가 암묵적으로 제공 |
| 오버헤드 | 런타임 슬롯 조회 (~2–30 ns) | 런타임 오버헤드 없음 (컴파일 타임) |
| 컨텍스트 그룹 | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| 부정 바운드 | `using [!Database]` | `using [!BuildAssets]` |
| 암묵적 순수성 | 옵트인 (`pure fn`) | 항상 순수함 (`meta fn`은 암묵적으로 순수함) |

:::note{title="마운트 경로: 통합 재내보내기 vs 컨텍스트"}
`core.meta`는 통합 루트에서 핵심 데이터 타입(`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, 리플렉션 레코드,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
진단/검색/벤치마크 레코드 및 `framework_hygiene` 심볼)을 재내보내기합니다.

**14개 기능 컨텍스트**와 **15개 `using` 컨텍스트 그룹**은 통합 루트에서 재내보내기되지
**않습니다**. `core.meta.contexts`에서 명시적으로 마운트하십시오:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

`using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`와 같은
컨텍스트 그룹은 `core.meta.contexts`에 선언되어 있습니다. 모듈 간 메타 함수를 작성할 때는
`mount` 및 `using [...]` 절에 구성 컨텍스트를 명시적으로 나열하십시오.

특수 하위 모듈(`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`)은 정규화된 경로로 마운트합니다.
:::

## 빠른 시작: `@derive` 매크로 작성하기 {#quick-start-writing-a-derive-macro}

```verum
mount core.meta.{TokenStream, TypeKind};
mount core.meta.token.Token;
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};

@derive_macro("Debug")
meta fn derive_debug<T>() -> TokenStream using [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene] {
    let kind = TypeInfo.kind_of<T>();
    if !(kind is TypeKind.Struct) {
        CompileDiag.emit_error(
            f"derive_debug only supports record types, found {kind.name()}",
            Hygiene.call_site(),
        );
        return TokenStream.empty();
    }

    let type_name_text = TypeInfo.simple_name_of<T>();
    let type_ident = Token.ident(type_name_text.clone());
    let fields = TypeInfo.fields_of<T>();

    quote {
        implement Debug for $type_ident {
            fn fmt_debug(&self, f: &mut Formatter) -> Result<(), FormatError> {
                f.write_str(${type_name_text})?;
                f.write_str(" { ")?;
                $[for field in fields {
                    let fname = Token.ident(field.name.clone());
                    f.write_str(${field.name})?;
                    f.write_str(": ")?;
                    f.write_str(f"{self.$fname:?}")?;
                    f.write_str(", ")?;
                }]
                f.write_str("}")
            }
        }
    }
}
```

## 모듈 맵 {#module-map}

| 모듈 | 역할 | 주요 항목 |
|---|---|---|
| `core.meta` | 통합 재내보내기, 출력, 오류 및 기본 제한 | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | 컴파일러 제공 기능 컨텍스트, 컨텍스트 그룹 및 AST 핸들 | 14개 컨텍스트, 15개 `using` 그룹, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | 토큰 스트림, 균형 잡힌 토큰 트리 및 어휘 프리미티브 | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | 준인용 내부 구현 및 프로그래밍 방식 구문 빌더 | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | 오버헤드 없는 컴파일 타임 타입 및 레이아웃 인트로스펙션 | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | 애트리뷰트 메타데이터 및 `@cfg` / `@derive` / `@repr` 파서 | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | 소스 스팬, 위생 사이트 및 다중 스팬 진단 | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | 권고성 기초 분류(foundational classification) 애트리뷰트 | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | `@framework` 및 `@enact`용 컴파일 타임 위생 규칙 (R1–R3) | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | 추상 전술 메타프로그래밍 대수 | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | 실험적 증명 제안 오라클 인터페이스 | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## 기능 컨텍스트 (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

14개 컨텍스트 모두 `@compiler_provided` 어노테이션이 지정되어 있습니다. 호출자와 도구가
빌드 타임 영향 범위를 감사할 수 있도록 메타 함수에 필요한 가장 좁은 범위의 컨텍스트나
컨텍스트 그룹만 요청하십시오.

### 핵심 및 코드 생성 컨텍스트 {#core-and-code-generation-contexts}

| 컨텍스트 | 목적 | 주요 연산 |
|---|---|---|
| `BuildAssets` | 읽기 전용, 캐시된 프로젝트 에셋 로딩(`..` 경로 순회 불가, 쓰기 불가, 네트워크 불가) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | 컴파일 타임 타입, 프로토콜, 레이아웃, 소유권 및 메서드 리플렉션 | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | 파싱, 복구 파싱, AST 방문자, 프리티 프린팅 및 매크로 입력 접근 | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | 컴파일러 오류, 경고, 참고, 도움말 메시지 및 구조화된 진단 출력 | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | 스팬 사이트, 고유 심볼 및 호출 ID에 대한 통합 위생 파사드 | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### 런타임, 캐싱 및 스테이징 컨텍스트 {#runtime-caching-and-staging-contexts}

| 컨텍스트 | 목적 | 주요 연산 |
|---|---|---|
| `MetaRuntime` | 크레이트/모듈 식별 정보, 런타임 프로필, 리소스 제한, `Verum.toml` 설정 및 빌드 환경 | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | 컴파일 단위 캐싱, 메모이제이션, 호출 카운터 및 증분 의존성 등록 | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | N단계 스테이지드 메타프로그래밍 질의, 일관성 검증, 스테이지 제한 및 생성 추적 | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### 분석, 도구 및 검증 컨텍스트 {#analysis-tooling-and-validation-contexts}

| 컨텍스트 | 목적 | 주요 연산 |
|---|---|---|
| `CodeSearch` | 함수, 타입, 사용처, AST 패턴 및 모듈 그래프에 대한 코드베이스 전체 검색 | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | 패키지 메타데이터, 의존성, Cargo 스타일 피처, 타깃 트리플/아키텍처/엔디안 및 빌드 경로 | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | 생성된 스코프 추적 및 생성된 스팬을 소스 스팬으로 역매핑 | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | 선언형 스키마에 대한 생성된 `TokenStream` 출력의 구조적 검증 | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | 모듈 의존성 질의, 순환 탐지, 위상/컴파일 순서 및 SCC | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | 컴파일 타임 타이밍, 메모리 사용량 추적 및 카운터(`--bench-meta`로 보고됨) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### 스테이지 일관성 규칙 {#stage-coherence-rule}

N단계 스테이지드 메타프로그래밍에서 Stage `0`은 런타임 코드이고, Stage `1`은 표준
`meta fn`이며, Stage `N`은 `meta(N) fn`으로 선언됩니다. 모든 `quote { ... }` 블록은
스테이지를 **정확히 1단계** 낮춥니다:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

컴파일러는 유효하지 않은 스테이지 수준(`E1001`), 낮은 스테이지에서 높은 스테이지 함수 호출(`E1002`),
인용(quote) 스테이지 불일치(`E1003`), 스테이지 경계를 넘은 런타임 값 반환(`E1004`),
순환 스테이지 의존성(`E1005`)을 거부합니다.

### 지원 AST 및 유틸리티 타입 {#supporting-ast-and-utility-types}

`core.meta.contexts`는 또한 컴파일러 불투명 AST 핸들(`MetaExpr`, `Type`, `Item`,
`Pattern`, `Statement`, `MetaBlock`), 복구 파싱 캐리어(`ParseResult<T>`, `MetaParseError` —
루트에서 `ParseError`로 재내보내기됨), 포맷팅 옵션(`default()` / `compact()`가 있는 `FormatOptions`와
`BraceStyle.{SameLine, NextLine, Adaptive}`), 구조화된 진단(`DiagnosticBuilder`,
`DiagnosticSeverity.{Error, Warning, Note, Help}`, `SpanLabel`, `Suggestion`,
`SuggestionKind.{Note, Help, Fix}`), 그리고 검색/스키마/스테이징/벤치마크 레코드
(`AssetMetadata`, `CacheStats`, `StageRecord`, `TraceMarker`, `InvocationId`,
`FunctionSearchResult`, `TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`,
`ItemInfo`, `ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`, `BenchStats`)를
정의합니다.

---

## 컨텍스트 그룹 (`core.meta.contexts`) {#context-groups-core-meta-contexts}

15개 `using` 그룹은 모두 `core.meta.contexts`에 정의되어 있습니다:

| 그룹 | 포함된 컨텍스트 | 대표 용도 |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | 일상적인 위생적 매크로 및 코드 생성 |
| `MetaFull` | 14개 메타 컨텍스트 전체 | 포괄적 메타 프로그램(꼭 필요한 경우에만 사용) |
| `MetaTypes` | `TypeInfo` | 최소 권한의 순수 타입 인트로스펙션 |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | I/O나 캐싱 없는 순수 구문 변환 |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | 파일 I/O가 없음을 보장하는(`!BuildAssets`) 풍부한 컴파일 타임 로직 |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | 메모이제이션 및 위생을 갖춘 `@derive` 매크로 |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | 프로젝트 파일도 읽는 애트리뷰트 매크로 |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | 다단계 `meta(N) fn` 코드 생성기 |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | 레지스트리 생성 및 패턴 기반 코드베이스 분석 |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | 타깃 또는 피처 조건부 코드 생성 |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | 정밀한 생성기-소스 스팬 맵을 내보내는 코드 생성기 |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | 생성된 토큰을 스키마와 대조 검증하는 코드 생성기 |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | 아키텍처 및 순환 검사 빌드 체크 |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | `--bench-meta`로 프로파일링되는 계측 매크로 |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | 전체 분석, 검증 및 프로파일링 스위트 |

---

## 토큰 스트림 (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream`은 균형 잡힌 소스 코드를 `TokenTree` 노드의 시퀀스와 이를 포괄하는
`MetaSpan`으로 표현합니다. `Clone`, `Add`(`+`를 통한 스트림 연결), `Debug` 및
`Display`를 구현합니다.

### 핵심 타입 {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // 가시적 문자 없는 그룹화

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // 다른 구두점 토큰이 바로 뒤따름 (예: `->`, `&&`)
    | Alone;        // 다음 토큰과 분리됨

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`, `Token`, `TokenGroup` API {#tokenstream-token-and-tokengroup-api}

| 타입 | 생성자 및 메서드 |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (인트린직), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| `TokenStream` 검사 | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| `TokenStream` 편집 | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (핵심 예약 키워드 `let`, `fn`, `is` 및 문맥 키워드 `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await` 등 지원) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (`message` 기준으로 `Display`, `Debug`, `PartialEq`, `Eq` 구현) |

### 예제: 토큰 래핑 및 검사 {#example-wrapping-and-inspecting-tokens}

```verum
mount core.meta.token.{TokenStream, Delimiter, Literal, Spacing};

meta fn make_pair_tokens(lhs: Int, rhs: Int) -> TokenStream {
    let body = TokenStream.literal(Literal.int(lhs))
        .append(TokenStream.punct(',', Spacing.Alone))
        .append(TokenStream.literal(Literal.int(rhs)));
    body.wrap(Delimiter.Parenthesis)
}
```

---

## 준인용 및 구문 빌더 (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### `quote { ... }` 보간 구문 {#quote-interpolation-syntax}

파서는 `quote { ... }`를 `ExprKind::Quote`로 직접 파싱하며, 메타 평가기는 컴파일 타임 평가 중에 스플라이스를 `TokenStream`으로 확장합니다. `Text` 값을 스플라이스하면 문자열 리터럴 토큰이 방출되므로, 타입이나 필드 이름 위치에 스플라이스할 때는 식별자 이름을 `Token.ident(...)`로 감싸야 합니다.

| 구문 | 의미 | 예제 |
|---|---|---|
| `$ident` | 스코프 내 변수 보간 | `let $name = 0;` |
| `${expr}` | 메타 표현식을 평가하고 토큰을 스플라이스(splice) | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | 이터레이터를 순회하며 인용된 토큰 반복 생성 | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | 바깥쪽 quote 계층(`N-2`, `N-3`)을 대상으로 하는 다단계 스플라이스 | `quote { quote { $$outer_expr } }` |

### `ToTokens` 프로토콜 {#totokens-protocol}

`core.meta.contexts`에 정의된 `ToTokens`는 컴파일 타임에 `TokenStream`으로 변환할 수 있는
타입을 표시합니다:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern`, `TokenStream`에 대한
내장 구현이 제공됩니다.

### `QuoteBuilder`, `GroupBuilder` 및 헬퍼 {#quotebuilder-groupbuilder-and-helpers}

구문 구조가 동적으로 결정될 때 `core.meta.quote`는 플루언트 빌더 API와 자유 헬퍼 함수를
제공합니다:

| 항목 | 연산 |
|---|---|
| `QuoteBuilder` 생성자 | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| `QuoteBuilder` 토큰 및 리터럴 | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| `QuoteBuilder` 그룹 | `paren_open()`, `brace_open()`, `bracket_open()` (`GroupBuilder` 반환), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| `QuoteBuilder` 스플라이스 및 템플릿 | `splice(ts)`, `interpolate<T: ToTokens>(v)` (`AstAccess` 사용), `join<T: ToTokens>(items, sep)` (`AstAccess` 사용), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| 자유 함수 | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### 예제: 레코드 정의를 동적으로 구축하기 {#example-building-a-record-definition-dynamically}

```verum
mount core.meta.token.TokenStream;
mount core.meta.quote.QuoteBuilder;

meta fn build_record(name: Text, fields: List<(Text, Text)>) -> TokenStream {
    let mut body = QuoteBuilder.new()
        .keyword("type")
        .ident(name)
        .keyword("is")
        .brace_open();

    for (field_name, field_type) in fields {
        body = body.ident(field_name).punct(':').ident(field_type).punct(',');
    }

    body.close().punct(';').build()
}
```

---

## 컴파일 타임 리플렉션 (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection`은 `TypeInfo`가 반환하는 메타데이터 레코드를 정의합니다.
모든 리플렉션은 런타임 비용 없이 컴파일 타임에 해석됩니다.

### `TypeKind` {#typekind}

`TypeKind`는 17개의 배리언트를 가집니다: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer`, `Unknown`. 헬퍼 메서드:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()`, `name() -> Text`.

### 리플렉션 메타데이터 레코드 {#reflection-metadata-records}

| 타입 | 주요 필드 및 메서드 |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; 메서드 `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; 메서드 `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; 메서드 `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; 메서드 `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; 메서드 `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; 메서드 `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; 메서드 `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; 메서드 `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; 메서드 `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; 메서드 `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; 메서드 `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; 메서드 `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### 예제: 컴파일 타임에 패딩과 소유권 감사하기 {#example-auditing-padding-and-ownership-at-compile-time}

```verum
mount core.meta.contexts.{TypeInfo, CompileDiag, Hygiene};

meta fn assert_packed_and_thread_safe<T>() using [TypeInfo, CompileDiag, Hygiene] {
    let ownership = TypeInfo.ownership_of<T>();
    if !ownership.is_thread_safe() {
        CompileDiag.emit_error(
            f"Type '{TypeInfo.name_of<T>()}' must be Send + Sync",
            Hygiene.call_site(),
        );
    }

    for layout in TypeInfo.memory_layout_of<T>() {
        if layout.has_padding() {
            CompileDiag.emit_warning(
                f"Field '{layout.name}' has {layout.padding_before} byte(s) of leading padding at offset {layout.offset}",
                Hygiene.call_site(),
            );
        }
    }
}
```

---

## 애트리뷰트 및 `@cfg` 술어 (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute`는 항목, 필드, 배리언트, 매개변수 또는 모듈에 부착된 모든 `@name`,
`@name = value` 또는 `@name(args...)` 애너테이션을 표현합니다.

| 타입 | 배리언트 / 주요 메서드 |
|---|---|
| `Attribute` | 생성자 `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; 접근자 `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; 검사 `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; 생성자 `ident`, `string`, `int`, `bool`; 검사 `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; 메서드 `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (인트린직) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### 구성 술어 읽기 {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute`는 인자가 하나인 `cfg` 애트리뷰트를
받습니다. 위치 지정 식별자는 플래그를 나타냅니다. 이름 지정 문자열은 키와 그 값을
나타냅니다. `@cfg(target_os = "linux")`의 경우, 파싱된 술어에서 `as_key_value()`를
호출하면 `("target_os", "linux")` 쌍을 담은 `Maybe.Some`을 반환합니다. 필드는 비공개로
유지됩니다. 플래그와 복합 술어는 이 접근자에서 `Maybe.None`을 반환합니다.

메타데이터를 프로그래밍 방식으로 구성할 때는 이름 지정 조건에 대해
`MetaAttributeValue.string`과 함께 `AttributeArg.named`를 사용하십시오. 이름 지정
식별자는 문자열을 대신할 수 없습니다. 잘못된 형식의 하위 노드는 전체 `all`, `any`
또는 `not` 표현식을 무효화합니다. 메타데이터 리더는 루트를 포함하여 모든 경로에서
최대 **128개의 술어 노드**만 허용합니다.

```verum
mount core.meta.attribute.{Attribute, AttributeArg, MetaAttributeValue, CfgPredicate};

fn read_os_predicate() {
    let arg = AttributeArg.named("target_os", MetaAttributeValue.string("linux"));
    let attr = Attribute.with_args("cfg", [arg]);

    if let Maybe.Some(pred) = CfgPredicate.from_attribute(&attr) {
        assert_eq(pred.as_key_value(), Maybe.Some(("target_os", "linux")));
    }
}
```

---

## 소스 스팬 및 위치 (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

소스 스팬은 `core.meta` 전역에서 `MetaSpan`으로 명명됩니다(`core.tracing`의 추적 스팬과
구분됨). 모든 `MetaSpan`은 불투명 소스 ID, 위생 컨텍스트 ID 및
`SpanFlags { is_expansion, is_synthetic, is_hidden }`을 지닙니다.

| 타입 | 생성자 및 메서드 |
|---|---|
| `MetaSpan` | 위생 사이트(컴파일러 인트린직): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; 검사: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; 변환: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; 술어: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; 프로토콜: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (`IntoIterator` 구현, 기본 스팬을 먼저 포함하여 `(MetaSpan, Maybe<Text>)`를 산출) |

- 사용자 대상 진단과 호출자 스코프에서 해석되어야 하는 생성 코드에는 `call_site()`를 사용하십시오.
- 호출자 식별자와 충돌해서는 안 되는 내부 헬퍼 바인딩에는 `def_site()`를 사용하십시오.
- 바인딩이 매크로 내부 이름을 `def_site()`에서 해석하면서 진단은 `call_site()`에 보고해야 할 때는 `mixed_site()`를 사용하십시오.

---

## 출력, 오류 및 리소스 제한 (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput` 프로토콜 {#metaoutput-protocol}

`MetaOutput`을 구현하는 타입은 `meta fn` 진입점에서 반환할 수 있습니다:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

내장 컴파일러 출력은 `TokenStream`(코드 방출), `()`(진단 또는 부수 효과 전용 메타 함수)
및 `T: MetaOutput`인 `Result<T, E>`입니다.

### `MetaError` 및 `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;`는 13개 `MetaError` 배리언트 전반에
걸쳐 구조화된 컴파일 타임 실패를 전달합니다. `err.message() -> Text`를 호출하면 사람이 읽을 수
있는 진단 문자열을 포맷팅합니다.

| 배리언트 | 필드 | 의미 |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | 요청된 `BuildAssets` 경로가 존재하지 않음 |
| `AssetReadError` | `{ path: Text, reason: Text }` | 에셋을 읽거나 UTF-8로 디코딩할 수 없음 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | AST 조작 중 구문 오류 발생 |
| `ParseFailed` | `(List<ParseError>)` | 복구 파서가 하나 이상의 파싱 오류를 수집함 |
| `TypeError` | `{ expected: Text, found: Text }` | 리플렉션 또는 메타 평가 중 타입 불일치 |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | 메타 호출 스택이 설정된 재귀 제한을 초과함 |
| `IterationLimit` | `{ count: Int, limit: Int }` | 메타 루프가 설정된 반복 예산을 초과함 |
| `MemoryLimit` | `{ used: Int, limit: Int }` | 메타 평가기가 메모리 예산을 초과함 |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | 메타 실행이 벽시계 타임아웃을 초과함 |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | 활성 컨텍스트에서 지원되지 않는 연산 |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` 캐시 직렬화 또는 조회 실패 |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | 리플렉션 메서드 조회 실패 |
| `Other` | `{ message: Text }` | 분류되지 않은 메타 오류 |

### 기본 리소스 제한 및 버전 상수 {#default-resource-limits-and-version-constants}

| 상수 | 타입 | 기본값 |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30초) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## 특수 메타 하위 모듈 {#specialized-meta-submodules}

### 권고성 기초 애트리뷰트 (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

이 모듈은 핵심 문법을 확장하지 않고 일반 Verum 함수를 통해 다섯 가지 권고성
애트리뷰트를 파싱합니다. 각 `parse_*` 함수는 `&Attribute`를 검증하여 일치하면
`Maybe<T>`를, 형식이 잘못된 입력이면 `Maybe.None`을 반환합니다.

:::note{title="권고성 분류기 vs 계산 속성(computational properties)"}
Verum은 컴파일 타임에 **계산 속성**(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`)을
통해 부수 효과를 추적하며, 대수적 효과(algebraic effects)는 존재하지 않습니다.
`core.meta.diakrisis_attrs`가 파싱하는 `@effect(<kind>)` 애트리뷰트는 컴파일러
디스패치를 변경하지 않는 권고성 기초 분류기(Kleisli 범주 메타데이터)입니다.
:::

| 애트리뷰트 구문 | 파서 및 반환 타입 | 허용 인자 |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | `DiakrisisEffectKind.from_ident`(별칭 `EffectKind`)가 대소문자를 구분하지 않고 파싱하는 위치 지정 식별자 1개: `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | `InfinityLevel`을 생성하는 위치 지정 인자 1개: 음이 아닌 정수 `Finite(n)`, `omega` (`Omega`), 또는 `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | 순서 무관 이름 지정 인자: `epsilon` (문자열) 및 `depth` (음이 아닌 `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | 인자 0개 |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | 인자 0개(기본값 `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), 음이 아닌 위치 지정 `Int` 1개, 또는 이름 지정 `bound = <int>` |

### 프레임워크 및 실행 위생 (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

`@framework(...)` 및 `@enact(epsilon = "...")` 선언에 대한 구조적 위생 규칙을
적용합니다. `core.meta.*`에서 재내보내기됩니다.

| 규칙 | 함수 | 심각도 | 정책 |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | 코퍼스 브랜드 접두사(`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, 대소문자 구분 없음)로 시작하는 공개 공리 이름을 거부합니다. 코퍼스 인용은 `@framework(...)`에 작성해야 합니다. |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | 원시 이름(`ε_*`, `epsilon_*`) 또는 선행/후행/인접 연산자 없이 숫자, `+`, `ω`, `Ω`, `·`, `²`로 구성된 서수 문자열과 단독 `Ω`만 허용합니다. |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | `MetaClassifierTally` (`meta_classifier_tally_new()`) 내에서 메타 분류기 후보를 최대 하나만 허용하며, 두 개 이상이면 오류를 발생시킵니다. |

일괄 실행 진입점: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`.
지원 타입: `HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### 전술 메타프로그래밍 (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

컴파일러 AST 토큰 스트림을 다루는 `core.meta.quote`와 달리, `core.meta.tactic`은
전술 조합자를 Verum 데이터로 모델링하고 정규화하기 위한 추상 메타프로그래밍
항 대수 `MetaTerm`을 정의합니다:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| 범주 | 함수 |
|---|---|
| 스마트 생성자 | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| 술어 | `is_meta_value(t)` (`Quote`와 `Const`에 대해 `true`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| 정규화 | `beta_cancel(t)` (헤드에서 `splice(quote(e)) -> quote(e)`), `meta_normalise(t)` (멱등 상향식 β-소거 및 `first`가 값으로 축약될 때 `Seq` 제거) |

외부 `Custom` 정교화기(elaborator) 디스패치와 `Reflect` 목표 캐싱은 분석기 코어가
수행하며, 이 순수 표면 모듈에서는 미평가 상태로 남습니다.

### 실험적 증명 오라클 (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="실험적 — 신뢰되지 않는 후보 생성기"}
`core.meta.oracle`은 실험적이며 기능 게이트로 보호됩니다. 외부 오라클은 **절대
신뢰하지 않습니다**: 오라클이 제안하는 모든 후보 증명 항은 수락되기 전에 반드시
Verum 타입 검사기와 SMT 검증 파이프라인을 통과해야 합니다.
:::

| 항목 | 설명 |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| 프리셋 및 상수 | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 후보 4개, 5초), `aggressive_oracle_config()` (0.4, 후보 16개, 30초) |
| 응답 타입 | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| 필터링 헬퍼 | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## 적합성 상태 {#conformance-status}

| 하위 모듈 | 상태 | 적합성 스위트 및 범위 |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError` 배리언트, 기본 제한 상수, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, 편의 빌더 |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — 데이터 타입 및 진단/검색 열거형(컨텍스트 디스패처는 컴파일러 제공) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — 리플렉션 데이터 열거형, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — 다섯 가지 권고성 애트리뷰트 파서 및 거부 경로 전체 |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — 규칙 R1–R3 및 일괄 실행기 |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm` 생성자, β-소거 및 정규화 |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` 및 신뢰도 필터 |

## 함께 보기 {#see-also}

- **[언어 → 메타프로그래밍 개요](/ko/docs/language/meta/overview)** — `meta fn` 및 컴파일 타임 평가 사용자 가이드.
- **[언어 → 인용과 위생](/ko/docs/language/meta/quote-and-hygiene)** — 위생 의미론 및 인용 패턴.
- **[언어 → 스테이징](/ko/docs/language/meta/staging)** — N단계 스테이지드 메타프로그래밍과 스테이지 일관성.
- **[언어 → 애트리뷰트](/ko/docs/language/attributes)** — 내장 `@` 애트리뷰트 및 `@cfg` 평가.
- **[참조 → 메타 함수](/ko/docs/reference/meta-functions)** — 표현식 위치 `@name(...)` 메타 함수의 표준 레지스트리.
- **[참조 → 전술](/ko/docs/reference/tactics)** — `MetaTerm.Custom`이 대상으로 하는 등록된 전술 목록.
- **[표준 라이브러리 → proof](/ko/docs/stdlib/proof)** — 증명 수반 번들, 정제 리플렉션 및 전술 조합자.
- **[표준 라이브러리 → context](/ko/docs/stdlib/context)** — 런타임 의존성 주입 컨텍스트.
