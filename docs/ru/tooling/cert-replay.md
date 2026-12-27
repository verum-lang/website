---
sidebar_position: 20
title: Инспекция SMT-сертификатов
description: "Документация Verum: инспекция SMT-сертификатов — форматы, конвейер структурного воспроизведения, бэкенды, схема JSON и границы полномочий."
locale: "ru"
canonicalId: "tooling/cert-replay"
canonicalSha256: "0fb3e89e3555fa2e"
slug: "/ru/docs/tooling/cert-replay"
---

# `verum cert-replay` — инспекция SMT-сертификатов {#verum-cert-replay-smt-certificate-inspection}

`verum cert-replay` инспектирует конверты SMT-сертификатов (`SmtCertificate`),
запускает встроенный структурный проверщик Verum (`kernel_only`) и собирает
вердикты воспроизведения по каждому бэкенду среди распознаваемых слотов
верификаторов.

Адаптер `kernel_only` проверяет целостность содержимого (`body_hash` на базе
BLAKE3), принадлежность к теории SMT-LIB, разложение шагов в соответствии с
форматом и наличие имён правил в каноническом реестре правил. Он **не**
верифицирует логическую валидность каждого шага вывода от его посылок к
заключению. Поэтому его успешным исходом является `StructuralOnly`, и никогда
— `Accepted`.

Сертификат может содержать ложное заключение в паре со свежевычисленным,
совпадающим хешем BLAKE3. Аналогично, распознавание имени правила вроде `refl`
не доказывает, что два терма в заключении этого шага равны. Проверка целостности
и покрытия имён правил полезна как диагностика для обнаружения повреждённого или
некорректного вывода решателя, но ни то ни другое не исключает SMT-решатель из
доверенной вычислительной базы (TCB).

Для нативных термов доказательств, проверяемых относительно точных утверждений
доверенными нативными проверщиками Verum, используйте
[воспроизведение нативных суждений](./native-proof-replay.md).

## Быстрый старт {#quick-start}

Смоделируйте вердикт конверта `StructuralOnly` против `Rejected`, возвращаемый `verum cert-replay`, перед вызовом внешних бэкендов воспроизведения:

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

## Справочник подкоманд {#subcommand-reference}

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

### Режимы ввода (`--cert` против встроенных флагов) {#input-modes-cert-vs-inline-flags}

Как `replay`, так и `cross-check` принимают сертификат одним из двух
взаимоисключающих способов:

- **Файловый ввод (`--cert <FILE>`)**: читает сериализованный в JSON
  `SmtCertificate` с диска и сверяет его сохранённый `body_hash` с дайджестом
  BLAKE3 поля `body`. Предпочтительный вариант для сохранённых сертификатов и
  обнаружения подмены.
- **Встроенный ввод (`--format`, `--theory`, `--conclusion`, `--body`)**:
  конструирует `SmtCertificate` в памяти и автоматически вычисляет `body_hash`
  из `--body`. Каждый из параметров `--format`, `--theory`, `--conclusion` и
  `--body` должен быть передан и непуст.

Когда передан `--cert`, встроенные флаги игнорируются.

### Общие параметры {#common-options}

| Флаг | По умолчанию | Назначение |
| --- | --- | --- |
| `--backend <BACKEND>` | *(обязателен в `replay`; опционален и повторяем в `cross-check`)* | Слот бэкенда для вызова. В `cross-check` отсутствие `--backend` запускает все внешние слоты бэкендов наряду с всегда активным базовым `kernel_only`. |
| `--cert <FILE>` | — | Путь к JSON-файлу `SmtCertificate` (например, `proof.cert.json`). |
| `--format <FMT>` | `""` | Тег формата сертификата для встроенного ввода (обязателен при отсутствии `--cert`). |
| `--theory <TH>` | `""` | Имя теории SMT-LIB для встроенного ввода (обязательно при отсутствии `--cert`). |
| `--conclusion <C>` | `""` | Строка заключения в форме теоремы для встроенного ввода (обязательна при отсутствии `--cert`). |
| `--body <BODY>` | `""` | Сырой текст тела сертификата для встроенного ввода (обязателен при отсутствии `--cert`). |
| `--require-consensus` | `false` | В `cross-check` дополнительно требует, чтобы каждый бэкенд со статусом, отличным от `ToolMissing`, вернул `Accepted`. |
| `--output <FMT>` | `plain` | Формат отчёта: `plain`, `json` или `markdown`. |

