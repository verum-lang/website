---
sidebar_position: 2
title: security
description: "Стандартна бібліотека безпеки — криптографічні примітиви, мітки класифікації часу виконання, ідентичність робочих навантажень, секрети та регіони."
status: partial
status_detail: "Криптографічні примітиви (KDF включно з Argon2id, шифри, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (типи, ключі COSE, дані автентифікатора, атестація, реєстрація та наскрізна автентифікація Ed25519), мітки безпеки, повноваження, секрети, регіони, SPIFFE, X.509, TUF, Sigstore та утиліти операцій сталого часу й обнулення мають часткове покриття в інтерпретаторі в межах core-tests/security/*; живі зовнішні кінцеві точки KMS/OIDC та нативний паритет AOT відстежуються окремо."
locale: "uk"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/uk/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` охоплює криптографічні конструкції, облікові дані, PKI,
верифікацію ланцюга постачання, ідентичність робочих навантажень, сховища
секретів, мітки класифікації часу виконання та ізоляцію на основі регіонів:

- **Криптографічні конструкції** — KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), симетричні
  шифри (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), криптографія на еліптичних кривих (`ecc`: Ed25519,
  X25519, P-256, ECVRF, спарювання BLS12-381), підписи та шифрування RSA
  (`sig`, `encrypt`), постквантова криптографія (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) та системи доведень із нульовим
  розголошенням (`zk`: Halo2 + KZG10, STARK + FRI).
- **Високорівневі примітиви автентифікації та облікових даних** — JWT
  (`jwt`, RFC 7519/7515), COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), гешування
  паролів у модульному форматі PHC (`password_hash`), токени сесії/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) та
  облікові дані AWS (`aws_credentials`).
- **Цілісність, PKI та походження (provenance)** — дерева Меркла
  (`merkle`, RFC 6962), журнали прозорості (`transparency_log`), SLSA/DSSE/in-toto provenance (`provenance`), TUF (`tuf`),
  Sigstore (`sigstore`), а також X.509 (`x509`) + верифікація ідентичності сервера за RFC 6125.
- **Мітки класифікації часу виконання** (`labels`) і явні порівняння потоків.
- **Ідентичність робочих навантажень** (`spiffe` — SPIFFE / SPIRE).
- **Сховища секретів** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Ізоляція на основі регіонів** (`regions`) і керування повноваженнями
  часу виконання (`permission`).

## Швидкий старт {#quick-start}

```verum
mount core.security.labels.{Label, labeled, flows_to, join, combine};
mount core.subtle.constant_time.constant_time_eq_text;

