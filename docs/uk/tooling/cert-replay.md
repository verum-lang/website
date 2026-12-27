---
sidebar_position: 20
title: "Інспекція сертифікатів SMT"
description: "Документація Verum: інспекція сертифікатів SMT — формати, конвеєр структурного відтворення, бекенди, схема JSON та межі авторитетності."
locale: "uk"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/uk/docs/tooling/cert-replay"
---

# `verum cert-replay` — інспекція сертифікатів SMT {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` інспектує конверти сертифікатів SMT (`SmtCertificate`),
запускає вбудований структурний перевіряч Verum (`kernel_only`) і збирає
вердикти відтворення за кожним бекендом серед розпізнаних слотів верифікатора.

Адаптер `kernel_only` перевіряє цілісність вмісту (BLAKE3 `body_hash`),
належність до теорії SMT-LIB, форматне розкладання кроків та належність імен
правил до канонічного реєстру правил. Він **не** перевіряє логічну
коректність кожного кроку виведення від засновків до висновку. Тому його
успішним результатом є `StructuralOnly`, і ніколи — `Accepted`.

Сертифікат може містити хибний висновок у парі зі щойно обчисленим, точним
хешем BLAKE3. Так само розпізнавання імені правила на кшталт `refl` не
доводить, що два терми у висновку цього кроку рівні. Перевірка цілісності та
покриття імен правил — це корисна діагностика для виявлення пошкодженого
або некоректного виводу розв'язувача, але жодне з них не вилучає SMT-розв'язувач
із довіреної обчислювальної бази.

Для нативних термів доведення, які перевіряються на відповідність точним
твердженням довіреними нативними перевірячами Verum, використовуйте
[відтворення нативних доведень](./native-proof-replay.md).

## Швидкий старт {#quick-start}

Змоделюйте вердикт конверта `StructuralOnly` проти `Rejected`, який повертає `verum cert-replay` перед викликом зовнішніх бекендів відтворення:

```verum
type ReplayStatus is StructuralOnly | Accepted | Rejected(Text);

type CertificateEnvelope is {
    format: Text,
    theory: Text,
    conclusion: Text,
    body_hash_hex: Text,
};

fn inspect_structural(env: &CertificateEnvelope) -> ReplayStatus {
    if env.body_hash_hex.len() != 64 {
        return ReplayStatus.Rejected("invalid BLAKE3 hex digest length");
    }
    if env.conclusion.is_empty() {
        return ReplayStatus.Rejected("empty conclusion");
    }
    ReplayStatus.StructuralOnly
}

fn main() {
    let env = CertificateEnvelope {
        format: "alethe",
        theory: "QF_LIA",
        conclusion: "(= (+ x 0) x)",
        body_hash_hex: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    };
    let status = inspect_structural(&env);
    assert(status is ReplayStatus.StructuralOnly);
    print(f"cert-replay format={env.format} theory={env.theory} status=StructuralOnly");
}
```

## Довідник підкоманд {#subcommand-reference}

```bash
verum cert-replay replay      --backend <BACKEND> \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--output plain|json|markdown]

verum cert-replay cross-check [--backend <BACKEND>]... \
                              [--cert <FILE> | --format <FMT> --theory <TH> --conclusion <C> --body <BODY>] \
                              [--require-consensus] \
                              [--output plain|json|markdown]

verum cert-replay formats     [--output plain|json|markdown]
verum cert-replay backends    [--output plain|json|markdown]
```

### Режими введення (`--cert` проти вбудованих прапорців) {#input-modes-cert-vs-inline-flags}

Обидві команди — `replay` і `cross-check` — приймають сертифікат одним із
двох взаємовиключних способів:

- **Файлове введення (`--cert <FILE>`)**: читає серіалізований у JSON
  `SmtCertificate` з диска і звіряє збережене значення `body_hash` із
  дайджестом BLAKE3 від `body`. Рекомендовано для збережених сертифікатів та
  виявлення втручання.
- **Вбудоване введення (`--format`, `--theory`, `--conclusion`, `--body`)**:
  конструює `SmtCertificate` у пам'яті та автоматично обчислює `body_hash` із
  `--body`. Усі чотири прапорці — `--format`, `--theory`, `--conclusion` і
  `--body` — мають бути передані та непорожні.

Коли передано `--cert`, вбудовані прапорці ігноруються.

### Загальні параметри {#common-options}

