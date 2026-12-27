---
sidebar_position: 8
title: Doğrusal ve Afin Türler
description: "Çalışma zamanı maliyeti olmadan derleme zamanında uygulanan, tür düzeyinde tam bir kez ve en fazla bir kez kaynak kullanımı."
locale: "tr"
canonicalId: "language/linearity"
canonicalSha256: "3f383a4678353520"
slug: "/tr/docs/language/linearity"
---

# Doğrusallık — doğrusal ve afin türler {#linearity-linear-and-affine-types}

> **Özet.** *Doğrusal (linear)* bir değer **tam olarak bir kez** tüketilmelidir. *Afin (affine)* bir değer **en fazla bir kez** tüketilebilir. Sıradan bir değer **kısıtsızdır** (sıfır veya daha fazla kez kullanılır). Doğrusallık bir derleme zamanı özelliğidir — çalışma zamanında ortadan kalkar.

```verum
type affine FileHandle is { fd: Int };   // bırakılabilir, çoğaltılamaz
type linear Promise<T> is { pending: Shared<Cell<T>> }; // çözümlenmelidir
type Point is { x: Int, y: Int };        // sıradan — serbestçe kopyalanır/bırakılır
```

:::caution{title="Kaynak temizliği"}
Kaynak niteleyicileri bir değerin nasıl kullanılabileceğini kısıtlar; tek başlarına, yıkıcısının her yürütme yolunda doğru şekilde çalıştığını garanti etmezler. Hem yorumlayıcı hem de yerel AOT, sahiplenilmiş afin ve doğrusal demet parçalamasını (`let (key, value) = entry;`, kısmi `(key, _)` dahil) destekler ve yorumlayıcı çözümlenmiş afin yerellerden kayıtlara ve varyantlara aktarımları destekler. Genel çağrılar, havuz sahipliği ve yerel programlarda genel otomatik yıkım hâlâ eksiktir. Bir tutamacı kapatmak veya bir kilidi serbest bırakmak için kapsam çıkışına güvenmeden önce ilgili API'nin temizleme sözleşmesini kontrol edin. Bkz. [uygulama durumu](#implementation-status).
:::

## Hızlı Başlangıç {#quick-start}

`redeem` tarafından tam olarak bir kez tüketilmesi gereken bir `linear` kaynağın (`OneTimeTicket`) yanında bir `affine` kaynak (kapsam çıkışında güvenle bırakılan) bildirin:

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

## Neden doğrusallık? {#why-linearity}

Çoğu tür sistemi bir değerin **ne** olduğunu izler. Doğrusallık buna dik bir soru ekler: onu **kaç kez** kullanabilirsiniz. Bir değer bir *kaynağı* temsil ettiğinde tam olarak sorduğunuz soru budur:

| Kaynak | Doğrusallık olmadan sorun | Amaçlanan kaynak sözleşmesi |
|---|---|---|
| Dosya tutamacı | Çift kapatma / sızıntı | Kapatma **tam olarak** (doğrusal) veya **en fazla** (afin) bir kez çalışır |
| Kilit koruyucusu | İki kez / hiç kilidi açmama | `MutexGuard` kilidi alan bölgeden kaçamaz |
| Ağ bağlantısı | Soket sızıntısı | Her `Connection` statik olarak `.close()` ile sonlanır |
| Veritabanı işlemi | Kazara çift onaylama (double-commit) | `Tx` ya `commit()` ya da `rollback()` ile tüketilir, asla ikisiyle birden değil |
| Kriptografik nonce | Nonce yeniden kullanımı | `Nonce` doğrusaldır — yeniden kullanım tür hatasıdır |
| Fiziksel yetki | Kazara çoğaltma | `AdminToken` işlem başına bir kez kullanılır |
| GPU arabelleği | Eşleme kaldırıldıktan sonra serbest bırakma | Eşleme arabelleği tüketir, eşlemeyi kaldırmak geri yükler |
| Tek atımlık gönderici | İki kez gönderme | `oneshot.Sender<T>`, `.send(v)` içine taşınır ve yok olur |

