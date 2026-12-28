---
sidebar_position: 7
title: "Tier — collocazione di esecuzione"
description: "La primitiva Tier: dove viene eseguito il codice di un cog (Interp, Aot, Gpu, Check, MultiTier). Le incompatibilità di livello senza ponti espliciti attivano AP-004."
slug: "/it/docs/architecture-types/primitives/tier"
locale: "it"
canonicalId: "architecture-types/primitives/tier"
canonicalSha256: "9feb6f6d317f5531"
---

# Tier — collocazione di esecuzione {#tier-execution-placement}

Un **livello** (`Tier`) in ATS-V è la collocazione di esecuzione del
codice di un cog: dove esegue effettivamente il bytecode il runtime? Il
modello di esecuzione di Verum prevede più livelli che condividono il
bytecode VBC come rappresentazione intermedia canonica, differenziandosi
al contempo per compilazione e dispatch:

```verum
public type Tier is
    | Interp
    | Aot
    | Gpu
    | Check
    | MultiTier(List<Tier>);
```

Cinque varianti:

- **Interp** — interprete di Livello 0. Avvio istantaneo, nessuna compilazione.
- **Aot** — binario nativo ahead-of-time di Livello 1 tramite LLVM.
- **Gpu** — compilazione mirata a GPU tramite il backend di abbassamento GPU.
- **Check** — solo controllo dei tipi e analisi statica; non viene emesso alcun codice eseguibile.
- **MultiTier(...)** — codice destinato simultaneamente a più livelli elencati.

