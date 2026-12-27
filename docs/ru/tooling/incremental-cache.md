---
sidebar_position: 14
title: Инкрементальный кэш верификации
description: "Документация Verum: Инкрементальный кэш верификации."
locale: "ru"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/ru/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Потеоремный инкрементальный кэш верификации {#verum-cache-closure-per-theorem-incremental-verification-cache}

Для корпусов с сотнями теорем (типичный исследовательский корпус
насчитывает от 30 до 1000+ теорем) полная перепроверка при каждом сохранении
неприемлема. **Инкрементальный кэш хешей замыканий** Verum хранит
на диске потеоремные записи `(fingerprint → verdict)`; когда запуск
верификации видит совпадение отпечатка для вердикта `Ok`, он полностью
пропускает повторную проверку ядром / SMT.

## Быстрый старт {#quick-start}

Вычислите детерминированную константу отпечатка на этапе компиляции с помощью
`@const fn` и убедитесь в идентичности результатов во время выполнения:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Ментальная модель {#mental-model}

Каждая теорема имеет типизированный **отпечаток замыкания (closure fingerprint)**:

```text
ClosureFingerprint = blake3(
    kernel_version       // зафиксирована для каждого релиза ядра Verum
    +  signature         // данные сигнатуры теоремы
    +  body              // данные тела доказательства
    +  citations         // отсортированные+дедуплицированные цитирования @framework
)
```

Отпечаток изменяется, когда:

- Изменяется сигнатура теоремы (переименование, добавление клаузы `requires`,
  изменение возвращаемого типа).
- Изменяется тело доказательства (добавление тактики, замена цели `apply`).
- Изменяется транзитивное множество цитирований `@framework(name, "citation")` (перед хешированием
  выполняются сортировка + дедупликация — порядок не важен).
- **Изменяется версия ядра.** Любая правка правил ядра изменяет
  зафиксированную версию ядра, что безусловно инвалидирует ВСЕ кэши —
  граница доверия сместилась.

Поиск в кэше возвращает типизированное **решение**:

| Решение | Значение |
|---|---|
| `Skip` | Отпечаток совпадает, кэшированный вердикт был Ok — полностью пропустить повторную проверку ядром. |
| `Recheck (no_cache_entry)` | Мы видим эту теорему впервые. |
| `Recheck (fingerprint_mismatch)` | Теорема изменилась с момента записи в кэш. |
| `Recheck (kernel_version_changed)` | Сдвиг версии ядра — весь кэш инвалидирован. |
| `Recheck (previous_verdict_failed)` | Кэшированный вердикт был ошибочным; необходимо перепроверить (ядро могло получить новые правила). |

Каждая повторная проверка **отслеживается до конкретной причины** — здесь нет
молчаливого отката. Это основа контракта.

## Продакшн-подключение {#production-wiring}

Кэш встроен в конвейер доказательства теорем команды `verum verify`.
Его контролируют два флага:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — включить кэш. По умолчанию отключён.
- `--closure-cache-root <PATH>` — переопределить корень кэша. Подразумевает
  `--closure-cache`. Стандартный сценарий в CI — указать общий
  путь NFS, чтобы несколько агентов переиспользовали кэшированные вердикты.

Если не задано, корень кэша по умолчанию равен:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— зеркально повторяя структуру каталога сборки `target/` в Verum.

Сводка запуска верификации включает строку коэффициента попаданий в кэш:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Кэш замыканий настраивается через флаги CLI (`--closure-cache` и
`--closure-cache-root` для `verum verify`, а также `--root` для
`verum cache-closure`). Секция `[verify]` в `verum.toml` **не** определяет
ключи `closure_cache_*`; её ключи `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` и `distributed_cache_trust` настраивают
отдельный общий кэш верификации (см.
[Справочник → verum.toml](/ru/docs/reference/verum-toml)).

## Справочник подкоманд {#subcommand-reference}

Подкоманда `verum cache-closure` — это поверхность инспекции и управления
кэшем:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` переопределяет расположение кэша по умолчанию (та же настройка по умолчанию, что и у
флага на стороне `verify`). Каждая подкоманда автоматически создаёт корневой
каталог, если он отсутствует.

### `stat` {#stat}

Сводная статистика:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` и `misses` — это живые счётчики, управляемые внутрипроцессным
экземпляром кэша; подкоманда `stat` сообщает состояние **на диске**
плюс сохранённые счётчики (которые начинаются с 0 для свежих дескрипторов — они
предназначены для пошаговой телеметрии конвейера верификации).

### `list` {#list}

Все имена теорем, находящихся сейчас в кэше, по одному на строку.

### `get <theorem>` {#get}

Вывести одну запись (отпечаток + вердикт). Обычный текст:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Возвращает ненулевой код при отсутствующем имени теоремы.

### `clear` {#clear}

Удалить все записи. Идемпотентна (очистка пустого кэша завершается с
нулём и `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Опросить кэш: сообщить Skip / Recheck для заданного отпечатка
без вызова ядра. Данные сигнатуры / тела / цитирований
хешируются с помощью blake3 для получения отпечатка. Подойдёт любая
стабильная сериализация элаборированной теоремы (конвейер `verify`
делает это автоматически); для разового использования из CLI
просто передайте канонические строки.

`--kernel-version` по умолчанию равен версии работающего ядра.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Контракт валидации {#validation-contract}

<!-- Deliberately not attributed to one command: the rules below
     span several subcommands of this family, so the CLI-flag gate
     cannot read them as one command's option table. -->

| Правило | Ошибка |
|---|---|
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` пуст | `--signature must be non-empty` |
| `decide --body` пуст | `--body must be non-empty` |
| `get <theorem>` отсутствует | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` безотказны (возвращают код выхода 0 даже на
пустом корне кэша — они автоматически его создают).

## Структура хранения {#storage-layout}

Кэш хранит по одному JSON-файлу на теорему в корне кэша:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Имя файла = `<sanitized_name>-<short_blake3>.json`. Имена
очищаются (буквенно-цифровые символы / `.` / `-` / `_` сохраняются; всё
остальное заменяется на `_`); 32-битный суффикс blake3 гарантирует, что разные
имена отображаются в разные файлы, даже если очищенные основы совпадают.

Формат JSON-файла:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Повреждённые / нечитаемые файлы молча трактуются как «нет записи» —
ошибки разбора корректно деградируют к повторной проверке вместо
отравления запуска.

## Распределённый кэш (CI) {#distributed-cache-ci}

Для агентов CI, разделяющих кэш, укажите `--closure-cache-root` на
смонтированный путь NFS (или синхронизируйте через `rsync` / объектное хранилище):

```bash
# CI-агент A, запуск в 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# CI-агент B, запуск в 09:05 на той же ветке:
#   theorem 137 → SKIP (попадание из запуска агента A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Паттерн общего корня работает для любого бэкенда хранения, предоставляющего
каталог POSIX (локальный диск, NFS, ZFS, EFS). Для кэширования верификации на
базе объектного хранилища или Redis используйте отдельный уровень кэша
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Политики инвалидации кэша {#cache-invalidation-policies}

Кэш инвалидирует записи автоматически — отдельного ручного этапа
обнаружения «устаревших записей» нет. Четыре триггера инвалидации:

1. **Сдвиг версии ядра** — каждая запись, чья сохранённая
   `kernel_version` отличается от работающего ядра, трактуется как
   `Recheck`. Правки правил ядра увеличивают версию, поэтому пользователи
   автоматически выполняют повторную верификацию при обновлении инструментария.
2. **Несовпадение отпечатка** — любое изменение сигнатуры теоремы,
   тела доказательства или набора цитирований формирует новый
   отпечаток.
3. **Предыдущий сбой** — кэшированный вердикт `Failed` перезапускается при
   каждой проверке. Это намеренно: ядро могло получить
   новые правила, закрывающие ранее открытое обязательство; вы не
   хотите продолжать верить в ошибку, если инструментарий продвинулся
   вперёд.
4. **Ручной `clear`** — `verum cache-closure clear` удаляет все
   записи; полезно перед бенчмаркингом чистой сборки.

## Перекрёстные ссылки {#cross-references}

- **[Верификация → Рабочий процесс CLI](/ru/docs/verification/cli-workflow)**
  — полная матрица флагов команды `verum verify`, включая
  интеграцию `--closure-cache`.
- **[Архитектура → Инкрементальная компиляция](/ru/docs/architecture/incremental-compilation)**
  — более широкий конвейер инкрементальной компиляции (кэш сборки, кэш
  VBC, кэш доказательств).
- **[Автогенератор статей](/ru/docs/tooling/auto-paper)** — каждая
  сгенерированная теорема несёт тот же хеш замыкания для
  конверта воспроизводимости.
