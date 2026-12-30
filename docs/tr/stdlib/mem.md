---
sidebar_position: 4
title: mem
description: "Yetki Tabanlı Nesil Referansları (CBGR) — Heap, Shared, ayırıcı, ham işlemler."
status: partial
status_detail: "CBGR ThinRef/FatRef bellek düzeni, yetki maskeleri, nesilsel arenalar, tehlike işaretçileri, çağ geri kazanımı ve ayırıcı boyut sınıfları core-tests/mem/* genelinde partial yorumlayıcı ve yerel kapsama sahiptir."
locale: "tr"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/tr/docs/stdlib/mem"
---

# `core.mem` — Bellek yönetimi {#core-mem-memory-management}

`core.mem`, CBGR'yi (Yetki Tabanlı Nesil Referansları), üç katmanlı referans temsilini (`ThinRef`, `FatRef`), yetki daraltmasını (attenuation), çağ (epoch) ve tehlike işaretçisi geri kazanımını, nesilsel artış (bump) arenalarını ve Mimalloc tarzı ayırıcı yığınını (`Segment`, 73 boyut sınıfı, iş parçacığı yerel `LocalHeap`) gerçekleştiren **Halka 1 (`platform`)** bellek yönetimi katmanıdır.

- **Bağlama yolu:** `mount core.mem.{...};` (kök yeniden dışa aktarımlar için) veya `core.mem.hazard`, `core.mem.capability`, `core.mem.allocator` ve `core.mem.arena` gibi açık alt modüller.
- **`core.mem` ne zaman, `core.base` ne zaman kullanılır:** Uygulama kodu genellikle [`core.base`](/tr/docs/stdlib/base) (`core.prelude` içinde) üzerinden gelen `Heap<T>`, `Shared<T>`, `Weak<T>`, `Cow<T>` ve türlendirilmiş referanslar aracılığıyla ayırma yapar. Özel ayırıcılar, kapsamlı arenalar, kilitsiz tehlike korumalı okuyucular, yetki daraltma mantığı veya çalışma zamanı tanılaması yazarken `core.mem` kullanın.

## Ayırma stratejisi seçimi {#choosing-an-allocation-strategy}

| İhtiyaç | Tür / Modül | Kapsam ve ek yük |
|---|---|---|
| Tek bir yığın (heap) sahipli değer | `Heap<T>` (`core.base` / ön yükleme) | Benzersiz sahip, belirlenimci bırakma (drop), CBGR izlemeli |
| Görevler arasında paylaşılan sahiplik | `Shared<T>` / `Weak<T>` (`core.base` / ön yükleme) | Atomik referans sayımı + döngü kıran zayıf referanslar |
| Birlikte serbest bırakılan toplu istek/çerçeve ayırmaları | `GenerationalArena` (`core.mem.arena`) | Hızlı artış (bump) ayırması + tüm arenayı `reset()` |
| Ertelenmiş serbest bırakmalı kilitsiz eşzamanlı okumalar | `HazardPointer` / `EpochManager` (`core.mem.{hazard, epoch}`) | Küresel kilitler olmadan güvenli kilitsiz geri kazanım |
| Ham işaretçi okuma/yazma/devretme haklarını daraltma | `CAP_*`, `delegate_capability` (`core.mem.capability`) | Açık yetki bit maskesi denetimleri |
| Özel slab / boyut-sınıfı ayırması | `LocalHeap`, `Segment` (`core.mem.allocator`) | Çalışma zamanı iç yapıları için 73 Mimalloc tarzı boyut sınıfı |

## Hızlı başlangıç {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## Modül durumu {#module-status}

Her `core.mem` kaynak modülü, kaynak kodda bir `@arch_module(..., lifecycle: Lifecycle.Definition)`
bildirimi ve `core-tests/mem/` altında buna karşılık gelen uyumluluk kapsamını taşır.
Aşağıdaki tablo, her alt modülün bildirilen yaşam döngüsünü ve Katman 0 (`--interp`) ile
Katman 1 (`--aot`) genelindeki güncel çalışma zamanı uyumluluk kapsamını kaydeder.

| Eksen | Semboller | Anlamı |
|---|---|---|
| **Katman** | `--interp` ✓ / `--aot` ✓ | Her iki katman da modülün herkese açık yüzeyini çalıştırır; `--interp` zorunludur, `--aot` yerel (native) eşitliği izler. |
| **Test kapsamı** | tam / kısmi / yok | "Tam" kapsam; `core-tests/<x>/<y>/` altında birim, özellik, entegrasyon ve regresyon paketlerini gerektirir. |

### `core.mem` alt modül bazlı durum {#core-mem-per-module-status}

Tablo, her kaynak dosyada bildirilen `@arch_module` yaşam döngüsünü ve
`core-tests/mem/` içindeki test kapsamı durumunu yansıtır.

| Dosya | Yaşam döngüsü | Katman | Testler | Notlar |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/capability/` — yetki bitleri, maskeler ve daraltma (attenuation) yasaları |
| `header.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/header/` — 32 baytlık `AllocationHeader` yerleşimi ve nesil/çağ erişimcileri |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/size_class/` — boyut sınıfı arama, hizalama ve sayfa başlığı boyutlandırması |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/thin_ref/` — kurucu alan gidiş-dönüşleri, `.message()` ve `.eq()` yorumlayıcı altında kapsanır |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/fat_ref/` — 32 baytlık şişman referans yerleşimi ve üst veri erişimcileri |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/hazard/` — canlı `hazard_stats()`, `force_reclaim_all()` ve `cleanup_thread_hazards()` yorumlayıcı altında geçer |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/epoch/` — okuma ve yazma yüzeyi kapsanır; çağ ilerletme, `current_epoch` ve sıfırlama yardımcısıyla aynı skaler hücreyi ve atomik işlemleri paylaşır |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/allocator/` — `Heap<T>` / `Shared<T>` üzerinden statik biçimler ve canlı `cbgr_alloc` gidiş-dönüşleri; sınır ötesi `realloc`, bağlam-ayırıcı ve tam AOT taramaları kısmi kalır |
| `arena.vr` | Definition | kısmi | tam | `core-tests/mem/arena/` — sabitler, `ArenaConfig` kurucuları (`default`, `fixed`, `custom`), `ArenaError` varyant yükleri ve canlı parçalı büyüme, anlık görüntü/geri yükleme ve sıfırlama yaşam döngüsü |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/segment/` — Mimalloc tarzı 32 MiB yığınlar |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/heap/` — iş parçacığı yerel hızlı yolu, canlı `Heap.new`, `HeapError` varyantları, `HeapStats` alanları, `From<SegmentError>` dönüşümü ve işletim sistemi entropisi işaretçi kodlama anahtarları (`init_encoding_keys`, `encoding_keys_are_seeded`) |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/diagnostics/` — salt okunur gözlemci yüzeyi |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/cap_audit/` — yetki geçiş olayları |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/cap_audit_ring/` — kilitsiz SPMC halkası |
| `mem_raw.vr` (`core.intrinsics.runtime` içinde) | Definition | `--interp` ✓ · `--aot` ✓ | tam | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` ve ham yükleme/saklama temel öğeleri — bkz. `core-tests/intrinsics/` |
| `mod.vr` (modül kökü) | Definition | `--interp` ✓ · `--aot` beklemede | tam | `core-tests/mem/mod/` — `mount core.mem.{Name}` üzerinden modül kökü türleri (`UseAfterFreeError`, `RevocationError`, `CbgrTier`), yürütme katmanı erişimcileri ve şemsiye yeniden dışa aktarımları (`init_encoding_keys` ve `encoding_keys_are_seeded` dahil) |

Birim, özellik, entegrasyon ve regresyon paketleri her iki katmanda da
geçtiğinde modüller `--interp` ✓ · `--aot` ✓ düzeyine yükselir.

### Kapsam sınırları {#coverage-boundaries}

Odaklanmış bir yineleyici kontrolü, eşleşen yorumlayıcı ve yerel sonuçlara sahiptir:

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

Bu, her yineleyici uyarlayıcı veya kurucu yolunu kanıtlamaz. Referans
katmanları, `Heap<T>`, arena ve çağ yüzeylerinin yorumlayıcı uyumluluk
paketleri vardır; kullanılan belirli API için yerel kapsam ayrıca
doğrulanmalıdır. Kesin kapsam için `core-tests/mem/` altındaki her
modülün kendi uyumluluk paketine bakın.

## Dosya bazlı API yüzeyi {#file-by-file-api-surface}

| Dosya | İçeriği |
|---|---|
| `allocator.vr` | `Allocator` protokolü, `cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`, `Layout`, `AllocError` |
| `header.vr` | `AllocationHeader` (32 baytlık CBGR üst verisi), `MemValidationError` / `ValidationError` takma adı, `FLAG_*` bitleri |
| `thin_ref.vr` | `ThinRef<T>` (16 bayt), `ThinRefGuard<T>`, `deref_thin` |
| `fat_ref.vr` | `FatRef<T>` (32 bayt) |
| `hazard.vr` | `HazardGuard`, `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `force_reclaim_all`, `cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — çağ takibi ve geçersiz kılma geri çağrıları |
| `capability.vr` | `MemCapability` + `CAP_*` bitleri, kapsama/daraltma/yetkilendirme/iptal/doğrulama yardımcıları, `pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`, `ArenaConfig`, `ArenaSnapshot`, `ArenaError` — parçalı sabitlemeli büyümeye ve O(1) nesil geçersiz kılmaya sahip bayt artış arenası |
| `segment.vr` | `Segment` — 32 MiB sanal bölgeler, mimalloc tarzı |
| `size_class.vr` | 73 bölmeli boyut sınıfı tablosu (Mimalloc tarzı); `size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — iş parçacığı yerel ayırma; `init_encoding_keys` / `encoding_keys_are_seeded` serbest liste işaretçi kodlama anahtarları |
| `diagnostics.vr` | Salt okunur `MemHeaderView` gözlemci yüzeyi; `live_allocations` |
| `cap_audit.vr` | `CapEvent` yetki-geçiş olayı türü |
| `cap_audit_ring.vr` | `CapEvent` için kilitsiz SPMC halka tamponu; `record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr` (`core.mem` değil, `core.intrinsics.runtime` içinde) | `memcpy_addr`, `memmove_addr`, `memset_addr`, `memcmp_addr`, `strlen`, `strcmp` — tümü adres alır |