fn main() {
    let pub_val = labeled(Label.Public, 10);
    let sec_val = labeled(Label.Secret, 32);
    assert(flows_to(pub_val.label, sec_val.label));
    assert(!flows_to(sec_val.label, pub_val.label));
    assert_eq(join(pub_val.label, sec_val.label), Label.Secret);

    let combined = combine(pub_val, sec_val, |a, b| a + b);
    assert_eq(combined.label, Label.Secret);
    assert_eq(combined.value, 42);
    assert(constant_time_eq_text(&"sig_v1", &"sig_v1"));
}
```

## Вибір підмодуля безпеки {#choosing-a-security-submodule}

| Мета | Підмодуль | Посібник |
|---|---|---|
| Виведення ключів або гешування паролів | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Автентифіковане шифрування (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Цифрові підписи та обмін ключами | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Веб-/API-токени та автентифікація | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Хмарні секрети та ідентичність робочих навантажень | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, журнали Меркла, ланцюг постачання | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Описано нижче |
| Мітки часу виконання, регіони, дозволи | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Порівняння за сталий час та занулення | `core.subtle.{constant_time, zeroize}` (Кільце 1.5) | [`subtle`](./subtle) |

:::info{title="Геші, MAC, випадковість і примітиви сталого часу живуть у кільці 1.5"}
Побайтові примітиви дайджестів, MAC, ентропії та сталого часу / занулення
**не** розташовані в `core.security`. Вони живуть нижче — у кільці 1.5
(Ring 1.5), щоб нижчі шари (`core.collections`, `core.encoding`,
`core.storage`) могли використовувати їх без залежності від стека безпеки:

- [`core.hash`](/uk/docs/stdlib/hash) — контрольні суми, швидкі некриптографічні геші, SHA-2 / SHA-3 / BLAKE3, застарілий SHA-1
- [`core.mac`](/uk/docs/stdlib/mac) — HMAC-SHA-2 та Poly1305
- [`core.random`](/uk/docs/stdlib/random) — безпечний CSPRNG (`core.random.secure`) і детермінований PRNG (`core.random.deterministic`)
- [`core.subtle`](/uk/docs/stdlib/subtle) — порівняння сталого часу та волатильне занулення пам'яті

`core.security` для зручності повторно експортує окремі часто використовувані
типи (`Sha256`, `Blake3`, `HmacSha256`, `constant_time_eq`), але їхні
канонічні модулі — наведені вище модулі кільця 1.5.
:::

Для повної карти модулів та архітектурного контексту почніть із
**[огляду безпеки](/uk/docs/stdlib/security/overview)**.

## Ідентичність сертифікатів, шляхи довіри та відкликання {#certificate-identity-paths-and-revocation}

`parse_certificate` зберігає байти сертифіката, підписаний TBSCertificate
та підпис. Клонування `X509Certificate` спільно використовує його незмінний
результат розбору. `verify_server_identity` зіставляє DNS-імена з DNS-записами
альтернативних імен суб'єкта (SAN), а IP-літерали — з IP-записами. DNS-запис,
що містить IP-адресу, не може задовольнити посилання на IP.

`build_paths` повертає кандидатні ланцюжки, що завершуються якорем довіри
з переданого сховища довіри. Викликачі мають самостійно валідувати вибраний
ланцюжок. `build_ocsp_request` кодує серійний номер листкового сертифіката
та геші закодованого імені суб'єкта видавця і бітового рядка відкритого
ключа. Парсери відповідей OCSP та CRL наразі повертають помилки. Через це
жорстка перевірка відкликання (hard-fail) не може підтвердити дійсний статус
за отриманою відповіддю. Отруєне блокування кешу CRL повертає
`CrlOperationError.CachePoisoned`.

Атестації WebAuthn packed і FIDO U2F перевіряють підпис за допомогою
облікових даних або листкового сертифіката атестації, як визначено форматом.
Викликач перевіряє ланцюжок сертифікатів атестації відносно налаштованих
коренів довіри. Атестація Apple повертає `WebAuthnError.InvalidAttestation`,
оскільки її сертифікатний nonce і прив'язка ключа облікових даних не
підтримуються.

`core.security.x509.SpkiRsaPublicKey` представляє компоненти RSA, декодовані
з SubjectPublicKeyInfo. Верифікатор підписів приймає окремий тип
`core.security.sig.rsa.RsaPublicKey`.

## Ідентифікатори об'єктів X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` зберігає впорядковану послідовність значень
дуг `UInt32`. `Oid.from` копіює переданий зріз. Він реалізує `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` та `Debug`; рівність порівнює
повну послідовність, а `Hash` використовує канонічний геш `List`, включно з
довжиною послідовності та кожною дугою. Окремо виділені ідентифікатори з
однаковими дугами порівнюються як рівні та передають однакові значення до
гешера. Узагальнені функції можуть вимагати ці протоколи.

## Рівність значень походження {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` та
`SlsaProvenance` реалізують `PartialEq`. Вони використовують рівність
значень JSON для анотацій і параметрів збирання.

## Підписи ролей TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` перевіряє канонічні
байти елемента `signed` конверта відносно `RoleDef` і мапи довірених ключів.
Кожен авторизований ідентифікатор ключа зараховується один раз після успішної
верифікації. Повторні підписи та ключі поза роллю не збільшують лічильник.
`RoleDef.new(keyids, threshold)` повертає `Maybe.None` для порога меншого за
одиницю. Коли ролі бракує підписів, `InsufficientSignatures` повідомляє
кількість верифікованих підписів і необхідний поріг.

Профіль TUF у Verum використовує схему канонізації JSON RFC 8785 (JCS).
`verify_one_signature` підтримує чотири схеми підпису на чистому Verum:

- `ed25519` — 32-байтовий відкритий ключ (hex або PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) і 64-байтовий шістнадцятковий підпис через
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — відкритий ключ P-256 (hex або PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) і шістнадцятковий DER-підпис через
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` і `rsassa-pss-sha256` — RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) із модулем щонайменше 2048 бітів і шістнадцятковим
  підписом (PSS використовує SHA-256 для MGF1 і 32-байтову сіль).

Невідомі назви схем повертають `UnsupportedScheme`, а несумісні пари типу
ключа й схеми повертають `MalformedKey`.

Нижньорівневі функції `core.security.sig.rsa` перевіряють PKCS#1 v1.5 та
PSS із SHA-256, SHA-384 або SHA-512. `verify_pkcs1_v15` та `verify_pss`
приймають байти повідомлення. Їхні аналоги `_prehashed` приймають дайджест
точної довжини вибраного гешу. Обидві функції PSS приймають явну довжину
солі.
[Верифікація ролей](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
та [верифікація RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Локальні репозиторії TUF {#local-tuf-repositories}

`TufKey` порівнює свій тип ключа, схему та JSON-матеріал ключа через
`PartialEq`.

`core.security.tuf.repository.LocalRepository` читає метадані та цілі
через `core.io.file.read_async`. Запит кореневої версії 2 читає
`metadata/2.root.json` у будь-якому режимі знімків. Позначка часу (timestamp)
завжди використовує `metadata/timestamp.json`. У режимі узгоджених знімків
запитувана версія також додається як префікс до імен метаданих snapshot,
targets і делегованих метаданих. `compose_metadata_url` дотримується тих
самих правил іменування для HTTP-репозиторіїв. Обидва транспорти застосовують
обмеження розміру для запитуваної ролі або цілі.

Помилка операційної системи `NotFound` стає `RepoError.NotFound` для
метаданих або `RepoError.TargetNotFound` для цілі. Інші файлові помилки
залишаються `RepoError.IoFailure`; помилки прав доступу та розв'язання
шляхів не повідомляються як відсутній вміст. Методи не вимагають
контексту файлової системи.

Передайте закріплений за вмістом конверт `root.json` до `parse_root_public`,
а потім передайте отриманий корінь до `trusted_state_new`.
`rotate_root(&mut state, bytes)` приймає рівно наступну кореневу версію
після верифікації підписаного корисного навантаження за роллю попереднього
кореня та роллю запропонованого кореня. У разі збою `state.root_version()`
продовжує повертати попередню версію.

`update(&mut state, &repository).await` автентифікує метадані timestamp,
snapshot і верхньорівневих targets. `download_target(&state, &repository, &path)`
за потреби завантажує відповідні делегації. Кожен батьківський рівень надає
авторизовані ключі, поріг підписів та обмеження шляхів для свого дочірнього
рівня. Шлях може відповідати підписаному glob-шаблону або префіксу SHA-256
його байтів UTF-8. Клієнт перевіряє довжину завантаженої цілі та оголошені
геші перед поверненням її байтів.

Для офлайн-пошуку `cache_delegated_targets` перевіряє підписаний делегований
конверт відносно довіреного знімка та його іменованого батьківського рівня.
`lookup_target` використовує верифіковані метадані, уже наявні у стані.
Реалізації репозиторію можуть повертати `RepoError.NotFound { role, version }`
для відсутньої ревізії метаданих.

Для узгодженого знімка і `LocalRepository.fetch_target`, і
`compose_target_url` додають переданий геш як префікс до базового імені
цілі. Наприклад, логічний шлях `bin/café` стає `bin/<hash>.café`. Якщо
узгоджені знімки вимкнено або геш не передано, шлях залишається `bin/café`.

`repo_cache_insert` зберігає список байтів і час його вставлення.
`repo_cache_lookup` повертає незалежну копію, доки запис перебуває в межах
свого TTL, включно із секундою завершення терміну дії. Читання після
закінчення терміну дії, до мітки часу вставлення або з отруєного блокування
дає `Maybe.None`. Перший записувач, що відновлює отруєний кеш, замінює його
вміст новим записом.

Джерела: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (репозиторії, формування URL та `RepoCache`) і [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` та `lookup_target`; імпортуйте `parse_root_public`, `rotate_root` і `cache_delegated_targets` напряму з `core.security.tuf.client`).

## Облікові дані, OIDC і журнали прозорості {#credentials-oidc-transparency-log}

Три модулі безпеки вищого рівня спільно забезпечують облікові дані, верифікацію федеративної ідентичності та аудит із дописуванням лише в кінець (append-only) у `core.storage`, `core.cog` і `core.security`:

| Модуль | Роль | Ключовий публічний інтерфейс |
|---|---|---|
| `core.security.aws_credentials` | Єдине джерело істини для облікових даних AWS IAM / STS, яке спільно використовують `core.security.secrets.aws` і `core.storage.s3.signing` (Кільце 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` завжди виводить `AwsCredentials([redacted])` |
| `core.security.oidc` | Виявлення OpenID Connect (`/.well-known/openid-configuration`), завантаження JWKS із кешуванням за TTL та валідація JWT за RFC 8725 (Кільце 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Журнал прозорості з тайловою адресацією та дописуванням лише в кінець за RFC 6962 / RFC 9162, із зобов'язаннями `SignedTreeHead` на базі Ed25519 та доведеннями узгодженості (Кільце 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Безключовий підпис коду та верифікація через Rekor v2, сертифікати CSR Fulcio, пакети DSSE та прив'язки ідентичності OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Серверні церемонії реєстрації та автентифікації довіряючої сторони WebAuthn Level 3 / FIDO2 CTAP2 із перевірками COSE_Key (Ed25519, EC2, RSA) та атестації | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Прихований контейнер облікових даних AWS, спільний для Secrets Manager та S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Параметри верифікатора OIDC для довіреної публікації (точний збіг видавця та аудиторії;
    // OidcAudience надає Single(Text) і OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Рівність значень і гешування X.509 OID.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Швидкі посилання {#quick-links}

### Базові примітиви (кільце 1.5 — поза `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/uk/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 біт), застарілий SHA-1
- [`core.mac`](/uk/docs/stdlib/mac) — сімейство HMAC-SHA-2 + Poly1305
- [`core.random`](/uk/docs/stdlib/random) — системний CSPRNG (`core.random.secure`) +
  детерміновані PRNG (`core.random.deterministic`)
