---
title: QUIC 서버
description: QUIC 서버 전송 매개변수를 인코딩하고 리스너 API를 살펴봅니다.
locale: "ko"
canonicalId: "cookbook/quic-server"
canonicalSha256: "44884f638f0ccc06"
slug: "/ko/docs/cookbook/quic-server"
---

# QUIC 서버 {#quic-server}

`QuicServerOptions.from_cert(chain, signer)`는 리프(leaf) 인증서부터 시작하는 DER 인증서 체인(`List<List<Byte>>`)과 `Heap<dyn CertSigner>`를 받습니다. `core.net.tls13.handshake.server_sm`의 `CertSigner` 프로토콜을 구현하여 TLS 서명 스킴을 선택(`scheme(&self) -> SignatureScheme`)하고 CertificateVerify 입력에 서명(`sign(&self, scheme, signed_input)`)하십시오. 어드버타이즈된 전송 매개변수를 읽는 작업은 서명 키를 호출하지 않습니다. 자격 증명과 무관하게 서버 어드버타이즈먼트를 확인하려면 `TransportParams.server_defaults()`를 사용하십시오.

PEM 인증서 체인의 경우 `core.security.x509.credential`의 `Certificate.from_pem_chain`이 인증서 블록의 순서를 유지합니다.

## 서버 어드버타이즈먼트 {#server-advertisement}

`opts.transport_params()`는 `core.net.quic.transport_params.encode`에 전달할 매개변수를 대여합니다. 서버는 피어에게 10 MiB의 연결 수신 윈도우와 각 스트림당 1 MiB를 허용합니다. 각 방향당 128개의 스트림, 30초의 유휴 타임아웃, 4개의 활성 연결 ID 제한을 어드버타이즈합니다. 서버의 ALPN 기본 설정을 지정하려면 `opts.with_alpn(protocols)`(`List<List<Byte>>`)를 사용하십시오.

```verum
mount core.collections.list.{List};
mount core.net.quic.transport_params.{TransportParams, encode};

fn main() {
    let params = TransportParams.server_defaults();
    let mut wire: List<Byte> = [];
    encode(&params, &mut wire);
    print(wire.len());
}
```

인코딩된 기본 서버 어드버타이즈먼트는 53바이트를 차지합니다.

## 리스닝 {#listening}

`QuicServer.bind(addr, opts).await`는 `SocketAddr.from_text`를 통해 `addr`을 파싱합니다. 상위 수준 퍼사드는 주소 파싱 실패나 사용할 수 없는 UDP 리스너 전송 계층에 대해 `QuicServerError.Bind`를 반환합니다. 바인딩된 리스너가 없으면 `accept().await`는 `QuicServerError.Closed`를 반환하며, `accept_loop(handler)`는 `QuicServerError.Closed`가 발생할 때까지 `accept()`를 구동합니다. 수락된 연결과 그 스트림이 동작하려면 바인딩된 리스너 전송 계층과 완료된 TLS 핸드셰이크가 필수입니다.

## 관측 가능성 {#observability}

측정값을 수집하는 컴포넌트에 `EndpointStats`를 유지하십시오. 각 연결의 최종 스냅샷을 한 번씩 병합하고, 개수가 바뀔 때마다 활성 연결 게이지를 업데이트하십시오.

```verum
mount core.net.quic.stats.{EndpointStats, QuicStats};

fn record_closed_connection(endpoint: &mut EndpointStats, final_stats: &QuicStats, active: UInt64) {
    endpoint.merge_connection(final_stats);
    endpoint.set_active_connections(active);
}
```

메트릭 응답을 위한 Prometheus 텍스트 노출 출력을 생성하려면 엔드포인트 스냅샷을 `core.net.quic.stats_prometheus`의 `render_endpoint`에 전달하십시오.

## 관련 문서 {#see-also}

- [`core.net.quic`](/ko/docs/stdlib/net/quic/) — 모듈 레퍼런스.
- [전송 매개변수](/ko/docs/stdlib/net/quic/transport-params) — 서버의 EncryptedExtensions에서 어드버타이즈되는 항목.
- [TLS 1.3 핸드셰이크](/ko/docs/stdlib/net/tls/handshake) — 각 핸드셰이크를 구동하는 서버 타입 상태 머신.
