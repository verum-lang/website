---
sidebar_position: 6
title: "aead — шифры AEAD (AES-GCM, ChaCha20-Poly1305)"
description: "Аутентифицированное шифрование с присоединёнными данными. AES-128/256-GCM и ChaCha20-Poly1305. Уровень AEAD, используемый в TLS 1.3 и QUIC."
status: unverified
status_detail: "Ring 1.5 (byte-primitive). Реализации AES-GCM и ChaCha20-Poly1305 на чистом Verum. Наборы тестов остаются непроверенными в инвентаре соответствия; тесты известных ответов проходят в интерпретаторе, тогда как нативный AOT разделяет ограничения понижения полей упакованных байтовых массивов."
locale: "ru"
canonicalId: "stdlib/security/aead"
canonicalSha256: "b66ac55faa9e824b"
slug: "/ru/docs/stdlib/security/aead"
---

# `core.security.aead` — аутентифицированное шифрование {#core-security-aead-authenticated-encryption}

**Ring 1.5 (`byte-primitive`) — аутентифицированное шифрование с присоединёнными данными на чистом Verum**

## Быстрый старт {#quick-start}

Запечатайте и откройте сообщение с помощью `chacha20_poly1305_seal` / `chacha20_poly1305_open` и убедитесь, что подмена присоединённых данных (AAD) приводит к ошибке аутентификации:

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

    // Подмена AAD приводит к чистому отказу аутентификации
    let mut bad_out: List<Byte> = [];
    assert(chacha20_poly1305_open(&key, &nonce, b"header:v2", sealed.as_slice(), &mut bad_out).is_err());
    print(f"aead ok: sealed={sealed.len()} bytes, opened={opened.len()} bytes\n");
}
```

## Что такое AEAD и почему это важно? {#what-is-aead-and-why-does-it-matter}

**AEAD** расшифровывается как **A**uthenticated **E**ncryption with
**A**ssociated **D**ata (аутентифицированное шифрование с присоединёнными данными).
Это современный *безальтернативный* способ шифрования данных, которые могут быть
подвергнуты изменению при передаче.

Схема AEAD выполняет три действия за один вызов:

1. **Шифрует** открытый текст → шифротекст (используя общий ключ + уникальный
   nonce).
2. **Аутентифицирует** шифротекст — формирует короткий тег (16 байт),
   который проверяет получатель.
3. **Аутентифицирует присоединённые данные (AAD)** — дополнительные байты, которые
   *не* шифруются, но *покрываются* тегом (заголовки пакетов,
   метаданные маршрутизации, …).

Если шифротекст или AAD были изменены при передаче, дешифрование завершается
корректным отказом с ошибкой `TagMismatch` — открытый текст никогда не раскрывается.
Это предотвращает целые классы атак:

- **Инвертирование битов (bit-flipping)** в шифротексте (классическая атака на режим CTR).
- **Атаки оракула дополнения (padding-oracle)** (классическая атака на режим CBC).
- **Атаки на основе подобранного шифротекста (chosen-ciphertext)** в целом.

TLS 1.3 (RFC 8446) требует AEAD. QUIC (RFC 9001) требует AEAD.
Старые комплекты шифров CBC «encrypt-then-MAC» из TLS 1.2 устарели,
поскольку представляют собой надстройку AEAD, в которой многие реализации
допускали тонкие ошибки при проверке MAC.

Если вы шифруете данные, которые будут храниться или передаваться: используйте
AEAD. Не сырой AES + сырой HMAC. Не CBC + HMAC-then-encrypt.
Только AEAD. Всегда.

## Два AEAD — одна форма API {#two-aeads-one-api-shape}

```text
┌──────────────────────────────────────────────────────────────────┐
│                 AEAD API (одинаковая форма для обоих)            │
│                                                                  │
│  encrypt(iv, aad, pt, &mut ct, &mut tag)                         │
│  decrypt(iv, aad, ct, &tag, &mut pt) -> Result<(), Error>        │
│  *_seal(key, iv, aad, pt, &mut sealed)  // шифротекст || тег     │
│  *_open(key, iv, aad, sealed, &mut pt)                           │
└──────────────────────────────────────────────────────────────────┘
            │                                    │
            ▼                                    ▼
   ┌────────────────────┐              ┌──────────────────────────┐
   │  AES-128/256-GCM   │              │  ChaCha20-Poly1305       │
   │                    │              │                          │
   │  NIST SP 800-38D   │              │  RFC 8439 §2.8           │
   │  Чистый Verum      │              │  Чистый Verum (ARX)      │
   │  По умолч. TLS/QUIC│              │  ПО постоянного времени  │
   └────────────────────┘              └──────────────────────────┘
