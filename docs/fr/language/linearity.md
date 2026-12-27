---
sidebar_position: 8
title: Types linéaires et affines
description: Ressources consommées exactement une fois ou au plus une fois au niveau du système de types, appliquées à la compilation sans aucun coût à l’exécution.
locale: "fr"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/fr/docs/language/linearity"
---

# Linéarité — types linéaires et affines {#linearity-linear-and-affine-types}

> **En bref.** Une valeur *linéaire* doit être consommée **exactement une fois**. Une
> valeur *affine* peut être consommée **au plus une fois**. Une valeur ordinaire
> est **non restreinte** (utilisée zéro fois ou plus). La linéarité est une
> propriété de compilation — elle disparaît à l’exécution.

```verum
type affine FileHandle is { fd: Int };   // peut être abandonnée, ne peut pas être dupliquée
type linear Promise<T> is { pending: Shared<Cell<T>> }; // doit être résolue
type Point is { x: Int, y: Int };        // ordinaire — duplication/destruction libre
```

:::caution{title="Nettoyage des ressources"}
Les modificateurs de ressource contraignent la manière dont une valeur peut être utilisée ; ils n’établissent pas, à eux seuls, que son destructeur s’exécute correctement sur chaque chemin d’exécution. L’interpréteur et l’AOT natif prennent tous deux en charge la déstructuration de tuples affines et linéaires possédés (`let (key, value) = entry;`, y compris le motif partiel `(key, _)`), et l’interpréteur prend en charge les transferts depuis des variables locales affines résolues vers des enregistrements et des variantes. Les appels génériques, la possession par un pool et la destruction automatique générale dans les programmes natifs restent incomplets. Vérifiez le contrat de nettoyage de l’API concernée avant de compter sur la sortie de portée pour fermer un descripteur ou libérer un verrou. Voir [l’état de l’implémentation](#implementation-status).
:::

## Démarrage rapide {#quick-start}

Déclarez une ressource `affine` (libérée en toute sécurité à la sortie de
portée) aux côtés d’une ressource `linear` (`OneTimeTicket`) qui doit être
consommée exactement une fois par `redeem` :

```verum
type affine SessionLease is { id: Int };
type linear OneTimeTicket is { code: Int };

fn redeem(ticket: OneTimeTicket) -> Int {
    ticket.code
}

fn main() {
    let lease = SessionLease { id: 7 };
    assert_eq(lease.id, 7);

    let ticket = OneTimeTicket { code: 9001 };
    let code = redeem(ticket);
    assert_eq(code, 9001);
    print(f"linearity ok: code={code}");
}
```

## Pourquoi la linéarité ? {#why-linearity}

La plupart des systèmes de types suivent **ce qu’est** une valeur. La linéarité ajoute une
question orthogonale : **combien de fois** vous pouvez l’utiliser. C’est
exactement la question que l’on pose lorsqu’une valeur représente une *ressource* :

| Ressource | Problème sans linéarité | Contrat de ressource visé |
|---|---|---|
| Descripteur de fichier | Double fermeture / fuite | La fermeture s’exécute **exactement** (linéaire) ou **au plus** (affine) une fois |
| Garde de verrou | Déverrouillage double / jamais effectué | `MutexGuard` ne peut pas s’échapper de la région qui a pris le verrou |
| Connexion réseau | Fuites de sockets | Chaque `Connection` se termine par `.close()` — statiquement |
| Transaction de base de données | Double validation accidentelle | `Tx` consommé par `commit()` ou `rollback()`, jamais les deux |
| Nonce cryptographique | Réutilisation de nonce | `Nonce` est linéaire — sa réutilisation est une erreur de type |
| Capacité physique | Duplication accidentelle | `AdminToken` utilisé une fois par opération |
| Tampon GPU | Libération après déprojection | Le mappage consomme le tampon, le démappage le restaure |
| Émetteur à usage unique | Double envoi | `oneshot.Sender<T>` est déplacé dans `.send(v)` et disparaît |

La réponse de Verum — inspirée de la **théorie des types substructuraux** (Girard,
Wadler) et de **Linear Haskell** — est un attribut de première classe sur la
définition de type. Le compilateur refuse alors de vous laisser dupliquer ou
abandonner des valeurs qui ne doivent pas être dupliquées ou abandonnées.

### Comparaison avec d’autres approches {#compared-with-alternatives}

| Approche | Limites | Verum |
|---|---|---|
| Déplacement/emprunt en Rust | La linéarité est implicite — tout type non-`Copy` est affine, impossible d’interdire l’abandon. Le trait `Drop` s’exécute en sortie de portée. | `linear` explicite force la consommation ; `affine` correspond au défaut de Rust. |
| `unique_ptr` en C++ | Pas de duplication, mais les destructeurs insérés par le compilateur impliquent un abandon **systématique** — aucune vérification « doit être consommé ». | `linear` prouve statiquement la consommation. |
| `LinearTypes` en Haskell | La linéarité porte sur la flèche (`a %1 -> b`), pas sur le type. Verbeux à propager. | La linéarité porte sur le **type** — elle se propage automatiquement à travers les enregistrements/variantes. |
| Types de session (p. ex. `session-haskell`) | DSL séparé, difficile à mêler au code ordinaire. | Les types de session deviennent des valeurs linéaires ordinaires — un seul modèle. |
| Gestionnaires de ressources à l’exécution | Double fermeture détectée à l’exécution, si tant est qu’elle le soit. | Détectée par le vérificateur de types avant l’exécution du programme. |

## Les trois sortes de ressources {#the-three-resource-kinds}

Chaque type en Verum possède une **sorte de ressource** (*resource kind*) — une classification que le
compilateur dérive de la définition du type.

```
ResourceKind = Copy      // utilisation non restreinte
             | Affine    // au plus une fois
             | Linear    // exactement une fois
```

Règles :

- Une valeur ordinaire a une utilisation **non restreinte**. Pour une borne `T: Copy`,
  le vérificateur contrôle l’implémentation canonique de `Copy` par rapport aux
  champs stockés et aux charges utiles des variantes. Une référence immuable peut être
  dupliquée. Les références exclusives et les charges utiles affines ou linéaires sont
  rejetées. Un champ générique de type `T` exige une preuve que `T: Copy`.
  Une spécialisation `Drop` peut coexister lorsque ses arguments de type excluent
  tous les cas couverts par `Copy`.
- Un type est **Affine** s’il est déclaré `affine` **ou** si l’un quelconque de ses champs
  est Affine.
- Un type est **Linéaire** s’il est déclaré `linear` **ou** si l’un quelconque de ses champs
  est Linéaire.

C’est la *règle de contagion* : les conteneurs structurels **héritent** de la
discipline de ressource la plus stricte de leurs charges utiles. C’est ce qui rend
la linéarité composable sans annotation.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile est automatiquement Affine — la charge utile de Some est Affine
```

## Syntaxe {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Bien que Verum ne désigne que `let`, `fn` et `is` comme mots-clés de son vocabulaire fondamental, `linear` et `affine` sont tous deux des jetons réservés dans l’analyseur lexical et sont rejetés en position de liaison de variable (`E071`).

### Exemples de syntaxe {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// générique avec un contenu sensible à la linéarité
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> est automatiquement Linéaire par contagion.
```

## Un premier exemple — des fichiers impossibles à oublier de fermer {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f a été déplacé dans cet appel ; il est consommé.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

À l’usage :

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // emprunt, ne consomme pas
    close(f);                    // consommé exactement ici
    // close(f); // ERREUR : f a déjà été consommé
}
```

Si vous oubliez `close(f)`, `f` est simplement *abandonné* — ce que `affine`
autorise. Si vous voulez rendre la fermeture **obligatoire**, déclarez-le
linéaire :

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // ERREUR en fin de portée : f est une valeur linéaire et n’a pas été consommée
}
```

