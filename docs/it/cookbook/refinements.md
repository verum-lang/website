---
title: Pattern di raffinamento che userai davvero
description: Modellazione del dominio con i tipi di raffinamento — gli idiomi più comuni e i relativi compromessi.
locale: "it"
canonicalId: "cookbook/refinements"
canonicalSha256: "b2c5f61abf7c5ecb"
slug: "/it/docs/cookbook/refinements"
---

# Pattern di raffinamento {#refinement-patterns}

I tipi di raffinamento associano un predicato a un tipo: ogni valore del
raffinamento deve soddisfare il predicato. Il motore di verifica formale
lo controlla a tempo di compilazione; non vi è alcun costo a runtime a meno
che il raffinamento non venga validato a un confine dinamico
(deserializzazione, FFI).

Per la grammatica e i dettagli formali, vedi
[language/refinement-types](/it/docs/language/refinement-types). Questa
pagina è il catalogo delle ricette.

## Avvio rapido {#quick-start}

Definisci alias di dominio delimitati (`Port`, `Percentage`) e un predicato di
parametro raffinato verificato direttamente dal sistema dei tipi:

```verum
type Port is Int { 1 <= self && self <= 65535 };
type Percentage is Float { 0.0 <= self && self <= 100.0 };

fn double_pos(n: Int { self > 0 }) -> Int {
    n * 2
}

fn main() {
    let port: Port = 8080;
    let pct: Percentage = 99.5;
    let doubled = double_pos(21);
    assert_eq(port, 8080);
    assert(pct > 99.0);
    assert_eq(doubled, 42);
    print(f"refinements ok: port={port}, doubled={doubled}");
}
```

## Scegliere la forma di raffinamento {#choosing-a-refinement-form}

| Forma | Sintassi | Ambito | Ideale per |
|---|---|---|---|
| Raffinamento di tipo inline | `Int { self > 0 }` | Singolo valore o alias | Scalari di dominio riutilizzabili (`Port`, `Percentage`, `NonEmpty<T>`) |
| Clausola `where` sull'intero record | `type R is { ... } where self.head < self.capacity;` | Invariante tra campi | Struct i cui campi si vincolano a vicenda (ring buffer, intervalli) |
| Clausola `requires` di funzione | `fn f(a: Int, b: Int) where requires b != 0` | Precondizione tra parametri | Relazioni tra due o più argomenti |
| Clausola `ensures` di funzione | `where ensures result >= lo && result <= hi` | Postcondizione su `result` | Garantire proprietà sull'output per i chiamanti a valle |
| Parametro dipendente `meta` | `type ExactLen<T, N: meta Int> is List<T> { self.len() == N };` | Parametro di dimensione a tempo di compilazione | Limiti parametrici di lunghezza/dimensione senza array fissi |

## Limiti numerici {#numeric-bounds}

```verum
type Positive<T: Numeric + Zero + Ord> is T { self > T.zero() };
type NonZero<T: Numeric + Zero + Eq>   is T { self != T.zero() };
type NonNeg<T: Numeric + Zero + Ord>   is T { self >= T.zero() };
type Negative<T: Numeric + Zero + Ord> is T { self < T.zero() };

type Percentage            is Float { 0.0 <= self && self <= 100.0 };
type UnitInterval          is Float { 0.0 <= self && self <= 1.0 };
type Probability           is UnitInterval;
type Octet                 is Int   { 0 <= self && self <= 255 };
type Port                  is Int   { 1 <= self && self <= 65535 };
type HttpStatus            is Int   { 100 <= self && self <= 599 };
type UnixTimestamp         is Int   { 0 <= self && self <= 253_402_300_799 };
```

L'aritmetica preserva i raffinamenti laddove il motore di verifica riesce
a dimostrarlo:

```verum
fn double(p: Positive<Int>) -> Positive<Int> {
    p * 2                                // ancora positivo; il compilatore verifica
}
```

Per le operazioni che non preservano in modo ovvio il predicato, il
compilatore chiede una prova — di solito `@verify(formal)` oppure un
`ensures` esplicito.

