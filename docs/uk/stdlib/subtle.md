---
sidebar_position: 8
title: "subtle — операції сталого часу, занулення"
description: "Операції, визначені тим, чого машина НЕ повинна робити — розкривати часові характеристики чи усувати очищення пам'яті."
status: partial
status_detail: "core-tests/subtle/constant_time має статус stable в інтерпретаторі, а core-tests/subtle/zeroize та core-tests/security/util/constant_time мають часткове покриття в інтерпретаторі (при цьому збереження волатильного memset зафіксовано на рівні кодогенерації); core-tests/security/util/zeroize залишається неверифікованим (unverified), а нативний паритет AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/uk/docs/stdlib/subtle"
---

# `core.subtle` — операції, визначені тим, що НЕ повинно відбуватися {#core-subtle-operations-defined-by-what-must-not-happen}

**Кільце 1.5 (`byte-primitive`) — порівняння з урахуванням побічних каналів і волатильне стирання пам'яті**

Звичайний код задається значенням, яке він обчислює. Примітиви у
`core.subtle` визначаються тим, що **не** повинно відбуватися під час
обчислення — саме тому наївні переписування проходять модульні тести, але
витікають секретами в продакшені.

- `core.subtle.constant_time` — рівність зрізів байтів, рівність UTF-8
  рядків `Text` і тристороннє порівняння зрізів байтів, побудовані на
  безгалузевому бітовому маскуванні замість короткого замикання `==`.
- `core.subtle.zeroize` — волатильне очищення пам'яті (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`), яке витримує видалення мертвого
  запису (dead-store elimination) на всіх рівнях оптимізації.

Випадковість міститься в [`core.random`](/uk/docs/stdlib/random), де вибір
між CSPRNG (`core.random.secure`) і відтворюваним генератором
(`core.random.deterministic`) явний у рядку `mount`.

## Вибір примітива, захищеного від побічних каналів {#choosing-a-subtle-primitive}