---

## Referanslar — üç katman {#references-three-tiers}

### `ThinRef<T>` — 16 bayt {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capability flags; bits 16-31: epoch
};
```

`T: Sized` olduğunda `&T` için kullanılır. `generation` ve `epoch_and_caps`
referans oluşturulduğunda sabitlenir; CBGR denetimi doğrulama sırasında bunları
ayırmanın `AllocationHeader` yapısıyla karşılaştırır. Yerel doğrulama, sıfır
olmayan nesli, çağı ve anlık görüntü ile güncel yetkilerin kesişimini okumadan
önce ayırma kayıt defterinin kova kilidi altında canlı ayırma üyeliğini denetler —
böylece ayırıcı bir işletim sistemi sayfasını serbest bıraktıktan sonra bile
hataları önler. `ThinRef<T>.try_deref(&self)` veya `deref_thin` aracılığıyla
yapılan denetimli referans çözme, bırakılana kadar yayımlanan tehlike yuvasını
tüm okumalar boyunca koruyan kapsamlı bir `affine` `ThinRefGuard<T>` döndürür.

Referans **yetkileri düşük bitlere, çağı yüksek bitlere** paketler: `pack_epoch_caps`
(`capability.vr`) ifadesi `((epoch as UInt32) << 16) | (caps as UInt32)` biçimindedir.
Elle bit kaydırma yapmak yerine bunları `unpack_epoch` / `unpack_caps` ile veya
referans üzerindeki `.epoch()` / `.capabilities()` erişimcileriyle okuyun.

### `FatRef<T>` — 32 bayt {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // erased to Byte; the element type stays in `T`
    generation: UInt32,
    epoch_and_caps: UInt32,   // bits 0-15: capabilities; bits 16-31: epoch
    metadata: Int,            // slice length, dyn-protocol vtable pointer, etc.
    offset_from_base: UInt32, // non-zero for interior references
    reserved: UInt32,         // slice storage format
};
```

Bir dilim anlık görüntüsü, eleman sayısını ve özgün ayırmadan bayt cinsinden
ofseti saklar. Depolama biçimi, elemanların bellekte birbirinden ne kadar uzakta
durduğunu kaydeder. Sıfır sekiz baytlık değer yuvalarını, 1, 2, 4 ve 8 paketlenmiş
tam sayıları, `0x84` ve `0x88` ise paketlenmiş kayan noktalı sayıları belirtir.
Bir protokol nesnesinin üst verisi vtable işaretçisini tutar. Dilim işlemleri
`FatRef<[T]>` kabul eder.

Canlı bir CBGR ayırması için güvensiz `fat_ref_from_heap` kurucusu, ayırma
başlığından nesli, çağı ve güncel hakları okur. Başlatılmış eleman sayısını,
istenen hakları ve gerçek depolama biçimini sağlayın. `slice_view` ve `split_at`
bu kimliği korur ve iç içe dilimler dahil olmak üzere ofsetleri bayt cinsinden
hesaplar.

Bir elemana erişirken özgün türlendirilmiş dayanağı (backing) geçin.
`read_element`, türü `Copy` uygulayan bir değeri kopyalar. İki ziyaretçi
tek elemanlı bir dilim alır; bu dilim `with_element` için paylaşımlı,
`with_element_mut` için münhasırdır. Bu örnekte yazma işlemi özgün
dayanağın 3 numaralı dizinine ulaşır.

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

İptal işlemi de özgün dayanağı ödünç alır. İptal hakkıyla birlikte
`snapshot.revoke(backing)` o neslin her kopyasını ve alt dilimini
geçersiz kılar. Yinelenen bir iptal hata döndürür.

Fiziksel taşıyıcı yukarıda gösterilen yerleşime sahiptir. `FatRef<[Int]>.size`
gibi bir bayt kodu sorgusu, bu C temsili için hedef yerleşim kanıtı gerektirir.
Bu kanıta sahip olmayan bir görüntü `unresolved declared type layout` hatasını bildirir.

