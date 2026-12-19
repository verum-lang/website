---
sidebar_position: 8
title: "Карта крейтів"
description: "Документація Verum: Карта крейтів."
locale: "uk"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/uk/docs/architecture/crate-map"
---

# Карта крейтів {#crate-map}

Усі крейти робочого простору компілятора Verum — 39 учасників на момент
написання, усі перелічені нижче — з їхнім призначенням і
типовими точками входу. Робочий простір є єдиним Cargo-простором
у каталозі `crates/`; поділ `Шар 0 → Шар 4` відображає
порядок залежностей збирання, а не структуру каталогів.

## Шар 0 — Фундамент {#layer-0-foundation}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_common` | Спільні примітиви семантичних типів (`List`, `Text`, `Map`, `Maybe`, …), константи розміщення в купі, зміщення заголовка алокації — від нього залежить усе інше. | `core.rs`, `layout.rs` |
| `verum_error`  | Централізована ієрархія помилок: єдиний тип `VerumError`, доступний з кожного крейта, щоб помилки між крейтами поєднувалися без `Box<dyn Error>`. | `error.rs` |

## Шар 1 — Парсинг {#layer-1-parsing}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_lexer`        | Токенізація за допомогою `logos`. | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | Основний парсер рекурсивного спуску — напряму в AST, без накладних витрат на збереження без втрат. Активний парсер, що використовується кожним конвеєром. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Парсер для IDE: без втрат (`syntax_bridge::LosslessParser`) та інкрементальний (`IncrementalDocument`). НЕ входить до шляху компіляції — там працює `verum_fast_parser` — але й не застарілий: `verum_lsp` будує на ньому форматування, діагностику й семантичні токени, а також від нього залежать `verum_types` та `verum_vbc`. 11,7 тис. рядків. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | Визначення вузлів AST. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | Інфраструктура синтаксичних дерев без втрат (червоно-зелене дерево), яку використовують форматер, IDE та інструменти структурованого редагування. | `lib.rs` |

## Шар 1.5 — Спільні типи протоколів {#layer-1-5-shared-protocol-types}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_protocol_types` | Базові **лише визначення типів** для протоколів, GAT, предикатів CBGR та ґратки спеціалізацій, без логіки верифікації. Розташований між `verum_ast` і крейтами типів/SMT, щоб `verum_types` і `verum_smt` могли обидва залежати від нього без циклічності. | `lib.rs` |

