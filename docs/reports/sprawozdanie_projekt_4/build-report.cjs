// Builds the lab 4 report from the evidence captured by capture-evidence.cjs. Styling and helpers follow
// docs/reports/sprawozdanie_projekt_3/build-report.cjs; the outline follows the lab 4 template
// (LABS/LAB4/imie_nazwisko_grupa_sprawozdanie_projekt_4.docx). Code excerpts are read from the source files.
// Usage, from the repo root: node docs/reports/sprawozdanie_projekt_4/build-report.cjs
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
const frontendSrc = path.join(root, "frontend", "src");
const assets = path.join(__dirname, 'assets');
const evidence = JSON.parse(fs.readFileSync(path.join(__dirname, 'evidence.json'), 'utf8'));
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

// Requests recorded by capture-evidence.cjs, per step. React StrictMode (dev server) runs every effect twice, so
// identical consecutive GETs are shown once.
const steps = evidence.steps;
function call(step, method, pattern) {
  const found = (steps[step] ?? []).find((r) => r.method === method && pattern.test(r.path));
  if (!found) throw new Error(`${step}: ${method} ${pattern} not recorded`);
  return found;
}
const req = (step, method, pattern) => {
  const r = call(step, method, pattern);
  return `${r.method} ${r.path.replace('/api/v1', '')} → ${r.status}`;
};
function commTable(rows) {
  table(['Akcja w interfejsie', 'Żądanie (prefiks /api/v1)', 'Reakcja widoku'], rows, [2600, 3000, 3700]);
}

