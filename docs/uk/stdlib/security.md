---
sidebar_position: 2
title: security
description: Стандартна бібліотека безпеки — криптографічні примітиви, теги класифікації часу виконання, ідентичність робочих навантажень, секрети та регіони.
status: regression-only
locale: "uk"
canonicalId: "stdlib/security"
canonicalSha256: "984b720c8316b7be"
slug: "/uk/docs/stdlib/security"
---

# `core.security` {#core-security}

Стандартна бібліотека безпеки Verum — це консолідоване піддерево, яке охоплює:

- **Криптографічні примітиви** — геші (сімейство SHA-2 + BLAKE3 +
  некриптографічні CRC-32/32C/XXH64/MurmurHash3), MAC, KDF (HKDF +
  PBKDF2), симетричні шифри, AEAD, еліптичну криптографію
  (Ed25519, X25519, P-256, ECVRF, спарювання BLS12-381), постквантову
  криптографію (ML-KEM, ML-DSA, SPHINCS+), HPKE (RFC 9180), системи
  доведення з нульовим розголошенням (Halo2 + KZG10, STARK + FRI).
- **Високорівневі примітиви автентифікації** — JWT (RFC 7519/7515), COSE
  (RFC 9052), TOTP/HOTP (RFC 4226/6238), гешування паролів у
  модульному форматі PHC, токени сесій/CSRF/OTP на базі CSPRNG.
- **Цілісність + походження (provenance)** — дерева Меркла (RFC 6962 у стилі CT),
  верифікатор ідентичності сервера X.509 + RFC 6125.
- **Теги класифікації часу виконання** та явні порівняння потоків.
- **Ідентичність робочих навантажень** (SPIFFE / SPIRE).
- **Сховища секретів** (HashiCorp Vault, AWS Secrets Manager, GCP
  Secret Manager).
- **Ізоляція на основі регіонів** — посилання `&'r T` із нульовими накладними витратами.

Повну карту та архітектурний контекст дивіться в
**[огляді безпеки](/uk/docs/stdlib/security/overview)**.

## Ідентичність сертифікатів, шляхи та відкликання {#certificate-identity-paths-and-revocation}

`parse_certificate` зберігає байти сертифіката, підписаний
TBSCertificate та підпис. Клонування `X509Certificate` поділяє його
незмінний результат розбору. `verify_server_identity` зіставляє DNS-імена з
DNS-записами Subject Alternative Name, а IP-літерали — з IP-записами. DNS-запис,
що містить IP-адресу, не може задовольнити IP-посилання.

`build_paths` повертає ланцюжки-кандидати, які закінчуються на якорі довіри із переданого
сховища довіри. Викликач повинен провалідувати вибраний ланцюжок. `build_ocsp_request`
кодує серійний номер листового сертифіката та геші закодованого імені суб’єкта
видавця й бітового рядка публічного ключа. Парсери відповідей OCSP та CRL наразі
повертають помилки. Тому жорстка перевірка відкликання (hard-fail) не може встановити
дійсний статус на основі отриманої відповіді. Отруєне блокування кешу CRL повертає
`CrlOperationError.CachePoisoned`.

Атестації WebAuthn packed та FIDO U2F перевіряють підпис за допомогою
облікових даних або листового сертифіката атестації, як визначено форматом.
Викликач перевіряє ланцюжок сертифікатів атестації щодо своїх налаштованих
коренів довіри. Атестація Apple повертає `WebAuthnError.InvalidAttestation`,
оскільки її nonce сертифіката та прив’язка ключа облікових даних не підтримуються.

`core.security.x509.SpkiRsaPublicKey` представляє компоненти RSA, декодовані
із SubjectPublicKeyInfo. Верифікатор підписів приймає окремий
тип `core.security.sig.rsa.RsaPublicKey`.

## Ідентифікатори об’єктів X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` зберігає впорядковану послідовність значень дуг `UInt32`.
`Oid.from` копіює переданий зріз. Його реалізації `PartialEq` та `Eq`
порівнюють повну послідовність. Його реалізація `Hash`
використовує канонічний геш `List`, включно з довжиною послідовності та кожною дугою.
Окремо виділені ідентифікатори з однаковими дугами порівнюються як рівні та передають
однакові значення в гешер. Узагальнені функції можуть вимагати ці протоколи.

## Рівність значень походження {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` та
`SlsaProvenance` реалізують `PartialEq`. Для анотацій і параметрів збірки
вони використовують рівність JSON-значень.

## Підписи ролей TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` перевіряє канонічні
байти поля `signed` конверта відносно `RoleDef` і мапи довірених
ключів. Кожен авторизований ідентифікатор ключа зараховується один раз після успішної
перевірки. Повторні підписи та ключі поза роллю не збільшують
лічильник. `RoleDef.new(keyids, threshold)` повертає `Maybe.None` для
порогу меншого за одиницю. Коли ролі бракує підписів, `InsufficientSignatures`
повідомляє кількість перевірених підписів та необхідний поріг.

