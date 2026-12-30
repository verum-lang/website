---
sidebar_position: 2
title: security
description: "La libreria standard di sicurezza — primitive crittografiche, tag di classificazione a runtime, identità dei workload, segreti e regioni."
status: partial
status_detail: "Le primitive crittografiche (KDF incluso Argon2id, cifrari, AEAD, ECC, PQ, Halo2/STARK ZK), JWT, COSE, OTP, WebAuthn (tipi, chiavi COSE, dati dell'autenticatore, attestazione, registrazione e autenticazione Ed25519 end-to-end), etichette di sicurezza, capability, segreti, regioni, SPIFFE, X.509, TUF, Sigstore e utilità a tempo costante/zeroize dispongono di copertura parziale nell'interprete in core-tests/security/*; gli endpoint esterni KMS/OIDC live e la parità AOT nativa sono tracciati separatamente."
locale: "it"
canonicalId: "stdlib/security"
canonicalSha256: "3fb2de60b44ab1e6"
slug: "/it/docs/stdlib/security"
---

# `core.security` {#core-security}

`core.security` copre costruzioni crittografiche, credenziali, PKI,
verifica della supply-chain, identità dei workload, archivi di segreti, tag di
classificazione a runtime e isolamento basato su regioni:

- **Costruzioni crittografiche** — KDF (`core.security.kdf`: `hkdf` RFC 5869, `pbkdf2` RFC 8018, `argon2` RFC 9106 Argon2id), cifrari
  simmetrici (`cipher`: AES, ChaCha20), AEAD (`aead`: AES-GCM,
  ChaCha20-Poly1305), crittografia su curve ellittiche (`ecc`: Ed25519,
  X25519, P-256, ECVRF, pairing BLS12-381), firme e cifratura RSA
  (`sig`, `encrypt`), crittografia post-quantistica (`pq`: ML-KEM, ML-DSA,
  SPHINCS+), HPKE (`hpke`: RFC 9180) e sistemi di prova a conoscenza zero
  (`zk`: Halo2 + KZG10, STARK + FRI).
- **Primitive di alto livello per autenticazione e credenziali** — JWT (`jwt`, RFC 7519/7515),
  COSE (`cose`, RFC 9052), TOTP/HOTP (`otp`, RFC 4226/6238), hashing delle password in formato
  modulare PHC (`password_hash`), token di sessione/CSRF/OTP (`token`), WebAuthn/FIDO2 (`webauthn`), OIDC (`oidc`) e credenziali
  AWS (`aws_credentials`).
- **Integrità, PKI e provenienza** — alberi di Merkle (`merkle`, RFC 6962),
  log di trasparenza (`transparency_log`), provenienza SLSA/DSSE/in-toto (`provenance`), TUF (`tuf`), Sigstore (`sigstore`) e
  verifica dell'identità del server X.509 (`x509`) + RFC 6125.
- **Tag di classificazione a runtime** (`labels`) e confronti espliciti di flusso.
- **Identità dei workload** (`spiffe` — SPIFFE / SPIRE).
- **Archivi di segreti** (`secrets` — HashiCorp Vault, AWS Secrets Manager,
  GCP Secret Manager).
- **Isolamento basato su regioni** (`regions`) e controllo delle capability a runtime
  (`permission`).

## Avvio rapido {#quick-start}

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

## Scegliere un sottomodulo di sicurezza {#choosing-a-security-submodule}

| Obiettivo | Sottomodulo | Guida |
|---|---|---|
| Derivare chiavi o effettuare l'hashing delle password | `core.security.kdf.{hkdf, pbkdf2, argon2}`, `core.security.password_hash` | [`kdf`](./security/kdf) |
| Cifratura autenticata (AEAD) | `core.security.aead` (AES-GCM, ChaCha20-Poly1305), `core.security.hpke` | [`aead`](./security/aead) |
| Firme digitali e scambio di chiavi | `core.security.ecc` (Ed25519, X25519, P-256, BLS12-381), `core.security.pq` (ML-KEM, ML-DSA) | [`ecc`](./security/ecc) / [`pq`](./security/pq) |
| Token Web / API e autenticazione | `core.security.{jwt, cose, otp, token, webauthn, oidc}` | [`auth-primitives`](./security/auth-primitives) |
| Segreti cloud e identità dei workload | `core.security.secrets.{vault, aws, gcp}`, `core.security.spiffe` | [`secrets`](./security/secrets) / [`spiffe`](./security/spiffe) |
| PKI, log di Merkle, supply chain | `core.security.{x509, merkle, transparency_log, provenance, tuf, sigstore}` | Trattato di seguito |
| Etichette a runtime, regioni, permessi | `core.security.{labels, regions, permission}` | [`labels`](./security/labels) / [`regions`](./security/regions) / [`capabilities`](./security/capabilities) |
| Confronto a tempo costante e azzeramento | `core.subtle.{constant_time, zeroize}` (Ring 1.5) | [`subtle`](./subtle) |

