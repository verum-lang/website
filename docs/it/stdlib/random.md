---
sidebar_position: 9
title: "random — sicuro vs deterministico"
description: "Due tipi di casualità sotto un unico nome, affinché la scelta venga fatta una volta sola, deliberatamente, alla riga mount."
status: partial
locale: "it"
canonicalId: "stdlib/random"
canonicalSha256: "5f83fa07291c77af"
slug: "/it/docs/stdlib/random"
---

# `core.random` — Casualità, suddivisa per la garanzia che offre {#core-random-randomness-split-by-the-guarantee-it-carries}

Qui convivono due tipi di casualità, e scegliere quello sbagliato è un
fallimento silenzioso e totale: l'output appare ugualmente casuale sia in un
test sia in un debugger. Siedono fianco a fianco, sotto un unico nome, affinché
la scelta venga fatta una volta sola, deliberatamente, alla riga `mount`.

| modulo | garanzia | usa per |
|---|---|---|
| `core.random.secure` | imprevedibile per un avversario che abbia osservato qualsiasi quantità di output precedente | ogni estrazione contenente segreti: chiavi, nonce, IV, salt, token di sessione, blinding per key-share, token di reset |
| `core.random.deterministic` | un seme riproduce esattamente l'intero flusso | Monte Carlo, simulazioni, test basati su proprietà, shuffle, inizializzazione di tensori |

## La regola di scelta {#the-choice-rule}

Se un avversario non deve poter prevedere il valore, usa `secure`. Se
un'esecuzione deve essere ripetibile a partire da un seme, usa
`deterministic`. Nulla ha bisogno di entrambi — un'estrazione che deve essere
imprevedibile non può mai essere riproducibile.

La velocità non è una ragione per ricorrere a `deterministic`: il CSPRNG
della piattaforma costa una singola syscall ammortizzata su un buffer, e ogni
protocollo reale estrae molta meno casualità di quanta ne sottoponga a hash.

Osservare alcuni output di `deterministic` (PCG, XorShift128+, SplitMix64) ne
rivela lo stato interno, ed è ciò che lo rende inutilizzabile per qualsiasi
segreto — ed esattamente ciò che lo rende utile per una simulazione
riproducibile.

## `core.random.secure` {#core-random-secure}

`core.random.secure` attinge dal CSPRNG del sistema operativo tramite le
operazioni casuali VBC (bytecode Verum) del runtime (`RandomU64`, esposta via
`@intrinsic("random_u64")`, e `RandomFloat`). Sia l'interpretazione di Livello 0
sia l'AOT di Livello 1 abbassano queste estrazioni attraverso un'unica autorità
CSPRNG del SO controllata:

- **Linux** → syscall diretta `getrandom(2)` con ripetizione su `EINTR` (senza libc).
- **macOS** → `getentropy(3)` attraverso `libSystem`.
- **Windows** → `BCryptGenRandom` (Livello 0) / `ProcessPrng` (AOT di Livello 1).
- **Altri target** → terminazione immediata del processo (nessun fallback a PRNG basato sull'orologio o in userland).

Le estrazioni in virgola mobile ricavano un `Float` IEEE 754 uniforme in
`[0.0, 1.0)` dai 53 bit più significativi di una parola crittografica a
64 bit (`(bits >> 11) * 2^-53`), così ogni valore diadico rappresentabile in
`[0.0, 1.0)` è equiprobabile e l'arrotondamento non produce mai `1.0`. Le
estrazioni `RandomFloat` scalate su un intervallo convalidano gli estremi
numerici `Float`/`Int` (rifiutando operandi non numerici con un errore di
mancata corrispondenza di tipo) e preservano la tipizzazione dei registri
floating-point sia nell'interprete sia nella codegen nativa.

Il codice di runtime e dell'allocatore a basso livello che necessita di
un'estrazione fallibile su slice di byte (come il seeding delle chiavi di
codifica dei puntatori su heap in `core.mem.init_encoding_keys`) chiama
`core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.
Su Linux emette syscall dirette `getrandom(2)`; su Windows chiama
`BCryptGenRandom`; su macOS suddivide in blocchi tramite
`core.sys.darwin.libsystem.safe_getentropy(buf, len)`, che smista tramite
`@intrinsic("sys_getentropy", buf, len)` sia a Livello 0 sia nell'AOT di
Livello 1 (validando `0 <= len <= 256` e `buf` non nullo per `len > 0`).
Nell'AOT di Livello 1, `verum_sys_getentropy` usa l'entropia del SO in base
alla tripla target (su Darwin `getentropy` + `__error`, su Linux syscall
inline diretta `SYS_GETRANDOM` con ripetizione su `-EINTR`, su Windows
`ProcessPrng` e `-ENOSYS` sui target non supportati) senza stub a riempimento
di zeri e senza libc al di fuori delle ABI documentate del SO.

Questi CSPRNG del SO si re-inizializzano dall'entropia hardware (RDRAND su
x86, `arch_get_random_*` su ARM, casualità PMU, interrupt fisici) e
soddisfano i requisiti `NIST SP 800-90B` per i generatori di bit casuali.

### Quando servono byte casuali {#when-you-need-random-bytes}

Nella maggior parte dei casi non servono direttamente — ci pensano le API
di alto livello:

- `X25519.generate_secret_key()` — utilizza il CSPRNG.
- `ml_kem_keygen(variant)` — utilizza il CSPRNG.
- `ml_dsa_sign(...)` — utilizza il CSPRNG per la firma hedged.

Quando hai bisogno direttamente di byte casuali grezzi (ad esempio per
generare un nonce per un protocollo personalizzato), usa gli helper in
`core.random.secure`:

```verum
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};
mount core.collections.{List};

