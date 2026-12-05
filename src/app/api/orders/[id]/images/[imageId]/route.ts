// PUT substitui e DELETE remove uma imagem da venda.
import { adminRoute } from "@/lib/api";
import { readImageForm, uuidParam } from "@/modules/orders/images/http";
import { deleteImage, replaceImage } from "@/modules/orders/images/service";
import { orderIdOf } from "@/modules/orders/ids";

export const PUT = adminRoute(async (req, admin, ctx) => {
  const orderId = await orderIdOf(ctx);
  const imageId = await uuidParam(ctx.params, "imageId");
  const f = await readImageForm(req);
  return Response.json(await replaceImage(orderId, imageId, admin.profileId, { buffer: f.buffer, type: f.type, name: f.name }));
});

export const DELETE = adminRoute(async (_r, _a, ctx) => {
  await deleteImage(await orderIdOf(ctx), await uuidParam(ctx.params, "imageId"));
  return new Response(null, { status: 204 });
});
