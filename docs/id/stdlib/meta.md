---
sidebar_position: 1
title: meta
description: "Metaprogramming waktu kompilasi — konteks kapabilitas, aliran token, kuasi-kuotasi, refleksi, atribut, rentang, metaprogramming taktik, dan higienitas."
status: partial
status_detail: "Kesesuaian interpreter mencakup permukaan data murni di seluruh core.meta (parsial pada attribute, quote, span, token, dan contexts; hanya regresi pada mod, reflection, tactic, oracle, diakrisis_attrs, dan framework_hygiene). Dispatcher konteks yang disediakan kompilator dieksekusi di dalam evaluator meta waktu-kompilasi milik kompilator, bukan pustaka runtime mandiri."
locale: "id"
canonicalId: "stdlib/meta"
canonicalSha256: "ced619b67fdbe4a6"
slug: "/id/docs/stdlib/meta"
---

# `core.meta` — Metaprogramming waktu kompilasi {#core-meta-compile-time-metaprogramming}

`core.meta` adalah permukaan pustaka standar Verum untuk metaprogramming
waktu kompilasi. Modul ini berada di **Ring 4 (`language-services`)** dalam
arsitektur pelapisan pustaka standar (`core/rings.toml`), dieksekusi secara
eksklusif pada waktu kompilasi tanpa jejak runtime, dan bekerja identik di
seluruh profil runtime — termasuk `@cfg(runtime = "embedded")` dan
`@cfg(runtime = "no_runtime")`.

Gunakan `core.meta` saat Anda membutuhkan pembuatan kode waktu kompilasi,
makro `@derive`, introspeksi tipe atau tata letak, penyematan aset waktu
build, transformasi AST, diagnostik waktu kompilasi, metaprogramming bertahap
N-tingkat, atau metaprogramming taktik. Utamakan generik dan protokol biasa
terlebih dahulu apabila polimorfisme parametrik sudah mencukupi; gunakan
`core.context` untuk injeksi dependensi runtime.

## Mulai cepat {#quick-start}

Inspeksi lokasi sumber dan aliran token murni tanpa memerlukan ekspansi makro waktu kompilasi:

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

## Arsitektur dan hierarki konteks {#architecture-and-context-hierarchy}

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    ARSITEKTUR METAPROGRAMMING                           │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  KONTEKS KAPABILITAS (disediakan kompilator, overhead runtime 0 ns)     │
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
│  ALUR TOKEN & AST                                                       │
│  TokenStream ──► parse_*() ──► Simpul AST ──► to_tokens() ──► Keluaran  │
│  quote { ... } ($ident, ${expr}, $[for ...]) ──► TokenStream            │
└─────────────────────────────────────────────────────────────────────────┘
```

Kapabilitas meta berjenjang dari komputasi murni hingga perkakas waktu build
penuh:

- **Tingkat 0 — Komputasi murni**: aritmetika, `Text`, koleksi, alur kendali,
  dan pencocokan pola di dalam `meta fn` tidak memerlukan konteks apa pun.
- **Tingkat 1 — Introspeksi tipe**: `TypeInfo` memeriksa bidang, varian,
  generik, protokol, tata letak memori, semantik kepemilikan, dan metode.
- **Tingkat 2 — Sintaksis dan higienitas**: `AstAccess`, `Hygiene`,
  `TokenStream`, dan `quote { ... }` mengurai, mentransformasi, memformat,
  serta memancarkan kode Verum secara higienis.
- **Tingkat 3 — Sumber daya build dan diagnostik**: `BuildAssets` memuat
  berkas proyek hanya-baca; `CompileDiag` memancarkan galat, peringatan,
  catatan, dan saran perbaikan terstruktur.
- **Tingkat 4 — Runtime meta, staging, dan perkakas**: `MetaRuntime`,
  `MacroState`, `StageInfo`, `CodeSearch`, `ProjectInfo`, `SourceMap`,
  `Schema`, `DepGraph`, dan `MetaBench` mendukung memoisasi, staging
  N-tingkat, pencarian basis kode, validasi skema, serta pemrofilan waktu
  kompilasi.

### Memilih konteks meta {#choosing-a-meta-context}

| Tugas di dalam `meta fn` | Konteks (`core.meta.contexts`) | Operasi umum |
|---|---|---|
| Menginspeksi bidang struct, varian enum, atau tata letak | `TypeInfo` | `name_of<T>()`, `fields_of<T>()`, `variants_of<T>()` |
| Mengurai atau menelusuri sintaks yang masuk | `AstAccess` | Mengurai aliran token menjadi pegangan AST buram |
| Menghasilkan pengidentifikasi lokal yang tidak bertabrakan | `Hygiene` | `Hygiene.gensym("guard")` |
| Memancarkan galat, peringatan, atau saran perbaikan waktu kompilasi | `CompileDiag` | Diagnostik terstruktur yang ditambatkan ke `MetaSpan` |
| Menyematkan atau memvalidasi berkas & skema waktu build | `BuildAssets`, `Schema`, `ProjectInfo` | Pemuatan aset hanya-baca dan kueri manifes |
| Mempertahankan keadaan lintas evaluasi bertahap | `MacroState`, `StageInfo`, `MetaRuntime` | Memoisasi dan kendali staging N-tingkat |

### Isomorfisme dengan konteks runtime {#isomorphism-with-runtime-contexts}

Konteks meta berbagi sintaksis `using` dan disiplin aljabar yang sama dengan
konteks runtime di `core.context`, tetapi disediakan secara implisit oleh
kompilator:

| Aspek | Konteks runtime (`core.context`) | Konteks meta (`core.meta.contexts`) |
|---|---|---|
| Deklarasi | `fn f() -> T using [C]` | `meta fn f() -> T using [C]` |
| Penyedia | `provide C = value` eksplisit | Disediakan secara implisit oleh kompilator |
| Overhead | Pencarian slot runtime (~2–30 ns) | Tanpa overhead runtime (waktu kompilasi) |
| Grup konteks | `using WebCtx = [A, B]` | `using MetaCore = [TypeInfo, AstAccess, CompileDiag, Hygiene]` |
| Batas negatif | `using [!Database]` | `using [!BuildAssets]` |
| Kemurnian implisit | Opt-in (`pure fn`) | Selalu murni (`meta fn` murni secara implisit) |

:::note{title="Jalur mount: ekspor ulang payung vs konteks"}
`core.meta` mengekspor ulang tipe data inti (`TokenStream`, `Token`,
`TokenKind`, `TokenTree`, `MetaSpan`, `SourceLocation`, `SpanRange`, rekaman
refleksi, `Attribute`, `AttributeArg`, `MetaOutput`, `MetaError`, `MetaResult`,
rekaman diagnostik/pencarian/tolok ukur, serta simbol `framework_hygiene`)
pada akar payungnya.

**14 konteks kapabilitas** dan **15 grup konteks `using`** **tidak**
diekspor ulang di akar payung. Mount secara eksplisit dari
`core.meta.contexts`:

```verum
mount core.meta.{TokenStream, TypeKind, MetaSpan};
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};
```

Grup konteks seperti `using MetaDerive = [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene]`
dideklarasikan di `core.meta.contexts`; cantumkan konteks penyusunnya secara
eksplisit di dalam klausa `mount` dan `using [...]` saat menulis fungsi meta
lintas modul.

Submodul khusus (`core.meta.quote`, `core.meta.tactic`,
`core.meta.diakrisis_attrs`, `core.meta.oracle`) di-mount melalui jalur
terkualifikasi.
:::

## Mulai cepat: menulis makro `@derive` {#quick-start-writing-a-derive-macro}

```verum
mount core.meta.{TokenStream, TypeKind};
mount core.meta.token.Token;
mount core.meta.contexts.{TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene};

