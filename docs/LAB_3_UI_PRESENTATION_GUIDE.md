# LAB 3 - instrukcja prezentacji przez UI

Ten dokument jest scenariuszem demonstracji funkcji dodanych w etapach 3.1-3.3. Wszystkie operacje wykonujemy z poziomu przeglądarki: Swagger UI, MailHog i ntfy. Wersja z odnośnikami do kodu dla każdego punktu kryteriów jest w [LAB_3_PRESENTATION_GUIDE.md](LAB_3_PRESENTATION_GUIDE.md).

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
| http://127.0.0.1:8000/identity-docs | Swagger kont: rejestracja, logowanie, sesja |
| http://127.0.0.1:8000/cart-docs | Swagger koszyka i zamówień |
| http://127.0.0.1:8000/products-docs | Swagger produktów (stan magazynu) |
| http://127.0.0.1:8000/notifications-docs | Swagger powiadomień |
| http://127.0.0.1:8000/docs | Pełny Swagger API |
| http://localhost:8025 | MailHog - e-maile o zakończonych zamówieniach |
| http://localhost:8088/ztp-orders | ntfy - powiadomienia PUSH o zakończonych zamówieniach |

Jeżeli Swagger nie działa, sprawdź terminal z `npm run start:dev`. Jeżeli nie działają MailHog lub ntfy, wykonaj `npm run db:up` jeszcze raz.

## 2. Najważniejsza zasada demonstracji

Koszyk i zamówienia działają tylko dla zalogowanego użytkownika. Logowanie w `identity-docs` zapisuje w przeglądarce ciasteczko `auth_token`, a Swagger wysyła je automatycznie we wszystkich kartach `http://127.0.0.1:8000`. Nie trzeba niczego kopiować ani wpisywać tokenu.

Wszystkie karty muszą używać tego samego adresu `127.0.0.1`. Karta otwarta na `localhost:8000` ma inne ciasteczko i dostanie `401`.

Zamówienie po checkoucie ma status `PENDING`. Zakończyć można tylko zamówienie `PENDING`; `COMPLETED` i `CANCELLED` są stanami końcowymi.

## 3. Rejestracja i walidacja hasła

1. Otwórz http://127.0.0.1:8000/identity-docs.
2. Rozwiń `POST /api/v1/auth/register`.
3. Kliknij `Try it out`.
4. Wklej body:

```json
{
  "email": "jan.kowalski@example.com",
  "password": "StrongPass1!",
  "confirmPassword": "StrongPass1!",
  "firstName": "Jan",
  "lastName": "Kowalski"
}
```

5. Kliknij `Execute`.

Oczekiwany wynik: `201` z `id`, e-mailem, imieniem, nazwiskiem i `isActive: true`. W odpowiedzi nie ma hasła: w bazie jest zapisany tylko hash PBKDF2 z losowym saltem.

Zarejestruj też drugiego użytkownika (przyda się w punktach 4 i 8):

```json
{
  "email": "anna.nowak@example.com",
  "password": "OtherPass2#",
  "confirmPassword": "OtherPass2#",
  "firstName": "Anna",
  "lastName": "Nowak"
}
```

Pokaż walidację, zmieniając jedno pole:

- hasło `strongpass1!` (z potwierdzeniem) → `422` `Password must contain at least one uppercase letter`,
- `confirmPassword` inne niż `password` → `422` `Password and password confirmation must be identical`,
- e-mail `Jan.Kowalski@Example.com` → `409`, bo konto już istnieje (wielkość liter nie ma znaczenia).

## 4. Logowanie, ciasteczko i sesja

1. Rozwiń `POST /api/v1/auth/login`, `Try it out`, body:

```json
{
  "email": "jan.kowalski@example.com",
  "password": "StrongPass1!"
}
```

2. `Execute` → `200` i dane użytkownika.
3. Pokaż ciasteczko: F12 → `Application` → `Cookies` → `http://127.0.0.1:8000` → `auth_token`, zaznaczone `HttpOnly`, `SameSite` = `Lax`, ważne 30 minut.
4. Rozwiń `GET /api/v1/auth/me` → `Try it out` → `Execute` → `200` z zalogowanym użytkownikiem. Żądanie nie ma body ani nagłówków: serwer rozpoznaje użytkownika po ciasteczku.

Złe hasło lub nieznany e-mail daje `401` z tym samym komunikatem `Invalid e-mail or password`.

### Nadpisanie sesji

Będąc zalogowanym jako Jan, wykonaj `POST /auth/login` jako Anna (`anna.nowak@example.com`, `OtherPass2#`). `GET /auth/me` pokazuje teraz Annę. Poprzednia sesja Jana została usunięta z bazy, więc w przeglądarce jest zawsze tylko jedna sesja.

