---
sidebar_position: 20
title: Intrinsic, Değer Kopyalama ve ABI Sözleşmeleri
description: VBC intrinsic dağıtımını, döndürülen referansları, değer kopyalamayı, FFI bayt tamponlarını, çapraz hedef indirgemesini ve sınırlı yığın dolaşımını yöneten derleyici ve çalışma zamanı değişmezleri.
locale: "tr"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/tr/docs/architecture/intrinsic-and-abi-contracts"
---

# Intrinsic, Değer Kopyalama ve ABI Sözleşmeleri {#intrinsic-value-copy-abi-contracts}

Verum, her programı hem Katman 0 yorumlayıcısı hem de Katman 1 LLVM AOT arka ucu tarafından tüketilen tek bir ara gösterim — [VBC bayt kodu](/tr/docs/architecture/vbc-bytecode) — üzerinden yürütür. Her iki katman da gizli çalışma zamanı ara katmanları (shim) olmadan birebir aynı anlambilimi gözlemlemek zorunda olduğundan, dil bildirimleri, VBC işlem kodları (opcode), bellek yerleşimleri ve yabancı ABI'ler arasındaki sınır altı katı mimari sözleşmeyle yönetilir:

1. **VBC-Öncelikli Intrinsic Dağıtımı** — ilkel kimliğinin tek sahibi bir kayıt defteridir; hiçbir katmanda proje tarafından yazılmış C/C++ ara katmanı bulunmaz.
2. **Sınırlı Dolaşım ve Yığın Büyütmeme Yasası** — derleyici ve çalışma zamanı geçişleri, olağan işletim sistemi iş parçacığı yığınları üzerinde açık ve sınırlı iş listeleri kullanır.
3. **Döndürülen Referans Sözleşmesi (`&T`)** — bir yazmacın adres mi yoksa önceden yüklenmiş bir değer mi taşıdığının sahibi, fiilen seçilen yerel üreticiler ve çağrı noktası makbuzlarıdır.
4. **Değer Kopyalama Sözleşmesi** — `CloneTyped`, yedi sözdizimsel kopyalama sınırı boyunca çözümlenmiş bildirimlere göre sahip olunan depolamayı kopyalar.
5. **FFI Bayt Tamponu Sözleşmesi** — paketlenmiş `[Byte; N]` tamponları, ayrılmış adımlı `FatRef<T>` dilimleri ve hedefe duyarlı `sockaddr` yerleşimleri C ABI'sini temiz biçimde geçer.
6. **Çapraz Hedef İndirgeme Değişmezi** — platforma özgü her kod üretimi kararı, derleyici konağının işletim sistemini veya mimarisini değil, LLVM modülünün hedef üçlüsünü (target triple) okur.

```mermaid
flowchart LR
    Src["Verum Kaynağı (.vr)"] --> VBC["VBC Bayt Kodu + TypeRef"]
    Reg["Intrinsic Kayıt Defteri<br/>(verum_vbc::intrinsics)"] -. "kimlik ve argüman sayısı" .-> VBC
    VBC --> T0["Katman 0: VBC Yorumlayıcısı<br/>doğrudan opcode işleyicileri"]
    VBC --> T1["Katman 1: LLVM AOT İndirgemesi<br/>target_triple.rs + yerel makbuzlar"]
    T0 --> OS["Belgelenmiş OS ABI<br/>(sistem çağrıları / libSystem / Win32)"]
    T1 --> OS
```

---

## Hızlı başlangıç {#quick-start}

Çalıştırılabilir bir kod parçacığında ödünç alınmış alan okumalarını ve bir kayıt sınırı boyunca açık değer kopyalamayı doğrulayın:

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

## 1. VBC-Öncelikli Intrinsic Dağıtım Sözleşmesi {#vbc-intrinsic-dispatch}

### Zihinsel Model {#mental-model}

Dil ve standart kütüphane ilkelleri **VBC intrinsic'leridir**. Intrinsic kayıt defteri (`crates/verum_vbc/src/intrinsics/`), her işlemin kurallı kimliğinin ve argüman sayısının (arity) sahibidir. Katman 0 yorumlayıcısı VBC yönergesini doğrudan yürütür; Katman 1 arka ucu ise aynı VBC yönergesini hedef makine yönergelerine veya LLVM IR'ye indirger.

:::caution{title="Proje Tarafından Yazılmış C/C++ Ara Katmanları Yasaktır"}
Hiçbir yürütme katmanı, bir Verum ilkelini proje tarafından yazılmış C veya C++ kodunu çağırarak, bir C ara katmanını bit koduna veya statik arşive derleyerek ya da opak bir konak-Rust kestirmesiyle ikame ederek gerçekleştiremez. LLVM, LLD ve TableGen'e yönelik derleyici-konak bağlamaları ile platform sınırındaki belgelenmiş işletim sistemi ABI'leri (bkz. [libc’siz Mimari](/tr/docs/architecture/no-libc-architecture)), Verum işlem indirgemesinden ayrıdır.
:::

Standart kütüphane, intrinsic'leri iki yasal biçimde bildirir:

```verum
// Biçim 1: @intrinsic(...) çağrı biçimini kullanan gövdeli sarmalayıcı
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// Biçim 2: LLVM-kurallı intrinsic adı taşıyan gövdesiz bildirim
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### Gövde `@intrinsic` ve Tablo Yetkisi {#body-intrinsic-vs-table-authority}

Gövdesi tek bir `@intrinsic("...", args)` çağrısından oluşan her genel standart kütüphane işlevi, aynı zamanda `register_stdlib_intrinsics` (`crates/verum_vbc/src/codegen/mod.rs`) içinde önceden kaydedilmiş **olmamalıdır**.

- Kaynak gövdedeki `@intrinsic(...)` çağrısı tek dağıtım yetkisidir.
- Ön-kayıt tablosu, paralel bir Verum gövdesine sahip olmayan gövdesiz yöntem takma adları (örneğin `Duration`, `Instant`, `Stopwatch`, `PerfCounter` ve `DeadlineTimer` çalışma zamanı yöntemleri) için münhasıran ayrılmıştır.
- Çağrılabilir kimlik `intrinsic_name` üzerinden gelirken, yürütülebilir kaynak sahipliği `has_source_body` üzerinden gelir. Doğrudan çağrılar ve birinci sınıf işlev değerleri üzerinden yapılan çağrılar birebir aynı kimliği, argüman sayısını ve yetki (capability) denetimlerini korur.
- Yerel gerçekleştirmeler yalnızca kurallı kayıt defteri kimliği ve denetlenmiş ABI üzerinden bağlanır — tek başına eşleşen bir sembol adı hiçbir intrinsic bağlaması kazandırmaz ve desteklenmeyen intrinsic bildirimleri varsayılan `Unit` değerleri üretmek yerine açıkça başarısız olur.

### LLVM-Kurallı Takma Ad Gereksinimi {#llvm-canonical-alias-requirement}

`core/` içindeki her gövdesiz `@intrinsic("llvm.<name>.<width>")` bildiriminin `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic` içinde eşleşen bir takma adı bulunmalıdır. Bu eşleme olmadan çağrı indirgemesi bildirimi yakalayamaz ve `Unit` döndüren boş bir gövdesiz çağrıya düşer.

| LLVM-Kurallı Öznitelik | Kurallı Kayıt Defteri Girdisi |
|---|---|
| `llvm.ctlz.i64`, `llvm.ctlz.i32`, `ctlz` | `clz` |
| `llvm.cttz.i64`, `llvm.cttz.i32`, `cttz` | `ctz` |
| `llvm.ctpop.i64`, `llvm.ctpop.i32`, `ctpop` | `popcnt` |
| `llvm.bswap.i64`, `llvm.bswap.i32`, `llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`, `llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### Çağrı Noktası Argüman Sayısı Disiplini {#call-site-arity-discipline}

Her `@intrinsic("...", args)` çağrı noktası, kayıt defteri girdisinin `param_count` değerine eşit sayıda argüman geçirmelidir. Örneğin, iki işlenenli döndürmeler (`rotl`, `rotr`) `@intrinsic("rotate_left", x, n)` ve `@intrinsic("rotate_right", x, n)` üzerine dağıtılırken, üç işlenenli huni kaydırmaları (`fshl`, `fshr`) her üç işleneni de geçirir (`@intrinsic("fshl", a, b, c)`). Sessiz sıfır-yazmaç doldurma veya işlenen kırpma yasaktır.

### `static mut` Dayanak Hücresi Mimarisi {#static-mut-backing-cell-architecture}

Olağan bir `static` bildirimi programın ömrü boyunca tek bir kararlı dayanak hücresinin sahibidir; bir `@thread_local static` ise her yerel işletim sistemi iş parçacığı başına tek bir kararlı dayanak hücresinin sahibidir. Adlandırılmış bir statik değişkenin ham adresini almak, yazmaçla kodlanmış bir referans bit deseni üretmek yerine doğrudan hücre adresi işlem kodlarına indirgenir:

- `MemSubOpcode::StaticMutAddr` (`0x40`) — hedef yazmacı ve 16 bitlik yeniden konumlandırılmış bildirim yuvasını kodlar.
- `MemSubOpcode::StaticMutAddrSized` (`0x41`) — daha geniş düz ayırmalar için satır içi bayt genişliği ekler.

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // Kararlı dayanak hücresine işaret eden StaticMutAddr (0x40) koduna indirgenir.
    &mut AUDIT_FLAGS as *mut UInt8
}
```

Her iki yürütme katmanı da aynı depolama değişmezlerini korur:

- Yönetilen yüklemeler, atamalar, ödünç alınmış referanslar (`StaticSlotRef`) ve ham işaretçi dönüşümleri, bildirilen genişlikte birebir aynı hizalanmış dayanak hücresini gözlemler — dar işaretli tamsayıları, `Bool` bayt kodlamasını ve IEEE `Float32`/`Float64` bit desenlerini korur.
- Program başlangıcı, çalışma zamanı başlatıldıktan sonra statik kurucuları bildirim sırasıyla çalıştırır; her yerel iş parçacığı kendi `@thread_local` başlatıcılarını ilk girişte tembel olarak çalıştırır. Tamamlanmış bir başlatıcı yeniden girişte değerini korurken, başarısız olan bir başlatıcı geri sarma (unwinding) sonrasında yeniden deneyebilir.
- Ayrı yorumlayıcı örnekleri bağımsız statik hücrelere sahiptir.

### CBGR Referans Etiketleme ve Üç Katmanlı Dağıtım {#cbgr-reference-tagging-three-tier-dispatch}

Verum'un [üç katmanlı referans modeli](/tr/docs/architecture/cbgr-internals), ödünç almaları kaçış analizi (escape analysis) ve güvenlik kanıtı garantilerine göre indirger:

| Katman | Sözdizimi | Hedef Ek Yük | Yaptırım |
|---|---|---|---|
| Katman 0 | `&T`, `&mut T` | `< 15 ns` | Çalışma zamanı nesil + dönem + yetki denetimi |
| Katman 1 | `&checked T`, `&checked mut T` | `0 ns` | Derleyici tarafından kanıtlanmış kaçış güvenliği |
| Katman 2 | `&unsafe T`, `&unsafe mut T` | `0 ns` | Açık `unsafe` kanıt yükümlülüğü |

Katman 0'da yorumlayıcı, referansları üç ayrı çalışma zamanı biçiminde — ayrıca iptal edilebilir yığın (heap) yuvası projeksiyonlarıyla (`RefField`, `RefFieldNamed`, `RefListElement`) — temsil eder:

1. **Ayrıştırılmış CBGR yazmaç referansı (`Value::cbgr_regref`)** — çerçeve yazmaçlarının ödünç almaları (`&x`) için üretilir. Ayırt edici işaretleyici olarak 47. yük bitini, değişebilirlik olarak 46. biti, 22 bitlik nesil sayacı olarak 24–45. bitleri ve 24 bitlik mutlak yazmaç dizini olarak 0–23. bitleri içerecek şekilde `TAG_UNIT` (`0x3`) içine paketlenir (`crates/verum_vbc/src/value.rs`). 47. biti ayarlı `TAG_UNIT`, hem `TAG_INTEGER` hem de `Value::unit()` (yük 0) ile tamamen ayrık olduğundan, işareti veya büyüklüğü ne olursa olsun hiçbir kullanıcı tamsayısı bir yazmaç referansıyla çakışamaz ya da onu taklit edemez. Her arama, hem canlı yazmaç-çerçevesi sınırlarını (`registers.is_live_slot`) hem de nesil eşitliğini doğrular (`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`).
2. **Yığın içi işaretçi / yuva projeksiyonu** — bir kayıt alanı veya kapsayıcı öğesi ödünç alındığında (`&record.field`, `&xs[i]`) üretilir. Yönetilen alan projeksiyonları tam sahibi, alan kapsamını, nesli, dönemi ve yetkileri kaydeden iptal edilebilir yığın biletleri düzenler; sahibinin serbest bırakılması tüm açık biletleri anında iptal eder.
3. **`ThinRef<T>`** — 16 baytlık yığın/CBGR yapısı (`ptr`, `generation`, `epoch_and_caps`).

Her yorumlayıcı açma noktası (`resolve_arg_value`, yöntem dağıtımı, dizinleme), ödünç alınmış bir skalerin, ödünç alınmış bir alanın ve ödünç alınmış bir dilim öğesinin birebir aynı şekilde davranması için tüm referans biçimlerini simetrik biçimde işlemelidir.

### Kurallı Dilim Anahtarları ve Gösterim Simetrisi {#canonical-slice-keys-representation-symmetry}

İki eşlik eden dağıtım değişmezi katmanlar arası ayrışmayı önler:

- **Kurallı dilim dağıtım anahtarı (`Slice`)**: `core/collections/slice.vr` içindeki `implement<T> [T]`, her dilim yöntemini `Slice` öneki altında kaydeder (`Slice.len`, `Slice.is_empty`, `Slice.iter`, …). Her yöntem çözümleme katmanı — VBC kod üretimi, Katman 0 dağıtımı ve Katman 1 `lower_call_method` — sabit dizileri `[T; N]` ayrı tutarken `[T]`, `&[T]`, `&mut [T]`, `&checked [T]` ve `&unsafe [T]` türlerini `Slice` olarak normalleştirir. Erişilebilirlik analizi de dilimler `New`/`NewG` yerine `RefSlice` tarafından oluşturulsa dahi `Slice.*` yöntemlerini korur.
- **Kurucu–yöntem yerleşim sahipliği**: standart kütüphane türü için özel bir yığın yerleşimi ikame eden herhangi bir çalışma zamanı müdahalesi (intercept), tek bir yüklem altında (`WellKnownType::has_builtin_constructor_intercept`) **hem** oluşturmanın hem de yöntem okumalarının sahibi olmalı veya hiçbirinin sahibi olmamalıdır. Tüm işlemleri kapsayan birleşik bir yerleşim müdahalesi olmadığında `Channel<T>` ve `Once` gibi türler, bildirilen standart kütüphane gövdelerini uçtan uca yürütür.

---

## 2. Sınırlı Dolaşım ve Yığın Büyütmeme Yasası {#bounded-traversal}

Özyinelemeli AST'ler, iç içe jenerik örneklemeler, döngüsel tür tanımları ve derin değer grafikleri konak çağrı yığını taşması tehdidi oluşturmamalıdır.

:::warning{title="Yığın Büyüten Geçici Çözümler Yasaktır"}
`stacker`, dinamik yığın değiştirme, parçalı yığınlar ve işletim sistemi iş parçacığı yığın boyutlarını yükseltme derleyici, ön derleyici ve çalışma zamanı genelinde yasaktır. Özyinelemeli konak yığını büyütmesi, yığın destekli açık iş kuyrukları ve yapısal olarak sınırlı işlemlerle değiştirilmelidir.
:::

Her özyinelemeli alan üç kuralı izler:

1. **Açık yinelemeli iş listeleri**: tür birleştirme, değer kopyalama planlaması (`copy_plan`), CFG veri akışı analizi ve serileştirme, yerel çağrı yığını üzerinde özyineleme yapmak yerine açık sınırlı yığınlar veya kuyruklar üzerinde yürür.
2. **Sonlu kaynak bütçeleri**: her sınırlı geçiş, tükendiğinde temiz bir tanı veya ihtiyatlı bir geri dönüş üreten açık tavanlar tanımlar — asla tanımsız davranış veya yığın hatası üretmez.
3. **Olağan yığın doğrulaması**: hem derinden iç içe geçerli girdiler hem de kaynak sınırı reddetme yolları varsayılan işletim sistemi iş parçacığı yığınları üzerinde (tek başına çalışan `verum_stdlib_precompiler` işçi iş parçacığı dahil) test edilir.

| Alt Sistem | Sınırlı Yapı | Açık Sınırlar | Tükenme Davranışı |
|---|---|---|---|
| Türlü değer kopyalama (`verum_vbc::copy_plan`) | Açık iş yığını + işlem defteri | `CopyLimits`: `max_work = 1 << 20`, `max_allocation_bytes = 64 MiB` (yük/dayanak) | Belirlenimci `CopyFailure::WorkLimit` veya `AllocationLimit` + tam geri alma |
| Yerel üretim makbuzları (`verum_codegen`) | Derleme başına kompakt nokta/gövde tabloları | `131,072` nokta, `524,288` argüman sözcüğü, `1,024` argüman/nokta, `262,144` yönerge/gövde | Kanıtı temizce düşürür; ihtiyatlı biçimde geri döner |
| Yerel projeksiyon analizi (`verum_codegen`) | Sıralı CFG iş listesi + önceden ayrılmış sembolik ağaç | `512` sembolik düğüm (derinlik `16`), `4,096` canlı olgu düğümü, `256` yazmaç, `64` taze nesne, `64` bekleyen CFG durumu, `16,384` yönerge/gövde, `32` etkin özyinelemeli gövde, `2,000,000` toplam yönerge | `Unknown` üretir (kurgusal yükleme üretilmez) |

---

## 3. Döndürülen Referans Sözleşmesi (`&T`) {#returned-reference-contract}

### Zihinsel Model {#mental-model-1}

Alıcısının sahip olduğu depolamanın içine bir referans döndüren standart bir erişimci düşünün:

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

Çalışma zamanında, yüzey türü `&Text` tek başına Katman 1 yerel arka ucuna çağıranın hedef yazmacında hangi fiziksel 64 bitlik sözcüğün oturduğunu söylemez:

- **Yuva ADRESİ kuralı**: yazmaç, `Text` tutamacını içeren depolama yuvasının adresini tutar; bir alan okuyucusu veya yöntem tüketicisi bir yerleşim uygulamadan önce bir yükleme gerçekleştirmelidir; oysa `*r` veya `r`'yi ileriye döndürmek adresi doğrudan tüketir.
- **Önceden yüklenmiş DEĞER kuralı**: yazmaç halihazırda yüklenmiş öğe değerini tutar (`InteriorReference::LoadedElement` ile etiketli); bir alan okuyucusu doğrudan bu değerden okur ve fazladan bir yükleme kullanıcı verisini işaretçi gibi dereferans eder.

### Dört Yerel Üretici {#the-four-native-producers}

Sözdizimi tek başına bir ödünç alma için üretilen VBC işlem kodunu benzersiz şekilde belirlemediğinden, sözleşme referans üreticilerini VBC yönergesine göre sınıflandırır:

| Kaynak Biçimi | VBC Yönergesi | Katman 0 Yazmaç Gösterimi | Katman 1 Yerel Gösterim |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField` (`0x0C`) | İptal edilebilir yığın yuvası bileti | Yuva **ADRESİ** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr` (`0x4F`) | Yönetilen yuva veya yabancı ABI bayt **ADRESİ** | Alan **ADRESİ** |
| `&self.items[i]` (paylaşımlı) | `CbgrExtended::RefListElement` (`0x0B`, erişim `1`) | Denetlenmiş iptal edilebilir öğe referansı | Önceden yüklenmiş öğe **DEĞERİ** (`LoadedElement`) |
| `&mut self.items[i]` (yazılabilir) | `CbgrExtended::RefListElement` (`0x0B`, erişim `2`) | Denetlenmiş yazılabilir öğe referansı | Depolama **ADRESİ** + fiziksel öğe genişliği |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue` (`0x1E`) | Önceden yüklenmiş öğe **DEĞERİ** | Depolama **ADRESİ** |

