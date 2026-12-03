import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { type PoolClient } from "pg";
import { driverSchema } from "../src/middleware/validations/schemas/driverSchema";
import { fleetSchema } from "../src/middleware/validations/schemas/fleetSchema";
import { vehicleSchema } from "../src/middleware/validations/schemas/vehicleSchema";
import { pool } from "../src/db";

const importedDriverSchema = driverSchema
  .extend({
    frota: fleetSchema.nullable(),
    ativo: z.boolean(),
    motorista_coringa: z.boolean(),
    veiculos: z.array(z.string().trim().toUpperCase().min(1).max(10)),
  })
  .refine((driver) => driver.motorista_coringa || driver.frota !== null, {
    message: "Informe uma frota para motoristas que não são coringas.",
    path: ["frota"],
  });

const importDocumentSchema = z
  .object({
    vehicles: z.array(z.unknown()),
    drivers: z.array(z.unknown()),
  })
  .strict()
  .refine((value) => value.vehicles.length + value.drivers.length > 0, {
    message: "Inclua pelo menos um veiculo ou motorista.",
  });

type DriverInput = z.infer<typeof importedDriverSchema>;
type VehicleInput = z.infer<typeof vehicleSchema> & {
  frota: z.infer<typeof fleetSchema>;
  ativo: boolean;
};

const repositoryRoot = resolve(__dirname, "../..");
const requiredColumns: Record<string, string[]> = {
  veiculos: [
    "placa",
    "modelo",
    "tipo_combustivel",
    "capacidade_maxima",
    "quilometragem",
    "ultimo_km_alertado",
    "frota",
    "exclusivo_svo",
    "identificacao",
    "marca",
    "proxima_vistoria",
    "checklist_vistoria",
    "ativo",
    "foto",
  ],
  motoristas: [
    "nome",
    "cpf",
    "cnh",
    "categoria",
    "validade_cnh",
    "motorista_coringa",
    "frota",
    "telefone",
    "email",
    "foto",
  ],
  motoristas_veiculos: ["motorista_id", "veiculo_id"],
};

function parseArguments(args: string[]) {
  let file: string | undefined;
  let apply = false;
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--file" && args[index + 1]) {
      file = args[index + 1];
      index += 1;
    } else if (args[index] === "--apply") {
      apply = true;
    } else {
      throw new Error("Use --file <caminho-json> e --apply para executar.");
    }
  }
  if (!file || !apply) {
    throw new Error(
      "Importacao exige --file <caminho-json> e confirmacao --apply.",
    );
  }
  const absoluteFile = resolve(
    isAbsolute(file) ? file : resolve(process.cwd(), file),
  );
  const pathFromRoot = relative(repositoryRoot, absoluteFile);
  const isInsideRepository =
    pathFromRoot === "" ||
    (pathFromRoot !== ".." &&
      !pathFromRoot.startsWith(`..${sep}`) &&
      !isAbsolute(pathFromRoot));
  if (isInsideRepository) {
    throw new Error("Mantenha o arquivo com dados fora do repositorio.");
  }
  return absoluteFile;
}

function validateDocument(raw: unknown) {
  const envelope = importDocumentSchema.safeParse(raw);
  if (!envelope.success) {
    throw new Error(
      `Arquivo invalido: ${envelope.error.issues.map((issue) => issue.message).join(" ")}`,
    );
  }

  const vehicles = envelope.data.vehicles.map((value, index) => {
    if (
      !value ||
      typeof value !== "object" ||
      Array.isArray(value) ||
      Object.keys(value).some(
        (key) =>
          ![
            "identificacao",
            "marca",
            "foto",
            "proxima_vistoria",
            "checklist_vistoria",
            "placa",
            "modelo",
            "tipo_combustivel",
            "capacidade_maxima",
            "teto_gasto_mensal",
            "frota",
            "exclusivo_svo",
            "ativo",
            "quilometragem",
            "ultimo_km_alertado",
          ].includes(key),
      )
    ) {
      throw new Error(`Veiculo ${index + 1}: campo desconhecido.`);
    }
    const parsed = vehicleSchema.safeParse(value);
    if (!parsed.success) {
      const fields = parsed.error.issues.map(
        (issue) => issue.path.join(".") || "registro",
      );
      throw new Error(
        `Veiculo ${index + 1}: campos invalidos ou ausentes (${[...new Set(fields)].join(", ")}).`,
      );
    }
    const input = value as Record<string, unknown>;
    const fleet = fleetSchema.safeParse(input.frota);
    if (!fleet.success || typeof input.ativo !== "boolean") {
      throw new Error(
        `Veiculo ${index + 1}: informe frota valida e ativo como booleano.`,
      );
    }
    return {
      ...parsed.data,
      frota: fleet.data,
      ativo: input.ativo,
    } as VehicleInput;
  });

  const drivers = envelope.data.drivers.map((value, index) => {
    const parsed = importedDriverSchema.safeParse(value);
    if (!parsed.success) {
      const fields = parsed.error.issues.map(
        (issue) => issue.path.join(".") || "registro",
      );
      throw new Error(
        `Motorista ${index + 1}: campos invalidos ou ausentes (${[...new Set(fields)].join(", ")}).`,
      );
    }
    return parsed.data;
  });

  const unique = (values: string[], label: string) => {
    if (new Set(values).size !== values.length) {
      throw new Error(`O arquivo contem ${label} duplicado(s).`);
    }
  };
  unique(
    vehicles.map((vehicle) => vehicle.placa.toUpperCase()),
    "placa",
  );
  unique(
    drivers.map((driver) => driver.cpf),
    "CPF",
  );
  unique(
    drivers.map((driver) => driver.cnh),
    "CNH",
  );

  return { vehicles, drivers };
}

