---
title: "Ayrıştırıcı ağaçları için arenalar"
description: "Toplu ayırma, toplu serbest bırakma. İstek kapsamlı işler için nesne başına CBGR'yi atlayın."
locale: "tr"
canonicalId: "cookbook/arenas"
canonicalSha256: "c68e21ef3bd1bfe0"
slug: "/tr/docs/cookbook/arenas"
---

# Arenalar {#arenas}

Bir arena, artımlı işaretçi (bump-pointer) ilerletme yoluyla O(1) sürede bellek ayırır, tekil
öğeleri hiçbir zaman serbest bırakmaz ve tek bir `reset()` çağrısında tüm nesneleri birden geçersiz
kılar.

`GenerationalArena` `Drop` protokolünü **uygulamaz**: bellek açık bir `destroy()` çağrısıyla
serbest bırakılır; `reset()` ise kullanım dışı kalmış büyüme parçalarını (chunks) serbest bırakır,
etkin arabelleği yeniden kullanım için tutar ve nesil (generation) sayacını artırır.
Bir bağlam kapsam dışına çıktığında ikisi de otomatik olarak gerçekleşmez.

**Ne zaman arena kullanmalısınız:**

- Tek bir ayrıştırma içindeki ayrıştırma ağaçları.
- Tek bir kare (frame) içindeki oyun döngüsü nesneleri.
- Tek bir HTTP isteği içindeki istek kapsamlı bellek ayırmalar.
- İyi tanımlanmış bir "toplu yaşam süresine" (batch lifetime) sahip her türlü veri.

---

## Hızlı Başlangıç {#quick-start}

Büyüyebilen bir `GenerationalArena` üzerinden bayt ayırın, işaretçi sahipliğini
ve ayırma sayısını doğrulayın, tüm yığını `reset()` ile O(1) sürede geçersiz
kılın ve alttaki arabellekleri `destroy()` ile serbest bırakın:

```verum
mount core.mem.{ArenaConfig, GenerationalArena};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.custom(4096, 0, 200));
    let addr = arena.alloc(64);
    assert(addr != 0);
    assert(arena.contains_ptr(addr));
    assert_eq(arena.alloc_count(), 1);
    let gen_before = arena.generation();
    arena.reset();
    assert(arena.generation() > gen_before);
    assert_eq(arena.used(), 0);
    arena.destroy();
    print("arenas ok");
}
```

## `GenerationalArena` {#generationalarena}

:::caution{title="Bu bir slotmap değil, bayt arenasıdır"}
`GenerationalArena` **jenerik değildir**; `ArenaHandle<T>`, `insert`, `get`,
`get_mut` veya `remove` bulunmaz. Bayt parçaları üzerinde çalışan bir artımlı
ayırıcıdır (bump allocator): `alloc` ham bir **adres** (`Int`) döndürür ve
paylaşılan tek bir nesil sayacı `reset()` sırasında bekleyen tüm referansları
tek seferde geçersiz kılar.
:::

```verum
mount core.mem.{GenerationalArena, ArenaConfig};

// Sabit boyutlu arena (büyüme yok):
let mut fixed = GenerationalArena.new(4096);       // BAYT cinsinden kapasite

// Sınırsız parçalı sabitleme (chunked pinning) ile büyüyebilen arena (max_capacity = 0):
let mut arena = GenerationalArena.with_config(
    ArenaConfig.custom(4096, 0, 200),
);

let addr = arena.alloc(64);                        // başarısızlıkta 0
let aligned = arena.alloc_aligned(64, 32);         // bu yolda otomatik büyüme yok

arena.used()        // tüm canlı parçalarda ayrılmış baytlar
arena.capacity()    // tüm canlı parçalardaki toplam bayt kapasitesi
arena.remaining()   // büyümeden önce etkin parçada kalan bayt
arena.alloc_count() // son reset'ten bu yana yapılan tekil ayırmalar
arena.generation()  // bu arenaya işaret eden ThinRef için damga
arena.contains_ptr(addr)                           // etkin + emekli parçaları kontrol eder
```

Büyüyebilen bir arenanın etkin parçası dolduğunda `alloc`, **parçalı sabitleme
büyümesi** (chunked pinning growth) kullanır: sıfırlanmış yeni bir parça ayırır ve
önceki belleği taşımak veya serbest bırakmak yerine önceki parçayı yerinde sabitler.
Bu nedenle mevcut ham işaretçiler ve dahili bölge tutamaçları, `restore()` ile geri
alınana, `reset()` ile geçersiz kılınana veya `destroy()` ile serbest bırakılana kadar
büyüme boyunca tam olarak aynı adreslerde geçerli kalır. `ArenaConfig.custom` içinde
`max_capacity = 0` ayarlamak sınırsız büyümeye izin verir; herhangi bir pozitif
`max_capacity` değeri tüm canlı parçalardaki birleşik toplam kapasiteyi sınırlar.

