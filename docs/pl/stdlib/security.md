---
sidebar_position: 2
title: security
description: "Biblioteka standardowa bezpieczeństwa — prymitywy kryptograficzne, znaczniki klasyfikacji w czasie wykonania, tożsamość obciążenia roboczego, sekrety i regiony."
status: partial
status_detail: "Prymitywy kryptograficzne (KDF w tym Argon2id, szyfry, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (typy, klucze COSE, dane uwierzytelniacza, atestacja, rejestracja oraz kompleksowe uwierzytelnianie Ed25519), etykiety bezpieczeństwa, uprawnienia, sekrety, regiony, SPIFFE, X.509, TUF, Sigstore oraz narzędzia stałoczasowe i zeroize mają częściowe pokrycie w interpreterze w core-tests/security/*; zewnętrzne punkty końcowe KMS/OIDC na żywo oraz parytet natywnego AOT są śledzone osobno."
locale: "pl"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/pl/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` obejmuje konstrukcje kryptograficzne, poświadczenia, PKI,
weryfikację łańcucha dostaw, tożsamość obciążenia roboczego (workload identity),
magazyny sekretów, znaczniki klasyfikacji w czasie wykonania oraz izolację opartą
na regionach:

- **Konstrukcje kryptograficzne** — funkcje wyprowadzania klucza KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), szyfry symetryczne (`cipher`: AES, ChaCha20), szyfry AEAD (`aead`:
  AES-GCM, ChaCha20-Poly1305), kryptografia krzywych eliptycznych (`ecc`: Ed25519,
  X25519, P-256, ECVRF, parowanie BLS12-381), podpisy i szyfrowanie RSA (`sig`,
  `encrypt`), kryptografia postkwantowa (`pq`: ML-KEM, ML-DSA, SPHINCS+), HPKE
  (`hpke`: RFC 9180) oraz systemy dowodów z wiedzą zerową (`zk`: Halo2 + KZG10,
  STARK + FRI).
- **Wysokopoziomowe prymitywy uwierzytelniania i poświadczeń** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), haszowanie haseł w formacie
  modularnym PHC (`password_hash`), tokeny sesji/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) oraz poświadczenia AWS (`aws_credentials`).
- **Integralność, PKI i proweniencja** — drzewa Merkle (`merkle`, RFC 6962), dzienniki
  przejrzystości (`transparency_log`), proweniencja SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`),
  Sigstore (`sigstore`) oraz weryfikacja tożsamości serwera X.509 (`x509`) + RFC 6125.
- **Znaczniki klasyfikacji w czasie wykonania** (`labels`) i jawne porównania
  przepływu.
- **Tożsamość obciążenia roboczego** (`spiffe` — SPIFFE / SPIRE).
- **Magazyny sekretów** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Izolacja oparta na regionach** (`regions`) oraz bramkowanie uprawnień w czasie
  wykonania (`permission`).

## Szybki start {#quick-start}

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

## Wybór podmodułu bezpieczeństwa {#choosing-a-security-submodule}

