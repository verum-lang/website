---
sidebar_position: 13
title: "regions — calcolo delle regioni di Tofte-Talpin"
description: "Tipi di dati algebrici e funzioni di verifica di escape per modellare regioni di Tofte-Talpin, ambienti di tempo di vita e insiemi di regioni."
status: partial
status_detail: "Anello 5 (domain). core-tests/security/regions passa sotto l'interprete; le arene generazionali a runtime risiedono in core.mem.arena, e la parità AOT nativa è tracciata separatamente."
locale: "it"
canonicalId: "stdlib/security/regions"
canonicalSha256: "fd5b0fb16dc1ee2c"
slug: "/it/docs/stdlib/security/regions"
---

# `core.security.regions` — calcolo delle regioni {#core-security-regions-region-calculus}

**Anello 5 (`domain`) — Modello algebrico del calcolo delle regioni di Tofte-Talpin**

## Cos'è davvero questo modulo? {#what-is-this-module-really}

Questo modulo **non** è un allocatore di regioni a runtime e **non** è un
passo automatico del compilatore. È un **toolkit algebrico** autonomo composto da
normali tipi di dati Verum e funzioni pure che consentono di *modellare*
programmaticamente tempi di vita di Tofte-Talpin, insiemi di regioni, ambienti di
tempo di vita e la verifica di correttezza rispetto all'escape.

L'allocatore effettivo a puntatore a incremento (bump-pointer) a runtime risiede in
**[`core.mem.arena`](/it/docs/stdlib/mem)** (`GenerationalArena`), mentre
il pool di arene per richiesta di Weft risiede in
[`core.net.weft.arena_pool`](/it/docs/stdlib/net/weft/overview)
(`ArenaPool`). `core.security.regions` è il modello algebrico complementare
— utile per analisi, test, DSL e strumenti di verifica personalizzati che
ragionano sugli insiemi di regioni come valori espliciti.

### Due cose diverse chiamate entrambe «regioni» {#two-things-that-both-get-called-regions}

| Concetto | Dove | Cos'è |
|---|---|---|
| **Arena generazionale a runtime** | `core.mem.arena.GenerationalArena`, `core.net.weft.arena_pool.ArenaPool` | Un allocatore vivo a puntatore a incremento con invalidazione di massa in O(1) tramite incremento della generazione. Usato a runtime. |
| **Modello di calcolo delle regioni** | `core.security.regions` (questo modulo) | Algebra di Tofte-Talpin come normali tipi di dati a runtime: `Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict` e `check_no_escape`. |

Se state scrivendo normale codice applicativo e volete uno scope
allocato su arena, usate gli allocatori a runtime in
[`core.mem.arena`](/it/docs/stdlib/mem) o
[`arena_pool` di Weft](/it/docs/stdlib/net/weft/overview).

Se state costruendo un analizzatore statico, un DSL o una suite di test che modella
valori tipizzati con regioni e verifica esplicitamente le condizioni di escape, questo
modulo fornisce tali strutture dati.

## Avvio rapido {#quick-start}

```verum
mount core.security.regions.{
    Lifetime, EscapeVerdict,
    region, region_set, region_set_union, region_set_is_subset_of,
    region_env, region_env_push, region_type, check_no_escape,
};

fn main() {
    // L'ambiente del chiamante parte con le regioni ρ e σ, poi entra nella regione interna τ.
    let base: List<Lifetime> = [region("ρ"), region("σ")];
    let outer_env = region_env(base);
    let inner_env = region_env_push(outer_env, region("τ"));

    // Un valore composto dipende sia da ρ sia da τ.
    let set_rho = region_set([region("ρ")]);
    let set_tau = region_set([region("τ")]);
    let combined = region_set_union(set_rho, set_tau);
    assert(region_set_is_subset_of(combined, inner_env.in_scope));

    // Sicuro all'interno di inner_env (τ è ancora attiva), ma rifiutato come ritorno verso outer_env.
    let val = region_type("List<Int>", combined);
    assert(check_no_escape(val, inner_env) is EscapeVerdict.Ok);

    let outer_check = region_env([region("ρ"), region("σ")]);
    let escaped = region_type("List<Int>", region_set([region("τ")]));
    match check_no_escape(escaped, outer_check) {
        EscapeVerdict.Ok => panic("expected escape rejection"),
        EscapeVerdict.Escape { region: _, returned_type } => {
            assert_eq(returned_type, "List<Int>");
            print(f"escape blocked for {returned_type}\n");
        }
    }
}
```

## Calcolo di Tofte-Talpin — ripasso in 30 secondi {#tofte-talpin-calculus-30-second-refresher}

