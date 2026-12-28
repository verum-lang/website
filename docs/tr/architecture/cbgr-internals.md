---
sidebar_position: 5
title: "CBGR İç Yapısı"
description: "Verum belgeleri: CBGR İç Yapısı."
locale: "tr"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/tr/docs/architecture/cbgr-internals"
---

# CBGR İç Yapısı {#cbgr-internals}

Bu sayfa; Sayaç Tabanlı Nesil Referanslarının (CBGR — yetki tabanlı
nesil referansları) arkasındaki çalışma zamanı yerleşimini, doğrulama
sırasını ve derleme zamanı yükseltme analizlerini kapsar. Kullanıcıya
yönelik model için bkz. [Dil → CBGR](/tr/docs/language/cbgr).

## Hızlı başlangıç {#quick-start}

CBGR referans semantiğini doğrudan gözlemlemek için işlev sınırları boyunca yönetilen bir paylaşılan ödünç alma (`&SlotCounter`) ve değiştirilebilir ödünç alma (`&mut SlotCounter`) geçirin:

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## Veri yapıları {#data-structures}

### AllocationHeader {#allocationheader}

CBGR tarafından izlenen her yığın (heap) yükünün hemen önüne eklenen,
32 bayt hizalı 32 baytlık yapıdır (x86_64 ve aarch64 üzerinde **64
baytlık önbellek satırının yarısı**). Hem Katman 0 yorumlayıcısı hem de
Katman 1 AOT çalışma zamanı, `core/mem/header.vr` dosyasında bildirilen
ve `crates/verum_common/src/layout.rs` içindeki `ALLOCATION_HEADER_*`
konum sabitleriyle sabitlenen bu tek kurallı yerleşimi paylaşır.

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // Konum  0 (4 B) — yük boyutu, bayt cinsinden (başlık hariç)
    alignment: UInt16,       // Konum  4 (2 B) — istenen kullanıcı hizalaması (≤ 4096 doğrulamalı)
    base_offset: UInt16,     // Konum  6 (2 B) — başlık adresi − malloc tabanı (ön boşluk)
    generation: UInt32,      // Konum  8 (4 B) — CBGR nesil sayacı (atomik)
    epoch_and_caps: UInt32,  // Konum 12 (4 B) — paketlenmiş: dönem/epoch (alt 16 bit) + yetkiler (üst 16 bit)
    type_id: UInt32,         // Konum 16 (4 B) — çalışma zamanı tür tanımlayıcısı
    flags: UInt32,           // Konum 20 (4 B) — ayırma durumu bayrakları
    ref_count: UInt32,       // Konum 24 (4 B) — atomik referans sayısı (1 ile başlar)
    total: UInt32,           // Konum 28 (4 B) — tam malloc kapsamı (ön boşluk + 32 + kullanıcı boyutu)
};
```

`generation` (konum 8) ve `epoch_and_caps` (konum 12) 8 baytlık bir
sınır üzerinde yan yana yer alır; böylece `load_generation_epoch_combined()`
sıcak yolda her ikisini tek bir 64 bitlik `Acquire` atomik yüklemesiyle
okuyabilir. Serbest bırakma ve iptal işlemleri başlığı
`Release`/`AcqRel` sıralamasıyla günceller; böylece ek bir tam bellek
bariyerine (fence) gerek kalmadan okuyucu görünürlüğü güvence altına
alınır.

### ThinRef\<T\> {#thinref}

16 bayt (iki 64 bitlik yazmaca sığar). Katman 0 (`&T`) ve Katman 1
(`&checked T`) üzerinde boyutu bilinen `T` türleri için kullanılır;
Katman 2 (`&unsafe T`) ise 8 baytlık ham bir işaretçiye alçaltılır.

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // Konum  0 (8 B) — kullanıcı yüküne işaretçi (başlık ptr - 32 adresindedir)
    generation: UInt32,      // Konum  8 (4 B) — beklenen nesil sayacı
    epoch_and_caps: UInt32,  // Konum 12 (4 B) — yetkiler (bit 0–15) + dönem/epoch (bit 16–31)
};
```

### FatRef\<T\> {#fatref}

32 bayt (64 baytlık bir önbellek satırının yarısı). `T` boyutsuz
olduğunda (dilimler, `dyn` protokol nesneleri) veya taban ayırmadan bir
bayt konumu (offset) taşıyan alt dilim görünümleri için kullanılır.

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // Konum  0 (8 B) — kullanıcı yüküne işaretçi
    generation: UInt32,      // Konum  8 (4 B) — beklenen nesil sayacı
    epoch_and_caps: UInt32,  // Konum 12 (4 B) — yetkiler (bit 0–15) + dönem/epoch (bit 16–31)
    metadata: Int,             // Konum 16 (8 B) — dilim uzunluğu veya dyn vtable işaretçisi
    offset_from_base: UInt32,  // Konum 24 (4 B) — taban ayırmadan bayt konumu (alt dilimler için)
    reserved: UInt32,          // Konum 28 (4 B) — dilim depolama biçimi (0 = değer yuvaları, 1/2/4/8 = paketlenmiş tamsayılar, 0x84/0x88 = paketlenmiş kayan noktalılar)
};
```

## Denetim sırası {#check-sequence}

Kullanıcı yükü `AllocationHeader` yapısından 32 bayt sonra başladığı
(`HEADER_SIZE = 32`) ve `generation` alanı başlık içinde `+8` konumunda
yer aldığı için `header.generation` bellek üzerinde **`user_ptr - 24`**
(`-32 + 8`) adresinde bulunur.

```verum
// core/mem/header.vr ile eşleşen kavramsal hızlı yol denetimi
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

