---
sidebar_position: 20
title: "Coordinata MSFS (Framework, ν, τ)"
description: "Documentazione Verum: Coordinata MSFS (Framework, ν, τ)."
locale: "it"
canonicalId: "verification/msfs-coord"
canonicalSha256: "c10ad16c124fab5f"
slug: "/it/docs/verification/msfs-coord"
---

# Coordinata MSFS — Reticolo `(Framework, ν, τ)` per i teoremi {#msfs-coordinate-framework-ν-τ-lattice-for-theorems}

> Ogni teorema in Verum possiede una coordinata MSFS canonica
> `(Framework, ν, τ)`: da quali fondamenti Rich dipende, a quale
> ν-strato di Diakrisis vive e se la sua prova è
> intensionale (τ=1) o estensionale (τ=0). La coordinata viene
> calcolata al momento dell'audit e proietta il teorema nel
> 2-stack classificante `𝔐` di MSFS.


---

## Avvio rapido {#quick-start}

Rappresenta una tripla ordinale finita di coordinate e confronta lessicograficamente le posizioni di strato MSFS:

```verum
/// Finite ordinal coordinate triple modeling an MSFS stratum position.
type Coord is { foundation: Int, stratum: Int, level: Int };

fn coord_le(a: &Coord, b: &Coord) -> Bool {
    if a.foundation != b.foundation { return a.foundation < b.foundation; }
    if a.stratum != b.stratum { return a.stratum < b.stratum; }
    a.level <= b.level
}

fn main() {
    let c0 = Coord { foundation: 0, stratum: 1, level: 0 };
    let c1 = Coord { foundation: 0, stratum: 2, level: 1 };
    assert(coord_le(&c0, &c1));
    print(f"msfs-coord ordered: ({c0.foundation},{c0.stratum},{c0.level}) <= ({c1.foundation},{c1.stratum},{c1.level})");
}
```

## 1. Il classificatore MSFS {#1-the-msfs-classifier}

