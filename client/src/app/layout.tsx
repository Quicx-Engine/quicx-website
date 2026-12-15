import type { Metadata } from "next";
import { CURRENT_VERSION } from "@/lib/version";
import { SITE_URL, baseOpenGraph } from "@/lib/seo";
import { Barlow, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { MotionGovernor } from "@/components/site/motion";
import "./globals.css";

// Barlow, an engineering grotesk in the DIN tradition of plans and markings,
// carries every voice: headlines, reading text and controls.
const barlow = Barlow({
  variable: "--font-barlow",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Quicx: Memory-Bounded Task Queue with Value-Aware Eviction",
    template: "%s | Quicx",
  },
  description:
    "Quicx is a task queue in C with a hard memory budget that keeps the most valuable work when it is full. 46,593 tasks in 8 MiB, 81,900 tasks/s, about 35 KB on Linux.",
  metadataBase: new URL(SITE_URL),
  keywords: [
    "task queue",
    "task queue engine",
    "deterministic task queue",
    "job queue",
    "message queue",
    "message broker",
    "memory-bounded task queue",
    "adaptive memory allocator",
    "binary protocol",
    "QXP protocol",
    "lightweight task queue",
    "open source task queue",
    "Java task queue",
    "quicx",
    "quicx daemon",
    "zero GC task queue",
    "high throughput task queue",
    "priority task queue",
    "value-aware eviction",
    "admission control",
    "load shedding",
    "embedded task queue",
    "Linux task queue",
    "edge AI task queue",
    "robotics task queue",
  ],
  authors: [{ name: "Dimitar Anastasov", url: "https://www.linkedin.com/in/dimitar-anastasov-339a94310/" }],
  creator: "Dimitar Anastasov",
  publisher: "Quicx",
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    title: "Quicx keeps the valuable work when memory is full",
    description:
      "A task queue that never goes past its memory budget and keeps the most valuable work when it is full: 46,593 tasks in 8 MiB, 81,900 tasks/sec at 49 µs median, about 35 KB on Linux. All measured.",
    type: "website",
    url: SITE_URL,
    ...baseOpenGraph,
  },
  twitter: {
    card: "summary_large_image",
    title: "Quicx keeps the valuable work when memory is full",
    description:
      "A task queue with a hard memory limit that keeps the most valuable work when full: 46,593 tasks in 8 MiB, 81,900 tasks/sec, about 35 KB on Linux. All measured.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": "https://quicx.dev/#website",
        "name": "Quicx",
        "url": "https://quicx.dev",
        "description": "Task queue engine with a fixed memory budget that keeps the most valuable work when full, built on the apool adaptive allocator and its own binary protocol, QXP.",
        "inLanguage": "en-US",
        "publisher": { "@id": "https://quicx.dev/#organization" },
      },
      {
        "@type": "Organization",
        "@id": "https://quicx.dev/#organization",
        "name": "Quicx",
        "url": "https://quicx.dev",
        "logo": {
          "@type": "ImageObject",
          "url": "https://quicx.dev/apple-icon.png",
          "width": 180,
          "height": 180,
        },
        "sameAs": [
          "https://github.com/Quicx-Engine",
          "https://github.com/anastassow/Quicx",
          "https://central.sonatype.com/artifact/dev.quicx/quicx-client",
        ],
      },
      {
        "@type": "SoftwareApplication",
        "@id": "https://quicx.dev/#software",
        "name": "Quicx",
        "url": "https://quicx.dev",
        "operatingSystem": "Linux, macOS",
        "applicationCategory": "DeveloperApplication",
        "applicationSubCategory": "Task Queue, Message Queue",
        "softwareVersion": CURRENT_VERSION,
        "releaseNotes": "https://quicx.dev/docs/changelog",
        "description":
          "Quicx is a task queue daemon written in C, built on apool, an adaptive page allocator. You declare a memory budget at startup; the daemon never uses more, and gives back what a burst used once the queue drains. When the budget is full it keeps the most valuable work: a task can evict a less valuable waiting task, but only when the allocator proves the freed memory fits it. The default 8 MiB holds 46,593 tasks of 100 B. Measured at 81,900 tasks/sec end to end with a 49 µs median; about 35 KB on Linux with no runtime dependencies.",
        "featureList": [
          "Fixed memory budget, mapped once and never exceeded",
          "At-least-once delivery: a task whose worker disconnects goes to the next worker",
          "Adaptive apool allocator: 46,593 tasks of 100 B in 8 MiB (measured)",
          "Memory returned to the OS after a burst: 2,080 KB held once drained (measured)",
          "81,900 tasks/sec end to end on one thread (measured)",
          "49 µs median submit-to-done latency (measured)",
          "Value-aware eviction: 100 % of valuable tasks done under overload, against 31.6 % for a queue that refuses (measured)",
          "One daemon per core: two daemons on two cores did 1.92 times the work of one (measured)",
          "About 35 KB on Linux, no runtime dependencies",
          "QXP, the Quicx Protocol, a compact binary protocol with 13 message types",
          "Java client published to Maven Central, and libquicx, a C client with no malloc",
          "Real-time CLI observability with quicx status",
        ],
        "downloadUrl": "https://quicx.dev/install.sh",
        "installUrl": "https://quicx.dev/install.sh",
        "offers": {
          "@type": "Offer",
          "price": "0",
          "priceCurrency": "USD",
        },
        "author": {
          "@type": "Person",
          "name": "Dimitar Anastasov",
          "url": "https://www.linkedin.com/in/dimitar-anastasov-339a94310/",
          "sameAs": [
            "https://github.com/anastassow",
            "https://www.linkedin.com/in/dimitar-anastasov-339a94310/",
          ],
        },
        "publisher": { "@id": "https://quicx.dev/#organization" },
        "sameAs": [
          "https://github.com/anastassow/Quicx",
          "https://github.com/Quicx-Engine/Quicx-Releases",
          "https://github.com/Quicx-Engine/Quicx-Java",
        ],
        "inLanguage": "en-US"
      },
    ],
  };

  return (
    <html
      lang="en"
      className={`${barlow.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-quicx-bg text-quicx-text">
        {children}
        <MotionGovernor />
        <Analytics />
      </body>
    </html>
  );
}
