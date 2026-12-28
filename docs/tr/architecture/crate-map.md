---
sidebar_position: 8
title: Crate Haritası
description: "Verum belgeleri: Crate Haritası."
locale: "tr"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/tr/docs/architecture/crate-map"
---

# Crate Haritası {#crate-map}

Verum derleyici çalışma alanındaki her crate — kök `Cargo.toml` içinde
bildirilen 43 üyenin tamamı — rolü ve temsili giriş noktalarıyla birlikte.
Çalışma alanı, kökü depoda bulunan tek bir Cargo çalışma alanıdır;
aşağıdaki `Katman 0 → Katman 4` bölünmesi dizin düzeninden ziyade
derleme bağımlılığı sırasını yansıtır.

## Hızlı başlangıç {#quick-start}

`verum_lexer` ve `verum_fast_parser`'dan `verum_types` üzerinden `verum_vbc`'ye kadar tam derleyici crate yığınını sınayan küçük bir modülü çalıştırın:

```verum
/// Minimal module exercising the full crate stack from `verum_lexer` to `verum_vbc`.
type CrateLayer is { name: Text, level: Int };

fn main() {
    let layers: List<CrateLayer> = [
        CrateLayer { name: "verum_common", level: 0 },
        CrateLayer { name: "verum_fast_parser", level: 1 },
        CrateLayer { name: "verum_types", level: 2 },
        CrateLayer { name: "verum_vbc", level: 3 },
    ];
    assert_eq(layers.len(), 4);
    assert_eq(layers[3].name, "verum_vbc");
    print(f"crate-map verified {layers.len()} layers up to {layers[3].name}");
}
```

## Katman 0 — Temel {#layer-0-foundation}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_common` | Paylaşılan anlamsal tür ilkelleri (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), kanonik CBGR yerleşim sabitleri ve ayırma başlığı göreli konumları — diğer tüm derleyici crate'leri buna bağımlıdır. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Merkezîleştirilmiş hata hiyerarşisi: her crate'ten erişilebilen tek bir `VerumError`, böylece crate'ler arası hatalar dinamik hata kutulaması olmadan birleştirilir. | `error.rs`, `unified.rs`, `context.rs` |

