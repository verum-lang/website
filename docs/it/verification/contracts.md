---
sidebar_position: 4
title: Contratti
description: "Documentazione Verum: Contratti."
locale: "it"
canonicalId: "verification/contracts"
canonicalSha256: "a36631c539087c01"
slug: "/it/docs/verification/contracts"
---

# Contratti {#contracts}

I contratti associano precondizioni, postcondizioni e invarianti a
funzioni e cicli. Costituiscono il ponte tra «penso che questo valga»
e «il compilatore ha dimostrato che questo vale».

:::note{title="verum check non esegue il pass degli obblighi SMT"}
`verum check` esegue il type-checking e, per tutto ciò che non può
essere verificato staticamente, ricorre a un'asserzione a runtime — non
invoca il risolutore, quindi non può segnalare alcun tipo di violazione
di contratto. `verum verify` è il punto di ingresso dedicato che scarica
gli obblighi di `requires`/`ensures`/raffinamento tramite SMT e può
fallire su di essi. Se stai cercando di osservare una violazione di
contratto e `verum check` non segnala nulla, è il comportamento atteso —
usa `verum verify`.
:::

## Scegliere una forma di contratto {#choosing-a-contract-form}

| Forma | Associata a | Ideale per |
|---|---|---|
| Tipo di raffinamento (`Int { self != 0 }`) | Definizione di tipo o parametro | Invarianti che accompagnano il valore ovunque venga passato o memorizzato |
| `requires` | Firma della funzione | Precondizioni che mettono in relazione più argomenti (es. `lo <= hi`, `idx < xs.len()`) |
| `ensures` | Firma della funzione | Postcondizioni su `result` e relazioni con gli ingressi |
| `old(expr)` | All'interno di `ensures` | Mettere in relazione lo stato mutato post-esecuzione con lo stato precedente alla chiamata (es. `self.len == old(self.len) + 1`) |
| `invariant` / `decreases` | Cicli `while` / `for` e ricorsione | Proprietà induttive di ciclo e misure di terminazione ben fondate |

## Avvio rapido — superamento vs controesempio {#quick-start}

Scrivi una funzione con una precondizione e una postcondizione, poi esegui
`verum verify` affinché il risolutore SMT dimostri (o confuti) l'obbligo:

```verum
@verify(formal)
fn clamp_nonneg(x: Int, hi: Int) -> Int
    requires hi >= 0
    ensures  result >= 0 && result <= hi
{
    if x < 0 { 0 } else if x > hi { hi } else { x }
}
```

L'esecuzione di `verum verify` scarica la postcondizione su tutti gli ingressi
che soddisfano `hi >= 0`:

```bash
$ verum verify src/clamp.vr
  ✓ clamp_nonneg — 1 obligation proved (formal, 4 ms)
```

Se rompi il ramo `else if` (`if x < 0 { 0 } else { x }`), il
risolutore produce un controesempio concreto anziché un bug
silenzioso a runtime:

```bash
$ verum verify src/clamp.vr
  ✗ clamp_nonneg — postcondition `result <= hi` falsified
    counterexample: x = 1, hi = 0  →  result = 1
```

### Controllo di contratto eseguibile {#runnable-contract-check}

Esegui una funzione protetta da clausole `requires` ed `ensures` che il verificatore controlla prima dell'esecuzione:

```verum
/// Function contracts with `requires`, `ensures`, and a verified integer bound.
fn withdraw(balance: Int, amount: Int) -> Int
    requires balance >= 0 && amount >= 0 && amount <= balance
    ensures result >= 0 && result == balance - amount
{
    balance - amount
}

fn main() {
    let left = withdraw(500, 125);
    assert_eq(left, 375);
    print(f"contract verified: remaining balance = {left}");
}
```

## Sintassi delle clausole in sintesi {#clause-syntax-at-a-glance}

Verum accetta le clausole di contratto in due forme equivalenti.

