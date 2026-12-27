---
sidebar_position: 14
title: "Estrazione di programmi"
description: "Lifting di Curry-Howard delle prove costruttive in codice eseguibile (Verum / OCaml / Lean / Coq), con wrapper di binding nativi tramite realize=."
locale: "it"
canonicalId: "verification/program-extraction"
canonicalSha256: "138abd368521dffd"
slug: "/it/docs/verification/program-extraction"
---

# Estrazione di programmi {#program-extraction}

`verum extract` attraversa ogni marcatore `@extract` / `@extract_witness` /
`@extract_contract` nel progetto ed emette il **contenuto computazionale**
di ciascuna dichiarazione marcata come codice eseguibile nel linguaggio di
destinazione. È il complemento operativo di `verum export` (che esporta
`typed-ir` e `owl2-fs`, rifiutando i formati esterni dei certificati per
assistente alla dimostrazione con codice di uscita `106`; consulta
[Esportazione delle prove](./proof-export.md)).

## Avvio rapido {#quick-start}

Estrai codice eseguibile direttamente da una funzione pura verificata
formalmente i cui obblighi di prova vengono cancellati a runtime:

```verum
@verify(formal)
pure fn min_pair(a: Int, b: Int) -> Int
    where ensures result <= a,
          ensures result <= b
{
    if a <= b { a } else { b }
}

fn main() {
    assert_eq(min_pair(14, 9), 9);
    assert_eq(min_pair(-3, 5), -3);
    print(f"extraction ok: {min_pair(14, 9)}");
}
```

## 1. Fondamento teorico — la corrispondenza di Curry-Howard {#1-theoretical-underpinning-the-curry-howard-correspondence}

L'identificazione fondazionale nella teoria dei tipi tra *prove* e
*programmi* è ciò che rende sensata l'estrazione:

```text
                  Lato logico                    Lato computazionale
      ----------------------------       ------------------------------
      Proposizione        A              Tipo                      A
      Prova di A          a : A          Termine di tipo A         a : A
      Implicazione        A → B          Tipo funzione             A → B
      Congiunzione        A ∧ B          Tipo prodotto             A × B
      Disgiunzione        A ∨ B          Tipo somma                A + B
      Quant. universale   ∀ x:A. P(x)    Funzione dipendente  Π x:A. P(x)
      Quant. esistenziale ∃ x:A. P(x)    Coppia dipendente    Σ x:A. P(x)
      Negazione           ¬A             Funzione verso ⊥          A → Empty
      Uguaglianza (HoTT)  a = b          Tipo cammino              Path<A>(a,b)
      Raffinamento        {x:A | P(x)}   Sigma su Bool             Σ x:A. P(x)
```

Una prova di `∀x. ∃y. P(x, y)` è quindi una funzione che, dato qualsiasi
`x`, produce sia un `y` sia l'evidenza che `P(x, y)` vale. Il *contenuto
computazionale* è la funzione `λ x → y` stessa; tutto il resto è l'evidenza
del verificatore.

`verum extract` scarta l'evidenza (`@extract` / `@extract_witness`) oppure
la preserva come contratto a runtime (`@extract_contract`), quindi emette
la funzione nel target scelto.

### Perché questo conta in pratica {#why-this-matters-in-practice}

- Il codice che va in produzione era *già dimostrato corretto* nel
  verificatore di Verum. L'estrazione non è un passo di prova separato —
  è la proiezione del termine verificato su una superficie eseguibile.
- Il codice estratto non dipende da Verum a runtime; puoi distribuirlo in
  qualsiasi ambiente che compili OCaml / Lean / Coq oppure che esegua
  direttamente Verum.
- La superficie dei bug si riduce a *il lowerer*, il *compilatore target*
  e il *runtime* — nessuno dei quali fa parte della TCB della prova.

## 2. Le tre modalità di estrazione {#2-the-three-extraction-modes}

