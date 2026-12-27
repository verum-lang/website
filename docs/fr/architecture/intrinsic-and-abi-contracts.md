---
sidebar_position: 20
title: Contrats d’intrinsèques, de copie de valeurs et d’ABI
description: Invariants du compilateur et de l’exécutable régissant la distribution d’intrinsèques VBC, les références retournées, la copie de valeurs, les tampons d’octets FFI, l’abaissement multi-cibles et le parcours borné de pile.
locale: "fr"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/fr/docs/architecture/intrinsic-and-abi-contracts"
---

# Contrats d’intrinsèques, de copie de valeurs et d’ABI {#intrinsic-value-copy-abi-contracts}

Verum exécute chaque programme via une unique représentation intermédiaire — le [bytecode VBC](/fr/docs/architecture/vbc-bytecode) — consommée à la fois par l’interpréteur de Niveau 0 et par le backend LLVM AOT de Niveau 1. Comme les deux niveaux doivent observer une sémantique identique sans cales d’exécution cachées, la frontière entre les déclarations du langage, les opcodes VBC, les dispositions mémoire et les ABI étrangères est régie par six contrats architecturaux stricts :

1. **Distribution d’intrinsèques VBC-first** — un registre unique détient l’identité des primitives ; aucune couche intermédiaire C/C++ écrite dans le projet n’existe à quelque niveau que ce soit.
2. **Parcours borné et règle d’interdiction de croissance de pile** — les passes du compilateur et de l’exécutable utilisent des listes de travail bornées explicites sur des piles de threads OS ordinaires.
3. **Contrat des références retournées (`&T`)** — les producteurs natifs effectivement sélectionnés et les reçus de site d’appel déterminent si un registre porte une adresse ou une valeur préchargée.
4. **Contrat de copie de valeurs** — `CloneTyped` copie le stockage détenu selon les déclarations résolues sur sept frontières syntaxiques de copie.
5. **Contrat des tampons d’octets FFI** — les tampons `[Byte; N]` compactés, les tranches `FatRef<T>` à pas réservé et les dispositions `sockaddr` sensibles à la cible traversent proprement l’ABI C.
6. **Invariant d’abaissement multi-cibles** — chaque décision de génération de code spécifique à une plateforme lit le triplet cible du module LLVM, jamais le système d’exploitation ou l’architecture de l’hôte de compilation.

```mermaid
flowchart LR
    Src["Source Verum (.vr)"] --> VBC["Bytecode VBC + TypeRef"]
    Reg["Registre d’intrinsèques<br/>(verum_vbc::intrinsics)"] -. "identité et arité" .-> VBC
    VBC --> T0["Niveau 0 : Interpréteur VBC<br/>gestionnaires d’opcodes directs"]
    VBC --> T1["Niveau 1 : Abaissement LLVM AOT<br/>target_triple.rs + reçus natifs"]
    T0 --> OS["ABI OS documentée<br/>(appels système / libSystem / Win32)"]
    T1 --> OS
```

---

## Démarrage rapide {#quick-start}