Le même programme refuse désormais de compiler tant que vous n’appelez pas `close(f)`
sur chaque chemin de contrôle.

## Déplacement, emprunt, consommation {#moving-borrowing-consuming}

Trois opérations existent sur toute valeur ; la linéarité modifie celles qui sont
autorisées.

| Opération | Copy | Affine | Linear |
|---|---|---|---|
| Copie implicite `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Déplacement `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Abandon (fin de portée, sans consommateur) | ✓ | ✓ | ✗ |
| Emprunt `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Filtrage par motif sans liaison | ✓ | ✓ | ✗ |

L’emprunt est **toujours** autorisé indépendamment de la linéarité. Une
référence ne consomme jamais sa cible :

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` prend une référence partagée ; l’appelant possède toujours la connexion
linéaire après le retour de l’appel.

## Consommation par filtrage par motif {#consuming-by-pattern-matching}

Déstructurer un type enregistrement linéaire le consomme et fournit les champs
individuellement, chacun avec sa propre sorte de ressource :

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o est consommé ; slot est Linear
    slot.take().unwrap()         // slot est consommé ici
}
```

Pour un type *variante* linéaire, chaque branche du `match` doit consommer la
charge utile :

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // consomme sock
    Live(conn)      => conn.shutdown(),  // consomme conn
    Closed          => {},                // rien à consommer
}
```

