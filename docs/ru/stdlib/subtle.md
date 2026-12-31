---
sidebar_position: 8
title: "subtle — операции за постоянное время, обнуление памяти"
description: "Операции, определяемые тем, чего машина НЕ должна делать — раскрывать тайминги или пропускать очистку памяти."
status: partial
status_detail: "core-tests/subtle/constant_time имеет статус stable в интерпретаторе, а core-tests/subtle/zeroize и core-tests/security/util/constant_time имеют частичное покрытие в интерпретаторе (с сохранением volatile-memset на уровне кодогенерации); core-tests/security/util/zeroize остаётся в статусе unverified, а нативный паритет AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/ru/docs/stdlib/subtle"
---

# `core.subtle` — операции, определяемые тем, чего НЕ должно происходить {#core-subtle-operations-defined-by-what-must-not-happen}

**Кольцо 1.5 (`byte-primitive`) — сравнение с защитой от побочных каналов и энергонезависимое затирание памяти**

Обычный код задаётся значением, которое он вычисляет. Примитивы в
`core.subtle` определяются тем, что **не** должно происходить во время вычисления —
именно поэтому наивное переписывание проходит модульные тесты, но допускает
утечку секретов в промышленной эксплуатации.

- `core.subtle.constant_time` — сравнение байтовых срезов, равенство строк
  `Text` в UTF-8 и трёхвариантное сравнение байтовых срезов, построенные с
  помощью битовых масок без ветвлений вместо короткозамкнутого `==`.