## JSON-схема сертификата (`proof.cert.json`) {#certificate-json-schema-proof-cert-json}

Файлы, передаваемые через `--cert`, десериализуются напрямую в
`verum_verification::cert_replay::SmtCertificate`:

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `format` | string | да | Канонический идентификатор формата в `snake_case` (см. `verum cert-replay formats`). |
| `theory` | string | да | Объявленный тег теории SMT-LIB (валидируется по белому списку `KNOWN_THEORIES` из 20 записей). |
| `conclusion` | string | да | Заключение в форме теоремы, заявляемое сертификатом (должно быть непустым). |
| `body` | string | да | Сырая полезная нагрузка трассы доказательства в синтаксисе конкретного формата (должна быть непустой). |
| `body_hash` | string | да | Шестнадцатеричный дайджест BLAKE3 в нижнем регистре (64 символа) для `body`. Проверяется `kernel_only` для обнаружения изменений после выпуска. |
| `source_solver` | string \| `null` | нет | Необязательная строка происхождения произвольной формы, указывающая исходную сборку верификатора. |

Пример `proof.cert.json` в не зависящем от бэкенда формате `verum_canonical`:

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

## Поддерживаемые форматы сертификатов (`verum cert-replay formats`) {#supported-certificate-formats-verum-cert-replay-formats}

`verum cert-replay formats` перечисляет **6** форматов сертификатов,
распознаваемых структурным декомпозитором: четыре нейтральных к бэкенду или
межрешательных формата трасс плюс два нативных формата доказательств для
первичного и вторичного бэкендов SMT.

| Формат / псевдоним | Синтаксис трассы, разбираемый `decompose_cert` | Синтаксис комментариев |
| --- | --- | --- |
| `verum_canonical` (псевдонимы: `canonical`, `verum`) | Построчный: `step <id> <rule> [<premise>...] : <conclusion>` | `;` до конца строки |
| `alethe` | Скобочные формы: `(assume <id> <expr>)`, `(step <id> (cl <conclusion>) :rule <rule> :premises (<p>*))`, `(anchor ...)` | `;` до конца строки |
| `lfsc_pattern` (псевдоним: `lfsc`) | Вложенные S-выражения, головные атомы списков которых разрешаются в каноническом реестре правил | `;` до конца строки |
| `open_smt` (псевдонимы: `opensmt`, `opensmt2`) | Построчный: `<id> := <rule> [<premise>...] : <conclusion>` | `;` до конца строки |
| `mathsat` (псевдоним: `mathsat5`) | Построчный: `<rule>(<id>; <p1>, <p2>, ...) -> <conclusion>` | `#` до конца строки |
| Нативный формат доказательств первичного решателя | Вложенное дерево S-выражений `(rule_name <subproof>* <conclusion>)`, обходимое в глубину | `;` до конца строки |

Выполните `verum cert-replay formats --output json`, чтобы посмотреть точные 6
идентификаторов форматов, зарегистрированных в вашей сборке инструментария:

```json
{
  "schema_version": 1,
  "count": 6,
  "formats": ["verum_canonical", "..."]
}
```

Присутствие формата в списке означает, что структурный декомпозитор умеет
разбирать синтаксис его шагов и проверять имена правил — оно **не** означает
семантическое воспроизведение выводов.

## Распознаваемые бэкенды воспроизведения (`verum cert-replay backends`) {#recognized-replay-backends-verum-cert-replay-backends}

`verum cert-replay backends` перечисляет **6** распознаваемых слотов бэкендов:

- **`kernel_only`** (псевдоним: `kernel`, `is_intrinsic: true`): встроенный в
  Verum базовый уровень структурной инспекции. Всегда запускается первым и в
  `replay`, и в `cross-check`. Возвращает `StructuralOnly` или `Rejected` (и
  никогда `Accepted`).
- **Слоты внешних адаптеров** (`is_intrinsic: false`): `verit`, `open_smt`
  (псевдонимы: `opensmt`, `opensmt2`), `mathsat` (псевдоним: `mathsat5`), а
  также слоты первичного и вторичного SMT-решателей, выводимые командой
  `verum cert-replay backends`.

:::warning{title="Внешние адаптеры воспроизведения выводов не реализованы"}
Выбор любого внешнего бэкенда выдаёт `ReplayVerdict::Error` с сообщением
`certificate inference replay adapter for <backend> is not implemented`.
Установка исполняемого файла решателя в `PATH` **не** реализует адаптер.
Тестовые дублёры (`MockReplayEngine`) существуют только в модульных тестах
крейта и не могут быть выбраны через CLI.
:::

Пример структуры вывода `verum cert-replay backends --output json`:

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

## Этапы структурной инспекции и диагностики `Rejected` {#structural-inspection-stages-and-rejected-diagnostics}

Каждый запуск `replay` и `cross-check` сначала проводит `KernelOnlyReplayEngine`
через шесть последовательных проверок. Сбой на любом этапе возвращает
`ReplayVerdict::Rejected` с конкретным для этого этапа полем `reason`:

| Этап | Выполняемая проверка | Причина отклонения (`reason`) |
| --- | --- | --- |
| 1. Наличие тела | `body` непуст | `empty body` |
| 2. Наличие заключения | `conclusion` непуст | `empty conclusion` |
| 3. Белый список теорий | `theory` входит в `KNOWN_THEORIES` (20 логик SMT-LIB: `QF_BV`, `QF_LIA`, `QF_LRA`, `QF_NIA`, `QF_NRA`, `QF_UF`, `QF_UFLIA`, `QF_UFLRA`, `QF_UFNIA`, `QF_UFNRA`, `LIA`, `LRA`, `NIA`, `NRA`, `UF`, `UFLIA`, `UFLRA`, `UFNIA`, `UFNRA`, `ALL`) | `unknown theory '<T>'; expected one of QF_LIA / LRA / UF / NIA / NRA / ALL etc.` |
| 4. Целостность BLAKE3 | Пересчитанный шестнадцатеричный дайджест BLAKE3 поля `body` совпадает с `body_hash` | `body_hash mismatch — cert was modified after its hash was computed` |
| 5. Декомпозиция шагов | `decompose_cert` разбирает `body` для `format` в одну или несколько записей `InferenceStep` | `cert body malformed (line N): <detail>` или `cert body decomposed to zero steps` |
| 6. Реестр имён правил | `rule` каждого шага отображается в запись `KERNEL_RULE_REGISTRY` (пропозициональные/резолюция, де Морган/ITE/XOR, равенство, modus ponens/допущения, кванторы/связыватели, линейная/нелинейная арифметика, массивы, переписывания, определения и закрывающие маркеры) | `rules not in canonical kernel-rule registry: <sorted list>` |

Когда все шесть проверок пройдены, `kernel_only` выдаёт `StructuralOnly` с
полем `detail`:

```text
structural OK: format=<fmt>, theory=<theory>, steps=<N>, all rules registered
```

## Практические примеры {#worked-examples}

### Встроенная структурная инспекция (обычный текст) {#inline-structural-inspection-plain-text}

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

Команда выводит полный отчёт и завершается с ненулевым кодом, поскольку одна лишь
структурная инспекция не устанавливает полномочий доказательства.

### Отчёт в формате JSON (`--output json`) {#json-report-output-json}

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

### Отчёт в формате Markdown (`--output markdown`) {#markdown-report-output-markdown}

