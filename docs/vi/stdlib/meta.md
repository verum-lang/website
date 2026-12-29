---
sidebar_position: 1
title: meta
description: "Siêu lập trình tại thời điểm biên dịch — ngữ cảnh năng lực, luồng token, trích dẫn bán phần, phản chiếu, thuộc tính, khoảng nguồn, siêu lập trình chiến thuật và vệ sinh định danh."
status: partial
status_detail: "Tuân thủ trên trình thông dịch bao phủ các bề mặt dữ liệu thuần trên core.meta: attribute, quote, span, token, contexts, diakrisis_attrs, framework_hygiene và oracle mang độ bao phủ partial; mod, reflection và tactic vẫn ở trạng thái regression-only. Các bộ điều phối ngữ cảnh do trình biên dịch cung cấp thực thi bên trong bộ đánh giá meta tại thời điểm biên dịch của trình biên dịch thay vì thư viện runtime độc lập."
locale: "vi"
canonicalId: "stdlib/meta"
canonicalSha256: "e474742de503bf43"
slug: "/vi/docs/stdlib/meta"
---

# `core.meta` — Siêu lập trình tại thời điểm biên dịch {#core-meta-compile-time-metaprogramming}

`core.meta` là bề mặt thư viện chuẩn của Verum cho siêu lập trình tại thời
điểm biên dịch. Mô-đun này nằm ở **Vòng 4 (`language-services`)** trong kiến trúc
phân tầng thư viện chuẩn (`core/rings.toml`), thực thi hoàn toàn tại thời điểm
biên dịch với chi phí runtime bằng không, và hoạt động đồng nhất trên mọi hồ sơ
runtime — bao gồm `@cfg(runtime = "embedded")` và `@cfg(runtime = "no_runtime")`.

Hãy dùng `core.meta` khi bạn cần sinh mã tại thời điểm biên dịch, macro `@derive`,
tự kiểm tra kiểu hoặc bố cục bộ nhớ, nhúng tài nguyên lúc dựng, biến đổi AST,
chẩn đoán tại thời điểm biên dịch, siêu lập trình phân tầng N cấp, hoặc siêu lập
trình chiến thuật. Hãy ưu tiên generic và giao thức thông thường trước khi tính đa
hình tham số đã đủ dùng; dùng `core.context` cho tiêm phụ thuộc lúc chạy.

## Bắt đầu nhanh {#quick-start}

Kiểm tra vị trí mã nguồn thuần túy và luồng token mà không cần mở rộng macro tại thời điểm biên dịch:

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

## Kiến trúc và phân cấp ngữ cảnh {#architecture-and-context-hierarchy}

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

Các năng lực meta được phân tầng từ tính toán thuần túy đến bộ công cụ thời
điểm dựng đầy đủ:

- **Cấp 0 — Tính toán thuần túy**: số học, `Text`, bộ sưu tập, luồng điều khiển,
  và khớp mẫu bên trong `meta fn` không cần ngữ cảnh nào.
- **Cấp 1 — Tự kiểm tra kiểu**: `TypeInfo` kiểm tra trường, biến thể, tham số
  tổng quát, giao thức, bố cục bộ nhớ, ngữ nghĩa sở hữu và phương thức.
- **Cấp 2 — Cú pháp và vệ sinh định danh**: `AstAccess`, `Hygiene`, `TokenStream`,
  và `quote { ... }` phân tích, biến đổi, định dạng và phát ra mã Verum hợp vệ sinh.
- **Cấp 3 — Tài nguyên dựng và chẩn đoán**: `BuildAssets` nạp tệp dự án chỉ đọc;
  `CompileDiag` phát ra lỗi, cảnh báo, ghi chú và gợi ý sửa lỗi có cấu trúc.
- **Cấp 4 — Runtime meta, phân tầng và công cụ**: `MetaRuntime`, `MacroState`,
  `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`,
  và `MetaBench` hỗ trợ ghi nhớ kết quả, phân tầng N cấp, tìm kiếm cơ sở mã,
  kiểm tra lược đồ và đo hiệu năng tại thời điểm biên dịch.

### Chọn ngữ cảnh meta phù hợp {#choosing-a-meta-context}

