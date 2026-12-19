---
sidebar_position: 10
title: Modèle mémoire
description: "Documentation Verum : Modèle mémoire."
locale: "fr"
canonicalId: "language/memory-model"
canonicalSha256: "c79ca7129b4f8088"
slug: "/fr/docs/language/memory-model"
---

# Modèle mémoire {#memory-model}

Le modèle mémoire de Verum est conçu autour d’une seule question : **comment obtenir une
sûreté garantie sans la gymnastique des durées de vie ?**

La réponse comporte trois volets :

1. Un **modèle de références à trois niveaux** qui vous permet de choisir le compromis sûreté /
   performance par référence.
2. **CBGR** — CBGR (références générationnelles à capacités) — une vérification rapide
   à l’exécution qui empêche l’utilisation après libération (*use-after-free*). Mesurée à
   **1,2–1,7 ns** sur le benchmark `production_targets`, bien en deçà de l’objectif de conception
   ≤ 15 ns.
3. **L’analyse d’échappement** qui promeut les références CBGR en références
   vérifiées à coût nul dès qu’elle peut prouver que la vérification est superflue.

## Possession et valeurs {#ownership-and-values}

Copier une valeur, l’emprunter et transférer une ressource obéissent à des contrats
distincts. `Heap<T>` déclare la possession unique d’une allocation ;
`Shared<T>` fournit plusieurs poignées propriétaires vers la même allocation.
Une référence emprunte l’accès et ne devient pas propriétaire lorsqu’elle est copiée.

### Profondeur de copie {#copy-depth}