| Cel | Podmoduł | Przewodnik |
|---|---|---|
| Wyprowadzanie kluczy lub haszowanie haseł | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Szyfrowanie uwierzytelnione (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Podpisy cyfrowe i wymiana kluczy | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Tokeny Web / API i uwierzytelnianie | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Sekrety chmurowe i tożsamość obciążenia roboczego | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, dzienniki Merkle, łańcuch dostaw | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Omówione poniżej |
| Etykiety czasu wykonania, regiony, uprawnienia | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Porównanie stałoczasowe i zerowanie | `core.subtle.{constant_time, zeroize}` (Pierścień 1.5) | [`subtle`](./subtle) |

:::info{title="Funkcje skrótu, kody MAC, losowość i prymitywy stałoczasowe znajdują się w Pierścieniu 1.5"}
Prymitywy bajtowe skrótów, kodów MAC, entropii oraz operacji stałoczasowych/zerowania
pamięci **nie** znajdują się w `core.security`. Leżą one poniżej, w Pierścieniu 1.5,
aby niższe warstwy (`core.collections`, `core.encoding`, `core.storage`) mogły z nich
korzystać bez zależności od stosu bezpieczeństwa:

- [`core.hash`](/pl/docs/stdlib/hash) — sumy kontrolne, szybkie niekryptograficzne funkcje skrótu, SHA-2 / SHA-3 / BLAKE3, starsze SHA-1
- [`core.mac`](/pl/docs/stdlib/mac) — HMAC-SHA-2 i Poly1305
- [`core.random`](/pl/docs/stdlib/random) — bezpieczny CSPRNG (`core.random.secure`) i deterministyczny PRNG (`core.random.deterministic`)
- [`core.subtle`](/pl/docs/stdlib/subtle) — porównywanie stałoczasowe oraz ulotne zerowanie pamięci

`core.security` reeksportuje wybrane, często używane typy (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) dla wygody, ale ich kanonicznym domem są powyższe
moduły Pierścienia 1.5.
:::

Pełną mapę oraz kontekst architektoniczny znajdziesz w
**[przeglądzie bezpieczeństwa](/pl/docs/stdlib/security/overview)**.

## Tożsamość certyfikatu, ścieżki i unieważnianie {#certificate-identity-paths-and-revocation}

`parse_certificate` zachowuje bajty certyfikatu, podpisane `TBSCertificate` oraz
podpis. Klonowanie `X509Certificate` współdzieli niezmienny wynik parsowania.
`verify_server_identity` dopasowuje nazwy DNS do wpisów DNS w polu Subject
Alternative Name oraz literały IP do wpisów IP. Wpis DNS zawierający adres IP
nie może spełnić referencji IP.

`build_paths` zwraca kandydujące łańcuchy kończące się na kotwicy zaufania z
dostarczonego magazynu zaufania. Wywołujący musi zweryfikować wybrany łańcuch.
`build_ocsp_request` koduje numer seryjny liścia oraz skróty zakodowanej nazwy
podmiotu wystawcy i ciągu bitowego klucza publicznego. Parsery odpowiedzi OCSP
i CRL obecnie zwracają błędy. Twarde sprawdzanie unieważnienia (hard-fail) nie może
zatem potwierdzić poprawnego statusu na podstawie pobranej odpowiedzi. Zatruta
blokada pamięci podręcznej CRL zwraca `CrlOperationError.CachePoisoned`.

Poświadczenia WebAuthn packed i FIDO U2F weryfikują podpis przy użyciu klucza
poświadczenia lub certyfikatu poświadczenia liścia, zgodnie ze specyfikacją formatu.
Wywołujący sprawdza łańcuch certyfikatów poświadczenia względem skonfigurowanych
korzeni zaufania. Poświadczenie Apple zwraca `WebAuthnError.InvalidAttestation`,
ponieważ jego jednorazowa wartość (nonce) certyfikatu oraz powiązanie klucza
poświadczenia nie są obsługiwane.

`core.security.x509.SpkiRsaPublicKey` reprezentuje składowe RSA zdekodowane z
`SubjectPublicKeyInfo`. Weryfikator podpisów przyjmuje osobny typ
`core.security.sig.rsa.RsaPublicKey`.

## Identyfikatory obiektów X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` przechowuje uporządkowaną sekwencję wartości łuków
`UInt32`. `Oid.from` kopiuje dostarczony wycinek. Implementuje protokoły `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` oraz `Debug`; równość porównuje pełną
sekwencję, a `Hash` wykorzystuje kanoniczny skrót `List`, w tym długość
sekwencji oraz każdy łuk. Osobno zaalokowane identyfikatory o równych łukach
porównują się jako równe i dostarczają te same wartości do obiektu haszującego.
Funkcje generyczne mogą wymagać tych protokołów.

## Równość wartości proweniencji {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` oraz
`SlsaProvenance` implementują `PartialEq`. Dla adnotacji oraz parametrów
budowania wykorzystują one równość wartości JSON.

## Podpisy ról TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` sprawdza kanoniczne bajty
elementu `signed` koperty względem `RoleDef` i mapy zaufanych kluczy. Każdy
autoryzowany identyfikator klucza liczy się raz po pomyślnej weryfikacji.
Powtórzone podpisy oraz klucze spoza roli nie zwiększają licznika.
`RoleDef.new(keyids, threshold)` zwraca `Maybe.None` dla progu mniejszego niż
jeden. Gdy rola nie osiąga progu, `InsufficientSignatures` zgłasza zweryfikowaną
liczbę oraz wymagany próg.

Profil TUF w Verum wykorzystuje RFC 8785 JSON Canonicalization Scheme (JCS).
`verify_one_signature` obsługuje cztery schematy podpisów w czystym Verum:

- `ed25519` — 32-bajtowy klucz publiczny (szesnastkowy lub PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) i 64-bajtowy podpis szesnastkowy poprzez
  `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — klucz publiczny P-256 (szesnastkowy lub PEM
  `PUBLIC KEY` SubjectPublicKeyInfo) i szesnastkowy podpis DER poprzez
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` i `rsassa-pss-sha256` — klucz RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) z modułem o długości co najmniej 2048 bitów i
  szesnastkowym podpisem (PSS używa SHA-256 dla MGF1 oraz 32-bajtowej soli).

