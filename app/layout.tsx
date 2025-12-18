import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Система управления расписанием",
  description: "Современная система создания и управления расписанием учебных занятий для университетов",
  keywords: "расписание, университет, занятия, студенты, преподаватели",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body className="antialiased">
        {children}
      </body>
    </html>
  );
}