@derive_macro("Debug")
meta fn derive_debug<T>() -> TokenStream using [TypeInfo, AstAccess, CompileDiag, MacroState, Hygiene] {
    let kind = TypeInfo.kind_of<T>();
    if !(kind is TypeKind.Struct) {
        CompileDiag.emit_error(
            f"derive_debug hanya mendukung tipe rekaman, ditemukan {kind.name()}",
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

## Peta modul {#module-map}

| Modul | Peran | Item utama |
|---|---|---|
| `core.meta` | Ekspor ulang payung, keluaran, galat, dan batas bawaan | `MetaOutput`, `MetaError`, `MetaResult`, `DEFAULT_RECURSION_LIMIT`, `DEFAULT_ITERATION_LIMIT`, `DEFAULT_MEMORY_LIMIT`, `DEFAULT_TIMEOUT_MS`, `VERSION`, `VERSION_INFO` |
| `core.meta.contexts` | Konteks kapabilitas dari kompilator, grup konteks, dan handle AST | 14 konteks, 15 grup `using`, `ToTokens`, `MetaExpr`, `Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`, `ParseResult`, `MetaParseError`, `DiagnosticBuilder`, `FormatOptions` |
| `core.meta.token` | Aliran token, pohon token berimbang, dan primitif leksikal | `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `TokenKind`, `Delimiter`, `Spacing`, `Keyword`, `Literal`, `StringKind`, `LexError` |
| `core.meta.quote` | Internal kuasi-kuotasi dan pembangun sintaksis terprogram | `QuoteBuilder`, `GroupBuilder`, `QuotePart`, `empty`, `ident`, `string`, `int`, `join_with`, `parens`, `braces`, `brackets` |
| `core.meta.reflection` | Introspeksi tipe dan tata letak waktu kompilasi tanpa overhead | `TypeKind`, `FieldInfo`, `VariantInfo`, `VariantKind`, `GenericParam`, `ProtocolInfo`, `FunctionInfo`, `ParamInfo`, `Visibility`, `PrimitiveType`, `TraitBound`, `LifetimeParam`, `OwnershipInfo`, `FieldOffset`, `MethodResolution` |
| `core.meta.attribute` | Metadata atribut dan pengurai `@cfg` / `@derive` / `@repr` | `Attribute`, `AttributeStyle`, `AttributeArg`, `MetaAttributeValue`, `CfgPredicate`, `DeriveInfo`, `ReprInfo`, `ReprKind` |
| `core.meta.span` | Rentang sumber, lokasi higienitas, dan diagnostik multi-rentang | `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan`, `MultiSpanIter` |
| `core.meta.diakrisis_attrs` | Atribut klasifikasi fondasional yang bersifat anjuran | `DiakrisisEffectKind` (`EffectKind`), `EffectAttr`, `InfinityLevel`, `InfinityCategoryAttr`, `AutopoieticAttr`, `LudicDesignAttr`, `CutEliminationAttr`, `CUT_ELIMINATION_DEFAULT_BOUND`, `parse_*` |
| `core.meta.framework_hygiene` | Aturan higienitas waktu kompilasi (R1–R3) untuk `@framework` dan `@enact` | `HygieneSeverity`, `HygieneDiagnostic`, `MetaClassifierTally`, `validate_foundation_neutral_name`, `validate_epsilon_canonicalisable`, `validate_meta_classifier_uniqueness`, `run_all_hygiene_rules` |
| `core.meta.tactic` | Aljabar metaprogramming taktik abstrak | `MetaTerm`, `meta_quote`, `meta_splice`, `meta_reflect`, `meta_custom`, `meta_seq`, `meta_const`, `is_meta_value`, `references_elaborator`, `beta_cancel`, `meta_normalise`, `meta_is_normal` |
| `core.meta.oracle` | Permukaan oracle saran bukti eksperimental | `OracleConfig`, `OracleCandidate`, `OracleResponse`, `OracleOutcome`, `default_oracle_config`, `aggressive_oracle_config`, `has_viable_candidate`, `filter_by_confidence`, `candidate_count_above` |

---

## Konteks kapabilitas (`core.meta.contexts`) {#capability-contexts-core-meta-contexts}

Seluruh 14 konteks beranotasi `@compiler_provided`. Mintalah hanya konteks atau
grup konteks paling sempit yang dibutuhkan fungsi meta agar pemanggil dan
perkakas dapat mengaudit jejak waktu build-nya.

### Konteks inti dan pembuatan kode {#core-and-code-generation-contexts}

| Konteks | Tujuan | Operasi utama |
|---|---|---|
| `BuildAssets` | Pemuatan aset proyek hanya-baca dan ter-cache (tanpa penelusuran `..`, tanpa tulis, tanpa jaringan) | `load(path) -> MetaResult<List<Byte>>`, `load_text(path) -> MetaResult<Text>`, `exists(path) -> Bool`, `list_dir(path) -> MetaResult<List<Text>>`, `metadata(path) -> MetaResult<AssetMetadata>`, `project_root() -> Text`, `asset_dirs() -> List<Text>` |
| `TypeInfo` | Refleksi tipe, protokol, tata letak, kepemilikan, dan metode waktu kompilasi | `name_of<T>()`, `simple_name_of<T>()`, `module_of<T>()`, `kind_of<T>()`, `fields_of<T>()`, `variants_of<T>()`, `generics_of<T>()`, `protocols_of<T>()`, `implements<T, P>()`, `associated_types_of<T, P>()`, `attributes_of<T>()`, `has_attribute<T>(name)`, `get_attribute<T>(name)`, `doc_of<T>()`, `is_copy<T>()`, `is_send<T>()`, `is_sync<T>()`, `is_sized<T>()`, `type_id<T>()`, `functions_of<T>()`, `method_of<T>(name)`, `static_functions_of<T>()`, `instance_methods_of<T>()`, `bounds_of<T>()`, `lifetime_params_of<T>()`, `where_clause_of<T>()`, `field_offset<T>(name)`, `memory_layout_of<T>()`, `stride_of<T>()`, `ownership_of<T>()`, `needs_drop<T>()`, `super_types_of<T>()`, `inner_type_of<T>()`, `element_type_of<T>()`, `key_value_types_of<T>()` |
| `AstAccess` | Penguraian, penguraian pemulihan, visitor AST, pencetakan rapi, dan akses masukan makro | `parse_expr`, `parse_type`, `parse_item`, `parse_pattern`, `parse_statement`, `parse_block`, `validate`, `call_site`, `def_site`, `mixed_site`, `input`, `attr_args`, `visit_expr`, `visit_type`, `visit_pattern`, `visit_statement`, `visit_item`, `visit_all_exprs`, `parse_expr_recovery`, `parse_type_recovery`, `parse_item_recovery`, `parse_items_recovery`, `pretty_print`, `pretty_print_with`, `pretty_print_expr`, `pretty_print_type`, `span_source`, `span_join`, `spans_overlap` |
| `CompileDiag` | Memancarkan galat kompilator, peringatan, catatan, pesan bantuan, dan diagnostik terstruktur | `emit_error`, `emit_warning`, `emit_note`, `emit_help`, `emit_error_with_code`, `emit_warning_with_code`, `diagnostic() -> DiagnosticBuilder`, `has_errors()`, `error_count()`, `warning_count()` |
| `Hygiene` | Fasad higienitas terpadu atas lokasi rentang, simbol unik, dan ID pemanggilan | `gensym(base) -> Text`, `call_site() -> MetaSpan`, `def_site() -> MetaSpan`, `mixed_site() -> MetaSpan`, `invocation_id() -> InvocationId`, `stage_unique_ident(base) -> Text` |

### Konteks runtime, caching, dan staging {#runtime-caching-and-staging-contexts}

| Konteks | Tujuan | Operasi utama |
|---|---|---|
| `MetaRuntime` | Identitas crate/modul, profil runtime, batas sumber daya, konfigurasi `Verum.toml`, dan lingkungan build | `crate_name()`, `module_path()`, `crate_version() -> (Int, Int, Int)`, `runtime_config() -> Text`, `compiler_version() -> (Int, Int, Int)`, `recursion_limit()`, `iteration_limit()`, `memory_limit()`, `timeout_ms()`, `config_get`, `config_get_int`, `config_get_bool`, `config_get_array`, `env(key)`, `is_ci()` |
| `MacroState` | Caching per-kompilasi, memoisasi, penghitung pemanggilan, dan pendaftaran dependensi inkremental | `cache_get<T>`, `cache_set<T>`, `cache_has`, `cache_remove`, `cache_clear`, `memo<T>`, `memo_typed<K, V>`, `invocation_count()`, `invocation_id() -> UInt64`, `current_macro_name()`, `call_depth()`, `depend_on_file(path)`, `depend_on_type<T>()`, `depend_on_env(var)`, `cache_keys()`, `cache_stats() -> CacheStats` |
| `StageInfo` | Kueri metaprogramming bertahap N-tingkat, validasi koherensi, batas tahap, dan pelacakan generasi | `current_stage() -> UInt32`, `max_stage() -> UInt32`, `is_runtime()`, `is_compile_time()`, `is_max_stage()`, `is_valid_stage`, `is_valid_transition`, `quote_target_stage()`, `stage_unique_ident(base)`, `quote_depth()`, `function_stage(path)`, `functions_at_stage(level)`, `is_staged_enabled()`, `stage_config(key)`, `stage_iteration_limit()`, `stage_recursion_limit()`, `stage_memory_limit()`, `stage_timeout_ms()`, `can_generate(target)`, `generation_chain() -> List<StageRecord>`, `trace_marker(label) -> TraceMarker`, `stage_trace_markers()`, `generation_origin()`, `generation_source_function()` |

### Konteks analisis, perkakas, dan validasi {#analysis-tooling-and-validation-contexts}

| Konteks | Tujuan | Operasi utama |
|---|---|---|
| `CodeSearch` | Pencarian seluruh basis kode untuk fungsi, tipe, penggunaan, pola AST, dan graf modul | `find_functions_with_attr`, `find_functions_by_pattern`, `find_functions_in_module`, `find_functions_by_return_type`, `find_types_implementing`, `find_types_with_attr`, `find_types_by_pattern`, `find_types_in_module`, `find_function_usages`, `find_type_usages`, `find_const_usages`, `find_pattern`, `find_string_literal`, `all_modules`, `module_public_items`, `module_dependencies`, `module_dependents` |
| `ProjectInfo` | Metadata paket, dependensi, fitur bergaya Cargo, target triple/arch/endianness, dan jalur build | `package_name`, `package_version`, `package_authors`, `package_description`, `package_license`, `package_repository`, `dependencies`, `dev_dependencies`, `has_dependency`, `dependency_version`, `enabled_features`, `is_feature_enabled`, `default_features`, `target_triple`, `target_os`, `target_arch`, `is_debug`, `is_release`, `opt_level`, `target_pointer_width`, `target_endian`, `target_has_feature`, `project_root`, `source_dir`, `output_dir`, `manifest_path` |
| `SourceMap` | Melacak cakupan yang dihasilkan dan memetakan rentang hasil kembali ke rentang sumber | `enter_generated(name)`, `exit_generated()`, `current_scope()`, `scope_path()`, `map_span_to_generator`, `map_span_to_source`, `get_source_span`, `synthetic_span(message)`, `add_line_directive(file, line)`, `get_mappings() -> List<SpanMapping>` |
| `Schema` | Validasi struktural atas keluaran `TokenStream` yang dihasilkan terhadap skema deklaratif | `function_schema() -> FunctionSchemaBuilder`, `type_schema() -> TypeSchemaBuilder`, `expr_schema() -> ExprSchemaBuilder`, `module_schema() -> ModuleSchemaBuilder`, `validate(code, schema)`, `validate_and_fix(code, schema)`, `is_function`, `is_type`, `is_expression`, `is_statement`, `is_item` |
| `DepGraph` | Kueri dependensi modul, deteksi siklus, urutan topologis/kompilasi, dan SCC | `dependencies_of`, `transitive_dependencies`, `dependents_of`, `transitive_dependents`, `find_cycles`, `in_cycle_with`, `topological_order`, `compilation_order`, `depth`, `strongly_connected_components`, `leaf_modules`, `root_modules` |
| `MetaBench` | Pewaktuan waktu kompilasi, pelacakan penggunaan memori, dan penghitung (dilaporkan via `--bench-meta`) | `start(name) -> BenchTimer`, `now_ns() -> UInt64`, `report`, `report_with_context`, `memory_usage`, `peak_memory`, `report_memory`, `count`, `count_by`, `get_count`, `all_results() -> List<BenchResult>`, `stats(name) -> Maybe<BenchStats>` |

### Aturan koherensi tahap {#stage-coherence-rule}

Dalam metaprogramming bertahap N-tingkat, Tahap `0` adalah kode runtime, Tahap `1`
adalah `meta fn` standar, dan Tahap `N` dideklarasikan sebagai `meta(N) fn`.
Setiap blok `quote { ... }` menurunkan tahap sebanyak **tepat satu**:

```text
Tahap 3 ──► quote { } ──► Tahap 2 ──► quote { } ──► Tahap 1 ──► quote { } ──► Tahap 0
```

Kompilator menolak tingkat tahap yang tidak valid (`E1001`), pemanggilan fungsi
bertingkat lebih tinggi dari tahap lebih rendah (`E1002`), ketidakcocokan tahap
quote (`E1003`), pengembalian nilai runtime melintasi batas tahap (`E1004`),
dan dependensi tahap melingkar (`E1005`).

### Tipe AST dan utilitas pendukung {#supporting-ast-and-utility-types}

`core.meta.contexts` juga mendefinisikan handle AST opak-kompilator (`MetaExpr`,
`Type`, `Item`, `Pattern`, `Statement`, `MetaBlock`), pembawa penguraian
pemulihan (`ParseResult<T>`, `MetaParseError` — diekspor ulang sebagai
`ParseError` di akar), opsi pemformatan (`FormatOptions` dengan `default()` /
`compact()` dan `BraceStyle.{SameLine, NextLine, Adaptive}`), diagnostik
terstruktur (`DiagnosticBuilder`, `DiagnosticSeverity.{Error, Warning, Note, Help}`,
`SpanLabel`, `Suggestion`, `SuggestionKind.{Note, Help, Fix}`), serta rekaman
pencarian, skema, staging, dan tolok ukur (`AssetMetadata`, `CacheStats`,
`StageRecord`, `TraceMarker`, `InvocationId`, `FunctionSearchResult`,
`TypeSearchResult`, `UsageInfo`, `UsageContext`, `PatternMatch`, `ItemInfo`,
`ItemKind`, `DependencyInfo`, `SpanMapping`, `CodeSchema`, `SchemaError`,
`SchemaErrorSeverity.{Error, Warning, Info}`, `BenchTimer`, `BenchResult`,
`BenchStats`).

---

## Grup konteks (`core.meta.contexts`) {#context-groups-core-meta-contexts}

Seluruh 15 grup `using` didefinisikan dalam `core.meta.contexts`:

| Grup | Konteks yang disertakan | Penggunaan umum |
|---|---|---|
| `MetaCore` | `TypeInfo`, `AstAccess`, `CompileDiag`, `Hygiene` | Makro higienis sehari-hari dan pembuatan kode |
| `MetaFull` | Seluruh 14 konteks meta | Program meta menyeluruh (gunakan seperlunya) |
| `MetaTypes` | `TypeInfo` | Introspeksi tipe murni dengan otoritas minimal |
| `MetaSafe` | `TypeInfo`, `AstAccess`, `CompileDiag` | Transformasi sintaksis murni tanpa I/O atau caching |
| `MetaNoIO` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MetaRuntime`, `MacroState`, `StageInfo`, `ProjectInfo`, `Hygiene` | Logika waktu kompilasi kaya yang dijamin bebas I/O berkas (`!BuildAssets`) |
| `MetaDerive` | `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Makro `@derive` dengan memoisasi dan higienitas |
| `MetaAttr` | `BuildAssets`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Makro atribut yang juga membaca berkas proyek |
| `MetaStaged` | `StageInfo`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState`, `Hygiene` | Generator kode multi-tahap `meta(N) fn` |
| `MetaAnalysis` | `CodeSearch`, `TypeInfo`, `AstAccess`, `CompileDiag` | Pembuatan registri dan analisis basis kode berbasis pola |
| `MetaProject` | `ProjectInfo`, `TypeInfo`, `AstAccess`, `CompileDiag` | Pembuatan kode bersyarat menurut target atau fitur |
| `MetaSourced` | `SourceMap`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generator kode yang memancarkan peta rentang generator-ke-sumber yang presisi |
| `MetaValidated` | `Schema`, `TypeInfo`, `AstAccess`, `CompileDiag` | Generator kode yang memvalidasi token keluaran terhadap skema |
| `MetaDeps` | `DepGraph`, `ProjectInfo`, `CompileDiag` | Pemeriksaan build arsitektur dan deteksi siklus |
| `MetaProfiled` | `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag` | Makro terinstrumentasi yang diprofilkan dengan `--bench-meta` |
| `MetaTooling` | `CodeSearch`, `ProjectInfo`, `SourceMap`, `Schema`, `DepGraph`, `MetaBench`, `TypeInfo`, `AstAccess`, `CompileDiag`, `MacroState` | Rangkaian lengkap analisis, validasi, dan pemrofilan |

---

## Aliran token (`core.meta.token`) {#token-streams-core-meta-token}

`TokenStream` merepresentasikan kode sumber berimbang sebagai barisan simpul
`TokenTree` beserta `MetaSpan` yang menaunginya. Tipe ini mengimplementasikan
`Clone`, `Add` (penggabungan aliran melalui `+`), `Debug`, dan `Display`.

### Tipe inti {#core-types}

```verum
public type TokenTree is
    | Leaf(Token)
    | Grouped(TokenGroup);

public type Delimiter is
    | Parenthesis   // ( ... )
    | Brace         // { ... }
    | Bracket       // [ ... ]
    | Invisible;    // pengelompokan tanpa karakter terlihat

public type TokenKind is
    | Ident(Text)
    | Kw(Keyword)
    | Lit(Literal)
    | Punct(Char, Spacing)
    | DocComment(Text)
    | Eof;

public type Spacing is
    | Joint         // langsung diikuti token tanda baca lain (mis. `->`, `&&`)
    | Alone;        // terpisah dari token berikutnya

public type Literal is
    | Int { public value: Int, public suffix: Maybe<Text> }
    | Float { public value: Float64, public suffix: Maybe<Text> }
    | String { public value: Text, public kind: StringKind }   // Normal | Format | Raw | RawFormat
    | Char(Char)
    | Bool(Bool)
    | ByteString(Bytes);
```

### API `TokenStream`, `Token`, dan `TokenGroup` {#tokenstream-token-and-tokengroup-api}

| Tipe | Konstruktor & metode |
|---|---|
| `TokenStream` | `empty()`, `from_token(t)`, `from_tree(tree)`, `from_trees(trees)`, `from_str(src) -> Result<Self, LexError>` (intrinsik), `ident(name)`, `literal(lit)`, `punct(ch, spacing)` |
| Inspeksi `TokenStream` | `is_empty()`, `len()`, `span() -> MetaSpan`, `first() -> Maybe<&TokenTree>`, `last() -> Maybe<&TokenTree>`, `trees() -> &List<TokenTree>`, `trees_mut()`, `into_trees()`, `to_trees()`, `flatten() -> List<Token>` |
| Penyuntingan `TokenStream` | `append(other)`, `prepend(other)`, `push(tree)`, `insert(idx, tree)`, `remove(idx) -> (Self, Maybe<TokenTree>)`, `take(n)`, `skip(n)`, `split_at(idx) -> (Self, Self)`, `wrap(delimiter)`, `map(f)`, `filter(pred)`, `filter_map(f)`, `with_span(span)` |
| `TokenTree` | `span()`, `set_span(span)`, `is_token()`, `is_group()`, `as_token() -> Maybe<&Token>`, `as_group() -> Maybe<&TokenGroup>`, `flatten() -> List<Token>` |
| `TokenGroup` | `new(delimiter, tokens)`, `delimiter()`, `tokens() -> &TokenStream`, `tokens_mut()`, `into_tokens()` |
| `Delimiter` | `open() -> Maybe<Char>`, `close() -> Maybe<Char>` |
| `Token` | `ident(name)`, `ident_spanned(name, span)`, `keyword(kw)`, `literal(val)`, `punct(ch, spacing)`, `is_ident()`, `as_ident()`, `is_keyword()`, `as_keyword()`, `is_literal()`, `as_literal()`, `is_punct()`, `as_punct()`, `with_span(span)` |
| `Keyword` | `from_name(name: &Text) -> Maybe<Keyword>` (mendukung kata kunci tercadang inti `let`, `fn`, `is` dan kata kunci kontekstual seperti `type`, `implement`, `protocol`, `using`, `provide`, `context`, `mount`, `meta`, `pure`, `async`, `await`) |
| `Literal` | `int(v)`, `float(v)`, `string(s)`, `format_string(s)`, `raw_string(s)`, `char(c)`, `bool(b)`, `as_int()`, `as_float()`, `as_string()` |
| `LexError` | `LexError { message: Text, span: MetaSpan }`, `LexError.new(message, span)` (mengimplementasikan `Display`, `Debug`, `PartialEq`, `Eq` berdasarkan pesan) |

### Contoh: membungkus dan memeriksa token {#example-wrapping-and-inspecting-tokens}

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

## Kuasi-kuotasi dan pembangun sintaksis (`core.meta.quote`) {#quasi-quotation-and-syntax-builders-core-meta-quote}

### Sintaksis interpolasi `quote { ... }` {#quote-interpolation-syntax}

Parser mengurai `quote { ... }` secara langsung menjadi `ExprKind::Quote` dan evaluator meta memperluas sambungan (*splice*) selama evaluasi waktu kompilasi menjadi `TokenStream`. Perhatikan bahwa menyambung nilai `Text` memancarkan token literal string; bungkus nama pengenal dengan `Token.ident(...)` saat menyambung ke posisi nama tipe atau field.

| Sintaksis | Arti | Contoh |
|---|---|---|
| `$ident` | Menginterpolasi variabel dalam cakupan | `let $name = 0;` |
| `${expr}` | Mengevaluasi ekspresi meta dan menyisipkan tokennya | `fn ${fn_name}() -> Int { ${value} }` |
| `$[for x in iter { ... }]` | Mengulang token terkuotasi melintasi iterator | `$[for f in fields { let n = Token.ident(f.name); self.$n, }]` |
| `$$` / `$$$` | Sambungan multi-tahap yang menargetkan tingkat quote pembungkus (`N-2`, `N-3`) | `quote { quote { $$outer_expr } }` |

### Protokol `ToTokens` {#totokens-protocol}

Didefinisikan dalam `core.meta.contexts`, `ToTokens` menandai tipe yang
berkonversi menjadi `TokenStream` pada waktu kompilasi:

```verum
public type ToTokens is protocol {
    meta fn to_tokens(&self) -> TokenStream using AstAccess;
};
```

Implementasi bawaan tersedia untuk `MetaExpr`, `core.meta.contexts.Type`,
`Item`, `Pattern`, dan `TokenStream`.

### `QuoteBuilder`, `GroupBuilder`, dan pembantu {#quotebuilder-groupbuilder-and-helpers}

Ketika struktur sintaksis ditentukan secara dinamis, `core.meta.quote`
menyediakan API pembangun yang fasih dan fungsi pembantu bebas:

| Item | Operasi |
|---|---|
| Konstruktor `QuoteBuilder` | `new()`, `new_spanned(span)`, `with_span(span)`, `build() -> TokenStream` |
| Token & literal `QuoteBuilder` | `ident(name)`, `keyword(kw)`, `punct(ch)`, `punct_joint(ch)`, `operator(op)`, `int_lit(v)`, `float_lit(v)`, `string_lit(v)`, `char_lit(v)`, `bool_lit(v)` |
| Grup `QuoteBuilder` | `paren_open()`, `brace_open()`, `bracket_open()` (mengembalikan `GroupBuilder`), `paren(ts)`, `brace(ts)`, `bracket(ts)`, `group(delim, ts)` |
| Penyambungan & templat `QuoteBuilder` | `splice(ts)`, `interpolate<T: ToTokens>(v)` (menggunakan `AstAccess`), `join<T: ToTokens>(items, sep)` (menggunakan `AstAccess`), `let_binding(name, val)`, `function(name, params, ret, body)`, `type_def(name, def)`, `impl_block(proto, ty, body)` |
| `GroupBuilder` | `ident(name)`, `punct(ch)`, `keyword(kw)`, `splice(ts)`, `close() -> QuoteBuilder` |
| Fungsi bebas | `empty()`, `ident(name)`, `string(val)`, `int(val)`, `join_with(streams, sep)`, `parens(ts)`, `braces(ts)`, `brackets(ts)` |

### Contoh: membangun definisi rekaman secara dinamis {#example-building-a-record-definition-dynamically}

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

## Refleksi waktu kompilasi (`core.meta.reflection`) {#compile-time-reflection-core-meta-reflection}

`core.meta.reflection` mendefinisikan rekaman metadata yang dikembalikan oleh
`TypeInfo`. Seluruh refleksi diselesaikan pada waktu kompilasi tanpa biaya
runtime.

### `TypeKind` {#typekind}

`TypeKind` memiliki 17 varian: `Struct`, `Enum`, `Newtype`, `Unit`, `Protocol`,
`Tuple`, `Array`, `Slice`, `Reference`, `Pointer`, `Function`, `TypeParam`,
`Associated`, `Primitive`, `Never`, `Infer`, dan `Unknown`. Pembantu:
`is_compound()` (`Struct`, `Enum`, `Tuple`), `is_reference()` (`Reference`,
`Pointer`), `is_primitive()`, dan `name() -> Text`.

### Rekaman metadata refleksi {#reflection-metadata-records}

| Tipe | Bidang & metode utama |
|---|---|
| `FieldInfo` | `name`, `index`, `type_name`, `type_kind`, `visibility`, `is_mutable`, `attributes`, `doc`, `span`; metode `has_attribute`, `get_attribute`, `is_public`, `is_private`, `is_tuple_field`, `accessor() -> Text` |
| `VariantInfo` | `name`, `index`, `kind: VariantKind` (`Unit`, `Tuple`, `Struct`), `fields`, `attributes`, `doc`, `span`; metode `has_attribute`, `get_attribute`, `is_unit`, `is_tuple`, `is_struct`, `pattern()`, `wildcard_pattern()` |
| `GenericParam` | `name`, `index`, `kind: GenericParamKind` (`Type`, `Lifetime`, `Const`), `bounds`, `default`, `span`; metode `has_bound`, `is_constrained`, `has_default`, `declaration()` |
| `ProtocolInfo` | `name`, `path`, `generics`, `super_protocols`, `associated_types: List<AssociatedTypeInfo>`, `required_methods`, `provided_methods`, `attributes`, `doc`, `span`; metode `is_marker`, `all_methods`, `has_associated_type`, `get_associated_type` |
| `FunctionInfo` | `name`, `path`, `generics`, `params: List<ParamInfo>`, `return_type`, `return_kind`, `is_async`, `is_const`, `is_unsafe`, `is_pure`, `is_meta`, `contexts`, `attributes`, `doc`, `visibility`, `span`; metode `self_param`, `is_method`, `is_static`, `non_self_params`, `requires_context`, `signature()` |
| `ParamInfo` | `name`, `index`, `type_name`, `type_kind`, `is_mut`, `is_self_param`, `self_kind: Maybe<SelfKind>` (`Value`, `Ref`, `RefMut`), `default`, `attributes`, `span`; metode `is_self`, `declaration()` |
| `Visibility` | `Public`, `Private`, `Crate`, `Super`, `In(Text)`; metode `is_public()`, `keyword() -> Maybe<Text>` |
| `PrimitiveType` | `Bool`, `Char`, `Int8`, `Int16`, `Int32`, `Int64`, `Int`, `UInt8`, `UInt16`, `UInt32`, `UInt64`, `ISize`, `USize`, `Float32`, `Float64`, `Text`, `Unit`; metode `name()`, `size()`, `is_numeric()`, `is_signed()`, `is_unsigned()`, `is_float()` |
| `TraitBound` | `protocol_name`, `protocol_path`, `type_args`, `associated_types`, `is_negative`, `is_maybe`, `span`; metode `syntax()`, `is_marker()`, `implies_copy()` |
| `LifetimeParam` | `name`, `index`, `bounds`, `is_static`, `is_anonymous`, `span`; metode `syntax()`, `declaration()`, `has_bounds()` |
| `OwnershipInfo` | `is_copy`, `is_clone`, `is_send`, `is_sync`, `has_drop`, `needs_drop`, `is_unpin`, `has_interior_mutability`, `blocking_fields`; metode `is_trivially_copyable()`, `is_thread_safe()`, `requires_cleanup()`, `non_copy_reason()` |
| `FieldOffset` | `name`, `offset`, `size`, `align`, `padding_before`; metode `end()`, `has_padding()` |
| `MethodResolution` | `function: FunctionInfo`, `source: MethodSource` (`Inherent`, `Protocol`, `Derived`, `Generated`), `providing_protocol: Maybe<Text>`, `is_default_impl: Bool` |

### Contoh: mengaudit padding dan kepemilikan pada waktu kompilasi {#example-auditing-padding-and-ownership-at-compile-time}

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

## Atribut dan predikat `@cfg` (`core.meta.attribute`) {#attributes-and-cfg-predicates-core-meta-attribute}

`Attribute` merepresentasikan setiap anotasi `@name`, `@name = value`, atau
`@name(args...)` yang dilekatkan pada suatu item, bidang, varian, parameter,
atau modul.

| Tipe | Varian / metode utama |
|---|---|
| `Attribute` | Konstruktor `simple(name)`, `with_value(name, value)`, `with_args(name, args)`; pengakses `name()`, `span()`, `with_span(span)`, `is_simple()`, `has_args()`, `arg_count()`, `has_arg(name)`, `first_arg()`, `get_arg(index)`, `get_named_arg(name)`, `positional_args()`, `named_args()`, `as_string()`, `as_int()`, `as_bool()`, `as_ident_list()`, `as_key_values()`, `into_key_values()`; pemeriksaan `is_cfg()`, `is_derive()`, `is_repr()`, `is_inline()`, `is_deprecated()`, `is_doc()`, `is_builtin()` |
| `AttributeStyle` | `Word`, `Value`, `Call` |
| `AttributeArg` | `positional(value)`, `named(name, value)`, `is_named()`, `has_name(&name)`, `as_string()`, `as_int()`, `as_bool()`, `as_ident()` |
| `MetaAttributeValue` | `Ident(Text)`, `String(Text)`, `Int(Int)`, `Float(Float64)`, `Bool(Bool)`, `Nested(List<AttributeArg>)`, `Eq { left: Text, right: Heap<MetaAttributeValue> }`, `Tokens(TokenStream)`; konstruktor `ident`, `string`, `int`, `bool`; pemeriksaan `is_ident`, `as_ident`, `as_string` |
| `CfgPredicate` | `Simple(Text)`, `KeyValue { key: Text, value: Text }`, `All(List<CfgPredicate>)`, `Any(List<CfgPredicate>)`, `Not(Heap<CfgPredicate>)`; metode `from_attribute(&Attribute) -> Maybe<CfgPredicate>`, `as_key_value() -> Maybe<(Text, Text)>`, `evaluate() -> Bool` (intrinsik) |
| `DeriveInfo` | `derives: List<Text>`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<DeriveInfo>`, `derives(name: Text) -> Bool` |
| `ReprInfo` / `ReprKind` | `kind: ReprKind` (`Verum`, `C`, `Transparent`, `Int(Text)`), `align: Maybe<Int>`, `packed: Bool`, `span: MetaSpan`; `from_attribute(&Attribute) -> Maybe<ReprInfo>` |

### Membaca predikat konfigurasi {#read-a-configuration-predicate}

`core.meta.attribute.CfgPredicate.from_attribute` menerima atribut `cfg` dengan
satu argumen. Pengenal posisional merepresentasikan sebuah flag. String bernama
merepresentasikan sebuah kunci beserta nilainya. Untuk
`@cfg(target_os = "linux")`, pemanggilan `as_key_value()` pada predikat yang
diurai mengembalikan `Maybe.Some` yang berisi pasangan `("target_os", "linux")`.
Bidang-bidangnya tetap privat. Flag dan predikat majemuk mengembalikan
`Maybe.None` dari pengakses ini.

Saat membangun metadata secara terprogram, gunakan `AttributeArg.named` dengan
`MetaAttributeValue.string` untuk kondisi bernama. Pengenal bernama tidak dapat
menggantikan string. Anak yang tidak valid membatalkan seluruh ekspresi `all`,
`any`, atau `not`. Pembaca metadata menerima paling banyak **128 simpul
predikat** di sepanjang jalur mana pun, termasuk akarnya.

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

## Rentang dan lokasi sumber (`core.meta.span`) {#source-spans-and-locations-core-meta-span}

Rentang sumber dinamai `MetaSpan` di seluruh `core.meta` (berbeda dari rentang
penelusuran di `core.tracing`). Setiap `MetaSpan` membawa ID sumber opak, ID
konteks higienitas, dan `SpanFlags { is_expansion, is_synthetic, is_hidden }`.

| Tipe | Konstruktor & metode |
|---|---|
| `MetaSpan` | Lokasi higienitas (intrinsik kompilator): `call_site()`, `def_site()`, `mixed_site()`, `synthetic()`; inspeksi: `location() -> Maybe<SourceLocation>`, `start() -> Int`, `end() -> Int`, `len() -> Int`, `is_empty()`, `is_expansion()`, `is_synthetic()`, `source_text() -> Maybe<Text>`; transformasi: `join(other)`, `subspan(start, end) -> Maybe<MetaSpan>`, `resolved_at_call_site()`, `resolved_at_def_site()`; predikat: `overlaps(&other)`, `contains(&other)`, `contains_offset(offset)`; protokol: `Clone`, `PartialEq`, `Eq`, `Ord`, `Debug` |
| `SourceLocation` | `SourceLocation { file: Text, line: Int, column: Int, offset: Int }`; `new(file, line, column, offset)`, `display() -> Text` (`"file:line:column"`); `Debug`, `PartialEq`, `Eq` |
| `SpanRange` | `SpanRange { start: MetaSpan, end: MetaSpan }`; `new(start, end)`, `single(span)`, `to_span()`, `start_location()`, `end_location()`, `contains(&span)` |
| `MultiSpan` | `empty()`, `from_span(span)`, `with_primary(span)`, `with_span(span, label)`, `is_empty()`, `primary_span()`, `iter() -> MultiSpanIter` (mengimplementasikan `IntoIterator` yang menghasilkan `(MetaSpan, Maybe<Text>)` dengan rentang utama terlebih dahulu) |

- Gunakan `call_site()` untuk diagnostik yang menghadap pengguna dan kode
  yang dihasilkan yang harus terselesaikan dalam cakupan pemanggil.
- Gunakan `def_site()` untuk pengikatan pembantu internal yang tidak boleh
  bertabrakan dengan pengenal pemanggil.
- Gunakan `mixed_site()` saat suatu pengikatan harus menyelesaikan nama
  internal makro dari `def_site()` sambil melaporkan diagnostik pada
  `call_site()`.

---

## Keluaran, galat, dan batas sumber daya (`core.meta`) {#outputs-errors-and-resource-limits-core-meta}

### Protokol `MetaOutput` {#metaoutput-protocol}

Tipe yang mengimplementasikan `MetaOutput` dapat dikembalikan dari titik masuk
`meta fn`:

```verum
public type MetaOutput is protocol {
    meta fn emit(&self) using AstAccess;
};
```

Keluaran kompilator bawaan adalah `TokenStream` (memancarkan kode), `()` (fungsi
meta hanya-diagnostik atau hanya-efek samping), dan `Result<T, E>` dengan
`T: MetaOutput`.

### `MetaError` dan `MetaResult<T>` {#metaerror-and-metaresult}

`public type MetaResult<T> is Result<T, MetaError>;` membawa kegagalan waktu
kompilasi terstruktur di seluruh 13 varian `MetaError`. Memanggil
`err.message() -> Text` memformat string diagnostik yang dapat dibaca manusia.

| Varian | Bidang | Arti |
|---|---|---|
| `AssetNotFound` | `{ path: Text }` | Jalur `BuildAssets` yang diminta tidak ada |
| `AssetReadError` | `{ path: Text, reason: Text }` | Aset tidak dapat dibaca atau didekodekan sebagai UTF-8 |
| `SyntaxError` | `{ message: Text, span: MetaSpan }` | Galat sintaksis selama manipulasi AST |
| `ParseFailed` | `(List<ParseError>)` | Pengurai pemulihan mengumpulkan satu atau lebih galat penguraian |
| `TypeError` | `{ expected: Text, found: Text }` | Ketidakcocokan tipe dalam refleksi atau evaluasi meta |
| `RecursionLimit` | `{ depth: Int, limit: Int }` | Tumpukan pemanggilan meta melampaui batas rekursi yang dikonfigurasi |
| `IterationLimit` | `{ count: Int, limit: Int }` | Perulangan meta melampaui anggaran iterasi yang dikonfigurasi |
| `MemoryLimit` | `{ used: Int, limit: Int }` | Evaluator meta melampaui anggaran memorinya |
| `Timeout` | `{ elapsed_ms: Int, limit_ms: Int }` | Eksekusi meta melampaui batas waktu jam dindingnya |
| `InvalidOperation` | `{ operation: Text, reason: Text }` | Operasi tidak didukung dalam konteks aktif |
| `CacheError` | `{ key: Text, reason: Text }` | Kegagalan serialisasi atau pencarian cache `MacroState` |
| `MethodNotFound` | `{ type_name: Text, method_name: Text }` | Pencarian metode reflektif gagal |
| `Other` | `{ message: Text }` | Galat meta tidak terklasifikasi |

### Batas sumber daya bawaan dan konstanta versi {#default-resource-limits-and-version-constants}

| Konstanta | Tipe | Nilai bawaan |
|---|---|---|
| `DEFAULT_RECURSION_LIMIT` | `Int` | `256` |
| `DEFAULT_ITERATION_LIMIT` | `Int` | `1_000_000` |
| `DEFAULT_MEMORY_LIMIT` | `Int` | `67_108_864` (64 MiB) |
| `DEFAULT_TIMEOUT_MS` | `Int` | `30_000` (30 detik) |
| `VERSION` | `&Text` | `"0.1.0"` |
| `VERSION_INFO` | `(Int, Int, Int)` | `(0, 1, 0)` |

---

## Submodul meta khusus {#specialized-meta-submodules}

### Atribut fondasional anjuran (`core.meta.diakrisis_attrs`) {#advisory-foundational-attributes-core-meta-diakrisisattrs}

Modul ini mengurai lima atribut anjuran melalui fungsi Verum biasa tanpa
memperluas tata bahasa inti. Setiap fungsi `parse_*` memvalidasi `&Attribute`
dan mengembalikan `Maybe<T>` bila cocok atau `Maybe.None` pada masukan yang
cacat.

:::note{title="Pengklasifikasi anjuran vs properti komputasional"}
Verum melacak efek samping pada waktu kompilasi melalui **properti
komputasional** (`Pure`, `IO`, `Async`, `Fallible`, `Mutates`) — Verum tidak
memiliki efek aljabar. Atribut `@effect(<kind>)` yang diurai oleh
`core.meta.diakrisis_attrs` adalah pengklasifikasi fondasional anjuran
(metadata kategori Kleisli) yang tidak mengubah dispatch kompilator.
:::

| Sintaksis atribut | Pengurai & tipe kembalian | Argumen yang diterima |
|---|---|---|
| `@effect(<kind>)` | `parse_effect_attr(&Attribute) -> Maybe<EffectAttr>` | Satu pengenal posisional yang diurai secara tak peka huruf besar/kecil oleh `DiakrisisEffectKind.from_ident` (alias `EffectKind`): `pure`, `io`, `state`, `async`, `exception` (`exn`), `nondet` (`non_det`), `quantum` |
| `@infinity_category(<level>)` | `parse_infinity_category(&Attribute) -> Maybe<InfinityCategoryAttr>` | Satu argumen posisional yang menghasilkan `InfinityLevel`: bilangan bulat non-negatif `Finite(n)`, `omega` (`Omega`), atau `omega_omega` (`OmegaOmega`) |
| `@autopoietic(epsilon = "...", depth = N)` | `parse_autopoietic(&Attribute) -> Maybe<AutopoieticAttr>` | Argumen bernama tak bergantung urutan: `epsilon` (string) dan `depth` (`Int` non-negatif) |
| `@ludic_design` | `parse_ludic_design(&Attribute) -> Maybe<LudicDesignAttr>` | Nol argumen |
| `@cut_elimination` / `@cut_elimination(N)` / `@cut_elimination(bound = N)` | `parse_cut_elimination(&Attribute) -> Maybe<CutEliminationAttr>` | Nol argumen (bawaan `CUT_ELIMINATION_DEFAULT_BOUND = 1000`), satu `Int` posisional non-negatif, atau `bound = <int>` bernama |

### Higienitas kerangka dan pengaktifan (`core.meta.framework_hygiene`) {#framework-and-enactment-hygiene-core-meta-frameworkhygiene}

Menegakkan aturan higienitas struktural atas deklarasi `@framework(...)` dan
`@enact(epsilon = "...")`. Diekspor ulang di `core.meta.*`.

| Aturan | Fungsi | Keparahan | Kebijakan |
|---|---|---|---|
| **R1** | `validate_foundation_neutral_name(decl_name, decl_span)` (`name_has_brand_prefix`) | `Warning` | Menolak nama aksioma publik yang diawali prefiks merek korpus (`diakrisis_`, `actic_`, `msfs_`, `uhm_`, `noesis_`, tak peka huruf besar/kecil); sitasi korpus ditempatkan di `@framework(...)` |
| **R2** | `validate_epsilon_canonicalisable(epsilon_text, decl_span)` | `Warning` | Menerima nama primitif (`ε_*`, `epsilon_*`) atau string ordinal atas digit, `+`, `ω`, `Ω`, `·`, `²` tanpa operator di awal/akhir/bersebelahan dan hanya `Ω` berdiri sendiri |
| **R3** | `validate_meta_classifier_uniqueness(tally, span)` | `Error` | Mengizinkan paling banyak satu kandidat meta-classifier dalam `MetaClassifierTally` (`meta_classifier_tally_new()`); dua atau lebih memancarkan galat |

Titik masuk batch: `run_all_hygiene_rules(declarations, epsilon_uses, meta_classifier_tally, tally_span) -> List<HygieneDiagnostic>`. Tipe pendukung:
`HygieneSeverity.{Info, Warning, Error}`, `severity_as_text`, `HygieneDiagnostic`, `hygiene_diagnostic`.

### Metaprogramming taktik (`core.meta.tactic`) {#tactic-metaprogramming-core-meta-tactic}

Berbeda dari `core.meta.quote` (yang beroperasi pada aliran token AST
kompilator), `core.meta.tactic` mendefinisikan aljabar term metaprogramming
abstrak `MetaTerm` untuk memodelkan dan menormalkan kombinator taktik sebagai
data Verum:

```verum
public type MetaTerm is
    | Quote  { public payload: Text }
    | Splice { public inner: Heap<MetaTerm> }
    | Reflect { public goal_name: Text }
    | Custom { public name: Text, public arg: Heap<MetaTerm> }
    | Seq    { public first: Heap<MetaTerm>, public second: Heap<MetaTerm> }
    | Const  { public payload: Text };
```

| Kategori | Fungsi |
|---|---|
| Konstruktor pintar | `meta_quote(payload)`, `meta_splice(inner)`, `meta_reflect(goal_name)`, `meta_custom(name, arg)`, `meta_seq(first, second)`, `meta_const(payload)` |
| Predikat | `is_meta_value(t)` (`true` untuk `Quote` dan `Const`), `references_elaborator(t, name)`, `meta_is_normal(t)` |
| Normalisasi | `beta_cancel(t)` (`splice(quote(e)) -> quote(e)` pada kepala), `meta_normalise(t)` (pembatalan-β bawah-ke-atas yang idempoten dan eliminasi `Seq` ketika `first` tereduksi menjadi nilai) |

Dispatch elaborator `Custom` eksternal dan caching tujuan `Reflect` dilakukan
oleh inti penganalisis dan tetap tidak dievaluasi dalam modul permukaan murni
ini.

### Oracle bukti eksperimental (`core.meta.oracle`) {#experimental-proof-oracle-core-meta-oracle}

:::caution{title="Eksperimental — generator kandidat tidak tepercaya"}
`core.meta.oracle` bersifat eksperimental dan digerbangi fitur. Oracle eksternal
**tidak pernah dipercaya**: setiap term bukti kandidat yang disarankannya harus
lulus pemeriksa tipe Verum dan alur verifikasi SMT sebelum diterima.
:::

| Item | Deskripsi |
|---|---|
| `OracleConfig` | `{ min_confidence: Float{>= 0.0, <= 1.0}, max_candidates: Int{>= 1, <= 16}, timeout_ms: Int{>= 100, <= 60_000}, model: Text }` |
| Prasetel & konstanta | `DEFAULT_MIN_CONFIDENCE` (`0.7`), `AGGRESSIVE_MIN_CONFIDENCE` (`0.4`), `default_oracle_config()` (0,7, 4 kandidat, 5 dtk), `aggressive_oracle_config()` (0,4, 16 kandidat, 30 dtk) |
| Tipe respons | `OracleCandidate { proof_term, confidence, justification }`, `OracleResponse { candidates, goal, elapsed_ms }` |
| `OracleOutcome` | `Verified(OracleCandidate)` \| `NoCandidateVerified(OracleResponse)` \| `Timeout` \| `Unavailable` \| `BelowConfidenceThreshold` |
| Pembantu penyaringan | `has_viable_candidate(&response, &config) -> Bool`, `filter_by_confidence(response, min_confidence) -> List<OracleCandidate>`, `candidate_count_above(&response, min_confidence) -> Int` |

---

## Status kesesuaian {#conformance-status}

| Submodul | Status | Rangkaian & cakupan kesesuaian |
|---|---|---|
| `core.meta` (`mod.vr`) | **regression-only** | [core-tests/meta/mod](https://github.com/verum-lang/verum/tree/main/core-tests/meta/mod) — varian `MetaError`, konstanta batas bawaan, `VERSION_INFO` |
| `core.meta.attribute` | **partial** | [core-tests/meta/attribute](https://github.com/verum-lang/verum/tree/main/core-tests/meta/attribute) — `Attribute`, `CfgPredicate`, `DeriveInfo`, `ReprInfo` |
| `core.meta.quote` | **partial** | [core-tests/meta/quote](https://github.com/verum-lang/verum/tree/main/core-tests/meta/quote) — `QuoteBuilder`, `GroupBuilder`, pembangun praktis |
| `core.meta.span` | **partial** | [core-tests/meta/span](https://github.com/verum-lang/verum/tree/main/core-tests/meta/span) — `MetaSpan`, `SpanFlags`, `SourceLocation`, `SpanRange`, `MultiSpan` |
| `core.meta.token` | **partial** | [core-tests/meta/token](https://github.com/verum-lang/verum/tree/main/core-tests/meta/token) — `TokenStream`, `TokenTree`, `TokenGroup`, `Token`, `Keyword`, `Literal`, `LexError` |
| `core.meta.contexts` | **partial** | [core-tests/meta/contexts](https://github.com/verum-lang/verum/tree/main/core-tests/meta/contexts) — tipe data dan enum diagnostik/pencarian (dispatcher konteks disediakan oleh kompilator) |
| `core.meta.reflection` | **regression-only** | [core-tests/meta/reflection](https://github.com/verum-lang/verum/tree/main/core-tests/meta/reflection) — enum data refleksi, `OwnershipInfo`, `FieldOffset` |
| `core.meta.diakrisis_attrs` | **regression-only** | [core-tests/meta/diakrisis_attrs](https://github.com/verum-lang/verum/tree/main/core-tests/meta/diakrisis_attrs) — kelima pengurai atribut anjuran dan jalur penolakan |
| `core.meta.framework_hygiene` | **regression-only** | [core-tests/meta/framework_hygiene](https://github.com/verum-lang/verum/tree/main/core-tests/meta/framework_hygiene) — aturan R1–R3 dan pelari batch |
| `core.meta.tactic` | **regression-only** | [core-tests/meta/tactic](https://github.com/verum-lang/verum/tree/main/core-tests/meta/tactic) — konstruktor `MetaTerm`, pembatalan-β, dan normalisasi |
| `core.meta.oracle` | **regression-only** | [core-tests/meta/oracle](https://github.com/verum-lang/verum/tree/main/core-tests/meta/oracle) — `OracleConfig`, `OracleOutcome`, dan filter keyakinan |

## Lihat juga {#see-also}

- **[Bahasa → ringkasan metaprogramming](/id/docs/language/meta/overview)** — panduan pengguna untuk `meta fn` dan evaluasi waktu kompilasi.
- **[Bahasa → quote dan higienitas](/id/docs/language/meta/quote-and-hygiene)** — semantik higienitas dan pola kuotasi.
- **[Bahasa → staging](/id/docs/language/meta/staging)** — metaprogramming bertahap N-tingkat dan koherensi tahap.
- **[Bahasa → atribut](/id/docs/language/attributes)** — atribut `@` bawaan dan evaluasi `@cfg`.
- **[Referensi → fungsi meta](/id/docs/reference/meta-functions)** — registri kanonik fungsi meta posisi-ekspresi `@name(...)`.
- **[Referensi → taktik](/id/docs/reference/tactics)** — taktik terdaftar yang ditargetkan oleh `MetaTerm.Custom`.
- **[Stdlib → proof](/id/docs/stdlib/proof)** — bundel pembawa bukti, refleksi penyempurnaan, dan kombinator taktik.
- **[Stdlib → context](/id/docs/stdlib/context)** — konteks injeksi dependensi runtime.
