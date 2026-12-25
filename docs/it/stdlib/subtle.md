---
sidebar_position: 8
title: "subtle — operazioni a tempo costante, azzeramento"
description: Operazioni definite da ciò che la macchina NON deve fare — rivelare i tempi di esecuzione o elidere una cancellazione.
status: partial
locale: "it"
canonicalId: "stdlib/subtle"
canonicalSha256: "4b1e552f5ebb6f60"
slug: "/it/docs/stdlib/subtle"
---

# `core.subtle` — operazioni definite da ciò che NON deve accadere {#core-subtle-operations-defined-by-what-must-not-happen}

Il codice ordinario è specificato dal valore che calcola. Le operazioni
qui presenti sono specificate da ciò che **non** deve accadere durante il calcolo —
motivo per cui una riscrittura all'apparenza ovvia le distrugge silenziosamente.

* `constant_time` — confronto e selezione il cui tempo di esecuzione non
  dipende da dati segreti. `==` su due stringhe di byte termina alla prima
  differenza, quindi il suo tempo di esecuzione rivela la lunghezza del prefisso
  corretto: abbastanza per falsificare un tag MAC un byte alla volta.
* `zeroize` — cancellazioni che sopravvivono all'ottimizzazione. Un compilatore può eliminare
  una scrittura in memoria che non viene mai più letta, che è esattamente ciò che accade
  quando si cancella una chiave prima della deallocazione.

La generazione di numeri casuali risiede in [`core.random`](/it/docs/stdlib/random), dove la
scelta tra un CSPRNG (`core.random.secure`) e un generatore
riproducibile (`core.random.deterministic`) viene effettuata esplicitamente alla riga di `mount`.

Qui risiedono due piccole primitive di cui ogni programma crittografico ha bisogno — usare
l'alternativa ingenua (un normale `==` o una semplice cancellazione che l'eliminazione degli
store morti rimuove) supera i test ordinari ma espone i segreti in produzione.

## Perché queste due? {#why-these-two}

