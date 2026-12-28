---
sidebar_position: 8
title: Карта крейтов
description: "Документация Verum: карта крейтов."
locale: "ru"
canonicalId: "architecture/crate-map"
canonicalSha256: "c923fea3cec4c274"
slug: "/ru/docs/architecture/crate-map"
---

# Карта крейтов {#crate-map}

Каждый крейт рабочего пространства компилятора Verum — все 43 участника, объявленные в
корневом `Cargo.toml` — с указанием его роли и ключевых точек входа.
Рабочее пространство представляет собой единый Cargo workspace в корне репозитория; приведённое ниже
разделение `Слой 0 → Слой 4` отражает порядок зависимостей при сборке,
а не структуру каталогов.

## Быстрый старт {#quick-start}

Запустите небольшой модуль, задействующий весь стек крейтов компилятора — от `verum_lexer` и `verum_fast_parser` через `verum_types` до `verum_vbc`:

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

## Слой 0 — Основа {#layer-0-foundation}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_common` | Общие примитивы семантических типов (`List`, `Text`, `Map`, `Set`, `Maybe`, `Shared`), канонические константы компоновки CBGR и смещения заголовка аллокации — от этого крейта зависит каждый другой крейт компилятора. | `semantic_types.rs`, `layout.rs`, `cbgr.rs`, `shared.rs` |
| `verum_error`  | Централизованная иерархия ошибок: единый `VerumError`, доступный из любого крейта, что позволяет ошибкам разных крейтов компоноваться без динамического оборачивания. | `error.rs`, `unified.rs`, `context.rs` |

## Слой 1 — Разбор {#layer-1-parsing}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_lexer`        | Собственный рукописный сканер без сторонних зависимостей с ограниченным O(1) стеком, а также лексический анализ с сохранением пробелов и комментариев (trivia) для инструментов IDE. | `scanner.rs`, `unicode_tables.rs`, `token.rs`, `lexer.rs`, `lossless.rs` |
| `verum_fast_parser`  | Основной парсер рекурсивного спуска — разбор напрямую в AST без накладных расходов на дерево без потерь. Активный парсер, используемый конвейером компиляции. | `decl.rs`, `expr.rs`, `ty.rs`, `stmt.rs`, `pattern.rs`, `proof.rs`, `parser.rs`, `recovery.rs`, `attr_validation.rs`, `safe_interpolation.rs` |
| `verum_parser`       | Парсер для IDE: без потерь (`syntax_bridge::LosslessParser`) и инкрементальный (`IncrementalDocument`). Не участвует в тракте компиляции (им владеет `verum_fast_parser`), но используется `verum_lsp` для форматирования, диагностики и семантических токенов, а также в `vtest` и интеграционных тестах. | `syntax_bridge.rs`, `incremental.rs`, `ast_sink.rs`, `recovery_parser.rs` |
| `verum_ast`          | Определения узлов AST, реестр метафункций (`meta_fn.rs`) и структурное кодирование определений исходного кода. | `expr.rs`, `ty.rs`, `pattern.rs`, `decl.rs`, `meta_fn.rs`, `source_definition.rs` |
| `verum_ast_derive`   | Крейт процедурных макросов (`#[derive(DefinitionNode)]`), генерирующий поверхностные, структурно ограниченные кодировщики полей для идентификации определений в `verum_ast`. | `lib.rs` |
| `verum_syntax`       | Инфраструктура синтаксического дерева без потерь (красно-зелёное дерево), используемая форматтером, IDE и инструментами структурного редактирования. | `lib.rs`, `green.rs`, `red.rs`, `syntax_kind.rs`, `incremental.rs` |

## Слой 1.5 — Общие типы протоколов {#layer-1-5-shared-protocol-types}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_protocol_types` | Базовые **только определения типов** для протоколов, GAT, предикатов CBGR и решётки специализаций, без логики верификации. Расположен между `verum_ast` и крейтами типизации/SMT, чтобы и `verum_types`, и `verum_smt` могли зависеть от него без циклических зависимостей. | `lib.rs`, `protocol_base.rs`, `gat_types.rs`, `cbgr_predicates.rs`, `specialization.rs` |

