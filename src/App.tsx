import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Square, 
  Download, 
  Copy, 
  Check, 
  ChevronRight, 
  ChevronDown, 
  Server, 
  FileText, 
  AlertTriangle, 
  RefreshCw, 
  Folder, 
  File, 
  Search, 
  Sliders, 
  ArrowUpRight, 
  Cpu, 
  Terminal, 
  HelpCircle, 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Info,
  Clock,
  BookOpen,
  Settings,
  Flame,
  Globe
} from 'lucide-react';

// クロール履歴と各URLの型
interface PageInfo {
  url: string;
  status: number;
  title: string;
  depth: number;
  parentUrl: string | null;
  success: boolean;
}

// フォルダツリー解析用の型
interface TreeNode {
  name: string;
  url?: string;
  status?: number;
  title?: string;
  depth?: number;
  children: { [key: string]: TreeNode };
}

export default function App() {
  // フォーム＆設定ステート
  const [startUrl, setStartUrl] = useState('https://example.com');
  const [maxPages, setMaxPages] = useState(25);
  const [maxDepth, setMaxDepth] = useState(3);
  
  // クローラー実行ステート
  const [isCrawling, setIsCrawling] = useState(false);
  const [progressMessage, setProgressMessage] = useState('');
  const [visitedCount, setVisitedCount] = useState(0);
  const [queueLength, setQueueLength] = useState(0);
  const [pages, setPages] = useState<PageInfo[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [currentCrawlingUrl, setCurrentCrawlingUrl] = useState('');
  
  // フィルター・検索
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'error'>('all');
  
  // 表示のタブ制御
  const [activeView, setActiveView] = useState<'table' | 'tree' | 'stats'>('table');
  const [pythonTab, setPythonTab] = useState<'sync' | 'async'>('sync');
  const [tutorialTab, setTutorialTab] = useState<'env' | 'install' | 'run' | 'robust'>('env');
  
  // AI分析ステート
  const [aiAnalysis, setAiAnalysis] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiError, setAiError] = useState('');

  // コピー＆通知ステート
  const [isCopied, setIsCopied] = useState(false);
  
  // EventSourceの参照
  const eventSourceRef = useRef<EventSource | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // ログ末尾へのオートスクロール
  useEffect(() => {
    if (logEndRef.current) {
      logEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // クロールの開始
  const handleStartCrawl = () => {
    if (!startUrl) return;
    
    // 状態のリセット
    setIsCrawling(true);
    setPages([]);
    setLogs([]);
    setVisitedCount(0);
    setQueueLength(0);
    setProgressMessage('サーバーにクローラーの起動を要求しています...');
    setAiAnalysis('');
    setAiError('');

    const queryParams = new URLSearchParams({
      url: startUrl,
      maxPages: maxPages.toString(),
      maxDepth: maxDepth.toString()
    });

    const eventSource = new EventSource(`/api/crawl?${queryParams.toString()}`);
    eventSourceRef.current = eventSource;

    // SSEイベントのバインド
    eventSource.addEventListener('status', (e: any) => {
      const data = JSON.parse(e.data);
      setProgressMessage(data.message);
      setLogs(prev => [...prev, `[ステータス] ${data.message}`]);
    });

    eventSource.addEventListener('progress', (e: any) => {
      const data = JSON.parse(e.data);
      setProgressMessage(data.message);
      setCurrentCrawlingUrl(data.currentUrl);
      setVisitedCount(data.pageCount);
      setQueueLength(data.queueLength);
    });

    eventSource.addEventListener('page', (e: any) => {
      const data = JSON.parse(e.data) as PageInfo;
      setPages(prev => {
        // 重複チェック
        if (prev.some(p => p.url === data.url)) return prev;
        return [...prev, data];
      });
      
      const icon = data.success ? '✅' : '❌';
      setLogs(prev => [...prev, `${icon} ${data.status} | Depth:${data.depth} | ${data.url} (${data.title})`]);
    });

    eventSource.addEventListener('done', (e: any) => {
      const data = JSON.parse(e.data);
      setProgressMessage(data.message);
      setLogs(prev => [...prev, `[完了] ${data.message}`]);
      eventSource.close();
      setIsCrawling(false);
      setCurrentCrawlingUrl('');
    });

    eventSource.addEventListener('error', (e: any) => {
      let data = { message: '通信エラーが発生しました。巡回が遮断された可能性があります。' };
      try {
        if (e.data) {
          data = JSON.parse(e.data);
        }
      } catch (err) {}
      
      setProgressMessage(data.message);
      setLogs(prev => [...prev, `[エラー] ${data.message}`]);
      eventSource.close();
      setIsCrawling(false);
      setCurrentCrawlingUrl('');
    });

    eventSource.onerror = (err) => {
      console.error('SSE Error:', err);
      setLogs(prev => [...prev, '[通信エラー] サーバーからのストリームが正常に切断、あるいはエラー終了しました。']);
      eventSource.close();
      setIsCrawling(false);
      setCurrentCrawlingUrl('');
    };
  };

  // クロールの中止
  const handleStopCrawl = () => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }
    setIsCrawling(false);
    setProgressMessage('ユーザーにより処理が中止されました。');
    setLogs(prev => [...prev, '[警告] クローリングはユーザーの手によって途中で緊急停止されました。']);
    setCurrentCrawlingUrl('');
  };

  // AI SEO 分析機能の実行
  const handleRunAIAnalysis = async () => {
    if (pages.length === 0) return;
    setIsAnalyzing(true);
    setAiAnalysis('');
    setAiError('');

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: startUrl,
          pages: pages
        })
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '分析中に予期せぬエラーが発生しました。');
      }

      const data = await res.json();
      setAiAnalysis(data.analysis);
    } catch (err: any) {
      setAiError(err.message || 'AIとの通信に失敗しました。SettingsでAPIキーが登録されているか確認してください。');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // フィルタリング処理されたURLリスト
  const filteredPages = pages.filter(page => {
    const matchesSearch = page.url.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          page.title.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (statusFilter === 'success') {
      return matchesSearch && page.success;
    }
    if (statusFilter === 'error') {
      return matchesSearch && !page.success;
    }
    return matchesSearch;
  });

  // 構造化フォルダツリーの生成
  const buildTree = (): TreeNode => {
    const root: TreeNode = { name: 'Root', children: {} };

    pages.forEach(page => {
      try {
        const parsedUrl = new URL(page.url);
        const host = parsedUrl.hostname;
        
        // ホストノードの追加
        if (!root.children[host]) {
          root.children[host] = { name: host, children: {} };
        }
        
        let current = root.children[host];
        const pathParts = parsedUrl.pathname.split('/').filter(p => p !== '');

        if (pathParts.length === 0) {
          // ルートインデックスページ
          current.url = page.url;
          current.status = page.status;
          current.title = page.title;
          current.depth = page.depth;
        } else {
          pathParts.forEach((part, index) => {
            if (!current.children[part]) {
              current.children[part] = { name: part, children: {} };
            }
            current = current.children[part];
            
            // 最後のノードにURL情報等を埋め込む
            if (index === pathParts.length - 1) {
              current.url = page.url;
              current.status = page.status;
              current.title = page.title;
              current.depth = page.depth;
            }
          });
        }
      } catch (e) {
        // パースエラーはスルー
      }
    });

    return root;
  };

  // ツリーコンポーネント (再帰レンダリング & アコーディオン)
  const TreeItem = ({ node, isLast = true }: { node: TreeNode; isLast?: boolean; key?: any }) => {
    const [isOpen, setIsOpen] = useState(true);
    const hasChildren = Object.keys(node.children).length > 0;
    const isPage = !!node.url;

    // フォルダ・ファイルのアイコン選択
    const Icon = hasChildren ? Folder : File;

    // ステータスコードに応じた色バッジ
    const getStatusBadge = (status: number) => {
      if (status >= 200 && status < 300) {
        return <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 font-mono py-0.5 px-1.5 rounded border border-emerald-200">{status}</span>;
      }
      if (status >= 300 && status < 400) {
        return <span className="text-[10px] bg-blue-100 text-blue-700 font-mono py-0.5 px-1.5 rounded border border-blue-200">{status}</span>;
      }
      return <span className="text-[10px] bg-red-100 text-red-700 font-mono py-0.5 px-1.5 rounded border border-red-200">{status}</span>;
    };

    return (
      <div className="pl-4 border-l border-slate-150 relative py-1">
        <div className="absolute top-3 left-0 w-3 border-t border-slate-200"></div>
        
        <div className="flex items-center gap-2 hover:bg-slate-100/70 p-1 rounded-md transition cursor-pointer max-w-full overflow-hidden">
          {hasChildren && (
            <button 
              onClick={() => setIsOpen(!isOpen)} 
              className="p-0.5 hover:bg-slate-200 rounded transition text-slate-500"
            >
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button>
          )}
          {!hasChildren && <span className="w-4"></span>}
          
          <Icon size={16} className={hasChildren ? "text-amber-500 fill-amber-100" : "text-slate-400"} />
          
          <div className="flex flex-wrap items-center gap-1.5 text-xs select-all text-ellipsis overflow-hidden">
            <span className={`font-mono ${hasChildren ? "font-semibold text-slate-800" : "text-slate-600"}`}>
              {node.name}
            </span>
            {isPage && (
              <>
                {node.status && getStatusBadge(node.status)}
                {node.title && (
                  <span className="text-slate-400 max-w-xs md:max-w-md text-ellipsis overflow-hidden whitespace-nowrap">
                    ({node.title})
                  </span>
                )}
                <a 
                  href={node.url} 
                  target="_blank" 
                  rel="noreferrer" 
                  className="text-indigo-600 dark:text-indigo-400 hover:underline p-0.5 ml-1 inline-flex items-center gap-0.5"
                  title="新しいタブで開く"
                >
                  <ArrowUpRight size={11} />
                </a>
              </>
            )}
          </div>
        </div>

        {hasChildren && isOpen && (
          <div className="mt-1">
            {Object.values(node.children).map((child, idx, arr) => (
              <TreeItem key={idx} node={child} isLast={idx === arr.length - 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  // CSVダウンロードハンドラ
  const downloadCSV = () => {
    if (pages.length === 0) return;
    
    // Excelで開いた際の絶対的な文字化けを防止するためにBOM (\uFEFF) を付与
    let csvContent = '\uFEFF';
    csvContent += "URL,Status Code,Title,Depth,Parent URL,Success\r\n";
    
    pages.forEach(p => {
      // カンマやダブルクォーテーションのエスケープ
      const escapedTitle = `"${(p.title || '').replace(/"/g, '""')}"`;
      const escapedUrl = `"${p.url}"`;
      const escapedParent = p.parentUrl ? `"${p.parentUrl}"` : 'None';
      csvContent += `${escapedUrl},${p.status},${escapedTitle},${p.depth},${escapedParent},${p.success}\r\n`;
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `sitemap_crawl_result_${new URL(startUrl).hostname}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // JSONダウンロードハンドラ
  const downloadJSON = () => {
    if (pages.length === 0) return;
    
    const jsonStr = JSON.stringify(pages, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `sitemap_crawl_result_${new URL(startUrl).hostname}.json`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Pythonスクリプトダウンロードハンドラ
  const downloadPythonScript = (type: 'sync' | 'async') => {
    const code = type === 'sync' ? getSyncPythonCode() : getAsyncPythonCode();
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    const filename = type === 'sync' ? 'simple_sitemap_crawler.py' : 'async_sitemap_crawler.py';
    link.setAttribute("download", filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 同期Pythonコードテンプレート
  const getSyncPythonCode = () => {
    return `import os
import csv
import json
import time
import requests
from bs4 import BeautifulSoup
from urllib.parse import urlparse, urljoin

# =====================================================================
# 設定パラメータ (Web UI上で編集した設定値が同期しています)
# =====================================================================
START_URL = "${startUrl}"  # 巡回を開始するURL
MAX_PAGES = ${maxPages}                       # 最大巡回ページ数（無限ループ・負荷回避）
MAX_DEPTH = ${maxDepth}                       # クロールする階層の最大深度（1〜4を推奨）
TIMEOUT = 8                          # ネットワーク接続タイムアウト（秒）
DELAY = 1.0                          # リクエスト間のウェイト（マナー・アクセス制限対策として1秒推奨）

# Webサーバー側に正当なクライアントとして振る舞うためのUser-Agent
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) SimpleSitemapCrawler/1.0"

class SitemapCrawler:
    def __init__(self, start_url, max_pages, max_depth):
        self.start_url = start_url
        self.max_pages = max_pages
        self.max_depth = max_depth
        self.base_host = urlparse(start_url).hostname
        self.visited = set()
        self.results = []
        
        # セッションの初期化 (Connectionを再利用し、ハンドシェイクのオーバーヘッドをゼロに)
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": USER_AGENT})

    def normalize_url(self, url):
        """相対参照 / パス階層を結合して正規化し、かつ同一ドメイン以外のリンクを安全にフィルタリングします"""
        try:
            resolved = urljoin(self.start_url, url)
            parsed = urlparse(resolved)
            
            # 外部ドメイン（隣接サイト）は除外
            if parsed.hostname != self.base_host:
                return None
                
            # フラグメント（#）を取り除き、実態のあるユニークURLにする
            normalized = parsed._replace(fragment="").geturl()
            return normalized
        except Exception:
            return None

    def crawl(self):
        print(f"[*] クローリングプロセスを開始します: {self.start_url}")
        print(f"[*] 進捗リミット: 最大 {self.max_pages} ページ / 階層深度 {self.max_depth} まで")
        
        # キューの初期化: (巡回先URL, 現在の階層レベル, 発見元URL)
        queue = [(self.start_url, 1, None)]
        
        while queue and len(self.visited) < self.max_pages:
            current_url, depth, parent_url = queue.pop(0)
            
            if current_url in self.visited:
                continue
                
            self.visited.add(current_url)
            print(f"[{len(self.visited)}/{self.max_pages}] 巡回中: {current_url} (深度: {depth})")
            
            try:
                # ページのフェッチ
                response = self.session.get(current_url, timeout=TIMEOUT)
                status_code = response.status_code
                
                # HTML以外の画像、PDF、ZIP、Javascriptバイナリなどのパースを賢くスキップ
                content_type = response.headers.get("Content-Type", "")
                if "text/html" not in content_type:
                    self.results.append({
                        "url": current_url,
                        "status_code": status_code,
                        "title": "(HTML以外のリソース)",
                        "depth": depth,
                        "parent_url": parent_url,
                        "success": True
                    })
                    continue

                # 日本語の文字化け（Shift_JIS / EUC-JP等の異種エンコード）に対処
                if response.encoding == 'ISO-8859-1':
                    response.encoding = response.apparent_encoding

                # HTMLドキュメント解析
                html = response.text
                soup = BeautifulSoup(html, "html.parser")
                
                # タイトル文字列の抽出
                title = soup.title.string.strip() if soup.title else "(タイトル未設定)"
                title = " ".join(title.split()) # 余計な改行コードや多重空白を抹消して1行にクレンジング
                
                self.results.append({
                    "url": current_url,
                    "status_code": status_code,
                    "title": title,
                    "depth": depth,
                    "parent_url": parent_url,
                    "success": 200 <= status_code < 400
                })

                # 指定された最大階層に達しておらず、かつアクセス成功の場合のみ次世代リンクをスキャン
                if depth < self.max_depth and 200 <= status_code < 300:
                    for link_tag in soup.find_all("a", href=True):
                        raw_href = link_tag["href"]
                        normalized_href = self.normalize_url(raw_href)
                        
                        if normalized_href and normalized_href not in self.visited:
                            # キュー内の二重登録を抑止
                            if not any(q[0] == normalized_href for q in queue):
                                queue.append((normalized_href, depth + 1, current_url))
                                
            except requests.exceptions.Timeout:
                print(f"[!] 要求はタイムアウト制限({TIMEOUT}秒)を越えました: {current_url}")
                self.results.append({
                    "url": current_url,
                    "status_code": 408,
                    "title": "(Request Timeout)",
                    "depth": depth,
                    "parent_url": parent_url,
                    "success": False
                })
            except Exception as e:
                print(f"[!] エラーによりアクセススキップ: {current_url} -> {str(e)}")
                self.results.append({
                    "url": current_url,
                    "status_code": 500,
                    "title": f"(Error: {type(e).__name__})",
                    "depth": depth,
                    "parent_url": parent_url,
                    "success": False
                })
                
            # 親切なディレイ (相手サーバーへのDDoSや負荷過重を厳格に防止)
            time.sleep(DELAY)

        print("\\n" + "="*50)
        print(f"[*] 巡回終了。合計 {len(self.results)} ノードが処理されました。")
        self.save_results()

    def save_results(self):
        # 1. 階層型CSVファイル書き出し (日本語文字化けをExcelでも100%防ぐための UTF-8 & BOM付き方式)
        csv_filename = "sitemap_results.csv"
        with open(csv_filename, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=["url", "status_code", "title", "depth", "parent_url", "success"])
            writer.writeheader()
            writer.writerows(self.results)
        print(f"[成果情報] CSVファイルの保存に成功しました: {csv_filename}")
        
        # 2. JSONファイル書き出し (サードパーティツールやWebビジュアライザへの受け渡しに最適)
        json_filename = "sitemap_results.json"
        with open(json_filename, "w", encoding="utf-8") as f:
            json.dump(self.results, f, indent=2, ensure_ascii=False)
        print(f"[成果情報] JSONファイルの保存に成功しました: {json_filename}")

if __name__ == "__main__":
    crawler = SitemapCrawler(START_URL, MAX_PAGES, MAX_DEPTH)
    crawler.crawl()
`;
  };

  // 非同期Pythonコードテンプレート
  const getAsyncPythonCode = () => {
    return `import asyncio
import aiohttp
import csv
import json
import sys
from bs4 import BeautifulSoup
from urllib.parse import urlparse, urljoin

# =====================================================================
# 設定パラメータ (Web UI上で編集した設定値が同期しています)
# =====================================================================
START_URL = "${startUrl}"  # 巡回を開始するURL
MAX_PAGES = ${maxPages}                       # 最大巡回ページ数（無限ループ・負荷回避）
MAX_DEPTH = ${maxDepth}                       # クロールする階層の最大深度
TIMEOUT = 10                         # ネットワーク接続タイムアウト
CONCURRENCY = 4                      # 最大並行リクエスト数 (過多なリクエストは相手サーバーを落とすため4程度を厳守しましょう)

# Webサーバー側に正当なクライアントとして振る舞うためのUser-Agent
USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AsyncSitemapCrawler/1.0"

class AsyncSitemapCrawler:
    def __init__(self, start_url, max_pages, max_depth):
        self.start_url = start_url
        self.max_pages = max_pages
        self.max_depth = max_depth
        self.base_host = urlparse(start_url).hostname
        self.visited = set()
        self.results = []
        self.queue = asyncio.Queue()
        # 同時並行アクセス数制限の壁 (Semaphore)
        self.semaphore = asyncio.Semaphore(CONCURRENCY)

    def normalize_url(self, url):
        try:
            resolved = urljoin(self.start_url, url)
            parsed = urlparse(resolved)
            if parsed.hostname != self.base_host:
                return None
            return parsed._replace(fragment="").geturl()
        except:
            return None

    async def fetch_page(self, session, url, depth, parent_url):
        # セマフォによる多重アクセス同時制限
        async with self.semaphore:
            if url in self.visited or len(self.visited) >= self.max_pages:
                return
            
            self.visited.add(url)
            print(f"[{len(self.visited)}/{self.max_pages}] 非同期巡回中: {url} (Depth: {depth})")
            
            try:
                timeout = aiohttp.ClientTimeout(total=TIMEOUT)
                async with session.get(url, timeout=timeout) as response:
                    status_code = response.status
                    
                    # リソース判別 (HTMLドキュメントのみ中身をパース)
                    content_type = response.headers.get("Content-Type", "")
                    if "text/html" not in content_type:
                        self.results.append({
                            "url": url,
                            "status_code": status_code,
                            "title": "(HTML以外のリソース)",
                            "depth": depth,
                            "parent_url": parent_url,
                            "success": True
                        })
                        return

                    # 特殊フォールバックデコードで文字化けゼロを担保
                    html = await response.text(errors="ignore")
                    soup = BeautifulSoup(html, "html.parser")
                    
                    title = soup.title.string.strip() if soup.title else "(タイトル未割り当て)"
                    title = " ".join(title.split())
                    
                    self.results.append({
                        "url": url,
                        "status_code": status_code,
                        "title": title,
                        "depth": depth,
                        "parent_url": parent_url,
                        "success": 200 <= status_code < 400
                    })

                    # 次のリンクを解析して非同期キューに追加
                    if depth < self.max_depth and 200 <= status_code < 300:
                        for a_tag in soup.find_all("a", href=True):
                            raw_href = a_tag["href"]
                            norm_href = self.normalize_url(raw_href)
                            if norm_href and norm_href not in self.visited:
                                await self.queue.put((norm_href, depth + 1, url))
                                
            except asyncio.TimeoutError:
                print(f"[!] タイムアウト発生: {url}")
                self.results.append({
                    "url": url,
                    "status_code": 408,
                    "title": "(Request Timeout)",
                    "depth": depth,
                    "parent_url": parent_url,
                    "success": False
                })
            except Exception as e:
                print(f"[!] 例外エラー検知: {url} -> {str(e)}")
                self.results.append({
                    "url": url,
                    "status_code": 500,
                    "title": f"(Error: {type(e).__name__})",
                    "depth": depth,
                    "parent_url": parent_url,
                    "success": False
                })

    async def crawl(self):
        print(f"[*] 高速非同期クローラーを起動しました...")
        print(f"[*] 対象ドメイン: {self.base_host} | 同時リクエスト限界数: {CONCURRENCY}")
        headers = {"User-Agent": USER_AGENT}
        
        # 開始URLを非同期キューにブートストラップ
        await self.queue.put((self.start_url, 1, None))
        
        async with aiohttp.ClientSession(headers=headers) as session:
            tasks = []
            
            while not self.queue.empty() and len(self.visited) < self.max_pages:
                current_url, depth, parent_url = await self.queue.get()
                
                if current_url in self.visited:
                    self.queue.task_done()
                    continue
                
                # 非同期独立コルーチンタスクをプール
                task = asyncio.create_task(self.fetch_page(session, current_url, depth, parent_url))
                tasks.append(task)
                self.queue.task_done()
                
                # イベントループに瞬間的な制御権を戻し、タスクの実行を誘発 (フリーズ防止)
                await asyncio.sleep(0.05)
                
            # 全ての起動タスクを実行完了するまで待機
            if tasks:
                await asyncio.gather(*tasks, return_exceptions=True)
                
        print(f"[*] 全ての非同期並行タスクが完了。処理数: {len(self.results)}")
        self.save_results()

    def save_results(self):
        csv_filename = "sitemap_results_async.csv"
        with open(csv_filename, "w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=["url", "status_code", "title", "depth", "parent_url", "success"])
            writer.writeheader()
            writer.writerows(self.results)
        print(f"[成果情報] CSVの保存に成功しました: {csv_filename}")

        json_filename = "sitemap_results_async.json"
        with open(json_filename, "w", encoding="utf-8") as f:
            json.dump(self.results, f, indent=2, ensure_ascii=False)
        print(f"[成果情報] JSONの保存に成功しました: {json_filename}")

if __name__ == "__main__":
    # Windowsシステム上における asyncio 制限ポリシーバグ対策を埋め込み
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    
    crawler = AsyncSitemapCrawler(START_URL, MAX_PAGES, MAX_DEPTH)
    asyncio.run(crawler.crawl())
`;
  };

  // コードコピーハンドラ
  const copyToClipboard = (code: string) => {
    navigator.clipboard.writeText(code);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // UI上の統計データの計算
  const statsSuccess = pages.filter(p => p.success).length;
  const statsErrors = pages.filter(p => !p.success).length;
  const statsTotal = pages.length;
  const successRate = statsTotal > 0 ? Math.round((statsSuccess / statsTotal) * 100) : 0;

  // 階層深度別のURLカウント
  const depthCounts = pages.reduce((acc, p) => {
    acc[p.depth] = (acc[p.depth] || 0) + 1;
    return acc;
  }, {} as { [key: number]: number });

  // ステータスコード別集計
  const statusSummary = pages.reduce((acc, p) => {
    acc[p.status] = (acc[p.status] || 0) + 1;
    return acc;
  }, {} as { [key: number]: number });

  // ツリー状オブジェクトの作成
  const urlTreeRoot = buildTree();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 font-sans selection:bg-indigo-100 selection:text-indigo-900 animate-fade-in">
      
      {/* 1. Header (Professional Polish テーマ仕様) */}
      <header className="sticky top-0 z-40 bg-white border-b border-slate-200 shadow-sm backdrop-blur-md bg-opacity-95">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center text-white font-bold shrink-0">
              S
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-slate-900 uppercase tracking-tight">
                  SpiderBot <span className="text-slate-400 font-medium ml-1 text-xs">v1.0.4</span>
                </h1>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 font-mono py-0.5 px-1.5 rounded font-bold border border-indigo-200">
                  SITEMAP PRO
                </span>
              </div>
              <p className="text-[10px] text-slate-500 font-sans">
                ビジュアルサイトマップ構築 ＆ SEOエラー巡回モデル
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Process Status</span>
              {isCrawling ? (
                <span className="text-emerald-500 text-xs font-semibold flex items-center">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full mr-1.5 animate-pulse"></span> RUNNING
                </span>
              ) : (
                <span className="text-slate-450 text-xs font-semibold flex items-center">
                  <span className="w-2 h-2 bg-slate-300 rounded-full mr-1.5"></span> IDLE
                </span>
              )}
            </div>
            <div className="w-10 h-10 bg-slate-100 rounded-full border border-slate-200 flex items-center justify-center text-slate-500 font-semibold text-xs font-mono">
              USER
            </div>
          </div>
        </div>
      </header>

      {/* メインダッシュボードコンテンツ */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* 2. Top Grid: コントロール ＆ 進行中モニター */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* 左カラム: コントロールパネル */}
          <div className="lg:col-span-12 xl:col-span-5 bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col justify-between">
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="font-semibold text-slate-900 text-sm flex items-center gap-2">
                  <Sliders size={16} className="text-indigo-600" />
                  巡回条件の設定
                </h3>
                <span className="text-[11px] text-slate-400 text-right">
                  ※ 同一ドメイン内を再帰フォローします
                </span>
              </div>

              {/* URL入力 */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700" htmlFor="startUrl">
                  巡回開始URL
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Globe size={16} />
                  </div>
                  <input
                    id="startUrl"
                    type="url"
                    disabled={isCrawling}
                    placeholder="https://example.com"
                    value={startUrl}
                    onChange={(e) => setStartUrl(e.target.value)}
                    className="block w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-sm text-slate-600 focus:outline-none focus:ring-1 focus:ring-indigo-500/20 focus:bg-white transition disabled:opacity-50 font-mono"
                  />
                </div>
              </div>

              {/* 巡回リミット調整：最大ページ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-xs font-semibold text-slate-700" htmlFor="maxPages">
                      最大巡回数
                    </label>
                    <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 px-1.5 rounded">
                      {maxPages} ページ
                    </span>
                  </div>
                  <input
                    id="maxPages"
                    type="range"
                    min="5"
                    max="50"
                    step="5"
                    disabled={isCrawling}
                    value={maxPages}
                    onChange={(e) => setMaxPages(parseInt(e.target.value, 10))}
                    className="w-full h-1 bg-slate-100 rounded-md appearance-none cursor-pointer accent-indigo-600 disabled:opacity-50"
                  />
                </div>

                {/* 最大階層深度 */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700" htmlFor="maxDepth">
                    最大階層深度 (Depth)
                  </label>
                  <select
                    id="maxDepth"
                    disabled={isCrawling}
                    value={maxDepth}
                    onChange={(e) => setMaxDepth(parseInt(e.target.value, 10))}
                    className="block w-full py-2 px-3 border border-slate-200 bg-slate-50 focus:bg-white rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500/20 transition disabled:opacity-50"
                  >
                    <option value="1">1 (トップページのみ)</option>
                    <option value="2">2 (リンク1階層遷移まで)</option>
                    <option value="3">3 (標準: リンク2階層まで)</option>
                    <option value="4">4 (深層: リンク3階層まで)</option>
                  </select>
                </div>
              </div>

              {/* 丁寧なクローラー説明 */}
              <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                  <Info size={14} className="text-indigo-500" />
                  <span>お試しクローラーのマナー規定</span>
                </div>
                <p className="text-slate-500 text-xs leading-relaxed">
                  Webブラウザをハングさせず安全に動作させるため、本番サーバーに<strong>負荷をかけないマナー機能（1秒ウェイト）</strong>、テキストHTML以外の各種非構造化バイナリスキップ、および最大50ページの安全制限を実装しています。
                </p>
              </div>
            </div>

            {/* トリガーボタン */}
            <div className="mt-6 pt-4 border-t border-slate-250">
              {isCrawling ? (
                <button
                  onClick={handleStopCrawl}
                  className="w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 active:scale-[0.98] text-white py-2.5 px-4 rounded-md text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Square size={14} fill="white" />
                  <span>STOP CRAWL</span>
                </button>
              ) : (
                <button
                  onClick={handleStartCrawl}
                  disabled={!startUrl}
                  className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white py-2.5 px-4 rounded-md text-sm font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer uppercase tracking-wide"
                >
                  <Play size={14} fill="white" className="stroke-[2.5]" />
                  <span>START CRAWL</span>
                </button>
              )}
            </div>
          </div>

          {/* 右カラム: リアルタイム進捗モニター */}
          <div className="lg:col-span-12 xl:col-span-7 bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col">
            <h3 className="font-semibold text-slate-900 text-sm flex items-center justify-between border-b border-slate-100 pb-4">
              <span className="flex items-center gap-2">
                <Cpu size={16} className="text-indigo-600" />
                クローラー動作進捗
              </span>
              {isCrawling && (
                <span className="flex h-2.5 w-2.5 relative">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-450 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
              )}
            </h3>

            {/* 進行中の数値ステータスカード (Professional Polish 仕様) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 my-5 animate-fade-in">
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                <div className="text-[10px] text-slate-400 font-bold uppercase mb-1 tracking-wide">Discovered URLs</div>
                <div className="text-xl font-bold text-slate-900 font-mono">{visitedCount} <span className="text-xs text-slate-400 font-medium">/ {maxPages}</span></div>
              </div>
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                <div className="text-[10px] text-slate-400 font-bold uppercase mb-1 tracking-wide">Queue Left</div>
                <div className="text-xl font-bold text-slate-900 font-mono">{queueLength}</div>
              </div>
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                <div className="text-[10px] text-emerald-600 font-bold uppercase mb-1 tracking-wide">Success (2xx)</div>
                <div className="text-xl font-bold text-emerald-600 font-mono">{statsSuccess}</div>
              </div>
              <div className="bg-white p-4 rounded-lg border border-slate-200 shadow-sm">
                <div className="text-[10px] text-red-500 font-bold uppercase mb-1 tracking-wide">Errors / Fails</div>
                <div className="text-xl font-bold text-red-650 font-mono">{statsErrors}</div>
              </div>
            </div>

            {/* クローラー動作ログモニター (ターミナル風) */}
            <div className="flex-1 flex flex-col space-y-2 min-h-[175px] max-h-[175px]">
              <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                <span className="flex items-center gap-1 font-medium">
                  <Terminal size={12} />
                  巡回詳細ログ
                </span>
                <span className="text-[11px] font-mono">{pages.length}件収集</span>
              </div>
              <div className="flex-1 bg-slate-900 text-slate-300 font-mono text-[11px] p-3 rounded-lg overflow-y-auto space-y-1.5 scrollbar-thin">
                {logs.length === 0 ? (
                  <div className="text-slate-500 italic h-full flex items-center justify-center text-center py-8">
                    巡回を開始すると、こちらにリアルタイムログが流れます。<br/>
                    相手ドメインに負荷をかけないマナー重視（1秒間隔）で動作します。
                  </div>
                ) : (
                  logs.map((log, index) => (
                    <div key={index} className="leading-snug">
                      <span className="text-slate-500 font-light select-none mr-2">[{index + 1}]</span>
                      {log}
                    </div>
                  ))
                )}
                <div ref={logEndRef} />
              </div>
            </div>

            {/* 現在アクセス中のURLバー */}
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1 font-semibold">
                <RefreshCw size={12} className={isCrawling ? "animate-spin text-indigo-500" : ""} />
                ステータス:
              </span>
              <span className="font-mono text-slate-700 max-w-sm md:max-w-md text-right text-ellipsis overflow-hidden whitespace-nowrap ml-2">
                {currentCrawlingUrl ? currentCrawlingUrl : progressMessage || '待機中'}
              </span>
            </div>
          </div>
        </section>

        {/* 3. クロール結果の一覧・ビジュアル構造マップセクション */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col min-h-[500px]">
          
          {/* ツールバー: フィルタ ＆ タブ切り替え */}
          <div className="bg-slate-50/70 border-b border-slate-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            {/* タブ (Professional Polish 仕様) */}
            <div className="flex bg-slate-200/50 p-1 rounded-lg w-fit">
              <button
                onClick={() => setActiveView('table')}
                className={`py-1.5 px-4 rounded-md text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${activeView === 'table' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/40' : 'text-slate-600 hover:text-slate-900'}`}
              >
                <FileText size={14} className={activeView === 'table' ? "text-indigo-600" : ""} />
                <span>URLリスト ({pages.length})</span>
              </button>
              <button
                onClick={() => setActiveView('tree')}
                className={`py-1.5 px-4 rounded-md text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${activeView === 'tree' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/40' : 'text-slate-600 hover:text-slate-900'}`}
              >
                <Folder size={14} className={activeView === 'tree' ? "text-indigo-600" : ""} />
                <span>サイトマップ階層</span>
              </button>
              <button
                onClick={() => setActiveView('stats')}
                className={`py-1.5 px-4 rounded-md text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${activeView === 'stats' ? 'bg-white text-slate-900 shadow-sm border border-slate-200/40' : 'text-slate-600 hover:text-slate-900'}`}
              >
                <AlertTriangle size={14} className={activeView === 'stats' ? "text-indigo-600" : ""} />
                <span>SEO集計・分析</span>
              </button>
            </div>

            {/* 検索 ＆ フィルタ */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="URL・タイトルで検索..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1 bg-white border border-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500/20 text-xs rounded-md w-48 transition font-mono text-slate-600"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="py-1 pl-2.5 pr-8 bg-white border border-slate-300 text-xs rounded-md focus:outline-none focus:ring-1 focus:ring-indigo-500/20 transition text-slate-600 font-semibold"
              >
                <option value="all">すべて表示</option>
                <option value="success">正常 (2xx/3xxのみ)</option>
                <option value="error">エラー (4xx/5xxのみ)</option>
              </select>

              {/* CSV/JSON エクスポート */}
              <div className="flex gap-1">
                <button
                  onClick={downloadCSV}
                  disabled={pages.length === 0}
                  className="px-3 py-1 bg-slate-50 border border-slate-300 rounded text-slate-600 hover:bg-slate-100 transition disabled:opacity-40 disabled:pointer-events-none font-semibold text-[11px] flex items-center gap-1 cursor-pointer shadow-sm"
                  title="CSVとしてエクスポート (Excel文字化け対策済み)"
                >
                  <Download size={12} />
                  <span>CSV</span>
                </button>
                <button
                  onClick={downloadJSON}
                  disabled={pages.length === 0}
                  className="px-3 py-1 bg-slate-50 border border-slate-300 rounded text-slate-600 hover:bg-slate-100 transition disabled:opacity-40 disabled:pointer-events-none font-semibold text-[11px] flex items-center gap-1 cursor-pointer shadow-sm"
                  title="JSONとしてエクスポート"
                >
                  <Download size={12} />
                  <span>JSON</span>
                </button>
              </div>

            </div>
          </div>

          {/* ビューエリアのラッパー */}
          <div className="flex-1 flex flex-col">
            {pages.length === 0 ? (
              <div className="text-center py-20 text-slate-400 italic text-xs font-sans">
                現在、巡回して取得されたデータがありません。上の入力欄に開始URLを入力し「START CRAWL」を実行してください。
              </div>
            ) : (
              <>
                {/* A. リスト（テーブル）ビュー */}
                {activeView === 'table' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] uppercase font-bold tracking-wider font-sans select-none">
                          <th className="py-2.5 px-4 w-12 text-center md:w-16">番号</th>
                          <th className="py-2.5 px-4 w-24">STATUS</th>
                          <th className="py-2.5 px-4 md:w-72">ページタイトル &lt;title&gt;</th>
                          <th className="py-2.5 px-4">取得した完全URL</th>
                          <th className="py-2.5 px-4 w-20 text-center">階層深度</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-sans">
                        {filteredPages.map((page, idx) => {
                          const badStatus = page.status === 0 || page.status >= 400;
                          return (
                            <tr key={idx} className="hover:bg-slate-50/50 transition">
                              <td className="py-2.5 px-4 text-center text-slate-400 font-mono text-[10px]">{idx + 1}</td>
                              <td className="py-2.5 px-4 font-mono font-semibold">
                                <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${badStatus ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-700'}`}>
                                  {page.status === 0 ? 'FAIL/ERR' : page.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 font-semibold text-slate-800 break-all select-all">{page.title || '(No Title)'}</td>
                              <td className="py-2.5 px-4 text-slate-550 break-all select-all font-mono text-[10px]">{page.url}</td>
                              <td className="py-2.5 px-4 text-center font-mono font-semibold text-slate-600">{page.depth}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* B. ディレクトリツリービュー */}
                {activeView === 'tree' && (
                  <div className="p-6">
                    <div className="mb-4 bg-slate-50 p-3 rounded-md border border-slate-200/60 text-xs text-slate-500 font-sans">
                      <strong>💡 特徴:</strong> URLをパス（/）で分解し、Screaming FrogやOSのエクスプローラーと同様の<strong>論理的ツリー構造（ディレクトリツリー）</strong>として表現しています。各フォルダを開閉しながら、サイトマップのネスト関係やタイトル漏れを分かりやすく調査可能です。
                    </div>
                    <div className="border border-slate-200 rounded-md p-4 bg-slate-50/20">
                      {Object.values(urlTreeRoot.children).map((child, idx) => (
                        <TreeItem key={idx} node={child} isLast={true} />
                      ))}
                    </div>
                  </div>
                )}

                {/* C. SEOサマリー・統計パネルビュー */}
                {activeView === 'stats' && (
                  <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
                    
                    {/* 成功率 ＆ ステータス内訳 */}
                    <div className="border border-slate-200 rounded-md p-5 bg-white space-y-6">
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-500">ステータスコード比率分析 (SEO/UX)</h4>
                      
                      {/* 特製自製SVG円グラフ */}
                      <div className="flex items-center gap-8">
                        <div className="relative w-28 h-28 flex items-center justify-center shrink-0">
                          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                            {/* 背景円 */}
                            <circle cx="50" cy="50" r="40" fill="transparent" stroke="#f1f5f9" strokeWidth="12" />
                            {/* 成功率 */}
                            <circle 
                              cx="50" 
                              cy="50" 
                              r="40" 
                              fill="transparent" 
                              stroke="#4f46e5" 
                              strokeWidth="12" 
                              strokeDasharray={`${2 * Math.PI * 40}`}
                              strokeDashoffset={`${2 * Math.PI * 40 * (1 - successRate / 100)}`}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="absolute flex flex-col items-center justify-center text-center">
                            <span className="text-xl font-bold font-mono tracking-tight text-slate-800">{successRate}%</span>
                            <span className="text-[9px] font-semibold text-slate-400">SUCCESS</span>
                          </div>
                        </div>

                        <div className="space-y-3 flex-1 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 font-medium text-slate-600">
                              <span className="w-2.5 h-2.5 rounded bg-indigo-600 inline-block"></span>
                              正常接続 (2xx)
                            </span>
                            <span className="font-mono font-bold text-slate-800">{statsSuccess} URL ({successRate}%)</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 font-medium text-slate-600">
                              <span className="w-2.5 h-2.5 rounded bg-red-400 inline-block"></span>
                              エラー (4xx/5xxなど)
                            </span>
                            <span className="font-mono font-bold text-slate-800">{statsErrors} URL ({100 - successRate}%)</span>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between font-semibold">
                            <span>合計検証URL</span>
                            <span className="font-mono">{statsTotal} ページ</span>
                          </div>
                        </div>
                      </div>

                      {/* ステータスコードごとの詳細一覧 */}
                      <div className="space-y-1.5 pt-4 border-t border-slate-100">
                        <span className="text-[10px] font-bold text-slate-500 block uppercase mb-1">コード別詳細カウンター</span>
                        {Object.entries(statusSummary).map(([code, count]) => {
                          const bad = parseInt(code, 10) >= 400;
                          return (
                            <div key={code} className="flex justify-between items-center text-xs py-1 px-2 rounded hover:bg-slate-50">
                              <span className={`font-mono font-semibold px-1 py-0.5 rounded text-[11px] ${bad ? 'bg-red-50 text-red-650' : 'bg-slate-150 text-slate-705'}`}>
                                Status {code}
                              </span>
                              <span className="font-mono text-slate-600 font-medium">{count} ページ</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* 深度ごとのURL分布 （ディレクトリ段数カウント） */}
                    <div className="border border-slate-200 rounded-md p-5 bg-white space-y-4">
                      <h4 className="font-semibold text-xs uppercase tracking-wider text-slate-500">深度別URL分布 (Depth)</h4>
                      <p className="text-xs text-slate-500 leading-relaxed font-sans">
                        一般的に、重要コンテンツはトップページから「<strong>3クリック以内 (Depth 3以下)</strong>」にアクセスできる構造が理想的です。Depth 4以上に隔離されているものは、検索エンジンがクローリングしにくく、インデックス機会の減少に繋がります。
                      </p>

                      <div className="space-y-3 pt-2">
                        {[1, 2, 3, 4].map(d => {
                          const count = depthCounts[d] || 0;
                          const ratio = statsTotal > 0 ? (count / statsTotal) * 100 : 0;
                          return (
                            <div key={d} className="space-y-1">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-600">Depth {d} {d === 1 ? '(トップ)' : d === 2 ? '(親階層)' : d === 3 ? '(標準枝)' : '(深層)'}</span>
                                <span className="font-mono font-semibold text-slate-800">{count} URL ({Math.round(ratio)}%)</span>
                              </div>
                              <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full rounded-full transition-all duration-500 ${d >= 4 ? 'bg-amber-400' : 'bg-indigo-600'}`}
                                  style={{ width: `${ratio}%` }}
                                ></div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* 4. AI SEO診断アナリスト（Gemini統合：クロール完了時に動く本物のAI体験） */}
        {pages.length > 0 && (
          <section className="bg-gradient-to-r from-slate-900 to-indigo-950 border border-slate-800 rounded-2xl shadow-lg p-6 text-white space-y-6 animate-fade-in relative overflow-hidden">
            <div className="absolute right-0 top-0 opacity-10 pointer-events-none transform translate-x-12 -translate-y-12">
              <Sparkles size={250} className="text-white shrink-0" />
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/15 pb-4 font-sans">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-indigo-500 text-white flex items-center justify-center animate-pulse shadow-md">
                  <Sparkles size={18} className="stroke-[2]" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base flex items-center gap-2 text-white">
                    AI SEO診断アナリスト
                  </h3>
                  <p className="text-xs text-slate-305">
                    現在のクローリング結果をGeminiに渡し、SEO問題の指摘やサイトマップの改善案を自動生成
                  </p>
                </div>
              </div>

              <button
                onClick={handleRunAIAnalysis}
                disabled={isAnalyzing}
                className="py-2.5 px-5 bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] rounded-xl font-medium text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-indigo-900 border border-indigo-400/20 text-white disabled:bg-indigo-800 disabled:pointer-events-none transition"
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>AI診断実行中 (数秒かかります)...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>SEO分析 ＆ 改善レポートの作成</span>
                  </>
                )}
              </button>
            </div>

            {/* AIのエラー表示 */}
            {aiError && (
              <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-xl text-xs text-red-200 flex gap-3.5 font-sans">
                <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">AI診断処理に失敗しました</p>
                  <p className="opacity-80">{aiError}</p>
                </div>
              </div>
            )}

            {/* AI解析結果表示エリア */}
            {aiAnalysis ? (
              <div className="bg-white/[0.04] backdrop-blur-sm border border-white/10 rounded-xl p-5 space-y-4 text-xs select-all text-slate-200">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300 font-sans">
                  <CheckCircle2 size={14} />
                  <span>AI SEO & Site Structure Audit Report</span>
                </div>
                
                {/* 擬似マークダウンコンパイラによる美麗なマークダウン装飾 */}
                <div className="prose prose-sm prose-invert max-w-none text-slate-300 space-y-3.5 leading-relaxed text-[12px]">
                  {aiAnalysis.split('\n').map((line, idx) => {
                    const cleanLine = line.trim();
                    if (cleanLine.startsWith('# ')) {
                      return <h2 key={idx} className="text-base font-bold text-white font-display border-b border-white/10 pb-2 mt-4">{cleanLine.slice(2)}</h2>;
                    }
                    if (cleanLine.startsWith('## ')) {
                      return <h3 key={idx} className="text-sm font-bold text-indigo-300 font-display mt-4">{cleanLine.slice(3)}</h3>;
                    }
                    if (cleanLine.startsWith('### ')) {
                      return <h4 key={idx} className="text-xs font-bold text-indigo-400 mt-2">{cleanLine.slice(4)}</h4>;
                    }
                    if (cleanLine.startsWith('- ') || cleanLine.startsWith('* ')) {
                      return <li key={idx} className="ml-4 list-disc text-slate-300 pl-1">{cleanLine.slice(2)}</li>;
                    }
                    if (cleanLine.match(/^\d+\.\s/)) {
                      return <li key={idx} className="ml-4 list-decimal text-slate-300 pl-1">{cleanLine.replace(/^\d+\.\s/, '')}</li>;
                    }
                    if (cleanLine.startsWith('> ')) {
                      return <blockquote key={idx} className="border-l-4 border-indigo-500 pl-3 italic text-slate-400 bg-white/5 py-1 rounded-r-lg my-2">{cleanLine.slice(2)}</blockquote>;
                    }
                    if (cleanLine === '') {
                      return <div key={idx} className="h-2"></div>;
                    }
                    return <p key={idx} className="text-slate-300">{line}</p>;
                  })}
                </div>
              </div>
            ) : !isAnalyzing && (
              <div className="text-center py-6 text-slate-400 italic text-xs font-sans">
                「SEO分析 ＆ 改善レポート of 作成」ボタンをクリックすると、現在抽出された {pages.length} 個のURL・タイトル情報をインテリジェントに解析し、SEO改善のための具体的なアクションプラン、重複問題、404への対処等をAIが自動出力します。
              </div>
            )}
          </section>
        )}

        {/* 5. Pythonスクリプトジェネレーター ＆ 解説チュートリアル（本アプリのコアバリュー） */}
        <section className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="font-bold text-slate-900 text-base flex items-center gap-2 uppercase tracking-tight">
              <Terminal size={18} className="text-indigo-600 shrink-0" />
              ローカル用 Python クローラースクリプト自動生成
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              大規模なサイトを巡回する際は、ブラウザ上よりもPCローカルのシェルで動くPythonクローラーを使用する方が安定します。以下のスクリプトは、上記であなたが入力した開始URL「<strong>{startUrl}</strong>」などの値が<strong>リアルタイムにコード内に自動的に埋め込まれた</strong>、完成版コードです。
            </p>
          </div>

          {/* Python スクリプトのタブ切り替え */}
          <div className="flex flex-col md:flex-row gap-6 font-sans">
            
            {/* 左: スクリプトタブ ＆ ソースコード */}
            <div className="flex-1 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex bg-slate-200/50 p-1 rounded-lg">
                  <button
                    onClick={() => setPythonTab('sync')}
                    className={`py-1.5 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${pythonTab === 'sync' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
                  >
                    <BookOpen size={13} />
                    <span>requests+BS4 同期型（標準型）</span>
                  </button>
                  <button
                    onClick={() => setPythonTab('async')}
                    className={`py-1.5 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${pythonTab === 'async' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}
                  >
                    <Flame size={13} className="text-indigo-600" />
                    <span>aiohttp+BS4 非同期型（大規模・超高速）</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => copyToClipboard(pythonTab === 'sync' ? getSyncPythonCode() : getAsyncPythonCode())}
                    className="px-3 py-1 bg-slate-50 border border-slate-300 rounded text-slate-600 hover:bg-slate-100 transition text-[11px] font-semibold flex items-center gap-1 cursor-pointer shadow-sm"
                    title="コードをコピー"
                  >
                    {isCopied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                    <span>{isCopied ? 'コピー完了' : 'コードコピー'}</span>
                  </button>
                  <button
                    onClick={() => downloadPythonScript(pythonTab)}
                    className="px-3 py-1 bg-slate-905 hover:bg-slate-800 text-white rounded transition text-[11px] font-semibold flex items-center gap-1 cursor-pointer shadow-sm bg-slate-900"
                    title="Pythonファイルとして保存"
                  >
                    <Download size={12} />
                    <span>.pyファイル保存</span>
                  </button>
                </div>
              </div>

              {/* コードエリア */}
              <div className="relative">
                <pre className="bg-slate-900 text-slate-300 font-mono text-[11px] leading-relaxed p-4 rounded-xl max-h-[420px] overflow-auto border border-slate-850 selection:bg-slate-800 scrollbar-thin">
                  <code>
                    {pythonTab === 'sync' ? getSyncPythonCode() : getAsyncPythonCode()}
                  </code>
                </pre>
              </div>
            </div>

            {/* 右: ステップバイステップ 実行方法チュートリアル */}
            <div className="w-full md:w-80 bg-slate-50 border border-slate-200 rounded-xl p-5 flex flex-col space-y-4 max-h-[465px] overflow-auto font-sans">
              <div>
                <h4 className="font-semibold text-slate-900 text-xs uppercase tracking-wider flex items-center gap-1.5">
                  <BookOpen size={14} className="text-indigo-600 shrink-0" />
                  ステップバイステップ解説
                </h4>
                <p className="text-[11px] text-slate-400 mt-1 font-sans">
                  1分でお手元のPC環境でクローラーを起動する手順
                </p>
              </div>

              {/* チュートリアルナビ */}
              <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-200/50 rounded-lg">
                <button
                  onClick={() => setTutorialTab('env')}
                  className={`py-1 text-[10px] font-bold rounded transition cursor-pointer ${tutorialTab === 'env' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  1.環境
                </button>
                <button
                  onClick={() => setTutorialTab('install')}
                  className={`py-1 text-[10px] font-bold rounded transition cursor-pointer ${tutorialTab === 'install' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  2.依存類
                </button>
                <button
                  onClick={() => setTutorialTab('run')}
                  className={`py-1 text-[10px] font-bold rounded transition cursor-pointer ${tutorialTab === 'run' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  3.動かす
                </button>
                <button
                  onClick={() => setTutorialTab('robust')}
                  className={`py-1 text-[10px] font-bold rounded transition cursor-pointer ${tutorialTab === 'robust' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
                >
                  4.頑健
                </button>
              </div>

              {/* チュートリアルの中身 */}
              <div className="flex-1 text-xs space-y-3 pt-1">
                {tutorialTab === 'env' && (
                  <div className="space-y-2.5">
                    <p className="font-semibold text-slate-800">1. Pythonのインストール</p>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      コンピュータにPython（推奨 3.8〜3.12）がインストールされている必要があります。
                    </p>
                    <div className="bg-slate-900 p-2.5 rounded-lg text-slate-400 font-mono text-[10px] space-y-1">
                      <div># Windowsの場合:</div>
                      <div className="text-emerald-400">python --version</div>
                      <div className="mt-2 text-slate-500"># macOS/Linuxの場合:</div>
                      <div className="text-emerald-400">python3 --version</div>
                    </div>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      上記コマンドでバージョンが表示されれば正常にセットアップされています。
                    </p>
                  </div>
                )}

                {tutorialTab === 'install' && (
                  <div className="space-y-2.5 font-sans">
                    <p className="font-semibold text-slate-800">2. 必要なライブラリのセットアップ</p>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      Pythonには、ページにアクセスする `requests` や `aiohttp`、およびHTMLからタイトル・リンクを解析する `beautifulsoup4` が必要です。
                    </p>
                    <p className="text-slate-500 text-[11px]">以下のコマンドをターミナルでコピーして実行してください：</p>
                    <div className="bg-slate-900 p-3 rounded-lg text-emerald-400 font-mono text-[10px] space-y-2 selection:bg-slate-800 overflow-x-auto">
                      <div># Requests同期版の場合</div>
                      <div className="text-slate-200 select-all font-semibold">pip install requests beautifulsoup4</div>
                      <div className="mt-2 text-slate-500"># non-blocking 非同期版の場合</div>
                      <div className="text-slate-200 select-all font-semibold">pip install aiohttp beautifulsoup4</div>
                    </div>
                  </div>
                )}

                {tutorialTab === 'run' && (
                  <div className="space-y-2.5 font-sans">
                    <p className="font-semibold text-slate-800">3. スクリプトの保存 ＆ 実行方法</p>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      上記で生成されたコードを <code>crawler.py</code> という名前で保存します。保存したディレクトリに移動し、以下のように起動します：
                    </p>
                    <div className="bg-slate-900 p-2.5 rounded-lg text-slate-400 font-mono text-[10px] space-y-2">
                      <div className="text-slate-500"># 実行コマンド</div>
                      <div className="text-emerald-400">python crawler.py</div>
                      <div className="text-slate-500"># (または python3 crawler.py)</div>
                    </div>
                    <div className="border-l-2 border-indigo-500 pl-2 text-slate-500 italic text-[10px] leading-relaxed">
                      巡回が終了すると、実行した階層に <code>sitemap_results.csv</code> および <code>.json</code> が一斉に自動生成されます！
                    </div>
                  </div>
                )}

                {tutorialTab === 'robust' && (
                  <div className="space-y-2 text-[11px] text-slate-500 leading-relaxed font-sans">
                    <p className="font-semibold text-slate-800 text-xs">🛠️ 大規模サイトでも途中でクラッシュさせないプロの防衛策</p>
                    <p>
                      <strong>1. User-Agentの偽装:</strong> Bot対策プラグインによる遮断を回避するため、本当のブラウザになりすます擬似ヘッダーを持たせています。
                    </p>
                    <p>
                      <strong>2. Keep-Alive（Sessionの維持）:</strong> 毎回TCP接続を確率し直すとエラーや制限に直面するため、同一通信網を維持するセッション機能を利用しています。
                    </p>
                    <p>
                      <strong>3. リソースタイプ指定保護:</strong> サイト内にある 20MBのZipやPDFファイルを開いてパースし、メモリ上限で落ちないよう、<code>Content-Type</code> ヘッダーが <code>text/html</code> のもの以外を遮断してメモリを死守します。
                    </p>
                    <p>
                      <strong>4. 頑強な例外補足 (Try-Except):</strong> サーバが404, 500, 408(タイムアウト)を拒否してもスクリプト自体はクラッシュせず、結果行にステータスと共に記録して次に進めます。
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* 6. Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-16 text-xs text-center text-slate-400 font-mono">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 SpiderBot Sitemap Engine. All rights reserved.</p>
          <p className="text-[10px] text-slate-300 mt-1">
            Built with React & Express Backend (SSE Data Stream Engine)
          </p>
        </div>
      </footer>





                {tutorialTab === 'run' && (
                  <div className="space-y-2.5">
                    <p className="font-semibold text-slate-800">3. スクリプトの保存 ＆ 実行方法</p>
                    <p className="text-slate-500 leading-relaxed text-[11px]">
                      上記で生成されたコードを <code>crawler.py</code> という名前で保存します。保存したディレクトリに移動し、以下のように起動します：
                    </p>
                    <div className="bg-slate-950 p-2.5 rounded-lg text-slate-400 font-mono text-[10px] space-y-2">
                      <div className="text-slate-500"># 実行コマンド</div>
                      <div className="text-emerald-400">python crawler.py</div>
                      <div className="text-slate-500"># (または python3 crawler.py)</div>
                    </div>
                    <div className="border-l-2 border-emerald-500 pl-2 text-slate-500 italic text-[10px] leading-relaxed">
                      巡回が終了すると、実行した階層に <code>sitemap_results.csv</code> および <code>.json</code> が一斉に自動生成されます！
                    </div>
                  </div>
                )}

                {tutorialTab === 'robust' && (
                  <div className="space-y-2 text-[11px] text-slate-500 leading-relaxed">
                    <p className="font-semibold text-slate-800 text-xs">🛠️ 大規模サイトでも途中でクラッシュさせないプロの防衛策</p>
                    <p>
                      <strong>1. User-Agentの偽装:</strong> Bot対策プラグインによる遮断を回避するため、本当のブラウザになりすます擬似ヘッダーを持たせています。
                    </p>
                    <p>
                      <strong>2. Keep-Alive（Sessionの維持）:</strong> 毎回TCP接続を確率し直すとエラーや制限に直面するため、同一通信網を維持するセッション機能を利用しています。
                    </p>
                    <p>
                      <strong>3. リソースタイプ指定保護:</strong> サイト内にある 20MBのZipやPDFファイルを開いてパースし、メモリ上限で落ちないよう、<code>Content-Type</code> ヘッダーが <code>text/html</code> のもの以外を遮断してメモリを死守します。
                    </p>
                    <p>
                      <strong>4. 頑強な例外補足 (Try-Except):</strong> サーバが404, 500, 408(タイムアウト)を拒否してもスクリプト自体はクラッシュせず、結果行にステータスと共に記録して次に進めます。
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* 6. Footer */}
      <footer className="bg-white border-t border-slate-200 py-6 mt-16 text-xs text-center text-slate-400 font-mono">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 Sitemap Crawler Lite Team. All rights reserved.</p>
          <p className="text-[10px] text-slate-300 mt-1">
            Built with React & Express Backend (SSE Data Stream Engine)
          </p>
        </div>
      </footer>

    </div>
  );
}
