---
sidebar_position: 5
title: "cipher — AES + ChaCha20"
description: "Примітиви блокового шифру (AES) та потокового шифру (ChaCha20). Використовуються внутрішньо конструкціями AEAD; безпосередньо застосовуються рідко."
status: unverified
status_detail: "Кільце 1.5 (byte-primitive). Реалізації AES-128/256 та ChaCha20 чистою мовою Verum. Набори тестів відповідності залишаються неверифікованими в реєстрі; одноблокові вектори AES FIPS 197 проходять в інтерпретаторі та AOT, а ChaCha20 проходить в інтерпретаторі."
locale: "uk"
canonicalId: "stdlib/security/cipher"
canonicalSha256: "d434d404b2523e43"
slug: "/uk/docs/stdlib/security/cipher"
---

# `core.security.cipher` — симетричні шифри {#core-security-cipher-symmetric-ciphers}

**Кільце 1.5 (`byte-primitive`) — блоковий шифр AES-128/256 та потоковий шифр ChaCha20 чистою мовою Verum**

## Швидкий старт {#quick-start}

Зашифруйте та розшифруйте один 16-байтний блок за допомогою тестового вектора NIST FIPS 197 Appendix B (для даних застосунку надавайте перевагу [`core.security.aead`](/uk/docs/stdlib/security/aead)):