### Wylogowanie

`POST /api/v1/auth/logout` → `204`. Następnie `GET /auth/me` → `401` `No active session`, a ciasteczko znika z DevTools.

Na koniec zaloguj się ponownie jako Jan.

### Wygasanie sesji (opcjonalnie, około minuty)

Sesja wygasa po 30 minutach bez aktywności, a każde żądanie ją przedłuża. Żeby to pokazać szybko, zatrzymaj aplikację i uruchom ją z krótką sesją:

```powershell
$env:SESSION_TTL_SECONDS = '30'
npm run start:dev
```

Zaloguj się i odczekaj 35 s bez klikania: `GET /auth/me` zwraca `401`. Jeżeli w tym czasie co około 20 s klikasz `GET /auth/me`, sesja żyje dłużej niż 30 s. Po pokazie: `Remove-Item Env:SESSION_TTL_SECONDS` i uruchom aplikację ponownie.

## 5. Produkty do koszyka

Otwórz http://127.0.0.1:8000/products-docs i dwa razy wykonaj `POST /api/v1/products`:

```json
{ "name": "Mouse1", "price": "49.99", "quantity": 5, "categoryId": 1 }
```

```json
{ "name": "Pad1", "price": "19.99", "quantity": 3, "categoryId": 1 }
```

Zapisz zwrócone `id` obu produktów.

## 6. Koszyk

Otwórz http://127.0.0.1:8000/cart-docs. Przy endpointach widać kłódkę: wymagają zalogowania.

1. `GET /api/v1/cart` → `200`, pusty koszyk (tworzy się sam przy pierwszym użyciu).
2. `POST /api/v1/cart/items` z body (na świeżej bazie Mouse1 ma `id` 5, bo migracja tworzy 4 przykładowe produkty; podstaw `id` z punktu 5):

```json
{ "productId": 5, "quantity": 2 }
```

Oczekiwany wynik: `201`, pozycja Mouse1 × 2, `lineTotal: "99.98"`, suma koszyka.

3. Wyślij to samo jeszcze raz → nadal jedna pozycja, `quantity: 4`. Dodanie tego samego produktu zwiększa liczbę sztuk.
4. Wyślij to samo trzeci raz → `422` `Only 5 piece(s) of Mouse1 are in stock; requested 6 (4 already in the cart)`.
5. `quantity: 1.5` → `400`; `quantity: -1` → `422`; nieistniejący `productId` → `400`.
6. Dodaj Pad1 × 1 i zapisz `id` pozycji. `PATCH /api/v1/cart/items/{itemId}` z `{ "quantity": 3 }` → `200`, suma przeliczona. `{ "quantity": 4 }` → `422`, bo w magazynie są 3 sztuki.
7. `DELETE /api/v1/cart/items/{itemId}` dla pozycji Pad1 → `204`. W koszyku zostaje Mouse1 × 4.

## 7. Checkout i historia zamówień

1. Rozwiń `POST /api/v1/cart/checkout`, `Try it out`, `Execute`.

Oczekiwany wynik: `201` z zamówieniem:
- `orderNumber` w formacie `ZAM-RRRRMMDD-000001`,
- `status: "PENDING"`,
- `itemsCount: 4`, `totalAmount: "199.96"`,
- pozycja z nazwą, ceną jednostkową, ilością i wartością (snapshot produktu).

2. `GET /api/v1/cart` → koszyk pusty.
3. W `products-docs` `GET /api/v1/products/{id}` dla Mouse1 → `quantity: 1` (było 5). Historia produktu (`GET /api/v1/products/{id}/history`) ma nowy wpis `UPDATE`.
4. Ponowny `POST /cart/checkout` → `422` `Cannot check out an empty cart`.
5. `GET /api/v1/orders` → lista zamówień od najnowszego. `GET /api/v1/orders/{id}` → szczegóły z pozycjami i sumą.

### Snapshot ceny

W `products-docs` zmień cenę Mouse1 (`PATCH /api/v1/products/{id}`, body `{ "price": "59.99" }`). W `cart-docs` `GET /api/v1/orders/1` nadal pokazuje cenę `49.99`: zamówienie przechowuje stan produktu z chwili zakupu.

### Brak towaru wycofuje cały checkout

Dodaj do koszyka Pad1 × 3, w `products-docs` zmień jego `quantity` na `1`, wykonaj checkout → `422`. Koszyk się nie zmienia i nie powstaje nowe zamówienie.

## 8. Zakończenie zamówienia i Idempotency-Key

1. Rozwiń `POST /api/v1/orders/{id}/complete`, kliknij `Try it out`.
2. Wpisz `id` = `1` i w polu nagłówka `Idempotency-Key` wpisz `complete-test-001`.
3. Kliknij `Execute`.