- [`core.subtle`](/uk/docs/stdlib/subtle) — порівняння сталого часу
  (`constant_time`) + волатильне занулення пам'яті (`zeroize`)

### Криптографічні конструкції у `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/uk/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) та `argon2` (RFC 9106 Argon2id із профілями OWASP 2024 і форматуванням PHC)
- [`cipher`](/uk/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/uk/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/uk/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), спарювання BLS12-381 + порогові підписи
- [`pq`](/uk/docs/stdlib/security/pq) — постквантові ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/uk/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (постквантово-стійкі)
- `hpke` — гібридне шифрування з відкритим ключем RFC 9180 (режим Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — примітив, що лежить
  в основі ECH, MLS, Privacy Pass
- `sig` / `encrypt` — верифікація підписів RSA PKCS#1 v1.5 / PSS та
  шифрування RSA-OAEP для зворотної сумісності зі спадковими системами

### Примітиви токенів та облікових даних {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) із HS256/384/512 та EdDSA;
  `alg:none` відхиляється, підміна алгоритму блокується типізованим
  `JwtKey`, порівняння підпису сталого часу
- `cose` — CBOR Object Signing and Encryption (RFC 9052); Sign1 (EdDSA) +
  Mac0 (HS256/384/512) — формат, що лежить в основі passkey WebAuthn,
  CWT, mDoc
- `webauthn` — перевірка на стороні relying party за FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) із декодуванням ключів COSE, розбором
  атестації CBOR, контролем `rpIdHash`/UP/UV/signCount і перевіркою
  тверджень Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); рівномірна вибірка з
  відхиленням, перевірка з антидрейфовим вікном ±window, URI ініціалізації
  otpauth://
- `password_hash` — модульний формат PHC із бекендом PBKDF2-HMAC-SHA256;
  нижній поріг 100k ітерацій, верифікація сталого часу
- `token` — токени сесії/CSRF/OTP на основі CSPRNG (URL-safe base64, hex,
  числові) із мінімумом 128 бітів ентропії
- `merkle` — дерево Меркла в стилі CT за RFC 6962; доведення включення з
  підвищенням непарних листків (захист від CVE-2012-2459)

Модулі `password_hash`, `otp` і `token` отримують свіжу сіль, секрети й
випадкові байти через `core.random.secure` (`fill_secure` / `fill_secure_array`)
на базі системного CSPRNG.

### Ідентичність, секрети, політика {#identity-secrets-policy}

- [`spiffe`](/uk/docs/stdlib/security/spiffe) — ідентичність робочих навантажень
- [`secrets`](/uk/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/uk/docs/stdlib/security/labels) — мітки часу виконання та порівняння потоків
- [`regions`](/uk/docs/stdlib/security/regions) — ізоляція на основі регіонів
- [`capabilities`](/uk/docs/stdlib/security/capabilities) — обмеження повноважень і обмеження анотацій

## З чого почати {#where-to-start}

- **Уперше працюєте з криптографією?** Спочатку прочитайте
  [огляд](/uk/docs/stdlib/security/overview), щоб зрозуміти архітектурний
  контекст і модель загроз, а потім перейдіть до швидкого старту потрібного
  вам примітива.
- **Будуєте TLS / QUIC?** Вам знадобляться
  [`aead`](/uk/docs/stdlib/security/aead),
  [`kdf`](/uk/docs/stdlib/security/kdf),
  [`ecc`](/uk/docs/stdlib/security/ecc) та
  [`pq`](/uk/docs/stdlib/security/pq). Більшість роботи з TLS відбувається
  всередині [`core.net.tls`](/uk/docs/stdlib/net), який споживає їх як
  базові примітиви.
- **Працюєте з PII / регульованими даними?**
  [`labels`](/uk/docs/stdlib/security/labels) описує мітки часу виконання
  та їхні межі. Ваш застосунок має сам забезпечувати дотримання власної
  політики на межах журналів, відповідей та інших виводів.
- **Запускаєтеся в Kubernetes?**
  [`spiffe`](/uk/docs/stdlib/security/spiffe) надає ідентичність робочих
  навантажень через SPIRE; [`secrets`](/uk/docs/stdlib/security/secrets)
  передає секрети з Vault або хмарних сховищ.

## Пов'язані посібники {#related-guides}

- [Посібник практика з безпеки](/uk/docs/guides/security) — чому Verum
  запобігає за побудовою, а що потребує дисципліни програміста.
