# LAB 2 — instrukcja prezentacji przez UI

Ten dokument jest scenariuszem demonstracji funkcji dodanych w etapach 2.1–2.3. Wszystkie operacje wykonujemy z poziomu przeglądarki: Swagger UI, MailHog, ntfy i Prometheus.

## 1. Uruchomienie projektu

W PowerShellu, z katalogu głównego `ZTP`:

```powershell
cd backend
npm ci
npm run db:up
npm run start:dev
```

Po uruchomieniu otwórz:

| Adres | Do czego służy |
| --- | --- |
| http://127.0.0.1:8000/notifications-docs | Swagger powiadomień |
| http://127.0.0.1:8000/products-docs | Swagger produktów i historii |
| http://127.0.0.1:8000/docs | Pełny Swagger API |
| http://localhost:8025 | MailHog — odebrane e-maile |
| http://localhost:8088/ztp-demo | ntfy — topic dla powiadomień PUSH |
| http://localhost:9090 | Prometheus — metryki |

Jeżeli Swagger nie działa, sprawdź terminal z `npm run start:dev`. Jeżeli nie działają MailHog, ntfy lub Prometheus, wykonaj `npm run db:up` jeszcze raz.

## 2. Najważniejsza zasada demonstracji

Powiadomienie musi mieć status `PENDING`, żeby można je było wysłać. Po wysłaniu przechodzi do `SENT`, a po błędzie dostawy do `FAILED`. Powiadomienie anulowane ma status `CANCELLED`.

Do ręcznej demonstracji najlepiej używać daty z przeszłości przy `send-now`. Data przejdzie przez walidację tylko wtedy, gdy jest przyszła, więc w praktyce ustaw termin np. za godzinę albo użyj daty z przyszłości. `send-now` wysyła od razu niezależnie od terminu.

## 3. Demonstracja Swaggera i konwersji czasu

1. Otwórz http://127.0.0.1:8000/notifications-docs.
2. Rozwiń `POST /api/v1/notifications`.
3. Kliknij `Try it out`.
4. Wklej body:

```json
{
  "content": "Keyboard1 znowu dostepny",
  "channel": "EMAIL",
  "recipient": "klient@example.com",
  "scheduledAt": "2027-01-15T09:00:00",
  "timezone": "Europe/Warsaw"
}
```

5. Kliknij `Execute`.

Oczekiwany wynik: `201`, status `PENDING`, klucz `idempotencyKey` zaczynający się od `notif_`. Czas `2027-01-15T09:00:00` zostanie zapisany jako `2027-01-15T08:00:00.000Z`, bo Warszawa zimą jest godzinę przed UTC.

Następnie rozwiń `GET /api/v1/notifications`, kliknij `Try it out` i `Execute`. Powiadomienie powinno być widoczne na liście. `GET /api/v1/notifications/{id}` pokazuje pojedynczy rekord.

## 4. Demonstracja maszyny stanów

Użyj ID powiadomienia utworzonego w poprzednim kroku.

1. Rozwiń `PATCH /api/v1/notifications/{id}/status`.
2. Kliknij `Try it out`, wpisz ID i body:

```json
{
  "status": "CANCELLED"
}
```

3. Kliknij `Execute` — odpowiedź powinna mieć status `200` i `CANCELLED`.
4. Wykonaj ten sam request ponownie, tym razem z:

```json
{
  "status": "SENT"
}
```

Oczekiwany wynik: `422` i komunikat podobny do `Transition from CANCELLED to SENT is not allowed`. To pokazuje, że stany końcowe nie mogą już zostać zmienione.

Do pokazania poprawnego przejścia utwórz nowe powiadomienie i zmień je z `PENDING` na `SENT`.

## 5. PUSH przez ntfy

### Utworzenie i wysłanie

W Swaggerze użyj `POST /api/v1/notifications` z body:

```json
{
  "content": "Demo PUSH z laboratorium 2",
  "channel": "PUSH",
  "recipient": "ztp-demo",
  "scheduledAt": "2027-01-15T12:00:00Z",
  "timezone": "UTC"
}
```

Zapisz zwrócone `id`, a następnie:

1. Rozwiń `POST /api/v1/notifications/{id}/send-now`.
2. Kliknij `Try it out`.
3. Wpisz zapisane ID i kliknij `Execute`.

Oczekiwany wynik: `200`, status `SENT`.

Otwórz http://localhost:8088/ztp-demo. Powinna pojawić się wiadomość `Demo PUSH z laboratorium 2`. Topic ntfy jest wartością pola `recipient`, więc inny recipient oznacza inną stronę topicu, np. `http://localhost:8088/test`.

### Pokazanie błędu dostawy

Utwórz drugie powiadomienie PUSH z recipientem `invalid topic!` i wykonaj `send-now`:

```json
{
  "content": "To powiadomienie ma sie nie wyslac",
  "channel": "PUSH",
  "recipient": "invalid topic!",
  "scheduledAt": "2027-01-15T12:00:00Z",
  "timezone": "UTC"
}
```

Endpoint może zwrócić `200`, ale rekord będzie miał status `FAILED`, ponieważ serwis dostawy zapisuje błąd wysyłki w statusie powiadomienia.

## 6. E-mail przez MailHog

W Swaggerze utwórz powiadomienie:

```json
{
  "content": "Demo e-mail z laboratorium 2",
  "channel": "EMAIL",
  "recipient": "prezentacja@example.com",
  "scheduledAt": "2027-01-15T12:00:00Z",
  "timezone": "UTC"
}
```

Następnie wykonaj `POST /api/v1/notifications/{id}/send-now`.

Otwórz http://localhost:8025. Na liście wiadomości powinna pojawić się wiadomość do `prezentacja@example.com`. Kliknij ją, aby pokazać temat `Notification` i treść `Demo e-mail z laboratorium 2`.

Ponowne wywołanie `send-now` dla tego samego ID powinno zwrócić `422`, ponieważ wysłane powiadomienie ma już status `SENT`.

## 7. Automatyczne wysyłanie przez workera

Worker działa w tle co 5 sekund (`NOTIFICATION_WORKER_INTERVAL_MS=5000`).

1. W Swaggerze utwórz powiadomienie PUSH:

```json
{
  "content": "Demo wyslane automatycznie przez workera",
  "channel": "PUSH",
  "recipient": "ztp-demo",
  "scheduledAt": "2026-11-21T23:59:00Z",
  "timezone": "UTC"
}
```

Jeśli podana godzina jest już w przeszłości, utwórz powiadomienie z aktualnym czasem UTC plus około 15 sekund. Po terminie nie wywołuj `send-now` ani `process-ready`; odczekaj maksymalnie 10 sekund i wykonaj `GET` po ID.

Oczekiwany przebieg: przed terminem `PENDING`, po terminie `SENT`, a wiadomość pojawi się w ntfy. To pokazuje działanie workera bez ręcznego wywoływania endpointu.

Jeżeli chcesz pokazać ręczne przetwarzanie, użyj `POST /api/v1/notifications/process-ready`. Odpowiedź ma postać:

```json
{
  "processedCount": 2
}
```

Endpoint wysyła tylko zaległe powiadomienia `PENDING`. Drugie wywołanie po wysłaniu powinno zwrócić `processedCount: 0`.

## 8. Idempotency-Key — brak duplikatu po ponowieniu żądania

1. Rozwiń `POST /api/v1/notifications` i kliknij `Try it out`.
2. W polu nagłówka `Idempotency-Key` wpisz `demo-lab2-001`.
3. Wyślij body:

```json
{
  "content": "Jedno powiadomienie mimo ponowienia",
  "channel": "EMAIL",
  "recipient": "idempotency@example.com",
  "scheduledAt": "2027-01-15T12:00:00Z",
  "timezone": "UTC"
}
```