:::note{title="DerefValue Neden Katmanlar Arasında Farklılaşır?"}
`DerefValue` (`0x1E`), değişmez bir ham işaretçinin tek bir Verum `Value` yuvasını (satır içi C-yerleşimli bir kayıt dizisini değil) adreslediğini bildirir. Katman 0'da genel `Deref`, tamsayı etiketli bir adresi bir tamsayı değerinden ayırt edemediğinden `DerefValue` yüklemeyi üreticide gerçekleştirir. Katman 1'de `Deref` halihazırda ham bir adres üzerinden yükleme yaptığından, `DerefValue` adresi korur ve çift dereferanstan kaçınır. Değişebilir ödünç almalar (`&mut *p`), yazmaların dayanak depolamaya ulaşması için her iki katmanda da adreslerini her zaman korur.
:::

### Tek Başına Bildirilen `&T` Neden Yetki Değildir {#why-declared-t-alone-is-not-authority}

Yerel indirgeme, bir yükleme üretip üretmeyeceğine karar vermek için yalnızca bildirilen `&T` imzasına — hatta tek başına bir VBC gövdesini okumaya — güvenemez:

1. **Aynı yazım, farklı taşıyıcılar**: `SliceIter.next` (`RefListElement`) ve ham işaretçi yineleyicileri (`RefRawAddr` / `0x0D`) her ikisi de `-> Maybe<&T>` bildirir, ancak zıt yük sözcükleri taşıyabilir.
2. **Sarmalanmış referanslar (`Maybe<&T>`)**: bir referans toplam yükü içinde bir dönüş sınırını geçtiğinde (`GetVariantData` / `GetVariantDataRef`), çıkarma yetkisi tam olarak toplam sahibi, varyant etiketi ve alanla sınırlandırılmalıdır. `Result<&T, E>` üzerinde koşulsuz bir soyma işlemi `Err`'yi (ki o da 0. alanı kaplar) bozar ve `Maybe<&mut T>`'yi soymak üzerine yazılabilir depolamayı kaybeder.
3. **Çalışma zamanı değişimi VBC gövdesi varsayımlarını geçersiz kılar**: yerel indirgeme bir çağrıyı kaynak VBC gövdesi yerine bir intrinsic'e veya çalışma zamanı yardımcısına yönlendirirse, yürütülmeyen VBC gövdesini okumak bir skaler sonuç üzerinde yuva adresi çıkarsamasına yol açar.

### Paylaşılan Yerel Çağrı Makbuzları (`Call`, `CallG`, `CallM`) {#shared-native-call-receipts-call-callg-callm}