Le compilateur vérifie que **chaque** branche prend en charge la charge utile.
Sortir d’une branche sans consommer la charge utile est une erreur de type
(linéaire) ou un avertissement (affine + `@must_use`).

## Division d’une valeur linéaire {#splitting-a-linear-value}

Parfois une valeur linéaire doit se scinder en deux, par exemple pour séparer
une connexion full-duplex en un lecteur et un rédacteur :

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Les deux moitiés retournées héritent de la linéarité, de sorte que l’appelant doit toujours
consommer chacune d’elles.

La déstructuration d'un tuple affine ou linéaire nommé et possédé
(`let (key, value) = entry;`, y compris les motifs partiels tels que
`let (key, _) = entry;` et les alias de type transparents) transfère
directement la propriété de chaque composante liée sans clonage et libère les
composantes ignorées à la sortie de portée aussi bien au Niveau 0 qu'en AOT de
Niveau 1. Déplacer une composante affine ou linéaire hors d'un emprunt
déréférencé ou via un déplacement de champ non autorisé reste rejeté.

## Emprunt d’une valeur linéaire {#borrowing-a-linear-value}

La linéarité ne **casse pas** les références. Un `&T` ou `&mut T` vers un
`T` linéaire reste un emprunt librement copiable pendant sa durée de vie :

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db est toujours vivant et linéaire ; doit être consommé ci-dessous
    db.close();
}
```

Règle empirique : **la linéarité régit la possession, les références régissent la
durée de vie.** Elles se composent orthogonalement, et CBGR (le système de
références générationnelles à capacités) rend le côté durée de vie sûr
sans ramasse-miettes.

## Flèches de fonction linéaires {#linear-function-arrows}

Verum utilise une linéarité au niveau du type, pas au niveau de la flèche. Mais il existe un
cas où une flèche compte : les **consommateurs d’ordre supérieur**. Une fermeture
qui consomme un argument linéaire ne peut pas être elle-même dupliquée, sans quoi son
unique argument serait consommé deux fois. Le compilateur l’infère
automatiquement :

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// La fermeture passée est traitée comme capturant linéairement si elle déplace
// une valeur linéaire dans son environnement.
```

Vous avez rarement besoin d’y penser explicitement ; les règles de capture des fermetures
déduisent naturellement la bonne sorte.

## Linéarité et programmation asynchrone {#linearity-and-async}