| Marcatore | Cosa viene emesso | Uso tipico |
|-----------|-------------------|------------|
| `@extract` | corpo completo della funzione o termine di prova | algoritmi concreti con pre/postcondizioni verificate |
| `@extract_witness` | solo il testimone esistenziale | prove costruttive di esistenza (procedure di decisione) |
| `@extract_contract` | corpo della funzione + contratto a runtime dal raffinamento | codice che attraversa confini FFI / meno tipizzati |

Ciascun marcatore accetta:

- Un **target** posizionale opzionale: `verum` (predefinito), `ocaml`,
  `lean` o `coq`.
- Una parola chiave opzionale **`realize="<fn_name>"`** che delega a una
  funzione nativa scritta a mano anziché sintetizzare il corpo.

Una singola dichiarazione può portare più marcatori `@extract`; ciascuno
emette un file separato nella directory del proprio target.

### 2.1 `@extract` — estrazione del corpo completo {#2-1-extract-full-body-extraction}

Usala quando la funzione o il teorema ha un contenuto computazionale
significativo che vuoi come codice eseguibile:

```verum
@extract
public fn factorial(n: Int { self >= 0 }) -> Int
    ensures result >= 1
{
    if n == 0 { 1 } else { n * factorial(n - 1) }
}
```

Dopo `verum extract`, il file `extracted/factorial.vr` si rivalida tramite
`verum check`; passa il target a `lean` e ottieni un file Lean 4 che si
ricontrolla con `lake`.

### 2.2 `@extract_witness` — estrazione del solo testimone {#2-2-extractwitness-witness-only-extraction}

Usala quando l'*esistenza* di un valore costituisce la prova e a valle
serve solo il valore stesso. Gli obblighi di prova vengono soddisfatti
nella scala di verifica di Verum, non riemessi nel file target.

```verum
@extract_witness(coq)
public theorem isqrt(n: Int { self >= 0 }) -> Int
    ensures result * result <= n
    ensures (result + 1) * (result + 1) > n
{
    proof by induction n
}
```

L'output Coq è una singola `Definition` che restituisce la radice quadrata
intera; gli obblighi della clausola `ensures` restano nel corpus di prove
di Verum.

### 2.3 `@extract_contract` — estrazione con preservazione del contratto {#2-3-extractcontract-contract-preserving-extraction}

Usala quando il raffinamento è portante a runtime — tipicamente a un
confine FFI o in un contesto in cui il consumatore non può eseguire il
verificatore:

```verum
@extract_contract(ocaml)
public fn safe_divide(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

L'output OCaml protegge il corpo con un'asserzione che scatta in caso di
violazione del contratto. In un'emissione `@extract` (senza `_contract`)
il raffinamento verrebbe cancellato; la forma `_contract` mantiene la rete
di sicurezza.

## 3. Target e convenzioni per singolo target {#3-targets-and-per-target-conventions}

| Target | Estensione | Commento | Sintassi di blocco | Forma del modulo |
|--------|------------|----------|--------------------|------------------|
| `verum` | `.vr` | `//` | `{ … }` | ricontrolla con `verum check` |
| `ocaml` | `.ml` | `(* … *)` | `let x () = …` | `dune build` / OCaml 5.x |
| `lean` | `.lean` | `--` / `/-- … -/` | `def x : Unit := …` | `lake build` / Lean 4 |
| `coq` | `.v` | `(* … *)` | `Definition x := … .` | `coqc` / Coq 8.x |

I percorsi di output predefiniti sono `<project>/extracted/<decl-name>.<ext>`;
sovrascrivi con `--output <dir>`.

### 3.1 Matrice di copertura {#3-1-coverage-matrix}

I lowerer OCaml / Lean / Coq sono *a copertura parziale per design* —
traducono il nucleo puramente funzionale in modo idiomatico e ripiegano su
uno scaffold di commento con metadati per le forme al di fuori del loro
vocabolario. Il target `verum` è strutturale (firma + corpo alla lettera)
e copre tutto ciò che `verum check` accetta.