Statik olarak çözümlenen yöntemler `Call { func_id }`, jenerik çağrılar `CallG` ve dinamik/protokol yöntem çağrıları `CallM` koduna indirgenir. Her üç üretim yolu da fiilen üretilen çağrıyı temsil eden tek bir paylaşılan **yerel üretim makbuzu** kaydeder:

```mermaid
flowchart TD
    Emit["Call / CallG / CallM Üretimi"] --> Receipt["Yerel Üretim Makbuzu<br/>• mühürlü LLVM çağrılan gövde<br/>• uyarlama sonrası argüman konumları<br/>• normalleştirilmiş sonuç taşıyıcısı"]
    Receipt --> Check{"Gövde mühürlü ve<br/>üretici kanıtlı mı?"}
    Check -- "Hayır (değiştirildi / opak / döngüsel / bütçe aşıldı)" --> Noop["Unknown → kurgusal yükleme üretme"]
    Check -- "SlotAddress + çağıran içerik istiyor" --> Load["Çağrı noktasında tek yükleme üret"]
    Check -- "SlotAddress + çağıran dereferans / yazma / döndürme yapıyor" --> Pass["Yuva adresini koru"]
    Check -- "LoadedElement" --> Mark["InteriorReference::LoadedElement kaydet"]
```

- **Asimetrik yürüyüş titizliği**: `Ret`'ten geriye doğru çağrılan-taraf yürüyüşü **sağlam (sound)** olmalıdır — okunamayan herhangi bir yönerge, opak değişim veya karma dönüş `Unknown` sonucunu veren bir bariyer görevi görür (yanlış pozitif, işaretçi olmayan bir değeri dereferans eder). Çağıran-taraf ileri yazgı yürüyüşü ise karşılıklı dışlayıcı denetim akışı kolları boyunca **öldürücü değildir**; böylece döndürülen değişebilir bir ödünç alma (örneğin `MapEntry.or_insert_with`) asla yerel bir içerik okumasıyla karıştırılmaz.
- **Argüman olarak geçirilen alan referansları**: yerel `RefField` indirgemesi, yerel okuyucular için yüklenmiş bir alan değerini tutarken, özgün alan adresini tutan takma ad başına bir çalışma zamanı yan arabası (sidecar) koruyabilir (üzerine yazmada temizlenir, `Mov` üzerinde yayılır). Skaler-referans, unsafe-referans ve salt-yazılır değişebilir parametreler özgün alan adresini alır; böylece yerinde değiştirmeler (`swap`, `replace`) sahip olan kayıt alanını doğrudan günceller.
- **Jenerik uyarlayıcılar ve dar adımlar**: `EnumerateIter.next` veya `SkipIter.next` gibi tek bir çok biçimli uyarlayıcı, heterojen iç yineleyiciler (8 baytlık yuvalara sahip `List<Int>` ile 1 baytlık adımlı `&[Byte]`) üzerinde dinamik olarak dağıtım yapar. Hiçbir statik çağrı noktası kuralı keyfi bir uyarlayıcı derinliği boyunca silinmiş bir dar adımı kurtaramaz; dar-öğeli referans aktarımı, çağrı noktası tahmini yerine taşıyıcı düzeyinde genişlik üst verisi gerektirir.

---

## 4. Değer Kopyalama Sözleşmesi {#value-copy-contract}

### Zihinsel Model {#mental-model-2}

