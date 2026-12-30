---
sidebar_position: 15
title: Primitive di autenticazione
description: JWT, COSE, TOTP/HOTP, hashing delle password (Argon2id e PBKDF2), generazione di token, HPKE e alberi di Merkle
status: partial
status_detail: "Anello 5 (domain) e Anello 5.5 (verificatori della supply chain). Le suite di conformità nell'interprete passano per core-tests/security/{jwt, cose, otp, password_hash, token, hpke, merkle, transparency_log}, sigstore/{attestation, checkpoint, entry_id, fulcio, types, verify}, tuf/{canonical, repository, role_verify} e i sottomoduli x509; la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "0d8e681389a157b8"
slug: "/it/docs/stdlib/security/auth-primitives"
---

# Primitive di autenticazione di `core.security` {#core-security-auth-primitives}

**Anello 5 (`domain`) — Primitive ad alto livello per autenticazione, firma, hashing delle password e commitment**

Primitive di autenticazione e autorizzazione di alto livello stratificate sopra
la crittografia di basso livello. Ogni servizio web, app mobile e flusso 2FA
ricorre a una di queste.

## Panoramica rapida {#at-a-glance}

| Modulo | Formato | Uso tipico |
| ------ | ------- | ---------- |
| `jwt` | Basato su JSON | Token bearer per API, OAuth/OIDC |
| `cose` | Basato su CBOR | Passkey WebAuthn, CWT, mDoc |
| `otp` | Stringa numerica | Codici 2FA / verifica email |
| `password_hash` | Stringa PHC | Archiviazione delle password degli account utente |
| `token` | Testo/byte | ID di sessione, token CSRF, chiavi API |
| `hpke` | Envelope binario | ECH, MLS, Privacy Pass |
| `merkle` | Albero di hash | Log di trasparenza, Sigstore, TUF |

## Avvio rapido {#quick-start}

Firma e verifica un JWT HS256 compatto con allow-list esplicita degli algoritmi:

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtHeader, JwtKey, VerifyOptions, sign_compact, verify_compact,
};

fn main() {
    let secret: List<Byte> = b"verum-demo-hs256-secret-32-bytes!".to_list();
    let key = JwtKey.HmacSecret(secret);
    let header = JwtHeader.new(JwtAlgorithm.HS256).with_kid(Text.from("k1"));
    let claims = Text.from("{\"sub\":\"user-42\",\"role\":\"admin\"}");

    let token = sign_compact(&header, &claims, &key).unwrap();
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], 1_700_000_000, 60);
    assert(verify_compact(&token, &key, &opts).is_ok());
    print(f"jwt ok: len={token.len()}\n");
}
```

## `jwt` — JSON Web Token (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, JwtPayload, JwtError, VerifyOptions,
    MAX_JWT_TOKEN_BYTES, sign_compact, verify_compact, decode_header_only,
};
```

### Firma {#sign}

```verum
fn issue_token(secret_bytes: List<Byte>, claims_json: &Text) -> Result<Text, JwtError> {
    let key = JwtKey.HmacSecret(secret_bytes);
    let header = JwtHeader.new(JwtAlgorithm.HS256)
        .with_kid(Text.from("k1"));
    sign_compact(&header, claims_json, &key)
}
```

### Verifica {#verify}

`VerifyOptions` espone pubblicamente i propri cinque campi di configurazione
(`allowed_algorithms`, `expected_iss`, `expected_aud`, `now_unix`,
`clock_skew_sec`) accanto a costruttori ergonomici: costruiscilo con
`VerifyOptions.new(allowed_algorithms, now_unix, clock_skew_sec)` —
passando i secondi dall'epoca Unix come `Int` — e concatena `.with_iss(...)` e
`.with_aud(...)` secondo necessità:

```verum
fn validate_token(
    token: &Text,
    key: &JwtKey,
    now_unix: Int,
) -> Result<JwtPayload, JwtError> {
    let opts = VerifyOptions.new([JwtAlgorithm.HS256], now_unix, 5)
        .with_iss(Text.from("acme"))
        .with_aud(Text.from("api.acme.example"));
    verify_compact(token, key, &opts)
}
```