| Esigenza | Alternativa ingenua che fallisce | Cosa usare |
|---|---|---|
| Confrontare una slice di byte segreta con una fornita dall'utente | `==` | [`constant_time_eq`](#constant-time-equality) |
| Cancellare byte segreti o `Text` dalla memoria prima del drop | `= 0` / semplice `memset` | [`secure_zero` / `secure_zero_text`](#zeroise-clearing-secrets-from-memory) |

Il tema comune: ciascuna alternativa sembra corretta, funziona nei test, ma fa trapelare
segreti in produzione quando viene sottoposta ad attacchi pratici.

---

## Uguaglianza a tempo costante {#constant-time-equality}

### Il problema {#the-problem}

Supponi di dover verificare un tag HMAC allegato a una richiesta. Il
controllo ingenuo:

```verum
if received_tag == expected_tag {
    accept();
} else {
    reject();
}
```

Sulle CPU moderne, `==` su slice di byte va in corto circuito alla prima
mancata corrispondenza. Il tempo impiegato da questa funzione è proporzionale alla
lunghezza del prefisso corrispondente:

- 0 byte corrispondenti → ~1 ns.
- 1 byte corrispondente → ~2 ns.
- 2 byte corrispondenti → ~3 ns.
- ...

Un attaccante che misura il tempo di risposta su molte sonde apprende il
tag byte per byte, partendo dal primo byte e procedendo oltre.
Un MAC a 32 byte (256 bit di sicurezza) cade in circa 32 × 256 = 8192
sonde verso un server remoto — fattibile da eseguire.

Questo attacco non è teorico. Il [recupero della chiave di firma di
Xbox 360](https://www.youtube.com/watch?v=9Jrht_UwA7o), l'[attacco
TLS lucky-13](https://en.wikipedia.org/wiki/Lucky_Thirteen_attack),
gli [attacchi temporali su OpenSSL ECDSA](https://eprint.iacr.org/2018/367)
— tutti sfruttano la stessa classe di canali laterali temporali.

### La soluzione {#the-fix}

`constant_time_eq(a, b)` impiega la stessa quantità di tempo
indipendentemente da dove si trovi la prima discordanza. L'implementazione:

```verum
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool {
    if a.len() != b.len() { return false; }
    let mut diff: UInt32 = 0;
    let mut i = 0;
    while i < a.len() {
        diff = diff | ((a[i] as UInt32) ^ (b[i] as UInt32));
        i = i + 1;
    }
    diff == 0
}
```

Proprietà chiave:

1. **Nessun corto circuito.** Il ciclo itera `a.len()` volte in ogni
   caso.
2. **Accumulo XOR in `diff`.** `diff` è `0` se e solo se ogni byte
   corrisponde. La lettura di `diff == 0` alla fine è l'unico punto
   in cui il risultato lascia il dominio a tempo costante.
3. **Il controllo sulla lunghezza NON è segreto.** L'attaccante conosce già la
   lunghezza della propria sonda (l'ha inviata lui stesso), quindi uscire in anticipo su
   una discordanza di lunghezza non rivela nulla che non sapesse già.

### API {#api}

```verum
mount core.subtle.constant_time.{
    constant_time_eq,
    constant_time_compare,
};

/// Restituisce true se e solo se le due slice hanno uguale lunghezza E ogni byte
/// corrisponde. Il tempo di esecuzione è O(n) indipendentemente dal contenuto dell'input.
@verify(constant_time)
public fn constant_time_eq(a: &[Byte], b: &[Byte]) -> Bool;

/// Confronto a tre vie (-1 / 0 / +1 come strcmp) — a tempo costante.
/// Usato dal confronto MPI nelle primitive crittografiche per grandi interi.
@verify(constant_time)
public fn constant_time_compare(a: &[Byte], b: &[Byte]) -> Int;
```

L'attributo `@verify(constant_time)` è una richiesta al backend di
codegen di **rifiutare** qualsiasi ottimizzazione che reintroduca
rami o accessi alla memoria dipendenti dai dati. Le build di produzione con
questa annotazione impongono il vincolo in fase di compilazione.

### Quando usarla — ogni volta che confronti segreti {#when-to-use-every-time-you-compare-secrets}

Usa sempre `constant_time_eq` (mai `==`) quando:

- Verifichi un tag di output HMAC / Poly1305 / HKDF.
- Confronti un tag AEAD con un valore calcolato (il metodo `decrypt`
  dell'AEAD lo fa già internamente; se hai scritto una tua combinazione
  crittografica personalizzata, devi farlo anche tu).
- Verifichi le «componenti intere» di una firma ECDSA / Ed25519 / ML-DSA
  rispetto a un pattern atteso.
- Verifichi password (sebbene il *password hashing* come Argon2 sia
  più appropriato di HMAC per le password).
- Controlli le impronte digitali dei certificati.
- Confronti qualsiasi segreto crittografico (chiave di sessione, bearer token, …).

### Quando NON usarla {#when-not-to-use}

- Per **dati non segreti** — percorsi di file, URL, nomi di header, identificatori
  di protocollo. `==` va bene ed è più veloce.
- Per blob opachi **validati tramite prefisso di lunghezza** in cui la lunghezza
  stessa è un segreto — in quel caso effettua prima il padding degli input a una dimensione comune,
  poi confronta.

### Esempio rapido — firma di un cookie {#quick-example-signing-a-cookie}

```verum
mount core.mac.hmac.{hmac_sha256};
mount core.subtle.constant_time.{constant_time_eq};

fn verify_cookie(key: &[Byte], payload: &[Byte], tag: &[Byte; 32]) -> Bool {
    let expected = hmac_sha256(key, payload);
    constant_time_eq(&expected, tag)    // ⚠ NON `expected == *tag`
}
```

### Esempio — verifica di un tag AEAD (già gestito) {#example-verifying-an-aead-tag-done-for-you}

Le API AEAD di alto livello (`Aes128Gcm.decrypt`,
`ChaCha20Poly1305.decrypt`) utilizzano già `constant_time_eq`
internamente. Devi chiamarla solo se stai lavorando al di sotto dello
strato AEAD.

### Algoritmo — perché `diff == 0` è sicuro {#algorithm-why-diff-0-is-safe}

Il controllo `diff == 0` alla fine produce un Bool da un intero a 32
bit. Sulla maggior parte delle architetture CPU, `CMP` + `SETE` lo compilano in
una singola istruzione senza diramazioni. Sulle architetture in cui
il compilatore potrebbe inserire un salto condizionale, l'attributo
`@verify(constant_time)` fa sì che il codegen effettui il lowering verso
manipolazioni di bit (`diff |= (diff >> 16); diff |= (diff >> 8); …`)
per rimanere privo di diramazioni.

---

## Azzeramento — cancellazione dei segreti dalla memoria {#zeroise-clearing-secrets-from-memory}

### Il problema {#the-problem-1}

Quando un valore che trasporta un segreto (una chiave privata, una chiave di sessione, una
password) esce dallo scope, i byte restano in memoria finché
qualcos'altro non li sovrascrive. La memoria paginata può raggiungere il disco tramite
swap; i core dump possono catturarla; un attaccante post-mortem (analisi forense
di un dispositivo sequestrato) può recuperarli.

Un ingenuo `buf = [0; 32]` non aiuta — un compilatore ottimizzante intelligente
vede che `buf` non viene mai più letto ed elimina completamente la cancellazione
come «dead store elimination» (eliminazione delle scritture morte). Questo problema ha colpito il codice crittografico in
ogni linguaggio — OpenSSL ha dovuto introdurre `OPENSSL_cleanse`,
libsodium ha `sodium_memzero`, Rust ha il crate `zeroize`.

### La soluzione {#the-fix-1}

Una funzione `zeroize` che:

1. Scrive zeri in memoria.
2. Ha un effetto collaterale visibile al compilatore che impedisce la DSE.
3. Idealmente utilizza una syscall specifica della piattaforma (`explicit_bzero`,
   `memset_s`, `SecureZeroMemory`) quando disponibile.

### API — `core.subtle.zeroize` {#api-core-subtle-zeroize}

`core.subtle.zeroize` passa attraverso l'intrinseco del compilatore `secure_zero`,
che effettua il lowering a una `memset` volatile LLVM (`llvm.memset.p0.i64(..., i1 true)`).
Poiché la scrittura è volatile, i passaggi di ottimizzazione, inclusi l'eliminazione degli store morti
e `MemCpyOpt`, la preservano da `-O0` fino a `-O3` e con LTO.

```verum
mount core.subtle.zeroize.{secure_zero, secure_zero_text, secure_zero_bytes};

/// Azzera una slice di byte tramite memset volatile. Le slice vuote sono una no-op.
public fn secure_zero(slice: &mut [Byte]);

/// Sostituisce ogni byte in `text` con NUL preservando la lunghezza in byte.
/// Lo storage di proprietà viene cancellato con scritture volatili; lo storage condiviso
/// o basato su letterali viene sostituito con un nuovo buffer riempito di zeri.
public fn secure_zero_text(text: &mut Text);

/// Azzera `n` byte presso `ptr` tramite memset volatile.
/// Sicurezza: `ptr` deve essere non nullo e puntare a una regione scrivibile, acceduta
/// in modo esclusivo, di almeno `n` byte.
public unsafe fn secure_zero_bytes(ptr: &mut Byte, n: USize);
```

### Esempio rapido — cancellazione di un buffer temporaneo di chiave {#quick-example-wiping-a-temporary-key-buffer}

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

Invarianti chiave e insidie:

- **Non libera la memoria.** `secure_zero` sovrascrive i byte sul posto e non
  dealloca il contenitore. Esegui il drop o dealloca il valore dopo l'azzeramento.
- **Copre solo il buffer fornito.** Le copie create prima di chiamare
  `secure_zero` o `secure_zero_text` conservano i propri byte originali.
- **Sovrascrittura a tempo costante.** Ogni byte della slice viene scritto senza
  diramazioni dipendenti dai dati.

### Buone pratiche — difesa in profondità {#best-practices-defence-in-depth}

- **Segreti a vita breve.** Mantieni le chiavi nello scope per il minor tempo
  possibile. Caricale dal keystore immediatamente prima dell'uso e azzerale
  subito dopo.
- **Nessuna stampa di debug.** Rifiuta l'implementazione di formattazione `Debug` per i tipi segreti. Un
  futuro attributo `@opaque_debug` imporrà questo vincolo staticamente.
- **Keystore hardware.** Per le chiavi a lungo termine, il luogo ideale è
  non essere affatto nella memoria del processo — modulo di sicurezza hardware (HSM),
  KMS di piattaforma o un blob sigillato tramite TPM decifrato solo all'uso.
- **Evita insidie di Drop durante il panic.** Un panic durante il drop può impedire
  l'esecuzione dell'azzeramento. Preferisci pattern [`ScopeGuard`](/it/docs/stdlib/runtime)
  che azzerano all'uscita dallo scope in ogni circostanza.

---

## Relazione con altri moduli {#relationship-to-other-modules}

- [`mac/hmac`](/it/docs/stdlib/mac) — la famiglia HMAC-SHA-2.
  Verifica sempre i tag con `constant_time_eq`.
- [`aead`](/it/docs/stdlib/security/aead) — la decifratura AEAD utilizza già
  `constant_time_eq` internamente.
- [`random`](/it/docs/stdlib/random) — generatori casuali crittograficamente sicuri e
  deterministici (`core.random.secure` /
  `core.random.deterministic`).

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/subtle/mod.vr` | Modulo ombrello che riesporta `constant_time` e `zeroize` |
| `core/subtle/constant_time.vr` | Uguaglianza sicura rispetto ai tempi (`constant_time_eq`) e confronto a tre vie (`constant_time_compare`) |
| `core/subtle/zeroize.vr` | Cancellazione volatile della memoria (`secure_zero`, `secure_zero_text`, `secure_zero_bytes`) |

## Riferimenti {#references}

- [Articolo sugli attacchi cache-timing di Bernstein](http://cr.yp.to/antiforgery/cachetiming-20050414.pdf) — il canonico attacco cache-timing su AES
- [Principi di progettazione di `libsodium`](https://libsodium.gitbook.io/doc/)
- [Crate Rust `subtle`](https://docs.rs/subtle/) — primitive analoghe a tempo costante per l'ecosistema Rust
