// PATCH define a imagem como principal da venda.
import { adminRoute } from "@/lib/api";
import { uuidParam } from "@/modules/orders/images/http";
import { setPrimary } from "@/modules/orders/images/service";
import { orderIdOf } from "@/modules/orders/ids";

export const PATCH = adminRoute(async (_r, _a, ctx) => Response.json(await setPrimary(await orderIdOf(ctx), await uuidParam(ctx.params, "imageId"))));