### `AllocationHeader` — 32 bayt, önbellek hizalı {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // offset  0 — payload bytes, header excluded
    alignment:      UInt16,   // offset  4 — requested align (validated <= 4096)
    base_offset:    UInt16,   // offset  6 — header address - malloc base
    generation:     UInt32,   // offset  8 — atomic; bumped on free (HOT)
    epoch_and_caps: UInt32,   // offset 12 — atomic; epoch low, caps high
    type_id:        UInt32,   // offset 16
    flags:          UInt32,   // offset 20
    ref_count:      UInt32,   // offset 24 — atomic; an allocation starts at 1
    total:          UInt32,   // offset 28 — front slack + header + payload
};
```

Tam olarak 32 bayt, 32 bayta hizalı ve alan sırası bayt sırasının TA KENDİSİDİR —
`ALLOCATION_HEADER_EPOCH_OFFSET` (12) ve `_CAPABILITIES_OFFSET` (14) little-endian
bir hedefte doğrudan başlığın `epoch_and_caps` alanına dizinler.
Bu ayırma başlığı temsili, referans anlık görüntüsünden farklıdır.
Başlık alanlarını `load_epoch()` ve `load_capabilities()` üzerinden okuyun;
referans paketleme/çözme yardımcıları yalnızca ThinRef ve FatRef anlık
görüntüleri için geçerlidir.

CBGR tarafından izlenen her ayırmanın başına eklenir. Başlık nesneyle aynı
önbellek satırında (veya bitişiğinde) yaşar; bu nedenle CBGR denetimi
tipik olarak sıcak bir L1 isabetidir.

### Referans doğrulama {#reference-validation}

Güvenli erişim, doğrulama ve ardından gelen bellek erişimi boyunca ayırma
üst verisinin canlı kalmasını gerektirir. Canlı bir ayırma için denetim,
referansın sıfır olmayan neslini ve çağını ayırma başlığıyla karşılaştırır,
ardından referansın yetkilerini sahibinin güncel yetkileriyle kesiştirir.
Okuma Read yetkisi gerektirir; değiştirme ayrıca Write gerektirir. İptal edilmiş
bir yetki, daha eski bir anlık görüntüden alan referansı oluşturularak kurtarılamaz.

Katman 1 yerel AOT'ta CBGR doğrulaması (`verum_cbgr_validate_ref`,
`verum_cbgr_check`, `verum_cbgr_check_write`, `verum_cbgr_check_fat`) ve
iptali (`verum_cbgr_invalidate`), nesil, çağ veya yetki alanlarını okumadan
önce ayırma kayıt defterinin kova kilidi altında canlı ayırma üyeliğini doğrular.
Üyeliği kilit altında denetlemek, eşlenmemiş veya serbest bırakılmış ayırmalarda
(büyük işletim sistemi eşlemesi kaldırılmış sayfalar dahil) hataları önler ve
sinyal maskeleme veya doğrulama sonrası denetimsiz başlık okumaları olmadan
eşzamanlı emekliye ayırma TOCTOU yarışlarını ortadan kaldırır. Yorumlayıcı da
köprü-ayırma başlıklarını okumadan önce benzer biçimde kendi ayırma kayıt
defterini denetler.

Çalışma zamanı tasarımı, 15 ns altında bir CBGR denetimi hedefler. Bu bir
performans bütçesidir; her arka uç için bir garanti veya bellek güvenliği
kanıtı değildir.

---

## `Heap<T>` — benzersiz sahiplikli ayırma {#heap-unique-owned-allocation}

`Heap<T>` ve `Shared<T>`, `core.mem` içinde değil `core.base.memory` içinde
bildirilir — bunları `core.base` üzerinden içe aktarın (`mount core.base.{Heap, Shared};`).
Burada belgelenmelerinin nedeni, yerleşimlerinin CBGR üçlüsü (`ptr`, `generation`, `epoch`)
olması ve üzerlerindeki her işlemin `core.mem` ayırıcısından geçmesidir.

```verum
Heap.new(value) -> Heap<T>                      // panics on OOM
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // unsafe
```

### Sahiplik {#ownership}

`Heap<T>` affine bir sahibe sahiptir. Değerle (by-value) geçirilen bir argüman
bu sahipliği aktarır. `&Heap<T>` veya `&mut Heap<T>` ile ödünç alma, sahipliği
çağıranda bırakır. `let item = Heap.new(value)` gibi türü çıkarımlanmış bir
bağlama, açıkça türlendirilmiş bir bağlama ile aynı sahiplik sözleşmesini taşır.

`into_raw` ayırmayı çağırana aktarır. Geri almak için aynı işaretçiyi özgün
eleman türüyle birlikte tam olarak bir kez `Heap.from_raw` işlevine geçin.

Bir yığın bir işlev veya kapanışa (closure) sahip olabilir. Saklanan imzası
parametre ve dönüş türlerini, gerekli bağlamları ve işlevin askıya alınıp
alınamayacağını içerir. Farklı bir imza bekleyen bir işlem, saklanan geri
çağrı serbest bırakılmadan önce başarısız olur. Bir kapanış, son sahibi
tarafından serbest bırakılana kadar yakaladığı değerleri canlı tutar.

Bir `List<Heap<T>>`, içine eklenen her ayırmaya sahip olur. Adlandırılmış bir
yığın değerini `push` yöntemine geçirmek, gönderen işlev liste okunmadan önce
dönse bile o ayırmayı serbest bırakma sorumluluğunu aktarır.

### İçebakış {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // leaks; returns static-lifetime mut ref
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // the header's epoch, not the reference's
```

### Uyguladığı protokoller {#implements}

`Deref`, `DerefMut`, `Drop`, `Clone` (`T: Clone` ise),
`Debug`, `Display` (ikisi de `T` uyguluyorsa), `Eq`, `Ord`, `Hash`,
`Default` (`T: Default` ise).

Bildirilen `Heap<T>.clone()` gerçeklenimi, `T.clone()` sonucunu içeren yeni
bir `Heap` ayırır. Yeni ayırma bu sonucu özyinelemeli olarak bağımsız kılmaz:
iç içe referanslar ve `Shared` tutamaçları kendi klonlama sözleşmelerinde
belirtilen paylaşımı korur. Bkz. [kopyalama derinliği](/tr/docs/language/memory-model#copy-depth);
tek başına `T: Clone`, derinlemesine yalıtılmış bir anlık görüntü veya her arka uçta
destek vadetmez.

Yorumlayıcı, kendi yerel CBGR ayırması üzerinde açık bir `Heap.clone()`
çağrısını bir taşıyıcı-yerleşim tanılamasıyla reddeder; yerel CBGR ayırmaları
yorumlayıcıda `Heap.clone()` işlemini desteklemez.
[Yorumlayıcı taşıyıcı denetimleri](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs).

---

## `Shared<T>` — atomik referans sayımlı {#shared-atomically-ref-counted}

`Shared.new(value)` işlevine yapılan her başarılı çağrı ayrı bir ayırma oluşturur.
Bir tutamacı klonlamak aynı ayırmaya güçlü bir sahip ekler. `s` tek sahip olarak
başlarsa `let copy = s.clone();` için `s.ptr_eq(&copy)` ifadesi `true` döndürür.
Güçlü sayı birden ikiye çıkar ve `copy` kapsam dışına çıktığında bire döner.

Kendi `Shared<T>` türünü bildiren bir modül, standart türü
`mount core.base.memory.Shared as SharedAllocation;` ile içe aktarabilir. Bu modülde
`SharedAllocation.new(37)` standart kurucuyu, `Shared.new(36)` ise yerel olarak
bildirilen kurucuyu çağırır.

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // bumps refcount
s.downgrade() -> Weak<T>            // does not bump the strong count
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1; says NOTHING about weak
s.get_mut() -> Maybe<&mut T>        // Some when strong == 1 AND weak == 0
s.make_unique() -> &mut T           // clone-on-write; T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // Ok when unique
s.ptr_eq(&other) -> Bool            // same allocation, not same value
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

İki koşul birbirinden farklıdır: tek bir `downgrade()` sonrasında,
`is_unique()` `true` kalırken (güçlü sayı hâlâ 1'dir) bir zayıf gözlemci
bulunduğu için `get_mut()` `Maybe.None` döndürür.

`Weak<T>` aynı üçlüyü taşır ve değeri canlı tutmaz:

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // Some while the target is live
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

Zayıf bir tutamacı kopyalamak `weak_count()` değerini bir artırır. Bu kopyayı
bırakmak bir gözlemciyi serbest bırakır. Son güçlü sahip bırakıldıktan sonra
ayırma diğer gözlemciler için erişilebilir kalır ve `upgrade()` o zaman `Maybe.None`
döndürür.

---

## `Allocator` protokolü {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

Bu imzayla ilgili iki nokta taşıyıcı öneme sahiptir:

* protokol bir `Layout` değil, **`size` ve `align` değerlerini ayrı ayrı** alır —
  `Layout` kapsayıcı kodu tarafından kullanılan bir yardımcı türdür, bu protokolün
  parçası değildir;
* `alloc` çıplak bir işaretçi değil, bir **üçlü** `(ptr, generation, epoch)`
  döndürür. Bunlar, başlığı geri okumak yerine doğrudan ayırıcının yanıtından
  doğrulanmış bir `ThinRef` oluşturmak için gereken işaretçi, nesil (generation)
  ve dönem (epoch) bileşenleridir.

`GlobalAllocator` varsayılan gerçeklenimdir; aşağıdaki `cbgr_alloc` ve
arkadaşlarına yönlendirir.

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // bytes
    public align_: Int,   // bytes (power of 2)
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // panics on bad input
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // fallible
    fn from_size(size: Int) -> Layout                       // natural alignment
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] layout
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // sequential layout
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

`from_size_align` geçersiz hizalamada (pozitif olmayan veya 2'nin kuvveti
olmayan) ya da negatif boyutta panikler — herhangi bir güven sınırında
(FFI, serisi çözülmüş girdi) `try_from_size_align` kullanın.

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // human-readable
```

`Display` (`.message()` üzerinden yönlendirir), `Debug` ve `Eq`
(varyant bazlı; yük taşıyan varyantlar yükleri karşılaştırır) protokollerini uygular.

### Varsayılan ayırıcı — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

Ham serbest bırakma ve yeniden boyutlandırma güvensiz bir kapsam gerektirir.
Çağıran canlı bloğa münhasıran sahip olur, yeniden boyutlandırırken özgün
boyutunu sağlar ve başarı durumunda eski adresin tüm kullanımlarını sonlandırır.
Başarısız bir yeniden boyutlandırma özgün ayırmayı erişilebilir bırakır.
`cbgr_dealloc` boyutu ayırma başlığından okur.

### Bağlam kapsamlı ayırıcı {#context-scoped-allocator}

Bir işlev, çağıranın ayırıcısını kullanmak için `using [AllocationContext]`
bildirir. Örneği `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);`
ile bağlayın. İç içe bir kapsam kendi örneğini sağlayabilir. Bu kapsamdan
ayrılmak kapsayan sağlayıcıyı geri yükler.

`alloc`, `alloc_zeroed` ve `realloc` yazılabilir bir ham işaretçi, ayırma nesli
ve çağı döndürür. İşaretçiyi aynı ayırıcıya geri geçin. Bir `MemStackAllocator`
için `reset()` ayrılmış baytları yeniden kullanıma açar ve `shutdown()` dayanak
bloğunu serbest bırakır. Önce bekleyen tüm işaretçileri kullanmayı bitirin. Arena
tek bir sahibe sahiptir. Onu bırakmak dayanak bloğunu serbest bırakır.

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

Sabit genişlikli ham saklamalar (`store_byte`, `store_i32`, `store_i64` ve ham
`*ptr = value`), Katman 0'ın yanı sıra Katman 1 AOT'ta da yerel yuva yazma
izinlerini yerel olarak izler; salt okunur ödünç almalardan türetilen işaretçiler
üzerinden yazmaları reddederken `retain_copy` boyunca korunan ayırma yazma
izinlerini sürdürür.

### Slab yığını istatistikleri {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` açık bir yığın oluşturur
(`TieredAllocator`, `SimpleAllocator` ve `MemStackAllocator` yanında).
`stats() -> AllocStats` anlık görüntüsü başarılı ayırmaları, serbest
bırakmaları, doğrudan büyük eşlemeleri, kümülatif istenen baytları ve o anda
eşlenmiş slab sayfalarını sayar. Süreç
genelindeki `mapped_slab_pages()`, bu yığınlardaki slab eşlemelerini sayar. Boş
bir sayfa yeniden kullanım için eşlenmiş kalabilir. Geri dönen yuvaları toplamak
ve boş sayfaların eşlemesini kaldırmak için sahip üzerinde `release_empty_pages()`
çağrısı yapın. Başarılı sonuç serbest bırakılan sayfa sayısını verir.

