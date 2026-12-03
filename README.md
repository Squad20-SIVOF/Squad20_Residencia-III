# Squad20_Residencia-III
Repositório para o "Sistema de Gestão de Frota com Módulo de Verificação de Óbito (SVO)" 


## Acesso pelo celular na rede local

Com o backend disponível na porta 3000, execute no diretório `frontend`:

```sh
npm run dev
```

Configure `frontend/.env.local` com `VITE_API_URL=/api`. O Vite encaminha
as chamadas `/api` ao backend local, tanto no gestor quanto no motorista.
Para hospedagem, configure `VITE_API_URL` com a URL pública da API.

No celular conectado ao mesmo Wi-Fi do computador, abra:

- Gestor: `http://IP-DO-COMPUTADOR:5173`
- Motorista: `http://IP-DO-COMPUTADOR:5175`

Use `hostname -I` no computador para consultar o IP da rede local.
Mantenha o computador e os servidores ligados. A porta 5175 evita o conflito
com outro projeto que utiliza a porta 5174 nesta máquina.

## Backend e rotas em Docker

O guia de [ambiente Docker local](infra/routing/README.md) explica como iniciar
PostgreSQL e API para teste rápido, ou preparar OSRM com o mapa de Sergipe.

## Testes de integração PostgreSQL

A suíte de fluxo de viagens é opt-in e usa somente `TRIP_TEST_DATABASE_URL`.
Ela aplica migrations e limpa tabelas em `public`; no Neon, a URL deve apontar
para uma branch descartável separada da branch usada pela aplicação. Defina
`TRIP_TEST_NEON_HOST_CONFIRM` com o hostname exato dessa branch antes de executar
`npm run test -- --runInBand src/models/tripStatus.integration.test.ts` no
diretório `backend`. Não use o endpoint da branch principal.