:::info{title="Hash, MAC, casualità e primitive a tempo costante si trovano in Ring 1.5"}
I digest a livello di byte, i MAC, l'entropia e le primitive a tempo costante/azzeramento
**non** risiedono in `core.security`. Risiedono al di sotto, in Ring 1.5, così che i livelli
inferiori (`core.collections`, `core.encoding`, `core.storage`) possano usarli
senza dipendere dallo stack di sicurezza:

- [`core.hash`](/it/docs/stdlib/hash) — checksum, hash veloci non crittografici, SHA-2 / SHA-3 / BLAKE3, SHA-1 legacy
- [`core.mac`](/it/docs/stdlib/mac) — HMAC-SHA-2 e Poly1305
- [`core.random`](/it/docs/stdlib/random) — CSPRNG sicuro (`core.random.secure`) e PRNG deterministico (`core.random.deterministic`)
- [`core.subtle`](/it/docs/stdlib/subtle) — confronto a tempo costante e azzeramento volatile della memoria

`core.security` riesporta tipi selezionati ad alta frequenza (`Sha256`, `Blake3`,
`HmacSha256`, `constant_time_eq`) per comodità, ma le loro sedi canoniche
sono i moduli Ring 1.5 elencati sopra.
:::

Per la mappa completa e il contesto architetturale, inizia dalla
**[panoramica della sicurezza](/it/docs/stdlib/security/overview)**.

## Identità dei certificati, percorsi e revoca {#certificate-identity-paths-and-revocation}

`parse_certificate` conserva i byte del certificato, il `TBSCertificate`
firmato e la firma. Clonare un `X509Certificate` ne condivide il risultato di parsing
immutabile. `verify_server_identity` confronta i nomi DNS con le voci DNS dei
Subject Alternative Name e i letterali IP con le voci IP. Una voce DNS
contenente un indirizzo IP non può soddisfare un riferimento IP.

`build_paths` restituisce catene candidate che terminano presso un'ancora dell'archivio
di fiducia fornito. I chiamanti devono validare la catena selezionata. `build_ocsp_request`
codifica il numero di serie della foglia e gli hash del nome del soggetto codificato e della
stringa di bit della chiave pubblica dell'emittente. I parser delle risposte OCSP e CRL
restituiscono attualmente errori. Il controllo di revoca hard-fail non può quindi stabilire
uno stato valido da una risposta recuperata. Un lock avvelenato della cache CRL restituisce
`CrlOperationError.CachePoisoned`.

Le attestazioni WebAuthn packed e FIDO U2F verificano la firma usando la
credenziale o il certificato di attestazione foglia, come specificato dal formato.
Il chiamante verifica una catena di certificati di attestazione rispetto alle proprie radici
di fiducia configurate. L'attestazione Apple restituisce `WebAuthnError.InvalidAttestation`
perché il nonce del certificato e il binding della chiave della credenziale non sono supportati.

`core.security.x509.SpkiRsaPublicKey` rappresenta i componenti RSA decodificati
da SubjectPublicKeyInfo. Il verificatore di firma accetta il tipo distinto
`core.security.sig.rsa.RsaPublicKey`.

## Identificatori di oggetto X.509 {#x-509-object-identifiers}

`core.security.x509.oid.Oid` memorizza una sequenza ordinata di valori d'arco
`UInt32`. `Oid.from` copia la slice fornita. Implementa `Clone`,
`PartialEq`, `Eq`, `Hash`, `Display` e `Debug`; l'uguaglianza confronta la
sequenza completa e `Hash` utilizza l'hash canonico di `List`, includendo la
lunghezza della sequenza e ciascun arco. Identificatori allocati separatamente con archi
uguali risultano uguali e alimentano un hasher con gli stessi valori. Le funzioni generiche
possono richiedere questi protocolli.