**Alt-yapısal tür kuramı** (Girard, Wadler) ve **Linear Haskell**'den esinlenen Verum'un yanıtı, tür tanımı üzerinde birinci sınıf bir özniteliktir. Derleyici bu sayede çoğaltılmaması veya bırakılmaması gereken değerleri çoğaltmanıza ya da bırakmanıza izin vermez.

### Alternatiflerle karşılaştırma {#compared-with-alternatives}

| Yaklaşım | Sınırlar | Verum |
|---|---|---|
| Rust taşıma/ödünç alma | Doğrusallık örtüktür — `Copy` olmayan her tür afindir, bırakmayı yasaklamanın yolu yoktur. `Drop` trait'i kapsam çıkışında çalışır. | Açık `linear` tüketimi zorunlu kılar; `affine` Rust'ın varsayılanıyla eşleşir. |
| C++ `unique_ptr` | Çoğaltma yoktur, ancak derleyicinin eklediği yıkıcılar **her zaman** bırakacağınız anlamına gelir — "tüketilmelidir" denetimi yoktur. | `linear` tüketimi statik olarak kanıtlar. |
| Haskell `LinearTypes` | Doğrusallık türde değil ok üzerindedir (`a %1 -> b`). Yaymak ayrıntılıdır. | Doğrusallık **tür** üzerindedir — kayıtlar/varyantlar üzerinden otomatik olarak yayılır. |
| Oturum türleri (ör. `session-haskell`) | Ayrı DSL, normal kodla karıştırmak zordur. | Oturum türleri sıradan doğrusal değerler haline gelir — tek model. |
| Çalışma zamanı kaynak yöneticileri | Çift kapatma çalışma zamanında yakalanır, o da yakalanabilirse. | Program çalışmadan önce tür denetleyicisi tarafından yakalanır. |

## Üç kaynak türü {#the-three-resource-kinds}

Verum'daki her türün bir **kaynak türü** (resource kind) vardır — derleyicinin tür tanımından türettiği bir sınıflandırma.

```
ResourceKind = Copy      // kısıtsız kullanım
             | Affine    // en fazla bir kez
             | Linear    // tam olarak bir kez
```

Kurallar:

- Sıradan bir değer **kısıtsız** kullanıma sahiptir. Bir `T: Copy` sınırı için denetleyici, kurallı `Copy` uygulamasını saklanan alanlara ve varyant yüklerine karşı doğrular. Değiştirilemez bir referans çoğaltılabilir. Ayrıcalıklı referanslar ve afin veya doğrusal yükler reddedilir. `T` türünde genel bir alan `T: Copy` kanıtı gerektirir. Bir `Drop` özelleştirmesi, tür argümanları `Copy` tarafından kapsanan her durumu dışladığında bir arada bulunabilir.
- Bir tür `affine` olarak bildirildiyse **veya** herhangi bir alanı Afin ise **Afin**dir.
- Bir tür `linear` olarak bildirildiyse **veya** herhangi bir alanı Doğrusal ise **Doğrusal**dır.

Bu *bulaşma kuralıdır* (contagion rule): yapısal konteynerler herhangi bir yükün en güçlü kaynak disiplinini **devralır**. Doğrusallığı ek açıklama gerektirmeden birleştirilebilir kılan budur.

```verum
type affine FileHandle is { fd: Int };

type MaybeFile is
    | None
    | Some(FileHandle);
// MaybeFile otomatik olarak Afindir — Some yükü Afindir
```

## Sözdizimi {#syntax}

```ebnf
linearity_qualifier = 'linear' | 'affine' ;

type_def        = visibility , 'type' , [ linearity_qualifier ] , identifier , [ generics ]
                , [ meta_where_clause ]
                , [ '(' , [ param_list ] , ')' ]
                , 'is' , type_definition_body ;
```

Verum yalnızca `let`, `fn` ve `is` sözcüklerini çekirdek sözcük dağarcığı
anahtar sözcükleri olarak belirlese de, hem `linear` hem de `affine`
sözcükçözümleyicide ayrılmış belirteçlerdir ve değişken bağlama
konumunda reddedilir (`E071`).

### İşlenmiş sözdizimi {#worked-syntax}

