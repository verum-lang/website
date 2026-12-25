---
title: Primitive di autenticazione
description: JWT, COSE, TOTP/HOTP, hashing delle password, generazione di token, alberi di Merkle
locale: "it"
canonicalId: "stdlib/security/auth-primitives"
canonicalSha256: "94c9954d18e235d0"
slug: "/it/docs/stdlib/security/auth-primitives"
---

# Primitive di autenticazione di `core.security` {#core-security-auth-primitives}

Primitive di autenticazione e autorizzazione di alto livello stratificate sopra
la crittografia di basso livello. Ogni servizio web, app mobile e
flusso 2FA si affida a una di queste.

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

## `jwt` — JSON Web Token (RFC 7519 + 7515) {#jwt-json-web-tokens-rfc-7519-7515}

```verum
mount core.security.jwt.{
    JwtAlgorithm, JwtKey, JwtHeader, VerifyOptions,
    sign_compact, verify_compact,
};
```

### Firma {#sign}

```verum
let key = JwtKey.HmacSecret(secret_bytes);
let header = JwtHeader.new(JwtAlgorithm.HS256)
    .with_kid(Text.from("k1"));
let token = jwt.sign_compact(&header, &claims_json, &key)?;
```

### Verifica {#verify}

```verum
let opts = VerifyOptions {
    allowed_algorithms: [JwtAlgorithm.HS256],
    expected_iss: Some(Text.from("acme")),
    expected_aud: None,
    now_unix: Instant.now(),
    clock_skew_sec: 5,
};
let parsed = jwt.verify_compact(&token, &key, &opts)?;
```

### Algoritmi supportati {#supported-algorithms}

| ID | Tipo | Chiave |
| -- | ---- | ------ |
| HS256 / HS384 / HS512 | HMAC | `JwtKey.HmacSecret` |
| EdDSA | Ed25519 | `JwtKey.Ed25519Seeded` / `Ed25519Public` |

### Postura di sicurezza {#security-posture}

- **`"alg":"none"`** rifiutato incondizionatamente (il bypass CVE-2015-2951
  non può essere riabilitato).
- **Confusione di algoritmo** bloccata dall'enum tipizzato `JwtKey` —
  un segreto HMAC non può passare laddove è attesa una chiave
  asimmetrica.
- **`allowed_algorithms`** è obbligatorio alla verifica — la politica wildcard
  «accetta qualunque cosa dichiari il token» non è ammessa.
- **Confronto della firma** tramite `constant_time_eq`.
- **Applicazione dei claim** — `exp` / `nbf` con tolleranza configurabile
  per la deriva dell'orologio, controllo di uguaglianza opzionale per `iss` / `aud`.

## `cose` — Firma di oggetti CBOR (RFC 9052) {#cose-cbor-object-signing-rfc-9052}

```verum
mount core.security.cose.{
    CoseAlg, CoseKey, CoseHeaders,
    sign1, verify_sign1, mac0, verify_mac0,
};
```

L'envelope di firma basato su CBOR alla base delle passkey WebAuthn, dei CWT
(CBOR Web Token, RFC 8392), delle patenti di guida mobili mDoc
(ISO 18013-5) e dei token OAuth associati a DPoP.

### Sign1 (firmatario singolo) {#sign1-single-signer}

```verum
let wire = cose.sign1(
    &CoseHeaders { alg: CoseAlg.EdDSA, kid: Some(id_bytes) },
    payload, external_aad, &CoseKey.Ed25519Seeded(sk),
)?;

// Verifica sul peer.
let payload = cose.verify_sign1(
    &wire, external_aad, &CoseKey.Ed25519Verify(pk),
)?;
```

### Mac0 (MAC per destinatario singolo) {#mac0-single-recipient-mac}

```verum
let wire = cose.mac0(
    &CoseHeaders { alg: CoseAlg.HS256, kid: None },
    payload, external_aad, &key,
)?;

let payload = cose.verify_mac0(&wire, external_aad, &key)?;
```

### Formato wire {#wire-layout}

```
COSE_Sign1 = [protected, {}, payload, signature]
Sig_structure = ["Signature1", protected, external_aad, payload]

COSE_Mac0 = [protected, {}, payload, tag]
MAC_structure = ["MAC0", protected, external_aad, payload]
```

