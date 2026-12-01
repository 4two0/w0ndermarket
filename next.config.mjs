/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // [UPLOAD] Server Actions (Produktbilder/-videos/Lieferdateien) brauchen mehr als das
    // Standard-Limit von 1 MB. 55 MB deckt Videos (18 MB) und Lieferdateien (50 MB) ab.
    // nginx (client_max_body_size) muss mindestens so groß sein.
    serverActions: {
      bodySizeLimit: "55mb",
    },
  },
};

export default nextConfig;
