---
sidebar_position: 14
title: Інкрементальний кеш верифікації
description: "Документація Verum: інкрементальний кеш верифікації."
locale: "uk"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/uk/docs/tooling/incremental-cache"
---

# `verum cache-closure` — пофемний інкрементальний кеш верифікації {#verum-cache-closure-per-theorem-incremental-verification-cache}

Для корпусів із сотнями теорем (типовий дослідницький корпус
містить від 30 до 1000+ теорем) повна повторна перевірка при кожному збереженні
неприйнятна. **Інкрементальний кеш замикань за хешами** (`closure-hash incremental cache`) у Verum
зберігає на диску записи `(відбиток → вердикт)` для кожної теореми; коли запуск
верифікації знаходить збіг відбитка для вердикту `Ok`, він повністю пропускає
повторну перевірку ядром / SMT.

## Швидкий старт {#quick-start}

Обчисліть детерміновану константу відбитка на етапі компіляції за допомогою
`@const fn` і підтвердьте ідентичні результати під час виконання:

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

## Ментальна модель {#mental-model}

Кожна теорема має типізований **відбиток замикання** (**closure fingerprint**):

```text
ClosureFingerprint = blake3(
    kernel_version       // зафіксовано для кожного випуску ядра Verum
    +  signature         // корисне навантаження сигнатури теореми
    +  body              // корисне навантаження тіла доведення
    +  citations         // відсортовані та дедупліковані посилання @framework
)
```

Відбиток змінюється, коли:

- Змінюється сигнатура теореми (перейменування, додавання умови `requires`,
  зміна типу повернення).
- Змінюється тіло доведення (додавання тактики, заміна цілі в `apply`).
- Змінюється транзитивна множина посилань `@framework(name, "citation")` (перед
  хешуванням застосовується сортування + дедуплікація — порядок не має значення).
- **Змінюється версія ядра.** Будь-яка правка правил ядра змінює
  зафіксовану версію ядра, що безумовно робить недійсними ВСІ кеші —
  межа довіри змістилася.

Пошук у кеші повертає типізоване **рішення**:

| Рішення | Значення |
|---|---|
| `Skip` | Відбиток збігається, кешований вердикт був Ok — повністю пропустити повторну перевірку ядром. |
| `Recheck (no_cache_entry)` | Теорему бачимо вперше. |
| `Recheck (fingerprint_mismatch)` | Теорема змінилася від моменту запису кешу. |
| `Recheck (kernel_version_changed)` | Зсув версії ядра — увесь кеш анульовано. |
| `Recheck (previous_verdict_failed)` | Кешований вердикт був провалом; потрібно повторно підтвердити (ядро могло вивчити нові правила). |

Кожна повторна перевірка **відстежується до конкретної причини** — тихого
провалювання (silent fall-through) не існує. Це серцевина контракту.

## Інтеграція в робочий процес {#production-wiring}

Кеш вбудовано в конвеєр доведення теорем команди `verum verify`.
Ним керують два прапорці:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — увімкнути кеш. За замовчуванням вимкнено.
- `--closure-cache-root <PATH>` — перевизначити кореневий каталог кешу. Неявно вмикає
  `--closure-cache`. Стандартне використання в CI — спрямувати його на спільний
  шлях NFS, щоб кілька агентів повторно використовували кешовані вердикти.

Коли не задано, корінь кешу за замовчуванням має вигляд:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— повторюючи структуру вихідних артефактів збірки `target/` у Verum.

Підсумок запуску верифікації містить рядок коефіцієнта влучань у кеш:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Кеш замикань налаштовується прапорцями CLI (`--closure-cache` та
`--closure-cache-root` для `verum verify`, а також `--root` для
`verum cache-closure`). Секція `[verify]` у `verum.toml` **не** визначає
ключів `closure_cache_*`; її ключі `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache` і `distributed_cache_trust` налаштовують
окремий загальний кеш верифікації (див.
[Довідник → verum.toml](/uk/docs/reference/verum-toml)).

## Довідник підкоманд {#subcommand-reference}

