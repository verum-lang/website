---
sidebar_position: 5
title: cipher — AES + ChaCha20
description: Примитивы блочного шифра (AES) и потокового шифра (ChaCha20). Используются внутри конструкций AEAD; напрямую применяются редко.
status: unverified
status_detail: "Кольцо 1.5 (byte-primitive). Реализации AES-128/256 и ChaCha20 на чистом Verum. Наборы соответствия в реестре остаются в статусе unverified; одноблочные векторы AES FIPS 197 проходят в интерпретаторе и AOT, а ChaCha20 проходит в интерпретаторе."
locale: "ru"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/ru/docs/stdlib/security/cipher"
---

# `core.security.cipher` — симметричные шифры {#core-security-cipher-symmetric-ciphers}

**Кольцо 1.5 (`byte-primitive`) — блочный шифр AES-128/256 и потоковый шифр ChaCha20 на чистом Verum**

## Быстрый старт {#quick-start}

Зашифруйте и расшифруйте один 16-байтовый блок с помощью тестового вектора NIST FIPS 197 Appendix B (для данных приложения предпочтительнее [`core.security.aead`](/ru/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Ключ и блок открытого текста из NIST FIPS 197 Appendix B
    let key: AesKey128 = [
        0x2b as Byte, 0x7e as Byte, 0x15 as Byte, 0x16 as Byte,
        0x28 as Byte, 0xae as Byte, 0xd2 as Byte, 0xa6 as Byte,
        0xab as Byte, 0xf7 as Byte, 0x15 as Byte, 0x88 as Byte,
        0x09 as Byte, 0xcf as Byte, 0x4f as Byte, 0x3c as Byte,
    ];
    let mut block: [Byte; 16] = [
        0x32 as Byte, 0x43 as Byte, 0xf6 as Byte, 0xa8 as Byte,
        0x88 as Byte, 0x5a as Byte, 0x30 as Byte, 0x8d as Byte,
        0x31 as Byte, 0x31 as Byte, 0x98 as Byte, 0xa2 as Byte,
        0xe0 as Byte, 0x37 as Byte, 0x07 as Byte, 0x34 as Byte,
    ];

    let rk = RoundKeys128.expand(&key);
    aes128_encrypt_block(&rk, &mut block);
    // Шифротекст FIPS 197 Appendix B начинается с 0x39, 0x25, 0x84, 0x1d
    assert_eq(block[0], 0x39 as Byte);
    assert_eq(block[1], 0x25 as Byte);
    assert_eq(block[2], 0x84 as Byte);
    assert_eq(block[3], 0x1d as Byte);

    aes128_decrypt_block(&rk, &mut block);
    assert_eq(block[0], 0x32 as Byte);
    assert_eq(block[1], 0x43 as Byte);
    print("aes-128 block round-trip ok\n");
}
```

## Два шифра, оба используются через AEAD {#two-ciphers-both-used-through-aead}

Verum поставляется с двумя симметричными шифрами, каждый из которых относится к своему *семейству*:

- **AES** — *блочный шифр*. Шифрует или расшифровывает по одному блоку фиксированного размера (16 байт) за раз. Блочные шифры становятся полноценными схемами шифрования только при обёртывании в *режим работы* (CTR, GCM, CBC, ECB, …).
- **ChaCha20** — *потоковый шифр*. Генерирует ключевой поток, который складывается по XOR с открытым текстом. Естественным образом шифрует данные любой длины; без блоков и без дополнения (padding).

В промышленном коде Verum вы почти никогда не будете использовать их напрямую — вы будете использовать уровень [`aead`](/ru/docs/stdlib/security/aead), который объединяет каждый шифр с аутентификатором и предоставляет полный API `seal`/`open`, необходимый для TLS 1.3 и QUIC.

Этот модуль существует потому, что:

1. Конструкциям AEAD требуется чистое, изолированное, проверяемое при аудите ядро шифра. Отделение шифра от аутентификации делает след аудита чище.
2. Некоторые протоколы обоснованно используют сырые шифры — например, **защита заголовков** в QUIC использует одноблочный AES (без режима) для маскирования номеров пакетов. Она строится напрямую поверх `aes.vr`, в обход уровня AEAD.
3. В редких случаях приложению требуется нестандартный keystream-XOR (например, собственные потоковые протоколы).

Если вам нужно зашифровать данные приложения, **пропустите эту страницу и используйте [`aead`](/ru/docs/stdlib/security/aead).**

## Какой шифр используется внутри? {#which-cipher-underneath}

Выбор проявляется главным образом на уровне AEAD:

| AEAD | Базовый шифр | Поведение с постоянным временем в ПО |
|---|---|---|
| AES-128-GCM | AES-128 | Табличная эталонная реализация на чистом Verum (см. [Побочные каналы](#side-channels)) |
| AES-256-GCM | AES-256 | Табличная эталонная реализация на чистом Verum (256-битный ключ) |
| ChaCha20-Poly1305 | ChaCha20 | Естественным образом постоянное время в чистом ПО (только ARX, без обращений к таблицам) |

Рекомендации по выбору:

- Предпочитайте **ChaCha20-Poly1305**, когда требуется предсказуемое выполнение за постоянное время на чистом ПО или при развёртывании на разнородном оборудовании.
- Используйте **AES-128-GCM** или **AES-256-GCM**, когда совместимость протокола требует AES-GCM (например, наборы шифров TLS 1.3 / QUIC) либо когда предписан 256-битный запас стойкости ключа.

---

## AES — `core.security.cipher.aes` {#aes}

### Что такое AES? {#what-is-aes}

AES (Advanced Encryption Standard) — самый распространённый в мире симметричный шифр. NIST FIPS 197, 2001. Размер блока — 128 бит, размеры ключа — 128/192/256 бит. Verum поддерживает 128 и 256 — AES-192 намеренно исключён, поскольку ни один современный протокол его не согласовывает.

Сам по себе AES не является схемой шифрования — это псевдослучайная перестановка (PRP). Вы передаёте ему 16-байтовый блок + ключ, он возвращает 16-байтовый преобразованный блок. Для шифрования более длинных данных вы комбинируете его с **режимом работы** — CTR/GCM для AEAD, CBC для совместимости с унаследованными системами, одноблочный ECB только для редких специализированных задач (защита заголовков QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Фиксированные константы
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — число раундов
    AES128_NK,                   // 4  — длина ключа в словах u32
    AES128_RK_WORDS,             // 44 — всего слов u32 для раундовых ключей

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Типизированные ключи и состояние раундовых ключей
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Операции
    aes128_encrypt_block,
    aes256_encrypt_block,
    aes128_decrypt_block,
    aes256_decrypt_block,
};

implement RoundKeys128 {
    public fn expand(key: &AesKey128) -> RoundKeys128;
}

implement RoundKeys256 {
    public fn expand(key: &AesKey256) -> RoundKeys256;
}

public fn aes128_encrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_encrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
public fn aes128_decrypt_block(rk: &RoundKeys128, block: &mut [Byte; 16]);
public fn aes256_decrypt_block(rk: &RoundKeys256, block: &mut [Byte; 16]);
```

### Концепции — раундовые ключи, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES обрабатывает каждый 16-байтовый блок следующим образом:

1. **Начальное добавление ключа** (XOR блока с раундовым ключом 0).
2. Несколько **полных раундов** (9 для AES-128, 13 для AES-256), каждый из которых состоит из:
   - **SubBytes** — замена каждого байта по фиксированной S-box из 256 элементов.
   - **ShiftRows** — циклический сдвиг позиций байтов в матрице состояния.
   - **MixColumns** — умножение каждого столбца на фиксированный многочлен в GF(2^8). Перемешивает каждый байт по всему столбцу.
   - **AddRoundKey** — XOR со следующим раундовым ключом.
3. **Финальный раунд**, идентичный полному раунду, но без MixColumns.

Последовательность раундовых ключей (44 `UInt32` для AES-128, 60 для AES-256) разворачивается один раз из ключа шифрования через `RoundKeys128.expand` или `RoundKeys256.expand`. Их сохранение позволяет блочным операциям не вычислять ключи заново на каждом блоке.

### Быстрый пример — шифрование одного блока {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Appendix C.1 — канонический тестовый вектор AES-128.
    let key: AesKey128 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
    ];
    let rk = RoundKeys128.expand(&key);

    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes128_encrypt_block(&rk, &mut block);

    // block == 69c4e0d86a7b0430d8cdb78070b4c55a (hex)
    block
}
```

### AES-256 {#aes-256}

```verum
mount core.security.cipher.aes.{AesKey256, RoundKeys256, aes256_encrypt_block};

