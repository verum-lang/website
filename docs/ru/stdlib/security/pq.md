---
sidebar_position: 8
title: "pq — постквантовая криптография (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — постквантовый KEM и электронные подписи."
status: partial
status_detail: "Ring 5 (доменный уровень). Реализации FIPS 203 ML-KEM, FIPS 204 ML-DSA и FIPS 205 SLH-DSA на чистом Verum; наборы core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} проходят в интерпретаторе, а паритет нативного AOT отслеживается отдельно."
locale: "ru"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/ru/docs/stdlib/security/pq"
---

# `core.security.pq` — постквантовая криптография {#core-security-pq-post-quantum-cryptography}

**Ring 5 (`domain`) — Постквантовая инкапсуляция ключей и электронные подписи стандартов NIST на чистом Verum**

:::info{title="Реализация на чистом Verum"}

Все три постквантовых стандарта NIST — **ML-KEM** (FIPS 203), **ML-DSA** (FIPS 204)
и **SLH-DSA / SPHINCS+** (FIPS 205, все 12 наборов параметров SHA-2 и SHAKE) —
реализованы непосредственно на чистом Verum внутри `core/security/pq/` поверх
модулей Verum SHA-2, SHA-3, SHAKE и CSPRNG, без C/C++-прослоек и без
незарегистрированных интринсиков среды выполнения.

:::


## Быстрый старт {#quick-start}

Выполните детерминированный полный цикл генерации ключей, инкапсуляции и декапсуляции FIPS 203 ML-KEM-768 на чистом Verum:

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,
    ml_kem_keygen_internal,
    ml_kem_encapsulate_internal,
    ml_kem_decapsulate,
};

fn main() {
    let d: [Byte; 32] = [0x11 as Byte; 32];
    let z: [Byte; 32] = [0x22 as Byte; 32];
    let m: [Byte; 32] = [0x33 as Byte; 32];

    let kp = ml_kem_keygen_internal(MlKemVariant.MlKem768, &d, &z).unwrap();
    let enc = ml_kem_encapsulate_internal(MlKemVariant.MlKem768, kp.public_key.as_slice(), &m).unwrap();
    let shared = ml_kem_decapsulate(MlKemVariant.MlKem768, kp.secret_key.as_slice(), enc.ciphertext.as_slice()).unwrap();

    assert_eq(shared.len(), 32);
    assert_eq(shared, enc.shared_secret);
    print(f"ml-kem-768 ok: pk={kp.public_key.len()}B, ct={enc.ciphertext.len()}B, ss={shared.len()}B\n");
}
```

## Зачем постквантовая криптография нужна уже сейчас? {#why-post-quantum-now}

Классическая криптография с открытым ключом (RSA, ECDH, ECDSA) опирается на
сложность факторизации целых чисел и дискретного логарифмирования.
**Алгоритм Шора**, запущенный на достаточно крупном квантовом компьютере,
решает обе задачи за полиномиальное время. Такого квантового компьютера
сегодня не существует, однако:

- «Записывай сейчас, расшифровывай потом» — злоумышленник, записывающий
  сегодняшние рукопожатия TLS, сможет расшифровать их, когда появится
  квантовый компьютер. Данные с длительным сроком конфиденциальности
  (медицинские записи, государственные секреты) находятся под угрозой уже
  *сегодня*.
- NIST утвердил три постквантовых стандарта в августе 2024 года. Браузеры и
  крупные CDN уже развернули их в продакшене:
  - Chrome 131+ (по умолчанию X25519MLKEM768).
  - Cloudflare (широкое развёртывание в HTTPS-трафике).
  - Apple iMessage (развёртывание PQ3).

Verum поставляет все три постквантовых стандарта NIST, утверждённых в
августе 2024 года:

| Стандарт | Назначение | Роль |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, ранее Kyber) | Механизм инкапсуляции ключей | Замена классического ECDH / гибридный режим |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, ранее Dilithium) | Цифровая подпись | Замена классических RSA / ECDSA |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, ранее SPHINCS+) | Цифровая подпись | Подстраховка от взлома алгебраической структуры ML-DSA — стойкость основана только на коллизионной стойкости хеш-функций |

## Когда нужна постквантовая криптография? {#when-do-i-need-pq-crypto}

Прямо сейчас для протоколов, которым требуется защита от атак вида «записывай
сейчас, расшифровывай потом» (harvest-now-decrypt-later): собирайте
**гибридный** обмен ключами `X25519 + ML-KEM-768` с помощью
`core.security.ecc.x25519`, `core.security.pq.ml_kem` и
`core.security.kdf.hkdf` (примечание: `core.net.tls` / `core.net.tls13`
в настоящее время согласует классические `X25519` и `Secp256r1` и пока
не подключает `X25519MLKEM768` в рукопожатия TLS 1.3).

Гибридный режим означает: одновременно выполняются X25519 И ML-KEM-768, а
два общих секрета объединяются через HKDF. Схема безопасна до тех пор, пока
устойчива ХОТЯ БЫ ОДНА из систем — двойная страховка сразу от двух угроз:

- классического взлома ML-KEM (постквантовая схема новее и изучена меньше);
- квантового взлома X25519 (долгосрочная угроза).

Для подписей сертификатов и обновлений ПО экосистема всё ещё находится в
переходном состоянии. ML-DSA одобрен FIPS, но сегодня очень немногие цепочки
X.509 его используют (сжатие/размер сертификатов сдерживает внедрение).
Используйте его для внутренней межсервисной аутентификации, где вы
контролируете обе стороны; для публичной PKI отложите переход, пока
экосистема удостоверяющих центров (CA) не обновится.

## Архитектура: чистый Verum {#architecture-pure-verum}

Все три постквантовых модуля реализованы непосредственно на чистом Verum без
прослоек на C/C++ и без внешних зависимостей FFI:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 с полиномиальной арифметикой NTT поверх `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) и `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 с арифметикой NTT, выборкой с отклонением, хеджированной/детерминированной подписью, а также подписью и проверкой с привязкой к контексту.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA для всех 12 наборов параметров (SHA-2 и SHAKE, `s`/`f`) со строго итеративным, безрекурсивным построением treehash.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Что такое ML-KEM? {#what-is-ml-kem}

**Механизм инкапсуляции ключей** (KEM) — это двухсообщенческий вариант
шифрования с открытым ключом:

```
        Alice                          Bob
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   uses pk_A,   │
                                  │   produces     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  uses sk_A,  │
   │  recovers ss │
   └──────────────┘
