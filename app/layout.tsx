import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "阿康健康问诊AI",
  description: "面向健康咨询的 AI 问诊网站"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
