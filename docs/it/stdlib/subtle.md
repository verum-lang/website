---
sidebar_position: 8
title: "subtle — operazioni a tempo costante, azzeramento"
description: "Operazioni definite da ciò che la macchina NON deve fare — rivelare i tempi di esecuzione o elidere una cancellazione."
status: partial
status_detail: "core-tests/subtle/constant_time è stabile sotto l'interprete, mentre core-tests/subtle/zeroize e core-tests/security/util/constant_time dispongono di copertura parziale nell'interprete (con la preservazione di memset volatile fissata a livello di codegen); core-tests/security/util/zeroize resta non verificato e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/subtle"
canonicalSha256: "faa93cde8f7b705c"
slug: "/it/docs/stdlib/subtle"
---

# `core.subtle` — operazioni definite da ciò che NON deve accadere {#core-subtle-operations-defined-by-what-must-not-happen}

**Ring 1.5 (`byte-primitive`) — Confronto consapevole dei canali laterali e cancellazione volatile della memoria**

Il codice ordinario è specificato dal valore che calcola. Le primitive in
`core.subtle` sono specificate da ciò che **non** deve accadere durante il
calcolo — motivo per cui una riscrittura ingenua supera gli unit test mentre
espone i segreti in produzione.

- `core.subtle.constant_time` — uguaglianza su slice di byte, uguaglianza su
  `Text` UTF-8 e confronto a tre vie su slice di byte strutturati con
  mascheramento di bit privo di diramazioni anziché `==` con cortocircuito.
- `core.subtle.zeroize` — cancellazioni volatili della memoria (`secure_zero`,
  `secure_zero_text`, `secure_zero_bytes`) che sopravvivono all'eliminazione
  degli store morti a tutti i livelli di ottimizzazione.

La generazione di numeri casuali risiede in
[`core.random`](/it/docs/stdlib/random), dove la scelta tra un CSPRNG
(`core.random.secure`) e un generatore riproducibile
(`core.random.deterministic`) è esplicita alla riga di `mount`.

## Scelta di una primitiva sicura rispetto ai canali laterali {#choosing-a-subtle-primitive}