```

`ss` — это общий секрет (32 байта для ML-KEM). После одного раунда передачи
открытого ключа и одного раунда передачи шифротекста обе стороны располагают
`ss`. В отличие от ECDH, этот обмен асимметричен — декапсулировать может
только владелец `sk_A`.

### Наборы параметров {#parameter-sets}

FIPS 203 §8 определяет три набора параметров:

| Вариант | Категория NIST | Стойкость | PK | SK | CT | Применение |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Категория 1 | ~128 бит | 800 B | 1632 B | 768 B | При ограничениях на размер |
| ML-KEM-768 | Категория 3 | ~192 бит | 1184 B | 2400 B | 1088 B | **Рекомендуемый по умолчанию** (TLS) |
| ML-KEM-1024 | Категория 5 | ~256 бит | 1568 B | 3168 B | 1568 B | Повышенный запас стойкости |

Гибрид `X25519MLKEM768` в TLS 1.3 / QUIC использует средний вариант, так как
он балансирует запас стойкости и объём трафика при рукопожатии.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Константы длины
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Операции
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // длина = variant.public_key_len()
    public secret_key: List<Byte>,    // длина = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // длина = variant.ciphertext_len()
    public shared_secret: List<Byte>, // длина всегда 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Детерминированные внутренние точки входа FIPS 203 (для тестов с известными ответами):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Вспомогательные методы на типе варианта:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // всегда 32
}
```

