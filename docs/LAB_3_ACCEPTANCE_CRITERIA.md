# Laboratorium 3: mapa wymagań, plików i funkcji

Dokument do prezentacji etapów 3.1–3.3 prowadzącej. Projekt używa NestJS/TypeORM zamiast FastAPI/SQLAlchemy. Odpowiednikiem operatora i roboczej grupy studentów z instrukcji jest użytkownik sklepu z koszykiem produktów. Każdy obszar jest osobnym feature’em w `backend/src/features/` zgodnie z vertical slicing: `identity` (użytkownicy i sesje), dalej `cart` (koszyk i checkout) oraz `orders` (zamówienia). Odpowiednikiem katalogów `model/`, `data/`, `service/` i `web/` z instrukcji są pliki w folderze feature’u: encje i DTO, repozytorium, serwis oraz kontroler z opisem OpenAPI.

## Etap 3.1

| Wymaganie | Gdzie pokazać | Konkretna funkcja / element |
| --- | --- | --- |
| Moduł `identity` w architekturze warstwowej | [identity.module.ts](../backend/src/features/identity/identity.module.ts), [app.module.ts](../backend/src/app.module.ts) | `IdentityModule` rejestruje encje `User` i `UserSession`, `UsersRepository` (dane), `IdentityService` (logika), `IdentityController` (HTTP) i `IdentityExceptionFilter`. Eksportuje `IdentityService` i `SessionAuthGuard` dla innych feature’ów. `AppModule` importuje go obok produktów i powiadomień. |
| Tabele `users` i `user_sessions` | [1790000006000-create-users.ts](../backend/src/infrastructure/database/migrations/1790000006000-create-users.ts), [user.entity.ts](../backend/src/features/identity/user.entity.ts), [user-session.entity.ts](../backend/src/features/identity/user-session.entity.ts) | `CreateUsers1790000006000.up()`: `users` (`email`, `password_hash`, `first_name`, `last_name`, `is_active`, `created_at`, unikalny indeks `lower(email)`) i `user_sessions` (`user_id` z `ON DELETE CASCADE`, unikalny `session_token`, `created_at`, `last_used_at`, typy `TIMESTAMPTZ`). |
| Rejestracja `POST /api/v1/auth/register` | [identity.controller.ts](../backend/src/features/identity/identity.controller.ts), [identity.service.ts](../backend/src/features/identity/identity.service.ts), [users.repository.ts](../backend/src/features/identity/users.repository.ts) | `IdentityController.register()` → `IdentityService.register()` → `UsersRepository.findByEmail()` i `create()`. Sukces: 201 z danymi użytkownika bez hasła (`UserResponseDto`). |
| Walidacja danych rejestracji | [identity.validators.ts](../backend/src/features/identity/identity.validators.ts), [register.dto.ts](../backend/src/features/identity/register.dto.ts) | `normalizeEmail()` (format, małe litery), `validatePasswordStrength()` (min. 8 znaków, wielka litera, cyfra, znak specjalny, wyrażenia regularne), `validatePasswordConfirmation()` (`password` = `confirmPassword`), `normalizeName()` (imię i nazwisko 2–50 liter). Naruszenie: 422. Istniejący e-mail (bez względu na wielkość liter): 409. Brak pola lub zły typ: 400. |
| Hashowanie PBKDF2 + salt | [password-hasher.ts](../backend/src/features/identity/password-hasher.ts) | `hashPassword()`: losowy salt 16 bajtów, `pbkdf2Sync(..., 100 000 iteracji, sha256)`, zapis `<salt>$<hash>`. `verifyPassword()` liczy hash ponownie z zapisanym saltem i porównuje `timingSafeEqual()` (odpowiednik `hmac.compare_digest`). |
| Logowanie `POST /api/v1/auth/login` z sesją i cookie | [identity.controller.ts](../backend/src/features/identity/identity.controller.ts), [identity.service.ts](../backend/src/features/identity/identity.service.ts), [auth-cookie.ts](../backend/src/features/identity/auth-cookie.ts) | `login()` w kontrolerze → `IdentityService.login()`: wyszukanie po e-mailu, `verifyPassword()`, sprawdzenie `isActive`, losowy token (32 bajty), `createSession()`. Kontroler ustawia cookie przez `setAuthCookie()`: `auth_token`, `HttpOnly`, `SameSite=Lax`, `Secure=false`, `Max-Age` = czas życia sesji. Złe dane: 401 (ten sam komunikat dla nieznanego e-maila i złego hasła), konto nieaktywne: 403. |
| Nadpisywanie poprzedniej sesji | [identity.service.ts](../backend/src/features/identity/identity.service.ts) | `login(payload, previousToken)`: jeśli przeglądarka wysyła jeszcze `auth_token`, ta sesja jest usuwana (`deleteSessionByToken()`) przed utworzeniem nowej. Przy logowaniu usuwane są też wygasłe sesje użytkownika (`deleteExpiredSessions()`). |
| Wygasanie i przedłużanie sesji (sliding session) | [identity.service.ts](../backend/src/features/identity/identity.service.ts), [session-auth.guard.ts](../backend/src/features/identity/session-auth.guard.ts), [environment.ts](../backend/src/config/environment.ts) | `IdentityService.authenticate()`: sesja nieużywana dłużej niż `SESSION_TTL_SECONDS` (domyślnie 1800 s) jest usuwana z bazy i zwraca 401 „Session expired”; poprawna sesja dostaje `last_used_at = now` (`touchSession()`). `SessionAuthGuard` po każdym poprawnym żądaniu ustawia cookie ponownie, więc odnawia się też `Max-Age` po stronie przeglądarki. |
| `GET /api/v1/auth/me` | [identity.controller.ts](../backend/src/features/identity/identity.controller.ts), [session-auth.guard.ts](../backend/src/features/identity/session-auth.guard.ts), [current-user.decorator.ts](../backend/src/features/identity/current-user.decorator.ts) | `@UseGuards(SessionAuthGuard)`: guard czyta cookie (`readAuthCookie()`), wywołuje `authenticate()` i zapisuje użytkownika w żądaniu; `me(@CurrentUser() user)` zwraca jego dane. Brak cookie, nieznany token lub wygasła sesja: 401. Ten sam guard posłuży do ochrony koszyka i zamówień. |
| `POST /api/v1/auth/logout` | [identity.controller.ts](../backend/src/features/identity/identity.controller.ts), [identity.service.ts](../backend/src/features/identity/identity.service.ts) | `logout()` → `IdentityService.logout()` usuwa sesję z bazy, `clearAuthCookie()` usuwa cookie w przeglądarce. Zawsze 204, także bez sesji. |
| Osobna dokumentacja `/identity-docs` | [openapi.service.ts](../backend/src/infrastructure/openapi/openapi.service.ts), [identity.openapi.ts](../backend/src/features/identity/identity.openapi.ts) | `OpenApiService.setup()` publikuje stronę `/identity-docs` tylko z `IdentityModule`. `ApiSession()` oznacza endpointy wymagające cookie (`ApiCookieAuth('auth_token')`, odpowiedź 401). |