async function diagram() {
  const box = (x, y, w, hgt, title, sub, fill = '#F0F5F8') => `
    <rect x="${x}" y="${y}" width="${w}" height="${hgt}" rx="12" fill="${fill}" stroke="#A1B5C3" stroke-width="2"/>
    <text x="${x + w / 2}" y="${y + hgt / 2 - (sub ? 6 : -8)}" text-anchor="middle" fill="#17324D" font-size="23" font-weight="bold">${title}</text>
    ${sub ? `<text x="${x + w / 2}" y="${y + hgt / 2 + 25}" text-anchor="middle" fill="#536375" font-size="18">${sub}</text>` : ''}`;
  const arrow = (x1, y1, x2, y2, label = '', lx, ly) => {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const a1 = [x2 - 14 * Math.cos(angle - 0.45), y2 - 14 * Math.sin(angle - 0.45)];
    const a2 = [x2 - 14 * Math.cos(angle + 0.45), y2 - 14 * Math.sin(angle + 0.45)];
    return `<path d="M${x1} ${y1} L${x2} ${y2} M${a1[0]} ${a1[1]} L${x2} ${y2} L${a2[0]} ${a2[1]}" stroke="#007F87" stroke-width="3" fill="none"/>
      ${label ? `<text x="${lx ?? (x1 + x2) / 2 + 10}" y="${ly ?? (y1 + y2) / 2 - 8}" font-size="18" fill="#536375">${label}</text>` : ''}`;
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1460" height="760" viewBox="0 0 1460 760">
    <rect width="1460" height="760" fill="#FFFFFF"/><g font-family="Arial, sans-serif">
    <rect x="20" y="20" width="700" height="720" rx="16" fill="none" stroke="#7F96A8" stroke-width="2" stroke-dasharray="10 8"/>
    <text x="40" y="58" font-size="22" font-weight="bold" fill="#007F87">Przeglądarka - React SPA (localhost:3000)</text>
    ${box(60, 90, 620, 100, 'App.jsx - react-router-dom', 'trasy publiczne i chronione (ProtectedRoute)')}
    ${box(60, 250, 620, 110, 'Widoki (pages/)', 'logowanie, produkty, koszyk, dashboard, zamówienia', '#E2F2F1')}
    ${box(60, 420, 620, 100, 'hooki useApiData, useSessionCheck', 'loading / error / dane, sprawdzenie sesji')}
    ${box(60, 590, 620, 110, 'api/client.js', 'jedyne miejsce z fetch(), credentials: include', '#FFF6E6')}
    ${arrow(370, 190, 370, 250)}${arrow(370, 360, 370, 420)}${arrow(370, 520, 370, 590)}
    ${box(900, 250, 520, 200, 'NestJS API', 'localhost:8000/api/v1', '#E2F2F1')}
    <text x="1160" y="400" text-anchor="middle" font-size="18" fill="#536375">identity • products • cart • orders</text>
    ${box(900, 560, 520, 110, 'PostgreSQL', 'użytkownicy, sesje, koszyki, zamówienia')}
    ${arrow(680, 620, 900, 400, 'JSON + cookie auth_token', 700, 470)}
    ${arrow(900, 430, 680, 650, '', 0, 0)}
    <text x="760" y="610" font-size="18" fill="#536375">odpowiedź + CORS</text>
    ${arrow(1160, 450, 1160, 560)}
    </g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(path.join(assets, 'architecture.png'));
}

(async () => {
  await diagram();
  const captureDate = new Date(evidence.capturedAt).toLocaleDateString('pl-PL', { timeZone: 'Europe/Warsaw', day: '2-digit', month: '2-digit', year: 'numeric' });
  const summary = call('dashboard', 'GET', /dashboard\/summary/).responseBody;
  const complete = call('order-complete', 'POST', /\/complete$/);
  const cors = call('login', 'POST', /auth\/login/).cors;
  const cookie = evidence.cookie;

  // Title page.
  const centered = (runs, spacing) => p('', { alignment: AlignmentType.CENTER, spacing, children: runs });
  centered([textRun('SPRAWOZDANIE', { bold: true, size: 26, color: teal, characterSpacing: 80 })], { before: 2300, after: 320 });
  centered([textRun('Projekt 4', { bold: true, size: 64, color: navy })], { after: 360 });
  centered([textRun('Integracja: frontend - backend', { bold: true, size: 38, color: navy }), new TextRun({ break: 1 }),
    textRun('aplikacja React dla API sklepu', { bold: true, size: 38, color: navy })], { after: 560, line: 340 });
  p('', { alignment: AlignmentType.CENTER, indent: { left: 3950, right: 3950 }, spacing: { after: 620 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 14, color: teal, space: 1 } } });
  centered([textRun('Piotr Ziętek', { bold: true, size: 34, color: navy })], { after: 160 });
  centered([textRun('Nr albumu 148585', { size: 24, color: gray }), textRun('   •   ', { size: 24, color: teal }),
    textRun('Grupa SiRR', { size: 24, color: gray })], { after: 4300 });
  centered([textRun('Etapy 4.1-4.3: routing, sesja w cookie, produkty, koszyk, zamówienia,', { size: 21, color: gray }),
    new TextRun({ break: 1 }), textRun('Idempotency-Key, anulowanie, dashboard BFF, walidacja formularzy', { size: 21, color: gray })], { after: 160, line: 270 });
  centered([textRun('React • Vite • React Router • NestJS • PostgreSQL', { size: 21, color: gray })], { after: 160 });
  centered([textRun(captureDate, { size: 21, color: gray })], {});

  // 1. Wstęp.
  h('1. Wstęp', 1, true);
  p('Celem projektu jest połączenie API sklepu z Projektów 1-3 z aplikacją frontendową. Użytkownik rejestruje się i loguje w przeglądarce, przegląda i filtruje produkty, buduje koszyk, składa zamówienia, kończy je lub anuluje oraz widzi podsumowanie swoich zamówień na dashboardzie. Frontend nie przechowuje danych biznesowych: każda zmiana trafia do backendu, a widok jest odświeżany odpowiedzią API.');
  p('Frontend jest aplikacją React (SPA) budowaną przez Vite i działającą na http://localhost:3000, backend to dotychczasowe API NestJS na http://localhost:8000/api/v1. Przykłady prowadzącej dotyczą wirtualnego dziekanatu (studenci i grupy); projekt realizuje te same wymagania dla sklepu. Po stronie backendu dodano tylko to, czego wymagał frontend: konfigurację CORS z ciasteczkami, endpoint podsumowania dla dashboardu (BFF) i anulowanie zamówienia.');
  p(`Działanie sprawdzono w przeglądarce: 38 manualnych scenariuszy (docs/LAB_4_MANUAL_TESTS.md) zakończyło się wynikiem pozytywnym, a dotychczasowe testy backendu nadal przechodzą. Zrzuty ekranu pochodzą z jednego przebiegu z ${captureDate}: API działało na osobnej, tymczasowej bazie (${evidence.database}), a Chrome sterowany skryptem wykonywał w aplikacji kolejne kroki jak użytkownik. Skrypt zapisał też wszystkie żądania wysłane przez frontend; z nich pochodzą kody odpowiedzi w tabelach „komunikacja frontend - backend”.`);

  // 2. Moduł frontend.
  h('2. Opis dodanych do struktury projektu modułów - moduł frontend', 1, true);
  p('Frontend jest osobnym projektem w katalogu frontend/ z własnym package.json (React 19, React Router 7, react-toastify; Vite i ESLint jako narzędzia). Uruchamia się go poleceniem npm start, a adres API ustawia zmienna VITE_API_URL. Struktura katalogu src/:');
  table(['Element', 'Zawartość'], [
    ['main.jsx, App.jsx', 'Punkt startowy aplikacji i definicja tras (BrowserRouter), kontener powiadomień (toast) i przekierowanie po wygaśnięciu sesji.'],
    ['api/client.js', 'Wspólny klient REST: jedyne miejsce, które wywołuje fetch(). Dołącza ciasteczko sesji, ustawia nagłówki, zamienia błędy HTTP na ApiError z komunikatem z backendu.'],
    ['pages/', 'Widoki: LoginPage, RegisterPage, DashboardPage, ProductsPage, CartPage, OrdersPage, OrderDetailsPage.'],
    ['components/', 'Navbar, ProtectedRoute, wspólne stany LoadingState, ErrorState i EmptyState, StatusBadge (status zamówienia), OrderListItem, FormField (pole formularza z komunikatem błędu).'],
    ['hooks/', 'useApiData (pobranie danych i stany loading / error / dane), useSessionCheck i useCurrentUser (zalogowany użytkownik).'],
    ['validation.js, format.js, notify.js', 'Walidacja formularzy logowania i rejestracji, formatowanie kwot (PLN) i dat, wyświetlanie błędów API w toastach.'],
  ], [2700, 6600]);
  p('Zmiany w backendzie (zgodnie z vertical slicing, w istniejących modułach):');
  table(['Zmiana', 'Gdzie', 'Cel'], [
    ['CORS z credentials: true', 'app.ts, zmienna CORS_ORIGIN', 'Przeglądarka może wysyłać ciasteczko auth_token do API na innym porcie i odczytać odpowiedź.'],
    ['GET /orders/dashboard/summary', 'orders: OrdersQueryService, OrdersRepository', 'Dane zagregowane dla dashboardu (wzorzec BFF, punkt 7.1).'],
    ['POST /orders/{id}/cancel', 'orders: CancelOrderCommand, CancelOrderHandler', 'Anulowanie zamówienia PENDING z przywróceniem stanu magazynu.'],
  ], [2900, 3000, 3400]);

  // 3. Komunikacja i routing.
  h('3. Ogólny opis komunikacji między frontendem a backendem oraz routing', 1, true);
  await image(path.join(assets, 'architecture.png'), 'Warstwy frontendu i komunikacja z API.', 360);
  p('Widoki nie wywołują fetch() bezpośrednio. Każde żądanie przechodzi przez funkcje apiGet, apiPost, apiPatch i apiDelete z pliku api/client.js, które korzystają ze wspólnej funkcji apiRequest():');
  code(excerpt('frontend/src/api/client.js', 'export async function apiRequest', '  return response.json();') + '\n}');
  table(['Element', 'Znaczenie'], [
    ['credentials: \'include\'', 'Przeglądarka dołącza ciasteczko auth_token do żądań na inny port (localhost:8000) i zapisuje ciasteczko z odpowiedzi logowania.'],
    ['Content-Type tylko z body', 'Żądania bez treści (GET, DELETE, complete, cancel) nie mają nagłówka JSON.'],
    ['Błąd sieci → ApiError(0, …)', 'Gdy API nie działa, widok dostaje czytelny komunikat „Brak połączenia z serwerem” zamiast wyjątku przeglądarki.'],
    ['Błąd HTTP → ApiError(status, message)', 'Komunikat jest odczytywany z pola message odpowiedzi NestJS (tekst lub lista błędów walidacji), więc użytkownik widzi np. „Only 3 piece(s) of Mouse1 are in stock”.'],
    ['401 poza /auth', 'Sesja wygasła w trakcie pracy: aplikacja pokazuje „Sesja wygasła. Zaloguj się ponownie.” i przechodzi na /login.'],
  ], [3200, 6100]);
  p(`Sesja. Backend po zalogowaniu ustawia ciasteczko auth_token z atrybutami HttpOnly=${cookie.httpOnly}, SameSite=${cookie.sameSite}, Path=${cookie.path} (wartości odczytane z przeglądarki po zalogowaniu). Frontend nie ma dostępu do tokenu i nie zapisuje go w localStorage: o tym, kto jest zalogowany, decyduje wyłącznie backend (GET /auth/me). Ponieważ frontend (port 3000) i API (port 8000) to różne originy, backend odpowiada nagłówkami Access-Control-Allow-Origin: ${cors.origin} i Access-Control-Allow-Credentials: ${cors.credentials}. SameSite=Lax wymaga, aby frontend i API były pod tą samą nazwą hosta (localhost), dlatego aplikację otwiera się pod localhost, a nie 127.0.0.1.`);
  p('Routing. Trasy są zdefiniowane w App.jsx (React Router). Trasy chronione są opakowane komponentem ProtectedRoute, który przed pokazaniem widoku wywołuje GET /auth/me: odpowiedź 401 przekierowuje na /login, inny błąd (np. wyłączone API) pokazuje ErrorState z przyciskiem „Spróbuj ponownie”, a zalogowany użytkownik jest udostępniany widokom przez kontekst React.');
  table(['Trasa', 'Widok', 'Dostęp'], [
    ['/login, /register', 'Logowanie, rejestracja', 'publiczne'],
    ['/dashboard', 'Podsumowanie zamówień', 'chroniona'],
    ['/products', 'Lista produktów z filtrami', 'chroniona'],
    ['/cart', 'Koszyk', 'chroniona'],
    ['/orders', 'Historia zamówień', 'chroniona'],
    ['/orders/:orderId', 'Szczegóły zamówienia (dynamiczny segment)', 'chroniona'],
    ['/ i nieznane adresy', 'Przekierowanie na /dashboard', '-'],
  ], [2600, 4300, 2400]);
  p(`W przebiegu wejście na /dashboard bez sesji wywołało ${req('guard', 'GET', /auth\/me/)} i przekierowanie na /login. Dane widoków są pobierane przez hook useApiData, który obsługuje trzy stany: ładowanie (LoadingState), błąd (ErrorState z ponowieniem) i dane. Po każdej operacji zmieniającej dane widok wywołuje reload() i pokazuje stan zwrócony przez backend. Aplikacja deweloperska działa w trybie React StrictMode, który celowo uruchamia efekty dwa razy, dlatego w narzędziach przeglądarki każde pobranie przy wejściu na widok widać podwójnie; w buildzie produkcyjnym jest jedno żądanie.`);

  // 4. Logowanie i rejestracja.
  h('4. Panel logowania oraz rejestracji', 1, true);
  h('4.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Rejestracja (poprawny formularz)', req('register', 'POST', /auth\/register/), 'Toast „Konto zostało utworzone. Możesz się zalogować.” i przejście na /login.'],
    ['Logowanie', req('login', 'POST', /auth\/login/), 'Backend ustawia ciasteczko auth_token; toast „Witaj, Jan!” i przejście na /dashboard.'],
    ['Wejście na trasę chronioną', req('login', 'GET', /auth\/me/), 'ProtectedRoute pokazuje widok z navbarem (imię i nazwisko użytkownika).'],
    ['Wylogowanie (navbar)', req('logout', 'POST', /auth\/logout/), 'Backend usuwa sesję i ciasteczko; toast „Wylogowano.” i przejście na /login.'],
    ['Błędny formularz', 'brak żądania', 'Komunikaty pod polami, formularz nie jest wysyłany.'],
  ]);
  p('Błędy z backendu, np. 409 dla zajętego adresu e-mail czy 401 „Invalid e-mail or password”, są wyświetlane pod formularzem.');
  h('4.2. Walidacja po stronie frontendu', 2);
  p('Przed wysłaniem formularza funkcje validateRegisterForm() i validateLoginForm() z validation.js sprawdzają te same reguły co backend: wymagane pola, format e-maila, imię i nazwisko (2-50 liter), siłę hasła (min. 8 znaków, wielka litera, cyfra, znak specjalny) i zgodność haseł. Przy błędach formularz nie wysyła żądania, a pola dostają czerwoną ramkę, atrybut aria-invalid i komunikat. Po pierwszej próbie wysłania komunikaty aktualizują się w trakcie pisania. Walidacja frontendu tylko oszczędza zbędne żądania i daje natychmiastową informację; backend nadal sprawdza wszystko, bo API można wywołać z pominięciem frontendu.');
  await shot('02-register-filled', 'Rejestracja - uzupełniony formularz.', 330);
  await shot('01-register-validation', 'Rejestracja - walidacja frontendu: brak imienia, za krótkie nazwisko, błędny e-mail, hasło bez znaku specjalnego, różne hasła.', 370);
  await shot('04-login-filled', 'Logowanie - uzupełniony formularz.', 230);
  await shot('03-login-validation', 'Logowanie - walidacja frontendu przed wysłaniem żądania.', 240);

  // 5. Produkty.
  h('5. Panel widoku produktów', 1, true);
  h('5.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Wejście na /products', `${req('products', 'GET', /\/products$/)}, ${req('products', 'GET', /\/cart$/)}`, 'Lista produktów z kategorią, ceną i stanem oraz liczba sztuk każdego produktu już w koszyku (oba żądania równolegle).'],
    ['„Dodaj do koszyka”', req('products', 'POST', /cart\/items$/), 'Body {"productId", "quantity"}; toast „Dodano do koszyka: Mouse1 × 2” i ponowne pobranie produktów i koszyka.'],
    ['Filtry', 'brak żądania', 'Filtrowanie odbywa się na pobranej liście.'],
  ]);
  h('5.2. Funkcjonalności', 2);
  table(['Funkcjonalność', 'Realizacja'], [
    ['Dodawanie do koszyka z liczbą sztuk', 'Przy każdym dostępnym produkcie jest pole liczby sztuk i przycisk. Kolejne dodanie tego samego produktu zwiększa ilość w koszyku (backend łączy pozycje).'],
    ['Kontrola stanu magazynowego', 'Widok liczy pozostałą liczbę sztuk: stan magazynu minus sztuki już w koszyku. Liczba spoza zakresu 1..pozostało blokuje przycisk i pokazuje „Możesz dodać od 1 do N szt.”, bez żądania. Gdy cały stan jest w koszyku, zamiast przycisku jest „Cały stan jest w koszyku”, a produkt bez stanu ma „Brak w magazynie”.'],
    ['Filtrowanie', 'Kategoria (lista budowana z kategorii pobranych produktów), fragment nazwy i „Tylko dostępne”. Brak wyników pokazuje EmptyState z przyciskiem „Wyczyść filtry”.'],
    ['Podsumowanie koszyka', 'Pigułka „Koszyk: N szt. · suma” w nagłówku prowadzi do koszyka.'],
  ], [2900, 6400]);
  p('Kontrola po stronie frontendu tylko zapobiega oczywistym błędom. Ostateczną decyzję podejmuje backend: jeśli stan zmienił się w międzyczasie, POST /cart/items zwraca 422, a widok pokazuje komunikat backendu i odświeża dane.');
  await shot('06-products', 'Lista produktów: Mouse1 w całości w koszyku, Book1 z liczbą 4 przy dostępnych 2 sztukach - przycisk zablokowany.', 520);
  await shot('07-products-filter', 'Filtrowanie po kategorii Books.', 280);

  // 6. Koszyk.
  h('6. Panel koszyka', 1, true);
  h('6.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Wejście na /cart', req('cart', 'GET', /\/cart$/), 'Pozycje z ceną jednostkową, ilością, stanem magazynu i wartością oraz liczba sztuk i suma koszyka.'],
    ['„+” / „−”', req('cart', 'PATCH', /cart\/items\/\d+$/), 'Body {"quantity": nowa liczba}; potem ponowne GET /cart.'],
    ['„−” gdy stan spadł poniżej ilości', req('cart-stock-changed', 'PATCH', /cart\/items\/\d+$/), 'Toast z komunikatem backendu, ilość bez zmian.'],
    ['„Usuń”', req('cart-remove', 'DELETE', /cart\/items\/\d+$/), 'Toast „Usunięto z koszyka: Book1”, pozycja znika.'],
    ['„Złóż zamówienie”', req('checkout', 'POST', /cart\/checkout$/), 'Toast z numerem zamówienia i przejście do historii zamówień.'],
  ]);
  h('6.2. Zmiana liczby sztuk i usuwanie pozycji', 2);
  p('Przyciski „+” i „−” wysyłają nową liczbę sztuk, a „Usuń” usuwa pozycję. „−” jest zablokowany przy jednej sztuce (do usunięcia służy „Usuń”), a „+” przy liczbie równej stanowi magazynu. W czasie operacji przyciski danej pozycji są wyłączone, a po odpowiedzi koszyk jest pobierany ponownie, więc sumy zawsze pochodzą z backendu (backend liczy je w groszach).');
  p('Jeśli stan magazynu zmalał po dodaniu produktu do koszyka (w przebiegu administrator zmienił stan Mouse1 z 5 na 3), wiersz jest podświetlony z informacją „stan magazynu się zmienił” i przyciskiem „Ustaw 3 szt.”. Próba zmniejszenia do 4 sztuk kończy się 422 z komunikatem backendu, a „Ustaw 3 szt.” ustawia dozwoloną ilość jednym żądaniem PATCH.');
  await shot('08-cart', 'Koszyk po zwiększeniu liczby sztuk Book1: wartości pozycji, liczba sztuk i suma.', 300);
  await shot('09-cart-stock-changed', 'Koszyk po zmianie stanu magazynu: podświetlony wiersz, „Ustaw 3 szt.” i błąd 422 z backendu.', 310);
  h('6.3. Zatwierdzenie i anulowanie zamówienia', 2, true);
  p('„Złóż zamówienie” wywołuje POST /cart/checkout. Backend w jednej transakcji tworzy zamówienie PENDING z numerem ZAM-RRRRMMDD-NNNNNN, zmniejsza stan magazynu i czyści koszyk; frontend pokazuje numer w toaście i przechodzi do historii zamówień. Dalsze operacje na zamówieniu wykonuje się w widoku jego szczegółów (punkt 9):');
  table(['Operacja', 'Żądanie', 'Efekt'], [
    ['Zakończenie', 'POST /orders/{id}/complete z nagłówkiem Idempotency-Key', 'PENDING → COMPLETED, powiadomienia EMAIL i PUSH z Projektu 3.'],
    ['Anulowanie', 'POST /orders/{id}/cancel (po potwierdzeniu w oknie dialogowym)', 'PENDING → CANCELLED, sztuki wracają do magazynu, a każda zmiana stanu ma wpis w historii produktu (jedna transakcja).'],
  ], [1900, 3600, 3800]);
  p('Anulowanie realizuje backend jako command CancelOrderCommand z handlerem CancelOrderHandler, jak zakończenie zamówienia w Projekcie 3. Handler blokuje zamówienie, sprawdza przejście maszyną stanów (dozwolone tylko z PENDING, inaczej 422), blokuje produkty w kolejności ID, zwiększa ich stan o zamówione sztuki z zapisem historii i zmienia status. Dzięki maszynie stanów zamówienia nie da się anulować dwa razy ani anulować zakończonego, więc stan magazynu nie wróci podwójnie.');
  await shot('10-cart-before-checkout', 'Koszyk przed złożeniem zamówienia (Mouse1 × 3, Tea1 × 2).', 290);
  await shot('11-orders-after-checkout', 'Po złożeniu zamówienia: toast z numerem i nowe zamówienie w historii.', 220);

  // 7. Dashboard.
  h('7. Panel dashboard', 1, true);
  h('7.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Wejście na /dashboard', req('dashboard', 'GET', /dashboard\/summary/), 'Karty z liczbą zamówień i lista ostatnich zamówień - jedno żądanie.'],
    ['„Szczegóły” przy zamówieniu', 'przejście na /orders/:orderId', 'Widok szczegółów pobiera zamówienie (punkt 9).'],
  ]);
  table(['Funkcjonalność', 'Źródło w odpowiedzi'], [
    ['Liczba wszystkich zamówień', 'totalOrders'],
    ['Zamówienia oczekujące, zakończone, anulowane', 'pendingOrders, completedOrders, cancelledOrders (karty w kolorach statusów)'],
    ['Ostatnie zamówienia', 'recentOrders: do 5 najnowszych, każde ze znaczkiem statusu i linkiem „Szczegóły”; przy większej liczbie zamówień link „Zobacz wszystkie zamówienia”'],
    ['Stany widoku', 'LoadingState podczas pobierania, ErrorState z „Spróbuj ponownie” przy błędzie, EmptyState „Brak ostatnich zamówień.” dla nowego użytkownika'],
  ], [3600, 5700]);
  h('7.2. Wzorzec BFF i implementacja', 2);
  p('BFF (Backend for Frontend) to warstwa backendu, która przygotowuje dane dokładnie pod potrzeby konkretnego widoku klienta [1]. Bez niej dashboard musiałby pobrać całą historię zamówień (GET /orders) i liczyć statusy w przeglądarce: przy długiej historii oznacza to duży transfer i logikę biznesową w kliencie. Endpoint GET /orders/dashboard/summary zwraca gotowy model widoku w jednym żądaniu, a liczenie wykonuje baza danych:');
  code(block('backend/src/features/orders/orders-query.service.ts', 'async getDashboardSummary(userId'));
  code(block('backend/src/features/orders/orders.repository.ts', 'async countByStatus(userId'));
  p('countByStatus() wykonuje jedno zapytanie SELECT status, COUNT(*) … GROUP BY status, a findRecentByUser() pobiera najnowsze zamówienia z LIMIT 5, bez pozycji. Oba zapytania są wykonywane równolegle. Endpoint należy do strony query (CQRS z Projektu 3): tylko czyta dane zalogowanego użytkownika. Trasa jest zadeklarowana przed GET /orders/:id, aby słowo „dashboard” nie zostało potraktowane jak ID zamówienia. Odpowiedź z przebiegu (po zakończeniu, anulowaniu i złożeniu trzeciego zamówienia):');
  const orderLine = (o) => `    {"id":${o.id},"orderNumber":"${o.orderNumber}","status":"${o.status}","itemsCount":${o.itemsCount},"totalAmount":"${o.totalAmount}"}`;
  code(['{',
    `  "totalOrders": ${summary.totalOrders}, "pendingOrders": ${summary.pendingOrders},`,
    `  "completedOrders": ${summary.completedOrders}, "cancelledOrders": ${summary.cancelledOrders},`,
    `  "lastOrder": {"id":${summary.lastOrder.id},"orderNumber":"${summary.lastOrder.orderNumber}", …},`,
    '  "recentOrders": [',
    summary.recentOrders.map(orderLine).join(',\n'),
    '  ]', '}'].join('\n'));
  p('Pola createdAt pominięto w listingu dla czytelności.');
  await shot('16-dashboard', 'Dashboard: 3 zamówienia (1 oczekujące, 1 zakończone, 1 anulowane) i lista ostatnich zamówień.', 470);
  await shot('05-dashboard-empty', 'Dashboard nowego użytkownika - empty state.', 290);

  // 8. Historia zamówień.
  h('8. Panel historia zamówień', 1, true);
  h('8.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Wejście na /orders', req('history', 'GET', /\/orders$/), 'Zamówienia zalogowanego użytkownika od najnowszego: numer, data, liczba sztuk, suma, status.'],
    ['„Szczegóły”', 'przejście na /orders/:orderId', 'Dynamiczna trasa z ID zamówienia.'],
  ]);
  p('Każde zamówienie ma znaczek statusu w osobnym kolorze (Oczekujące, Zakończone, Anulowane). Użytkownik bez zamówień widzi EmptyState z linkiem do produktów. Lista zawiera wyłącznie zamówienia zalogowanego użytkownika, bo backend ustala użytkownika z sesji, a nie z parametru żądania.');
  await shot('15-orders-history', 'Historia zamówień z trzema statusami.', 340);

  // 9. Szczegóły zamówienia.
  h('9. Panel widok szczegółów zamówienia', 1, true);
  h('9.1. Komunikacja frontend - backend', 2);
  commTable([
    ['Wejście na /orders/:orderId', req('order-details', 'GET', /\/orders\/\d+$/), 'Numer, status, daty, pozycje z ceną, ilością i wartością, liczba sztuk i suma.'],
    ['„Zakończ zamówienie”', req('order-complete', 'POST', /\/complete$/), `Nagłówek Idempotency-Key (UUID, w przebiegu ${complete.idempotencyKey.slice(0, 8)}…); toast „Zamówienie zostało zakończone.” i ponowne pobranie zamówienia.`],
    ['„Anuluj zamówienie” → „OK”', req('order-cancel', 'POST', /\/cancel$/), 'Toast „Zamówienie zostało anulowane. Produkty wróciły do magazynu.” i ponowne pobranie zamówienia.'],
    ['Nieistniejące lub cudze zamówienie', req('not-found', 'GET', /\/orders\/999$/), 'ErrorState z komunikatem backendu i link powrotu, bez „Spróbuj ponownie”.'],
  ]);
  p('ID zamówienia pochodzi z dynamicznego segmentu trasy (useParams). Adres nie jest autoryzacją: backend zwraca tylko zamówienia zalogowanego użytkownika, a cudze raportuje jako nieistniejące (404). Niepoprawne ID (np. /orders/abc) kończy się 400 z komunikatem walidacji.');
  p('Klucz Idempotency-Key jest generowany (crypto.randomUUID()) przy pierwszej próbie zakończenia i przechowywany w useRef do czasu odpowiedzi serwera. Jeśli odpowiedź nie dotrze (brak połączenia), ponowne kliknięcie wysyła ten sam klucz i backend zwraca wynik pierwszego wykonania zamiast kończyć zamówienie drugi raz. Po otrzymaniu odpowiedzi klucz jest usuwany.');
  p('Kontrola dostępności operacji według statusu. Przyciski „Zakończ zamówienie” i „Anuluj zamówienie” są widoczne tylko dla zamówienia PENDING; dla COMPLETED i CANCELLED widok pokazuje komunikat, że zamówienia nie można już zakończyć ani anulować. Podczas operacji oba przyciski są wyłączone. Gdy status zmienił się w innej karcie, backend odrzuca operację kodem 422, a widok pokazuje komunikat i pobiera aktualny stan zamówienia. Anulowanie wymaga potwierdzenia w oknie dialogowym (w przebiegu: „' + evidence.cancelDialog + '”).');
  await shot('12-order-pending', 'Szczegóły zamówienia PENDING z przyciskami operacji.', 340);
  await shot('13-order-completed', 'Po zakończeniu: status Zakończone, przyciski zastąpione komunikatem.', 350);
  await shot('14-order-cancelled', `Anulowane zamówienie ${summary.recentOrders[1].orderNumber}; po anulowaniu Book1 ma znowu 3 szt. na stanie.`, 340);
  await shot('17-order-not-found', 'Nieistniejące zamówienie /orders/999 - wspólny komponent ErrorState.', 190);

  // Bibliography: a bullet list of links only.
  h('Bibliografia', 1, true);
  for (const [label, url] of [
    ['[1] Sam Newman - Backends For Frontends', 'https://samnewman.io/patterns/architectural/bff/'],
    ['[2] React - dokumentacja', 'https://react.dev/'],
    ['[3] React Router - dokumentacja', 'https://reactrouter.com/'],
    ['[4] MDN - Fetch API: Request.credentials', 'https://developer.mozilla.org/en-US/docs/Web/API/Request/credentials'],
    ['[5] MDN - Cross-Origin Resource Sharing (CORS)', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS'],
    ['[6] MDN - Set-Cookie: SameSite', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie#samesitesamesite-value'],
    ['[7] NestJS - CORS', 'https://docs.nestjs.com/security/cors'],
    ['[8] IETF - The Idempotency-Key HTTP Header Field (draft)', 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'],
    ['[9] Vite - dokumentacja', 'https://vite.dev/'],
  ]) bibliography(label, url);

  const doc = new Document({
    title: 'Sprawozdanie Projekt 4 - Integracja: frontend - backend',
    subject: 'React, Vite, React Router, REST API, cookie, CORS, BFF, Idempotency-Key',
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
  const output = process.env.REPORT_OUTPUT ?? path.join(__dirname, 'Piotr_Zietek_SiRR_nst_sprawozdanie_projekt_4.docx');
  fs.writeFileSync(output, await Packer.toBuffer(doc));
  console.log(JSON.stringify({ output, figures: figureNo, paragraphs: children.filter((c) => c instanceof Paragraph).length, bytes: fs.statSync(output).size }));
})().catch((e) => { console.error(e); process.exitCode = 1; });