fn encrypt_one_block_256() -> [Byte; 16] {
    let key: AesKey256 = [
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07,
        0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f,
        0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17,
        0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f,
    ];
    let rk = RoundKeys256.expand(&key);
    let mut block: [Byte; 16] = [
        0x00, 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77,
        0x88, 0x99, 0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff,
    ];
    aes256_encrypt_block(&rk, &mut block);
    // block == 8ea2b7ca516745bfeafc49904b496089
    block
}
```

### Одноблочное расшифрование (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` и `aes256_decrypt_block` реализуют обратный шифр по FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`), проходя по **тому же** развёрнутому расписанию `RoundKeys128` / `RoundKeys256` в обратном порядке раундов, поэтому вызывающему коду не требуется отдельное расписание ключей для расшифрования.

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128,
    aes128_encrypt_block, aes128_decrypt_block,
};

fn roundtrip_block(key: &AesKey128, plain: [Byte; 16]) -> [Byte; 16] {
    let rk = RoundKeys128.expand(key);
    let mut block = plain;
    aes128_encrypt_block(&rk, &mut block);
    aes128_decrypt_block(&rk, &mut block);
    block
}
```

Современные режимы AEAD, такие как AES-GCM, основаны на режиме счётчика и вызывают только `aes128_encrypt_block` / `aes256_encrypt_block` как для шифрования, так и для расшифрования. Обратные блочные функции предназначены для взаимодействия с протоколами блочных режимов; для данных приложения всегда предпочитайте [`core.security.aead`](/ru/docs/stdlib/security/aead).