Le intestazioni protette (`{1: alg, [4: kid]}`) sono serializzate tramite
`cbor.encode_canonical` in modo che verificatore e firmatario vedano input
identici byte per byte indipendentemente dall'ordine di inserimento delle chiavi nella mappa CBOR.

## `otp` — HOTP + TOTP (RFC 4226 / 6238) {#otp-hotp-totp-rfc-4226-6238}

```verum
mount core.security.otp.{
    OtpHash, hotp, totp, totp_verify,
    generate_secret, provisioning_uri,
    DEFAULT_STEP_SEC, DEFAULT_DIGITS,
};
```

### Generazione e verifica {#generate-verify}

```verum
// Segreto condiviso da 32 byte.
let secret = otp.generate_secret(otp.DEFAULT_SECRET_BYTES);

// Passo classico di 30 s, codice a 6 cifre, SHA-256 (raccomandato rispetto a SHA-1).
let code = otp.totp(
    secret.as_slice(), Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256,
)?;

// Verifica con tolleranza di deriva dell'orologio di ±1 passo.
let ok = otp.totp_verify(
    secret.as_slice(), &candidate, Instant.now(),
    otp.DEFAULT_STEP_SEC, otp.DEFAULT_DIGITS, &OtpHash.Sha256, 1,
);
```

La verifica usa `constant_time_eq` — il tempo di un codice errato è
indistinguibile dal tempo di un codice corretto.

### QR di registrazione {#enrollment-qr}

```verum
let uri = otp.provisioning_uri(
    &Text.from("ACME:alice@example.com"),
    &Text.from("ACME"),
    secret.as_slice(),
    otp.DEFAULT_DIGITS, otp.DEFAULT_STEP_SEC, &OtpHash.Sha256,
);
// otpauth://totp/ACME:alice@example.com?secret=BASE32&issuer=ACME&...
```

Google Authenticator / Authy / FreeOTP / 1Password acquisiscono questo
URI direttamente tramite scansione del codice QR.

### Uniformità delle cifre {#digit-uniformity}

`generate_numeric(digits)` usa il campionamento con scarto su un'estrazione uniforme
a 32 bit per eliminare la distorsione da modulo — ogni cifra in ogni
posizione è ugualmente probabile, anche per alfabeti che non sono potenze di 10.

## `password_hash` — formato modulare PHC {#passwordhash-phc-modular-format}

Il protocollo `PasswordHasher` espone `hash` e `verify`. Scegli esplicitamente
l'implementazione. Una stringa PHC memorizza l'identificatore dell'algoritmo,
i parametri, il salt e il tag.

### Supporto Argon2id {#argon2id-support}

**Verum non può produrre né verificare hash Argon2id.** La libreria espone
`Argon2idHasher` e ne valida la configurazione. La funzione di derivazione
restituisce `PasswordHashError.UnsupportedBackend` per input validi.
Costruire un hasher o validare un profilo non dice quindi nulla sulla
disponibilità dell'algoritmo di derivazione. Tratta l'errore come un'operazione
non disponibile. Una mancata corrispondenza della password restituirebbe `Result.Ok(false)`.

`Argon2idHasher.from_profile` valida i seguenti parametri.

| Profilo | Memoria (KiB) | Iterazioni | Parallelismo |
| --- | ---: | ---: | ---: |
| `Sensitive` | 19,456 | 2 | 1 |
| `Interactive` | 65,536 | 3 | 4 |
| `Paranoid` | 262,144 | 8 | 1 |

Un profilo `Custom` accetta `memory_kib`, `iterations` e `parallelism`.
Il validatore accetta da 12.288 a 4.194.304 KiB di memoria, da 2 a 2.147.483.647
iterazioni e da 1 a 64 corsie. La memoria deve inoltre essere almeno di otto KiB per
corsia. Valori fuori intervallo producono `PasswordHashError.WeakParameters`.
Una stringa PHC malformata può fallire durante il parsing prima che la derivazione venga eseguita.

### `Pbkdf2Sha256Hasher` {#pbkdf2sha256hasher}