## Collezioni indicizzate per lunghezza {#length-indexed-collections}

```verum
type NonEmpty<T>              is List<T> { self.len() > 0 };
type AtLeast<T, N: meta Int>  is List<T> { self.len() >= N };
type AtMost<T, N: meta Int>   is List<T> { self.len() <= N };
type ExactLen<T, N: meta Int> is List<T> { self.len() == N };

fn first<T: Copy>(xs: &NonEmpty<T>) -> T {
    xs[0]                                // indicizzazione sicura — il raffinamento lo dimostra
}

fn average(xs: &NonEmpty<Float>) -> Float {
    let total: Float = xs.sum();
    total / (xs.len() as Float)          // divisione sicura — len > 0
}
```

### Vettori indicizzati per lunghezza {#length-indexed-vectors}

Per vettori di dimensione statica, usa un tipo array e non una lista raffinata:

```verum
type Vec3 is [Float; 3];

fn dot(a: &Vec3, b: &Vec3) -> Float {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]   // nessun controllo di lunghezza
}
```

`[Float; 3]` è un tipo distinto da `List<Float>`; la lunghezza si trova
nel tipo, non in un predicato.

## Invarianti strutturali {#structural-invariants}

```verum
type Sorted<T: Ord> is List<T> { self.is_sorted() };
type Unique<T: Eq>  is List<T> {
    forall i in 0..self.len(), j in (i + 1)..self.len(). self[i] != self[j]
};
type Palindrome     is Text { self == self.reverse() };
type UpperCase      is Text { self == self.to_upper() };
type NoWhitespace   is Text { !self.chars().any(|c| c.is_whitespace()) };
type AsciiOnly      is Text { self.is_ascii() };
```

I predicati espressi tramite funzioni definite dall'utente anziché
mediante aritmetica incorporata o quantificatori limitati richiedono la
riflessione; vedi
[verification/refinement-reflection](/it/docs/verification/refinement-reflection).

## Testo validato tramite pattern {#pattern-validated-text}

Per invarianti su lunghezza e classi di caratteri, raffina `Text`
direttamente con predicati decidibili:

```verum
type NonEmptyText is Text { self.len() > 0 };
type AsciiToken   is Text {
    self.len() > 0 && self.is_ascii() && !self.chars().any(|c| c.is_whitespace())
};
type Hex64        is Text {
    self.len() == 16 && self.chars().all(|c| c.is_ascii_hexdigit())
};
```

Per formati completi espressi tramite espressioni regolari (email, slug,
UUID), **non** chiamare `self.matches(...)` in un predicato di raffinamento:
`Text.matches` itera sulle occorrenze letterali di sottostringhe invece di
valutare un'espressione regolare, e il controllo dei raffinamenti a tempo
di compilazione non scarica chiamate regex arbitrarie a runtime. Valida
questi formati una sola volta al confine del sistema con
`core.text.regex.Regex.new` e racchiudi il valore validato in un newtype
nominale:

```verum
mount core.text.regex.{Regex};

type Email is (Text);

fn parse_email(raw: Text) -> Maybe<Email> {
    let pattern = Regex.new("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").unwrap();
    if pattern.is_match(raw.clone()) {
        Maybe.Some(Email(raw))
    } else {
        Maybe.None
    }
}
```

Vedi [cookbook/regex](/it/docs/cookbook/regex) e
[cookbook/validation](/it/docs/cookbook/validation) per i pattern completi
di validazione ai confini.

## Raffinamenti tra parametri {#cross-parameter-refinements}

Quando un parametro ne vincola un altro:

```verum
fn clamp(lo: Int, hi: Int { self >= lo }, x: Int) -> Int { self >= lo && self <= hi } {
    if x < lo { lo }
    else if x > hi { hi }
    else { x }
}
```

`hi: Int { self >= lo }` stabilisce che «`hi` non deve essere minore di
`lo`». Il raffinamento sul tipo di ritorno corrisponde al risultato
limitato nell'intervallo.

Per vincoli complessi tra più parametri, usa `requires`:

```verum
fn slice_range(s: &Text, start: Int, len: Int) -> Text
    requires 0 <= start
    requires 0 <= len
    requires start + len <= s.len()
{
    s.substring(start, start + len)
}
```

L'obbligo di verifica in ogni punto di chiamata è
`0 <= start && 0 <= len && start + len <= s.len()`; se una qualsiasi
clausola non è soddisfatta, la compilazione rifiuta la chiamata.

## Invarianti a livello di record {#record-level-invariants}

Un raffinamento su un tipo record vincola l'intero valore, legando i campi
tra loro:

```verum
type BankAccount is {
    balance:        Float { self >= 0.0 },
    account_number: Text  { self.len() == 10 },
    owner:          Text  { self.len() > 0 },
    last_activity:  Maybe<Instant>,
}
where self.balance == 0.0 || self.last_activity.is_some();
```

La clausola `where` finale è un predicato sull'intero record: «ogni volta
che `balance` è diverso da zero, deve essere registrato un timestamp
`last_activity`» — il genere di invariante che può essere espresso solo
trasversalmente su più campi.

### Raffinamenti su tuple {#tuple-refinements}

```verum
type TimeRange is (Instant, Instant) { self.0 <= self.1 };

fn duration(r: TimeRange) -> Duration {
    r.1 - r.0                            // non negativo per raffinamento
}
```

## Invarianti che sopravvivono alle operazioni {#invariants-that-survive-operations}

Usa le clausole `ensures` sulle funzioni mutanti per preservare i
raffinamenti:

```verum
fn insert_sorted<T: Ord>(xs: &mut Sorted<T>, x: T)
    ensures xs.is_sorted()
    ensures xs.len() == old(xs.len()) + 1
{
    let pos = xs.partition_point(|y| *y < x);
    xs.insert(pos, x);
}
```

Il motore di verifica formale scarica le postcondizioni: l'inserimento
in corrispondenza di `partition_point` preserva l'ordinamento e la
lunghezza aumenta di 1.

### Osservazione in sola lettura {#read-only-observation}

I metodi che si limitano a *osservare* un valore raffinato non hanno
alcun costo aggiuntivo:

```verum
implement<T: Ord> Sorted<T> {
    fn max(&self) -> Maybe<T>
        requires self.len() > 0
    {
        self.last()                      // l'ultimo elemento è il massimo (ordinato)
    }
}
```

## Raffinamento sui risultati delle funzioni {#refinement-on-function-results}

Etichetta il tipo di ritorno:

```verum
fn abs(x: Int) -> Int { self >= 0 } {
    if x < 0 { -x } else { x }
}

fn is_valid(u: &User) -> Bool {
    u.email.is_some() && u.age >= 0
}

fn validate(u: &User) -> Bool { self implies u.email.is_some() } {
    is_valid(u)
}
```

Il raffinamento `{ self implies u.email.is_some() }` su un valore di
ritorno `Bool` afferma: «se il risultato è vero, vale `u.email.is_some()`».
È utile per i *predicati raffinati*, che restituiscono insieme un flag e
un invariante.

## Usare raffinamenti che il motore già comprende {#using-refinements-the-engine-already-understands}

A volte il predicato ricade direttamente nelle teorie decidibili
integrate — aritmetica, operazioni bit-a-bit, indicizzazione, quantificatori
limitati — e non richiede alcuna riflessione:

```verum
type NonNegative is Float { self >= 0.0 };               // aritmetica decidibile
type Bounded     is Int   { 0 <= self && self <= 100 };  // aritmetica decidibile
type Power2      is Int   { self > 0 && (self & (self - 1)) == 0 }; // bit-a-bit
```

Gli helper strutturali personalizzati richiedono la riflessione — scrivi
l'helper in modo che risulti idoneo (puro, a singola espressione):

```verum
public pure fn is_sorted_asc<T: Ord>(xs: &List<T>) -> Bool {
    forall i in 0..(xs.len() - 1). xs[i] <= xs[i + 1]
}

type SortedAsc<T: Ord> is List<T> { is_sorted_asc(self) };
```

