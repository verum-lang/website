---
sidebar_position: 3
title: core.diagnostics
description: "Salt okunur çalışma zamanı içebakış şemsiyesi — PanicReport, CBGR ayırma görünümleri, yetki denetim halkası, çağrı çerçeveleri ve eşzamansız görev anlık görüntüleri."
status: partial
status_detail: "core-tests/diagnostics, PanicReport, Location bileşimi ve panik-bağlam biçimlendirmesi üzerinde kısmi yorumlayıcı kapsamına sahiptir; eşzamansız TaskInfo ve MemHeaderView çalışma zamanı oluşturucuları izlenmeye devam etmektedir."
locale: "tr"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/tr/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics`, Verum'un kullanıcıya yönelik gözlemlenebilirlik şemsiyesidir (Halka 4, `language-services`, `core/diagnostics.vr` içinde tanımlıdır). Üç alt katmandaki salt okunur içebakış (introspection) yüzeylerini tek bir kararlı içe aktarma hedefinde birleştirir ve çok katmanlı panik dökümleri oluşturmak için `PanicReport` türünü ekler:

| Kaynak modül | Halka | `core.diagnostics` tarafından yeniden dışa aktarılan yüzey |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`, `Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count`, `CallFrame`, `current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`, `CapEventKind`, `CAP_AUDIT_RING_CAPACITY`, `record_*` yardımcıları, halka kaydetme/sorgulama/açma-kapama işlevleri |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`, `TaskLifecycleState` |

Uygulama ve panik kancası (panic-hook) kodlarının iç yerleşim değişikliklerinden yalıtılmış kalması için katmana özgü modüllere doğrudan erişmek yerine `core.diagnostics` üzerinden `mount` edin.

## Tasarım garantileri {#design-guarantees}

- **Salt okunur anlık görüntüler.** Her tanılama türü, değere göre (by-value) bir üstveri anlık görüntüsüdür. Hiçbiri değiştirilebilir çalışma zamanı durumunu, ham görev devamlılıklarını (continuations), future'ları ya da CBGR veya eşzamansız iptali atlatabilecek `&unsafe T` yük işaretçilerini açığa çıkarmaz.
- **İş parçacıkları arasında güvenli.** Anlık görüntü değerleri paniklemiş bir yığına veya canlı bir yürütücü çerçevesine ödünç alınmış referanslar içermez; bu sayede raporlar iş parçacığı sınırlarını aşabilir ve günlüklere güvenle serileştirilebilir.
- **İsteğe bağlı çalışma zamanı maliyeti.** Yeniden dışa aktarımlar referans verilmediğinde hiçbir maliyet oluşturmaz; yetki denetim halkası ise atomik bir kapı (`enable_cap_audit` / `disable_cap_audit`) arkasında devre dışı olarak başlar, böylece CBGR sıcak yolu 15 ns altı doğrulama bütçesini korur.

## Tanılama ilkeli seçimi {#choosing-a-diagnostic-primitive}

| Gereksinim | İlkel | Notlar |
| --- | --- | --- |
| İş parçacığı, görev ve CBGR bağlamını birleştiren bir panik noktası dökümü oluşturmak | `PanicReport` (`PanicReport.from_info`, `format_panic_context`) | OOM yolları için kompakt tek satırlı `Display`; çökme günlükleri için çok bölümlü döküm |
| CBGR ayırma başlıklarını veya canlı ayırma sayılarını incelemek | `MemHeaderView`, `header_view_of`, `live_allocations`, `live_allocation_count` | `&unsafe` yük işaretçilerini açığa çıkarmayan salt okunur değere göre anlık görüntüler |
| CBGR yetki denetimlerini isteğe bağlı olarak denetlemek | `CapEvent`, `CapEventKind`, `enable_cap_audit` / `disable_cap_audit` | 15 ns altı sıcak yolu etkilememek için atomik bir kapı arkasında varsayılan olarak devre dışıdır |
| En içten dışa doğru çağrı çerçevelerini yakalamak | `CallFrame`, `current_call_stack(skip)` | Panik kancası çerçevesini atlamak için `1`, yakalama noktasından başlamak için `0` geçin |
| Eşzamansız yürütücü görev üstverisinin anlık görüntüsünü almak | `TaskInfo`, `TaskLifecycleState` | Canlı devamlılıkları ödünç almadan iş parçacıkları arasında güvenli üstveri anlık görüntüsü |
| Sürekli üretim sayaçları, histogramlar veya dağıtık aralıklar | [`core.metrics`](/tr/docs/stdlib/metrics) / [`core.tracing`](/tr/docs/stdlib/tracing) | Çökme anı tanılama anlık görüntüleri yerine operasyonel telemetri paketlerini kullanın |

## Hızlı başlangıç {#quick-start}

Bir `PanicInfo` değerinden `PanicReport` oluşturun, mevcut iş parçacığı, görev, CBGR veya çağrı yığını bağlamını katmanlandırın ve bunu ya kompakt tek satırlı bir günlük kaydı (`Display`) ya da çok bölümlü bir döküm (`format_panic_context`) olarak biçimlendirin:

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // Display ile tek satırlık özet:
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // Çok bölümlü girintili döküm:
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport`, şemsiyenin panik noktası dökümleri için birleştirici kayıt türüdür. Yalnızca `info` zorunludur; diğer her alan panik noktasında bulunabilecek veya bulunmayabilecek bağlamı yansıtır (eşzamanlı kod, yürütücü görevi veya CBGR işaretçi ihlali).

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| Alan | Anlam |
| --- | --- |
| `info` | Her zaman mevcuttur. Panik mesajı ve isteğe bağlı kaynak `Location`. |
| `task` | Panik, görev tanılamalarının erişilebilir olduğu yürütücü güdümlü bir görev içinde oluştuğunda eşzamansız görev anlık görüntüsü. |
| `header` | Bir işaretçi işlemi (serbest bırakma sonrası kullanım, yetki ihlali) paniği tetiklediğinde ve `AllocationHeader`'a erişimi olduğunda CBGR ayırma anlık görüntüsü. |
| `call_stack` | En içten dışa doğru sıralanmış çağrı çerçeveleri (`current_call_stack` ile eşleşir). Çerçeve taraması kullanılamadığında veya atlandığında boştur. |
| `thread_name` | Ayarlandığında işletim sistemi iş parçacığı etiketi. Boş `Text`, adsız olarak kabul edilir. |

