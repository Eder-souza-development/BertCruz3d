// Configuração do Next.js: saída 'standalone' (usada na imagem Docker), cabeçalhos de segurança e a regra do Tailwind para o Turbopack.
import type { NextConfig } from "next";

const noStore = [{ key: "Cache-Control", value: "no-store, max-age=0" }];

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  turbopack: {
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  // Imagens otimizadas em AVIF/WebP (a logo de 285 KB vira poucos KB), com cache de 30 dias no servidor.
  images: { formats: ["image/avif", "image/webp"], minimumCacheTTL: 60 * 60 * 24 * 30 },
  async headers() {
    // Área privada: nunca no Google (noindex também por cabeçalho) e nunca em cache. Segurança real = login no servidor.
    const noIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }];
    return [
      { source: "/admin/:path*", headers: [...noStore, ...noIndex] },
      { source: "/api/:path*", headers: [...noStore, ...noIndex] },
      // Arquivos estáticos públicos (logo, fotos da Home): cache de 1 dia no navegador e atualização em segundo plano por 7 dias.
      { source: "/:file(logo\\.png|logo-mark\\.png)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/home/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
