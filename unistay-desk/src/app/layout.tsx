import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { Preferences } from "@/components/preferences";
import "./globals.css";
export const metadata: Metadata = {
  title: { default: "UniStay Desk", template: "%s · UniStay Desk" },
  description:
    "Staff resident management for Unistay Boys PG, Kanmanike, Bengaluru.",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export const viewport: Viewport = {
  themeColor: "#134e41",
  width: "device-width",
  initialScale: 1,
};
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.getItem('unistay-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}catch{}",
          }}
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Preferences />
        {children}
      </body>
    </html>
  );
}
