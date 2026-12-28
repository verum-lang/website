---
sidebar_position: 8
title: Карта крейтів
description: "Документація Verum: Карта крейтів."
locale: "uk"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/uk/docs/architecture/crate-map"
---

# Карта крейтів {#crate-map}

Усі крейти робочого простору компілятора Verum — усі 43 учасники, оголошені в
кореневому `Cargo.toml`, — з їхньою роллю та типовими точками входу.
Робочий простір є єдиним робочим простором Cargo в корені репозиторію; поділ на
`Шар 0 → Шар 4` нижче відображає порядок залежностей збирання,
а не структуру каталогів.

## Швидкий старт {#quick-start}

Запустіть невеликий модуль, який задіює весь стек крейтів компілятора — від `verum_lexer` та `verum_fast_parser` через `verum_types` до `verum_vbc`:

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

## Шар 0 — Основа {#layer-0-foundation}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_common` | Спільні примітиви семантичних типів (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), канонічні константи компонування CBGR та зміщення заголовків алокації — від нього залежить кожен інший крейт компілятора. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Централізована ієрархія помилок: єдиний тип `VerumError`, доступний із кожного крейта, завдяки чому міжкрейтові помилки компонуються без динамічного пакування помилок. | `error.rs`, `unified.rs`, `context.rs` |

