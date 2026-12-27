---
sidebar_position: 1
title: meta
description: "Derleme zamanı metaprogramlama — yetki bağlamları, belirteç akışları, yarı-alıntılama, yansıma, öznitelikler, kaynak aralıkları, taktik metaprogramlama ve hijyen."
status: partial
status_detail: "Yorumlayıcı uyumluluğu core.meta genelindeki saf veri yüzeylerini kapsar (attribute, quote, span, token ve contexts üzerinde partial; mod, reflection, tactic, oracle, diakrisis_attrs ve framework_hygiene üzerinde regression-only). Derleyici tarafından sağlanan bağlam dağıtıcıları bağımsız çalışma zamanı kütüphaneleri yerine derleyicinin derleme zamanı meta değerlendiricisi içinde yürütülür."
locale: "tr"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/tr/docs/stdlib/meta"
---

# `core.meta` — Derleme zamanı metaprogramlama {#core-meta-compile-time-metaprogramming}

`core.meta`, Verum'un derleme zamanı metaprogramlama için standart kütüphane
yüzeyidir. Standart kütüphane katmanlama mimarisinde (`core/rings.toml`)
**Halka 4 (`language-services`)** içinde yer alır, yalnızca derleme zamanında
sıfır çalışma zamanı ayak iziyle yürütülür ve `@cfg(runtime = "embedded")` ile
`@cfg(runtime = "no_runtime")` dahil tüm çalışma zamanı profillerinde özdeş
biçimde çalışır.

Derleme zamanı kod üretimi, `@derive` makroları, tür veya bellek yerleşimi
içebakışı, derleme zamanı varlık gömme, AST dönüşümleri, derleme zamanı
tanıları, N düzeyli aşamalı metaprogramlama ya da taktik metaprogramlama
gerektiğinde `core.meta` kullanın. Parametrik çok biçimlilik yeterli olduğunda
önce sıradan jeneriklere ve protokollere başvurun; çalışma zamanı bağımlılık
enjeksiyonu için `core.context` kullanın.

## Hızlı başlangıç {#quick-start}

Derleme zamanı makro genişletmesi gerektirmeden saf kaynak konumlarını ve belirteç akışlarını inceleyin:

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

## Mimari ve bağlam hiyerarşisi {#architecture-and-context-hierarchy}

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

Meta yetkileri saf hesaplamadan tam derleme zamanı araçlarına kadar
katmanlandırılmıştır:

- **Düzey 0 — Saf hesaplama**: `meta fn` içindeki aritmetik, `Text`,
  koleksiyonlar, denetim akışı ve örüntü eşleme hiçbir bağlam gerektirmez.
- **Düzey 1 — Tür içebakışı**: `TypeInfo` alanları, varyantları, jenerikleri,
  protokolleri, bellek yerleşimini, sahiplik semantiğini ve yöntemleri inceler.
- **Düzey 2 — Sözdizimi ve hijyen**: `AstAccess`, `Hygiene`, `TokenStream` ve
  `quote { ... }` Verum kodunu hijyenik biçimde ayrıştırır, dönüştürür,
  biçimlendirir ve üretir.
- **Düzey 3 — Derleme kaynakları ve tanılar**: `BuildAssets` salt okunur proje
  dosyalarını yükler; `CompileDiag` hatalar, uyarılar, notlar ve yapılandırılmış
  düzeltme önerileri yayar.
- **Düzey 4 — Meta çalışma zamanı, aşamalandırma ve araçlar**: `MetaRuntime`,
  `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`,
  `DepGraph` ve `MetaBench` notlandırma (memoization), N düzeyli aşamalandırma,
  kod tabanı araması, şema doğrulama ve derleme zamanı profilleme sağlar.

### Meta bağlamı seçimi {#choosing-a-meta-context}

| `meta fn` içindeki görev | Bağlam (`core.meta.contexts`) | Tipik işlemler |
|---|---|---|
| Yapı alanlarını, enum varyantlarını veya yerleşimi inceleme | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Gelen sözdizimini ayrıştırma veya gezme | `AstAccess` | Token akışlarını opak AST tanıtıcılarına ayrıştırma |
| Çakışmayan yerel tanımlayıcılar üretme | `Hygiene` | `Hygiene.gensym("guard")` |
| Derleme zamanı hataları, uyarıları veya düzeltme ipuçları yayınlama | `CompileDiag` | `MetaSpan`'a sabitlenmiş yapılandırılmış tanılamalar |
| Derleme zamanı dosyalarını ve şemaları gömme veya doğrulama | `BuildAssets`, `Schema`, `ProjectInfo` | Salt okunur varlık yükleme ve manifest sorguları |
| Aşamalı değerlendirmeler arasında durum koruma | `MacroState`, `StageInfo`, `MetaRuntime` | Notlandırma (memoization) ve N düzeyli aşamalandırma denetimi |