```markdown
# Certificate replay

- **format** — `verum_canonical`
- **theory** — `QF_LIA`
- **conclusion** — `x == x`
- **body_hash** — `<64-hex-char blake3 digest>`

## Kernel-only check

— structural inspection only; inference validity not checked
```

### Отклонённый сертификат (незарегистрированное правило) {#rejected-certificate-unregistered-rule}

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

### Отчёт перекрёстной проверки (`verum cert-replay cross-check`) {#cross-check-report-verum-cert-replay-cross-check}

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

## Полномочия результатов и статус выхода {#result-authority-and-exit-status}

| Исход | Значение | Устанавливает полномочия доказательства? |
| --- | --- | --- |
| `StructuralOnly` | Проверены целостность, теория, синтаксис и имена правил; логическая валидность выводов не проверялась. | Нет |
| `Accepted` | Выбранный адаптер повторно проверил шаги доказательства и принял сертификат (требует реализованного адаптера воспроизведения выводов с явной границей доверия). | Зависит от адаптера |
| `Rejected` | Инспекция или воспроизведение отклонили артефакт; изучите `reason`, чтобы узнать отказавший этап. | Нет |
| `ToolMissing` | Запрошенный внешний исполняемый файл воспроизведения не найден в `PATH`. | Нет |
| `Error` | Адаптер воспроизведения не реализован либо завершился с внутренней/транспортной ошибкой. | Нет |

### Контракт кодов завершения {#exit-code-contract}

- `verum cert-replay formats` и `verum cert-replay backends` возвращают `0`,
  если `--output` корректен.
- `verum cert-replay replay` и `verum cert-replay cross-check` всегда выводят
  свой отчёт (`plain`, `json` или `markdown`) перед возвратом статуса. Обе
  команды завершаются **ненулевым кодом**, когда полномочия доказательства
  отсутствуют — включая случаи, когда `kernel_only` возвращает `StructuralOnly`,
  когда внешний бэкенд возвращает `Error` или `ToolMissing`, а также когда
  `cross-check` запускается без `--require-consensus`. Удаление
  `--require-consensus` никогда не превращает структурную инспекцию или
  отсутствующие адаптеры в успешный код завершения.

Нативная сертификация теорем требует корректно сформированного утверждения,
проверенного относительно него терма доказательства, явных допущений и точной
элаборации из исходного кода. Межформатная сертификация дополнительно требует
трансляции с сохранением утверждения и проверки принимающей системой. Ни имя
файла сертификата, ни прохождение структурной инспекции не выполняют эти
обязательства.

## Контракт валидации {#validation-contract}

| Правило | Ошибка |
| --- | --- |
| `--output` не `plain` / `json` / `markdown` | `--output must be 'plain', 'json', or 'markdown', got '...'` |
| Неизвестный `--format` | Ошибка некорректного аргумента со списком распознаваемых имён и псевдонимов форматов |
| Неизвестный `--backend` | Ошибка некорректного аргумента со списком распознаваемых имён бэкендов |
| Встроенный `--theory`, `--conclusion` или `--body` пуст | `--theory must be non-empty` / `--conclusion must be non-empty` / `--body must be non-empty` |
| Файл `--cert` нечитаем или содержит некорректный JSON | Ошибка ввода-вывода или `cert file <path> must be valid SmtCertificate JSON: ...` |

## Смотрите также {#see-also}

- **[Воспроизведение нативных доказательств](./native-proof-replay.md)** —
  проверяемые ядром нативные суждения (`verum-native/1`) и носители исходных
  доказательств.
- **[Верификация → Экспорт доказательств](../verification/proof-export.md)** —
  таблица различий артефактов и текущие границы экспорта.
- **[Верификация → Доверенное ядро](../verification/trusted-kernel.md)** —
  переносимый нативный `proof_checker` и доверенная вычислительная база.
- **[Справочник CLI](./cli.md#smt-certificate-replay)** — сводка по CLI
  верхнего уровня.