Nierozpoznane nazwy schematów zwracają `UnsupportedScheme`, a niedopasowane pary
typ klucza / schemat zwracają `MalformedKey`.

Niskopoziomowe funkcje `core.security.sig.rsa` weryfikują PKCS#1 v1.5 oraz PSS z
SHA-256, SHA-384 lub SHA-512. `verify_pkcs1_v15` i `verify_pss` przyjmują bajty
wiadomości. Ich odpowiedniki `_prehashed` przyjmują skrót o dokładnej długości
wybranej funkcji skrótu. Obie funkcje PSS przyjmują jawną długość soli.
[Weryfikacja ról](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
oraz [weryfikacja RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Lokalne repozytoria TUF {#local-tuf-repositories}

`TufKey` porównuje swój typ klucza, schemat oraz materiał klucza JSON poprzez
`PartialEq`.

`core.security.tuf.repository.LocalRepository` odczytuje metadane i cele
(targets) za pomocą `core.io.file.read_async`. Żądanie wersji 2 roli root odczytuje
`metadata/2.root.json` w obu trybach migawek. Rola timestamp zawsze używa
`metadata/timestamp.json`. W trybie spójnych migawek (consistent-snapshot)
żądana wersja poprzedza również nazwy metadanych snapshot, targets oraz
delegowanych. `compose_metadata_url` stosuje te same reguły nazewnictwa dla
repozytoriów HTTP. Oba transporty stosują limit rozmiaru dla żądanej roli lub celu.

Błąd systemu operacyjnego `NotFound` staje się `RepoError.NotFound` dla metadanych
lub `RepoError.TargetNotFound` dla celu. Pozostałe błędy plików pozostają jako
`RepoError.IoFailure`; błędy uprawnień i rozwiązywania ścieżek nie są zgłaszane
jako brakująca zawartość. Metody nie wymagają kontekstu systemu plików.

Przekaż przypiętą treścią kopertę `root.json` do `parse_root_public`, a następnie
przekaż wynikowy korzeń do `trusted_state_new`. `rotate_root(&mut state, bytes)`
akceptuje dokładnie następną wersję root po zweryfikowaniu podpisanego ładunku
zarówno pod rolą poprzedniego root, jak i rolą proponowanego root. W razie
niepowodzenia `state.root_version()` nadal zwraca poprzednią wersję.

`update(&mut state, &repository).await` uwierzytelnia metadane timestamp, snapshot
oraz najwyższego poziomu targets. `download_target(&state, &repository, &path)`
pobiera w razie potrzeby pasujące delegacje. Każdy rodzic dostarcza swojemu
potomkowi autoryzowane klucze, próg podpisów oraz ograniczenia ścieżek. Ścieżka może
pasować do podpisanego wzorca glob lub prefiksu SHA-256 jej bajtów UTF-8. Klient
sprawdza długość pobranego celu oraz zadeklarowane skróty przed zwróceniem jego
bajtów.

Do wyszukiwania offline funkcja `cache_delegated_targets` weryfikuje podpisaną
kopertę delegowaną względem zaufanego snapshotu i nazwanego rodzica.
`lookup_target` wykorzystuje zweryfikowane metadane obecne już w stanie.
Implementacje repozytorium mogą zwracać `RepoError.NotFound { role, version }`
dla brakującej rewizji metadanych.

W przypadku spójnej migawki zarówno `LocalRepository.fetch_target`, jak i
`compose_target_url` dopisują na początku nazwy bazowej celu dostarczony skrót.
Na przykład ścieżka logiczna `bin/café` staje się `bin/<hash>.café`. Przy
wyłączonych spójnych migawkach lub braku dostarczonego skrótu ścieżka pozostaje
`bin/café`.

`repo_cache_insert` zapisuje listę bajtów i czas jej wstawienia.
`repo_cache_lookup` zwraca niezależną kopię, dopóki wpis mieści się w swoim
czasie życia (TTL), włącznie z sekundą wygaśnięcia. Odczyt po wygaśnięciu, przed
znacznikiem czasu wstawienia lub z zatrutej blokady zwraca `Maybe.None`. Pierwszy
piszący, który odzyska zatrutą pamięć podręczną, zastępuje jej zawartość nowym
wpisem.

Źródła: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repozytoria, składanie adresów URL oraz `RepoCache`) oraz [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` i `lookup_target`; zamontuj `parse_root_public`, `rotate_root` oraz `cache_delegated_targets` bezpośrednio z `core.security.tuf.client`).

## Poświadczenia, OIDC i dzienniki przejrzystości {#credentials-oidc-transparency-log}

Trzy moduły bezpieczeństwa wyższej warstwy współdzielą poświadczenia, weryfikację tożsamości federacyjnej oraz audytowalność w trybie tylko do dopisywania (append-only) pomiędzy `core.storage`, `core.cog` i `core.security`:

| Moduł | Rola | Kluczowy interfejs publiczny |
|---|---|---|
| `core.security.aws_credentials` | Pojedyncze źródło prawdy dla materiału poświadczeń AWS IAM / STS współdzielone przez `core.security.secrets.aws` oraz `core.storage.s3.signing` (Pierścień 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` zawsze wypisuje `AwsCredentials([redacted])` |
| `core.security.oidc` | Wykrywanie OpenID Connect (`/.well-known/openid-configuration`), pobieranie JWKS z pamięcią podręczną TTL oraz walidacja JWT zgodnie z RFC 8725 (Pierścień 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Dziennik przejrzystości adresowany kafelkami (tile-addressed) tylko do dopisywania wg RFC 6962 / RFC 9162 ze zobowiązaniami `SignedTreeHead` w Ed25519 i dowodami spójności (Pierścień 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Bezkluczowe podpisywanie kodu i weryfikacja w Rekor v2, dla certyfikatów Fulcio CSR, pakietów DSSE oraz powiązań tożsamości OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Serwerowe ceremonie rejestracji i uwierzytelniania strony ufającej (relying party) WebAuthn Level 3 / FIDO2 CTAP2 z kluczami COSE_Key (Ed25519, EC2, RSA) oraz kontrolą poświadczeń | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Maskowany kontener poświadczeń AWS współdzielony przez Secrets Manager i S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Opcje weryfikatora OIDC dla zaufanego publikowania (dokładne dopasowanie wystawcy i odbiorcy;
    // OidcAudience udostępnia Single(Text) oraz OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Równość wartości oraz haszowanie OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Szybkie odnośniki {#quick-links}

### Prymitywy podstawowe (Pierścień 1.5 — poza `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/pl/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128-bit), starsze SHA-1
- [`core.mac`](/pl/docs/stdlib/mac) — rodzina HMAC-SHA-2 + Poly1305
- [`core.random`](/pl/docs/stdlib/random) — systemowy CSPRNG (`core.random.secure`) +
  deterministyczne PRNG (`core.random.deterministic`)
- [`core.subtle`](/pl/docs/stdlib/subtle) — porównanie stałoczasowe
  (`constant_time`) + ulotne zerowanie pamięci (`zeroize`)

### Konstrukcje kryptograficzne w `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/pl/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) oraz `argon2` (RFC 9106 Argon2id z profilami OWASP 2024 i formatowaniem PHC)
- [`cipher`](/pl/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/pl/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/pl/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), parowanie BLS12-381 + podpisy progowe
- [`pq`](/pl/docs/stdlib/security/pq) — postkwantowe ML-KEM + ML-DSA + SPHINCS+
- [`zk`](/pl/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (bezpieczne postkwantowo)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (tryb Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — prymityw stojący
  za ECH, MLS, Privacy Pass
- `sig` / `encrypt` — weryfikacja podpisów RSA PKCS#1 v1.5 / PSS oraz
  szyfrowanie RSA-OAEP dla zachowania kompatybilności wstecznej

### Prymitywy tokenów / poświadczeń {#token-credential-primitives}

- `jwt` — JSON Web Tokens (RFC 7519 + 7515) z HS256/384/512
  oraz EdDSA; `alg:none` odrzucane, zamiana algorytmów blokowana przez
  typowany `JwtKey`, porównanie podpisów w czasie stałym
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — format stojący za kluczami
  WebAuthn (passkeys), CWT, mDoc
- `webauthn` — weryfikacja strony ufającej (relying party) FIDO2 / WebAuthn
  Level 2 (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) z dekodowaniem kluczy COSE, parsowaniem
  atestacji CBOR, egzekwowaniem `rpIdHash`/UP/UV/signCount oraz weryfikacją
  asercji Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); losowanie jednostajne przez
  odrzucanie, weryfikacja z tolerancją dryfu ±okno, URI udostępniania otpauth://
- `password_hash` — format modularny PHC z backendem PBKDF2-HMAC-SHA256;
  dolny próg 100 tys. iteracji, weryfikacja stałoczasowa
- `token` — tokeny sesyjne/CSRF/OTP oparte na CSPRNG (URL-safe
  base64, hex, numeryczne) z minimalną entropią 128 bitów
- `merkle` — drzewo Merkle w stylu CT według RFC 6962; dowody przynależności z
  promocją nieparzystych liści (odporne na CVE-2012-2459)

Moduły `password_hash`, `otp` oraz `token` pobierają świeże sole, sekrety i
losowe bajty poprzez `core.random.secure` (`fill_secure` / `fill_secure_array`)
oparte na CSPRNG systemu operacyjnego.

### Tożsamość, sekrety, polityka {#identity-secrets-policy}

- [`spiffe`](/pl/docs/stdlib/security/spiffe) — tożsamość obciążenia roboczego
- [`secrets`](/pl/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/pl/docs/stdlib/security/labels) — znaczniki czasu wykonania i porównania przepływu
- [`regions`](/pl/docs/stdlib/security/regions) — izolacja oparta na regionach
- [`capabilities`](/pl/docs/stdlib/security/capabilities) — ograniczenia uprawnień i limity adnotacji

## Od czego zacząć {#where-to-start}

- **Początki z kryptografią?** Przeczytaj najpierw
  [przegląd](/pl/docs/stdlib/security/overview), aby poznać kontekst
  architektoniczny oraz model zagrożeń, a następnie przejdź do szybkiego startu
  wybranego prymitywu.
- **Budujesz TLS / QUIC?** Wykorzystasz
  [`aead`](/pl/docs/stdlib/security/aead),
  [`kdf`](/pl/docs/stdlib/security/kdf),
  [`ecc`](/pl/docs/stdlib/security/ecc) oraz
  [`pq`](/pl/docs/stdlib/security/pq). Większość obsługi TLS odbywa się wewnątrz
  [`core.net.tls`](/pl/docs/stdlib/net), który używa tych modułów jako swoich
  podstawowych prymitywów.
- **Przetwarzasz dane osobowe (PII) / dane regulowane?**
  [`labels`](/pl/docs/stdlib/security/labels) opisuje znaczniki czasu wykonania
  oraz ich ograniczenia. Twoja aplikacja musi egzekwować własną politykę na
  granicach logów, odpowiedzi oraz innych wyjść.
- **Uruchamiasz w Kubernetes?**
  [`spiffe`](/pl/docs/stdlib/security/spiffe) daje tożsamość obciążenia
  roboczego przez SPIRE; [`secrets`](/pl/docs/stdlib/security/secrets)
  dostarcza sekrety z Vault / chmury.

## Powiązane przewodniki {#related-guides}

- [Praktyczny przewodnik po bezpieczeństwie](/pl/docs/guides/security) — co
  Verum zapobiega przez konstrukcję, a co wymaga dyscypliny programisty.
