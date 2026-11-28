import { useLoaderData, useFetcher } from "react-router";
import { authenticate } from "../shopify.server";

const PLAN_NAME = "Basic Plan";

export const loader = async ({ request }) => {
  const { billing } = await authenticate.admin(request);
  
  const { hasActivePayment, appSubscriptions } = await billing.check({
    plans: [PLAN_NAME],
    isTest: true, 
  });

  if (hasActivePayment) {
    return { hasActivePayment: true, plan: appSubscriptions[0].name };
  }

  return { hasActivePayment: false };
};

export const action = async ({ request }) => {
  const { admin, session } = await authenticate.admin(request);
  
  try {
    const storeHandle = session.shop.replace('.myshopify.com', '');
    const returnUrl = `https://admin.shopify.com/store/${storeHandle}/apps/pricetrail-eu-price-safety/app`;

    // Using the raw GraphQL API to bypass the broken billing.request() method
    const response = await admin.graphql(
      `#graphql
      mutation AppSubscriptionCreate($name: String!, $lineItems: [AppSubscriptionLineItemInput!]!, $returnUrl: URL!, $test: Boolean) {
        appSubscriptionCreate(name: $name, returnUrl: $returnUrl, lineItems: $lineItems, test: $test) {
          confirmationUrl
          userErrors {
            field
            message
          }
        }
      }`,
      {
        variables: {
          name: PLAN_NAME,
          returnUrl: returnUrl,
          test: true,
          lineItems: [
            {
              plan: {
                appRecurringPricingDetails: {
                  price: { amount: 5.00, currencyCode: "USD" },
                  interval: "EVERY_30_DAYS",
                },
              },
            },
          ],
        },
      }
    );

    const responseJson = await response.json();
    
    if (responseJson.data?.appSubscriptionCreate?.userErrors?.length > 0) {
      return { error: responseJson.data.appSubscriptionCreate.userErrors[0].message };
    }

    const confirmationUrl = responseJson.data?.appSubscriptionCreate?.confirmationUrl;
    
    if (confirmationUrl) {
      // Redirect the merchant to Shopify's payment confirmation page
      return { confirmationUrl };
    }

    return { error: "Could not get confirmation URL from Shopify" };
  } catch (error) {
    console.error("BILLING_ERROR:", error);
    return { error: error.message || "Unknown billing error" };
  }
};

export default function Billing() {
  const data = useLoaderData();
  const fetcher = useFetcher();
  
  const error = fetcher.data?.error;
  const confirmationUrl = fetcher.data?.confirmationUrl;

  // If Shopify returned a confirmation URL, redirect the browser to it
  if (confirmationUrl && typeof window !== "undefined") {
    window.open(confirmationUrl, "_top");
  }

  if (data.hasActivePayment) {
    return (
      <div style={{ padding: 24 }}>
        <h1>Subscription Active</h1>
        <p>You are currently on the <strong>{data.plan}</strong> plan.</p>
        <a href="/app">Go to App Dashboard</a>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 600, fontFamily: "sans-serif" }}>
      <h1>Upgrade to PriceTrail Pro</h1>
      <p>Ensure your store is fully compliant with EU GPSR regulations.</p>
      
      {error && (
        <div style={{ padding: 10, background: "#f8d7da", color: "#721c24", marginBottom: 15, borderRadius: 4 }}>
          ❌ Billing Error: {error}
        </div>
      )}

      <div style={{ border: "1px solid #ccc", padding: 20, borderRadius: 8, marginTop: 20 }}>
        <h2>{PLAN_NAME}</h2>
        <h3 style={{ fontSize: "24px" }}>$5.00 / month</h3>
        <p>7-day free trial</p>
        <ul>
          <li>Unlimited products</li>
          <li>Automatic 30-day price history</li>
          <li>EU GPSR safety notices</li>
        </ul>
        
        <fetcher.Form method="post">
          <button 
            type="submit" 
            disabled={fetcher.state === "submitting"}
            style={{ padding: "10px 20px", background: "#008060", color: "white", border: "none", borderRadius: 4, cursor: "pointer", fontSize: "16px" }}
          >
            {fetcher.state === "submitting" ? "Processing..." : "Start Free Trial"}
          </button>
        </fetcher.Form>
      </div>
    </div>
  );
}