Usa `decode_header_only(&token)` quando devi ispezionare `header.key_id()`
o `header.algorithm()` per selezionare una chiave di verifica prima di chiamare
`verify_compact` (non fidarti mai di un header non verificato). Accedi ai claim
verificati tramite `parsed.claims()`. I token che superano `MAX_JWT_TOKEN_BYTES`
(64 KiB) vengono rifiutati con `JwtError.TokenTooLong` prima del parsing.

### Algoritmi supportati {#supported-algorithms}

| ID | Specie | Chiave |
| -- | ---- | --- |
| `HS256` / `HS384` / `HS512` | HMAC | `JwtKey.HmacSecret` |
| `EdDSA` | Ed25519 | `JwtKey.Ed25519Seeded` / `JwtKey.Ed25519Public` |

`JwtAlgorithm` dichiara inoltre le varianti JOSE (`RS256`..`ES512`, `None`);
attualmente `parse_header` (usata sia da `verify_compact` sia da
`decode_header_only`) riconosce `"HS256"`, `"HS384"`, `"HS512"`,
`"EdDSA"` e `"none"` (rifiutando `"none"` con `JwtError.AlgNone`
e gli header non riconosciuti `"RS256"`..`"ES512"` con
`JwtError.AlgorithmMismatch`), mentre `sign_compact` rifiuta `None` e
le varianti RSA/ECDSA non implementate con `JwtError.WrongKeyKind`.

### Profilo di sicurezza {#security-posture}

- **`"alg":"none"`** rifiutato incondizionatamente (`JwtError.AlgNone`).
- **Confusione di algoritmo** bloccata dall'enum tipizzato `JwtKey` —
  un segreto HMAC non può passare dove è attesa una chiave asimmetrica.
- **`allowed_algorithms`** è obbligatorio in fase di verifica — l'accettazione
  wildcard degli algoritmi non è consentita.
- **Confronto delle firme** tramite `constant_time_eq`.
- **Applicazione dei claim** — `exp` / `nbf` con tolleranza configurabile
  `clock_skew_sec` rispetto all'epoca Unix `now_unix: Int`, più controlli
  opzionali di uguaglianza per `iss` / `aud`.

## `cose` — Firma di oggetti CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders, CoseError,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

L'envelope di firma basato su CBOR alla base delle passkey WebAuthn, CWT
(CBOR Web Token, RFC 8392), patenti di guida mobili mDoc (ISO 18013-5) e
token OAuth vincolati con DPoP. I campi di `CoseHeaders` sono privati;
costruisci gli header tramite `CoseHeaders.new(alg)` e allega un ID chiave
opzionale con `.with_kid(kid_bytes)`.

### Sign1 (firmatario singolo) {#sign1-single-signer}

```verum
mount core.security.ecc.ed25519.{Ed25519Seed, Ed25519PublicKey};

fn roundtrip_sign1(
    sk: Ed25519Seed,
    pk: Ed25519PublicKey,
    id_bytes: List<Byte>,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.EdDSA).with_kid(id_bytes);
    let wire = sign1(&headers, payload, external_aad, &CoseKey.Ed25519Seeded(sk))?;
    verify_sign1(wire.as_slice(), external_aad, &CoseKey.Ed25519Verify(pk))
}
```

### Mac0 (MAC a singolo destinatario) {#mac0-single-recipient-mac}

```verum
fn roundtrip_mac0(
    key: &CoseKey,
    payload: &[Byte],
    external_aad: &[Byte],
) -> Result<List<Byte>, CoseError> {
    let headers = CoseHeaders.new(CoseAlg.HS256);
    let wire = mac0(&headers, payload, external_aad, key)?;
    verify_mac0(wire.as_slice(), external_aad, key)
}
```

### Layout wire {#wire-layout}

