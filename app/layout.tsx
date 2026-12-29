import type { Metadata } from "next";
import RoomCapacityWarningProvider from '@/components/RoomCapacityWarningProvider';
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
        <RoomCapacityWarningProvider>{children}</RoomCapacityWarningProvider>
      </body>
    </html>
  );
}