| Прапорець | Типово | Значення |
| --- | --- | --- |
| `--backend <BACKEND>` | *(обов'язковий для `replay`; необов'язковий і повторюваний для `cross-check`)* | Слот бекенду для виклику. У `cross-check` пропуск `--backend` запускає всі зовнішні слоти бекендів разом із завжди активним базовим `kernel_only`. |
| `--cert <FILE>` | — | Шлях до JSON-файлу `SmtCertificate` (наприклад, `proof.cert.json`). |
| `--format <FMT>` | `""` | Вбудований тег формату сертифіката (обов'язковий, якщо `--cert` пропущено). |
| `--theory <TH>` | `""` | Вбудована назва теорії SMT-LIB (обов'язкова, якщо `--cert` пропущено). |
| `--conclusion <C>` | `""` | Вбудований рядок висновку у формі теореми (обов'язковий, якщо `--cert` пропущено). |
| `--body <BODY>` | `""` | Вбудований сирий текст тіла сертифіката (обов'язковий, якщо `--cert` пропущено). |
| `--require-consensus` | `false` | У `cross-check` додатково вимагає, щоб кожен бекенд без статусу `ToolMissing` повернув `Accepted`. |
| `--output <FMT>` | `plain` | Формат звіту: `plain`, `json` або `markdown`. |

## JSON-схема сертифіката (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Файли, передані через `--cert`, десеріалізуються безпосередньо в
`verum_verification::cert_replay::SmtCertificate`:

| Поле | Тип | Обов'язкове | Опис |
| --- | --- | --- | --- |
| `format` | string | так | Канонічний ідентифікатор формату в `snake_case` (див. `verum cert-replay formats`). |
| `theory` | string | так | Оголошений тег теорії SMT-LIB (перевіряється за 20-елементним білим списком `KNOWN_THEORIES`). |
| `conclusion` | string | так | Висновок у формі теореми, заявлений сертифікатом (має бути непорожнім). |
| `body` | string | так | Сирі дані сліду доведення у специфічному форматі (має бути непорожнім). |
| `body_hash` | string | так | Дайджест BLAKE3 від `body` із 64 шістнадцяткових символів у нижньому регістрі. Перевіряється `kernel_only` для виявлення змін після створення. |
| `source_solver` | string \| `null` | ні | Необов'язковий рядок походження довільної форми, що ідентифікує вихідну збірку верифікатора. |

Приклад `proof.cert.json` у незалежному від бекенду форматі
`verum_canonical`:

```json
{
  "format": "verum_canonical",
  "theory": "QF_LIA",
  "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
  "body": "step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)",
  "body_hash": "<64-hex-char blake3 digest of body>",
  "source_solver": "verum-smt"
}
```

## Підтримувані формати сертифікатів (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` перелічує **6** форматів сертифікатів, які
розпізнає структурний декомпозитор: чотири незалежні від бекенду або
міжсолверні формати слідів плюс два нативні формати доведень для основного та
вторинного бекендів SMT.

| Формат / псевдонім | Синтаксис сліду, що розбирається `decompose_cert` | Синтаксис коментарів |
| --- | --- | --- |
| `verum_canonical` (псевдоніми: `canonical`, `verum`) | Порядковий: `step <id> <rule> [<premise>...] : <conclusion>` | `;` до кінця рядка |
| `alethe` | Дужкові форми: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` до кінця рядка |
| `lfsc_pattern` (псевдонім: `lfsc`) | Вкладені S-вирази, атоми голів списків яких розв'язуються в канонічному реєстрі правил | `;` до кінця рядка |
| `open_smt` (псевдоніми: `opensmt`, `opensmt2`) | Порядковий: `<id> := <rule> [<premise>...] : <conclusion>` | `;` до кінця рядка |
| `mathsat` (псевдонім: `mathsat5`) | Порядковий: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` до кінця рядка |
| Нативний формат доведень основного розв'язувача | Дерево вкладених S-виразів `(rule_name <subproof>* <conclusion>)` із обходом у глибину | `;` до кінця рядка |

Виконайте `verum cert-replay formats --output json`, щоб оглянути точні 6
ідентифікаторів форматів, зареєстрованих у вашій збірці інструментарію:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Наявність формату в списку означає, що структурний декомпозитор може розібрати
синтаксис його кроків і перевірити імена правил — це **не** означає підтримку
семантичного відтворення виведень.

## Розпізнавані бекенди відтворення (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` перелічує **6** розпізнаваних слотів бекендів:

- **`kernel_only`** (псевдонім: `kernel`, `is_intrinsic: true`): вбудований у
  Verum базовий рівень структурної інспекції. Завжди виконується першим як у
  `replay`, так і в `cross-check`. Повертає `StructuralOnly` або `Rejected`
  (ніколи `Accepted`).
- **Слоти зовнішніх адаптерів** (`is_intrinsic: false`): `verit`, `open_smt`
  (псевдоніми: `opensmt`, `opensmt2`), `mathsat` (псевдонім: `mathsat5`), а
  також слоти основного та вторинного SMT-розв'язувачів, які виводить команда
  `verum cert-replay backends`.

:::warning{title="Зовнішні адаптери відтворення виведень не реалізовані"}
Вибір будь-якого зовнішнього бекенду дає `ReplayVerdict::Error` із
повідомленням `certificate inference replay adapter for <backend> is not implemented`.
Встановлення виконуваного файлу розв'язувача в `PATH` **не** реалізує адаптер.
Тестові двійники (`MockReplayEngine`) існують лише в модульних тестах крейту і
не можуть бути вибрані через CLI.
:::

Приклад структури `verum cert-replay backends --output json`:

```json
{
  "schema_version": 1,
  "count": 6,
  "backends": [
    { "name": "kernel_only", "is_intrinsic": true },
    { "name": "<external-slot>", "is_intrinsic": false }
  ]
}
```

## Етапи структурної інспекції та діагностика `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Кожен запуск `replay` і `cross-check` спочатку виконує `KernelOnlyReplayEngine`
крізь шість послідовних перевірок. Провал на будь-якій перевірці повертає
`ReplayVerdict::Rejected` зі специфічним для етапу полем `reason`:

| Етап | Виконувана перевірка | Причина відхилення (`reason`) |
| --- | --- | --- |
| 1. Наявність тіла | `body` непорожній | `empty body` |
| 2. Наявність висновку | `conclusion` непорожній | `empty conclusion` |
| 3. Білий список теорій | `theory` входить до `KNOWN_THEORIES` (20 логік SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Цілісність BLAKE3 | Повторно обчислений hex-дайджест BLAKE3 від `body` дорівнює `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Розкладання кроків | `decompose_cert` розбирає `body` для `format` в один або кілька записів `InferenceStep` | `cert body malformed (line N): <detail>` або `cert body decomposed to zero steps` |
| 6. Реєстр імен правил | Кожне поле `rule` кроку відображається в запис у `KERNEL_RULE_REGISTRY` (пропозиційна логіка/резолюція, де Морган/ITE/XOR, рівність, modus ponens/припущення, квантори/зв'язувачі, лінійна/нелінійна арифметика, масиви, переписування, означення та маркери закриття) | `rules not in canonical kernel-rule registry: <sorted list>` |

Коли всі шість перевірок успішні, `kernel_only` видає `StructuralOnly` із
полем `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Розібрані приклади {#worked-examples}

### Вбудована структурна інспекція (звичайний текст) {#inline-structural-inspection-plain-text}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "(>= x 0) -> (>= (+ x 1) 1)" \
    --body $'step s1 assume : (>= x 0)\nstep s2 la_generic s1 : (>= (+ x 1) 1)'
Certificate replay
  format       : verum_canonical
  theory       : QF_LIA
  conclusion   : (>= x 0) -> (>= (+ x 1) 1)
  body_hash    : <64-hex-char blake3 digest>

Kernel-only check (always runs):
  — structural inspection only; inference validity not checked
```

Команда друкує повний звіт і завершується з ненульовим кодом, оскільки
сама лише структурна інспекція не встановлює авторитетності доведення.

### Звіт JSON (`--output json`) {#json-report-output-json}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "x == x" \
    --body "step s1 refl : x == x" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": {
    "format": "verum_canonical",
    "theory": "QF_LIA",
    "conclusion": "x == x",
    "body": "step s1 refl : x == x",
    "body_hash": "<64-hex-char blake3 digest>",
    "source_solver": null
  },
  "kernel_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  },
  "backend_verdict": {
    "kind": "StructuralOnly",
    "backend": "kernel_only",
    "elapsed_ms": 0,
    "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=1, all rules registered"
  }
}
```

### Звіт Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Відхилений сертифікат (незареєстроване правило) {#rejected-certificate-unregistered-rule}

```bash
$ verum cert-replay replay \
    --backend kernel_only \
    --format verum_canonical \
    --theory QF_LIA \
    --conclusion "false" \
    --body "step s1 invented_rule : false" \
    --output json
```

```json
{
  "schema_version": 1,
  "certificate": { "...": "..." },
  "kernel_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  },
  "backend_verdict": {
    "kind": "Rejected",
    "backend": "kernel_only",
    "reason": "rules not in canonical kernel-rule registry: invented_rule"
  }
}
```

### Звіт перехресної перевірки (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

```bash
$ verum cert-replay cross-check \
    --backend verit \
    --backend open_smt \
    --cert proof.cert.json \
    --output json
```

```json
{
  "schema_version": 1,
  "verdict": {
    "cert_format": "verum_canonical",
    "conclusion": "(>= x 0) -> (>= (+ x 1) 1)",
    "per_backend": [
      {
        "kind": "StructuralOnly",
        "backend": "kernel_only",
        "elapsed_ms": 0,
        "detail": "structural OK: format=verum_canonical, theory=QF_LIA, steps=2, all rules registered"
      },
      {
        "kind": "Error",
        "backend": "verit",
        "message": "certificate inference replay adapter for verit is not implemented"
      },
      {
        "kind": "Error",
        "backend": "open_smt",
        "message": "certificate inference replay adapter for open_smt is not implemented"
      }
    ]
  },
  "accept_count": 0,
  "reject_count": 0,
  "missing_count": 0,
  "all_available_accept": false
}
```

## Авторитетність результату та статус виходу {#result-authority-and-exit-status}

| Результат | Значення | Чи встановлює авторитетність доведення? |
| --- | --- | --- |
| `StructuralOnly` | Цілісність, теорію, синтаксис та імена правил проінспектовано; логічну коректність виведення не перевірено. | Ні |
| `Accepted` | Обраний адаптер повторно перевірив кроки доведення й прийняв сертифікат (потребує реалізованого адаптера відтворення виведень із явною межею довіри). | Залежить від адаптера |
| `Rejected` | Інспекція або відтворення відхилили артефакт; перевірте `reason`, щоб визначити етап відмови. | Ні |
| `ToolMissing` | Запитаний зовнішній виконуваний файл відтворення відсутній у `PATH`. | Ні |
| `Error` | Адаптер відтворення не реалізований або зазнав внутрішньої/транспортної помилки. | Ні |

### Контракт кодів виходу {#exit-code-contract}

- `verum cert-replay formats` і `verum cert-replay backends` завершуються з кодом
  `0`, коли параметр `--output` коректний.
- `verum cert-replay replay` і `verum cert-replay cross-check` завжди друкують
  свій звіт (`plain`, `json` або `markdown`) перед поверненням статусу. Обидві
  команди повертають **ненульовий** код виходу щоразу, коли відсутня
  авторитетність доведення — включно з випадками, коли `kernel_only` повертає
  `StructuralOnly`, коли зовнішній бекенд повертає `Error` чи `ToolMissing`
  або коли `cross-check` запущено без `--require-consensus`. Вилучення
  `--require-consensus` ніколи не перетворює структурну інспекцію або відсутні
  адаптери на успішний код виходу.

Сертифікація нативної теореми вимагає коректно сформованого твердження, терма
доведення, перевіреного відносно нього, явних припущень і точної елаборації з
вихідного коду. Міжформатна сертифікація додатково вимагає трансляції зі
збереженням твердження та перевірки системою призначення. Ані ім'я файлу
сертифіката, ані успішна структурна інспекція не виконують цих зобов'язань.

## Контракт валідації {#validation-contract}

| Правило | Помилка |
| --- | --- |
| `--output` не `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Невідомий `--format` | Помилка недійсного аргументу з переліком розпізнаваних назв і псевдонімів форматів |
| Невідомий `--backend` | Помилка недійсного аргументу з переліком розпізнаваних назв бекендів |
| Порожній вбудований `--theory`, `--conclusion` або `--body` | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Файл `--cert` нечитабельний або містить некоректний JSON | Помилка I/O або `cert file <path> must be valid SmtCertificate JSON: ...` |

## Дивіться також {#see-also}

- **[Відтворення нативних доведень](./native-proof-replay.md)** — перевірені
  ядром нативні судження (`verum-native/1`) і носії доведень із вихідного коду.
- **[Верифікація → експорт доведень](../verification/proof-export.md)** —
  таблиця розрізнення артефактів і поточні межі експорту.
- **[Верифікація → довірене ядро](../verification/trusted-kernel.md)** —
  переносний нативний `proof_checker` і довірена обчислювальна база.
- **[Довідник CLI](./cli.md#smt-certificate-replay)** — стислий огляд
  верхньорівневого CLI.