```verum
mount core.security.cipher.aes.{
    AesKey128, RoundKeys128, aes128_encrypt_block, aes128_decrypt_block,
};

fn main() {
    // Ключ і блок відкритого тексту за NIST FIPS 197 Appendix B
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
    // Шифротекст FIPS 197 Appendix B починається з 0x39, 0x25, 0x84, 0x1d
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

## Два шифри, обидва використовуються через AEAD {#two-ciphers-both-used-through-aead}

Verum постачає два симетричні шифри, кожен із різної *родини*:

- **AES** — *блоковий шифр*. Шифрує або розшифровує по одному блоку
  фіксованого розміру (16 байтів) за раз. Блокові шифри стають придатними
  схемами шифрування лише тоді, коли обгорнуті в *режим роботи* (CTR, GCM,
  CBC, ECB, …).
- **ChaCha20** — *потоковий шифр*. Генерує ключовий потік (keystream), який
  додається через XOR до відкритого тексту. Природно шифрує довільну довжину;
  без блоків, без доповнення (padding).

У продакшен-коді на Verum ви майже ніколи не використовуватимете їх напряму —
натомість звертатиметеся до шару [`aead`](/uk/docs/stdlib/security/aead), який
поєднує кожен шифр із автентифікатором та надає повний API `seal`/`open`,
потрібний для TLS 1.3 і QUIC.

Цей модуль існує з таких причин:

1. Конструкціям AEAD потрібне чисте, ізольоване, придатне для аудиту ядро шифру.
   Відокремлення шифру від автентифікації робить слід аудиту прозорішим.
2. Деякі протоколи правомірно використовують сирі шифри — наприклад, **захист
   заголовків** QUIC застосовує одноблоковий AES (без режиму) для маскування
   номерів пакетів. Це будується безпосередньо на `aes.vr`, в обхід шару AEAD.
3. У рідкісних випадках застосунку потрібне спеціалізоване застосування XOR із
   ключовим потоком (наприклад, власні потокові протоколи).

Якщо вам потрібно шифрувати дані застосунку, **пропустіть цю сторінку й
використовуйте [`aead`](/uk/docs/stdlib/security/aead).**

## Який шифр під капотом? {#which-cipher-underneath}

Вибір проявляється переважно на рівні шару AEAD:

| AEAD | Базовий шифр | Поведінка за сталого часу у програмному забезпеченні |
|---|---|---|
| AES-128-GCM | AES-128 | Таблична еталонна реалізація на чистому Verum (див. [Побічні канали](#side-channels)) |
| AES-256-GCM | AES-256 | Таблична еталонна реалізація на чистому Verum (256-бітний ключ) |
| ChaCha20-Poly1305 | ChaCha20 | Природно виконується за сталий час у чистому ПЗ (лише ARX, без звернень до таблиць) |

Рекомендації щодо вибору:

- Надавайте перевагу **ChaCha20-Poly1305**, коли потрібна передбачувана
  поведінка за сталого часу у чистому програмному забезпеченні або під час
  розгортання на різнорідному обладнанні.
- Використовуйте **AES-128-GCM** або **AES-256-GCM**, коли сумісність із
  протоколом вимагає AES-GCM (наприклад, набори шифрів TLS 1.3 / QUIC) або
  коли обов’язковим є 256-бітний запас стійкості ключа.

---

## AES — `core.security.cipher.aes` {#aes}

### Що таке AES? {#what-is-aes}

AES (Advanced Encryption Standard) — найпоширеніший у світі симетричний шифр.
NIST FIPS 197, 2001. Розмір блоку — 128 бітів, розміри ключа — 128/192/256 бітів.
Verum підтримує 128 і 256 — AES-192 навмисно виключено, оскільки жоден сучасний
протокол його не узгоджує.

AES сам по собі не є схемою шифрування — це псевдовипадкова перестановка (PRP).
Ви подаєте йому 16-байтний блок + ключ, він повертає 16-байтний перетворений блок.
Щоб шифрувати довші дані, його поєднують із **режимом роботи** — CTR/GCM для AEAD,
CBC для сумісності зі спадщиною, одноблоковий ECB лише для рідкісних
спеціалізованих випадків (захист заголовків QUIC).

### API {#api}

```verum
mount core.security.cipher.aes.{
    // Фіксовані константи
    BLOCK_SIZE,                  // 16
    AES128_KEY_SIZE,             // 16
    AES128_NR,                   // 10 — кількість раундів
    AES128_NK,                   // 4  — довжина ключа у 32-бітних словах
    AES128_RK_WORDS,             // 44 — усього 32-бітних слів раундових ключів

    AES256_KEY_SIZE,             // 32
    AES256_NR,                   // 14
    AES256_NK,                   // 8
    AES256_RK_WORDS,             // 60

    // Типізовані ключі та стан раундових ключів
    AesKey128,                   // [Byte; 16]
    AesKey256,                   // [Byte; 32]
    RoundKeys128,                // { w: [UInt32; 44] }
    RoundKeys256,                // { w: [UInt32; 60] }

    // Операції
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

### Концепції — раундові ключі, SubBytes, ShiftRows, MixColumns {#concepts-round-keys-subbytes-shiftrows-mixcolumns}

AES обробляє кожен 16-байтний блок так:

1. **Початкове додавання ключа** (XOR блоку з раундовим ключем 0).
2. Певна кількість **повних раундів** (9 для AES-128, 13 для AES-256),
   кожен із яких складається з:
   - **SubBytes** — заміна кожного байта через фіксовану S-таблицю на 256 записів.
   - **ShiftRows** — циклічний зсув позицій байтів у матриці стану.
   - **MixColumns** — множення кожного стовпця на фіксований многочлен
     у GF(2^8). Розсіює кожен байт по всьому стовпцю.
   - **AddRoundKey** — XOR із наступним раундовим ключем.
3. **Фінальний раунд**, ідентичний повному раунду, але без MixColumns.

Послідовність раундових ключів (44 `UInt32` для AES-128, 60 для AES-256)
розгортається один раз із ключа шифру через `RoundKeys128.expand` або
`RoundKeys256.expand`. Їхнє збереження дозволяє блоковим операціям пропускати
повторне виведення для кожного блоку.

### Швидкий приклад — шифрування одного блоку {#quick-example-encrypt-one-block}

```verum
mount core.security.cipher.aes.{AesKey128, RoundKeys128, aes128_encrypt_block};

fn encrypt_one_block() -> [Byte; 16] {
    // FIPS 197 Додаток C.1 — канонічний тестовий вектор AES-128.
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

### Одноблокове розшифрування (FIPS 197 §5.3) {#single-block-decryption-fips-197-5-3}

`aes128_decrypt_block` та `aes256_decrypt_block` реалізують обернений шифр
FIPS 197 §5.3 (`InvShiftRows` → `InvSubBytes` → `AddRoundKey` → `InvMixColumns`),
проходячи **той самий** розгорнутий розклад ключів `RoundKeys128` / `RoundKeys256`
у зворотному порядку раундів, тому викликачам не потрібен окремий розклад ключів
для розшифрування.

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

Сучасні режими AEAD, такі як AES-GCM, базуються на режимі лічильника й
викликають лише `aes128_encrypt_block` / `aes256_encrypt_block` як для
шифрування, так і для розшифрування. Обернені блокові функції призначені для
викликачів, які взаємодіють із протоколами блокових режимів; для даних
застосунку завжди надавайте перевагу
[`core.security.aead`](/uk/docs/stdlib/security/aead).

### Чому немає AES-192? {#why-no-aes-192}

AES-192 пропонує стійкість між AES-128 та AES-256 ціною незручного
розміру ключа (24 байти), що рідко зустрічається в протоколах. TLS 1.3 не
узгоджує AES-192, і QUIC його не узгоджує. Виключення AES-192 зменшує
поверхню аудиту.

### Поглиблений розгляд алгоритму — для фахівців {#algorithm-deep-dive-for-professionals}

#### Розгортання ключа (FIPS 197 §5.2) {#key-expansion-fips-197-5-2}

Для AES-128 (Nk = 4, Nr = 10, усього `Nk × (Nr+1) = 44` 32-бітних слова):

```
W[0..Nk] = key[0..4] as u32 words, big-endian
for i in Nk..44:
    temp = W[i-1]
    if i mod Nk == 0:
        temp = SubWord(RotWord(temp)) XOR Rcon[i / Nk]
    W[i] = W[i - Nk] XOR temp
```

Для AES-256 (Nk = 8, Nr = 14, усього `4 * 15 = 60` слів) цикл також
виконує `if i mod Nk == 4: temp = SubWord(temp)` відповідно до специфікації —
цей додатковий SubWord кожні 4 слова компенсує довший розклад ключів.

`RoundKeys128.expand` та `RoundKeys256.expand` у Verum є прямими перекладами
цього алгоритму.

#### Раундова функція (FIPS 197 §5.1 і §5.3) {#round-function-fips-197-5-1-5-3}

Прямий раунд зчитує 16 байтів стану через 256-байтну пряму S-таблицю (`SBOX`),
безпосередньо відображає індекси стовпців ShiftRows, застосовує MixColumns і
виконує XOR із раундовим ключем.

**MixColumns** множить кожен стовпець на `{03}x^3 + {01}x^2 + {01}x + {02}` у
GF(2^8). Допоміжна функція `xtime` реалізує множення на `{02}` (зсув ліворуч із
многочленом зведення `{1b}`); `xtime(x) ^ x` дає `{03}x`. Обернений раунд
використовує `INV_SBOX` і компонує `xtime` для утворення множників GF(2^8)
`{09}`, `{0b}`, `{0d}`, `{0e}` для `InvMixColumns`.

#### Арифметика поля {#field-arithmetic}

Елементи GF(2^8) подаються як `Byte` (беззнакові 8-бітні). Многочлен зведення
для AES — `x^8 + x^4 + x^3 + x + 1` (= `0x11b` як 9-бітне значення). `xtime`
виконує зсув ліворуч на 1, накладає маску до 8 бітів, перевіряє старший біт
(`b & 0x80`) і за його наявності умовно виконує XOR із `0x1B`.

### Побічні канали {#side-channels}

`core/security/cipher/aes.vr` постачає еталонну реалізацію на чистому Verum, що
використовує 256-байтні таблиці підстановки (`SBOX` та `INV_SBOX`) і залежне
від даних розгалуження в `xtime`. **Звернення до 256-байтної S-таблиці вразливі
до атак за часом доступу до кешу на спільному обладнанні** — зловмисник,
розміщений на тому самому фізичному CPU, може спостерігати звернення до рядків
кешу й статистично відновлювати байти ключа. Апаратна підміна на AES-NI /
ARMv8 Crypto Extension не входить до еталонного модуля на чистому Verum.

Коли на спільному або недовіреному обладнанні без апаратних інструкцій AES
потрібне програмне виконання за сталого часу, надавайте перевагу **ChaCha20**
(через
[`core.security.aead.chacha20_poly1305`](/uk/docs/stdlib/security/aead#chacha20-poly1305)),
який використовує лише операції ARX за сталого часу.

### Тестові вектори — FIPS 197 Додаток C {#test-vectors-fips-197-appendix-c}

Вектори зворотного циклу одноблокового шифрування й розшифрування AES-128
(FIPS 197 Додаток C.1) та AES-256 (Додаток C.3) збігаються з опублікованими
результатами FIPS 197 як в інтерпретаторі, так і при виконанні AOT.

---

## ChaCha20 — `core.security.cipher.chacha20` {#chacha20}

### Що таке ChaCha20? {#what-is-chacha20}

ChaCha20 — це потоковий шифр Деніела Дж. Бернштейна (Daniel J. Bernstein),
стандартизований у [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439).
Ключові характеристики:

- 256-бітний ключ, 96-бітний nonce (варіант IETF), 32-бітний лічильник.
- Генерує 64-байтний блок ключового потоку для кожної трійки (ключ, лічильник, nonce).
- Шифрування = відкритий текст XOR ключовий потік. Розшифрування ідентичне.
- **Природно працює за сталий час у програмному забезпеченні.** Жодних таблиць,
  жодних розгалужень, залежних від даних. Лише ADD / XOR / ROT над 32-бітними словами.

Кращий вибір для:

- Платформ без апаратного AES (мобільні, вбудовані, старіші CPU).
- Ситуацій, де важливе передбачуване програмне виконання за сталого часу.
- Набору шифрів `TLS_CHACHA20_POLY1305_SHA256` у TLS 1.3.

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

### Швидкий приклад — сирий ключовий потік {#quick-example-raw-keystream}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_block};

fn derive_block() -> [Byte; 64] {
    let key: ChaChaKey = [0; 32];
    let nonce: ChaChaNonce = [0; 12];
    chacha20_block(&key, 1, &nonce)
}
```

### Швидкий приклад — шифрування та розшифрування повідомлення {#quick-example-encrypt-and-decrypt-a-message}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce, chacha20_xor};

fn xor_stream(key: &ChaChaKey, nonce: &ChaChaNonce, input: &[Byte]) -> List<Byte> {
    let mut out = List.with_capacity(input.len());
    chacha20_xor(key, 1, nonce, input, &mut out);   // counter=1 згідно з RFC 8439
    out
}

fn roundtrip(key: &ChaChaKey, nonce: &ChaChaNonce, pt: &[Byte]) -> List<Byte> {
    let ct = xor_stream(key, nonce, pt);
    // Розшифрування ідентичне — XOR є оберненим до самого себе
    xor_stream(key, nonce, ct.as_slice())
}
```

### Початкове значення лічильника {#counter-starting-value}

- Лічильник **0** зарезервовано для виведення одноразового ключа Poly1305
  в AEAD ChaCha20-Poly1305.
- З лічильника **1** починається шифрування тіла повідомлення.

Якщо ви використовуєте сирий ChaCha20 поза AEAD, починайте з `counter = 0`,
коли потрібен увесь ключовий потік; починайте з `counter = 1`, якщо
дотримуєтеся конвенцій RFC 8439 для сумісності.

### Алгоритм — для фахівців {#algorithm-for-professionals}

#### Матриця стану (RFC 8439 §2.3) {#the-state-matrix-rfc-8439-2-3}

ChaCha20 оперує над матрицею 4×4 із `UInt32`:

```
row 0:  c   c   c   c       константи "expand 32-byte k" у little-endian
row 1:  k0  k1  k2  k3      слова ключа 0..4
row 2:  k4  k5  k6  k7      слова ключа 4..8
row 3:  n0  n1  n2  n3      n0 = лічильник, n1..n3 = nonce
```

#### Чверть-раунд {#quarter-round}

```text
quarter_round(a, b, c, d):
    a += b;  d ^= a;  d = d.rotate_left(16);
    c += d;  b ^= c;  b = b.rotate_left(12);
    a += b;  d ^= a;  d = d.rotate_left(8);
    c += d;  b ^= c;  b = b.rotate_left(7);
```

Один подвійний раунд застосовує чверть-раунд до:

- Чотирьох четвірок стовпців: (0,4,8,12), (1,5,9,13), (2,6,10,14), (3,7,11,15).
- Чотирьох діагональних четвірок: (0,5,10,15), (1,6,11,12), (2,7,8,13), (3,4,9,14).

Усього 20 раундів (= 10 стовпцевих + 10 діагональних). Після раундів додайте
назад початковий стан (32-бітне додавання з циклічним переповненням) і
серіалізуйте в little-endian → 64 байти.

#### Зміна лічильника та nonce {#counter-and-nonce-evolution}

Для кожного блоку `counter` збільшується на 1 (із циклічним переповненням;
викликачі, як-от TLS і QUIC, забезпечують максимум 2^32 × 64 байти відкритого
тексту на один nonce, щоб лічильник ніколи не переповнювався за тієї самої пари
ключа й nonce). Nonce залишається фіксованим для всього повідомлення.

### Профіль побічних каналів ChaCha20 {#chacha20-side-channel-profile}

ChaCha20 за своєю природою виконується за сталий час у програмному забезпеченні —
без пошуків у таблицях і без розгалужень за секретами. `core/security/cipher/chacha20.vr`
реалізує раунди виключно за допомогою 32-бітного додавання з циклічним
переповненням, XOR та бітових циклічних зсувів, зберігаючи виконання за сталого
часу на чистому Verum без спеціального обладнання.

### Тестові вектори — RFC 8439 §2.3.2 {#test-vectors-rfc-8439-2-3-2}

```text
key   = 00010203040506070809...1f (32 байти за зростанням)
nonce = 000000090000004a00000000
counter = 1
block =
    10f1e7e4d13b5915500fdd1fa32071c4 c7d1f4c733c068030422aa9ac3d46c4e
    d2826446079faa0914c2d705d98b02a2 b5129cd1de164eb9cbd083e8a2503c4e
```

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/cipher/aes.vr` | Ядро блокового шифрування й розшифрування AES-128 + AES-256 |
| `core/security/cipher/chacha20.vr` | Блок ChaCha20 + потік XOR |

## Пов’язані модулі {#related-modules}

- [`core.security.aead.aes_gcm`](/uk/docs/stdlib/security/aead#aes-gcm)
  — AES у режимі GCM із автентифікацією.
- [`core.security.aead.chacha20_poly1305`](/uk/docs/stdlib/security/aead#chacha20-poly1305)
  — ChaCha20 у парі з Poly1305.
- [`core.mac.poly1305`](/uk/docs/stdlib/mac#poly1305)
  — одноразовий автентифікатор у парі з ChaCha20 в AEAD.

## Джерела {#references}

- [NIST FIPS PUB 197](https://doi.org/10.6028/NIST.FIPS.197) — AES
- [RFC 8439 §2](https://datatracker.ietf.org/doc/html/rfc8439#section-2) — специфікація ChaCha20
- Bernstein, [«ChaCha, a variant of Salsa20»](https://cr.yp.to/chacha.html) (2008)
- Daemen & Rijmen, *The Design of Rijndael* (2002) — книга про проєктування AES.
