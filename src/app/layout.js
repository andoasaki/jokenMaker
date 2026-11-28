import 'bootstrap/dist/css/bootstrap.min.css';
import './globals.css';

export const metadata = {
  title: '検索条件テストケース生成',
  description: '検索条件の組み合わせを生成し、CSVとして出力するテスト支援ツール',
};

export default function RootLayout({ children }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
