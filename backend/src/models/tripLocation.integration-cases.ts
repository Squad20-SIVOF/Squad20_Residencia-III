import type { Pool } from "pg";

interface Context {
  pool: () => Pool;
  base: () => string;
  manager: string;
  driver: string;
  other: string;
  trip: string;
}

export function registerTripLocationCases(ctx: Context) {
  const call = async (
    user: string,
    path: string,
    method = "GET",
    body?: unknown,
  ) => {
    const { createSession } = await import("../auth/session");
    const { token } = await createSession(user);
    return fetch(`${ctx.base()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  };
  const point = (measured = Date.now()) => ({
    latitude: -10.9472,
    longitude: -37.0731,
    precisao_m: 12,
    medido_em: new Date(measured).toISOString(),
  });
  const share = (body = point(), user = ctx.driver) =>
    call(user, `/motorista/viagens/${ctx.trip}/localizacao`, "PUT", body);
  const monitor = (user = ctx.manager) => call(user, "/viagens/acompanhamento");
  const transition = async (
    status: "Em deslocamento" | "Em andamento" | "Finalizada" | "Cancelada",
  ) => {
    const response = await call(
      ctx.manager,
      `/viagens/${ctx.trip}/status`,
      "PATCH",
      status === "Cancelada" ? { status, motivo: "Fim do teste" } : { status },
    );
    expect(response.status).toBe(200);
  };

  describe("localização de viagens", () => {
    it("permite o envio apenas pelo motorista atribuído com viagem em curso", async () => {
      expect((await share()).status).toBe(409);
      const otherDriver = await ctx.pool().query<{ id: string }>(
        `INSERT INTO motoristas (nome,cpf,cnh,categoria,validade_cnh)
         VALUES ('Outro motorista de teste','11122233344','TESTE-GPS','D','2030-01-01')
         RETURNING id`,
      );
      await ctx
        .pool()
        .query("UPDATE usuarios SET motorista_id=$1 WHERE id=$2", [
          otherDriver.rows[0].id,
          ctx.other,
        ]);
      await transition("Em deslocamento");
      expect((await share(point(), ctx.other)).status).toBe(404);
      expect((await share(point(), ctx.manager)).status).toBe(403);
      expect((await share(point(Date.now() - 180_000))).status).toBe(400);
      expect((await share(point(Date.now() + 60_000))).status).toBe(400);
      const { rows } = await ctx
        .pool()
        .query("SELECT * FROM viagens_localizacoes");
      expect(rows).toHaveLength(0);
    });

    it("mantém apenas o ponto mais novo e restringe a consulta ao gestor", async () => {
      const empty = await monitor();
      expect(empty.status).toBe(200);
      expect((await empty.json()).message).toEqual([
        expect.objectContaining({ id: ctx.trip, localizacao: null }),
      ]);
      await transition("Em deslocamento");
      const now = Date.now();
      const initial = await share(point(now - 10_000));
      expect(initial.status).toBe(200);
      expect(initial.headers.get("cache-control")).toBe("no-store");
      const latest = { ...point(now), latitude: -10.94 };
      const updated = await share(latest);
      expect(updated.status).toBe(200);
      expect((await updated.json()).message).toEqual({ atualizada: true });
      const late = await share(point(now - 5_000));
      expect(late.status).toBe(200);
      expect((await late.json()).message).toEqual({ atualizada: false });
      const response = await monitor();
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const { message } = await response.json();
      expect(message).toEqual([
        expect.objectContaining({
          id: ctx.trip,
          localizacao: { ...latest, medido_em: expect.any(String) },
        }),
      ]);
      expect(new Date(message[0].localizacao.medido_em).toISOString()).toBe(
        latest.medido_em,
      );
      expect((await monitor(ctx.driver)).status).toBe(403);
    });

    it.each(["Cancelada", "Finalizada"] as const)(
      "remove o GPS ao mudar a viagem para %s e impede novo envio",
      async (status) => {
        await transition("Em deslocamento");
        if (status === "Finalizada") await transition("Em andamento");
        expect((await share()).status).toBe(200);
        await transition(status);
        expect((await share()).status).toBe(409);
        const { rows } = await ctx
          .pool()
          .query("SELECT * FROM viagens_localizacoes");
        expect(rows).toHaveLength(0);
        const response = await monitor();
        expect(response.status).toBe(200);
        expect((await response.json()).message).toEqual([]);
      },
    );
  });
}