### Çalışma zamanı bağlamlarıyla eşbiçimlilik {#isomorphism-with-runtime-contexts}

Meta bağlamları, `core.context` içindeki çalışma zamanı bağlamlarıyla aynı
`using` sözdizimini ve cebirsel disiplini paylaşır, ancak derleyici tarafından
örtük olarak sağlanır:

| Yön | Çalışma zamanı bağlamları (`core.context`) | Meta bağlamları (`core.meta.contexts`) |
|---|---|---|
| Bildirim | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Sağlayıcı | Açık `provide C = value` | Derleyici tarafından örtük olarak sağlanır |
| Ek maliyet | Çalışma zamanı yuva araması (~2–30 ns) | Sıfır çalışma zamanı ek maliyeti (derleme zamanı) |
| Bağlam grupları | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Negatif sınırlar | `using [!Database]` | `using [!BuildAssets]` |
| Örtük saflık | İsteğe bağlı (`pure fn`) | Her zaman saf (`meta fn` örtük olarak saftır) |

:::note{title="Bağlama yolları: şemsiye yeniden dışa aktarımları ve bağlamlar"}
`core.meta` çekirdek veri türlerini (`TokenStream`, `Token`, `TokenKind`,
`TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, yansıma kayıtları,
`Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
tanı/arama/kıyaslama kayıtları ve `framework_hygiene` sembolleri) şemsiye
kökünde yeniden dışa aktarır.

**14 yetki bağlamı** ve **15 `using` bağlam grubu** şemsiye kökünde yeniden
dışa **aktarılmaz**. Bunları açıkça `core.meta.contexts` üzerinden bağlayın:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

