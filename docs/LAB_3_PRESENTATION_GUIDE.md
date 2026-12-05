# Laboratorium 3: instrukcja prezentacji krok po kroku

Scenariusz pokazu dla prowadzącej, punkt po punkcie według [LAB_3_ACCEPTANCE_CRITERIA.md](LAB_3_ACCEPTANCE_CRITERIA.md). Wszystkie operacje robimy w przeglądarce: Swagger UI, MailHog i ntfy. Przy każdym kroku jest: co kliknąć, jakie body wkleić, co pokazać w odpowiedzi i który fragment kodu otworzyć (ścieżki względem `backend/src`, numery linii z wersji po etapie 3.3).

Pokaz trwa ok. 20 minut. Kroki są ułożone tak, żeby każdy przygotowywał dane dla następnego, więc najlepiej wykonywać je po kolei na świeżej bazie.

## 0. Przygotowanie

PowerShell, z katalogu głównego `ZTP`:

```powershell
cd backend
npm ci
npm run db:up
npm run start:dev
```

Otwórz w osobnych kartach:

| Karta | Adres | Po co |
| --- | --- | --- |
| 1 | http://127.0.0.1:8000/identity-docs | Rejestracja, logowanie, sesja |
| 2 | http://127.0.0.1:8000/cart-docs | Koszyk, checkout, zamówienia |
| 3 | http://127.0.0.1:8000/products-docs | Produkty i stan magazynu |
| 4 | http://127.0.0.1:8000/notifications-docs | Powiadomienia |
| 5 | http://localhost:8025 | MailHog (e-maile) |
| 6 | http://localhost:8088/ztp-orders | ntfy (powiadomienia PUSH o zamówieniach) |

Wskazówki do Swaggera:
- Każdą operację rozwijamy kliknięciem w jej pasek, potem `Try it out`, wypełniamy pola i `Execute`. Odpowiedź jest pod `Server response`.
- Swagger UI zapisuje ciasteczko `auth_token` w przeglądarce, więc wszystkie karty `127.0.0.1:8000` są zalogowane jako ten sam użytkownik. Nie trzeba niczego kopiować.
- Wszystkie strony Swaggera mają w nagłówku etykietę wersji „2.1”: to pozostałość po etapie 2.1, nie ma znaczenia.

Jeśli baza ma już dane z wcześniejszych pokazów, ID w odpowiedziach będą inne; podstawiaj ID z odpowiedzi.

## Etap 3.1: moduł identity

### 3.1-1. Moduł identity i osobna dokumentacja `/identity-docs`

1. Karta 1: pokaż stronę „Identity API”: cztery endpointy `/api/v1/auth/...` (register, login, me, logout) i nic więcej.
2. Pokaż kod:
   - `features/identity/identity.module.ts`: rejestruje encje, repozytorium, serwis, kontroler, filtr błędów, guard; eksportuje `IdentityService` i `SessionAuthGuard`.
   - `infrastructure/openapi/openapi.service.ts:22`: `publish(app, 'identity-docs', ...)` z `include: [IdentityModule]`.

Warto powiedzieć: „Warstwy z instrukcji (`model`, `data`, `service`, `web`) to u nas pliki w jednym folderze feature’u: encje i DTO, `users.repository.ts`, `identity.service.ts`, `identity.controller.ts`”.

### 3.1-2. Tabele `users` i `user_sessions`

Pokaż `infrastructure/database/migrations/1790000006000-create-users.ts`:
- l. 6: `users`, l. 17: unikalny indeks `lower(email)` (e-mail unikalny bez względu na wielkość liter),
- l. 19: `user_sessions` z `user_id ... ON DELETE CASCADE`, unikalnym `session_token`, `created_at` i `last_used_at`.

### 3.1-3. Rejestracja `POST /auth/register`

Karta 1 → `POST /api/v1/auth/register` → `Try it out`, body:

```json
{
  "email": "jan.kowalski@example.com",
  "password": "StrongPass1!",
  "confirmPassword": "StrongPass1!",
  "firstName": "Jan",
  "lastName": "Kowalski"
}
```

Wynik: `201`, `id`, `email`, `firstName`, `lastName`, `isActive: true`. Zwróć uwagę: w odpowiedzi nie ma hasła ani hasha.

Zarejestruj od razu drugiego użytkownika (przyda się w 3.1-7 i 3.2-12):

```json
{
  "email": "anna.nowak@example.com",
  "password": "OtherPass2#",
  "confirmPassword": "OtherPass2#",
  "firstName": "Anna",
  "lastName": "Nowak"
}
```

Kod: `identity.controller.ts:19` `register()` → `identity.service.ts:36` `register()` → `users.repository.ts` `findByEmail()` i `create()`.

### 3.1-4. Walidacja danych rejestracji

Ten sam endpoint, po kolei (zmieniamy jedno pole w body użytkownika B):

| Zmiana w body | Oczekiwany wynik |
| --- | --- |
| `"password":"strongpass1!"`, `"confirmPassword":"strongpass1!"` | 422 `Password must contain at least one uppercase letter` |
| `"password":"Ab1!"`, `"confirmPassword":"Ab1!"` | 422 `Password must have at least 8 characters` |
| `"password":"StrongPass1"`, `"confirmPassword":"StrongPass1"` | 422 `Password must contain at least one special character` |
| `"confirmPassword":"OtherPass3#"` | 422 `Password and password confirmation must be identical` |
| `"email":"anna.example.com"` | 422 `E-mail address has an invalid format` |
| `"firstName":"A"` | 422 `First name must have 2-50 characters` |
| body użytkownika A, ale `"email":"Jan.Kowalski@Example.com"` | 409 `An account with this e-mail address already exists` |
| bez pola `confirmPassword` | 400 `confirmPassword must be a string` |

Kod: `identity.validators.ts`: `normalizeEmail()` (l. 10), `validatePasswordStrength()` (l. 18, wyrażenia regularne na górze pliku), `validatePasswordConfirmation()` (l. 30), `normalizeName()` (l. 37). Mapowanie na kody: `identity-exception.filter.ts`.

### 3.1-5. Hashowanie PBKDF2 + salt

Pokaż `features/identity/password-hasher.ts` (cały plik, 22 linie):
- l. 3: `PBKDF2_ITERATIONS = 100_000`,
- l. 9 `hashPassword()`: losowy salt 16 bajtów, `pbkdf2Sync(..., 'sha256')`, zapis `salt$hash`,
- l. 16 `verifyPassword()`: liczy hash ponownie z zapisanym saltem i porównuje `timingSafeEqual()`.

Dowód w bazie (z katalogu głównego `ZTP`):

```powershell
docker compose exec postgres psql -U appuser -d appdb -c "SELECT email, password_hash FROM users;"
```

Każdy hash ma postać `<32 znaki hex>$<64 znaki hex>`, a dwaj użytkownicy mają różne salty.

Warto powiedzieć: „Zwykły SHA-256 jest za szybki. PBKDF2 liczy 100 000 rund, a losowy salt sprawia, że te same hasła dają różne hashe i nie działają tablice tęczowe”.

### 3.1-6. Logowanie, sesja w bazie i ciasteczko

1. Karta 1 → `POST /api/v1/auth/login`, body:

```json
{ "email": "jan.kowalski@example.com", "password": "StrongPass1!" }
```

Wynik: `200`, `{"user": {...}}`.

2. Pokaż ciasteczko: F12 → Application → Cookies → `http://127.0.0.1:8000` → `auth_token` z zaznaczonym `HttpOnly`, `SameSite=Lax`, ważne 30 minut. (Swagger nie pokazuje nagłówka `Set-Cookie`, bo przeglądarka nie udostępnia go skryptom, dlatego ciasteczko pokazujemy w DevTools.)
3. Złe hasło (`"password":"WrongPass1!"`) i nieznany e-mail dają ten sam `401 Invalid e-mail or password`.
4. Sesja w bazie:

```powershell
docker compose exec postgres psql -U appuser -d appdb -c "SELECT id, user_id, left(session_token,10), created_at, last_used_at FROM user_sessions;"
```

Kod: `identity.service.ts:67` `login()`; `identity.controller.ts:25` ustawia ciasteczko przez `setAuthCookie()`; `auth-cookie.ts:23` `BASE_OPTIONS` (httpOnly, sameSite lax, secure false) i l. 41 `setAuthCookie()` (`maxAge` = czas sesji).

### 3.1-7. Nadpisywanie poprzedniej sesji

1. Będąc zalogowanym jako Jan, wykonaj `POST /auth/login` z `{ "email": "anna.nowak@example.com", "password": "OtherPass2#" }`.
2. `GET /api/v1/auth/me` → `200`, teraz Anna.
3. Zapytanie z 3.1-6 krok 4: w `user_sessions` nie ma już sesji Jana, jest tylko nowa sesja Anny.

Kod: `identity.service.ts:68`: `if (previousToken) await this.users.deleteSessionByToken(previousToken);`. Przy logowaniu są też czyszczone wygasłe sesje tego użytkownika (`deleteExpiredSessions()`).

### 3.1-8. `GET /auth/me` i przedłużanie sesji (sliding session)

1. `GET /api/v1/auth/me` → `200`.
2. Zapytanie z 3.1-6 krok 4: `last_used_at` przesunęło się na czas żądania.
3. Kod:
   - `session-auth.guard.ts:19` `canActivate()`: odczyt ciasteczka, `authenticate()`, zapis użytkownika w żądaniu; l. 29: ciasteczko ustawiane ponownie z pełnym `Max-Age` (przedłużenie po stronie przeglądarki),
   - `identity.service.ts:88` `authenticate()`: l. 94 sprawdzenie wygaśnięcia, l. 103 `touchSession()` (przedłużenie po stronie serwera),
   - `current-user.decorator.ts`: `@CurrentUser()` podaje użytkownika do kontrolera.

### 3.1-9. Wygasanie sesji (opcjonalnie, ok. 1 minuty)

Zatrzymaj `npm run start:dev` (Ctrl+C) i uruchom z krótką sesją:

```powershell
$env:SESSION_TTL_SECONDS = '30'
npm run start:dev
```

1. Zaloguj się (`POST /auth/login`), odczekaj 35 s bez klikania, `GET /auth/me` → `401 No active session`: przeglądarka sama usunęła ciasteczko po `Max-Age=30`.
2. W bazie stara sesja jeszcze jest; po kolejnym `POST /auth/login` jest usunięta i zostaje tylko nowa.
3. Drugi wariant: loguj się i klikaj `GET /auth/me` co ok. 20 s: sesja żyje dłużej niż 30 s od logowania, bo każde żądanie ją przedłuża.

Komunikat `Session expired` (`identity.service.ts:94-96`) dostaje klient, który przechował ciasteczko dłużej niż trwa sesja. Na koniec przywróć domyślny czas: `Remove-Item Env:SESSION_TTL_SECONDS` i uruchom aplikację ponownie.

### 3.1-10. Wylogowanie

1. `POST /api/v1/auth/logout` → `204`.
2. `GET /api/v1/auth/me` → `401 No active session`; w DevTools ciasteczko `auth_token` zniknęło, w `user_sessions` sesji nie ma.

Kod: `identity.controller.ts:45` `logout()` → `identity.service.ts:107` `logout()` i `auth-cookie.ts:45` `clearAuthCookie()`.

Na koniec etapu zaloguj się ponownie jako Jan (`POST /auth/login`), bo etap 3.2 tego wymaga.

## Etap 3.2: koszyk, checkout, historia zamówień

### 3.2-0. Przygotowanie produktów

Karta 3 → `POST /api/v1/products`, dwa razy:

```json
{ "name": "Mouse1", "price": "49.99", "quantity": 5, "categoryId": 1 }
```

```json
{ "name": "Pad1", "price": "19.99", "quantity": 3, "categoryId": 1 }
```

Zapamiętaj ich `id` (poniżej `<Mouse1>` i `<Pad1>`).

### 3.2-1. Moduły `cart` i `orders`, dokumentacja `/cart-docs`

1. Karta 2: strona „Cart API”, sekcje `cart` (5 endpointów) i `orders` (3 endpointy), kłódki przy endpointach oznaczają wymagane ciasteczko.
2. Kod: `features/cart/cart.module.ts` (importuje `IdentityModule`, `ProductsPersistenceModule`, `ProductHistoryModule`, `OrdersModule`), `features/orders/orders.module.ts` (eksportuje `OrdersRepository`), `openapi.service.ts` (strona `cart-docs`).

Warto powiedzieć: „Zamówienie jest modelem współdzielonym przez checkout i historię, dlatego ma własny feature `orders`, a `cart` korzysta z jego repozytorium”.

### 3.2-2. Tabele

`infrastructure/database/migrations/1790000007000-create-carts-and-orders.ts`: `carts` (l. 7, `user_id UNIQUE`: jeden koszyk na użytkownika), `cart_items` (l. 15, `quantity > 0`, `UNIQUE (cart_id, product_id)`), `orders` (l. 25, `order_number UNIQUE`, `status` z CHECK), `order_items` (l. 40, snapshot: nazwa, cena, ilość, wartość).

### 3.2-3. Tylko zalogowany użytkownik

Karta 1: `POST /auth/logout`. Karta 2: `GET /api/v1/cart` → `401 No active session`. Karta 1: zaloguj się ponownie jako Jan.

Kod: `cart.controller.ts` i `orders.controller.ts`: `@UseGuards(SessionAuthGuard)` nad klasą; `userId` pochodzi z `@CurrentUser()`, nigdy z body.

### 3.2-4. `GET /cart` (koszyk tworzony automatycznie)

`GET /api/v1/cart` → `200`, `items: []`, `itemsCount: 0`, `totalAmount: "0.00"`.

Kod: `cart.service.ts:20` `getCart()` → `cart.repository.ts:19` `getOrCreateLocked()` (`INSERT ... ON CONFLICT DO NOTHING` i blokada wiersza); `cart-response.dto.ts:46` `toCartResponse()` liczy wartości pozycji i sumę w groszach.

### 3.2-5. Dodawanie do koszyka i walidacja ilości

`POST /api/v1/cart/items`, po kolei:

| Body | Wynik |
| --- | --- |
| `{"productId": <Mouse1>, "quantity": 2}` | 201, pozycja Mouse1 ×2, `lineTotal: "99.98"` |
| to samo jeszcze raz | 201, nadal jedna pozycja, `quantity: 4`, `totalAmount: "199.96"` |
| to samo trzeci raz | 422 `Only 5 piece(s) of Mouse1 are in stock; requested 6 (4 already in the cart)` |
| `{"productId": <Mouse1>, "quantity": 1.5}` | 400 `quantity must be an integer number` |
| `{"productId": <Mouse1>, "quantity": -1}` (i `0`) | 422 `Quantity must be a whole number of at least 1` |
| `{"productId": 99999, "quantity": 1}` | 400 `Product with ID 99999 does not exist` |
| `{"productId": <Pad1>, "quantity": 1}` | 201, druga pozycja; zapamiętaj jej `id` (`<itemPad>`) |

Kod: `cart.service.ts:28` `addItem()` (sumowanie z istniejącą pozycją), l. 75 `validateQuantity()`, l. 79 `ensureInStock()`; `cart-item.dto.ts` (`@IsInt()` → 400).

### 3.2-6. `PATCH` i `DELETE` pozycji