| Costrutto | Verum | OCaml | Lean 4 | Coq |
|-----------|:-----:|:-----:|:------:|:---:|
| Letterali (Int, Bool, Char, Text, Float) | ✓ | ✓ | ✓ | ✓ |
| Variabili / percorsi | ✓ | ✓ (mangled) | ✓ | ✓ |
| Operatori binari (+ − * / %) | ✓ | ✓ | ✓ | ✓ (mod) |
| Confronti (== != < ≤ > ≥) | ✓ | ✓ | ✓ | ✓ (`=?`,`<?`) |
| Bitwise (&, \|, ^, <<, >>) | ✓ | `land` / `lor` / ecc. | `&&&` / `\|\|\|` | ✗ (solo prefisso) |
| Logici && / \|\| | ✓ | ✓ | ✓ | `andb` / `orb` |
| Concatenazione `++` | ✓ | `@` | `++` | `++` |
| Unari `-` / `!` | ✓ | ✓ | ✓ | `negb` |
| `let x = e in body` | ✓ | ✓ | `let x := e; body` | `let x := e in body` |
| `if-then-else` | ✓ | ✓ | ✓ | ✓ |
| Chiamate di funzione | ✓ | ✓ | ✓ | ✓ |
| Chiamate di metodo `recv.m(args)` | ✓ | `(m recv args)` | `(recv.m args)` | `(m recv args)` |
| Accesso ai campi `recv.field` | ✓ | `recv.field` | `recv.field` | `(field recv)` |
| Pipeline `\|>` | ✓ | ✓ (nativa) | ✓ (nativa) | `(f x)` (riscrittura) |
| Tuple `(a, b)` | ✓ | ✓ | ✓ | ✓ |
| TupleIndex `t.0` / `t.1` | ✓ | `fst`/`snd` | `t.fst`/`t.snd` | `fst`/`snd` |
| Indice `arr[i]` | ✓ | `Array.get` | `arr[i]!` | ✗ (serve default) |
| NullCoalesce `a ?? b` | ✓ | match su Option | match su `some` | match su `Some` |
| Espressioni Match | ✓ | ✓ | ✓ | ✓ |
| Closure `\|x, y\| e` | ✓ | `fun x y -> e` | `fun x y => e` | `fun x y => e` |
| Guardie dei bracci di match | ✓ | ✗ | ✗ | ✗ |
| Closure con `async` / `move` / context | ✓ | ✗ | ✗ | ✗ |
| Metodi generici con `<T>` | ✓ | ✗ | ✗ | ✗ |
| `for` / `while` / `loop` | ✓ | ✗ | ✗ | ✗ |
| Mutazione, async, await | ✓ | ✗ | ✗ | ✗ |
| Pattern record / slice / intervallo | ✓ | ✗ | ✗ | ✗ |

Quando una sotto-forma non è supportata, il lowerer restituisce `None` e
l'emettitore ripiega su un commento con metadati contenente il sorgente
Verum originale per la traduzione manuale:

```ocaml
(* @extracted body (Verum source — lowering pending):
public fn run(state: &mut State) {
    state.tick();
    if state.done() { return; }
    run(state)
}
*)
let run () = (* body pending *) ()
```

Questo mantiene il file strutturalmente ben formato (compila come stub)
senza emettere silenziosamente codice errato.

### 3.2 Mangling degli identificatori {#3-2-identifier-mangling}

OCaml ha regole sugli identificatori più restrittive rispetto a Verum:

- Gli identificatori Verum sono alfanumerici + underscore — già validi in
  OCaml.
- I nomi Verum che iniziano con una cifra ricevono il prefisso `_`
  (ad es. `1foo` → `_1foo`).
- I caratteri non alfanumerici nei nomi definiti dall'utente vengono mappati
  su `_` (ad es. `plus.comm` → `plus_comm`).
- I nomi con iniziale maiuscola vengono preservati (OCaml li accetta come
  costruttori di variante).

Lean e Coq non richiedono mangling per gli identificatori ammessi dal
lexer di Verum.

### 3.3 Escape delle stringhe {#3-3-string-escaping}

