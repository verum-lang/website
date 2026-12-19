---
sidebar_position: 6
title: Verum.toml
description: "Документация Verum: Verum.toml."
locale: "ru"
canonicalId: "reference/verum-toml"
canonicalSha256: "41db79294b2aa05e"
slug: "/ru/docs/reference/verum-toml"
---

# `Verum.toml` — Справочник манифеста {#verum-toml-manifest-reference}

Канонический манифест проекта — `Verum.toml`. CLI также читает устаревшее написание `verum.toml`, отдавая предпочтение каноническому файлу при наличии обоих. Генерация шаблона проекта по-прежнему создаёт файл в нижнем регистре. Держите один манифест на проект.

На этой странице описана схема хост-CLI. На стороне Verum [`core.cog.manifest` API](/ru/docs/stdlib/cog#manifest) использует отдельную схему и не является парсером, применяемым хост-CLI.

## Минимальный пример {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — идентификация пакета {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # обязательно
version     = "0.1.0"                # обязательно
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Секция `[cog]` предназначена только для метаданных. Поля `edition`, `profile`, `rust-min`, `readme`, `documentation` и `verification` **не** распознаются — соответствующие концепции находятся в секциях ниже.

## `[language]` — профиль языка {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Профиль | Unsafe | Зависимые типы | Целевая аудитория |
|---------|--------|----------------|-------------------|
| `application` (по умолчанию) | — | опционально | ~80 % пользователей — без `unsafe`, типы-уточнения + проверки во время выполнения |
| `systems`               | ✓ | ✓ | аллокаторы, драйверы, код ОС |
| `research`              | ✓ | ✓ + обязательная верификация | код с большим объёмом доказательств |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Обратите внимание на написание через **подчёркивание**: `dev_dependencies`, а не `dev-dependencies`.

Допустимые поля зависимости: `version`, `path`, `git`, `branch`, `tag`, `rev`, `features`, `optional` и `default-features` (синоним `default_features`). Неизвестные поля отклоняются, включая `ipfs`, `registry`, `package` и `workspace`.

Для публикации исходников каждая запись в `[dependencies]` должна содержать явное корректное требование к версии. Подробные записи сохраняют список возможностей и оба булевых параметра. Поля источника (`path`, `git`, `branch`, `tag`, `rev`) отклоняются даже при наличии версии; публикация их не переписывает. Явное `"*"` принимается, а отсутствие версии считается ошибкой. См. [Пакеты Cog](/ru/docs/tooling/cog-packages#dependencies).

Спецификаторы версий соответствуют SemVer:
- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — ровно 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — явный диапазон.

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI принимает флаги `verum build --features gpu` и `--all-features`. Публикация сохраняет объявления возможностей и параметры зависимостей. Активация опциональных зависимостей со стороны потребителя, возможностей по умолчанию и транзитивная унификация возможностей ещё не интегрированы полностью; объявление этих полей не гарантирует, что все рёбра графа зависимостей будут выбраны корректно.

## `[build]` — базовые параметры сборки {#build-basic-build-settings}

```toml
[build]
target        = "native"             # или целевой триплет
opt_level     = 2                    # 0-3
incremental   = true
lto           = false                # здесь bool; стратегии задаются в [lto]
codegen_units = 16
panic         = "unwind"             # unwind | abort
```

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Переопределения для отдельных профилей. Каждый профиль содержит:

```toml
[profile.release]
tier             = "1"               # "0" интерпретатор | "1" AOT (допускаются псевдонимы)
verification     = "certified"       # см. таблицу «Уровни верификации» ниже
opt_level        = 3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1
cbgr_checks      = "optimized"       # all | optimized | proven
```

`tier` принимает строки `"0"`, `"interpreter"`, `"interp"` для режима интерпретатора и `"1"`, `"aot"`, `"release"`, `"native"` для AOT.

### Уровни верификации — лестница из четырнадцати стратегий {#verification-levels-fourteen-strategy-ladder}

Поле `verification` каждого профиля (и `default_strategy` в `[verify]` ниже) принимает одну из пятнадцати строк в нижнем регистре: четырнадцать стратегий верификации, допускаемых грамматикой, плюс доступный только на уровне инструментария маркер `none`. Стратегии упорядочены на строго монотонной ν-ординальной лестнице, поэтому повышения уровня всегда проверяются в одном направлении (слабый → строгий).

| Значение             | ν-ординал      | Стратегия                                                                                      | Когда выбирать |
|----------------------|:--------------:|------------------------------------------------------------------------------------------------|----------------|
| `none`               | —              | Без проверки (маркер только для инструментария — не соответствует атрибуту `@verify(...)`)     | Никогда не выбирается автоматически; только явным переопределением. |
| `runtime`            | 0              | Проверки во время выполнения; без формального доказательства                                   | По умолчанию для профиля `application`. |
| `static`             | 1              | Поток данных + CBGR                                                                            | Тривиально разрешимые типы-уточнения без SMT. |
| `fast`               | 2              | Маршрутизатор возможностей с уменьшенным таймаутом (≤ 100 мс / цель)                           | Допускает UNKNOWN; итеративная разработка. |
| `complexity_typed`   | < ω (n)        | Верификация в ограниченной арифметике (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); полиномиальное время; CI ≤ 30 с | Криптопротоколы, реальное время, встраиваемые системы. |
| `formal`             | ω              | Полная SMT-верификация (стратегия по умолчанию)                                                | Профиль `dev` по умолчанию для `research`. |
| `proof`              | ω + 1          | Блок пользовательских тактик + повторная проверка ядром (доминирует над SMT; допускает индукцию) | Теоремы / базовые леммы. |
| `thorough`           | ω · 2          | Портфельная гонка с увеличенным таймаутом; обязательные `decreases` / `invariant` / `frame`    | Выявляет недостающие спецификации. |
| `reliable`           | ω · 2 + 1      | `thorough` + согласие между решателями: оба адаптера должны вернуть UNSAT                      | UNKNOWN при расхождении. |
| `certified`          | ω · 2 + 2      | `reliable` + материализация сертификата + экспорт в несколько форматов                         | Профиль `release` по умолчанию для `research`; требуется для экспорта `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherent_static`    | ω · 2 + 3      | Слабая операционная когерентность — α-сертификат + символическое ε-утверждение; полиномиально от `\|P\|·\|φ\|`; CI ≤ 60 с | Продакшен-вариант для кода, требующего когерентности. |
| `coherent_runtime`   | ω · 2 + 4      | Гибридная операционная когерентность — α-сертификат + монитор ε во время выполнения; ограничено трассой; CI ≤ 5 мин | Гибридная когерентность; допустим мониторинг во время выполнения. |
| `coherent`           | ω · 2 + 5      | Строгая операционная когерентность — двунаправленная проверка α/ε; однократно экспоненциальная; CI ≤ 30 мин | Критически безопасный код, требующий полной операционной когерентности. |
| `synthesize`         | ≤ ω · 3 + 1    | Обратный поиск доказательств (синтез); пропуски заполняются адаптером SyGuS через маршрутизатор возможностей | Стоимость не ограничена — только явное включение. |
| `assume`             | —              | **Верификация не выполняется** — аварийный выход за пределы лестницы                         | Отслеживается аудитом через `verum audit --assumptions`; используйте только когда обязательство доказано вне конвейера верификации. |

**Направление** — `@verify(proof)` на функции, компилируемой под `@verify(runtime)`, всегда принимается (слабый → строгий, монотонно по ν-ординалу). Обратный переход требует повторного доказательства и отклоняется проходом вывода уровней.

См. [Градуальная верификация](/ru/docs/verification/gradual-verification) для полного порядка по ν-координате, таблицы диспетчеризации маршрутизатора возможностей и компромисса между стоимостью и полнотой для каждой стратегии.

## `[verify]` — формальная верификация {#verify-formal-verification}

```toml
[verify]
# Базовое поведение
default_strategy      = "formal"          # runtime | static | formal | fast |
                                          # thorough | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # писать .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # certified + расхождение между верификаторами = провал сборки

# Бюджет и параметры профилирования — рабочий процесс описан в
# `docs/verification/performance.md` и `docs/verification/cli-workflow.md`.
total_budget            = "120s"          # провал сборки при превышении астрономического времени
slow_threshold          = "5s"            # отмечать функции медленнее этого порога
profile_slow_functions  = true            # включить профилировщик при наличии --profile
profile_threshold       = "1s"            # профилировать только функции дольше этого порога

# Дисковый кэш
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # вытеснять записи старше этого срока

# Общий кэш CI — S3 или Redis, читает и записывает доказательства между запусками.
distributed_cache       = "s3://my-bucket/verify-cache"

# Помодульное переопределение: более узкая область действия, чем верхнеуровневый [verify].
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Именованные профили — выбираются через `verum verify --verify-profile <name>`.
# Наследование: флаг CLI > профиль > [verify] > значение по умолчанию.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000
fail_on_divergence      = true

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

Множители таймаута по стратегиям: `fast 0.3×`, `thorough 2×`, `certified 3×`, `synthesize 5×`.

Приоритет (от высшего к низшему):

1. Флаг CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. Активный `[verify.profiles.<name>]`, если задан `--verify-profile <name>`.
3. Помодульное переопределение в `[verify.modules."module.path"]` (для функций в этом модуле и его потомках).
4. Секция верхнего уровня `[verify]`.
5. Встроенное значение по умолчанию.

Человекочитаемые длительности: суффиксы `s`, `m`, `h`, `d` (или голое целое число = секунды).

### `[verify.solver]` — настройка решателя {#verify-solver-solver-tuning}

Прямая передача параметров в конфигурации бэкендов (`Z3Config`, `Cvc5Config`) и конфигурации промежуточных верификаторов — см. [Архитектура → Интеграция SMT → Параметры конфигурации](/ru/docs/architecture/smt-integration#configuration-knobs), где приведена полная матрица и указано, какой области видимости параметров адаптера решателя достигает каждая настройка.

:::info{title="Опечатка в ключе здесь — это ОШИБКА, а не игнорирование"}
`[verify.solver]` и его подтаблицы десериализуются с `deny_unknown_fields`. Написание `[verify.solver.sep-logic]` (через дефис) или `max_unfoldng_depth` приводит к ошибке разбора манифеста с указанием ошибочного ключа, а не к его молчаливому отбрасыванию.

Два следствия, о которых стоит знать:

* **Частичная таблица допустима.** У каждого поля есть значение по умолчанию, поэтому `[verify.solver.qe] simplify_level = 0` оставляет остальные шесть ключей этой таблицы — и остальные девять таблиц — в точности такими, какими они были.
* **Значения считываются один раз, на раннем этапе.** `verum build` и `verum verify` устанавливают этот блок до начала любой работы по верификации; слой решателя отвергает повторную установку, чтобы не допустить ситуации, когда один компонент работает с настройками манифеста, а другой — со значениями по умолчанию.

`[smt]`, `[smt.fallback]`, `[smt.portfolio]` и `[smt.validation]` встречаются в собственных Rust-документационных комментариях `verum_smt`. Они НЕ являются альтернативным написанием для манифеста проекта: этот загрузчик (`SmtConfig::from_toml_file`) читает отдельный файл и вызывается из одной программы-примера. В `Verum.toml` интерфейсом является `[verify.solver.*]`.
:::

```toml
[verify.solver]
# Выбор решателя
backend                 = "auto"          # auto | auto | portfolio | capability_router

# Настройка контекста Z3 — `verum_smt::z3_backend::Z3Config`
[verify.solver.z3]
enable_proofs           = true
minimize_cores          = true
enable_interpolation    = false
global_timeout_ms       = 30_000          # ограничение на уровне контекста (Config::set_timeout_msec)
memory_limit_mb         = 8_192           # на уровне всего процесса (set_global_param)
enable_mbqi             = true
enable_patterns         = true
random_seed             = 42              # воспроизводимость (smt.random_seed)
auto_tactics            = true            # параметр auto_config в Config

# Настройка адаптера cvc5 — `verum_smt::cvc5_backend::Cvc5Config`
# (ранее здесь повторялся заголовок `[verify.solver.smt-backend]`,
#  что вызывает ошибку дублирования ключа: два бэкенда с разными полями
#  не могут делить одну таблицу)
[verify.solver.cvc5]
logic                   = "ALL"           # ALL | QF_LIA | QF_LRA | QF_BV |
                                          # QF_NIA | QF_NRA | QF_AX |
                                          # QF_UFLIA | QF_AUFLIA
timeout_ms              = 30_000          # tlimit-per
incremental             = true
produce_models          = true
produce_proofs          = true
produce_unsat_cores     = true
preprocessing           = true            # preprocess-only=false
quantifier_mode         = "auto"          # none | ematching | cegqi | mbqi | auto
random_seed             = 42
verbosity               = 0               # 0–5, насыщается на 5

# Исключение кванторов
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Интерполяция
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "balanced"      # weakest | balanced | strongest
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # если false, project_onto_shared возвращает вход без изменений
max_projection_vars     = 100             # MBI прерывается, когда множество исключения превышает этот предел

# Статическая верификация (устранение границ)
[verify.solver.static]
timeout_ms              = 30_000          # глобальный
constraint_timeout_ms   = 100             # на одно ограничение
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Бисимуляция
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "bounded_unfolding"  # coinduction | up_to | bounded_unfolding

# Логика разделения
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # установите false, чтобы пропустить вычисление остатка (~30% сокращение кодировщика)

# Извлечение несовместного ядра (unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Оптимизатор (MaxSAT, Парето)
[verify.solver.optimizer]
incremental             = true            # если false, push/pop ничего не делают
max_solutions           = 100             # ограничение фронта Парето; поле имеет тип
                                          # `Maybe<usize>`, поэтому отрицательный маркер
                                          # не распарсится — опустите ключ для значения
                                          # по умолчанию 100 (`unwrap_or(100)`), а НЕ «без ограничений»
timeout_ms              = 30_000
enable_cores            = true
method                  = "lexicographic" # lexicographic | pareto | independent | box

# Параллельный портфель
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # более широкий переключатель поверх enable_lemma_exchange
enable_lemma_exchange   = true            # действует только при включённом enable_sharing
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Кэш верификации (повторное использование результатов SMT между сборками)
[verify.solver.cache]
max_size                = 2_000           # записей
max_size_bytes          = "500MB"
ttl                     = "30d"
statistics_driven       = true            # кэшировать только дорогие запросы
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Дисциплина области видимости параметров решателя"}
Каждый настраиваемый параметр в этой секции привязан к определённой области видимости внутри слоя SMT (на уровне процесса, контекста или запроса). Это отображение не взаимозаменяемо — назначение параметра не той области видимости может молча не дать эффекта. Верификатор выбирает нужную область видимости для каждого ключа, а руководство оператора в разделе [Верификация → Настройка решателя → Дисциплина области видимости параметров](/ru/docs/verification/solver-tuning#parameter-scope-discipline) документирует каждую настройку, которую предоставляет манифест.
:::

### Итог: как манифест доходит до решателя {#recap-how-the-manifest-reaches-the-solver}

Полная цепочка при задании значения в `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← однократно, до начала любой работы по верификации
    ↓ (verum_smt::config::effective)
Конструкторы подсистем (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (запрашивается методом верификатора)
Конфигурация бэкенда (verum_smt::z3_backend::Z3Config,
                      verum_smt::cvc5_backend::Cvc5Config)
    ↓ (привязка при каждом вызове каждого нового решателя)
Параметры адаптера / опции SMT-LIB
```

`Default::default()` намеренно НЕ перенаправляется через установленную конфигурацию — к ней обращаются только конструкторы `new()`. Тест или вызывающий код, запрашивающий буквальные значения по умолчанию, по-прежнему получает их независимо от того, что указано в манифесте где-либо ещё.

Более ранняя редакция этой страницы утверждала, что каждое поле в цепочке было проверено на предмет «задаётся, но никогда не читается». Этот аудит измерял стрелки ниже первой, а не саму первую стрелку — ту самую, которой не существовало.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Укажите базовый URL вашего реестра без `/api/v1`; команды пакетов добавляют путь API сами. Команды `publish`, `search` и `install` считывают эту настройку из активного манифеста. Задавайте её явно, поскольку значения по умолчанию без проекта и при наличии манифеста различаются. Некорректный манифест приводит к ошибке вместо выбора резервного реестра. Рабочий процесс публикации и его ограничения описаны в разделе [Пакеты Cog](/ru/docs/tooling/cog-packages#configure-a-registry).

## Секции языковых возможностей {#language-feature-sections}

Девять ортогональных секций управляют отдельными подсистемами. У каждого поля есть разумное значение по умолчанию; включайте только те, которые хотите изменить.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # по явному включению; редко и затратно
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = число логических CPU
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = значение ОС по умолчанию
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # путь MLIR для кода с @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=время выполнения, 1=meta fn, 2+=многостадийность
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Файловые команды (`check`, `build`, `run` и `verify`) используют манифест, которому принадлежит исходный файл, а затем применяют явные переопределения CLI. Они используют ту же границу проекта, что и загрузка модулей: каталог манифеста, его непосредственные дочерние каталоги и дерево `src`. Сторонний отдельный файл использует настройки по умолчанию, даже если команда запущена из каталога проекта.

`unsafe_allowed = false` также распространяется на замыкания, отложенные вычисления и вложенные объявления. `ffi = false` отклоняет внешние объявления; `ffi_boundary = "strict"` выдаёт предупреждение для внешнего объявления без `unsafe`, тогда как `"lenient"` не выдаёт это предупреждение.

Повышенный `mls_level` включает проверки классификации на объявлениях и настроенных границах контекстов. Это не является доказательством безопасности информационных потоков по графу вызовов; см. [границы классификации](/ru/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC и LLVM AOT должны совпадать
property_testing = true
proptest_cases   = 256
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Конфигурация Debug Adapter Protocol (DAP) для интеграции с IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = автовыбор; используется при --transport socket
show_erased_proofs = false
```

`verum dap` отказывается запускаться, когда `dap_enabled = false`.

## `[linker]` — нативная компоновка {#linker-native-linking}

Полный контроль над компоновщиком (разбирается `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # по умолчанию true на Linux, false в остальных ОС
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Переопределения в рамках профиля:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Тонкая настройка бэкенда LLVM. Эти секции позволяют управлять генератором нативного кода за пределами того, что предоставляет `[build]`.

```toml
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # переопределяет `[build].target` для LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # через запятую, с префиксом `+`/`-`

[optimization]
level    = 3           # 0–3, ортогонально `[build].opt_level`, когда нужно
size_opt = false       # отклониться от отображения debug/release в CLI
inline   = true

[lto]
enabled = true
mode    = "thin"       # "thin" (быстро, умеренный выигрыш) | "full" (медленно, максимальный выигрыш)

[pgo]
enabled      = true
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"
sysroot = "/opt/xcode-sdks/MacOSX.sdk"
linker  = "clang"
```

**`[cross_compile]` разбирается и валидируется, но пока ничего не передаёт `target` / `sysroot` / `linker` в вызов инструментария** — указание этой секции фиксируется (сборка выводит строку отладочного журнала с этими значениями), но в остальном не оказывает влияния. Активный путь кросс-компиляции — `[llvm].target_triple` или флаг CLI `--target`; для `sysroot` и `linker` пока нет работающего эквивалента в манифесте — передавайте их системному компоновщику так же, как для любого другого кросс-компилируемого инструментария (см. [Установка → Кросс-компиляция программ Verum](/ru/docs/getting-started/installation#cross-compiling-verum-programs)).

Эквиваленты CLI (на этапе сборки):

| Поле TOML | Флаг CLI |
|-----------|----------|
| `[build].target`, `[llvm].target_triple` | `--target TRIPLE` |
| `[optimization].level`, `[build].opt_level` | `--release` (= 3) |
| `[lto].enabled` + `[lto].mode` | `--lto thin\|full` |
| `[build].incremental` | `--timings` включает отчёт, если включено |
| статическая компоновка | `--static-link` |
| удаление отладочных символов | `--strip` / `--strip-debug` |
| вывод артефактов | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Флаги CLI **всегда переопределяют** манифест для текущей сборки; значения `verum.toml` описывают базовую конфигурацию проекта. `[cross_compile]` является исключением — согласно примечанию выше, она вообще пока не доходит до сборки.

## `[lint]` — политика линтера {#lint-linter-policy}

Секция `[lint]` управляет `verum lint`. Она поддерживает уровень строгости для отдельных правил, профили, пофайловые переопределения, именованные архитектурные слои, контроль соглашений об именовании, а также уникальные для Verum политики типов-уточнений / возможностей / контекстов / уровней CBGR / верификации.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core", "std"] }
domain = { allow_imports = ["core", "std", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Полная схема, все параметры, все пресеты и стек приоритетов: **[Справочник → Конфигурация линтера](/ru/docs/reference/lint-configuration)**.

## `[profile]` — настройки компиляции по виду сборки {#profile-per-build-kind-compilation-settings}

Четыре подтаблицы, по одной на каждый вид сборки: `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]`. Каждая содержит одни и те же десять ключей.

```toml
[profile.release]
tier              = "1"          # "0" (интерпретатор) | "1" (AOT)
verification      = "static"     # none | runtime | static | fast
opt_level         = 3            # 0..3
debug             = false
debug_assertions  = false
overflow_checks   = false
lto               = true
incremental       = false
codegen_units     = 1            # опустите, чтобы выбор сделал компилятор
cbgr_checks       = "optimized"  # all | optimized | proven | audit-points
```

`tier` записывается как строка `"0"` или `"1"`; `"interpreter"`, `"interp"`, `"aot"`, `"release"` и `"native"` принимаются как псевдонимы. `verification` пишется в нижнем регистре; `cbgr_checks` — в kebab-case, соответствуя [трёхуровневой модели ссылок](/ru/docs/language/cbgr): `optimized` позволяет анализу ускользания опускать проверки там, где он может доказать безопасность, `proven` проверяет только то, что не удалось доказать, а `audit-points` ограничивает проверки граничными точками.

Каждый ключ опционален, и каждая подтаблица опциональна: при отсутствии `[profile.release]` используются значения компилятора по умолчанию — именно их сегодня применяет `verum build --release`.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # показывать стоимость уровня CBGR / типов-уточнений встроенно
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Генерируется автоматически. Фиксирует точные версии всех транзитивных зависимостей. Добавляйте в репозиторий для бинарных проектов; для библиотек — по желанию.

## Переопределения в CLI (`-Z`) {#cli-overrides-z}

Любое значение манифеста можно переопределить в командной строке без редактирования файла:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Приоритет (от низшего к высшему):

1. Встроенные значения по умолчанию
2. Значения `verum.toml`
3. Высокоуровневые флаги CLI (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Переопределения `-Z KEY=VALUE`

Недопустимые ключи вызывают информативную ошибку со списком всех допустимых префиксов. Опечатки вызывают подсказки «возможно, вы имели в виду» на основе редакционного расстояния.

## Проверка и валидация {#inspecting-validating}

```bash
verum config show              # человекочитаемый итоговый набор возможностей
verum config show --json       # машиночитаемый JSON
verum config validate          # код 0 при валидности, ненулевой с диагностикой
```

`verum config show` выводит действующее значение каждого флага после применения всех переопределений, чтобы вы могли убедиться, что флаги `-Z` и `verum.toml` формируют ожидаемую конфигурацию.

## См. также {#see-also}

- **[Пакеты Cog](/ru/docs/tooling/cog-packages)** — сценарии распространения пакетов.
- **[Система сборки](/ru/docs/tooling/build-system)** — как манифест управляет компилятором.
- **[Команды CLI](/ru/docs/reference/cli-commands)** — подкоманды `verum`, использующие эти настройки.
