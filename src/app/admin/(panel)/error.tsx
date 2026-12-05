// Tela de erro inesperado do painel, com botão para tentar de novo.
"use client";
import { ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";

export default function PanelError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState description="Ocorreu um erro inesperado. Tente novamente." action={<Button onClick={reset}>Tentar novamente</Button>} />;
}