### Ошибки {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // редкость — только для некорректно сформированных входов
```

Примечание: в корректных развёртываниях **декапсуляция никогда не завершается
ошибкой для подлинно невалидного шифротекста**. ML-KEM обладает стойкостью
IND-CCA2 благодаря преобразованию Фудзисаки–Окамото; шифротекст
злоумышленника даёт детерминированный общий секрет «неявного отклонения»,
который узел будет использовать дальше, что приведёт к несоответствию
аутентификации на последующих этапах, а не к наблюдаемой ошибке. Это
защищает от оракулов выбранного шифротекста.

### Быстрый старт — полный цикл PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Алиса генерирует пару ключей.
    let alice = ml_kem_keygen(v)?;

    // 2. Алиса публикует alice.public_key; Боб получает его.
    // … передача по сети …

    // 3. Боб выполняет инкапсуляцию с открытым ключом Алисы.
    //    Он получает шифротекст для отправки и общий секрет для хранения.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … отправка bob_enc.ciphertext Алисе …

    // 4. Алиса выполняет декапсуляцию своим секретным ключом.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### Постквантово-гибридный KEX с X25519 {#pq-hybrid-kex-with-x25519}

Канонический шаблон для TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Клиент объявляет И классическую долю, И постквантовую долю.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// Отправляемый клиентом по сети `key_share` = ecdh_pk || pq_kp.public_key

// Сервер принимает, выполняет инкапсуляцию и отправляет обратно обе доли:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Объединение: «гибридный» общий секрет равен ecdh_ss || pq_ss, затем применяется HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Приложения, которым требуется гибридное постквантовое согласование ключей,
могут подключить эту композицию напрямую поверх `X25519`, `ml_kem` и
`hkdf_sha256` (встроенные рукопожатия TLS 1.3 в `core.net.tls` в настоящее
время согласуют `X25519` и `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Что такое ML-DSA? {#what-is-ml-dsa}

Схема цифровой подписи. Алиса подписывает сообщение своим секретным ключом;
любой, у кого есть её открытый ключ, может проверить подпись. В отличие от
ECDH/ML-KEM (общий секрет между двумя сторонами), подписи обладают
*публичной проверяемостью*.

### Наборы параметров {#parameter-sets-1}

FIPS 204 §3.6:

| Вариант | Категория NIST | Стойкость | PK | SK | Подпись | Применение |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Категория 2 | ~128 бит | 1312 B | 2560 B | 2420 B | При ограничениях на размер |
| ML-DSA-65 | Категория 3 | ~192 бит | 1952 B | 4032 B | 3309 B | **Рекомендуемый по умолчанию** |
| ML-DSA-87 | Категория 5 | ~256 бит | 2592 B | 4896 B | 4627 B | Повышенный запас стойкости |

Подписи значительно больше классических (подпись ECDSA P-256 = 64 байта).
Цепочки сертификатов создают заметные накладные расходы на трафик — именно
это сегодня является главным препятствием для внедрения в публичной PKI.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Константы
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Операции
    ml_dsa_keygen,
    ml_dsa_sign,
    ml_dsa_sign_deterministic,
    ml_dsa_sign_with_context,
    ml_dsa_verify,
    ml_dsa_verify_with_context,
};

public type MlDsaKeyPair is {
    public variant: MlDsaVariant,
    public public_key: List<Byte>,
    public secret_key: List<Byte>,
};

public type MlDsaSignature is {
    public variant: MlDsaVariant,
    public bytes: List<Byte>,
};

public fn ml_dsa_keygen(variant: MlDsaVariant) -> Result<MlDsaKeyPair, PqError>;
public fn ml_dsa_sign(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_deterministic(variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte])
    -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_sign_with_context(
    variant: MlDsaVariant, secret_key: &[Byte], message: &[Byte], ctx: &[Byte],
) -> Result<MlDsaSignature, PqError>;
public fn ml_dsa_verify(variant: MlDsaVariant, public_key: &[Byte],
                     message: &[Byte], signature: &[Byte]) -> Result<Bool, PqError>;
