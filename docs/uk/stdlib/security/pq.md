---
sidebar_position: 8
title: "pq — постквантова криптографія (ML-KEM, ML-DSA, SPHINCS+)"
description: "NIST FIPS 203 (ML-KEM / Kyber), FIPS 204 (ML-DSA / Dilithium), FIPS 205 (SLH-DSA / SPHINCS+) — постквантові KEM і підписи."
status: partial
status_detail: "Рівень 5 (доменний). Реалізації NIST FIPS 203 ML-KEM, FIPS 204 ML-DSA та FIPS 205 SLH-DSA на чистому Verum; набори core-tests/security/pq/{ml_kem, ml_dsa, sphincs_plus} проходять під інтерпретатором, а паритет нативного AOT відстежується окремо."
locale: "uk"
canonicalId: "stdlib/security/pq"
canonicalSha256: "e87139fb525454db"
slug: "/uk/docs/stdlib/security/pq"
---

# `core.security.pq` — постквантова криптографія {#core-security-pq-post-quantum-cryptography}

**Рівень 5 (`domain`) — постквантова інкапсуляція ключів і підписи NIST на чистому Verum**

:::info{title="Реалізація чистою мовою Verum"}

Усі три постквантові стандарти NIST — **ML-KEM** (FIPS 203), **ML-DSA**
(FIPS 204) та **SLH-DSA / SPHINCS+** (FIPS 205, усі 12 наборів параметрів
SHA-2 і SHAKE) — реалізовано безпосередньо чистою мовою Verum усередині
`core/security/pq/` поверх модулів SHA-2, SHA-3, SHAKE та CSPRNG Verum без
жодних прошарків C/C++ і без незареєстрованих інтринсиків часу виконання.

:::


## Швидкий старт {#quick-start}

Виконайте детермінований повний цикл генерації ключів, інкапсуляції та декапсуляції FIPS 203 ML-KEM-768 чистою мовою Verum:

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

## Чому постквантова криптографія вже зараз? {#why-post-quantum-now}

Класична криптографія з відкритим ключем (RSA, ECDH, ECDSA) тримається на
складності факторизації цілих чисел і задачі дискретного логарифму.
**Алгоритм Шора**, запущений на достатньо великому квантовому комп’ютері,
розв’язує обидві задачі за поліноміальний час. Такого квантового комп’ютера
сьогодні ще не існує, але:

- «Записуй зараз, розшифруй потім» — зловмисник, який записує сьогоднішні
  рукостискання TLS, зможе розшифрувати їх, щойно з’явиться квантовий
  комп’ютер. Дані з тривалим терміном конфіденційності (медичні картки,
  державні таємниці) перебувають під загрозою вже *сьогодні*.
- NIST фіналізував три PQ-стандарти в серпні 2024 року. Браузери та великі
  CDN уже розгорнули їх у продакшні:
  - Chrome 131+ (типово X25519MLKEM768).
  - Cloudflare (широке розгортання для HTTPS-трафіку).
  - Apple iMessage (впровадження PQ3).

Verum постачає всі три PQ-стандарти NIST, фіналізовані в серпні 2024 року:

| Стандарт | Призначення | Роль |
|---|---|---|
| **FIPS 203 — ML-KEM** (Module-Lattice KEM, раніше Kyber) | Механізм інкапсуляції ключів | Заміна класичного ECDH / гібрид |
| **FIPS 204 — ML-DSA** (Module-Lattice DSA, раніше Dilithium) | Цифровий підпис | Заміна класичного RSA / ECDSA |
| **FIPS 205 — SLH-DSA** (Stateless Hash-based DSA, раніше SPHINCS+) | Цифровий підпис | Підстрахування від зламу алгебраїчної структури ML-DSA — безпека спирається лише на стійкість геш-функції до колізій |

## Коли потрібна PQ-криптографія? {#when-do-i-need-pq-crypto}