## Слой 2 — Система типов и верификация {#layer-2-type-system-verification}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_types`        | Вывод типов, унификация, типы-уточнения, зависимые типы, кубические типы, когерентность протоколов, проверка исчерпываемости, разрешение контекстов, вычислительные свойства, вывод родов (kinds), вариантность, отслеживание использования QTT и шардированное индексирование метаданных `VRMETA2`. | `infer/`, `unify.rs`, `refinement.rs`, `cubical.rs`, `cubical_bridge.rs`, `protocol.rs`, `exhaustiveness/`, `proof_obligations.rs`, `computational_properties.rs`, `core_metadata.rs`, `core_metadata_index.rs`, `core_pipeline.rs` |
| `verum_cbgr`         | Набор анализа ссылок для трёхуровневой модели (CBGR — Counter-Based Generation Reference, ссылки с поколениями и полномочиями). Все виды анализа времени компиляции, решающие, можно ли повысить ссылку `&T` с Уровня 0 (по умолчанию, с проверкой во время выполнения) до Уровня 1 (доказанно безопасной). | `tier_analysis.rs`, `escape_analysis.rs`, `ownership_analysis.rs`, `concurrency_analysis.rs`, `lifetime_analysis.rs`, `nll_analysis.rs`, `polonius_analysis.rs`, `smt_alias_verification.rs`, `points_to_analysis.rs`, `predicate_abstraction.rs`, `dominance_analysis.rs` |
| `verum_smt`          | Слой SMT с маршрутизацией по возможностям: портфельный исполнитель поверх подключаемого трейта адаптера решателя, хранилище сертификатов, мост воспроизведения доказательств, бэкенды уточнений / зависимых типов / исчерпываемости, кубические тактики, мост к ядру разделения. Интерфейс бэкенда не зависит от конкретного решателя; конкретные адаптеры скрыты за флагами возможностей (feature flags). | `capability_router.rs`, `portfolio_executor.rs`, `solver_adapters.rs`, `solver_capability.rs`, `proof_search.rs`, `cubical_tactic.rs`, `cert_store.rs`, `refinement_backend.rs`, `dependent_backend.rs`, `exhaustiveness_backend.rs`, `separation_kernel_bridge.rs` |
| `verum_verification` | Логика Хоара, VCGen, уровни постепенной верификации, вычисление тактик, верификатор зависимых типов, воспроизведение сертификатов, точка входа повторной проверки ядром. | `hoare_logic.rs`, `vcgen.rs`, `level.rs`, `proof_validator.rs`, `tactic_evaluation.rs`, `dependent_verification.rs`, `cert_replay.rs`, `kernel_recheck.rs`, `passes/` |
| `verum_proof`        | Переносимый, отмеченный `#![forbid(unsafe_code)]` нативный проверяющий термов доказательств с нулевыми зависимостями от компилятора или SMT-решателя. Владеет двойными проверяющими сертификатов `verum-native/1` (и `verum-native-funext/1`) на основе подстановки (`proof_checker.rs`) + NbE (`proof_checker_nbe.rs`), допуском с ограниченным воспроизведением и изоляцией в рабочем процессе, экспортом в Lean и автономным бинарным файлом `verum-proof`. | `proof_checker.rs`, `proof_checker_nbe.rs`, `admission.rs`, `derivation.rs`, `limits.rs`, `process.rs`, `lean_export.rs`, `main.rs` |
| `verum_kernel`       | **Доверенное ядро доказательств в стиле LCF.** Реэкспортирует двойные проверяющие на основе подстановки + NbE из `verum_proof` (`proof_checker.rs`, `proof_checker_nbe.rs`) и предоставляет мета-проверяющий подъёма вселенных, деревья доказательств, реестр аксиом, батарею канонических правил, реестр дифференциальных ядер, диспетчеризацию примитивов, архитектурную проверку типов ATS-V, логику разделения и экспортёры схем корректности, выпускающие абстрактный 38-правильный каталог схем корректности ядра для Lean, Coq, Isabelle (структурный фрагмент) и Agda (реестр) — в отличие от `verum export`, который отклоняет экспорт теорем во внешние помощники доказательств с отказом (код выхода `106`). Бюджет аудита: один рецензент за одну сессию. | `proof_checker.rs`, `proof_checker_nbe.rs`, `proof_checker_meta.rs`, `proof_tree.rs`, `axiom.rs`, `kernel_registry.rs`, `canonical_battery.rs`, `intrinsic_dispatch.rs`, `differential.rs`, `arch.rs`, `arch_anti_pattern.rs`, `soundness/` |
| `verum_source_proof` | Межпроцессная верификация доказательств из исходного кода и область-ограниченная элаборация (бинарный файл `verum-source-replay`). Элаборирует точный исходный код Verum через `verum_fast_parser` в переносимые нативные суждения `verum_proof` и запускает недоверенное воспроизведение внутри хост-рабочего процесса с ограниченными ресурсами. | `lib.rs`, `main.rs`, `profile.rs`, `scoped.rs`, `finite.rs` |
| `verum_core`         | Типизированное промежуточное представление (IR) конвейера — стабильный контракт между `verum_ast` и `verum_kernel`, выделенный для того, чтобы этапы верификации использовали общее IR, а не выводили факты заново из сырых узлов AST. | `expr.rs`, `ty.rs`, `module.rs`, `obligation.rs` |
| `verum_diagnostics`  | Форматирование ошибок, диапазоны исходного кода (spans), метки, фрагменты кода и расширенные рендереры диагностики. | `diagnostic.rs`, `renderer.rs`, `rich_renderer.rs` |
| `verum_modules`      | Разрешение модулей, параллельный загрузчик, проверяющий когерентности, распознаватель `cog`, обработка монтирования файлов, распространение информации уточнений, таблицы видимости и экспорта. | `loader.rs`, `resolver.rs`, `coherence.rs`, `parallel.rs`, `cog_resolver.rs`, `file_mount.rs`, `exports.rs`, `imports.rs`, `visibility.rs` |