Vérifiez dans un extrait exécutable les lectures de champs empruntés et la copie explicite de valeurs à travers la frontière d’un enregistrement :

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. Contrat de distribution d’intrinsèques VBC-first {#vbc-intrinsic-dispatch}

### Modèle mental {#mental-model}

Les primitives du langage et de la bibliothèque standard sont des **intrinsèques VBC** (Verum Bytecode). Le registre d’intrinsèques (`crates/verum_vbc/src/intrinsics/`) détient l’identité canonique et l’arité de chaque opération. L’interpréteur de Niveau 0 exécute directement l’instruction VBC ; le backend de Niveau 1 abaisse la même instruction VBC vers des instructions machine cibles ou de l’IR LLVM.

:::caution{title="Aucune couche intermédiaire C/C++ écrite dans le projet"}
Aucun niveau d’exécution ne peut implémenter une primitive Verum en appelant du code C ou C++ écrit dans le projet, en compilant une cale C en bitcode ou en archive statique, ou en substituant un raccourci Rust hôte opaque. Les liaisons côté hôte du compilateur vers LLVM, LLD et TableGen, ainsi que les ABI OS documentées à la frontière de la plateforme (voir [Architecture sans libc](/fr/docs/architecture/no-libc-architecture)), sont distinctes de l’abaissement des opérations Verum.
:::

La bibliothèque standard déclare les intrinsèques sous deux formes légales :

```verum
// Forme 1 : Enveloppe dotée d’un corps utilisant l’appel @intrinsic(...)
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Forme 2 : Déclaration sans corps portant un nom d’intrinsèque canonique LLVM
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Autorité du corps `@intrinsic` face à la table {#body-intrinsic-vs-table-authority}

Toute fonction publique de la bibliothèque standard dont le corps est un unique appel `@intrinsic("...", args)` **ne doit pas** être également pré-enregistrée dans `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`).

- L’appel `@intrinsic(...)` du corps source constitue l’unique autorité de distribution.
- La table de pré-enregistrement est exclusivement réservée aux alias de méthodes sans corps (tels que les méthodes d’exécution de `Duration`, `Instant`, `Stopwatch`, `PerfCounter` et `DeadlineTimer`) qui n’ont pas de corps Verum parallèle.
- L’identité appelable provient de `intrinsic_name`, tandis que la propriété du source exécutable provient de `has_source_body`. Les appels directs et les appels via des valeurs de fonction de première classe conservent une identité, une arité et des vérifications de capacités identiques.
- Les implémentations natives se lient strictement via l’identité canonique du registre et une ABI vérifiée — un nom de symbole concordant seul n’accorde aucune liaison d’intrinsèque, et les déclarations d’intrinsèques non prises en charge échouent explicitement au lieu de fabriquer des valeurs `Unit` par défaut.

### Exigence d’alias canonique LLVM {#llvm-canonical-alias-requirement}

Chaque déclaration sans corps `@intrinsic("llvm.<name>.<width>")` dans `core/` doit disposer d’un alias correspondant dans `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic`. Sans cette correspondance, l’abaissement d’appel ne peut pas intercepter la déclaration et retombe sur un appel vide sans corps qui retourne `Unit`.

| Attribut canonique LLVM | Entrée canonique du registre |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Discipline d’arité aux sites d’appel {#call-site-arity-discipline}

Chaque site d’appel `@intrinsic("...", args)` doit passer un nombre d’arguments égal au `param_count` de l’entrée du registre. Par exemple, les rotations à deux opérandes (`rotl`, `rotr`) sont distribuées vers `@intrinsic("rotate_left", x, n)` et `@intrinsic("rotate_right", x, n)`, tandis que les décalages en entonnoir à trois opérandes (`fshl`, `fshr`) passent les trois opérandes (`@intrinsic("fshl", a, b, c)`). Le bourrage silencieux par registres nuls ou la troncature d’opérandes sont interdits.

### Architecture de cellule de stockage `static mut` {#static-mut-backing-cell-architecture}

Une déclaration `static` ordinaire détient une cellule de stockage stable pour la durée de vie du programme ; un `@thread_local static` détient une cellule de stockage stable par thread OS natif. La prise d’adresse brute d’un `static` nommé s’abaisse directement en opcodes d’adresse de cellule au lieu de fabriquer un motif de bits de référence encodé par registre :

- `MemSubOpcode::StaticMutAddr` (`0x40`) — encode le registre de destination et un emplacement de déclaration relogé sur 16 bits.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — ajoute une largeur en octets en ligne pour les allocations plates plus larges.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // S'abaisse en StaticMutAddr (0x40) pointant vers la cellule de stockage stable.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Les deux niveaux d’exécution maintiennent les mêmes invariants de stockage :

- Les chargements gérés, affectations, références empruntées (`StaticSlotRef`) et conversions en pointeurs bruts observent exactement la même cellule de stockage alignée à la largeur déclarée — en préservant les entiers signés étroits, l’encodage en octet de `Bool` et les motifs de bits IEEE `Float32`/`Float64`.
- Le démarrage du programme exécute les constructeurs statiques dans l’ordre de déclaration après l’initialisation de l’exécutable ; chaque thread natif exécute ses propres initialiseurs `@thread_local` paresseusement lors de sa première entrée. Un initialiseur terminé conserve sa valeur lors des ré-entrées, tandis qu’un initialiseur en échec peut réessayer après déroulement.
- Des instances d’interpréteur distinctes détiennent des cellules statiques indépendantes.

### Étiquetage des références CBGR et distribution à trois niveaux {#cbgr-reference-tagging-three-tier-dispatch}

Le [modèle de références à trois niveaux](/fr/docs/architecture/cbgr-internals) de Verum abaisse les emprunts selon les garanties d’analyse d’échappement et de preuve de sûreté :

| Niveau | Syntaxe | Surcoût cible | Application |
|---|---|---|---|
| Niveau 0 | `&T`, `&mut T` | `< 15 ns` | Vérification à l’exécution de génération + époque + capacité |
| Niveau 1 | `&checked T`, `&checked mut T` | `0 ns` | Sûreté d’échappement prouvée par le compilateur |
| Niveau 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Obligation explicite de preuve `unsafe` |

Au Niveau 0, l’interpréteur représente les références sous trois formes d’exécution distinctes — plus les projections d’emplacements de tas révocables (`RefField`, `RefFieldNamed`, `RefListElement`) :

1. **Référence de registre CBGR discriminée (`Value::cbgr_regref`)** — émise pour les emprunts de registres de trame (`&x`). Compactée dans `TAG_UNIT` (`0x3`) avec le bit de charge utile 47 comme marqueur discriminateur, le bit 46 comme mutabilité, les bits 24–45 comme compteur de génération sur 22 bits et les bits 0–23 comme indice de registre absolu sur 24 bits (`crates/verum_vbc/src/value.rs`). Comme `TAG_UNIT` avec le bit 47 à 1 est totalement disjoint de `TAG_INTEGER` et de `Value::unit()` (charge utile 0), aucun entier utilisateur — quels que soient son signe ou son ordre de grandeur — ne peut entrer en collision avec une référence de registre ni la contrefaire. Chaque recherche valide à la fois les bornes de trame de registres active (`registers.is_live_slot`) et l’égalité de génération (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Pointeur intérieur de tas / projection d’emplacement** — émis lors de l’emprunt d’un champ d’enregistrement ou d’un élément de conteneur (`&record.field`, `&xs[i]`). Les projections de champs gérées délivrent des tickets de tas révocables enregistrant le propriétaire exact, l’étendue du champ, la génération, l’époque et les capacités ; la libération du propriétaire révoque immédiatement tous les tickets en cours.
3. **`ThinRef<T>`** — structure de tas/CBGR de 16 octets (`ptr`, `generation`, `epoch_and_caps`).

Chaque site de déballage de l’interpréteur (`resolve_arg_value`, distribution de méthode, indexation) doit traiter toutes les formes de références de manière symétrique afin qu’un scalaire emprunté, un champ emprunté et un élément de tranche emprunté se comportent de façon identique.

### Clés de tranche canoniques et symétrie de représentation {#canonical-slice-keys-representation-symmetry}

Deux invariants de distribution complémentaires empêchent toute divergence entre niveaux :

- **Clé de distribution canonique de tranche (`Slice`)** : `implement<T> [T]` dans `core/collections/slice.vr` enregistre chaque méthode de tranche sous le préfixe `Slice` (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Chaque couche de résolution de méthode — génération de code VBC, distribution Niveau 0 et `lower_call_method` Niveau 1 — normalise `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` et `&unsafe [T]` vers `Slice` tout en gardant les tableaux fixes `[T; N]` distincts. L’analyse d’accessibilité préserve également les méthodes `Slice.*` bien que les tranches soient créées par `RefSlice` plutôt que par `New`/`NewG`.
- **Propriété de disposition constructeur–méthode** : toute interception à l’exécution qui substitue une disposition de tas personnalisée pour un type de la bibliothèque standard doit détenir **à la fois** la construction et les lectures de méthodes sous un même prédicat (`WellKnownType::has_builtin_constructor_intercept`), ou n’en détenir aucune. Les types tels que `Channel<T>` et `Once` exécutent leurs corps de bibliothèque standard déclarés de bout en bout lorsqu’aucune interception de disposition unifiée ne couvre toutes les opérations.

---

## 2. Parcours borné et règle d’interdiction de croissance de pile {#bounded-traversal}

Les AST récursifs, les instanciations génériques imbriquées, les définitions de types cycliques et les graphes de valeurs profonds ne doivent jamais risquer un débordement de la pile d’appels hôte.

:::warning{title="Les contournements par croissance de pile sont interdits"}
`stacker`, la commutation dynamique de pile, les piles segmentées et l’augmentation de la taille de pile des threads OS sont interdits dans l’ensemble du compilateur, du précompilateur et de l’exécutable. L’amplification récursive de la pile hôte doit être remplacée par des files de travail explicites adossées au tas et des opérations structurellement bornées.
:::

Chaque domaine récursif suit trois règles :

1. **Listes de travail itératives explicites** : l’unification de types, la planification de copie de valeurs (`copy_plan`), l’analyse de flux de données CFG et la sérialisation parcourent des piles ou files bornées explicites plutôt que de récurser sur la pile d’appels native.
2. **Budgets de ressources finis** : chaque passe bornée définit des plafonds explicites dont l’épuisement produit un diagnostic propre ou un repli conservateur — jamais un comportement indéfini ni une faute de pile.
3. **Validation sur pile ordinaire** : tant les entrées valides profondément imbriquées que les chemins de rejet par limite de ressources sont testés sur des piles de threads OS par défaut (y compris le thread de travail autonome `verum_stdlib_precompiler`).

| Sous-système | Structure bornée | Limites explicites | Comportement à l’épuisement |
|---|---|---|---|
| Copie de valeurs typée (`verum_vbc::copy_plan`) | Pile de travail explicite + journal de transactions | `CopyLimits` : `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (charge utile/stockage) | `CopyFailure::WorkLimit` ou `AllocationLimit` déterministe + annulation complète |
| Reçus d’émission natifs (`verum_codegen`) | Tables compactes de sites/corps par compilation | `131,072` sites, `524,288` mots d’arg, `1,024` args/site, `262,144` instrs/corps | Abandonne proprement les preuves ; repli conservateur |
| Analyse de projection native (`verum_codegen`) | Liste de travail CFG ordonnée + arbre symbolique pré-alloué | `512` nœuds symboliques (profondeur `16`), `4,096` nœuds de faits actifs, `256` registres, `64` objets neufs, `64` états CFG en attente, `16,384` instrs/corps, `32` corps récursifs actifs, `2,000,000` instructions au total | Produit `Unknown` (aucun chargement spéculatif émis) |

---

## 3. Contrat des références retournées (`&T`) {#returned-reference-contract}

### Modèle mental {#mental-model-1}

Considérons un accesseur standard qui retourne une référence dans le stockage détenu par son récepteur :

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

À l’exécution, le type de surface `&Text` ne suffit pas à indiquer au backend natif de Niveau 1 quel mot physique de 64 bits réside dans le registre de destination de l’appelant :

- **Convention ADRESSE d’emplacement** : le registre contient l’adresse de l’emplacement de stockage contenant le descripteur `Text` ; un lecteur de champ ou un consommateur de méthode doit effectuer un chargement avant d’appliquer une disposition, tandis que `*r` ou le retour de `r` consomme directement l’adresse.
- **Convention VALEUR préchargée** : le registre contient déjà la valeur d’élément chargée (étiquetée `InteriorReference::LoadedElement`) ; un lecteur de champ lit directement depuis cette valeur, et un chargement supplémentaire déréférencerait des données utilisateur comme un pointeur.

### Les quatre producteurs natifs {#the-four-native-producers}

Comme la syntaxe seule ne détermine pas de façon univoque l’opcode VBC émis pour un emprunt, le contrat classe les producteurs de références par instruction VBC :

| Forme source | Instruction VBC | Représentation en registre Niveau 0 | Représentation native Niveau 1 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | Ticket d’emplacement de tas révocable | **ADRESSE** d’emplacement |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Emplacement géré ou **ADRESSE** d’octet ABI étrangère | **ADRESSE** de champ |
| `&self.items[i]` (partagée) | `CbgrExtended::RefListElement` (`0x0B`, accès `1`) | Référence d’élément révocable vérifiée | **VALEUR** d’élément préchargée (`LoadedElement`) |
| `&mut self.items[i]` (inscriptible) | `CbgrExtended::RefListElement` (`0x0B`, accès `2`) | Référence d’élément inscriptible vérifiée | **ADRESSE** de stockage + largeur physique d’élément |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | **VALEUR** d’élément préchargée | **ADRESSE** de stockage |

:::note{title="Pourquoi DerefValue diffère selon les niveaux"}
`DerefValue` (`0x1E`) indique qu’un pointeur brut immuable adresse un unique emplacement `Value` Verum (et non un tableau d’enregistrements en disposition C en ligne). Au Niveau 0, le `Deref` générique ne peut pas distinguer une adresse étiquetée entier d’une valeur entière, si bien que `DerefValue` effectue le chargement au niveau du producteur. Au Niveau 1, `Deref` charge déjà via une adresse brute, de sorte que `DerefValue` préserve l’adresse et évite un double déréférencement. Les emprunts mutables (`&mut *p`) conservent toujours leur adresse dans les deux niveaux afin que les écritures atteignent le stockage sous-jacent.
:::

### Pourquoi le `&T` déclaré ne fait pas autorité à lui seul {#why-declared-t-alone-is-not-authority}

L’abaissement natif ne peut pas s’appuyer sur la signature `&T` déclarée — ni même sur la lecture isolée d’un corps VBC — pour décider d’émettre ou non un chargement :

1. **Même orthographe, porteurs différents** : `SliceIter.next` (`RefListElement`) et les itérateurs à pointeur brut (`RefRawAddr` / `0x0D`) déclarent tous deux `-> Maybe<&T>`, mais peuvent transporter des mots de charge utile opposés.
2. **Références enveloppées (`Maybe<&T>`)** : lorsqu’une référence traverse une frontière de retour à l’intérieur d’une charge utile de type somme (`GetVariantData` / `GetVariantDataRef`), l’autorité d’extraction doit être restreinte au propriétaire de somme exact, à l’étiquette de variante et au champ. Un déballage inconditionnel sur `Result<&T, E>` corromprait `Err` (qui occupe également le champ 0), et déballer `Maybe<&mut T>` ferait perdre le stockage en écriture directe.
3. **Le remplacement à l’exécution invalide les hypothèses sur le corps VBC** : si l’abaissement natif redirige un appel vers un intrinsèque ou un assistant d’exécution au lieu du corps VBC source, la lecture du corps VBC non exécuté déduirait une adresse d’emplacement sur un résultat scalaire.

### Reçus d’appel natifs partagés (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Les méthodes résolues statiquement s’abaissent en `Call { func_id }`, les appels génériques s’abaissent en `CallG` et les appels dynamiques/de protocole s’abaissent en `CallM`. Les trois chemins d’émission enregistrent un **reçu d’émission natif** partagé représentant l’appel effectivement émis :

```mermaid
flowchart TD
    Emit["Émission Call / CallG / CallM"] --> Receipt["Reçu d’émission natif<br/>• corps LLVM scellé de l’appelé<br/>• positions d’arguments après adaptation<br/>• porteur de résultat normalisé"]
    Receipt --> Check{"Corps scellé et<br/>producteur prouvé ?"}
    Check -- "Non (remplacé / opaque / cyclique / budget atteint)" --> Noop["Unknown → n’émettre aucun chargement spéculatif"]
    Check -- "SlotAddress + l’appelant veut le contenu" --> Load["Émettre un seul chargement au site d’appel"]
    Check -- "SlotAddress + l’appelant déréférence / écrit / retourne" --> Pass["Conserver l’adresse d’emplacement"]
    Check -- "LoadedElement" --> Mark["Enregistrer InteriorReference::LoadedElement"]
```

- **Rigueur asymétrique du parcours** : le parcours arrière côté appelé depuis `Ret` doit être **sûr** — toute instruction illisible, tout remplacement opaque ou tout retour mixte agit comme une barrière produisant `Unknown` (un faux positif déréférencerait un non-pointeur). Le parcours avant de destinée côté appelant est **non destructif** à travers les branches de flux de contrôle mutuellement exclusives afin qu’un emprunt mutable retourné (comme `MapEntry.or_insert_with`) ne soit jamais pris pour une lecture locale de contenu.
- **Références de champ passées en arguments** : l’abaissement natif de `RefField` peut conserver une valeur de champ chargée pour les lecteurs locaux tout en maintenant une structure auxiliaire d’exécution par alias qui détient l’adresse d’origine du champ (effacée à l’écrasement, propagée sur `Mov`). Les paramètres de référence scalaire, de référence unsafe et mutables en écriture seule reçoivent l’adresse d’origine du champ afin que les remplacements en place (`swap`, `replace`) mettent directement à jour le champ de l’enregistrement propriétaire.
- **Adaptateurs génériques et pas étroits** : un unique adaptateur polymorphe tel que `EnumerateIter.next` ou `SkipIter.next` distribue dynamiquement sur des itérateurs internes hétérogènes (`List<Int>` avec des emplacements de 8 octets contre `&[Byte]` avec un pas de 1 octet). Aucune règle statique au site d’appel ne peut retrouver un pas étroit effacé à travers une profondeur arbitraire d’adaptateurs ; le transport de références d’éléments étroits exige des métadonnées de largeur au niveau du porteur plutôt qu’une estimation au site d’appel.

---

## 4. Contrat de copie de valeurs {#value-copy-contract}

### Modèle mental {#mental-model-2}

En Verum, copier une valeur préserve la source et accorde à la destination la propriété indépendante de chaque composant détenu. Les frontières de propriété sont déterminées exclusivement par les **déclarations de types résolues** (`TypeRef` transporté par `CloneTyped` dans `verum_vbc::copy_plan`), jamais inférées à partir de noms de types courts, d’en-têtes de tas ou de formes de pointeurs bruts.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Copie d’emplacement -> CloneTyped :
                                            //   title et tags copiés en profondeur ;
                                            //   owner conserve la même allocation Shared<Text>.
    let fresh = Document {                  // Temporaire neuf -> déplacé directement, sans copie supplémentaire.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Copie d’emplacement de Shared<Text> -> rétention atomique (+1).
    };
    (independent, fresh)
}
```

### Règles fondamentales de copie {#core-copy-rules}

1. **Les emplacements copient, les temporaires transfèrent** : les liaisons nommées (y compris `self`) et les déréférencements explicites (`*r`) copient lorsque leur type autorise la copie ; les temporaires neufs se déplacent directement vers leur destination. Les propriétaires affines et linéaires transfèrent leur obligation au lieu d’invoquer `CloneTyped`.
2. **Les composants détenus copient selon le type déclaré** : les enregistrements, tuples, charges utiles actives de types somme, tableaux fixes, `Text`, `List<T>`, `Deque<T>` et `Map<K, V>` allouent un stockage détenu indépendant et copient récursivement chaque enfant détenu via `copy_plan`.
3. **La propriété partagée reste partagée** : copier `Shared<T>` retient l’allocation existante via `RetainCopy` (incrément atomique de 1). Copier `Weak<T>` ajoute un observateur (incrément atomique de 2, préservant le bit de réclamation bas du groupe fort utilisé lors de la destruction de la charge utile). Un `Weak<T>` peut encore être copié après la libération du dernier descripteur fort et se met toujours à niveau vers `Maybe.None`.
4. **Les références restent des références** : copier `&T`, `&checked T` ou `&unsafe T` copie le descripteur de référence et ses qualificateurs sans dupliquer ni prolonger la durée de vie du référent.
5. **La permission précède la copie** : une ressource affine ou linéaire, une référence mutable, une déclaration de type non résolue ou une fermeture avec un environnement capturé non détenu n’obtiennent jamais la permission de copie à partir de leur représentation d’exécution. La copie ordinaire de valeur n’invoque jamais une méthode `Clone` arbitraire définie par l’utilisateur.

### Les sept positions syntaxiques de copie {#the-seven-syntactic-copy-positions}

La génération de code VBC émet `CloneTyped` porteur de déclaration à sept frontières syntaxiques (plus les appels `.clone()` structurels vérifiés lorsqu’aucune surcharge de méthode utilisateur ne s’applique) :

| # | Position de copie | Exemple Verum | Sémantique |
|---|---|---|---|
| 1 | Liaison locale | `let b = a;` | Copie l’emplacement `a` ; transfère les temporaires neufs |
| 2 | Affectation | `b = a;` | Copie l’emplacement `a` dans l’emplacement cible `b` |
| 3 | Champ d’enregistrement / raccourci | `Holder { value }` | Copie l’emplacement nommé dans le stockage du champ détenu |
| 4 | Charge utile de somme / champ de variante | `Choice.Value(value)` | Copie la charge utile dans le stockage de la variante active |
| 5 | Argument d’appel avide par valeur | `fn consume(v: Holder)` / `async fn` / `CallM` | Copie l’emplacement copiable à la frontière d’appel ; l’appelé inventorie et nettoie les paramètres par valeur |
| 6 | Résultat de paramètre projeté | `fn take_item(h: Holder) -> Item { h.item }` | Copie le champ/élément projeté avant l’exécution du nettoyage du paramètre englobant |
| 7 | Transmission générique détenue et répétition de tableau | `[seed; count]` (`count > 1`) ou emplacement générique `T` | Copie chaque emplacement sous témoin de type concret ; la répétition à élément unique déplace directement |

La transmission de queue de bloc est régie par `ResultDemand` : lorsqu’une expression englobante consomme la valeur de queue d’un bloc et que cette queue nomme une liaison locale, la liaison est transférée dans le registre de résultat sans déclencher de `DropRef` lexical prématuré ; lorsque la valeur d’un bloc est écartée (comme une instruction d’expression ou un corps de boucle), la variable locale conserve son nettoyage de portée ordinaire.

### Opérations de stockage et garanties transactionnelles {#storage-operations-transactional-guarantees}

| Forme déclarée | Opération de stockage `CloneTyped` |
|---|---|
| Scalaire ou codec `Text` immédiat | Préserve la valeur porteuse sans allocation sur le tas |
| Enregistrement `Text` sur le tas | Alloue un enregistrement et un tampon d’octets indépendants pour le préfixe initialisé (capacité excédentaire omise) ; vérifié par le reçu de stockage du producteur |
| Référence (`&T`, `&checked T`, `&unsafe T`) | Préserve la référence et les qualificateurs sans parcourir le pointé |
| Appelable (`fn(...) -> ...`) | Vérifie le producteur exact à environnement vide et la signature sémantique avant de préserver le porteur ; rejette les captures non détenues |
| Enregistrement ou tuple | Alloue un stockage indépendant et copie chaque champ détenu |
| Type somme | Copie la charge utile de la variante déclarée active dans un stockage indépendant |
| Tableau fixe `[T; N]` | Copie exactement `N` éléments selon la déclaration d’élément (vérification de l’autorisation de lecture, de l’étendue active, du format et de la longueur exacte) |
| `List<T>` ou `Deque<T>` enregistré | Alloue un stockage sous-jacent indépendant et copie les éléments initialisés |
| `Map<K, V>` enregistré | Alloue une table indépendante et copie les clés et valeurs occupées |
| `Shared<T>` / `Weak<T>` enregistré | Alloue une enveloppe de descripteur superficielle et retient atomiquement le compteur via `RetainCopy` (en préservant les droits d’écriture des emplacements lors de l’abaissement natif) |

Chaque exécution de `CloneTyped` est **transactionnelle** :

- La validation du stockage et toutes les nouvelles allocations de charge utile s’achèvent **avant** l’exécution de tout incrément de rétention sur descripteur partagé.
- Les résultats ne sont publiés qu’après réussite de chaque rétention ; en cas d’échec, le stockage nouvellement alloué est libéré et seuls les incréments de rétention de la transaction courante sont annulés.
- Les enfants détenus répétés sont copiés indépendamment ; les cycles à travers le stockage détenu sont rejetés (`CopyFailure::OwnedCycle`), tandis que les cycles à travers `Shared<T>` ou les références ne sont pas parcourus.
- Les codes d’échec (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) ne se replient jamais sur un alias superficiel.
- Les écritures mémoire brutes de largeur fixe (`store_byte`, `store_i32`, `store_i64` et `*ptr = v`) suivent le devenir de l’emplacement adressé et appliquent nativement les autorisations locales d’emprunt en lecture seule en Niveau 1 AOT comme en Niveau 0, en rejetant les écritures via des pointeurs dérivés d’emprunts immuables.

---

## 5. Contrat des tampons d’octets FFI {#ffi-byte-buffer-contract}

### Modèle mental {#mental-model-3}

Les API C et OS étrangères attendent des octets bruts contigus (`void*`, `const uint8_t*`), tandis que les conteneurs Verum génériques stockent des emplacements `Value` de 8 octets encodés par NaN-boxing. Traverser la frontière FFI en toute sûreté nécessite des **tableaux d’octets compactés**, des **tranches à pas réservé** et des **signatures d’enveloppe acceptant des tranches**.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Règle : les enveloppes FFI acceptent &[Byte] / &mut [Byte] et en extraient le pointeur brut à l'intérieur.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Règle : annoter explicitement [Byte; N] pour allouer un stockage compacté TypeId::U8.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### `[Byte; N]` compacté face à `List<Byte>` encodé par NaN-boxing {#packed-byte-n-vs-nan-boxed-list}

| Forme | Représentation sous-jacente | Pas d’élément | Sûr pour `void*` en C ? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | `NewByteArray` compacté (`0x30`, `TypeId::U8`) | `1 octet` contigu | **Oui** |
| `let mut b = [0_u8; N];` (non annoté) | `List` générique (`TypeId::LIST`) | `8 octets` (emplacements `Value` en NaN-boxing) | **Non** (casse l’AOT ; exige un marshalling) |

Les niveaux 0 et 1 placent également les métadonnées d’allocation différemment autour des tableaux compactés :

- **Interpréteur de Niveau 0** : `heap.alloc` préfixe un `ObjectHeader` ; la référence d’objet pointe vers la base de l’en-tête, et la charge utile d’octets contiguë commence à `base + OBJECT_HEADER_SIZE`.
- **LLVM AOT de Niveau 1** : `verum_cbgr_allocate` place le `AllocationHeader` de 32 octets **derrière** le pointeur utilisateur retourné (`user_ptr - 32`). Les décalages positifs depuis le pointeur utilisateur lisent directement les octets de charge utile, et la longueur à la compilation `N` de `[T; N]` est repliée par le frontal sur `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` et `&a`.

### Disposition de `FatRef<T>` à pas réservé {#reserved-stride-fatref-layout}

Les tranches sans taille fixe voyagent dans VBC sous forme de descripteurs `FatRef<T>` de 32 octets (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`) :