x86_64 üzerinde nesil denetimi hızlı yolu şu makine koduna alçaltılır:

```asm
    mov    rax, [rdi]                 ; r.ptr değerini yükle (kullanıcı yükü, AllocationHeader'dan 32 bayt sonra)
    mov    ecx, [rax - 24]            ; header.generation değerini yükle (32 baytlık başlık içinde konum +8)
    cmp    ecx, [rdi + 8]             ; r.generation ile karşılaştır
    jne    .uaf_handler
    ret
```

CBGR doğrulama hızlı yolu, Katman 0 dereferans başına **`< 15 ns`
tasarım bütçesi** hedefler (AOT altında Katman 1 `&checked T` ve
Katman 2 `&unsafe T` için denetim ek yükü `0 ns` olur).

## Ayırıcı {#allocator}

Standart kütüphane bellek katmanı (`core/mem/segment.vr`,
`core/mem/size_class.vr`, `core/mem/allocator.vr`), Mimalloc tarzı
bölümlenmiş bir yığın tasarımını izler:

- **Segment** (`MemSegment`): 64 KiB dilimlere bölünmüş ve tembel
  olarak tahsis edilen (lazily committed) 32 MiB sanal bellek bölgesi.
- **Sayfa (Page)**: Bir segment içindeki 64 KiB slab sayfası; her sayfa
  tek bir boyut sınıfına hizmet eder.
- **Boyut sınıfları** (`core/mem/size_class.vr`): 8 bayttan 5 MiB'a kadar
  ~%12,5 aralıklarla yerleştirilmiş 73 kutu (`BIN_COUNT = 73`); 73. kutu
  doğrudan büyük ayırmaları yönetir.
- **İş parçacığı başına yerel yığın** (`AllocatorLocalHeap`): Kilit
  gerektirmeyen hızlı yol ayırması ve uzaktan serbest bırakma boşaltımı
  (remote-free draining) için iş parçacığı yerel önbelleği.

Bir nesnenin serbest bırakılması:
1. `header.generation` alanını atomik olarak iptal eder (artırır ve
   taşma durumunu dönem ilerletme yoluyla yönetir).
2. `core/mem/hazard.vr` aracılığıyla emekliye ayırmayı (retirement)
   koordine eder:
   - `Heap<T>.drop` hızlı yol yüklemi olan `hazard_domain_active()`
     (`TABLE != 0`) kontrolünü yapar. Hiçbir iş parçacığı bir tehlike
     işaretçisi (hazard pointer) yayımlamamışsa doğrudan
     `@intrinsic("heap_slot_drop", self.ptr)` ve `cbgr_dealloc`
     çalıştırır; alan etkinse `retire_cbgr_with_drop(ptr, drop_fn)`
     işlevine devreder. Bu işlev nesli iptal eder (`cbgr_invalidate`,
     `SeqCst`) ve herhangi bir etkin `HazardGuard` / `ThinRefGuard<T>`
     `ptr` değerini koruduğu sürece hem yük yıkımını hem de fiziksel
     serbest bırakmayı erteler.
   - `cbgr_dealloc` çağrısı `retire_cbgr_raw(ptr)` üzerinden yönlenir;
     bu işlev etkin bir tehlike alanı olmadığında doğrudan
     `cbgr_deallocate` hızlı yolunu izler, aksi hâlde nesli iptal eder
     (`cbgr_invalidate`) ve `ptr` tehlike koruması altındayken fiziksel
     serbest bırakmayı erteler.
   - `ptr` korunurken bellek yetersizliği (OOM) altında bir
     `RetiredNode` ayırmak başarısız olursa hem `retire_cbgr_raw` hem
     de `retire_cbgr_with_drop`, `Drop` dışına yığın çözülmesi (unwind)
     yapmak veya korunan bir bloğu serbest bırakmak yerine ayırmayı
     iptal edilmiş ve sızdırılmış hâlde tutar.

Süreç çapındaki tehlike alanı (`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`),
her birinde `HAZARD_POINTERS_PER_THREAD = 8` atomik işaretçi yuvası
bulunan önbellek satırına hizalanmış en fazla `MAX_THREADS = 256` iş
parçacığı satırının yanı sıra `RETIRED_THRESHOLD = 64` eşiğinde toplu
hâlde (veya isteğe bağlı olarak `force_reclaim_all()` ve
`cleanup_thread_hazards()` aracılığıyla) taranan kilitsiz bir emekliye
ayırma listesi tutar. Bir okuyucu `acquire_hazard` aracılığıyla bir
CBGR ayırmasını açıkça yayımlayabilir, kaynağını yeniden denetleyebilir
ve son erişime kadar `affine` `HazardGuard` (`ptr`, `is_protecting`,
`release`, `release_in_place`, `Drop`) korumasını elinde tutabilir;
paylaşılan yayımdan bir ayırmayı kaldıran sahip ise bunu
`retire_hazard(ptr, size)` işlevine iletir. Korumalı okuyucular ve
emekliye ayıran sahip bu protokole uymak zorundadır.