```verum
mount core.security.password_hash.{
    Pbkdf2Sha256Hasher, PasswordHasher, PasswordHashError,
    DEFAULT_PBKDF2_ITERATIONS, MIN_PBKDF2_ITERATIONS,
};
```

```verum
let hasher = Pbkdf2Sha256Hasher.with_defaults()
    .with_iterations(600_000);   // NIST SP 800-63B 2024

let phc: Text = hasher.hash(password_bytes)?;
// "$pbkdf2-sha256$i=600000$<salt_b64u>$<hash_b64u>"

let ok = hasher.verify(password_bytes, &phc)?;
```

| Limite | Soglia | Azione al di sotto |
| ------ | ------ | ------------------ |
| Iterazioni | `MIN_PBKDF2_ITERATIONS` = 100.000 | `WeakParameters` |
| Byte di salt | 8 | `WeakParameters` |
| Byte di output | 16 | `WeakParameters` |
| Tetto iterazioni | `MAX_PBKDF2_ITERATIONS` = 10.000.000 | `WeakParameters` |

Selezionare `Pbkdf2Sha256Hasher` usa esplicitamente l'implementazione PBKDF2.
Un'operazione Argon2id non cambia mai algoritmo in caso di errore.

Qualsiasi configurazione al di sotto della soglia viene rifiutata al momento dell'hashing — nessun
ripiego silenzioso. La stringa PHC trasporta ogni parametro, quindi la
verifica non richiede alcuna conoscenza laterale di come l'hasher
fosse stato configurato.

## `token` — token di sessione / CSRF / OTP {#token-session-csrf-otp-tokens}

```verum
mount core.security.token.{
    generate_urlsafe, generate_hex, generate_numeric, generate_bytes,
    compare_tokens, compare_token_bytes,
    MIN_TOKEN_BYTES, DEFAULT_TOKEN_BYTES,
};
```

```verum
// Predefinito OWASP — base64 URL-safe, 256 bit di entropia.
let session = token.generate_urlsafe(DEFAULT_TOKEN_BYTES);

// L'esadecimale è più comodo nei log.
let api_key = token.generate_hex(16);

// Controllo di verifica in tempo indipendente dai byte iniziali corrispondenti.
let ok = token.compare_tokens(&incoming, &stored_in_db);
```

Tutti i costruttori passano attraverso `fill_secure` (CSPRNG); nessun
ripiego su PRNG debole. `MIN_TOKEN_BYTES = 16` blocca verso l'alto qualsiasi richiesta
accidentale di token corto fino a 128 bit di entropia.

## `hpke` — Hybrid Public Key Encryption (RFC 9180) {#hpke-hybrid-public-key-encryption-rfc-9180}

```verum
mount core.security.hpke.{
    setup_base_s, setup_base_r,
    SenderContext, ReceiverContext, Encapsulation,
};
```

Implementazione a suite unica — il profilo HPKE comune supportato da ogni
distribuzione:

| Ruolo | ID | Valore |
| ----- | -- | ------ |
| KEM | 0x0020 | DHKEM(X25519, HKDF-SHA256) |
| KDF | 0x0001 | HKDF-SHA256 |
| AEAD | 0x0003 | ChaCha20-Poly1305 |
| Mode | 0 | Base |

Usato da ECH (Encrypted ClientHello, TLS 1.3), messaggistica MLS,
Privacy Pass, Oblivious DoH.

### Mittente {#sender}

```verum
let (enc, mut ctx) = hpke.setup_base_s(&recipient_pk, info)?;
let ct1 = ctx.seal(aad, pt1)?;
let ct2 = ctx.seal(aad, pt2)?;
let exported = ctx.export(b"binder", 32)?;
```

### Destinatario {#receiver}

```verum
let mut ctx = hpke.setup_base_r(&enc, &our_sk, info)?;
let pt1 = ctx.open(aad, &ct1)?;
let pt2 = ctx.open(aad, &ct2)?;
```

I numeri di sequenza si incrementano in modo monotono; il wrap-around è fatale
secondo RFC 9180 §5.2. Il testo in chiaro non viene mai esposto in caso di fallimento
di apertura AEAD.

## `merkle` — Albero di Merkle binario (RFC 6962 §2.1) {#merkle-binary-merkle-tree-rfc-6962-2-1}