function same(left: unknown, right: unknown) {
  if (left instanceof Date)
    return left.toISOString().slice(0, 10) === String(right).slice(0, 10);
  if (typeof left === "number") return Number(left) === Number(right);
  return (left ?? null) === (right ?? null);
}

async function assertColumns(client: PoolClient) {
  const result = await client.query(
    `SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
    [Object.keys(requiredColumns)],
  );
  const available = new Set(
    result.rows.map((row) => `${row.table_name}.${row.column_name}`),
  );
  const missing = Object.entries(requiredColumns).flatMap(([table, columns]) =>
    columns
      .filter((column) => !available.has(`${table}.${column}`))
      .map((column) => `${table}.${column}`),
  );
  if (missing.length) {
    throw new Error(
      `Schema incompleto. Execute e confira as migrations antes da importacao: ${missing.join(", ")}.`,
    );
  }
}

async function upsertVehicle(client: PoolClient, vehicle: VehicleInput) {
  const result = await client.query(
    `INSERT INTO veiculos (modelo, placa, tipo_combustivel, capacidade_maxima,
      teto_gasto_mensal, quilometragem, ultimo_km_alertado, frota, exclusivo_svo,
      identificacao, marca, proxima_vistoria, checklist_vistoria, ativo, foto, status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,
        CASE WHEN $14 THEN 'Disponível' ELSE 'Inativo' END)
      ON CONFLICT (placa) DO NOTHING RETURNING id`,
    [
      vehicle.modelo,
      vehicle.placa.toUpperCase(),
      vehicle.tipo_combustivel,
      vehicle.capacidade_maxima,
      vehicle.teto_gasto_mensal ?? null,
      vehicle.quilometragem,
      vehicle.ultimo_km_alertado,
      vehicle.frota,
      vehicle.exclusivo_svo ?? false,
      vehicle.identificacao ?? null,
      vehicle.marca ?? null,
      vehicle.proxima_vistoria ?? null,
      JSON.stringify(vehicle.checklist_vistoria ?? []),
      vehicle.ativo,
      vehicle.foto ?? null,
    ],
  );
  if (result.rows[0]) return result.rows[0].id as string;

  const existing = await client.query(
    `SELECT id, modelo, tipo_combustivel, capacidade_maxima, teto_gasto_mensal,
      quilometragem, ultimo_km_alertado, frota, exclusivo_svo, identificacao,
      marca, proxima_vistoria::text AS proxima_vistoria, checklist_vistoria,
      ativo, foto, deletado_em
      FROM veiculos WHERE placa=$1 FOR UPDATE`,
    [vehicle.placa.toUpperCase()],
  );
  const row = existing.rows[0];
  const expected: Record<string, unknown> = {
    modelo: vehicle.modelo,
    tipo_combustivel: vehicle.tipo_combustivel,
    capacidade_maxima: vehicle.capacidade_maxima,
    teto_gasto_mensal: vehicle.teto_gasto_mensal ?? null,
    quilometragem: vehicle.quilometragem,
    ultimo_km_alertado: vehicle.ultimo_km_alertado,
    frota: vehicle.frota,
    exclusivo_svo: vehicle.exclusivo_svo ?? false,
    identificacao: vehicle.identificacao ?? null,
    marca: vehicle.marca ?? null,
    proxima_vistoria: vehicle.proxima_vistoria ?? null,
    ativo: vehicle.ativo,
  };
  if (
    !row ||
    Object.entries(expected).some(([key, value]) => !same(row[key], value)) ||
    row.deletado_em !== null ||
    (vehicle.checklist_vistoria !== undefined &&
      !isDeepStrictEqual(row.checklist_vistoria, vehicle.checklist_vistoria)) ||
    (vehicle.foto !== undefined && row.foto !== vehicle.foto)
  ) {
    throw new Error(
      "Placa ja cadastrada com dados diferentes; revise o arquivo antes de importar.",
    );
  }
  return row.id as string;
}

async function upsertDriver(client: PoolClient, driver: DriverInput) {
  const result = await client.query(
    `INSERT INTO motoristas (nome, cpf, cnh, categoria, validade_cnh,
      motorista_coringa, frota, telefone, email, foto, ativo)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
      ON CONFLICT DO NOTHING RETURNING id`,
    [
      driver.nome,
      driver.cpf,
      driver.cnh,
      driver.categoria,
      driver.validade_cnh,
      driver.motorista_coringa,
      driver.frota,
      driver.telefone ?? null,
      driver.email ?? null,
      driver.foto ?? null,
      driver.ativo,
    ],
  );
  if (result.rows[0]) return result.rows[0].id as string;

  const existing = await client.query(
    `SELECT id, nome, cpf, cnh, categoria, validade_cnh::text AS validade_cnh,
      motorista_coringa, frota, telefone, email, foto, ativo, deletado_em
      FROM motoristas WHERE cpf=$1 OR cnh=$2 FOR UPDATE`,
    [driver.cpf, driver.cnh],
  );
  const row = existing.rows[0];
  const expected: Record<string, unknown> = {
    nome: driver.nome,
    cpf: driver.cpf,
    cnh: driver.cnh,
    categoria: driver.categoria,
    validade_cnh: String(driver.validade_cnh).slice(0, 10),
    motorista_coringa: driver.motorista_coringa,
    frota: driver.frota,
    ativo: driver.ativo,
  };
  for (const key of ["telefone", "email", "foto"] as const) {
    if (driver[key] !== undefined) expected[key] = driver[key];
  }
  if (
    !row ||
    row.ativo !== true ||
    row.deletado_em !== null ||
    Object.entries(expected).some(([key, value]) => !same(row[key], value))
  ) {
    throw new Error(
      "CPF ou CNH ja cadastrado em registro diferente; revise o arquivo antes de importar.",
    );
  }
  return row.id as string;
}

async function main() {
  const file = parseArguments(process.argv.slice(2));
  const raw = JSON.parse(await readFile(file, "utf8")) as unknown;
  const { vehicles, drivers } = validateDocument(raw);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(203734441, 20)");
    await assertColumns(client);

    for (const vehicle of vehicles) {
      await upsertVehicle(client, vehicle);
    }

    for (const driver of drivers) {
      const driverId = await upsertDriver(client, driver);
      const linkedVehicles = await client.query(
        `SELECT id, placa FROM veiculos
          WHERE placa=ANY($1::text[]) AND ativo AND deletado_em IS NULL`,
        [driver.veiculos],
      );
      if (linkedVehicles.rows.length !== driver.veiculos.length) {
        throw new Error(
          "Motorista referencia placa ausente ou veiculo inativo; revise o arquivo.",
        );
      }
      for (const linked of linkedVehicles.rows) {
        await client.query(
          `INSERT INTO motoristas_veiculos (motorista_id, veiculo_id)
            VALUES ($1,$2) ON CONFLICT DO NOTHING`,
          [driverId, linked.id],
        );
      }
    }

    await client.query("COMMIT");
    console.log(
      `Importacao concluida: ${vehicles.length} veiculo(s), ${drivers.length} motorista(s).`,
    );
  } catch (error) {
    await client.query("ROLLBACK");
    if (
      error instanceof Error &&
      error.message.startsWith("Schema incompleto.")
    ) {
      console.error(error.message);
    } else if (
      error instanceof Error &&
      /revise|ja cadastrado|inativo/i.test(error.message)
    ) {
      console.error(error.message);
    } else {
      console.error(
        "Importacao cancelada; nenhuma alteracao foi confirmada. Verifique conexao e migrations.",
      );
    }
    process.exitCode = 1;
  } finally {
    client.release();
  }
}

main()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error
        ? error.message
        : "Arquivo de importacao invalido.",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