## Слой 3 — Выполнение (VBC-ориентированный) {#layer-3-execution-vbc-first}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_vbc`     | Байткод Verum (VBC): набор инструкций, сериализатор/десериализатор, формат архива (`.vbca`), интерпретатор (Уровень 0), генерация кода VBC из типизированного исходного кода/IR, мономорфизатор, реестр примитивов, маршалинг/трамплины FFI, компоновщик в памяти, проверки CBGR во время выполнения. | `instruction.rs`, `bytecode.rs`, `format.rs`, `module.rs`, `archive.rs`, `serialize.rs`, `deserialize.rs`, `interpreter/`, `codegen/`, `intrinsics/`, `ffi/`, `mono/`, `linker.rs`, `cbgr.rs`, `cbgr_analysis.rs`, `value.rs`, `validate.rs` |
| `verum_codegen` | Бэкенды LLVM (CPU, Уровень 1 AOT) и MLIR (GPU, `@device(gpu)`). Понижает VBC напрямую в LLVM IR (плюс встроенные `.ll`-модули примитивов — без прослоек на C/C++) или в диалекты MLIR GPU; сторона LLVM охватывает ветвление по target-triple, реестр системных вызовов, IR для регистров/SIMD/MMIO/прерываний и вспомогательный IR среды выполнения; сторона MLIR охватывает генерацию бинарных файлов GPU для AOT, обвязку диалектов и экспериментальный JIT. | `llvm/vbc_lowering.rs`, `llvm/instruction.rs`, `llvm/target_triple.rs`, `llvm/syscall_registry.rs`, `llvm/runtime.rs`, `llvm/platform_ir.rs`, `llvm/native_intrinsic.rs`, `mlir/vbc_lowering.rs`, `mlir/aot/`, `mlir/jit/`, `mlir/dialect/`, `link.rs`, `proof_export.rs` |