In un calcolo delle regioni, ogni allocazione è etichettata con il nome di una *regione*
e i riferimenti non possono mai sopravvivere alla regione che possiede il proprio target.
Introdotto originariamente da Tofte e Talpin (1997) per ML, il calcolo classico
ruota attorno a tre concetti:

```text
letregion ρ in
    let x = new ρ (Cons 1 (new ρ (Cons 2 (Nil ρ)))) in
    ...use x...
end   // la regione ρ viene deallocata qui
```

1. **Tempi di vita** — nomi simbolici per le regioni (`ρ`, `σ`, …).
2. **Insiemi di regioni** — le regioni da cui dipende un tipo.
3. **Verifica di escape** — un valore restituito il cui tipo dipende dalla regione `ρ`
   è valido solo quando l'ambiente del chiamante include `ρ`.

`core.security.regions` rappresenta ciascuno di questi concetti come normali
tipi Verum. Verum stesso **non** espone una sintassi `letregion` né un
passo `@lifetime` imposto dal compilatore sulle regioni; le chiamate a `check_no_escape`
sono chiamate esplicite alla libreria effettuate dal vostro codice di analisi.

---

## API {#api}

Tutti e quattro i tipi record (`Lifetime`, `LifetimeSet`, `LifetimeEnv` e
`LifetimeType`) nonché `EscapeVerdict.Escape` espongono i propri campi `public`,
accanto ai costruttori e agli helper per le operazioni su insiemi riportati di seguito.

### Tempi di vita e insiemi di regioni {#lifetimes-and-region-sets}

```verum
mount core.security.regions.{
    Lifetime, LifetimeSet, LifetimeEnv, LifetimeType, EscapeVerdict,
    region, region_set, region_set_empty,
    region_set_contains, region_set_union, region_set_is_subset_of,
    region_env, region_env_empty, region_env_push,
    region_type, check_no_escape,
};

/// Una regione astratta — un tempo di vita con nome.
public type Lifetime is { public name: Text };

/// Costruisce un tempo di vita a partire dal suo nome.
public fn region(name: Text) -> Lifetime;

/// Un insieme di regioni supportato da List<Lifetime>.
/// `region_set_union` e `region_env_push` preservano l'ordine di inserimento e deduplicano per nome.
public type LifetimeSet is { public regions: List<Lifetime> };

public fn region_set(regions: List<Lifetime>) -> LifetimeSet;
public fn region_set_empty() -> LifetimeSet;

public fn region_set_contains(s: LifetimeSet, r: Lifetime) -> Bool;
public fn region_set_union(a: LifetimeSet, b: LifetimeSet) -> LifetimeSet;
public fn region_set_is_subset_of(a: LifetimeSet, b: LifetimeSet) -> Bool;
```

### Ambienti di tempo di vita — «quali regioni sono in scope in questo momento» {#lifetime-environments-which-regions-are-in-scope-right-now}

```verum
public type LifetimeEnv is { public in_scope: LifetimeSet };

public fn region_env(regions: List<Lifetime>) -> LifetimeEnv;
public fn region_env_empty() -> LifetimeEnv;

/// Inserisce una nuova regione in scope — modella l'ingresso in uno scope di regione.
public fn region_env_push(env: LifetimeEnv, r: Lifetime) -> LifetimeEnv;
```

### Valori tipizzati con tempo di vita {#lifetime-typed-values}

```verum
/// Un tipo abbinato all'insieme di regioni da cui dipende.
/// `payload` è una rappresentazione stampabile ("List<Int>", "Tree"),
/// mantenuta come Text affinché il modello resti agnostico rispetto al sistema di tipi analizzato.
public type LifetimeType is {
    public payload: Text,
    public regions: LifetimeSet,
};

public fn region_type(payload: Text, regions: LifetimeSet) -> LifetimeType;
```

### Verifica di escape — il gate di correttezza {#escape-check-the-soundness-gate}

```verum
public type EscapeVerdict is
    | Ok
    | Escape { public region: Lifetime, public returned_type: Text };

/// Restituisce Ok se e solo se ogni regione da cui dipende il tipo è presente
/// nell'ambiente del chiamante. Escape segnala la regione responsabile e
/// il tipo che la porterebbe fuori scope.
public fn check_no_escape(returned: LifetimeType, env: LifetimeEnv) -> EscapeVerdict;
```

---

