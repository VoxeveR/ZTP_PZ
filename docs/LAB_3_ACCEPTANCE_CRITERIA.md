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
