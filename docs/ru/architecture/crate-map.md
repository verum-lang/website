---
sidebar_position: 8
title: Карта крейтов
description: "Документация Verum: карта крейтов."
locale: "ru"
canonicalId: "architecture/crate-map"
canonicalSha256: "794fce59c64415ce"
slug: "/ru/docs/architecture/crate-map"
---

# Карта крейтов {#crate-map}

Каждый крейт в рабочем пространстве компилятора Verum — все 39
участников, перечисленные ниже — с указанием назначения и основных
точек входа. Рабочее пространство представляет собой единый Cargo
workspace в каталоге `crates/`; разбиение `Слой 0 → Слой 4` отражает
порядок зависимостей сборки, а не структуру каталогов.

## Слой 0 — Фундамент {#layer-0-foundation}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_common` | Общие примитивы семантических типов (`List`, `Text`, `Map`, `Maybe`, …), константы разметки кучи, смещения заголовка выделений — от него зависят все остальные крейты. | `core.rs`, `layout.rs` |
| `verum_error`  | Централизованная иерархия ошибок: единый тип `VerumError`, доступный из каждого крейта, благодаря чему ошибки между крейтами композируются без `Box<dyn Error>`. | `error.rs` |

## Слой 1 — Парсинг {#layer-1-parsing}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_lexer`        | Токенизация через `logos`. | `token.rs`, `lexer.rs` |
| `verum_fast_parser`  | Основной парсер рекурсивного спуска — напрямую в AST, без накладных расходов дерева без потерь. Активный парсер, используемый каждым конвейером. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Парсер для IDE: без потерь (`syntax_bridge::LosslessParser`) и инкрементальный (`IncrementalDocument`). НЕ находится на основном пути компиляции (там работает `verum_fast_parser`), но и не является устаревшим: `verum_lsp` строит на нём форматирование, диагностики и семантические токены, а `verum_types` и `verum_vbc` также зависят от него. 11.7 тыс. строк. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs` |
| `verum_ast`          | Определения узлов AST. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs` |
| `verum_syntax`       | Инфраструктура синтаксического дерева без потерь (красно-зелёное дерево), используемая форматтером, IDE и инструментами структурного редактирования. | `lib.rs` |

## Слой 1.5 — Общие типы протоколов {#layer-1-5-shared-protocol-types}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_protocol_types` | Базовые **только определения типов** для протоколов, GAT, предикатов CBGR и решётки специализаций, без логики верификации. Располагается между `verum_ast` и крейтами типов/SMT, чтобы `verum_types` и `verum_smt` могли зависеть от него без циклических зависимостей. | `lib.rs` |

