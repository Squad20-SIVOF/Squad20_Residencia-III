import { Router, type RequestHandler } from "express";
import service from "../service/svo/svoPublicLinkService";
import { createHandler, idFrom } from "../utils/controllerUtils";

const router = Router();
// Limita consultas por IP antes de consultar tokens e provedores externos.
const requests = new Map<string, { count: number; reset: number }>();
const limit: RequestHandler = (req, res, next) => {
  const now = Date.now();
  const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
  const bucket = requests.get(key);
  if (!bucket || bucket.reset <= now)
    requests.set(key, { count: 1, reset: now + 60_000 });
  else if (++bucket.count > 30) {
    res.setHeader("Retry-After", "60");
    res.status(429).json({ message: "Muitas consultas. Aguarde um minuto." });
    return;
  }
  if (requests.size > 10000)
    for (const [ip, item] of requests)
      if (item.reset <= now) requests.delete(ip);
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
};
const handle = createHandler("Não foi possível concluir a solicitação SVO", {
  noStore: true,
  logError: false,
});
router.use(limit);
router.get(
  "/:token",
  handle((req) => service.get(idFrom(req, "token"))),
);
router.post(
  "/:token",
  handle((req) => service.submit(idFrom(req, "token"), req.body)),
);
router.post(
  "/:token/enderecos",
  handle((req) => service.searchAddresses(idFrom(req, "token"), req.body)),
);
export default router;