Vedi [verification/refinement-reflection](/it/docs/verification/refinement-reflection).

## Conversione e coercizione {#conversion-and-coercion}

I tipi raffinati sono **sottotipi** della propria base. L'allargamento
(widening) da un tipo raffinato al suo tipo base è automatico:

```verum
fn demote(p: Positive<Int>) -> Int {
    p                                   // allargamento automatico
}
```

Per restringere (`Int` → `Positive<Int>`), devi dimostrare il predicato:

```verum
fn try_positive(x: Int) -> Maybe<Positive<Int>> {
    if x > 0 { Maybe.Some(x) }          // la condizione del ramo dimostra self > 0
    else     { Maybe.None }
}
```

Il ramo `if x > 0` fornisce al motore di verifica il fatto di cui ha
bisogno per dimostrare che `x` soddisfa `self > 0`. Nota che i controlli
dei raffinamenti vengono applicati su parametri, valori di ritorno, campi,
binding `let`, payload delle varianti e tipi di raffinamento con nome — non
su predicati inline nudi posti all'interno di un argomento di tipo generico
(come `Result<Int { self >= 0 }, E>`). Inserisci il raffinamento in un tipo
di dominio nominato o direttamente sul tipo di ritorno.

## Insidie comuni {#pitfalls}

### Vincolare troppo è costoso {#overconstraining-is-expensive}

Una funzione che accetta `NonEmpty<T>` richiede a ogni chiamante di
dimostrare a tempo di compilazione che la lista non è vuota. Riserva i
raffinamenti agli invarianti davvero portanti.

Preferisci i raffinamenti quando:
- L'invariante è una precondizione per la sicurezza (indicizzazione, divisione).
- L'invariante è essenziale per la correttezza (`balance >= 0`).
- Il confine del tipo è il punto in cui l'invariante conta.

Evita i raffinamenti quando:
- L'invariante è opportunistico (suggerimento di prestazione).
- L'invariante è facile da dimostrare localmente ma difficile globalmente.
- Il controllo ha un costo trascurabile a runtime (`if` + ritorno anticipato).

### Raffinamenti non monotoni {#non-monotone-refinements}

`Sorted<T>` è preservato da `.push` solo se il nuovo elemento è `>=`
dell'ultimo. Se aggiungi spesso elementi arbitrari, usa `List<T>` e
convertila con `.sort()` solo quando l'ordinamento è necessario.

### Raffinamenti su stato condiviso mutabile {#refinements-on-mutable-shared-state}

I raffinamenti su `&mut T` tracciano gli invarianti attraverso le
osservazioni, ma un `Shared<Mutex<T>>` che contiene un `T` raffinato
applica l'invariante solo ai confini del lock — tra l'acquisizione della
guardia tramite `lock()` e `drop(guard)`, le mutazioni intermedie possono
lasciare temporaneamente il valore interno fuori specifica. Progetta i
raffinamenti in modo che valgano nei **punti di rilascio**, non a metà
mutazione.

### Costo a tempo di compilazione {#cost-at-compile-time}

Raffinamenti pesanti aumentano i tempi di verifica. Se i tempi di build
crescono, annota i punti critici con `@verify(fast)` oppure usa
`@verify(runtime)` sui percorsi non critici.

## Vedi anche {#see-also}

- **[language/refinement-types](/it/docs/language/refinement-types)** —
  il riferimento della sintassi.
- **[verification/refinement-reflection](/it/docs/verification/refinement-reflection)** —
  quali funzioni si riflettono e che cosa diventano.
- **[language/dependent-types](/it/docs/language/dependent-types)** —
  quando un raffinamento richiede un valore nel tipo.
- **[verification/smt-routing](/it/docs/verification/smt-routing)** —
  come vengono smistati i raffinamenti complessi.
- **[tutorials/refinement-types](/it/docs/tutorials/refinement-types)** —
  un esempio svolto passo passo.
- **[tutorials/verified-data-structure](/it/docs/tutorials/verified-data-structure)** —
  raffinamenti che sopravvivono alle mutazioni.