`alloc_aligned` otomatik büyümeyi **tetiklemez**: hizalanmış ayırma etkin parçanın
kapasitesini aşarsa `0` döndürür; çünkü yeni ayrılan parçalar çağırıcının keyfi
hizalamaları yerine yalnızca `ARENA_ALIGNMENT` (8 bayt) taban hizalamasını garanti
eder. Daha yüksek hizalama gerektiren bir arenayı baştan uygun boyutta ayırın:

```verum
let mut arena = GenerationalArena.with_config(ArenaConfig.fixed(1 << 20));
```

Nesil bilgisi, bayatlamış bir işaretçinin sessizce sallantıda (dangling) kalmak
yerine *tespit edilebilir* olmasını sağlayan şeydir. `arena.generation()`, arena
belleği üzerine kurulan bir `ThinRef` içine basılacak değerdir; böylece bir `reset()`
sonrasında bu referans üzerindeki CBGR (yetki tabanlı nesil referansları) kontrolü,
geri dönüştürülmüş baytları okumak yerine `UseAfterFreeError` ile başarısız olur.

```verum
arena.reset();      // emekli parçaları serbest bırakır, etkin parçanın `used` değerini 0'a çeker,
                    // etkin arabelleği yeniden kullanım için tutar ve nesil sayacını artırır
arena.destroy();    // tüm parçaları (emekli + etkin) serbest bırakır
```

---

## Bağlam kapsamlı bellek ayırma {#context-scoped-allocation}

`GenerationalArena` `Allocator` protokolünü **uygulamaz**, bu nedenle
`AllocationContext`'e bağlanamaz. `Allocator` uygulayan artımlı ayırıcı
`MemStackAllocator`'dır — dört `Allocator` uygulayıcısı `GlobalAllocator`,
`TieredAllocator`, `SimpleAllocator` ve `MemStackAllocator`'dır.

```verum
mount core.mem.{AllocationContext, AllocationProvider, Allocator, MemStackAllocator};

fn parse(source: &Text) -> Result<Ast, ParseError> {
    let mut bump = MemStackAllocator.init(1 << 20)?;      // 1 MiB
    // `provide` bir İFADE (expression) değil DEYİMDİR (statement): bloğun değeri yoktur,
    // bu nedenle sonuç dışında tanımlanmış bir bağlama üzerinden çıkar.
    let mut ast: Maybe<Ast> = Maybe.None;
    provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator) in {
        ast = Maybe.Some(parse_body(source));
    }
    bump.reset();                      // sonraki ayrıştırma için O(1) geri sarma
    Result.Ok(ast.unwrap())
}
```

`provide` bloğu içinde `using [AllocationContext]` bildiren işlevler bellek
ayırmalarını `bump` üzerinden yönlendirir. Bloğun dışında ise kapsayan sağlayıcı
devam eder. `bump.bytes_used()` ve `bump.peak()`, toplu işlemin ayrılan alandan
gerçekte ne kadarını tükettiğini raporlar.

---

## İç içe kapsamlar — `snapshot` / `restore` {#nested-scopes-snapshot-restore}

Arena kapsamlandırması sözlüksel (lexical) olmaktan ziyade açıktır ve iç içe geçme
bir anlık görüntüyü (snapshot) kaydedip geri yükleyerek sağlanır:

```verum
mount core.mem.{GenerationalArena, ArenaConfig, ArenaSnapshot};

let mut arena = GenerationalArena.with_config(ArenaConfig.default());
let mark: ArenaSnapshot = arena.snapshot();

let root = parse_into_arena(source, &mut arena);
let stats = compute_statistics(root);

let rewound = arena.restore(mark);      // işaret sonrası parçaları serbest bırakır ve etkin işaretçiyi geri sarar
```

`restore`, arena `mark` sonrasında büyümüşse parça sınırlarının ötesine geri
sarar: mevcut etkin parçayı ve daha yeni emekli parçaları serbest bırakır, anlık
görüntünün parçasını yeniden etkin hale getirir ve artımlı işaretçisiyle
`alloc_count` değerini geri alır. `restore` bir `Bool` döndürür ve anlık görüntü
bayatlamışsa (farklı arena, araya giren `reset()` veya `destroy()` ya da atılmış
bir geri sarma dalından gelen anlık görüntü) **`false`** döndürür. Dönüş değerini
göz ardı etmek yerine kontrol edin: `false` sonucu geri almanın gerçekleşmediği
anlamına gelir.

:::warning{title="restore, reset'ten daha zayıftır"}
`restore` nesil sayacını artırmadan geri sarar. Bu nedenle geri alınan aralığa
işaret eden ham referanslar adres açısından geçersiz hale gelir (ve serbest
bırakılan parçaların eşlemesi kaldırılır) ancak CBGR kontrolleri için nesil
açısından **geçerli** kalır. Nesil sayacını artırıp bayatlamış referansları
tespit edilebilir kılan işlem `reset()`'tir. `restore` işlemini yalnızca anlık
görüntü işaretinin dışına hiçbir referans kaçmadığında kullanın.
:::

