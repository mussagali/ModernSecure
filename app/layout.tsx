import { getClientLanguage } from "../lib/client-language-server";
import { UiLanguage } from "../components/UiLanguage";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./auth.css";
import "./case-workspace.css";
import "./chat-screen.css";
import "./client-design.css";
import "./role-design.css";
import "./workspace-design.css";
import "./reference-design.css";
import "./staff-reference.css";
import "./auth-reference.css";
import "./client-portal.css";
import "./workspace-theme.css";

export const metadata: Metadata = {
  title: "Современная защита | Рабочее пространство",
  description: "Клиентский кабинет и рабочие разделы юридической компании",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f4f6f8",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await getClientLanguage();
  return (
    <html lang={language}>
      <body className="product-ui"><UiLanguage language={language}>{children}</UiLanguage></body>
    </html>
  );
}
