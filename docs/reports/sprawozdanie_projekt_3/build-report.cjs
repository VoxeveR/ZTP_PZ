// Builds the lab 3 report from the evidence captured by capture-evidence.cjs. Styling and helpers follow
// docs/reports/sprawozdanie_projekt_2/build-report.cjs; the outline follows the lab 3 template
// (LABS/LAB3/imie_nazwisko_grupa_sprawozdanie_projekt_3.docx). Code excerpts are read from the source files.
// Usage, from the repo root: node docs/reports/sprawozdanie_projekt_3/build-report.cjs
const fs = require('node:fs');
const path = require('node:path');
const deps = path.join(process.env.TEMP, 'ztp-report-tools', 'node_modules');
const sharp = require(path.join(deps, 'sharp'));
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  HeadingLevel, AlignmentType, WidthType, Footer, PageNumber,
  ExternalHyperlink, BorderStyle, ShadingType, VerticalAlign,
} = require(path.join(deps, 'docx'));
const root = path.resolve(__dirname, '..', '..', '..');
const src = path.join(root, 'backend', 'src');
const assets = path.join(__dirname, 'assets');
const evidence = JSON.parse(fs.readFileSync(path.join(__dirname, 'evidence.json'), 'utf8'));
const cases = Object.fromEntries(evidence.cases.map((c) => [c.key, c]));
const serverLog = fs.readFileSync(path.join(__dirname, 'server-log.txt'), 'utf8').split('\n').filter(Boolean);
const navy = '17324D', teal = '007F87', gray = '536375', light = 'F0F5F8';
const children = [];
let figureNo = 0;

const textRun = (text, options = {}) => new TextRun({ text, ...options });
function p(text, options = {}) {
  const para = new Paragraph({ children: Array.isArray(text) ? text : [textRun(text)], spacing: { after: 115, line: 280 }, ...options });
  children.push(para);
  return para;
}
function h(text, level = 2, page = false) {
  return p(text, {
    heading: level === 1 ? HeadingLevel.HEADING_1 : level === 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
    pageBreakBefore: page, keepNext: true, spacing: { before: level === 1 ? 100 : 160, after: 150 },
  });
}
function code(text) {
  const lines = text.replace(/\s+$/, '').split('\n');
  lines.forEach((line, index) => p([textRun(line, { font: 'Consolas', size: 17, color: '20384D' })], {
    shading: { type: ShadingType.CLEAR, fill: light }, indent: { left: 130, right: 80 },
    spacing: { after: 0, before: 0, line: 215 }, keepNext: index < lines.length - 1,
  }));
  p('', { spacing: { after: 50, line: 100 } });
}
function table(headers, rows, widths) {
  const all = [headers, ...rows];
  children.push(new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths: widths,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'D5DFE5' }, bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D5DFE5' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'D5DFE5' }, right: { style: BorderStyle.SINGLE, size: 4, color: 'D5DFE5' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 3, color: 'D5DFE5' }, insideVertical: { style: BorderStyle.SINGLE, size: 3, color: 'D5DFE5' },
    },
    rows: all.map((row, i) => new TableRow({
      tableHeader: i === 0, cantSplit: true,
      children: row.map((cell, j) => new TableCell({
        width: widths ? { size: widths[j], type: WidthType.DXA } : undefined,
        verticalAlign: VerticalAlign.CENTER,
        margins: { top: 95, bottom: 95, left: 115, right: 115 },
        shading: { type: ShadingType.CLEAR, fill: i === 0 ? navy : (i % 2 === 0 ? 'F4F7F9' : 'FFFFFF') },
        children: [new Paragraph({ children: [textRun(String(cell), { size: 20, bold: i === 0, color: i === 0 ? 'FFFFFF' : '243B50' })], spacing: { after: 0, line: 245 } })],
      })),
    })),
  }));
  p('', { spacing: { after: 30, line: 100 } });
}
async function image(file, caption, maxHeight = 390, maxWidth = 640) {
  const data = fs.readFileSync(file);
  const meta = await sharp(data).metadata();
  const scale = Math.min(maxWidth / meta.width, maxHeight / meta.height);
  p([new ImageRun({
    data, type: 'png', transformation: { width: Math.round(meta.width * scale), height: Math.round(meta.height * scale) },
    altText: { title: caption, description: caption, name: path.basename(file) },
  })], { alignment: AlignmentType.CENTER, keepNext: true, spacing: { after: 65 } });
  p(`Rysunek ${++figureNo}. ${caption}`, {
    alignment: AlignmentType.CENTER, spacing: { after: 155, line: 240 },
    children: [textRun(`Rysunek ${figureNo}. ${caption}`, { size: 18, italics: true, color: gray })],
  });
}
const shot = (key, caption, maxHeight = 345) => image(path.join(assets, `${key}.png`), caption, maxHeight);
function bibliography(label, url) { p([textRun(`${label}: `), new ExternalHyperlink({ link: url, children: [textRun(url, { style: 'Hyperlink' })] })], { bullet: { level: 0 }, spacing: { after: 80, line: 260 } }); }

/** Lines of a source file from the first line containing `from` through the first following line containing `to`. */
function excerpt(file, from, to, { dedent = true } = {}) {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => l.includes(from));
  if (start < 0) throw new Error(`${file}: "${from}" not found`);
  const end = lines.findIndex((l, i) => i >= start && l.includes(to));
  if (end < 0) throw new Error(`${file}: "${to}" not found after "${from}"`);
  const picked = lines.slice(start, end + 1);
  if (!dedent) return picked.join('\n');
  const indent = Math.min(...picked.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return picked.map((l) => l.slice(indent)).join('\n');
}
/** The complete block (function, method or object literal) starting at the first line containing `from`. */
function block(file, from, { leading = 0 } = {}) {
  const lines = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r/g, '').split('\n');
  const start = lines.findIndex((l) => l.includes(from));
  if (start < 0) throw new Error(`${file}: "${from}" not found`);
  let depth = 0;
  let opened = false;
  let end = start;
  for (let i = start; i < lines.length; i++) {
    for (const ch of lines[i]) {
      if (ch === '{') { depth++; opened = true; }
      if (ch === '}') depth--;
    }
    if (opened && depth === 0) { end = i; break; }
  }
  const picked = lines.slice(start - leading, end + 1);
  const indent = Math.min(...picked.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return picked.map((l) => l.slice(indent)).join('\n');
}
const blocks = (file, ...froms) => froms.map((from) => block(file, from)).join('\n\n');
const fmtUtc = (iso) => iso.replace('T', ' ').replace(/\.\d+Z$/, ' UTC');
const logLine = (l) => l.replace(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})\.\d+Z/, '$2Z');

