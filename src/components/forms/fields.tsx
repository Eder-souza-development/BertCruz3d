// Campos de formulário com rótulo, dica e mensagem de erro acessíveis (FormInput, FormTextarea, FormFieldError).
"use client";
import { forwardRef, type ComponentProps, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function FormFieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return <p id={id} role="alert" className="text-sm text-red-600">{message}</p>;
}

function Field({ id, label, required, error, hint, children }: { id: string; label: string; required?: boolean; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}{required && <span aria-hidden className="text-red-600"> *</span>}</Label>
      {children}
      {hint && !error && <p className="text-xs text-muted-foreground">{hint}</p>}
      <FormFieldError id={`${id}-error`} message={error} />
    </div>
  );
}

type Base = { id: string; label: string; error?: string; hint?: string };

export const FormInput = forwardRef<HTMLInputElement, Base & ComponentProps<"input">>(function FormInput({ id, label, error, hint, required, ...p }, ref) {
  return <Field id={id} label={label} required={required} error={error} hint={hint}>
    <Input ref={ref} id={id} required={required} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...p} />
  </Field>;
});

export const FormTextarea = forwardRef<HTMLTextAreaElement, Base & ComponentProps<"textarea">>(function FormTextarea({ id, label, error, hint, required, ...p }, ref) {
  return <Field id={id} label={label} required={required} error={error} hint={hint}>
    <Textarea ref={ref} id={id} required={required} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...p} />
  </Field>;
});
