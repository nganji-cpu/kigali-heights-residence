import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import { SiteChrome } from "@/components/layout/site-chrome";
import { siteConfig } from "@/data/site";
import "./globals.css";

const themeInitScript = `
(() => {
  try {
    const stored = localStorage.getItem('khr-theme');
    const dark = stored ? stored === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  } catch {}
})();
`;

/**
 * A newspaper-ish serif for headlines and a clean sans for body copy. Both are
 * self-hosted by next/font, so no request leaves the deployment to render.
 */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const description =
  "Six apartments with proper kitchens, quiet workspaces and a rooftop above Kigali, Rwanda. A design concept for a different kind of city stay.";

export const metadata: Metadata = {
  metadataBase: new URL("https://kigaliheights.example"),
  title: {
    default: siteConfig.name,
    template: `%s · ${siteConfig.name}`,
  },
  description,
  applicationName: siteConfig.name,
  keywords: [
    "Kigali",
    "Rwanda",
    "apartment residence",
    "serviced apartments",
    "design concept",
  ],
  authors: [{ name: siteConfig.name }],
  openGraph: {
    type: "website",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description,
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: siteConfig.name,
    description,
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2eee6" },
    { media: "(prefers-color-scheme: dark)", color: "#171816" },
  ],
  colorScheme: "light dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-ivory text-charcoal">
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
