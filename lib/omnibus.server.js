// Records every variant price change and publishes the "lowest price in the
// 30 days BEFORE the current price took effect" to a variant metafield.
const DAY = 864e5;
const SET = `mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}`;

export async function recordAndPublish({ admin, shop, payload, db }) {
  const writes = [];
  for (const v of payload.variants ?? []) {
    const variantId = String(v.id);
    const price = Number(v.price);
    const last = await db.priceHistory.findFirst({
      where: { shop, variantId }, orderBy: { at: "desc" },
    });
    // Unchanged price: do nothing. This also stops a webhook loop, because
    // our own metafield write triggers products/update again.
    if (last && last.price === price) continue;
    const cur = await db.priceHistory.create({ data: { shop, variantId, price } });
    if (!last) continue; // first time we see this variant: no history yet

    const from = new Date(cur.at.getTime() - 30 * DAY);
    const rows = await db.priceHistory.findMany({
      where: { shop, variantId, at: { lt: cur.at } }, orderBy: { at: "asc" },
    });
    const before = rows.filter((r) => r.at < from).at(-1); // price in effect at window start
    const prices = [before, ...rows.filter((r) => r.at >= from)]
      .filter(Boolean).map((r) => r.price);
    if (!prices.length) continue;
    writes.push({
      ownerId: `gid://shopify/ProductVariant/${variantId}`,
      namespace: "eu_compliance", key: "lowest_price",
      type: "number_decimal", value: String(Math.min(...prices)),
    });
  }
  for (let i = 0; i < writes.length; i += 25)
    await admin.graphql(SET, { variables: { m: writes.slice(i, i + 25) } });
}