1. `PATCH /api/v1/cart/items/{itemId}`, `itemId` = `<itemPad>`, body `{"quantity": 3}` → `200`, Pad1 ×3, `totalAmount: "259.93"`.
2. To samo z `{"quantity": 4}` → `422 Only 3 piece(s) of Pad1 are in stock; requested 4`.
3. `itemId` = `99999` → `404 Cart item with ID 99999 was not found in your cart`.
4. `DELETE /api/v1/cart/items/{itemId}` z `<itemPad>` → `204`; `GET /cart` pokazuje tylko Mouse1 ×4.

Kod: `cart.controller.ts:49` i l. 59 → `cart.service.ts:46` `updateItem()` i l. 58 `removeItem()`.

### 3.2-7. Checkout (Command Pattern)

1. `POST /api/v1/cart/checkout` → `201`: `orderNumber: "ZAM-<dzisiejsza data>-000001"`, `status: "PENDING"`, `itemsCount: 4`, `totalAmount: "199.96"`, pozycja Mouse1 z ceną `49.99`.
2. `GET /api/v1/cart` → pusty koszyk.
3. Karta 3: `GET /api/v1/products/{id}` z `<Mouse1>` → `quantity: 1`; `GET /api/v1/products/{id}/history` → najnowszy wpis `UPDATE` z `quantity` 5 → 1.
4. `POST /api/v1/cart/checkout` ponownie → `422 Cannot check out an empty cart`.

Kod (najważniejszy fragment etapu): `features/cart/checkout.handler.ts`
- l. 40 `execute()`: cały proces w jednej transakcji, kolejne kroki jako metody,
- l. 56 `getNonEmptyCart()` (walidacja), l. 67 `lockAndCheckStock()` (blokada produktów i ponowne sprawdzenie stanu),
- l. 79 `createOrder()` (agregacja w groszach, zamówienie `PENDING`, numer `TMP-<uuid>` zamieniany na właściwy po poznaniu ID, snapshot pozycji),
- l. 104 `decreaseStock()` (stan magazynu i wpis w historii produktu),
- l. 124 `generateOrderNumber()` (`ZAM-RRRRMMDD-000001`),
- `checkout.command.ts`: command z samym `userId`; `cart.controller.ts:66` tworzy `new CheckoutCommand(user.id)`.

Warto powiedzieć: „Jedno żądanie, kilka kroków, jedna transakcja. Jeśli zabraknie towaru, nic się nie zapisze: nie ma zamówienia, stan magazynu i koszyk zostają bez zmian”.

### 3.2-8. Wycofanie checkoutu przy braku towaru

1. `POST /cart/items` z `{"productId": <Pad1>, "quantity": 3}`.
2. Karta 3: `PATCH /api/v1/products/{id}` z `<Pad1>`, body `{"quantity": 1}`.
3. Karta 2: `POST /cart/checkout` → `422 Only 1 piece(s) of Pad1 are in stock; requested 3`.
4. `GET /cart`: Pad1 ×3 nadal w koszyku; `GET /orders`: tylko zamówienie `...-000001`.

### 3.2-9. Snapshot produktów

Karta 3: `PATCH /api/v1/products/{id}` z `<Mouse1>`, body `{"price": "59.99"}`. Karta 2: `GET /api/v1/orders/{id}` z `1` → nadal `unitPrice: "49.99"`, `totalAmount: "199.96"`.

Kod: `features/orders/order-item.entity.ts` (kopie `productName`, `unitPrice`, `quantity`, `lineTotal`; `product_id` z `ON DELETE SET NULL`).

### 3.2-10. Historia zamówień

1. `GET /api/v1/orders` → lista zamówień od najnowszego: numer, status, liczba sztuk, suma.
2. `GET /api/v1/orders/{id}` z `1` → szczegóły z pozycjami; `99999` → `404`.

Kod: `orders.controller.ts:41` i l. 47 → `orders-query.service.ts:14` `findAll()` i l. 19 `findById()`.

### 3.2-11. Izolacja użytkowników

