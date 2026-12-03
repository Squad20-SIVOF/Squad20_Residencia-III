import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { pool } from "../db";
import profileModel from "../models/profileModel";
import notifRoutes from "./notifRoutes";

jest.mock("../db", () => ({ pool: { query: jest.fn() } }));
jest.mock("../models/profileModel", () => ({
  __esModule: true,
  default: { permissions: jest.fn() },
}));

test("autoriza somente a consulta das próprias decisões para o solicitante", async () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const app = express();
  app.use((req, _res, next) => {
    if (req.headers.authorization) Object.assign(req, { user: { id: userId } });
    next();
  });
  app.use("/notification", notifRoutes);
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/notification`;
    const decisions = `${base}/decisoes-de-viagem`;
    const headers = { Authorization: "teste" };
    expect((await fetch(decisions)).status).toBe(401);
    jest.mocked(profileModel.permissions).mockResolvedValue([]);
    expect((await fetch(decisions, { headers })).status).toBe(403);

    jest
      .mocked(profileModel.permissions)
      .mockResolvedValue(["solicitacoes:ler-proprias"]);
    expect((await fetch(base, { headers })).status).toBe(403);
    expect(pool.query).not.toHaveBeenCalled();

    const message = `Sua solicitação #${userId} foi aprovada e uma viagem foi agendada.`;
    jest
      .mocked(pool.query)
      .mockResolvedValue({ rows: [{ mensagem: message }] } as never);
    const response = await fetch(decisions, { headers });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      message: [{ mensagem: message }],
    });
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringMatching(/usuario_id = \$1[\s\S]*mensagem ~\* \$2/),
      [userId, expect.stringContaining("(aprovada|recusada)")],
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