**Forma nuda** — ogni parola chiave di clausola introduce uno o più
predicati separati da virgole (`requires_clause` / `ensures_clause` in
`grammar/verum.ebnf`). Ripetere la parola chiave su una propria riga è la
convenzione usata in tutta la stdlib e nelle specifiche di conformità VCS
sotto `vcs/specs/L1-core/proof/contracts/`:

```verum
fn foo(...) -> T
    requires pre1
    requires pre2
    ensures  post1
    ensures  post2
{
    body
}
```

Gli elenchi separati da virgole in una singola clausola `requires` o
`ensures` (ad es. `requires pre1, pre2` oppure `ensures post1, post2`) sono
analizzati dalla stessa regola e messi in congiunzione allo stesso modo.

**Forma `where`** — accettata per le postcondizioni (`where ensures expr`):

```verum
fn abs(x: Int) -> Int where ensures result >= 0 {
    if x >= 0 { x } else { -x }
}
```

Nota che `where requires` non viene analizzato — scrivi sempre le
precondizioni con la parola chiave nuda `requires` nella firma.

## `requires` — precondizioni {#requires-preconditions}

```verum
fn divide(a: Int, b: Int) -> Int
    requires b != 0
{
    a / b
}
```

Precondizioni multiple possono ripetere la parola chiave `requires` oppure
separare i predicati con virgole in una singola clausola `requires`:

```verum
fn middle(xs: &List<Int>, i: Int) -> Int
    requires i >= 0
    requires i < xs.len()
{
    xs[i]
}
```

Dal punto di vista semantico, le clausole `requires` vengono assunte come
ipotesi durante la verifica del corpo della funzione chiamata ed esprimono
la precondizione attesa dai chiamanti.

:::note{title="Confine attuale dell'applicazione lato chiamante"}
`verum verify` assume le clausole `requires` durante la verifica del corpo
della funzione chiamata, ma lo scarico lato chiamante delle clausole
`requires` su punti di chiamata arbitrari non è ancora imposto in modo
uniforme. Quando è richiesto un rifiuto immediato al sito di chiamata,
associa un tipo di raffinamento direttamente al parametro (come
`b: Int { self != 0 }`) oppure proteggi esplicitamente la chiamata.
:::

Le precondizioni si compongono in modo naturale con i tipi di
raffinamento. Quanto sopra è equivalente a:

```verum
fn divide(a: Int, b: Int { self != 0 }) -> Int { a / b }
```

Preferisci la forma con raffinamento quando la precondizione riguarda un
singolo parametro; preferisci la clausola `requires` quando coinvolge
più parametri o fa riferimento a uno stato esterno:

```verum
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount,
             from != to
{ ... }
```

## `ensures` — postcondizioni {#ensures-postconditions}

```verum
fn abs(x: Int) -> Int
    ensures result >= 0
    ensures result == x || result == -x
{
    if x >= 0 { x } else { -x }
}
```

Ogni clausola `ensures` accetta una o più espressioni booleane separate da
virgole; ripetere `ensures` mette in congiunzione tutte le postcondizioni.
`result` si riferisce al valore di ritorno.

## `invariant` e `decreases` dei cicli {#loop-invariant-and-decreases}

```verum
while lo < hi
    invariant 0 <= lo && hi <= xs.len()
    invariant forall i in 0..lo. xs[i] < key
    invariant forall i in hi..xs.len(). xs[i] > key
    decreases hi - lo
{
    ...
}
```

- **`invariant`** vale all'ingresso e dopo ogni iterazione.
- **`decreases`** è una misura ben fondata che decresce strettamente a
  ogni iterazione — dimostra la terminazione.

Senza un `decreases` esplicito, il compilatore prova a inferirne uno
dalla forma del ciclo (`while i < n` con `i += 1`). Quando l'inferenza
fallisce, lo specifichi tu.

## `throw` e il frame di errore {#throw-and-the-error-frame}

