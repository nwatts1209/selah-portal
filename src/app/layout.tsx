import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { company } from "@/lib/company";
import { APP_COLORS } from "@/theme/app";
import { appearanceInit } from "@/lib/appearance";
import { StatusBarColor } from "@/components/ui/StatusBarColor";
import { LaunchSplash } from "@/components/ui/LaunchSplash";

export const metadata: Metadata = {
  title: "Selah Portal",
  description: "Selah Consulting business portal",
  robots: { index: false, follow: false }, // private app; the public site is selahimpact.com
  // Installed app (Add To Home Screen / Install): opens full screen with its own icon.
  applicationName: `${company().name.split(/\s+/)[0]} Portal`,
  appleWebApp: { capable: true, title: company().name.split(/\s+/)[0], statusBarStyle: "default" },
  formatDetection: { telephone: false },
};
// interactiveWidget: when a phone keyboard opens, browsers that support it (Android Chrome, Edge, Samsung Internet) shrink the page
// instead of covering it, so the field being typed in stays visible. Others ignore it; useKeepFocusVisible covers them.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: APP_COLORS.navy, interactiveWidget: "resizes-content" };

const FONTS_URL = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&family=Cinzel:wght@500;600;700&family=Great+Vibes&family=Allura&family=Dancing+Script:wght@600&family=Homemade+Apple&family=Caveat:wght@600&display=swap";

const themeInit = `try{var t=localStorage.getItem('sl-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInit + appearanceInit }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Web fonts load without holding up the first screen (a slow font server used to leave the app blank). */}
        <script dangerouslySetInnerHTML={{ __html: `(function(){var l=document.createElement('link');l.rel='stylesheet';l.href=${JSON.stringify(FONTS_URL)};document.head.appendChild(l)})();` }} />
        <noscript><link rel="stylesheet" href={FONTS_URL} /></noscript>
      </head>
      <body>
        <LaunchSplash />
        <StatusBarColor />
        <div className="topo" aria-hidden="true">
          <svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice">
            <path d="M-40 120 C 160 40 360 220 600 120 S 1040 40 1240 140" /><path d="M-40 170 C 180 90 380 280 600 170 S 1040 90 1240 190" /><path d="M-40 220 C 200 140 400 330 600 220 S 1040 140 1240 240" />
            <path d="M-40 420 C 140 360 340 540 620 440 S 1020 360 1240 460" /><path d="M-40 470 C 160 410 360 600 620 490 S 1020 410 1240 510" /><path d="M-40 520 C 180 460 380 650 640 540 S 1040 460 1240 560" />
            <path d="M-40 700 C 200 640 420 800 660 700 S 1060 640 1240 720" />
            <ellipse cx="900" cy="330" rx="120" ry="52" /><ellipse cx="900" cy="330" rx="74" ry="30" /><ellipse cx="900" cy="330" rx="34" ry="12" />
            <ellipse cx="230" cy="620" rx="90" ry="38" /><ellipse cx="230" cy="620" rx="48" ry="18" />
          </svg>
        </div>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