Le [contrat de copie de valeur](https://github.com/verum-lang/verum/blob/main/docs/architecture/value-copy-contract.md)
suit la possession déclarée. Une copie typée prise en charge duplique les composants
possédés tout en préservant l’emprunt et le partage explicites.

| Valeur copiée | Contrat de profondeur de copie |
|---|---|
| Scalaire ou texte immuable | Préserver la valeur. |
| Enregistrement, variante ou tuple | Stockage indépendant, avec les champs possédés copiés selon leurs déclarations. |
| Tableau fixe | Éléments indépendants, chacun copié selon son type déclaré. |
| Stockage de collection pris en charge | Stockage sous-jacent indépendant contenant des copies des éléments possédés initialisés. |
| Référence | Une autre référence vers le même référent ; la copier ne prolonge pas la durée de vie du référent. |
| `Shared<T>` | Une autre poignée propriétaire vers la même allocation, avec incrémentation du compteur de références fortes. |

Par exemple, un enregistrement copié possède son enregistrement imbriqué de manière indépendante :

```verum
type Leaf is { value: Int };
type Branch is { leaf: Leaf };

fn main() -> Int {
    let mut original = Branch { leaf: Leaf { value: 73 } };
    let copied = original;
    original.leaf.value = 0;
    copied.leaf.value // 73
}
```

Un champ possédé déclaré comme `P.Output` tire ses règles de copie et de nettoyage de
l’implémentation sélectionnée pour `P`. Si `Output` est un enregistrement, ses champs obtiennent un
stockage indépendant lorsque la valeur englobante est copiée. Si `Output` est affine,
la valeur englobante exige également un transfert. Une information de type associé
manquante ou ambiguë empêche l’environnement d’exécution d’autoriser une copie.

Un champ de référence ou une poignée partagée conserve sa frontière de partage explicite.
Copier un graphe d’objets arbitraire ne produit donc pas un instantané profondément isolé.
L’environnement d’exécution rejette les cycles passant par du stockage possédé et applique des limites
de travail et d’allocation. Il ne parcourt pas de pointeurs bruts arbitraires et n’accepte pas
silencieusement des déclarations de possession manquantes.

L’utilisation des ressources suit la [discipline affine ou linéaire](/fr/docs/language/linearity) du type.
Ces règles n’autorisent pas la duplication d’une ressource exclusive ni la création d’une
seconde obligation de destruction. Les limites de source prises en charge et les
limitations restantes sont décrites [ci-dessous](#move-vs-copy).

## Références : les trois niveaux {#references-the-three-tiers}

### `&T` — gérée (par défaut) {#t-managed-default}

```verum
fn process(x: &User) { ... }
```

- **Ce que c’est** : une référence vérifiée par CBGR.
- **Taille** : 16 octets (`ThinRef`) pour les types dimensionnés, 32 octets (`FatRef`) pour les non dimensionnés.
- **Coût à l’exécution** : une vérification de génération par déréférencement — **1,2–1,7 ns**
  dans `cargo bench -p verum_cbgr --bench production_targets`, par rapport à un objectif de conception ≤ 15 ns.
- **Sûreté** : l’utilisation après libération et la double libération sont détectées à l’exécution.

C’est le choix par défaut. Utilisez-le sauf si vous avez une raison de ne pas le faire.

### `&checked T` — vérifiée par le compilateur, coût nul {#checked-t-compiler-verified-zero-cost}

```verum
fn process(x: &checked User) { ... }
```

- **Ce que c’est** : le compilateur a prouvé que cette référence ne peut pas pendre dans le vide (*dangle*).
- **Taille** : 8 octets (pointeur brut).
- **Coût à l’exécution** : nul.
- **Comment l’obtenir** : l’analyse d’échappement promeut automatiquement `&T` en `&checked T`
  dès qu’elle peut prouver la sûreté. Vous pouvez aussi demander
  `&checked` explicitement, auquel cas le compilateur _doit_ le prouver
  ou rejeter le code.

### `&unsafe T` — non vérifiée, coût nul {#unsafe-t-unchecked-zero-cost}

```verum
fn process(x: &unsafe User) { ... }
```

- **Ce que c’est** : une référence dont vous garantissez la sûreté.
- **Taille** : 8 octets.
- **Coût à l’exécution** : nul.
- **Sûreté** : aucune — vous affirmez que la référence est vivante.

Utilisée pour la FFI, la gestion manuelle de la mémoire et le code critique en performance
où le compilateur ne peut pas prouver ce que vous savez. Nécessite un bloc `unsafe`
pour être déréférencée.

### Choisir {#choosing}

```
sûr par défaut :     utilisez &T
critique en vitesse : utilisez &T, laissez l’analyse d’échappement promouvoir en &checked
FFI / pointeurs bruts : utilisez &unsafe T, justifiez par un commentaire
```

## Mutabilité {#mutability}

Les références sont immuables par défaut. Variantes mutables :

```verum
&mut T            // référence gérée mutable
&checked mut T    // référence vérifiée mutable
&unsafe mut T     // référence non sûre mutable
```

**Règles d’aliasing** :
- Plusieurs `&T` peuvent coexister — les lectures sont librement partageables.
- Un `&mut T` est exclusif — tant qu’il existe, aucune autre référence vers
  la même valeur ne peut exister.

Ce sont des exigences d’aliasing. Une vérification de génération établit la vivacité
pour l’accès qu’elle valide ; elle n’établit pas à elle seule un accès exclusif
ni un nettoyage correct des ressources. Voir
[références](/fr/docs/language/references#resource-lifetime) pour les
limitations actuelles de durée de vie.

## Pointeurs bruts {#raw-pointers}

```verum
*const T        // pointeur brut immuable
*mut T          // pointeur brut mutable
*volatile T     // lecture volatile
*volatile mut T // écriture volatile
```

Les pointeurs bruts sont de pures adresses — sans taille, sans durée de vie, sans génération.
Ils interopèrent avec C via `extern "C"`. Le déréférencement nécessite
`unsafe`.

Un pointeur d’élément retourné par un utilitaire conserve sa position dans un tableau
d’enregistrements. Pour un enregistrement à trois champs `Reading`, lire ou écrire un champ
via `*mut Reading` atteint ce champ de l’élément sélectionné. Un pointeur
de type `*const Reading` permet de lire les champs.

Sur les compilations natives macOS, l’appel générique `ptr_write` peut laisser un
enregistrement à plusieurs champs partiellement initialisé lorsque sa destination provient de `base.offset(i)`.
Les affectations individuelles de champs sur l’élément alloué initialisent l’enregistrement
dans les deux niveaux d’exécution.

## Allocation sur le tas {#heap-allocation}

```verum
let leaf: Tree = Tree.Leaf(42);
let boxed: Heap<Tree> = Heap.new(leaf);
let shared: Shared<Config> = Shared.new(load_config());
let cloned = shared.clone();   // incrémente le compteur de références
```

- `Heap<T>` — allocation sur le tas unique et possédée.
- `Shared<T>` — comptée par références de manière atomique, suivie par CBGR.

:::note{title="Statut (0.1.0)"}

La construction à l’exécution de `Shared<T>` fonctionne à la fois dans l’interpréteur de Niveau 0
et en AOT, y compris `Shared<Int>.new(42)`, `Shared<Bool>.new(true)`
et `Shared<Text>.new("hello")`. Le plantage antérieur au démarrage de l’interpréteur
a été attribué à deux bogues combinés de génération de code (propriété de disposition TypeExpr
+ distribution de méthode statique sur les récepteurs `Foo<T>.method(...)`)
et est corrigé.

:::

## Destructions et destructeurs {#drops-and-destructors}

Le protocole `Drop` définit le nettoyage d’une valeur possédée :

```verum
implement Drop for File {
    fn drop(&mut self) {
        unsafe { close(self.fd); }
    }
}
```

Une possession correcte des ressources doit déterminer quelle portée ou quel appel consommateur
est responsable du nettoyage. Copier une valeur ou passer un argument par
valeur n’établit pas à lui seul un nouveau propriétaire doté d’un destructeur
indépendant. Le compilateur bytecode prend en charge les retours affines explicites depuis une
variable locale directe prouvée et depuis des constructeurs d’agrégats frais pris en charge. Un
transfert de possession vers un argument de fonction ou de méthode ne prouve pas la possession
de son résultat : retourner ce résultat, y compris à l’intérieur d’un autre constructeur,
est refusé tant que le producteur de résultat porteur de ressource n’est pas établi. Un
résultat non restreint peut toujours être retourné tandis que l’appelant nettoie ses
variables locales restantes. Le nettoyage différé ou qui s’échappe
restreint également ces chemins de retour. La destruction générale d’objets possédés en natif
reste soumise aux
[limitations de durée de vie des ressources](/fr/docs/language/references#resource-lifetime).


## Déplacement contre copie {#move-vs-copy}

Pour les valeurs ordinaires copiables, une copie prise en charge depuis un emplacement nommé laisse
la source disponible : `let b = a` donne à `b` sa propre valeur externe. Un
temporaire peut être utilisé directement sans copie supplémentaire. Cette distinction
est distincte du protocole `Copy` et du transfert de ressource affine ou
linéaire ; l’absence de `Copy` ne signifie pas que chaque affectation ou argument
déplace automatiquement la possession.

Affecter via une référence mutable remplace la valeur dans l’emplacement de
l’appelant. Dans `*slot = next`, le remplacement devient visible avant que le destructeur
de l’ancien propriétaire ne s’exécute. Le nouveau propriétaire est détruit lorsque sa propre durée de vie
prend fin. Cela s’applique également lorsqu’une autre fonction transmet la référence.
Écraser une valeur linéaire vivante ferait perdre son obligation en suspens, donc
le vérificateur rejette cette affectation, y compris à travers un champ.

Un `.clone()` explicite suit le contrat de clonage du type sélectionné.
Pour un enregistrement ordinaire sans méthode `clone` déclarée, le vérificateur inspecte les
types de ses champs avant d’autoriser la VM à copier l’enregistrement externe. Une référence
exclusive, une ressource affine ou un enregistrement imbriqué doté d’un stockage accessible en écriture
empêche ce clonage implicite. Pour donner à une valeur imbriquée un propriétaire indépendant,
définissez une méthode `clone` qui construit la valeur externe et copie ses champs
possédés. Une méthode déclarée avec un récepteur mutable requiert un accès exclusif.
Le clonage champ par champ préserve toutefois tout partage spécifié par ces
champs : un clone de `Shared<T>` conserve la même cellule, et une référence copiée
conserve le même référent. Voir [dérivations](/fr/docs/language/meta/derives#clone)
pour le statut et la sémantique distincts du générateur.

Les appels sources synchrones dotés de déclarations de paramètres complètes établissent un
propriétaire à la frontière d’argument. Les emplacements copiables conservent le propriétaire de leur appelant
via une copie de valeur déclarée ; les valeurs affines transfèrent la possession, et les
temporaires frais passent directement. Les paramètres de valeur immuables comme mutables sont
nettoyés au retour. Un paramètre retourné conserve son obligation, tandis qu’un
champ ou élément retourné est copié avant que son paramètre englobant ne soit nettoyé.
Les références et adresses brutes ne transfèrent pas la possession de leur référent.

L’interpréteur ne copie les fonctions et les fermetures vides, y compris celles stockées dans des
enregistrements et des variantes, qu’après avoir vérifié le producteur réel, la signature
sémantique et le reçu d’environnement vivant. Un type de fonction seul est insuffisant.
Les copies locales et les appels natifs exigent également le producteur exact à environnement vide ;
les écrasements de registres, les jonctions de flot de contrôle et les opérations intermédiaires qui invalident
cette information ne peuvent pas la réutiliser. Les corps de fermetures déclarent explicitement leur
environnement et leurs paramètres utilisateur, indépendamment de leurs noms générés.

**Limites d’implémentation :** certains arguments de collections interceptés à l’exécution et
certains chemins d’initialisation répétée utilisent encore d’anciens producteurs de copie. Copier un appelable
à l’intérieur d’un agrégat natif reste non pris en charge car sa charge utile ne conserve pas encore
la preuve de producteur requise. Les environnements appelables capturés sans
cycle de vie de possession prouvé sont refusés lors de la copie et du nettoyage des paramètres
possédés. Le nettoyage d’appelable natif exige encore un reçu de possession d’environnement.
Les conventions d’appel d’archive incompatibles sont refusées avant l’exécution du corps
sélectionné ; une déclaration seule ne certifie pas le nettoyage. Ces frontières ne
qualifient pas toutes les API de collections, les cycles de vie de fermetures ni la destruction native.

Le nettoyage des paramètres ne prouve pas non plus les durées de vie des références. Le vérificateur peut
accepter une référence vers un paramètre par valeur stocké dans un état possédé par l’appelant ; cela
ne prolonge pas la durée de vie du paramètre. Une API qui promet une isolation
par instantané doit préciser comment les références, poignées partagées et composants imbriqués
mutables sont traités ; ni un `.clone()` générique ni une copie externe réussie
n’établissent cette promesse.

## Résumé {#summary}

| Concept | Syntaxe | Coût |
|---------|---------|------|
| Référence gérée | `&T` | vérification CBGR de 1,2–1,7 ns (objectif ≤ 15 ns) |
| Référence vérifiée | `&checked T` | 0 ns |
| Référence non sûre | `&unsafe T` | 0 ns |
| Variantes mutables | `&mut T`, `&checked mut T`, ... | identique ci-dessus |
| Pointeur brut | `*const T`, `*mut T` | 0 ns, requiert `unsafe` |
| Tas (*Heap*) | `Heap<T>` | 1 allocation, en-tête CBGR |
| Partagé (*Shared*) | `Shared<T>` | 1 allocation, compteur de références atomique |

## Fonctionnement interne de l’allocation {#allocation-internals}

La conception de l’allocation native repose sur un **allocateur inspiré de mimalloc** à
trois échelles hiérarchiques pour `Heap<T>`, `Shared<T>` et le stockage sous-jacent des
collections. L’allocation AOT générée doit respecter le
[contrat sans libc](/fr/docs/architecture/no-libc-architecture), qui exige encore
de vérifier l’exécutable natif complet. L’interpréteur hôte
peut utiliser les bibliothèques hôtes tout en préservant la même sémantique de valeur et de durée
de vie. La structure ci-dessous décrit le modèle d’allocation plutôt
qu’une ABI de représentation stable.

### Hiérarchie à trois niveaux {#three-tier-hierarchy}

```
Heap (thread-local)  →  Segment (32 MiB)  →  Page (64 KiB / 512 KiB)
```

- **Heap** — par thread, stocké dans un emplacement de contexte TLS. Possède 73 files de
  pages ainsi qu’un tableau à accès direct pour les allocations ≤ 1 Kio. Aucun verrou
  sur le chemin rapide.
- **Segment** — un bloc de 32 Mio adossé à un seul appel `mmap` (Linux) /
  `mach_vm_allocate` (macOS) / `VirtualAlloc` (Windows). Suit lesquelles
  de ses 512 tranches de 64 Kio sont engagées (*committed*) et lesquelles sont planifiées
  pour la purge.
- **Page** — une seule classe de taille par page. Trois listes libres :
  locale au thread (`free`), différée locale (`local_free`) et
  inter-threads (`xthread_free`, atomique).

### 73 classes de taille (espacement de 12,5 %) {#73-size-classes-12-5-spacing}

| Plage            | Classes | Espacement |
|------------------|---------|------------|
| 8 – 64 o         | 8       | paliers exacts de 8 octets |
| 80 – 1 024 o     | 16      | logarithmique, 12,5 % |
| 1 280 o – 64 Kio | 32      | logarithmique |
| 80 Kio – 4 Mio   | 16      | logarithmique |
| > 5 Mio          | 1       | palier `huge` — segment dédié |

Classes d’allocation :

| Classe | Taille      | Taille de page |
|--------|-------------|----------------|
| small  | ≤ 8 Kio     | 64 Kio         |
| medium | ≤ 64 Kio    | 512 Kio        |
| large  | ≤ 16 Mio    | dédiée         |
| huge   | > 16 Mio    | segment dédié  |

### Chemin rapide (~7 instructions) {#fast-path-7-instructions}

Pour une petite allocation, la séquence est : charger `CURRENT_HEAP` depuis le TLS,
indexer le tableau à accès direct par taille de mot, dépiler la tête de la
liste libre locale au thread, incrémenter `used`. Ni atomiques, ni verrous, ni
appels système.

### Libérations inter-threads {#cross-thread-frees}

Libérer un bloc dont le thread propriétaire n’est pas le thread courant pousse le
bloc dans `page.xthread_free` avec un unique CAS. Le thread propriétaire
draine cette liste paresseusement la prochaine fois qu’il alloue depuis cette page. Cela
garde les chemins de libération symétriques sans faire rebondir une ligne de cache à chaque libération.

### Abandon de segment {#segment-abandonment}

Lorsqu’un thread se termine, ses segments sont **abandonnés** plutôt que libérés
— leur `thread_id` est mis à 0. Un autre thread qui désalloue un
bloc dans un segment abandonné peut en revendiquer la possession par CAS et récupérer
les pages vivantes du segment dans son propre tas.

### Purge paresseuse {#lazy-purging}

Lorsqu’une page se vide, ses tranches sont ajoutées à un `purge_mask` avec un
horodatage. Une passe de purge émet `madvise(MADV_FREE)` (Linux), `MADV_FREE`
(macOS) ou `VirtualFree(MEM_DECOMMIT)` (Windows) une fois que la fenêtre de grâce de 10 ms
s’est écoulée. Cela conserve l’ensemble de travail mémoire en RAM
lors des pics d’allocation transitoires.

### Intégration CBGR {#cbgr-integration}

L’allocation retourne un triplet `(ptr, generation, epoch)` :

- **ptr** identifie l’emplacement,
- **generation** est la génération de base de la page plus l’octet de génération du bloc,
- **epoch** est la valeur stockée lors de l’initialisation de la page. Une allocation `huge` dédiée utilise la génération et l’époque dans l’en-tête de son segment.

Une `ThinRef<T>` stocke `(ptr, generation, epoch_caps)` sur 16 octets ; au
déréférencement, elle relit les trois atomiques et échoue à la vérification si l’un ou l’autre
a avancé. Libérer un bloc incrémente la génération de son emplacement, de sorte que toute
référence en suspens vers celui-ci observe la discordance lors de son prochain déréférencement.

### Objectifs de performance {#performance-targets}

| Opération                              | Objectif |
|----------------------------------------|----------|
| petite allocation, chemin chaud        | < 20 ns  |
| petite allocation, froid (nouvelle page)| < 100 ns|
| grande allocation                      | < 5 µs   |
| libération locale au thread            | < 15 ns  |
| libération inter-threads               | < 50 ns  |
| validation de déréférencement CBGR     | < 5 ns   |
| surcoût mémoire                        | < 5 %    |

Extensibilité : chemins rapides locaux au thread sans contention jusqu’à ~32
cœurs ; au-delà, la récupération de segments abandonnés domine.

Pour le fonctionnement interne de CBGR, voir **[CBGR](/fr/docs/language/cbgr)** et
**[Fonctionnement interne de CBGR](/fr/docs/architecture/cbgr-internals)**. Pour
la comptabilisation des coûts au niveau de l’allocateur à travers les niveaux d’exécution, voir
**[Niveaux d’exécution → coûts mémoire](/fr/docs/architecture/runtime-tiers#memory-costs-across-tiers)**.