## Шар 2 — Система типів і верифікація {#layer-2-type-system-verification}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_types`        | Виведення типів, уніфікація, типи-уточнення, залежні типи, кубічні типи, когерентність протоколів, вичерпність, розв'язання контекстів, виведення родів (kinds), варіантність, відстеження використання QTT. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Набір трирівневого аналізу посилань (CBGR — Capability/Bounds/Generation/Region, посилання з поколіннями та повноваженнями). Усі компіляційні аналізи, які вирішують, чи можна підвищити рівень посилання `&T` з Рівня 0 (за замовчуванням, із перевіркою під час виконання) до Рівня 1 (доведено безпечне). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | SMT-шар із маршрутизацією за можливостями: портфельний виконавець над підключуваним трейтом адаптера розв'язувача, сховище сертифікатів, міст реплею доведень, бекенди уточнень / залежних типів / вичерпності, кубічні тактики, міст до ядра розділення. Інтерфейс бекенду не залежить від конкретного розв'язувача; конкретні адаптери розміщені за прапорцями функціональності. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Логіка Гоара, генератор умов верифікації (VCGen), рівні поступової верифікації, обчислення тактик, верифікатор залежних типів, реплей сертифікатів, точка входу повторної перевірки ядром. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **Довірене ядро в стилі LCF — єдиний учасник TCB.** Перевіряч термів доведень (`proof_checker.rs` + варіанти NbE / meta), реєстр аксіом, реєстр цитувань фреймворків IOU, батарея канонічних правил, диспетчеризація інтринсиків, експортери коректності для Lean / Coq / Isabelle / Agda, диференційний перевіряч, логіка розділення, кубічні примітиви. Бюджет аудиту: один рецензент за одну сесію. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (бекенди lean / coq / isabelle / agda + експорт корпусу) |
| `verum_core`         | Типізоване проміжне подання конвеєра (IR) — стабільний контракт між `verum_ast` і `verum_kernel`. Виокремлено, щоб етапи верифікації перестали повторно виводити ті самі факти рівня IR із сирих вузлів AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Форматування помилок, спани, мітки, фрагменти коду. | `diagnostic.rs` |
| `verum_modules`      | Розв'язання модулів, паралельний завантажувач, перевіряч когерентності, розв'язувач cog, обробка файлового монтування, поширення інформації про уточнення, таблиці видимості та експорту. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Шар 3 — Виконання (VBC-first) {#layer-3-execution-vbc-first}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_vbc`     | VBC (байткод Verum): набір інструкцій, серіалізатор/десеріалізатор, формат архівів (`.vbca`), інтерпретатор (Рівень 0), цільова кодогенерація з типізованого IR, мономорфізатор, таблиця інтринсиків, FFI-прокладки, внутрішньопам'ятний компонувальник, перевірки CBGR під час виконання. | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Бекенди LLVM (CPU, Рівень 1) та MLIR (GPU, `@device(gpu)`). Знижують VBC в один із цих шляхів; сторона LLVM охоплює реєстр системних викликів, обмеження за target-triple, IR для регістрів/SIMD/MMIO/переривань, допоміжні функції часу виконання на боці кодогенерації; сторона MLIR охоплює AOT, JIT, зв'язування діалектів, випуск двійкових файлів GPU. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Шар 4 — Оркестрація та інструменти {#layer-4-orchestration-tools}

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `verum_compiler`    | Оркестрація конвеєра компіляції: фази, похідні реалізації (derives), гігієна, завантажувач контексту архівів, початкове завантаження вбудованої stdlib, контентно-адресоване сховище, інкрементальний компілятор, одномодульний шлях, поетапний конвеєр, рушій лінтера, семантичні запити, специфікація цільової платформи, конфігурація компонувальника, система профілів. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Автономний виконуваний файл, що створює `target/precompiled-stdlib/runtime.vbca` та супутній `core_metadata`. Викликається з `verum_compiler/build.rs`, коли контрольна сума blake3 кешованого архіву застаріла. Винесено за межі `verum_cli`, щоб уникнути замкнутого кола, коли CLI потребує вбудованого архіву для власного збирання. | `main.rs` |
| `verum_lsp`         | Реалізація Language Server Protocol (LSP 3.17): автодоповнення, діагностика, підказки при наведенні, дії над кодом, семантичні токени, валідація уточнень, підказки вичерпності, підказки CBGR, вбудовані значення, ієрархія типів, індекс робочого простору, парсинг у режимі скрипту. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Сервер Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Хост Verum Studio, аналіз проєкту, рецензовані агентні операції та браузерний робочий простір. | `src/`, `ui/` |
| `verum_cli`         | Інтерфейс командного рядка (виконуваний файл `verum`). Містить усі підкоманди: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Наскрізний інтеграційний набір тестів для всього робочого простору. | — |
| `verum_test_support` | Спільні допоміжні засоби, на яких будуються тестові набори, щоб фікстури писалися один раз, а не в кожному крейті. Від нього залежать `verum_types`, `verum_smt` і `verum_verification`. | — |

## Інструменти запуску тестів відповідності (`vcs/`) {#conformance-runners-vcs}

П'ять учасників робочого простору розміщені поза `crates/`. Вони є частиною
збирання, а не стороннім каталогом, тому згадані тут.

| Крейт | Призначення | Ключові файли |
|-------|---------|-----------|
| `vtest`  | Інструмент запуску набору тестів відповідності. Зчитує директиви `@test:` / `@level:` / `@tier:` на початку кожного `.vr`-файлу специфікації та виконує фазу, яку кожна з них вказує — парсинг, перевірку типів, верифікацію, компіляцію, запуск або диференційну перевірку між рівнями. | `vcs/runner/vtest` |
| `vbench` | Інструмент запуску бенчмарків для рівня `L4-performance`. | `vcs/runner/vbench` |
| `vfuzz`  | Набір для фазингу того самого корпусу. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Імпортує граф теорій Isabelle для шляху перехресної перевірки зовнішнім доводчиком. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Диференційний інструмент, що запускає понад один рушій на тих самих вхідних даних і порівнює результати. | `vcs/differential/meta_engines` |

## Зовнішні прив'язки {#external-bindings}

Підпростір `crates/llvm/` містить внутрішньорепозиторні прив'язки LLVM/MLIR —
Verum **не** використовує `inkwell` чи `melior`; інтерфейс
LLVM/MLIR підтримується безпосередньо в дереві, щоб компілятор міг зафіксувати
саме той API LLVM 21.x, на який він спирається.

| Крейт | Призначення |
|-------|---------|
| `cvc5-sys`            | FFI-прив'язки до одного із зовнішніх бекендів SMT-розв'язувача з опційним статичним компонуванням із вендорингом. Адаптери на боці розв'язувача керуються прапорцями функціональності; сам SMT-шар не залежить від розв'язувача. |
| `verum_llvm_sys`      | Низькорівневі FFI-прив'язки до LLVM та LLD, зібрані з локальних вихідних кодів. |
| `verum_llvm`          | Безпечна Rust-обгортка над `verum_llvm_sys` із тонким контролем оптимізації. |
| `verum_llvm_derive`   | Процедурні макроси для `verum_llvm`. |
| `verum_mlir_sys`      | Низькорівневі FFI-прив'язки до C API MLIR. |
| `verum_mlir`          | Безпечні Rust-прив'язки над `verum_mlir_sys`. |
| `verum_mlir_macro`    | Процедурні макроси для `verum_mlir`. |
| `verum_tblgen`        | Безпечні Rust-прив'язки до TableGen. |

Поточний випуск постачає адаптери розв'язувачів для двох зовнішніх бекендів SMT
у портфельній конфігурації; це рішення реалізації,
а не гарантія мови — майбутній випуск перейде на
вбудований у дерево розв'язувач, і набір адаптерів може відповідно скоротитися.

## Порядок збирання {#build-order}

`cargo` розв'язує орієнтований ациклічний граф залежностей автоматично;
концептуальний порядок такий:

```
1. verum_common, verum_error
2. verum_ast, verum_lexer, verum_syntax, verum_diagnostics
3. verum_protocol_types
4. verum_fast_parser, verum_parser
5. verum_core, verum_kernel
6. verum_types, verum_cbgr, verum_smt, verum_modules
7. verum_verification, verum_vbc
8. verum_codegen
9. verum_compiler
10. verum_stdlib_precompiler  (інструмент часу збирання, викликається з verum_compiler/build.rs)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

Підпростір LLVM/MLIR у `crates/llvm/` збирається у власному
внутрішньому порядку (`*_sys` → `*_derive` / `*_macro` → безпечні
обгортки) і споживається крейтом `verum_codegen`. `cvc5-sys`
споживається крейтом `verum_smt` і керується прапорцями функціональності так,
щоб збирання без дерева вихідних кодів CVC5 все одно компілювалося в режимі заглушки.

## Див. також {#see-also}

- **[Огляд архітектури](/uk/docs/architecture/overview)** — як
  крейти поєднуються у п'ятишаровий конвеєр.
- **[Конвеєр компіляції](/uk/docs/architecture/compilation-pipeline)**
  — фази в порядку виконання.
- **[Довірене ядро](/uk/docs/architecture/trusted-kernel)** —
  що входить і не входить до TCB, і як `verum_kernel` залишається
  компактним попри підтримку повторної перевірки в Lean / Coq / Isabelle / Agda.
- **[Внутрішня будова CBGR](/uk/docs/architecture/cbgr-internals)** —
  набір аналізів усередині `verum_cbgr`.
- **[Байткод VBC](/uk/docs/architecture/vbc-bytecode)** —
  формат та інтерпретатор у серці `verum_vbc`.
