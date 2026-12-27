---
sidebar_position: 10
title: Modèle mémoire
description: "Modèle mémoire de Verum — copie par valeur par défaut, possession affine et linéaire optionnelle, références CBGR à trois niveaux, sémantique de copie de valeur et architecture de l’allocateur."
locale: "fr"
canonicalId: "language/memory-model"
canonicalSha256: "477ec651d0bff1f7"
slug: "/fr/docs/language/memory-model"
---

# Modèle mémoire {#memory-model}

Le modèle mémoire de Verum est conçu autour d’une question centrale : **comment obtenir
une sûreté mémoire garantie sans gymnastique de durées de vie dès le premier jour ?**

## Le modèle mental dès le premier jour {#the-day-1-mental-model}

Trois règles couvrent la quasi-totalité des programmes Verum que vous écrirez :

1. **Les valeurs ordinaires sont copiées par valeur.** Les nombres, les enregistrements (`Point`),
   `List<T>` et `Text` sont sans restriction — affecter `let b = a` ou
   passer `a` à une fonction préserve `a` avec un stockage détenu
   indépendant. Vous n’avez pas à lutter contre un vérificateur d’emprunt pour écrire du code courant.
2. **L’allocation sur le tas et la possession à usage unique sont explicites et optionnelles.** Utilisez
   `Heap<T>` pour une allocation unique sur le tas, `Shared<T>` pour une possession partagée
   à comptage de références atomique, et `type affine` / `type linear`
   lorsqu’une ressource (descripteur de fichier, socket, transaction) ne doit pas être
   dupliquée ni détruite silencieusement.
3. **Les références existent en trois niveaux.** Utilisez par défaut `&T` (Niveau 0, vérifiée
   par génération via CBGR — références générationnelles à capacités, budget cible `< 15 ns`, aucune annotation
   de durée de vie requise). L’analyse d’échappement promeut automatiquement les références
   qui ne s’échappent pas vers `&checked T` (Niveau 1, `0 ns`). Réservez `&unsafe T`
   (Niveau 2, `0 ns`) aux preuves manuelles de sûreté dans du code `unsafe`.

```verum
type Point is { x: Float, y: Float };          // sans restriction : copie par valeur
type affine FileHandle is { fd: Int };         // optionnel : ressource déplaçable uniquement

fn distance_sq(p: &Point) -> Float {           // emprunt de Niveau 0 (&T) — promu s’il ne s’échappe pas
    p.x * p.x + p.y * p.y
}

fn main() {
    let mut a = Point { x: 3.0, y: 4.0 };
    let b = a;                                 // copie de valeur : a et b sont indépendants
    a.x = 0.0;
    assert_eq(b.x, 3.0);                       // b n’est pas affecté

    let d = distance_sq(&b);                   // emprunt sans copie
    assert_eq(d, 25.0);

    let boxed: Heap<Point> = Heap.new(b);      // propriétaire unique sur le tas
    let shared: Shared<Point> = Shared.new(a); // propriétaire à comptage de références atomique
    let shared2 = shared.clone();              // partage la même allocation
    assert_eq(boxed.y, 4.0);
    assert_eq(shared2.y, 4.0);
}
```