### Почему нет AES-192? {#why-no-aes-192}

AES-192 предлагает стойкость между AES-128 и AES-256 ценой неудобного размера ключа (24 байта), который редко встречается в протоколах. Ни TLS 1.3, ни QUIC не согласовывают AES-192. Его исключение сокращает поверхность аудита.

### Глубокий разбор алгоритма — для специалистов {#algorithm-deep-dive-for-professionals}

#### Развёртывание ключа (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Для AES-128 (Nk = 4, Nr = 10, всего `Nk × (Nr+1) = 44` слова u32):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Для AES-256 (Nk = 8, Nr = 14, всего `4 * 15 = 60` слов) цикл также выполняет `if i mod Nk == 4: temp = SubWord(temp)`, чтобы соответствовать спецификации — этот дополнительный SubWord каждые 4 слова компенсирует более длинное расписание ключей.

Реализации `RoundKeys128.expand` и `RoundKeys256.expand` в Verum представляют собой прямой перевод этого алгоритма.

#### Раундовая функция (FIPS 197 §5.1 и §5.3) {#round-function-fips-197-5-1-5-3}

Прямой раунд читает 16 байтов состояния через 256-байтовую прямую таблицу S-box (`SBOX`), напрямую отображает индексы столбцов ShiftRows, применяет MixColumns и выполняет XOR с раундовым ключом.

**MixColumns** умножает каждый столбец на `{03}x^3 + {01}x^2 + {01}x + {02}` в GF(2^8). Вспомогательная функция `xtime` реализует умножение на `{02}` (сдвиг влево с неприводимым многочленом `{1b}`); `xtime(x) ^ x` даёт `{03}x`. Обратный раунд использует `INV_SBOX` и комбинирует `xtime`, формируя множители `{09}`, `{0b}`, `{0d}`, `{0e}` в GF(2^8) для `InvMixColumns`.

#### Арифметика конечного поля {#field-arithmetic}

Элементы GF(2^8) представлены типом `Byte` (беззнаковое 8-битное число). Неприводимым многочленом для AES является `x^8 + x^4 + x^3 + x + 1` (= `0x11b` как 9-битное значение). Функция `xtime` сдвигает значение влево на 1, накладывает 8-битную маску, проверяет старший бит (`b & 0x80`) и при его установке выполняет XOR с `0x1B`.

### Побочные каналы {#side-channels}

Модуль `core/security/cipher/aes.vr` поставляет эталонную реализацию на чистом Verum с использованием 256-байтовых таблиц подстановки (`SBOX` и `INV_SBOX`) и зависящего от данных ветвления в `xtime`. **Табличные обращения к 256-байтовой S-box уязвимы к атакам по времени доступа к кэшу на общем оборудовании** — злоумышленник, работающий на том же физическом CPU, может наблюдать обращения к строкам кэша и статистически восстанавливать байты ключа. Подмена на аппаратные инструкции AES-NI / ARMv8 Crypto Extension не входит в состав эталонного модуля на чистом Verum.

