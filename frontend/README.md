# ZTP Sklep - frontend (React)

SPA w React (Vite) dla API z `../backend`. Komunikuje się z backendem wyłącznie przez REST (`src/api/client.js`,
`fetch` z `credentials: "include"`, więc cookie sesyjne `auth_token` jest dołączane do każdego requestu).

```
cd ../backend && npm run db:up && npm run start:dev   # API: http://localhost:8000/api/v1
cd ../frontend && npm install && npm start            # SPA: http://localhost:3000
```

- `npm start` - serwer deweloperski na porcie 3000
- `npm run build` - build produkcyjny do `dist/`
- `npm run lint` - ESLint (reguły hooków Reacta)