fn generate_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);   // forma a dimensione fissa
    nonce
}

let mut buf: List<Byte> = List.from_elem(0_u8, 32);
fill_secure(&mut buf);                   // forma sul posto a dimensione dinamica

let salt: List<Byte> = secure_random_bytes(16); // forma di comodo con allocazione
```

Tutte e tre sono funzioni libere in `core.random.secure`. Usa
`List.from_elem(value, n)` per costruire una lista di lunghezza `n`, ed è la
lunghezza ciò che `fill_secure` riempie (legge `buf.len()`, quindi una lista
creata con `with_capacity` e lunghezza zero tornerebbe vuota).

Usa `fill_secure_array<N>` per una chiave o un nonce a dimensione fissa e
fornisci come `N` la sua lunghezza dichiarata. Usa `fill_secure` per
riempire una lista esistente, oppure `secure_random_bytes(n)` per allocare
una nuova `List<Byte>` di `n` byte casuali sicuri. Un'estrazione di entropia
dal SO fallita termina il processo prima che una qualsiasi di queste funzioni
possa restituire il controllo al chiamante. I generatori di chiavi e nonce
pubblicano pertanto il risultato solo dopo che tutte le estrazioni richieste
hanno avuto successo.

### Cosa NON usare {#what-not-to-use}

**Non** usare `core.random.deterministic` né alcun altro PRNG in userland
per scopi crittografici. Sono deterministici, riproducibili e ottimizzati per
la velocità — perfetti per simulazioni e test, fatali per la crittografia.

Regola pratica: **se l'output verrà mai usato come chiave, nonce, IV, salt o
casualità di firma**, deve provenire da `core.random.secure` (oppure da
`core.sys.common.random_bytes` per estrazioni fallibili di entropia dal SO a
basso livello).

### Il fallimento non è silenzioso {#failure-is-not-silent}

Una richiesta di casualità sicura riesce oppure arresta il processo. Non
esiste deliberatamente alcun fallback a PRNG né alcun percorso «best effort»:
un chiamante chiede casualità sicura perché da essa dipendono una chiave, un
nonce, un salt o un token di sessione, e una risposta prevedibile è peggiore
di nessuna risposta — fallisce silenziosamente, supera ogni test e viene
scoperta da un attaccante anziché da noi.

### Codifica wire del bytecode e aritmetica senza segno controllata {#bytecode-wire-encoding-and-checked-unsigned-arithmetic}

- **Busta wire con escape `0xFF`.** `RandomU64` e `RandomFloat` sono
  codificati all'interno della busta a opcode esteso con escape `0xFF` e
  prefisso di lunghezza, e il decoder rifiuta byte operando finali in
  eccesso dentro una busta. I vecchi opcode RNG nudi senza escape restano
  decodificabili solo per la migrazione e vengono rifiutati prima
  dell'esecuzione finché non vengono ricodificati.
- **Divisione e modulo senza segno controllati.** Sia nell'interprete VBC
  sia nel lowering AOT nativo, la divisione e il modulo su interi senza segno
  (`UDivI` e `UModI`) verificano i tipi degli operandi tra interi inline,
  interi boxed a 64 bit e interi a 128 bit. Mescolare un intero senza segno
  stretto a 64 bit con un operando a 128 bit estende con zeri la
  configurazione di bit a 64 bit (preservando il bit 63 invece di estendere
  il segno), gli operandi non interi sollevano un errore di mancata
  corrispondenza di tipo e un divisore zero solleva in modo pulito la
  divisione per zero.

## `core.random.deterministic` {#core-random-deterministic}

Generatori riproducibili (PCG, XorShift128+, SplitMix64) e distribuzioni di
probabilità (uniforme, normale, esponenziale), più utilità di shuffle e
permutazione. Scritti in puro Verum; un `RandomKey` rende un flusso
funzionale e parallelizzabile.

## Vedi anche {#see-also}

- [`core.subtle`](/it/docs/stdlib/subtle) — confronto a tempo costante e azzeramento
- [`core.hash`](/it/docs/stdlib/hash) — digest, raggruppati per garanzia
