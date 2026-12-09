import { buildApp } from "./app.js";
import { prisma } from "./db.js";
import "./load-env.js";
import { scheduleCustomerInactivationCron } from "./services/customer-inactivation-cron.js";
import { readEmailOutboundConfig } from "./services/email-send.js";
import { ensureFiscalCatalogImported } from "./services/fiscal/fiscal-catalog.js";
import { scheduleFiscalTransmitCron } from "./services/fiscal-transmit-cron.js";
import { scheduleMonthlyInsightsCron } from "./services/ai/monthly-insight-cron.js";
import { scheduleMorningBriefCron } from "./services/morning-brief-cron.js";
import { scheduleStockExpiryCron } from "./services/stock-expiry-cron.js";

const port = Number(process.env.API_PORT ?? 4000);
const host = process.env.API_HOST ?? "0.0.0.0";

function requireJwtEnv() {
  const a = process.env.JWT_SECRET?.trim();
  const r = process.env.JWT_REFRESH_SECRET?.trim();
  if (!a || !r) {
    console.error(
      "[pedidos-api] JWT_SECRET e JWT_REFRESH_SECRET são obrigatórios em apps/api/.env.",
    );
    process.exit(1);
  }
  if (a.length < 16 || r.length < 16) {
    console.error(
      "[pedidos-api] Cada segredo JWT deve ter pelo menos 16 caracteres.",
    );
    process.exit(1);
  }
}

requireJwtEnv();

const app = await buildApp();

try {
  await app.listen({ port, host });
  const userCount = await prisma.user.count();
  app.log.info(
    `[db] ${userCount} utilizador(es). Se for 0, na raiz do repo: pnpm db:seed`,
  );
  try {
    const catalog = await ensureFiscalCatalogImported();
    if (catalog.skipped) {
      app.log.info(`[fiscal-catalog] ${catalog.count} NCM(s) já no banco`);
    } else {
      app.log.info(
        `[fiscal-catalog] importados ${catalog.upserted} código(s) em ${catalog.files} arquivo(s)`,
      );
    }
  } catch (err) {
    app.log.error(err, "[fiscal-catalog] falha ao importar tabelas oficiais");
  }
  app.log.info(`API http://${host}:${port}`);
  const emailCfg = readEmailOutboundConfig();
  if (emailCfg) {
    app.log.info(`[email] ${emailCfg.provider} ativo · ${emailCfg.fromRaw}`);
  } else {
    app.log.warn(
      "[email] desligado: defina RESEND_API_KEY (ou SENDGRID_API_KEY) e EMAIL_FROM",
    );
  }
  scheduleStockExpiryCron(app.log);
  scheduleMorningBriefCron(app.log);
  scheduleMonthlyInsightsCron(app.log);
  scheduleFiscalTransmitCron(app.log);
  scheduleCustomerInactivationCron(app.log);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
