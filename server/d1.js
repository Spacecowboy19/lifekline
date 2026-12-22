/**
 * Cloudflare D1 HTTP API 客户端（Serverless SQLite，持久化存储）
 * 文档: https://developers.cloudflare.com/d1/build-with-d1/d1-client-api/
 */
export const createD1Client = ({ accountId, databaseId, token }) => {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;

  /**
   * 执行单条 SQL（? 占位符参数）
   * 返回 { results: 行数组, meta: { changes, last_row_id, ... } }
   */
  const query = async (sql, params = []) => {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data?.success) {
      throw new Error(`D1 查询失败: HTTP ${resp.status} ${JSON.stringify(data?.errors || '未知错误')}`);
    }
    return data.result[0];
  };

  return { query };
};
