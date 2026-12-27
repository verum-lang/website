---
sidebar_position: 35
title: Marcatori di coercizione
description: Come un tipo aderisce alle coercizioni cross-tipo del compilatore — e perché i contenitori non devono mai aderire.
locale: "it"
canonicalId: "language/coercion-markers"
canonicalSha256: "4f5395a365b236d0"
slug: "/it/docs/language/coercion-markers"
---

# Marcatori di coercizione {#coercion-markers}

L'unificatore di Verum **non** tira a indovinare quali dei tuoi tipi
possano sostituirne un altro. Un tipo aderisce, esplicitamente,
implementando un protocollo marcatore da `core/base/coercion.vr`. I
marcatori sono protocolli vuoti — nessun metodo, nessun costo a runtime —
in modo che la superficie di coercizione sia una **dichiarazione che puoi
leggere**, non una tabella sepolta nel compilatore.

```verum
mount core.base.coercion.{IntCoercible};

type Fd is (Int);

implement IntCoercible for Fd {}   // Fd può ora sostituire Int

fn takes_int(n: Int) -> Int { n + 1 }

takes_int(Fd(7))   // 8
```

I marcatori funzionano per i tuoi tipi, non solo per quelli della libreria
standard.

## Avvio rapido {#quick-start}

Attiva esplicitamente la coercizione verso gli interi per un nuovo tipo
personalizzato (`CustomFd`) tramite `implement IntCoercible for CustomFd {}`:

```verum
mount core.base.coercion.{IntCoercible};

type CustomFd is (Int);

implement IntCoercible for CustomFd {}

fn next_fd(n: Int) -> Int {
    n + 1
}

fn main() {
    let fd = CustomFd(7);
    assert_eq(next_fd(fd), 8);
    print(f"coercion-markers ok: next={next_fd(fd)}");
}
```

## I marcatori {#the-markers}

| Marcatore | Che cosa conferisce la sua implementazione | Per cosa implementarlo |
|-----------|--------------------------------------------|------------------------|
| `IntCoercible` | Il tipo unifica con `Int` in entrambe le direzioni. | Un newtype la cui rappresentazione a runtime **è** un intero: `FileDesc`, `Port`, `Duration` (nanosecondi), `MachPort`, `VmAddress`. |
| `SizedNumeric` | I tipi numerici dimensionati supportano la coercizione reciproca (`USize` ↔ `UInt64`, `Int32` ↔ `Int64`, `Duration` ↔ `Int64`). | Wrapper scalari numerici dimensionati come `Duration` e `Instant`. Raramente necessario nel codice utente. |
| `TensorLike` | `Float ↔ Tensor<Float>` nell'aritmetica, così `tensor + 1.0` non richiede alcun lift. | Valori a forma di tensore: `DynTensor`, `Vector`. |
| `RangeLike` | Il tipo unifica con una tupla `(start, end)`, così la notazione di slice si compone. | Tipi che presentano una forma a intervallo: `Range`, `RangeInclusive`. |
| `ArrayCoercible` | I letterali di array (`[1, 2, 3]`) unificano con il tipo nei punti d'uso. | Contenitori di sequenze: `List`, `Deque`. |
| `BytewiseFfi` | Il tipo unifica con `[Byte]` / `[UInt8]` per l'FFI. | Tipi il cui layout in memoria **è** uno specchio di byte compatto di una struct C: `Sockaddr`, `SockaddrIn`. Mai un wrapper di livello superiore come `SocketStream`. |

