import type { Metadata } from 'next';

import { assetUrl } from '@/app/lib/base-url';
import './globals.css';
import './onepage.css';

const title = 'Melbourne TripAgent · 墨尔本 1–3 天行程';
const description =
  '住 CBD、玩 1–3 天？用一句中文排墨尔本行程：每天几点去哪、走多久、门票多少，哪些还要再确认。';

export const metadata: Metadata = {
  metadataBase: new URL('https://zfaye-b101.github.io'),
  title,
  description,
  icons: {
    icon: assetUrl('favicon.svg'),
  },
  openGraph: {
    title,
    description,
    locale: 'zh_CN',
    type: 'website',
    images: [
      {
        url: assetUrl('melbourne-skyline.webp'),
        width: 1600,
        height: 901,
        alt: '墨尔本城市天际线',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [assetUrl('melbourne-skyline.webp')],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