Прямо зараз, для протоколів, що потребують захисту від загрози «записуй зараз, розшифруй потім»:
скомпонуйте **гібридний** обмін ключами `X25519 + ML-KEM-768` за допомогою
`core.security.ecc.x25519`, `core.security.pq.ml_kem` та
`core.security.kdf.hkdf` (примітка: `core.net.tls` / `core.net.tls13`
наразі узгоджує класичні `X25519` і `Secp256r1` та ще не включає
`X25519MLKEM768` у рукостискання TLS 1.3).

Гібрид означає: виконувати X25519 І ML-KEM-768 одночасно, об’єднати два
спільні секрети через HKDF. Захист зберігається, доки тримається ХОЧА Б ОДНА
схема — подвійне страхування від обох загроз:

- класичного зламу ML-KEM (PQ-схема новіша й менш досліджена);
- квантового зламу X25519 (довгострокова загроза).

Щодо підписів на сертифікатах і оновленнях ПЗ: екосистема все ще перебуває
у процесі переходу. ML-DSA схвалений FIPS, але сьогодні його використовують
дуже небагато ланцюжків X.509 (стиснення / розмір сертифікатів є перешкодою
для розгортання). Використовуйте його для внутрішньої автентифікації між
сервісами, де ви контролюєте обидві сторони; для публічного PKI зачекайте,
поки екосистема ЦСК наздожене стандарт.

## Архітектура: чистий Verum {#architecture-pure-verum}

Усі три постквантові модулі реалізовано безпосередньо чистою мовою Verum без
проміжних шарів C/C++ і без зовнішніх залежностей FFI:

- `core/security/pq/ml_kem.vr` — FIPS 203 ML-KEM-512/768/1024 із поліномною арифметикою NTT поверх `core.hash.crypto.sha3` (`Sha3_256`, `Sha3_512`, `Shake128`, `Shake256`) та `core.random.secure`.
- `core/security/pq/ml_dsa.vr` — FIPS 204 ML-DSA-44/65/87 з арифметикою NTT, вибіркою з відхиленням, підписанням із підмішуванням випадковості (hedged) / детермінованим підписанням і підписанням/верифікацією з прив’язкою до контексту.
- `core/security/pq/sphincs_plus.vr` — FIPS 205 SLH-DSA для всіх 12 наборів параметрів (SHA-2 і SHAKE, `s`/`f`) із суворо ітеративною, безрекурсивною побудовою treehash.

---

## ML-KEM — `core.security.pq.ml_kem` {#ml-kem-core-security-pq-mlkem}

### Що таке ML-KEM? {#what-is-ml-kem}

**Механізм інкапсуляції ключів** (KEM) — це двоповідомний варіант шифрування
з відкритим ключем:

```
        Аліса                          Боб
   ┌──────────────┐               ┌────────────────┐
   │ (pk_A, sk_A) │ ─── pk_A ───▶ │ encapsulate    │
   └──────────────┘               │   бере pk_A,   │
                                  │   породжує     │
                                  │     (ct, ss)   │
                                  └────────┬───────┘
         ◀───────── ct ────────────────────┘
   ┌──────────────┐
   │ decapsulate  │
   │  бере sk_A,  │
   │ відновлює ss │
   └──────────────┘
```

`ss` — це спільний секрет (32 байти для ML-KEM). Після одного раунду передачі
PK і одного раунду передачі CT обидві сторони мають `ss`. На відміну від ECDH,
цей процес асиметричний — декапсуляцію може виконати лише власник `sk_A`.

### Набори параметрів {#parameter-sets}

FIPS 203 §8 визначає три набори параметрів:

| Варіант | Категорія NIST | Безпека | PK | SK | CT | Застосування |
|---|---|---|---|---|---|---|
| ML-KEM-512 | Категорія 1 | ~128-біт | 800 B | 1632 B | 768 B | Обмежений розмір |
| ML-KEM-768 | Категорія 3 | ~192-біт | 1184 B | 2400 B | 1088 B | **Рекомендований за замовчуванням** (TLS) |
| ML-KEM-1024 | Категорія 5 | ~256-біт | 1568 B | 3168 B | 1568 B | Високий запас безпеки |

Гібрид TLS 1.3 / QUIC `X25519MLKEM768` використовує середній варіант, оскільки
він урівноважує запас безпеки та пропускну здатність рукостискання.