Ogni foglia si impegna sui propri byte originali e sulla propria posizione. Un verificatore usa la
radice autenticata e la dimensione dell'albero per controllare una prova di inclusione.

```verum
mount core.security.merkle.{MerkleError, MerkleTree, verify_inclusion_proof};

fn check_leaf(leaves: &List<List<Byte>>, index: Int, leaf: &[Byte]) -> Result<Bool, MerkleError> {
    let tree = MerkleTree.from_leaves(leaves);
    let proof = tree.inclusion_proof(index)?;
    Result.Ok(verify_inclusion_proof(leaf, index, tree.len(), &proof, &tree.root()))
}
```

Per trasmettere una prova, chiama `proof.into_siblings()`. Il risultato contiene gli
hash fratelli SHA-256 a 32 byte nell'ordine dalla foglia alla radice. Ricostruisci la prova
con `InclusionProof.from_siblings(siblings)` e verificala rispetto alla
radice autenticata, alla dimensione dell'albero, all'indice della foglia e ai byte originali della foglia. Un
fratello in più o mancante fa fallire la verifica.

Per un log append-only, `core.security.transparency_log.consistency_proof`
produce un percorso tra due dimensioni di prefisso, inclusa una testa storica.
`verify_consistency` controlla tale percorso rispetto a entrambe le teste dell'albero fornite.
Rifiuta lunghezze di hash malformate, radici modificate per prefissi non vuoti
e fratelli in eccesso. Verifica la firma di ciascuna testa rispetto alla chiave
dell'operatore attesa prima di fidartene. [RFC 9162, Prove di consistenza Merkle](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1.4)

### Hashing con separazione di dominio {#domain-separated-hashing}

```
leaf_hash(x)    = SHA-256(0x00 || x)
node_hash(l, r) = SHA-256(0x01 || l || r)
```

I byte di prefisso 0x00 / 0x01 prevengono collisioni di seconda preimmagine
tra foglie e nodi interni (Halevi-Krawczyk 1997).

Per le voci Rekor v1, `core.security.sigstore.entry_id.RekorEntryId.parse`
accetta un hash foglia esadecimale di 64 caratteri con un prefisso opzionale di ID albero
esadecimale di 16 caratteri. Il suo metodo `decode_body` restituisce i byte decodificati quando il relativo
hash foglia corrisponde. Per stabilire l'inclusione, verifica il percorso di audit rispetto a un
checkpoint autenticato.

### Gestione delle foglie dispari {#odd-leaf-handling}

Quando un livello ha un numero dispari di voci, l'ultima voce viene
promossa invariata al livello successivo — corrisponde a RFC 6962 ed
evita la collisione per duplicazione della famiglia Bitcoin CVE-2012-2459
in cui due alberi distinti potevano produrre lo stesso hash radice.

## Risposte Sigstore {#sigstore-responses}

`core.security.sigstore.fulcio.parse_signing_cert_response` accetta una slice di byte
contenente una risposta Fulcio v2. Accetta una variante SCT incorporata o staccata
e restituisce ogni certificato PEM come DER, nell'ordine fornito.
La variante staccata restituisce inoltre i byte decodificati di `signedCertificateTimestamp`
in `scts_raw`. I timestamp incorporati rimangono nel certificato. Il parser
controlla il limite di 256 KiB, l'UTF-8, le chiavi JSON duplicate, nonché l'etichetta e il numero
di blocchi PEM in ciascun elemento dell'array. Una `P256PublicKey` fornisce la propria codifica SEC 1 tramite
`into_bytes()`. Gli helper per chiave pubblica e proof-of-possession Fulcio restituiscono un
`Result` così che i chiamanti possano propagare un fallimento di operazione su chiave P-256.

`core.security.sigstore.rekor.parse_log_entry_response` accetta una lista di byte
contenente una singola voce Rekor v1. Controlla l'UUID rispetto al corpo esatto
decodificato e conserva il corpo Base64 originale e il timestamp firmato della voce.
Decodifica `hashedrekord` 0.0.1, `intoto` 0.0.2 e `dsse` 0.0.1. Altri tipi
e versioni conservano il loro JSON originale in `EntryBody.Raw`. Il digest analizzato
fornisce il proprio algoritmo e la stringa esadecimale tramite `algorithm()` e `hex()`.
`EntryBody` implementa `PartialEq`. La sua variante `Raw` confronta strutturalmente il
JSON preservato.

