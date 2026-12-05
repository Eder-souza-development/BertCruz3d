// Aviso 'alterações não salvas' ao tentar sair de um formulário modificado.
"use client";
import { ConfirmDialog } from "./confirm-dialog";

export function UnsavedChangesDialog({ open, onOpenChange, onDiscard }: { open: boolean; onOpenChange: (o: boolean) => void; onDiscard: () => void }) {
  return <ConfirmDialog open={open} onOpenChange={onOpenChange} destructive title="Descartar alterações?" confirmLabel="Descartar"
    cancelLabel="Continuar editando" description="Há alterações não salvas. Se sair agora, elas serão perdidas." onConfirm={onDiscard} />;
}
