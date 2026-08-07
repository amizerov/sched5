import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,

  // Конфигурация Turbopack (заменяет experimental.turbo)
  turbopack: {
    rules: {
      // Можно добавить кастомные правила для Turbopack
    },
  },
  
  // Включаем строгий режим React
  reactStrictMode: true,
  
  // Оптимизируем изображения
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  
  // Включаем компрессию
  compress: true,
  
  // Настройки для статического экспорта (если понадобится)
  output: 'standalone', // Для Docker деплоя
  
  // Настройки TypeScript
  typescript: {
    // Не останавливать сборку при ошибках TS в dev режиме
    ignoreBuildErrors: false,
  },
  
  // Примечание: настройка `eslint` в `next.config.ts` более не поддерживается
  // (см. https://nextjs.org/docs). Управляйте ESLint через `.eslintrc` или
  // через скрипты/опции CLI (`next lint`) вместо конфигурации в next.config.
  
  // Переменные среды для клиента
  env: {
    NEXT_PUBLIC_APP_VERSION: '1.0.0',
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
  
  // Настройки заголовков безопасности
  async headers() {
    return [
      {
        source: '/',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
        ],
      },
      {
        source: '/max/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin',
          },
        ],
      },
    ];
  },

  async rewrites() {
    return [
      {
        source: '/docs',
        destination: '/docs/index.html',
      },
    ];
  },
};

export default nextConfig;