`core.security.sigstore.rekor.verify_inclusion_proof` verifica l'appartenenza
all'indice locale allo shard della prova. La voce trasporta inoltre il proprio indice di log
virtuale firmato. Autentica il checkpoint e il SET per usare il risultato come
evidenza firmata del log.

`TrustedCheckpoint.new(log_id_hex, first_log_index, tree_size, root_hash)`
costruisce un checkpoint Rekor dai metadati autenticati dello shard. Un log senza shard
inizia da zero. Una prova alla posizione 2 in uno shard che inizia a 1000 deve
accompagnare una voce firmata all'indice 1002. Il verificatore richiede lo stesso log,
la stessa dimensione dell'albero e la stessa radice, verifica il timestamp firmato della voce e ricalcola il
percorso di Merkle. Hash non validi e intervalli di indici non rappresentabili restituiscono `None`.

`IdentityMatcher.matches(subject)` verifica un soggetto esatto, un glob o un dominio.
Un `?` in un glob corrisponde a uno scalare Unicode. Un dominio corrisponde all'host di un
URI soggetto HTTP o HTTPS, oppure al dominio di un soggetto email. Informazioni utente dell'URL,
percorsi, query e frammenti non forniscono l'host. L'attuale estensione dell'emittente OIDC
di Fulcio codifica una DER UTF8String. Quando un certificato
porta anche l'estensione legacy dell'emittente, il loro testo deve coincidere.

Crea gli input del verificatore con `ExpectedIdentity.new(issuer, matcher)` e
`SigstoreTrustRoot.new(fulcio_store, rekor_instances, checkpoints, ct_log_keys)`.
Un `RekorClientConfig.new(base_url, public_key, log_id_hex)` accetta la chiave P-256
e l'identificatore di log dai metadati fidati del chiamante e controlla la
codifica a 32 byte dell'identificatore. L'ID di log e il SET utilizzano i byte esatti registrati.

Un `X509Certificate` analizzato espone i byte originali tramite slice immutabili.
`der_bytes()` restituisce l'intero certificato, `tbs_der_bytes()`
restituisce il `TBSCertificate` completo codificato in DER che l'emittente ha firmato e
`signature_bytes()` restituisce gli ottetti della firma dopo il conteggio dei bit inutilizzati
della `BIT STRING`. Ciascuna slice prende in prestito il proprio certificato. I verificatori possono confrontare
o eseguire l'hash dei byte originali senza ricodificare il certificato.

`validate_chain` accetta prima il certificato end-entity, seguito da eventuali
certificati intermedi e facoltativamente dall'ancora di fiducia. Un percorso vuoto o un percorso
contenente soltanto l'ancora fidata restituisce `ChainError.EmptyChain`.
`TrustStore.contains` confronta il nome del soggetto codificato e la chiave pubblica.
Un emittente sconosciuto, una foglia prima della propria finestra di validità e una foglia scaduta
producono errori distinti.

I vincoli sui nomi DNS usano i campi `GeneralSubtrees` consentiti ed esclusi
nel certificato. Il confronto è insensibile alle maiuscole ASCII e rispetta i
confini delle etichette. Un sottoalbero escluso esclude anche i propri discendenti.
Le firme dei certificati Ed25519 vengono verificate direttamente tramite l'implementazione in puro Verum
RFC 8032 in `core.security.ecc.ed25519` (aritmetica su GF(2^255 − 19) in stile ref10
con controlli rigorosi di codifica canonica e di piccolo ordine), senza richiedere alcuna
libreria esterna né un intrinsic host separato.

## Letture di approfondimento {#further-reading}

- [`hash`](/it/docs/stdlib/hash) — primitive sottostanti SHA / CRC /
  impronte non crittografiche.
- [`ecc`](/it/docs/stdlib/security/ecc) — curve Ed25519 / X25519 / P-256
  su cui si basano queste primitive.
- [encoding/cbor](/it/docs/stdlib/encoding) + [encoding/jcs](/it/docs/stdlib/encoding)
  — i livelli di serializzazione su cui operano COSE + JSON firmati con JCS.
