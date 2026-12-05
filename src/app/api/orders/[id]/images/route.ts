// GET lista as imagens da venda (com URLs assinadas); POST envia uma nova imagem (multipart).
import { adminRoute } from "@/lib/api";
import { readImageForm } from "@/modules/orders/images/http";
import { addImage, listImages } from "@/modules/orders/images/service";
import { orderIdOf } from "@/modules/orders/ids";

export const GET = adminRoute(async (_r, _a, ctx) => Response.json(await listImages(await orderIdOf(ctx))));

export const POST = adminRoute(async (req, admin, ctx) => {
  const orderId = await orderIdOf(ctx);
  const f = await readImageForm(req);
  const { image, created } = await addImage(orderId, admin.profileId, { buffer: f.buffer, type: f.type, name: f.name }, f.id);
  return Response.json(image, { status: created ? 201 : 200 });
});
