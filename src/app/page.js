import { loadConfig } from '@/lib/config/load.js';
import { sanitizeConfig } from '@/lib/config/sanitize.js';
import App from '@/components/App.jsx';

export const dynamic = 'force-dynamic';

export default async function Page() {
  try {
    const config = sanitizeConfig(await loadConfig());
    return <App config={config} />;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const details = Array.isArray(error?.details) ? error.details : [];

    return (
      <main className="container py-5">
        <h1 className="h3 mb-4">検索条件テストケース生成</h1>
        <div className="alert alert-danger" role="alert">
          <h2 className="h5 alert-heading">設定ファイルの読み込みに失敗しました</h2>
          <p className="mb-2">{message}</p>
          {details.length > 0 && (
            <ul className="mb-2 small">
              {details.map((detail, index) => (
                <li key={index}>{detail}</li>
              ))}
            </ul>
          )}
          <a className="btn btn-sm btn-outline-secondary" href="/">
            再試行
          </a>
        </div>
      </main>
    );
  }
}