Le convenzioni su virgolette ed escape di ciascun target vengono rispettate:

| Target | `"` | `\` | newline | non-ASCII |
|--------|-----|-----|---------|-----------|
| OCaml  | `\"` | `\\` | `\n` | passthrough (UTF-8) |
| Lean   | `\"` | `\\` | `\n` | passthrough (UTF-8) |
| Coq    | `""` | passthrough | passthrough | passthrough |

## 4. La direttiva `realize="<fn_name>"` {#4-the-realize-directive}

`realize=` cortocircuita il percorso di sintesi del corpo: invece di
eseguire il lowering del termine di prova, l'emettitore genera un wrapper
sottile che delega alla funzione nativa nominata. La firma di superficie
verificata viene preservata; il corpo diventa una singola chiamata di
delega.

Questo è il pattern canonico per associare una specifica verificata a
una primitiva intrinseca di runtime, a un wrapper di syscall esterna o a
una primitiva SIMD/assembly scritta a mano — senza perdere al confine i
tipi controllati dalla prova.

### 4.1 Quando usarla {#4-1-when-to-use-it}

- La prova cattura il *contratto* di una primitiva già esistente in un
  altro runtime (libc, OpenSSL, una primitiva hardware).
- Il corpo Verum è un segnaposto o pseudocodice che non rappresenta il
  percorso di runtime previsto.
- Vuoi che il verificatore imponga un raffinamento al sito di chiamata, ma
  la computazione effettiva deve passare da un'implementazione ottimizzata
  a mano.

### 4.2 Forme dei wrapper per target {#4-2-per-target-wrapper-shapes}

| Target | Wrapper |
|--------|---------|
| Verum  | `@extracted public fn name(...) { native_fn() }` |
| OCaml  | `let name () = native_fn ()` |
| Lean   | `def name : Unit := native_fn ()` |
| Coq    | `Definition name := native_fn tt.` |

### 4.3 Esempio guidato — binding X25519 {#4-3-worked-example-x25519-binding}

```verum
// `core/security/ecc/x25519.vr` fornisce una superficie verificata per la
// moltiplicazione scalare X25519. L'aritmetica effettiva dei punti è fornita
// dalla primitiva intrinseca di runtime `verum.x25519.scalar_mult`,
// che il runtime seleziona per target (fiat-crypto per impostazione predefinita,
// varianti hardware-AES sulle CPU supportate).

@extract(realize = "verum_runtime_x25519_scalar_mult")
public fn x25519_scalar_mult(
    scalar: [Byte; 32],
    u:      [Byte; 32]
) -> [Byte; 32] {
    // Il corpo è un segnaposto — il binding realize subentra in fase di
    // estrazione. Il verificatore controlla comunque i tipi della superficie,
    // quindi i chiamanti ottengono la firma verificata dalla prova senza
    // pagare il costo del port di riferimento in Verum.
    ...
}
```

Dopo `verum extract`, l'output OCaml è:

```ocaml
(* Extracted by `verum extract` (no body — signature-only scaffold) *)
(* Source declaration: x25519_scalar_mult :: src/main.vr            *)
(* Extraction kind:    @extract(verum)                              *)
(* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
(* @extracted (realize) *)
let x25519_scalar_mult () = verum_runtime_x25519_scalar_mult ()
```

Puoi combinare un target esplicito con `realize=`:

```verum
@extract(coq, realize = "ext_decode")
public fn decode(input: List<Byte>) -> Result<Frame, Error> { ... }
```

### 4.4 Target multipli, un unico binding {#4-4-multiple-targets-one-binding}

Impila più marcatori `@extract` per distribuire un singolo binding
`realize` su più famiglie di target:

```verum
@extract(ocaml, realize = "verum_runtime_blake3")
@extract(lean,  realize = "Verum.Runtime.blake3")
@extract(coq,   realize = "blake3_extern")
public fn blake3(input: List<Byte>) -> [Byte; 32] { ... }
```

