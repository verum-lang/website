---
sidebar_position: 6
title: aead — AEAD-шифри (AES-GCM, ChaCha20-Poly1305)
description: Автентифіковане шифрування з асоційованими даними. AES-128/256-GCM та ChaCha20-Poly1305. Рівень AEAD, який використовується в TLS 1.3 та QUIC.
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Реалізації AES-GCM та ChaCha20-Poly1305 чистою мовою Verum. Набори тестів залишаються неверифікованими в інвентарі відповідності; тести відомих відповідей інтерпретатора проходять, тоді як нативний AOT має спільні обмеження пониження полів упакованих масивів байтів."
locale: "uk"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/uk/docs/stdlib/security/aead"
---

# `core.security.aead` — автентифіковане шифрування {#core-security-aead-authenticated-encryption}

**Кільце 1.5 (`byte-primitive`) — Автентифіковане шифрування з асоційованими даними чистою мовою Verum**

## Швидкий старт {#quick-start}

Зашифруйте та розшифруйте повідомлення за допомогою `chacha20_poly1305_seal` / `chacha20_poly1305_open` і переконайтеся, що підміна асоційованих даних (AAD) призводить до помилки автентифікації:

```verum
mount core.security.aead.chacha20_poly1305.{
    chacha20_poly1305_seal, chacha20_poly1305_open,
};
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};

fn main() {
    let key: ChaChaKey = [0x42 as Byte; 32];
    let nonce: ChaChaNonce = [0x07 as Byte; 12];
    let aad: &[Byte] = b"header:v1";
    let plaintext: &[Byte] = b"hello authenticated world";

    let mut sealed: List<Byte> = [];
    chacha20_poly1305_seal(&key, &nonce, aad, plaintext, &mut sealed).unwrap();
    assert_eq(sealed.len(), plaintext.len() + 16);

    let mut opened: List<Byte> = [];
    chacha20_poly1305_open(&key, &nonce, aad, sealed.as_slice(), &mut opened).unwrap();
    assert_eq(opened.len(), plaintext.len());
    let mut i = 0;
    while i < plaintext.len() {
        assert_eq(opened[i], plaintext[i]);
        i = i + 1;
    }

    // Підміна AAD коректно призводить до помилки автентифікації
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Що таке AEAD і чому це важливо? {#what-is-aead-and-why-does-it-matter}

**AEAD** означає **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (автентифіковане шифрування з асоційованими даними). Це сучасний, *обов’язковий* спосіб
шифрування даних, які можуть бути підмінені під час передавання.

Схема AEAD виконує три дії за один виклик:

1. **Шифрує** відкритий текст → шифротекст (використовуючи спільний ключ + унікальний
   nonce).
2. **Автентифікує** шифротекст — створює короткий тег (16 байтів),
   який перевіряє отримувач.
3. **Автентифікує асоційовані дані (AAD)** — додаткові байти, які
   *не* шифруються, але *покриваються* тегом (заголовки пакетів,
   метадані маршрутизації тощо).

Якщо шифротекст або AAD було змінено під час передавання, розшифрування коректно
завершується помилкою `TagMismatch` — відкритий текст ніколи не розкривається.
Це запобігає цілим класам атак:

- **Інвертуванню бітів (bit-flipping)** у шифротексті (класична атака на режим CTR).
- **Атакам padding-oracle** (класична атака на режим CBC).
- **Атакам із вибраним шифротекстом (chosen-ciphertext)** загалом.

TLS 1.3 (RFC 8446) вимагає AEAD. QUIC (RFC 9001) вимагає AEAD.
Старі набори шифрів CBC «encrypt-then-MAC» у TLS 1.2 є
застарілими, оскільки це надбудова над AEAD, у якій багато реалізацій
припускалися тонких помилок під час перевірки MAC.

Якщо ви шифруєте дані, які зберігатимуться або передаватимуться: використовуйте
AEAD. Не сирий AES + сирий HMAC. Не CBC + HMAC-then-encrypt.
AEAD. Щоразу.

## Два AEAD — одна форма API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                     API AEAD (однакова форма для обох)           │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // ciphertext || tag     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Чистий Verum      │              │  Чистий Verum (ARX)      │
   │  Базовий TLS/QUIC  │              │  Сталочасовий у ПЗ       │
   └────────────────────┘              └──────────────────────────┘
```

