---
id: "page:/ru/docs/category/stdlib-observability"
slug: "/ru/docs/category/stdlib-observability"
title: "Наблюдаемость и диагностика"
description: "Указатель страниц документации Verum в разделе «Наблюдаемость и диагностика»."
locale: "ru"
canonicalId: "page:/docs/category/stdlib-observability"
canonicalSha256: "ee799e8fc8bc0ea7"
---

# Наблюдаемость и диагностика {#observability-diagnostics}

Обзор всех руководств и справочных страниц в разделе **«Наблюдаемость и диагностика»**:

- [core.tracing — распределённая трассировка (совместимая с OpenTelemetry)](/ru/docs/stdlib/tracing) — Идентификаторы, контексты спанов, спаны, сэмплеры, обработчики, экспортёры и передача контекста W3C Trace Context — основа, с которой интегрируется инструментирование фреймворков и драйверов Verum.
- [core.metrics — инструментирование, совместимое с Prometheus и OTel](/ru/docs/stdlib/metrics) — Неблокирующие примитивы Counter / UpDownCounter / Gauge / Histogram, реестр с ограниченной кардинальностью, кодировщик текстового формата Prometheus (0.0.4), подключаемый протокол экспортёра и измерители EWMA в стиле Dropwizard.
- [core.diagnostics](/ru/docs/stdlib/diagnostics) — Зонтичный модуль интроспекции среды выполнения только для чтения — PanicReport, представления аллокаций CBGR, кольцевой буфер аудита возможностей (capabilities), кадры вызовов и снимки асинхронных задач.
