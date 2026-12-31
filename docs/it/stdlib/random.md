---
sidebar_position: 9
title: "random — sicuro vs deterministico"
description: "Entropia crittograficamente sicura del sistema operativo (core.random.secure) separata tramite percorso di mount dai PRNG funzionali e con stato riproducibili e dalle distribuzioni di probabilità (core.random.deterministic)."
status: partial
status_detail: "Gli helper del CSPRNG del SO (core.random.secure) e i PRNG deterministici, le distribuzioni, le permutazioni e il mescolamento (core.random.deterministic) sono coperti sotto l'interprete in core-tests/random/{secure,deterministic} e core-tests/math/random; la parità AOT nativa multipiattaforma resta tracciata."
locale: "it"
canonicalId: "stdlib/random"
canonicalSha256: "d6d69da4984687ba"
slug: "/it/docs/stdlib/random"
---

# `core.random` — Casualità crittografica e deterministica {#core-random-cryptographic-and-deterministic-randomness}

`core.random` risiede al **Ring 1.5 (byte-primitive)** e suddivide deliberatamente la casualità in due sottomoduli **senza riesportazioni alla radice**, costringendo ogni chiamante a dichiarare la propria garanzia di sicurezza alla riga `mount`:

## Scegliere un modulo di casualità {#choosing-a-randomness-module}

| Modulo | Garanzia | Ripetibile con seme | Modalità di guasto | Da usare per |
| --- | --- | --- | --- | --- |
| `core.random.secure` | Imprevedibile per un avversario che osservi un numero arbitrario di output precedenti (CSPRNG del SO). | No | Fail-closed: il processo termina se l'entropia del SO fallisce (non ripiega mai su un PRNG). | Chiavi, nonce, IV, salt, token di sessione, blinding per key-share, token di reset password. |
| `core.random.deterministic` | Riproduzione esatta del flusso da un seme `UInt64` esplicito; chiavi funzionali suddivisibili per task paralleli. | Sì | Calcolo puro (asserzioni su parametri di distribuzione non validi). | Simulazioni Monte Carlo, test basati su proprietà, giochi, shuffle, campionamento numerico riproducibile. |

:::warning{title="La regola di scelta"}
Se un avversario non deve prevedere l'output, usa `core.random.secure`. Se un'esecuzione deve essere riproducibile da un seme, usa `core.random.deterministic`. Osservare anche solo una manciata di output di `XorShift128` o `PCG` ne espone lo stato interno — non usare mai `core.random.deterministic` per chiavi, nonce, salt o token.
:::

## Avvio rapido {#quick-start}

Estrai interi imprevedibili dal CSPRNG del SO tramite `core.random.secure` e costruisci flussi riproducibili con seme o sottoflussi PCG indipendenti tramite `core.random.deterministic`:

```verum
mount core.random.secure.secure_range;
mount core.random.deterministic.{RandomKey, Rng, PCG};

fn main() {
    // Unpredictable draw from the OS CSPRNG (for tokens, nonces, salts)
    let token_slot = secure_range(1000_u64);
    assert(token_slot < 1000_u64);

    // Reproducible seeded stream via Rng (splits an internal RandomKey)
    let mut r1 = Rng.new(42_u64);
    let mut r2 = Rng.new(42_u64);
    assert_eq(r1.uniform_int(1000_u64), r2.uniform_int(1000_u64));

    // Splittable functional keys + independent PCG streams from one seed
    let (k1, k2) = RandomKey.new(7_u64).split();
    let mut s1 = PCG.new(7_u64, 1_u64);
    let mut s2 = PCG.new(7_u64, 2_u64);
    assert(s1.next_u64() != s2.next_u64());
    let _ = (k1, k2);
}
```

## `core.random.secure` — CSPRNG del sistema operativo {#core-random-secure-operating-system-csprng}

`core.random.secure` riempie i buffer di byte direttamente dal CSPRNG della piattaforma tramite `@intrinsic("random_u64")` (e le operazioni VBC di runtime `RandomU64` / `RandomFloat`):

- **Linux:** syscall diretta `getrandom(2)` con retry su `EINTR` (nessuna libc).
- **macOS:** `getentropy(3)` tramite `libSystem`.
- **Windows:** `BCryptGenRandom` (interprete) / `ProcessPrng` (AOT nativo).
- **Target non supportati:** interruzione immediata del processo (nessun ripiego con seme basato su orologio o in userland).