```

Оба AEAD предоставляют единый контракт `encrypt(iv, aad, plaintext, &mut ct,
&mut tag)` / `decrypt(iv, aad, ct, &tag, &mut pt)`, возвращая
`Result<(), GcmError>` для AES-GCM и `Result<(), AeadError>` для
ChaCha20-Poly1305.

## Какой AEAD выбрать? {#which-aead-should-i-use}

| Сценарий | Рекомендация |
|---|---|
| Сервер с AES-NI, массовое шифрование | AES-128-GCM или AES-256-GCM |
| Мобильный клиент, критичный к заряду батареи | ChaCha20-Poly1305 |
| Встраиваемая система без ускорения AES | ChaCha20-Poly1305 |
| Нужна долгосрочная (50+ лет) стойкость | AES-256-GCM |
| Хранение данных в покое (at rest) | любой — обычно используют AES-256-GCM |
| Совместимость с TLS 1.3 | согласуется при рукопожатии (handshake) |
| Совместимость с QUIC | наследует согласование TLS 1.3 |

Если сомневаетесь — **следуйте рекомендациям спецификации протокола**. Для
новых разработок без ограничений со стороны протокола используйте **AES-128-GCM на хостах
с AES-NI и ChaCha20-Poly1305 на хостах без него** — именно так
на практике согласуется TLS 1.3.

## Три жёстких правила — прочтите дважды {#the-three-hard-rules-read-twice}

1. **Никогда не используйте повторно nonce с тем же ключом.** Ни разу. Повторное
   использование nonce *катастрофически* ломает как AES-GCM, так и ChaCha20-Poly1305
   — атакующий сможет восстановить ключ аутентификации и подделывать
   произвольные сообщения. Стандартная библиотека предоставляет AES-GCM и
   ChaCha20-Poly1305; схемы, устойчивые к повторному использованию nonce, такие
   как AES-GCM-SIV и XChaCha20-Poly1305 с расширенным nonce, в настоящее время
   не предоставляются. Для каждого поставляемого шифра nonce должен быть
   **уникальным для каждой пары (ключ, сообщение)**.

2. **Никогда не усекайте тег.** Полный 16-байтовый тег является
   гарантией аутентификации. Усечение до 8 или 12 байт
   существенно ослабляет границу стойкости к подделке.

3. **Никогда не раскрывайте частичный открытый текст при неудачном дешифровании.**
   Библиотека уже гарантирует это: `decrypt` проверяет тег *до*
   раскрытия какого-либо открытого текста. Если вы вызываете низкоуровневые примитивы
   напрямую, вы обязаны соблюдать этот инвариант.

Это не особенности Verum — это универсальные правила AEAD.
Им подчиняется каждое безопасное развёртывание AEAD.

---

## AES-GCM — `core.security.aead.aes_gcm` {#aes-gcm}

### Что такое AES-GCM? {#what-is-aes-gcm}

AES-GCM объединяет AES в **режиме счётчика (Counter mode)** (для конфиденциальности) с
**GHASH** (полиномиальным хеш-MAC над полем GF(2^128)). Определён в
[NIST SP 800-38D (2007)](https://doi.org/10.6028/NIST.SP.800-38D).
Стандартизован в TLS начиная с версии 1.2 и обязателен в TLS 1.3.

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

// Aes256Gcm — идентичная форма; ключ имеет тип &AesKey256 (32 байта)
```

### 12-байтовый IV — соглашение TLS/QUIC {#12-byte-iv-the-tls-quic-convention}

