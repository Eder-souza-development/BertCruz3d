// Valida o filtro do dashboard (período e, no personalizado, datas inicial e final válidas e em ordem).
import { z } from "zod";
import { isValidIsoDate } from "@/lib/dates";
import { PERIODS } from "./period";

export const dashboardQuerySchema = z
  .object({
    period: z.enum(PERIODS, { error: "Período inválido." }).default("all"),
    startDate: z.string().refine(isValidIsoDate, "Data inicial inválida.").optional(),
    endDate: z.string().refine(isValidIsoDate, "Data final inválida.").optional(),
  })
  .superRefine((v, ctx) => {
    if (v.period !== "custom") return;
    if (!v.startDate) ctx.addIssue({ code: "custom", path: ["startDate"], message: "Informe a data inicial." });
    if (!v.endDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Informe a data final." });
    if (v.startDate && v.endDate && v.startDate > v.endDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "A data final deve ser igual ou posterior à inicial." });
  });

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