```verum
type affine File is {
    fd: Int,
    path: Text,
};

type linear Connection<S: ProtocolState> is {
    socket: FileHandle,
    state: S,
};

// doğrusallık farkındalığına sahip içerikle genel tür
type Wrapper<T> is { inner: Heap<T> };
// Wrapper<Connection<..>> bulaşma yoluyla otomatik olarak Doğrusaldır.
```

## İlk örnek — kapatılamayan dosyalar {#a-first-example-unclosable-files}

```verum
type affine File is { fd: Int };

fn open(path: Text) -> File using [FileSystem] {
    let fd = fs_open(path);
    File { fd: fd }
}

fn close(f: File) using [FileSystem] {
    fs_close(f.fd)
    // f bu çağrıya taşındı; tüketildi.
}

fn read_all(f: &File) -> Text using [FileSystem] { ... }
```

Kullanımı:

```verum
fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let content = read_all(&f);  // ödünç alma, tüketmez
    close(f);                    // tam burada tüket
    // close(f); // HATA: f zaten tüketildi
}
```

`close(f)` çağrısını unutursanız `f` yalnızca *bırakılır* — ki `affine` buna izin verir. Kapatmayı **zorunlu** kılmak isterseniz onu doğrusal bildirin:

```verum
type linear File is { fd: Int };

fn example() using [FileSystem] {
    let f = open("/etc/hosts");
    let _ = read_all(&f);
    // kapsam sonunda HATA: f doğrusal bir değerdir ve tüketilmemiştir
}
```

Aynı program artık her denetim akışı yolunda `close(f)` çağrısı yapana kadar derlenmeyi reddeder.

## Taşıma, ödünç alma, tüketme {#moving-borrowing-consuming}

Herhangi bir değer üzerinde üç işlem vardır; doğrusallık hangilerine izin verildiğini değiştirir.

| İşlem | Copy | Affine | Linear |
|---|---|---|---|
| Örtük kopyalama `let b = a; use(a); use(b)` | ✓ | ✗ | ✗ |
| Taşıma `let b = a; use(b)` | ✓ | ✓ | ✓ |
| Bırakma (kapsam sonu, tüketici yok) | ✓ | ✓ | ✗ |
| Ödünç alma `&a` / `&mut a` | ✓ | ✓ | ✓ |
| Bağlama olmadan örüntü eşleme | ✓ | ✓ | ✗ |

Ödünç almaya doğrusallıktan bağımsız olarak **her zaman** izin verilir. Bir referans hedefini asla tüketmez:

```verum
fn peek(c: &Connection<Open>) -> Text using [Net] { ... }
```

`peek` paylaşılan bir referans alır; çağrı döndükten sonra çağıran hâlâ doğrusal bağlantının sahibidir.

## Örüntü eşleme ile tüketme {#consuming-by-pattern-matching}

Doğrusal bir kaydı parçalamak onu tüketir ve her biri kendi kaynak türüne sahip alanları tek tek verir:

```verum
type linear Oneshot<T> is { slot: Heap<Cell<T>> };

fn take<T>(o: Oneshot<T>) -> T {
    let Oneshot { slot } = o;   // o tüketildi; slot Doğrusaldır
    slot.take().unwrap()         // slot burada tüketildi
}
```

Doğrusal bir *varyant* türü için, eşlemenin (match) her kolu yükü tüketmelidir:

```verum
type linear Session is
    | Awaiting(OpenSocket)
    | Live(Connection<Open>)
    | Closed;

match s {
    Awaiting(sock)  => sock.close(),     // sock'u tüketir
    Live(conn)      => conn.shutdown(),  // conn'u tüketir
    Closed          => {},                // tüketecek bir şey yok
}
```

Derleyici **her** kolun yükü hesaba kattığını doğrular. Yükü tüketmeden devam etmek bir tür hatası (doğrusal) veya uyarı (afin + `@must_use`) üretir.

## Doğrusal bir değeri bölme {#splitting-a-linear-value}

Bazen tek bir doğrusal değerin ikiye ayrılması gerekir; örneğin tam çift yönlü bir bağlantının bir okuyucu ve bir yazıcıya bölünmesi:

```verum
type linear Duplex is { rx: Reader, tx: Writer };

fn split(d: Duplex) -> (Reader, Writer) {
    let Duplex { rx, tx } = d;
    (rx, tx)
}
```

Döndürülen her iki yarı da doğrusallığı devralır, bu nedenle çağıran her birini ayrı ayrı tüketmelidir.

Adlandırılmış, sahiplenilmiş bir afin veya doğrusal demeti parçalamak (`let (key, value) = entry;`, `let (key, _) = entry;` gibi kısmi örüntüler ve şeffaf tür takma adları dahil), her bağlı bileşenin sahipliğini kopyalamadan doğrudan aktarır ve atlanan bileşenleri hem Katman 0 hem de Katman 1 AOT genelinde kapsam çıkışında sonlandırır. Afin veya doğrusal bir bileşeni referansı çözülmüş bir ödünç almadan dışarı taşımak veya yetkisiz bir alan taşımasıyla çıkarmak reddedilmeye devam eder.

## Doğrusal bir değeri ödünç alma {#borrowing-a-linear-value}

Doğrusallık referansları **bozmaz**. Doğrusal bir `T` türüne yönelik `&T` veya `&mut T`, yaşam süresi boyunca hâlâ serbestçe kopyalanabilen bir ödünç almadır:

```verum
type linear Db is { conn: Connection };

fn query_count(db: &Db, sql: Text) -> Int using [SQL] { ... }

fn example(db: Db) {
    let n1 = query_count(&db, "SELECT count(*) FROM users");
    let n2 = query_count(&db, "SELECT count(*) FROM orders");
    // db hâlâ hayatta ve doğrusal; aşağıda tüketilmeli
    db.close();
}
```

Temel kural: **doğrusallık sahipliği, referanslar yaşam süresini yönetir.** İkisi birbirine dik olarak birleşir ve CBGR (yetki tabanlı nesil referansları sistemi) yaşam süresi tarafını çöp toplayıcı (GC) olmadan güvenli kılar.

## Doğrusal işlev okları {#linear-function-arrows}

Verum ok düzeyinde değil, tür düzeyinde doğrusallık kullanır. Ancak bir okun önem taşıdığı tek bir durum vardır: **yüksek mertebeli tüketiciler**. Doğrusal bir argümanı tüketen bir kapanışın kendisi çoğaltılamaz, aksi halde tek argümanı iki kez tüketilmiş olur. Derleyici bunu otomatik olarak çıkarsar:

```verum
fn use_once<T>(f: fn(Linear) -> T) -> T { f(make()) }
// İçeri geçirilen kapanış, ortamına doğrusal bir değer taşırsa
// doğrusal-yakalayan olarak değerlendirilir.
```

Bunu nadiren açıkça düşünmeniz gerekir; kapanış yakalama kuralları doğru türün kendiliğinden ortaya çıkmasını sağlar.

## Doğrusallık ve async {#linearity-and-async}

Doğrusal bir parametre alan bir `async fn`, çağrıldığında onu bir kez
tüketir. Doğrusal veri yakalayan bir görev başlatmak (spawning), birden
fazla kez `await` edilemeyen veya çoğaltılamayan bir görev tutamacı üretir:

```verum
type linear AuthToken is { bytes: List<Byte> };

async fn fetch(tok: AuthToken) -> Response using [Net] {
    http_get_with(tok).await
}

async fn bad(t: AuthToken) using [Net] {
    let task = spawn fetch(t);
    let r1 = task.await;
    // let r2 = task.await; // HATA: task doğrusal veri yakalar ve zaten await edildi
}
```

Doğrusal veri yakalayan bir görev veya `Future<T>` doğrusallığı
devralır ve bir kez tüketilmelidir.

## Örüntüler: kurallı doğrusal API'ler {#patterns-canonical-linear-apis}

### Doğrusal self parametreleri üzerinden tür durumu (typestate) {#typestate-via-linear-self-parameters}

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

Her geçiş eski durumu **tüketir** ve yenisini **üretir**. Derleyici kapalı bir bağlantı üzerinden asla gönderim yapamayacağınızı veya iki kez kapatamayacağınızı kanıtlar.