| Потреба | Наївна альтернатива, що зазнає невдачі | Використовуйте натомість |
|---|---|---|
| Порівняти секретний тег або ключ із недовіреними байтами | `==` (завершується на першому відмінному байті) | [`constant_time_eq`](#constant-time-equality) |
| Порівняти секретні рядки UTF-8 (шістнадцяткові дайджести, токени доступу, base64 MAC) | `==` для `Text` (коротке замикання на першому відмінному байті) | [`constant_time_eq_text`](#constant-time-equality) |
| Порівняти великі цілі або секретні байтові масиви фіксованої довжини | Цикл лексикографічного `<` / `==` | [`constant_time_compare`](#constant-time-equality) |
| Стерти секретні зрізи байтів або буфери перед знищенням | Звичайне присвоєння або неволатильний `memset` (видаляється DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Стерти секретні буфери `Text` у UTF-8 перед знищенням | Переприсвоєння або знищення `Text` без стирання | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Перевірити ключовий тег автентифікації HMAC або Poly1305 | Обчислення тега та перевірка через `==` | [`core.mac`](/uk/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` делегують до `constant_time_eq`) |

## Швидкий старт {#quick-start}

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

## Рівність за сталого часу {#constant-time-equality}

### Чому звичайне `==` небезпечне {#why-ordinary-fails}

Порівняння двох байтових зрізів через `==` зупиняється на першій невідповідності.
Час виконання масштабується залежно від довжини спільного префікса, що дозволяє
зловмиснику, який надсилає серію запитів, відновити секретний тег MAC або токен побайтово.

### Безгалузева реалізація на рівні вихідного коду {#source-level-branchless-implementation}

`core.subtle.constant_time` уникає залежних від секретів розгалужень і звернень
до пам'яті за секретними індексами на рівні вихідного коду Verum:

- `constant_time_eq(a, b)` спочатку перевіряє публічні довжини, потім проходить
  кожним байтом, накопичуючи `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))`,
  і один раз перевіряє `diff == 0` після циклу.
- `constant_time_eq_text(a, b)` делегує безпосередньо до
  `constant_time_eq(a.as_bytes(), b.as_bytes())` над базовими зрізами байтів
  UTF-8, тому порівняння секретних рядків використовують той самий
  безгалузевий накопичувач.
- `constant_time_compare(a, b)` ітерує кожним байтом зрізів однакової довжини
  й використовує безгалузеву нульову маску
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`,
  щоб зафіксувати першу ненульову різницю байтів без розгалужень усередині циклу;
  лише фінальне публічне значення повернення (`-1`, `0` або `1`) класифікується наприкінці.

### Поверхня API {#api-surface}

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

| Функція | Повертає | Поведінка за нерівних довжин |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Негайно повертає `false`; довжина вважається публічною |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Негайно повертає `false`; байтова довжина UTF-8 вважається публічною |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Негайно порівнює довжини (`-1`, якщо `a.len() < b.len()`, `1` інакше) |

:::warning{title="Поточна межа кодогенерації для @verify(constant_time)"}
Усі три функції несуть `@verify(constant_time)` у вихідному коді для документування
наміру та використовують бітово-маскові алгоритми чистою мовою Verum, що уникають
розгалужень, залежних від секретів, на рівні вихідного коду. **Автоматична
перевірка компілятором/кодогенерацією зниження до машинного коду сталого часу
ще не примусова**: проходи оптимізації LLVM наразі не блокуються й не проходять
автоматичний аудит за `@verify(constant_time)`, щоб довести відсутність
залежних від секрету розгалужень у цільових інструкціях. Там, де критичні
гарантії часу на апаратному рівні, перевіряйте згенерований цільовий асемблер
для вашої платформи й рівня оптимізації.
:::

### Коли використовувати {#when-to-use}

Завжди використовуйте `constant_time_eq` (для зрізів байтів) або
`constant_time_eq_text` (для значень `Text` у UTF-8) замість `==`, порівнюючи:

- Теги автентифікації HMAC, Poly1305 або ключового BLAKE3 (сирі байти, hex
  або base64).
- Геші паролів, токени доступу, API-ключі та ідентифікатори сесій.
- Відбитки сертифікатів і байтові компоненти підписів.

Високорівневе розшифрування AEAD (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) уже викликає `constant_time_eq` внутрішньо. Якщо
самі довжини є секретними, доповнюйте обидва входи до спільної фіксованої довжини
перед порівнянням.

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

## Занулення — очищення секретів із пам'яті {#zeroise-clearing-secrets-from-memory}

### Чому звичайне обнулення зазнає невдачі {#why-plain-zeroing-fails}

Запис нулів до буфера перед виходом із області видимості є мертвим записом:
оптимізувальні проходи (`DeadStoreElimination`, `MemCpyOpt`) можуть повністю
усунути неволатильні записи, залишаючи ключі чи відкритий текст у пам'яті
процесу, просторі підкачки або дампах аварійного завершення.

### Поверхня API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` маршрутизується через інтринсик VBC `secure_zero`,
який знижується до волатильного `memset` в LLVM
(`llvm.memset.p0.i64(..., i1 true)`). Оскільки запис є волатильним,
оптимізувальні проходи на всіх рівнях від `-O0` до `-O3` та LTO зберігають
перезапис.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Занулює зріз байтів через волатильний memset. Порожні зрізи нічого не роблять.
public fn secure_zero(slice: &mut [Byte]);

/// Замінює кожен байт у `text` на NUL, зберігаючи довжину в байтах.
/// Сховище у власності очищується волатильними записами; літеральне або спільне
/// сховище замінюється новим заповненим нулями буфером.
public fn secure_zero_text(text: &mut Text);

/// Занулює `n` байтів за `ptr` через волатильний memset.
/// Безпека: `ptr` має бути ненульовим і вказувати на придатну для запису область
/// щонайменше в `n` байтів під виключним доступом.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Швидкий приклад — стирання ефемерного ключового матеріалу {#quick-example-wiping-ephemeral-key-material}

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

### Інваріанти та підводні камені {#invariants-and-pitfalls}

- **Не звільняє виділену пам'ять.** `secure_zero` перезаписує байти на місці
  без звільнення контейнера. Знищуйте або звільняйте його після стирання.
- **Охоплює лише переданий буфер.** Будь-які копії, клоновані раніше, зберігають
  свої початкові байти; уникайте випадкового клонування секретних буферів.
- **Потрібен виключний доступ.** Стирання зрізу вимагає виключного мутабельного
  доступу; `secure_zero_bytes` вимагає від викликача гарантувати валідність і
  виключність для `n` байтів.
- **Короткоживучі секрети та очищення на шляхах помилок.** Завантажуйте ключовий
  матеріал лише на мінімально потрібну область видимості й стирайте його як на
  шляхах помилок, так і при звичайному поверненні. Уникайте виведення секретних
  буферів у журнали чи діагностику.

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/subtle/mod.vr` | Парасольковий модуль, що експортує `constant_time` та `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` і `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` і `secure_zero_bytes` |

## Див. також {#see-also}

- [`core.mac`](/uk/docs/stdlib/mac) — генерація тегів HMAC і Poly1305 (поєднуйте перевірку з `constant_time_eq`)
- [`core.security.aead`](/uk/docs/stdlib/security/aead) — автентифіковане шифрування, що всередині використовує `constant_time_eq`
- [`core.security.spiffe`](/uk/docs/stdlib/security/spiffe) — облікові дані ідентичності робочих навантажень, що стираються через `secure_zero`
- [`core.random`](/uk/docs/stdlib/random) — CSPRNG `core.random.secure` і `core.random.deterministic`
