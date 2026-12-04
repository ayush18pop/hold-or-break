/** Local demo: the page talks to demo/serve.mjs (anvil + the real contracts) through these rewrites.
 *  Set DEMO_URL to point elsewhere, or NEXT_PUBLIC_CONFIG_URL for a deployed backend (see docs/briefs/backend.md). */
const DEMO = process.env.DEMO_URL || 'http://127.0.0.1:5173';
export default {
  reactStrictMode: true,
  devIndicators: false,
  async rewrites() {
    return [
      { source: '/rpc', destination: `${DEMO}/rpc` },
      { source: '/chain/:path*', destination: `${DEMO}/chain/:path*` },
    ];
  },
};