Когда требуется программное выполнение за постоянное время на общем или недоверенном оборудовании без аппаратных инструкций AES, предпочитайте **ChaCha20** (через [`core.security.aead.chacha20_poly1305`](/ru/docs/stdlib/security/aead#chacha20-poly1305)), использующий только ARX-операции с постоянным временем выполнения.

### Тестовые векторы — FIPS 197 Appendix C {#test-vectors-fips-197-appendix-c}

Векторы прямого и обратного одноблочного шифрования для AES-128 (FIPS 197 Appendix C.1) и AES-256 (Appendix C.3) совпадают с опубликованными результатами FIPS 197 как при выполнении в интерпретаторе, так и в AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Что такое ChaCha20? {#what-is-chacha20}

ChaCha20 — потоковый шифр Даниэля Дж. Бернштейна, стандартизированный в [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439). Ключевые особенности:

- 256-битный ключ, 96-битный nonce (вариант IETF), 32-битный счётчик.
- Формирует 64-байтовый блок ключевого потока для каждой тройки (ключ, счётчик, nonce).
- Шифрование = открытый текст XOR ключевой поток. Расшифрование идентично.
- **Естественным образом выполняется за постоянное время в ПО.** Никаких таблиц, никаких ветвлений, зависящих от данных. Только ADD / XOR / ROT над 32-битными словами.

Предпочтительный выбор для:

- Платформ без аппаратного AES (мобильные, встраиваемые системы, старые CPU).
- Ситуаций, где критично предсказуемое программное выполнение за постоянное время.
- Набора шифров `TLS_CHACHA20_POLY1305_SHA256` в TLS 1.3.

### API {#api-1}

```verum
mount core.security.cipher.chacha20.{
    KEY_SIZE,       // 32
    NONCE_SIZE,     // 12
    BLOCK_SIZE,     // 64
    ChaChaKey,      // [Byte; 32]
    ChaChaNonce,    // [Byte; 12]
    chacha20_block,
    chacha20_xor,
};

public fn chacha20_block(
    key: &ChaChaKey,
    counter: UInt32,
    nonce: &ChaChaNonce,
) -> [Byte; 64];

public fn chacha20_xor(
    key: &ChaChaKey,
    initial_counter: UInt32,
    nonce: &ChaChaNonce,
    data: &[Byte],
    out: &mut List<Byte>,
);
```

### Быстрый пример — сырой ключевой поток {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Быстрый пример — шифрование и расшифрование сообщения {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 согласно RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Расшифрование идентично — XOR является собственным обращением
    xor_stream(key, nonce, ct.as_slice())
}
```

### Начальное значение счётчика {#counter-starting-value}

- Счётчик **0** зарезервирован для выведения одноразового ключа Poly1305 в конструкции AEAD ChaCha20-Poly1305.
- Счётчик **1** — точка начала шифрования основного тела сообщения.

Если вы используете сырой ChaCha20 вне AEAD, начинайте со счётчика `counter = 0`, если нужен полный ключевой поток; начинайте со счётчика `counter = 1`, если следуете соглашениям RFC 8439 для совместимости.

### Алгоритм — для специалистов {#algorithm-for-professionals}

#### Матрица состояния (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 работает с матрицей 4×4 из `UInt32`:

```
row 0:  c   c   c   c       константы "expand 32-byte k" в little-endian
row 1:  k0  k1  k2  k3      слова ключа 0..4
row 2:  k4  k5  k6  k7      слова ключа 4..8
row 3:  n0  n1  n2  n3      n0 = счётчик, n1..n3 = nonce
```

#### Четверть-раунд (Quarter-round) {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Один двойной раунд применяет четверть-раунд к:

- Четырём столбцовым четвёркам: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Четырём диагональным четвёркам: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Всего 20 раундов (= 10 столбцовых + 10 диагональных). После раундов прибавьте исходное состояние обратно (32-битное сложение с переносом по модулю 2^32) и сериализуйте в little-endian → 64 байта.

#### Изменение счётчика и nonce {#counter-and-nonce-evolution}

На каждом блоке `counter` увеличивается на 1 (с переполнением; вызывающие протоколы, такие как TLS и QUIC, обеспечивают ограничение не более 2^32 × 64 байт открытого текста на один nonce, чтобы счётчик никогда не оборачивался для одной пары ключа и nonce). Значение nonce остаётся фиксированным для всего сообщения.

### Профиль побочных каналов ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 изначально работает за постоянное время в ПО — без обращений к таблицам и без ветвлений по секретам. Модуль `core/security/cipher/chacha20.vr` реализует раунды исключительно с помощью 32-битного сложения с переполнением, XOR и циклического сдвига битов, сохраняя выполнение за постоянное время на чистом Verum без специального оборудования.

### Тестовые векторы — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 bytes, ascending)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/cipher/aes.vr` | Ядро блочного шифрования и расшифрования AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Блок ChaCha20 + поток XOR |

## Связанные модули {#related-modules}

- [`core.security.aead.aes_gcm`](/ru/docs/stdlib/security/aead#aes-gcm) — AES в режиме GCM с аутентификацией.
- [`core.security.aead.chacha20_poly1305`](/ru/docs/stdlib/security/aead#chacha20-poly1305) — ChaCha20 в паре с Poly1305.
- [`core.mac.poly1305`](/ru/docs/stdlib/mac#poly1305) — одноразовый аутентификатор, используемый в паре с ChaCha20 в AEAD.

## Ссылки {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — спецификация ChaCha20
- Бернштейн, [«ChaCha, a variant of Salsa20»](https://cr.yp.to/chacha.html) (2008)
- Деймен и Реймен, *The Design of Rijndael* (2002) — книга о проектировании AES.