## Шар 1 — Парсинг {#layer-1-parsing}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_lexer`        | Власний рукописний сканер без сторонніх залежностей з обмеженим O(1) стеком, а також лексинг із збереженням прогалин і коментарів (lossless trivia) для інструментів IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Основний рекурсивно-спускний парсер — безпосередньо в AST без накладних витрат на дерево без втрат. Активний парсер, який використовується в конвеєрі компіляції. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Парсер IDE: без втрат (`syntax_bridge::LosslessParser`) та інкрементальний (`IncrementalDocument`). Не перебуває на шляху компіляції — компіляцією керує `verum_fast_parser`, — але використовується `verum_lsp` для форматування, діагностики й семантичних токенів, а також `vtest` та інтеграційними тестами. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Визначення вузлів AST, реєстр метафункцій (`meta_fn.rs`) і структурне кодування визначень вихідного коду. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Крейт процедурних макросів (`#[derive(DefinitionNode)]`), що генерує неглибокі, структурно обмежені кодувальники полів для ідентичності визначень у `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Інфраструктура синтаксичного дерева без втрат (red–green), що використовується форматувальником, IDE та інструментами структурного редагування. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Шар 1.5 — Спільні типи протоколів {#layer-1-5-shared-protocol-types}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_protocol_types` | Базові **виключно визначення типів** для протоколів / GAT / CBGR-предикатів / ґратки спеціалізації без логіки верифікації. Розташований між `verum_ast` та крейтами типів/SMT, щоб `verum_types` і `verum_smt` могли залежати від нього без циклічних залежностей. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Шар 2 — Система типів та верифікація {#layer-2-type-system-verification}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_types`        | Виведення типів, уніфікація, типи-уточнення, залежні типи, кубічні типи, когерентність протоколів, вичерпність, розв'язання контекстів, обчислювальні властивості, виведення родів (kinds), варіантність, відстеження використання QTT та шардоване індексування метаданих `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Трирівневий набір аналізу посилань (CBGR — посилання з поколіннями та повноваженнями, Counter-Based Generation Reference). Усі аналізи часу компіляції, які визначають, чи можна підвищити посилання `&T` з Рівня 0 (типового, з перевіркою під час виконання) до Рівня 1 (доведено безпечного). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Шар SMT із маршрутизацією за можливостями: портфельний виконавець над підключуваним трейтом адаптера розв'язувача, сховище сертифікатів, міст відтворення доведень, бекенди уточнень / залежних типів / вичерпності, кубічні тактики, міст ядра розділення. Інтерфейс бекенду не залежить від конкретного розв'язувача; конкретні адаптери розміщені за прапорцями функцій (feature flags). | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Логіка Гоара, VCGen, рівні поступової верифікації, обчислення тактик, верифікатор залежностей, відтворення сертифікатів, точка входу повторної перевірки ядром. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Портативний перевіряльник термів доведень із `#![forbid(unsafe_code)]` без жодних залежностей від компілятора чи SMT-розв'язувача. Володіє подвійними перевіряльниками сертифікатів `verum-native/1` (та `verum-native-funext/1`) на основі підстановки (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`), обмеженим допуском до відтворення й ізоляцією робочих процесів, експортом у Lean та окремим бінарним файлом `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Довірене ядро доведень у стилі LCF.** Реекспортує подвійні перевіряльники підстановки + NbE з `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) та надає перевіряльник підняття всесвітів метарівня, дерева доведень, реєстр аксіом, канонічну батарею правил, диференційний реєстр ядер, диспетчеризацію інтринсиків, перевірку архітектурних типів ATS-V, логіку розділення та експортери схем коректності, які виводять абстрактний 38-правильний каталог схем коректності ядра для Lean, Coq, Isabelle (структурний фрагмент) та Agda (інвентар) — на відміну від `verum export`, який відхиляє експорт теорем у зовнішні асистенти доведення за принципом fail-closed із кодом виходу `106`. Бюджет аудиту: один рецензент за одну сесію. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Позапроцесна верифікація доведень вихідного коду та локалізоване опрацювання (бінарний файл `verum-source-replay`). Опрацьовує точний вихідний код Verum через `verum_fast_parser` у портативні судження `verum_proof` і запускає недовірене відтворення всередині хостового робочого процесу з обмеженими ресурсами. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Типізоване проміжне представлення конвеєра — стабільний контракт між `verum_ast` і `verum_kernel`, виокремлений так, щоб етапи верифікації використовували спільне IR замість повторного виведення фактів із сирих вузлів AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Форматування помилок, діапазони (spans), мітки, фрагменти коду та розширені рендерери діагностики. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Розв'язання модулів, паралельний завантажувач, перевіряльник когерентності, розв'язувач `cog`, обробка файлових монтувань (`file-mount`), поширення інформації про уточнення, таблиці видимості й експорту. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Шар 3 — Виконання (архітектура VBC-first) {#layer-3-execution-vbc-first}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_vbc`     | Байткод Verum (VBC): набір інструкцій, серіалізатор/десеріалізатор, формат архівів (`.vbca`), інтерпретатор (Рівень 0), кодогенерація VBC із типізованого коду/IR, мономорфізатор, реєстр інтринсиків, маршалінг/трампліни FFI, компонувальник у пам'яті, перевірки CBGR під час виконання. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Бекенди LLVM (CPU, Рівень 1 AOT) та MLIR (GPU, `@device(gpu)`). Знижує VBC безпосередньо в LLVM IR (плюс вбудовані модулі інтринсиків `.ll` — без жодних прошарків C/C++) або в діалекти MLIR GPU; частина LLVM охоплює розгалуження за target-triple, реєстр системних викликів, IR для регістрів/SIMD/MMIO/переривань та допоміжні IR-функції середовища виконання; частина MLIR охоплює генерацію бінарного коду AOT для GPU, інфраструктуру діалектів та експериментальний JIT. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Шар 4 — Оркестрація та інструменти {#layer-4-orchestration-tools}

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `verum_compiler`    | Оркестрація конвеєра компіляції: фази, похідні реалізації (derives), гігієна, завантажувач контексту архівів, початкове завантаження вбудованої stdlib, завантаження супутніх метаданих `VRMETA2`, контентно-адресоване сховище, інкрементальний компілятор, одномодульний шлях, поетапний конвеєр, рушій лінтера, семантичні запити, специфікація цілі, конфігурація компонувальника, система профілів. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Окремий виконуваний файл, який створює `target/precompiled-stdlib/runtime.vbca` та супутній файл метаданих `VRMETA2`. Викликається з `verum_compiler/build.rs`, коли контрольна сума BLAKE3 кешованого архіву застаріла. Винесений поза `verum_cli`, щоб уникнути замкненого кола, коли CLI потребує вбудованого архіву для власного збирання. | `main.rs` |
| `verum_lsp`         | Реалізація Language Server Protocol (LSP 3.17): автодоповнення, діагностика, підказки при наведенні, дії над кодом, семантичні токени, валідація уточнень, підказки вичерпності, підказки CBGR, вбудовані значення, ієрархія типів, індекс робочого простору, парсинг у режимі скрипту. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Сервер Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Хост Verum Studio, аналіз проєкту, рецензовані операції агентів, позапроцесна інтеграція доведень вихідного коду та вебінтерфейс робочого простору в браузері. | `src/`, `ui/` |
| `verum_cli`         | Інтерфейс командного рядка (бінарний файл `verum`). Містить усі підкоманди: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Загальнопросторовий набір наскрізних інтеграційних тестів. | `lib.rs` |
| `verum_test_support` | Спільні допоміжні засоби, на яких будуються набори тестів, щоб фікстури та інструменти вимірювання часу писалися один раз, а не в кожному крейті. | `lib.rs` |

