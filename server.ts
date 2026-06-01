import express from 'express';
import path from 'path';
import http from 'http';
import https from 'https';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

// JSONボディパーサーの有効化
app.use(express.json({ limit: '10mb' }));

// Gemini API の初期化
const ai = process.env.GEMINI_API_KEY 
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    })
  : null;

// ヘルパー: HTTP/HTTPS リクエストの送信 (タイムアウトハンドリング付き)
function fetchPage(targetUrl: string, timeoutMs = 8000): Promise<{ status: number; html: string; headers: any }> {
  return new Promise((resolve) => {
    let resolved = false;
    const callback = (res: any) => {
      if (resolved) return;
      
      const status = res.statusCode || 0;
      const contentType = res.headers['content-type'] || '';
      
      // HTML以外のリソース（画像、PDF、ZIP、CSS、JSなど）は読み込みをスキップ
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
        resolved = true;
        resolve({ status, html: '', headers: res.headers });
        res.resume(); // メモリリーク防止のためストリームを消費
        return;
      }

      let data = '';
      // レスポンスのエンコーディングを設定
      res.setEncoding('utf8');
      
      res.on('data', (chunk: string) => {
        // メモリバッファ上限を1MBに設定（巨大なHTMLによるクラッシュ防止）
        if (data.length < 1024 * 1024) {
          data += chunk;
        } else {
          res.destroy(); // 読み込み中止
        }
      });

      res.on('end', () => {
        if (resolved) return;
        resolved = true;
        resolve({ status, html: data, headers: res.headers });
      });
    };

    const protocol = targetUrl.startsWith('https') ? https : http;
    
    try {
      const parsedUrl = new URL(targetUrl);
      const req = protocol.get({
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) SitemapCrawlerLite/1.0',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9',
          'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
        }
      }, callback);

      req.on('error', (err) => {
        if (resolved) return;
        resolved = true;
        resolve({ status: 500, html: `Request Error: ${err.message}`, headers: {} });
      });

      req.setTimeout(timeoutMs, () => {
        if (resolved) return;
        req.destroy();
        resolved = true;
        resolve({ status: 408, html: 'Request Timeout', headers: {} });
      });
    } catch (err: any) {
      resolve({ status: 400, html: `Invalid URL: ${err.message}`, headers: {} });
    }
  });
}

// ヘルパー: HTMLからタイトルを抽出
function extractTitle(html: string): string {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    return titleMatch[1].trim()
      .replace(/\s+/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
  }
  return '';
}

// ヘルパー: HTMLからリンクを抽出
function extractLinks(html: string, baseUrl: string): string[] {
  const links: string[] = [];
  const linkRegex = /<a\s+(?:[^>]*?\s+)?href="([^"]+)"/gi;
  let match;
  
  try {
    const baseObj = new URL(baseUrl);
    const baseHost = baseObj.hostname;

    while ((match = linkRegex.exec(html)) !== null) {
      const rawHref = match[1];
      
      // 特定の非Webリンクを除外 (javascript:, mailto:, tel:, #など)
      if (
        rawHref.startsWith('javascript:') || 
        rawHref.startsWith('mailto:') || 
        rawHref.startsWith('tel:') || 
        rawHref.startsWith('#') ||
        rawHref.startsWith('sms:') ||
        rawHref.startsWith('webcal:')
      ) {
        continue;
      }

      try {
        const resolvedUrl = new URL(rawHref, baseUrl);
        
        // 同一ドメイン（ホスト）のリンクのみを収集
        if (resolvedUrl.hostname === baseHost) {
          // ハッシュフラグメント(#)を削除して正規化
          resolvedUrl.hash = '';
          // 末尾のスラッシュの有無による重複を最小化するためにトリム
          let finishedUrl = resolvedUrl.href;
          links.push(finishedUrl);
        }
      } catch (e) {
        // 無効なURLは無視
      }
    }
  } catch (e) {
    // URLパース失敗時
  }

  // 重複を削除して返却
  return Array.from(new Set(links));
}

