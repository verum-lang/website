---
sidebar_position: 4
title: "Router — radix ağacı dağıtıcısı"
description: "Bir radix ağacı üzerinde O(k) yol eşleme. Statik / parametre / joker (wildcard) kesimleri. Ön ek soyma ile alt yönlendirici yuvalama. Yöntem duyarlı dağıtım. SMT tarafından doğrulanan iyileştirme türü parametre tekdüzeliği."
locale: "tr"
canonicalId: "stdlib/net/weft/router"
canonicalSha256: "866282ccd5c454aa"
slug: "/tr/docs/stdlib/net/weft/router"
---

# `core.net.weft.router` {#core-net-weft-router}

Yönlendirici (router), her isteği HTTP yöntemi ve yol kesimine göre eşler. Kendisi de `Handler` protokolünü uygular; bu sayede bir `Router`, `.nest()` ile başka bir `Router` içine yerleştirilebilir, `.layer()` ile sarmalanabilir ve kök `WeftApp` işleyicisi olarak hizmet verebilir.

Kaynak: `core/net/weft/router.vr`.

## Yol kalıpları {#path-patterns}

Üç kesim (segment) türü vardır:

| Biçim | Eşleşme | Saklanan |
|---|---|---|
| `/literal` | tam olarak `"literal"` | `Segment.Static(Text)` |
| `/:name` | herhangi bir tek kesim | `Segment.Param(Text)` |
| `/*name` | kuyruk (bir veya daha fazla kesim) | `Segment.Wildcard(Text)` |

Joker kesimi (wildcard), kalıbın **son** kesimi olmalıdır. Ortada yer alan bir joker, derleme zamanında `Router.route` paniğine yol açar.

Statik kesimler `:param` kesimlerinden, `:param` kesimleri de `*wildcard` kesimlerinden önceliklidir. Statik kesimler arasında en uzun tam eşleşme kazanır — bu, standart radix ağacı belirsizlik giderme kuralıdır.

```verum
let app = Router.new()
    .route("/users",          Method.Get, list_users)        // tam eşleşme
    .route("/users/:id",      Method.Get, get_user)          // parametre
    .route("/users/admin",    Method.Get, get_admin_user)    // tam eşleşme kazanır
    .route("/static/*path",   Method.Get, serve_static);     // joker
```

`/users/admin`, `get_user(/users/:id)` ile değil `get_admin_user` ile eşleşir.

## Yöntem duyarlı dağıtım {#method-aware-dispatch}

```verum
implement Router {
    public fn route<H: Handler + 'static>(
        mut self, pattern: Text, method: Method, handler: H,
    ) -> Router

    public fn get<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn post<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn put<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn delete<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
    public fn patch<H: Handler + 'static>(self, pattern: Text, handler: H) -> Router
}
```

Beş yöntem kısayolu, `.route(pattern, Method.X, handler)` için sözdizimsel kolaylıktır. Koşullu `PUT` veya `OPTIONS` işleme için doğrudan `.route` kullanın.

Mevcut bir yöntem ve yol için yeni bir işleyici kaydetmek o girdinin yerini alır. Yöntemi için girdisi bulunmayan bir istek, yuvalanmış yönlendiricilere ve yapılandırılmış yedek işleyiciye (fallback) doğru devam eder. Eşleşme veya yedek işleyici yoksa, dağıtım `WeftError.RouteNotFound` döndürür.

Bir işleyici, `IntoResponse` uygulayan kendi hata türünü döndürebilir. Varsayılan olarak yönlendirici, durumu ve gövdesi dahil olmak üzere bu uygulamanın ürettiği yanıtı döndürür. `WeftError.Timeout` döndüren bir işleyici, dağıtım çağırıcısı için bu hatayı korur. macOS üzerinde bu tür birden fazla işleyiciyi kaydedip dağıtan bir yerel program, bölümleme hatası (segmentation fault) ile sonlanabilir. Yorumlayıcı ise tekil yanıtları döndürür.

## Yuvalama — `.nest()` {#nesting-nest}