### API {#api}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant,       // MlKem512 | MlKem768 | MlKem1024
    PqError,
    MlKemKeyPair,
    MlKemEncapsulation,
    // Константи довжин
    ML_KEM_SHARED_SECRET_LEN,        // 32
    ML_KEM_512_PK_LEN,   ML_KEM_512_SK_LEN,   ML_KEM_512_CT_LEN,
    ML_KEM_768_PK_LEN,   ML_KEM_768_SK_LEN,   ML_KEM_768_CT_LEN,
    ML_KEM_1024_PK_LEN,  ML_KEM_1024_SK_LEN,  ML_KEM_1024_CT_LEN,
    // Операції
    ml_kem_keygen,
    ml_kem_encapsulate,
    ml_kem_decapsulate,
};

public type MlKemKeyPair is {
    public variant: MlKemVariant,
    public public_key: List<Byte>,    // довжина = variant.public_key_len()
    public secret_key: List<Byte>,    // довжина = variant.secret_key_len()
};

public type MlKemEncapsulation is {
    public variant: MlKemVariant,
    public ciphertext: List<Byte>,    // довжина = variant.ciphertext_len()
    public shared_secret: List<Byte>, // довжина = завжди 32
};

public fn ml_kem_keygen(variant: MlKemVariant) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate(variant: MlKemVariant, public_key: &[Byte]) -> Result<MlKemEncapsulation, PqError>;
public fn ml_kem_decapsulate(variant: MlKemVariant, secret_key: &[Byte], ciphertext: &[Byte]) -> Result<List<Byte>, PqError>;
// Детерміновані внутрішні точки входу FIPS 203 (для тестів із відомими відповідями):
public fn ml_kem_keygen_internal(variant: MlKemVariant, d: &[Byte; 32], z: &[Byte; 32]) -> Result<MlKemKeyPair, PqError>;
public fn ml_kem_encapsulate_internal(variant: MlKemVariant, public_key: &[Byte], m: &[Byte; 32]) -> Result<MlKemEncapsulation, PqError>;
```

Допоміжні методи для варіанта:

```verum
implement MlKemVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn ciphertext_len(&self) -> Int;
    public fn shared_secret_len(&self) -> Int;   // завжди 32
}
```

### Помилки {#errors}

```verum
public type PqError is
    | InvalidKeyLength { public expected: Int, public actual: Int }
    | InvalidCiphertextLength { public expected: Int, public actual: Int }
    | RngFailed
    | BackendUnavailable
    | DecapsulationFailure;     // рідкісна — лише для некоректно сформованих вхідних даних
```

Зверніть увагу: у коректних розгортаннях **декапсуляція ніколи не завершується
помилкою для справді недійсного шифротексту**. ML-KEM має стійкість IND-CCA2
завдяки перетворенню Фудзісакі–Окамото; шифротекст зловмисника породжує
детермінований спільний секрет «неявного відхилення», який використає вузол, що
призведе до незбігу автентифікації далі по потоку, а не до спостережуваної
помилки. Це захищає від оракулів вибраного шифротексту.

### Швидкий старт — повний цикл PQ-KEM {#quick-start-full-pq-kem-round-trip}

```verum
mount core.security.pq.ml_kem.{
    MlKemVariant, PqError, ml_kem_keygen, ml_kem_encapsulate, ml_kem_decapsulate,
};

fn example() -> Result<(), PqError> {
    let v = MlKemVariant.MlKem768;

    // 1. Аліса генерує пару ключів.
    let alice = ml_kem_keygen(v)?;

    // 2. Аліса публікує alice.public_key; Боб отримує його.
    // … мережа …

    // 3. Боб інкапсулює на PK Аліси.
    //    Він отримує: шифротекст для надсилання і спільний секрет для збереження.
    let bob_enc = ml_kem_encapsulate(v, &alice.public_key)?;
    let bob_shared = &bob_enc.shared_secret;
    // … надіслати bob_enc.ciphertext Алісі …

    // 4. Аліса декапсулює своїм секретним ключем.
    let alice_shared = ml_kem_decapsulate(v, &alice.secret_key, &bob_enc.ciphertext)?;

    // alice_shared == bob_shared
    assert_eq(alice_shared.as_slice(), bob_shared.as_slice());
    Result.Ok(())
}
```

### Гібридний PQ KEX із X25519 {#pq-hybrid-kex-with-x25519}

Канонічний патерн TLS 1.3 / QUIC:

```verum
mount core.security.ecc.x25519.{X25519};
mount core.security.pq.ml_kem.{MlKemVariant, ml_kem_keygen, ml_kem_encapsulate};
mount core.security.kdf.hkdf.{hkdf_sha256};

