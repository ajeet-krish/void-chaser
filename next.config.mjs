/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  allowedDevOrigins: ['*.artifacts.sant.ai', 'localhost'],
  async headers() {
    return [{
      source: '/(.*)',
      headers: [{
        key: 'Content-Security-Policy',
        value: [
          "default-src 'self'",
          // React dev mode needs eval; production stays strict.
          process.env.NODE_ENV !== "production"
            ? "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' 'unsafe-eval'"
            : "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' https://fonts.gstatic.com data:",
          "img-src 'self' data: blob: https:",
          "connect-src 'self' https: wss: blob: data:",
          "worker-src 'self' blob:",
          "object-src 'none'"
        ].join('; ')
      }]
    }];
  }
};
export default nextConfig;
