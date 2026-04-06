import type { Metadata } from "next";
import Script from "next/script";
import { Toaster } from "@/components/ui/sonner";
import { RTL_LOCALE_CODES } from "@/i18n/locale-codes";
import { messagesEn } from "@/i18n/messages/en";
import { LOCALE_STORAGE_KEY } from "@/lib/locale-preference";
import { THEME_STORAGE_KEY } from "@/lib/theme-preference";
import "./globals.css";

export const metadata: Metadata = {
  title: messagesEn.meta.title,
  description: messagesEn.meta.description,
};

const appBootstrap = `(function(){try{var tk=${JSON.stringify(THEME_STORAGE_KEY)};var lk=${JSON.stringify(LOCALE_STORAGE_KEY)};var rtl=new Set(${JSON.stringify([...RTL_LOCALE_CODES])});var r=document.documentElement;var th=localStorage.getItem(tk);if(th==="light"){r.classList.remove("dark");r.classList.add("light");}else{r.classList.add("dark");r.classList.remove("light");}var raw=localStorage.getItem(lk);var loc=raw==="fa"?"fa":"en";r.setAttribute("lang",loc);r.setAttribute("dir",rtl.has(loc)?"rtl":"ltr");}catch(e){var r=document.documentElement;r.classList.add("dark");r.classList.remove("light");r.setAttribute("lang","en");r.setAttribute("dir","ltr");}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <Script id="sf2-app-bootstrap" strategy="beforeInteractive">
          {appBootstrap}
        </Script>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