## Виконавці тестів відповідності (`vcs/`) {#conformance-runners-vcs}

П'ять учасників робочого простору розташовані за межами `crates/`. Вони є частиною
збирання робочого простору Cargo, а не окремим репозиторієм.

| Крейт | Призначення | Ключові файли |
|-------|-------------|---------------|
| `vtest`  | Виконавець тестів відповідності. Зчитує директиви `@test:` / `@level:` / `@tier:` на початку кожного `.vr`-специфікаційного тесту й виконує зазначену в них фазу — парсинг, перевірку типів, верифікацію, компіляцію, запуск або диференційну перевірку між рівнями. | `vcs/runner/vtest` |
| `vbench` | Виконавець бенчмарків для рівня `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (бінарний файл `vfuzz`) | Інструмент фазингу на основі властивостей поверх корпусу відповідності. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Імпортує граф теорії Isabelle для зовнішньої перехресної перевірки доведень. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Диференційний тестовий стенд, який порівнює рушії метавиконання часу компіляції на однаковому вхідному коді. | `vcs/differential/meta_engines` |

## Зовнішні прив'язки {#external-bindings}

Підпростір `crates/llvm/` містить вбудовані в дерево прив'язки до LLVM/MLIR
— Verum **не** використовує `inkwell` або `melior`; інтерфейс
LLVM/MLIR підтримується безпосередньо в репозиторії, щоб компілятор міг точно
зафіксувати версію API LLVM 23.1.8, на яку він спирається.

| Крейт | Призначення |
|-------|-------------|
| `verum_llvm_sys`      | Низькорівневі прив'язки FFI до LLVM та LLD, зібрані з локальних вихідних кодів. |
| `verum_llvm`          | Безпечна обгортка Rust над `verum_llvm_sys` із тонким керуванням оптимізацією. |
| `verum_llvm_derive`   | Процедурні макроси для `verum_llvm`. |
| `verum_mlir_sys`      | Низькорівневі прив'язки FFI до C API MLIR. |
| `verum_mlir`          | Безпечні прив'язки Rust над `verum_mlir_sys`. |
| `verum_mlir_macro`    | Процедурні макроси для `verum_mlir`. |
| `verum_tblgen`        | Безпечні прив'язки Rust до TableGen. |

Два додаткові учасники робочого простору (`crates/cvc5-sys` та
`crates/z3-src`, які доводять загальну кількість учасників робочого простору
до 43 поряд із 41 крейтом, переліченим у таблицях вище) надають внутрішні
прив'язки до SMT-розв'язувачів, які споживає виключно `verum_smt`.
Публічний шар верифікації залишається незалежним від конкретного розв'язувача й
не прив'язує семантику мови до жодного зовнішнього постачальника розв'язувачів.

## Порядок збирання {#build-order}

`cargo` розв'язує DAG залежностей автоматично; концептуальний
порядок такий:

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
13. verum_stdlib_precompiler  (інструмент часу збирання, викликається з verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Підпростір LLVM/MLIR у `crates/llvm/` збирається у власному
внутрішньому порядку (`*_sys` → `*_derive` / `*_macro` → безпечні
обгортки) і використовується в `verum_codegen` (а `verum_mlir` — у
`verum_vbc`).

## Дивіться також {#see-also}

- **[Огляд архітектури](/uk/docs/architecture/overview)** — як крейти
  поєднуються в п'ятишаровий конвеєр.
- **[Конвеєр компіляції](/uk/docs/architecture/compilation-pipeline)**
  — фази в порядку виконання.
- **[Довірене ядро](/uk/docs/architecture/trusted-kernel)** —
  що входить і що не входить до TCB, і як `verum_proof` та `verum_kernel`
  зберігають ядро перевірки компактним, експортуючи абстрактний 38-правильний
  каталог схем коректності ядра для Lean, Coq, Isabelle (структурний фрагмент)
  та Agda (інвентар) (на відміну від `verum export`, який відхиляє експорт
  теорем у зовнішні асистенти доведення з кодом виходу `106`).
- **[Внутрішня будова CBGR](/uk/docs/architecture/cbgr-internals)** —
  набір аналізів усередині `verum_cbgr`.
- **[Байткод VBC](/uk/docs/architecture/vbc-bytecode)** —
  формат та інтерпретатор у серці `verum_vbc`.