Doğrudan `cbgr_alloc` veya `cbgr_realloc` üzerinden elde edilen canlı bir blok
için güvensiz `get_header_from_ptr` işlevi satır içi CBGR başlığını okur.

---

## Hizalama {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

`is_aligned(value, align)` yoktur — bunu `align_down(value, align) == value`
olarak sınayın. İşaretçi düzeyindeki yüklemler `core.intrinsics.memory`
içinde yaşar (`ptr_is_aligned`, `ptr_is_aligned_to`).

---

## Tehlike işaretçileri (hazard pointers) {#hazard-pointers}

Bir okuyucu `acquire_hazard(ptr)` çağırır, işaretçiyi sağlayan paylaşımlı kaynağı
yeniden denetler ve döndürülen `HazardGuard` koruyucusunu erişim boyunca canlı
tutar. Her iş parçacığı sekiz koruyucu tutabilir. Bir koruyucuyu bırakmak,
yuvasını herhangi bir sırada hemen yeniden kullanıma açar. Tüketici `guard.release()`
yöntemi korumayı açıkça sonlandırır ve `guard.release_in_place()` yayımlamayı
eşgüçlü (idempotent) biçimde temizler (`ThinRefGuard<T>` gibi sarmalayıcı
düşürmeleri tarafından kullanılır).

Sahip olan iş parçacığı, `unsafe { retire_hazard(ptr, size); }` çağrısını tam
olarak bir kez yapmadan önce ayırmayı paylaşımlı yayından kaldırır. `core.mem.allocator.cbgr_alloc`
veya düşük düzey `core.intrinsics.runtime.cbgr.cbgr_allocate` içkinliği ile
elde edilmiş bir bloğu ve onun özgün pozitif boyutunu geçin. Bir tarama, adresi
koruyan son koruyucu bırakıldıktan sonra alttaki CBGR depolamasını serbest bırakır.
`force_reclaim_all()` tüm iş parçacıklarından bekleyen emekliye ayırmaları tarar.
`cleanup_thread_hazards()` çağıran iş parçacığının kaydını serbest bırakır. Canlı
kalan koruyucular kendi ayırmalarını korumaya devam eder.

`ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` veya
`deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>`
üzerinden yapılan denetimli referans çözme, kapsamlı bir `affine` `ThinRefGuard<T>`
(`Deref<Target = T>`, `as_ref`, `as_ptr`, `release` ve `Drop` uygulayan) döndürür.
Null işaretçileri ve eksik okuma yetkisini reddettikten sonra `try_deref`, AOT
dahil her yürütme katmanında (null-only atlama olmaksızın) tam nesil ve çağ
doğrulamasını çalıştırmadan önce `SeqCst` sıralamasıyla bir tehlike işaretçisi
yayımlar ve yayımlanan tehlike yuvasını koruyucu bırakılana dek tüm okumalar
boyunca `ThinRefGuard<T>` içinde tutar. `*guard` veya `guard.as_ref()` üzerinden
türetilen ödünç almalar statik olarak koruyucunun kapsamına bağlıdır (`E312`
kaçan ödünç almaları reddeder). `Heap<T>.drop` ve `cbgr_dealloc`, emekliye
ayırmayı `core.mem.hazard` üzerinden koordine eder: nesil hemen iptal edilirken
yük yıkımı ve fiziksel serbest bırakma tüm etkin tehlike koruyucuları serbest
bırakılana dek ertelenir ve son koruyucu bırakıldığında deterministik olarak
geri kazanılır.

### Tehlike etki alanı, koruyucu ve CBGR emekliye ayırma API'si {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`, `HazardStats`, `acquire_hazard`, `retire_hazard`, `hazard_stats` ve `force_reclaim_all`, `core.mem` üzerinden yeniden dışa aktarılır. `HazardDomain`, `GLOBAL_HAZARD_DOMAIN`, `hazard_domain_active`, `retire_cbgr_raw`, `retire_cbgr_with_drop`, `cleanup_thread_hazards` ve ayar sabitlerini doğrudan `core.mem.hazard` modülünden bağlayın.