Pour les règles VBC (Verum Bytecode) et LLVM de plus bas niveau qui sous-tendent ces trois piliers, consultez
**[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** et le
**[Contrat de copie de valeur](/fr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**.

## Possession et valeurs {#ownership-and-values}

La copie d’une valeur, son emprunt et le transfert d’une ressource obéissent à des
contrats distincts. `Heap<T>` déclare la possession unique d’une
allocation ; `Shared<T>` fournit plusieurs descripteurs propriétaires vers la même
allocation. Une référence emprunte un accès et ne devient pas propriétaire lorsqu’elle
est copiée.

### Profondeur de copie {#copy-depth}

Le **[Contrat de copie de valeur](/fr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
suit la possession déclarée. Une copie typée prise en charge duplique les composants
détenus tout en préservant l’emprunt et le partage explicites :

| Valeur copiée | Contrat de profondeur de copie |
|---------------|--------------------------------|
| Scalaire ou texte immuable | Préserve la valeur. |
| Enregistrement, variante ou tuple | Stockage indépendant, avec copie des champs détenus selon leurs déclarations. |
| Tableau de taille fixe | Éléments indépendants, chacun copié selon son type déclaré. |
| Stockage de collection pris en charge (`List<T>`, `Map<K, V>`, `Deque<T>`) | Stockage sous-jacent indépendant avec copies des éléments détenus initialisés. |
| Référence (`&T`, `&mut T`, …) | Une autre référence vers le même référent ; sa copie ne prolonge pas la durée de vie du référent. |
| `Shared<T>` | Un autre descripteur propriétaire vers la même allocation, avec incrémentation du compteur de références fortes. |

Par exemple, un enregistrement copié possède son enregistrement imbriqué de manière indépendante :

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    assert_eq(copied.leaf.value, 73);
}
```

Un champ détenu déclaré comme `P.Output` hérite ses règles de copie et de nettoyage
de l’implémentation sélectionnée pour `P`. Si `Output` est un enregistrement, ses
champs reçoivent un stockage indépendant lorsque la valeur englobante est copiée. Si
`Output` est affine, la valeur englobante exige également un transfert.
Une information de type associé manquante ou ambiguë empêche l’environnement d’exécution
d’autoriser la copie.

Un champ de référence ou un descripteur partagé conserve sa frontière de partage explicite.
La copie d’un graphe d’objets arbitraire ne constitue donc pas un instantané profondément
isolé. L’environnement d’exécution rejette les cycles passant par du stockage détenu et applique
des limites de travail et d’allocation. Il ne parcourt pas des pointeurs bruts arbitraires
et n’accepte pas silencieusement des déclarations de possession manquantes.

Les ressources à usage unique suivent la
**[discipline affine ou linéaire](/fr/docs/language/linearity)** du type. Ces règles
n’autorisent ni la duplication d’une ressource exclusive ni la création d’une seconde
obligation de destruction. Les frontières sources prises en charge et les limites actuelles
sont décrites [ci-dessous](#move-vs-copy).

## Références : les trois niveaux {#references-the-three-tiers}

### `&T` — gérée (Niveau 0, par défaut) {#t-managed-tier-0-default}

```verum
fn process(x: &User) { ... }
```

- **Ce que c’est** : une référence vérifiée par CBGR.
- **Taille** : 16 octets (`ThinRef<T>`) pour les types de taille connue ; 32 octets
  (`FatRef<T>`) pour les types sans taille fixe (tranches, `dyn`) et les emprunts intérieurs.
- **Coût cible** : une validation de génération/époque par déréférencement, avec
  un budget de conception `< 15 ns` (supprimé à `0 ns` dès que l’analyse d’échappement
  la promeut au Niveau 1).
- **Sûreté** : l’utilisation après libération et la double libération sont détectées à l’exécution.

C’est le choix par défaut. Optez d’abord pour `&T` et laissez le compilateur promouvoir
automatiquement les références qui ne s’échappent pas.

### `&checked T` — vérifiée par le compilateur, coût nul (Niveau 1) {#checked-t-compiler-verified-zero-cost-tier-1}

```verum
fn process(x: &checked User) { ... }
```

- **Ce que c’est** : une référence dont le compilateur a prouvé statiquement qu’elle
  ne peut pas devenir pendante.
- **Taille** : 8 octets (largeur de pointeur).
- **Coût à l’exécution** : `0 ns`.
- **Comment l’obtenir** : l’analyse d’échappement promeut automatiquement `&T` vers `&checked T`
  partout où elle peut prouver la sûreté. Vous pouvez aussi écrire
  `&checked T` explicitement lorsque vous souhaitez que le compilateur impose cette
  preuve ou rejette le code.

### `&unsafe T` — non vérifiée, coût nul (Niveau 2) {#unsafe-t-unchecked-zero-cost-tier-2}

```verum
fn process(x: &unsafe User) { ... }
```

- **Ce que c’est** : une référence non vérifiée reposant sur une preuve manuelle
  de sûreté.
- **Taille** : 8 octets.
- **Coût à l’exécution** : `0 ns`.
- **Sûreté** : garantie par le programmeur — le déréférencement nécessite un bloc
  `unsafe`.

Utilisée pour la FFI, les allocateurs et les boucles internes lorsque l’invariant tient pour
des raisons hors de portée de l’analyse d’échappement.

### Choisir un niveau {#choosing-a-tier}

```text
sûr par défaut :              utilisez &T
critique en performance :     utilisez &T, laissez l’analyse d’échappement promouvoir vers &checked T (ou écrivez &checked T pour le figer)
FFI / preuves manuelles :     utilisez &unsafe T dans unsafe, avec un commentaire // SAFETY:
```

Consultez **[Références](/fr/docs/language/references)** et
**[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** pour les règles complètes
de coercition de niveau, les opcodes VBC et les détails de l’analyse d’échappement.

## Mutabilité {#mutability}

Les références sont immuables par défaut. Variantes mutables :

```verum
&mut T            // référence gérée mutable (Niveau 0)
&checked mut T    // référence vérifiée mutable (Niveau 1)
&unsafe mut T     // référence non vérifiée mutable (Niveau 2)
```

**Règles d’aliasing** :

- Plusieurs références `&T` peuvent coexister — les lectures sont librement partageables.
- Une référence `&mut T` est exclusive — tant qu’elle existe, aucune autre
  référence vers la même valeur ne peut exister.

Il s’agit d’exigences d’aliasing. Une vérification de génération établit la vivacité
pour l’accès qu’elle valide ; elle n’établit pas à elle seule l’accès exclusif
ni le nettoyage correct des ressources. Consultez
**[Références → Durée de vie des ressources](/fr/docs/language/references#resource-lifetime)**
pour les limitations actuelles de durée de vie.

## Pointeurs bruts {#raw-pointers}

```verum
*const T        // pointeur brut immuable
*mut T          // pointeur brut mutable
*volatile T     // lecture volatile (MMIO)
*volatile mut T // écriture volatile (MMIO)
```

Les pointeurs bruts sont de pures adresses — aucune métadonnée de taille, aucune durée de vie, aucune
vérification de génération. Ils interopèrent avec le C via `extern "C"` et les blocs
`ffi` ; leur déréférencement exige `unsafe`.

Un pointeur d’élément renvoyé par un utilitaire conserve sa position dans un tableau
d’enregistrements. Pour un enregistrement multi-champs `Reading`, la lecture ou l’écriture d’un
champ via `*mut Reading` atteint ce champ de l’élément sélectionné,
et `*const Reading` permet la lecture des champs.

Sur les compilations natives macOS, `ptr_write` générique peut laisser un enregistrement
multi-champs partiellement initialisé lorsque sa destination provient de
`base.offset(i)`. Des affectations individuelles de champs sur l’élément alloué
initialisent l’enregistrement de manière fiable sur les deux niveaux d’exécution.

## Allocation sur le tas {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrémente le compteur de références atomique
```

- **`Heap<T>`** — allocation unique sur le tas, détenue en propre.
- **`Shared<T>`** — allocation partagée suivie par CBGR, avec comptage de références atomique.

Les deux types `Heap<T>` et `Shared<T>` fonctionnent aussi bien avec l’interpréteur VBC
qu’en exécution native AOT.

## Libérations et destructeurs {#drops-and-destructors}

Le protocole `Drop` définit le nettoyage d’une valeur détenue :

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

La possession correcte des ressources détermine quelle portée ou quel appel consommateur est
responsable du nettoyage. Copier une valeur ou passer un argument par valeur
n’établit pas à soi seul un nouveau propriétaire doté d’un destructeur
indépendant. Le compilateur de bytecode prend en charge les retours affines explicites depuis
une variable locale directe prouvée et depuis les constructeurs d’agrégats frais pris en charge.
Un transfert de possession dans un argument de fonction ou de méthode ne prouve pas
la possession de son résultat : renvoyer ce résultat, y compris à l’intérieur d’un autre
constructeur, est refusé tant que le producteur du résultat porteur de ressource n’est pas
établi. Un résultat sans restriction peut toujours être renvoyé pendant que
l’appelant nettoie ses variables locales restantes. Le nettoyage différé ou qui s’échappe
restreint également ces chemins de retour. La destruction générale des objets détenus en code natif
reste soumise aux
**[limitations de durée de vie des ressources](/fr/docs/language/references#resource-lifetime)**.

## Déplacement et copie {#move-vs-copy}

Pour les valeurs ordinaires copiables, une copie prise en charge depuis un emplacement nommé laisse
la source disponible : `let b = a` donne à `b` sa propre valeur externe. Un temporaire
frais est transféré directement sans copie supplémentaire. Cette
distinction est indépendante du protocole `Copy` et du transfert de ressource `affine` ou
`linear` ; l’absence de `Copy` ne signifie pas que toute
affectation ou tout argument déplace automatiquement la possession.

L’affectation via une référence mutable remplace la valeur dans l’emplacement de
l’appelant. Dans `*slot = next`, le remplacement devient visible avant l’exécution du
destructeur de l’ancien propriétaire, et le nouveau propriétaire est détruit lorsque sa propre
durée de vie prend fin. Cela s’applique également lorsqu’une autre fonction relaie la
référence. Écraser une valeur `linear` vivante ferait perdre son obligation en
cours, aussi le vérificateur rejette-t-il cette affectation, y compris à travers un
champ.

Un `.clone()` explicite suit le contrat de clonage du type sélectionné. Pour
un enregistrement ordinaire sans méthode `clone` déclarée, le vérificateur inspecte
les types de ses champs avant d’autoriser la VM à copier l’enregistrement externe. Une
référence exclusive, une ressource affine ou un enregistrement imbriqué doté d’un
stockage accessible en écriture empêche ce clonage implicite. Pour doter une valeur imbriquée d’un
propriétaire indépendant, définissez une méthode `clone` qui construit la valeur externe
et copie ses champs détenus. Une méthode déclarée avec un récepteur mutable
exige un accès exclusif. Le clonage champ par champ préserve
toujours les frontières de partage explicites : cloner `Shared<T>` conserve la
même cellule, et copier une référence conserve le même référent. Consultez
**[Dérivations → Clone](/fr/docs/language/meta/derives#clone)** pour les
règles distinctes du générateur de dérivations.

Les appels sources synchrones dotés de déclarations de paramètres complètes établissent
un propriétaire à la frontière de l’argument. Les emplacements copiables conservent le
propriétaire de leur appelant via une copie de valeur déclarée ; les valeurs affines transfèrent la possession,
et les temporaires frais sont transmis directement. Les paramètres par valeur immuables comme mutables
sont nettoyés au retour. Un paramètre renvoyé conserve son
obligation, tandis qu’un champ ou un élément renvoyé est copié avant le nettoyage de son
paramètre englobant. Les références et les adresses brutes ne
transfèrent pas la possession de leur référent.

L’interpréteur ne copie les fonctions et les fermetures vides, y compris celles
stockées dans des enregistrements et des variantes, qu’après avoir vérifié le producteur réel,
la signature sémantique et le reçu d’environnement vivant ; un type de fonction seul
ne suffit pas. Les copies locales et les appels en natif exigent également le
producteur exact à environnement vide ; les écrasements de registres, les jonctions de flot de contrôle et
les opérations intermédiaires qui invalident cette information ne peuvent pas la réutiliser.
Les corps de fermeture déclarent explicitement leur environnement et leurs paramètres utilisateur,
indépendamment de leurs noms générés.

**Limites d’implémentation :** certains arguments de collections interceptés à l’exécution
et certains chemins d’initialisation par répétition utilisent encore d’anciens producteurs de copie. La copie
d’un appelable à l’intérieur d’un agrégat natif reste non prise en charge car sa
charge utile ne conserve pas encore la preuve de producteur requise. Les environnements
d’appelables capturés sans cycle de vie de possession prouvé sont refusés
lors de la copie et du nettoyage des paramètres détenus. Le nettoyage des appelables en natif
exige toujours un reçu de possession d’environnement. Les conventions d’appel d’archive
incompatibles sont refusées avant l’exécution du corps sélectionné ; une
déclaration seule ne certifie pas le nettoyage. Ces frontières ne
qualifient pas toutes les API de collections, tous les cycles de vie de fermetures ni toute destruction native.

Le nettoyage des paramètres ne prouve pas non plus les durées de vie des références. Le vérificateur
peut accepter une référence vers un paramètre passé par valeur stockée dans un état détenu par
l’appelant ; cela ne prolonge pas la durée de vie du paramètre. Une API qui
promet une isolation par instantané doit préciser comment sont traités les références, les descripteurs partagés
et les composants imbriqués mutables ; ni un `.clone()` générique
ni une copie externe réussie n’établit cette promesse.

Pour la spécification complète d’abaissement à travers VBC et LLVM, consultez le
**[Contrat de copie de valeur](/fr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)**
et le
**[Contrat de référence retournée](/fr/docs/architecture/intrinsic-and-abi-contracts#returned-reference-contract)**.

## Récapitulatif {#summary}

| Concept | Syntaxe | Possession / coût à l’exécution |
|---------|---------|---------------------------------|
| Valeur ordinaire | `let b = a;` | Copie par valeur (stockage détenu indépendant) |
| Type affine / linéaire | `type affine T`, `type linear T` | Déplacement uniquement / consommation obligatoire à la compilation (`0 ns`) |
| Référence gérée (Niveau 0) | `&T`, `&mut T` | Objectif `< 15 ns` de vérification CBGR (`0 ns` si promue) |
| Référence vérifiée (Niveau 1) | `&checked T`, `&checked mut T` | `0 ns` (sûreté prouvée par le compilateur) |
| Référence non vérifiée (Niveau 2) | `&unsafe T`, `&unsafe mut T` | `0 ns` (preuve manuelle dans `unsafe`) |
| Pointeur brut | `*const T`, `*mut T` | `0 ns`, nécessite `unsafe` |
| Allocation unique sur le tas | `Heap<T>` | 1 allocation sur le tas + en-tête CBGR |
| Descripteur partagé sur le tas | `Shared<T>` | 1 allocation sur le tas + compteur de références atomique |

## Fonctionnement interne de l’allocation {#allocation-internals}

La conception de l’allocation native repose sur un **allocateur inspiré de mimalloc** à
trois échelles hiérarchiques pour `Heap<T>`, `Shared<T>` et le stockage sous-jacent
des collections. L’allocation AOT générée suit
l’**[architecture sans libc](/fr/docs/architecture/no-libc-architecture)**
(appels système directs de l’OS sous Linux/FreeBSD, `libSystem` sous macOS,
`kernel32`/`ntdll` sous Windows). L’interpréteur hôte peut utiliser les
bibliothèques hôtes tout en préservant la même sémantique de valeurs et de durées de vie. La
structure ci-dessous décrit le modèle d’allocation plutôt qu’une ABI de représentation figée.

### Hiérarchie à trois niveaux {#three-tier-hierarchy}

```text
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — par thread, stocké dans un emplacement de contexte TLS. Détient 73 files
  de pages ainsi qu’un tableau d’accès direct pour les allocations ≤ 1 KiB. Aucun verrou sur
  le chemin rapide.
- **Segment** — un bloc de 32 MiB adossé à un unique `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Suit lesquelles
  de ses 512 tranches de 64 KiB sont engagées et lesquelles sont planifiées pour
  la purge.
- **Page** — une seule classe de taille par page. Trois listes libres :
  locale au thread (`free`), locale différée (`local_free`) et
  inter-threads (`xthread_free`, atomique).

### 73 classes de taille (4 sous-paliers par octave) {#73-size-classes-12-5-spacing}

| Plage            | Classes | Espacement |
|------------------|---------|------------|
| 8 – 64 B         | 8       | paliers exacts de 8 octets |
| 80 – 1 024 B     | 16      | logarithmique, 4 paliers par octave |
| 1 280 B – 64 KiB | 24      | logarithmique, 4 paliers par octave |
| 80 KiB – 4 MiB   | 24      | logarithmique, 4 paliers par octave |
| 5 MiB            | 1       | palier régulier supérieur (`5 242 880` B) |
| > 5 MiB          | —       | palier `huge` — segment dédié |

Classes d’allocation :

| Classe | Taille    | Taille de page |
|--------|-----------|----------------|
| small  | ≤ 8 KiB   | 64 KiB |
| medium | ≤ 64 KiB  | 512 KiB |
| large  | ≤ 5 MiB   | dédiée |
| huge   | > 5 MiB   | segment dédié |

### Chemin rapide (~7 instructions) {#fast-path-7-instructions}

Pour une petite allocation, la séquence est : charger `CURRENT_HEAP` depuis le TLS,
indexer le tableau d’accès direct par taille en mots, dépiler la tête de la
liste libre locale au thread et incrémenter `used`. Aucune opération atomique, aucun verrou, aucun
appel système.

### Libérations inter-threads {#cross-thread-frees}

Libérer un bloc dont le thread propriétaire n’est pas le thread courant pousse le
bloc sur `page.xthread_free` au moyen d’un unique CAS. Le thread propriétaire
draine cette liste paresseusement lors de sa prochaine allocation depuis cette page. Cela
maintient des chemins de libération symétriques sans faire rebondir une ligne de cache à chaque libération.

### Abandon de segments {#segment-abandonment}

Lorsqu’un thread se termine, ses segments sont **abandonnés** plutôt que
libérés immédiatement — leur `thread_id` est mis à 0. Un autre thread qui
désalloue un bloc dans un segment abandonné peut s’approprier la possession par CAS
et récupérer les pages vivantes du segment dans son propre tas.

### Purge différée {#lazy-purging}

Lorsqu’une page se vide, ses tranches sont ajoutées à un `purge_mask` avec un
horodatage. Une passe de purge émet `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS) ou `VirtualFree(MEM_DECOMMIT)` (Windows) une fois la fenêtre de grâce de 10 ms
écoulée, maintenant la mémoire de travail résidente lors des
pics transitoires d’allocation.

### Intégration CBGR {#cbgr-integration}

L’allocation renvoie un triplet `(ptr, generation, epoch)` :

- **`ptr`** identifie l’emplacement,
- **`generation`** est la génération de base de la page augmentée du compteur de
  génération du bloc,
- **`epoch`** est l’époque enregistrée lors de l’initialisation de la page (une
  allocation `huge` dédiée utilise la génération et l’époque stockées dans son en-tête de
  segment).

Une `ThinRef<T>` stocke `(ptr, generation, epoch_caps)` sur 16 octets
(`FatRef<T>` occupe 32 octets pour les références sans taille fixe et les références intérieures). Au
déréférencement, le chemin de validation charge de manière atomique le mot combiné
`generation` et `epoch` de l’en-tête d’allocation et déclenche une trappe si l’un ou l’autre a
avancé. La libération d’un bloc incrémente la génération de son emplacement, de sorte que toute
référence encore en circulation détecte la discordance lors de son déréférencement suivant.

### Objectifs de performance {#performance-targets}

| Opération                              | Budget cible |
|----------------------------------------|--------------|
| Petite allocation, chemin chaud        | `< 20 ns` |
| Petite allocation, à froid (nouvelle page) | `< 100 ns` |
| Grande allocation                      | `< 5 µs` |
| Libération locale au thread            | `< 15 ns` |
| Libération inter-threads               | `< 50 ns` |
| Validation de déréférencement CBGR     | `< 15 ns` (`0 ns` lorsque promue vers `&checked T`) |
| Surcoût mémoire                        | `< 5 %` |

Passage à l’échelle : les chemins rapides locaux au thread s’exécutent sans contention jusqu’à ~32
cœurs ; au-delà, la récupération des segments abandonnés prédomine.

## Voir aussi {#see-also}

- **[Modèle mental et pierre de Rosette](/fr/docs/getting-started/mental-model)** — la copie par valeur par défaut et les références à trois niveaux en un coup d’œil.
- **[Références](/fr/docs/language/references)** et **[CBGR](/fr/docs/language/cbgr)** — guides utilisateur sur les références et CBGR.
- **[Linéarité](/fr/docs/language/linearity)** — types de ressources substructurales `affine` et `linear`.
- **[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)** — en-têtes, bits de capacité, passes d’analyse d’échappement et opcodes VBC.
- **[Contrats d’intrinsèques, de copie de valeur et d’ABI](/fr/docs/architecture/intrinsic-and-abi-contracts#value-copy-contract)** — contrats VBC/LLVM de copie de valeur et de référence retournée.
- **[Niveaux d’exécution → coûts mémoire](/fr/docs/architecture/runtime-tiers#memory-costs-across-tiers)** — comptabilité des coûts de l’allocateur à travers les niveaux d’exécution.