```text
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Gli header protetti (`{1: alg, [4: kid]}`) sono serializzati tramite
`core.encoding.cbor.encode_canonical` così che verificatore e firmatario
vedano ingressi identici byte per byte indipendentemente dall'ordine di
inserimento delle chiavi nella mappa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, OtpError, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS, MIN_SECRET_BYTES,
    DEFAULT_SECRET_BYTES, MAX_TOTP_WINDOW,
};
```

### Generazione e verifica {#generate-verify}

`totp` e `totp_verify` accettano i secondi dall'epoca Unix come `UInt64` (non
`Instant.now()`). `step_sec == 0` restituisce `OtpError.InvalidStep`, e
`totp_verify` rifiuta finestre di deriva negative o superiori a
`MAX_TOTP_WINDOW` (`100` passi).

```verum
fn demo_totp(now_unix: UInt64) -> Result<Bool, OtpError> {
    // Segreto condiviso CSPRNG da 32 byte (limitato in basso a >= MIN_SECRET_BYTES = 20)
    let secret = generate_secret(DEFAULT_SECRET_BYTES);

    // Passo da 30 secondi, codice a 6 cifre, HMAC-SHA-256 (consigliato rispetto a SHA-1)
    let code = totp(
        secret.as_slice(), now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256,
    )?;

    // Verifica con tolleranza di deriva ±1 passo (confronto a tempo costante)
    let ok = totp_verify(
        secret.as_slice(), &code, now_unix,
        DEFAULT_STEP_SEC, DEFAULT_DIGITS, &OtpHash.Sha256, 1,
    );
    Result.Ok(ok)
}
```

### QR di registrazione {#enrollment-qr}

```verum
let uri = provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    DEFAULT_DIGITS, DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&algorithm=SHA256&digits=6&period=30
```

Google Authenticator, Authy, FreeOTP e 1Password consumano direttamente
questo URI tramite scansione QR. `OtpHash.Sha1` è disponibile per la
compatibilità con gli authenticator legacy insieme a `OtpHash.Sha256` e
`OtpHash.Sha512`.

## `password_hash` — formato modulare PHC {#passwordhash-phc-modular-format}

Il protocollo `PasswordHasher` espone `hash(&self, password: &[Byte]) -> Result<Text, PasswordHashError>`
e `verify(&self, password: &[Byte], phc_hash: &Text) -> Result<Bool, PasswordHashError>`.
Ogni stringa PHC trasporta il proprio identificatore di algoritmo, i parametri
convalidati, il salt e il tag, e la verifica confronta i tag a tempo costante.

### Supporto Argon2id {#argon2id-support}

**Argon2id** secondo RFC 9106 (versione `0x13`) in puro Verum, basato su
BLAKE2b RFC 7693, è implementato in `core.security.kdf.argon2` e riesportato da
`core.security.password_hash` (`Argon2idHasher`, `Argon2idProfile`,
`Argon2idParams`, `params_from_profile`, `validate_params`,
`ARGON2_OWASP_MIN_MEMORY_KIB`, `ARGON2_OWASP_MIN_TIME`). Per la derivazione
grezza di chiavi con segreto opzionale (pepper) e dati associati, chiamare
`core.security.kdf.argon2.derive_raw`.

```verum
mount core.security.password_hash.{
    Argon2idHasher, Argon2idProfile, PasswordHasher, PasswordHashError,
};

fn store_and_check(password: &[Byte]) -> Result<Bool, PasswordHashError> {
    // Impostazioni predefinite OWASP Sensitive: 19.456 KiB, 2 iterazioni, 1 lane, salt 16 B, tag 32 B
    let hasher = Argon2idHasher.owasp_sensitive();
    let phc: Text = hasher.hash(password)?;
    // "$argon2id$v=19$m=19456,t=2,p=1$<salt_b64u>$<tag_b64u>"

    hasher.verify(password, &phc)
}
```

`Argon2idHasher.from_profile(profile)` convalida i parametri del profilo
rispetto alle soglie minime OWASP e costruisce un hasher con salt CSPRNG da
16 byte e tag da 32 byte:

| Profilo | Memoria (KiB) | Iterazioni | Parallelismo |
| --- | ---: | ---: | ---: |
| `Argon2idProfile.Sensitive` | 19,456 | 2 | 1 |
| `Argon2idProfile.Interactive` | 65,536 | 3 | 4 |
| `Argon2idProfile.Paranoid` | 262,144 | 8 | 1 |

`Argon2idProfile.Custom { memory_kib, iterations, parallelism }` (o
`Argon2idProfile.custom(memory_kib, iterations, parallelism)`) viene
convalidato rispetto agli stessi limiti: `12_288..=4_194_304` KiB di memoria,
`2..=2_147_483_647` iterazioni, `1..=64` lane e
`memory_kib >= 8 * parallelism`. I valori fuori intervallo restituiscono
`PasswordHashError.WeakParameters`. Si veda
[`core.security.kdf`](/it/docs/stdlib/security/kdf) per `derive_raw` e l'elenco
completo delle costanti parametriche.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS, MAX_PBKDF2_ITERATIONS,
};

fn pbkdf2_roundtrip(password_bytes: &[Byte]) -> Result<Bool, PasswordHashError> {
    let hasher = Pbkdf2Sha256Hasher.with_defaults()
        .with_iterations(600_000_u32);

    let phc: Text = hasher.hash(password_bytes)?;
    // "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

    hasher.verify(password_bytes, &phc)
}
```

| Vincolo | Limite | Azione fuori intervallo |
| ----- | ----- | -------------------- |
| Minimo iterazioni | `MIN_PBKDF2_ITERATIONS` = `100_000_u32` | `PasswordHashError.WeakParameters` |
| Massimo iterazioni | `MAX_PBKDF2_ITERATIONS` = `10_000_000_u32` | `PasswordHashError.WeakParameters` (applicato durante `verify` PHC; `pbkdf2_hmac_sha256` mappa la violazione del limite massimo durante `hash` a `EncodingError`) |
| Byte di salt | `>= 8` (predefinito `DEFAULT_SALT_BYTES = 16`) | `PasswordHashError.WeakParameters` |
| Byte di output | `>= 16` (predefinito `DEFAULT_OUTPUT_BYTES = 32`) | `PasswordHashError.WeakParameters` |

`Argon2idHasher` e `Pbkdf2Sha256Hasher` non eseguono mai un downgrade né
cambiano algoritmo silenziosamente: una stringa PHC con un identificatore di
algoritmo diverso restituisce `PasswordHashError.UnsupportedBackend` quando il
numero di segmenti corrisponde, oppure `PasswordHashError.MalformedHash` quando
il numero di segmenti separati da `$` differisce (`6` segmenti per Argon2id contro
`5` segmenti per PBKDF2-SHA256).

## `token` — token di sessione / CSRF / verifica numerica {#token-session-csrf-numeric-verification-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};

// Predefinito OWASP — Base64 URL-safe, 256 bit di entropia (32 byte)
let session = generate_urlsafe(DEFAULT_TOKEN_BYTES);

// Token esadecimale minuscolo (128 bit di entropia = 16 byte)
let api_key = generate_hex(16);

// Codice di verifica decimale uniforme (campionamento per rigetto per eliminare il bias di modulo)
let email_code = generate_numeric(6);

// Confronto a tempo costante
let ok = compare_tokens(&incoming, &stored_in_db);
```