```text
Décalage Taille Champ              Signification
-------- ------ -----              -------------
0x00     8 o    ptr                Pointeur de données contiguës (base + en-tête ou données sous-jacentes)
0x08     4 o    generation         Génération d'allocation CBGR attendue
0x0C     4 o    epoch_and_caps     Bits 0..15 : capacités | Bits 16..31 : époque
0x10     8 o    metadata           Nombre d'éléments (tranches) ou pointeur vtable (dyn)
0x18     4 o    offset_from_base   Décalage en octets depuis la base d'allocation (sous-tranches)
0x1C     4 o    reserved           Format de stockage : 0 = emplacements Value, 1/2/4/8 = entiers compactés,
                                   0x84/0x88 = Float32/Float64 compactés
```

Tant `RefSlice` que les consommateurs de tranches (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`) consultent un classificateur de conteneurs unifié (`emit_container_view`) couvrant les cellules de tranches canoniques de 24 octets (`{data@0, len@8, elem@16}`), les paquets `BYTE_SLICE` estampillés (produits par `Text.as_bytes()`) et les objets `List`, tout en respectant le pas d’élément statique émis par le frontal dès lors que le type de tableau est connu statiquement.

### Extraction de pointeur, effacement de taille et emprunt d’enregistrement {#pointer-extraction-unsizing-and-record-borrowing}

- **Coercition en sous-tranche** : un `&arr` / `&mut arr` nu sur tout `[T; N]` s’efface en taille via `RefSlice` vers exactement le même `FatRef` étiqueté par pas que `&arr[..]` / `&mut arr[..]`. Écrire `&buf[..]` / `&mut buf[..]` reste la graphie la plus explicite aux frontières FFI.
- **`.as_ptr()` / `.as_mut_ptr()`** : retourne le pointeur de données contiguës du premier élément tant sur les sous-tranches `&[Byte]` / `&mut [Byte]` que sur les tableaux compactés `[Byte; N]`.
- **Ne jamais utiliser `transmute` sur une tranche** : `transmute(slice)` réinterprète les bits du descripteur `FatRef` de 32 octets au lieu d’extraire `slice.ptr`, ce qui provoque la corruption du descripteur par les écritures C au lieu du tampon.
- **Accepter des tranches, jamais des pointeurs bruts, dans les enveloppes sûres** : les assistants FFI sûrs prennent `&[Byte]` / `&mut [Byte]` et appellent `.as_ptr()` / `.as_mut_ptr()` à l’intérieur de l’enveloppe.
- **Les scalaires et enregistrements ne sont pas des tampons d’octets non typés** : ne jamais transtyper `&scalar as &unsafe Byte` ou `&record as &unsafe Byte` pour une charge utile `void*` brute — sérialiser les octets non typés dans un `[Byte; N]` compacté. Pour les structures C typées, déclarer `@repr(C)` : les accès aux champs par pointeur `(*p).field` utilisent le décalage d’octets de l’ABI cible, et les appels étrangers à signature fixe empruntant un enregistrement concret `@repr(C)` composé de champs booléens et entiers compactent ses emplacements de mots Verum dans un temporaire C aligné puis recopient les champs mutables au retour.
- **Paramètres de sortie mutables pour alias de pointeurs bruts** : prendre `&mut handle as *mut Handle` sur une variable locale ou un paramètre mutable dont le type est un alias de pointeur brut (comme `type Handle is *mut Byte;` ou `PthreadT`) adresse l’emplacement de pile de la liaison plutôt que la valeur de pointeur stockée, permettant aux paramètres de sortie C (`*mut Handle`) d’écrire proprement les descripteurs en retour sur les deux niveaux tout en préservant les vérifications d’emprunt immuable sur `&ptr`.

### Disposition de `sockaddr` par plateforme {#per-platform-sockaddr-layout}

La sérialisation d’adresse de socket (`serialize_socket_addr` et `deserialize_socket_addr` dans `core/net/udp.vr` et `core/net/tcp.vr`) doit correspondre à la disposition en octets du noyau cible :

| Décalage | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (`16` pour IPv4, `28` pour IPv6) | octet bas de `sin_family` (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | octet haut de `sin_family` (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 octets IPv4) | `sin_addr` (4 octets IPv4) |
| `8..15` | `sin_zero` (8 octets nuls) | `sin_zero` (8 octets nuls) |

Lire l’octet `0` sur macOS retourne `sin_len` (`16`), et non `AF_INET` ; des branches conditionnelles de plateforme `@cfg(target_os = ...)` garantissent que la sérialisation et la désérialisation s’accordent toutes deux avec le noyau.

---

## 6. Invariant d’abaissement multi-cibles (`target_triple.rs`) {#cross-target-lowering}

Chaque décision spécifique à une plateforme lors de l’émission d’IR LLVM — numéros d’appels système, dispositions `sockaddr`, constantes d’options de socket, accesseurs à `errno`, primitives futex et planchers de tas pour la plausibilité des pointeurs — **doit inspecter le triplet cible du module LLVM**, jamais des gardes Rust hôtes `#[cfg(target_os = "...")]` ou `#[cfg(target_arch = "...")]`.

:::warning{title="Les gardes #[cfg] de l’hôte cassent la compilation croisée"}
Un `#[cfg(target_os = "...")]` hôte se lie lors de la compilation de `verum_codegen` lui-même, et non lors de l’abaissement du programme d’un utilisateur. Un compilateur macOS ciblant Linux aarch64 émettrait des appels `libSystem` Darwin et des constantes `CLOCK_MONOTONIC` Darwin au lieu d’appels système Linux `svc #0` (`SYS_clock_gettime = 113` sur aarch64 contre `228` sur x86_64) ; un compilateur Linux ciblant Darwin émettrait des trappes noyau Linux brutes dans un binaire Mach-O.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` est l’unique API canonique d’inspection :

| API d’assistance | Portée | Ce qu’elle sélectionne |
|---|---|---|
| `target_is_linux(module)` | `Module` LLVM | Abaissement direct `syscall` / `svc #0` sans libc |
| `target_is_darwin(module)` | `Module` LLVM | ABI Apple `libSystem.B.dylib` (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | `Module` LLVM | ABI `kernel32.dll` + `ntdll.dll` |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | `Module` LLVM | Famille d’ABI BSD (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | `Module` LLVM | Tables d’appels système et abaissement d’instructions propres à l’architecture |
| `target_supports_native_futex(module)` | `Module` LLVM | `__ulock_wait`/`__ulock_wake` Darwin ou `SYS_futex` Linux x86_64/aarch64 |
| `heap_floor(module)` | `Module` LLVM | Plancher de plausibilité des pointeurs (`0x1_0000_0000` sur Darwin ; `0x1_0000` ailleurs) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Chaîne de triplet brute | Sélection préalable au module des drapeaux d’éditeur de liens et de l’exécutable |

---

## Voir aussi {#see-also}

- [Bytecode VBC](/fr/docs/architecture/vbc-bytecode) — encodage des instructions, tables d’opcodes étendus et format binaire du bytecode.
- [Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` et mécanismes de vérification de génération.
- [Génération de code](/fr/docs/architecture/codegen) — chaîne d’abaissement de VBC vers LLVM au Niveau 1.
- [Architecture sans libc](/fr/docs/architecture/no-libc-architecture) — frontières OS strictes des programmes générés et flux de vérification.
- [Architecture en anneaux de la bibliothèque standard](/fr/docs/architecture/stdlib-ring-architecture) — structuration en neuf anneaux de `core/` et précompilation `.vbca`.