Наш API принимает **только** 12-байтовые IV. NIST SP 800-38D также допускает
IV произвольной длины через внутренний вывод `GHASH(IV || 0^s || len(IV))`,
однако:

- 12-байтовые IV используют прямое построение `J_0 = IV || 0x00000001`
  (быстрее и проще).
- Каждый современный протокол (TLS 1.3, QUIC, базовый материал GCM-SIV,
  IPsec ESP) стандартизован на длине 12 байт.
- Нестандартные длины IV — это ловушка для неправильного использования: запасной вывод GHASH
  стоит лишнего блока AES-ECB и запутывает
  модель уникальности nonce.

Предоставляя только 12-байтовый путь, мы затрудняем случайное
повторное использование nonce.

### Быстрый пример {#quick-example}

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

    // Запечатывание (Seal)
    let mut ct = List.with_capacity(pt.len());
    let mut tag: [Byte; 16] = [0; 16];
    cipher.encrypt(iv, aad, pt, &mut ct, &mut tag);

    // … передаём ct + tag (и aad) по сети …

    // Вскрытие (Open)
    let mut recovered = List.with_capacity(ct.len());
    cipher.decrypt(iv, aad, ct.as_slice(), &tag, &mut recovered)?;

    Result.Ok(recovered)
}
```

### AES-256-GCM {#aes-256-gcm}

```verum
mount core.security.cipher.aes.{AesKey256};
mount core.security.aead.aes_gcm.{Aes256Gcm};

// 32 байта из вашего хранилища ключей
let key: AesKey256 = load_key();
let cipher = Aes256Gcm.new(&key);
// API encrypt/decrypt идентичен Aes128Gcm
```

### Алгоритм — для профессионалов {#algorithm-for-professionals}

#### Инициализация {#setup}

```
H    = E_K(0^128)                    # «подключ хеширования» — ключ GHASH
J_0  = IV || 0x00 0x00 0x00 0x01     # начальный счётчик (случай 96-битного IV)
```

#### Шифрование {#encrypt}

```
C = GCTR_K(inc_32(J_0), P)           # режим счётчика начиная с J_0+1
S = GHASH_H(A || pad_to_16 || C || pad_to_16 || len(A) || len(C))
T = E_K(J_0) XOR S                   # тег аутентификации
```

- `GCTR_K(counter, plain)` выполняет XOR `plain` с `E_K(counter)`,
  `E_K(counter+1)`, `E_K(counter+2)`, …
- `GHASH_H(X)` — полиномиальный хеш в GF(2^128) с ключом H;
  многочлен приведения `x^128 + x^7 + x^2 + x + 1`.

#### Дешифрование {#decrypt}

Сначала *проверяется* тег:

```
S'  = GHASH_H(A || pad || C || pad || len(A) || len(C))
T'  = E_K(J_0) XOR S'
if T' != T:   return Err(TagMismatch)
else:         return GCTR_K(inc_32(J_0), C)
```

Сравнение тегов использует
[`constant_time_eq`](/ru/docs/stdlib/subtle) — это критически важно для
предотвращения атак по времени, которые иначе позволили бы атакующему подбирать
теги побайтово.

### Внутреннее устройство и реализация GHASH {#ghash-internals-and-implementation}

GHASH — это универсальный хеш Вегмана — Картера в GF(2^128). Для каждого
16-байтового блока выполняется XOR в аккумулятор, а затем аккумулятор умножается
на `H` в GF(2^128). Многочлен приведения представлен с обратным порядком
битов как `0xE1` в старшем байте 16-байтового блока — см. `core/security/aead/aes_gcm.vr` (`gf_mul`).

`core.security.aead.aes_gcm` — это реализация на **чистом Verum** без
прослоек C FFI и без отдельных флагов аппаратного ускорения. Поскольку
лежащий в основе блочный шифр AES на чистом Verum использует таблицы поиска
S-box, в ситуациях, где требуется чисто программное выполнение за постоянное
время на разделяемом оборудовании, отдавайте предпочтение `ChaCha20Poly1305`.

Для однократного формирования сетевого кадра (`ciphertext || tag`) модуль также
предоставляет `aes128_gcm_seal`, `aes128_gcm_open`, `aes256_gcm_seal` и
`aes256_gcm_open`.

---

## ChaCha20-Poly1305 — `core.security.aead.chacha20_poly1305` {#chacha20-poly1305}

### Что это такое? {#what-is-it}

Конструкция AEAD из RFC 8439, объединяющая ChaCha20 и Poly1305.
Красота этого решения:

- **Poly1305 — это одноразовый MAC**, но конструкция выводит
  свежий ключ Poly1305 для каждого сообщения из `ChaCha20(key, counter=0, nonce)`.
- Каждая уникальная пара `(key, nonce)` получает собственный независимый ключ
  Poly1305. Дисциплина одноразовых ключей обеспечивается автоматически — о ней
  не нужно думать отдельно.
- Данные шифруются с помощью `ChaCha20(key, counter=1..N, nonce)`.
- Всё работает только на операциях ADD, XOR и целочисленного умножения в
  базовых примитивах. **Естественно постоянное время (constant-time) в ПО.**

Именно это делает его предпочтительным AEAD для мобильных и встраиваемых систем.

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

Псевдоним типа nonce: `ChaChaNonce` из `cipher/chacha20.vr` также является
`[Byte; 12]`, поэтому он взаимозаменяем с типом `[Byte; 12]`
параметров AEAD.

### Быстрый пример {#quick-example-1}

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
# Вывод одноразового ключа Poly1305 из первого блока ChaCha20.
poly_key = ChaCha20(key, counter=0, nonce)[0..32]

# Шифрование открытого текста начиная с counter=1.
ciphertext = ChaCha20_XOR(key, counter=1, nonce, plaintext)

# Формирование входных данных MAC.
mac_data =
      AAD        || zero_pad_to_16(AAD)
   || ciphertext || zero_pad_to_16(ciphertext)
   || le64(len(AAD)) || le64(len(ciphertext))

# Вычисление тега.
tag = Poly1305(poly_key, mac_data)
```

