// Validação da configuração de backup (frequência, horário, fuso e retenção) e o padrão aprovado: diário às 03:00, 7/4/3 cópias.
// O worker valida de novo com as mesmas regras.
import { z } from "zod";

export const BACKUP_NAME_RE = /^bertcruz3d_backup_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_(daily|weekly|monthly|manual)_[a-f0-9]{8}\.tar\.gz$/;
export const FREQUENCIES = ["daily", "twice_daily", "weekly"] as const;
export const FREQUENCY_LABEL: Record<(typeof FREQUENCIES)[number], string> = { daily: "Diária", twice_daily: "Duas vezes ao dia", weekly: "Semanal" };
export const WEEKDAYS = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];

const timezone = z.string().refine((tz) => { try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; } }, "Fuso horário inválido.");
const keep = (max: number) => z.number({ error: "Informe um número." }).int("Informe um número inteiro.").min(1, "Mínimo 1.").max(max, `Máximo ${max}.`);

// Mesmas regras do worker (que valida novamente ao ler o arquivo).
export const backupConfigSchema = z.object({
  enabled: z.boolean({ error: "Informe se o backup automático está ativo." }),
  frequency: z.enum(FREQUENCIES, { error: "Frequência inválida." }),
  time: z.string({ error: "Informe o horário." }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido (HH:MM)."),
  weekday: z.number().int().min(0).max(6),
  timezone,
  retention: z.object({ daily: keep(60), weekly: keep(52), monthly: keep(36) }).strict(),
}).strict();

export type BackupConfig = z.infer<typeof backupConfigSchema>;
export const DEFAULT_BACKUP_CONFIG: BackupConfig = { enabled: true, frequency: "daily", time: "03:00", weekday: 0, timezone: "America/Sao_Paulo", retention: { daily: 7, weekly: 4, monthly: 3 } };
