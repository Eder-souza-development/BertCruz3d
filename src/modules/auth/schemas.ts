// Validações Zod dos formulários de login, recuperação e nova senha.
import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(254),
  password: z.string().min(1, "Informe a senha.").max(200),
});

export const recoverySchema = z.object({
  email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(254),
});

export const newPasswordSchema = z
  .object({
    password: z.string().min(8, "A senha deve ter ao menos 8 caracteres.").max(200),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "As senhas não conferem." });