`ArrayCoercible` stabilisce la compatibilità dei tipi. Implementarlo non
fornisce una conversione a runtime per un contenitore né modifica
l'archiviazione di un valore esistente. La
[conversione di ritorno da array a lista](./types.md#returning-an-array-as-a-list)
supportata alloca e copia al confine di ritorno di una funzione o di una
closure. Altri punti d'uso necessitano del proprio supporto di
conversione.

Anche `Indexable` risiede in `core/base/coercion.vr`, ma è **solo un
marcatore dichiarativo** — l'unificatore non lo legge e implementarlo non
attiva alcun comportamento di coercizione del compilatore.
L'indicizzazione (`xs[i]`) funziona anche senza.

## Quando non implementare un marcatore {#when-not-to-implement}

| Scenario | Azione consigliata | Perché |
|---|---|---|
| Wrapper di dominio che deve impedire mescolamenti accidentali (`UserId` vs `OrderId`) | **Non** implementare `IntCoercible` | Preserva la distinzione a livello di tipo invece di collassare nuovamente in `Int` |
| Handle di rete o I/O di alto livello (`TcpStream`, `File`) | **Non** implementare `BytewiseFfi` | Solo gli specchi di byte compatti e piatti di struct C possono unificare con `[Byte]` |
| Contenitore generico che necessita di conversione a runtime | Implementa `From` / `Into` invece di `ArrayCoercible` | I marcatori guidano l'unificazione; non sintetizzano logica di conversione a runtime |

## La regola che conta {#the-rule-that-matters}

> Implementa un marcatore solo per un tipo che **è** la cosa con cui
> avviene la coercizione.

`IntCoercible` afferma «un valore di questo tipo può essere usato dove è
dichiarato un `Int`, e viceversa». Questo è vero per un descrittore di
file. Non è vero per un `Maybe`, una `List` o un intervallo — quelli
*contengono* cose, non sono interi.

La distinzione non è stilistica. Un marcatore su un contenitore disabilita
il controllo dei tipi per ogni valore di quel tipo, e il fallimento è
silenzioso:

```verum
// Se Maybe<T> fosse IntCoercible:
let m: Maybe<Int> = xs.first();
let z: Int = m;        // accettato — nulla converte nulla
print(z + 1);          // stampa un numero grande diverso a ogni esecuzione
```

`z` contiene la rappresentazione grezza di `Maybe`, e `z + 1` somma uno a
un puntatore. Nessun panic, nessun avviso, codice di uscita 0. Un test che
*esegue* questo codice passa; solo un test che ne verifica l'output lo
intercetta.

Lo stesso schema si applica a `let y: Int = xs;` per una lista e a un
argomento di costruttore: `Maybe.Some(xs.first())` costruisce
`Maybe<Maybe<Int>>` dove è promesso `Maybe<Int>`.

Tutti e tre vengono rifiutati dal verificatore di tipi:

```
error<E400>: Type mismatch: expected 'Int', found 'List<Int>'
error<E400>: Type mismatch: expected 'Int', found 'None(Unit) | Some(Int)'
error<E400>: Type mismatch: expected 'Int', found 'Maybe<Int>'
```

## L'indicizzazione non necessita di coercizione {#indexing-does-not-need-a-coercion}

Un errore comune è ragionare così: «`xs[i]` produce un intero
dimensionato, quindi il contenitore deve applicare una coercizione con
`Int`». Non ne consegue. Un'espressione di indicizzazione produce
l'**elemento**, e l'allargamento da elemento a `Int` — `slice[i] + 1`
dove l'elemento è un `USize` — è ciò che `IntCoercible` e `SizedNumeric`
coprono già sul tipo dell'elemento. Il contenitore non entra mai nel
confronto:

```verum
let mut xs: List<Int> = List.new();
xs.push(10); xs.push(20); xs.push(30);

let e: Int = xs[1];      // elemento, nessuna coercizione del contenitore coinvolta
let n: Int = xs.len();
for i in 0..3 { ... }    // lo stesso vale per gli intervalli
```

## Lista di controllo dei marcatori {#marker-checklist}

Prima di aggiungere `implement <Marker> for MyType {}`, rispondi a queste
domande:

1. **La rappresentazione a runtime è la stessa cosa?** Un newtype su `Int`
   è idoneo per `IntCoercible`; un record che contiene un `Int` tra altri
   campi non lo è.
2. **Il punto d'uso necessita di una conversione a runtime?** Un marcatore
   da solo non ne fornisce una. Verifica se il compilatore o un metodo
   concreto fornisce la conversione richiesta in quel punto d'uso; la
   compatibilità dei tipi non è sufficiente.
3. **Un metodo è più chiaro?** `fd.as_int()` costa una chiamata e non può
   essere applicato per errore. Preferiscilo quando la coercizione è
   comodità anziché identità.

## Vedi anche {#see-also}

- [Tipi](./types.md) — forme di dichiarazione, newtype, alias
- [Generici](./generics.md) — come unificano i parametri di tipo
- [FFI](./ffi.md) — `BytewiseFfi` e il confine del buffer di byte