```verum
// Süreç genelindeki tehlike etki alanı tutamacı (core.mem.hazard içinden bağlanır)
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add; önceki çağı döndürür
    public fn current_epoch(&self) -> Int;   // Acquire yüklemesi
}

// Hızlı yol denetimi: herhangi bir iş parçacığı bir tehlike işaretçisi yayımladığında true
public fn hazard_domain_active() -> Bool;

// Afin tek yuvalı yayımlama koruyucusu
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // eşgüçlü; bekleyen emekliye ayırma varsa geri kazanımı tetikler
}

// Edinme, emekliye ayırma, geri kazanım ve iş parçacığı sonlandırma
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| İşlev | Davranış |
|---|---|
| `retire_hazard(ptr, size)` | CBGR neslini geçersiz kılar ve `ptr` işaretçisini (`cbgr_alloc` veya `core.intrinsics.runtime.cbgr.cbgr_allocate` ile alınmış) ertelenmiş `cbgr_deallocate` için kuyruğa alır; `RETIRED_THRESHOLD` eşiğine ulaşıldığında `force_reclaim_all()` çağrısını tetikler. `ptr` null ise veya `size <= 0` ise panikler. |
| `retire_cbgr_raw(ptr)` | `cbgr_dealloc` tarafından kullanılır. Etkin bir tehlike etki alanı olmadığında doğrudan `cbgr_deallocate` yoluna hızla geçer; aksi durumda nesli (`SeqCst`) iptal eder ve korumasızsa hemen serbest bırakır, canlı bir `HazardGuard` `ptr` adresini sabitliyorsa kuyruğa alır. |
| `retire_cbgr_with_drop(ptr, drop_fn)` | `Heap<T>.drop` tarafından kullanılır. Önce nesli (`SeqCst`) iptal eder, ardından korumasızsa hemen `drop_fn(ptr)` ve `cbgr_deallocate` çalıştırır veya hem yük yıkımını hem de serbest bırakmayı son koruyucu bırakılana dek erteler. |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | Tehlike etki alanının çağ sayacını atomik olarak ilerletir veya okur (`AcqRel` / `Acquire`). |

### Gözlemlenebilirlik — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // distinct non-null protected addresses across all threads
    retired_count:   Int,    // pending retirements across all threads
    thread_count:    Int,    // registered threads
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### Sabitler {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // per-thread slot count
const RETIRED_THRESHOLD:          Int = 64;     // amortises scan cost
const MAX_THREADS:                Int = 256;    // global cap
```

---

## Çağ yöneticisi (epoch manager) {#epoch-manager}

Bir `global()` kurucusu yerine `GLOBAL_EPOCH` statik değişkeni üzerinden ulaşılan
tek bir küresel yönetici:

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// Module-level wrappers over the same static — prefer these.
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

Küresel çağ ve taşma (wraparound) sayaçları, nesil değişikliklerini kaydeden aynı
yöneticiden okunur. Bir ilerleme, kayıtlı geri çağrıları çağırmadan önce sayaçları
günceller. Yönetici, kilit altındayken geri çağrı listesinin anlık görüntüsünü alır
ve geri çağrıları çağırmadan önce kilidi serbest bırakır. Bir geri çağrıyı kaldırmak,
onun sonraki anlık görüntülere katılmasını engeller.

`MemHeaderView.from_header(&header)`, anlık görüntü oluşturulduğunda ayırma
bayraklarını yakalar. Bu anlık görüntü üzerinde `flags()` çağrısı yapmak, başlıkta
sonradan yapılan değişikliklerden sonra yakalanan değeri döndürür.

Çağ eşleştirme, anlık görüntü doğrulamasının ayrı bir parçasıdır. Yorumlayıcı
köprü ayırıcısı ve yerel CBGR ayırıcısı sınırlı bir nesil vericisi kullanır:
ayırma, taşma yapmak yerine tükenmeyi reddeder ve bir ayırmayı emekliye ayırmak
neslini sıfıra ayarlar. Açık bir nesil isteği aynı vericiyi kullanır ve tükendiğinde
bir çalışma zamanı hatası yükseltir; mevcut ayırmaları iptal etmez. Bu kurallar
serbest bırakılmış üst veriye erişimi güvenli kılmaz.

Standart kütüphane çağ yöneticisi için:

* sayaç **`UInt64`** türündedir, ancak yalnızca düşük 16 biti bir referansa
  ulaşır — bu, `epoch_and_caps` alanının `EPOCH_MAX: UInt16 = 0xFFFF` yarısıdır;
* bir zamanlayıcıya göre değil, bir şey `increment_epoch()` çağırdığında ilerler.
  `DEFAULT_SYNC_INTERVAL = 1000`, milisaniye değil, iş parçacığı başına `EpochCache`
  içindeki yeniden yüklemeler arasındaki **denetim** sayısıdır.

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// Deterministic test-only epoch controls
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## Yetkiler {#capabilities}

`core.mem.capability` (`core.mem` içinde tam olarak yeniden dışa aktarılır), her `ThinRef` ve `FatRef` yapısının düşük 16 bitinde taşınan monoton yetki kafesini tanımlar. Yetkiler yalnızca daraltılabilir (attenuated) — bir kez kaldırıldıktan sonra bir hak, daha yüksek ayrıcalıklı bir sahipten yeni bir referans oluşturulmadan geri getirilemez.

```verum
// The raw bitflags, one per capability.
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // bits 8..15 are unassigned

// Named combinations, defined in terms of the bits above.
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// Sekiz bellek yetki biti üzerinde tür güvenli sarmalayıcı.
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### Yetki yardımcıları (`core.mem.capability`) {#capability-helpers-core-mem-capability}

Aşağıdaki tüm yardımcı işlevler `core.mem` içinden yeniden dışa aktarılır:

| Kategori | İşlev | Anlambilim |
|---|---|---|
| **Kapsama** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | `(flags & cap) != 0` olduğunda `true`. |
| **Kapsama** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | `required` içindeki her bit `flags` içinde mevcut olduğunda `true`. |
| **Daraltma** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | Yalnızca `flags & mask` içindeki bitleri korur (monoton daraltma). |
| **Daraltma** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | Belirtilen bitleri temizler (`flags & !to_remove`). |
| **Yüklemler** | `can_delegate(flags: UInt16) -> Bool` | `CAP_DELEGATE` bitini sınar. |
| **Yüklemler** | `can_revoke(flags: UInt16) -> Bool` | `CAP_REVOKE` bitini sınar. |
| **Yüklemler** | `is_borrowed(flags: UInt16) -> Bool` | `CAP_BORROWED` bitini sınar. |
| **Yüklemler** | `can_mutate(flags: UInt16) -> Bool` | **Hem** `CAP_MUTABLE` **hem de** `CAP_WRITE` gerektirir. |
| **Yüklemler** | `can_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE` bitini sınar. |
| **Yetkilendirme** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | Ancak ve ancak `can_delegate(parent_caps)` ve `has_all_capabilities(parent_caps, requested)` sağlanıyorsa `Maybe.Some(requested)` döndürür; aksi halde `Maybe.None`. |
| **İptal** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | Ancak ve ancak `can_revoke(caps)` sağlanıyorsa `Maybe.Some(caps & !to_revoke)` döndürür; aksi halde `Maybe.None`. |
| **Ön ayarlar** | `owned_capabilities() -> UInt16` | `CAP_OWNED` döndürür. |
| **Ön ayarlar** | `shared_borrow_capabilities() -> UInt16` | `CAP_BORROW_SHARED` döndürür. |
| **Ön ayarlar** | `mutable_borrow_capabilities() -> UInt16` | `CAP_BORROW_MUT` döndürür. |
| **Doğrulama** | `validate_read(flags: UInt16) -> Bool` | `CAP_READ` gerektirir. |
| **Doğrulama** | `validate_write(flags: UInt16) -> Bool` | Hem `CAP_WRITE` hem de `CAP_MUTABLE` gerektirir. |
| **Doğrulama** | `validate_execute(flags: UInt16) -> Bool` | `CAP_EXECUTE` gerektirir. |
| **Paketleme** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | Çağı 16..31 bitlerine, yetkileri 0..15 bitlerine paketler. |
| **Paketleme** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | Bir referans sözcüğünden üst 16 bitlik çağı çıkarır. |
| **Paketleme** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | Bir referans sözcüğünden alt 16 bitlik yetkileri çıkarır. |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // CAP_DELEGATE yok

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

Referansların `epoch_and_caps` alanının **düşük** 16 bitine gömülüdür —
`unpack_caps` ifadesi `(epoch_and_caps & 0xFFFF) as UInt16` biçimindedir.
`Database with [Read]` yalnızca `CAP_READ` ayarlı bir referansa derlenir;
bir yazma yöntemini çağırma girişimleri, yöntemin gerektirdiği yetki kümesine
karşı bir derleme zamanı denetimine takılır.

---

## `GenerationalArena` {#generationalarena}

Bir slotmap değil, **baytlar üzerinde bir artış (bump) arenasıdır**: jenerik
değildir, türlendirilmiş tutamaçlar yerine ham adresler (`Int`) döndürür ve
`ArenaHandle`, `insert`, `get` veya `remove` yoktur. Hiçbir şey tek tek
serbest bırakılmaz — `reset()` emekliye ayrılan yığınları serbest bırakır,
etkin tamponu yeniden kullanır ve arenaya giren tüm bekleyen referansları bir
seferde geçersiz kılmak için tek bir paylaşımlı nesil sayacını artırır.

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // address; 0 on failure
a.alloc_aligned(size: Int, alignment: Int) -> Int // no auto-growth on this path
a.reset()                     // frees retired chunks, reuses active buffer, bumps generation
a.destroy()                   // frees all chunks and marks arena destroyed

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// Save and roll back a bump position across chunks within one generation.
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // false if stale or reset() intervened
```