### Derleme zamanı tamlığına sahip oluşturucu (builder) {#builder-with-compile-time-completeness}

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

`.build()` yalnızca `.host(..)` ve `.auth(..)` sonrasında çağrılabilir. Ara oluşturucular doğrusaldır, bu yüzden onları yolun ortasında bırakamazsınız.

### Tek atımlık kanallar {#one-shot-channels}

```verum
type linear Sender<T>   is { ... };
type linear Receiver<T> is { ... };

fn oneshot<T>() -> (Sender<T>, Receiver<T>) { ... }

implement<T> Sender<T> {
    fn send(self, value: T) { ... }  // Sender'ı tüketir, iki kez gönderilemez
}
implement<T> Receiver<T> {
    async fn recv(self) -> T { ... }
}
```

### Yetki belirteçleri {#capability-tokens}

```verum
type linear Nonce is { bytes: [Byte; 12] };

fn encrypt(n: Nonce, plaintext: &[Byte], key: &Key) -> List<Byte> {
    // n tüketildi; yeniden kullanmak imkansız
    ...
}
```

Nonce yeniden kullanımı — klasik kriptografik tuzak — bir *tür hatasına* dönüşür. Çalışma zamanı denetimi yok, kod inceleme disiplini gerektirmez.

## Diğer özelliklerle etkileşim {#interaction-with-other-features}

### İyileştirme türleriyle {#with-refinement-types}

Doğrusallık ve iyileştirmeler birbirine diktir. İyileştirilmiş bir doğrusal türe sahip olabilirsiniz:

```verum
type linear Buffer is { data: Heap<[Byte]>, len: Int }
    where self.len <= self.data.len();
```

İyileştirme SMT tarafından denetlenir; doğrusallık kaynak izleyicisi tarafından denetlenir. Biri diğerini kapsamaz.

### Bağlam sistemiyle {#with-context-system}

Bir bağlam sınırından geçen doğrusal bir değer hâlâ doğrusaldır:

```verum
fn run<T, E, using C>(action: fn(Tx) -> Result<T, E> using C) -> Result<T, E>
    using [Database, C]
{
    let tx = db_begin();
    action(tx)  // tx action tarafından tüketilir veya action hata verir
}
```

### CBGR ile (üç katmanlı referanslar) {#with-cbgr-three-tier-references}

Katmanı ne olursa olsun referanslar tüketim yapmaz:

| Referans | Doğrusal `T` ile etkileşim |
|---|---|
| `&T` | Doğrusal `T` değerini tüketmeden ödünç alır. Yaşam süresi CBGR tarafından yönetilir. |
| `&mut T` | Ayrıcalıklı olarak ödünç alır; ödünç alma sona erdikten sonra çağıran sahipliği geri alır. |
| `&checked T` | Aynı anlambilim; derleme zamanı yaşam süresi kanıtı. |
| `&unsafe T` | Çağıran, ödünç almanın neden doğrusallığı ihlal etmediğini el ile belgelemelidir. |

### Eş-örüntülerle (copatterns) {#with-copatterns}

Tüketici doğrusal olarak sürdürürse bir `cofix` akışı doğrusal değerler üretebilir. `async` üreteçlerin tek atımlık anlambilimi koruma yolu budur.

## Sık karşılaşılan tuzaklar {#common-pitfalls}

### "Her kol değeri taşıdığı için `match` kullanamıyorum" {#i-can-t-use-match-because-every-arm-moves-the-value}

Amaç tam olarak budur. Her kol doğrusal değeri dışarı taşırsa derleyici tatmin olur. Bazı kollar tüketmezse bir hata alırsınız — ve bu gerçek bir hatadır: o yolda bir kaynak sızıntısı vardır.

### "Doğrusal bir değeri görevler arasında paylaşmam gerekiyor" {#i-need-to-share-a-linear-value-between-tasks}

Paylaşamazsınız — bu tekil tüketimi ihlal eder. Değeri `Shared<Cell<T>>` içine sarın veya tüketici göreve bir kanal üzerinden geçirin. "Paylaşılan sahiplik" ve "doğrusallık" birbiriyle çelişir; doğrusal değerler tam olarak tek bir tüketiciye aittir.

