// The built-in sample: a realistic public storefront's homepage markup, reduced
// to the signals the analyzer reads (theme JSON, app signatures, product
// pricing, currency). Synthetic markup, no private data.

export const SAMPLE_STORE_URL = "https://sample-store.example.com/";
export const SAMPLE_STORE_NAME = "sample-store.example.com";

// The approved public-URL success case: a real, public Shopify storefront the
// server endpoint fetches itself (no local content is ever sent).
export const SAMPLE_PUBLIC_URL = "https://www.allbirds.com";

export const SAMPLE_STORE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>The Sample Mercantile — Everyday carry, made well</title>
  <meta name="description" content="Canvas bags, brass hooks and notebooks from a small workshop.">
  <script>window.Shopify={shop:"sample-store.example.com",theme:{"id":133845456913,"name":"Dawn","version":"4.2.1","theme_store_id":1429,role:"main"}};</script>
  <script>window.ShopifyAnalytics={config:{trekkieAppVersion:"pr_1042"}};</script>
  <script defer src="https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=SAMPLE"></script>
  <script defer src="https://cdn.judge.me/assets/installed.js?shop=sample-store.example.com"></script>
  <script defer src="https://www.googletagmanager.com/gtag/js?id=G-SAMPLE1234"></script>
  <script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};t=b.createElement(e);t.async=!0;
  t.src=v;f.fbq=t;}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');</script>
  <link rel="stylesheet" href="/themes/dawn/assets/base.css?v=421">
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": "Waxed Canvas Field Bag",
    "description": "A 14oz waxed canvas day bag with a brass zip.",
    "brand": {"@type": "Brand", "name": "Sample Mercantile"},
    "sku": "SMB-001",
    "offers": {
      "@type": "Offer",
      "price": "68.00",
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock"
    }
  }
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": "Brass Wall Hooks, set of four",
    "sku": "SMH-010",
    "offers": {"@type": "Offer", "price": "24.00", "priceCurrency": "USD", "availability": "https://schema.org/InStock"}
  }
  </script>
</head>
<body class="template-index">
  <header class="shopify-section header">
    <nav><a href="/collections/all">Shop all</a><a href="/pages/about">About</a></nav>
  </header>
  <main>
    <section class="shopify-section featured-products">
      <ul class="product-grid">
        <li class="card">
          <h3>Waxed Canvas Field Bag</h3>
          <span class="price-item">$68.00</span>
          <form action="/cart/add" method="post"><button type="submit">Add to cart</button></form>
        </li>
        <li class="card">
          <h3>Brass Wall Hooks, set of four</h3>
          <span class="price-item">$24.00</span>
        </li>
        <li class="card">
          <h3>Recycled Notebook, three-pack</h3>
          <span class="price-item">$18.50</span>
        </li>
      </ul>
    </section>
  </main>
  <footer><small>© The Sample Mercantile. Powered by a small workshop.</small></footer>
</body>
</html>`;