## Katman 1 — Ayrıştırma {#layer-1-parsing}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_lexer`        | O(1) sınırlı yığın çerçevelerine sahip, bağımlılıksız elle yazılmış yerel tarayıcı ve IDE araçları için kayıpsız trivia sözlüksel çözümlemesi. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Ana özyinelemeli iniş ayrıştırıcısı — sıfır kayıpsız ağaç ek yüküyle doğrudan AST'ye. Derleme hattı tarafından kullanılan etkin ayrıştırıcı. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | IDE ayrıştırıcısı: kayıpsız (`syntax_bridge::LosslessParser`) ve artımlı (`IncrementalDocument`). Derleme yolunda değildir — derlemeye `verum_fast_parser` sahiptir — ancak `verum_lsp` tarafından biçimlendirme, tanılamalar ve anlamsal simgeler için ve ayrıca `vtest` ile tümleştirme testleri tarafından kullanılır. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | AST düğüm tanımları, meta-işlev kayıt defteri (`meta_fn.rs`) ve yapısal kaynak tanımı kodlaması. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | `verum_ast` tanım kimliği için sığ, yapısal olarak sınırlı alan kodlayıcıları üreten yordamsal makro crate'i (`#[derive(DefinitionNode)]`). | `lib.rs` |
| `verum_syntax`       | Biçimlendirici, IDE ve yapılandırılmış düzenleme araçları tarafından kullanılan kayıpsız (kırmızı–yeşil) sözdizimi ağacı altyapısı. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Katman 1.5 — Paylaşılan protokol türleri {#layer-1-5-shared-protocol-types}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_protocol_types` | Doğrulama mantığı olmaksızın **yalnızca** temel protokol / GAT / CBGR yüklemi / özelleştirme kafesi **tür tanımları**. `verum_types` ve `verum_smt` crate'lerinin döngüsellik olmadan buna bağımlı olabilmesi için `verum_ast` ile tür/SMT crate'leri arasında yer alır. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Katman 2 — Tür sistemi ve doğrulama {#layer-2-type-system-verification}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_types`        | Tür çıkarımı, birleştirme, iyileştirme türleri, bağımlı türler, kübik türler, protokol tutarlılığı, kapsayıcılık (exhaustiveness), bağlam çözümleme, hesaplama özellikleri, tür (kind) çıkarımı, varyans, QTT kullanım takibi ve parçalanmış `VRMETA2` üstveri dizinleme. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Üç katmanlı referans analizi paketi (CBGR — yetki tabanlı nesil referansları). Bir `&T` referansının Katman 0'dan (varsayılan, çalışma zamanında denetlenen) Katman 1'e (güvenli olduğu kanıtlanmış) yükseltilip yükseltilemeyeceğine karar veren tüm derleme zamanı analizleri. | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Yetenek yönlendirmeli SMT katmanı: takılabilir çözücü bağdaştırıcı özelliği (trait) üzerinde portföy yürütücüsü, sertifika deposu, kanıt yeniden oynatma köprüsü, iyileştirme / bağımlı / kapsayıcılık arka uçları, kübik taktikler, ayrım çekirdeği köprüsü. Arka uç arayüzü çözücüden bağımsızdır; somut bağdaştırıcılar özellik bayraklarının arkasında yer alır. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Hoare mantığı, VCGen, kademeli doğrulama düzeyleri, taktik değerlendirme, bağımlı doğrulayıcı, sertifika yeniden oynatma, çekirdek yeniden denetim giriş noktası. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Hiçbir derleyici veya SMT çözücü bağımlılığı olmayan taşınabilir, `#![forbid(unsafe_code)]` yerel kanıt terimi denetleyicisi. `verum-native/1` (ve `verum-native-funext/1`) ikili yerine koyma (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`) sertifika denetleyicilerini, sınırlı yeniden oynatma kabulünü ve çalışan süreç yalıtımını, Lean dışa aktarımını ve tek başına `verum-proof` ikili dosyasını barındırır. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **LCF tarzı güvenilir kanıt çekirdeği.** `verum_proof`'un ikili yerine koyma + NbE denetleyicilerini (`proof_checker.rs`, `proof_checker_nbe.rs`) yeniden dışa aktarır ve meta evren yükseltme denetleyicisi, kanıt ağaçları, aksiyom kayıt defteri, kanonik kural demeti, diferansiyel çekirdek kayıt defteri, içsel dağıtım, ATS-V mimari tür denetimi, ayrım mantığı ve Lean, Coq, Isabelle (yapısal parça) ile Agda (envanter) için soyut 38 kurallı çekirdek sağlamlığı şema kataloğunu yayan sağlamlık şeması dışa aktarıcıları sağlar — dış kanıt yardımcısı teorem dışa aktarımını `106` çıkış koduyla başarısız-kapalı (fail-closed) olarak reddeden `verum export` komutundan ayrıdır. Denetim bütçesi: tek bir oturumda tek bir inceleyici. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Süreç dışı kaynak kanıtı doğrulaması ve kapsamlı detaylandırma (`verum-source-replay` ikili dosyası). Kesin Verum kaynağını `verum_fast_parser` üzerinden taşınabilir `verum_proof` yerel yargılarına detaylandırır ve güvenilmeyen yeniden oynatmayı kaynak sınırlı bir konak çalışan süreci içinde çalıştırır. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Türlendirilmiş hat IR'si — doğrulama aşamalarının ham AST düğümlerinden olguları yeniden türetmek yerine tek bir IR'yi paylaşması için çıkarılmış, `verum_ast` ve `verum_kernel` arasındaki kararlı sözleşme. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Hata biçimlendirme, aralıklar (spans), etiketler, kod çerçeveleri ve zengin tanılama işleyicileri. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Modül çözümleme, paralel yükleyici, tutarlılık denetleyicisi, cog çözümleyici, dosya bağlama (file-mount) işleme, iyileştirme bilgisi yayılımı, görünürlük ve dışa aktarım tabloları. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Katman 3 — Yürütme (VBC öncelikli) {#layer-3-execution-vbc-first}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_vbc`     | Verum Bayt Kodu (VBC): yönerge kümesi, serileştirici/seriden çıkarıcı, arşiv (`.vbca`) biçimi, yorumlayıcı (Katman 0), türlendirilmiş kaynaktan/IR'den VBC kod üretimi, tekbiçimlendirici, içsel işlemler kayıt defteri, FFI hazırlama/trambolinler, bellek içi bağlayıcı, CBGR çalışma zamanı denetimleri. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | LLVM (CPU, Katman 1 AOT) ve MLIR (GPU, `@device(gpu)`) arka uçları. VBC'yi doğrudan LLVM IR'ye (artı gömülü `.ll` içsel modülleri — sıfır C/C++ ara katmanı) veya MLIR GPU lehçelerine alçaltır; LLVM tarafı hedef üçlü kapılamayı, sistem çağrısı kayıt defterini, yazmaç/SIMD/MMIO/kesme IR'sini ve çalışma zamanı IR yardımcılarını kapsar; MLIR tarafı AOT GPU ikili üretimini, lehçe tesisatını ve deneysel JIT'i kapsar. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Katman 4 — Orkestrasyon ve araçlar {#layer-4-orchestration-tools}

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `verum_compiler`    | Derleme hattı orkestrasyonu: aşamalar, türetmeler, hijyen, arşiv bağlamı yükleyicisi, gömülü stdlib önyüklemesi, `VRMETA2` üstveri yan dosya yüklemesi, içerik adreslemeli depolama, artımlı derleyici, tek modül yolu, kademeli hat, lint motoru, anlamsal sorgu, hedef belirtimi, bağlayıcı yapılandırması, profil sistemi. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | `target/precompiled-stdlib/runtime.vbca` ve `VRMETA2` üstveri eşlikçisini üreten tek başına ikili dosya. Önbelleğe alınmış arşivin BLAKE3 sağlama toplamı eskidiğinde `verum_compiler/build.rs` tarafından çağrılır. Derlenebilmek için gömülü bir arşive ihtiyaç duyan bir CLI yumurta-tavuk döngüsünden kaçınmak amacıyla `verum_cli` dışında tutulur. | `main.rs` |
| `verum_lsp`         | Language Server Protocol gerçeklenimi (LSP 3.17): tamamlama, tanılamalar, üzerine gelme bilgisi, kod eylemleri, anlamsal simgeler, iyileştirme doğrulaması, kapsayıcılık ipuçları, CBGR ipuçları, satır içi değerler, tür hiyerarşisi, çalışma alanı dizini, betik kipi ayrıştırması. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Debug Adapter Protocol sunucusu. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Verum Studio konağı, proje analizi, incelenmiş ajan işlemleri, süreç dışı kaynak kanıtı tümleştirmesi ve tarayıcı çalışma alanı kullanıcı arayüzü. | `src/`, `ui/` |
| `verum_cli`         | Komut satırı ön ucu (`verum` ikili dosyası). Tüm alt komutları barındırır: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Çalışma alanı genelinde uçtan uca tümleştirme paketi. | `lib.rs` |
| `verum_test_support` | Test paketlerinin üzerine kurulduğu paylaşılan yardımcılar; böylece düzenekler (fixtures) ve zamanlama donanımları crate başına değil tek bir kez yazılır. | `lib.rs` |

## Uyumluluk çalıştırıcıları (`vcs/`) {#conformance-runners-vcs}

Beş çalışma alanı üyesi `crates/` dışında yaşar. Bunlar ayrı bir depo
olmaktan ziyade Cargo çalışma alanı derlemesinin bir parçasıdır.

| Crate | Amaç | Temel dosyalar |
|-------|------|----------------|
| `vtest`  | Uyumluluk paketi çalıştırıcısı. Her `.vr` belirtiminin üstündeki `@test:` / `@level:` / `@tier:` yönergelerini okur ve her birinin adlandırdığı aşamayı — ayrıştırma, tür denetimi, doğrulama, derleme, çalıştırma veya katmanlar arası diferansiyel — yürütür. | `vcs/runner/vtest` |
| `vbench` | `L4-performance` katmanı için başarım ölçüm (benchmark) çalıştırıcısı. | `vcs/runner/vbench` |
| `verum_vfuzz` (`vfuzz` ikili dosyası) | Uyumluluk derlemi üzerinde özellik tabanlı bulanıklaştırma (fuzzing) donanımı. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Dış kanıtlayıcı çapraz denetim yolu için bir Isabelle kuram grafiğini içe aktarır. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Aynı girdi üzerinde derleme zamanı meta-yürütme motorlarını karşılaştıran diferansiyel donanım. | `vcs/differential/meta_engines` |

## Dış bağlamalar {#external-bindings}

`crates/llvm/` alt çalışma alanı ağaç içi LLVM/MLIR bağlamalarını içerir
— Verum `inkwell` veya `melior` **kullanmaz**; derleyicinin tam olarak
dayandığı LLVM 23.1.8 API'sini sabitleyebilmesi için LLVM/MLIR yüzeyi
ağaç içinde tutulur.

| Crate | Amaç |
|-------|------|
| `verum_llvm_sys`      | Yerel kaynaklardan derlenen LLVM ve LLD için düşük düzey FFI bağlamaları. |
| `verum_llvm`          | İnce taneli eniyileme denetimine sahip `verum_llvm_sys` üzerinde güvenli Rust sarmalayıcısı. |
| `verum_llvm_derive`   | `verum_llvm` için yordamsal makrolar. |
| `verum_mlir_sys`      | MLIR C API'si için düşük düzey FFI bağlamaları. |
| `verum_mlir`          | `verum_mlir_sys` üzerinde güvenli Rust bağlamaları. |
| `verum_mlir_macro`    | `verum_mlir` için yordamsal makrolar. |
| `verum_tblgen`        | TableGen için güvenli Rust bağlamaları. |

İki ek çalışma alanı üyesi (`crates/cvc5-sys` ve `crates/z3-src`;
yukarıdaki tablolarda listelenen 41 crate ile birlikte çalışma alanı
toplamını 43 üyeye çıkarır) yalnızca `verum_smt` tarafından tüketilen iç
SMT çözücü bağlamalarını sağlar. Genel doğrulama katmanı çözücüden
bağımsız kalır ve dil semantiğini herhangi bir dış çözücü sağlayıcısına
bağlamaz.

## Derleme sırası {#build-order}

`cargo` bağımlılık DAG'sini otomatik olarak çözer; kavramsal sıra
şöyledir:

```
1.  verum_common, verum_error, verum_syntax, verum_proof, verum_test_support
2.  verum_ast_derive → verum_ast
3.  verum_lexer, verum_diagnostics, verum_protocol_types
4.  verum_fast_parser, verum_parser
5.  verum_core, verum_kernel, verum_source_proof
6.  verum_cbgr, verum_modules
7.  verum_vbc
8.  verum_types
9.  verum_smt
10. verum_verification
11. verum_codegen
12. verum_compiler
13. verum_stdlib_precompiler  (verum_compiler/build.rs tarafından çağrılan derleme zamanı aracı)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

`crates/llvm/` altındaki LLVM/MLIR alt çalışma alanı kendi iç sırasında
derlenir (`*_sys` → `*_derive` / `*_macro` → güvenli sarmalayıcılar) ve
`verum_codegen` (ve `verum_mlir` de `verum_vbc`) tarafından tüketilir.

## Ayrıca bkz. {#see-also}

- **[Mimariye genel bakış](/tr/docs/architecture/overview)** — crate'lerin
  beş katmanlı hatta nasıl birleştiği.
- **[Derleme hattı](/tr/docs/architecture/compilation-pipeline)**
  — yürütme sırasına göre aşamalar.
- **[Güvenilir çekirdek](/tr/docs/architecture/trusted-kernel)** —
  TCB'de nelerin yer alıp nelerin almadığı ve Lean, Coq, Isabelle (yapısal
  parça) ile Agda (envanter) için soyut 38 kurallı çekirdek sağlamlığı
  şema kataloğunu dışa aktarırken `verum_proof` ile `verum_kernel`'in
  denetim çekirdeğini nasıl küçük tuttuğu (dış kanıt yardımcısı teorem
  dışa aktarımını `106` çıkış koduyla reddeden `verum export` komutundan
  ayrıdır).
- **[CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** —
  `verum_cbgr` içindeki analiz paketi.
- **[VBC bayt kodu](/tr/docs/architecture/vbc-bytecode)** —
  `verum_vbc`'nin kalbindeki biçim ve yorumlayıcı.