### Parçalı sabitlemeli büyüme {#chunked-pinning-growth}

`GenerationalArena.new(capacity)`, `ArenaConfig.fixed(capacity)` aracılığıyla
sabit boyutlu bir arena oluşturur. Büyütülebilir bir `ArenaConfig` (`ArenaConfig.default()`
veya `ArenaConfig.custom(initial, max, growth)` gibi) ile oluşturulduğunda
`alloc(size)` **parçalı sabitlemeli büyüme** kullanır: etkin yığın bir isteği
karşılayamadığında arena önceki belleği taşımak veya serbest bırakmak yerine
yeni bir sıfırlanmış yığın ayırır ve önceki yığını yerinde sabitler. Bu nedenle
mevcut ham işaretçiler ve dahili `ArenaRegion` tutamaçları, `restore()` ile
geri sarılana, `reset()` ile geçersiz kılınana veya `destroy()` ile serbest
bırakılana kadar tam adreslerinde geçerli kalır.

- `alloc(size)` tüm canlı yığınlar boyunca `config.max_capacity` değerine kadar
  büyür; `ArenaConfig.custom` içinde `max_capacity == 0` ayarlamak **sınırsız
  büyüme** seçer (yalnızca işletim sistemi ayırması ve tam sayı sınırlarıyla
  kısıtlıdır).
