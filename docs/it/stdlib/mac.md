---
sidebar_position: 7
title: "mac — HMAC + Poly1305"
description: "Codici di autenticazione dei messaggi con chiave — HMAC-SHA-{256, 384, 512, 1} e autenticatore monouso Poly1305."
status: partial
status_detail: "Implementazioni HMAC e Poly1305 in puro Verum. Le suite di conformità dell'interprete in core-tests/mac/hmac e core-tests/mac/poly1305 verificano RFC 4231 (SHA-256/384/512), RFC 2202 (SHA-1), RFC 8439 §2.5.2 (Poly1305), parità dei chunk in streaming, pre-hashing delle chiavi lunghe e controlli positivi/negativi di verifica a tempo costante; la parità AOT nativa richiede una validazione separata."
locale: "it"
canonicalId: "stdlib/mac"
canonicalSha256: "c676fab582f2468c"
slug: "/it/docs/stdlib/mac"
---

# `core.mac` — codici di autenticazione dei messaggi (con chiave) {#core-mac-message-authentication-codes-keyed}

**Ring 1.5 (`byte-primitive`) — Codici di autenticazione dei messaggi con chiave in puro Verum**

Un **Message Authentication Code (MAC)** calcola un tag di dimensione fissa a
partire da una chiave segreta condivisa e da un messaggio, dimostrando sia
l'**autenticità** (creato da un detentore della chiave) sia l'**integrità**
(non modificato in transito).

| Primitiva | Segreto? | Verificatore pubblico? | Uso tipico |
|---|---|---|---|
| Hash (`core.hash.crypto`) | Nessuno | Chiunque | Identità del contenuto, commitment |
| MAC (`core.mac`) | Chiave condivisa | Solo i detentori della chiave | Cookie, token API, HKDF/PBKDF2, tag AEAD |
| Firma (`core.security.ecc`, `core.security.sig`) | Chiave di firma privata | Chiunque abbia la chiave pubblica | Certificati, firma di release, JWT RS/EdDSA |

In `core.mac` sono disponibili due famiglie di MAC:

- **[HMAC](#hmac)** (`core.mac.hmac`) — hash con chiave di uso generale su
  SHA-256, SHA-384, SHA-512 e il legacy SHA-1. Funziona con chiavi di qualsiasi
  lunghezza ed è riutilizzabile su più messaggi. Scegli **HMAC-SHA-256** per
  impostazione predefinita.
- **[Poly1305](#poly1305)** (`core.mac.poly1305`) — autenticatore veloce a
  16 byte **monouso** usato all'interno di `ChaCha20Poly1305`. Una chiave
  Poly1305 non deve mai autenticare più di un messaggio.

## Scegliere una primitiva MAC {#choosing-a-mac-primitive}

| Esigenza | API | Dimensione tag | Disciplina della chiave |
|---|---|---|---|
| Autenticazione di messaggi di uso generale (cookie, webhook, token API, HKDF) | `hmac_sha256` / `verify_hmac_sha256` (`HmacSha256`) | `32` byte | Chiave condivisa riutilizzabile di qualsiasi lunghezza (scelta predefinita) |
| Firma/verifica ad alta frequenza con un'unica chiave a lunga durata | `PreparedHmacSha256` | `32` byte | Pre-assorbe una sola volta i blocchi di pad interno/esterno; tratta il valore come materiale segreto |
| MAC ad output ampio o interoperabilità TLS 1.3 / JWT HS384 e HS512 | `hmac_sha384` / `hmac_sha512` (`HmacSha384` / `HmacSha512`) | `48` / `64` byte | Chiave condivisa riutilizzabile; la dimensione di blocco di SHA-512 è `128` byte |
| Compatibilità con protocolli legacy (RFC 4226 HOTP / RFC 6238 TOTP) | `hmac_sha1` / `verify_hmac_sha1` (`HmacSha1`) | `20` byte | Solo per interoperabilità con protocolli legacy; preferisci `hmac_sha256` per i nuovi protocolli |
| AEAD personalizzato o autenticatore garantito monouso | `Poly1305` / `poly1305_mac` / `poly1305_verify` | `16` byte | Chiave a 32 byte **rigorosamente monouso** — riutilizzare una chiave compromette l'autenticità |
| Riservatezza e integrità insieme (cifratura autenticata) | [`core.security.aead`](/it/docs/stdlib/security/aead) (`ChaCha20Poly1305`, `AesGcm`) | `16` byte | Gestisce automaticamente nonce per messaggio + derivazione del tag |

---

## HMAC {#hmac}

`core.mac.hmac` implementa la [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104)
in puro Verum:

```
HMAC(key, message) = H( (key' XOR 0x5C...) || H( (key' XOR 0x36...) || message ) )
```

La costruzione a doppio hash resiste agli attacchi di estensione della lunghezza
che violano gli schemi ingenui `H(key || message)` sugli hash Merkle–Damgård.

### Superficie API {#api-surface}

```verum
mount core.mac.hmac.{
    HmacSha256, PreparedHmacSha256, hmac_sha256, verify_hmac_sha256,
    HmacSha384, hmac_sha384, verify_hmac_sha384,
    HmacSha512, hmac_sha512, verify_hmac_sha512,
    HmacSha1, hmac_sha1, verify_hmac_sha1,
};
```

| Tipo / Funzione | Dimensione output | Metodi / Firma | Uso tipico |
|---|---|---|---|
| `HmacSha256` / `hmac_sha256` / `verify_hmac_sha256` | `[Byte; 32]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 32]) -> Bool` / `hmac_sha256(key, data)` / `verify_hmac_sha256(key, data, expected)` | MAC predefinito, TLS 1.3 SHA-256, JWT HS256, HKDF/PBKDF2 |
| `PreparedHmacSha256` | `[Byte; 32]` | `new(key: &[Byte])`, `mac(&self, data: &[Byte]) -> [Byte; 32]`, `verify(&self, data: &[Byte], expected: &[Byte; 32]) -> Bool` | Pad interni/esterni pre-assorbiti per MAC ripetuti e verifica a tempo costante con la stessa chiave |
| `HmacSha384` / `hmac_sha384` / `verify_hmac_sha384` | `[Byte; 48]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 48]) -> Bool` / `hmac_sha384(key, data)` / `verify_hmac_sha384(key, data, expected)` | TLS 1.3 AES-256-GCM-SHA384, JWT HS384 |
| `HmacSha512` / `hmac_sha512` / `verify_hmac_sha512` | `[Byte; 64]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 64]) -> Bool` / `hmac_sha512(key, data)` / `verify_hmac_sha512(key, data, expected)` | JWT HS512, derivazione di chiavi ad output ampio |
| `HmacSha1` / `hmac_sha1` / `verify_hmac_sha1` | `[Byte; 20]` | `new(&[Byte])`, `update(&mut self, &[Byte])`, `finalize(self)`, `verify(self, &[Byte; 20]) -> Bool` / `hmac_sha1(key, data)` / `verify_hmac_sha1(key, data, expected)` | Interoperabilità con protocolli legacy (RFC 4226 HOTP, RFC 6238 TOTP) |

Tutti i metodi `.verify(...)` e le funzioni libere `verify_hmac_*` delegano direttamente a [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle) in modo che i chiamanti non ricadano mai in confronti `==` con uscita anticipata.

### Riutilizzo della chiave con `PreparedHmacSha256` {#key-reuse-with-preparedhmacsha256}

Quando molti messaggi condividono la stessa chiave, `PreparedHmacSha256.new(key)`
assorbe una sola volta i pad interno ed esterno con la chiave ed esegue il fork
di tali stati a ogni chiamata `mac(data)`, evitando il ripetuto padding della
chiave e la compressione del blocco iniziale. Tratta un valore
`PreparedHmacSha256` come materiale segreto di chiave.
L'esecuzione nativa AOT di chiamate crittografiche che restituiscono array
richiede una validazione separata secondo i
[limiti nativi di memorizzazione degli array](/it/docs/architecture/codegen#storage-of-array-call-results).

### Avvio rapido — firmare e verificare un cookie {#quick-start}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn sign_cookie(cookie_key: &[Byte; 32], payload: &[Byte]) -> (List<Byte>, [Byte; 32]) {
    let tag = hmac_sha256(cookie_key, payload);
    (payload.to_list(), tag)
}

fn verify_cookie(cookie_key: &[Byte; 32], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(cookie_key, payload);
    // Usa sempre constant_time_eq, mai `==`.
    constant_time_eq(&expected, tag)
}

fn main() {
    // Carica la chiave a 32 byte dal tuo secret manager in produzione.
    let cookie_key: [Byte; 32] = [0x42_u8; 32];
    let payload: [Byte; 11] = [115, 101, 115, 115, 105, 111, 110, 61, 52, 50, 59];
    let (_, tag) = sign_cookie(&cookie_key, &payload);
    assert(verify_cookie(&cookie_key, &payload, &tag));
}
```

### Streaming — messaggi di grandi dimensioni {#streaming-large-messages}

```verum
mount core.mac.hmac.{HmacSha256};
mount core.io.{Read, IoError};

fn sign_large_stream<R: Read>(reader: &mut R, key: &[Byte]) -> Result<[Byte; 32], IoError> {
    let mut mac = HmacSha256.new(key);
    let mut buf: [Byte; 4096] = [0; 4096];
    loop {
        let n = reader.read(&mut buf)?;
        if n == 0 { break; }
        mac.update(&buf[..n]);
    }
    Result.Ok(mac.finalize())
}
```

### `HmacSha1` e interoperabilità legacy {#hmacsha1-and-legacy-interop}

Sebbene SHA-1 sia violato per la resistenza alle collisioni nelle firme
digitali, la RFC 6151 osserva che la costruzione con chiave di HMAC non collassa
allo stesso modo. `HmacSha1` e `hmac_sha1` esistono per i protocolli che impongono
HMAC-SHA-1 (in particolare i valori predefiniti RFC 4226 HOTP e RFC 6238 TOTP).
Preferisci `hmac_sha256` per tutti i nuovi protocolli.

### Vettori di test di riferimento (RFC 4231 / RFC 2202) {#reference-test-vectors-rfc-4231-rfc-2202}

Per `key = 0x0b` ripetuto 20 volte e `data = b"Hi There"`:

| Algoritmo | Tag atteso (hex) |
|---|---|
| HMAC-SHA-1 | `b617318655057264e28bc0b6fb378c8ef146be00` |
| HMAC-SHA-256 | `b0344c61d8db38535ca8afceaf0bf12b881dc200c9833da726e9376c2e32cff7` |
| HMAC-SHA-384 | `afd03944d84895626b0825f4ab46907f15f9dadbe4101ec682aa034c7cebc59cfaea9ea9076ede7f4af152e8b2fa9cb6` |
| HMAC-SHA-512 | `87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cdedaa833b7d6b8a702038b274eaea3f4e4be9d914eeb61f1702e696c203a126854` |

### Considerazioni sulla sicurezza {#security-considerations}

- **La verifica a tempo costante è obbligatoria.** Confronta i tag con
  [`core.subtle.constant_time.constant_time_eq`](/it/docs/stdlib/subtle), mai
  con `==`.
- **Dimensionamento delle chiavi.** La RFC 2104 raccomanda chiavi lunghe almeno
  quanto l'output `L` dell'hash. Le chiavi più lunghe della dimensione del
  blocco (`64` B per SHA-1/SHA-256, `128` B per SHA-384/SHA-512) vengono
  pre-hashate a `L` byte.
- **Verifica prima di analizzare.** Autentica i frame wire prima di eseguire
  parser complessi del corpo.
- **Separa le chiavi per dominio.** Deriva chiavi HMAC separate per ciascun
  protocollo tramite HKDF anziché riutilizzare una stessa chiave tra contesti.

---

## Poly1305 {#poly1305}

`core.mac.poly1305` implementa la
[RFC 8439 §2.5](https://datatracker.ietf.org/doc/html/rfc8439#section-2.5), un
autenticatore **monouso** di Wegman–Carter in GF(2^130 − 5) che produce un tag
da 16 byte da una chiave da 32 byte.

:::caution{title="Invariante della chiave monouso — non riutilizzare mai una chiave Poly1305"}
Autenticare due messaggi distinti sotto la stessa chiave Poly1305 da 32 byte
rivela il parametro segreto `r` e consente la falsificazione arbitraria dei tag.
Il codice applicativo dovrebbe quasi sempre usare
[`core.security.aead.chacha20_poly1305`](/it/docs/stdlib/security/aead#chacha20-poly1305),
che deriva una nuova chiave monouso da `ChaCha20(key, counter = 0, nonce)` per
ogni messaggio. Usa `Poly1305` direttamente solo quando costruisci un AEAD
personalizzato o un protocollo che fornisce una chiave garantita monouso.
:::

### Superficie API {#api-surface-1}

```verum
mount core.mac.poly1305.{
    Poly1305, Poly1305Key, Poly1305Tag,
    poly1305_mac, poly1305_verify,
    KEY_SIZE, TAG_SIZE,
};

public const KEY_SIZE: Int = 32;
public const TAG_SIZE: Int = 16;

public type Poly1305Key is [Byte; 32];
public type Poly1305Tag is [Byte; 16];

// Streaming
implement Poly1305 {
    public fn new(key: &Poly1305Key) -> Poly1305;
    public fn update(&mut self, data: &[Byte]);
    public fn finalize(self) -> Poly1305Tag;
    public fn verify(self, expected: &Poly1305Tag) -> Bool;
}

// Passaggio singolo
public fn poly1305_mac(key: &Poly1305Key, data: &[Byte]) -> Poly1305Tag;
public fn poly1305_verify(key: &Poly1305Key, data: &[Byte], expected: &Poly1305Tag) -> Bool;
```

### Esempio rapido {#quick-example}

```verum
mount core.mac.poly1305.{Poly1305Key, Poly1305Tag, poly1305_mac};

fn authenticate_once(one_time_key: &Poly1305Key, message: &[Byte]) -> Poly1305Tag {
    poly1305_mac(one_time_key, message)
}
```

### Algoritmo e note di implementazione {#algorithm-and-implementation-notes}

1. Suddivide la chiave monouso da 32 byte in `r = key[0..16]` (16 byte bassi) e
   `s = key[16..32]` (16 byte alti).
2. `Poly1305.new` applica automaticamente il clamping su `r` (azzerando i 4 bit
   alti dei byte 3, 7, 11, 15 e i 2 bit bassi dei byte 4, 8, 12).
3. Ogni blocco da 16 byte viene accumulato su cinque limb `UInt32` da 26 bit
   con prodotti intermedi `UInt64` e propagazione pigra del riporto modulo
   2^130 − 5.
4. La riduzione finale usa il mascheramento del riporto senza diramazioni prima
   di sommare `s` modulo 2^128 e serializzare in little-endian.

`core.mac.poly1305` viene eseguito interamente in puro Verum senza FFI C né
flag separati per l'accelerazione hardware.

### Vettore di test di riferimento (RFC 8439 §2.5.2) {#reference-test-vector-rfc-8439-2-5-2}

```
key (r || s, chiave monouso da 32 byte):
  85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8:01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b
  r = 85:d6:be:78:57:55:6d:33:7f:44:52:fe:42:d5:06:a8  (byte 0..16, con clamping prima dell'uso)
  s = 01:03:80:8a:fb:0d:b2:fd:4a:bf:f6:af:41:49:f5:1b  (byte 16..32, one-time pad)
data = "Cryptographic Forum Research Group"
tag  = a8:06:1d:c1:30:51:36:c6:c2:2b:8b:af:0c:01:27:a9
```

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/mac/mod.vr` | Modulo ombrello che esporta `hmac` e `poly1305` |
| `core/mac/hmac.vr` | `HmacSha256`, `PreparedHmacSha256`, `HmacSha384`, `HmacSha512`, `HmacSha1` e funzioni one-shot |
| `core/mac/poly1305.vr` | `Poly1305`, `Poly1305Key`, `Poly1305Tag` e `poly1305_mac` |

## Voci correlate {#see-also}

- [`core.hash`](/it/docs/stdlib/hash) — digest SHA-2 sottostanti e SHA-1 legacy
- [`core.security.kdf`](/it/docs/stdlib/security/kdf) — HKDF e PBKDF2 costruiti su HMAC
- [`core.security.aead`](/it/docs/stdlib/security/aead) — AEAD ChaCha20-Poly1305 (wrapper consigliato per Poly1305)
- [`core.subtle`](/it/docs/stdlib/subtle) — confronto dei tag sicuro rispetto ai tempi (`constant_time_eq`) e azzeramento
- [RFC 2104](https://datatracker.ietf.org/doc/html/rfc2104), [RFC 4231](https://datatracker.ietf.org/doc/html/rfc4231), [RFC 8439](https://datatracker.ietf.org/doc/html/rfc8439)
