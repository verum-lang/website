---
sidebar_position: 7
title: Розширення для VS Code
description: Підтримка мови Verum у Visual Studio Code — синтаксис, LSP, вбудовані підказки (inlay hints), налагоджувач, панель профілювання.
locale: "uk"
canonicalId: "tooling/vscode-extension"
canonicalSha256: "47b634f3baa6017c"
slug: "/uk/docs/tooling/vscode-extension"
---

# Розширення для VS Code {#vs-code-extension}

Розширення **Verum for VS Code** є основною інтеграцією Verum з IDE.
Воно являє собою тонку обгортку для VS Code над `verum lsp` і
`verum dap` — усю основну роботу (розбір, перевірку типів, валідацію
уточнень, CBGR-аналіз, верифікацію на основі SMT) виконує виконуваний
файл `verum`. Розширення забезпечує інтерфейс редактора:
підсвічування, сніпети, команди, вбудовані підказки (inlay hints), дії з кодом (code actions),
панель профілювання та інтеграцію з налагоджувачем.

## Встановлення {#install}

### З Marketplace {#from-the-marketplace}

Установіть [Verum for VS Code](https://marketplace.visualstudio.com/items?itemName=MaximSereda.verum-vscode) з Marketplace або виконайте команду в терміналі. Потрібна версія VS Code 1.150 або новіша.

```bash
code --install-extension MaximSereda.verum-vscode
```

### З файлу `.vsix` {#from-a-vsix-file}

У розділі «Розширення» відкрийте меню **…**, виберіть «Інсталювати з VSIX…» і вкажіть завантажений файл `verum-vscode-<version>.vsix`.

Для роботи розширення виконуваний файл `verum` має бути у `$PATH` (або вкажіть
абсолютний шлях у `verum.lsp.serverPath`). Встановіть інструментарій
згідно з інструкцією [Встановлення](/uk/docs/getting-started/installation).

## Що входить до складу {#what-ships-inside}

| Компонент | Призначення | На базі |
|-----------|-------------|---------|
| **Граматика TextMate** | Автономне підсвічування синтаксису з повним охопленням [специфікації EBNF](../reference/grammar-ebnf.md) — ключові слова, предикати уточнень, сирі багаторядкові рядки, теговані літерали, `@attribute(args)`. | `syntaxes/verum.tmLanguage.json` |
| **Семантичне підсвічування** | Доповнення на базі LSP поверх TextMate: типи-уточнення vs звичайні типи, рівні CBGR-посилань, ідентифікатори доведень, постачальники / споживачі контекстів. | `verum lsp` → `textDocument/semanticTokens` |
| **Сніпети** | Шаблони за префіксами для `type is`, `is protocol { }`, `implement for`, `mount`, `fn-verify-formal`, `nursery`, `select`, форм уточнень, тегованих літералів, блоків доведень. | `snippets/verum.json` |
| **Діагностика** | Версіонована діагностика компілятора для відкритих буферів; явні результати уточнень під курсором мають окремий статус доведення. | `verum lsp` → `textDocument/publishDiagnostics` |
| **Дії з кодом (Code actions)** | Підвищення `&T` → `&checked T`, вставка резервної перевірки під час виконання, послаблення уточнення, перетворення на сигма-тип. | `textDocument/codeAction` |
| **Вбудовані підказки (Inlay hints)** | Виведені типи-уточнення, виведені узагальнені параметри, підказки рівнів CBGR. | `textDocument/inlayHint` |
| **Панель профілювання** | Webview із метриками верифікації / CBGR / компіляції та навігацією по гарячих точках. | власний запит `verum/getProfile` |
| **Адаптер налагодження** | Запуск / покрокове виконання / точки зупинки через `verum dap` за протоколом DAP поверх stdio. | `verum dap --transport stdio` |
| **Постачальник завдань (Task provider)** | `build` / `run` / `test` / `check`, прив'язані до `verum` із зіставленням помилок `$verum`. | VS Code task API |
| **Посилання в терміналі** | `file.vr:42:10` у будь-якому терміналі стає клікабельним посиланням. | VS Code terminal-link API |

## Активація {#activation}

Розширення активується в будь-якому з таких випадків:

- Відкриття файлу `.vr` (`onLanguage:verum`).
- Відкриття робочої області, що містить `verum.toml` або будь-який файл `.vr`.
- Запуск сесії налагодження з `type: verum`.

Під час активації розширення запускає:

```
${verum.lsp.serverPath} lsp --transport stdio
```

і підтримує роботу клієнта протягом усього часу життя вікна. Перший
відкритий `.vr`-файл аналізується як модуль. Подальші редагування запускають версіонований
аналіз; імпортовані типи та контракти всього проєкту потребують повної перевірки проєкту.

## Дослідження архітектури {#explore-architecture}

Відкрийте **Verum: Show Architecture**, щоб оглянути оголошення активного файлу,
явні вимоги контекстів, імпорти та діагностику. Дерево використовує ту саму
відповідь `verum/documentSnapshot`, що й [Studio](./studio.md), без жодного другого парсера
в розширенні. Вибір елемента здійснює перехід до його діапазону в початковому коді.

Знімок має відповідати URI, версії та гешу коду відкритого буфера. Редагування,
закриття або перемикання документів очищає застарілі записи; запізнілі відповіді не можуть
їх відновити. Це подання рівня початкового коду для принципу «Архітектура як тип» (Architecture as Type), а не доведення
поведінки під час виконання чи повний міжмодульний аналіз. Оновлюйте виконуваний файл `verum`
разом із розширенням, щоб забезпечити роботу цього протоколу.

Дії з уточненням під курсором є явними й потребують збереженого коду. Результати та
запропоновані редагування перевіряються на відповідність ревізії документа перед відображенням або
застосуванням. Чотири можливі результати валідації: **valid**, **invalid**, **unknown**
та **not applicable**; порожній список діагностик ніколи не позначається як верифікований.
Точну межу див. у розділі [результати верифікації](./lsp.md#analysis-revisions-and-verification-outcomes).

## Команди {#commands}

Усі команди розміщено в категорії **`Verum`** (Ctrl/Cmd-Shift-P):

| Команда | Типова комбінація клавіш | Дія |
|---------|--------------------------|-----|
| `Verum: Run Current File` | `Cmd+Shift+R` | Виконує `verum run <file>` у терміналі редактора. |
| `Verum: Run Test` | — | Виконує `verum test <file> --filter <fn>` під курсором. |
| `Verum: Verify Function Contracts` | — | Верифікація контрактів на рівні всієї функції не надається мовним сервером; використовуйте процес доведення в компіляторі. |
| `Verum: Show Escape Analysis` | — | Показує звіт аналізу втечі (escape analysis) CBGR для сигіла `&` під курсором. Перенаправляє до `editor.action.showHover`; спливаюча підказка (hover) уже містить структурований markdown (рівень, змінність, вердикт щодо втечі, можливість підвищення). Породжується дією з кодом LSP `"View escape analysis details"`. |
| `Verum: Promote to &checked Reference` | `Cmd+Alt+C` | Запитує в сервера підвищення `&T` → `&checked T` із коментарем-доведенням. |
| `Verum: Add Runtime Check (Result<T, E>)` | — | Обгортає у резервну перевірку під час виконання, коли аналіз втечі (escape analysis) зазнає невдачі. |
| `Verum: Infer Refinement Type` | `Cmd+Alt+R` | Запитує в сервера пропозицію уточнення для символу під курсором. |
| `Verum: Validate Refinement at Cursor` | `Cmd+Alt+V` | Одноразова SMT-валідація уточнення під курсором. |
| `Verum: Profile Current File` | — | Запускає профілювання; результати заповнюють панель. |
| `Verum: Open Profile Dashboard` | — | Фокусує webview на панелі провідника. |
| `Verum: Restart Language Server` | — | Завершує та повторно запускає `verum lsp`. |
| `Verum: Show Language Server Status` | — | Поточний стан і кількість аварійних завершень. |
| `Verum: Format Document` | `Cmd+Shift+F` | Делегує форматувальнику LSP. |

Підтримувані методи JSON-RPC `verum/*`, що забезпечують інспекцію мови, є спільними зі Studio;
сервер маршрутизує їх через
`LspService.build(...).custom_method(...)`. Шар SMT ізольований за
виділеним потоком ОС `verum-smt-worker`, завдяки чому футури (futures) обробників мають тип
`Send` — повний шлях виклику див. у
[LSP → Власні методи JSON-RPC `verum/*` — архітектура](/uk/docs/tooling/lsp#custom-verum-json-rpc-methods-architecture).

## Налаштування {#configuration}

Розширення зчитує параметри у просторі `verum.*`. Типові значення відповідають
рекомендаціям у [CLI](/uk/docs/tooling/cli) та
[LSP](/uk/docs/tooling/lsp).

### LSP {#lsp}

| Параметр | Типово | Призначення |
|----------|--------|-------------|
| `verum.lsp.enable` | `true` | Головний вимикач. |
| `verum.lsp.serverPath` | `"verum"` | Шлях до виконуваного файлу `verum`. |
| `verum.lsp.validationMode` | `"quick"` | `quick` (ліміт 100 мс) / `thorough` (1 с) / `complete` (налаштований таймаут). |
| `verum.lsp.enableRefinementValidation` | `true` | Увімкнути явну валідацію уточнень під курсором; стандартна діагностика компілятора залишається незалежною. |
| `verum.lsp.showCounterexamples` | `true` | Додавати конкретні значення-свідки до помилок уточнень. |
| `verum.lsp.showInlayHints` | `true` | Вбудоване відображення виведених типів і рівнів CBGR. |
| `verum.lsp.diagnosticDelay` | `200` мс | Затримка (debounce) для оновлення подання архітектури після редагування. |
| `verum.lsp.verificationEngine` | `"auto"` | Незалежний від розв'язувача режим верифікації (`auto` / `fast` / `balanced` / `thorough` / `disabled`). Базові рушії верифікації є внутрішніми компонентами компілятора. |
| `verum.lsp.verificationTimeout` | `50` мс | Таймаут верифікації на одне зобов'язання для живої валідації під курсором (таймаут під час збірки задається окремо; див. `verum.toml [verify] solver_timeout_ms`). |
| `verum.lsp.cacheValidationResults` | `true` | Кешувати результати під курсором за вмістом коду, позицією, режимом і конфігурацією. |
| `verum.lsp.cacheTtlSeconds` | `300` | TTL запису в кеші. Сервер динамічно оновлює місткість/TTL при `workspace/didChangeConfiguration` — без перезапуску. |
| `verum.lsp.cacheMaxEntries` | `1000` | Місткість кешу. При зменшенні найстаріші записи витісняються. |
| `verum.lsp.maxCounterexampleTraces` | `5` | Макс. кількість кроків траси виконання, що додаються до контрприкладу. |
| `verum.lsp.trace.server` | `"off"` | `messages` / `verbose` виводить трафік LSP до каналу виведення (output channel). |

### CBGR {#cbgr}

| Параметр | Типово | Призначення |
|----------|--------|-------------|
| `verum.cbgr.enableProfiling` | `false` | Увімкнути профілювання кожного розіменування CBGR (ціль `< 15` нс на перевірку). |
| `verum.cbgr.showOptimizationHints` | `false` | Додаткові вбудовані підказки (inlay hints) на кожному посиланні `&` — компактні мітки (`0ns` для придатних до підвищення, `~1.5ns` для CBGR Рівня 0, нічого для `&checked` / `&unsafe`). Пропускається в позиціях типів (`fn f(p: &T)`). Типово вимкнено; спливаюча підказка (hover) уже показує цю інформацію за запитом. |

### Верифікація {#verification}

| Параметр | Типово | Призначення |
|----------|--------|-------------|
| `verum.verification.showCostWarnings` | `true` | Попереджати, коли одне зобов'язання перевищує поріг повільної верифікації. |
| `verum.verification.slowThresholdMs` | `5000` | Поріг повільної верифікації. |

### Інтеграція лінтингу та форматування {#lint-and-formatting-integration}

| Параметр | Типово | Призначення |
|----------|--------|-------------|
| `verum.lint.enabled` | `true` | Запускати `verum lint` під час публікації діагностики для збережених буферів. |
| `verum.lint.profile` | `null` | Необов'язковий параметр `--profile NAME`, що передається до `verum lint`. |
| `verum.lint.binary` | `null` | Шлях до виконуваного файлу `verum` для лінтингу (`null` шукає в `PATH`). |
| `verum.fmt.enabled` | `true` | Використовувати `verum fmt` як джерело істини для `textDocument/formatting` (`false` повертається до вбудованого у LSP форматувальника). |
| `verum.fmt.binary` | `null` | Шлях до виконуваного файлу `verum` для форматування (`null` шукає в `PATH`). |

### Code lens / форматування / налагодження {#code-lens-formatting-debug}

| Параметр | Типово | Призначення |
|----------|--------|-------------|
| `verum.codeLens.enable` | `true` | Увімкнути/вимкнути всі лінзи коду (code lenses). |
| `verum.codeLens.showRunButton` | `true` | "▶ Run" над `fn main`. |
| `verum.codeLens.showTestButton` | `true` | "▶ Test" над `@test fn`. |
| `verum.codeLens.showReferences` | `true` | Лічильник посилань над кожним символом верхнього рівня. |
| `verum.formatting.enable` | `true` | Форматувати при збереженні. |
| `verum.semanticHighlighting.enable` | `true` | Використовувати семантичні токени LSP поверх TextMate. |
| `verum.debug.defaultTier` | `"interpreter"` | `interpreter` (VBC, повна підтримка покрокового виконання/точок зупинки) або `aot` (LLVM, обмежена). |
| `verum.debug.dapServerPath` | `""` | Перевизначити шлях до сервера DAP; порожнє значення повертається до `verum.lsp.serverPath`. |

Зміни налаштувань передаються на льоту через
`workspace/didChangeConfiguration` — перезапуск не потрібен для жодного з
них.

## Модель підсвічування синтаксису {#syntax-highlighting-model}

Граматика **керована специфікацією**: кожне ключове слово, форма літералу та
конструкція атрибута в [специфікації EBNF](../reference/grammar-ebnf.md)
має відповідний шаблон TextMate. Ключові моменти:

- **Ключові слова**. Усі чотири рівні — зарезервовані (`let` / `fn` / `is`),
  базові (`type` / `where` / `using`), керування потоком, асинхронність, доведення —
  розпізнаються вичерпно. Конструкції в стилі Rust (`struct` / `enum` / `trait` /
  `impl` / `ref` / `move` / `drop`) **не** є синтаксисом Verum і не
  підсвічуються.
- **Рядки**. Потрійні лапки `"""..."""` (завжди сирі, завжди
  багаторядкові), байтові рядки `b"..."`, інтерпольовані `f"..."` /
  `f"""..."""` (зі скоупом специфікатора формату `{expr:format}` усередині),
  символьні літерали `'x'`.
- **Теговані літерали**. `sql#"""..."""` і ~40 споріднених тегів формату
  (`json`, `json5`, `yaml`, `toml`, `xml`, `html`, `csv`,
  `rx`, `url`, `d`, `dur`, `ip`, `b64`, `hex`, `sh`, `css`, `lua`,
  `asm`, …) зі вбудованими скоупами відповідних мов там, де це
  доречно, плюс інтерполяція `${expr}`.
- **Предикати уточнень**. Форма `{ self > 0 && self <= 100 }`
  після посилання на тип визначається евристично та
  отримує скоуп `meta.refinement.verum`, де `self` підсвічується як
  змінна мови.
- **Атрибути**. `@derive(A, B)` підсвічує кожен аргумент виведення;
  `@verify(formal)` перевіряє відповідність 13 стратегіям у
  граматиці; `@name(args)` отримує загальні скоупи параметрів/значень.
- **Без `#[...]`**. Verum використовує виключно `@`; у мові немає
  хеш-атрибутів у стилі Rust.
- **Без макросів `name!`**. У Verum немає синтаксису макросів зі знаком оклику —
  усі конструкції часу компіляції використовують `@` (`@derive`, `@const`,
  `@cfg`, `@sql_query`, користувацькі `@my_macro`).

## Шпаргалка зі сніпетів {#snippets-cheatsheet}

Найпоширеніші префікси:

| Префікс | Розгортається в |
|---------|-----------------|
| `fn` | Оголошення функції |
| `fn-verify-formal` | `@verify(formal) fn ... requires ... ensures ...` |
| `fn-throws` | Функція з типізованою межею помилок |
| `fn-using` | Функція з клаузою `using [Context]` |
| `type` | Псевдонім типу |
| `type-refined` | Тип-уточнення (`Int { self > 0 }`) |
| `type-record` / `type-variant` | Тип-запис / сумарний тип |
| `type-newtype` | Непрозора обгортка (`type X is (Int);`) |
| `protocol` | `type X is protocol { ... }` |
| `impl` / `impl-generic` / `impl-where` | Форми `implement [Proto] for Type` |
| `mount` / `mount-items` / `mount-as` / `mount-glob` | Імпорти модулів |
| `match-maybe` / `match-result` | Зіставлення зі зразком для `Maybe<T>` / `Result<T, E>` |
| `try` / `try-finally` / `try-full` | Блоки обробки помилок |
| `defer` / `errdefer` | Очищення в межах області видимості |
| `async-fn` / `spawn` / `nursery` / `select` | Асинхронність / структурована конкурентність |
| `ref-checked` / `ref-unsafe` | Сигіли рівнів CBGR |
| `theorem` / `lemma` / `proof` / `calc` / `forall` / `exists` | Конструкції доведень |
| `sql` / `rx` / `json` / `html` / `url` / `date` | Шаблони тегованих літералів |
| `fstring` / `fstring-multi` / `raw-string` | Форми рядкових літералів |

## Налагодження {#debugging}

Розширення постачає тип конфігурації налагодження VS Code `verum`.
Натисніть F5 у будь-якому файлі `.vr`, щоб запустити типову конфігурацію:

```jsonc
{
  "type": "verum",
  "request": "launch",
  "name": "Debug Verum Program",
  "program": "${file}",
  "stopOnEntry": false,
  "tier": "interpreter"
}
```

`tier: "interpreter"` виконує програму через інтерпретатор VBC
із повною підтримкою DAP (крок із заходом, крок із обходом, точки зупинки, інспекція
змінних). `tier: "aot"` виконує нативне компонування і надає скорочений
набір точок зупинки. Палітра початкової конфігурації пропонує три
шаблони: *Debug Current File*, *Debug with Arguments*, *Debug
(Stop on Entry)*.

## Завдання {#tasks}

Розширення реєструє тип завдання `verum`. У `.vscode/tasks.json`:

```jsonc
{
  "type": "verum",
  "task": "build",   // build | run | test | check
  "problemMatcher": ["$verum"]
}
```

Зіставляч помилок (problem matcher) `$verum` розбирає виведення формату `error[V####]: …` / `--> file.vr:L:C`
і відображає їх як діагностику на панелі Problems.

## Усунення несправностей {#troubleshooting}

### Рядок стану показує `Verum: Error` {#status-bar-shows-verum-error}

Сервер LSP не зміг запуститися. Перевірте канал виведення *Verum Language Server*,
щоб побачити фактичний stderr. Найімовірніші причини:

- `verum` відсутній у `$PATH` — виправте `verum.lsp.serverPath`.
- Версія `verum` занадто стара для граматики у вашому файлі — завантажте заново
  виконуваний файл із [GitHub Releases](https://github.com/verum-lang/verum/releases)
  і замініть `/usr/local/bin/verum`.
- Корпоративний VPN переписує сертифікати — не стосується справи; LSP використовує stdio.

### `verum.lsp.verificationEngine` зі значенням `fast` або `disabled` пропускає складні уточнення {#verum-lsp-verificationengine-set-to-fast-or-disabled-skips-complex-refinements}

Це очікувано — `fast` використовує зменшений бюджет верифікації для низької
інтерактивної затримки, тоді як `disabled` вимикає запити перевірки уточнень під
курсором (повертаючи `unknown`). Використовуйте `auto` або `balanced` для
повсякденної перевірки уточнень, або `thorough`, коли активно доводите складніші
зобов'язання. Див.
[Верифікація / Маршрутизація SMT](/uk/docs/verification/smt-routing).

### Зобов'язання `@verify(formal)` вичерпують таймаут під час набору тексту {#verify-formal-obligations-time-out-while-typing}

`verum.lsp.validationMode` типово має значення `quick` (бюджет ≤ 100 мс).
Для активних файлів, над доведенням яких ви зараз працюєте, перемкніться на `thorough` — цей режим
приймає верхню межу в 1 с і повторює спробу з іншою тактикою. Для повних
бюджетів розв'язувача виконуйте верифікацію під час збірки через `verum check`, а не
під час введення.

### "Cannot promote: escape analysis could not prove safety" {#cannot-promote-escape-analysis-could-not-prove-safety}

`Verum: Promote to &checked Reference` просить компілятор підвищити
CBGR-посилання до рівня без накладних витрат. Якщо аналіз втечі (escape analysis) не може
довести, що посилання є локальним для стека, підвищення відхиляється.
Натомість використовуйте `Verum: Add Runtime Check (Result<T, E>)`, яка обгортає
розіменування в результат, що може завершитися помилкою.

## Див. також {#see-also}

- **[LSP](/uk/docs/tooling/lsp)** — набір функцій рівня протоколу, який
  надає розширення.
- **[CLI](/uk/docs/tooling/cli)** — команди, що викликаються діями завдань /
  запуску / тестування / налагодження.
- **[Встановлення](/uk/docs/getting-started/installation)** — встановлення
  виконуваного файлу `verum`, яким керує розширення.
- **[Studio](/uk/docs/tooling/studio)** — графічне робоче середовище, що використовує спільну мовну службу.
