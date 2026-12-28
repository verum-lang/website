---
sidebar_position: 6
title: Verum.toml
description: "Документація Verum: Verum.toml."
locale: "uk"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/uk/docs/reference/verum-toml"
---

# `Verum.toml` — Довідник маніфесту {#verum-toml-manifest-reference}

Канонічним маніфестом проєкту є `Verum.toml`. CLI також зчитує застаріле
написання `verum.toml`, віддаючи перевагу канонічному файлу, якщо існують
обидва. Генерація шаблону проєкту досі створює файл у нижньому регістрі.
Тримайте один маніфест на проєкт.

На цій сторінці описано схему хостового CLI. API
[`core.cog.manifest`](/uk/docs/stdlib/cog#manifest) на боці Verum має окрему
схему й не є парсером, який використовує хостовий CLI.

## Швидкий старт {#quick-start}

Змоделюйте налаштування профілів `dev` і `release` у коді Verum поряд із
маніфестом `Verum.toml` вашого проєкту:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Мінімальний приклад {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — ідентифікація пакета {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # обов'язково
version     = "0.1.0"                # обов'язково
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Секція `[cog]` призначена лише для метаданих. `edition`, `profile`,
`rust-min`, `readme`, `documentation` та `verification` **не** є
розпізнаваними полями — відповідні концепції розташовані в секціях
нижче.

## `[language]` — профіль мови {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Профіль | Unsafe | Залежні типи | Цільова аудиторія |
|---------|--------|--------------|-------------------|
| `application` (типово) | ✗ | за бажанням (opt-in) | ~80 % користувачів — без `unsafe`, типи-уточнення + перевірки під час виконання |
| `systems`               | ✓ | ✓ | алокатори, драйвери, код ОС |
| `research`              | ✗ | ✓ + обов'язкова верифікація | код із великою кількістю доведень (формальні доведення, без `unsafe`) |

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

Зверніть увагу на написання з **підкресленням**: `dev_dependencies`, а не
`dev-dependencies`.

Детальні поля залежності: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` та `default-features` (псевдонім `default_features`).
Невідомі поля відхиляються, зокрема `ipfs`, `registry`, `package` та
`workspace`.

Для публікації вихідного коду кожен запис у `[dependencies]` потребує явної
коректної вимоги до версії. Детальні записи зберігають список можливостей
(features) та обидва булеві параметри. Поля джерела (`path`, `git`, `branch`,
`tag`, `rev`) відхиляються, навіть якщо вказано версію; публікація їх не
переписує. Явне `"*"` приймається, тоді як відсутня версія є помилкою. Див.
[Пакети Cog](/uk/docs/tooling/cog-packages#dependencies).

### Вимоги до версій {#version-requirements}

Під час публікації дозволені вимоги до версій у синтаксисі Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — точно 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — явний діапазон.
- `0` і `^0` допускають стабільні версії `0.x`. `^0.0` допускає стабільні версії `0.0.x`.

Укажіть один шаблон (`*`, `x` або `X`) або до 32 порівнянь через кому. Усі умови
мають виконуватися. Навколо операторів і ком дозволені пробіли ASCII. Порожній
рядок, `||` і `>=1.4 <2.0` неприпустимі. Див.
[правила для передрелізів](/uk/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI приймає `verum build --features gpu` та `--all-features`. Публікація
зберігає оголошення можливостей та параметри залежностей. Активація
необов'язкових залежностей споживачем, типові можливості та транзитивна
уніфікація можливостей ще не інтегровані повністю; оголошення цих полів
не гарантує, що всі ребра залежностей будуть вибрані коректно.

## `[build]` — базові налаштування збирання {#build-basic-build-settings}

```toml
[build]
# Активні налаштування
windows_subsystem = "console"        # console | gui (лише Windows PE; CLI --windows-subsystem перевизначає)
strict_codegen    = false            # підвищувати м'які пропуски класу помилок до жорстких помилок (--strict-codegen перевизначає)

# Перспективні налаштування (розбираються й валідуються, але ще не підключені до конвеєра збирання)
target            = "native"         # активне керування: [llvm].target_triple або CLI --target
opt_level         = 2                # активне керування: [profile.<dev|release>].opt_level
incremental       = true             # перспективне налаштування
lto               = false            # активне керування: [linker].lto або CLI --lto
codegen_units     = 16               # перспективне налаштування
panic             = "unwind"         # перспективне налаштування (unwind | abort)
```

:::note{title="Активні та перспективні поля [build]"}
У секції `[build]` до конвеєра збирання підключені лише поля
`windows_subsystem` і `strict_codegen`. Решту полів (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units` і `panic`) завантажувач маніфесту
розбирає й валідує, видаючи налагоджувальну діагностику, коли для них задано
нетипові значення, але на генерацію коду вони поки не впливають. Для
активного керування використовуйте `[llvm].target_triple` / `--target`,
`[profile.<dev|release>].opt_level` та `[linker].lto` / `--lto`.
:::

`windows_subsystem` визначає, чи виділяють виконувані файли Windows PE
консольне вікно під час запуску (`/SUBSYSTEM:CONSOLE` проти
`/SUBSYSTEM:WINDOWS`), і ігнорується на цілях, відмінних від Windows.
Пріоритет: `--windows-subsystem`, потім `[build].windows_subsystem`, потім
атрибут `@gui` / `@console` на `fn main` у вихідному коді, потім `console`.

`strict_codegen = true` підвищує м'які пропуски класу помилок під час зниження
VBC до жорстких помилок збирання, залишаючи незвідні пропуски допустимими.
Пріоритет: `VERUM_STRICT_CODEGEN=1`, потім `--strict-codegen`, потім
`[build].strict_codegen`, потім `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Перевизначення на рівні профілю. Існують чотири підтаблиці — `[profile.dev]`,
`[profile.release]`, `[profile.test]` та `[profile.bench]` — і кожна з них
містить ті самі десять необов'язкових ключів:

```toml
[profile.release]
tier             = "1"               # "0" інтерпретатор | "1" aot (приймаються псевдоніми)
verification     = "certified"       # див. таблицю "рівні верифікації" нижче
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # пропустіть для вибору компілятором
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` приймає рядки `"0"`, `"interpreter"`, `"interp"` для режиму
інтерпретатора та `"1"`, `"aot"`, `"release"`, `"native"` для AOT.
`cbgr_checks` записується у kebab-case відповідно до
[трирівневої моделі посилань](/uk/docs/language/cbgr): `optimized` дозволяє
аналізу втечі (escape analysis) усувати ті перевірки, безпеку яких він може
довести, `proven` перевіряє лише те, що не вдалося довести, а `audit-points`
обмежує перевірки граничними точками. Кожен ключ і кожна підтаблиця є
необов'язковими: за відсутності `[profile.release]` застосовуються типові
релізні налаштування компілятора.

### Рівні верифікації — драбина з тринадцяти стратегій {#verification-levels-fourteen-strategy-ladder}

Поле `verification` кожної підтаблиці `[profile.*]` приймає один із
чотирнадцяти рядків у нижньому регістрі: тринадцять стратегій верифікації,
дозволених граматикою, плюс маркер `none`, що існує лише на боці інструментарію.
Стратегії впорядковані за строго монотонною ν-ординальною драбиною, тож
підвищення завжди перевіряються в одному напрямку (слабша → строгіша).

Оскільки `VerificationLevel` десеріалізується з іменами варіантів у нижньому
регістрі (без підкреслень), `[profile.*].verification` записує три
багатослівні стратегії без підкреслень (`complexitytyped`, `coherentstatic`,
`coherentruntime`), тоді як атрибути рівня вихідного коду `@verify(...)` використовують написання граматики з підкресленнями
(`complexity_typed`, `coherent_static`, `coherent_runtime`).
`[verify].default_strategy` перевіряється за дев'ятьма стратегіями
солвера/верифікації (`runtime`, `static`, `formal`, `proof`, `fast`,
`thorough`, `reliable`, `certified`, `synthesize`) і відхиляє
`complexity_typed`, `coherent_static`, `coherent_runtime` та `coherent`.

| `[profile.*].verification` | Написання у `@verify(...)` | ν-ординал | Стратегія | Коли обирати |
|----------------------------|----------------------------|:---------:|-----------|--------------|
| `none` | *(лише для інструментарію)* | — | Без перевірки (маркер лише для інструментарію — не відповідає атрибуту `@verify(...)`) | Ніколи не обирається автоматично; лише явним перевизначенням. |
| `runtime` | `runtime` | 0 | Твердження під час виконання (runtime assertions); без формального доведення | Типово для профілю `application`. |
| `static` | `static` | 1 | Аналіз потоків даних + CBGR | Тривіально розв'язні типи-уточнення без SMT. |
| `fast` | `fast` | 2 | Маршрутизатор спроможностей зі зменшеним таймаутом (≤ 100 мс / ціль) | Толерантний до UNKNOWN; ітеративна розробка. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Верифікація в обмеженій арифметиці (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); поліноміальний час; CI ≤ 30 с | Криптографічні протоколи, реальний час, вбудовані системи. |
| `formal` | `formal` | ω | Повна SMT-верифікація (типова стратегія) | Типовий `dev` для профілю `research`. |
| `proof` | `proof` | ω + 1 | Блок тактик користувача + повторна перевірка ядром доведень (домінує над SMT; допускає індукцію) | Теореми / фундаментальні леми. |
| `thorough` | `thorough` | ω · 2 | Портфельна гонка зі збільшеним таймаутом; обов'язкові `decreases` / `invariant` / `frame` | Виявляє пропущені специфікації. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + перехресне узгодження солверів: обидва адаптери повинні повернути UNSAT | UNKNOWN у разі розбіжності. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + матеріалізація сертифіката + багатоформатний експорт | Типовий `release` для профілю `research`; потрібен для експорту `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Слабка операційна когерентність — α-сертифікат + символьне ε-твердження; поліноміальна за `\|P\|·\|φ\|`; CI ≤ 60 с | Продакшн-запасний варіант для коду з вимогою когерентності. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Гібридна операційна когерентність — α-сертифікат + runtime ε-монітор; обмежена трасою; CI ≤ 5 хв | Гібридна когерентність; допустимий моніторинг під час виконання. |
| `coherent` | `coherent` | ω · 2 + 5 | Строга операційна когерентність — двонапрямлена перевірка α/ε; одноекспоненційна; CI ≤ 30 хв | Критично безпечний код, що вимагає повної операційної когерентності. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Зворотний пошук доведення (синтез); прогалини заповнює адаптер SyGuS через маршрутизатор спроможностей | Необмежена вартість — лише за явним вибором (opt-in). |

**Напрямок** — `@verify(proof)` на функції, що компілюється під
`@verify(runtime)`, завжди приймається (слабша → строгіша, монотонно за
ν-ординалом). Зворотний перехід потребує повторного доведення й відхиляється
проходом виведення рівнів.

Див. [Поступова верифікація](/uk/docs/verification/gradual-verification),
щоб ознайомитися з повним ν-координатним упорядкуванням, таблицею
диспетчеризації маршрутизатора спроможностей та компромісом між вартістю
й повнотою для кожної стратегії.

## `[verify]` — формальна верифікація {#verify-formal-verification}

```toml
[verify]
# Базова поведінка
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # записувати .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # перспективне налаштування: розбирається й валідується, ще не підключене

# Параметри бюджету / профілювання — див. `docs/verification/performance.md`
# та `docs/verification/cli-workflow.md` щодо робочого процесу.
total_budget            = "120s"          # зупиняти збирання після перевищення цього реального часу
slow_threshold          = "5s"            # позначати функції, повільніші за цей поріг
profile_slow_functions  = true            # увімкнути профайлер, коли передано --profile
profile_threshold       = "1s"            # профілювати лише функції, довші за цей поріг

# Дисковий кеш
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # витісняти записи, старіші за цей термін

# Спільний CI-кеш — S3 або Redis, читає й записує доведення між запусками.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Перспективне перевизначення на рівні модуля (розбирається й валідується, ще не підключене до диспетчеризації).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Іменовані профілі — обираються через `verum verify --verify-profile <name>`.
# Активне успадкування: прапор CLI > профіль > [verify] > типово.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Перспективні поля [verify]"}
`[verify.modules."<path>"]` і `[verify].fail_on_divergence` розбираються й
валідуються завантажувачем маніфесту (видаючи налагоджувальне повідомлення,
коли їх задано), але ще не підключені до конвеєра диспетчеризації верифікації.
Іменовані профілі в `[verify.profiles.<name>]`, `default_strategy`,
`solver_timeout_ms`, `enable_telemetry`, `persist_stats` і `[verify.solver.*]`
є активними.
:::

Множники таймауту для конкретних стратегій: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Активний пріоритет (від найвищого до найнижчого):

1. Прапор CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. Активний `[verify.profiles.<name>]`, якщо задано `--verify-profile <name>`.
3. Верхньорівневий `[verify]`.
4. Вбудоване типове значення.

*(Зарезервовані таблиці `[verify.modules."module.path"]` розбираються, але
під час диспетчеризації ще не враховуються.)*

Людиночитні тривалості: суфікси `s`, `m`, `h`, `d` (або голе ціле
число = секунди).

### `[verify.solver]` — налаштування рушія верифікації {#verify-solver-verification-engine-tuning}

Незалежні від конкретного розв'язувача таблиці конфігурації для підсистем
формальної верифікації Verum (елімінація кванторів, інтерполяція, статичне
усунення перевірок меж, бісимуляція, логіка розділення, витягування unsat-ядер,
оптимізація, паралельний портфель та міжзбірковий кеш верифікації). Див.
[Архітектура → Інтеграція SMT → Параметри конфігурації](/uk/docs/architecture/smt-integration#configuration-knobs),
щоб ознайомитися з повною матрицею та областями дії параметрів. Базові рушії
розв'язувачів є внутрішніми компонентами компілятора й не налаштовуються через
специфічні для постачальника секції маніфесту.

:::info{title="Опечатка в ключі тут — це ПОМИЛКА, а не ігнорування"}
`[verify.solver]` та його підтаблиці десеріалізуються з
`deny_unknown_fields`. Написання `[verify.solver.sep-logic]` (через дефіс) або
`max_unfoldng_depth` призводить до помилки розбору маніфесту й вказує
проблемне поле, замість того щоб мовчки його пропустити.

Два наслідки, про які варто знати:

* **Часткова таблиця цілком допустима.** Кожне поле має типове значення, тож
  `[verify.solver.qe] simplify_level = 0` залишає решту шість ключів цієї
  таблиці — та сусідні таблиці — без змін.
* **Значення зчитуються один раз, на початку.** `verum build` і `verum verify`
  встановлюють цей блок до початку будь-якої роботи з верифікації; шар
  верифікації відхиляє пізніше встановлення, аби не допустити ситуації, коли один
  компонент працює за маніфестом, а інший — за типовими налаштуваннями.
:::

```toml
[verify.solver]
# Режим диспетчеризації стратегій
backend                 = "auto"          # auto | portfolio | capability (псевдоніми: capability-based, smart)

# Елімінація кванторів
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Інтерполяція
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # якщо false, project_onto_shared повертає вхід без змін
max_projection_vars     = 100             # MBI зупиняється, коли множина елімінації перевищує це значення

# Статична верифікація (усунення перевірок меж)
[verify.solver.static]
timeout_ms              = 30_000          # глобальний
constraint_timeout_ms   = 100             # на обмеження
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Бісимуляція
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Логіка розділення (separation logic)
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # задайте false, щоб пропустити обчислення залишку (~30% зменшення кодера)

# Витягування unsat-ядер (unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Оптимізатор (MaxSAT, Парето)
[verify.solver.optimizer]
incremental             = true            # якщо false, push/pop не виконують дій
max_solutions           = 100             # обмеження фронту Парето; поле має тип
                                          # `Maybe<usize>`, тож від'ємний маркер
                                          # не може бути розібраний — пропустіть
                                          # ключ для типового значення, яке дорівнює 100
                                          # (`unwrap_or(100)`), а НЕ необмежено
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Паралельний портфель
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # ширший перемикач над enable_lemma_exchange
enable_lemma_exchange   = true            # діє лише тоді, коли enable_sharing також true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Кеш верифікації (повторне використання результатів верифікації між збираннями)
[verify.solver.cache]
max_size                = 2_000           # записів
max_size_bytes          = 524_288_000     # ціле число байтів (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # таблиця std::time::Duration (30 днів)
statistics_driven       = true            # кешувати лише дорогі запити
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Дисципліна областей видимості параметрів верифікації"}
Кожен налаштовуваний параметр у цій секції прив'язаний до конкретної області
видимості всередині шару верифікації (глобальної для процесу, на контекст або на
запит). Відображення не є взаємозамінним — призначення параметра в неправильній
області видимості може непомітно перетворитися на порожню операцію. Верифікатор
обирає правильну область для кожного ключа, а посібник оператора у
[Верифікація → Налаштування солвера → Дисципліна областей видимості параметрів](/uk/docs/verification/solver-tuning#parameter-scope-discipline)
документує кожен параметр, який відкриває маніфест.
:::

### Підсумок: як маніфест доходить до верифікатора {#recap-how-the-manifest-reaches-the-verifier}

Повний ланцюжок, коли ви задаєте значення у `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← один раз, до початку будь-якої верифікації
    ↓ (verum_smt::config::effective)
Конструктори підсистем (QuantifierEliminator::new, StaticVerifier,
                        SeparationLogic::new, SepLogicEncoder::new)
    ↓ (звертається метод верифікатора)
Внутрішня конфігурація рушія верифікації
    ↓ (прив'язка на кожен виклик для кожного нового контексту запиту)
Параметри верифікатора на запит
```

`Default::default()` навмисно НЕ перенаправляється через встановлену
конфігурацію — до неї звертаються лише конструктори `new()`. Тест або
викликач, що запитує буквальні типові значення, усе одно отримує їх,
незалежно від того, що вказано в маніфесті деінде.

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

Вкажіть базовий URL вашого реєстру без `/api/v1`; команди роботи з пакетами
додають шлях API самостійно. `publish`, `search` та `install` зчитують це
налаштування з активного маніфесту. Задавайте його явно, оскільки типові
значення без проєкту та з маніфестом відрізняються. Некоректний маніфест
викликає помилку замість вибору резервного реєстру. Див.
[Пакети Cog](/uk/docs/tooling/cog-packages#configure-a-registry), щоб
ознайомитися з процесом публікації та його обмеженнями.

## Секції мовних можливостей {#language-feature-sections}

Дев'ять ортогональних секцій керують відповідними підсистемами. Кожне поле
має розумне типове значення; додавайте лише ті, які хочете змінити.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # за бажанням (opt-in); рідкісна та ресурсомістка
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
async_worker_threads = 0             # 0 = кількість логічних CPU
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = типово для ОС
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # шлях MLIR для коду @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Під час нативного збирання `debug_info` з `[codegen]` має пріоритет над `debug` вибраного профілю. Якщо пропустити `debug_info`, то за замовчуванням `dev` вмикає налагоджувальну інформацію, а `release` вимикає її. Значення `none` явно вимикає її. Значення `line` та `full` вмикають ту саму налагоджувальну інформацію LLVM. Параметр `debug_assertions` діє незалежно.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=multi-stage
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

Файлові команди (`check`, `build`, `run` та `verify`) використовують маніфест,
якому належить вихідний файл, а потім застосовують явні перевизначення CLI.
Вони використовують ту саму межу проєкту, що й завантаження модулів: каталог
маніфесту, його безпосередні дочірні каталоги та дерево `src`. Сторонній
окремий файл використовує типові налаштування, навіть якщо команда запущена
з каталогу проєкту.

`unsafe_allowed = false` також діє всередині замикань, відкладених обчислень
і вкладених оголошень. `ffi = false` відхиляє зовнішні оголошення;
`ffi_boundary = "strict"` видає попередження для зовнішнього оголошення без
`unsafe`, тоді як `"lenient"` пропускає це попередження.

Підвищений `mls_level` вмикає перевірки класифікації для оголошень і
налаштованих меж контекстів. Це не є доведенням безпеки інформаційних
потоків через весь граф викликів; див.
[межі класифікації](/uk/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC та LLVM AOT повинні узгоджуватися
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # необов'язковий 64-бітний шістнадцятковий seed відтворення (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Конфігурація Debug Adapter Protocol (DAP) для інтеграції з IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = автовибір; використовується з --transport socket
show_erased_proofs = false
```

`verum dap` відмовляється запускатися, коли `dap_enabled = false`.

## `[linker]` — нативне компонування {#linker-native-linking}

Повне керування компонувальником (розбирається `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # типово true на всіх платформах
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

Перевизначення на рівні профілю:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Налаштування бекенду LLVM та перспективні секції нативного збирання.
У генерації коду активно споживається лише `[llvm]`; `[optimization]`, `[lto]`,
`[pgo]` і `[cross_compile]` розбираються й валідуються завантажувачем маніфесту,
але ще не підключені до конвеєра збирання.

```toml
# Активне: споживається бекендом LLVM
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # target triple для кодогенерації LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # через кому, з префіксом `+`/`-`

# Перспективне: розбирається й валідується, ще не підключене до кодогенерації
[optimization]
level    = 3           # активне керування: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # активне керування: [linker].lto = "thin" | "full" або --lto
mode    = "thin"

[pgo]
enabled      = true    # ще не підключено до бекенду LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # активне керування: [llvm].target_triple або --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # ще не підключено
linker  = "clang"                               # ще не підключено
```

:::warning{title="Перспективні секції: [optimization], [lto], [pgo] та [cross_compile]"}
Завантажувач маніфесту розбирає й валідує `[optimization]`, `[lto]`, `[pgo]` та
`[cross_compile]` (виводячи діагностичне повідомлення за наявності нетипових
значень), проте жодна із цих чотирьох секцій наразі не надходить у конвеєр
збирання чи компонування. Натомість використовуйте активні налаштування:

- **Target triple / крос-компіляція:** `[llvm].target_triple` або
  `--target <TRIPLE>` (див.
  [Встановлення → Крос-компіляція програм Verum](/uk/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Рівень оптимізації:** `[profile.<dev|release>].opt_level`. Типове значення для `dev` — `0`, для `release` — `3`. Якщо `debug_assertions` не задано явно, налагоджувальні перевірки ввімкнено лише на рівні `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (або
  `[profile.release.linker].lto`) або `--lto thin|full`.
- **PGO, власний sysroot і власний драйвер компонувальника:** передавайте
  прапори платформи через `[linker].extra_flags` або безпосередньо до
  системного компонувальника.
:::

Активні параметри маніфесту та їхні еквіваленти в CLI (під час збирання):

| Активне поле TOML | Прапор CLI |
|-------------------|------------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` вибирає цей профіль і зберігає явно заданий `opt_level`, зокрема `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| генерація артефактів | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Прапори CLI **завжди перевизначають** активні параметри маніфесту для
поточного збирання; значення у `Verum.toml` описують базову конфігурацію
проєкту.

## `[lint]` — політика лінтера {#lint-linter-policy}

Секція `[lint]` керує командою `verum lint`. Вона підтримує рівень
серйозності для окремих правил, профілі, пофайлові перевизначення,
іменовані архітектурні шари, дотримання конвенцій іменування, а також
політики для типів-уточнень, повноважень, контекстів, рівнів CBGR та
верифікації, унікальні для Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Повна схема, кожен параметр, кожен пресет і стек пріоритетів:
**[Довідник → Конфігурація лінтера](/uk/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # показувати витрати рівня CBGR / типів-уточнень вбудовано
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Генерується автоматично. Фіксує точні версії всіх транзитивних
залежностей. Комітьте для бінарних проєктів; необов'язково для бібліотек.

## Перевизначення CLI (`-Z`) {#cli-overrides-z}

Будь-яке значення маніфесту можна перевизначити в командному рядку без
редагування файлу:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Пріоритет (від низького до високого):

1. Вбудовані типові значення
2. Значення з `verum.toml`
3. Високорівневі прапори CLI (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Перевизначення `-Z KEY=VALUE`

Некоректні ключі видають описову помилку зі списком усіх дійсних префіксів.
Опечатки викликають підказки «можливо, ви мали на увазі» за редакційною
відстанню.

## Інспекція та валідація {#inspecting-validating}

```bash
verum config show              # людиночитний обчислений набір параметрів
verum config show --json       # машиночитний JSON
verum config validate          # код виходу 0 при валідності, ненульовий із діагностикою
```

Команда `verum config show` перевіряє `verum.toml` після застосування параметрів командного рядка. Вона показує явно задане значення `debug_info` з урахуванням перевизначення через `-Z codegen.debug_info=<MODE>`. Якщо значення не задано, команда бере `[profile.dev].debug` і виводить `line` для `true` та `none` для `false`. У JSON це поле `features.codegen.debug_info`.

## Див. також {#see-also}

- **[Пакети Cog](/uk/docs/tooling/cog-packages)** — схема розповсюдження.
- **[Система збирання](/uk/docs/tooling/build-system)** — як маніфест керує
  компілятором.
- **[Команди CLI](/uk/docs/reference/cli-commands)** — підкоманди `verum`,
  які споживають ці налаштування.