## 5. Flusso di lavoro CLI — `verum extract` {#5-cli-workflow}

```text
verum extract [<file.vr>] [--output <dir>]
```

| Argomento | Significato |
|-----------|-------------|
| (nessun argomento) | attraversa ogni `.vr` nella directory del manifest |
| `<file.vr>` | analizza solo il file indicato |
| `--output <dir>` | scrive in `<dir>/` (predefinito `extracted/`) |

Codici di uscita:

- `0` — eseguito fino al completamento (anche se non è stato trovato
  alcun marcatore; in tal caso ricevi un messaggio `info: no @extract markers found`).
- diverso da zero — errore di I/O, errore di parsing o errore rigido sugli
  argomenti della CLI.

La CLI è adatta all'esecuzione incrementale: rieseguire su un sorgente
invariato riemette output identico byte per byte (ordinamento deterministico
sia per la scansione dei file sia per lo scaffold emesso). Integrala nel
tuo grafo di build come normale dipendenza in stile `make`.

## 6. Traccia di audit e confine fidato {#6-audit-trail-and-trusted-boundary}

Ogni file emesso contiene un'intestazione che indica:

1. Il tipo di estrazione (`@extract` / `@extract_witness` /
   `@extract_contract`).
2. Il target.
3. Il file sorgente `.vr` da cui proviene la dichiarazione.
4. Se è attivo un binding `realize=` e il nome della funzione nativa
   associata.
5. Se il lowering del corpo è riuscito oppure è ricaduto nello scaffold
   di commento con metadati.

Queste cinque righe sono stabili, leggibili dalle macchine e pensate per
essere cercabili con `grep` dagli auditor a valle:

```text
$ grep -r "Realize binding:" extracted/
extracted/x25519_scalar_mult.ml: (* Realize binding: delegates to native `verum_runtime_x25519_scalar_mult`. *)
extracted/blake3.lean:           -- Realize binding: delegates to native `Verum.Runtime.blake3`.
```

I binding `realize` fanno parte del confine fidato — il verificatore ha
dimostrato la *superficie*, non l'implementazione nativa. Tracciali in
modo esplicito nell'audit della tua supply chain.

## 7. Confronto — extract rispetto a export {#7-comparison-extract-vs-export}

| Asse | `verum extract` | `verum export` |
|------|-----------------|----------------|
| Output | codice eseguibile / scaffold | IR tipizzato versionato (`typed-ir`) oppure ontologia in sintassi funzionale OWL 2 (`owl2-fs`) |
| Target predefinito | Verum (ricontrollabile) | nessuno (è obbligatorio passare `--to`) |
| Target supportati | `verum` / `ocaml` / `lean` / `coq` | `typed-ir` / `owl2-fs` (i formati esterni per assistenti alla dimostrazione `dedukti`, `coq`, `lean`, `agda`, `metamath` sono rifiutati con codice di uscita `106` prima della scrittura) |
| Driver per dichiarazione | attributi tipizzati `@extract*` | singolo file verificato (`typed-ir`) o attributi `@owl2_*` di progetto (`owl2-fs`) |
| Percorso di output predefinito | `extracted/<decl>.<ext>` | `<source>.vtir` (`typed-ir`) oppure `certificates/owl2-fs/export.ofn` (`owl2-fs`) |
| Supporto `realize=` | sì | no |

Usa `verum extract` quando vuoi **codice eseguibile** derivato da
dichiarazioni verificate. Usa `verum export --to typed-ir` o
`--to owl2-fs` per artefatti di AST tipizzato o ontologia OWL 2; per i
certificati di prova nativi verificati (`verum-native/1` / `.vproof`),
consulta [Esportazione delle prove](./proof-export.md) e
[Replay nativo delle prove](../tooling/native-proof-replay.md).

## 8. Pattern e ricette comuni {#8-common-patterns-and-recipes}

### 8.1 Estrazione multi-target {#8-1-multi-target-extraction}

Emetti la stessa definizione verificata in più linguaggi di destinazione
impilando marcatori `@extract`:

```verum
@extract(verum)
@extract(coq)
@extract(lean)
public fn safe_div(
    a: Int,
    b: Int { self != 0 }
) -> Int { a / b }
```

Pipeline CI:

```bash
verum extract --output build/extracted
coqc build/extracted/safe_div.v
lake build build/extracted/safe_div.lean
verum check build/extracted/safe_div.vr
```

### 8.2 Esportazione FFI con preservazione dei raffinamenti {#8-2-refinement-preserving-ffi-export}

Quando il consumatore non può eseguire il verificatore, usa
`@extract_contract` così che il raffinamento diventi un controllo a
runtime:

```verum
@extract_contract(ocaml)
public fn rope_index(
    r: Rope,
    i: Int { 0 <= self && self < r.len() }
) -> Char { r.char_at(i) }
```

Il file OCaml asserisce il limite a runtime — i chiamanti provenienti da un
contesto meno tipizzato ottengono un panic pulito invece di un UB.

### 8.3 Specifica verificata, implementazione ottimizzata a mano {#8-3-verified-spec-hand-tuned-implementation}

Associa una superficie verificata a una routine ottimizzata a mano senza
perdere la firma controllata dalla prova:

```verum
@extract(realize = "blake3_simd")
public fn blake3(input: List<Byte>) -> [Byte; 32] {
    // Il corpo Verum dimostra la postcondizione; il binding realize
    // instrada le chiamate a runtime verso la primitiva SIMD.
    ...
}
```

### 8.4 Estrazione selettiva {#8-4-selective-extraction}

Attraversa un solo file:

```bash
verum extract src/crypto/spec.vr --output build/crypto-extracted
```

Utile per cicli CI interni rapidi in cui l'attraversamento dell'intero
progetto sarebbe eccessivo.

## 9. Errori comuni {#9-common-pitfalls}

- **Il fallback del lowerer non è un fallimento.** Uno scaffold di
  commento con metadati nell'output OCaml/Lean/Coq indica che il costrutto
  è uscito dal sottoinsieme a copertura parziale; il sorgente Verum
  verificato è preservato nel commento. Traduci manualmente oppure resta
  sul target Verum.
- **`realize=` salta completamente il lowering del corpo.** Se imposti
  `realize="..."`, il corpo viene sostituito incondizionatamente con il
  wrapper di delega — il lowerer non viene mai consultato. Usalo quando
  *vuoi* esplicitamente il binding.
- **La sintassi target è idiomatica per ciascun target, non letteralmente Verum.**
  `Eq` si abbassa a `=` in OCaml, `==` in Lean (uguaglianza decidibile a
  runtime), `=?` in Coq (uguaglianza Bool di mathcomp). Consulta la
  tabella di copertura nel §3.1 prima di fare affidamento su una
  superficie specifica.
- **Identificatori soggetti a mangling.** L'output OCaml trasforma
  `plus.comm` in `plus_comm`. Se fai riferimento al nome estratto da
  codice esterno Coq/Lean, usa la forma sottoposta a mangling.
- **Le guardie di match vengono scartate.** Un braccio di `match` con una
  guardia `when` restituisce `None` dal lowerer (fallback controllato).
  Ristruttura come `if` annidati all'interno del corpo affinché il lowerer
  parziale possa gestirlo.

## 10. Vedi anche {#10-see-also}

- **[Riferimento → Registro degli attributi](/it/docs/reference/attribute-registry#program-extraction)** — tabella completa degli attributi.
- **[Riferimento → Comandi CLI](/it/docs/reference/cli-commands#verum-extract-file-output-dir)** — riferimento ai flag.
- **[Verifica → Esportazione delle prove](/it/docs/verification/proof-export)** — esportare *certificati di prova* (anziché contenuto dei programmi).
- **[Verifica → Flusso di lavoro CLI](/it/docs/verification/cli-workflow)** — superficie CLI completa della verifica.
- **[Linguaggio → Attributi](/it/docs/language/attributes)** — guida d'uso agli attributi.