- `alloc_aligned(size, alignment)` otomatik büyümeyi **tetiklemez** — hizalanmış
  ayırma etkin yığının kapasitesini aştığında (veya `alignment` pozitif olmadığında
  ya da 2'nin kuvveti olmadığında) `0` döndürür. Ayırmalar `ARENA_ALIGNMENT`
  ötesinde hizalama gerektirdiğinde başlangıç kapasitesini önceden boyutlandırın.
- `used()` ve `capacity()` **tüm canlı yığınlar** (etkin artı emekliye ayrılmış
  sabitlenmiş yığınlar) genelindeki toplamları bildirir.
- `remaining()` büyümeden önce **etkin yığının** kalan baytlarını bildirir
  (`active_capacity - active_used`).
- `contains_ptr(ptr)` hem etkin yığın hem de tüm emekliye ayrılmış sabitlenmiş
  yığınlar genelinde adres kapsamasını denetler (yalnızca adres denetimidir;
  nesli doğrulamaz).

### Anlık görüntüler, sıfırlama ve sonlandırma {#snapshots-reset-and-teardown}

`snapshot()` arenanın yığınlar genelindeki konumunu (toplam kullanılan baytlar,
etkin yığın dizini, etkin yığın ofseti, ayırma sayısı, nesil ve geri sarma
revizyonu) yakalar. `restore(snap)` arena anlık görüntüden sonra büyüdüğünde
yığın sınırları boyunca geri sarar: etkin yığını ve daha yeni tüm emekliye
ayrılmış yığınları serbest bırakır, anlık görüntünün yığınını etkin olarak geri
yükler ve artış işaretçisi ile `alloc_count` değerini geri alır. Anlık görüntü
bayatsa (farklı arena, araya giren `reset()` veya `destroy()` ya da atılmış bir
geri sarma dalından alınmış anlık görüntü) `restore` `false` döndürür.

`restore` nesli artırmadan **geri sarar**, böylece geri alınan aralığa işaret
eden ham referanslar bir CBGR nesil denetiminde başarısız olmadan adres açısından
geçersiz hale gelir (ve serbest bırakılan yığınların eşlemesi kaldırılır); dahili
`ArenaRegion` tutamaçları da atılan ayırmaların asla diriltilmemesi için geri
sarma revizyonlarını kaydeder. CBGR'nin bayat referansları algılaması için
nesli ilerleten işlem `reset()` yöntemidir: tüm emekliye ayrılmış yığınları
serbest bırakır, emekliye ayırma muhasebesini sıfırlar, etkin tamponu yeniden
kullanım için eşlenmiş tutarak etkin tamponun artış işaretçisini ve `alloc_count`
değerini `0` yapar ve `generation` ile `reset_count` sayaçlarını artırır.

`GenerationalArena` bir `Drop` gerçeklenimine sahip değildir: hem emekliye
ayrılmış yığınları hem de etkin tamponu serbest bırakmak ve arenayı yok edilmiş
olarak işaretlemek (`is_destroyed() == true`) için `destroy()` yöntemini açıkça
çağırın.

`GenerationalArena`, `Allocator` **uygulamaz** — bir kapsam için bir artış
ayırıcısı kurmak üzere `MemStackAllocator` kullanın (bkz.
[bağlam kapsamlı ayırıcı](#context-scoped-allocator)).

Arenalar şu kullanım durumları için deyimsel seçimdir:
- AST ağaçları (ayrıştırıcı ömürleri)
- Oyun motoru nesneleri (kare kapsamlı)
- İstek kapsamlı veriler (web sunucusu görevleri)

### Yapılandırma — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // bytes
    max_capacity:     Int,    // bytes; 0 = unbounded growth
    growth_factor:    Int,    // percentage; 200 = double on growth
};
```

| Kurucu | Başlangıç / azami / büyüme |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / %200 (2×) |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / %100 (büyüme yok) |
| `ArenaConfig.custom(initial, max, growth)` | açık bayt; `max == 0` sınırsız büyümeye izin verir |

### Hatalar — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // human-readable formatter
```

`Display` (`.message()` üzerinden yönlendirir), `Debug` (varyantı ve yük
parantezlerini işler), `PartialEq` ve `Eq` uygular.

### Sabitler {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = double
const ARENA_ALIGNMENT:        Int = 8;            // 64-bit word
const ARENA_GEN_INITIAL:      Int = 1;            // matches CBGR GEN_INITIAL
```

---

## Segment ayırıcısı (dahili) {#segment-allocator-internal}

```verum
// Partitioning constants
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// Slice state bytes
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// Segment kinds
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // alias
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // alongside per-slice SliceInfo
```

Ayırmalar ~%12,5 aralıklarla yerleştirilmiş `BIN_COUNT` (73) boyut sınıfına
gruplanır (`size_class.vr` içinde `SIZE_CLASSES`, `BIN_HUGE`, `BIN_FULL`,
`QUEUE_COUNT`, `SMALL_SIZE_MAX`, `MEDIUM_SIZE_MAX`, `LARGE_SIZE_MAX`,
`HUGE_SIZE_THRESHOLD`, `PageKind`, `SizeClassStats` ve yardımcılar
`size_to_bin`, `bin_to_size`, `slices_for_bin`, `page_size_for_bin`,
`blocks_per_page`, `aligned_size`, `is_small_size`, `is_medium_size`,
`is_large_size`, `is_huge_size`, `page_kind_for_bin`, `optimal_bin`,
`fragmentation_percent`). Küçük nesneler `segment_alloc` aracılığıyla iş
parçacığı yerel segmentlerden gelir; orta / büyük ayırmalar ayrıca
defterleştirilir.

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// Lifecycle
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// Freelist pointer-encoding keys (re-exported from `core.mem`)
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// Allocation (Tier-0: through CBGR `cbgr_alloc` rather than directly)
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// Observability
get_heap_stats() -> HeapStats
```

`heap_alloc`, `(ptr, generation, epoch)` döndürür. Bir slab ayırması için nesil,
sayfanın temel nesli artı yuva sayacıdır. Özel (dedicated) bir devasa ayırma
her iki değeri de segment başlığından alır. Kaydedilen nesli ve çağı
`heap_free_validated` işlevine geçin. Her yığın işlemi çağrı süresince geçerli
iş parçacığının yığınını ödünç alır. `get_heap` ile değiştirilebilir bir referans
alan çağıran, bir sonraki yığın işleminden veya kapatmadan önce bunu serbest
bırakmalıdır. İlk ayırma, geçerli iş parçacığı kimliğini işletim sisteminden alır.
Kullanılamayan bir kimlik `ThreadIdUnavailable` üretir. İstatistikleri okumak
başlatılmamış bir yığına dokunmaz.

`init_encoding_keys()` süreç yığını işaretçi kodlama anahtarını (`ENCODE_KEY`)
`core.sys.common.random_bytes` üzerinden işletim sistemi entropi kaynağından
tohumlar; sınırlı 2 denemelik sıfır-dışı yeniden deneme gerçekleştirir ve
anahtarı atomik bir compare-and-swap (`AcqRel`/`Acquire`) ile yükler. Çağrı
eşgüçlüdür (idempotent) ve başlatılan her slab sayfası seçilen kendi anahtarına
sahip olur; böylece entropi kaynağını yeniden denemek mevcut serbest liste
bağlantılarını geçersiz kılamaz. `encoding_keys_are_seeded() -> Bool`, herhangi
bir anahtar bitini ifşa etmeden süreç yığını işaretçi kodlama anahtarının
tohumlanıp tohumlanmadığını bildiren 1 bitlik bir durum yüklemidir. Her iki
işlev de `core.mem` üzerinden yeniden dışa aktarılır.

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // every field zero — bootstrap initialiser
```

### Hatalar — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | insan tarafından okunabilir |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` gerçeklenimi |

`Display` (`.message()` üzerinden yönlendirir), `Debug` ve `Eq`
(varyant bazlı; yük taşıyan varyantlar yükleri karşılaştırır) protokollerini uygular.

### Sabitler {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128 (lock-free fast path)
const PAGE_HEADER_SIZE:          Int    = 128;   // declared in size_class.vr,
                                                 // where blocks_per_page uses it

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

Her iş parçacığı kendi yığınına sahiptir. İş parçacıkları arası bir serbest
bırakma, döndürülen bloğu sahip olan sayfanın atomik listesine ekler.

Her slab sayfası `HeapPageHeader` başlığı için 128 bayt (`PAGE_HEADER_SIZE`)
ayırır. Bitişik blok depolamasını blok başına bir nesil baytı izler.
`blocks_per_page(bin)` her iki bölgeyi de hesaba katar. 64 KiB'lık bir sayfa
7.267 adet sekiz baytlık blok tutar.

`PageQueue.peek()` ön sayfanın eşlenmiş adresini döndürür. Güvensiz `push_front`,
`push_back` ve `remove` yöntemleri münhasıran sahip olunan bir kuyruk gerektirir.
Bağlı bir sayfa kaldırılana kadar aynı adreste eşlenmiş kalmalıdır. Başka bir
kuyruğa ait bir sayfayı kaldırmak `false` döndürür ve her iki kuyruğu da korur.

---

## CBGR hata türleri {#cbgr-error-types}

Referans doğrulama yüzeyi iki hata türü döndürür: `UseAfterFreeError` kayıt türü ve 4 varyantlı `RevocationError` toplam türü.

### `UseAfterFreeError` — kayıt türü {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` referansta saklanan nesli ve çağı döndürür.
`actual_snapshot()`, denetim her iki değeri de gözlemlediğinde
`Maybe.Some((generation, epoch))` döndürür. Bir null referans, bir yetki reddi,
bir sahip uyuşmazlığı veya yalnızca bir boole döndüren bir ayırma denetimi
`Maybe.None` taşır. `type_name()` değer türünü tanımlar. `message()` reddi
açıklar. `Display`, `Debug`, `PartialEq` ve `Eq` uygular.

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

Her iki gözlemlenen değer de mevcut olduğunda
`UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`
kullanın. `null_pointer(type_name)` ve `capability_violation(capability, type_name)`
karşılık gelen tanılamaları oluşturur. `Display` ve `Debug` iletiyi içerir.

### `RevocationError` — 4 varyantlı toplam türü {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

`Display`, `Debug`, `PartialEq` ve `Eq` uygular.

---

## Yetki denetim halkası {#capability-audit-ring}

CBGR sistemi her yetki durumu geçişini bir `CapEvent` olarak kaydeder ve
kilitsiz bir tek üreticili / çok tüketicili halkaya (`cap_audit_ring.vr`)
işler. Gözlemciler — panik sonrası inceleme işleyicileri, çalışma zamanı
izleyicileri ve hata ayıklayıcı kullanıcı arayüzleri — son olayları `recent(n)`
aracılığıyla okur.

### `CapEventKind` — 6 varyantlı etiket {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // capability revoked (e.g., write→read)
    | Attenuate      // capability narrowed (subset retained)
    | RefIncr        // reference count increment
    | RefDecr        // reference count decrement
    | GenBump        // generation field bumped (free path)
    | EpochAdvance   // wraparound-safety epoch bump
    ;
```

### `CapEvent` — 8 alanlı kayıt {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // ring-assigned on commit; 0 = un-committed
    ptr_id:              UInt64,    // CBGR user-pointer address, as a stable id
    generation_before:   UInt32,
    generation_after:    UInt32,    // equal when the event does not bump it
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // equal when the event does not touch caps
    timestamp_ns:        UInt64,    // monotonic clock; 0 when unsupported
};
```

Son alan bir çağ değil, bir **zaman damgasıdır** — halka bir geçişin ne zaman
gerçekleştiğini kaydeder ve çağ bu olayın parçası değildir.

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | seq=0 döndürür |
| `event.bumped_generation() -> Bool` | Revoke + GenBump için true |

`bumped_generation()` fark odaklı değil, **tür odaklıdır**: önceki/sonraki nesil
değerlerinin farklı olup olmamasına bakılmaksızın yalnızca tür `Revoke` veya
`GenBump` olduğunda `true` döndürür. Bu niyet tabanlı anlambilim belge-yorumu
sözleşmesiyle eşleşir ve denetim paketinde sabitlenmiştir.

### Halka API'si {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // power of 2 for efficient mod

is_enabled() -> Bool
enable()                                         // idempotent
disable()
count() -> UInt64                                // last sequence reserved since reset
recent(n: Int) -> List<CapEvent>                 // bounded by min(n, ring fill)

// Each writer takes only the fields its own kind can change, and each
// returns the commit sequence (0 when the ring is disabled).
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // global; ptr_id = 0

commit(event: CapEvent) -> UInt64                // the writers' shared tail
```

`count()` ayrılmış en son sırayı döndürür. Sayaç okunduğunda bir yazıcı hâlâ
o olayı yayımlıyor olabilir. Kaydı devre dışı bırakmak sayacı ve mevcut
girdileri korur.

`recent(n)` en fazla 256 yuvayı inceler ve olayları artan sıra düzeninde
döndürür. Pozitif olmayan bir istek boş bir liste döndürür. Bir okuyucu, yükünü
kopyalarken bir yuvayı alır ve dolu veya üzerine yazılmış bir yuvayı atlar.
Döndürülen her olay bağımsız bir anlık görüntüdür; bu nedenle sonraki işlemeler
ve bir test sıfırlaması önceden döndürülen içeriği korur.

`core.mem` şemsiye kökünde ön eksiz halka yardımcıları `commit_cap_event`,
`recent_cap_events`, `cap_event_count`, `enable_cap_audit`,
`disable_cap_audit` ve `cap_audit_is_enabled` olarak yeniden dışa aktarılır.

---

## Salt okunur tanılama {#read-only-diagnostics}

`core.mem.diagnostics` içebakış yüzeyidir — değiştiren işlem içermez. Panik
sonrası inceleme işleyicileri, çalışma zamanı izleyicileri ve hata ayıklayıcı
entegrasyonları tarafından kullanılır.

### `MemHeaderView` — ayırma başlığı anlık görüntüsü {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // low 16 bits of the header's epoch_and_caps
    capabilities: UInt16,   // high 16 bits of the same word
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — yığın izi girdisi {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // empty when symbolication failed
    file:                Text,   // empty when the source map missed
    line:                Int,    // 1-indexed; 0 = unknown
    column:              Int,    // 1-indexed; 0 = unknown
    instruction_pointer: UInt64, // 0 is the "no frame" sentinel
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // unsymbolicated frame
}
```

### İşlevler {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

Üretici tarafı bağlantıları (her `cbgr_alloc` çağrısında ayırıcıdan `MemHeaderView`
anlık görüntüleri yazmak, VBC hata ayıklama bilgisinden çağrı yığınını doldurmak)
CBGR ayırıcısı ve yorumlayıcı hata ayıklayıcısı tarafından sahiplenilir — bunlar
ayrıca test edilir.

---

## Ham bellek işlemleri {#raw-memory-operations}

İki aile vardır ve birbirinin yerine kullanılamaz.

`core.intrinsics.memory` — referans alır, aynı adlı LLVM içsel işlevine (intrinsic)
indirgenir:

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // overlap-safe
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — **adres** alır; bir referans yerine ham bir
adres tutan kod için Verum ile yazılmış bir yorumlayıcı yedeğine sahiptir:

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // overlap-safe
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // NUL-terminated
fn strcmp(a: Int, b: Int) -> Int
```

Her ikisi de CBGR'yi atlar. Yalnızca ayırıcı gerçeklenimlerinde, FFI sınırlarında
veya güvenliği başka yollarla kanıtlayabildiğinizde kullanın.

8 baytlık ham sözcük işlemleri (`ptr_read`, `ptr_write`), `List<Int>.as_ptr()` /
`as_mut_ptr()` veya bir `Deque<Int>` değer-yuvası yığın dayanağından dışa
aktarılan bir işaretçiye eriştiğinde, çalışma zamanı dışa aktarılan dayanak
aralığını Katman 0 ve Katman 1 genelinde izler (Verum Value-yuvası kodlama/çözme
işlemini koruyarak ve dayanak serbest bırakılmadan önce projeksiyonları iptal
ederek); ham `cbgr_alloc` belleği, paketlenmiş `List<Byte>` veya yabancı
tamponlar için düz makine sözcüğü anlambilimini ise değiştirmez.

`core.base.memory.zero(&mut first, count)` güvensiz bir kapsam gerektirir.
Çağıran, `count` adet ardışık değeri kapsayan münhasıran yazılabilir bir ayırma
sağlar ve sıfır baytların her değer için geçerli bir temsil oluşturduğunu garanti
eder. Sayı negatif olmamalıdır ve toplam bayt sayısı `Int` içine sığmalıdır.
İşlem, yıkıcılarını (destructor) çalıştırmadan önceki değerlerin üzerine yazar.

---

## Sabitler {#constants-3}

```verum
// AllocationHeader layout and flags (core.mem.header)
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags bit constants
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // epoch-cache resync period

const SSO_CAPACITY:    Int = 23;              // core.text — inline capacity
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB,
                                              // i.e. 16 OS pages of 4 KiB
```

Buradaki `PAGE_SIZE` işletim sistemi sayfası değil, **ayırıcının** sayfasıdır;
4096 baytlık olan `core.sys.common.PAGE_SIZE` değeridir (bir `USize`).

---

## Hatalar {#errors}

Üç hata türü yukarıda birer kez bildirilmiştir: [CBGR hata türleri](#cbgr-error-types)
altında `UseAfterFreeError` ve `RevocationError`, [ayırıcı protokolü](#allocerror)
altında `AllocError`.

Bir CBGR ihlalinde çalışma zamanı:
1. Tam tanılama bağlamıyla bir `UseAfterFreeError` oluşturur.
2. Yüklü panik işleyicisini çağırır (varsayılan: yığın iziyle sonlandır).

---

## CBGR yürütme katmanları {#cbgr-execution-tiers}

`core.mem` modülünün kendi seçicisi iki değil dört varyantlı `CbgrTier` türüdür
ve `ExecutionMode` veya `current_mode()` yoktur:

```verum
type CbgrTier is
    | Interpreter    // full validation
    | BaselineJit
    | OptimizingJit
    | Aot            // minimal validation
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

Çalışma zamanı yoklamaları `core.intrinsics.runtime.tier` içinde yer alır:

```verum
fn is_interpreted() -> Bool    // true only under the VBC interpreter
fn get_tier() -> UInt8         // 0 = VBC, 1 = JIT baseline,
                               // 2 = JIT optimized, 3 = AOT
```

AOT altında her ikisi de derleme zamanı sabitleridir. Katman, CBGR denetiminin
çalışıp çalışmadığını değil, nasıl üretildiğini etkiler:

- **Yorumlayıcı**: VBC `Deref` / `DerefMut` işlem kodları aracılığıyla her
  referans çözmede yazılım denetimi — varsayılan olarak güvenli yol, çünkü
  yorumlayıcı referansın statik CBGR katmanından bağımsız olarak her
  referansı doğrular.
- **AOT**: her CBGR katmanı LLVM IR'da ayrı bir kod dizisine indirgenir.
  Katman-0 referansları yükle-karşılaştır-dallan kalıbını yayar; kaçış analizi
  (escape analysis) ile güvenli olduğu kanıtlanan katman-1 referansları
  doğrudan bir yüklemeye (0 ns) indirgenir; katman-2 `&unsafe T` referansları
  ise denetimsiz doğrudan bir yüklemeye derlenir.

Arada bir JIT katmanı yoktur; bir Verum programı ya yorumlayıcıda ya da
AOT ile derlenmiş yerel kod olarak çalışır. `CbgrTier.BaselineJit`,
`CbgrTier.OptimizingJit` ve `get_tier` içindeki `1` / `2` değerleri ne seçilen
ne de döndürülen ayrılmış adlardır — sıfırdan farklı bir katmanı "JIT ile
derlenmiş" değil, "derlenmiş" olarak değerlendirin.

---

## Ayrıca bkz. {#cross-references}

- **[Dil → bellek modeli](/tr/docs/language/memory-model)** — kullanıcı düzeyi anlatım.
- **[Dil → referanslar](/tr/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`.
- **[Dil → CBGR](/tr/docs/language/cbgr)** — kavramsal model.
- **[Mimari → CBGR iç yapısı](/tr/docs/architecture/cbgr-internals)** — veri yapıları + algoritmalar.
- **[intrinsics](/tr/docs/stdlib/intrinsics)** — `ptr_read`, `ptr_write`, `volatile_load/store`.
- **[sys](/tr/docs/stdlib/sys)** — segment ayırıcısı altındaki işletim sistemi düzeyi `os_alloc` / `os_free`.