### Kurucular, oluşturucular ve yüklemler {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)`, `task` ve `header` alanlarının `Maybe.None`, `call_stack` alanının boş ve `thread_name` alanının boş olduğu en küçük raporu oluşturur (`has_*()` işlevlerinin tümü `false` döner).
- `with_thread_name("")`, `has_thread_name()` işlevinin `false` döndürmeye devam etmesini sağlar.
- `with_call_stack(current_call_stack(1))` panik kancası çerçevesinin kendisini atlar; yakalama çağrısından başlamak için `0` geçin.

### Biçimlendirme protokolleri {#formatting-protocols}

- **`format_panic_context(&self) -> Text`**, `PanicReport at panic site:` ile başlayan ve sırasıyla iki boşlukla girintilenmiş bölümlerden oluşan çok bölümlü bir döküm üretir: `panic`, `at` (`info.location()` `Some` olduğunda), `thread`, `task` (`TaskInfo.format_panic_context` aracılığıyla), `header` (`MemHeaderView.format_panic_context` aracılığıyla) ve `call stack` (`#0`, `#1`, …). Sahiplenilmiş bir `Text` oluşturduğu için bellek yetersizliği (OOM) yolundaki panik işleyicileri `Display` veya tekil bileşen biçimlendiricilerini tercih etmelidir.
- **`Display`**, günlük dostu tek bir satır üretir: `panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`; mevcut olmayan isteğe bağlı bölümleri atlar.
- **`Debug`**, mevcut her bileşenin `Debug` gerçeklenimine delege eden çok satırlı yapılandırılmış bir döküm üretir.

