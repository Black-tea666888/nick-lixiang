# ruins-peer（Cloudflare 版連線配對伺服器）

取代 Render 上的 PeerJS 伺服器，不會睡著、冷啟動快。

## 上線步驟
1. GitHub repo → Settings → Secrets and variables → Actions，新增：
   - `CLOUDFLARE_API_TOKEN`：Cloudflare 後台 → My Profile → API Tokens → 用範本「Edit Cloudflare Workers」建立
   - `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 後台右側欄的 Account ID
2. Actions → 「Deploy peer relay worker」→ Run workflow。
3. 部署完會得到 `ruins-peer.<你的子網域>.workers.dev`，把 `ruins/js/config.js` 的 `peer.host` 改成它。