## Слой 4 — Оркестрация и инструменты {#layer-4-orchestration-tools}

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `verum_compiler`    | Оркестрация конвейера компиляции: фазы, derive-макросы, гигиена, загрузчик контекста архива, начальная загрузка встроенного stdlib, загрузка сопроводительных метаданных `VRMETA2`, контентно-адресуемое хранилище, инкрементальный компилятор, одномодульный тракт, поэтапный конвейер, движок линтера, семантические запросы, спецификация целевой платформы, конфигурация компоновщика, система профилей. | `pipeline.rs`, `pipeline/`, `phases/`, `derives/`, `hygiene/`, `passes/`, `archive_ctx_loader.rs`, `archive_metadata.rs`, `embedded_stdlib.rs`, `embedded_stdlib_metadata.rs`, `core_source.rs`, `core_compiler.rs`, `core_cache.rs`, `precompile.rs`, `incremental_compiler.rs`, `staged_pipeline.rs`, `linker_config.rs`, `lint.rs`, `quote.rs` |
| `verum_stdlib_precompiler` | Автономный бинарный файл, создающий `target/precompiled-stdlib/runtime.vbca` и сопутствующие метаданные `VRMETA2`. Вызывается из `verum_compiler/build.rs`, когда контрольная сумма BLAKE3 кэшированного архива устарела. Вынесен из `verum_cli`, чтобы избежать циклической зависимости CLI, которому для сборки требуется встроенный архив. | `main.rs` |
| `verum_lsp`         | Реализация Language Server Protocol (LSP 3.17): автодополнение, диагностика, всплывающие подсказки, действия с кодом, семантические токены, валидация уточнений, подсказки исчерпываемости, подсказки CBGR, встроенные значения, иерархия типов, индекс рабочего пространства, разбор в режиме скриптов. | `backend.rs`, `completion.rs`, `quick_fixes.rs`, `diagnostics.rs`, `hover.rs`, `exhaustiveness.rs`, `cbgr_hints.rs`, `refinement_validation.rs`, `semantic_tokens.rs`, `workspace_index.rs`, `source_parsing.rs`, `project_context.rs` |
| `verum_dap`         | Сервер Debug Adapter Protocol. | `adapter.rs`, `server.rs`, `session.rs`, `variables.rs` |
| `verum_workbench`   | Хост Verum Studio, анализ проектов, рецензируемые операции агента, интеграция межпроцессной верификации доказательств из исходного кода и веб-интерфейс рабочего пространства. | `src/`, `ui/` |
| `verum_cli`         | Интерфейс командной строки (бинарный файл `verum`). Содержит все подкоманды: `build`, `run`, `test`, `check`, `lint`, `fmt`, `lsp`, `dap`, `studio`, `repl`, `bench`, `analyze`, `audit`, `cache`, `cog-registry`, `doc`, `doctor`, `explain`, `init`, `llm-tactic`, `package` (`publish`/`search`), `proof-draft`, `proof-repair`, `proof-repl`, `stdlib`, `verify`, `watch`, … | `main.rs`, `commands/` |
| `verum_integration_tests` | Сквозной пакет интеграционных тестов всего рабочего пространства. | `lib.rs` |
| `verum_test_support` | Общие вспомогательные средства, на которых строятся тестовые наборы, чтобы фикстуры и стенды замера времени создавались однократно, а не в каждом крейте. | `lib.rs` |

## Исполнители тестов соответствия (`vcs/`) {#conformance-runners-vcs}

Пять участников рабочего пространства расположены за пределами `crates/`. Они являются частью
сборки рабочего пространства Cargo, а не отдельным репозиторием.