## Uguaglianza per valore della provenienza {#provenance-value-equality}

`ResourceDescriptor`, `BuildDefinition`, `Builder`, `RunDetails` e
`SlsaProvenance` implementano `PartialEq`. Utilizzano l'uguaglianza per valore JSON
per le annotazioni e i parametri di build.

## Firme dei ruoli TUF {#tuf-role-signatures}

`core.security.tuf.role_verify.verify_role_signatures` verifica i byte canonici
del membro `signed` dell'envelope rispetto a un `RoleDef` e a una mappa di chiavi
fidate. Ciascun identificatore di chiave autorizzato conta una sola volta dopo una verifica
riuscita. Firme ripetute e chiavi esterne al ruolo non aumentano il
conteggio. `RoleDef.new(keyids, threshold)` restituisce `Maybe.None` per una
soglia inferiore a uno. Quando un ruolo non raggiunge la soglia, `InsufficientSignatures`
riporta il conteggio verificato e la soglia richiesta.

Il profilo TUF di Verum usa RFC 8785 JSON Canonicalization Scheme (JCS).
`verify_one_signature` supporta quattro schemi di firma in puro Verum:

- `ed25519` — chiave pubblica a 32 byte (esadecimale o PEM `PUBLIC KEY` SubjectPublicKeyInfo)
  e firma esadecimale a 64 byte tramite `core.security.ecc.ed25519.Ed25519`.
- `ecdsa-sha2-nistp256` — chiave pubblica P-256 (esadecimale o PEM `PUBLIC KEY`
  SubjectPublicKeyInfo) e firma DER esadecimale tramite
  `core.security.ecc.p256.P256`.
- `rsassa-pkcs1v15-sha256` e `rsassa-pss-sha256` — chiave RSA PEM `PUBLIC KEY`
  (SubjectPublicKeyInfo) con modulo di almeno 2048 bit e firma
  esadecimale (PSS usa SHA-256 per MGF1 e un salt di 32 byte).

I nomi di schema non riconosciuti restituiscono `UnsupportedScheme`, e le coppie tipo di chiave /
schema non corrispondenti restituiscono `MalformedKey`.