Warto powiedzieć: „Przeglądarka przechowuje tylko losowy identyfikator sesji w ciasteczku `HttpOnly`, a cała sesja jest w tabeli `user_sessions`. Dzięki temu wylogowanie albo wygaśnięcie sesji działa od razu po stronie serwera, a JavaScript nie ma dostępu do tokenu”.

Przykładowe żądanie rejestracji (Swagger: http://127.0.0.1:8000/identity-docs):

```json
{
  "email": "jan.kowalski@example.com",
  "password": "StrongPass1!",
  "confirmPassword": "StrongPass1!",
  "firstName": "Jan",
  "lastName": "Kowalski"
}
```

Po `POST /auth/login` Swagger UI zapisuje cookie w przeglądarce, więc kolejne żądania (`/auth/me`) są już wykonywane jako zalogowany użytkownik. Do pokazania wygasania sesji można uruchomić aplikację z krótkim czasem życia, np. `$env:SESSION_TTL_SECONDS = '60'`. Pola w żądaniach i odpowiedziach są w camelCase (`firstName`, `confirmPassword`), tak jak w pozostałych API projektu.

## Etap 3.2

Koszyk i zamówienia to dwa feature’y: `cart` (koszyk i checkout) oraz `orders` (zamówienia i ich historia). Zamówienie jest modelem używanym przez oba, dlatego ma własny feature, który eksportuje `OrdersRepository`. Endpointy obu modułów są na wspólnej stronie dokumentacji `/cart-docs`.

| Wymaganie | Gdzie pokazać | Konkretna funkcja / element |
| --- | --- | --- |
| Moduł `cart` w architekturze warstwowej | [cart.module.ts](../backend/src/features/cart/cart.module.ts), [orders.module.ts](../backend/src/features/orders/orders.module.ts), [app.module.ts](../backend/src/app.module.ts) | `CartModule`: encje `Cart`, `CartItem`, `CartRepository`, `CartService`, `CheckoutHandler`, `CartController`, `CartExceptionFilter`. Importuje `IdentityModule` (guard sesji), `ProductsPersistenceModule` (stan magazynu), `ProductHistoryModule` i `OrdersModule`. `OrdersModule`: encje `Order`, `OrderItem`, `OrdersRepository`, `OrdersService`, `OrdersController`. |
| Tabele koszyka i zamówień | [1790000007000-create-carts-and-orders.ts](../backend/src/infrastructure/database/migrations/1790000007000-create-carts-and-orders.ts) | `carts` (jeden koszyk na użytkownika: `user_id UNIQUE`), `cart_items` (`UNIQUE (cart_id, product_id)`, `quantity > 0`), `orders` (`order_number UNIQUE`, `status` domyślnie `PENDING`, `items_count`, `total_amount NUMERIC(12,2)`), `order_items` (snapshot: `product_name`, `unit_price`, `quantity`, `line_total`; `product_id` z `ON DELETE SET NULL`). |
| Tylko zalogowany użytkownik, operacje na własnym koszyku | [cart.controller.ts](../backend/src/features/cart/cart.controller.ts), [orders.controller.ts](../backend/src/features/orders/orders.controller.ts), [session-auth.guard.ts](../backend/src/features/identity/session-auth.guard.ts) | `@UseGuards(SessionAuthGuard)` na obu kontrolerach; `@CurrentUser()` daje użytkownika z sesji, więc `userId` nie jest przekazywany w body. Brak sesji: 401. |
| `GET /api/v1/cart` | [cart.controller.ts](../backend/src/features/cart/cart.controller.ts), [cart.service.ts](../backend/src/features/cart/cart.service.ts), [cart.repository.ts](../backend/src/features/cart/cart.repository.ts), [cart-response.dto.ts](../backend/src/features/cart/cart-response.dto.ts) | `getCart()` → `CartService.getCart()` → `getOrCreateLocked()` (koszyk tworzony automatycznie przy pierwszym użyciu, `INSERT ... ON CONFLICT DO NOTHING`) i `findWithItems()`. `toCartResponse()` liczy `lineTotal` każdej pozycji, `itemsCount` (suma sztuk) i `totalAmount` w groszach, bez błędów zaokrągleń. |
| `POST /api/v1/cart/items` z ilością | [cart.service.ts](../backend/src/features/cart/cart.service.ts), [cart-item.dto.ts](../backend/src/features/cart/cart-item.dto.ts) | `addItem()` → `CartService.addItem()`: produkt już w koszyku dostaje dodane sztuki (`setItemQuantity()`), nowy jest dodawany (`addItem()`). Sukces: 201 z całym koszykiem. Nieistniejący produkt: 400. |
| `PATCH /api/v1/cart/items/{itemId}` | [cart.controller.ts](../backend/src/features/cart/cart.controller.ts), [cart.service.ts](../backend/src/features/cart/cart.service.ts) | `updateItem()` → `CartService.updateItem()` → `findItem(cartId, itemId)` i `setItemQuantity()`. Pozycja spoza koszyka użytkownika: 404. Sukces: 200 z koszykiem. |
| `DELETE /api/v1/cart/items/{itemId}` | Te same pliki | `removeItem()` → `CartService.removeItem()` → `deleteItem()`. Sukces: 204, pozycja spoza koszyka: 404. |
| Walidacja ilości i dostępności | [cart-item.dto.ts](../backend/src/features/cart/cart-item.dto.ts), [cart.service.ts](../backend/src/features/cart/cart.service.ts) | `@IsInt()` w DTO: ilość ułamkowa lub tekst → 400. `validateQuantity()`: ilość mniejsza niż 1 (zero, ujemna) → 422. `ensureInStock()`: suma sztuk w koszyku większa niż `products.quantity` → 422 z liczbą dostępnych sztuk. Operacje na koszyku blokują jego wiersz (`pessimistic_write`), więc dwa równoczesne dodania nie ominą limitu. |
| Checkout jako Command Pattern | [checkout.command.ts](../backend/src/features/cart/checkout.command.ts), [checkout.handler.ts](../backend/src/features/cart/checkout.handler.ts), [cart.controller.ts](../backend/src/features/cart/cart.controller.ts) | `POST /api/v1/cart/checkout`: kontroler tworzy `new CheckoutCommand(user.id)` i przekazuje do `CheckoutHandler.execute()`. Command przechowuje tylko dane, handler wykonuje kroki w jednej transakcji: `getNonEmptyCart()` → `lockAndCheckStock()` → `createOrder()` → `decreaseStock()` → `clear()`. Pusty koszyk lub brak towaru: 422 i nic nie zostaje zapisane. Sukces: 201 ze szczegółami zamówienia. |
| Zamówienie przypisane do użytkownika, status `PENDING` | [checkout.handler.ts](../backend/src/features/cart/checkout.handler.ts), [orders.repository.ts](../backend/src/features/orders/orders.repository.ts), [order.entity.ts](../backend/src/features/orders/order.entity.ts) | `createOrder()` → `OrdersRepository.create(manager, { userId, status: PENDING, itemsCount, totalAmount }, items)`. |
| Numer `ZAM-YYYYMMDD-000001` | [checkout.handler.ts](../backend/src/features/cart/checkout.handler.ts) | `generateOrderNumber(orderId)`: data w strefie Europe/Warsaw (luxon) i ID zamówienia dopełnione do 6 cyfr. Najpierw zapis z tymczasowym unikalnym numerem `TMP-<uuid>`, potem `setOrderNumber()` po poznaniu ID, w tej samej transakcji. |
| Snapshot produktów w pozycjach | [order-item.entity.ts](../backend/src/features/orders/order-item.entity.ts), [checkout.handler.ts](../backend/src/features/cart/checkout.handler.ts) | `createOrder()` kopiuje `productName`, `unitPrice`, `quantity` i `lineTotal` do `order_items`. Późniejsza zmiana ceny lub nazwy produktu nie zmienia zamówienia; usunięcie produktu ustawia tylko `product_id = NULL`. |
| Pomniejszenie stanu magazynowego | [checkout.handler.ts](../backend/src/features/cart/checkout.handler.ts), [products.repository.ts](../backend/src/features/products/products.repository.ts) | `lockAndCheckStock()` blokuje wiersze produktów (`findById(..., lock = true)`, kolejność rosnących ID, bez zakleszczeń) i sprawdza stan ponownie. `decreaseStock()` → `ProductsRepository.replace()` z `quantity - zamówione`, a `ProductHistoryService.append(UPDATE)` zapisuje zmianę w historii produktu w tej samej transakcji. |
| Wyczyszczenie koszyka | [cart.repository.ts](../backend/src/features/cart/cart.repository.ts) | `CartRepository.clear(manager, cartId)` usuwa pozycje w transakcji checkoutu; koszyk zostaje i jest pusty. |
| Historia zamówień `GET /api/v1/orders` | [orders.controller.ts](../backend/src/features/orders/orders.controller.ts), [orders.service.ts](../backend/src/features/orders/orders.service.ts), [orders.repository.ts](../backend/src/features/orders/orders.repository.ts) | `findAll()` → `OrdersService.findAll(userId)` → `findByUser()`: zamówienia użytkownika od najnowszego, z numerem, statusem, liczbą sztuk i sumą. |
| Szczegóły `GET /api/v1/orders/{id}` | Te same pliki, [order-response.dto.ts](../backend/src/features/orders/order-response.dto.ts) | `findById()` → `OrdersService.findById()` → `findByIdForUser(id, userId)`: pozycje z ceną jednostkową, ilością i wartością pozycji oraz suma zamówienia. Zamówienie innego użytkownika lub nieistniejące: 404, ID spoza zakresu: 400. |
| Osobna dokumentacja `/cart-docs` | [openapi.service.ts](../backend/src/infrastructure/openapi/openapi.service.ts), [cart.openapi.ts](../backend/src/features/cart/cart.openapi.ts), [orders.openapi.ts](../backend/src/features/orders/orders.openapi.ts) | `OpenApiService.setup()` publikuje `/cart-docs` z `CartModule` i `OrdersModule`; `ApiSession()` oznacza wymagane cookie. |

Warto powiedzieć: „Checkout to jedno żądanie HTTP, ale kilka kroków w jednej transakcji. Jeśli w trakcie okaże się, że któregoś produktu zabrakło, transakcja się wycofuje: nie powstaje zamówienie, stan magazynu się nie zmienia, a koszyk zostaje taki jak był”.

Przykładowy przebieg w Swagger UI: zaloguj się na http://127.0.0.1:8000/identity-docs (`POST /auth/login`), potem na http://127.0.0.1:8000/cart-docs:

```json
POST /api/v1/cart/items
{ "productId": 1, "quantity": 2 }
```

Następnie `POST /api/v1/cart/checkout` zwraca 201 z `"orderNumber": "ZAM-20261205-000001"`, `"status": "PENDING"` i pozycjami; `GET /api/v1/products/1` pokazuje stan magazynu mniejszy o 2, a `GET /api/v1/cart` pusty koszyk.

## Etap 3.3

| Wymaganie | Gdzie pokazać | Konkretna funkcja / element |
| --- | --- | --- |
| Statusy `PENDING`, `COMPLETED`, `CANCELLED` | [order-status.ts](../backend/src/features/orders/order-status.ts), [1790000007000-create-carts-and-orders.ts](../backend/src/infrastructure/database/migrations/1790000007000-create-carts-and-orders.ts) | Enum `OrderStatus`; kolumna `orders.status` z `CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED'))`, domyślnie `PENDING` (checkout z etapu 3.2). |
| State Machine i walidacja przejść | [order-state-machine.ts](../backend/src/features/orders/order-state-machine.ts) | `ALLOWED_ORDER_TRANSITIONS`: `PENDING → COMPLETED`, `PENDING → CANCELLED`; `COMPLETED` i `CANCELLED` to stany końcowe (puste zbiory). `assertTransition()` rzuca `OrderTransitionError` dla nieznanego statusu lub niedozwolonego przejścia → 422. |
| Rozwinięty Command Pattern | [complete-order.command.ts](../backend/src/features/orders/complete-order.command.ts), [complete-order.handler.ts](../backend/src/features/orders/complete-order.handler.ts), [orders.controller.ts](../backend/src/features/orders/orders.controller.ts) | `CompleteOrderCommand` (`commandName`, `userId`, `orderId`, `idempotencyKey`, `completedBy`, `source`, `notifyEmail`, `notifyPush`, `note`) zamiast długiej listy argumentów. Kontroler `complete()` tylko buduje command i wywołuje `CompleteOrderHandler.execute(command)`. Bez Command Busa: przy dwóch commandach (`CheckoutCommand`, `CompleteOrderCommand`) bezpośrednie wywołanie handlera jest czytelniejsze. |
| Lekki CQRS: odczyty w query service | [orders-query.service.ts](../backend/src/features/orders/orders-query.service.ts), [orders.controller.ts](../backend/src/features/orders/orders.controller.ts) | `OrdersService` z etapu 3.2 został przemianowany na `OrdersQueryService` (`findAll()`, `findById()`), który tylko odczytuje dane. `GET → OrdersQueryService → odczyt`, `POST → command → handler → zmiana stanu` (`CheckoutHandler`, `CompleteOrderHandler`). |
| `POST /api/v1/orders/{id}/complete` z `Idempotency-Key` | [orders.controller.ts](../backend/src/features/orders/orders.controller.ts), [idempotency-key.ts](../backend/src/features/orders/idempotency-key.ts), [orders.openapi.ts](../backend/src/features/orders/orders.openapi.ts) | Nagłówek wymagany: brak lub niepoprawny (spacje, ponad 255 znaków) → 400 (`parseRequiredIdempotencyKey()`). Sukces: 200 ze szczegółami zamówienia w statusie `COMPLETED`. Zamówienie innego użytkownika lub nieistniejące: 404. |
| Tabela `processed_commands` | [1790000008000-create-processed-commands.ts](../backend/src/infrastructure/database/migrations/1790000008000-create-processed-commands.ts), [processed-command.entity.ts](../backend/src/features/orders/processed-command.entity.ts), [processed-commands.repository.ts](../backend/src/features/orders/processed-commands.repository.ts) | Kolumny `command_name`, `idempotency_key`, `user_id`, `order_id`, `created_at` i `UNIQUE (command_name, idempotency_key)`. `ProcessedCommandsRepository.find()` i `add()`. |
| Przebieg zakończenia zamówienia | [complete-order.handler.ts](../backend/src/features/orders/complete-order.handler.ts), [orders.repository.ts](../backend/src/features/orders/orders.repository.ts) | `execute()` w jednej transakcji: 1) `processedCommands.find()` – już wykonany? → zwrot zamówienia; 2) `findByIdForUserLocked()` blokuje wiersz zamówienia; 3) ponowne sprawdzenie klucza (równoległe żądanie mogło skończyć w międzyczasie); 4) `assertTransition(status, COMPLETED)` i `setStatus()`; 5) `processedCommands.add()`; 6) `createOrderCompleted()` – powiadomienia. Błąd w dowolnym kroku wycofuje wszystkie. |
| Idempotencja: ten sam klucz nie wykonuje operacji drugi raz | [complete-order.handler.ts](../backend/src/features/orders/complete-order.handler.ts), [orders.controller.ts](../backend/src/features/orders/orders.controller.ts) | `replay()`: ten sam klucz dla tego samego zamówienia → 200 z aktualnym zamówieniem i nagłówkiem `Idempotent-Replayed: true`; status, `processed_commands` i powiadomienia się nie zmieniają. Ten sam klucz dla innego zamówienia lub innego użytkownika → 409. Wyścig dwóch żądań rozstrzyga ograniczenie `UNIQUE` (błąd 23505 → `replay()`). |
| Blokada ponownego zakończenia innym kluczem | [order-state-machine.ts](../backend/src/features/orders/order-state-machine.ts), [complete-order.handler.ts](../backend/src/features/orders/complete-order.handler.ts) | Nowy klucz dla zamówienia `COMPLETED`: `assertTransition(COMPLETED, COMPLETED)` → 422 „Order status cannot change from COMPLETED to COMPLETED”; nie powstają nowe powiadomienia. |
| Powiadomienia EMAIL i PUSH po zakończeniu | [order-notifications.service.ts](../backend/src/features/orders/order-notifications.service.ts), [notifications.service.ts](../backend/src/features/notifications/notifications.service.ts), [notifications.module.ts](../backend/src/features/notifications/notifications.module.ts) | `OrderNotificationsService.createOrderCompleted()` buduje treść (numer zamówienia, liczba sztuk, suma, status) i wywołuje `NotificationsService.create(..., manager)` dla EMAIL (adres użytkownika, `completedBy`) i PUSH (topic ntfy `ORDER_PUSH_TOPIC`, domyślnie `ztp-orders`). Termin: teraz + 1 s w UTC (`timezone: 'UTC'`). Powiadomienia zapisują się w transakcji zakończenia zamówienia; `NotificationsModule` eksportuje w tym celu `NotificationsService`. |
| Bez duplikatów powiadomień | [order-notifications.service.ts](../backend/src/features/orders/order-notifications.service.ts) | Poza idempotencją commandu każde powiadomienie ma stały klucz `order-<id>-completed-email` / `-push` (unikalna kolumna `notifications.idempotency_key` z lab 2), więc baza nie przyjmie drugiego powiadomienia dla tego samego zakończenia. |
| Przetwarzanie przez worker | [notification-worker.ts](../backend/src/features/notifications/notification-worker.ts) | Worker z lab 2 co `NOTIFICATION_WORKER_INTERVAL_MS` wykonuje `processReady()`: powiadomienia są `PENDING`, po sekundzie stają się zaległe i worker wysyła je do MailHog i ntfy (`SENT`). |
| Testy integracyjne (`test_basket.py`) | [basket.e2e.test.mjs](../backend/test/basket.e2e.test.mjs) | 8 testów na osobnej bazie `ztp_test_<UUID>`: rejestracja i logowanie (cookie, `/auth/me`, 401 bez sesji), koszyk (łączenie ilości, stan magazynu 422, ilość ułamkowa 400), checkout (numer `ZAM-…`, `PENDING`, snapshot, suma, stan magazynu, pusty koszyk, historia), zakończenie → `COMPLETED`, ten sam `Idempotency-Key` (200, `Idempotent-Replayed`, brak nowych powiadomień), inny klucz dla zakończonego (422), brak klucza (400), klucz innego zamówienia (409), cudze zamówienie (404), powiadomienia EMAIL i PUSH wysłane przez worker (status `SENT`, wiadomość w MailHog i na topicu ntfy). |