| Tác vụ bên trong `meta fn` | Ngữ cảnh (`core.meta.contexts`) | Các thao tác tiêu biểu |
|---|---|---|
| Kiểm tra các trường struct, biến thể enum hoặc bố cục bộ nhớ | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Phân tích cú pháp hoặc duyệt cú pháp đầu vào | `AstAccess` | Phân tích luồng token thành các handle AST mờ đục |
| Tạo định danh cục bộ không xung đột | `Hygiene` | `Hygiene.gensym("guard")` |
| Phát ra lỗi, cảnh báo hoặc gợi ý sửa lỗi tại thời điểm biên dịch | `CompileDiag` | Chẩn đoán có cấu trúc neo vào `MetaSpan` |
| Nhúng hoặc xác thực tệp và lược đồ tại thời điểm dựng | `BuildAssets`, `Schema`, `ProjectInfo` | Nạp tài nguyên chỉ đọc và truy vấn tệp kê khai |
| Lưu giữ trạng thái xuyên suốt các lượt đánh giá phân tầng | `MacroState`, `StageInfo`, `MetaRuntime` | Ghi nhớ kết quả và điều khiển phân tầng N cấp |

### Tính đẳng cấu với ngữ cảnh runtime {#isomorphism-with-runtime-contexts}

Các ngữ cảnh meta chia sẻ cùng cú pháp `using` và kỷ luật đại số với ngữ cảnh
runtime trong `core.context`, nhưng được trình biên dịch cung cấp ngầm:

| Khía cạnh | Ngữ cảnh runtime (`core.context`) | Ngữ cảnh meta (`core.meta.contexts`) |
|---|---|---|
| Khai báo | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Nhà cung cấp | Tường minh `provide C = value` | Trình biên dịch cung cấp ngầm |
| Chi phí phụ trội | Tra cứu khe lúc chạy (~2–30 ns) | Không có chi phí runtime (thời điểm biên dịch) |
| Nhóm ngữ cảnh | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Ràng buộc phủ định | `using [!Database]` | `using [!BuildAssets]` |
| Tính thuần khiết ngầm | Tự chọn (`pure fn`) | Luôn thuần khiết (`meta fn` mặc nhiên thuần khiết) |