```verum
let api_v1 = Router.new()
    .get("/users",      list_users_v1)
    .post("/users",     create_user_v1);

let api_v2 = Router.new()
    .get("/users",      list_users_v2)
    .post("/users",     create_user_v2);

let app = Router.new()
    .nest("/api/v1", api_v1)
    .nest("/api/v2", api_v2)
    .fallback(static_fallback);
```

Yol ön eki iç yönlendirici isteği görmeden önce **soyulur** — `list_users_v1` yolunu iç kalıpla eşleşecek şekilde `/users` olarak görür.

Yuvalanmış kayıt sırası önemlidir: eşleşen **ilk** yuvalanmış ön ek kazanır. Önce ana ağaç denetlenir; yuvalanmış olanlar yalnızca ana ağaçta eşleşme yoksa çalışır; son olarak hiçbir ağaçta eşleşme bulunamazsa `.fallback` çalışır.

Yuvalanmış bir ön ek şunları sağlamalıdır:

- `/` ile başlamalıdır,
- `/` ile bitmemelidir (özel bir durum olan kök `/` hariç).

`/api/v1/` kayıt sırasında `/api/v1` biçiminde normalleştirilir.

## Yedek işleyici — `.fallback()` {#fallback-fallback}

```verum
public fn fallback<H: Handler + 'static>(mut self, handler: H) -> Router
```

Hiçbir rota eşleşmediğinde devreye giren genel yakalayıcıdır. Tipik kullanım:

```verum
let app = Router.new()
    .get("/", index)
    .nest("/api", api_router)
    .fallback(serve_static);  // son çare: statik bir dosya sunmayı dene
```

`.fallback` olmadan, eşleşmeyen bir istek `WeftError.RouteNotFound` alır ve bu da 404 Not Found olarak sunulur.

## Katman bağlama {#layer-attachment}

Yönlendiricinin kendisi de bir `Handler` olduğundan:

```verum
// `layer`, `Router`'a değil `ServiceBuilder`'a aittir — yönlendirici en içteki
// servistir ve oluşturucu onu sarmalar. `core/net/weft/service.vr`
// (`ServiceBuilder.new / layer / build`) ve `core/net/weft/timeout.vr`
// içindeki örnek ile doğrulanmıştır.
let router = Router.new()
    .get("/", index);

let app = ServiceBuilder.new(router)
    .layer(TracingLayer.new())     // en dıştaki önce gelir; tüm yönlendiriciyi sarmalar
    .layer(TimeoutLayer.ms(5000))
    .layer(RateLimitLayer.new(1000, 100))    // rps, burst
    .build();
```

Katmanları **tekil alt yönlendiricilere de** bağlayabilirsiniz:

```verum
let admin_router = Router.new()
    .get("/dashboard", admin_dashboard);

let admin = ServiceBuilder.new(admin_router)
    // `jwt` veya `mtls`; `admin_only` yoktur — kapsamı belirleyen şey
    // katman değil, aşağıdaki `nest` çağrısıdır.
    .layer(SpiffeAuthLayer.jwt(admin_secret()))
    .build();

let routes = Router.new()
    .nest("/admin", admin)        // kimlik doğrulama yalnızca /admin/* için geçerlidir
    .nest("/api", public_api);

let app = ServiceBuilder.new(routes)
    .layer(TracingLayer.new())    // izleme her şey için geçerlidir
    .build();
```

## `match_request` — doğrudan eşleme API'si {#matchrequest-direct-matching-api}

```verum
public fn match_request(&self, req: &mut WeftRequest)
    -> Maybe<&RouteHandler>
```

Başarılı bir eşleşme `req.path_params` alanını doldurur ve yönlendiriciden kayıtlı `RouteHandler` değerini ödünç alır. `Handler.handle` yöntemi `Result<Response, WeftError>` döndürür.

## İyileştirme türleriyle tanımlı rotalar {#refinement-typed-routes}

En ayırt edici özellik budur. Bir rota, parametreleri üzerinde tür düzeyinde kısıtlar bildirebilir ve derleyici, tür denetimi sırasında işleyici imzasının URL kalıbıyla uyumlu olduğunu kanıtlar.

