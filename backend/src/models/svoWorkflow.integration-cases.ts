import { setTimeout as delay } from "node:timers/promises";
import type { Pool } from "pg";

const attendances = "/svo/atendimentos";
const foto =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR7sAAAAASUVORK5CYII=";

interface Context {
  pool: () => Pool;
  base: () => string;
  attendant: string;
  driver: string;
  driverUser: string;
  vehicle: string;
}

export function registerSvoWorkflowCases(ctx: Context) {
  const call = async (
    path: string,
    method = "GET",
    body?: unknown,
    user = ctx.attendant,
  ) => {
    const { createSession } = await import("../auth/session");
    const { token } = await createSession(user);
    return fetch(`${ctx.base()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  };
  const register = async () => {
    const response = await call(attendances, "POST", {
      falecido_nome: null,
      solicitante_nome: "Contato de teste",
      solicitante_telefone: "79999991234",
      endereco_ocorrencia: "Endereço de teste, 100",
    });
    expect(response.status).toBe(201);
    const { message } = await response.json();
    return message.id as string;
  };
  const approve = (id: string) =>
    call(`${attendances}/${id}/aprovar`, "PATCH", {
      veiculo_id: ctx.vehicle,
      motorista_id: ctx.driver,
    });
  const approveTrip = async (id: string) => {
    const response = await approve(id);
    expect(response.status).toBe(200);
    const { message } = await response.json();
    expect(message).toMatchObject({
      atendimento_svo_id: id,
      motorista_id: ctx.driver,
      veiculo_id: ctx.vehicle,
      status: "Agendada",
    });
    return message.id as string;
  };
  const cancel = (id: string) =>
    call(`${attendances}/${id}/cancelar`, "PATCH", {
      motivo: "Atendimento encerrado pelo atendente SVO",
    });
  const panel = (trip: string, action: "iniciar" | "finalizar", km: number) =>
    call(
      `/motorista/viagens/${trip}/${action}`,
      "POST",
      { km, foto },
      ctx.driverUser,
    );
  const arrive = (trip: string) =>
    call(
      `/viagens/${trip}/status`,
      "PATCH",
      { status: "Em andamento" },
      ctx.driverUser,
    );
  const detail = async (id: string) => {
    const response = await call(`${attendances}/${id}`);
    expect(response.status).toBe(200);
    return (await response.json()).message;
  };

  const waitForBlockedBackend = async (blocker: number) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      const { rows } = await ctx.pool().query<{ pid: number }>(
        `SELECT pid FROM pg_stat_activity
         WHERE datname = current_database()
           AND $1::integer = ANY(pg_blocking_pids(pid))`,
        [blocker],
      );
      if (rows[0]) return rows[0].pid;
      await delay(20);
    }
    throw new Error(
      "A operação não aguardou o bloqueio esperado no PostgreSQL",
    );
  };

  describe("atendimentos SVO", () => {
    beforeEach(async () => {
      await ctx.pool().query("DELETE FROM viagens");
    });

    it("aprova e sincroniza o atendimento até a conclusão no app do motorista", async () => {
      const id = await register();
      const trip = await approveTrip(id);
      const assigned = await call(
        `/motorista/viagens/${trip}`,
        "GET",
        undefined,
        ctx.driverUser,
      );
      expect(assigned.status).toBe(200);
      expect((await assigned.json()).message).toMatchObject({
        id: trip,
        categoria: "SVO",
        status: "Agendada",
      });

      expect((await panel(trip, "iniciar", 10)).status).toBe(200);
      expect((await arrive(trip)).status).toBe(200);
      expect((await panel(trip, "finalizar", 20)).status).toBe(200);

      expect(await detail(id)).toMatchObject({
        viagem_id: trip,
        viagem_status: "Finalizada",
        status: "Finalizada",
        historico: [
          { status_anterior: null, status_novo: "Registrada" },
          { status_anterior: "Registrada", status_novo: "Agendada" },
          { status_anterior: "Agendada", status_novo: "Em deslocamento" },
          { status_anterior: "Em deslocamento", status_novo: "Em andamento" },
          { status_anterior: "Em andamento", status_novo: "Finalizada" },
        ],
      });
    });

    it("permite ao atendente SVO cancelar um atendimento em andamento e reaproveitar os recursos", async () => {
      const id = await register();
      const trip = await approveTrip(id);
      expect((await panel(trip, "iniciar", 10)).status).toBe(200);
      expect((await arrive(trip)).status).toBe(200);
      expect((await cancel(id)).status).toBe(200);
      expect(await detail(id)).toMatchObject({
        viagem_id: trip,
        viagem_status: "Cancelada",
        status: "Cancelada",
      });
      expect((await detail(id)).historico.at(-1)).toMatchObject({
        status_anterior: "Em andamento",
        status_novo: "Cancelada",
        motivo: "Atendimento encerrado pelo atendente SVO",
      });
      await approveTrip(await register());
    });

    it("serializa o início pelo motorista e o cancelamento pelo atendente SVO", async () => {
      const id = await register();
      const trip = await approveTrip(id);
      const blocker = await ctx.pool().connect();
      const pending: Promise<Response>[] = [];
      try {
        await blocker.query("BEGIN");
        await blocker.query("SELECT id FROM veiculos WHERE id=$1 FOR UPDATE", [
          ctx.vehicle,
        ]);
        const { rows } = await blocker.query<{ pid: number }>(
          "SELECT pg_backend_pid() AS pid",
        );
        const starting = panel(trip, "iniciar", 10);
        pending.push(starting);
        // O início já determinou a viagem e aguarda a leitura do veículo.
        const capturePid = await waitForBlockedBackend(rows[0].pid);
        const cancelling = cancel(id);
        pending.push(cancelling);
        await waitForBlockedBackend(capturePid);
        await blocker.query("COMMIT");

        const responses = await Promise.all(pending);
        expect(responses.map((response) => response.status)).toEqual([
          200, 200,
        ]);
        const attendance = await detail(id);
        expect(attendance).toMatchObject({
          status: "Cancelada",
          viagem_status: "Cancelada",
        });
        expect(attendance.historico.at(-1)).toMatchObject({
          status_anterior: "Em deslocamento",
          status_novo: "Cancelada",
        });
      } finally {
        await blocker.query("ROLLBACK");
        blocker.release();
        await Promise.allSettled(pending);
      }
    }, 15000);

    it("lista atendimentos por status sem duplicar a viagem nem reservar recursos ocupados", async () => {
      const first = await register();
      const second = await register();
      const rejected = await register();
      const cancelled = await register();
      await approveTrip(first);
      expect((await approve(first)).status).toBe(409);
      expect((await approve(second)).status).toBe(409);
      expect(
        (
          await call(`${attendances}/${rejected}/recusar`, "PATCH", {
            motivo: "Fora do escopo do atendimento",
          })
        ).status,
      ).toBe(200);
      expect((await cancel(cancelled)).status).toBe(200);

      for (const [status, ids] of [
        ["", [second]],
        ["Agendada", [first]],
        ["Recusada", [rejected]],
        ["Cancelada", [cancelled]],
        ["todas", [first, second, rejected, cancelled]],
      ] as const) {
        const query = status ? `?status=${encodeURIComponent(status)}` : "";
        const response = await call(`${attendances}${query}`);
        expect(response.status).toBe(200);
        const { message } = await response.json();
        expect(message.total).toBe(ids.length);
        expect(message.dados.map((item: { id: string }) => item.id)).toEqual(
          expect.arrayContaining(ids),
        );
      }
      const { rows } = await ctx
        .pool()
        .query("SELECT atendimento_svo_id FROM viagens");
      expect(rows).toEqual([{ atendimento_svo_id: first }]);
    });
  });
}