Verum'da bir değeri kopyalamak kaynağı korur ve hedefe sahip olunan her bileşenin bağımsız sahipliğini verir. Sahiplik sınırları yalnızca **çözümlenmiş tür bildirimleri** (`CloneTyped` tarafından `verum_vbc::copy_plan` içine taşınan `TypeRef`) tarafından belirlenir; kısa tür adlarından, yığın başlıklarından veya ham işaretçi biçimlerinden asla çıkarsanmaz.

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // Konum kopyalama -> CloneTyped:
                                            //   title ve tags derin kopyalanır;
                                            //   owner aynı Shared<Text> ayırmasını korur.
    let fresh = Document {                  // Taze geçici -> ek kopyalama olmadan doğrudan taşınır.
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // Shared<Text> konum kopyalama -> atomik tutma (+1).
    };
    (independent, fresh)
}
```

### Temel Kopyalama Kuralları {#core-copy-rules}

1. **Konumlar kopyalanır, geçiciler aktarılır**: adlandırılmış bağlamalar (`self` dahil) ve açık dereferanslar (`*r`), türleri kopyalamaya izin verdiğinde kopyalanır; taze geçiciler doğrudan hedeflerine taşınır. Afin ve doğrusal sahipler `CloneTyped` çağırmak yerine yükümlülüklerini aktarır.
2. **Sahip olunan bileşenler bildirilen türe göre kopyalanır**: kayıtlar, demetler (tuples), etkin toplam yükleri, sabit diziler, `Text`, `List<T>`, `Deque<T>` ve `Map<K, V>`, bağımsız sahip olunan depolama ayırır ve sahip olunan her alt öğeyi `copy_plan` aracılığıyla özyinelemeli olarak kopyalar.
3. **Paylaşılan sahiplik paylaşılmış kalır**: `Shared<T>` kopyalamak, mevcut ayırmayı `RetainCopy` aracılığıyla tutar (1 artırarak atomik artırma). `Weak<T>` kopyalamak bir gözlemci ekler (yük yıkımı sırasında kullanılan güçlü grubun düşük talep bitini koruyarak 2 artırarak atomik artırma). Son güçlü tutamaç düştükten sonra dahi bir `Weak<T>` kopyalanabilir ve her zaman `Maybe.None` değerine yükseltilir.
4. **Referanslar referans kalır**: `&T`, `&checked T` veya `&unsafe T` kopyalamak, işaret edilenin ömrünü çoğaltmadan veya uzatmadan referans tanımlayıcısını ve niteleyicilerini kopyalar.
5. **İzin kopyalamadan önce gelir**: afin veya doğrusal bir kaynak, değişebilir bir referans, çözümlenmemiş bir tür bildirimi ya da sahip olunmayan yakalanmış bir ortama sahip bir kapanış (closure), çalışma zamanı gösteriminden asla kopyalama izni kazanmaz. Olağan değer kopyalama asla keyfi bir kullanıcı tanımlı `Clone` yöntemi çağırmaz.

### Yedi Sözdizimsel Kopyalama Konumu {#the-seven-syntactic-copy-positions}

VBC kod üretimi, yedi sözdizimsel sınırda (ayrıca hiçbir kullanıcı yöntem geçersiz kılması uygulanmadığında denetlenen yapısal `.clone()` çağrılarında) bildirim taşıyan `CloneTyped` üretir:

| # | Kopyalama Konumu | Verum Örneği | Anlambilim |
|---|---|---|---|
| 1 | Yerel bağlama | `let b = a;` | Konum `a`'yı kopyalar; taze geçicileri aktarır |
| 2 | Atama | `b = a;` | Konum `a`'yı hedef yuva `b`'ye kopyalar |
| 3 | Kayıt alanı / kısaltma | `Holder { value }` | Adlandırılmış konumu sahip olunan alan depolamasına kopyalar |
| 4 | Toplam yükü / varyant alanı | `Choice.Value(value)` | Yükü etkin varyant depolamasına kopyalar |
| 5 | İstekli değerle çağrı argümanı | `fn consume(v: Holder)` / `async fn` / `CallM` | Kopyalanabilir konumu çağrı sınırında kopyalar; çağrılan değer parametrelerinin envanterini çıkarır ve temizler |
| 6 | Projeksiyonlu parametre sonucu | `fn take_item(h: Holder) -> Item { h.item }` | Çevreleyen parametre temizliği çalışmadan önce projeksiyonlanan alanı/öğeyi kopyalar |
| 7 | Jenerik sahip olunan devir ve dizi tekrarı | `[seed; count]` (`count > 1`) veya jenerik `T` konumu | Somut tür tanığı altında her yuvayı kopyalar; tek öğeli tekrar doğrudan taşınır |

Blok kuyruğu devri `ResultDemand` tarafından yönetilir: çevreleyen bir ifade bir bloğun kuyruk değerini tükettiğinde ve bu kuyruk yerel bir bağlamayı adlandırdığında, bağlama erken sözlüksel `DropRef` tetiklemeden sonuç yazmacına aktarılır; bir bloğun değeri atıldığında (bir ifade deyimi veya döngü gövdesi gibi), yerel değişken olağan kapsam temizliğini korur.

### Depolama İşlemleri ve İşlemsel Garantiler {#storage-operations-transactional-guarantees}

| Bildirilen Biçim | `CloneTyped` Depolama İşlemi |
|---|---|
| Skaler veya anlık `Text` kodlayıcısı | Yığın ayırması olmadan taşıyıcı değerini korur |
| Yığın `Text` kaydı | Başlatılmış önek için bağımsız kayıt ve bayt tamponu ayırır (yedek kapasite hariç tutulur); üretici depolama makbuzuyla doğrulanır |
| Referans (`&T`, `&checked T`, `&unsafe T`) | İşaret edileni dolaşmadan referansı ve niteleyicileri korur |
| Çağrılabilir (`fn(...) -> ...`) | Taşıyıcıyı korumadan önce tam boş-ortam üreticisini ve anlamsal imzayı doğrular; sahip olunmayan yakalamaları reddeder |
| Kayıt veya demet | Bağımsız depolama ayırır ve sahip olunan her alanı kopyalar |
| Toplam türü | Etkin bildirilen varyant yükünü bağımsız depolamaya kopyalar |
| Sabit dizi `[T; N]` | Öğe bildirimi altında tam `N` öğeyi kopyalar (okuma iznini, canlı kapsamı, biçimi ve tam uzunluğu denetler) |
| Kayıtlı `List<T>` veya `Deque<T>` | Bağımsız dayanak depolaması ayırır ve başlatılmış öğeleri kopyalar |
| Kayıtlı `Map<K, V>` | Bağımsız tablo ayırır ve dolu anahtar ile değerleri kopyalar |
| Kayıtlı `Shared<T>` / `Weak<T>` | Sığ tutamaç sarmalayıcısı ayırır ve sayacı `RetainCopy` ile atomik olarak tutar (yerel indirgeme boyunca yuva yazma izinlerini korur) |

Her `CloneTyped` yürütmesi **işlemseldir (transactional)**:

- Depolama doğrulaması ve tüm yeni yük ayırmaları, herhangi bir paylaşılan-tutamaç tutma artırması yürütülmeden **önce** tamamlanır.
- Sonuçlar yalnızca her tutma başarılı olduktan sonra yayımlanır; herhangi bir hatada, yeni ayrılan depolama serbest bırakılır ve yalnızca geçerli işlemin tutma artırmaları geri alınır.
- Yinelenen sahip olunan alt öğeler bağımsız olarak kopyalanır; sahip olunan depolama üzerinden döngüler reddedilir (`CopyFailure::OwnedCycle`), oysa `Shared<T>` veya referanslar üzerinden döngüler dolaşılmaz.
- Hata kodları (`InvalidStorage`, `OwnedCycle`, `WorkLimit`, `AllocationLimit`, `AllocationFailure`, `RetainRefused`, `RollbackFailure`) asla sığ örtüşmeye (shallow aliasing) geri dönmez.
- Sabit genişlikli ham bellek yazmaları (`store_byte`, `store_i32`, `store_i64` ve ham `*ptr = v`), adreslenen yuvanın yazgısını izler ve yerel salt-okunur ödünç alma izinlerini Katman 0'ın yanı sıra Katman 1 AOT'de de yerel olarak uygular; değişmez ödünç almalardan türetilen işaretçiler üzerinden yapılan yazmaları reddeder.

---

## 5. FFI Bayt Tamponu Sözleşmesi {#ffi-byte-buffer-contract}

### Zihinsel Model {#mental-model-3}

Yabancı C ve işletim sistemi API'leri bitişik ham baytlar (`void*`, `const uint8_t*`) beklerken, jenerik Verum kapsayıcıları NaN-kutulu 8 baytlık `Value` yuvaları depolar. FFI sınırını güvenli biçimde geçmek için **paketlenmiş bayt dizileri**, **ayrılmış adımlı dilimler** ve **dilim kabul eden sarmalayıcı imzaları** gerekir.

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// Kural: FFI sarmalayıcıları &[Byte] / &mut [Byte] kabul eder ve ham işaretçiyi içeride çıkarır.
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // Kural: Paketlenmiş TypeId::U8 depolaması ayırmak için [Byte; N] ek açıklamasını açıkça yazın.
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### Paketlenmiş `[Byte; N]` ile NaN-Kutulu `List<Byte>` Karşılaştırması {#packed-byte-n-vs-nan-boxed-list}

| Biçim | Dayanak Gösterimi | Öğe Adımı | C `void*` İçin Güvenli mi? |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | Paketlenmiş `NewByteArray` (`0x30`, `TypeId::U8`) | `1 bayt` bitişik | **Evet** |
| `let mut b = [0_u8; N];` (ek açıklamasız) | Jenerik `List` (`TypeId::LIST`) | `8 bayt` (NaN-kutulu `Value` yuvaları) | **Hayır** (AOT'yi bozar; veri düzenleme (marshalling) gerektirir) |

Katman 0 ve Katman 1 ayrıca paketlenmiş dizilerin etrafına ayırma üst verisini farklı şekilde yerleştirir:

- **Katman 0 yorumlayıcısı**: `heap.alloc` başına bir `ObjectHeader` ekler; nesne referansı başlık tabanına işaret eder ve bitişik bayt yükü `base + OBJECT_HEADER_SIZE` adresinde başlar.
- **Katman 1 LLVM AOT**: `verum_cbgr_allocate` 32 baytlık `AllocationHeader`'ı döndürülen kullanıcı işaretçisinin **arkasına** yerleştirir (`user_ptr - 32`). Kullanıcı işaretçisinden ileri ofsetler yük baytlarını doğrudan okur ve `[T; N]` için derleme zamanı uzunluğu `N`, `.len()`, `is_empty()`, `len(x)`, `&a[..]`, `a[..]` ve `&a` noktalarında ön uç tarafından katlanır.

### Ayrılmış Adımlı `FatRef<T>` Yerleşimi {#reserved-stride-fatref-layout}

Boyutlandırılmamış dilimler VBC boyunca 32 baytlık `FatRef<T>` tanımlayıcıları olarak taşınır (`core/mem/fat_ref.vr`, `@repr(C, size(32), align(8))`):

```text
Ofset    Boyut  Alan               Anlam
------   -----  ----               -----
0x00     8 B    ptr                Bitişik veri işaretçisi (taban + başlık veya dayanak veri)
0x08     4 B    generation         Beklenen CBGR ayırma nesli
0x0C     4 B    epoch_and_caps     Bit 0..15: yetkiler | Bit 16..31: dönem
0x10     8 B    metadata           Öğe sayısı (dilimler) veya vtable işaretçisi (dyn)
0x18     4 B    offset_from_base   Ayırma tabanından bayt ofseti (alt dilimler)
0x1C     4 B    reserved           Depolama biçimi: 0 = Value yuvaları, 1/2/4/8 = paketlenmiş tamsayılar,
                                   0x84/0x88 = paketlenmiş Float32/Float64
