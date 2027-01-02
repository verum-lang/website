---
sidebar_position: 1
title: CLI
description: "Документація Verum: CLI."
locale: "uk"
canonicalId: "tooling/cli"
canonicalSha256: "c0f543a9ad0b272e"
slug: "/uk/docs/tooling/cli"
---

# `verum` — Інтерфейс командного рядка {#verum-command-line-interface}

Виконуваний файл `verum` є самодостатнім: компілятор, інтерпретатор, лінкувальник,
менеджер пакетів, LSP-сервер і форматувальник в одному виконуваному файлі. Він
надає наведені нижче підкоманди.

## Швидкий старт — від задачі до команди {#task-to-command}

| Задача | Команда |
|---|---|
| Створити новий проєкт | `verum new my_app` (або `--template cli-app` / `web-api` / `library`) |
| Швидко запустити один файл `.vr` (інтерпретатор Рівня 0) | `verum run --interp src/main.vr` |
| Перевірити типи без збирання виконуваного файлу | `verum check` |
| Розвантажити уточнення та контракти за допомогою SMT | `verum verify` (`--mode proof` типово) |
| Запустити модульні тести та тести властивостей у `tests/` | `verum test` (або `verum test --interp --filter <substr>`) |
| Зібрати оптимізований нативний AOT-бінарник (Рівень 1) | `verum build --release` |
| Відформатувати та перевірити код лінтером у CI | `verum fmt --check && verum lint --deny-warnings` |
| Запустити візуальне середовище Studio IDE | `verum studio` |

### Виконувана ціль CLI {#runnable-cli-target}

Збережіть цей файл як `src/main.vr` (або передайте його безпосередньо в `verum run --interp`), щоб швидко перевірити `verum check`, `verum run --interp`, `verum build` та `verum test`:

```verum
/// Minimal runnable target for `verum check`, `verum run --interp`, `verum build`, and `verum test`.
fn greeting(tool: &Text, tier: Int) -> Text {
    f"{tool} ready on tier {tier}"
}

fn main() {
    let tool = "verum";
    let msg = greeting(&tool, 0);
    assert_eq(msg, "verum ready on tier 0");
    print(msg);
}
```

## Життєвий цикл проєкту {#project-lifecycle}

```bash
verum new <name> [--profile application|systems|research] [--template binary|library|web-api|cli-app] [--lib]
verum init --profile application|systems|research [--template ...] [--lib] [--force] [--name NAME]
verum deps add <pkg> [--version X] [--dev] [--build]
verum deps remove <pkg> [--dev] [--build]
verum deps update [<pkg>]
verum deps list [--tree]
```

## Збирання, запуск, тестування {#build-run-test}

```bash
verum build [--release] [--target TRIPLE] [--lto thin|full] [--timings]
verum run [PATH] [-e EXPR] [--timings] [--interp | --aot | --tier interpret|aot] \
          [--allow SCOPE]... [--allow-all | --deny-all] [-- args...]
verum check [PATH] [--workspace] [--parse-only] [--script]
verum test  [--filter STR] [--exact] [--skip PAT] [--include-ignored] \
            [--ignored] [--list] [--interp | --aot] \
            [--format pretty|terse|json|junit|tap|sarif] \
            [--test-threads N] [--nocapture] [--coverage]
verum bench [--filter STR] [--interp | --aot] \
            [--warm-up-time SECS] [--measurement-time SECS] \
            [--min-samples N] [--max-samples N] [--sample-size N] \
            [--save-baseline NAME | --baseline NAME] \
            [--noise-threshold PCT] [--format table|json|csv|markdown]
verum watch [<command|script.vr>] [--clear] [--aot] [-- args...]
```