Karta 1: zaloguj się jako Anna. Karta 2: `GET /orders` → `[]`, `GET /orders/1` → `404`, `DELETE /cart/items/{itemId}` z pozycją z koszyka Jana → `404`. Wróć na konto Jana (`POST /auth/login`).

## Etap 3.3: maszyna stanów, Command Pattern, CQRS, idempotencja, powiadomienia

Przygotowanie: zalogowany Jan, zamówienie `1` w statusie `PENDING` (z etapu 3.2).

### 3.3-1. Statusy i maszyna stanów

Pokaż `features/orders/order-state-machine.ts`:
- l. 5 `ALLOWED_ORDER_TRANSITIONS`: `PENDING → COMPLETED`, `PENDING → CANCELLED`; `COMPLETED` i `CANCELLED` bez przejść,
- l. 16 `assertTransition()`: niedozwolone przejście → `OrderTransitionError` → 422.

Statusy są też chronione w bazie: CHECK w migracji `1790000007000-create-carts-and-orders.ts:29`. Endpoint anulowania dojdzie w Projekcie 4, ale przejście jest już w maszynie stanów.

### 3.3-2. Rozwinięty Command Pattern i CQRS

1. Karta 2: rozwiń `POST /api/v1/orders/{id}/complete`: opis „CompleteOrderCommand → CompleteOrderHandler”, wymagany nagłówek `Idempotency-Key`.
2. Kod:
   - `features/orders/complete-order.command.ts`: `commandName`, `userId`, `orderId`, `idempotencyKey`, `completedBy`, `source`, `notifyEmail`, `notifyPush`, `note`,
   - `orders.controller.ts:53-74`: kontroler tylko buduje command (l. 62) i woła handler,
   - `orders-query.service.ts`: strona odczytu (CQRS); `GET → query service`, `POST → command → handler`.

Warto powiedzieć: „Bez Command Busa: przy dwóch commandach bezpośrednie wywołanie handlera jest czytelniejsze”.

### 3.3-3. Zakończenie zamówienia

`POST /api/v1/orders/{id}/complete`, `id` = `1`, `Idempotency-Key` = `complete-test-001` → `200`, `status: "COMPLETED"`.

Kod: `features/orders/complete-order.handler.ts:33` `execute()`; kroki są ponumerowane w komentarzach (l. 36, 40, 44, 52, 57): sprawdzenie klucza, blokada zamówienia, ponowne sprawdzenie klucza, maszyna stanów, zapis commandu i powiadomienia, wszystko w jednej transakcji.

### 3.3-4. Tabela `processed_commands`

```powershell
docker compose exec postgres psql -U appuser -d appdb -c "SELECT command_name, idempotency_key, user_id, order_id, created_at FROM processed_commands;"
```

Jeden wiersz: `CompleteOrderCommand`, `complete-test-001`. Kod: migracja `1790000008000-create-processed-commands.ts` (l. 14: `UNIQUE (command_name, idempotency_key)`), `processed-commands.repository.ts`.

### 3.3-5. Powiadomienia EMAIL i PUSH, przetworzone przez worker

Odczekaj ok. 10 s (termin to teraz + 1 s, worker działa co 5 s).
1. Karta 4: `GET /api/v1/notifications`: dwa powiadomienia „Order ZAM-... has been completed...”: `EMAIL` do `jan.kowalski@example.com` i `PUSH` do `ztp-orders`, `timezone: "UTC"`, status `SENT`, klucze `order-1-completed-email` i `order-1-completed-push`.
2. Karta 5 (MailHog): e-mail z tą treścią.
3. Karta 6 (ntfy, topic `ztp-orders`): ta sama wiadomość.

Kod: `features/orders/order-notifications.service.ts:26` `createOrderCompleted()` (treść, kanały, l. 40 stały klucz idempotencji powiadomienia); powiadomienia tworzy `NotificationsService.create(..., manager)` z Projektu 2 w tej samej transakcji, a wysyła worker (`features/notifications/notification-worker.ts`).