### "Doğrusal istiyorum ama alanım Copy olan `Int`" {#i-want-linear-but-my-field-is-int-which-is-copy}

Doğrusallık **aşağıya** değil **yukarıya** yayılır. Doğrusal bir kayıt `Copy` alanlar içerebilir; bu alanları örüntü eşleme ile okumak kaydı tüketir ve ilkel değerleri serbest bırakır. İlkel değerler daha sonra serbestçe kullanılabilir.

### "Rust'ta Drop benim yerime yıkıcıları çalıştırıyor, Verum neden farklı?" {#drop-runs-destructors-for-me-in-rust-why-is-verum-different}

Verum'un `linear` niteleyicisi bu kolaylığı özellikle yasaklar, çünkü **sessiz bırakmalar hataları gizler**. Kapsam çıkışında otomatik temizlik istiyorsanız `affine` ve `@must_use` özniteliğini birlikte kullanın — derleyici sizi uyarır ancak durdurmaz.

### "Bir `if` dalında tüketmeyi unuttum" {#i-forgot-to-consume-in-one-branch-of-an-if}

Kaynak denetleyicisi, doğrusal bir değerin erişilebilir **her** denetim akışı yolu boyunca tüketilmesini gerektirir. Bir dal `tx` değerini tüketir (örneğin `tx.commit()`) ve diğeri tüketmeden devam ederse derleyici işlevi reddeder. Ya her dalda `tx` değerini tüketin (`tx.commit()` veya `tx.rollback()`) ya da tüketen çağrıyı `if` ifadesinin sonrasına taşıyın.

## Doğrusallık ve genel türler {#linearity-and-generics}

`T` değerinin kaynak türünden bağımsız olarak `T: Any` üzerinde genel bir tanıma izin verilir, ancak derleyici tür kısıtlamalarını yayar:

```verum
fn store<T>(slot: &mut Maybe<T>, v: T) {
    *slot = Some(v);
}
```

Doğrusal bir `T` ile çağrıldığında, `v` argümanı tam olarak bir kullanıma akmalıdır — bu durumda tek bir kullanım olan `Some(v)` içine. Genel kod bunu umursamaz; örnekleme umursuyor.

Bir türü açıkça gerektirmek için **doğrusallık sınırı** kullanın:

```verum
fn drop_silently<T: Affine>(_: T) {}
// yalnızca T Copy veya Affine olduğunda çağrılabilir, asla Linear olduğunda değil
```

Bilinmeyen bir parametrenin örtük çoğaltılmasına ihtiyaç duyan bir işlev `T: Copy` gerektirebilir. Çağıran eşleşen bildirimi sağlamalıdır.

Derlenmiş bildirim arayüzleri, kaynak parametre ve sonuç türlerini silinmiş çağırma kurallarından ayrı olarak korur. Bu nedenle yapıcı sonuçları ve çağrılabilir sınırları, serileştirme, bağlama ve özelleştirme sonrasında genel sahiplik tanıkları sağlayabilir. Eksik bildirim kanıtı bilinmeyen olarak kalır; silinmiş bir dönüş türü veya metinsel bir tür ipucu sahiplik aktarımına yetki veremez. Bu üstveri koruması, eksiksiz genel temizliği veya yerel yıkıcı kapsamını sağlamaz.

## Doğrusallık ve protokoller {#linearity-and-protocols}

Protokol yöntemleri `self`, `&self` veya `&mut self` alabilir. Doğrusal bir tür üzerinde `fn(self)` alıcıyı **tüketir**:

```verum
type linear File is { fd: Int };

implement File {
    fn close(self) { fs_close(self.fd) }     // tüketir
    fn size(&self) -> Int { fs_size(self.fd) } // ödünç alır
    fn write(&mut self, bytes: &[Byte]) { ... }
}
```

Doğrusal türler tarafından uygulanabilir olmak isteyen protokoller alıcıyı dikkatli bildirmelidir — aksi halde uygulayıcılar yöntemi sağlayamaz.

## Uygulama durumu {#implementation-status}