Обидва AEAD надають однаковий контракт `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, повертаючи
`Result<(), GcmError>` для AES-GCM і `Result<(), AeadError>` для
ChaCha20-Poly1305.

## Який AEAD варто використовувати? {#which-aead-should-i-use}

| Сценарій | Рекомендація |
|---|---|
| Сервер з AES-NI, масове шифрування | AES-128-GCM або AES-256-GCM |
| Мобільний клієнт, чутливий до заряду батареї | ChaCha20-Poly1305 |
| Вбудована система без прискорення AES | ChaCha20-Poly1305 |
| Потрібна довгострокова (50+ років) безпека | AES-256-GCM |
| Зберігання даних у спокої (at rest) | будь-який — зазвичай AES-256-GCM |
| Сумісність із TLS 1.3 | узгоджується під час рукостискання |
| Сумісність із QUIC | успадковує узгодження TLS 1.3 |

У разі сумнівів **дотримуйтеся рекомендацій специфікації протоколу**. Для
нових систем без обмежень протоколу — **AES-128-GCM на хостах
з AES-NI, ChaCha20-Poly1305 на хостах без нього**, що саме і
узгоджує TLS 1.3 на практиці.

## Три жорсткі правила — прочитайте двічі {#the-three-hard-rules-read-twice}

1. **Ніколи не використовуйте повторно nonce з тим самим ключем.** Жодного разу. Повторне
   використання nonce *катастрофічно* ламає як AES-GCM, так і ChaCha20-Poly1305
   — зловмисник може відновити ключ автентифікації та підробляти
   довільні повідомлення. Стандартна бібліотека надає AES-GCM та
   ChaCha20-Poly1305; схеми, стійкі до повторного використання nonce, такі як
   AES-GCM-SIV і XChaCha20-Poly1305 із розширеним nonce, наразі не надаються.
   Для кожного постачуваного шифру nonce мають бути **унікальними для кожної
   пари (ключ, повідомлення)**.

2. **Ніколи не обрізайте тег.** Повний 16-байтовий тег є
   гарантією автентифікації. Скорочення до 8 або 12 байтів
   різко послаблює межу стійкості до підробки.

3. **Ніколи не розкривайте частковий відкритий текст із невдалого розшифрування.** Бібліотека
   вже забезпечує це: `decrypt` перевіряє тег *до*
   розкриття будь-якого відкритого тексту. Якщо ви викликаєте нижньорівневі примітиви
   напряму, ви повинні зберегти цей інваріант.

Це не специфічні особливості Verum — це універсальні правила AEAD.
Кожне безпечне розгортання AEAD дотримується їх.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Що таке AES-GCM? {#what-is-aes-gcm}

AES-GCM поєднує AES у **режимі лічильника (Counter mode)** (для конфіденційності) із
**GHASH** (поліноміальним геш-MAC над GF(2^128)). Визначено в
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Стандартизовано в TLS починаючи з версії 1.2 та є обов’язковим у TLS 1.3.

### API {#api}

```verum
mount core.security.aead.aes_gcm.{
    Aes128Gcm, Aes256Gcm,
    GcmError,
    GCM_IV_LEN,                 // 12
    GCM_TAG_LEN,                // 16
    GCM_MAX_PT_BYTES_PER_NONCE, // 68_719_476_704 (2^36 - 32)
    aes128_gcm_seal, aes128_gcm_open,
    aes256_gcm_seal, aes256_gcm_open,
};

public type GcmError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement Aes128Gcm {
    public fn new(key: &AesKey128) -> Aes128Gcm;

    public fn encrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        iv: &[Byte; 12],
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), GcmError>;
}