### 3.3-6. Idempotencja: ten sam klucz

Ten sam request jeszcze raz (`id` = `1`, `Idempotency-Key` = `complete-test-001`) → `200`, `status: "COMPLETED"`, a w `Response headers` widać `idempotent-replayed: true`. `GET /notifications` nadal pokazuje dwa powiadomienia tego zamówienia, a `processed_commands` jeden wiersz.

Kod: `complete-order.handler.ts:81` `replay()`; `orders.controller.ts:73` ustawia nagłówek `Idempotent-Replayed`.

### 3.3-7. Blokada ponownego zakończenia innym kluczem

`Idempotency-Key` = `complete-test-002` → `422 Order status cannot change from COMPLETED to COMPLETED`; nowych powiadomień brak.

Warto powiedzieć: „Idempotencja ma dwa poziomy: tabela `processed_commands` blokuje powtórzenie tej samej operacji, a maszyna stanów blokuje zakończenie już zakończonego zamówienia nawet z nowym kluczem”.

### 3.3-8. Klucz innego zamówienia, cudze zamówienie, błędny klucz

1. Utwórz drugie zamówienie: `PATCH /cart/items/{itemId}` dla Pad1 z `{"quantity": 1}`, potem `POST /cart/checkout` → `ZAM-...-000002`.
2. `POST /orders/2/complete` z kluczem `complete-test-001` → `409 Idempotency-Key complete-test-001 was already used for a different order`; zamówienie 2 nadal `PENDING`.
3. Klucz `bad key` (ze spacją) → `400`. (Pustego nagłówka Swagger nie wyśle, bo pole jest wymagane; ten przypadek sprawdza test automatyczny.)
4. Jako Anna: `POST /orders/1/complete` z dowolnym kluczem → `404`.

### 3.3-9. Testy integracyjne (`test_basket.py`)

W drugim terminalu, w `ZTP/backend` (aplikacja może dalej działać):

```powershell
npm run test:basket
```

8 testów, wszystkie zaliczone. Pokaż `backend/test/basket.e2e.test.mjs`:

| Wymaganie z instrukcji | Test (linia) |
| --- | --- |
| rejestracja / logowanie | l. 110 |
| dodanie produktów do koszyka | l. 118 |
| checkout, utworzenie zamówienia | l. 134 |
| zakończenie zamówienia, status COMPLETED | l. 170 |
| działanie Idempotency-Key | l. 179 |
| blokada ponownego wykonania innym kluczem | l. 192 |
| poprawność klucza (brak 400, inny klucz 409, cudze zamówienie 404) | l. 202 |
| powiadomienia EMAIL i PUSH wysłane przez worker (MailHog, ntfy) | l. 214 |

Warto powiedzieć: „Każdy plik testów tworzy własną bazę `ztp_test_<UUID>` i ją usuwa, więc `appdb` się nie zmienia. Pomocnik `client()` zachowuje się jak przeglądarka: zapamiętuje ciasteczko i wysyła je dalej”.

Pełny zestaw: `npm test` (82 zaliczone, 2 testy sygnałów POSIX pomijane na Windows) i `npm run test:docker` (84 zaliczone w kontenerze).

## Gdyby coś nie działało

| Objaw | Co zrobić |
| --- | --- |
| `401 No active session` w `/cart-docs` | Zaloguj się na karcie 1 (`POST /auth/login`). Wszystkie karty muszą używać tego samego adresu `127.0.0.1` (ciasteczko z `localhost` to inne ciasteczko). |
| Powiadomienia zostają `PENDING` | Sprawdź, czy działa aplikacja z workerem (log `Notification worker started`) i kontenery MailHog i ntfy (`npm run db:up`). |
| Brak wiadomości na ntfy | Topic to `ztp-orders` (zmienna `ORDER_PUSH_TOPIC`). |
| Inne ID niż w instrukcji | Baza ma dane z wcześniejszych pokazów; podstawiaj ID z odpowiedzi. |