// Клієнт оголошує ОБИДВІ частки: класичну та PQ.
let ecdh_sk = X25519.generate_secret_key();
let ecdh_pk = X25519.public_key(&ecdh_sk);
let pq_kp   = ml_kem_keygen(MlKemVariant.MlKem768)?;

// `key_share` клієнта, що надсилається мережею = ecdh_pk || pq_kp.public_key

// Сервер отримує, інкапсулює, надсилає назад обидві частки:
let ecdh_ss = X25519.diffie_hellman(&server_ecdh_sk, &ecdh_pk)?;
let pq_enc  = ml_kem_encapsulate(MlKemVariant.MlKem768, &pq_kp.public_key)?;

// Об’єднання: «гібридний» спільний секрет — це ecdh_ss || pq_ss, далі пропускається через HKDF.
let mut combined: List<Byte> = List.with_capacity(64);
for b in &ecdh_ss[..] { combined.push(*b); }
for b in pq_enc.shared_secret.as_slice() { combined.push(*b); }

let mut session_key: List<Byte> = List.with_capacity(32);
hkdf_sha256(b"x25519mlkem768", combined.as_slice(), b"session", 32, &mut session_key)?;
```

Застосунки, яким потрібне гібридне постквантове узгодження ключів, можуть
підключити цю композицію безпосередньо поверх `X25519`, `ml_kem` та
`hkdf_sha256` (вбудовані рукостискання TLS 1.3 у `core.net.tls` наразі
узгоджують `X25519` і `Secp256r1`).

---

## ML-DSA — `core.security.pq.ml_dsa` {#ml-dsa-core-security-pq-mldsa}

### Що таке ML-DSA? {#what-is-ml-dsa}

Схема цифрового підпису. Аліса підписує повідомлення своїм секретним ключем;
будь-хто, хто має її відкритий ключ, може перевірити підпис. На відміну від
ECDH/ML-KEM (спільний секрет між двома сторонами), підписи забезпечують
*публічну верифікованість*.

### Набори параметрів {#parameter-sets-1}

FIPS 204 §3.6:

| Варіант | Категорія NIST | Безпека | PK | SK | Sig | Застосування |
|---|---|---|---|---|---|---|
| ML-DSA-44 | Категорія 2 | ~128-біт | 1312 B | 2560 B | 2420 B | Обмежений розмір |
| ML-DSA-65 | Категорія 3 | ~192-біт | 1952 B | 4032 B | 3309 B | **Рекомендований за замовчуванням** |
| ML-DSA-87 | Категорія 5 | ~256-біт | 2592 B | 4896 B | 4627 B | Високий запас безпеки |

Підписи значно більші за класичні (підпис ECDSA P-256 = 64 байти). Ланцюжки
сертифікатів створюють помітне навантаження на пропускну здатність — це
головна перешкода для впровадження в публічному PKI сьогодні.

### API {#api-1}

```verum
mount core.security.pq.ml_dsa.{
    MlDsaVariant,       // MlDsa44 | MlDsa65 | MlDsa87
    MlDsaKeyPair,
    MlDsaSignature,
    // Константи
    ML_DSA_44_PK_LEN,   ML_DSA_44_SK_LEN,   ML_DSA_44_SIG_LEN,
    ML_DSA_65_PK_LEN,   ML_DSA_65_SK_LEN,   ML_DSA_65_SIG_LEN,
    ML_DSA_87_PK_LEN,   ML_DSA_87_SK_LEN,   ML_DSA_87_SIG_LEN,
    // Операції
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

Зверніть увагу, що `ml_dsa_verify` повертає `Result<Bool, PqError>`:

- `Result.Ok(true)` — підпис дійсний.
- `Result.Ok(false)` — підпис недійсний (зокрема неправильна довжина підпису або контекст довший за 255 байтів).
- `Result.Err(PqError.InvalidKeyLength { ... })` — неправильна довжина відкритого ключа.

### Швидкий приклад {#quick-example}

```verum
mount core.security.pq.PqError;
mount core.security.pq.ml_dsa.{MlDsaVariant, ml_dsa_keygen, ml_dsa_sign, ml_dsa_verify};

fn example() -> Result<(), PqError> {
    let v = MlDsaVariant.MlDsa65;

    // Підписувач
    let kp = ml_dsa_keygen(v)?;
    let message = b"release binary sha256: ...";
    let sig = ml_dsa_sign(v, &kp.secret_key, message)?;

    // Верифікатор (окрема сторона, що вже має kp.public_key)
    let ok = ml_dsa_verify(v, &kp.public_key, message, &sig.bytes)?;
    assert_eq(ok, true);
    Result.Ok(())
}
```

### Підпис із підмішуванням випадковості (hedged signing) {#hedged-signing}

FIPS 204 §6 визначає як **детерміновані**, так і **hedged** (із підмішуванням
випадковості) підписи. Реалізація `ml_dsa_sign` у Verum використовує hedged-підпис:
для кожного підпису відбирається свіжа випадковість із CSPRNG часу виконання,
яка поєднується з гешем повідомлення. Це захищає від атак із впровадженням
помилок (fault-injection) на детерміновані підписи, зберігаючи властивості
безпеки обох режимів.

---

## SPHINCS+ — `core.security.pq.sphincs_plus` {#sphincs-core-security-pq-sphincsplus}

### Що таке SPHINCS+ {#what-is-sphincs}

*Безстановий* (stateless) цифровий підпис *на основі геш-функцій*. Безпека
спирається виключно на **стійкість до колізій + стійкість до пошуку другого
прообразу** базової геш-функції — і ні на що більше. Жодної алгебраїчної
структури, жодних припущень про ґратки, жодних теоретико-числових задач.

Це робить SPHINCS+ найконсервативнішим доступним PQ-варіантом: відомі
квантові алгоритми (алгоритм Ґровера та варіант Брассара) обмежують атаку
загальною складністю O(2^(n/2)), що є тією самою нижньою межею, з якою
стикається кожен примітив на основі гешів. Якщо криптоаналіз ґраток просунеться
швидше, ніж очікувалося, і ML-DSA впаде, SPHINCS+ стане резервним варіантом,
який не поділяє цього режиму відмови.

### Компроміси порівняно з ML-DSA {#trade-offs-vs-ml-dsa}

| Властивість | SPHINCS+ | ML-DSA |
|---|---|---|
| Відкритий ключ | 32–64 B | 1.3–2.6 KB |
| Секретний ключ | 64–128 B | 2.5–4.9 KB |
| Підпис | 7.8–49.9 KB | 2.4–4.6 KB |
| Пропускна здатність підписання | повільно (~3–100 мс) | швидко (~0.5–2 мс) |
| Пропускна здатність перевірки | швидко (~30–200 мкс) | швидко (~50–200 мкс) |
| Припущення безпеки | лише стійкість гешу до колізій | ґратки (M-LWE / M-SIS) |

Більшість продакшн-розгортань використовують ML-DSA як основний підпис, а
SPHINCS+ як підстрахування — наприклад, гібридні сертифікати X.509, що
перехресно підписані обома схемами. Застосунку дозволено довіряти їх
об’єднанню; зловмисник змушений зламати обидві.

### Дванадцять наборів параметрів {#twelve-parameter-sets}

Дванадцять стандартизованих наборів параметрів (FIPS 205 §10.1 таблиця 2):

* **Сімейство гешів** — SHA-2 або SHAKE.
* **Рівень безпеки** — 128 / 192 / 256 бітів PQ.
* **Варіант** — `s` (малий підпис, повільніше підписання) або `f` (швидке підписання, більший підпис).

```verum
public type SphincsPlusVariant is
    | SlhDsaSha2_128s | SlhDsaSha2_128f
    | SlhDsaSha2_192s | SlhDsaSha2_192f
    | SlhDsaSha2_256s | SlhDsaSha2_256f
    | SlhDsaShake_128s | SlhDsaShake_128f
    | SlhDsaShake_192s | SlhDsaShake_192f
    | SlhDsaShake_256s | SlhDsaShake_256f;
```

Методи доступу до розмірів для кожного варіанта повторюють ML-DSA:

```verum
implement SphincsPlusVariant {
    public fn public_key_len(&self) -> Int;
    public fn secret_key_len(&self) -> Int;
    public fn signature_len(&self) -> Int;
    public fn nist_category(&self) -> Int;     // 1, 3 або 5
    public fn is_fast(&self) -> Bool;          // true для варіантів `f`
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

### Підпис із підмішуванням випадковості (за замовчуванням) {#hedged-signing-default}

`slh_dsa_sign` використовує підмішування випадковості (hedged) згідно з
FIPS 205 Alg. 19/22: свіжа `n`-байтова випадковість (`opt_rand`)
відбирається з `core.random.secure.secure_random_bytes(n)` і подається
безпосередньо до `PRF_msg(SK.prf, opt_rand, M')`. Якщо CSPRNG повертає
менше ніж `n` байтів, відбувається перехід до `PK.seed` (детермінований
режим) — підпис залишається дійсним; втрачається лише стійкість до атак
із впровадженням помилок. Також експортуються детермінована точка входу
(`slh_dsa_sign_deterministic`) та точки входу з прив’язкою до контексту
(`slh_dsa_sign_with_context` / `slh_dsa_verify_with_context`).

### Коли який варіант обирати {#when-to-choose-which-variant}

| Сценарій | Рекомендовано |
|---|---|
| Мінімальний бюджет під відкритий ключ on-chain; одноразове підписання | `SlhDsaSha2_128s` |
| Швидке підписання для високопродуктивних потоків журналів | `SlhDsaSha2_128f` |
| Максимальний 256-бітний PQ-мінімум; підпис раз — перевірка багато разів | `SlhDsaSha2_256s` |
| Криптографічний стек повністю на базі SHAKE | відповідний `SlhDsaShake_*` |

---

## Міркування безпеки {#security-considerations}

### Неявне відхилення в ML-KEM {#implicit-rejection-in-ml-kem}

`decapsulate` у ML-KEM **ніколи** не повертає чіткої помилки «недійсний
шифротекст» для коректно сформованих вхідних даних потрібної довжини.
Зловмисник, який подає сміттєвий шифротекст, отримує у відповідь
детермінований спільний секрет — конкретно `Hash(sk, ct)` — який він не може
передбачити без `sk`.

Це ключова властивість перетворення Фудзісакі–Окамото: подальше використання
«неправильного» спільного секрету призводить до відмов автентифікації далеко
від етапу декапсуляції, не даючи зловмиснику жодної інформації.

Ваш протокол має продовжувати використовувати повернений спільний секрет і
дозволяти звичайній автентифікації AEAD завершитися невдачею. **Не** обробляйте
окремо шифротекст, що «виглядає неправильно», через раннє відхилення — це
створює витік інформації.

### Зберігання ключів {#key-storage}

- Секретні ключі ML-KEM мають розмір 1.6–3.2 КіБ — це не одне щільне
  значення на кшталт 32-байтного скаляра ECDH. Зберігайте їх обережно; не
  змішуйте фрагменти з іншими ключами.
- Секретні ключі ML-DSA мають розмір 2.5–4.9 КіБ.
- Очищуйте пам’ять під час звільнення (drop); для довгострокових ключів
  віддавайте перевагу апаратним сховищам ключів.

### Сторонні канали {#side-channels}

- Усі три схеми реалізовано чистою мовою Verum із дотриманням дисципліни
  константного часу; операції на ґратках і геш-деревах уникають
  розгалужень за секретними бітами.
- Множення поліномів (гарячий шлях) використовує теоретико-числові
  перетворення (NTT), які за своєю природою працюють за константний час.
- Нуль таблиць, індексованих секретними бітами.

### Гібрид із класичною схемою — рекомендовано {#hybrid-with-classical-recommended}

Жодна з PQ-схем не пройшла десятиліть криптоаналітичної перевірки, яку мають
RSA / ECC. Консенсус спільноти (NIST, IETF, Chrome, Cloudflare, …) полягає в
тому, щоб розгортати **гібриди** у найближчому майбутньому. Навіть якщо буде
знайдено злам ML-KEM, класична гілка X25519 збереже безпеку рукостискання.

Компонуйте `X25519` + `ml_kem` + `hkdf_sha256` щоразу, коли протокол
потребує гібридного обміну ключами (`core.net.tls` наразі узгоджує
класичні `X25519` і `Secp256r1`).

### Повторне відтворення підпису {#signature-replay}

ML-DSA забезпечує *неспростовність* того, хто підписав повідомлення, але НЕ
захищає від повторного відтворення (replay). Завжди включайте унікальний
ідентифікатор (nonce, часову мітку, порядковий номер) у підписане
повідомлення, якщо повторне відтворення є загрозою.

---

## Характеристики продуктивності {#performance-characteristics}

Усі три схеми виконуються через реалізації NTT, SHA-2 та SHA-3/SHAKE на
чистому Verum без зовнішніх бібліотек C. Операції ML-KEM у нативному коді
виконуються менш ніж за мілісекунду (у кілька разів повільніше за X25519
ECDH); підписання ML-DSA має змінну затримку через цикл вибірки з
відхиленням; варіанти SLH-DSA `f` оптимізують затримку підписання ціною
більших підписів, тоді як варіанти `s` мінімізують розмір підпису.

## Тестові вектори {#test-vectors}

Опубліковані вектори відомих відповідей NIST ACVP охоплюють ML-KEM, ML-DSA
та SLH-DSA:

- [NIST ACVP post-quantum cryptography](https://csrc.nist.gov/projects/cryptographic-algorithm-validation-program/post-quantum-cryptography)

Каталоги тестів відповідності розташовані в `core-tests/security/pq/ml_kem`,
`core-tests/security/pq/ml_dsa` і `core-tests/security/pq/sphincs_plus`
(проходять під інтерпретатором; паритет нативного AOT відстежується окремо).

---

## Структура файлів {#file-layout}

| Файл | Роль |
|---|---|
| `core/security/pq/ml_kem.vr`       | ML-KEM-512/768/1024 |
| `core/security/pq/ml_dsa.vr`       | ML-DSA-44/65/87 |
| `core/security/pq/sphincs_plus.vr` | SLH-DSA-{SHA2,SHAKE}-{128,192,256}{s,f} — 12 наборів параметрів |
| `core/security/pq/mod.vr`          | Публічні реекспорти |

## Пов’язані модулі {#related-modules}

- [`core.security.ecc.x25519`](/uk/docs/stdlib/security/ecc) — поєднуйте
  з ML-KEM для гібридного PQ KEX.
- [`core.security.kdf.hkdf`](/uk/docs/stdlib/security/kdf) — об’єднуйте
  гібридні спільні секрети через HKDF.
- [`core.net.tls`](/uk/docs/stdlib/net/tls/) — транспорт TLS 1.3 (наразі узгоджує `X25519` і `Secp256r1`).

## Джерела {#references}

- [NIST FIPS 203 — ML-KEM](https://doi.org/10.6028/NIST.FIPS.203)
- [NIST FIPS 204 — ML-DSA](https://doi.org/10.6028/NIST.FIPS.204)
- [NIST FIPS 205 — SLH-DSA](https://doi.org/10.6028/NIST.FIPS.205)
- [IETF draft-ietf-tls-hybrid-design](https://datatracker.ietf.org/doc/draft-ietf-tls-hybrid-design/) — гібридний дизайн TLS
- [Cloudflare: The state of PQ in TLS](https://blog.cloudflare.com/pq-2024)
- Bernstein, Lange, «Post-quantum cryptography» (2017), *Nature*