Проверка: заново вычислите `tag` из полученных `ciphertext+AAD`,
сравните с тегом из сети через `constant_time_eq` и только после этого
расшифруйте с помощью `ChaCha20_XOR`.

### Примечания к реализации {#implementation-notes}

`core.security.aead.chacha20_poly1305` полностью выполняется на чистом Verum
поверх `core.security.cipher.chacha20` и `core.mac.poly1305` — без табличных
поисков и без отдельных флагов аппаратного ускорения. Для однократного
фрейминга `ciphertext || tag` используйте `chacha20_poly1305_seal` и
`chacha20_poly1305_open`.

### Тестовые векторы — RFC 8439 §2.8.2 {#test-vectors-rfc-8439-2-8-2}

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

## Соображения безопасности — общие для обоих AEAD {#security-considerations-shared-by-both-aeads}

### Уникальность nonce — правило №1 {#nonce-uniqueness-the-1-rule}

И AES-GCM, и ChaCha20-Poly1305 **катастрофически ломаются**, если пара
`(key, nonce)` шифрует два разных сообщения:

- Атакующий выполняет XOR двух шифротекстов и получает XOR двух
  открытых текстов — классический взлом поточного шифра.
- Хуже того, атакующий может восстановить ключ аутентификации и подделывать
  произвольные сообщения для данной пары `(key, nonce)`.

Стратегии гарантирования уникальности:

1. **Nonce на основе счётчика** — храните 64-битный счётчик для каждого ключа,
   сериализуйте его в младшие 8 байт 12-байтового nonce. Наиболее
   распространённая конструкция в TLS / QUIC.
2. **Случайные 96-битные nonce** — ~2^48 nonce до коллизии по парадоксу
   дней рождения. Приемлемо для нескольких миллиардов сообщений на один ключ.
3. **XOR с порядковым номером** — TLS 1.3 выполняет XOR порядкового номера
   записи с фиксированным для каждого ключа статическим IV. Это
   детерминировано, но обеспечивает уникальность, пока порядковый номер
   не переполнится.