Підкоманда `verum cache-closure` є інтерфейсом інспектування та керування
для кешу:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` перевизначає типове розташування кешу (те саме типове значення, що й у
прапорця з боку verify). Кожна підкоманда автоматично створює кореневий
каталог, якщо він відсутній.

### `stat` {#stat}

Зведена статистика:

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

`hits` і `misses` — це живі лічильники, якими керує внутрішньопроцесний
екземпляр кешу; підкоманда `stat` звітує про стан **на диску**,
а також збережені лічильники (які починаються з 0 для нових обробників — вони
призначені для пофазової телеметрії конвеєра верифікації).

### `list` {#list}

Кожне ім'я теореми, що наразі є в кеші, по одному на рядок.

### `get <theorem>` {#get}

Виводить один запис (відбиток + вердикт). Звичайний текст:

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

Повертає ненульовий код, якщо ім'я теореми відсутнє.

### `clear` {#clear}

Видаляє кожен запис. Ідемпотентна (очищення порожнього кешу завершується
з нульовим кодом і `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Зондування кешу: повідомляє Skip / Recheck для заданого відбитка
без виклику ядра. Корисні навантаження signature / body / citations
хешуються за допомогою blake3 для отримання відбитка. Підходить будь-яка
стабільна серіалізація проробленої теореми (конвеєр верифікації
робить це автоматично); для разового використання з CLI
достатньо передати канонічні рядки.

`--kernel-version` за замовчуванням дорівнює версії запущеного ядра.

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

## Контракт валідації {#validation-contract}

<!-- Навмисно не прив'язано до однієї команди: наведені нижче правила
     охоплюють кілька підкоманд цієї родини, тому шлюз перевірки прапорців CLI
     не може трактувати їх як таблицю параметрів однієї команди. -->

| Правило | Помилка |
|---|---|
| `--format` не `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` порожній | `--signature must be non-empty` |
| `decide --body` порожній | `--body must be non-empty` |
| `get <theorem>` відсутня | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` є безвідмовними (повертають код виходу 0 навіть для
порожнього кореня кешу — вони автоматично його створюють).

## Структура зберігання {#storage-layout}

Кеш зберігає один JSON-файл на кожну теорему в кореневому каталозі кешу:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Ім'я файлу = `<sanitized_name>-<short_blake3>.json`. Імена
знешкоджуються (літери й цифри / `.` / `-` / `_` зберігаються; усе
інше замінюється на `_`); 32-бітовий суфікс blake3 гарантує, що різні
імена відображаються у різні файли, навіть якщо знешкоджені основи збігаються.

Формат JSON-файлу:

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

Пошкоджені або нечитабельні файли тихо трактуються як «запис відсутній» —
збої розбору плавно деградують до повторної перевірки замість того, щоб
отруювати запуск.

## Розподілений кеш (CI) {#distributed-cache-ci}

Для агентів CI, які спільно використовують кеш, спрямуйте `--closure-cache-root` на
змонтований шлях NFS (або синхронізуйте через `rsync` / об'єктне сховище):

```bash
# Агент CI A, запускається о 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Агент CI B, запускається о 09:05 на тій самій гілці:
#   теорема 137 → SKIP (влучання із запуску агента A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Схема спільного кореня працює для будь-якого бекенду зберігання, що надає
каталог POSIX (локальний диск, NFS, ZFS, EFS). Для кешування верифікації на
основі об'єктного сховища або Redis використовуйте окремий рівень кешу
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Політики інвалідації кешу {#cache-invalidation-policies}

Кеш анулює записи автоматично — окремого ручного кроку виявлення
«застарілих записів» немає. Чотири тригери інвалідації:

1. **Зсув версії ядра** — кожен запис, у якому збережена
   `kernel_version` відрізняється від запущеного ядра, трактується як
   `Recheck`. Правки правил ядра підвищують версію, тому користувачі
   автоматично виконують повторну верифікацію під час оновлення інструментарію.
2. **Розбіжність відбитка** — будь-яка зміна сигнатури теореми,
   тіла доведення або набору цитувань породжує новий
   відбиток.
3. **Попередній провал** — кешований вердикт `Failed` перезапускається під час
   кожної перевірки. Це навмисно: ядро могло вивчити
   нові правила, які закривають раніше відкрите (Open) зобов'язання; не варто
   продовжувати вірити в провал, якщо інструментарій просунувся
   вперед.
4. **Ручний `clear`** — `verum cache-closure clear` видаляє кожен
   запис; корисно перед бенчмаркінгом чистої збірки.

## Пов'язані розділи {#cross-references}

- **[Верифікація → робочий процес CLI](/uk/docs/verification/cli-workflow)**
  — повна матриця прапорців команди `verum verify`, включно з
  інтеграцією `--closure-cache`.
- **[Архітектура → інкрементальна компіляція](/uk/docs/architecture/incremental-compilation)**
  — ширший конвеєр інкрементальної компіляції (кеш збірки, кеш
  VBC, кеш доведень).
- **[Генератор автостатей](/uk/docs/tooling/auto-paper)** — кожна
  згенерована теорема несе той самий хеш замикання для
  конверта відтворюваності.