Combinate `region_env_push` con `region_set_union` (come mostrato in [Avvio rapido](#quick-start)) per modellare l'ingresso e l'uscita da scope annidati, oppure calcolate l'insieme di regioni di un tipo prodotto come unione degli insiemi di regioni dei suoi componenti.

---

## Quando si usa direttamente? {#when-do-i-use-this-directly}

Il codice applicativo raramente invoca direttamente `core.security.regions`.
Gli usi diretti legittimi includono:

- **Scrittura di uno strumento di analisi o verifica** che modella
  gli escape delle regioni — calcolare valori `LifetimeType` e interrogare `check_no_escape`.
- **Implementazione di un DSL** che tiene traccia di scope di regioni astratti in user
  space.
- **Lavori didattici o sui metodi formali** — sperimentare con
  i predicati di escape di Tofte-Talpin in Verum.

Per l'allocazione quotidiana basata su arena a scope, usate
[`core.mem.arena`](/it/docs/stdlib/mem) (`GenerationalArena`) o
[`core.net.weft.arena_pool`](/it/docs/stdlib/net/weft/overview)
(`ArenaPool`).

---

## Relazione con CBGR e arene di memoria {#relationship-to-cbgr-and-memory-arenas}

Le discipline attive di sicurezza della memoria di Verum sono i tre livelli di riferimento di CBGR (riferimenti generazionali basati su capability)
più le arene generazionali a runtime — separate da questo modulo algebrico:

| Meccanismo | Costo per dereferenziazione | Garanzia |
|---|---|---|
| [CBGR](/it/docs/language/cbgr) predefinito (`&T`) | < 15 ns di budget di progetto (tipicamente 1–2 ns) | Sicurezza a runtime di generazione+epoca su tempi di vita arbitrari |
| `&checked T` promosso | 0 ns | Non-escape a tempo di compilazione dimostrato dall'analisi di escape |
| `&unsafe T` grezzo | 0 ns | Sicurezza garantita dal chiamante; valvola di sfogo esplicita |
| `core.mem.arena.GenerationalArena` | Reset di massa O(1) | Arena a puntatore a incremento controllata per generazione a runtime |
| `core.security.regions` (questo modulo) | Chiamata esplicita | Modello di dati di Tofte-Talpin a livello di libreria; non imposto implicitamente dal compilatore |

Token di tempo di vita come `'a` vengono accettati dal parser nelle firme delle funzioni per
leggibilità o migrazione, ma vengono scartati dal compilatore e non
attivano il controllo delle regioni. Non fate affidamento sulla sintassi dei tempi di vita o sui
tipi di `core.security.regions` per prevenire da soli riferimenti pendenti — affidatevi
a `&T`, `&checked T` e alle arene generazionali.

---

## Profilo di sicurezza — perché le regioni vivono in `core.security` {#security-angle-why-regions-live-in-core-security}

Arene a scope e ragionamento sull'escape affrontano una classe ricorrente di
fughe dovute al riutilizzo della memoria:

1. **Azzeramento locale allo scope.** Il reset di una
   `GenerationalArena` per richiesta ne fa avanzare la generazione affinché gli handle obsoleti falliscano
   i controlli di generazione invece di leggere la memoria di un'altra richiesta.
2. **Modellazione esplicita dell'escape.** Gli strumenti costruiti su `core.security.regions`
   possono verificare se un valore etichettato con regioni legate alla richiesta possa
   attraversare i confini verso un ambiente più longevo prima di ammettere il flusso.
3. **Netta separazione delle responsabilità.** Le arene a runtime eseguono allocazione
   e invalidazione; `core.security.regions` fornisce il predicato astratto
   di escape accanto a [`core.security.labels`](/it/docs/stdlib/security/labels).

---

## Struttura dei file {#file-layout}

| File | Ruolo |
|---|---|
| `core/security/regions.vr` | Modello algebrico di Tofte-Talpin (`Lifetime`, `LifetimeSet`, `LifetimeEnv`, `LifetimeType`, `EscapeVerdict`, `check_no_escape`) |

## Moduli correlati {#related-modules}

- [`core.mem.arena`](/it/docs/stdlib/mem) — l'allocatore a puntatore a incremento a runtime
  (`GenerationalArena`).
- [`core.net.weft.arena_pool`](/it/docs/stdlib/net/weft/overview) — pool di arene per richiesta
  costruito su `GenerationalArena`.
- [`labels`](/it/docs/stdlib/security/labels) — tag di classificazione a runtime
  e confronti espliciti dei flussi, distinti dalle regioni di memoria.
- [`language/cbgr`](/it/docs/language/cbgr) — il modello di sicurezza dei riferimenti
  a tre livelli.

## Riferimenti {#references}

- Tofte & Talpin, «Region-based memory management» (1997) — l'articolo
  originale.
- Grossman, Morrisett, Jim, Hicks, Wang, Cheney, «Region-based
  memory management in Cyclone» (2002) — il sistema di regioni di Cyclone.
- Tofte, Birkedal, Elsman, Hallenberg, «A retrospective on
  region-based memory management» (2004).