// Aes256Gcm — ідентична форма; ключ має тип &AesKey256 (32 байти)
```

### 12-байтовий IV — конвенція TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Наш API **приймає лише** 12-байтові IV. NIST SP 800-38D також допускає
IV довільної довжини через внутрішнє виведення `GHASH(IV || 0^s || len(IV))`,
проте:

- 12-байтові IV використовують пряму конструкцію `J_0 = IV || 0x00000001`
  (швидше, простіше).
- Кожен сучасний протокол (TLS 1.3, QUIC, базовий матеріал GCM-SIV,
  IPsec ESP) стандартизується на довжині 12.
- Нестандартні довжини IV є пасткою для зловживання: резервне виведення GHASH
  коштує зайвий блок AES-ECB і заплутує
  модель унікальності nonce.

Відкриваючи лише 12-байтовий шлях, ми ускладнюємо випадкове
повторне використання nonce.

### Швидкий приклад {#quick-example}

```verum
mount core.security.cipher.aes.{AesKey128};
mount core.security.aead.aes_gcm.{Aes128Gcm, GcmError};

fn round_trip(
    key: &AesKey128,
    iv: &[Byte; 12],
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, GcmError> {
    let cipher = Aes128Gcm.new(key);

    // Запечатування
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … надіслати ct + tag (і aad) мережею …

    // Розпечатування
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 байти з вашого сховища ключів
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// ідентичний API encrypt/decrypt до Aes128Gcm
```

### Алгоритм — для фахівців {#algorithm-for-professionals}

#### Налаштування {#setup}

```
H    = E_K(0^128)                    # «підключ гешування» — ключ GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # початковий лічильник (випадок 96-бітового IV)
```

#### Шифрування {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # режим лічильника, починаючи з J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # тег автентифікації
```

- `GCTR_K(counter, plain)` виконує XOR відкритого тексту з `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` — поліноміальний геш у GF(2^128) із ключем H;
  поліном зведення `x^128 + x^7 + x^2 + x + 1`.

#### Розшифрування {#decrypt}

Спершу *перевірте* тег:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Порівняння тегу використовує
[`constant_time_eq`](/uk/docs/stdlib/subtle) — це критично важливо для
запобігання атакам за часом (timing attacks), які інакше дозволили б зловмиснику підібрати
тег побайтово.

### Внутрішня будова GHASH та реалізація {#ghash-internals-and-implementation}

GHASH — це універсальний геш Вегмана–Картера в GF(2^128). Для кожного
16-байтового блока він виконує XOR в акумулятор, а потім множить
акумулятор на `H` у GF(2^128). Поліном зведення представлено
у зворотному порядку бітів як `0xE1` у старшому байті 16-байтового
блока — див. `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` — це реалізація **чистою мовою Verum** без
прошарків C FFI і без окремих прапорців апаратного прискорення.
Оскільки базовий блоковий шифр AES чистою мовою Verum використовує
таблиці підстановки S-box, надавайте перевагу `ChaCha20Poly1305`, коли
потрібне виконання за сталий час у чисто програмному режимі на спільному
обладнанні.

Для одноразового дротового фреймування (`ciphertext || tag`) модуль також
надає `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` і
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Що це таке? {#what-is-it}

Конструкція AEAD за RFC 8439, що поєднує ChaCha20 із Poly1305. Краса
цієї конструкції:

- **Poly1305 — одноразовий MAC**, але конструкція виводить
  свіжий ключ Poly1305 для кожного повідомлення з `ChaCha20(key, counter=0, nonce)`.
- Кожна унікальна пара (key, nonce) отримує власний незалежний ключ Poly1305.
  Дисципліна одноразового ключа автоматична — вам не потрібно про це
  хвилюватися.
- Дані шифруються за допомогою `ChaCha20(key, counter=1..N, nonce)`.
- Усе виконується лише на операціях ADD, XOR і цілочислового множення в
  базових примітивах. **Природно константний час у програмній реалізації.**

Саме це робить його найкращим вибором AEAD для мобільних і вбудованих систем.

### API {#api-1}

```verum
mount core.security.aead.chacha20_poly1305.{
    ChaCha20Poly1305,
    AeadError,
    KEY_SIZE,                       // 32
    NONCE_SIZE,                     // 12
    TAG_SIZE,                       // 16
    CHACHA_MAX_PT_BYTES_PER_NONCE,  // 274_877_906_880
    chacha20_poly1305_seal,
    chacha20_poly1305_open,
};

public type AeadError is
    | TagMismatch
    | InvalidInput { public reason: Text }
    | InputTooLarge { public limit_bytes: Int };

implement ChaCha20Poly1305 {
    public fn new(key: &ChaChaKey) -> ChaCha20Poly1305;

    public fn encrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        plaintext: &[Byte],
        ciphertext: &mut List<Byte>,
        tag: &mut [Byte; 16],
    );

    public fn decrypt(
        &self,
        nonce: &ChaChaNonce,
        aad: &[Byte],
        ciphertext: &[Byte],
        tag: &[Byte; 16],
        plaintext: &mut List<Byte>,
    ) -> Result<(), AeadError>;
}
```

Псевдонім типу nonce: `ChaChaNonce` із `cipher/chacha20.vr` також є
`[Byte; 12]`, тому його можна використовувати взаємозамінно з типом
`[Byte; 12]` параметрів AEAD.

### Швидкий приклад {#quick-example-1}

```verum
mount core.security.cipher.chacha20.{ChaChaKey, ChaChaNonce};
mount core.security.aead.chacha20_poly1305.{ChaCha20Poly1305, AeadError};

fn round_trip(
    key: &ChaChaKey,
    nonce: &ChaChaNonce,
    aad: &[Byte],
    pt: &[Byte],
) -> Result<List<Byte>, AeadError> {
    let aead = ChaCha20Poly1305.new(key);

    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    aead.encrypt(nonce, aad, pt, &mut ct, &mut tag);

    let mut recovered = List.with_capacity(ct.len());
    aead.decrypt(nonce, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### Алгоритм — RFC 8439 §2.8.1 {#algorithm-rfc-8439-2-8-1}

```
# Виведення одноразового ключа Poly1305 із першого блока ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Шифрування відкритого тексту, починаючи з counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Побудова входу для MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Обчислення тегу.
tag = Poly1305(poly_key, mac_data)
```

Перевірка: повторно обчисліть `tag` з отриманих ciphertext+AAD,
порівняйте з тегом із каналу передачі через `constant_time_eq`, а потім і лише
після цього розшифруйте за допомогою ChaCha20_XOR.

### Примітки щодо реалізації {#implementation-notes}

`core.security.aead.chacha20_poly1305` виконується повністю чистою мовою Verum
поверх `core.security.cipher.chacha20` та `core.mac.poly1305`, без табличних
пошуків і без окремих прапорців апаратного прискорення.
Для одноразового фреймування `ciphertext || tag` використовуйте
`chacha20_poly1305_seal` і `chacha20_poly1305_open`.

### Тестові вектори — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

```text
key       = 80 81 82 83 84 85 86 87 88 89 8a 8b 8c 8d 8e 8f
            90 91 92 93 94 95 96 97 98 99 9a 9b 9c 9d 9e 9f
nonce     = 07 00 00 00 40 41 42 43 44 45 46 47
aad       = 50 51 52 53 c0 c1 c2 c3 c4 c5 c6 c7
plain     = "Ladies and Gentlemen of the class of '99: If I could
             offer you only one tip for the future, sunscreen would be it."
ciphertext= d3 1a 8d 34 64 8e 60 db 7b 86 af bc 53 ef 7e c2
            a4 ad ed 51 29 6e 08 fe a9 e2 b5 a7 36 ee 62 d6
            3d be a4 5e 8c a9 67 12 82 fa fb 69 da 92 72 8b
            1a 71 de 0a 9e 06 0b 29 05 d6 a5 b6 7e cd 3b 36
            92 dd bd 7f 2d 77 8b 8c 98 03 ae e3 28 09 1b 58
            fa b3 24 e4 fa d6 75 94 55 85 80 8b 48 31 d7 bc
            3f f4 de f0 8e 4b 7a 9d e5 76 d2 65 86 ce c6 4b
            61 16
tag       = 1a e1 0b 59 4f 09 e2 6a 7e 90 2e cb d0 60 06 91
```

---

## Міркування безпеки — спільні для обох AEAD {#security-considerations-shared-by-both-aeads}

### Унікальність nonce — правило № 1 {#nonce-uniqueness-the-1-rule}

І AES-GCM, і ChaCha20-Poly1305 **катастрофічно ламаються**, якщо пара
(key, nonce) шифрує два різні повідомлення:

- Зловмисник виконує XOR двох шифротекстів і отримує XOR двох
  відкритих текстів — класичний злам потокового шифру.
- Гірше того, зловмисник може відновити ключ автентифікації та підробляти
  довільні повідомлення для цієї пари (key, nonce).

Стратегії гарантування унікальності:

1. **Nonce на основі лічильника** — підтримуйте 64-бітовий лічильник для кожного ключа,
   серіалізуйте його в молодші 8 байтів 12-байтового nonce. Найпоширеніша
   конструкція для TLS / QUIC.
2. **Випадкові 96-бітові nonce** — ~2^48 nonce до колізії за межею
   парадокса днів народження. Прийнятно для кількох мільярдів повідомлень на ключ.
3. **XOR із порядковим номером** — TLS 1.3 фактично виконує XOR свого
   порядкового номера запису з фіксованим для ключа статичним IV. Це
   детерміновано й водночас гарантує унікальність, доки порядковий
   номер не переповниться.

API Verum **не** забезпечує унікальність nonce примусово — це відповідальність
викликача. Якщо ви не впевнені, подивіться, як це робить ваш
цільовий протокол.

### Обмеження довжини повідомлення {#message-length-limits}

- **AES-GCM**: максимум `2^36 - 32 = ~64 ГіБ` на повідомлення. Обмеження
  випливає з 32-бітового лічильника + 128-бітового розміру блока. Змінюйте ключі
  до наближення до цієї межі.
- **ChaCha20-Poly1305**: максимум `2^38 - 64 = 274_877_906_880` байтів (~256 ГіБ) на повідомлення (`(2^32 - 1) × 64`, оскільки лічильник `0` виводить одноразовий ключ Poly1305).

На практиці TLS 1.3 змінює ключі *значно* раніше за ці межі
(кожні 2^24 ≈ 16 млн записів).

### Підробка тегу {#tag-forgery}

Обидва AEAD мають 128-бітові теги. Підробка вимагає в середньому 2^128 спроб
— це обчислювально нездійсненно. Не обрізайте теги.

### Семантика автентифікованих асоційованих даних (AAD) {#authenticated-associated-data-aad-semantics}

- AAD автентифікуються, але **не шифруються**. Вони передаються у
  відкритому вигляді.
- Типове використання: заголовки протоколів (тип запису TLS, номер пакета
  QUIC, метадані маршрутизації).
- AAD + відкритий текст криптографічно зв’язані. Зміна будь-чого з них
  без ключа → `TagMismatch`.

НЕ кладіть секрети в AAD. Це відкритий текст.

### Коли ChaCha20-Poly1305 трохи безпечніший {#when-chacha20-poly1305-is-slightly-safer}

ChaCha20-Poly1305 має одну архітектурну перевагу над AES-GCM: йому
НЕ потрібна реалізація AES за константний час (що складно
реалізувати програмно). На платформах без AES-NI еталонний AES
стає шляхом, уразливим до атак за часом кешу; ChaCha20 за своєю природою
стійкий до часових атак.

З цієї причини AWS рекомендує ChaCha20-Poly1305 для клієнтського
шифрування на мобільних пристроях, а Google віддавав йому рішучу перевагу для
QUIC на Android.

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | ChaCha20-Poly1305 AEAD |

## Пов’язані модулі {#related-modules}

- [`core.security.cipher.aes`](/uk/docs/stdlib/security/cipher#aes) — базовий блоковий шифр.
- [`core.security.cipher.chacha20`](/uk/docs/stdlib/security/cipher#chacha20) — базовий потоковий шифр.
- [`core.mac.poly1305`](/uk/docs/stdlib/mac#poly1305) — одноразовий MAC всередині ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/uk/docs/stdlib/subtle) — перевірка тегу за константний час.
- [`core.security.kdf.hkdf`](/uk/docs/stdlib/security/kdf) — зазвичай використовується для виведення ключа AEAD зі спільного секрету.

## Джерела {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — ChaCha20-Poly1305 AEAD
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — інтерфейс AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — набір шифрів TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — використання AEAD у TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — захист пакетів QUIC
- Rogaway, «Authenticated encryption and the GCM security proof» (2004)
