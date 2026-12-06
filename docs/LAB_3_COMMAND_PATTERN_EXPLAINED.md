# Laboratorium 3: Command Pattern od żądania do bazy

Ściąga do rozmowy z prowadzącą: czym jest Command Pattern, gdzie jest w naszym kodzie (ścieżki względem `backend/src/features`, numery linii z wersji po etapie 3.3), co powiedzieć i jakie pytania mogą paść.

## 1. Idea

Command Pattern oddziela „co chcemy zrobić” od „jak to zrobić”:

- **Command**: obiekt z danymi opisującymi zamiar, bez logiki („zakończ zamówienie 1 użytkownika 7 z kluczem X”).
- **Handler**: wykonuje operację krok po kroku; ma jedną publiczną metodę `execute(command)`.
- **Wywołujący** (u nas kontroler): tłumaczy HTTP na command i oddaje go handlerowi. Nie zna kroków procesu.

Po co:

- **Rozdzielenie odpowiedzialności:** kontroler zajmuje się tylko HTTP (sesja, parametry, nagłówki, kod odpowiedzi), a cały proces biznesowy jest w jednej metodzie `execute()`.
- **Jeden obiekt zamiast długiej listy argumentów:** nowa opcja to nowe pole commandu, a sygnatura handlera się nie zmienia.
- **Jedno miejsce na transakcję i walidację całego procesu:** handler otwiera transakcję i wykonuje wszystkie kroki albo żaden.
- **Testowalność:** handler można wywołać bez HTTP, podając sam command.
- **Podstawa pod idempotencję i CQRS:** command ma nazwę (`commandName`), więc można zapisać, że został wykonany (`processed_commands`), a operacje zapisu (command → handler) są oddzielone od odczytów (query service).

W projekcie są dwa commandy, zgodnie z instrukcją: uproszczony w etapie 3.2 (checkout) i rozwinięty w etapie 3.3 (zakończenie zamówienia).

## 2. Przepływ 1: `POST /api/v1/cart/checkout` (etap 3.2, uproszczony command)

### Kontroler: `cart/cart.controller.ts:66-69`

```ts
@Post('checkout')
checkout(@CurrentUser() user: User): Promise<OrderResponseDto> {
  return this.checkoutHandler.execute(new CheckoutCommand(user.id));
}
```

Użytkownik pochodzi z sesji (`SessionAuthGuard` + `@CurrentUser()`), nigdy z body. Kontroler tylko tworzy command i woła handler.

### Command: `cart/checkout.command.ts`

```ts
export class CheckoutCommand {
  constructor(readonly userId: number) {}
}
```

Same dane. To forma uproszczona: technicznie mogłaby to być zwykła funkcja, ale checkout jest teraz nazwaną operacją biznesową.

### Handler: `cart/checkout.handler.ts:40` `execute()`

```ts
execute(command: CheckoutCommand): Promise<OrderResponseDto> {
  return this.carts.transaction(async (manager) => {
    const cart = await this.getNonEmptyCart(manager, command.userId);      // l. 56
    const lines = await this.lockAndCheckStock(manager, cart);             // l. 67
    const orderId = await this.createOrder(manager, command.userId, lines); // l. 79
    await this.decreaseStock(manager, lines);                              // l. 104
    await this.carts.clear(manager, cart.id);
    ...
    return toOrderResponse(order);
  });
}
```

Kroki procesu:

1. **Walidacja całego procesu** (`getNonEmptyCart`, l. 56): blokada koszyka; pusty koszyk daje 422.
2. **Blokady i ponowne sprawdzenie stanu** (`lockAndCheckStock`, l. 67): blokuje wiersze produktów w kolejności ID (bez zakleszczeń) i sprawdza stan magazynu jeszcze raz, bo mógł się zmienić od dodania do koszyka.
3. **Agregacja, zamówienie, numer, snapshot** (`createOrder`, l. 79):
   - wartość pozycji i suma liczone w groszach;
   - zamówienie użytkownika ze statusem `PENDING`;
   - numer tymczasowy `TMP-<uuid>` (l. 92), po zapisie zamieniany na `ZAM-RRRRMMDD-000001` (l. 99);
   - pozycje zamówienia zapisują snapshot: nazwę, cenę, ilość i wartość.