`verum run app.vr` типово використовує інтерпретатор. Запуск проєкту за допомогою
`verum run` або `verum run ./my-project` використовує `[codegen].tier` із його
маніфесту, де типовим значенням є `"aot"`. Передайте `--interp` або `--aot`, щоб вибрати
бекенд явно; `--tier interpret` та `--tier aot` є еквівалентними
іменованими селекторами. `--release` змінює параметри збирання, не перевизначаючи
вибраний бекенд. Див. [режими виконання](/uk/docs/architecture/runtime-tiers#selecting-the-execution-mode)
щодо пріоритету та конфігурації.

Явно вказаний інтерпретований файл обирає власну точку входу, зокрема
коли компілятор повторно використовує кешований байткод. Якщо кілька модулів у
проєкті оголошують `main`, укажіть файл, який містить потрібну точку входу.
Див. [точки входу](/uk/docs/getting-started/project-structure#entry-points).

### Виклик скриптів {#script-invocation}

**Однофайлові скрипти** використовують рядок shebang `#!` або вбудований блок
метаданих `// /// script`, щоб дозволити інструкції верхнього рівня без
обгортання у `fn main()`. Простий виклик `verum file.vr` (без підкоманди `run`)
і прямий запуск `./file.vr` вимагають shebang `#!` у байті 0 та типово працюють
через інтерпретатор. Щоб скомпілювати скрипт у нативний код, використайте
`verum run --aot file.vr` (або вкажіть `[profile] tier = 1` у `// /// script`);
заголовок скрипту все одно вмикає розбір у режимі скрипту. Для швидких
однорядкових команд і конвеєрів використовуйте `verum -e '<code_or_expr>'` або
передавайте код у `verum -`.

```bash
$ cat hello.vr
#!/usr/bin/env verum
print("hello");
$ ./hello.vr                    # запуск через shebang на рівні ОС (спочатку chmod +x)
$ verum hello.vr                # прямий виклик без `run` (потрібен #!)
$ verum -e '21 * 2'             # обчислення виразу (автоматично виводить 42)
$ echo 'print(42);' | verum -   # скрипт зі стандартного вводу
```

Файл `.vr` без shebang повинен використовувати явну форму `verum run` —
скорочений виклик виводить практичну підказку, яка вказує на `verum run`.
Повний контракт, схема frontmatter та поширення кодів виходу наведені в розділі
**[Початок роботи → Режим скриптів](/uk/docs/getting-started/script-mode)**.

#### Прапорці дозволів {#permission-flags}

Використовуйте явну форму `verum run`, щоб задати прапорці дозволів для
скрипту. Ці прапорці доповнюють оголошення у frontmatter:

```bash
verum run --allow=<scope>[=<target>] script.vr  # додати один дозвіл
verum run --allow-all script.vr               # універсальний набір дозволів
verum run --deny-all script.vr                # порожній набір дозволів
```

`--allow` можна повторювати: `--allow=net=api.example.com:443
--allow=fs:read=./data` встановлює обидва дозволи. `--allow-all` та
`--deny-all` є взаємовиключними та перевизначають повторювані
прапорці `--allow`.

Аргументи після файлу у прямих викликах `verum script.vr ...`
передаються скрипту. Використовуйте `verum run`, коли задаєте прапорці виконавця.

Явні прапорці дозволів встановлюють політику навіть без frontmatter. Явні
порожні масиви дозволів і `--deny-all` вмикають примусово порожні права доступу; відсутність
як оголошень, так і прапорців зберігає успадковане необмежене виконання. Режим
дозволів і надані права входять до ідентифікаторів кешу VBC (байткоду Verum) та AOT.

Дозволи файлової системи `fs:read` і `fs:write` застосовуються окремо з
лексичною нормалізацією шляхів, дозволи `env` контролюють читання, запис і
перелік `env.vars()`, а дозволи `net` підтримують піддомени з маскою `*.domain`.
Некласифіковані сирі символи FFI поза таблицею меж рантайму й надалі обходять
перевірку FFI, і ці засоби контролю часу виконання не замінюють ізоляцію на
рівні ОС для недовіреного коду. Див.
[Дозволи скриптів та обмеження примусового контролю](/uk/docs/getting-started/script-mode#enforcement-limits).

`verum test` і `verum bench` формують орієнтовану на розробника інфраструктуру
тестування — тестування на основі властивостей із вбудованим стисненням (shrinking),
параметризовані тести, детерміноване відтворення за seed, формати виводу для CI
(JUnit / TAP / SARIF) та бенчмарки з бюджетом часу в стилі Criterion.
Повний посібник — у **[Інструментарій → Тестування](/uk/docs/tooling/testing)**;
поглиблений розгляд PBT — у **[Інструментарій → Тестування властивостей](/uk/docs/tooling/property-testing)**.

## Компіляція стандартної бібліотеки {#standard-library-compilation}

Щоб перевіряти окремі модулі під час розроблення, передавайте їхні кваліфіковані імена файлових модулів. Компілятор розв'язує імпорти відносно всього дерева вихідних текстів, вибраного для цільової платформи, та перевіряє типи тіл названих модулів.

```bash
verum stdlib check --stdlib-path ./core core.cli.error core.cli.config
```

Типово перевірка використовує хостову платформу. Використовуйте `--target`, щоб вибрати оголошення та тіла функцій, увімкнені через `@cfg` для іншої платформи. Наприклад, ви можете перевірити вихідний код Linux на macOS.

```bash
verum stdlib check --stdlib-path ./core --target x86_64-unknown-linux-gnu core.sys.linux
```

Модуль, виключений цільовою платформою, не проходить перевірку. Перевірки вихідного коду не публікують архів і не виконують цільовий код.

Щоб перевірити кожен модуль і створити архів та його метадані, запустіть повне збирання.

```bash
verum stdlib precompile --stdlib-path ./core --out ./build/runtime.vbca --threads 4
```

`--threads N` обмежує кількість незалежних воркерів допуску вихідного коду.
Використовуйте `1` для послідовного допуску; опустіть цей параметр, щоб використати типове
значення компілятора на основі доступного паралелізму. Нульові та нецілі значення відхиляються.
Бюджет воркерів не розпаралелює кожну фазу компіляції. Кожен воркер
володіє власним станом виведення типів, тоді як оголошення спільно використовуються через незмінний
знімок проєкту. Діагностика вихідного коду зберігає початковий порядок і вказує
на файли у вибраному дереві вихідних текстів. Коли один метод зазнає невдачі, компілятор
продовжує перевірку інших активних методів у тій самій реалізації.
Кожне діагностичне повідомлення вказує на метод, який його спричинив.

Коли кілька модулів повідомляють про той самий пов'язаний діапазон вихідного коду, підсумок
помилок наводить його файл, рядок, код діагностики, якщо він доступний, і
кількість зачеплених модулів. Наприклад, кілька помилок доступу до полів можуть
вести до того самого оголошення видимості. Кожна окрема помилка все одно
ідентифікує використання, яке компілятор відхилив.

Будь-який збій допуску вихідного коду запобігає публікації архіву. Успішний
виклик для продуктивного збирання записує архів, метадані типів, граф символів і їхню
квитанцію валідації. Якщо передано `--target`, він має збігатися з цільовою платформою
збирання генератора архіву.

`Modules with unavailable operations` підраховує унікальні вихідні модулі, у яких
компілятор виявив недоступну інтринсику або метафункцію. Один елемент архіву
може містити кілька вихідних модулів. Збирання може опублікувати архів
із ненульовою кількістю. Досягнення зафіксованої операції спричиняє паніку.

З прапорцем `--verbose` команда `verum stdlib precompile` записує рядок звіту в стандартний потік
помилок після публікації. Відкиньте префікс `[stdlib-unavailable] `, включно з
кінцевим пробілом, і розберіть решту рядка як JSON. Поле
`affected_modules` містить наведену вище кількість. Кожен запис у `operations`
визначає вихідний `module`, нульове байтове зміщення `offset` у його вихідному
файлі, охопну функцію `function` (або `<top-level>`) та `operation`.
Порожній масив означає, що компілятор не знайшов таких місць у цьому збиранні.
Запустіть проєкт, щоб перевірити шляхи виконання коду, які він використовує.

Під час збирання інструментарію Rust встановіть `VERUM_PRECOMPILE_THREADS` у те саме
додатне число воркерів, щоб керувати автоматичною компіляцією stdlib. Це налаштування
планування не робить застарілий архів дійсним і не вимикає жодних семантичних перевірок.

## Архітектурні запити й тотожність рівнів {#architecture-queries-tier-identity}

```bash
verum arch query --at FILE [--json]   # що може робити цей код?
verum diff-tiers FILE [--json]        # чи погоджуються обидва рівні щодо цього?
```

**`verum arch query`** відповідає на машинно-орієнтоване запитання
орієнтованої на виведення дисципліни ATS-V-2: *виведена* поверхня
можливостей модуля (розв'язана за рядками й транзитивна — `Network` допоміжної функції
досягає поверхні модуля через граф викликів, а підключені
викликані функції розв'язуються через межі модулів), *закріплення* `@arch_module`,
якщо воно оголошене, і двоспрямоване судження між ними —
**ескалації** (код перевищує закріплення) та **мертві права** (закріплено, але
ніколи не використовується). Підсумки для кожної функції несуть її відкриті змінні
рядків (іменовані параметри, що містять можливості), а нерозв'язані локальні
виклики *виводяться назовні, а не вгадуються*. `--json` видає придатну лише для доповнення
машинну схему, яку агенти кодування споживають у циклі запит → латка → diff;
кожен атом містить своє походження (`computed` або джерело посилання
для зовнішніх закріплень і оголошень протоколу `@max_shape`).

**`verum diff-tiers`** запускає програму двічі. Використовуйте однакові вхідні дані та ізолюйте операції запису. Вердикт `identical` означає, що обидва режими виконання підтверджено, обидва процеси завершилися з кодом `0` і їхній `stdout` збігається побайтово. Інакше команда повертає `DIVERGENT` і код `3`. У звіті `--json` дивіться причину в `reason` і фактичний режим кожного запуску в `route`. Якщо вивід різниться, вказано перший рядок із відмінністю та зміщення в байтах.

## Бінарні маніфести форми {#binary-shape-manifests}

```bash
verum inspect BINARY [--json]         # що цей бінарний файл заявляє, що може робити?
```

Кожен AOT-бінарний файл містить вбудований **маніфест форми**: позначений магічним числом JSON-блок,
що несе версію схеми, інструментарій збирання та
поверхню можливостей програми (закріплену й виведену), як її оцінив
компілятор. `verum inspect` зчитує його назад **без компілятора** —
із будь-якого бінарного файлу Verum, будь-де — щоб розгорнутий артефакт міг відповісти
«що тобі дозволено робити?» через роки після збирання. Бінарний файл не від Verum
відхиляється з діагностикою (вихід 1), без спроб вгадування.

## Верифікація та аналіз {#verification-analysis}

```bash
verum verify FILE [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
                  [--function NAME] [--profile-obligation] [--export PATH] \
                  [--solver auto|portfolio|capability] [--timeout SECONDS] \
                  [--smt-proof-preference FORMAT] [--show-cost] [--profile] \
                  [--dump-smt DIR] [--solver-protocol]
verum verify FILE --lsp-mode
verum verify --check-smt-formula FILE
verum verify [--mode runtime|proof|thorough|certified|compare|cubical|dependent] \
             [--verify-profile NAME] [--budget DURATION] [--export PATH] [--diff GIT_REF] \
             [--solver auto|portfolio|capability] [--timeout SECONDS] [--profile] \
             [--compare-modes] [--interactive] [--interactive-tactic] \
             [--distributed-cache URL] [--closure-cache] [--closure-cache-root PATH]
verum verify --ladder [--ladder-format plain|json]
verum analyze [--escape] [--context] [--refinement] [--all]
verum audit [--details] [--direct-only] [--framework-axioms] \
             [--kernel-rules] [--epsilon] [--coord] [--no-coord] \
             [--hygiene] [--hygiene-strict] [--owl2-classify] \
             [--framework-conflicts] [--accessibility] \
             [--round-trip] [--coherent] [--proof-honesty] \
             [--framework-soundness] [--coord-consistency] \
             [--format plain|json]
verum lint [--fix] [--deny-warnings] [--profile NAME] [--explain RULE] \
            [--list-rules] [--validate-config] [--since GIT_REF] \
            [--severity error|warn|info|hint] \
            [--format pretty|json|sarif|github-actions|tap]
verum fmt [--check]
```

`verum lint` запускає два узгоджені рушії: швидкий шлях текстового сканування
(20 правил — растізми, пропущені оголошення контексту, гарячі шляхи CBGR, …)
та шлях на основі AST (типи-уточнення й інші унікальні для Verum
правила, докази яких є структурними). Див. **[Довідник →
Правила лінтера](/uk/docs/reference/lint-rules)** щодо вбудованого набору правил,
**[Архітектура → Рушій лінтера](/uk/docs/architecture/lint-engine)**
щодо проєктування та **[Книга рецептів → Рецепти лінтера](/uk/docs/cookbook/linter-recipes)**
для рецептів pre-commit / CI / міграції.

Режими верифікації відповідають стратегіям, описаним у **[Верифікація →
поступова верифікація](/uk/docs/verification/gradual-verification)**.

### Підкоманди аудиту — `verum audit` {#audit-subcommands}

`verum audit` — це загальнопроєктний інструмент контролю меж довіри. Він надає
**52 перевірки** (51 окрема перевірка, організована у дев'ять груп,
плюс агрегатор `--bundle`), а також модифікатори перевірок (`--no-coord`,
`--docker`, `--backend` та `--strict`). Кожна перевірка видає як людиночитабельний,
так і структурований JSON-вивід (у `target/audit-reports/*.json`); цей
JSON закріплений за `schema_version` для архівного використання. Щодо
формалізації на рівні предикатів див.
[Верифікація → перевірки коректності](../verification/soundness-gates.md);
щодо робочого процесу див.
[ATS-V → протокол аудиту](../architecture-types/audit-protocol.md).

#### Група коректності ядра (13 перевірок) {#kernel-soundness-band-13-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--kernel-rules` | Список правил виведення довіреної бази (один рядок на правило з цитатою) |
| `--kernel-recheck` | Повторно перевіряє кожну теорему в проєкті відносно довіреної бази |
| `--kernel-soundness` | Перевіряє інвентар абстрактних правил і генерує файли схем Lean та Coq. У звіті наводяться непідтримувані операції та відсутні судження моделі. Виконання зовнішнього інструмента й відповідність у Rust мають окремі докази. |
| `--trust-extension-report` | Перелічує статус схеми кожного правила, неперевірене посилання на фреймворк, явне допущення, виконувану відмову або відсутнє судження моделі. [Аксіоми фреймворку](/uk/docs/verification/framework-axioms#the-iou-axiom-registry-kernel-rule-trust-extension) |
| `--external-prover-replay` | Запускає Lean, Coq та Isabelle на відповідних експортах. Lean і Coq перевіряють підтримувані схеми правил. Isabelle охоплює структурний фрагмент. Результат `SchemaElaborated` означає, що інструмент прийняв згенеровану схему. `--backend` вибирає прувер, а `--strict` вимагає наявності кожного вибраного прувера. [Верифікація зовнішніми пруверами](/uk/docs/architecture/external-prover-verification) |
| `--differential-lean-checker` | Проганяє канонічний набір сертифікатів через Rust і виконуваний файл Lean та порівнює рішення прийняття/відхилення для кожного входу. [Диференціальна перевірка Lean](/uk/docs/architecture/differential-lean-checker) |
| `--kernel-v0-roster` | Порівняння самохостингового маніфесту `kernel_v0` Verum із файловою системою |
| `--kernel-intrinsics` | Реєстр інтринсик ядра — кожен запис диспетчеризації `kernel_*` |
| `--kernel-discharged-axioms` | Інвентар доказів інтринсик; `structural_only`, нуль знятих доведень, ненульовий код для неперевірених зобов'язань |
| `--differential-kernel` | Перевірка N-стороннього узгодження на канонічному наборі з 24 сертифікатів. Проганяє кожен сертифікат через типовий реєстр ядра — Слот A (двоспрямований + WHNF), Слот B (нормалізація через обчислення із замиканнями + індексованим за рівнем квотуванням), Слот C (верифікатор метакоректності на основі маніфесту) — і стверджує одностайне прийняття/відхилення. Доповнює `--differential-lean-checker`: та перевірка порівнює ядро довіреної бази з незалежною кросмовною реалізацією на Lean; ця перевірка порівнює три структурно різні алгоритми в межах того самого процесу на тому самому наборі. Див. [трьох'ядерна диференціальна перевірка](/uk/docs/architecture/three-kernel-differential). |
| `--differential-kernel-fuzz` | Мутаційний фаззинг на основі властивостей по початковому реєстру канонічного набору. Кожна ітерація обирає початковий елемент, семплює ланцюжок мутацій (довжина 1–3 з 11-варіантної граматики — підняття універсумів, перестановка підтермів, переписування доменів зв'язувачів, ін'єкції застосувань, підстановки вільних змінних), застосовує його і проганяє мутант через типовий реєстр ядра (Слот A / B / C). Розбіжності автоматично стискаються до мінімального випадку відмови через жадібне видалення по 1 елементу. Звіт аудиту містить лічильники спрацювань за мутаціями + за початковими елементами + розподіл довжин ланцюжків, щоб зміщення вибірки було помітним, коли перевірка проходить. Див. [фаззинг властивостей](/uk/docs/architecture/property-fuzz). |
| `--reflection-tower` | Оголошені сліди та скінченні вибірки рефлексії; структурна діагностика, а не доведення теорем |
| `--codegen-attestation` | Статус зняття ядром на кожному проході кодогенерації |

#### Група ATS-V (архітектурні типи) (6 перевірок) {#ats-v-architectural-types-band-6-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--arch-discharges` | Каталог антипатернів із 46 шаблонів (`ATS-V-AP-001`..`ATS-V-AP-046`) |
| `--arch-coverage` | Щільність анотацій + звіт про відсутні `Shape` |
| `--arch-corpus` | Інвентар анотованих `cog` за життєвим циклом (`Lifecycle`) |
| `--counterfactual` | Недеструктивний набір сценаріїв над `Shape` |
| `--adjunctions` | Виявлення архітектурних спряжень (4 канонічні пари) |
| `--yoneda` | Перевірка еквівалентності Йонеди згідно зі специфікацією ATS-V §20.7 |

#### Група фреймворків і посилань (10 перевірок) {#framework-citation-band-10-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--framework-axioms` | кожен маркер `@framework(name, "citation")`, згруповано |
| `--framework-conflicts` | відомі несумісні пари фреймворків |
| `--framework-soundness` | класифікація K-FwAx для кожної аксіоми (`sound` / `trivial-placeholder`) |
| `--foundation-profiles` | інвентар засад за кожним `cog` |
| `--accessibility` | `enact` / `EpsilonOf` без `@accessibility(λ)` |
| `--soundness-iou` | перелічує нерозв'язані правила за категоріями, розрізняючи явні допущення, неперевірені посилання, непідтримувані операції та нативні перевірки поза моделлю. |
| `--dependent-theorems <axiom>` | обхідник графа застосувань для оцінювання подальшого впливу |
| `--apply-graph` | розв'язання залежностей та інвентар неперевірених теорем; розв'язання не доводить застосувань |
| `--bridge-discharge` | Обходить виклики `apply kernel_*_strict(args)` у тілах доведень і повторно виконує виклики з літеральними аргументами через `verum_kernel::dispatch_intrinsic` |
| `--bridge-admits` | допущення маркерів мосту + їхні боргові зобов'язання цитування |

#### Група гігієни й когерентності (7 перевірок) {#hygiene-coherence-band-7-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--hygiene` | класифікація самореферентних поверхневих форм (звіт про факторизацію) |
| `--hygiene-strict` | відхилення сирого `self` у вільних функціях (перевірка CI) |
| `--coord` | координата MSFS `(Framework, ν, τ)` для кожної теореми (режим лише координат, пропускаючи аудит залежностей) |
| `--coord-consistency` | перевірка супремуму цитованих координат для кожної теореми |
| `--coherent` | статус `@verify(coherent*)` α-cert ⟺ ε-cert для кожної теореми |
| `--epsilon` | кожен маркер `@enact(epsilon = …)`, згрупований за ε-примітивом |
| `--proof-honesty` | класифікація форми тіла доведення для кожної теореми |

#### Група кросформатності й експорту (3 перевірки) {#cross-format-export-band-3-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--round-trip` | статус кругового перетворення 108.T для кожної теореми (`Decidable` / `SemiDecidable` / `Undecidable`) |
| `--cross-format` | матриця кросформатного покриття (Lean / Coq / Dedukti / Metamath / Isabelle) |
| `--owl2-classify` | замикання підкласів OWL 2 + порушення циклічності / диз'юнктності |

#### Група механізації й покриття (6 перевірок) {#mechanisation-coverage-band-6-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--htt-roadmap` | статус покриття механізації Lurie HTT |
| `--ar-roadmap` | статус покриття механізації Адамека–Росіцького (Adámek-Rosický) |
| `--manifest-coverage` | Проводить аудит кожного поля маніфесту `verum.toml` і повідомляє статус його підключення в компіляторі (`load-bearing` / `partial` / `forward-looking`) |
| `--mls-coverage` | Проводить аудит покриття багаторівневої безпеки (Multi-Level Security) у вихідних файлах `.vr` (межі `@declassify`, класифіковані функції та параметри, споживачі контексту приймача) |
| `--verify-ladder` | перелік сходів стратегій верифікації для кожного `cog` |
| `--ladder-monotonicity` | перевірка монотонності за ординалом ν на сходах верифікації |

#### Група інструментарію (2 перевірки) {#tooling-band-2-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--proof-term-library` | інвентар канонічних прикладів термів доведення |
| `--signatures` | аудит підписів кросформатного кругового перетворення |

#### Прапорці модифікації перевірок {#gate-modifier-flags}

Ці прапорці змінюють певний режим аудиту, а не виступають окремими перевірками:

| Прапорець | Що змінює | Ефект |
|------|----------|--------|
| `--no-coord` | Звичайний `verum audit` | Пропускає увімкнений за замовчуванням прохід координат для кожної теореми, який звичайний `verum audit` запускає поряд з аудитом залежностей; ігнорується, якщо задано будь-який конкретний прапорець перевірки. |
| `--docker` | `--cross-format-roundtrip` | Запускає зовнішні інструменти доведення в контейнерних образах замість бінарних файлів із `PATH` хоста (еквівалентно `VERUM_FOREIGN_TOOL_BACKEND=docker`). |
| `--backend <lean\|coq\|isabelle\|all>` | `--external-prover-replay` | Обирає, які бекенди пруверів викликати (можна повторювати; типово `all`). |
| `--strict` | `--external-prover-replay` | Провалює перевірку не лише на жорстких помилках, а й у разі недоступності пруверів. |

#### Група попередньо скомпільованої stdlib і реєстру (4 перевірки) {#precompiled-stdlib-registry-band-4-gates}

| Прапорець | Що перевіряє |
|------|----------|
| `--stdlib-layers` | класифікація шарів runtime / proof / meta у вбудованому архіві stdlib |
| `--proof-archive` | декодує таблицю `theorems` вбудованого архіву та повторно перевіряє кожну квитанцію зняття доведення |
| `--cross-format-roundtrip` | експорт кожної теореми до Coq / Lean 4 та кругова перевірка зовнішнім інструментом |
| `--attribute-registry` | експортує кожен атрибут, який розпізнає компілятор, разом із його цілями й арністю |

#### Група предметно-орієнтованих диспетчерів {#domain-specific-dispatcher-band}

Спеціалізовані диспетчери маршрутизують конкретні форми предикатів через наявну інфраструктуру маршрутизатора можливостей (без нової поверхні FFI) і формують структуровані результати, що відображаються у вердикти верифікації. Ці диспетчери запускаються автоматично, а не за окремим прапорцем командного рядка `verum audit` (у `verum audit` немає опції `--count-o-dispatch`):

| Диспетчер | Маршрути |
|-----------|----------|
| `verum_smt::count_o_dispatch` | Предикати OWL 2 `count_o_unbounded` у контекстах, обмежених уточненнями → SMT Finite Model Finding (див. [Верифікація → OWL 2 §5](../verification/owl2.md#5-the-counto-quantifier-of-quantity)). |

#### Агрегатор (1 перевірка) {#aggregator-1-gate}

| Прапорець | Що перевіряє |
|------|----------|
| `--bundle` | Агрегує налаштовані аудити; зведення не є сертифікатом кожної теореми корпусу |

`--format plain` (типово) виводить людиночитабельний результат. `--format json`
видає стабільну машинорозбірну схему, придатну для інформаційних панелей CI
та архівування в `audit-reports/*.json`. Кожну підкоманду можна передавати
окремо (наприклад, `verum audit --framework-axioms`); перевірте пакетний
звіт, щоб дізнатися, які перевірки фактично були включені.

Перевірки доведень інтринсик, рефлексії та графа застосувань звітують структурні
докази окремо від статусу доведення. Вони повертають ненульовий код, коли залишаються неперевірені
зобов'язання. Ані позитивна діагностика, ані бібліографічний запис
не надають нативного терма доведення. Див. [Аудит чесності доведень](../verification/proof-honesty.md).

### Профілювання та бюджети верифікації — `verum verify` {#verification-profiling--budgets}

Типовий режим — `--mode proof`. Значення `thorough` і `certified` вибирають відповідні стратегії. Для файлу `compare`, `cubical` та `dependent` також запускають доведення. У режимі `runtime` проєкт перевіряється без доведення контрактів. Файлові звіти та коди завершення розглянуто в [посібнику з верифікації](../verification/cli-workflow.md).

| Прапорець | Призначення |
|------|---------|
| `--profile` | Показує час аналізу, підготовки доведень і верифікації. |
| `--profile-obligation` | Вмикає `--profile` і виводить до десяти найтриваліших перевірок, зокрема й невдалих. |
| `--budget DURATION` | Задає бюджет проєкту (`120s`, `2m`, `1h` або кількість секунд). Якщо вказано `FILE`, команда попереджає, що бюджет не застосовується. Під час перевірки проєкту в режимі `--mode runtime` без порівняння CLI виводить звичайний текст та ігнорує `--budget` і `--export`. |
| `--export PATH` | Вмикає `--profile` і зберігає звіт у JSON. Для одного файлу виконайте `verum verify src/main.vr --export report.json`. У звіті проєкту `files[].status` містить результат кожного файлу. Стратегію доведення вказано в `mode`. Якщо `mode` дорівнює `compare`, стратегію вказано в `comparison_strategy`. |
| `--distributed-cache URL` | Спільний кеш доведень у S3 / Redis (наприклад, `s3://bucket/verify-cache`). |
| `--verify-profile NAME` | Для проєкту вибирає профіль із `[verify.profiles]` у `verum.toml`. |
| `--diff GIT_REF` | Список змін через `--diff` не гарантує, що перевірка обмежиться цими файлами. Для окремої перевірки вкажіть шлях до конкретного файлу. |
| `--dump-smt DIR` | Зберегти кожен запит SMT-LIB у `DIR/<function>-<idx>.smt2`. |
| `--check-smt-formula FILE` | Надіслати сирий файл `.smt2` до налаштованого розв'язувача; виводить `sat/unsat/unknown`. Ігнорує аргумент `FILE`. |
| `--solver-protocol` | Журналювати кожен обмін send/recv із розв'язувачем у stderr із префіксом `[→]` / `[←]`. |
| `--lsp-mode` | `--lsp-mode` або `VERUM_LSP_MODE` вмикає виведення діагностики у форматі JSON по одному запису на рядок. `--export` та звичайні коди виходу діють і далі. |
| `--interactive-tactic` | Відкриває такий самий інтерактивний сеанс проєкту, як `--interactive`. Пропустіть `FILE`. |
| `--smt-proof-preference FORMAT` | Перевіряє назву формату (`verum-native` типово, `canonical` або `alethe`). Сертифіката не записує. |
| `--closure-cache` | Для проєкту `--closure-cache` запитує кешування результатів перевірки теорем. `--closure-cache-root PATH` також задає каталог. Порівнюйте запуски з однаковими [вхідними даними](../tooling/incremental-cache.md) й перевіряйте влучання в кеш, перш ніж пов’язувати з ним прискорення. |
| `--closure-cache-root PATH` | Задає каталог кешу теорем проєкту й передбачає `--closure-cache`. |
| `--ladder` | [`verum verify --ladder --ladder-format json`](../verification/cli-workflow.md#ladder-dispatch-ladder) окремо запускає диспетчер стратегій проєкту. У полі `theorems[].verdict` значення `open` і `timeout` означають помилку. `dispatch_pending` є помилкою для `thorough` та `certified`, а для інших стратегій — повідомленням. Лише `closed` означає, що диспетчер закрив зобов’язання. Теорема в очікуванні враховується у `pending_strict` один раз, якщо серед заявлених стратегій є `thorough` або `certified`. У `totals` лічильник `dispatch_pending` включає `pending_strict`. Додатне значення `hard_failures` дає код виходу `105`. `hard_failures = open + timeout + pending_strict`. |
| `--ladder-format plain\|json` | Формат виводу для `--ladder`. JSON придатний для споживання в CI / IDE. |

Відповідники в маніфесті `[verify]`: `total_budget`, `slow_threshold`,
`distributed_cache`, `cache_dir`, `cache_max_size`, `cache_ttl`,
`profile_slow_functions`, `profile_threshold`, `profiles.<name>.*`.
Прапорці CLI завжди перевизначають маніфест.

## Каталог тактик {#tactic-catalogue}

```bash
verum tactic list    [--category identity|composition|control|focus|forward] [--format plain|json]
verum tactic explain <name> [--format plain|json]
verum tactic laws    [--format plain|json]
```

Показує канонічний каталог із 15 комбінаторів + 12 алгебраїчних законів.
Використовується автодоповненням в IDE, генератором документації та закріпленням форм у CI.
Повний посібник — у **[Інструментарій → Каталог тактик](/uk/docs/tooling/tactic-catalogue)**.

## Чернетки доведень {#proof-drafting}

```bash
verum proof-draft --theorem <T> --goal <G> \
                  [--lemma name:::signature[:::lineage]]… \
                  [--max <N>] [--format plain|json]
```

Ранжовані пропозиції тактик наступного кроку для сфокусованого стану доведення.
Живить панелі наведення в LSP / REPL.
Повний посібник — у **[Інструментарій → Чернетки доведень](/uk/docs/tooling/proof-drafting)**.

## Виправлення доведень {#proof-repair}

```bash
verum proof-repair --kind <K> [--field key=value]… \
                   [--max <N>] [--format plain|json]
```

Де `<K>` — одне з: `refine-depth`, `positivity`, `universe`,
`fwax-not-prop`, `adjunction`, `type-mismatch`, `unbound-name`,
`apply-mismatch`, `tactic-open`.

Рушій структурованих пропозицій виправлення для типізованих збоїв доведень / ядра.
Повний посібник — у **[Інструментарій → Виправлення доведень](/uk/docs/tooling/proof-repair)**.

## Інкрементальний кеш хешів замикань {#closure-hash-incremental-cache}

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

Поверхня інспекції / керування для кешу хешів замикань на рівні окремих теорем
(`target/.verum_cache/closure-hashes/`). Прапорець `verum verify
--closure-cache` є продуктивним читачем/записувачем; ця
підкоманда призначена для разової інспекції та CI-скриптів. Повний посібник — у
**[Інструментарій → Інкрементальний кеш](/uk/docs/tooling/incremental-cache)**.

## Імпорт теорем із зовнішніх систем {#foreign-system-theorem-import}

```bash
verum foreign-import --from <coq|lean4|mizar|isabelle> <FILE> \
                     [--out <PATH>] [--format skeleton|json|summary]
```

Зчитує вихідний файл Coq / Lean 4 / Mizar / Isabelle та генерує
каркас Verum `.vr` з одним оголошенням із допущенням `proof by axiom;` на кожну
імпортовану теорему, прив'язаним назад до джерела через
`@framework(<system>, "<source>:<line>")`. Зауважте, що `verum export`
наразі відхиляє цільові формати зовнішніх доведень (`coq`, `lean`, `dedukti`,
`agda`, `metamath`); повний робочий процес та застереження щодо каркаса `axiom`
див. у **[Інструментарій → Імпорт із зовнішніх систем](/uk/docs/tooling/foreign-import)**.

## Протокол LLM-тактик {#llm-tactic-protocol}

```bash
verum llm-tactic propose --theorem <T> --goal <G> [--lemma ...]
                         [--hyp ...] [--history ...] [--model <ID>]
                         [--hint <TEXT>] [--persist] [--audit <PATH>]
                         [--format plain|json]
verum llm-tactic audit-trail [--audit <PATH>] [--format plain|json]
verum llm-tactic models [--format plain|json]
```

Захищений за принципом LCF («fail-closed») генератор пропозицій доведень за допомогою LLM. LLM може пропонувати
послідовності тактик для сфокусованої цілі, але ядро повторно перевіряє кожен
крок перед фіксацією — будь-яке відхилення призводить до відкидання пропозиції.
Кожен виклик фіксується в журналі аудиту лише для доповнення з ключем
за ідентифікатором моделі + хешем запиту + хешем завершення, щоб доведення
було відтворюваним із журналу. Повний посібник — у **[Інструментарій → Протокол
LLM-тактик](/uk/docs/tooling/llm-tactic)**.

## REPL доведень {#proof-repl}

```bash
verum proof-repl batch --theorem <T> --goal <G> [--lemma ...]
                       [--commands <FILE>] [--cmd <LINE>]…
                       [--format plain|json]
verum proof-repl tree  --theorem <T> --goal <G> [--lemma ...]
                       [--apply <STEP>]…
```

Неінтерактивний пакетний драйвер для скінченного автомата REPL доведень.
Застосовуйте тактики, переміщуйтеся за допомогою `undo` / `redo`, запитуйте підказки та
виводьте дерево доведення у форматі Graphviz DOT — усе з командної оболонки, з
повноцінним зворотним зв'язком рівня ядра на кожному кроці. Ненульовий код виходу за будь-якого
відхилення ядром (зручно для CI). Повний посібник — у **[Інструментарій →
REPL доведень](/uk/docs/tooling/proof-repl)**.

## Реєстр дистрибуції cog {#cog-distribution-registry}

```bash
verum cog-registry publish    --manifest <FILE> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry lookup     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry search     [--name SUB] [--paper-doi DOI] [--framework TAG] [--theorem NAME]
                              [--require-attestation KIND] [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry verify     --name <N> --version <V> [--root <DIR>] [--registry-id <ID>] [--output ...]
verum cog-registry consensus  --name <N> --version <V> --mirror <DIR> [--mirror <DIR>]… [--output ...]
verum cog-registry seed-demo  [--output ...]
```

Ці команди підтримують локальний каталог JSON-маніфестів верифікації.
`publish` і `verify` повторно обчислюють хеш ланцюжка зі збережених у конверті
рядків хешів. Вони не хешують вихідні файли або артефакти збирання, не автентифікують
атестації та не встановлюють відтворюваність.

За наявних імені та версії інший зафіксований хеш ланцюжка відхиляється.
Такий самий хеш ланцюжка приймається без виконання дій, залишаючи збережений маніфест
незмінним, навіть якщо поданий опис, теги або атестації відрізняються.
`consensus` порівнює зафіксовані хеші ланцюжка між коренями файлової системи.

Див. [локальний реєстр маніфестів cog](/uk/docs/tooling/cog-registry) щодо цих
команд та їхніх обмежень. Публікація архівів вихідного коду використовує окремий
[робочий процес пакетів cog](/uk/docs/tooling/cog-packages).

## Відтворення SMT-сертифікатів {#smt-certificate-replay}

```bash
verum cert-replay replay      --backend <B> [--cert FILE | --format F --theory T --conclusion C --body B]
                              [--output plain|json|markdown]
verum cert-replay cross-check [--backend <B>]… [--cert FILE | --format F …]
                              [--require-consensus] [--output ...]
verum cert-replay formats     [--output ...]
verum cert-replay backends    [--output ...]
```

Інспекція SMT-сертифікатів і звіти адаптерів. Адаптер рівня лише ядра перевіряє
цілісність і структуру; він не встановлює логічну коректність і не вилучає розв'язувачі
з довіреної обчислювальної бази. Зовнішні адаптери відтворення виведення не
підтримуються. Обидві команди відтворення формують свої звіти та завершуються з помилкою, коли авторитет доведення
відсутній, включно з перехресними перевірками без `--require-consensus`. Див.
[Інспекція SMT-сертифікатів](/uk/docs/tooling/cert-replay) щодо значень результатів та обмежень.

## Неперервне бенчмаркування {#continuous-benchmarking}

```bash
verum benchmark run     --system <S> --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark compare [--system <S>]… --suite-name <N> [--theorem <T>]…
                        [--format plain|json|markdown|csv]
verum benchmark metrics [--format plain|json|markdown|csv]
```

Поверхня прямого порівняння з Coq / Lean4 / Isabelle / Agda
за дев'ятьма канонічними метриками (рядки коду ядра, швидкість компіляції,
пікове споживання пам'яті, покриття кросформатного експорту, покриття бібліотеки
тактик, диверсифікація довіри, рівень прийняття LLM-тактик тощо).
Вивід у форматі Markdown виділяє комірку лідера для кожної метрики.
Повний посібник — у **[Інструментарій → Неперервне бенчмаркування](/uk/docs/tooling/benchmarking)**.

## Автоматична документація статей {#auto-paper-documentation}

```bash
verum doc-render render     [--format md|markdown|tex|latex|html] \
                            [--out <PATH>] [--public]
verum doc-render graph      [--format dot|json] [--public]
verum doc-render check-refs [--format plain|json] [--public]
```

Обходить кожне оголошення `theorem`, `lemma`, `corollary` та `axiom`
у проєкті (або лише оголошення `public`, коли передано `--public`)
і рендерить Markdown / LaTeX / HTML безпосередньо з
корпусу. Усуває проблему дублювання джерел (`paper.tex` +
корпус Verum): сам корпус І Є чернеткою статті. Повний посібник — у
**[Інструментарій → Генератор автостатей](/uk/docs/tooling/auto-paper)**.

## Профілювання — `verum profile` {#profiling}

```bash
verum profile --compilation
verum profile --all --json -o profile.json src/main.vr
verum profile --memory --functions main src/main.vr
```

Перша команда вимірює час перевірки поточного `cog`. Друга перевіряє один
файл і зберігає той самий звіт, який виводить на екран. Остання обмежує статичну
модель вартості зазначеною функцією. Проєктний звіт кваліфікує імена
функцій їхніми модулями, щоб дві функції з однаковим іменем залишалися
розрізнюваними.

Використовуйте таймінги компілятора для дослідження повільних перевірок. Використовуйте модель CBGR, щоб
інспектувати посилання та обирати, що саме бенчмаркувати. Виконання під час виконання та
верифікація доведень мають власні вимірювання.

## Документація та діагностика {#docs-diagnostics}

```bash
verum doc [--open] [--document-private-items] [--format html|markdown|json]
verum explain <code> [--no-color]      # напр., verum explain E400
verum info [--features] [--llvm] [--all]
verum smt-info [--json]                # бекенди верифікації
verum smt-stats [--json] [--reset]     # телеметрія маршрутизації останньої сесії
```

`verum explain` приймає код саме так, як його друкує діагностика —
`E400` у `error<E400>: type mismatch`. Початкова `E` не є обов'язковою, тому
`verum explain 400` також працює. Коди поділяються на діапазони за тим, що пішло не так:

| Діапазон | Значення | Приклад |
|------|---------|---------|
| `E0xx` | розбір | `E001` неочікуваний токен |
| `E1xx` | розв'язання імен | `E100` невизначена змінна, `E102` неправильна арність |
| `E2xx` | модулі | `E201` циклічний імпорт |
| `E3xx` | пам'ять і часи життя | `E305` неініціалізоване значення, `E310` використання після переміщення |
| `E4xx` | типи | `E400` невідповідність типів, `E404` невідомий член, нерозв'язаний тип або відсутня реалізація протоколу |
| `E5xx` | верифікація | `E502` предикат уточнення хибний |
| `E6xx` | контексти | `E600` контекст не надано |
| `E8xx` | FFI | `E800` конвенція зовнішнього виклику |
| `E9xx` | внутрішні | `E900` внутрішня помилка компілятора |

Запустіть `verum explain E404`, щоб побачити, як виправити поле запису та як
задати тип елемента для порожнього списку. Для поля запису з одруківкою
діагностика вказує на мітку. Компілятор враховує видимі поля вибраного
типу й не пропонує виправлення, коли кілька імен однаково близькі.

Коли ви запускаєте чернетку зі стандартного вводу за допомогою `--stdin-filepath`,
діагностика показує текст, який перевірив компілятор. Файл на диску залишається
незмінним. Якщо розташування могло б стосуватися кількох різних ревізій у
тій самій сесії, компілятор друкує розташування без фрагмента вихідного коду.

Невдала перевірка проєкту виводить одне зведення. Дві помилки в різних рядках
усе одно мають окремі розташування, навіть якщо їхні повідомлення збігаються.

Повідомлення на кшталт `source dependencies changed while loading` називає
оголошення, попередня перевірка типів якого залежала від іншого реєстру
модулів. Шукайте у повідомленні змінений пошук, псевдонім модуля або каталог.
Конфліктне оголошення означає, що під одним кваліфікованим іменем було подано два визначення.
Конфліктні оголошення викликуваних сутностей повідомляють обидва фізичні розташування
`file:line:column` як у `--interp` (Рівень 0), так і в `--aot` (Рівень 1) у людиночитаному
(`pretty`) і структурованому (`--format json`) виводі діагностики, зазначаючи конфліктне ім'я
один раз без розкриття внутрішніх ідентифікаторів функцій. Компілятор відмовляється повторно
використовувати будь-який суперечливий результат. Якщо це трапляється в чистому проєкті,
додайте до звіту про помилку імпорти, цільову платформу, версію CLI та точну діагностику.

Зберігайте всі початкові нулі. `verum explain E0801` пояснює збій під час
спеціалізації узагальненого коду для нативного збирання. Перевірте перше повідомлення на наявність
конкретного типу та будь-якого потрібного протоколу. Якщо воно повідомляє про недійсний діапазон
байткоду, перебудуйте зачеплену бібліотеку поточним компілятором. `E801` позначає
невідповідність ABI, а `E613` ідентифікує неоголошену вимогу контексту.

Якщо нативна компіляція зазнає невдачі під час перевірки типу часу виконання або знищення
значення, повідомлення може вказувати на функцію, інструкцію VBC та
регістр. Індекс інструкції починається з нуля в межах цієї функції. Наприклад,
`IsType` перевіряє тотожність значення під час виконання. Відсутня тотожність
означає, що компілятор не зміг визначити, як виконати цю перевірку
на цільовій платформі. Додайте до свого звіту повне повідомлення та цільову платформу.
Використовуйте розташування у вихідному коді для навігації, коли воно доступне.

Для типізованого зворотного виклику `CallClosureTyped` ідентифікує місце виклику та
регістр, що містить зворотний виклик. Якщо компілятор вибрав конкретну функцію
для цього виклику, повідомлення також може назвати її виробником. Нерозв'язана
сигнатура означає, що компілятор не зміг встановити повний тип зворотного виклику
для нативного коду. Повідомляючи про цю помилку, додайте оголошення зворотного виклику та типи,
використані в місці виклику.

## Звіти про збої {#crash-reports}

Інструментарій перехоплює паніки та фатальні сигнали у структуровані звіти
в `~/.verum/crashes/`. Див.
**[Інструментарій → Діагностика збоїв](/uk/docs/tooling/diagnostics)** щодо
повного робочого процесу; самі команди такі:

```bash
verum diagnose list [--limit N]
verum diagnose show [REPORT] [--json] [--scrub-paths]
verum diagnose bundle [-o OUT] [--recent N] [--scrub-paths]
verum diagnose submit [--repo owner/name] [--recent N] [--dry-run]
verum diagnose env [--json]
verum diagnose clean [--yes]
```

## Інтерактивний режим {#interactive}

```bash
verum repl [--preload FILE] [--skip-verify]
verum studio [WORKSPACE] [--host IP_OR_HOST] [--port PORT] \
             [--public-origin ORIGIN]... [--token TOKEN] \
             [--codex PATH] [--agy PATH] [--proof PATH]
```

`verum studio` (псевдонім `verum playground`) типово використовує
`--host 127.0.0.1` і `--port 0` (ефемерний порт). Для розміщення на віддаленому
вузлі, у LAN/VPN або за зворотним проксі HTTPS налаштуйте `--host`
(`VERUM_STUDIO_HOST`), `--port`, `--public-origin`
(`VERUM_STUDIO_PUBLIC_ORIGIN`) та необов'язковий попередньо узгоджений `--token`
(`VERUM_STUDIO_TOKEN`, щонайменше 24 друковані непробільні символи).
Автентифікація за Bearer-токеном обов'язкова завжди; під час прив'язки поза
loopback термінуйте TLS через зворотний проксі HTTPS, WireGuard/Tailscale або
прокидання портів SSH. Див.
**[Verum Studio — Локальний і віддалений хостинг](./studio.md#local-and-remote-node-hosting)**.

## Пакування {#packaging}

```bash
verum package publish [--dry-run] [--allow-dirty]
verum package search <query> [--limit 10]
verum package install <name> [--version X]
verum tree [--duplicates] [--depth N]
```

## Попередня компіляція та відтворюваність cog (`verum cog`) {#cog-precompilation-reproducibility-verum-cog}

```bash
verum cog precompile [--cog-dir DIR] [-o|--out FILE] [--target TRIPLE] [--verbose]
verum cog reproduce  [SPEC] [--source-dir DIR | --source-tar TARBALL] \
                     [--reference-vbca FILE] [--registry URL] \
                     [--keep-workdir] [--verbose]
```

`verum cog precompile` компілює дерево вихідних файлів локального `cog` (з
`--cog-dir` або `Verum.toml` у поточному каталозі) в архів `.vbca` за
шляхом `<cog>/target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`,
якщо не перевизначено за допомогою `--out`.

`verum cog reproduce` перевіряє, що еталонний архів `.vbca` є побайтово
ідентичним локально попередньо скомпільованому вихідному коду. Команда
працює у трьох режимах: локальне дерево вихідного коду (`--source-dir` +
`--reference-vbca`), локальний архів tar вихідного коду (`--source-tar` +
`--reference-vbca`) або специфікація віддаленого реєстру
(`<name>@<version> [--registry URL]`). Передайте `--keep-workdir`, щоб
зберегти тимчасовий каталог збирання після завершення порівняння.

## Робочий простір {#workspace}

```bash
verum workspace list
verum workspace add <path>
verum workspace remove <name>
verum workspace exec -- <command> [args...]
```

## Архітектурна система типів (`verum arch`) {#architectural-type-system-verum-arch}

```bash
verum arch query   --at <path> [--json]
verum arch explain <cog> [--format plain|json]
verum arch catalog [--format plain|json] [--mtac-only] [--season <n>]
verum arch check   <file.vr> [--format plain|json] [--strict]
```

Ці команди надають структуровані машиночитабельні поверхні для
агентів кодування поряд із людиночитабельним виводом CLI (дизайн для подвійної
аудиторії):

| Підкоманда | Що вона виводить |
|---|---|
| `query`   | «Що може робити код за цим шляхом?» — виведена поверхня можливостей (розв'язана за рядками, транзитивна), закріплення `@arch_module` та судження між ними. `--json` є придатним лише для доповнення машинним контрактом. |
| `explain` | Структурована інформація про архітектурні типи для `cog`: `Shape` + порушення антипатернів + пропозиції. |
| `catalog` | Каталог антипатернів зі стабільними кодами `ATS-V-AP-NNN`. 46 записів (`ATS-V-AP-001`..`ATS-V-AP-046`). Еквівалентно `verum audit --arch-discharges`, відфільтрованому до таблиці каталогу. |
| `check`   | Інваріанти ATS-V для одного файлу `.vr`: розбирає його, обходить кожне оголошення модуля, зчитує `@arch_module(...)`, проганяє каталог і повідомляє про порушення. Модуль без цієї анотації проходить перевірку вакуумно. |

Для отримання інвентарю правил виведення ядра використовуйте `verum audit --kernel-rules`.
Щодо самого каталогу див.
**[Архітектура як типи → огляд антипатернів](/uk/docs/architecture-types/anti-patterns)**.

## Кубічні / HoTT-примітиви (`verum cubical`) {#cubical-hott-primitives-verum-cubical}

```bash
verum cubical primitives  [--output plain|json] [--category CAT]
verum cubical explain <name> [--output plain|json]
verum cubical rules       [--output plain|json]
verum cubical face <formula> [--output plain|json]
```

Інвентар типізованих кубічних / HoTT-примітивів (`Path` / `Refl` /
`J` / `Transp` / `Coe` / `Hcomp` / `Comp` / `Glue` / `Equiv` / `Univalence` + ще 7),
реєстр правил обчислень і валідатор
граневих формул. Архітектурна основа для нейтральної щодо засад
кубічної теорії типів у Verum. Див.
**[Інструментарій → Кубічні типи](/uk/docs/tooling/cubical)**.

## Імпорт баз знань (`verum import`) {#knowledge-base-import-verum-import}

```bash
verum import --from owl2-fs <FILE> [--output PATH]
```

Зворотна операція до `verum export`. Зчитує зовнішній формат бази знань
і генерує файл `.vr` із відповідними типізованими
атрибутами. Підтримує OWL 2 Functional-Style Syntax;
має кругове перетворення з `verum export --to owl2-fs`.

Щодо імпорту теорем із Coq / Lean4 / Mizar / Isabelle див.
`verum foreign-import` вище.

## Екстракція програм (`verum extract`) {#program-extraction-verum-extract}

```bash
verum extract [INPUT] [--output DIR]
```

Обходить проєкт у пошуках оголошень, позначених `@extract` /
`@extract_witness` / `@extract_contract`, спрямовує кожне з них до
конвеєра екстракції програм за зазначеним в атрибуті `ExtractTarget`
і генерує файли для кожної цілі у `<output>/<decl>.{vr,ml,lean,v}`.
Типовий вихідний каталог — `extracted/`. Див.
**[Верифікація → екстракція програм](/uk/docs/verification/program-extraction)**.

## Верифікація термів доведення {#proof-term-verification}

```bash
verum check-proof     <FILE.vproof> [--meta-mode | --meta-lift N]
verum elaborate-proof <FILE> [--output-dir DIR] [--allow-empty]
```

`check-proof` повторно верифікує JSON-сертифікат `.vproof`
(`{ term, claimed_type, metadata }`) через переносимий нативний
перевіряльник (`proof_checker`). Повертає 0 тоді й лише тоді, коли терм має заявлений тип.
Перевіряльник реалізує 17 правил типізації та перетворення (`T-Var`..`T-Conv`,
а також `T-Data`, `T-Construct`, `T-Induct` і `T-Let`, що охоплюють Π, Σ,
Id, індуктивні типи першого порядку та прозорі локальні означення з
поліморфізмом універсумів). Передайте `--meta-mode` (еквівалентно
`--meta-lift 1`) або `--meta-lift N`, щоб повторно перевірити сертифікат,
зсунувши кожне `Universe(n)` у `Universe(n + N)`.

`elaborate-proof` обходить кожну декларацію `theorem`, `lemma` та `corollary` у
`<FILE>` і генерує файл `<theorem-name>.vproof` на кожну елаборовану
декларацію у `<output-dir>` (типово: `<source-dir>/elaborated/`).
Вивід придатний для передавання в `check-proof`. Без `--allow-empty`
запуск, у якому всі декларації пропущено і створено нуль сертифікатів, завершується з ненульовим кодом.

## Кеш режиму скриптів (`verum cache`) {#script-mode-cache-verum-cache}

```bash
verum cache path                 # показати корінь кешу
verum cache list                 # записи за хешем
verum cache show <ENTRY>         # деталі запису
verum cache gc [--max-size BYTES]  # витіснити LRU до вкладання в розмір
verum cache clear                # очистити все
```

Кеш VBC (байткоду Verum) для режиму скриптів розміщений у `~/.verum/script-cache/`. Його ключ
містить байти вихідного коду, дайджест вмісту виконуваного файлу, ідентифікатор
стандартної бібліотеки, версію компілятора та прапорці виконання. Пошук у кеші також перевіряє
зафіксовані залежності вихідного коду. Зміна байтів компілятора робить записи недійсними,
навіть якщо версія, розмір файлу й часова мітка залишаються незмінними; копіювання
ідентичного виконуваного файлу зберігає його ідентичність. Виконуваний файл повинен залишатися
незмінним під час роботи. Якщо його ідентифікатор вмісту неможливо прочитати, виконання
скрипту повідомляє про помилку замість повторного використання ключа лише за версією.

`gc` витісняє записи, до яких зверталися найдавніше, поки розмір не вкладеться в бюджет; `clear`
видаляє все.

## Стан системи та діагностика (`verum doctor`) {#health-diagnostics-verum-doctor}

```bash
verum doctor [--json] [--strict]
```

Оглядова перевірка стану встановлення Verum. Перевіряє, чи домашній
каталог доступний для запису, обстежує кеш скриптів і сховище
вмісту, розбирає будь-який `verum.lock` у поточному робочому каталозі та зондує
поверхню граматики дозволів. `--json` видає NDJSON для скриптів;
`--strict` завершується з ненульовим кодом як у разі попереджень, так і в разі збоїв.

Щодо звітів про паніки / збої за фатальними сигналами див.
сімейство [`verum diagnose`](#crash-reports) вище.

## Інспекція VBC-архівів (`verum vbc-version`) {#vbc-archive-inspection-verum-vbc-version}

```bash
verum vbc-version <FILE.vbc> [--raw]
verum vbc-version <ARCHIVE.vbca> --dump-fn <SUBSTRING>
verum vbc-version <ARCHIVE.vbca> --string <ID>
verum vbc-version <ARCHIVE.vbca> --find-strings <TEXT>
```

Для одного модуля `.vbc` типова команда зчитує фіксований заголовок
і повідомляє магічне число, версію, зміщення секцій, хеші та сумісність
із цим інструментарієм. Використовуйте `--raw` для виводу одного рядка полів `key=value`.
Перевірка заголовка не валідує тіла функцій.

Для архіву `.vbca` виберіть один запит. Кожен запит зчитує модулі
в порядку архіву та підтримує як стиснуті, так і нестиснуті елементи.

- `--dump-fn` виводить байти та декодовані інструкції кожної функції,
  ім'я якої містить зазначений підрядок. Оголошення без байткоду
  позначається як `EMPTY BODY`.
- `--string` шукає числовий ідентифікатор рядка в кожному модулі. Ідентифікатори є локальними
  для модуля. Читаючи ідентифікатор методу з дизасемблювання, використовуйте рядок
  для того модуля, який містить цю функцію.
- `--find-strings` шукає чутливий до регістру підрядок у кожній таблиці
  рядків, включно з літералами та діагностичними повідомленнями. JSON-звіт
  містить `is_stdlib`, `module_count`, `modules_scanned`, `string_count`,
  `match_count` і масив `matches`. Кожен збіг містить `module`, `id` і
  `text`. Успішний пошук без збігів повертає порожній масив
  у `matches`.
  Поле `archive_blake3` містить хеш усіх байтів архіву з урахуванням стиснення. Його можна звірити зі значенням `archive=` у квитанції збірки стандартної бібліотеки.

Запити до рядків валідують увесь байткод. `--dump-fn` перевіряє хеші елементів
і декодує лише тіла функцій, що збіглися. Невдала перевірка призводить до того,
що команда завершується з помилкою. Перевіряйте статус виходу перед використанням будь-яких
уже виведених рядків. JSON-звіт записується лише після завершення
сканування.

## Git-хуки (`verum hooks`) {#git-hooks-verum-hooks}

```bash
verum hooks install   [--force]
verum hooks uninstall
verum hooks status
```

Керує git-хуками для поточного проєкту. Підкоманда `install`
підключає
`verum lint --since HEAD --severity error` + `verum fmt --check`
до `.git/hooks/pre-commit`. Кожен згенерований хук містить
маркер заголовка, щоб `uninstall` зачіпав лише файли, створені нами, а
`status` повідомляє, чи встановлено хук і чи належить він
нам.

## Автодоповнення оболонки (`verum completions`) {#shell-completions-verum-completions}

```bash
verum completions <bash|elvish|fish|powershell|zsh> > <DEST>
```

Генерує скрипт автодоповнення оболонки для вказаної оболонки. Розмістіть його у
шляху автодоповнення оболонки (напр., `~/.zsh/completions/_verum`),
щоб увімкнути автодоповнення за Tab для кожної підкоманди та прапорця `verum`.

## Сервіси {#services}

```bash
verum lsp --transport stdio|socket|pipe [--port N]
verum dap --transport stdio|socket [--port N]
verum serve --agent
```

`verum serve --agent` обслуговує машиноорієнтований протокол Agent Protocol
через stdio за допомогою JSON-RPC із кадруванням `Content-Length` (`stdout`
виводить лише кадри протоколу).

## Конфігурація {#configuration}

```bash
verum config show [--json] [-Z key=val] [--tier interpret|aot]
verum config validate [-Z key=val]    # перевірити одруківки у verum.toml

verum export --to typed-ir source.vr [-o PATH]
verum export --to owl2-fs [-o PATH] [--with-provenance]
verum export-proofs --to typed-ir source.vr [-o PATH]  # псевдонім

verum clean [--all]
verum version [--verbose]
```

`config show` розв'язує `verum.toml` + перевизначення CLI та виводить
чинну конфігурацію — джерело істини щодо того, «що насправді
компілюється». Див. **[Довідник → verum.toml](/uk/docs/reference/verum-toml)**
щодо схеми маніфесту.

`typed-ir` експортує версіоноване типізоване AST для одного вихідного файлу. `owl2-fs`
експортує онтологію проєкту; його необов'язковий супровідний файл походження фіксує
атрибуцію, а не сертифікацію теорем.

Зовнішні формати доведень `lean`, `coq`, `dedukti`, `agda` та `metamath`
розпізнаються, але відхиляються до створення або заміни файлів: їхні експортери
не зберігають точне вихідне твердження та доведення. `export-proofs` має
ті самі обмеження. Див.
**[Верифікація → експорт доведень](/uk/docs/verification/proof-export)** щодо
окремого шляху нативної сертифікації.

## Глобальні та спільні прапорці компіляції {#global-and-shared-compilation-flags}

```
--verbose / -v          # докладний вивід (глобальний)
--quiet / -q            # пригнічувати необов'язковий вивід (глобальний)
--color auto|always|never
--tier interpret|aot|check  # перевизначити рівень виконання
--cbgr managed|checked|mixed|unsafe
-Z <key=value>          # перевизначення маніфесту / можливостей мови
-D <lint>               # заборонити правило лінтера (`verum build`)
-W <lint>               # попереджувати про правило лінтера (`verum build`)
-A <lint>               # дозволити правило лінтера (`verum build`)
-F <lint>               # суворо заборонити правило лінтера (`verum build`)
```

`--tier`, `--cbgr` і `-Z` приймаються підкомандами компіляції та конфігурації
(`build`, `run`, `test`, `bench`, `check`, `fmt`, `lint`, `doc`, `repl`, `lsp`,
`dap`, `config show`, `config validate`). `-D`, `-W`, `-A` та `-F` керують
рівнями лінтера в команді `verum build`.

## Змінні середовища {#environment-variables}

```
VERUM_HOME=~/.verum               # корінь інструментарію
VERUM_LOG=debug                   # рівень журналювання
VERUM_REGISTRY_TOKEN=...          # bearer-токен для публікації пакетів
```

Статистика маршрутизації SMT вмикається через `verum build --smt-stats` або
`[verify].enable_telemetry` / `[verify].persist_stats` у `verum.toml`
(зі збереженням у `.verum/state/smt-stats.json`), а не через змінну
середовища.

`verum package publish` зчитує `VERUM_REGISTRY_TOKEN` перед файлом
облікових даних. Див. [Пакети cog](/uk/docs/tooling/cog-packages#publishing) щодо вимог
до автентифікації та публікації.

## Файли конфігурації {#configuration-files}

- **`verum.toml`** — маніфест проєкту (див. [verum.toml](/uk/docs/reference/verum-toml)).
- **`target/.verum-cache/core/`** — кеш попередньо скомпільованої стандартної бібліотеки core.
- **`target/.verum-check-cache/v1.bin`** — кеш інкрементальної перевірки типів.
- **`target/aot-object-cache/`** — кеш об'єктних файлів AOT.
- **`target/.verum_cache/closure-hashes/`** — кеш верифікації хешів замикань.
- **`.verum/verify-cache`** — постійний кеш SMT-верифікації.

## Див. також {#see-also}

- **[Система збирання](/uk/docs/tooling/build-system)** — як виклики
  потрапляють у конвеєр.
- **[Пакети cog](/uk/docs/tooling/cog-packages)** — процеси роботи з
  `verum package`.
- **[Довідник → Команди CLI](/uk/docs/reference/cli-commands)** — повний
  довідник за кожною командою з усіма прапорцями.