public fn ml_dsa_verify_with_context(
    variant: MlDsaVariant, public_key: &[Byte],
    message: &[Byte], ctx: &[Byte], signature: &[Byte],
) -> Result<Bool, PqError>;
```

Обратите внимание, что `ml_dsa_verify` возвращает `Result<Bool, PqError>`:

- `Result.Ok(true)` — подпись действительна.
- `Result.Ok(false)` — подпись недействительна (включая неверную длину подписи или контекст длиннее 255 байтов).
- `Result.Err(PqError.InvalidKeyLength { ... })` — неверная длина открытого ключа.

### Быстрый пример {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Подписывающий
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Проверяющий (отдельная сторона, уже располагающая kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Хеджированное подписывание {#hedged-signing}

FIPS 204 §6 определяет как **детерминированные**, так и **хеджированные**
подписи. В Verum `ml_dsa_sign` использует хеджированное подписывание: для
каждой подписи берётся свежая случайность из CSPRNG среды выполнения, которая
комбинируется с хешем сообщения. Это защищает от атак внедрением сбоев на
детерминированные подписи, сохраняя при этом свойства безопасности обоих
режимов.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Что такое SPHINCS+ {#what-is-sphincs}

*Бессостоятельная (stateless) хеш-ориентированная* схема цифровой подписи.
Стойкость опирается на **устойчивость к коллизиям и устойчивость ко второму
прообразу** базовой хеш-функции — и ни на что больше. Никакой
алгебраической структуры, никаких допущений о решётках, никаких задач теории
чисел.

Это делает SPHINCS+ самым консервативным доступным постквантовым
вариантом: известные квантовые алгоритмы (вариант Гровера и Брассара)
ограничивают атаку общей сложностью $O(2^{n/2})$ — тем же нижним порогом, с
которым сталкивается любой хеш-ориентированный примитив. Если
криптоанализ решёток продвинется быстрее ожидаемого и ML-DSA падёт,
SPHINCS+ станет запасным вариантом без общего режима отказа.

### Компромиссы по сравнению с ML-DSA {#trade-offs-vs-ml-dsa}

| Свойство | SPHINCS+ | ML-DSA |
|---|---|---|
| Открытый ключ | 32–64 B | 1.3–2.6 KB |
| Секретный ключ | 64–128 B | 2.5–4.9 KB |
| Подпись | 7.8–49.9 KB | 2.4–4.6 KB |
| Пропускная способность подписи | медленно (~3–100 ms) | быстро (~0.5–2 ms) |
| Пропускная способность проверки | быстро (~30–200 µs) | быстро (~50–200 µs) |
| Предположение о стойкости | только коллизионная стойкость хеша | решётки (M-LWE / M-SIS) |

В большинстве промышленных развёртываний ML-DSA используется как основная
подпись, а SPHINCS+ — как страховка: например, гибридные сертификаты X.509
с перекрёстной подписью обеими схемами. Приложение может доверять
объединению; злоумышленнику придётся взломать обе схемы.

### Двенадцать наборов параметров {#twelve-parameter-sets}

Двенадцать стандартизированных наборов параметров (FIPS 205 §10.1 Таблица 2):

* **Семейство хешей** — SHA-2 или SHAKE.
* **Уровень стойкости** — 128 / 192 / 256 бит PQ.
* **Вариант** — `s` (малая подпись, более медленная генерация подписи) или `f` (быстрая подпись, больший размер подписи).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Методы получения размеров для каждого варианта зеркально повторяют ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 или 5
    public fn is_fast(&self) -> Bool;          // true для вариантов `f`
}
```

### API {#api-2}

```verum
mount core.security.pq.sphincs_plus.{
    SphincsPlusVariant, SphincsPlusKeyPair, SphincsPlusSignature,
    slh_dsa_keygen, slh_dsa_sign, slh_dsa_verify,
};

let kp = slh_dsa_keygen(SphincsPlusVariant.SlhDsaSha2_128s)?;
let sig = slh_dsa_sign(kp.variant, &kp.secret_key, b"message")?;
let ok = slh_dsa_verify(sig.variant, &kp.public_key, b"message", &sig.bytes)?;
assert(ok);
```

### Хеджированное подписывание (по умолчанию) {#hedged-signing-default}

`slh_dsa_sign` использует хеджирование согласно FIPS 205 Alg. 19/22: свежая
`n`-байтовая случайность (`opt_rand`) извлекается из
`core.random.secure.secure_random_bytes(n)` и передаётся напрямую в
`PRF_msg(SK.prf, opt_rand, M')`. Если CSPRNG возвращает меньше `n` байтов,
функция переключается на `PK.seed` (детерминированный режим) — подпись
остаётся валидной; теряется только устойчивость к атакам внедрением сбоев.
Также экспортируются детерминированная (`slh_dsa_sign_deterministic`) и
привязанная к контексту (`slh_dsa_sign_with_context` /
`slh_dsa_verify_with_context`) точки входа.

### Какой вариант выбрать {#when-to-choose-which-variant}

| Сценарий | Рекомендуемый вариант |
|---|---|
| Минимальный бюджет на открытый ключ в блокчейне; однократная подпись | `SlhDsaSha2_128s` |
| Быстрая подпись для потоковой записи журналов с высокой нагрузкой | `SlhDsaSha2_128f` |
| Максимальный 256-битный PQ-уровень; подпись один раз — много проверок | `SlhDsaSha2_256s` |
| Криптографический стек полностью на SHAKE | соответствующий `SlhDsaShake_*` |

---

## Вопросы безопасности {#security-considerations}

### Неявное отклонение в ML-KEM {#implicit-rejection-in-ml-kem}