Профіль TUF у Verum використовує канонізацію JSON RFC 8785 (JCS).
Для RSA значення `public` ключа містить PEM `PUBLIC KEY`
(SubjectPublicKeyInfo), модуль має щонайменше 2048 біт, а підпис подається
в шістнадцятковому форматі. Підтримувані схеми — `rsassa-pkcs1v15-sha256` та
`rsassa-pss-sha256`. PSS використовує SHA-256 для MGF1 і 32-байтову сіль.
`verify_one_signature` повертає `UnavailableVerifier` для Ed25519 і P-256.

Нижньорівневі функції `core.security.sig.rsa` перевіряють PKCS#1 v1.5 та
PSS із SHA-256, SHA-384 або SHA-512. `verify_pkcs1_v15` і `verify_pss`
приймають байти повідомлення. Їхні аналоги з суфіксом `_prehashed` приймають дайджест
точної довжини вибраного гешу. Обидві функції PSS приймають явну довжину солі.
[Перевірка ролей](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
та [перевірка RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Локальні репозиторії TUF {#local-tuf-repositories}

`TufKey` порівнює тип ключа, схему та JSON-матеріал ключа через
`PartialEq`.

`core.security.tuf.repository.LocalRepository` читає метадані й цілі через
`core.io.file.read_async`. Запит для кореня версії 2 читає
`metadata/2.root.json` у будь-якому режимі знімків. Timestamp завжди використовує
`metadata/timestamp.json`. У режимі узгоджених знімків (consistent-snapshot) запитана версія
також додається як префікс до імен метаданих snapshot, targets і делегованих метаданих.
`compose_metadata_url` дотримується тих самих правил іменування для HTTP-репозиторіїв.
Обидва транспорти застосовують обмеження розміру для запитаної ролі або цілі.

Помилка операційної системи `NotFound` стає `RepoError.NotFound` для метаданих
або `RepoError.TargetNotFound` для цілі. Інші файлові помилки залишаються
`RepoError.IoFailure`; помилки прав доступу й розв’язання шляхів не повідомляються
як відсутній вміст. Методи не вимагають контексту файлової системи.

Передайте зафіксований за вмістом конверт `root.json` до `parse_root_public`, а потім передайте
отриманий корінь до `trusted_state_new`. `rotate_root(&mut state, bytes)`
приймає рівно наступну версію кореня після перевірки підписаного корисного навантаження
за роллю попереднього кореня та роллю запропонованого кореня. У разі збою
`state.root_version()` продовжує повертати попередню версію.

`update(&mut state, &repository).await` автентифікує метадані timestamp, snapshot
і верхньорівневих targets. `download_target(&state, &repository, &path)`
за потреби завантажує відповідні делегації. Кожен батьківський вузол надає авторизовані
ключі, поріг підписів та обмеження шляхів для свого нащадка. Шлях може
відповідати підписаному glob-шаблону або префіксу SHA-256 його байтів UTF-8. Клієнт
перевіряє довжину завантаженої цілі та заявлені геші перед поверненням
її байтів.

Для офлайн-пошуку `cache_delegated_targets` перевіряє підписаний делегований
конверт відносно довіреного знімка та його іменованого батька. `lookup_target`
використовує перевірені метадані, що вже присутні у стані. Реалізації
репозиторію можуть повертати `RepoError.NotFound { role, version }` для
відсутньої ревізії метаданих.

Для узгодженого знімка як `LocalRepository.fetch_target`, так і
`compose_target_url` додають переданий геш на початок базового імені цілі.
Наприклад, логічний шлях `bin/café` стає `bin/<hash>.café`. Коли
узгоджені знімки вимкнені або геш не передано, шлях залишається
`bin/café`.

`repo_cache_insert` зберігає список байтів і час його вставлення.
`repo_cache_lookup` повертає незалежну копію, поки запис перебуває в межах свого
TTL, включно із секундою завершення терміну дії. Читання після закінчення терміну, до
часової мітки вставлення або з отруєного блокування повертає `Maybe.None`. Перший
записувач, який відновлює отруєний кеш, замінює його вміст новим записом.

Вихідний код: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr).

## Швидкі посилання {#quick-links}

### Криптографічні примітиви {#cryptographic-primitives}

- [`hash`](/uk/docs/stdlib/hash) — SHA-256/384/512, BLAKE3,
  CRC-32/32C, XXH64, MurmurHash3 (32 + 128 біт)
- [`mac`](/uk/docs/stdlib/mac) — сімейство HMAC-SHA + Poly1305
- [`kdf`](/uk/docs/stdlib/security/kdf) — HKDF + PBKDF2 (HMAC-SHA256/384/512)
- [`cipher`](/uk/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/uk/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/uk/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), спарювання BLS12-381 + порогові підписи
- [`pq`](/uk/docs/stdlib/security/pq) — постквантові ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/uk/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (постквантово-стійкі)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (режим Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — примітив, що лежить
  в основі ECH, MLS, Privacy Pass
- [`util`](/uk/docs/stdlib/subtle) — операції за константний час, занулення, RNG

### Примітиви токенів та облікових даних {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) із HS256/384/512
  та EdDSA; `alg:none` відхиляється, плутанина алгоритмів блокується
  типізованим `JwtKey`, порівняння підписів за константний час
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — форма для ключів доступу WebAuthn,
  CWT, mDoc
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); рівномірна вибірка з відхиленням,
  перевірка ±вікна проти розсинхронізації, URI ініціалізації `otpauth://`
- `password_hash` — модульний формат PHC із бекендом PBKDF2-HMAC-SHA256;
  нижній поріг 100k ітерацій, перевірка за константний час
- `token` — токени сесій/CSRF/OTP на базі CSPRNG (URL-безпечний
  base64, hex, числовий) із мінімальною ентропією 128 біт
- `merkle` — дерево Меркла у стилі CT RFC 6962; доведення включення з
  підняттям непарного листка (захист від CVE-2012-2459)

:::caution{title="Усе, що потребує свіжої випадковості, зупиняється на Рівні 0"}
Перевірено. Три з наведених вище модулів не можуть сформувати значення
під керуванням інтерпретатора, і вони завершуються збоєм у момент запиту
випадкових байтів:

```text
Pbkdf2Sha256Hasher.with_defaults().hash(pw)  →  [xmod-unresolved]
otp.generate_secret(20)                      →  [xmod-unresolved]
token.generate_bytes(16)                     →  [xmod-unresolved]

Panic: [xmod-unresolved] cross-module call to '...fill_secure...'
never resolved: the callee's body is absent from the assembled module
```

Сама функція `random.secure.fill_secure` працює справно — при прямому виклику з вашої
власної програми вона коректно заповнює буфер, 4 з 4 байтів ненульові. Не
розв’язується саме виклик з одного модуля стандартної бібліотеки до
іншого, тому сіль, секрет OTP і токен сесії завершуються помилкою
генерації, а не генеруються неякісно. Та сама паніка зупиняє адресні токени QUIC
та ключі stateless-reset.

**Сприймайте це як «не може виконуватися», а не «працює слабо».** Тут ніщо не виробляє
значень із низькою ентропією; виклик переривається. `rsa_oaep.mgf1_sha1`, яка не потребує
свіжої випадковості, працює — тож збій точно відстежує залежність від випадковості.
:::

### Ідентичність, секрети, політика {#identity-secrets-policy}

- [`spiffe`](/uk/docs/stdlib/security/spiffe) — ідентичність робочих навантажень
- [`secrets`](/uk/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/uk/docs/stdlib/security/labels) — теги часу виконання та порівняння потоків
- [`regions`](/uk/docs/stdlib/security/regions) — ізоляція на основі регіонів
- [`capabilities`](/uk/docs/stdlib/security/capabilities) — обмеження повноважень та обмеження анотацій

## З чого почати {#where-to-start}

- **Новачок у криптографії?** Спершу прочитайте
  [огляд](/uk/docs/stdlib/security/overview), щоб зрозуміти
  архітектурний контекст і модель загроз, а потім перейдіть до швидкого старту
  для потрібного вам примітива.
- **Будуєте TLS / QUIC?** Ви використовуватимете
  [`aead`](/uk/docs/stdlib/security/aead),
  [`kdf`](/uk/docs/stdlib/security/kdf),
  [`ecc`](/uk/docs/stdlib/security/ecc) та
  [`pq`](/uk/docs/stdlib/security/pq). Більшість роботи з TLS відбувається всередині
  [`core.net.tls`](/uk/docs/stdlib/net), який використовує їх як
  базові примітиви.
- **Працюєте з PII / регульованими даними?**
  [`labels`](/uk/docs/stdlib/security/labels) описує теги часу виконання
  та їхні межі. Ваш застосунок має самостійно забезпечувати дотримання політики на
  межах журналів, відповідей та іншого виведення.
- **Працюєте в Kubernetes?**
  [`spiffe`](/uk/docs/stdlib/security/spiffe) надає ідентичність робочих навантажень
  через SPIRE; [`secrets`](/uk/docs/stdlib/security/secrets)
  забезпечує доступ до Vault / хмарних секретів.

## Пов’язані посібники {#related-guides}

- [Посібник практика з безпеки](/uk/docs/guides/security) — що
  Verum запобігає за конструкцією, а що вимагає дисципліни
  програміста.