| Крейт | Назначение | Ключевые файлы |
|-------|------------|----------------|
| `vtest`  | Исполнитель набора тестов соответствия. Считывает директивы `@test:` / `@level:` / `@tier:` в начале каждого `.vr`-файла спецификации и выполняет указанную в нём фазу — разбор, проверку типов, верификацию, компиляцию, выполнение или дифференциальную проверку между уровнями. | `vcs/runner/vtest` |
| `vbench` | Исполнитель бенчмарков для уровня `L4-performance`. | `vcs/runner/vbench` |
| `verum_vfuzz` (бинарный файл `vfuzz`) | Инфраструктура фаззинга на основе свойств по корпусу тестов соответствия. | `vcs/runner/vfuzz` |
| `isabelle_graph_import` | Импортирует граф теорий Isabelle для тракта перекрёстной проверки внешним доказывателем. | `vcs/tools/isabelle_graph_import` |
| `meta_engines` | Дифференциальная обвязка, сравнивающая движки метавыполнения времени компиляции на одном и том же входе. | `vcs/differential/meta_engines` |

## Внешние привязки {#external-bindings}

Подпространство `crates/llvm/` содержит встроенные в дерево исходников привязки LLVM/MLIR
— Verum **не** использует `inkwell` или `melior`; поверхность
LLVM/MLIR поддерживается внутри репозитория, чтобы компилятор мог зафиксировать
ровно тот API LLVM 23.1.8, на который он опирается.

| Крейт | Назначение |
|-------|------------|
| `verum_llvm_sys`      | Низкоуровневые FFI-привязки к LLVM и LLD, собираемые из локальных исходников. |
| `verum_llvm`          | Безопасная обёртка на Rust поверх `verum_llvm_sys` с тонким управлением оптимизациями. |
| `verum_llvm_derive`   | Процедурные макросы для `verum_llvm`. |
| `verum_mlir_sys`      | Низкоуровневые FFI-привязки к C API MLIR. |
| `verum_mlir`          | Безопасные привязки на Rust поверх `verum_mlir_sys`. |
| `verum_mlir_macro`    | Процедурные макросы для `verum_mlir`. |
| `verum_tblgen`        | Безопасные привязки на Rust к TableGen. |

Два дополнительных участника рабочего пространства (`crates/cvc5-sys` и
`crates/z3-src`, доводящих общее число участников рабочего пространства до 43
наряду с 41 крейтом в таблицах выше) предоставляют внутренние привязки к
SMT-решателям, используемые исключительно внутри `verum_smt`. Публичный слой
верификации остаётся независимым от конкретного решателя и не привязывает
семантику языка к какому-либо внешнему поставщику решателей.

## Порядок сборки {#build-order}

`cargo` разрешает направленный ациклический граф зависимостей автоматически;
концептуальный порядок таков:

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
13. verum_stdlib_precompiler  (инструмент этапа сборки, вызываемый verum_compiler/build.rs)
14. verum_lsp, verum_dap, verum_workbench, verum_cli, verum_integration_tests
```

Подпространство LLVM/MLIR в `crates/llvm/` собирается в своём
внутреннем порядке (`*_sys` → `*_derive` / `*_macro` → безопасные
обёртки) и используется в `verum_codegen` (а `verum_mlir` — также в
`verum_vbc`).

## См. также {#see-also}

- **[Обзор архитектуры](/ru/docs/architecture/overview)** — как
  крейты складываются в пятиуровневый конвейер.
- **[Конвейер компиляции](/ru/docs/architecture/compilation-pipeline)**
  — фазы в порядке выполнения.
- **[Доверенное ядро](/ru/docs/architecture/trusted-kernel)** —
  что входит и что не входит в TCB, и как `verum_proof` и `verum_kernel`
  сохраняют проверяющее ядро компактным, экспортируя абстрактный 38-правильный
  каталог схем корректности ядра для Lean, Coq, Isabelle (структурный фрагмент)
  и Agda (реестр) (в отличие от `verum export`, который отклоняет экспорт теорем
  во внешние помощники доказательств с кодом выхода `106`).
- **[Внутреннее устройство CBGR](/ru/docs/architecture/cbgr-internals)** —
  набор анализаторов внутри `verum_cbgr`.
- **[Байткод VBC](/ru/docs/architecture/vbc-bytecode)** —
  формат и интерпретатор в основе `verum_vbc`.