Une `async fn` qui prend un paramètre linéaire le consomme une fois lors de son appel. Lancer une tâche qui capture des données linéaires produit un descripteur de tâche qui ne peut pas être attendu ni dupliqué plus d’une fois :

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // ERREUR : task capture des données linéaires et a déjà été attendue
}
```

Une tâche ou un `Future<T>` qui capture des données linéaires hérite de la linéarité et doit être consommé une seule fois.


## Modèles : API linéaires canoniques {#patterns-canonical-linear-apis}

### Typestate via paramètres `self` linéaires {#typestate-via-linear-self-parameters}

```verum
type linear Pending  is { socket: Socket };
type linear Open     is { socket: Socket, session: Session };
type linear Closed   is {};

implement Pending {
    fn handshake(self) throws(HandshakeError) -> Open {
        let session = negotiate(&self.socket)?;
        Open { socket: self.socket, session: session }
    }
}

implement Open {
    fn send(&mut self, msg: Message) throws(IoError) { ... }
    fn close(self) -> Closed {
        self.socket.shutdown();
        Closed {}
    }
}
```

Chaque transition **consomme** l’ancien état et **produit** le
nouveau. Le compilateur prouve que vous ne pouvez jamais envoyer sur une connexion
fermée ni fermer deux fois.

### Constructeur (builder) avec complétude à la compilation {#builder-with-compile-time-completeness}

```verum
type linear BuilderEmpty    is { url: Text };
type linear BuilderWithHost is { url: Text, host: Text };
type linear BuilderWithAuth is { url: Text, host: Text, auth: Auth };

fn start(url: Text) -> BuilderEmpty { BuilderEmpty { url } }

implement BuilderEmpty {
    fn host(self, h: Text) -> BuilderWithHost { ... }
}
implement BuilderWithHost {
    fn auth(self, a: Auth) -> BuilderWithAuth { ... }
}
implement BuilderWithAuth {
    fn build(self) -> Request { ... }
}
```

`.build()` n’est appelable qu’après `.host(..)` et `.auth(..)`.
Les constructeurs intermédiaires sont linéaires, vous ne pouvez donc pas les abandonner
en cours de route.

### Canaux à usage unique {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // consomme Sender, impossible d’envoyer deux fois
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Jetons de capacité {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n consommé ; impossible de le réutiliser
    ...
}
```

La réutilisation d’un nonce — le piège cryptographique classique — devient une *erreur
de type*. Aucune vérification à l’exécution, aucune discipline de revue de code requise.

## Interaction avec les autres fonctionnalités {#interaction-with-other-features}

### Avec les types de raffinement {#with-refinement-types}

La linéarité et les raffinements sont orthogonaux. Vous pouvez avoir un type
linéaire raffiné :

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

Le raffinement est vérifié par SMT ; la linéarité est vérifiée par le
suivi des ressources. Aucun des deux ne subsume l’autre.

### Avec le système de contextes {#with-context-system}

