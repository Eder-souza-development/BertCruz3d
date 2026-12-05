// Regras de status da venda: só 4 transições são permitidas e COMPLETED↔CANCELLED nunca é direto. Vendas canceladas não são editáveis.
export type OrderStatus = "PENDING" | "COMPLETED" | "CANCELLED";

// As quatro transicoes autorizadas. COMPLETED <-> CANCELLED nunca e direto.
const ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["COMPLETED", "CANCELLED"],
  COMPLETED: ["PENDING"],
  CANCELLED: ["PENDING"],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) => ALLOWED[from].includes(to);
/** Dados e imagens so podem ser editados em vendas PENDING e COMPLETED. */
export const canEdit = (s: OrderStatus) => s !== "CANCELLED";
export const STATUS_LABEL: Record<OrderStatus, string> = { PENDING: "A fazer", COMPLETED: "Concluída", CANCELLED: "Cancelada" };