async function diagrams() {
  const box = (x, y, w, hgt, title, sub, fill = '#F0F5F8') => `
    <rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="12" fill="${fill}" stroke="#A1B5C3" stroke-width="2"/>
    <text x="${x + w / 2}" y="${y + hgt / 2 - (sub ? 6 : -8)}" text-anchor="middle" fill="#17324D" font-size="24" font-weight="bold">${title}</text>
    ${sub ? `<text x="${x + w / 2}" y="${y + hgt / 2 + 26}" text-anchor="middle" fill="#536375" font-size="19">${sub}</text>` : ''}`;
  const arrow = (x1, y1, x2, y2, label = '', dash = false, lx, ly) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const a1 = [x2 - 14 * Math.cos(angle - 0.45), y2 - 14 * Math.sin(angle - 0.45)];
    const a2 = [x2 - 14 * Math.cos(angle + 0.45), y2 - 14 * Math.sin(angle + 0.45)];
    return `<path d="M${x1} ${y1} L${x2} ${y2} M${a1[0]} ${a1[1]} L${x2} ${y2} L${a2[0]} ${a2[1]}" stroke="#007F87" stroke-width="3" fill="none" ${dash ? 'stroke-dasharray="10 8"' : ''}/>
      ${label ? `<text x="${lx ?? (x1 + x2) / 2 + 10}" y="${ly ?? (y1 + y2) / 2 - 8}" font-size="18" fill="#536375">${label}</text>` : ''}`;
  };
  const architecture = `<svg xmlns="http://www.w3.org/2000/svg" width="1460" height="800" viewBox="0 0 1460 800">
    <rect width="1460" height="800" fill="#FFFFFF"/><g font-family="Arial, sans-serif">
    ${box(30, 330, 270, 110, 'Klient / Swagger', 'cookie auth_token')}
    ${box(440, 60, 340, 120, 'identity', 'konta, logowanie, sesje', '#E2F2F1')}
    ${box(440, 330, 340, 120, 'cart', 'koszyk, CheckoutHandler', '#E2F2F1')}
    ${box(440, 600, 340, 120, 'orders', 'zapytania, CompleteOrderHandler', '#E2F2F1')}
    ${box(930, 330, 260, 120, 'products', 'stan magazynu, historia')}
    ${box(930, 600, 260, 120, 'notifications', 'EMAIL i PUSH, worker', '#FFF6E6')}
    ${box(1240, 600, 200, 120, 'MailHog, ntfy', 'dostarczenie')}
    ${arrow(300, 360, 440, 130)}${arrow(300, 385, 440, 390)}${arrow(300, 410, 440, 650)}
    <text x="262" y="300" font-size="18" fill="#536375">HTTP</text>
    ${arrow(560, 330, 560, 180, 'SessionAuthGuard (cart i orders)', true, 572, 262)}
    ${arrow(780, 360, 930, 360, 'stan, historia', false, 795, 345)}
    ${arrow(660, 450, 660, 600, 'OrdersRepository', false, 672, 530)}
    ${arrow(780, 660, 930, 660, 'powiadomienia', false, 795, 645)}
    ${arrow(1190, 660, 1240, 660)}
    <text x="30" y="775" font-size="20" fill="#536375">Linia przerywana: guard z modułu identity ustala użytkownika z sesji, zanim żądanie trafi do koszyka lub zamówień.</text>
    </g></svg>`;
  await sharp(Buffer.from(architecture)).png().toFile(path.join(assets, 'architecture.png'));

  const state = (x, y, label, fill) => `<rect x="${x}" y="${y}" width="270" height="90" rx="45" fill="${fill}" stroke="#7F96A8" stroke-width="2"/>
    <text x="${x + 135}" y="${y + 56}" text-anchor="middle" font-size="27" font-weight="bold" fill="#17324D">${label}</text>`;
  const machine = `<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="440" viewBox="0 0 1300 440">
    <rect width="1300" height="440" fill="#FFFFFF"/><g font-family="Arial, sans-serif">
    ${state(80, 175, 'PENDING', '#FFF6E6')}
    ${state(900, 60, 'COMPLETED', '#E2F2F1')}${state(900, 290, 'CANCELLED', '#ECEFF3')}
    ${arrow(350, 200, 900, 105)}${arrow(350, 240, 900, 335)}
    <text transform="translate(625 130) rotate(-10)" text-anchor="middle" font-size="20" fill="#536375">POST /orders/{id}/complete</text>
    <text transform="translate(625 330) rotate(10)" text-anchor="middle" font-size="20" fill="#536375">anulowanie (endpoint w Projekcie 4)</text>
    <path d="M30 220 H80" stroke="#17324D" stroke-width="3"/><circle cx="24" cy="220" r="9" fill="#17324D"/>
    <text x="80" y="305" font-size="20" fill="#536375">Stan początkowy po checkoutcie</text>
    <text x="1280" y="425" text-anchor="end" font-size="20" fill="#536375">COMPLETED i CANCELLED - stany końcowe, bez przejść</text>
    </g></svg>`;
  await sharp(Buffer.from(machine)).png().toFile(path.join(assets, 'state-machine.png'));
}