- `core.subtle.zeroize` — энергонезависимая (volatile) очистка памяти
  (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`), переживающая
  удаление мёртвых записей (DSE) на всех уровнях оптимизации.

Случайность находится в [`core.random`](/ru/docs/stdlib/random), где выбор
между криптостойким генератором (`core.random.secure`) и воспроизводимым
генератором (`core.random.deterministic`) задаётся явно в строке `mount`.

## Выбор примитива, защищённого от атак по побочным каналам {#choosing-a-subtle-primitive}

| Задача | Наивный вариант, который подводит | Используйте вместо него |
|---|---|---|
| Сравнить секретный тег или ключ с недоверенными байтами | `==` (выходит на первом отличающемся байте) | [`constant_time_eq`](#constant-time-equality) |
| Сравнить секретные строки UTF-8 (hex-дайджесты, bearer-токены, base64 MAC) | `==` для `Text` (прерывается на первом отличающемся байте) | [`constant_time_eq_text`](#constant-time-equality) |
| Сравнить длинные целые или секретные байтовые массивы фиксированной длины | Лексикографический цикл `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Стереть секретные байтовые срезы или буферы перед освобождением | Обычное присваивание или не-volatile `memset` (удаляется DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Стереть секретные буферы `Text` в UTF-8 перед освобождением | Переприсваивание или освобождение `Text` без затирания | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Проверить ключевой тег аутентификации HMAC или Poly1305 | Вычисление тега и проверка через `==` | [`core.mac`](/ru/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` делегируют в `constant_time_eq`) |

## Быстрый старт {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Сравнение за постоянное время {#constant-time-equality}

### Почему обычный оператор `==` не подходит {#why-ordinary-fails}

Сравнение двух байтовых срезов через `==` прерывается на первом
несовпадении. Время выполнения пропорционально длине совпадающего префикса,
что позволяет злоумышленнику, посылающему повторные запросы, восстановить
секретный тег MAC или токен по одному байту за раз.

### Реализация без ветвлений на уровне исходного кода {#source-level-branchless-implementation}

`core.subtle.constant_time` избегает ветвлений, зависящих от секрета, и
обращений к памяти по индексам, зависящим от секрета, на уровне исходного кода Verum:

- `constant_time_eq(a, b)` сначала проверяет публичные длины, затем проходит
  в цикле по каждому байту, накапливая
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`, и один раз после
  цикла проверяет `diff == 0`.
- `constant_time_eq_text(a, b)` напрямую делегирует вызов в
  `constant_time_eq(a.as_bytes(), b.as_bytes())` над базовыми байтовыми
  срезами UTF-8, благодаря чему сравнение секретных строк использует тот же
  аккумулятор без ветвлений.
- `constant_time_compare(a, b)` проходит по всем байтам срезов равной длины и
  использует маску нуля без ветвлений
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`,
  так что первое ненулевое различие байтов фиксируется без ветвления внутри
  цикла; лишь итоговое публичное возвращаемое значение (`-1`, `0` или `1`)
  классифицируется в самом конце.

### Поверхность API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Функция | Возвращаемое значение | Поведение при неравных длинах |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Немедленно возвращает `false`; длина считается публичной |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Немедленно возвращает `false`; длина в байтах UTF-8 считается публичной |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Немедленно сравнивает длины (`-1`, если `a.len() < b.len()`, иначе `1`) |

:::warning{title="Текущая граница кодогенерации для @verify(constant_time)"}
Все три функции в исходном коде помечены атрибутом `@verify(constant_time)` для
документирования намерения и используют алгоритмы с битовыми масками на чистом
Verum, избегающие ветвлений, зависящих от секрета, на уровне исходного кода.
**Автоматическая верификация компилятором/кодогенератором машинной трансляции с
постоянным временем пока не обеспечивается**: проходы оптимизации LLVM в
настоящее время не ограничиваются и не проверяются автоматически с помощью
`@verify(constant_time)`, чтобы доказать отсутствие зависящих от секрета
ветвлений в целевых инструкциях. Там, где критичны аппаратные гарантии таймингов,
проверяйте сгенерированный целевой ассемблерный код для вашей платформы и
уровня оптимизации.
:::

### Когда использовать {#when-to-use}

Всегда используйте `constant_time_eq` (для байтовых срезов) или
`constant_time_eq_text` (для значений `Text` в UTF-8) вместо `==` при сравнении:

- Тегов аутентификации HMAC, Poly1305 или BLAKE3 с ключом (сырые байты, hex или base64).
- Хешей паролей, bearer-токенов, API-ключей и идентификаторов сессий.
- Отпечатков сертификатов и байтовых компонент подписи.

Высокоуровневое расшифрование AEAD (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) уже вызывает `constant_time_eq` внутри. Если сами
длины секретны, дополните оба входа до общей фиксированной длины перед
сравнением.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — очистка секретов в памяти {#zeroise-clearing-secrets-from-memory}

### Почему обычное обнуление не работает {#why-plain-zeroing-fails}

Запись нулей в буфер непосредственно перед выходом из области видимости — это
мёртвая запись: оптимизирующие проходы (`DeadStoreElimination`, `MemCpyOpt`)
могут полностью удалить не-volatile записи, оставив ключи или открытый текст в
памяти процесса, файле подкачки или дампах падения.

### Поверхность API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` маршрутизируется через VBC-интринсик `secure_zero`, который
понижается в энергонезависимый (volatile) LLVM `memset`
(`llvm.memset.p0.i64(..., i1 true)`). Поскольку запись является volatile,
проходы оптимизации от `-O0` до `-O3` и LTO сохраняют перезапись памяти.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Обнуляет байтовый срез через volatile memset. Пустые срезы — пустая операция.
public fn secure_zero(slice: &mut [Byte]);

/// Заменяет каждый байт в `text` символом NUL, сохраняя длину в байтах.
/// Собственное хранилище затирается volatile-записью; хранилище из литерала или
/// разделяемое хранилище заменяется новым буфером, заполненным нулями.
public fn secure_zero_text(text: &mut Text);

/// Обнуляет `n` байтов по адресу `ptr` через volatile memset.
/// Безопасность: `ptr` должен быть ненулевым и указывать на доступную для записи
/// область размером не менее `n` байтов в эксклюзивном доступе.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Быстрый пример — очистка эфемерного ключевого материала {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Инварианты и подводные камни {#invariants-and-pitfalls}

- **Не освобождает выделенную память.** `secure_zero` перезаписывает байты на
  месте, не освобождая контейнер. Уничтожьте или освободите память после
  очистки.
- **Охватывает только переданный буфер.** Все копии, клонированные ранее,
  сохраняют свои исходные байты; избегайте случайного клонирования секретных
  буферов.
- **Требуется эксклюзивный доступ.** Очистка среза требует эксклюзивного
  изменяемого доступа; `secure_zero_bytes` требует от вызывающего кода
  поддерживать валидность и эксклюзивность для `n` байтов.
- **Короткоживущие секреты и очистка при ошибках.** Загружайте ключевой
  материал только на минимально необходимую область видимости и затирайте его
  как на путях ошибок, так и при обычном возврате. Не выводите секретные буферы
  в логи и диагностические сообщения.

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/subtle/mod.vr` | Зонтичный модуль, экспортирующий `constant_time` и `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` и `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` и `secure_zero_bytes` |

## См. также {#see-also}

- [`core.mac`](/ru/docs/stdlib/mac) — генерация тегов HMAC и Poly1305 (проверяйте теги с помощью `constant_time_eq`)
- [`core.security.aead`](/ru/docs/stdlib/security/aead) — аутентифицированное шифрование, использующее `constant_time_eq` внутри
- [`core.security.spiffe`](/ru/docs/stdlib/security/spiffe) — учётные данные идентичности рабочих нагрузок, очищаемые через `secure_zero`
- [`core.random`](/ru/docs/stdlib/random) — CSPRNG `core.random.secure` и `core.random.deterministic`