4. **Stan magazynu i historia** (`decreaseStock`, l. 104): zmniejsza ilość produktu i dopisuje wpis `UPDATE` w historii produktu (l. 112).
5. **Czyszczenie koszyka**: `clear()`.

Wszystko jest w jednej transakcji: błąd w dowolnym kroku cofa wszystkie zmiany.

Numer zamówienia: `cart/checkout.handler.ts:124`

```ts
export function generateOrderNumber(orderId: number, now = DateTime.now()): string {
  return `ZAM-${now.setZone('Europe/Warsaw').toFormat('yyyyLLdd')}-${String(orderId).padStart(6, '0')}`;
}
```

## 3. Przepływ 2: `POST /api/v1/orders/{id}/complete` (etap 3.3, rozwinięty command)

### Kontroler: `orders/orders.controller.ts:53-74`

```ts
@Post(':id/complete')
async complete(@CurrentUser() user: User, @Param('id', OrderIdPipe) id: number,
               @Headers('idempotency-key') idempotencyKeyHeader: string | undefined, ...) {
  const command = new CompleteOrderCommand(           // l. 62
    user.id, id, parseRequiredIdempotencyKey(idempotencyKeyHeader), user.email,
    'API', true, true, 'Completed by the customer.',
  );
  const result = await this.completeOrderHandler.execute(command);   // l. 72
  if (result.replayed) response.setHeader('Idempotent-Replayed', 'true');
  return result.order;
}
```

Dane commandu pochodzą z sesji (`user.id`, `user.email`), parametru ścieżki (`id`) i nagłówka (`Idempotency-Key`; brak lub zły format daje 400).

### Command: `orders/complete-order.command.ts`

```ts
export class CompleteOrderCommand {
  static readonly commandName = 'CompleteOrderCommand';
  constructor(
    readonly userId: number,
    readonly orderId: number,
    readonly idempotencyKey: string,
    readonly completedBy: string,        // e-mail dla powiadomienia EMAIL
    readonly source: 'API' = 'API',
    readonly notifyEmail = true,
    readonly notifyPush = true,
    readonly note?: string,
  ) {}
}
```

Tu widać sens wzorca: 8 parametrów i opcji w jednym obiekcie. Pola odpowiadają 1:1 przykładowi z instrukcji (`operator_id` → `userId`, `batch_id` → `orderId`). `commandName` jest zapisywane w `processed_commands`.

### Handler: `orders/complete-order.handler.ts:33` `execute()`

```ts
return await this.orders.transaction(async (manager) => {
  // 1. (l. 36) Już wykonany? Zwróć zamówienie bez ponownego wykonania.
  const processed = await this.processedCommands.find(command.commandName, command.idempotencyKey, manager);
  if (processed) return this.replay(processed, command);

  // 2. (l. 40) Zamówienie użytkownika, zablokowane: równoległe żądanie czeka.
  const order = await this.orders.findByIdForUserLocked(manager, command.orderId, command.userId);
  if (!order) throw new OrderNotFoundError(...);                       // 404

  // 3. (l. 44) Ponowne sprawdzenie klucza po uzyskaniu blokady.
  ...

  // 4. (l. 52) Maszyna stanów: tylko PENDING → COMPLETED.
  assertTransition(order.status, OrderStatus.COMPLETED);               // 422
  await this.orders.setStatus(manager, order.id, OrderStatus.COMPLETED);

  // 5. i 6. (l. 57) Zapis commandu i powiadomienia EMAIL + PUSH.
  await this.processedCommands.add(manager, { commandName, idempotencyKey, userId, orderId });
  await this.notifications.createOrderCompleted(manager, order, command);
  return { order: toOrderResponse(completed), replayed: false };
});
```

Command jest przekazywany dalej: `order-notifications.service.ts:26` `createOrderCompleted(manager, order, command)` czyta z niego `completedBy`, `notifyEmail`, `notifyPush` i `note`.

Powtórzenie: `complete-order.handler.ts:81` `replay()`

```ts
if (processed.orderId !== command.orderId || processed.userId !== command.userId) {
  throw new OrderIdempotencyConflictError(...);   // 409: klucz użyty dla innego zamówienia
}
return { order: toOrderResponse(order), replayed: true };   // 200 + Idempotent-Replayed: true
```