| Özellik | Durum | Notlar |
|---|---|---|
| `linear` / `affine` type_def | **Kararlı** | tür düzeyinde bildirilir |
| Kaynak türü izleme | **Kararlı** | üç tür: Copy / Affine / Linear |
| Bulaşma kuralı (alan kaynaklı tür) | **Kararlı** | bir kayıt en katı alanının türünü devralır |
| Doğrusal `self` üzerinde tek tüketim | **Kararlı** | çıkarsamada zorunlu kılınır |
| `if`/`match` kolları boyunca drop denetimi | **Olgunlaşıyor** | her kol eşdeğer şekilde tüketmeli / taşımalıdır |
| Döngüler boyunca drop denetimi | **Deneysel** | doğrusallık test paketi tarafından kapsanır |
| Genel türlerde `Linear` / `Affine` tür sınırları | **Deneysel** | ayrıştırıcı bunları anlar, çıkarsama kısmidir |
| Afin ve doğrusal demet parçalama | **Destekleniyor** | Katman 0 ve Katman 1 AOT genelinde adlandırılmış sahiplenilmiş yereller, parametreler, kısmi `(k, _)` ve şeffaf takma adlar |
| Kayıtlara ve varyantlara afin aktarım | Kısmi | yorumlayıcıda çözümlenmiş yerel bildirimler; genel sahiplik eksik kalmaktadır |
| Otomatik yerel yıkım | Eksik | bir kaynak niteleyicisi yerel yıkıcı yürütmesinin garantisi değildir |
| Doğrusallık açısından çok biçimli oklar | Desteklenmiyor | — |

Uyumluluk test fikstürleri `vcs/specs/L0-critical/memory-safety/` altındadır (`cbgr-analysis/linear_types.vr` ve `linear_unconsumed_on_one_branch.vr` dahil). Derleme zamanı kullanım denetimleri ve çalışma zamanı temizliği ayrı gereksinimlerdir; birinin geçmesi diğerini sağlamaz.

## Sıkça sorulan sorular {#faq}

**Doğrusallık `&T` tarafından devralınır mı?** Hayır. Referanslar her zaman kısıtsızdır; yalnızca altta yatan sahip izlenir.

**Doğrusal bir tür için `Clone` uygulayabilir miyim?** Evet. Açık bir `clone`, kendi tüketim yükümlülüğünü taşıyan taze bir kaynak inşa edebilir. Aynı doğrusal depolama üzerinde kurallı `Copy` işaretçisini bildirmek E405 üretir.

**Doğrusallık çalışma zamanı performansını etkiler mi?** Hayır. Bu bir derleme zamanı disiplinidir. Üretilen kod, bir Rust programcısının elle yazacağı kodla birebir aynıdır.

**`Shared<T>` ve `Heap<T>` ne durumda?** `Shared<T>` referans sayımlıdır ve dolayısıyla çoğaltılabilir; bu yüzden doğrudan doğrusal bir yükü saramaz. `Heap<T>` benzersiz bir sahip kutudur ve doğrusal yükleri serbestçe taşır.

**Rust'ın sahipliğinden farkı nedir?** Rust'ın `Copy` olmayan türleri zaten afindir — yalnızca taşınabilir, bırakılabilir. Verum, tüketilmesi gereken türler için **doğrusal** katmanını ekler ve her iki düzeyi de tür üzerinde birinci sınıf bildirimler haline getirir.

**Doğrusal ve doğrusal olmayan alanları karıştırabilir miyim?** Evet. Kaydın türü alanlarının en güçlüsüdür. Örüntü eşleme ile doğrusal olmayan bir alanı okumak kaydı tüketir.

## Ayrıca bkz. {#see-also}

- [Referanslar ve CBGR](./references.md) — ödünç almaların doğrusallıkla nasıl etkileştiği.
- [Bellek modeli](./memory-model.md) — Verum'da taşıma/kopyalama/bırakma anlambilimi.
- [Typestate yemek kitabı tarifi](../cookbook/shape-safe.md) — eksiksiz bir typestate örneği.
- [Bağlam sistemi](./context-system.md) — doğrusallık dostu bağımlılık enjeksiyonu.