:::note{title="Đường dẫn mount: tái xuất ở gốc so với contexts"}
`core.meta` tái xuất các kiểu dữ liệu cốt lõi (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, các bản ghi phản chiếu,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`, các bản ghi
chẩn đoán/tìm kiếm/đo hiệu năng, và các ký hiệu `framework_hygiene`) tại gốc
mô-đun tổng.

**14 ngữ cảnh năng lực** và **15 nhóm ngữ cảnh `using`** **không** được tái xuất
tại gốc mô-đun tổng. Hãy mount chúng tường minh từ `core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Các nhóm ngữ cảnh như `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
được khai báo trong `core.meta.contexts`; hãy liệt kê tường minh các ngữ cảnh thành phần
trong mệnh đề `mount` và `using [...]` khi viết các hàm meta liên mô-đun.

Các mô-đun con chuyên biệt (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) được mount theo đường dẫn đầy đủ.
:::

## Khởi động nhanh: viết một macro `@derive` {#quick-start-writing-a-derive-macro}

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

## Bản đồ mô-đun {#module-map}

| Mô-đun | Vai trò | Thành phần chính |
|---|---|---|
| `core.meta` | Tái xuất tổng hợp, đầu ra, lỗi và giới hạn mặc định | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Ngữ cảnh năng lực do trình biên dịch cung cấp, nhóm ngữ cảnh và tay cầm AST | 14 ngữ cảnh, 15 nhóm `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Luồng token, cây token cân bằng và thành phần từ vựng | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Nội bộ trích dẫn bán phần và trình dựng cú pháp theo chương trình | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Tự kiểm tra kiểu và bố cục tại thời điểm biên dịch không chi phí phụ trội | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Siêu dữ liệu thuộc tính và bộ phân tích `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Khoảng nguồn, điểm vệ sinh và chẩn đoán đa khoảng | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Thuộc tính phân loại nền tảng mang tính khuyến cáo | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Quy tắc vệ sinh tại thời điểm biên dịch (R1–R3) cho `@framework` và `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Đại số siêu lập trình chiến thuật trừu tượng | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Bề mặt oracle gợi ý chứng minh thử nghiệm | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Ngữ cảnh năng lực (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Cả 14 ngữ cảnh đều được chú thích `@compiler_provided`. Chỉ yêu cầu ngữ cảnh
hoặc nhóm ngữ cảnh hẹp nhất mà hàm meta cần để bên gọi và công cụ có thể kiểm
toán dấu chân thời điểm dựng của hàm đó.

### Ngữ cảnh cốt lõi và sinh mã {#core-and-code-generation-contexts}

| Ngữ cảnh | Mục đích | Thao tác chính |
|---|---|---|
| `BuildAssets` | Nạp tài nguyên dự án chỉ đọc có bộ đệm (không duyệt đường dẫn `..`, không ghi, không mạng) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Phản chiếu kiểu, giao thức, bố cục, quyền sở hữu và phương thức tại thời điểm biên dịch | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Phân tích cú pháp, phân tích phục hồi, trình duyệt AST, in đẹp và truy cập đầu vào macro | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Phát ra lỗi trình biên dịch, cảnh báo, ghi chú, thông điệp trợ giúp và chẩn đoán có cấu trúc | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Mặt tiền vệ sinh thống nhất trên các điểm khoảng nguồn, ký hiệu duy nhất và ID lời gọi | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Ngữ cảnh runtime, bộ nhớ đệm và phân tầng {#runtime-caching-and-staging-contexts}

| Ngữ cảnh | Mục đích | Thao tác chính |
|---|---|---|
| `MetaRuntime` | Danh tính crate/mô-đun, hồ sơ runtime, giới hạn tài nguyên, cấu hình `Verum.toml` và môi trường dựng | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Lưu đệm theo lượt biên dịch, ghi nhớ, bộ đếm lời gọi và đăng ký phụ thuộc tăng dần | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Truy vấn siêu lập trình phân tầng N cấp, xác thực tính nhất quán, giới hạn tầng và truy vết sinh mã | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Ngữ cảnh phân tích, công cụ và xác thực {#analysis-tooling-and-validation-contexts}

| Ngữ cảnh | Mục đích | Thao tác chính |
|---|---|---|
| `CodeSearch` | Tìm kiếm toàn cơ sở mã cho hàm, kiểu, vị trí sử dụng, mẫu AST và đồ thị mô-đun | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Siêu dữ liệu gói, phụ thuộc, tính năng kiểu Cargo, target triple/arch/endianness và đường dẫn dựng | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Theo dõi các phạm vi được sinh và ánh xạ khoảng nguồn được sinh ngược về khoảng nguồn gốc | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Xác thực cấu trúc đầu ra `TokenStream` được sinh so với các lược đồ khai báo | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Truy vấn phụ thuộc mô-đun, phát hiện chu trình, thứ tự tô-pô/biên dịch và thành phần liên thông mạnh | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Đo thời gian biên dịch, theo dõi bộ nhớ và bộ đếm (báo cáo qua `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Quy tắc nhất quán tầng {#stage-coherence-rule}

Trong siêu lập trình phân tầng N cấp, Tầng `0` là mã runtime, Tầng `1` là
`meta fn` tiêu chuẩn, và Tầng `N` được khai báo là `meta(N) fn`. Mỗi khối
`quote { ... }` hạ tầng đi **đúng một bậc**:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Trình biên dịch từ chối các cấp tầng không hợp lệ (`E1001`), việc gọi hàm ở tầng
cao hơn từ tầng thấp hơn (`E1002`), sai lệch tầng quote (`E1003`), trả về giá
trị runtime vượt ranh giới tầng (`E1004`), và phụ thuộc tầng vòng tròn (`E1005`).

### Các kiểu AST hỗ trợ và tiện ích {#supporting-ast-and-utility-types}

`core.meta.contexts` cũng định nghĩa các tay cầm AST mờ với trình biên dịch
(`MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), vật mang phân
tích phục hồi (`ParseResult<T>`, `MetaParseError` — được tái xuất dưới tên
`ParseError` tại gốc), tùy chọn định dạng (`FormatOptions` với `default()` /
`compact()` và `BraceStyle.{SameLine, NextLine, Adaptive}`), chẩn đoán có cấu trúc
(`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), cùng các bản ghi
tìm kiếm, lược đồ, phân tầng và đo hiệu năng (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Nhóm ngữ cảnh (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Cả 15 nhóm `using` đều được định nghĩa trong `core.meta.contexts`:

| Nhóm | Ngữ cảnh bao gồm | Mục đích sử dụng điển hình |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Macro hợp vệ sinh và sinh mã hằng ngày |
| `MetaFull` | Toàn bộ 14 ngữ cảnh meta | Chương trình meta toàn diện (hãy dùng tiết chế) |
| `MetaTypes` | `TypeInfo` | Tự kiểm tra kiểu thuần túy với quyền hạn tối thiểu |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Biến đổi cú pháp thuần túy không I/O hay bộ đệm |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Logic biên dịch phong phú bảo đảm không có I/O tệp (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macro `@derive` có ghi nhớ và vệ sinh định danh |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Macro thuộc tính cũng đọc tệp dự án |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Bộ sinh mã `meta(N) fn` đa tầng |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Sinh bảng đăng ký và phân tích cơ sở mã theo mẫu |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Sinh mã có điều kiện theo đích hoặc tính năng |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Bộ sinh mã phát ra bản đồ khoảng nguồn chính xác từ bộ sinh về nguồn |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Bộ sinh mã xác thực các token phát ra theo lược đồ |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Kiểm tra kiến trúc và phát hiện chu trình lúc dựng |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Macro được gắn đo hiệu năng với `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Bộ công cụ phân tích, xác thực và đo hiệu năng đầy đủ |

---

## Luồng token (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` biểu diễn mã nguồn cân bằng dưới dạng chuỗi các nút `TokenTree`
cộng với một `MetaSpan` bao phủ. Kiểu này cài đặt `Clone`, `Add` (nối luồng qua
`+`), `Debug`, và `Display`.

### Các kiểu cốt lõi {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // nhóm không có ký tự hiển thị

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // theo sau ngay bởi một token dấu câu khác (ví dụ `->`, `&&`)
    | Alone;        // tách biệt với token tiếp theo

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API `TokenStream`, `Token`, và `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Kiểu | Hàm tạo & phương thức |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrinsic), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Kiểm tra `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Chỉnh sửa `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (hỗ trợ các từ khóa dành riêng cốt lõi `let`, `fn`, `is` và các từ khóa theo ngữ cảnh như `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (cài đặt `Display`, `Debug`, `PartialEq`, `Eq` theo thông điệp) |

### Ví dụ: bọc và kiểm tra các token {#example-wrapping-and-inspecting-tokens}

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

## Trích dẫn bán phần và trình dựng cú pháp (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Cú pháp nội suy `quote { ... }` {#quote-interpolation-syntax}

Trình phân tích cú pháp phân tích trực tiếp `quote { ... }` thành `ExprKind::Quote` và bộ đánh giá meta mở rộng các phần ghép nối (splice) trong quá trình đánh giá tại thời điểm biên dịch thành một `TokenStream`. Lưu ý rằng việc ghép nối một giá trị `Text` sẽ phát ra một token hằng chuỗi; hãy bọc tên định danh bằng `Token.ident(...)` khi ghép nối vào vị trí tên kiểu hoặc tên trường.

| Cú pháp | Ý nghĩa | Ví dụ |
|---|---|---|
| `$ident` | Nội suy một biến đang có trong phạm vi | `let $name = 0;` |
| `${expr}` | Đánh giá một biểu thức meta và ghép các token của nó | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Lặp lại các token được trích dẫn trên một trình duyệt | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Ghép nối đa tầng nhắm tới các mức quote bao ngoài (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Giao thức `ToTokens` {#totokens-protocol}

Được định nghĩa trong `core.meta.contexts`, `ToTokens` đánh dấu các kiểu chuyển đổi
thành `TokenStream` tại thời điểm biên dịch:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Các cài đặt tích hợp sẵn tồn tại cho `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, và `TokenStream`.

### `QuoteBuilder`, `GroupBuilder`, và các hàm trợ giúp {#quotebuilder-groupbuilder-and-helpers}

Khi cấu trúc cú pháp được xác định động, `core.meta.quote` cung cấp một API trình
dựng chuỗi mượt và các hàm trợ giúp tự do:

| Thành phần | Thao tác |
|---|---|
| Hàm tạo `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Token & hằng của `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Nhóm của `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (trả về `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Ghép & mẫu của `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (dùng `AstAccess`), `join<T: ToTokens>(items, sep)` (dùng `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Hàm tự do | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Ví dụ: dựng định nghĩa bản ghi một cách động {#example-building-a-record-definition-dynamically}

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

## Phản chiếu tại thời điểm biên dịch (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` định nghĩa các bản ghi siêu dữ liệu được trả về bởi
`TypeInfo`. Mọi phép phản chiếu được phân giải tại thời điểm biên dịch với chi
phí runtime bằng không.

### `TypeKind` {#typekind}

`TypeKind` có 17 biến thể: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer`, và `Unknown`. Các hàm trợ giúp:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()`, và `name() -> Text`.

### Các bản ghi siêu dữ liệu phản chiếu {#reflection-metadata-records}

| Kiểu | Trường & phương thức chính |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; các phương thức `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; các phương thức `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; các phương thức `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; các phương thức `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; các phương thức `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; các phương thức `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; các phương thức `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; các phương thức `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; các phương thức `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; các phương thức `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; các phương thức `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; các phương thức `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Ví dụ: kiểm toán phần đệm và quyền sở hữu tại thời điểm biên dịch {#example-auditing-padding-and-ownership-at-compile-time}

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

## Thuộc tính và vị từ `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` biểu diễn mọi chú thích `@name`, `@name = value`, hoặc `@name(args...)`
được gắn vào một mục khai báo, trường, biến thể, tham số hoặc mô-đun.

| Kiểu | Biến thể / phương thức chính |
|---|---|
| `Attribute` | Hàm tạo `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; bộ truy cập `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; kiểm tra `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; hàm tạo `ident`, `string`, `int`, `bool`; kiểm tra `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; các phương thức `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrinsic) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Đọc một vị từ cấu hình {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` chấp nhận một thuộc tính `cfg`
với một đối số. Một định danh theo vị trí biểu diễn một cờ. Một chuỗi được đặt tên
biểu diễn một khóa và giá trị của nó. Với `@cfg(target_os = "linux")`, việc gọi
`as_key_value()` trên vị từ đã phân tích trả về `Maybe.Some` chứa cặp
`("target_os", "linux")`. Các trường vẫn giữ quyền riêng tư. Cờ và vị từ tổ hợp
trả về `Maybe.None` từ bộ truy cập này.

Khi dựng siêu dữ liệu theo chương trình, hãy dùng `AttributeArg.named` với một
`MetaAttributeValue.string` cho điều kiện được đặt tên. Một định danh được đặt tên
không thể thay thế cho chuỗi. Một nút con sai định dạng sẽ làm mất hiệu lực toàn bộ
biểu thức `all`, `any`, hoặc `not`. Bộ đọc siêu dữ liệu chấp nhận tối đa
**128 nút vị từ** dọc theo bất kỳ đường dẫn nào, tính cả nút gốc.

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

## Khoảng nguồn và vị trí (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Các khoảng nguồn được đặt tên `MetaSpan` xuyên suốt `core.meta` (phân biệt với các
khoảng theo dõi trong `core.tracing`). Mỗi `MetaSpan` mang một ID nguồn mờ, một
ID ngữ cảnh vệ sinh, và `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Kiểu | Hàm tạo & phương thức |
|---|---|
| `MetaSpan` | Điểm vệ sinh (intrinsic trình biên dịch): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; kiểm tra: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; biến đổi: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; vị từ: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; giao thức: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (cài đặt `IntoIterator` sinh ra `(MetaSpan, Maybe<Text>)` với khoảng chính ở đầu) |

- Dùng `call_site()` cho chẩn đoán hướng tới người dùng và mã được sinh cần
  phân giải trong phạm vi của bên gọi.
- Dùng `def_site()` cho các ràng buộc trợ giúp nội bộ không được phép xung đột
  với định danh của bên gọi.
- Dùng `mixed_site()` khi một ràng buộc cần phân giải tên nội bộ của macro từ
  `def_site()` trong khi báo cáo chẩn đoán tại `call_site()`.

---

## Đầu ra, lỗi và giới hạn tài nguyên (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Giao thức `MetaOutput` {#metaoutput-protocol}

Các kiểu cài đặt `MetaOutput` có thể được trả về từ các điểm vào `meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Các đầu ra trình biên dịch tích hợp sẵn là `TokenStream` (phát mã), `()` (hàm
meta chẩn đoán hoặc chỉ có tác dụng phụ), và `Result<T, E>` với `T: MetaOutput`.

### `MetaError` và `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` mang các lỗi thời điểm
biên dịch có cấu trúc trên toàn bộ 13 biến thể `MetaError`. Gọi
`err.message() -> Text` sẽ định dạng một chuỗi chẩn đoán dễ đọc.

| Biến thể | Trường | Ý nghĩa |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Đường dẫn `BuildAssets` được yêu cầu không tồn tại |
| `AssetReadError` | `{ path: Text, reason: Text }` | Không thể đọc hoặc giải mã tài nguyên dưới dạng UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Lỗi cú pháp trong lúc thao tác AST |
| `ParseFailed` | `(List<ParseError>)` | Bộ phân tích phục hồi thu thập được một hoặc nhiều lỗi phân tích cú pháp |
| `TypeError` | `{ expected: Text, found: Text }` | Sai lệch kiểu trong phản chiếu hoặc đánh giá meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Ngăn xếp lời gọi meta vượt quá giới hạn đệ quy đã cấu hình |
| `IterationLimit` | `{ count: Int, limit: Int }` | Vòng lặp meta vượt quá ngân sách số lần lặp đã cấu hình |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Bộ đánh giá meta vượt quá ngân sách bộ nhớ |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Thực thi meta vượt quá thời gian chờ đồng hồ thực tế |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Thao tác không được hỗ trợ trong ngữ cảnh đang hoạt động |
| `CacheError` | `{ key: Text, reason: Text }` | Lỗi tuần tự hóa hoặc tra cứu bộ đệm `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Tra cứu phương thức phản chiếu thất bại |
| `Other` | `{ message: Text }` | Lỗi meta chưa được phân loại |

### Giới hạn tài nguyên mặc định và hằng số phiên bản {#default-resource-limits-and-version-constants}

| Hằng số | Kiểu | Giá trị mặc định |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 giây) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Các mô-đun con meta chuyên biệt {#specialized-meta-submodules}

### Thuộc tính nền tảng mang tính khuyến cáo (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Mô-đun này phân tích năm thuộc tính mang tính khuyến cáo thông qua các hàm
Verum thông thường mà không mở rộng ngữ pháp cốt lõi. Mỗi hàm `parse_*` xác thực
một `&Attribute` và trả về `Maybe<T>` khi khớp hoặc `Maybe.None` khi đầu vào sai định dạng.

:::note{title="Bộ phân loại khuyến cáo so với thuộc tính tính toán"}
Verum theo dõi tác dụng phụ tại thời điểm biên dịch thông qua **thuộc tính tính toán**
(`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum không có hiệu ứng đại số.
Thuộc tính `@effect(<kind>)` được phân tích bởi `core.meta.diakrisis_attrs` là một
bộ phân loại nền tảng mang tính khuyến cáo (siêu dữ liệu phạm trù Kleisli) không
làm thay đổi việc điều phối của trình biên dịch.
:::

| Cú pháp thuộc tính | Bộ phân tích & kiểu trả về | Đối số được chấp nhận |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Một định danh theo vị trí được phân tích không phân biệt hoa thường bởi `DiakrisisEffectKind.from_ident` (bí danh `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Một đối số theo vị trí sinh ra `InfinityLevel`: số nguyên không âm `Finite(n)`, `omega` (`Omega`), hoặc `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Các đối số được đặt tên không phụ thuộc thứ tự: `epsilon` (chuỗi) và `depth` (`Int` không âm) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Không có đối số |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Không đối số (mặc định `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), một `Int` không âm theo vị trí, hoặc đối số đặt tên `bound = <int>` |

### Vệ sinh framework và ban hành (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Áp đặt các quy tắc vệ sinh cấu trúc trên các khai báo `@framework(...)` và
`@enact(epsilon = "...")`. Được tái xuất tại `core.meta.*`.

| Quy tắc | Hàm | Mức độ | Chính sách |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Từ chối các tên tiên đề công khai bắt đầu bằng tiền tố thương hiệu kho ngữ liệu (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, không phân biệt hoa thường); trích dẫn kho ngữ liệu thuộc về `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Chấp nhận tên nguyên thủy (`ε_*`, `epsilon_*`) hoặc chuỗi số thứ tự gồm chữ số, `+`, `ω`, `Ω`, `·`, `²` không có toán tử ở đầu/cuối/liền kề và chỉ dùng `Ω` đứng độc lập |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Cho phép tối đa một ứng viên siêu phân loại trong `MetaClassifierTally` (`meta_classifier_tally_new()`); từ hai trở lên sẽ phát lỗi |

Điểm vào theo lô: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Các kiểu hỗ trợ:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Siêu lập trình chiến thuật (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Khác với `core.meta.quote` (vốn thao tác trên luồng token AST của trình biên dịch),
`core.meta.tactic` định nghĩa một đại số hạng từ siêu lập trình trừu tượng `MetaTerm`
để mô hình hóa và chuẩn hóa các bộ tổ hợp chiến thuật dưới dạng dữ liệu Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Nhóm | Các hàm |
|---|---|
| Hàm tạo thông minh | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Vị từ | `is_meta_value(t)` (`true` đối với `Quote` và `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Chuẩn hóa | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` tại phần đầu), `meta_normalise(t)` (triệt tiêu β từ dưới lên bất biến theo lũy đẳng và khử `Seq` khi `first` rút gọn thành một giá trị) |

Việc điều phối bộ chi tiết hóa `Custom` bên ngoài và lưu đệm mục tiêu `Reflect`
được lõi bộ phân tích thực hiện và vẫn chưa được đánh giá trong mô-đun bề mặt thuần túy này.

### Oracle chứng minh thử nghiệm (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Thử nghiệm — bộ sinh ứng viên không đáng tin cậy"}
`core.meta.oracle` mang tính thử nghiệm và được bảo vệ sau cờ tính năng. Oracle
bên ngoài **không bao giờ được tin cậy mặc nhiên**: mọi hạng từ chứng minh ứng viên
mà nó gợi ý đều phải vượt qua bộ kiểm tra kiểu của Verum và đường ống xác minh SMT
trước khi được chấp nhận.
:::

| Thành phần | Mô tả |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Cấu hình sẵn & hằng số | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 ứng viên, 5 giây), `aggressive_oracle_config()` (0.4, 16 ứng viên, 30 giây) |
| Kiểu phản hồi | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Hàm trợ giúp lọc | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Trạng thái tuân thủ {#conformance-status}

| Mô-đun con | Trạng thái | Bộ kiểm thử tuân thủ & phạm vi |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — các biến thể `MetaError`, hằng số giới hạn mặc định, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, các trình dựng tiện lợi |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — các kiểu dữ liệu và enum chẩn đoán/tìm kiếm (bộ điều phối ngữ cảnh do trình biên dịch cung cấp) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — các enum dữ liệu phản chiếu, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **partial** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — cả năm bộ phân tích thuộc tính khuyến cáo và nhánh từ chối |
| `core.meta.framework_hygiene` | **partial** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — các quy tắc R1–R3 và trình chạy theo lô |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — các hàm tạo `MetaTerm`, triệt tiêu β và chuẩn hóa |
| `core.meta.oracle` | **partial** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome`, và các bộ lọc độ tin cậy |

## Xem thêm {#see-also}

- **[Ngôn ngữ → tổng quan siêu lập trình](/vi/docs/language/meta/overview)** — hướng dẫn người dùng về `meta fn` và đánh giá tại thời điểm biên dịch.
- **[Ngôn ngữ → quote và vệ sinh định danh](/vi/docs/language/meta/quote-and-hygiene)** — ngữ nghĩa vệ sinh định danh và các mẫu trích dẫn.
- **[Ngôn ngữ → phân tầng](/vi/docs/language/meta/staging)** — siêu lập trình phân tầng N cấp và tính nhất quán tầng.
- **[Ngôn ngữ → thuộc tính](/vi/docs/language/attributes)** — các thuộc tính `@` tích hợp sẵn và đánh giá `@cfg`.
- **[Tham chiếu → hàm meta](/vi/docs/reference/meta-functions)** — danh sách chuẩn tắc các hàm meta `@name(...)` ở vị trí biểu thức.
- **[Tham chiếu → chiến thuật](/vi/docs/reference/tactics)** — các chiến thuật đã đăng ký làm đích cho `MetaTerm.Custom`.
- **[Thư viện chuẩn → proof](/vi/docs/stdlib/proof)** — bó mang chứng minh, phản chiếu tinh chỉnh và tổ hợp tử chiến thuật.
- **[Thư viện chuẩn → context](/vi/docs/stdlib/context)** — ngữ cảnh tiêm phụ thuộc lúc chạy.