### Maszyna stanów: `orders/order-state-machine.ts:5-23`

```ts
export const ALLOWED_ORDER_TRANSITIONS = {
  [OrderStatus.PENDING]: new Set([OrderStatus.COMPLETED, OrderStatus.CANCELLED]),
  [OrderStatus.COMPLETED]: new Set(),
  [OrderStatus.CANCELLED]: new Set(),
};

export function assertTransition(current: OrderStatus, next: OrderStatus): void {
  ...
  if (!canTransition(current, next)) {
    throw new OrderTransitionError(`Order status cannot change from ${current} to ${next}`);   // 422
  }
}
```

### Odczyty, czyli strona Query w CQRS: `orders/orders-query.service.ts`

```ts
export class OrdersQueryService {
  async findAll(userId: number) { return (await this.orders.findByUser(userId)).map(toOrderListItem); }
  async findById(userId: number, orderId: number) { ... }   // cudze lub brak: 404
}
```

Kontroler zamówień: `GET /orders` (l. 41) i `GET /orders/{id}` (l. 47) idą do query service, a `POST /orders/{id}/complete` (l. 53) do handlera. Odczyty nigdy nie przechodzą przez commandy.

## 4. Co powiedzieć prowadzącej

„Command Pattern oddziela opis operacji od jej wykonania. Kontroler tylko tłumaczy HTTP na command, czyli obiekt z danymi: kto, które zamówienie, jaki klucz idempotencji, które powiadomienia. Handler w metodzie `execute()` wykonuje cały proces w jednej transakcji, więc albo wykonają się wszystkie kroki, albo żaden. Checkout ma command uproszczony, z samym `userId`, a zakończenie zamówienia command rozwinięty z ośmioma polami, który zastępuje długą listę argumentów. Nazwa commandu i klucz trafiają do `processed_commands`, co daje idempotencję. Do tego odczyty są wydzielone do `OrdersQueryService`, czyli lekki CQRS”.

## 5. Możliwe pytania i krótkie odpowiedzi

| Pytanie | Odpowiedź |
| --- | --- |
| Czym różni się command od DTO? | DTO opisuje kształt danych HTTP i jest walidowane w kontrolerze. Command opisuje zamiar operacji biznesowej i zawiera też dane spoza body: użytkownika z sesji i klucz z nagłówka. |
| Dlaczego nie zwykła metoda serwisu? | Przy checkoucie technicznie można, i instrukcja to przyznaje. Przy `complete` command zbiera 8 parametrów w jeden obiekt, ma nazwę używaną w idempotencji i jest przekazywany dalej, np. do serwisu powiadomień. |
| Gdzie jest Command Bus? | Nie ma go celowo. Instrukcja 3.3 mówi, że przy małej liczbie commandów nie jest potrzebny; wołamy handler bezpośrednio, co jest czytelniejsze. |
| Co jeśli przyjdą dwa żądania jednocześnie? | Handler blokuje wiersz zamówienia (`SELECT … FOR UPDATE`) i po uzyskaniu blokady jeszcze raz sprawdza klucz. Ostatecznie broni się też `UNIQUE (command_name, idempotency_key)` w bazie. |
| Jak handler wie, że command był już wykonany? | Szuka pary nazwa commandu + klucz w `processed_commands`. Jeśli jest dla tego samego zamówienia, zwraca 200 z `Idempotent-Replayed: true` bez wykonania; jeśli dla innego, zwraca 409. |
| A nowy klucz dla zakończonego zamówienia? | Klucz jest nowy, więc idempotencja go przepuszcza, ale maszyna stanów odrzuca przejście `COMPLETED → COMPLETED` (422). |
| Gdzie jest CQRS? | Zapisy: POST → command → handler (`CheckoutHandler`, `CompleteOrderHandler`). Odczyty: GET → `OrdersQueryService`, bez zmian w bazie. |
| Jak to przetestowano? | `npm run test:basket`, 8 testów integracyjnych: checkout, complete, ten sam i inny klucz, powiadomienia dostarczone do MailHog i ntfy. |