`𝔐` è lo spazio dei moduli dei sistemi formali — il 2-stack
classificante di MSFS ([Sereda 2026,
DOI 10.5281/zenodo.19755781](https://doi.org/10.5281/zenodo.19755781)):
i suoi punti sono classi di Morita-equivalenza di *fondamenti Rich*
(teorie formali che soddisfano (R1)–(R5)), e i suoi k-morfismi sono
interpretazioni fedeli ed equivalenze naturali dimostrabili.

Un teorema T ha una *coordinata* `(Fw, ν, τ)` in `𝔐`:

- **Fw** — il footprint di framework: l'insieme degli assiomi `@framework(name,
  citation)` da cui T dipende. Calcolato percorrendo il CoreTerm di T
  ed estraendo ogni nodo `FrameworkAxiom`.
- **ν** — l'ordinale di stratificazione in profondità di Diakrisis: quanto è
  M-iterato il ragionamento di T. Finito per le ordinarie prove
  induttive; ω per le prove che invocano infrastruttura ∞-categoriale;
  ω·n+k per le prove che compongono più dipendenze di strato ω.
- **τ** — il flag intensionale: `true` (intensionale, slice MLTT)
  per le prove che rispettano l'uguaglianza intensionale; `false`
  (estensionale, slice ETT) per le prove che dipendono da collassi
  operatoriali-algebrici o definizionali (ad es. ricostruzione di Connes,
  classificazione di Petz).

La coordinata viene calcolata ed esposta tramite:

```bash
verum audit --coord               # output in formato semplice
verum audit --coord --format json # adatto alla CI
```

Il comando attraversa ogni file `.vr` nella directory del manifesto del progetto
corrente (non è accettato alcun argomento posizionale di percorso).

---

## 2. Il tipo Ordinal {#2-the-ordinal-type}

ν è un *ordinale numerabile*; `core.theory_interop.coord` fornisce una
codifica che copre tutto ciò che sta sotto ε₀ — molto più di quanto serva al
six-pack standard. La codifica è il prefisso canonico in forma
normale di Cantor sotto ε₀:

```verum
@derive(Clone)
public type Ordinal is {
    omega_coefficient: Int,   // 0 ⇒ finito; 1 ⇒ ω; 2 ⇒ ω·2; …
    finite_offset:     Int,   // resto additivo
};
```

La coppia `(omega_coefficient, finite_offset)` codifica l'ordinale
`ω·omega_coefficient + finite_offset`, quindi:

| Ordinale | `omega_coefficient` | `finite_offset` |
|---|---|---|
| 0 | 0 | 0 |
| 1, 2, 3, … | 0 | 1, 2, 3, … |
| ω | 1 | 0 |
| ω + 1, ω + 2 | 1 | 1, 2 |
| ω·2 | 2 | 0 |
| ω·2 + 1 | 2 | 1 |
| ω·n + k | n | k |

Costruttori:

```verum
ord_zero()                   // 0
ord_finite(n)                // n
ord_omega()                  // ω
ord_omega_plus(k)            // ω + k
ord_omega_times(n)           // ω · n
ord_omega_times_plus(n, k)   // ω·n + k
```

Il confronto `ord_lt(a, b)` è lessicografico sulla coppia —
rigorosamente fedele alla relazione ordinale `<` fino a ε₀:
`ω·a₁ + b₁ < ω·a₂ + b₂  ⇔  a₁ < a₂ ∨ (a₁ = a₂ ∧ b₁ < b₂)`.
`ord_max` restituisce il massimo lessicografico; `ord_eq` è l'uguaglianza strutturale.

La stessa codifica risiede in `crates/verum_cli/src/commands/audit.rs`
(`CliOrdinal`) così che la stdlib `.vr` e la CLI concordino byte per byte
sulla rappresentazione di ν. La codifica condivisa è l'unica fonte di verità.

---

## 3. La tabella ν del six-pack standard {#3-the-standard-six-pack-ν-table}

`core.theory_interop.coord.coord_for_framework` (consumata da
`core.theory_interop.coord.coord_of`) fornisce la tabella curata
`(framework, ν, τ)` per i pacchetti fondazionali standard
([la superficie di verifica](framework-axioms.md)) più `owl2_fs` e
l'articolazione neutra Actic:

| Framework | ν | Giustificazione |
|---|---|---|
| `actic.raw` | 0 | Nessun fondamento; elemento neutro del reticolo. |
| `lurie_htt` | ω | Completamenti ∞-cat, infrastruttura di strato ω. |
| `schreiber_dcct` | ω + 2 | L'∞-topos coesivo estende `lurie_htt` con `∫ ⊣ ♭ ⊣ ♯` (due modalità aggiuntive). |
| `connes_reconstruction` | ω | ∞-presentazione operatoriale-algebraica; stessa profondità di Lurie HTT. |
| `petz_classification` | 2 | Metriche matriciali in dimensione finita; analisi limitata. |
| `arnold_catastrophe` | 2 | Classificatore di forme normali con codim ≤ 4; codim limitata. |
| `baez_dolan` | ω + 1 | n-categorie con ipotesi di stabilizzazione. |
| `owl2_fs` | 1 | Frammento DL decidibile SROIQ; primo ordine con profondità modale limitata. |

I framework sconosciuti / definiti dall'utente mappano a `MsfsCoordOrigin.Unregistered`
(e `"diakrisis"` mappa a `MsfsCoordOrigin.MetaClassifier`), per i quali
`coord_label()` restituisce `Maybe.None` anziché una tupla predefinita
`(0, intensional)`. Il catalogo curato in `core/theory_interop/coord.vr`
copre attualmente 28 voci di framework più `"diakrisis"`.

---

## 4. Il flag τ {#4-the-τ-flag}

τ separa i fondamenti *intensionali* (Per Martin-Löf — i tipi
sono proposizioni, l'uguaglianza è un cammino) dai fondamenti *estensionali*
(Bishop — i tipi sono insiemi, l'uguaglianza è decidibile). Il kernel di Verum
ha τ=1 (intensionale, base cubica CCHM); un pacchetto di assiomi di
framework ha τ=1 se il suo corpo tratta strutture intensionali
(equivalenza, cammini, omotopia) e τ=0 se tratta strutture
estensionali (algebre di operatori, proiezioni in spazi di Hilbert,
metriche matriciali limitate).

| Framework | τ | Note |
|---|---|---|
| `actic.raw` | estensionale | Banale estensionalità — nessun fondamento. |
| `lurie_htt` | intensionale | Quasi-categorie, equivalenza ∞-categoriale. |
| `schreiber_dcct` | intensionale | Le primitive degli ∞-topos coesivi sono cammini. |
| `connes_reconstruction` | estensionale | Collasso definizionale di triple spettrali. |
| `petz_classification` | estensionale | Funzioni operatore-monotone decise fino all'uguaglianza definizionale. |
| `arnold_catastrophe` | intensionale | Forme normali topologiche di catastrofe. |
| `baez_dolan` | intensionale | L'infrastruttura n-categoriale è intensionale. |
| `owl2_fs` | intensionale | L'albero sintattico DL trasporta informazioni di cammino intensionali. |

La funzione `coord_of(α)` restituisce un `MsfsCoord { framework: Text, origin: MsfsCoordOrigin }`
dove `origin` è `Catalogue(Ordinal, Bool) | Supplied(Ordinal, Bool) | Unregistered | MetaClassifier`;
chiamare `coord_label(c)` per proiettare `Maybe<MsfsLabel>` (`{ ordinal, tau }`).

---

## 5. La proiezione `theorem_coord` {#5-the-theoremcoord-projection}

Un teorema tipicamente dipende da **più** assiomi di framework.
`theorem_coord` riduce una lista di coordinate MSFS in un
`MsfsTheoremCoord`:

```verum
public type MsfsLabel is {
    public ordinal: Ordinal,
    public tau:     Bool,      // true = intensionale, false = estensionale
};

public type MsfsTheoremCoord is {
    dependencies:   List<MsfsCoord>,
    dependency_max: Maybe<MsfsLabel>,
};

public fn theorem_coord(coords: List<MsfsCoord>) -> MsfsTheoremCoord;
public fn dependency_coords(t: MsfsTheoremCoord) -> List<MsfsCoord>;
public fn dependency_label(t: MsfsTheoremCoord) -> Maybe<MsfsLabel>;
```

Semantica nel senso della teoria dei reticoli:

- **`dependencies`** (`dependency_coords`) — preserva in ordine ogni
  `MsfsCoord` in ingresso insieme al relativo `MsfsCoordOrigin`.
- **`dependency_max.ordinal`** — estremo superiore (massimo lessicografico) degli ordinali
  per singolo assioma quando ogni dipendenza ha un'etichetta valida. Un teorema che invoca
  `lurie_htt` (ω) e `petz_classification` (2) ha ν = ω; uno che invoca
  `schreiber_dcct` (ω+2) e `lurie_htt` (ω) ha ν = ω+2.
- **`dependency_max.tau`** — *congiuntivo*: un teorema è intensionale
  solo se ogni dipendenza è intensionale. Una singola dipendenza estensionale
  commuta l'intero teorema a estensionale — l'estensionalità è l'elemento
  *assorbente* della congiunzione su τ.

Input vuoti — o qualsiasi lista in ingresso contenente una voce `Unregistered`,
`MetaClassifier` o con ordinale non valido — restituiscono
`dependency_max: Maybe.None` (`"Empty inputs have no maximum"`).

### 5.1 Esempio svolto {#5-1-worked-example}

```verum
mount core.action.articulation;
mount core.theory_interop.coord;

let mut deps: List<MsfsCoord> = List.new();
deps.push(coord_of(articulation_new("lurie_htt", "Lurie 2009", "yoneda")));
deps.push(coord_of(articulation_new("schreiber_dcct", "Schreiber 2013", "shape")));
deps.push(coord_of(articulation_new("petz_classification", "Petz 1996", "monotone")));

let agg: MsfsTheoremCoord = theorem_coord(deps);

// sup su { ω, ω+2, 2 } = ω+2, e petz_classification è estensionale (tau = false)
match dependency_label(agg.clone()) {
    Maybe.Some(label) => {
        assert(ord_eq(label.ordinal, ord_omega_plus(2)));
        assert(!label.tau);
    },
    Maybe.None => panic("expected complete dependency label"),
}

// Tre dipendenze registrate.
assert(dependency_coords(agg).len() == 3);
```

---

## 6. La CLI `verum audit --coord` {#6-the-verum-audit-coord-cli}

`verum audit --coord` attraversa ogni marcatore `@framework(name, "citation")`
nel progetto (teoremi, lemmi, corollari, assiomi) e
proietta ciascun framework univoco sulla sua coordinata `(Framework, ν, τ)`.
L'output in formato semplice raggruppa per framework con una sezione di riepilogo
per singolo teorema; l'output JSON (`schema_version: 3`) emette `parsed_files`,
`skipped_files`, `frameworks` (ciascuno con `origin` e la coppia strutturata
`ordinal_omega_coefficient` / `ordinal_finite_offset`),
`per_theorem`, `malformed` e `invalid_verify`:

```bash
$ verum audit --coord
         --> Computing MSFS coordinate (Framework, ν, τ) per theorem

Declared MSFS framework labels (Framework, ν, τ)
──────────────────────────────────────────────────
  Parsed 1 .vr file(s), skipped 0 unparseable file(s).

  Found 4 theorem-level marker(s) across 4 framework(s):

  ▸ connes_reconstruction  ν=ω  τ=extensional  (1 marker)
    · axiom spectral_reconstruction  —  Connes-Chamseddine 2008  (src/lib.vr)

  ▸ lurie_htt  ν=ω  τ=intensional  (1 marker)
    · axiom yoneda_full  —  Lurie 2009 — HTT 6.2.2.7  (src/lib.vr)

  ▸ petz_classification  ν=2  τ=extensional  (1 marker)
    · axiom monotone_metrics  —  Petz 1996  (src/lib.vr)

  ▸ schreiber_dcct  ν=ω+2  τ=intensional  (1 marker)
    · axiom cohesive_modalities  —  Schreiber arXiv:1310.7930  (src/lib.vr)
```

Output JSON (troncato):

```json
{
  "schema_version": 3,
  "parsed_files": 1,
  "skipped_files": 0,
  "frameworks": [
    {
      "framework": "lurie_htt",
      "origin": "catalogue",
      "ordinal": "ω",
      "ordinal_omega_coefficient": 1,
      "ordinal_finite_offset": 0,
      "tau": true,
      "usages": [
        {
          "item_kind": "axiom",
          "item_name": "yoneda_full",
          "citation": "Lurie 2009 — HTT 6.2.2.7",
          "file": "src/lib.vr"
        }
      ]
    }
  ],
  "per_theorem": [],
  "malformed": [],
  "invalid_verify": []
}
```

La coppia strutturata `(ordinal_omega_coefficient,
ordinal_finite_offset)` permette alle dashboard di ordinare
`{ω, ω+2, 2, 0}` correttamente senza analizzare glifi Unicode.

---

## 7. Le tre operazioni di interoperabilità tra teorie {#7-the-three-theory-interop-operations}

`core.theory_interop.core` fornisce le tre operazioni fondamentali di
interoperabilità tra teorie:

```verum
public fn load_theory(
    registry: &mut TheoryRegistry,
    theory: Theory,
) -> Maybe<LoadedTheory>;                                    // §10.1

public fn translate(
    source: &LoadedTheory,
    target: &LoadedTheory,
    partial_map: &List<(Int, Int)>,
) -> Maybe<TranslationResult>;                               // §10.2

public fn check_coherence(
    registry: &TheoryRegistry,
    translation_pairs: &List<(Text, Text)>,
) -> CoherenceResult;                                        // §10.3
```

### 7.1 `load_theory` — immersione di Yoneda {#7-1-loadtheory-yoneda-embedding}

Registra una `Theory` dotata di nome (asserzioni e grafo delle dipendenze) in
un `TheoryRegistry` e restituisce `Maybe.Some(LoadedTheory)` con un handle
monotonico del registro (restituendo `Maybe.None` se il nome è vuoto o già
registrato).

### 7.2 `translate` — estensione di Kan {#7-2-translate-kan-extension}

Calcola i limiti conservativi/ottimistici delle asserzioni e la gravità
dell'ostruzione `Obs(F) ∈ [0, 1]` a partire da una mappa parziale di indici
delle asserzioni `partial_map` tra `source` e `target`, restituendo
`Maybe.Some(TranslationResult)` (oppure `Maybe.None` su indici non validi o
sorgenti duplicate).

Le soglie di verdetto §10.2 (in
`core.theory_interop.coord.TranslationVerdict`):

| Intervallo | Verdetto | Ammette? |
|---|---|---|
| `Obs(F) == 0` | Testimone di Morita-equivalenza | sì |
| `(0, 0.05]` | Traduzione forte | sì |
| `(0.05, 0.20]` | Traduzione moderata | sì |
| `(0.20, 0.50]` | Traduzione debole | sì |
| `(0.50, 1]` | Intraducibile (rifiuto) | no |

```verum
let verdict: TranslationVerdict = verdict_of(0.10);
match verdict {
    TranslationVerdict.Moderate => print("translation admitted with caveats"),
    _                           => panic("expected Moderate"),
}
assert(verdict_admits(TranslationVerdict.Moderate));
assert(!verdict_admits(TranslationVerdict.Untranslatable));
```

### 7.3 `check_coherence` — discesa di Čech {#7-3-checkcoherence-čech-descent}

Ispeziona le traduzioni a coppie registrate elencate in `translation_pairs`
rispetto a `registry` e verifica la coerenza triangolare/di composizione sulle
sovrapposizioni, restituendo un `CoherenceResult` con le violazioni registrate
e la gravità dell'ostruzione.

Questa è l'**operazione di discesa** che consente a una *rete* di traduzioni
di teorie di formare un quadro globalmente coerente: le traduzioni
concordano sulle sovrapposizioni triple, dunque si incollano in un'unica
sezione globale.

---

## 8. Dove guardare nella codebase {#8-where-to-look-in-the-codebase}

| Superficie | Sorgente |
|---------|--------|
| §10.1 `load_theory` | `core/theory_interop/core.vr` |
| §10.2 `translate` e `TranslationVerdict` | `core/theory_interop/core.vr`, `core/theory_interop/coord.vr` |
| §10.3 `check_coherence` | `core/theory_interop/core.vr` |
| §10.4 `coord_of(α)` e `msfs_coord(...)` | `core/theory_interop/coord.vr` |
| §10.4 `theorem_coord` limite superiore multi-framework | `core/theory_interop/coord.vr` |
| `verum audit --coord` output semplice + JSON | `crates/verum_cli/src/commands/audit.rs` |
| Tipo strutturato `Ordinal` (forma normale di Cantor) | `core/theory_interop/coord.vr` |
| Helper per la preservazione di ε(α) auto-indotto | `core/theory_interop/coord.vr` (`auto_induced_epsilon_coord`, `auto_induced_epsilon_coord_preserves`) |

---

## 9. Ulteriori letture {#9-further-reading}

- [Assiomi di framework](framework-axioms.md) — il sistema `@framework(name,
  citation)` che produce le Articulation consumate qui.
- [Stdlib duale OC / DC](actic-dual.md) — il lato incentrato sulle dipendenze
  della dualità; la sorgente di `Articulation` ed `Enactment`.
- [Igiene dell'articolazione](articulation-hygiene.md) — igiene di superficie
  per costrutti autoreferenziali che interagiscono con il livello
  degli assiomi di framework.
- [Kernel fidato](trusted-kernel.md) — le regole del kernel
  (`K-FwAx`, `K-Refine`) che consumano assiomi di framework.
- La specifica MSFS — definisce il 2-stack dei moduli `𝔐` e la
  proiezione `(Fw, ν, τ)` seguita dall'API di questo modulo. Il
  documento upstream (preprint Sereda, MSFS) è il riferimento
  normativo per i quattro strati `L_Fnd ⊋ L_Cls ⊋ L_Cls_top ⊋ L_Abs`
  e la prova AFN-T che `L_Abs == ∅`.