API Verum **не** контролирует уникальность nonce принудительно — это обязанность
вызывающей стороны. Если вы не уверены, посмотрите, как это делает ваш
целевой протокол.

### Ограничения длины сообщения {#message-length-limits}

- **AES-GCM**: максимум `2^36 - 32 = ~64 ГиБ` на одно сообщение. Ограничение
  обусловлено 32-битным счётчиком и 128-битным размером блока. Меняйте ключи
  задолго до приближения к этому пределу.
- **ChaCha20-Poly1305**: максимум `2^38 - 64 = 274_877_906_880` байт (~256 ГиБ) на одно сообщение (`(2^32 - 1) × 64`, так как счётчик `0` выводит одноразовый ключ Poly1305).

На практике TLS 1.3 меняет ключи *намного* раньше этих пределов
(каждые 2^24 ≈ 16 млн записей).

### Подделка тега {#tag-forgery}

Оба AEAD имеют 128-битные теги. Подделка требует в среднем 2^128 попыток —
вычислительно неосуществимо. Не усекайте тег.

### Семантика аутентифицированных присоединённых данных (AAD) {#authenticated-associated-data-aad-semantics}

- AAD аутентифицируются, но **не шифруются**. Они передаются в открытом
  виде.
- Типичное использование: заголовки протокола (тип записи TLS, номер пакета
  QUIC, метаданные маршрутизации).
- AAD + открытый текст криптографически связаны. Изменение любого из них
  без ключа → `TagMismatch`.

НЕ помещайте секреты в AAD. Это открытый текст.

### Когда ChaCha20-Poly1305 немного безопаснее {#when-chacha20-poly1305-is-slightly-safer}

У ChaCha20-Poly1305 есть одно архитектурное преимущество перед AES-GCM: ему
НЕ требуется реализация AES с постоянным временем выполнения (что сложно
обеспечить программно). На платформах без AES-NI эталонный AES
становится уязвимым к атакам по времени на кэш; ChaCha20 естественно
безопасен по времени (timing-safe).

По этой причине AWS рекомендует ChaCha20-Poly1305 для шифрования на стороне клиента
на мобильных устройствах, а Google отдавала ему предпочтение для
QUIC на Android.

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/aead/aes_gcm.vr` | AES-128-GCM + AES-256-GCM |
| `core/security/aead/chacha20_poly1305.vr` | AEAD ChaCha20-Poly1305 |

## Связанные модули {#related-modules}

- [`core.security.cipher.aes`](/ru/docs/stdlib/security/cipher#aes) — базовый блочный шифр.
- [`core.security.cipher.chacha20`](/ru/docs/stdlib/security/cipher#chacha20) — базовый поточный шифр.
- [`core.mac.poly1305`](/ru/docs/stdlib/mac#poly1305) — одноразовый MAC внутри ChaCha20-Poly1305.
- [`core.subtle.constant_time`](/ru/docs/stdlib/subtle) — проверка тега за постоянное время.
- [`core.security.kdf.hkdf`](/ru/docs/stdlib/security/kdf) — обычно используется для вывода ключа AEAD из общего секрета.

## Ссылки {#references}

- [NIST SP 800-38D](https://doi.org/10.6028/NIST.SP.800-38D) — AES-GCM / GMAC
- [RFC 8439 §2.8](https://datatracker.ietf.org/doc/html/rfc8439#section-2.8) — AEAD ChaCha20-Poly1305
- [RFC 5116](https://datatracker.ietf.org/doc/html/rfc5116) — интерфейс AEAD
- [RFC 7905](https://datatracker.ietf.org/doc/html/rfc7905) — комплект шифров TLS ChaCha20-Poly1305
- [RFC 8446 §5.2](https://datatracker.ietf.org/doc/html/rfc8446#section-5.2) — использование AEAD в TLS 1.3
- [RFC 9001](https://datatracker.ietf.org/doc/html/rfc9001) — защита пакетов QUIC
- Rogaway, «Authenticated encryption and the GCM security proof» (2004)