Una funzione con `throws(E)` si impegna su un contratto per i propri
casi di errore:

```verum
fn parse_u32(s: Text) throws(ParseError) -> Int
    ensures result >= 0
    ensures result <= U32_MAX
{
    let n: Int = s.parse_int()?;
    if n < 0 || n > U32_MAX {
        throw ParseError.OutOfRange;
    }
    n
}
```

## `forall` / `exists` nei contratti {#forall-exists-in-contracts}

I quantificatori limitati sono costrutti di prima classe:

```verum
fn all_positive(xs: &List<Int>) -> Bool
    ensures result == (forall i in 0..xs.len(). xs[i] > 0)
{
    xs.iter().all(|x| *x > 0)
}
```

I quantificatori illimitati (`forall i: Int. ...`) sono consentiti ma
possono degradare le prestazioni della prova; il risolutore avrà spesso
bisogno di trigger.

## `old()` — riferimento allo stato precedente {#old-referring-to-prior-state}

Nelle postcondizioni dei metodi che mutano lo stato, `old(self.field)`
si riferisce al valore del campo all'ingresso della chiamata:

```verum
fn push(&mut self, x: T)
    ensures self.len() == old(self.len()) + 1
    ensures self[old(self.len())] == x
{ ... }
```

## Ereditarietà dei contratti {#contract-inheritance}

Un protocollo può dichiarare contratti; le implementazioni devono
soddisfarli:

```verum
type Stack<T> is protocol {
    fn push(&mut self, x: T)
        ensures self.len() == old(self.len()) + 1;

    fn pop(&mut self) -> Maybe<T>
        ensures match result {
            Maybe.Some(_) => self.len() == old(self.len()) - 1,
            Maybe.None    => self.len() == 0 && old(self.len()) == 0,
        };
};
```

Ogni `implement Stack<T> for X` è tenuta a soddisfare i contratti; il
compilatore emette un obbligo per ciascun metodo in ciascuna
implementazione.

## I contratti come documentazione {#contracts-as-documentation}

I contratti che superano la verifica fungono anche da documentazione. Lo
strumento docgen (`verum doc`) li estrae nel riferimento generato:

```verum
/// Trasferisce `amount` da `from` a `to`, assumendo che entrambi i conti
/// siano distinti e che `from` disponga di saldo sufficiente.
fn transfer(from: &mut Account, to: &mut Account, amount: Money)
    requires from.balance >= amount
    requires from != to
    ensures  from.balance == old(from.balance) - amount
    ensures  to.balance   == old(to.balance)   + amount
{ ... }
```

## Logica di separazione (casi selezionati) {#separation-logic-selected-cases}

Le asserzioni di separazione esprimono il possesso esatto di celle di
heap e la composizione disgiunta. L'API SMT esplicita è
`verum_smt::separation_logic::SepLogicEncoder`. Verifica le implicazioni
tra asserzioni; da sola non dimostra gli accessi in memoria del corpo di
una funzione né fornisce un certificato rieseguibile dal kernel. Le
chiamate nel sorgente mantengono i significati dichiarati; il nome di una
funzione non seleziona una semantica spaziale.

Il nucleo supportato copre heap vuoti, possesso singleton, congiunzione
separante e logica scalare con ambito. Partizioni generali di array e
layout ricorsivi non sono stabiliti da questo encoder. Vedi
[Logica di separazione](./separation-logic.md) per la semantica esatta,
i casi non supportati e il confine di integrazione con il sorgente.

## Vedi anche {#see-also}

- **[Verifica graduale](/it/docs/verification/gradual-verification)** —
  quando viene verificato ciascun contratto.
- **[Riflessione dei raffinamenti](/it/docs/verification/refinement-reflection)**
  — estendere il vocabolario dei contratti con predicati riflessi.
- **[Prove](/it/docs/verification/proofs)** — quando i contratti
  richiedono una chiusura manuale.