Oczekiwany wynik: `200`, `status: "COMPLETED"`.

4. Wykonaj dokładnie to samo żądanie drugi raz.

Oczekiwany wynik: `200`, to samo zamówienie, a w `Response headers` nagłówek `idempotent-replayed: true`. Operacja nie została wykonana drugi raz: nie powstały nowe powiadomienia.

5. Zmień klucz na `complete-test-002` i wyślij ponownie.

Oczekiwany wynik: `422` `Order status cannot change from COMPLETED to COMPLETED`. Maszyna stanów blokuje ponowne zakończenie także z nowym kluczem.

Dodatkowo:
- klucz `complete-test-001` użyty dla innego zamówienia (najpierw utwórz zamówienie 2 checkoutem) → `409`,
- klucz ze spacją, np. `bad key` → `400`,
- zamówienie innego użytkownika (zaloguj się jako Anna) → `404`.

Ważne: `Idempotency-Key` jest nagłówkiem HTTP, nie polem JSON. Swagger ma dla niego osobne pole przy parametrach.

## 9. Powiadomienia po zakończeniu zamówienia

Zakończenie zamówienia tworzy powiadomienie EMAIL i PUSH z terminem za sekundę; worker wysyła je w ciągu kilku sekund.

1. Otwórz http://127.0.0.1:8000/notifications-docs, `GET /api/v1/notifications` → `Execute`. Widać dwa powiadomienia `Order ZAM-... has been completed...`: `EMAIL` do `jan.kowalski@example.com` i `PUSH` do `ztp-orders`, oba ze statusem `SENT`.
2. Otwórz http://localhost:8025 i kliknij wiadomość do `jan.kowalski@example.com`.
3. Otwórz http://localhost:8088/ztp-orders: ta sama wiadomość jako powiadomienie PUSH.

Ponowienie `complete` z tym samym kluczem (punkt 8) nie tworzy nowych powiadomień: lista nadal ma dwa rekordy dla tego zamówienia.

## 10. Testy integracyjne

W drugim terminalu, w katalogu `backend`:

```powershell
npm run test:basket
```

Oczekiwany wynik: 8 testów, wszystkie zaliczone. Testy przechodzą cały proces: rejestracja i logowanie, koszyk, checkout, zakończenie zamówienia, `Idempotency-Key`, blokada innym kluczem oraz powiadomienia EMAIL i PUSH dostarczone do MailHog i ntfy. Każdy test działa na osobnej, tymczasowej bazie.

## 11. Szybki scenariusz na prezentację - około 5 minut

1. Otwórz karty: `identity-docs`, `cart-docs`, `products-docs`, MailHog i ntfy (`ztp-orders`).
2. Zarejestruj i zaloguj użytkownika; pokaż `GET /auth/me` i ciasteczko w DevTools.
3. Utwórz produkt Mouse1 (stan 5).
4. Dodaj Mouse1 × 2 dwa razy, potem trzeci raz i pokaż `422` przekroczenia stanu.
5. Wykonaj checkout; pokaż numer `ZAM-...`, status `PENDING` i stan magazynu 1.
6. `complete` z kluczem `complete-test-001` → `COMPLETED`; to samo jeszcze raz → `idempotent-replayed: true`; klucz `complete-test-002` → `422`.
7. Pokaż e-mail w MailHog i wiadomość w ntfy.
8. Wyloguj się i pokaż, że `GET /cart` zwraca `401`.

## 12. Przydatne komunikaty i ich znaczenie

| Odpowiedź | Znaczenie |
| --- | --- |
| `400` | Błędny format danych, np. ilość ułamkowa, brak pola, nieistniejący produkt albo niepoprawny `Idempotency-Key` |
| `401` | Brak sesji: niezalogowany użytkownik, sesja wygasła albo złe dane logowania |
| `403` | Konto nieaktywne |
| `404` | Nie znaleziono zamówienia lub pozycji koszyka albo należą do innego użytkownika |
| `409` | E-mail jest już zajęty albo `Idempotency-Key` został użyty dla innego zamówienia |
| `422` | Dane mają poprawny format, ale naruszają regułę, np. słabe hasło, brak towaru, pusty koszyk albo niedozwolona zmiana statusu |
| `PENDING` | Zamówienie złożone, czeka na realizację |
| `COMPLETED` | Zamówienie zakończone; stan końcowy |
| `CANCELLED` | Zamówienie anulowane; stan końcowy (endpoint anulowania w Projekcie 4) |

## 13. Zakończenie

Po prezentacji zatrzymaj aplikację `Ctrl+C`. Kontenery można zatrzymać z katalogu `backend`:

```powershell
npm run db:down
```