Un cog dichiara il proprio livello tramite `@arch_module(at_tier: Tier.Aot)`.
Le composizioni di livelli incompatibili e le chiamate tra livelli diversi
attivano [`AP-004 TierMixing`](../anti-patterns/classical.md#ap-004).

:::note{title="Allineamento tra i due lati"}
La variante di sola verifica si scrive `Tier.Check` sia in
`core.architecture.types.Tier` sia in `verum_kernel::arch::Tier::Check`,
ed è analizzata da `verum_kernel::arch_parse::parse_tier`. Qualsiasi nome di variante non
riconosciuto fallisce il parsing con `ArchParseError.UnknownVariant`. Si
veda il [test di pin incrociato](../cross-side-pin.md) per la disciplina
di allineamento.
:::

## 1. Il panorama dei livelli di esecuzione {#1-the-execution-tier-landscape}

I percorsi di runtime di Verum condividono il bytecode VBC come
rappresentazione intermedia canonica:

```text
   sorgente .vr
        ↓
     parse → typecheck → ATS-V → verify
        ↓
     bytecode VBC (IR canonico)
        ↓
   ┌────┴──────┬─────────┬───────────┐
   │           │         │           │
   ▼           ▼         ▼           ▼
 Interp      Aot       Gpu         Check
 (livello 0) (liv. 1)  (GPU)       (nessuna esec.)
```

La rappresentazione in bytecode è condivisa mentre dispatch, latenza di
avvio e caratteristiche a runtime differiscono in base al backend. Si veda
[Livelli e profili di runtime](../../architecture/runtime-tiers.md) per gli
attuali confini di esecuzione dei backend e le lacune note di parità tra
interprete e AOT.

## 2. `Tier.Interp` — l'interprete {#2-tier-interp-the-interpreter}

L'interprete di Livello 0 esegue direttamente il bytecode VBC:

- **Avvio:** immediato, senza alcun passaggio di compilazione LLVM.
- **Velocità a regime:** throughput da interprete, adatto al lavoro interattivo.
- **Casi d'uso:** iterazione di sviluppo, REPL, script e cicli di feedback rapidi.

I cog dichiarati `Tier.Interp` comunicano l'esecuzione interpretativa come
propria collocazione architetturale.

## 3. `Tier.Aot` — il compilatore AOT {#3-tier-aot-the-aot-compiler}

Il percorso di Livello 1 abbassa il bytecode VBC a LLVM IR ed emette un
binario nativo:

- **Avvio:** compilazione LLVM ahead-of-time, ammortizzata dalle build incrementali.
- **Velocità a regime:** obiettivo di parità con il C nativo (soglia 1×).
- **Casi d'uso:** binari di produzione, servizi a lunga esecuzione e
  codice sensibile alle prestazioni.

I cog non annotati assumono il valore predefinito
`Tier.MultiTier([Tier.Interp, Tier.Aot])` (corrispondente a
`shape_default_for_unannotated()`), mentre i moduli di produzione che non
devono mai ripiegare sull'esecuzione interpretativa fissano esplicitamente
`Tier.Aot`. Il runtime AOT deve rispettare il
[contratto zero-libc](/it/docs/architecture/no-libc-architecture):
syscall dirette su Linux/FreeBSD, `libSystem` su macOS, `kernel32`/`ntdll`
su Windows e strutture bare-metal sui target embedded. Selezionare
`Tier.Aot` non dimostra di per sé la conformità: permangono lacune nel
runtime e nel linker, e l'artefatto risultante richiede ispezione.

## 4. `Tier.Gpu` — abbassamento su GPU {#4-tier-gpu-gpu-lowering}

Il livello GPU designa la compilazione e l'esecuzione mirate a GPU:

- **Avvio:** tempo di compilazione del backend GPU.
- **A regime:** esecuzione parallela, vettorizzata e nativa su GPU.
- **Casi d'uso:** operazioni su tensori, simulazioni parallele e carichi
  di lavoro data-parallel.

Il livello GPU supporta un sottoinsieme delle operazioni VBC. Nell'interprete
di Livello 0, `GpuSubOpcode::Launch` e `GpuSubOpcode::LaunchCooperative`
fungono da stub di ripiego su CPU che restituiscono `0`,
`GpuSubOpcode::LaunchMultiDevice` esegue un simulatore su thread CPU e i
sub-opcode GPU sconosciuti restituiscono `NotImplemented`; i carichi di
lavoro GPU nativi vengono compilati attraverso il percorso backend AOT/GPU
(`verum run --aot --gpu` oppure `verum build`).

## 5. `Tier.Check` — sola interpretazione astratta {#5-tier-check-abstract-interpretation-only}

Il livello Check verifica il cog staticamente senza emettere codice
eseguibile. È utilizzato per:

- Cog di specifica il cui ruolo è documentare un'interfaccia o una teoria.
- Cog stub in attesa di implementazione a runtime.
- Impalcature di verifica statica che non vengono mai eseguite a runtime.

Un cog `Tier.Check` è ammissibile in fase di verifica e audit, ma non
produce alcun artefatto a runtime. Poiché
`tier_compatible_with(Tier.Check, other)` restituisce `false` per ogni
livello eseguibile (`Interp`, `Aot`, `Gpu`), comporre un cog `Tier.Check`
con un cog eseguibile attiva `AP-004`.

## 6. `Tier.MultiTier([...])` — target multi-livello {#6-tier-multitier-multi-tier-targets}

Un cog che mira legittimamente a più livelli — ad esempio una libreria
matematica usata sia al Livello 0 (per la valutazione in REPL) sia al
Livello 1 (per la produzione) — dichiara `Tier.MultiTier([Tier.Interp,
Tier.Aot])`.

Sotto `tier_compatible_with` (e `verum_kernel::arch::Tier::compatible_with` nel kernel), un
cog `MultiTier` si compone direttamente con qualsiasi cog il cui livello
compaia nel proprio elenco consentito senza attivare `AP-004`. Quando due
Shape `MultiTier` si compongono sotto `A ⊗ B`, i rispettivi elenchi di
livelli consentiti vengono intersecati.

## 7. La verifica di mescolanza dei livelli {#7-the-tier-mixing-check}

`AP-004 TierMixing` (`ATS-V-AP-004`) scatta quando un cog al livello `T1`
dipende da o si compone con un cog a un livello incompatibile `T2` (ossia
`!tier_compatible_with(T1, T2)`):

```verum
@arch_module(at_tier: Tier.Aot)
module my_app.production;

mount my_app.repl_helpers;

fn process(tx: Text) -> () {
    repl_helpers.dump(tx);    // attiva AP-004 quando repl_helpers è Tier.Interp
}
```

Quando scatta `AP-004`, l'incompatibilità si risolve in uno di questi modi:

1. Rimuovendo la dipendenza tra livelli diversi (il codice di produzione
   non dovrebbe dipendere da helper riservati al solo interprete).
2. Promuovendo il cog chiamato a `Tier.MultiTier([Tier.Interp, Tier.Aot])`
   quando entrambi i livelli sono effettivamente supportati.
3. Documentando un confine di ponte esplicito con `@bridge_tier(...)`
   (si veda il §8 più avanti per l'attuale collegamento nel compilatore).

## 8. L'attributo `@bridge_tier(...)` {#8-the-bridgetier-attribute}

Quando un confine tra livelli diversi è intenzionale, Verum riconosce
l'attributo tipizzato `@bridge_tier(from: ..., to: ...)`:

```verum
@bridge_tier(from: Tier.Aot, to: Tier.Interp)
public fn dump(tx: Text) -> () {
    print(tx);
}
```

Il parser dell'attributo (`verum_kernel::arch_parse::parse_bridge_tier`)
valida entrambi gli argomenti nominali obbligatori (`from` e `to`) rispetto
a `Tier` e produce un valore `verum_kernel::arch::BridgeTier` (attualmente
esercitato nei test unitari del kernel senza ancora chiamanti nel
compilatore o nella CLI).

:::caution{title="Limitazione attuale"}
`parse_bridge_tier` non è ancora collegato nel compilatore o nel driver
CLI, il compilatore non sintetizza automaticamente un thunk di
transizione da AOT a interprete a runtime nel sito di chiamata e
`check_tier_mixing` verifica `verum_kernel::arch::Tier::compatible_with`
sulle Shape di modulo dichiarate e sui `callee_tiers` risolti dei pari
senza consultare `@bridge_tier(...)`. Per il codice condiviso tra build
interpretate e native, è preferibile usare
`Tier.MultiTier([Tier.Interp, Tier.Aot])`.
:::

## 9. Interazione tra Tier e Lifecycle CVE {#9-tier-and-cve-lifecycle-interaction}

`Tier.Check` non emette alcun codice eseguibile, mentre
`Lifecycle.Theorem(...)` impegna alla chiusura CVE+ completa su tutti e
tre gli assi — Costruttivo (`C`), Verificabile (`V`) ed Eseguibile (`E`).

Due verifiche indipendenti fanno rispettare questo confine:

- **`AP-004 TierMixing`:** `Tier.Check` è incompatibile con `Tier.Interp`,
  `Tier.Aot` e `Tier.Gpu`, impedendo a un modulo di specifica di sola
  verifica di entrare silenziosamente in una composizione eseguibile.
- **`AP-010 CveIncomplete` (`check_theorem_cve_required_v`):** ogni cog
  che dichiara `Lifecycle.Theorem(...)` deve fornire tutti e tre gli assi
  CVE (`constructive`, `verifiable_strategy` ed `executable`)
  indipendentemente dal flag `strict`.

Un modulo di specifica di sola verifica privo di artefatto eseguibile
utilizza quindi `Lifecycle.Definition` oppure `Lifecycle.Postulate(...)`:

```verum
@arch_module(
    at_tier:   Tier.Check,
    lifecycle: Lifecycle.Definition,
)
module my_app.spec_only;
```

## 10. Ortogonalità tra Tier e Foundation {#10-tier-and-foundation-orthogonality}

Tier e [Foundation](./foundation.md) sono ortogonali — ogni combinazione è
ammissibile:

| Foundation | Tier | Uso tipico |
|------------|------|------------|
| ZfcTwoInacc | Aot | Codice di produzione |
| ZfcTwoInacc | Interp | Script di sviluppo |
| Hott | Check | Ricerca solo con teoremi |
| Cic | Aot | Codice di produzione verificato |
| Cubical | Interp | REPL con valutatore cubico |

Le tabelle di compatibilità per Foundation e Tier sono indipendenti. Un
cog a `(Foundation.Hott, Tier.Aot)` è soggetto alle restrizioni di
estrazione AOT di HoTT (il frammento costruttivo supporta l'estrazione).
Il contratto zero-libc del runtime AOT generato costituisce un requisito
aggiuntivo di implementazione e di artefatto; la sola verifica dei tipi
non dimostra che l'output collegato lo soddisfi.

## 11. Riferimenti incrociati {#11-cross-references}

- [Primitiva Stratum](./stratum.md) — lo strato di ammissibilità logica
  imposto da `AP-011 AbsoluteBoundaryAttempt` (e
  `CorpusInvariant.NoLAbsClaim`).
- [Primitiva Lifecycle](./lifecycle.md) — la tassonomia CVE a 7 simboli
  che interagisce con Tier.
- [Primitiva Foundation](./foundation.md) — il profilo meta-teorico
  ortogonale a Tier.
- [Anti-pattern AP-004 TierMixing](../anti-patterns/classical.md#ap-004).
- [Architettura → Livelli di runtime](../../architecture/runtime-tiers.md)
  — dettagli a livello di implementazione di ciascun livello.
- [Architettura → Bytecode VBC](../../architecture/vbc-bytecode.md) — la
  IR condivisa.
