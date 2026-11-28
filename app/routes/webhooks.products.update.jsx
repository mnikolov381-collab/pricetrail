import { authenticate } from "../shopify.server";
import db from "../db.server";
import { recordAndPublish } from "../../lib/omnibus.server";

export const action = async ({ request }) => {
  const { shop, payload, admin } = await authenticate.webhook(request);
  if (admin) await recordAndPublish({ admin, shop, payload, db });
  return new Response();
};