Tutti i costruttori attingono da `core.random.secure` (CSPRNG).
`MIN_TOKEN_BYTES = 16` forza le richieste più brevi ad almeno 128 bit di
entropia. `generate_numeric(digits)` usa il campionamento per rigetto su
un'estrazione uniforme a 32 bit in modo che ogni cifra decimale in ogni
posizione sia equiprobabile senza bias di modulo.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation, HpkeError,
};
```

Implementazione a singola suite — il profilo HPKE comune supportato da ogni
deployment:

| Ruolo | ID | Valore |
| ---- | -- | ----- |
| KEM | `0x0020` | DHKEM(X25519, HKDF-SHA256) |
| KDF | `0x0001` | HKDF-SHA256 |
| AEAD | `0x0003` | ChaCha20-Poly1305 |
| Mode | `0` | Base |

Usato da ECH (Encrypted ClientHello, TLS 1.3), messaggistica MLS, Privacy Pass
e Oblivious DoH.

### Mittente {#sender}

```verum
let (enc, mut ctx) = setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Destinatario {#receiver}

```verum
let mut ctx = setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

I numeri di sequenza crescono monotonicamente; il wrap-around è fatale
secondo RFC 9180 §5.2. Il testo in chiaro non viene mai esposto in caso di
fallimento di apertura AEAD.

## `merkle` — Albero di Merkle binario (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Ogni foglia si impegna sui propri byte originali e sulla propria posizione. Un
verificatore utilizza la radice autenticata e la dimensione dell'albero per
controllare una prova di inclusione.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Per trasmettere una prova, chiamare `proof.into_siblings()`. Il risultato
contiene gli hash SHA-256 a 32 byte dei fratelli in ordine dalla foglia alla
radice. Ricostruisci la prova con `InclusionProof.from_siblings(siblings)` e
verificala rispetto alla radice autenticata, alla dimensione dell'albero,
all'indice della foglia e ai byte originali della foglia. Un fratello in più
o mancante fa fallire la verifica.

Per un log append-only, `core.security.transparency_log.consistency_proof`
produce un percorso tra due dimensioni di prefisso, inclusa una testa storica.
`verify_consistency` controlla tale percorso rispetto a entrambe le teste
d'albero fornite. Rifiuta lunghezze di hash malformate, radici modificate per
prefissi non vuoti e fratelli extra. Verifica la firma di ciascuna testa
rispetto alla chiave dell'operatore attesa prima di fidartene.
[RFC 9162, prove di consistenza di Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing con separazione di dominio {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

I byte di prefisso 0x00 / 0x01 prevengono collisioni di seconda preimmagine
tra foglie e nodi interni (Halevi-Krawczyk 1997).

Per le voci Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
accetta un hash di foglia esadecimale a 64 caratteri con un prefisso opzionale
di ID albero esadecimale a 16 caratteri. Il metodo `decode_body` restituisce i
byte decodificati quando il loro hash di foglia corrisponde. Per stabilire
l'inclusione, verifica il percorso di audit rispetto a un checkpoint
autenticato.

### Gestione delle foglie dispari {#odd-leaf-handling}

Quando un livello ha un numero dispari di voci, l'ultima voce viene promossa
invariata al livello successivo — conforme a RFC 6962 ed evita la collisione
per duplicazione della famiglia Bitcoin CVE-2012-2459 in cui due alberi
distinti potevano produrre lo stesso hash radice.

## Risposte Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` accetta una slice
di byte contenente una risposta Fulcio v2. Accetta una variante SCT incorporata
o staccata e restituisce ciascun certificato PEM come DER, nell'ordine
fornito. La variante staccata restituisce anche i byte decodificati di
`signedCertificateTimestamp` in `scts_raw`. I timestamp incorporati restano nel
certificato. Il parser controlla il limite di 256 KiB, l'UTF-8, le chiavi JSON
duplicate e l'etichetta e il numero di blocchi PEM in ciascun elemento
dell'array. Una `P256PublicKey` fornisce la propria codifica SEC 1 tramite
`into_bytes()`. Gli helper Fulcio per chiave pubblica e proof-of-possession
restituiscono un `Result` così i chiamanti possono propagare un fallimento di
un'operazione su chiave P-256.

`core.security.sigstore.rekor.parse_log_entry_response` accetta una lista di
byte contenente una singola voce Rekor v1. Controlla l'UUID rispetto al corpo
decodificato esatto e conserva il corpo Base64 originale e il timestamp firmato
della voce. Decodifica hashedrekord 0.0.1, intoto 0.0.2 e dsse 0.0.1. Altri
tipi e versioni conservano il JSON originale in `EntryBody.Raw`. Il digest
analizzato fornisce il proprio algoritmo e la stringa esadecimale tramite
`algorithm()` e `hex()`. `EntryBody` implementa `PartialEq`. La variante `Raw`
confronta strutturalmente il JSON preservato.

`core.security.sigstore.rekor.verify_inclusion_proof` verifica l'appartenenza
all'indice locale dello shard della prova. La voce trasporta anche il proprio
indice di log virtuale firmato. Autentica il checkpoint e il SET per usare il
risultato come evidenza firmata del log.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
costruisce un checkpoint Rekor dai metadati autenticati dello shard. Un log
senza shard inizia da zero. Una prova alla posizione 2 in uno shard che inizia
a 1000 deve accompagnare una voce firmata all'indice 1002. Il verificatore
richiede lo stesso log, la stessa dimensione dell'albero e la stessa radice,
verifica il timestamp firmato della voce e ricalcola il percorso di Merkle. Hash
non validi e intervalli di indici non rappresentabili restituiscono `None`.

`IdentityMatcher.matches(subject)` verifica un soggetto esatto, un glob o un
dominio. Un `?` in un glob corrisponde a un singolo scalare Unicode. Un dominio
corrisponde all'host di un URI soggetto HTTP o HTTPS, oppure al dominio di un
soggetto email. Informazioni utente dell'URL, percorsi, query e frammenti non
forniscono l'host. L'attuale estensione dell'emittente OIDC di Fulcio codifica
una DER UTF8String. Quando un certificato porta anche l'estensione legacy
dell'emittente, i relativi testi devono concordare.

Crea gli ingressi del verificatore con `ExpectedIdentity.new(issuer, matcher)`
e `SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Un `RekorClientConfig.new(base_url, public_key, log_id_hex)` accetta la chiave
P-256 e l'identificatore del log dai metadati fidati del chiamante e controlla
la codifica a 32 byte dell'identificatore. L'ID del log e il SET usano i byte
esatti registrati.

Un `X509Certificate` analizzato espone i byte originali tramite slice
immutabili. `der_bytes()` restituisce l'intero certificato, `tbs_der_bytes()`
restituisce l'intero TBSCertificate codificato in DER firmato dall'emittente e
`signature_bytes()` restituisce gli ottetti della firma dopo il conteggio dei
bit inutilizzati della BIT STRING. Ciascuna slice prende in prestito il proprio
certificato. I verificatori possono confrontare o calcolare l'hash dei byte
originali senza ricodificare il certificato.

`validate_chain` accetta prima il certificato end-entity, seguito da eventuali
certificati intermedi e opzionalmente dall'ancora di fiducia. Un percorso vuoto
o un percorso contenente solo l'ancora fidata restituisce
`ChainError.EmptyChain`. `TrustStore.contains` confronta il nome del soggetto
codificato e la chiave pubblica. Un emittente sconosciuto, una foglia prima
della propria finestra di validità e una foglia scaduta producono errori
distinti.

I vincoli sui nomi DNS utilizzano i campi `GeneralSubtrees` consentiti ed
esclusi nel certificato. La corrispondenza è ASCII insensibile alle
maiuscole/minuscole e rispetta i confini di etichetta. Un sottoalbero escluso
esclude anche i propri discendenti. Le firme di certificati Ed25519 vengono
verificate direttamente tramite l'implementazione RFC 8032 in puro Verum in
`core.security.ecc.ed25519` (aritmetica GF(2^255 − 19) in stile ref10 con
controlli rigorosi di codifica canonica e sottordine piccolo), senza richiedere
alcuna libreria esterna né intrinsic host separati.

## Approfondimenti {#further-reading}

- [`hash`](/it/docs/stdlib/hash) — primitive sottostanti SHA / CRC /
  impronte non crittografiche.
- [`ecc`](/it/docs/stdlib/security/ecc) — curve Ed25519 / X25519 / P-256 su cui
  si basano queste primitive.
- [encoding/cbor](/it/docs/stdlib/encoding) + [encoding/jcs](/it/docs/stdlib/encoding)
  — gli strati di serializzazione su cui operano COSE e JSON firmato con JCS.