`decapsulate` в ML-KEM **никогда** не возвращает явную ошибку «невалидный
шифротекст» для корректно сформированного входа нужной длины. Злоумышленник,
подставивший мусорный шифротекст, получает обратно детерминированный общий
секрет — а именно `Hash(sk, ct)` — который он не может предсказать без sk.

Это ключевое свойство преобразования Фудзисаки–Окамото: последующее
использование «неправильного» общего секрета приводит к сбоям аутентификации
далеко от шага декапсуляции, не оставляя злоумышленнику никакой информации
для анализа.

Ваш протокол должен продолжить использование возвращённого общего секрета
и позволить штатной проверке аутентификации AEAD завершиться с ошибкой. **Не**
делайте особой обработки «подозрительного» шифротекста с ранним отклонением —
это создаёт утечку информации.

### Хранение ключей {#key-storage}

- Секретные ключи ML-KEM занимают 1.6–3.2 KiB — это не одно компактное
  значение, как 32-байтный скаляр ECDH. Храните их аккуратно; не смешивайте
  фрагменты разных ключей.
- Секретные ключи ML-DSA занимают 2.5–4.9 KiB.
- Затирайте память при освобождении; для долгосрочных ключей отдавайте
  предпочтение аппаратным хранилищам ключей.

### Побочные каналы {#side-channels}

- Все три схемы реализованы на чистом Verum с дисциплиной постоянного
  времени; операции над решётками и хеш-деревьями не ветвятся по секретным
  битам.
- Полиномиальное умножение (горячий путь) использует теоретико-числовые
  преобразования (NTT), которые по природе выполняются за постоянное время.
- Полное отсутствие таблиц, индексируемых секретными битами.

### Гибрид с классикой — рекомендуется {#hybrid-with-classical-recommended}

Ни одна постквантовая схема не прошла десятилетий криптоаналитической
проверки, как RSA и ECC. Консенсус сообщества (NIST, IETF, Chrome,
Cloudflare, …) заключается в развёртывании **гибридов** на обозримое будущее.
Даже если в ML-KEM будет найден взлом, классическая ветвь X25519 сохранит
безопасность рукопожатия.

Собирайте `X25519` + `ml_kem` + `hkdf_sha256` всякий раз, когда протоколу
требуется гибридный обмен ключами (`core.net.tls` в настоящее время согласует
классические `X25519` и `Secp256r1`).

### Повторное воспроизведение подписи {#signature-replay}

ML-DSA обеспечивает *неотказуемость* авторства подписи сообщения, но НЕ
защиту от повторного воспроизведения (replay). Всегда включайте в
подписываемое сообщение уникальный идентификатор (nonce, временную метку,
порядковый номер), если угроза повтора актуальна.

---

## Характеристики производительности {#performance-characteristics}

Все три схемы выполняются через реализации NTT, SHA-2 и SHA-3/SHAKE на
чистом Verum без внешних библиотек C. Операции ML-KEM в нативном коде
занимают менее миллисекунды (в несколько раз медленнее X25519 ECDH);
подписывание ML-DSA имеет переменную задержку из-за цикла выборки с
отклонением; варианты `f` для SLH-DSA оптимизируют скорость подписи за счёт
большего размера, тогда как варианты `s` минимизируют размер подписи.

## Тестовые векторы {#test-vectors}

Опубликованные контрольные векторы NIST ACVP охватывают ML-KEM, ML-DSA и
SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Каталоги тестов соответствия расположены в `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` и `core-tests/security/pq/sphincs_plus`
(проходят в интерпретаторе; паритет нативного AOT отслеживается отдельно).

---

## Структура файлов {#file-layout}

| Файл | Назначение |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 наборов параметров |
| `core/security/pq/mod.vr`          | Публичный реэкспорт |

## Связанные модули {#related-modules}

- [`core.security.ecc.x25519`](/ru/docs/stdlib/security/ecc) — пара для
  ML-KEM в постквантово-гибридном KEX.
- [`core.security.kdf.hkdf`](/ru/docs/stdlib/security/kdf) — объединение
  гибридных общих секретов через HKDF.
- [`core.net.tls`](/ru/docs/stdlib/net/tls/) — транспорт TLS 1.3 (в настоящее время согласует `X25519` и `Secp256r1`).

## Литература {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — гибридный дизайн для TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, "Post-quantum cryptography" (2017), *Nature*