| Esigenza | Alternativa ingenua che fallisce | Cosa usare |
|---|---|---|
| Confrontare un tag o una chiave segreta con byte non fidati | `==` (esce al primo byte diverso) | [`constant_time_eq`](#constant-time-equality) |
| Confrontare stringhe UTF-8 segrete (digest esadecimali, bearer token, MAC base64) | `==` su `Text` (cortocircuita al primo byte diverso) | [`constant_time_eq_text`](#constant-time-equality) |
| Confrontare array di byte segreti di lunghezza fissa o big-integer | Ciclo `<` / `==` lessicografico | [`constant_time_compare`](#constant-time-equality) |
| Cancellare slice o buffer di byte segreti prima del drop | Assegnazione semplice o `memset` non volatile (eliminata da DSE) | [`secure_zero` / `secure_zero_bytes`](#zeroise-clearing-secrets-from-memory) |
| Cancellare buffer `Text` UTF-8 segreti prima del drop | Riassegnare o lasciare che `Text` venga eliminato senza pulizia | [`secure_zero_text`](#zeroise-clearing-secrets-from-memory) |
| Verificare un tag di autenticazione HMAC o Poly1305 con chiave | Calcolare il tag e verificarlo con `==` | [`core.mac`](/it/docs/stdlib/mac) (`verify_hmac_*` / `poly1305_verify` delegano a `constant_time_eq`) |

## Avvio rapido {#quick-start}

```verum
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};
mount core.subtle.zeroize.secure_zero;

fn main() {
    let expected: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    let candidate: [Byte; 4] = [0x10_u8, 0x20_u8, 0x30_u8, 0x40_u8];
    assert(constant_time_eq(&expected[..], &candidate[..]));
    assert(constant_time_eq_text(&"tok_abc", &"tok_abc"));
    assert(!constant_time_eq_text(&"tok_abc", &"tok_xyz"));

    let mut key: [Byte; 4] = [0xAA_u8, 0xBB_u8, 0xCC_u8, 0xDD_u8];
    secure_zero(&mut key[..]);
    assert_eq(key[0], 0_u8);
    assert_eq(key[3], 0_u8);
}
```

---

## Uguaglianza a tempo costante {#constant-time-equality}

### Perché il normale `==` fallisce {#why-ordinary-fails}

Confrontare due slice di byte con `==` cortocircuita alla prima discrepanza. Il
tempo di esecuzione scala con la lunghezza del prefisso corrispondente,
consentendo a un attaccante che invia sonde ripetute di recuperare un tag MAC
o un token segreto un byte alla volta.

### Implementazione priva di diramazioni a livello sorgente {#source-level-branchless-implementation}

`core.subtle.constant_time` evita diramazioni dipendenti dai segreti e accessi
in memoria indicizzati da segreti a livello di sorgente Verum:

- `constant_time_eq(a, b)` verifica prima le lunghezze pubbliche, quindi itera
  su ciascun byte accumulando
  `diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32))` e verifica `diff == 0`
  una sola volta al termine del ciclo.
- `constant_time_eq_text(a, b)` delega direttamente a
  `constant_time_eq(a.as_bytes(), b.as_bytes())` sulle slice di byte UTF-8
  sottostanti, in modo che i confronti di stringhe segrete condividano lo
  stesso accumulatore privo di diramazioni.
- `constant_time_compare(a, b)` itera su ciascun byte di slice di uguale
  lunghezza e usa la maschera di zero priva di diramazioni
  `let nonzero_mask = (diff | (0 - diff)) >> 63; let zero_mask = !nonzero_mask; diff = diff | (d & zero_mask);`
  in modo che la prima differenza di byte diversa da zero venga catturata
  senza diramazioni all'interno del ciclo; solo il valore di ritorno pubblico
  finale (`-1`, `0` o `1`) viene classificato alla fine.

### Superficie API {#api-surface}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_eq_text,
    constant_time_compare,
};

@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

@verify(constant_time)
public fn constant_time_eq_text(a: &Text, b: &Text) -> Bool;

@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

| Funzione | Ritorno | Comportamento su lunghezze disuguali |
|---|---|---|
| `constant_time_eq(a: &[Byte], b: &[Byte])` | `Bool` | Restituisce `false` immediatamente; la lunghezza è trattata come pubblica |
| `constant_time_eq_text(a: &Text, b: &Text)` | `Bool` | Restituisce `false` immediatamente; la lunghezza in byte UTF-8 è trattata come pubblica |
| `constant_time_compare(a: &[Byte], b: &[Byte])` | `Int` (`-1`, `0`, `1`) | Confronta immediatamente le lunghezze (`-1` se `a.len() < b.len()`, `1` altrimenti) |

:::warning{title="Confine attuale di codegen per @verify(constant_time)"}
Tutte e tre le funzioni recano `@verify(constant_time)` nel sorgente per
documentare l'intento e usano algoritmi a maschera di bit in puro Verum che
evitano diramazioni dipendenti dai segreti a livello sorgente. **La verifica
automatica del compilatore/codegen del lowering macchina a tempo costante non è
ancora imposta**: i passi di ottimizzazione LLVM non sono attualmente bloccati o
controllati automaticamente da `@verify(constant_time)` per dimostrare che
nessuna istruzione target introduca una diramazione dipendente dal segreto.
Dove le garanzie di temporizzazione a livello hardware sono critiche, ispeziona
l'assembly target generato per la tua piattaforma e livello di ottimizzazione.
:::

### Quando usarle {#when-to-use}

Usa sempre `constant_time_eq` (per slice di byte) o `constant_time_eq_text`
(per valori `Text` UTF-8) invece di `==` quando confronti:

- Tag di autenticazione HMAC, Poly1305 o BLAKE3-keyed (byte grezzi, esadecimale
  o base64).
- Hash di password, bearer token, chiavi API e identificatori di sessione.
- Impronte di certificati e componenti in byte di firme.

La decifratura AEAD ad alto livello (`Aes128Gcm.decrypt`, `Aes256Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) chiama già `constant_time_eq` internamente. Se le
lunghezze stesse sono segrete, riempi (pad) entrambi gli input a una lunghezza
fissa comune prima di confrontarli.

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq, constant_time_eq_text};

fn verify_tag(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)
}

fn verify_bearer_token(expected: &Text, provided: &Text) -> Bool {
    constant_time_eq_text(expected, provided)
}
```

---

## Zeroise — cancellare i segreti dalla memoria {#zeroise-clearing-secrets-from-memory}

### Perché il semplice azzeramento fallisce {#why-plain-zeroing-fails}

Scrivere zeri in un buffer subito prima che esca dallo scope è uno store
morto: i passi di ottimizzazione (`DeadStoreElimination`, `MemCpyOpt`) possono
elidere completamente gli store non volatili, lasciando chiavi o testo in
chiaro nella memoria di processo, nello swap o nei crash dump.

### Superficie API — `core.subtle.zeroize` {#api-surface-core-subtle-zeroize}

`core.subtle.zeroize` instrada attraverso l'intrinsic VBC `secure_zero`, che
esegue il lowering verso un `memset` volatile di LLVM
(`llvm.memset.p0.i64(..., i1 true)`). Poiché la scrittura è volatile, i passi
di ottimizzazione da `-O0` a `-O3` e LTO preservano la sovrascrittura.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Azzera una slice di byte tramite memset volatile. Le slice vuote sono un no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Sostituisce ogni byte in `text` con NUL preservando la lunghezza in byte.
/// La memoria di proprietà viene cancellata con scritture volatili; la memoria condivisa
/// o supportata da letterali viene sostituita con un nuovo buffer riempito di zeri.
public fn secure_zero_text(text: &mut Text);

/// Azzera `n` byte a `ptr` tramite memset volatile.
/// Sicurezza: `ptr` deve essere non nullo e puntare a una regione scrivibile e
/// acceduta in modo esclusivo di almeno `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Esempio rapido — cancellazione di materiale chiave effimero {#quick-example-wiping-ephemeral-key-material}

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text};

fn use_ephemeral_secret() {
    let mut key: [Byte; 32] = derive_session_key();
    authenticate(&key);
    secure_zero(&mut key);

    let mut token = fetch_bearer_token();
    send_header(&token);
    secure_zero_text(&mut token);
}
```

### Invarianti e insidie {#invariants-and-pitfalls}

- **Non dealloca la memoria.** `secure_zero` sovrascrive i byte sul posto
  senza liberare il contenitore. Esegui il drop o dealloca dopo la
  cancellazione.
- **Copre solo il buffer fornito.** Eventuali copie clonate in precedenza
  conservano i propri byte originali; evita clonazioni accidentali di buffer
  segreti.
- **Richiede accesso esclusivo.** La cancellazione su slice impone l'accesso
  mutabile esclusivo; `secure_zero_bytes` richiede che il chiamante mantenga
  validità ed esclusività per `n` byte.
- **Segreti a vita breve e pulizia in caso di errore.** Carica il materiale
  chiave solo per lo scope minimo necessario ed esegui la cancellazione sia sui
  percorsi di errore sia sui ritorni normali. Evita di stampare buffer segreti
  nei log o nella diagnostica.

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/subtle/mod.vr` | Modulo ombrello che esporta `constant_time` e `zeroize` |
| `core/subtle/constant_time.vr` | `constant_time_eq`, `constant_time_eq_text` e `constant_time_compare` |
| `core/subtle/zeroize.vr` | `secure_zero`, `secure_zero_text` e `secure_zero_bytes` |

## Voci correlate {#see-also}

- [`core.mac`](/it/docs/stdlib/mac) — generazione di tag HMAC e Poly1305 (abbina la verifica a `constant_time_eq`)
- [`core.security.aead`](/it/docs/stdlib/security/aead) — cifratura autenticata che usa `constant_time_eq` internamente
- [`core.security.spiffe`](/it/docs/stdlib/security/spiffe) — credenziali di identità del workload cancellate con `secure_zero`
- [`core.random`](/it/docs/stdlib/random) — CSPRNG `core.random.secure` e `core.random.deterministic`
