import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../db.js", () => ({
  prisma: {
    organizationSubscription: {
      findMany: vi.fn(),
    },
  },
}));

import { prisma } from "../../db.js";
import {
  listEligibleMonthlyInsightOrgIds,
  runMonthlyInsightsJob,
} from "./monthly-insight-job.js";

const originalKey = process.env.GROQ_API_KEY;

beforeEach(() => {
  delete process.env.GROQ_API_KEY;
  vi.mocked(prisma.organizationSubscription.findMany).mockReset();
});

afterEach(() => {
  if (originalKey === undefined) delete process.env.GROQ_API_KEY;
  else process.env.GROQ_API_KEY = originalKey;
});

describe("job do insight mensal", () => {
  it("não chama o provedor quando a chave não está no ambiente", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const generate = vi.fn();
    const result = await runMonthlyInsightsJob({
      now: new Date("2026-12-01T09:00:00.000Z"),
      generate,
    });
    expect(result).toMatchObject({
      periodKey: "2026-11",
      considered: 0,
      generated: 0,
      skippedReason: "not_configured",
    });
    expect(generate).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(prisma.organizationSubscription.findMany).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("só inclui plano com reports_ai e recorta a organização pedida", async () => {
    vi.mocked(prisma.organizationSubscription.findMany).mockResolvedValue([
      { organizationId: "biz", planId: "business" },
      { organizationId: "start", planId: "start" },
    ] as never);

    await expect(listEligibleMonthlyInsightOrgIds()).resolves.toEqual(["biz"]);
    const where = vi.mocked(prisma.organizationSubscription.findMany).mock
      .calls[0]?.[0].where;
    expect(where).toMatchObject({
      organization: { accessStatus: { in: ["ACTIVE", "PAST_DUE"] } },
    });

    await listEligibleMonthlyInsightOrgIds("biz");
    expect(
      vi.mocked(prisma.organizationSubscription.findMany).mock.calls[1]?.[0]
        .where,
    ).toMatchObject({ organizationId: "biz" });
  });

  it("gera uma vez por organização elegível com o provedor injetado", async () => {
    const generate = vi
      .fn()
      .mockResolvedValueOnce({ outcome: "generated", latest: {} })
      .mockResolvedValueOnce({ outcome: "skipped", reason: "already_generated", latest: null });
    const result = await runMonthlyInsightsJob({
      now: new Date("2026-12-01T09:00:00.000Z"),
      provider: {
        id: "groq",
        complete: vi.fn(),
        stream: async function* () {},
      },
      listOrgIds: async () => ["org-1", "org-2"],
      generate,
    });
    expect(result).toMatchObject({
      periodKey: "2026-11",
      considered: 2,
      generated: 1,
      skipped: 1,
      failed: 0,
    });
    expect(generate).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        organizationId: "org-1",
        source: "cron",
        periodKey: "2026-11",
        skipPlanCheck: true,
      }),
    );
    expect(generate).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ organizationId: "org-2" }),
    );
  });
});