// API: 健康チェック
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// API: リアルタイムクローラー (Server-Sent Events)
app.get('/api/crawl', async (req, res) => {
  const startUrl = req.query.url as string;
  const maxPages = parseInt(req.query.maxPages as string || '20', 10);
  const maxDepth = parseInt(req.query.maxDepth as string || '3', 10);

  // レスポンスヘッダーの設定 (SSE用)
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event: string, data: any) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  if (!startUrl) {
    sendEvent('error', { message: '開始URLが指定されていません。' });
    res.end();
    return;
  }

  let startUrlNormalized = '';
  try {
    const parsed = new URL(startUrl);
    if (!parsed.protocol.startsWith('http')) {
      throw new Error('HTTPまたはHTTPSスキームのみサポートしています。');
    }
    startUrlNormalized = parsed.href;
  } catch (err: any) {
    sendEvent('error', { message: `無効なURL: ${err.message}` });
    res.end();
    return;
  }

  // クローラーのデータ構造
  const visited = new Set<string>();
  const queue: { url: string; depth: number; parentUrl: string | null }[] = [
    { url: startUrlNormalized, depth: 1, parentUrl: null }
  ];

  sendEvent('status', { message: 'クローリングを開始します...', totalQueued: 1, totalVisited: 0 });

  let pageCount = 0;

  // 接続切断の監視
  let clientDisconnected = false;
  req.on('close', () => {
    clientDisconnected = true;
    console.log('Crawl connection closed by the client.');
  });

  while (queue.length > 0 && pageCount < maxPages && !clientDisconnected) {
    // キューから先頭を取り出し
    const currentTask = queue.shift();
    if (!currentTask) continue;

    const { url: currentUrl, depth, parentUrl } = currentTask;

    if (visited.has(currentUrl)) {
      continue;
    }

    visited.add(currentUrl);
    pageCount++;

    sendEvent('progress', {
      message: `巡回中 (${pageCount}/${maxPages}): ${currentUrl}`,
      currentUrl,
      depth,
      pageCount,
      queueLength: queue.length
    });

    // 実際のフェッチ処理
    const { status, html, headers } = await fetchPage(currentUrl);
    const title = extractTitle(html);
    
    // 巡回結果を送信
    sendEvent('page', {
      url: currentUrl,
      status,
      title: title || (status >= 400 ? `(エラー: ${status})` : '(タイトルなし)'),
      depth,
      parentUrl,
      success: status >= 200 && status < 400
    });

    // 最大深度に達していない、かつ、正常にフェッチできた場合にリンクを抽出
    if (depth < maxDepth && status >= 200 && status < 300) {
      const extracted = extractLinks(html, currentUrl);
      
      let newLinkCount = 0;
      for (const link of extracted) {
        if (!visited.has(link) && !queue.some(q => q.url === link)) {
          queue.push({ url: link, depth: depth + 1, parentUrl: currentUrl });
          newLinkCount++;
        }
      }
      
      if (newLinkCount > 0) {
        sendEvent('status', {
          message: `新規リンクを ${newLinkCount} 件発見しました。`,
          totalQueued: queue.length + visited.size,
          totalVisited: visited.size
        });
      }
    }

    // クライアントをいたわる待機時間 (1秒休止してマナーあるクローリング)
    await new Promise(r => setTimeout(r, 1000));
  }

  if (clientDisconnected) {
    console.log('Crawling cancelled due to disconnection.');
  } else {
    sendEvent('done', {
      message: `クローリングを完了しました。合計 ${visited.size} ページを調査しました。`,
      totalVisited: visited.size
    });
  }
  
  res.end();
});

// API: クロール結果に対するAI SEO分析 & アドバイス
app.post('/api/analyze', async (req, res) => {
  if (!ai) {
    return res.status(503).json({ 
      error: 'Gemini API KEY が設定されていません。Settings > Secrets に GEMINI_API_KEY を追加するか、.env.example を確認してください。' 
    });
  }

  const { pages, url: siteUrl } = req.body;
  if (!pages || !Array.isArray(pages)) {
    return res.status(400).json({ error: '無効なデータ形式です。pages配列を指定してください。' });
  }

  try {
    const pagesSummary = pages.map((p, i) => `${i + 1}. [Status ${p.status}] Depth ${p.depth}: ${p.url}\n   Title: ${p.title}`).join('\n');
    
    const prompt = `あなたはプロのWebコンサルタントおよびSEOエキスパートです。
ユーザーが指定したWebサイト「${siteUrl}」をクローリング（巡回）した結果データが以下のように集まりました。
この構造化データから、サイト設計、SEO対策、URL設計における「課題（問題点）」を発見し、具体的な改善アドバイスのレポートを作成してください。

【巡回結果データ】
${pagesSummary}

【レポートに含めるべき内容（日本語）】
1. **全体サマリー（評価）**: サイト全体の健全性（エラー発生率、巡回できたURL数、階層の深さなど）。
2. **SEO・UX観点での問題点**:
   - ステータスコードエラー（404, 500等）が起きているURLの指摘と解説。
   - タイトル未設定、極端に短いタイトル、重複しているタイトルの指摘。
   - 階層が深すぎる（Depth 3以上など）ことによるユーザー・検索エンジン巡回性の問題。
3. **サイト構造（ディレクトリ設計）に対する評価**: URL構造が綺麗な論理的構造になっているか。
4. **具体的なアクションプラン（次の5ステップ）**: サイトオーナーが直ちに修正すべき優先順位付きTodo。

解説は、専門用語をわかりやすく解説し、モチベーションが高まるよう前向きでプロフェッショナルなトーンにしてください。マークダウン形式で作成してください。`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ analysis: response.text });
  } catch (error: any) {
    res.status(500).json({ error: `AI分析中にエラーが発生しました: ${error.message}` });
  }
});

// Vite & 本番静的サービング
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Express server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
