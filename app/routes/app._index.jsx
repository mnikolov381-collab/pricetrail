import { Form, useLoaderData, useActionData } from "react-router"; 
import { authenticate } from "../shopify.server";

const Q = `{shop{id
  manufacturer:metafield(namespace:"eu_compliance",key:"manufacturer"){value}
  rep:metafield(namespace:"eu_compliance",key:"eu_rep"){value}}}`;
  
const SET = `mutation($m:[MetafieldsSetInput!]!){metafieldsSet(metafields:$m){userErrors{message}}}`;

export const loader = async ({ request }) => {
  const { admin } = await authenticate.admin(request);
  
  const response = await admin.graphql(Q);
  const data = await response.json();
  return data.data.shop; 
};

export const action = async ({ request }) => {
  try {
    const { admin } = await authenticate.admin(request);
    const f = await request.formData();
    
    const shopData = await (await admin.graphql(Q)).json();
    const shopId = shopData.data.shop.id;

    const m = [
      { field: "manufacturer", key: "manufacturer" }, 
      { field: "rep", key: "eu_rep" }
    ].map(({ field, key }) => ({
      ownerId: shopId, 
      namespace: "eu_compliance", 
      key: key,
      type: "multi_line_text_field", 
      value: String(f.get(field) || "-"),
    }));

    const result = await admin.graphql(SET, { variables: { m } });
    const resultJson = await result.json();
    
    if (resultJson.data?.metafieldsSet?.userErrors?.length > 0) {
      return { ok: false, error: resultJson.data.metafieldsSet.userErrors[0].message };
    }

    return { ok: true, message: "Saved successfully!" }; 
  } catch (err) {
    return { ok: false, error: err.message || "An unknown error occurred" };
  }
};

export default function Index() {
  const s = useLoaderData();
  const actionData = useActionData(); 
  
  return (
    <div style={{ padding: 24, maxWidth: 560, fontFamily: "sans-serif" }}>
      <h1>EU Price &amp; Safety Notice</h1>
      
      {actionData?.ok === true && (
        <div style={{ padding: 10, background: "#d4edda", color: "#155724", marginBottom: 15, borderRadius: 4 }}>
          ✅ {actionData.message}
        </div>
      )}

      {actionData?.ok === false && (
        <div style={{ padding: 10, background: "#f8d7da", color: "#721c24", marginBottom: 15, borderRadius: 4 }}>
          ❌ Error: {actionData.error}
        </div>
      )}

      <Form method="post">
        <label>Manufacturer (name, address, email)<br />
          <textarea name="manufacturer" rows={3} style={{ width: "100%" }}
            defaultValue={s?.manufacturer?.value ?? ""} /></label>
        <br /><br />
        
        <label>EU responsible person<br />
          <textarea name="rep" rows={3} style={{ width: "100%" }}
            defaultValue={s?.rep?.value ?? ""} /></label>
        <br /><br />
        
        <button type="submit">Save</button>
      </Form>
    </div>
  );
}