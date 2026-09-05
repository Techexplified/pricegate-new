import type { Config } from "@react-router/dev/config";

export default {
  // Allow action submissions originating from Shopify Admin embedded iframes
  allowedActionOrigins: [
    "admin.shopify.com",
    "*.admin.shopify.com",
    "*.shopify.com",
    "*.myshopify.com",
    "*.spin.dev",
    "*.shopifycloud.com",
    "localhost:*",
    "127.0.0.1:*",
    "localhost",
    "127.0.0.1",
    "**",
  ],
} satisfies Config;