```

Hem `RefSlice` hem de dilim tüketicileri (`Unslice`, `SliceLen`, `Subslice`, `SplitAt`, `SliceGet`), kurallı 24 baytlık dilim hücrelerini (`{data@0, len@8, elem@16}`), damgalı `BYTE_SLICE` paketlerini (`Text.as_bytes()` tarafından üretilen) ve `List` nesnelerini kapsayan tek bir birleşik kapsayıcı sınıflandırıcısına (`emit_container_view`) başvurur; aynı zamanda dizi türü statik olarak bilindiğinde ön uç tarafından üretilen statik öğe adımına riayet eder.

### İşaretçi Çıkarma, Boyutsuzlaştırma ve Kayıt Ödünç Alma {#pointer-extraction-unsizing-and-record-borrowing}

- **Alt dilim zorlaması**: herhangi bir `[T; N]` üzerindeki yalın bir `&arr` / `&mut arr`, `RefSlice` aracılığıyla `&arr[..]` / `&mut arr[..]` ile birebir aynı adım etiketli `FatRef`'e boyutsuzlaşır. FFI sınırlarında en net yazım biçimi `&buf[..]` / `&mut buf[..]` olmaya devam eder.
- **`.as_ptr()` / `.as_mut_ptr()`**: hem `&[Byte]` / `&mut [Byte]` alt dilimlerinde hem de paketlenmiş `[Byte; N]` dizilerinde bitişik ilk öğe veri işaretçisini döndürür.
- **Bir dilime asla `transmute` uygulamayın**: `transmute(slice)`, `slice.ptr`'yi çıkarmak yerine 32 baytlık `FatRef` tanımlayıcı bitlerini yeniden yorumlar ve C yazmalarının tampon yerine tanımlayıcıyı bozmasına yol açar.
- **Güvenli sarmalayıcılarda asla ham işaretçi değil, dilim kabul edin**: güvenli FFI yardımcıları `&[Byte]` / `&mut [Byte]` alır ve sarmalayıcının içinde `.as_ptr()` / `.as_mut_ptr()` çağırır.
- **Skalerler ve kayıtlar türsüz bayt tamponu değildir**: ham bir `void*` yükü için asla `&scalar as &unsafe Byte` veya `&record as &unsafe Byte` dönüşümü yapmayın — türsüz baytları paketlenmiş bir `[Byte; N]` içine serileştirin. Türlü C yapıları için `@repr(C)` bildirin: işaretçi alan erişimleri `(*p).field` hedef ABI bayt ofsetini kullanır ve Boole ile tamsayı alanlarından oluşan somut bir `@repr(C)` kaydını ödünç alan sabit imzalı yabancı çağrılar, kaydın Verum sözcük yuvalarını hizalanmış bir C geçicisine paketler ve dönüşte değişebilir alanları geri kopyalar.
- **Ham işaretçi takma adları için değişebilir çıkış parametreleri**: türü bir ham işaretçi takma adı olan (örneğin `type Handle is *mut Byte;` veya `PthreadT`) değişebilir bir yerel değişken veya parametre üzerinde `&mut handle as *mut Handle` almak, depolanmış işaretçi değeri yerine bağlamanın yığın yuvasını adresler; böylece C çıkış parametrelerinin (`*mut Handle`) `&ptr` üzerindeki değişmez ödünç alma denetimlerini korurken tutamaçları her iki katmanda da temiz biçimde geri yazmasına olanak tanır.

### Platforma Özgü `sockaddr` Yerleşimi {#per-platform-sockaddr-layout}

Soket adresi serileştirmesi (`core/net/udp.vr` ve `core/net/tcp.vr` içindeki `serialize_socket_addr` ve `deserialize_socket_addr`), hedef çekirdeğin bayt yerleşimiyle eşleşmelidir:

| Ofset | BSD / macOS (`sockaddr_in`) | Linux / Windows (`sockaddr_in`) |
|---|---|---|
| `0` | `sin_len` (IPv4 için `16`, IPv6 için `28`) | `sin_family` düşük baytı (`AF_INET` / `AF_INET6`) |
| `1` | `sin_family` (`AF_INET` / `AF_INET6`) | `sin_family` yüksek baytı (`0`) |
| `2..3` | `sin_port` (big-endian) | `sin_port` (big-endian) |
| `4..7` | `sin_addr` (4 IPv4 sekizlisi) | `sin_addr` (4 IPv4 sekizlisi) |
| `8..15` | `sin_zero` (8 sıfır baytı) | `sin_zero` (8 sıfır baytı) |

macOS'ta `0` numaralı baytı okumak `AF_INET` yerine `sin_len` (`16`) döndürür; platform kapılı `@cfg(target_os = ...)` kolları hem serileştirmenin hem de serileştirme çözümünün çekirdekle uyuşmasını sağlar.

---

## 6. Çapraz Hedef İndirgeme Değişmezi (`target_triple.rs`) {#cross-target-lowering}

LLVM IR üretimindeki platforma özgü her karar — sistem çağrısı numaraları, `sockaddr` yerleşimleri, soket seçeneği sabitleri, `errno` erişimcileri, futex ilkelleri ve işaretçi-makullük yığın tabanları — asla konak Rust `#[cfg(target_os = "...")]` veya `#[cfg(target_arch = "...")]` kapılarını değil, **LLVM modülünün hedef üçlüsünü incelemelidir**.