```verum
type ValidApiVersion is Text where |s| {
    s == "v1" || s == "v2" || s == "v3"
};

type UserId is Int where |n| { n >= 1 && n <= 1_000_000_000 };

async fn get_user(
    PathParam(version): PathParam<ValidApiVersion>,
    PathParam(id): PathParam<UserId>,
) -> Json<User> {
    // SMT şimdiden kanıtlamıştır: version v1/v2/v3 değerlerinden biridir,
    // id [1, 10^9] aralığındadır. Savunmacı denetimler kanıtlanabilir biçimde gereksizdir.
}

let app = Router.new()
    .route("/api/:version/users/:id", Method.Get, get_user);
```

`"v4"` eklemek için `ValidApiVersion` türünü güncellemeyi unutursanız, `/api/v4/users/42` rotası 400 (iyileştirme ihlali) döndürür. `/api/:version/users/:id` için `PathParam<DifferentRefinement>` bekleyen bir işleyici kaydederseniz, derleyici kaydı SMT türevli bir karşı örnekle reddeder.

Bu, **tekdüze iyileştirme bileşimi** (monotonic refinement composition) kuralıdır:

1. **Daraltma**: işleyici parametresi `P`, bir çıkarıcı değeri `Q`'yu yalnızca `Q ⊆ P` ise kabul eder (SMT gerektirmeyi kanıtlar).
2. **Genişletme**: açık `refinement_cast` olmadan yasaktır (nadir, eski sistemlerle birlikte çalışabilirlik içindir).
3. **Zincir**: çıkarıcı → ara katman daraltması → işleyici parametresi — SMT tüm zinciri izler.
4. **SMT bütçesi**: her yükümlülüğün bir `@verify` zaman aşımı vardır (varsayılan `static` 200 ms, `fast` kip 20 ms, `thorough` 5 s).
5. **Önbellekleme**: tekrarlanan derlemelerin kanıtları yeniden kullanabilmesi için sonuçlar not edilir (memoised).

Dil iyileştirme sistemi ile yönlendirici arasındaki köprü için [refined_routes](./refined_routes) sayfasına bakın.

## Derleme zamanı karar ağacı {#compile-time-decision-tree}

Gelecekteki bir iyileştirme: yönlendirici kalıp kümesi `meta fn` aracılığıyla derleme zamanında statik bir karar ağacına dönüştürülür. Sonuç, bir atlama tablosuna (jump table) derlenen sabit bir `dispatch` fonksiyonudur — çalışma zamanında sıfır hash-map araması, istek başına sıfır bellek ayırma.

```verum
@const
fn build_router(routes: List<RouteSpec>) -> CompiledRouter {
    // Belirsizlik için SMT denetimli. Çıktı statik bir dağıtım ağacıdır.
}

meta fn expand_router_macro(input: tt) -> TokenStream
    using [AstAccess, TypeInfo, CompileDiag]
{
    let routes = parse_route_list(input)?;
    verify_no_ambiguities(&routes)?;       // SMT: örtüşen kalıp var mı?
    verify_handler_signatures(&routes)?;   // SMT: çıkarıcı rota iyileştirmesinin üst kümesi mi?
    let static_table = build_router(routes);
    quote {
        const COMPILED_ROUTER: CompiledRouter = ${lift(static_table)};
        fn dispatch(req: Request) -> Response { COMPILED_ROUTER.dispatch(req) }
    }
}
```

Derleme zamanı rota derlemesi şu anda uygulanmamıştır; çalışma zamanı yönlendirmesi yukarıda açıklanan radix ağacını kullanır.

## Durum {#status}

- **Uygulama**: eksiksiz (radix ağacı, nest, fallback, layer).
- **Uyumluluk**: `router_basic` ve `router_nest` testleri geçmektedir.
- **Derleme zamanı dağıtımı**: derlenmiş bir dağıtım ağacı uygulanmamıştır.
- **Başarım**: arama radix ağacını izler ve eşleşen yol kesimlerine bağlıdır. Bu API başvurusu tarafından taşınabilir bir gecikme sınırı belirlenmemiştir.

## İlgili belgeler {#related-documentation}

- [İşleyici ve çıkarıcılar](./handler)
- [Service / Layer / ServiceBuilder](./service)
- [İyileştirme türleriyle tanımlı rotalar](./refined_routes)
- [Dinleyici](./listener)