Warto powiedzieć: „Idempotencja działa na dwóch poziomach: tabela `processed_commands` z unikalną parą nazwa commandu i klucz blokuje ponowne wykonanie tej samej operacji, a State Machine blokuje zakończenie zamówienia, które już nie jest `PENDING`, nawet z nowym kluczem”.

Przykładowy przebieg w Swagger UI (http://127.0.0.1:8000/cart-docs, po zalogowaniu i checkoucie z etapu 3.2): `POST /api/v1/orders/1/complete` z nagłówkiem `Idempotency-Key: complete-test-001` → 200, `"status": "COMPLETED"`. To samo żądanie ponownie → 200 z `Idempotent-Replayed: true`. Z kluczem `complete-test-002` → 422. Wiadomości: MailHog http://localhost:8025, ntfy http://localhost:8088/ztp-orders.

## Uruchomienie aplikacji do prezentacji

PowerShell, początkowo katalog główny `ZTP`:

```powershell
cd backend
npm ci
npm run db:up
npm run start:dev
```

`npm run db:up` uruchamia PostgreSQL, MailHog, ntfy i Prometheusa. Migracje (w tym `users`, `user_sessions`, koszyk, zamówienia i `processed_commands`) wykonują się przy starcie aplikacji, a worker powiadomień zaczyna działać razem z nią.

| Adres | Zawartość |
| --- | --- |
| http://127.0.0.1:8000/docs | Pełna dokumentacja API |
| http://127.0.0.1:8000/identity-docs | Rejestracja, logowanie, `/auth/me`, wylogowanie |
| http://127.0.0.1:8000/cart-docs | Koszyk, checkout, historia i zakończenie zamówień |
| http://127.0.0.1:8000/products-docs | Produkty i stan magazynowy |
| http://127.0.0.1:8000/notifications-docs | Powiadomienia |
| http://localhost:8025 | MailHog: e-maile o zakończonych zamówieniach |
| http://localhost:8088/ztp-orders | ntfy: powiadomienia PUSH o zakończonych zamówieniach |

Swagger UI wysyła cookie `auth_token` automatycznie, więc po zalogowaniu na `/identity-docs` można od razu korzystać z `/cart-docs` w tej samej przeglądarce.

Podgląd tabel, z katalogu głównego `ZTP`:

```powershell
docker compose exec postgres psql -U appuser -d appdb -c "SELECT id, user_id, session_token, last_used_at FROM user_sessions;"
docker compose exec postgres psql -U appuser -d appdb -c "SELECT id, order_number, status, items_count, total_amount FROM orders ORDER BY id;"
docker compose exec postgres psql -U appuser -d appdb -c "SELECT * FROM processed_commands ORDER BY id;"
```

## Testy naszej aplikacji — skrypty package.json

Wszystkie poniższe komendy wykonuj w `ZTP/backend`, po `npm ci` i `npm run db:up`.

| Komenda | Zakres |
| --- | --- |
| `npm test` lub `npm run test:all` | Wszystkie testy NestJS: produkty, historia, lifecycle, powiadomienia i koszyk/zamówienia. |
| `npm run test:basket` | Testy integracyjne etapu 3.3 (odpowiednik `test_basket.py`): rejestracja i logowanie, koszyk, checkout, zakończenie zamówienia, `Idempotency-Key`, State Machine, powiadomienia EMAIL i PUSH wysłane przez worker. |
| `npm run test:notifications` | Testy powiadomień z lab 2. |
| `npm run test:products` | CRUD produktów, walidacje, Swagger i CORS. |
| `npm run test:history` | Historia zmian produktów i rollback. |
| `npm run test:lifecycle` | Zamykanie HTTP i puli bazy oraz sygnały systemowe. |
| `npm run test:docker` | Cały zestaw w kontenerze z Linuksem, w sieci `ztp_default`. |

Każdy plik testów tworzy własną bazę `ztp_test_<UUID>` i ją usuwa, więc `appdb` pozostaje bez zmian. W testach koszyka worker działa z interwałem 200 ms, a powiadomienia PUSH trafiają na osobny topic `ztp-basket-<losowy>`.