## Panik kimliği (`PanicInfo` ve `Location`) {#panic-identity-panicinfo-and-location}

`core.base.panic` modülünden yeniden dışa aktarılır:

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| Tür / Metot | İmza / Davranış |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location` (`Display`, `Debug`) | `file:line:column` olarak biçimlenir. |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo` (`Debug`) | `PanicInfo { message: ..., at file:line:column }` olarak biçimlenir (`location` `Maybe.None` olduğunda `at` atlanır). |

## CBGR ayırma içebakışı (`MemHeaderView`) {#cbgr-allocation-introspection-memheaderview}

`core.mem.diagnostics` modülünden yeniden dışa aktarılan `MemHeaderView`, kullanıcı verisine yönelik hiçbir ham işaretçi açığa çıkarmadan 32 baytlık bir CBGR `AllocationHeader` yapısının tutarlı Acquire-sıralı anlık görüntüsünü yakalar.

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| Öğe | İmza / Davranış |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — `generation`/`epoch` değerlerini Acquire hızlı yolu üzerinden yükler ve yetkileri, yerleşim alanlarını, bayrakları ve referans sayacını anlık görüntüye alır. |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — CBGR yönetimli bir kullanıcı işaretçisinden `HEADER_SIZE` (32 bayt) geriye gider. |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — null işaretçi için `Maybe.None` döner; aksi halde `ptr`'yi destekleyen başlığın anlık görüntüsünü alır. Panik kancaları için önerilen giriş noktasıdır. |
| `generation(&self)` / `flags(&self)` | `UInt32` döndüren erişimciler. |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | Yetki biti yüklemleri (`CAP_READ`, `CAP_WRITE`, `CAP_MUTABLE`, `CAP_REVOKE`). |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int` (başlık artı yük baytları). |
| `format_panic_context(&self)` | Panik dökümleri için iki boşlukla girintilenmiş CBGR başlık bloğu. |
| `Display` / `Debug` | Tek satırlı `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]` (`Display`) ve çok satırlı alan dökümü (`Debug`). |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — biçimi kararlı numaralandırma sınırı. |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — biçimi kararlı canlı ayırma sayacı sınırı. |

## Çağrı yığınları (`CallFrame` ve `current_call_stack`) {#call-stacks-callframe-and-currentcallstack}

`core.mem.diagnostics` modülünden yeniden dışa aktarılan `CallFrame`, en içten dışa doğru bir çağrı yığınındaki değere göre tek bir çerçeveyi temsil eder:

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| Öğe | İmza / Davranış |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — ham bir dönüş adresinden veya VBC komut göreli konumundan sembolleştirilmemiş bir çerçeve oluşturur (`0`, çerçeve yok işaretçisi olarak ayrılmıştır). |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — sembolleştirilmiş bir çerçeve oluşturur. |
| `is_symbolicated(&self)` | `function` boş olmadığında `true` döner. |
| `Display` / `Debug` | `Display`, sembolleştirilmişse `function (file:line:column)`, aksi halde `<unsymbolicated 0xIP>` olarak biçimlendirir. |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — en üstteki `skip` çerçeveyi atlayarak en içten dışa doğru çerçeveleri yakalar. |

:::note{title="Çalışma zamanı üreticilerini bekleyen sınır işlevleri"}
`live_allocations()`, `live_allocation_count()` ve `current_call_stack(skip)`, üretici tarafındaki çalışma zamanı kancaları henüz bağlanmamış olan biçimi kararlı API sınırlarıdır. Küresel ayırma dizini yan yapısı (sidecar) ile Katman 0 VBC / Katman 1 DWARF çerçeve tarayıcıları tamamlanana kadar `live_allocations()` ve `current_call_stack(_)` boş bir `List` döndürür, `live_allocation_count()` ise `0` döndürür. Bu nedenle boş bir sonuç, sıfır ayırma veya çerçeve olduğunu değil, üreticinin etkin olmadığını gösterir.
:::

## CBGR yetki denetim halkası (`CapEvent` ve `CapEventKind`) {#cbgr-capability-audit-ring-capevent-and-capeventkind}

`MemHeaderView` bir ayırmanın mevcut durumunun anlık görüntüsünü alırken, yetki denetim halkası; serbest bırakma sonrası kullanım, çift iptal (double-revoke), yetki daraltma ve referans sayacı hatalarının adli hata ayıklaması için tamamlanmış CBGR durum geçişlerinin sınırlı bir geçmişini kaydeder.

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

`Display` (snake-case adlar: `revoke`, `attenuate`, `ref_incr`, `ref_decr`, `gen_bump`, `epoch_advance`), `Debug`, `PartialEq` ve `Eq` protokollerini gerçekler.

| Varyant | Kaydedilen geçiş |
| --- | --- |
| `Revoke` | Başarılı `try_revoke` CAS işlemi (nesil artırıldı; başarısız yarışlar hiçbir şey üretmez). |
| `Attenuate` | `attenuate_capabilities` aracılığıyla monotonik yetki daraltma. |
| `RefIncr` | Yavaş yol referans sayacı artışı (`&checked` ödünç almalar `ref_count`'u değiştirmez). |
| `RefDecr` | Referans sayacı azaltma. |
| `GenBump` | Segment yeniden kullanımında açık `increment_generation`. |
| `EpochAdvance` | Nesil taşmasında küresel dönem (epoch) ilerletme (`ptr_id == 0`; dönem farkı `capabilities_before` / `capabilities_after` alanlarında taşınır). |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| Metot | İmza / Davranış |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — henüz kaydedilmemiş bir olay oluşturur (`seq == 0`). |
| `sequence(&self)` | Halka tarafından atanan monotonik sıra numarasını döndürür (kayıt öncesinde `0`). |
| `is_committed(&self)` | `self.seq != 0` döndürür. |
| `bumped_generation(&self)` | `CapEventKind.Revoke` ve `CapEventKind.GenBump` için `true` döner. |
| `modified_capabilities(&self)` | `CapEventKind.Revoke` ve `CapEventKind.Attenuate` için `true` döner. |
| `cleared_capabilities(&self)` | `self.capabilities_before & !self.capabilities_after` döndürür. |
| `format_panic_context(&self)` | Panik dökümleri için iki boşlukla girintilenmiş denetim olayı bloğu. |
| `Display` / `Debug` | Tek satırlı `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]` (`Display`) ve çok satırlı döküm (`Debug`). |

### Halka arabellek denetimleri, kaydediciler ve okuyucular {#ring-buffer-controls-recorders-and-readers}

`core.mem.cap_audit_ring` modülünden kararlı adlarla yeniden dışa aktarılır:

| Öğe | İmza | Rol |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | Küresel denetim halkasının ikinin kuvveti olan sabit yuva kapasitesi. |
| `enable_cap_audit` | `fn enable_cap_audit()` | Çalışma zamanı kayıt bayrağını etkin olarak Release-store eder (eşgüçlüdür). |
| `disable_cap_audit` | `fn disable_cap_audit()` | Yeni kayıtları devre dışı bırakır; önceden kaydedilmiş olaylar okunabilir kalır. |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | Kaydın etkin olup olmadığı için gevşek (relaxed) sıcak yol denetimi. |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | Devre dışıyken `0` döner; aksi halde monotonik bir sıra numarası ayırır, kilitsiz yuva halkasına yayınlar ve atanan sırayı döndürür. |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | Şu anda meşgul olan veya üzerine yazılmış yuvaları atlayarak, artan `seq` sırasıyla en son kaydedilen en fazla `n` (`CAP_AUDIT_RING_CAPACITY` ile sınırlı) olayı anlık görüntüye alır. |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | Süreç başlangıcından beri ayrılan en yüksek sıra numarasını döndürür. |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Bir `CapEventKind.Revoke` geçişini kaydeder. |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Bir `CapEventKind.Attenuate` geçişini kaydeder. |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Bir `CapEventKind.RefIncr` geçişini kaydeder. |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Bir `CapEventKind.RefDecr` geçişini kaydeder. |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | Bir `CapEventKind.GenBump` geçişini kaydeder. |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | Küresel bir `CapEventKind.EpochAdvance` geçişini kaydeder. |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## Eşzamansız görev içebakışı (`TaskInfo` ve `TaskLifecycleState`) {#async-task-introspection-taskinfo-and-tasklifecyclestate}

`core.async.diagnostics` modülünden yeniden dışa aktarılan bu türler, heterojen görev tabloları ve panik raporları için uygun, türden arındırılmış (type-erased) bir yürütücü görev durumu projeksiyonu sağlar.

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

`Display` (küçük harfli: `pending`, `running`, `parked`, `completed`, `cancelled`, `failed`), `Debug`, `PartialEq` ve `Eq` protokollerini gerçekler. `Completed`, `Cancelled` ve `Failed` uç durumlardır (terminal states).

### `TaskInfo` {#taskinfo}

`TaskInfo` türünün beş alanının tamamı özeldir; değerleri `TaskInfo.new` aracılığıyla oluşturun ve alanları aşağıdaki herkese açık alıcılar (getters) üzerinden okuyun:

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| Metot | İmza / Davranış |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | `&TaskId` döndürür (sayısal görev kimliği için `.as_int()` çağırın). |
| `state(&self)` | `&TaskLifecycleState` döndürür — görevin geçerli yaşam döngüsü durumu. |
| `name(&self)` | `&Text` döndürür — görevin tanılama adı (adsız olduğunda boş). |
| `poll_count(&self)` | `Int` döndürür — görev tarafından şimdiye kadar tamamlanan toplam yoklama sayısı. |
| `last_error(&self)` | `&Text` döndürür — kaydedilen son hata açıklaması (hiç yoksa boş). |
| `is_terminal(&self)` | `Completed`, `Cancelled` veya `Failed` için `true`; `Pending`, `Running` veya `Parked` için `false` döner. |
| `format_panic_context(&self)` | İki boşlukla girintilenmiş eşzamansız görev bloğu (`last_error` boş olmadığında onu da içerir). |
| `Display` / `Debug` | Tek satırlı `task[id=...,state=...,polls=...,name=...]` (`Display`) ve çok satırlı yapılandırılmış döküm (`Debug`). |

## Uyumluluk durumu {#conformance-status}

| Modül | Durum | Uyumluluk paketi |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — yorumlayıcı üzerinde `PanicReport.from_info`, `with_thread_name`, `has_*` yüklemleri, `format_panic_context`, `Display`/`Debug` ve `Location` birleşimini kapsar. `with_task`, `with_header` ve canlı `with_call_stack` bütünleştirme yolları, yetki denetimi şemsiye testleri ve yerel AOT denkliği henüz açıktır. |

Etiket tanımları için [durum sözleşmesine](/tr/docs/stdlib/status-convention) bakın.

## İlgili belgeler {#related-documentation}

- [`core.mem`](/tr/docs/stdlib/mem) — CBGR ayırıcısı, `AllocationHeader` ve yetki maskeleri.
- [`core.async`](/tr/docs/stdlib/async) — görevler, yürütücüler, fidanlıklar (nurseries) ve iptal.
- [`core.tracing`](/tr/docs/stdlib/tracing) — OpenTelemetry uyumlu dağıtık izleme.
- [`core.metrics`](/tr/docs/stdlib/metrics) — Prometheus uyumlu sayaçlar, göstergeler ve histogramlar.
- [Çökme tanılamaları](/tr/docs/tooling/diagnostics) — araç zinciri düzeyinde çökme raporları ve `verum diagnose`.