4. Pierwsza odpowiedź: `201`, nowy rekord.
5. Wyślij identyczne żądanie drugi raz z tym samym nagłówkiem.

Druga odpowiedź powinna mieć `200`, to samo `id` oraz nagłówek `Idempotent-Replayed: true`. Nie powstaje drugi rekord.

Teraz zmień tylko `content` i wyślij ponownie z tym samym kluczem. Oczekiwany wynik: `409`, bo ten sam klucz został użyty do innych danych.

Ważne: `Idempotency-Key` jest nagłówkiem HTTP, nie polem JSON. Nie dodawaj `idempotencyKey` do body.

## 9. Metryki w Swaggerze i Prometheusie

### `/metrics` w aplikacji

W Swaggerze rozwiń `GET /metrics` i kliknij `Try it out` → `Execute`. Odpowiedź jest tekstem w formacie Prometheus. Wyszukaj między innymi:

```text
notifications_pending_total
notifications_sent_total
notifications_failed_total
notifications_cancelled_total
notifications_by_channel
```

Metryki są pod adresem `/metrics`, a nie `/api/v1/metrics`. Adres `http://127.0.0.1:8000/api/v1/metrics` powinien zwrócić `404`.

### Prometheus

1. Otwórz http://localhost:9090.
2. W polu zapytania wpisuj kolejno:

```text
notifications_pending_total
notifications_sent_total
notifications_cancelled_total
notifications_by_channel
notifications_by_channel{status="SENT"}
```

3. Kliknij `Execute`.
4. Pokaż zakładkę `Table`, a następnie `Graph`.
5. Otwórz `Status` → `Targets` i pokaż target `nestjs_notifications` jako `UP`.

Po utworzeniu nowego powiadomienia licznik `notifications_pending_total` powinien wzrosnąć. Po anulowaniu licznik pending wróci, a `notifications_cancelled_total` wzrośnie. Po wysłaniu wzrośnie `notifications_sent_total`.

## 10. Szybki scenariusz na prezentację — około 5 minut

1. Otwórz jednocześnie karty: Swagger notifications, MailHog, ntfy i Prometheus.
2. W Swaggerze utwórz powiadomienie PUSH z recipientem `ztp-demo`.
3. Wykonaj `send-now`; pokaż status `SENT` i wiadomość w ntfy.
4. Utwórz powiadomienie EMAIL; wykonaj `send-now`; pokaż wiadomość w MailHog.
5. Pokaż ponowne `send-now` i błąd `422` dla statusu innego niż `PENDING`.
6. Utwórz powiadomienie z `Idempotency-Key`; powtórz request i pokaż `200` oraz `Idempotent-Replayed: true`.
7. W Prometheusie pokaż `notifications_sent_total` i `notifications_by_channel{status="SENT"}`.
8. Na koniec otwórz `products-docs`, aby pokazać, że dokumentacja produktów i powiadomień jest rozdzielona.

## 11. Przydatne komunikaty i ich znaczenie

| Odpowiedź | Znaczenie |
| --- | --- |
| `400` | Błędny format danych, np. zły kanał, brak strefy lub niepoprawny nagłówek |
| `404` | Nie znaleziono powiadomienia albo topicu |
| `409` | Ten sam `Idempotency-Key` został użyty dla innych danych |
| `422` | Dane mają poprawny format, ale naruszają regułę biznesową, np. termin w przeszłości albo niedozwolona zmiana statusu |
| `PENDING` | Oczekuje na wysyłkę |
| `SENT` | Dostawa zakończyła się powodzeniem |
| `FAILED` | Dostawa zakończyła się błędem |
| `CANCELLED` | Powiadomienie anulowane przed wysyłką |

## 12. Zakończenie

Po prezentacji zatrzymaj aplikację `Ctrl+C`. Kontenery można zatrzymać z katalogu `backend`:

```powershell
npm run db:down
```