`ThinRef<T>.try_deref` ve `deref_thin` üzerinden denetimli dereferans,
tüm yürütme katmanlarında (AOT dâhil) tam nesil ve dönem doğrulamasını
çalıştırmadan önce bir `SeqCst` tehlike işaretçisi yayımlar ve kapsamlı
bir `affine` `ThinRefGuard<T>` (`Deref<Target = T>`, `as_ref`,
`as_ptr`, `release` ve `Drop`) döndürür. `ThinRefGuard<T>` düşürüldüğünde
`HazardGuard.release_in_place()` çağrılır; bu işlem tehlike yuvasını
temizler (`SeqCst`) ve `RETIRED_COUNT != 0` olduğu her durumda
`force_reclaim_all()` çalıştırarak son koruyucu bırakıldığında
ertelenmiş yük yıkımının ve fiziksel serbest bırakmanın belirlenimci
(deterministic) biçimde geri kazanılmasını sağlar; türetilmiş ödünç
almalar ise statik olarak koruyucunun kapsamına bağlı kalır.

## Nesil taşması {#generation-wraparound}

Nesiller 32 bittir (`GEN_INITIAL = 1` ile `GEN_MAX = 0xFFFF_FFFE`
arasında; `0` değeri `GEN_UNALLOCATED` için ayrılmıştır) ve aynı yuva
üzerindeki ~4,29 milyar ayırmadan sonra başa sarabilir.

**Çözüm**: `AllocationHeader.epoch_and_caps` (konum 12) alt 16 bitinde
saklanan ve `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` üst 16
bitinde yansıtılan 16 bitlik dönemler (`UInt16`).
`AllocationHeader.increment_generation` işlevi `GEN_MAX` değerine
ulaştığında:

1. `epoch_and_caps` üzerinde bir CAS döngüsüyle 16 bitlik dönemi atomik
   olarak artırır (üst 16 bitlik yetki maskesini korur ve sessizce başa
   sarıp ABA örtüşmesi yaratmak yerine `0xFFFF` noktasında `UInt16`
   taşmasında panik verir).
2. CAS aracılığıyla `generation` değerini `GEN_INITIAL` değerine
   sıfırlar.
3. Küresel dönem yöneticisini bilgilendirir
   (`core.mem.epoch.notify_generation_wraparound` — `core/mem/epoch.vr` içinde).

Önceki dönemi taşıyan herhangi bir bayat referans, 32 bitlik nesil
sayacı aynı değere yeniden ulaşsa bile bir sonraki dereferansında
doğrulamadan geçemez.

## Yetki bitleri {#capability-bits}

16 bitlik `capabilities` alanının (`AllocationHeader.epoch_and_caps`
üst 16 biti, `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` alt 16
biti) alt 8 biti, tekdüze biçimde daralan (monotonically attenuating)
bir bellek yetkisi kümesini kodlar (`core/mem/capability.vr` içinde
`MemCapability`):

| Bit | Ad | Anlam |
|-----|----|-------|
| 0 | `CAP_READ` | okumalara izin verilir (canlı bir referans için her zaman etkindir) |
| 1 | `CAP_WRITE` | yazmalara izin verilir |
| 2 | `CAP_EXECUTE` | hedef çağrılabilir (işlev işaretçileri) |
| 3 | `CAP_DELEGATE` | referans alt referanslar oluşturabilir |
| 4 | `CAP_REVOKE` | sahip, dolaşımdaki kopyaları iptal edebilir |
| 5 | `CAP_BORROWED` | bu bir sahip değil, ödünç almadır |
| 6 | `CAP_MUTABLE` | `&mut` semantiği (münhasır erişim) |
| 7 | `CAP_NO_ESCAPE` | iyileştirme ipucu: işlev dışına kaçamaz |

**Tekdüze daraltma (monotonic attenuation)**: Bir referans aktarıldıkça
yetkiler yalnızca *kaldırılabilir* — bir `Database.readonly()`
dönüşümü `CAP_WRITE` bitini bir kez temizler ve sonuç bunu bir daha asla
geri kazanamaz. Derleyici bunu her dönüşüm noktasında zorunlu kılar ve
çalışma zamanı başlık daraltması
(`AllocationHeader.attenuate_capabilities`), eşzamanlı iş
parçacıklarının kaldırılan bitleri geri yükleyememesi için atomik bir
`fetch_and` maskesi uygular.

Yazma korumalı bir dağıtım (dispatch) gerekli biti denetler:

```verum
assert(has_capability(caps, CAP_WRITE));
```

Bu denetim tek bir bit düzeyinde VE işlemine ve koşullu dallanmaya
alçaltılır.

## Derleme zamanı analiz paketi {#compile-time-analysis-suite}

Derleyicinin varsayılan Katman 0 `&T` yerine `&checked T` üretmesini
sağlayan katman kararları `verum_cbgr` içindeki bir dizi analizden
gelir:

| Modül | Rol |
|-------|-----|
| `tier_analysis.rs`          | birleşik API — aşağıdaki sonuçları referans başına katman kararlarında birleştirir |
| `escape_analysis.rs`        | ileri yönlü veri akışı; dört durum: `NoEscape`, `MayEscape`, `Escapes`, `Unknown` |
| `escape_categories.rs`      | SBGL kararları için `Escapes` durumunu köken (provenance) verisiyle iyileştirir |
| `ownership_analysis.rs`     | referans başına taşıma/ödünç alma/tüketme işlemlerini izler |
| `concurrency_analysis.rs`   | `Send`/`Sync` güdümlü veri yarışı tespiti |
| `lifetime_analysis.rs`      | klasik ödünç alma denetimi |
| `nll_analysis.rs`           | sözcüksel olmayan yaşam süreleri (ince taneli bölge çıkarımı) |
| `polonius_analysis.rs`      | zor durumlar için Polonius tarzı köken izleme |
| `dominance_analysis.rs`     | baskınlık (dominator) tabanlı yükseltme |
| `points_to_analysis.rs`     | Andersen tarzı işaret etme (points-to) grafiği |
| `smt_alias_verification.rs` | diğerleri kesin sonuca ulaşamadığında SMT destekli takma ad (alias) kanıtları |

Boru hattı referansları her analizden geçirerek her `RefId` için
kararları ve eniyileyicinin katman dağılım raporunda kullanılan
istatistikleri kaydeden bir `TierAnalysisResult` üretir.

### Yükseltme kuralı {#promotion-rule}

Yalnızca `NoEscape` olarak sınıflandırılan referanslar SBGL (yığın
destekli nesilsiz) yükseltme için uygundur. `MayEscape` ve `Escapes`
Katman 0'da kalır. Salt sözdizimsel analizler kesin sonuca
ulaşamadığında `smt_alias_verification.rs` SMT çözücüsüne iki
referansın aynı belleği gösterip gösteremeyeceğini (alias) sorar —
örtüşmeme kanıtı dışındaki her sonuç Katman 0'a geri düşer.

## Gecikme bütçeleri {#latency-budgets}

CBGR, kullanıcıya dönük sıkı gecikme ve bellek bütçeleri etrafında
tasarlanmıştır:

| İşlem | Tasarım bütçesi | Notlar |
|-------|-----------------|--------|
| Katman 0 `&T` dereferans denetimi | `< 15 ns` | `[ptr - 24]` adresindeki `header.generation` üzerine tek yükleme-karşılaştırma-dallanma (veya `generation` + `epoch_and_caps` birleşik 64 bit yüklemesi). |
| Katman 1 `&checked T` dereferansı | `0 ns` denetim ek yükü | Derleme zamanı kaçış/baskınlık yükseltmesinden sonra doğrudan yükleme. |
| Katman 2 `&unsafe T` dereferansı | `0 ns` denetim ek yükü | `unsafe` içinde ham 8 baytlık işaretçi yüklemesi. |
| Bellek ek yükü | `< %5` hedefi | 32 baytlık `AllocationHeader` (yarım önbellek satırı) + 16 baytlık `ThinRef<T>`. |
| Ayırma / serbest bırakma hızlı yolu | İş parçacığı başına kilitsiz | Serbest bırakmada atomik `generation` artırımı ile `AllocatorLocalHeap` 64 KiB sayfalarından karşılanır. |

## VBC katman işlem kodları {#vbc-tier-opcodes}

Her katman ayrı bir VBC yönergesidir; dolayısıyla katman kararı bayt
koduna kadar görünür durumdadır — hem Katman 0 yorumlayıcısı hem de
Katman 1 AOT alçaltma boru hattı aynı işlem kodlarını okur:

| İşlem kodu | Anımsatıcı | Anlam |
|------------|------------|-------|
| 0x70 | `Ref`           | Katman 0 değişmez ödünç alma |
| 0x71 | `RefMut`        | Katman 0 değiştirilebilir ödünç alma |
| 0x72 | `Deref`         | CBGR doğrulamalı dereferans |
| 0x73 | `DerefMut`      | doğrulamalı değiştirilebilir dereferans |
| 0x74 | `ChkRef`        | açık doğrulama denetimi (koruyucu) |
| 0x75 | `RefChecked`    | Katman 1 — derleyici tarafından güvenli kanıtlanmış, AOT'ta 0 ns denetim ek yükü |
| 0x76 | `RefUnsafe`     | Katman 2 — güvensiz, AOT'ta 0 ns denetim ek yükü |
| 0x77 | `DropRef`       | bir referansı düşür (yalnızca kayıt tutma) |
| 0x7A | `RefLocal`      | türlenmiş yığın-yerel skaler referans (AOT'ta alloca adresi) |
| 0x7B | `RefObj`        | türlenmiş yığın-nesnesi referansı (AOT'ta doğrudan işaretçi aktarımı) |
| 0x7C | `RefCheckedMut` | Katman 1 değiştirilebilir referans |
| 0x7D | `RefUnsafeMut`  | Katman 2 değiştirilebilir referans |

### Yürütme kiplerine göre katman davranışı {#tier-behaviour-across-execution-modes}

| Kip                | Katman 0 dereferans | Katman 1 dereferans | Katman 2 dereferans |
|--------------------|---------------------|---------------------|---------------------|
| Katman 0 Yorumlayıcı | tam denetim  | tam denetim (önce güvenlik) | tam denetim (önce güvenlik) |
| Katman 1 AOT (LLVM, debug)   | tam denetim  | doğrudan yükleme | doğrudan yükleme |
| Katman 1 AOT (LLVM, release) | tam denetim; kaçış analizinin güvenli kanıtladığı yerlerde kaldırılır | doğrudan yükleme | doğrudan yükleme |

Yorumlayıcı katmandan bağımsız olarak *her* dereferansı kasıtlı
biçimde doğrular — varsayılan olarak güvenli yürütücüdür. Katman 1 ve
Katman 2, denetimin statik olarak ortadan kaldırıldığı Katman 1 LLVM
AOT altında 0 ns denetim kaldırma avantajını sağlar. Üretim yürütmesi
bu iki katmanı kullanır (GPU çekirdekleri için MLIR AOT ile birlikte
Katman 0 VBC yorumlayıcısı ve Katman 1 LLVM AOT); `verum_compiler` ve
`verum_codegen::mlir::jit` içinde deneysel JIT giriş noktaları bir
üretim katmanından ziyade etkileşimli geliştirme için bulunur.

### MLIR alçaltması {#mlir-lowering}

`verum` MLIR diyalekti VBC CBGR işlemlerini yansıtır (`crates/verum_codegen/src/mlir/dialect/cbgr.rs`):

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

LLVM alçaltmasında (`crates/verum_codegen/src/llvm/vbc_lowering.rs`) her
`verum_vbc::types::CbgrTier`, karşılık gelen `RefTier` değerine eşlenir:

- `CbgrTier::Tier0` (`RefTier::Tier0`) — yönetilen referans; `core/mem`
  başlık sözleşmesine karşı tam doğrulama üretir.
- `CbgrTier::Tier1` (`RefTier::Tier1`) — derleyici tarafından kanıtlanmış
  `&checked T`; nesil denetimi olmadan doğrudan yüklemeye alçaltılır.
- `CbgrTier::Tier2` (`RefTier::Tier2`) — programcı tarafından kanıtlanmış
  `&unsafe T`; denetimsiz ham yüklemeye alçaltılır.

## İş parçacıkları ve eşzamanlılık {#threads-and-concurrency}

CBGR hızlı yolda kilitsiz olacak şekilde tasarlanmıştır:

- İş parçacığı başına yerel yığın çekişmeyi önler.
- Nesiller atomik yüklemelerdir (x86_64 TSO üzerinde bariyer gerekmez).
- Tehlike işaretçileri (`core/mem/hazard.vr`) eşzamanlı okuyucuları
  erken geri kazanıma karşı korur.

Zayıf sıralamalı mimarilerde (aarch64) dereferans sırasında `Acquire`
sıralaması, serbest bırakma ve iptal sırasında ise `Release`/`AcqRel`
sıralaması gereken iş parçacıkları arası görünürlüğü sağlar.

## Analiz yapılandırma ayarları {#analysis-configuration-knobs}

CBGR, her statik analiz geçişi boyunca tek biçimli bir yapılandırma
yüzeyi sunar. **Aşağıda listelenen her geçit tüketici kodu tarafından
uygulanır** ve ilgili çözümleyici modülünün içindeki bir birim testiyle
sabitlenir — kullanıcıya dönük sözleşme "alanı ayarla, farkı gözlemle"
şeklindedir.

Yapılandırmalar ortak bir biçim paylaşır:

* Her `*Config`, üretim kullanımına uygun varsayılanlar taşır.
* Aynı yapılandırmanın birden fazla tutuma sahip olduğu durumlarda
  (agresif, muhafazakâr veya devre dışı), fabrika yapıcıları bunları
  dışa açar.
* Bir sonuç yapısı (struct) bulunduğunda, tanı oluşturucuların
  çözümleyicinin iç durumunu yeniden okumasına gerek kalmaması için
  yapılandırma mantıksal değerlerini `*()` erişimcileri aracılığıyla
  yansıtır.
* `min_confidence` tarzı eşik alanları her uyarı sınıfını özdeş biçimde
  filtreler (algılayıcı başına merkezi olarak uygulanan tek bir süzgeç
  geçişi).
* Varsayılanı `0` olan `max_*` üst sınır alanları "sınırsız" anlamına
  gelir; herhangi bir pozitif değer, kesilen kuyrukta girdilerin
  kaçırılabilmesi pahasına analiz maliyetini sınırlar (çözümleyici
  kaynağında satır içi olarak belgelenmiştir).

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| Alan                   | Varsayılan | Neyi denetler                                          |
|------------------------|------------|--------------------------------------------------------|
| `infer_lifetimes`      | `true`  | Evre 1 (referans başına yaşam süresi oluşturma). `false` olduğunda çözümleyici Evre 1'i tamamen atlar; sonraki evreler boş bir `ref_lifetimes` eşlemi görür. Yaşam süresi kimliklerini bir üst IR'den içe aktaran gömülü sistemler tarafından kullanılır. |
| `check_outlives`       | `true`  | Evre 4 (kısıt çözme). `false` olduğunda kısıt vektörü yine dışa sunulur (kendi çözücüsünü süren çağırıcılar bunu tüketir) ancak `violations` boş kalır ve `stats.constraints_solved == 0` olur. |
| `detailed_diagnostics` | `true`  | `LifetimeAnalysisResult.detailed_diagnostics()` üzerinden sunulur. Tanı oluşturucular ayrıntılı (konum / bölge / zincir detayı) ve sıkı (tek satırlık özet) sunum arasında seçim yapmak için buna danışır. |
| `max_iterations`       | `1000`  | Canlılık (liveness) sabit nokta döngüsü için üst sınır. Patolojik denetim akışı grafiklerinin (CFG) sınırsız analiz süresinde çalışmasını önler. |

### `NllConfig` {#nllconfig}

| Alan                   | Varsayılan | Neyi denetler                                          |
|------------------------|------------|--------------------------------------------------------|
| `two_phase_borrows`    | `true`  | `NllAnalysisResult.two_phase_borrows_enabled()` üzerinden sunulur. Tanı oluşturucular tek evreli ödünç alma reddini açıklarken buna danışır — `false` olduğunda ileti çözüm olarak iki evreli ödünç almayı etkinleştirmeyi önerebilir; `true` olduğunda ret yapısaldır. |
| `polonius_mode`        | `false` | `NllAnalysisResult.polonius_mode()` üzerinden sunulur. Sonucu sonraki Polonius köken izleme tüketimi için etiketler. |
| `max_iterations`       | `1000`  | Hem canlılık hem de kısıt çözücü sabit nokta döngüleri için üst sınır. |
| `detailed_diagnostics` | `true`  | Ayrıntılı ve sıkı sunum için `NllAnalysisResult.detailed_diagnostics()` üzerinden sunulur. |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| Alan                | Varsayılan      | Neyi denetler                                       |
|---------------------|-----------------|-----------------------------------------------------|
| `track_stack`       | `false`         | `false` olduğunda `AllocationKind::Stack` ayırmaları analizden düşürülür (yığın yaşam süresi yapısaldır, yığın bellek/heap tarzı değildir). |
| `track_temporaries` | `false`         | `AllocationKind::Temporary` (ifade sonucu ayırmaları) için `track_stack` ile aynı biçimdedir. Bunları izlemeye gereksinim duyan gömülü çağırıcılar etkinleştirir. |
| `detect_leaks`      | `true`          | Sızıntı algılama geçişi. `false` olduğunda analiz durumundan bağımsız olarak sızıntı uyarı listesi boş olur. |
| `min_confidence`    | `0.5`           | `confidence` değeri eşiğin altında kalan her uyarı sınıfını (çift serbest bırakma, serbest bırakma sonrası kullanım, sızıntı) filtreler. |
| `max_blocks`        | `0` (sınırsız)  | `extract_allocation_sites` içinde CFG blok taramasını sınırlar. Ödünleşim: kesilen kuyruktaki ayırmaları kaçırma pahasına sınırlı analiz maliyeti. |

### `PoloniusConfig` {#poloniusconfig}

| Alan                   | Varsayılan | Neyi denetler                                          |
|------------------------|------------|--------------------------------------------------------|
| `max_iterations`       | `1000`  | `compute_output_facts` içindeki Datalog tarzı sabit nokta döngüsü için üst sınır. |
| `location_sensitive`   | `true`  | `PoloniusAnalysisResult.is_location_sensitive()` üzerinden sunulur. Tanı oluşturucular bir ödünç verme reddini açıklarken buna danışır — `false` olduğunda ileti çözüm olarak konum duyarlı analizi etkinleştirmeyi önerebilir; `true` olduğunda ret yapısaldır. |
| `check_moves`          | `true`  | `PoloniusAnalysisResult.check_moves_enabled()` üzerinden sunulur. Çözümleyiciyi `MoveTracker` tümleştirmesiyle saran sonraki tüketiciler izleyiciye danışmadan önce bu bayrağı denetler — `false` taşıma hatası sınıfını tanı yüzeyinden bastırır. |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| Alan                     | Varsayılan | Neyi denetler                                          |
|--------------------------|------------|--------------------------------------------------------|
| `enable_interprocedural` | `true`  | İşlevler arası kaçış analizi. Devre dışı bırakıldığında işlev başına muhafazakâr sonuçlara geri dönülür. |
| `max_iterations`         | `100`   | İşlevler arası sabit nokta döngüsü için üst sınır. |

### `AbstractionConfig` (yol duyarlı yüklem soyutlama) {#abstractionconfig-path-sensitive-predicate-abstraction}

| Alan                   | Varsayılan | Neyi denetler                                          |
|------------------------|------------|--------------------------------------------------------|
| `max_abstraction_level`| `4`     | `abstract_predicate` tarafından istenen soyutlama düzeyini sınırlar. Daha yüksek → daha agresif (daha az kesin). |
| `path_threshold`       | `50`    | Yol sayısı bunun altındayken `merge_similar_paths` işi atlar. |
| `use_z3_equivalence`   | `true`  | `check_equivalence_z3` işlevini denetler. `false` olduğunda yöntem SMT katmanını çağırmadan muhafazakâr "kanıtlanabilir biçimde eşdeğer değil" yanıtını döndürür (istatistik sayacı yine artar). `z3_equivalence_enabled()` üzerinden sunulur. |
| `use_subsumption`      | `true`  | `check_subsumption_z3` işlevini simetrik olarak denetler. `subsumption_enabled()` üzerinden sunulur. |
| `use_widening`         | `true`  | `abstract_level3` üzerinde ana anahtar. `false` olduğunda düzey-3 düzey-2'ye (genişletme yok) geri düşer — derin iç içe döngülerde daha yavaş yakınsama pahasına kesinliği korur. `widening_enabled()` üzerinden sunulur. |
| `widening_threshold`   | `3`     | Genişletme etkinken: aynı yüklem özeti (hash) üzerinde bu kadar yinelemeden sonra genişletir. |
| `max_cache_size`       | `10000` | Uzun çalışmalarda bellek büyümesini sınırlamak için soyutlama / eşdeğerlik / kapsama önbelleklerini sınırlar. |
| `incremental_merging`  | `true`  | `incremental_merging_enabled()` üzerinden sunulur. Yol listeleri üreten harici numaralandırıcılar, yolları üretildikçe birleştiriciye katlayıp katlamamaya (artımlı) veya tam listeyi biriktirip sonunda bir kez birleştirmeye karar vermek için buna danışır. |

### `PromotionConfig` {#promotionconfig}

| Alan                   | Varsayılan | Neyi denetler                                          |
|------------------------|------------|--------------------------------------------------------|
| `enable_promotion`     | `true`  | Ana anahtar. `false` olduğunda analizden bağımsız olarak her referans `KeepManagedConservative` durumuna düşer. |
| `extra_conservative`   | `false` | Yükseltme kararına async/await geçişi + istisna yolu güvenlik denetimlerini ekler. `aggressive()` bunu temizler; `conservative()` ayarlar. |
| `allow_heap_promotion` | `false` | `false` (varsayılan) olduğunda `is_stack_allocated == false` olan bir referans, baskınlık + kaçış analizi onaylasa bile `KeepManagedConservative` durumuna geri düşer. Güvenli varsayılan budur — yığın bellek (heap) köklü yükseltmeler çözümleyicinin o referans için üretmediği ek canlılık analizi gerektirir. `PromotionConfig::aggressive()` bunu `true` yapar. |
| `confidence_threshold` | `0.95`  | Yükseltme yapılandırmasında kaydedilen bilgilendirici güven eşiği. |

Kolaylık yapıcıları:

| Yapıcı           | Etki |
|------------------|------|
| `default()`      | Güvenli yığın bellek varsayılanıyla etkin (yığın bellek yükseltmesi yok). |
| `aggressive()`   | Etkin, yığın bellek yükseltmesine izin verir, daha düşük güven eşiği (`0.80`). |
| `conservative()` | `extra_conservative` etkin ve sıkı bir güven eşiği (`0.99`) ile etkin. |
| `disabled()`     | Ana anahtar kapalı — her referans yönetilen (managed) olarak kalır. |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| Alan                 | Varsayılan      | Neyi denetler                                         |
|----------------------|-----------------|-------------------------------------------------------|
| `detect_data_races`  | `true`          | Yarış algılama geçişi. `false` boş bir veri yarışı uyarı listesi döndürür. |
| `detect_deadlocks`   | `true`          | Kilit döngüsü algılama. `false` boş bir kilitlenme (deadlock) uyarı listesi döndürür. |
| `check_thread_safety`| `true`          | Send/Sync yüzey taraması. |
| `min_confidence`     | `0.5`           | `confidence` değeri eşiğin altında kalan her uyarıyı filtreler. |
| `max_accesses`       | `0` (sınırsız)  | Çözümleyicinin bellek erişimi listesini sınırlar. Üst sınıra ulaşıldığında `extract_accesses` erken döner. |

### `EnhancedContextConfig` (bağlam duyarlı analiz) {#enhancedcontextconfig-context-sensitive-analysis}

| Alan              | Varsayılan | Neyi denetler                                       |
|-------------------|------------|-----------------------------------------------------|
| `flow_sensitive`  | `false` | `ContextSensitiveAnalyzer.flow_sensitive_enabled()` üzerinden sunulur. Akış başına durum tutan sonraki analizler akış-durumu eşlemini kurup kurmamaya karar vermek için buna danışır. |
| `adaptive_depth`  | `false` | `true` olduğunda `with_config` bir `AdaptiveDepthPolicy::new(default_depth, max_depth)` kurar; böylece bağımlı yuva devreye girer. `adaptive_depth_enabled()` üzerinden sunulur. |
| `compression`     | `false` | `true` olduğunda, hiçbiri ayarlanmamışsa `with_config` yeni bir `ContextCompressor` kurar; önceden var olan özel sıkıştırıcılar korunur. `compression_enabled()` üzerinden sunulur. |
| `default_depth`   | `3`     | `adaptive_depth == false` olduğunda kullanılan varsayılan analiz derinliği. `default_depth()` üzerinden sunulur. |
| `max_depth`       | `10`    | Bağlam derinliği üzerinde sert üst sınır (güvenlik denetimi). `max_depth()` üzerinden sunulur. |

`EnhancedContextConfig::all_enabled()` kolaylık yapıcısı üç mantıksal
değeri `true` yapar ve derinlik varsayılanlarını (`3` / `10`) korur.
Yeni bir `ContextSensitiveAnalyzer::new()` üzerinde
`with_config(EnhancedContextConfig::all_enabled())` çağırmak
`with_all_enhancements()` yapıcısıyla aynı etkin biçimi üretir —
`depth_policy` + sıkıştırıcı otomatik olarak kurulur.

### `ParallelConfig` (bağlam duyarlı paralel analiz) {#parallelconfig-context-sensitive-parallel-analysis}

| Alan             | Varsayılan | Neyi denetler                                          |
|------------------|------------|--------------------------------------------------------|
| `threshold`      | `10`    | `should_parallelize` yalnızca girdi boyutu bu değeri karşıladığında `true` döndürür. Eşiğin altında `analyze_parallel` sıralı çalışır. |
| `max_threads`    | `0` (rayon varsayılanı) | `> 0` olduğunda `analyze_parallel`, çağrı süresince o kadar işçiyle sınırlandırılmış özel bir `rayon::ThreadPool` kurar. Havuz kurma hataları küresel havuza geri düşer. |
| `work_stealing`  | `true`  | Belgelenmiş tutum. Rayon'un alttaki zamanlayıcısı her zaman iş çalmalıdır (work-stealing); `work_stealing_enabled()` erişimcisi bildirilen tutumu dışa sunan tanılar için vardır. |

### `ValueTrackingConfig` (kaçış iyileştirmesi için somut değer izleme) {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| Alan                           | Varsayılan | Neyi denetler                                      |
|--------------------------------|------------|----------------------------------------------------|
| `enable_constant_propagation`  | `true`  | `propagate_constant` içindeki somut değer yazmalarını, `propagate_binop` içindeki sabit hızlı yolunu ve `propagate_phi` içindeki somuta-birleştirme yolunu denetler. `false` olduğunda hiçbir somut durum kaydedilmez; sonraki sabit katlama hiçbir şey görmez. |
| `enable_range_analysis`        | `true`  | `propagate_binop` içindeki aralık iyileştirme dalı. `false` olduğunda aralık hesaplaması tamamen atlanır. |
| `enable_symbolic_execution`    | `true`  | `propagate_constant`, `propagate_binop` ve `propagate_phi` içindeki sembolik-ayna yazmaları. `false` olduğunda hiçbir `SymbolicValue` oluşturulmaz. |
| `max_iterations`               | `100`   | `track_concrete_values_with_config` içindeki iş listesi (worklist) yineleme üst sınırı. Patolojik CFG'lerde analiz maliyetini sınırlar; aşıldığında yayılım o ana kadar kaydedilmiş blok durumlarıyla durur (en iyi çaba kısmi sonucu). |

Üç alan geçidi bağımsızdır — sabit izlemeden vazgeçmek sembolik ve
aralık izlemeyi etkin tutar (ve tersi), böylece çağırıcılar kesin bir
analiz başına maliyet / kesinlik profili oluşturabilir. Yapılandırma, bir
`ValuePropagator` oluşturulurken veya geliştirilmiş kaçış çözümleyicisi
sürülürken iletilir; her ikisi de aynı `ValueTrackingConfig` biçimine
uyar ve geçitleri iş listeleri boyunca tekdüze biçimde yayar.

### `DiagnosticsConfig` {#diagnosticsconfig}

| Alan                   | Varsayılan  | Neyi denetler                                       |
|------------------------|-------------|-----------------------------------------------------|
| `file_name`            | `<source>`  | Oluşturulan tanılarda kullanılan konum kaynak dosya adı. |
| `include_tier_reasons` | `true`      | Katman 0 nedenini (kaçış türü, baskınlık durumu vb.) not olarak ekler. |
| `confidence_threshold` | `0.7`       | Güveni eşiğin altında kalan uyarıları bastırır. |
| `include_help`         | `true`      | Kurallı düzeltme önerisini ekler. |
| `include_doc_urls`     | `true`      | `verum-lang.org/errors/<code>` URL'sini ekler. |

### Bağlantı doğrulama testleri (etki kanıtı) {#wire-up-tests-proof-of-effect}

Yukarıda listelenen her geçidin, kendi çözümleyici modülü içinde alanın
belgelenmiş etkisini doğrulayan karşılık gelen bir birim testi vardır:

| Modül                  | Bağlantı doğrulama testleri                                      |
|------------------------|------------------------------------------------------------------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`, `check_outlives_false_returns_empty_violation_list`, `detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result` (üç mantıksal değer üzerinde 8 hücreli doğruluk tablosu) |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`, `max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`, `max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result` (iki mantıksal değer üzerinde 4 hücreli doğruluk tablosu) |
| `predicate_abstraction`| `config_accessors_mirror_construction_values` (`tests/predicate_abstraction_integration_tests.rs` içinde dört mantıksal değer üzerinde 16 hücreli doğruluk tablosu) |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`, `parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive`                     |

Envanteri yerel olarak şu komutla çalıştırın:

```bash
cargo test -p verum_cbgr --lib analysis
```

## Ayrıca bakınız {#see-also}

- **[Stdlib → mem](/tr/docs/stdlib/mem)** — kullanıcıya yönelik API.
- **[Dil → CBGR](/tr/docs/language/cbgr)** — programcının modeli.
- **[Çalışma zamanı katmanları](/tr/docs/architecture/runtime-tiers)** —
  yorumlayıcı / AOT genelinde CBGR.