`using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
gibi bağlam grupları `core.meta.contexts` içinde bildirilir; modüller arası
meta işlevler yazarken bileşen bağlamları `mount` ve `using [...]`
tümceciklerinde açıkça listeleyin.

Özelleşmiş alt modüller (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) nitelikli yolla bağlanır.
:::

## Hızlı başlangıç: `@derive` makrosu yazma {#quick-start-writing-a-derive-macro}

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

## Modül haritası {#module-map}

| Modül | Rol | Temel öğeler |
|---|---|---|
| `core.meta` | Şemsiye yeniden dışa aktarımları, çıktılar, hatalar ve varsayılan sınırlar | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Derleyici tarafından sağlanan yetki bağlamları, bağlam grupları ve AST tutamaçları | 14 bağlam, 15 `using` grubu, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Belirteç akışları, dengeli belirteç ağaçları ve sözcüksel ilkeller | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Yarı-alıntılama iç yapıları ve programatik sözdizimi oluşturucuları | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Sıfır ek maliyetli derleme zamanı tür ve yerleşim içebakışı | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Öznitelik üst verisi ve `@cfg` / `@derive` / `@repr` ayrıştırıcıları | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Kaynak aralıkları, hijyen konumları ve çoklu aralık tanıları | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Danışma niteliğindeki temel sınıflandırma öznitelikleri | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | `@framework` ve `@enact` için derleme zamanı hijyen kuralları (R1–R3) | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Soyut taktik-metaprogramlama cebiri | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Deneysel kanıt öneri kâhini (oracle) yüzeyi | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Yetki bağlamları (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

14 bağlamın tamamı `@compiler_provided` ile işaretlenmiştir. Çağıranların ve
araçların derleme zamanı ayak izini denetleyebilmesi için bir meta işlevin
gereksinim duyduğu en dar bağlamı veya bağlam grubunu isteyin.

### Çekirdek ve kod üretimi bağlamları {#core-and-code-generation-contexts}

| Bağlam | Amaç | Temel işlemler |
|---|---|---|
| `BuildAssets` | Salt okunur, önbellekli proje varlığı yükleme (`..` yol geçişi yok, yazma yok, ağ yok) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Derleme zamanı tür, protokol, yerleşim, sahiplik ve yöntem yansıması | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Ayrıştırma, kurtarma ayrıştırması, AST ziyaretçileri, güzel yazdırma ve makro girdi erişimi | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Derleyici hataları, uyarılar, notlar, yardım iletileri ve yapılandırılmış tanılar yayma | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Aralık konumları, benzersiz semboller ve çağrı kimlikleri üzerinde birleşik hijyen cephesi | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Çalışma zamanı, önbellekleme ve aşamalandırma bağlamları {#runtime-caching-and-staging-contexts}

| Bağlam | Amaç | Temel işlemler |
|---|---|---|
| `MetaRuntime` | Cog/modül kimliği, çalışma zamanı profili, kaynak sınırları, `Verum.toml` yapılandırması ve derleme ortamı | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Derleme başına önbellekleme, notlandırma, çağrı sayaçları ve artımlı bağımlılık kaydı | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | N düzeyli aşamalı metaprogramlama sorguları, tutarlılık doğrulaması, aşama sınırları ve üretim izleme | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Çözümleme, araçlar ve doğrulama bağlamları {#analysis-tooling-and-validation-contexts}

| Bağlam | Amaç | Temel işlemler |
|---|---|---|
| `CodeSearch` | İşlevler, türler, kullanımlar, AST örüntüleri ve modül çizgeleri için kod tabanı çapında arama | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Paket üst verisi, bağımlılıklar, Cargo tarzı özellikler, hedef üçlüsü/mimarisi/sonluluğu ve derleme yolları | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Üretilen kapsamları izleme ve üretilen aralıkları kaynak aralıklara geri eşleme | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Üretilen `TokenStream` çıktılarının bildirimsel şemalara karşı yapısal doğrulaması | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Modül bağımlılığı sorguları, döngü algılama, topolojik/derleme sırası ve güçlü bağlı bileşenler (SCC) | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Derleme zamanı zamanlaması, bellek kullanımı izleme ve sayaçlar (`--bench-meta` ile raporlanır) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Aşama tutarlılığı kuralı {#stage-coherence-rule}

N düzeyli aşamalı metaprogramlamada Aşama `0` çalışma zamanı kodu, Aşama `1`
standart bir `meta fn` ve Aşama `N` ise `meta(N) fn` olarak bildirilir. Her
`quote { ... }` bloğu aşamayı **tam olarak bir** düşürür:

```text
Stage 3 ──► quote { } ──► Stage 2 ──► quote { } ──► Stage 1 ──► quote { } ──► Stage 0
```

Derleyici geçersiz aşama düzeylerini (`E1001`), alt aşamadan daha yüksek
aşamalı bir işlevi çağırmayı (`E1002`), quote aşama uyuşmazlıklarını (`E1003`),
aşama sınırları ötesine çalışma zamanı değeri döndürmeyi (`E1004`) ve döngüsel
aşama bağımlılıklarını (`E1005`) reddeder.

### Destekleyici AST ve yardımcı türler {#supporting-ast-and-utility-types}

`core.meta.contexts` ayrıca derleyiciye özgü opak AST tutamaçlarını (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), kurtarma ayrıştırması
taşıyıcılarını (`ParseResult<T>`, `MetaParseError` — kökte `ParseError` olarak
yeniden dışa aktarılır), biçimlendirme seçeneklerini (`default()` / `compact()`
yöntemli `FormatOptions` ve `BraceStyle.{SameLine, NextLine, Adaptive}`),
yapılandırılmış tanıları (`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`) ve arama, şema,
aşamalandırma ile kıyaslama kayıtlarını (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`) tanımlar.

---

## Bağlam grupları (`core.meta.contexts`) {#context-groups-core-meta-contexts}

15 `using` grubunun tamamı `core.meta.contexts` içinde tanımlanmıştır:

| Grup | İçerilen bağlamlar | Tipik kullanım |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Gündelik hijyenik makrolar ve kod üretimi |
| `MetaFull` | 14 meta bağlamının tamamı | Kapsamlı meta programlar (ölçülü kullanın) |
| `MetaTypes` | `TypeInfo` | En az yetkiyle saf tür içebakışı |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | G/Ç veya önbellekleme olmadan saf sözdizimi dönüşümleri |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Dosya G/Ç'den ari olduğu garanti edilen zengin derleme zamanı mantığı (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Notlandırma ve hijyen içeren `@derive` makroları |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Proje dosyalarını da okuyan öznitelik makroları |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Çok aşamalı `meta(N) fn` kod üreteçleri |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Kayıt defteri üretimi ve örüntü tabanlı kod tabanı çözümlemesi |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Hedef veya özellik koşullu kod üretimi |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Kesin üreteç-kaynak aralık eşlemleri yayan kod üreteçleri |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Üretilen belirteçleri şemalara göre doğrulayan kod üreteçleri |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Mimari ve döngü denetimi yapan derleme kontrolleri |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | `--bench-meta` ile profillenen enstrümanlı makrolar |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Tam çözümleme, doğrulama ve profilleme paketi |

---

## Belirteç akışları (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream`, dengeli kaynak kodunu bir `TokenTree` düğümleri dizisi ve
kapsayıcı bir `MetaSpan` olarak temsil eder. `Clone`, `Add` (`+` ile akış
birleştirme), `Debug` ve `Display` uygular.

### Temel türler {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // görünür karakterler olmadan gruplama

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // hemen ardından başka bir noktalama belirteci gelir (örn. `->`, `&&`)
    | Alone;        // bir sonraki belirteçten ayrılmıştır

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### `TokenStream`, `Token` ve `TokenGroup` API'si {#tokenstream-token-and-tokengroup-api}

| Tür | Yapıcılar ve yöntemler |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (içsel), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| `TokenStream` inceleme | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| `TokenStream` düzenlemeler | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (temel ayrılmış anahtar sözcükler `let`, `fn`, `is` ile `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await` gibi bağlamsal anahtar sözcükleri destekler) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (iletiye göre `Display`, `Debug`, `PartialEq`, `Eq` uygular) |

### Örnek: belirteçleri sarmalama ve inceleme {#example-wrapping-and-inspecting-tokens}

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

## Yarı-alıntılama ve sözdizimi oluşturucuları (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### `quote { ... }` ara değerleme sözdizimi {#quote-interpolation-syntax}

Ayrıştırıcı `quote { ... }` ifadesini doğrudan `ExprKind::Quote` içine ayrıştırır ve meta değerlendirici derleme zamanı değerlendirmesi sırasında eklemeleri bir `TokenStream` içine genişletir. Bir `Text` değerini eklemenin bir dize değişmezi belirteci ürettiğine dikkat edin; tür veya alan adı konumlarına ekleme yaparken tanımlayıcı adlarını `Token.ident(...)` ile sarmalayın.

| Sözdizimi | Anlam | Örnek |
|---|---|---|
| `$ident` | Kapsamdaki bir değişkeni ara değerle | `let $name = 0;` |
| `${expr}` | Bir meta ifadeyi değerlendir ve belirteçlerini ekle | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Bir yineleyici üzerinden alıntılanan belirteçleri tekrarla | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Kapsayan alıntı düzeylerini (`N-2`, `N-3`) hedefleyen çok aşamalı ekleme | `quote { quote { $$outer_expr } }` |

### `ToTokens` protokolü {#totokens-protocol}

`core.meta.contexts` içinde tanımlanan `ToTokens`, derleme zamanında bir
`TokenStream` değerine dönüşen türleri işaretler:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

`MetaExpr`, `core.meta.contexts.Type`, `Item`, `Pattern` ve `TokenStream` için
yerleşik uygulamalar mevcuttur.

### `QuoteBuilder`, `GroupBuilder` ve yardımcılar {#quotebuilder-groupbuilder-and-helpers}

Sözdizimi yapısı dinamik olarak belirlendiğinde `core.meta.quote` akıcı bir
oluşturucu API'si ve serbest yardımcı işlevler sağlar:

| Öğe | İşlemler |
|---|---|
| `QuoteBuilder` yapıcıları | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| `QuoteBuilder` belirteçler ve sabitler | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| `QuoteBuilder` gruplar | `paren_open()`, `brace_open()`, `bracket_open()` (`GroupBuilder` döndürür), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| `QuoteBuilder` ekleme ve şablonlar | `splice(ts)`, `interpolate<T: ToTokens>(v)` (`AstAccess` kullanır), `join<T: ToTokens>(items, sep)` (`AstAccess` kullanır), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Ser serbest işlevler | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Örnek: dinamik olarak kayıt tanımı oluşturma {#example-building-a-record-definition-dynamically}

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

## Derleme zamanı yansıması (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection`, `TypeInfo` tarafından döndürülen üst veri kayıtlarını
tanımlar. Tüm yansımalar çalışma zamanı maliyeti sıfır olacak şekilde derleme
zamanında çözümlenir.

### `TypeKind` {#typekind}

`TypeKind` 17 varyanta sahiptir: `Struct`, `Enum`, `Newtype`, `Unit`,
`Protocol`, `Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`,
`TypeParam`, `Associated`, `Primitive`, `Never`, `Infer` ve `Unknown`.
Yardımcılar: `is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()`
(`Reference`, `Pointer`), `is_primitive()` ve `name() -> Text`.

### Yansıma üst veri kayıtları {#reflection-metadata-records}

| Tür | Temel alanlar ve yöntemler |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; yöntemler `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; yöntemler `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; yöntemler `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; yöntemler `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; yöntemler `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; yöntemler `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; yöntemler `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; yöntemler `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; yöntemler `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; yöntemler `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; yöntemler `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; yöntemler `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Örnek: derleme zamanında dolgu ve sahiplik denetimi {#example-auditing-padding-and-ownership-at-compile-time}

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

## Öznitelikler ve `@cfg` yüklemleri (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` bir öğeye, alana, varyanta, parametreye veya modüle eklenen
herhangi bir `@name`, `@name = value` veya `@name(args...)` ek açıklamasını
temsil eder.

| Tür | Varyantlar / temel yöntemler |
|---|---|
| `Attribute` | Yapıcılar `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; erişiciler `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; denetimler `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; yapıcılar `ident`, `string`, `int`, `bool`; denetimler `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; yöntemler `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (içsel) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Bir yapılandırma yüklemi okuma {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` tek argümanlı bir `cfg`
özniteliğini kabul eder. Konumsal bir tanımlayıcı bir bayrağı temsil eder.
Adlandırılmış bir dizge bir anahtarı ve değerini temsil eder. `@cfg(target_os = "linux")`
için ayrıştırılan yüklem üzerinde `as_key_value()` çağrıldığında `("target_os", "linux")`
çiftini içeren `Maybe.Some` döner. Alanlar gizli kalır. Bayraklar ve bileşik
yüklemler bu erişiciden `Maybe.None` döndürür.

Üst veriyi programatik olarak oluştururken adlandırılmış bir koşul için
`MetaAttributeValue.string` ile `AttributeArg.named` kullanın. Adlandırılmış
bir tanımlayıcı bir dizgenin yerine geçemez. Hatalı biçimlendirilmiş bir alt
düğüm tüm `all`, `any` veya `not` ifadesini geçersiz kılar. Üst veri okuyucu,
kök dahil herhangi bir yol boyunca en fazla **128 yüklem düğümü** kabul eder.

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

## Kaynak aralıkları ve konumları (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Kaynak aralıkları `core.meta` genelinde `MetaSpan` olarak adlandırılır
(`core.tracing` içindeki izleme aralıklarından farklıdır). Her `MetaSpan` opak
bir kaynak kimliği, bir hijyen bağlamı kimliği ve
`SpanFlags { is_expansion, is_synthetic, is_hidden }` taşır.

| Tür | Yapıcılar ve yöntemler |
|---|---|
| `MetaSpan` | Hijyen konumları (derleyici içselleri): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inceleme: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; dönüşümler: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; yüklemler: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protokoller: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (önce birincil aralık olmak üzere `(MetaSpan, Maybe<Text>)` üreten `IntoIterator` uygular) |

- Kullanıcıya yönelik tanılar ve çağıranın kapsamında çözümlenmesi gereken
  üretilen kod için `call_site()` kullanın.
- Çağıranın tanımlayıcılarıyla çakışmaması gereken dahili yardımcı bağlamalar
  için `def_site()` kullanın.
- Bir bağlama makro içi adları `def_site()` üzerinden çözümlerken tanıları
  `call_site()` konumunda bildirmeli ise `mixed_site()` kullanın.

---

## Çıktılar, hatalar ve kaynak sınırları (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### `MetaOutput` protokolü {#metaoutput-protocol}

`MetaOutput` uygulayan türler `meta fn` giriş noktalarından döndürülebilir:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Yerleşik derleyici çıktıları `TokenStream` (kod üretir), `()` (tanı veya
yalnızca yan etkili meta işlevler) ve `T: MetaOutput` olmak üzere `Result<T, E>`
türleridir.

### `MetaError` ve `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` tüm 13 `MetaError`
varyantı boyunca yapılandırılmış derleme zamanı hatalarını taşır.
`err.message() -> Text` çağrısı insan tarafından okunabilir bir tanı dizgesi
biçimlendirir.

| Varyant | Alanlar | Anlam |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | İstenen `BuildAssets` yolu mevcut değil |
| `AssetReadError` | `{ path: Text, reason: Text }` | Varlık okunamadı veya UTF-8 olarak çözülemedi |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | AST işleme sırasında sözdizimi hatası |
| `ParseFailed` | `(List<ParseError>)` | Kurtarma ayrıştırıcısı bir veya daha fazla ayrıştırma hatası topladı |
| `TypeError` | `{ expected: Text, found: Text }` | Yansıma veya meta değerlendirmede tür uyuşmazlığı |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Meta çağrı yığını yapılandırılan özyineleme sınırını aştı |
| `IterationLimit` | `{ count: Int, limit: Int }` | Meta döngüsü yapılandırılan yineleme bütçesini aştı |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Meta değerlendirici bellek bütçesini aştı |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Meta yürütme gerçek zamanlı zaman aşımını aştı |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Etkin bağlamda işlem desteklenmiyor |
| `CacheError` | `{ key: Text, reason: Text }` | `MacroState` önbellek serileştirme veya arama hatası |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Yansımalı yöntem araması başarısız oldu |
| `Other` | `{ message: Text }` | Sınıflandırılmamış meta hatası |

### Varsayılan kaynak sınırları ve sürüm sabitleri {#default-resource-limits-and-version-constants}

| Sabit | Tür | Varsayılan değer |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 saniye) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Özelleşmiş meta alt modülleri {#specialized-meta-submodules}

### Danışma niteliğindeki temel öznitelikler (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Bu modül, çekirdek dilbilgisini genişletmeden sıradan Verum işlevleri
aracılığıyla beş danışma niteliğindeki özniteliği ayrıştırır. Her `parse_*`
işlevi bir `&Attribute` doğrular ve eşleşmede `Maybe<T>`, hatalı girdide
`Maybe.None` döndürür.

:::note{title="Danışma sınıflandırıcıları ve hesaplama özellikleri"}
Verum derleme zamanında yan etkileri **hesaplama özellikleri** (`Pure`, `IO`,
`Async`, `Fallible`, `Mutates`) aracılığıyla izler — Verum'da cebirsel etkiler
(algebraic effects) yoktur. `core.meta.diakrisis_attrs` tarafından ayrıştırılan
`@effect(<kind>)` özniteliği, derleyici dağıtımını değiştirmeyen danışma
niteliğinde bir temel sınıflandırıcıdır (Kleisli kategorisi üst verisi).
:::

| Öznitelik sözdizimi | Ayrıştırıcı ve dönüş türü | Kabul edilen argümanlar |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | `DiakrisisEffectKind.from_ident` (`EffectKind` takma adı) tarafından büyük/küçük harf duyarsız ayrıştırılan tek konumsal tanımlayıcı: `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | `InfinityLevel` üreten tek konumsal argüman: negatif olmayan tam sayı `Finite(n)`, `omega` (`Omega`) veya `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Sıradan bağımsız adlandırılmış argümanlar: `epsilon` (dizge) ve `depth` (negatif olmayan `Int`) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Sıfır argüman |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Sıfır argüman (varsayılan `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), tek konumsal negatif olmayan `Int` veya adlandırılmış `bound = <int>` |

### Çerçeve ve yürürlüğe koyma hijyeni (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

`@framework(...)` ve `@enact(epsilon = "...")` bildirimleri üzerinde yapısal
hijyen kurallarını uygular. `core.meta.*` üzerinde yeniden dışa aktarılır.

| Kural | İşlev | Önem derecesi | İlke |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Külliyat marka ön ekleriyle (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, büyük/küçük harf duyarsız) başlayan genel aksiyom adlarını reddeder; külliyat atıfları `@framework(...)` içine aittir |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Başında/sonunda veya bitişik işleçler olmadan ve yalnızca tek başına `Ω` ile rakamlar, `+`, `ω`, `Ω`, `·`, `²` üzerindeki ilkel adları (`ε_*`, `epsilon_*`) ya da ordinal dizgeleri kabul eder |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Bir `MetaClassifierTally` (`meta_classifier_tally_new()`) içinde en fazla bir meta-sınıflandırıcı adayına izin verir; iki veya daha fazlası hata üretir |

Toplu giriş noktası: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`.
Destekleyici türler: `HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`,
`HygieneDiagnostic`, `hygiene_diagnostic`.

### Taktik metaprogramlama (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

`core.meta.quote` (derleyici AST belirteç akışları üzerinde çalışır)
modülünden ayrı olarak `core.meta.tactic`, taktik birleştiricilerini Verum
verisi olarak modellemek ve normalleştirmek için soyut bir metaprogramlama
terim cebiri `MetaTerm` tanımlar:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Kategori | İşlevler |
|---|---|
| Akıllı yapıcılar | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Yüklemler | `is_meta_value(t)` (`Quote` ve `Const` için `true`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalleştirme | `beta_cancel(t)` (başta `splice(quote(e)) -> quote(e)`), `meta_normalise(t)` (`first` bir değere indirgendiğinde eşgüçlü aşağıdan yukarıya β-sadeleştirme ve `Seq` elemesi) |

Harici `Custom` detaylandırıcı dağıtımı ve `Reflect` hedef önbelleklemesi
çözümleyici çekirdeği tarafından gerçekleştirilir ve bu saf yüzey modülünde
değerlendirilmeden kalır.

### Deneysel kanıt kâhini (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Deneysel — güvenilmeyen aday üreteci"}
`core.meta.oracle` deneyseldir ve özellik kapılıdır. Harici kâhine **asla
güvenilmez**: önerdiği her aday kanıt terimi kabul edilmeden önce Verum tür
denetleyicisinden ve SMT doğrulama hattından geçmek zorundadır.
:::

| Öğe | Açıklama |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Ön ayarlar ve sabitler | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0.7, 4 aday, 5 sn), `aggressive_oracle_config()` (0.4, 16 aday, 30 sn) |
| Yanıt türleri | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Süzme yardımcıları | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Uyumluluk durumu {#conformance-status}

| Alt modül | Durum | Uyumluluk paketi ve kapsam |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — `MetaError` varyantları, varsayılan sınır sabitleri, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, kolaylık oluşturucuları |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — veri türleri ve tanı/arama numaralandırmaları (bağlam dağıtıcıları derleyici tarafından sağlanır) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — yansıma veri numaralandırmaları, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — beş danışma özniteliği ayrıştırıcısının tamamı ve reddetme yolları |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — R1–R3 kuralları ve toplu çalıştırıcı |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — `MetaTerm` yapıcıları, β-sadeleştirme ve normalleştirme |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome` ve güven süzgeçleri |

## Ayrıca bkz. {#see-also}

- **[Dil → metaprogramlama genel bakışı](/tr/docs/language/meta/overview)** — `meta fn` ve derleme zamanı değerlendirmesi için kullanıcı kılavuzu.
- **[Dil → quote ve hijyen](/tr/docs/language/meta/quote-and-hygiene)** — hijyen semantiği ve alıntılama örüntüleri.
- **[Dil → aşamalandırma](/tr/docs/language/meta/staging)** — N düzeyli aşamalı metaprogramlama ve aşama tutarlılığı.
- **[Dil → öznitelikler](/tr/docs/language/attributes)** — yerleşik `@` öznitelikleri ve `@cfg` değerlendirmesi.
- **[Başvuru → meta işlevler](/tr/docs/reference/meta-functions)** — ifade konumundaki `@name(...)` meta işlevlerinin kanonik kayıt defteri.
- **[Başvuru → taktikler](/tr/docs/reference/tactics)** — `MetaTerm.Custom` tarafından hedeflenen kayıtlı taktikler.
- **[Stdlib → proof](/tr/docs/stdlib/proof)** — kanıt taşıyan paketler, iyileştirme yansıması ve taktik birleştiricileri.
- **[Stdlib → context](/tr/docs/stdlib/context)** — çalışma zamanı bağımlılık enjeksiyonu bağlamları.