Une valeur linéaire traversant une frontière de contexte reste linéaire :

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx consommé par action, ou action échoue avec une erreur
}
```

### Avec CBGR (références à trois niveaux) {#with-cbgr-three-tier-references}

Les références ne consomment pas, quel que soit le niveau :

| Référence | Interaction avec un `T` linéaire |
|---|---|
| `&T` | Emprunte un `T` linéaire sans le consommer. Durée de vie gérée par CBGR. |
| `&mut T` | Emprunte de manière exclusive ; l’appelant retrouve la possession après la fin de l’emprunt. |
| `&checked T` | Même sémantique ; preuve de durée de vie à la compilation. |
| `&unsafe T` | L’appelant doit documenter manuellement pourquoi l’emprunt ne viole pas la linéarité. |

### Avec les comotifs (*copatterns*) {#with-copatterns}

Un flux `cofix` peut produire des valeurs linéaires si le consommateur le pilote
linéairement. C’est ainsi que les générateurs `async` préservent la sémantique
à usage unique.

## Pièges courants {#common-pitfalls}

### « Je ne peux pas utiliser `match` car chaque branche déplace la valeur » {#i-can-t-use-match-because-every-arm-moves-the-value}

C’est précisément le but. Si chaque branche extrait par déplacement la valeur linéaire, le
compilateur est satisfait. Si certaines branches ne consomment pas, vous obtenez une
erreur — et c’est un vrai bogue : une fuite de ressource sur ce chemin.

### « Je dois partager une valeur linéaire entre des tâches » {#i-need-to-share-a-linear-value-between-tasks}

Vous ne pouvez pas — cela violerait la consommation unique. Enveloppez-la dans
`Shared<Cell<T>>` ou passez-la via un canal à la tâche consommatrice.
« Possession partagée » et « linéarité » sont contradictoires ; les valeurs linéaires
appartiennent à un unique consommateur.

### « Je veux du linéaire, mais mon champ est `Int`, qui est Copy » {#i-want-linear-but-my-field-is-int-which-is-copy}

La linéarité se propage vers le **haut**, pas vers le **bas**. Un enregistrement linéaire peut
contenir des champs Copy ; lire ces champs par filtrage par motif consomme
l’enregistrement et libère les primitives. Les primitives sont ensuite
librement utilisables.

### « `Drop` exécute les destructeurs pour moi en Rust, pourquoi Verum est-il différent ? » {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Le `linear` de Verum interdit précisément cette commodité parce que les
**destructions silencieuses masquent des bogues**. Si vous voulez un nettoyage automatique en fin
de portée, utilisez `affine` accompagné d’un attribut `@must_use` — le compilateur
vous avertira mais ne vous bloquera pas.

### « J’ai oublié de consommer dans une branche d’un `if` » {#i-forgot-to-consume-in-one-branch-of-an-if}

Le vérificateur de ressources exige qu'une valeur linéaire soit consommée sur
**chaque** chemin de contrôle atteignable. Si une branche consomme `tx` (par
exemple `tx.commit()`) et qu'une autre se termine sans le consommer, le
compilateur rejette la fonction. Consommez `tx` dans chaque branche
(`tx.commit()` ou `tx.rollback()`), ou déplacez l'appel consommateur après
l'expression `if`.

## Linéarité et génériques {#linearity-and-generics}

Un générique sur `T: Any` est autorisé quelle que soit la sorte de ressource
de `T`, mais le compilateur propage les contraintes de sorte :

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

S’il est appelé avec un `T` linéaire, l’argument `v` doit aboutir à exactement
une utilisation — dans ce cas, dans `Some(v)`, qui est une utilisation. Le
code générique ne s’en soucie pas ; l’instanciation, si.

Pour exiger explicitement une sorte, utilisez une **borne de linéarité** :

```verum
fn drop_silently<T: Affine>(_: T) {}
// appelable uniquement lorsque T est Copy ou Affine, jamais Linear
```

Une fonction qui nécessite la duplication implicite d’un paramètre inconnu peut
exiger `T: Copy`. L’appelant doit fournir la déclaration correspondante.

Les interfaces de déclarations compilées conservent les types de paramètres et de résultats source
séparément des conventions d’appel effacées. Les résultats de constructeurs et les bornes
appelables peuvent donc fournir des témoins de possession générique après sérialisation,
édition de liens et spécialisation. Une preuve de déclaration manquante reste inconnue ; un
type de retour effacé ou un indice de type textuel ne peut pas autoriser un transfert de possession.
Cette préservation des métadonnées n’établit ni un nettoyage générique complet ni une
couverture complète des destructeurs natifs.

## Linéarité et protocoles {#linearity-and-protocols}

Les méthodes de protocole peuvent prendre `self`, `&self` ou `&mut self`. Sur un
type linéaire, `fn(self)` **consomme** le récepteur :

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // consomme
    fn size(&self) -> Int { fs_size(self.fd) } // emprunte
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Les protocoles qui veulent pouvoir être implémentés par des types linéaires doivent
déclarer le récepteur avec soin — sinon les implémenteurs ne pourront pas
fournir la méthode.

## État de l’implémentation {#implementation-status}

| Fonctionnalité | Statut | Notes |
|---|---|---|
| `type_def` `linear` / `affine` | **Stable** | déclaré au niveau du type |
| Suivi de la sorte de ressource | **Stable** | trois sortes : Copy / Affine / Linear |
| Règle de contagion (sorte pilotée par les champs) | **Stable** | un enregistrement hérite de la sorte du champ le plus strict |
| Consommation unique sur `self` linéaire | **Stable** | appliquée lors de l’inférence |
| Vérification d’abandon à travers les branches `if`/`match` | **En maturation** | chaque branche doit consommer / déplacer de manière équivalente |
| Vérification d’abandon à travers les boucles | **Expérimental** | couvert par la suite de tests de linéarité |
| Bornes de sorte `Linear` / `Affine` dans les génériques | **Expérimental** | l’analyseur les comprend, inférence partielle |
| Déstructuration de tuples affines et linéaires | **Pris en charge** | variables locales et paramètres possédés nommés, partiel `(k, _)` et alias transparents au Niveau 0 et en AOT Niveau 1 |
| Transfert affine vers les enregistrements et variantes | Partiel | déclarations locales résolues dans l’interpréteur ; possession générique incomplète |
| Destruction native automatique | Incomplet | un modificateur de ressource ne garantit pas l’exécution du destructeur natif |
| Flèches polymorphes en linéarité | Non pris en charge | — |

Les tests de conformité se trouvent sous `vcs/specs/L0-critical/memory-safety/`
(y compris `cbgr-analysis/linear_types.vr` et
`linear_unconsumed_on_one_branch.vr`). Les vérifications d’usage à la compilation
et le nettoyage à l’exécution sont des exigences distinctes ; satisfaire l’une
n’établit pas l’autre.

## FAQ {#faq}

**La linéarité est-elle héritée par `&T` ?** Non. Les références sont toujours
non restreintes ; seul le propriétaire sous-jacent est suivi.

**Puis-je implémenter `Clone` pour un type linéaire ?** Oui. Un `clone` explicite
peut construire une ressource neuve qui porte sa propre obligation de consommation.
Déclarer le marqueur canonique `Copy` sur ce même stockage linéaire produit E405.

**La linéarité a-t-elle un impact sur les performances à l’exécution ?** Non. C’est une
discipline de compilation. Le code généré est identique à ce qu’un
programmeur Rust écrirait à la main.

**Qu’en est-il de `Shared<T>` et `Heap<T>` ?** `Shared<T>` est compté par
références et donc duplicable, il ne peut donc pas contenir directement une charge
utile linéaire. `Heap<T>` est une boîte à possession unique et transporte
librement des charges utiles linéaires.

**Quelle est la différence avec la possession en Rust ?** Les types
non-`Copy` de Rust sont déjà affines — déplaçables uniquement, destructibles. Verum
ajoute le niveau **linéaire** pour les types qui doivent être consommés, et fait des
deux niveaux des déclarations de première classe sur le type.

**Puis-je mélanger des champs linéaires et non linéaires ?** Oui. La sorte de
l’enregistrement est la plus stricte de ses champs. Lire un champ non linéaire par
filtrage par motif consomme l’enregistrement.

## Voir aussi {#see-also}

- [Références et CBGR](./references.md) — comment les emprunts interagissent avec la linéarité.
- [Modèle mémoire](./memory-model.md) — sémantique de déplacement/copie/destruction en Verum.
- [Recette typestate du livre de recettes](../cookbook/shape-safe.md) — un exemple complet de typestate.
- [Système de contextes](./context-system.md) — injection de dépendances compatible avec la linéarité.
