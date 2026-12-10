import { MockProvider } from '@/components/MockProvider.v2';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <MockProvider>{children}</MockProvider>
      </body>
    </html>
  );
}
