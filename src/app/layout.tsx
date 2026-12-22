import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "디엠 ERP",
  description: "주식회사 디엠공업사 사내 ERP",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="ko"
      className="h-full antialiased"
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