(async () => {
  await diagrams();
  const n = (key) => cases[key].responseBody;
  const order = n('15-checkout-201');
  const cookie = evidence.cookieA;
  const captureDate = new Date(evidence.capturedAt).toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', year: 'numeric' });
  const userHash = evidence.db.users[0].password_hash;
  const testLines = evidence.basketTests;
  const logPick = serverLog.filter((l) => /IdentityService|CheckoutHandler|CompleteOrderHandler|Processed \d+ due/.test(l));

  // Title page: label, project, title, a short accent rule, then the author directly under the title (no table).
  const centered = (runs, spacing) => p('', { alignment: AlignmentType.CENTER, spacing, children: runs });
  centered([textRun('SPRAWOZDANIE', { bold: true, size: 26, color: teal, characterSpacing: 80 })], { before: 2300, after: 320 });
  centered([textRun('Projekt 3', { bold: true, size: 64, color: navy })], { after: 360 });
  centered([textRun('Koszyk zakupów', { bold: true, size: 38, color: navy }), new TextRun({ break: 1 }),
    textRun('z kontami użytkowników i zamówieniami', { bold: true, size: 38, color: navy })], { after: 560, line: 340 });
  p('', { alignment: AlignmentType.CENTER, indent: { left: 3950, right: 3950 }, spacing: { after: 620 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 14, color: teal, space: 1 } } });
  centered([textRun('Piotr Ziętek', { bold: true, size: 34, color: navy })], { after: 160 });
  centered([textRun('Nr albumu 148585', { size: 24, color: gray }), textRun('   •   ', { size: 24, color: teal }),
    textRun('Grupa SiRR', { size: 24, color: gray })], { after: 4300 });
  centered([textRun('Etapy 3.1-3.3: sesje i cookie, PBKDF2, koszyk, checkout, Command Pattern,', { size: 21, color: gray }),
    new TextRun({ break: 1 }), textRun('CQRS, maszyna stanów, idempotencja i powiadomienia', { size: 21, color: gray })], { after: 160, line: 270 });
  centered([textRun('NestJS • TypeScript • PostgreSQL • MailHog • ntfy', { size: 21, color: gray })], { after: 160 });
  centered([textRun(captureDate, { size: 21, color: gray })], {});

  // 1. Wstęp.
  h('1. Wstęp', 1, true);
  p('Celem projektu jest rozbudowa sklepu z Projektów 1 i 2 o konta użytkowników, koszyk zakupów i zamówienia. Użytkownik rejestruje się i loguje, a serwer rozpoznaje go w kolejnych żądaniach po ciasteczku sesyjnym. Zalogowany użytkownik buduje koszyk z produktów, zatwierdza go (checkout) i otrzymuje zamówienie z numerem. Zakończenie zamówienia zmienia jego status, jest odporne na ponowienie żądania i wysyła powiadomienia EMAIL i PUSH przez moduł z Projektu 2.');
  p('Implementacja korzysta z NestJS, TypeScript i TypeORM. Przykłady laboratoryjne prowadzącej są napisane w FastAPI i dotyczą przypisywania studentów do grup; projekt realizuje te same wymagania dla sklepu: operator to użytkownik, robocza grupa to koszyk, a zatwierdzone przypisanie to zamówienie. Pliki Docker prowadzącej z tego laboratorium są takie same jak w Projekcie 2, więc projekt korzysta z istniejącego docker-compose.yml (PostgreSQL, MailHog, ntfy).');
  p(`Działanie zweryfikowano automatycznie i ręcznie. 84 testy NestJS przeszły w kontenerze, w tym 8 nowych testów integracyjnych procesu zakupu (punkt 5). 51 manualnych scenariuszy wykonanych w Swagger UI (docs/LAB_3_MANUAL_TESTS.md) zakończyło się wynikiem pozytywnym. Zrzuty ekranu pochodzą z jednego przebiegu z ${captureDate}: aplikacja działała na osobnej, tymczasowej bazie (${evidence.database}) z workerem powiadomień co 5 s, a przeglądarka wykonywała kolejne operacje w Swagger UI. Ilustracje łączą nagłówek operacji z wykonaną odpowiedzią; treści odpowiedzi nie zmieniano.`);

  // 2. Moduły.
  h('2. Opis dodanych do struktury projektu modułów - moduł identity oraz cart', 1, true);
  p('Projekt jest zorganizowany według vertical slicing: każda funkcjonalność ma własny katalog w backend/src/features z kompletem warstw (encje i DTO, repozytorium, serwis lub handlery, kontroler i opis OpenAPI). Odpowiednikami katalogów model/, data/, service/ i web/ z instrukcji są pliki w katalogu feature’u. Projekt 3 dodaje trzy takie katalogi.');
  table(['Moduł', 'Zawartość', 'Endpointy (prefiks /api/v1)'], [
    ['identity', 'Encje User i UserSession, UsersRepository, IdentityService, hashowanie PBKDF2, walidatory, obsługa ciasteczka, SessionAuthGuard i dekorator @CurrentUser(), filtr błędów.', 'POST /auth/register, POST /auth/login, GET /auth/me, POST /auth/logout'],
    ['cart', 'Encje Cart i CartItem, CartRepository, CartService (zawartość koszyka), CheckoutCommand i CheckoutHandler (zatwierdzenie), filtr błędów.', 'GET /cart, POST /cart/items, PATCH i DELETE /cart/items/{itemId}, POST /cart/checkout'],
    ['orders', 'Encje Order, OrderItem i ProcessedCommand, repozytoria, OrdersQueryService (odczyt), CompleteOrderCommand i CompleteOrderHandler, maszyna stanów, OrderNotificationsService.', 'GET /orders, GET /orders/{id}, POST /orders/{id}/complete'],
  ], [1500, 4900, 2900]);
  p('Zamówienie jest modelem używanym przez dwa obszary: checkout je tworzy, a historia i zakończenie zamówień je odczytują i zmieniają. Zgodnie z przyjętą w projekcie zasadą model współdzielony ma własny feature (orders), który udostępnia OrdersRepository modułowi cart. Instrukcja wymaga osobnej dokumentacji dla identity i dla koszyka: strona /identity-docs pokazuje endpointy identity, a /cart-docs endpointy koszyka i zamówień.');
  table(['Migracja', 'Tabele'], [
    ['1790000006000-create-users', 'users (unikalny e-mail bez względu na wielkość liter), user_sessions (token sesji, created_at, last_used_at)'],
    ['1790000007000-create-carts-and-orders', 'carts (jeden na użytkownika), cart_items (UNIQUE koszyk + produkt, ilość > 0), orders (numer, status, liczba sztuk, suma), order_items (snapshot produktu)'],
    ['1790000008000-create-processed-commands', 'processed_commands (UNIQUE nazwa commandu + Idempotency-Key, użytkownik, zamówienie)'],
  ], [3600, 5700]);
  await shot('docs-identity', 'Podstrona /identity-docs - rejestracja, logowanie, aktualny użytkownik i wylogowanie.', 300);
  await shot('docs-cart', 'Podstrona /cart-docs - koszyk, checkout, historia i zakończenie zamówień. Kłódka oznacza wymagane ciasteczko sesji.', 420);

  h('2.1. Główne założenia projektu oraz zależności między modułami', 2, true);
  await image(path.join(assets, 'architecture.png'), 'Moduły Projektu 3 i ich zależności.', 380);
  table(['Zależność', 'Na czym polega'], [
    ['cart, orders → identity', 'Kontrolery koszyka i zamówień mają @UseGuards(SessionAuthGuard). Guard odczytuje ciasteczko auth_token, ustala użytkownika i przedłuża sesję. Identyfikator użytkownika nigdy nie pochodzi z body żądania, więc nikt nie zmieni cudzego koszyka.'],
    ['cart → products', 'Dodanie do koszyka sprawdza stan magazynowy; checkout blokuje wiersze produktów, zmniejsza ich ilość i zapisuje zmianę w historii produktu (moduł z Projektu 1).'],
    ['cart → orders', 'CheckoutHandler tworzy zamówienie i jego pozycje przez OrdersRepository w tej samej transakcji, w której czyści koszyk.'],
    ['orders → notifications', 'CompleteOrderHandler tworzy powiadomienia EMAIL i PUSH przez NotificationsService z Projektu 2; worker z Projektu 2 je wysyła.'],
    ['identity', 'Nie zależy od pozostałych modułów; udostępnia im IdentityService i SessionAuthGuard.'],
  ], [2500, 6800]);
  p('Wszystkie operacje zmieniające kilka tabel są wykonywane w jednej transakcji bazy danych. Błąd w dowolnym kroku checkoutu lub zakończenia zamówienia wycofuje wszystkie zmiany: nie powstaje zamówienie bez pozycji, stan magazynu nie maleje bez zamówienia, a powiadomienia nie powstają bez zmiany statusu. Błędy domenowe rzucane przez serwisy są tłumaczone na kody HTTP przez filtr każdego modułu: walidacja 422, konflikt 409, brak powiązanego obiektu 400, brak zasobu 404, brak sesji 401.');

  // 3. Model użytkownika i sesji.
  h('3. Model użytkownika i sesji', 1, true);
  p('Użytkownik jest zapisany w tabeli users (e-mail, hash hasła, imię, nazwisko, flaga is_active), a każda aktywna sesja w tabeli user_sessions (użytkownik, losowy token, czas utworzenia i ostatniego użycia). Usunięcie użytkownika usuwa jego sesje (ON DELETE CASCADE).');
  p('Rejestracja sprawdza dane po stronie serwera: format e-maila, siłę hasła (co najmniej 8 znaków, wielka litera, cyfra i znak specjalny, sprawdzane wyrażeniami regularnymi), zgodność hasła z potwierdzeniem oraz długość imienia i nazwiska (2-50 liter). Naruszenie reguły daje 422, a istniejący e-mail 409; e-mail jest porównywany bez względu na wielkość liter, również przez unikalny indeks w bazie.');
  await shot('01-register-201', 'POST /auth/register - HTTP 201, odpowiedź nie zawiera hasła ani hasha.', 300);
  await shot('02-register-weak-422', 'POST /auth/register - HTTP 422, hasło bez wielkiej litery.', 210);
  await shot('03-register-duplicate-409', 'POST /auth/register - HTTP 409, ten sam e-mail zapisany innymi wielkimi literami.', 210);

  h('3.1. Hashowanie hasła i zastosowany algorytm', 2, true);
  p('Hasło nigdy nie jest zapisywane w jawnej postaci. Zwykły skrót SHA-256 jest zbyt szybki: karty graficzne liczą miliardy skrótów na sekundę, a dla popularnych haseł istnieją gotowe tablice skrótów (rainbow tables). Dlatego zastosowano funkcję wyprowadzania klucza PBKDF2 (RFC 8018), dostępną w module crypto Node.js bez dodatkowych bibliotek [1][2]:');
  code(excerpt('backend/src/features/identity/password-hasher.ts', 'export const PBKDF2_ITERATIONS', 'return expectedBuffer.length'));
  table(['Element', 'Znaczenie'], [
    ['HMAC-SHA256, 100 000 iteracji', 'Każde sprawdzenie hasła wymaga 100 000 obliczeń HMAC, co wielokrotnie podnosi koszt ataku brute-force, a dla serwera jest pomijalne przy logowaniu.'],
    ['Losowy salt (16 bajtów)', 'Generowany osobno dla każdego hasła. Dwa identyczne hasła mają różne hashe, a gotowe tablice skrótów stają się bezużyteczne.'],
    ['Zapis salt$hash', 'Salt nie jest tajny, ale jest potrzebny do ponownego obliczenia hasha przy logowaniu, dlatego jest zapisany obok wyniku.'],
    ['timingSafeEqual()', 'Porównanie w stałym czasie: czas odpowiedzi nie zdradza, ile początkowych bajtów hasha się zgadza.'],
  ], [3000, 6300]);
  p(`Przykład z przebiegu: hash użytkownika jan.kowalski@example.com w bazie ma postać ${userHash.slice(0, 12)}…$${userHash.split('$')[1].slice(0, 12)}… (32 znaki hex saltu i 64 znaki hex klucza). Drugi użytkownik ma inny salt.`);

  h('3.2. Obsługa ciasteczka', 2, true);
  p('Po poprawnym POST /auth/login serwer tworzy wiersz w user_sessions z losowym tokenem (32 bajty) i ustawia go w ciasteczku auth_token. Przeglądarka dołącza ciasteczko do kolejnych żądań, więc Swagger UI po zalogowaniu wykonuje operacje koszyka jako ten użytkownik. Logowanie z błędnym hasłem lub nieznanym e-mailem daje 401 z tym samym komunikatem, aby nie zdradzać, które konta istnieją; konto nieaktywne daje 403.');
  table(['Atrybut', 'Wartość', 'Znaczenie'], [
    ['HttpOnly', String(cookie.httpOnly), 'Ciasteczko jest niedostępne dla JavaScriptu (ochrona przed kradzieżą tokenu przez XSS).'],
    ['SameSite', cookie.sameSite, 'Ciasteczko nie jest wysyłane w żądaniach cross-site inicjowanych przez inne strony (ochrona przed CSRF).'],
    ['Secure', String(cookie.secure), 'Wyłączone, bo aplikacja działa lokalnie po HTTP; w produkcji powinno być włączone.'],
    ['Max-Age', '1800 s', 'Czas życia ciasteczka równy czasowi bezczynności sesji (SESSION_TTL_SECONDS).'],
    ['Path', cookie.path, 'Ciasteczko obowiązuje dla całego API.'],
  ], [1700, 1500, 6100]);
  p('Swagger UI nie pokazuje nagłówka Set-Cookie (przeglądarka nie udostępnia go skryptom), dlatego ciasteczko odczytano z magazynu ciasteczek przeglądarki, w której wykonano logowanie. Działanie sesji potwierdza kolejne żądanie GET /auth/me, które bez body i nagłówków zwraca zalogowanego użytkownika.');
  await shot('04-login-200', 'POST /auth/login - HTTP 200, sesja utworzona.', 300);
  await shot('05-cookie', 'Ciasteczko auth_token zapisane w przeglądarce po zalogowaniu.', 110);
  await shot('06-me-200', 'GET /auth/me - HTTP 200, użytkownik rozpoznany po ciasteczku.', 260);
  p('Wylogowanie usuwa sesję z bazy i ciasteczko z przeglądarki (Set-Cookie z datą wygaśnięcia w przeszłości). Kolejne GET /auth/me kończy się 401.');
  await shot('09-logout-204', 'POST /auth/logout - HTTP 204.', 170);
  await shot('10-me-401', 'GET /auth/me po wylogowaniu - HTTP 401, brak aktywnej sesji.', 200);

  h('3.3. Nadpisywanie, wygasanie i przedłużanie sesji', 2, true);
  p('Nadpisywanie sesji. Jeśli przeglądarka wysyła jeszcze ciasteczko poprzedniej sesji, POST /auth/login najpierw usuwa tę sesję z bazy, a dopiero potem tworzy nową. W jednej przeglądarce istnieje więc najwyżej jedna sesja, a baza nie gromadzi porzuconych rekordów. Na zrzucie zalogowany użytkownik A zalogował się jako B: w tabeli została tylko sesja B.');
  await shot('07-login-b-override', 'POST /auth/login jako użytkownik B w przeglądarce zalogowanej jako A - HTTP 200.', 260);
  await shot('08-sessions', 'Tabela user_sessions przed i po ponownym logowaniu: sesja A (id 1) została usunięta.', 140);
  p('Wygasanie i przedłużanie (sliding session). Sesja wygasa po SESSION_TTL_SECONDS (domyślnie 1800 s) bez aktywności, a nie po stałym czasie od logowania. Kontrola działa po obu stronach. Po stronie serwera odpowiada za nią metoda authenticate(), wywoływana przez SessionAuthGuard przy każdym chronionym żądaniu:');
  code(block('backend/src/features/identity/identity.service.ts', 'async authenticate(sessionToken'));
  table(['Strona', 'Mechanizm'], [
    ['Serwer', 'IdentityService.authenticate() porównuje last_used_at z bieżącym czasem. Sesja nieużywana dłużej niż limit jest usuwana z bazy i żądanie kończy się 401 „Session expired”. Poprawna sesja dostaje last_used_at = teraz, co przesuwa termin wygaśnięcia. Przy logowaniu usuwane są też stare, wygasłe sesje tego użytkownika.'],
    ['Przeglądarka', 'SessionAuthGuard po każdym poprawnym żądaniu ustawia ciasteczko ponownie z pełnym Max-Age, więc odnawia się również jego czas życia. Gdy użytkownik jest nieaktywny dłużej niż limit, przeglądarka sama usuwa ciasteczko.'],
  ], [1700, 7600]);
  p(`Na zrzucie z tabelą sesji widać też przedłużenie: sesja A utworzona o ${evidence.db.sessionsAfterMe[0].created_at.slice(11, 19)} UTC ma last_used_at przesunięte na ${evidence.db.sessionsAfterMe[0].last_used_at.slice(11, 19)} po żądaniu GET /auth/me. Wygasanie sprawdzono w scenariuszach manualnych TC-3.1-17 i TC-3.1-18 na instancji z SESSION_TTL_SECONDS=30: po 37 s bezczynności GET /auth/me zwrócił 401, a żądania co 20 s utrzymały sesję przez ponad minutę. Odpowiedź „Session expired” serwer zwraca klientowi, który zachował ciasteczko dłużej niż trwa sesja.`);

  // 4. Koszyk.
  h('4. Koszyk produktów', 1, true);
  p('Koszyk jest tworzony automatycznie przy pierwszym użyciu (jeden na użytkownika). Pozycja koszyka wskazuje produkt i liczbę sztuk; cena i stan magazynu są zawsze aktualne, bo pochodzą z produktu. Odpowiedź koszyka zawiera dla każdej pozycji cenę jednostkową, liczbę sztuk, dostępny stan i wartość pozycji, a dla całego koszyka liczbę sztuk i sumę. Kwoty są liczone w groszach, aby uniknąć błędów zaokrągleń liczb zmiennoprzecinkowych.');
  table(['Reguła', 'Wynik'], [
    ['Ten sam produkt dodany ponownie', 'Sztuki są dodawane do istniejącej pozycji (jedna pozycja na produkt, UNIQUE w bazie).'],
    ['Suma sztuk większa niż stan magazynu', '422 z liczbą dostępnych sztuk i sztuk już w koszyku.'],
    ['Ilość ułamkowa lub tekst', '400 - walidacja DTO (@IsInt).'],
    ['Ilość 0 lub ujemna', '422 - reguła biznesowa; do usunięcia pozycji służy DELETE.'],
    ['Nieistniejący produkt', '400 - brak powiązanego obiektu.'],
    ['Pozycja z cudzego koszyka', '404 - pozycja jest szukana tylko w koszyku zalogowanego użytkownika.'],
  ], [3600, 5700]);
  p('Każda zmiana koszyka blokuje jego wiersz w bazie do końca transakcji, dlatego dwa równoczesne dodania tego samego produktu nie przekroczą stanu magazynu.');
  await shot('11-cart-add-again-201', 'POST /cart/items - HTTP 201, drugie dodanie 2 sztuk Mouse1 zwiększa ilość pozycji do 4.', 360);
  await shot('12-cart-over-422', 'POST /cart/items - HTTP 422, łącznie 6 sztuk przy stanie 5.', 210);
  await shot('13-cart-float-400', 'POST /cart/items - HTTP 400, ilość 1.5 nie jest liczbą całkowitą.', 210);
  await shot('14-cart-patch-200', 'PATCH /cart/items/{itemId} - HTTP 200, zmiana ilości Pad1 na 3 i przeliczona suma koszyka.', 420);

  h('4.1. Zatwierdzenie koszyka (checkout)', 2, true);
  p('POST /cart/checkout zamienia koszyk w zamówienie. Jedno żądanie HTTP uruchamia kilka kroków w jednej transakcji; jeśli którykolwiek się nie powiedzie, nic nie zostaje zapisane, a koszyk pozostaje bez zmian. Metoda execute() handlera opisuje te kroki:');
  code(block('backend/src/features/cart/checkout.handler.ts', 'execute(command: CheckoutCommand)'));
  table(['Krok', 'Realizacja'], [
    ['Walidacja całego procesu', 'getNonEmptyCart() blokuje koszyk; pusty koszyk kończy się 422. lockAndCheckStock() blokuje wiersze produktów w kolejności ID (bez zakleszczeń) i sprawdza stan ponownie, bo mógł się zmienić od dodania do koszyka.'],
    ['Agregacja danych', 'Wartość każdej pozycji = cena × ilość, suma zamówienia = suma pozycji, liczba sztuk = suma ilości; wszystko w groszach. Zamówienie zapisuje sumę i liczbę sztuk, aby historia nie wymagała przeliczania.'],
    ['Rekord zamówienia', 'createOrder() zapisuje zamówienie zalogowanego użytkownika ze statusem PENDING i jego pozycje.'],
    ['Numer zamówienia', 'Numer wymaga ID, które powstaje dopiero przy zapisie. Zamówienie dostaje najpierw tymczasowy unikalny numer TMP-<uuid>, a potem, w tej samej transakcji, numer ZAM-RRRRMMDD-NNNNNN: data w strefie Europe/Warsaw i ID dopełnione zerami do 6 cyfr.'],
    ['Snapshot produktów', 'Pozycja zamówienia kopiuje nazwę, cenę jednostkową, ilość i wartość. Późniejsza zmiana ceny produktu nie zmienia zamówienia (scenariusz TC-3.2-18).'],
    ['Stan magazynu', 'decreaseStock() zmniejsza ilość produktu i dopisuje wpis UPDATE do historii produktu.'],
    ['Czyszczenie koszyka', 'clear() usuwa pozycje koszyka; sam koszyk zostaje i jest gotowy do kolejnych zakupów.'],
  ], [2500, 6800]);
  code(excerpt('backend/src/features/cart/checkout.handler.ts', 'export function generateOrderNumber', '}'));
  p(`W przebiegu checkout koszyka z 4 sztukami Mouse1 (49.99) i 3 sztukami Pad1 (19.99) utworzył zamówienie ${order.orderNumber} na ${order.itemsCount} sztuk i ${order.totalAmount} zł. Po nim koszyk był pusty, a stan Mouse1 spadł z 5 do ${n('17-product-after').quantity}. Ponowny checkout pustego koszyka zakończył się 422.`);
  await shot('15-checkout-201', 'POST /cart/checkout - HTTP 201, zamówienie PENDING z numerem i snapshotem pozycji.', 470);
  await shot('16-cart-empty', 'GET /cart po checkoutcie - koszyk pusty.', 230);
  await shot('17-product-after', 'GET /products/{id} - stan magazynu Mouse1 po zamówieniu 4 sztuk.', 260);
  p('Historia zamówień: GET /orders zwraca zamówienia użytkownika od najnowszego (numer, status, liczba sztuk, suma), a GET /orders/{id} szczegóły z pozycjami. Zamówienie innego użytkownika jest raportowane jako nieistniejące (404).');
  await shot('19-orders-list', 'GET /orders - historia zamówień zalogowanego użytkownika.', 250);

  h('4.2. Command Pattern', 2, true);
  p('Command Pattern oddziela opis operacji (co ma zostać zrobione) od kodu, który ją wykonuje [3]. Command jest prostym obiektem z danymi, a handler realizuje kolejne kroki procesu. Kontroler tylko buduje command i przekazuje go do handlera, więc obsługa HTTP nie miesza się z logiką biznesową, a przebieg procesu jest czytelny w jednej metodzie execute().');
  table(['Command', 'Dane', 'Handler'], [
    ['CheckoutCommand', 'userId', 'CheckoutHandler.execute() - checkout opisany w punkcie 4.1.'],
    ['CompleteOrderCommand', 'commandName, userId, orderId, idempotencyKey, completedBy, source, notifyEmail, notifyPush, note', 'CompleteOrderHandler.execute() - zakończenie zamówienia opisane w punkcie 4.3.'],
  ], [2400, 3600, 3300]);
  p('Pierwszy command jest uproszczony: technicznie mógłby być zwykłym argumentem funkcji. Drugi pokazuje korzyść wzorca: operacja potrzebuje wielu parametrów i opcji, a zamiast długiej listy argumentów przekazywany jest jeden obiekt. Nowa opcja to nowe pole commandu, bez zmiany sygnatury handlera.');
  code(block('backend/src/features/orders/complete-order.command.ts', 'export class CompleteOrderCommand'));
  p('Projekt nie używa Command Busa (warstwy, która sama dobiera handler do commandu). Przy dwóch commandach bezpośrednie wywołanie handlera jest prostsze i czytelniejsze.');

  h('4.3. CQRS, maszyna stanów, idempotencja i powiadomienia', 2, true);
  p('CQRS (Command Query Responsibility Segregation) rozdziela operacje odczytu od operacji zmieniających stan systemu [4]. W projekcie zastosowano lekką wersję tego podejścia, zgodną z zasadą pojedynczej odpowiedzialności:');
  table(['Strona', 'Elementy', 'Przepływ'], [
    ['Query', 'OrdersQueryService: findAll(), findById()', 'GET /orders, GET /orders/{id} → query service → odczyt, bez zmian w bazie.'],
    ['Command', 'CheckoutHandler, CompleteOrderHandler', 'POST /cart/checkout, POST /orders/{id}/complete → command → handler → zmiana stanu.'],
  ], [1500, 3700, 4100]);
  p('Serwis zamówień z etapu 3.2 został w etapie 3.3 przemianowany na OrdersQueryService i zawiera tylko odczyty. Kontroler zamówień korzysta z query service dla GET i z handlera dla POST.');
  h('4.3.1. Maszyna stanów zamówienia', 3);
  await image(path.join(assets, 'state-machine.png'), 'Dozwolone przejścia statusu zamówienia.', 260);
  code(blocks('backend/src/features/orders/order-state-machine.ts', 'export const ALLOWED_ORDER_TRANSITIONS', 'export function assertTransition'));
  p('Niedozwolone przejście (np. COMPLETED → COMPLETED) kończy się 422. Kolumna status ma też ograniczenie CHECK w bazie, które odrzuca wartości spoza trzech statusów.');
  h('4.3.2. Zakończenie zamówienia i idempotencja', 3, true);
  p('POST /orders/{id}/complete wymaga nagłówka Idempotency-Key, czyli identyfikatora operacji nadanego przez klienta. Pozwala to bezpiecznie ponowić żądanie, np. po zerwanym połączeniu, gdy klient nie wie, czy pierwsze zostało wykonane [5]. CompleteOrderHandler wykonuje w jednej transakcji kolejne kroki:');
  table(['Krok', 'Działanie'], [
    ['1. Sprawdzenie klucza', 'Wyszukanie w processed_commands pary (CompleteOrderCommand, klucz). Jeśli istnieje dla tego samego zamówienia, handler zwraca aktualne zamówienie z nagłówkiem Idempotent-Replayed: true i niczego nie wykonuje. Klucz użyty dla innego zamówienia daje 409.'],
    ['2. Blokada zamówienia', 'Wiersz zamówienia użytkownika jest blokowany (SELECT … FOR UPDATE); równoległe żądanie dla tego zamówienia czeka. Cudze lub nieistniejące zamówienie: 404.'],
    ['3. Ponowne sprawdzenie klucza', 'Równoległe żądanie z tym samym kluczem mogło zakończyć się w czasie oczekiwania na blokadę; wtedy również następuje zwrot bez wykonania.'],
    ['4. Maszyna stanów', 'assertTransition(status, COMPLETED) i zmiana statusu; ze stanu innego niż PENDING: 422.'],
    ['5. processed_commands', 'Zapis wykonanego commandu; UNIQUE (command_name, idempotency_key) blokuje drugi zapis także przy wyścigu.'],
    ['6. Powiadomienia', 'OrderNotificationsService tworzy powiadomienie EMAIL (na adres użytkownika) i PUSH (topic ntfy z konfiguracji) w tej samej transakcji, z terminem teraz + 1 s w UTC. Każde ma stały klucz order-<id>-completed-email/-push, więc baza nie przyjmie duplikatu. Wysyła je worker z Projektu 2.'],
  ], [2400, 6900]);
  p(`Idempotencja działa więc na dwóch poziomach: ten sam klucz nie wykonuje operacji ponownie, a maszyna stanów blokuje ponowne zakończenie zamówienia nawet z nowym kluczem. Zrzuty pokazują kolejne wywołania dla zamówienia ${order.orderNumber}:`);
  await shot('21-complete-200', 'POST /orders/{id}/complete z kluczem complete-test-001 - HTTP 200, status COMPLETED.', 520);
  await shot('22-complete-replay-200', 'To samo żądanie ponownie - HTTP 200, nagłówek idempotent-replayed: true, bez ponownego wykonania.', 470);
  await shot('23-complete-other-key-422', 'Inny klucz (complete-test-002) dla zakończonego zamówienia - HTTP 422 z maszyny stanów.', 400);
  await shot('24-processed-commands', 'Tabela processed_commands po trzech wywołaniach - jeden wiersz.', 120);
  p('Powiadomienia powstały tylko raz, mimo trzech wywołań. Worker wysłał je w ciągu kilku sekund: oba mają status SENT, e-mail jest w MailHog, a wiadomość PUSH na topicu ntfy. Fragment logu aplikacji z przebiegu (czas UTC):');
  code(logPick.map(logLine).join('\n'));
  await shot('25-notifications-sent', 'GET /notifications - powiadomienia EMAIL i PUSH o zakończeniu zamówienia, status SENT.', 520);
  await shot('mailhog-message', 'MailHog - e-mail o zakończeniu zamówienia wysłany przez worker.', 200);
  await shot('ntfy-topic', `ntfy - powiadomienie PUSH na topicu ${evidence.topic}.`, 300);

  // 5. Testy integracyjne.
  h('5. Testy integracyjne', 1, true);
  p('Odpowiednikiem pliku test_basket.py z instrukcji jest backend/test/basket.e2e.test.mjs, uruchamiany poleceniem npm run test:basket (oraz w ramach npm test i npm run test:docker). Testy korzystają z wbudowanego runnera node:test i wywołują prawdziwe API przez HTTP. Każdy plik testów tworzy własną bazę ztp_test_<UUID> z migracjami i usuwa ją po zakończeniu. Pomocnik client() zachowuje się jak przeglądarka: zapamiętuje ciasteczko auth_token z odpowiedzi i dołącza je do kolejnych żądań.');
  p('Worker powiadomień działa w testach z interwałem 200 ms, a powiadomienia PUSH trafiają na osobny topic dla każdego uruchomienia, więc test sprawdza faktyczne dostarczenie do kontenerów MailHog i ntfy.');
  table(['Zagadnienie z instrukcji', 'Test', 'Co sprawdza'], [
    ['rejestracja / logowanie', 'registration and login set a session cookie…', 'Rejestracja 201, logowanie 200 z ciasteczkiem, /auth/me zwraca użytkownika, koszyk bez sesji: 401.'],
    ['dodanie produktów do koszyka', 'the cart adds products with quantities…', 'Łączenie ilości tego samego produktu, suma, przekroczenie stanu 422, ilość ułamkowa 400, ujemna 422.'],
    ['checkout, utworzenie zamówienia', 'checkout creates a PENDING order…', 'Numer ZAM-RRRRMMDD-NNNNNN zgodny z ID, status PENDING, snapshot i suma pozycji, stan magazynu, pusty koszyk, historia, checkout pustego koszyka 422.'],
    ['zakończenie zamówienia, status COMPLETED', 'completing an order changes its status…', 'complete 200 ze statusem COMPLETED, brak nagłówka replay, GET /orders/{id} pokazuje COMPLETED.'],
    ['działanie Idempotency-Key', 'the same Idempotency-Key returns the order again…', 'Drugie wywołanie z tym samym kluczem: 200, Idempotent-Replayed: true, liczba powiadomień bez zmian.'],
    ['blokada ponownego wykonania innym kluczem', 'a completed order cannot be completed again…', 'Nowy klucz dla zakończonego zamówienia: 422 (COMPLETED → COMPLETED), nadal dokładnie 2 powiadomienia.'],
    ['(dodatkowo) poprawność klucza', 'the Idempotency-Key is required…', 'Brak nagłówka 400, klucz innego zamówienia 409, cudze zamówienie 404.'],
    ['powiadomienia EMAIL i PUSH', 'completing an order creates EMAIL and PUSH…', 'Powstają EMAIL (adres użytkownika) i PUSH (topic), worker zmienia ich status na SENT, wiadomość jest w MailHog i na topicu ntfy.'],
  ], [2500, 2900, 3900]);
  await shot('26-test-basket', 'Wynik npm run test:basket z przebiegu, w którym wykonano zrzuty.', 340);
  p(`Wszystkie ${testLines.filter((l) => l.startsWith('✔')).length} testów przeszło. Pełny zestaw testów projektu (84 testy: produkty, historia, lifecycle, powiadomienia, koszyk i zamówienia) przechodzi również w kontenerze (npm run test:docker). Powiadomienia powstałe po zakończeniu zamówienia pokazują zrzuty w punkcie 4.3.2.`);

  // Bibliography: a bullet list of links only.
  h('Bibliografia', 1, true);
  for (const [label, url] of [
    ['[1] RFC 8018 - PKCS #5: Password-Based Cryptography Specification (PBKDF2)', 'https://www.rfc-editor.org/rfc/rfc8018'],
    ['[2] Node.js - crypto.pbkdf2Sync', 'https://nodejs.org/api/crypto.html#cryptopbkdf2syncpassword-salt-iterations-keylen-digest'],
    ['[3] Refactoring.Guru - Command', 'https://refactoring.guru/design-patterns/command'],
    ['[4] Martin Fowler - CQRS', 'https://martinfowler.com/bliki/CQRS.html'],
    ['[5] IETF - The Idempotency-Key HTTP Header Field (draft)', 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'],
    ['[6] MDN - Set-Cookie', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie'],
    ['[7] OWASP - Password Storage Cheat Sheet', 'https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html'],
    ['[8] NestJS - Guards', 'https://docs.nestjs.com/guards'],
  ]) bibliography(label, url);

  const doc = new Document({
    title: 'Sprawozdanie Projekt 3 - Koszyk zakupów',
    subject: 'NestJS, identity, sesje, PBKDF2, koszyk, checkout, Command Pattern, CQRS, idempotencja, powiadomienia',
    creator: '', description: 'Sprawozdanie opracowane na podstawie projektu ZTP.',
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 23, color: '243B50' }, paragraph: { spacing: { line: 280, after: 115 } } },
        heading1: { run: { font: 'Calibri', size: 36, bold: true, color: navy }, paragraph: { spacing: { before: 120, after: 180 }, keepNext: true } },
        heading2: { run: { font: 'Calibri', size: 29, bold: true, color: navy }, paragraph: { spacing: { before: 170, after: 140 }, keepNext: true } },
        heading3: { run: { font: 'Calibri', size: 24, bold: true, color: teal }, paragraph: { spacing: { before: 130, after: 100 }, keepNext: true } },
      },
    },
    sections: [{
      properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 900, left: 1000, right: 1000, header: 430, footer: 430 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 20, color: gray })] })] }) },
      children,
    }],
  });
  const output = process.env.REPORT_OUTPUT ?? path.join(__dirname, 'Piotr_Zietek_SiRR_nst_sprawozdanie_projekt_3.docx');
  fs.writeFileSync(output, await Packer.toBuffer(doc));
  console.log(JSON.stringify({ output, figures: figureNo, paragraphs: children.filter((c) => c instanceof Paragraph).length, bytes: fs.statSync(output).size }));
})().catch((e) => { console.error(e); process.exitCode = 1; });