Le funzioni di livello inferiore `core.security.sig.rsa` verificano PKCS#1 v1.5 e
PSS con SHA-256, SHA-384 o SHA-512. `verify_pkcs1_v15` e `verify_pss`
accettano byte del messaggio. Le rispettive controparti `_prehashed` accettano un digest della
lunghezza esatta dell'hash selezionato. Entrambe le funzioni PSS accettano una lunghezza esplicita del salt.
[Verifica dei ruoli](https://github.com/verum-lang/verum/blob/main/core/security/tuf/role_verify.vr)
e [verifica RSA](https://github.com/verum-lang/verum/blob/main/core/security/sig/rsa.vr).

## Repository TUF locali {#local-tuf-repositories}

`TufKey` confronta il proprio tipo di chiave, lo schema e il materiale JSON della chiave tramite
`PartialEq`.

`core.security.tuf.repository.LocalRepository` legge metadati e target tramite
`core.io.file.read_async`. Una richiesta per la versione root 2 legge
`metadata/2.root.json` in entrambe le modalità snapshot. Timestamp usa sempre
`metadata/timestamp.json`. In modalità consistent-snapshot, una versione richiesta
prefissa anche i nomi dei metadati snapshot, targets e delegati.
`compose_metadata_url` segue le stesse regole di denominazione per i repository HTTP.
Entrambi i trasporti applicano il limite di dimensione per il ruolo o il target richiesto.

Un errore `NotFound` del sistema operativo diventa `RepoError.NotFound` per i metadati
o `RepoError.TargetNotFound` per un target. Altri errori sui file rimangono
`RepoError.IoFailure`; i fallimenti di permessi e di risoluzione del percorso non vengono segnalati
come contenuto mancante. I metodi non richiedono un contesto del filesystem.

Passa un envelope `root.json` fissato per contenuto a `parse_root_public`, quindi passa
il root risultante a `trusted_state_new`. `rotate_root(&mut state, bytes)`
accetta esattamente la versione root successiva dopo aver verificato il payload firmato
sotto il ruolo del root precedente e il ruolo del root proposto. In caso di fallimento,
`state.root_version()` continua a restituire la versione precedente.

`update(&mut state, &repository).await` autentica i metadati timestamp, snapshot
e targets di primo livello. `download_target(&state, &repository, &path)`
recupera secondo necessità le deleghe corrispondenti. Ogni genitore fornisce le chiavi
autorizzate, la soglia di firme e le restrizioni di percorso per il proprio figlio. Un percorso può
corrispondere a un glob firmato o a un prefisso SHA-256 dei propri byte UTF-8. Il client
verifica la lunghezza e gli hash dichiarati del target scaricato prima di restituirne
i byte.

Per la ricerca offline, `cache_delegated_targets` verifica un envelope delegato
firmato rispetto allo snapshot fidato e al genitore nominato. `lookup_target`
utilizza i metadati verificati già presenti nello stato. Le implementazioni del repository
possono restituire `RepoError.NotFound { role, version }` per una
revisione dei metadati mancante.

Per uno snapshot consistente, sia `LocalRepository.fetch_target` sia
`compose_target_url` antepongono l'hash fornito al nome base del target.
Ad esempio, il percorso logico `bin/café` diventa `bin/<hash>.café`. Con
gli snapshot consistenti disabilitati o senza alcun hash fornito, il percorso rimane
`bin/café`.

`repo_cache_insert` memorizza una lista di byte e il suo istante di inserimento.
`repo_cache_lookup` restituisce una copia indipendente finché la voce rientra nel proprio
TTL, incluso il secondo di scadenza. Una lettura dopo la scadenza, prima del
timestamp di inserimento o da un lock avvelenato produce `Maybe.None`. Il primo
scrittore che ripristina una cache avvelenata ne sostituisce il contenuto con la nuova voce.

Sorgenti: [`core/security/tuf/repository.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/repository.vr) (repository, composizione degli URL e `RepoCache`) e [`core/security/tuf/client.vr`](https://github.com/verum-lang/verum/blob/main/core/security/tuf/client.vr) (`parse_root_public`, `trusted_state_new`, `rotate_root`, `update`, `download_target`, `cache_delegated_targets` e `lookup_target`; importa `parse_root_public`, `rotate_root` e `cache_delegated_targets` direttamente da `core.security.tuf.client`).

## Credenziali, OIDC e log di trasparenza {#credentials-oidc-transparency-log}

Tre moduli di sicurezza di livello superiore condividono credenziali, verifica dell'identità federata e verificabilità append-only tra `core.storage`, `core.cog` e `core.security`:

| Modulo | Ruolo | Superficie pubblica principale |
|---|---|---|
| `core.security.aws_credentials` | Unica autorità per il materiale delle credenziali AWS IAM / STS condiviso da `core.security.secrets.aws` e `core.storage.s3.signing` (Ring 5) | `AwsCredentials.new`, `.with_session_token`, `.access_key_id`; `Debug` restituisce sempre `AwsCredentials([redacted])` |
| `core.security.oidc` | Discovery OpenID Connect (`/.well-known/openid-configuration`), recupero JWKS con cache TTL e validazione JWT RFC 8725 (Ring 5.5) | `OidcProviderConfig`, `DiscoveryError`, `Jwks`, `decode_jwks`, `jwks_lookup`, `JwksCache`, `jwks_cache_new`, `OidcAudience`, `OidcVerifyOptions`, `verify_options_default`, `OidcVerifier`, `well_known_issuer`, `ISSUER_GITHUB_ACTIONS`, `ISSUER_GITLAB_CI`, `ISSUER_SIGSTORE_PUBLIC`, `ISSUER_GOOGLE`, `ISSUER_BUILDKITE`, `ISSUER_CIRCLECI` |
| `core.security.transparency_log` | Log di trasparenza append-only indirizzato a tile RFC 6962 / RFC 9162 con commitment `SignedTreeHead` Ed25519 e prove di consistenza (Ring 5.5) | `TILE_SIZE` (256), `LogLeaf`, `SignedTreeHead`, `TileCoord`, `Tile`, `LogError`, `TransparencyLog`, `new`, `append`, `sign_current_tree_head`, `verify_sth`, `inclusion_proof`, `verify_inclusion`, `consistency_proof`, `verify_consistency`, `tiles_for_inclusion`, `tile_at`, `canonical_sth_message` |
| `core.security.sigstore` | Firma del codice keyless e verifica tramite Rekor v2, certificati CSR Fulcio, bundle DSSE e binding di identità OIDC | `SigstoreBundle`, `SigstoreTrustRoot`, `ExpectedIdentity`, `IdentityMatcher`, `RekorClientConfig`, `FulcioClientConfig`, `TrustedCheckpoint`, `verify_bundle`, `submit_entry`, `request_signing_cert`, `verify_inclusion_proof` |
| `core.security.webauthn` | Cerimonie lato server di registrazione e autenticazione relying-party WebAuthn Level 3 / FIDO2 CTAP2 con COSE_Key (Ed25519, EC2, RSA) e controlli di attestazione | `AuthenticatorData`, `AttestationObject`, `CredentialPublicKey`, `RegistrationOptions`, `AuthenticationOptions`, `VerifiedCredential`, `AuthenticationResult`, `WebAuthnError`, `decode_cose_key`, `parse_authenticator_data`, `verify_registration`, `verify_authentication` |

```verum
mount core.security.aws_credentials.{AwsCredentials};
mount core.security.oidc.{
    OidcAudience, verify_options_default, well_known_issuer, ISSUER_GITHUB_ACTIONS,
};
mount core.security.x509.oid.{Oid};

fn configure_identity() {
    // Contenitore oscurato di credenziali AWS condiviso da Secrets Manager e S3 SigV4.
    let creds = AwsCredentials.new("AKIAEXAMPLE", "secret-material")
        .with_session_token("sts-session-token");
    assert_eq(*creds.access_key_id(), "AKIAEXAMPLE");

    // Opzioni del verificatore OIDC per la pubblicazione fidata (corrispondenza esatta di issuer + audience;
    // OidcAudience fornisce Single(Text) e OneOf(Set<Text>)).
    let issuer = well_known_issuer(&"github-actions").unwrap_or(ISSUER_GITHUB_ACTIONS);
    let _opts = verify_options_default(issuer, OidcAudience.Single("verum-registry"));

    // Uguaglianza per valore e hashing di OID X.509.
    let sha256_rsa = Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]);
    assert_eq(sha256_rsa, Oid.from(&[1_u32, 2, 840, 113549, 1, 1, 11]));
}
```

## Collegamenti rapidi {#quick-links}

### Primitive fondamentali (Ring 1.5 — esterne a `core.security`) {#foundational-primitives-ring-1-5-outside-core-security}

- [`core.hash`](/it/docs/stdlib/hash) — SHA-256/384/512, SHA-3/SHAKE, BLAKE3,
  CRC-32/32C, FNV, XXH64, MurmurHash3 (32 + 128 bit), SHA-1 legacy
- [`core.mac`](/it/docs/stdlib/mac) — famiglia HMAC-SHA-2 + Poly1305
- [`core.random`](/it/docs/stdlib/random) — CSPRNG del sistema operativo (`core.random.secure`) +
  PRNG deterministici (`core.random.deterministic`)
- [`core.subtle`](/it/docs/stdlib/subtle) — confronto a tempo costante
  (`constant_time`) + azzeramento volatile della memoria (`zeroize`)

### Costruzioni crittografiche in `core.security` {#cryptographic-constructions-in-core-security}

- [`kdf`](/it/docs/stdlib/security/kdf) — `hkdf` (RFC 5869), `pbkdf2` (RFC 8018 HMAC-SHA256/384/512) e `argon2` (RFC 9106 Argon2id con profili OWASP 2024 e formattazione PHC)
- [`cipher`](/it/docs/stdlib/security/cipher) — AES + ChaCha20
- [`aead`](/it/docs/stdlib/security/aead) — AES-GCM + ChaCha20-Poly1305
- [`ecc`](/it/docs/stdlib/security/ecc) — Ed25519, X25519 ECDH, P-256, ECVRF (RFC 9381), pairing BLS12-381 + firme a soglia
- [`pq`](/it/docs/stdlib/security/pq) — ML-KEM + ML-DSA + SPHINCS+ post-quantistici
- [`zk`](/it/docs/stdlib/security/zk) — Halo2 + KZG10 (BLS12-381) + STARK + FRI (sicuro contro attacchi post-quantistici)
- `hpke` — RFC 9180 Hybrid Public Key Encryption (Mode Base:
  DHKEM-X25519 + HKDF-SHA256 + ChaCha20-Poly1305) — la primitiva
  alla base di ECH, MLS, Privacy Pass
- `sig` / `encrypt` — verifica della firma RSA PKCS#1 v1.5 / PSS e
  cifratura RSA-OAEP per interoperabilità legacy

### Primitive per token e credenziali {#token-credential-primitives}

- `jwt` — JSON Web Token (RFC 7519 + 7515) con HS256/384/512
  ed EdDSA; `alg:none` rifiutato, confusione di algoritmo bloccata tramite
  `JwtKey` tipizzato, confronto della firma a tempo costante
- `cose` — CBOR Object Signing and Encryption (RFC 9052);
  Sign1 (EdDSA) + Mac0 (HS256/384/512) — il formato dietro passkey WebAuthn,
  CWT, mDoc
- `webauthn` — verifica relying-party FIDO2 / WebAuthn Level 2
  (`types`, `cose_key`, `authenticator_data`, `attestation`,
  `register`, `authenticate`) con decodifica delle chiavi COSE, parsing
  dell'attestazione CBOR, controllo di `rpIdHash`/UP/UV/signCount e
  verifica delle asserzioni Ed25519/ECDSA/RSA
- `otp` — HOTP (RFC 4226) + TOTP (RFC 6238); campionamento uniforme con
  scarto, verifica anti-deriva ±finestra, URI di provisioning otpauth://
- `password_hash` — formato modulare PHC con backend PBKDF2-HMAC-SHA256;
  soglia minima di 100k iterazioni, verifica a tempo costante
- `token` — token di sessione/CSRF/OTP basati su CSPRNG (base64 URL-safe,
  esadecimale, numerico) con soglia minima di entropia a 128 bit
- `merkle` — albero di Merkle stile CT RFC 6962; prove di inclusione con
  promozione della foglia dispari (immune a CVE-2012-2459)

`password_hash`, `otp` e `token` prelevano salt freschi, segreti e byte casuali
tramite `core.random.secure` (`fill_secure` / `fill_secure_array`) supportato
dal CSPRNG del sistema operativo.

### Identità, segreti, policy {#identity-secrets-policy}

- [`spiffe`](/it/docs/stdlib/security/spiffe) — identità dei workload
- [`secrets`](/it/docs/stdlib/security/secrets) — Vault / AWS / GCP
- [`labels`](/it/docs/stdlib/security/labels) — tag a runtime e confronti di flusso
- [`regions`](/it/docs/stdlib/security/regions) — isolamento basato su regioni
- [`capabilities`](/it/docs/stdlib/security/capabilities) — restrizioni delle capability e limiti delle annotazioni

## Da dove iniziare {#where-to-start}

- **Nuovo alla crittografia?** Leggi prima la
  [panoramica](/it/docs/stdlib/security/overview) per
  il contesto architetturale e il modello di minaccia, poi segui l'avvio rapido
  nella primitiva di cui hai bisogno.
- **Stai costruendo TLS / QUIC?** Userai
  [`aead`](/it/docs/stdlib/security/aead),
  [`kdf`](/it/docs/stdlib/security/kdf),
  [`ecc`](/it/docs/stdlib/security/ecc) e
  [`pq`](/it/docs/stdlib/security/pq). La maggior parte del lavoro TLS avviene dentro
  [`core.net.tls`](/it/docs/stdlib/net), che consuma questi moduli come
  primitive sottostanti.
- **Gestisci PII o dati regolamentati?**
  [`labels`](/it/docs/stdlib/security/labels) descrive i tag a runtime
  e i loro limiti. La tua applicazione deve far rispettare la propria policy ai
  confini di log, risposte e altri output.
- **Esegui su Kubernetes?**
  [`spiffe`](/it/docs/stdlib/security/spiffe) ti fornisce l'identità dei workload
  tramite SPIRE; [`secrets`](/it/docs/stdlib/security/secrets)
  ti consegna i segreti di Vault / cloud.

## Guide correlate {#related-guides}

- [Guida pratica alla sicurezza](/it/docs/guides/security) — cosa
  Verum previene per costruzione e cosa richiede disciplina da parte del
  programmatore.
