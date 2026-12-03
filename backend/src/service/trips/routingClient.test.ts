import { createProviderGate, fetchRoutingJson } from "./routingClient";

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test("remove consultas canceladas sem reservar novos horários na fila", async () => {
  jest.useFakeTimers();
  const gate = createProviderGate(1100);
  const live = new AbortController();
  await gate(live.signal);
  const cancelled = new AbortController();
  const pending = gate(cancelled.signal);
  const rejection = pending.catch((error: unknown) => error);
  cancelled.abort();
  const next = jest.fn();
  const valid = gate(live.signal).then(next);
  await jest.advanceTimersByTimeAsync(1100);
  await expect(rejection).resolves.toMatchObject({ status: 499 });
  await valid;
  expect(next).toHaveBeenCalledTimes(1);
});

test("repete uma falha transitória, mantendo o sinal e o limite de tentativas", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_SERVICE_TOKEN: "",
  });
  jest.useFakeTimers();
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ code: "Ok" }));
  const result = fetchRoutingJson(
    new URL("https://rotas.example/routing"),
    "rotas",
  );
  await jest.advanceTimersByTimeAsync(500);
  await expect(result).resolves.toEqual({ code: "Ok" });
  expect(fetcher).toHaveBeenCalledTimes(2);
});

test("cancelar durante a espera impede nova tentativa externa", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_SERVICE_TOKEN: "",
  });
  const controller = new AbortController();
  const fetcher = jest.spyOn(global, "fetch").mockImplementation(async () => {
    controller.abort();
    throw new TypeError("fetch failed");
  });
  await expect(
    fetchRoutingJson(
      new URL("https://rotas.example/routing"),
      "rotas",
      controller.signal,
    ),
  ).rejects.toMatchObject({ status: 499 });
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test("usa o roteador alternativo apenas se o servidor público principal falhar", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_SERVICE_TOKEN: "",
  });
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockRejectedValueOnce(new TypeError("fetch failed"))
    .mockResolvedValueOnce(Response.json({ code: "Ok", routes: [] }));
  await expect(
    fetchRoutingJson(
      new URL(
        "https://router.project-osrm.org/route/v1/driving/-37.06,-10.90;-37.05,-10.91?overview=full",
      ),
      "rotas",
    ),
  ).resolves.toMatchObject({ code: "Ok" });
  expect(String(fetcher.mock.calls[1][0])).toBe(
    "https://routing.openstreetmap.de/routed-car/route/v1/driving/-37.06,-10.90;-37.05,-10.91?overview=full",
  );
});

test("não envia chamadas de uma instância própria para provedores públicos", async () => {
  jest.replaceProperty(process, "env", {
    ...process.env,
    ROUTING_SERVICE_TOKEN: "token-privado",
  });
  const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  const fetcher = jest
    .spyOn(global, "fetch")
    .mockRejectedValue(new TypeError("fetch failed"));
  await expect(
    fetchRoutingJson(
      new URL(
        "https://private.example/route/v1/driving/-37.06,-10.90;-37.05,-10.91",
      ),
      "rotas",
    ),
  ).rejects.toMatchObject({ status: 502 });
  expect(fetcher).toHaveBeenCalledTimes(2);
  for (const [url] of fetcher.mock.calls)
    expect(new URL(String(url)).hostname).toBe("private.example");
  expect(warn).toHaveBeenCalledTimes(1);
});