Il codice di runtime a basso livello che necessita di un'estrazione fallibile su slice di byte usa `core.sys.common.random_bytes(buf: &mut [Byte]) -> Result<(), OSError>`.

### Riferimento API sicura {#secure-api-reference}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `fill_secure` | `fn fill_secure(buf: &mut List<Byte>)` | Sovrascrive tutti i `buf.len()` byte sul posto con nuovi byte dal CSPRNG del SO. Le liste di lunghezza zero sono no-op (usare `List.from_elem(0_u8, n)`, non soltanto `List.with_capacity(n)`). |
| `fill_secure_array` | `fn fill_secure_array<const N: Int>(buf: &mut [Byte; N])` | Sovrascrive un array di byte a dimensione fissa allocato sullo stack con `buf.len()` byte dal CSPRNG. |
| `fill_secure_slice` | `fn fill_secure_slice(buf: &mut [Byte])` | Sovrascrive sul posto qualsiasi slice (o sotto-slice) mutabile di byte con nuovi byte dal CSPRNG del SO. |
| `secure_random_bytes` | `fn secure_random_bytes(n: Int) -> List<Byte>` | Alloca e restituisce una nuova `List<Byte>` di `n` byte dal CSPRNG (restituisce una `List` vuota quando `n <= 0`). |
| `secure_u64` / `secure_u32` | `fn secure_u64() -> UInt64` / `fn secure_u32() -> UInt32` | Estrae un singolo intero senza segno crittograficamente sicuro dal CSPRNG del SO. |
| `secure_range` | `fn secure_range(bound: UInt64) -> UInt64` | Estrae un intero crittograficamente sicuro senza distorsioni in modo uniforme in `[0, bound)` mediante rejection sampling (restituisce `0_u64` se `bound <= 1_u64`). |

Le API crittografiche di alto livello (`X25519.generate_secret_key()`, `ml_kem_keygen`, `ml_dsa_sign`) attingono internamente dal CSPRNG; chiamare direttamente `core.random.secure` quando si costruiscono nonce, salt o token personalizzati:

```verum
mount core.collections.List;
mount core.random.secure.{fill_secure, fill_secure_array, secure_random_bytes};

fn mint_aead_nonce() -> [Byte; 12] {
    let mut nonce: [Byte; 12] = [0_u8; 12];
    fill_secure_array<12>(&mut nonce);
    nonce
}

fn mint_session_material() -> (List<Byte>, List<Byte>) {
    let mut key_buf: List<Byte> = List.from_elem(0_u8, 32);
    fill_secure(&mut key_buf);
    let salt: List<Byte> = secure_random_bytes(16);
    (key_buf, salt)
}
```

### Garanzie di runtime, entropia hardware e codifica su filo {#runtime-hardware-entropy-and-wire-encoding-guarantees}

- **CSPRNG del SO supportati dall'hardware:** i CSPRNG della piattaforma si reinizializzano da sorgenti di entropia hardware (RDRAND su x86, istruzioni di entropia ARM e pool di interrupt del SO) e soddisfano i requisiti NIST SP 800-90B.
- **Estrazioni uniformi in virgola mobile IEEE 754:** le estrazioni `RandomFloat` di runtime calcolano `(bits >> 11) * 2^-53` da 53 bit crittografici, così ogni valore diadico rappresentabile in `[0.0, 1.0)` è uniforme e l'arrotondamento non produce mai `1.0`. Le estrazioni scalate su intervallo validano i limiti numerici sia nell'interprete sia nel lowering AOT nativo.
- **Contratto fail-closed:** se non è possibile ottenere entropia dal SO, il runtime termina anziché restituire byte parziali o deboli.
- **Involucro VBC sul filo con escape `0xFF`:** `RandomU64` e `RandomFloat` vengono codificati all'interno dell'involucro di opcode esteso con escape `0xFF` preceduto da lunghezza, rifiutando byte di operando finali e opcode legacy privi di escape prima dell'esecuzione.

## `core.random.deterministic` — PRNG riproducibili e distribuzioni {#core-random-deterministic-reproducible-prngs-and-distributions}

`core.random.deterministic` è in Verum puro e supporta due stili:

1. **Chiavi funzionali suddivisibili (`RandomKey`)** — chiavi a 128 bit in stile JAX che si dividono in sottochiavi indipendenti per il campionamento parallelo deterministico senza stato mutabile condiviso.
2. **Generatori imperativi con stato (`XorShift128`, `PCG`, `Rng`)** — generatori mutabili per cicli sequenziali.

*(Internamente, `RandomKey` e `XorShift128` usano una funzione di mescolamento privata SplitMix64 per l'espansione del seme e la divisione delle chiavi; SplitMix64 è un helper interno e non un tipo pubblico.)*

### Generatori e chiavi {#generators-and-keys}

#### `RandomKey` (chiave funzionale a 128 bit) {#randomkey-functional-128-bit-key}

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `RandomKey.new` | `fn new(seed: UInt64) -> Self` | Espande un seme a 64 bit in una `RandomKey` a 128 bit. |
| `split` | `fn split(self) -> (RandomKey, RandomKey)` | Suddivide in due sottochiavi indipendenti. Dividere sempre prima di campionare; non passare mai la stessa chiave a due estrazioni. |
| `split_n` | `fn split_n(self, n: USize) -> List<RandomKey>` | Produce `n` sottochiavi indipendenti (per worker paralleli o campioni vettorizzati). |
| `fold_in` | `fn fold_in(self, data: UInt64) -> RandomKey` | Mescola deterministicamente un indice di passo o ID worker in una nuova sottochiave. |

#### `XorShift128` (XorShift128+ con stato, periodo $2^{128} - 1$) {#xorshift128-stateful-xorshift128-period-2-128-1}

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `XorShift128.new` | `fn new(seed: UInt64) -> Self` | Inizializza lo stato da un seme a 64 bit. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Prossima parola senza segno a 64 bit. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme in `[0.0, 1.0)` (53 bit). |
| `next_f32` | `fn next_f32(&mut self) -> Float32` | `Float32` uniforme in `[0.0, 1.0)` (24 bit). |
| `next_bounded` | `fn next_bounded(&mut self, bound: UInt64) -> UInt64` | Intero senza distorsioni in `[0, bound)` mediante rejection sampling (restituisce `0` se `bound == 0`). |
| `next_bool` | `fn next_bool(&mut self) -> Bool` | `Bool` uniforme dal bit più significativo. |

#### `PCG` (PCG-XSH-RR 32/64 con flussi indipendenti) {#pcg-pcg-xsh-rr-32-64-with-independent-streams}

| Metodo | Firma | Descrizione |
| --- | --- | --- |
| `PCG.new` | `fn new(seed: UInt64, stream: UInt64) -> Self` | Inizializza un flusso PCG (`inc = (stream << 1) \| 1`). ID `stream` distinti producono sequenze statisticamente indipendenti anche a parità di `seed`. |
| `next_u32` | `fn next_u32(&mut self) -> UInt32` | Prossimo output permutato a 32 bit. |
| `next_u64` | `fn next_u64(&mut self) -> UInt64` | Parola a 64 bit assemblata da due estrazioni `next_u32()`. |
| `next_f64` | `fn next_f64(&mut self) -> Float` | `Float` uniforme in `[0.0, 1.0)`. |

#### `Rng` (wrapper imperativo su `RandomKey`) {#rng-imperative-wrapper-over-randomkey}

`Rng` avvolge una `RandomKey` e la suddivide automaticamente a ogni estrazione:

- Costruttori: `Rng.new(seed: UInt64) -> Self`, `Rng.from_key(key: RandomKey) -> Self`, `next_key(&mut self) -> RandomKey`.
- Metodi di campionamento: `uniform_01(&mut self) -> Float`, `uniform(&mut self, low: Float, high: Float) -> Float`, `normal_01(&mut self) -> Float`, `normal(&mut self, mean: Float, std: Float) -> Float`, `exponential(&mut self, rate: Float) -> Float`, `bernoulli(&mut self, p: Float) -> Bool`, `uniform_int(&mut self, bound: UInt64) -> UInt64`, `permutation(&mut self, n: USize) -> List<USize>`, `shuffle<T: Copy>(&mut self, v: &mut List<T>)`.

### Distribuzioni di probabilità {#probability-distributions}

Tutti i 17 campionatori funzionali di distribuzione consumano una `RandomKey`:

| Funzione | Firma | Distribuzione e note |
| --- | --- | --- |
| `uniform_01` | `fn uniform_01(key: RandomKey) -> Float` | Uniforme continua su `[0.0, 1.0)`. |
| `uniform` | `fn uniform(key: RandomKey, low: Float, high: Float) -> Float` | Uniforme continua su `[low, high)`. |
| `uniform_int` | `fn uniform_int(key: RandomKey, bound: UInt64) -> UInt64` | Uniforme discreta su `[0, bound)` tramite rejection sampling. |
| `uniform_int_range` | `fn uniform_int_range(key: RandomKey, low: Int, high: Int) -> Int` | Uniforme discreta su `[low, high)`. |
| `normal_01` | `fn normal_01(key: RandomKey) -> Float` | Normale standard $\mathcal{N}(0, 1)$ tramite trasformazione di Box-Muller. |
| `normal` | `fn normal(key: RandomKey, mean: Float, std: Float) -> Float` | Normale $\mathcal{N}(\text{mean}, \text{std}^2)$. |
| `truncated_normal` | `fn truncated_normal(key: RandomKey, mean: Float, std: Float, low: Float, high: Float, max_attempts: USize) -> Float` | Normale su `[low, high]` tramite rejection sampling; limita l'estrazione finale dopo `max_attempts`. |
| `exponential` | `fn exponential(key: RandomKey, rate: Float) -> Float` | Esponenziale con tasso $\lambda$ (media $1/\lambda$). |
| `bernoulli` | `fn bernoulli(key: RandomKey, p: Float) -> Bool` | Singola prova che restituisce `true` con probabilità `p`. |
| `bernoulli_vec` | `fn bernoulli_vec(key: RandomKey, n: USize, p: Float) -> List<Bool>` | `n` prove di Bernoulli indipendenti. |
| `geometric` | `fn geometric(key: RandomKey, p: Float) -> UInt64` | Fallimenti prima del primo successo; asserisce `0.0 < p && p <= 1.0` (restituisce `0` quando `p == 1.0`). |
| `poisson` | `fn poisson(key: RandomKey, lambda: Float) -> UInt64` | Poisson($\lambda$); algoritmo di Knuth per $\lambda < 30$, rejection normale per $\lambda \ge 30$; asserisce `lambda >= 0.0`. |
| `gamma_sample` | `fn gamma_sample(key: RandomKey, shape: Float, rate: Float) -> Float` | Gamma($\alpha, \beta$) tramite Ahrens-Dieter ($\alpha < 1$) e Marsaglia-Tsang ($\alpha \ge 1$); asserisce `shape > 0.0 && rate > 0.0`. Chiamata `gamma_sample` per evitare collisioni con `core.math.special.gamma`. |
| `beta_sample` | `fn beta_sample(key: RandomKey, alpha: Float, beta_param: Float) -> Float` | Beta($\alpha, \beta$) su `[0, 1]` da due campioni gamma indipendenti. |
| `chi_squared` | `fn chi_squared(key: RandomKey, k: Float) -> Float` | $\chi^2(k)$ tramite `gamma_sample(key, k / 2.0, 0.5)`. |
| `student_t` | `fn student_t(key: RandomKey, nu: Float) -> Float` | $t$ di Student con $\nu$ gradi di libertà. |
| `cauchy` | `fn cauchy(key: RandomKey, location: Float, scale: Float) -> Float` | Cauchy($x_0, \gamma$) tramite CDF inversa. |

### Mescolamento, permutazioni e campionamento {#shuffling-permutations-and-sampling}

| Funzione | Firma | Comportamento |
| --- | --- | --- |
| `permutation` | `fn permutation(key: RandomKey, n: USize) -> List<USize>` | Permutazione uniforme di Fisher-Yates di `0..n`. |
| `shuffle_vec` | `fn shuffle_vec<T: Copy>(key: RandomKey, v: &mut List<T>)` | Mescolamento Fisher-Yates sul posto. |
| `choice` | `fn choice<T: Copy>(key: RandomKey, v: &List<T>) -> T` | Singolo elemento uniforme da `v`. |
| `choice_with_replacement` | `fn choice_with_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` campioni indipendenti con reinserimento. |
| `choice_without_replacement` | `fn choice_without_replacement<T: Copy>(key: RandomKey, v: &List<T>, n: USize) -> List<T>` | `n` campioni distinti tramite `permutation`; asserisce `n <= v.len()`. |

### Esempio Monte Carlo riproducibile {#reproducible-monte-carlo-example}

L'uso di `RandomKey.fold_in` assegna a ciascuna prova una sottochiave indipendente indipendentemente dall'ordine di esecuzione o dal parallelismo:

```verum
mount core.random.deterministic.{RandomKey, normal, uniform_01};

fn estimate_pi(seed: UInt64, trials: Int) -> Float {
    let base = RandomKey.new(seed);
    let mut inside = 0;
    let mut i = 0;
    while i < trials {
        let trial_key = base.fold_in(i as UInt64);
        let (kx, ky) = trial_key.split();
        let x = uniform_01(kx);
        let y = uniform_01(ky);
        if x * x + y * y <= 1.0 {
            inside = inside + 1;
        }
        i = i + 1;
    }
    4.0 * (inside as Float) / (trials as Float)
}

fn main() {
    let a = estimate_pi(42_u64, 10_000);
    let b = estimate_pi(42_u64, 10_000);
    assert_eq(a, b);  // identico bit per bit tra esecuzioni

    let (k1, k2) = RandomKey.new(7_u64).split();
    let sample_1 = normal(k1, 100.0, 15.0);
    let sample_2 = normal(k2, 100.0, 15.0);
    assert(sample_1 != sample_2);
}
```

:::caution{title="Non riutilizzare mai una RandomKey"}
I valori `RandomKey` sono semi deterministici, non cursori mutabili. Passare la stessa chiave a due estrazioni (`uniform_01(key)` e `uniform_01(key)`) produce numeri identici; derivare sempre nuove sottochiavi con `split()`, `split_n(n)` o `fold_in(tag)`.
:::

### `PCG` multi-stream imperativo e mescolamento con `Rng` {#imperative-multi-stream-pcg-and-rng-shuffling}

Quando si scrivono cicli sequenziali o flussi worker indipendenti, usare `PCG` con ID `stream` distinti oppure `Rng` per gestire automaticamente la suddivisione delle chiavi:

```verum
mount core.random.deterministic.{PCG, Rng, choice_without_replacement, RandomKey};

fn imperative_sampling() {
    // Due flussi PCG indipendenti dallo stesso seme.
    let mut stream_a = PCG.new(12345_u64, 1_u64);
    let mut stream_b = PCG.new(12345_u64, 2_u64);
    assert(stream_a.next_u64() != stream_b.next_u64());

    // Rng con stato suddivide automaticamente la propria RandomKey interna a ogni estrazione.
    let mut rng = Rng.new(99_u64);
    let mut deck: List<Int> = [1, 2, 3, 4, 5, 6];
    rng.shuffle(&mut deck);

    let hand = choice_without_replacement(RandomKey.new(99_u64), &deck, 3);
    assert_eq(hand.len(), 3);
}
```

## Stato {#status}

| File | Stato | Note |
| --- | --- | --- |
| `secure.vr` | **partial** | [core-tests/random/secure](https://github.com/verum-lang/verum/tree/main/core-tests/random/secure) — copre `fill_secure`, `fill_secure_array`, `fill_secure_slice`, `secure_random_bytes`, `secure_u64`, `secure_u32` e `secure_range` senza distorsioni sotto l'interprete. |
| `deterministic.vr` | **partial** | [core-tests/random/deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/random/deterministic) e [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — copre `RandomKey`, `XorShift128`, `PCG` multi-stream, `Rng`, tutti i campionatori di distribuzione, le permutazioni, il mescolamento e il campionamento sotto l'interprete. |

## Vedere anche {#see-also}

- [`core.id`](/it/docs/stdlib/id) — generatori di identificatori UUID, ULID, NanoID e Snowflake.
- [`core.subtle`](/it/docs/stdlib/subtle) — confronto a tempo costante e azzeramento dei segreti.
- [`core.hash`](/it/docs/stdlib/hash) — digest crittografici e non crittografici.
- [`core.math`](/it/docs/stdlib/math) — funzioni elementari, costanti e campionamento di tensori.