:::warning{title="Konak #[cfg] Kapıları Çapraz Derlemeyi Bozar"}
Konak `#[cfg(target_os = "...")]` direktifi, bir kullanıcının programı indirgenirken değil, `verum_codegen`'in kendisi derlenirken bağlanır. Linux aarch64'ü hedefleyen bir macOS derleyicisi, Linux `svc #0` sistem çağrıları (`SYS_clock_gettime` aarch64'te `113`, x86_64'te `228`) yerine Darwin `libSystem` çağrıları ve Darwin `CLOCK_MONOTONIC` sabitleri üretir; Darwin'i hedefleyen bir Linux derleyicisi ise bir Mach-O ikilisi içine ham Linux çekirdek tuzakları üretir.
:::

`crates/verum_codegen/src/llvm/target_triple.rs` tek kurallı inceleme API'sidir:

| Yardımcı API | Kapsam | Neyi Seçer |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | Doğrudan `syscall` / `svc #0` libc'siz indirgeme |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI (`macos`, `ios`, `tvos`, `watchos`) |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI ailesi (`freebsd`, `openbsd`, `netbsd`, `dragonfly`) |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | Mimariye özgü sistem çağrısı tabloları ve yönerge indirgemesi |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` veya Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | İşaretçi-makullük tabanı (Darwin'de `0x1_0000_0000`; diğerlerinde `0x1_0000`) |
| `triple_str_is_*` / `triple_str_os_family(triple)` | Ham üçlü dizesi | Modül öncesi bağlayıcı bayrağı ve çalışma zamanı seçimi |

---

## Ayrıca Bakınız {#see-also}

- [VBC Bayt Kodu](/tr/docs/architecture/vbc-bytecode) — yönerge kodlaması, genişletilmiş işlem kodu tabloları ve bayt kodu tel biçimi.
- [CBGR İç Yapısı](/tr/docs/architecture/cbgr-internals) — `AllocationHeader`, `ThinRef<T>`, `FatRef<T>` ve nesil denetimi mekaniği.
- [Kod Üretimi](/tr/docs/architecture/codegen) — Katman 1 VBC'den LLVM'ye indirgeme ardışık düzeni.
- [libc’siz Mimari](/tr/docs/architecture/no-libc-architecture) — katı üretilmiş-program işletim sistemi sınırları ve doğrulama iş akışı.
- [Standart Kütüphane Halka Mimarisi](/tr/docs/architecture/stdlib-ring-architecture) — `core/` dokuz-halkalı katmanlaması ve `.vbca` ön derlemesi.