## Слой 2 — Система типов и верификация {#layer-2-type-system-verification}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_types`        | Вывод типов, унификация, типы-уточнения, зависимые типы, кубические типы, когерентность протоколов, проверка исчерпываемости, разрешение контекстов, вывод родов (kinds), вариантность, учёт использования QTT. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_checker.rs`, `core_metadata.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Набор анализа трёхуровневых ссылок (CBGR — Capability/Bounds/Generation/Region, ссылки с поколениями и возможностями). Все статические анализы, решающие, можно ли продвинуть ссылку `&T` с Уровня 0 (по умолчанию, проверяемого во время выполнения) на Уровень 1 (доказано безопасной). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Слой SMT с маршрутизацией по возможностям: портфельный исполнитель поверх подключаемого трейта адаптера решателей, хранилище сертификатов, мост воспроизведения доказательств, бэкенды для типов-уточнений / зависимых типов / исчерпываемости, кубические тактики, мост к ядру разделяющей логики. Интерфейс бэкенда не привязан к конкретному решателю; конкретные адаптеры скрыты за флагами сборки. | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Логика Хоара, генератор условий верификации (VCGen), уровни постепенной верификации, вычисление тактик, верификатор зависимых типов, воспроизведение сертификатов, точка входа для повторной проверки ядром. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_kernel`       | **Доверенное ядро в стиле LCF — единственный компонент доверенной вычислительной базы (TCB).** Проверщик термов доказательств (`proof_checker.rs` + варианты NbE / meta), реестр аксиом, реестр ссылок на долговые обязательства (IOU) фреймворков, батарея канонических правил, диспетчеризация интринсиков, экспортёры корректности для Lean / Coq / Isabelle / Agda, дифференциальный проверщик, разделяющая логика, кубические примитивы. Бюджет аудита: один рецензент за одну сессию. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `soundness/` (бэкенды lean / coq / isabelle / agda + экспорт корпуса) |
| `verum_core`         | Типизированное промежуточное представление конвейера (IR) — стабильный контракт между `verum_ast` и `verum_kernel`. Вынесено, чтобы этапы верификации не выводили повторно одни и те же факты уровня IR из сырых узлов AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Форматирование ошибок, диапазоны исходного кода, метки, фрагменты кода. | `diagnostic.rs` |
| `verum_modules`      | Разрешение модулей, параллельный загрузчик, проверка когерентности, разрешитель пакетов `cog`, обработка монтирования файлов, распространение сведений об уточнениях, таблицы видимости и экспорта. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Слой 3 — Выполнение (с приоритетом VBC) {#layer-3-execution-vbc-first}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_vbc`     | Байткод Verum: набор инструкций, сериализатор/десериализатор, формат архива (`.vbca`), интерпретатор (Уровень 0), целевая генерация кода из типизированного IR, мономорфизатор, таблица интринсиков, переходники FFI, компоновщик в памяти, проверки CBGR во время выполнения. | `instruction.rs`, `bytecode.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Бэкенды LLVM (CPU, Уровень 1) и MLIR (GPU, `@device(gpu)`). Понижают VBC в любой из этих путей; сторона LLVM включает реестр системных вызовов, ветвление по целевому триплу, IR для регистров / SIMD / MMIO / прерываний, вспомогательные функции среды выполнения при кодогенерации; сторона MLIR включает AOT, JIT, обвязку диалектов, генерацию бинарных файлов GPU. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Слой 4 — Оркестрация и инструменты {#layer-4-orchestration-tools}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_compiler`    | Оркестрация конвейера компиляции: фазы, механизмы `derive`, гигиена, загрузчик контекста из архива, начальная загрузка встроенной stdlib, контентно-адресуемое хранилище, инкрементальный компилятор, одномодульный путь, поэтапный конвейер, движок линтера, семантические запросы, спецификация цели, конфигурация компоновщика, система профилей. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `core_loader.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Автономный бинарный инструмент, создающий `target/precompiled-stdlib/runtime.vbca` и сопутствующие `core_metadata`. Вызывается из `verum_compiler/build.rs`, когда контрольная сумма blake3 кэшированного архива устарела. Вынесен из `verum_cli`, чтобы избежать проблемы «курицы и яйца» для CLI, которому для сборки нужен встроенный архив. | `main.rs` |
| `verum_lsp`         | Реализация Language Server Protocol (LSP 3.17): автодополнение, диагностики, всплывающие подсказки, действия с кодом, семантические токены, валидация уточнений, подсказки исчерпываемости, подсказки CBGR, встроенные значения, иерархия типов, индекс рабочего пространства, разбор в режиме скрипта. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `script/` |
| `verum_dap`         | Сервер Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench` | Хост Verum Studio, анализ проектов, рецензируемые операции агентов и браузерное рабочее пространство. | `src/`, `ui/` |
| `verum_cli`         | Фронтенд командной строки (бинарный файл `verum`). Содержит все подкоманды: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `audit`, `audit_gate`, `cache`, `cog_*`, `cubical`, `doc`, `doctor`, `explain`, `export`, `extract`, `fuzz`, `import`, `init`, `lex_mask`, `lint_*`, `llm_tactic`, `owl2`, `proof_*`, `property`, `publish`, `search`, `smt_check`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Сквозной интеграционный набор тестов для всего рабочего пространства. | — |
| `verum_test_support` | Общие вспомогательные модули, на которых строятся тестовые наборы, чтобы фикстуры писались один раз, а не в каждом крейте. От него зависят `verum_types`, `verum_smt` и `verum_verification`. | — |

## Исполнители тестов соответствия (`vcs/`) {#conformance-runners-vcs}

Пять участников рабочего пространства расположены за пределами `crates/`.
Они являются частью сборки, а не сторонним каталогом, поэтому
приведены здесь.

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `vtest`  | Исполнитель набора тестов соответствия. Читает директивы `@test:` / `@level:` / `@tier:` в начале каждой спецификации `.vr` и выполняет указанную в ней фазу — разбор, проверку типов, верификацию, компиляцию, запуск или дифференциальную проверку между уровнями. | `vcs/runner/vtest` |
| `vbench` | Исполнитель бенчмарков для уровня `L4-performance`. | `vcs/runner/vbench` |
| `vfuzz`  | Обвязка фаззинга поверх того же корпуса тестов. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Импортирует граф теорий Isabelle для контура перекрёстной проверки внешним доказателем. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Дифференциальная обвязка, запускающая несколько движков на одном и том же входе и сравнивающая результаты. | `vcs/differential/meta_engines` |

## Внешние привязки {#external-bindings}

Подпространство `crates/llvm/` содержит встроенные привязки к LLVM/MLIR
— Verum **не** использует `inkwell` или `melior`; поверхность LLVM/MLIR
поддерживается внутри репозитория, чтобы компилятор мог зафиксировать
ровно тот API LLVM 21.x, на который он опирается.

| Крейт | Назначение |
|-------|------------|
| `cvc5-sys`            | Привязки FFI к одному из внешних бэкендов SMT-решателя с опциональной статической компоновкой из вендорных исходников. Адаптеры на стороне решателя управляются флагами сборки; сам слой SMT не зависит от конкретного решателя. |
| `verum_llvm_sys`      | Низкоуровневые привязки FFI к LLVM и LLD, собираемым из локальных исходников. |
| `verum_llvm`          | Безопасная обёртка на Rust поверх `verum_llvm_sys` с детальным управлением оптимизациями. |
| `verum_llvm_derive`   | Процедурные макросы для `verum_llvm`. |
| `verum_mlir_sys`      | Низкоуровневые привязки FFI к C API MLIR. |
| `verum_mlir`          | Безопасные привязки Rust поверх `verum_mlir_sys`. |
| `verum_mlir_macro`    | Процедурные макросы для `verum_mlir`. |
| `verum_tblgen`        | Безопасные привязки Rust к TableGen. |

Текущий выпуск поставляет адаптеры решателей для двух внешних
SMT-бэкендов в портфельной конфигурации; это деталь реализации, а не
гарантия языка — будущий выпуск перейдёт на собственный встроенный
решатель, и набор адаптеров может соответственно сократиться.

## Порядок сборки {#build-order}

`cargo` разрешает направленный ациклический граф зависимостей
автоматически; концептуальный порядок таков:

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
10. verum_stdlib_precompiler  (инструмент этапа сборки, вызываемый verum_compiler/build.rs)
11. verum_lsp, verum_dap, verum_workbench, verum_cli
```

Подпространство LLVM/MLIR в `crates/llvm/` собирается в собственном
внутреннем порядке (`*_sys` → `*_derive` / `*_macro` → безопасные
обёртки) и используется крейтом `verum_codegen`. `cvc5-sys` используется
крейтом `verum_smt` и управляется флагом сборки, поэтому сборка без
дерева исходников CVC5 всё равно компилируется в режиме заглушки.

## См. также {#see-also}

- **[Обзор архитектуры](/ru/docs/architecture/overview)** — как
  крейты складываются в пятислойный конвейер.
- **[Конвейер компиляции](/ru/docs/architecture/compilation-pipeline)**
  — фазы в порядке выполнения.
- **[Доверенное ядро](/ru/docs/architecture/trusted-kernel)** — что
  входит и что не входит в TCB, и как `verum_kernel` остаётся
  компактным, несмотря на поддержку повторной проверки в Lean / Coq /
  Isabelle / Agda.
- **[Внутреннее устройство CBGR](/ru/docs/architecture/cbgr-internals)**
  — набор анализов внутри `verum_cbgr`.
- **[Байткод VBC](/ru/docs/architecture/vbc-bytecode)** — формат и
  интерпретатор в основе `verum_vbc`.