---

## Örüntü — arena kullanan ayrıştırıcı {#pattern-parser-with-arena}

Arena baytlar ve adreslerle çalıştığı için, onun üzerine kurulan tipli bir ağaç
herhangi bir indeks tabanlı ağaç gibi oluşturulur: düğümler bir `List` içinde yaşar
ve arena tekil düğümler yerine toplu yaşam süresini destekler. Ayrıştırıcının
dolaştırdığı düğüm kimliği bir arena tutamacı değil bir indekstir.

```verum
type NodeId is (Int);

type Node is
    | Num(Float)
    | Add { lhs: NodeId, rhs: NodeId }
    | Mul { lhs: NodeId, rhs: NodeId };

type ParseCtx is {
    nodes: List<Node>,
};

implement ParseCtx {
    fn alloc(&mut self, n: Node) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(n);
        id
    }
    fn get(&self, id: NodeId) -> &Node {
        &self.nodes[id.0]
    }
}

fn parse_expr(ctx: &mut ParseCtx, tokens: &mut List<Token>) -> Result<NodeId, ParseError> {
    let lhs = parse_term(ctx, tokens)?;
    if peek(tokens) == Token.Plus {
        consume(tokens);
        let rhs = parse_expr(ctx, tokens)?;
        Result.Ok(ctx.alloc(Node.Add { lhs, rhs }))
    } else {
        Result.Ok(lhs)
    }
}
```

Bu ayrıştırmayı `provide AllocationContext = AllocationProvider.new(&bump as &dyn Allocator)`
içine sarmak bağlam-duyarlı ayırmalara arena biçimli bir profil kazandırır:
her ayırma için CBGR kurulumu yerine baştan tek bir rezervasyon ve sonda O(1)
geri sarma. `NodeId` `Copy` olarak kalır, böylece ağaç hiçbir yaşam süresi
ek açıklaması taşımaz.

---

## Performans {#performance}

Nesneler küçük olduğunda ve iyi kapsamlandırılmış bir toplu yaşam süresini
paylaştığında arena, nesne başına yığın (heap) ayırmadan daha iyi performans
gösterir: N tekil ayırma ve N CBGR başlığı yerine bitişik sabitlenmiş parçalar
üzerinde artımlı işaretçi ayırma ve `reset()` sırasında tek bir nesil artışı
yapar. `Heap<T>` ve `List<T>` depolamasına karşı kazancı ölçmek için iş yükünüzü
hedef katmanınızda (`verum bench`) kıyaslayın.

---

## Dikkat edilmesi gerekenler {#pitfalls}

- **Bir adresi `reset()` veya `destroy()` sonrasında tutmayın.** Eski nesille
  damgalanmış bir referans bir sonraki dereferans işleminde CBGR kontrolünde
  başarısız olur — bu, etrafından dolaşılacak bir hata değil, arenanın çalışmasıdır.
- **`alloc` başarısızlıkta `Result` yerine `0` döndürür.** Her zaman `0` olup
  olmadığını kontrol edin. Büyüyebilen yapılandırmalar önceki ayırmaları taşımadan
  parçalı sabitleme ile büyür; `alloc_aligned` hiçbir zaman büyümez ve etkin
  parça hizalı isteği tutamazsa `0` döndürür.
- **Anlık görüntü bayatlamışsa `restore` `false` döndürür** (örneğin `reset()`
  sonrasında veya atılmış bir geri sarma dalında) ve nesil sayacını artırmadan
  anlık görüntüden sonra ayrılan parçaları serbest bırakır. Bu `Bool` değerini
  göz ardı etmeyin.
- **`destroy()` işlevini açıkça çağırın.** `GenerationalArena` için `Drop`
  uygulaması yoktur.
- **Arenalar varsayılan olarak iş parçacığı güvenli değildir.** İş parçacığı
  başına bir arena kullanın veya paylaşılan erişimi `Shared<Mutex<GenerationalArena>>`
  ile koruyun.
- **Toplu işten daha uzun yaşayan veriler için arena kullanmayın.** Dışarı kaçan
  sonuçlar, arena sıfırlanmadan veya sona ermeden önce olağan `Heap`/`Shared`
  depolamasına kopyalanmalıdır.

---

## Ayrıca bakınız {#see-also}

- **[mem → arena](/tr/docs/stdlib/mem#generationalarena)**
- **[mem → allocator protokolü](/tr/docs/stdlib/mem#allocator-protocol)** —
  `provide AllocationContext`'in gerçekte ne gerektirdiği.
- **[mem → yetenekler](/tr/docs/stdlib/mem#capabilities)** — nesille birlikte
  damgalanan yetenek (capability) bitleri.
- **[Performans](/tr/docs/guides/performance)** — arenaların ne zaman kullanılacağı.
