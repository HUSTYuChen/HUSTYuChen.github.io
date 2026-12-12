# Yu Chen's academic website

网站继续由 **Jekyll / GitHub Pages** 构建。当前样式与预览采用相同的白底、文楷字体及左右分栏。

## 内容在哪里修改

| 内容 | 文件 |
| --- | --- |
| 个人简介、教育经历、成绩排名、研究方向、News and Updates | `index.md` |
| 论文页说明、筛选按钮及分组展示 | `publications.md` |
| **全部论文、投稿稿件、学位论文及竞赛稿件的条目** | `_data/publications.json` |
| 论文分组名称和顺序 | `_data/publication_groups.json` |
| 项目介绍及配图 | `projects.md` |
| 奖学金、竞赛、荣誉和服务经历 | `awards.md` |
| 博客索引与笔记链接 | `blogs.md` |
| C++ 笔记正文 | `blogs/Cpp_learning.md` |
| 邮箱、ORCID、社交主页、导航 | `_config.yml` |
| 页面布局 / 公共组件 | `_layouts/page.html` / `_includes/` |
| 字体、字号、留白、手机布局 | `assets/css/academic.css` |

修改现有 `.md` 文件正文时，保留顶部的 `---` 配置区块，以及页面需要的 `{% include ... %}` / `{% for ... %}` 模板代码。

## 添加或修改一篇论文

在 `_data/publications.json` 中维护一个条目，字段示例：

```json
{
  "id": "work-40",
  "category": "transformer",
  "group": "transformer",
  "status": "published",
  "title": "Paper title",
  "url": "https://doi.org/YOUR-DOI",
  "authors": "Yu Chen, ...",
  "venue": "Journal, year",
  "notes": [],
  "resources": [{"label": "Code", "url": "https://github.com/..."}],
  "doi": "YOUR-DOI",
  "featured": false,
  "featured_order": 0
}
```

- `id` 必须唯一；数据文件的顺序就是分组内的展示顺序。
- `category` 使用 `transformer`、`machine`、`beamline`、`other`、`thesis` 或 `competition`。
- 投稿条目：`status` 为 `submitted`，`group` 为 `under_review`；录用/发表后同时更新状态、分组和期刊信息。
- `competition` 条目自动展示在 Awards，其他条目展示在 Publications。
- 首页精选依据已核对的 ORCID Featured works；设 `featured: true`，并用 `featured_order` 指定顺序。**当前是手动维护，不会实时同步 ORCID。**
- 作者、链接、题目和期刊只需在此修改一次，首页与完整列表同时生效。
- 引用次数现已切换到 **Google Scholar**。免费实现参考 [Zhe Chen 网站的定时抓取与缓存方法](https://github.com/zhechen06/zhechen06.github.io/blob/main/.github/workflows/google-scholar-stats.yml)，本仓库使用无额外依赖的 Node.js 脚本实现，不需要 SerpApi、API key 或付费代理。
- 逐篇引用缓存位于 `_data/citations.json`；总引用数、h-index、i10-index 来自你 Google Scholar 主页的 **All** 列，保存在 `_data/citation_summary.json`，不再从本站论文子集计算。
- `.github/workflows/update-citations.yml` 每天北京时间 09:23 正常请求公开主页、保存结果并请求 GitHub Pages 重新构建。Google 返回限流、验证码或异常页面时不尝试绕过，保留上次成功的数值和日期，不改成 `0`。因此是每日尝试自动更新，无法保证每次抓取都成功。
- 本地执行 `npm run citations` 可手动同步；`GOOGLE_SCHOLAR_ID` 可覆盖默认的 `IdX2vO4AAAAJ`。抓取逻辑在 `scripts/sync-google-scholar.mjs`，解析及匹配逻辑在 `scripts/google-scholar.mjs`，`npm test` 检查指标和解析逻辑。
- 英文论文按标题严格匹配，中文题目等翻译差异可在对应论文中设置 `scholar_citation_id` 精确关联；尚未匹配的条目显示 `—`，不会使用 OpenAlex 数值冒充 Google Scholar。
- 当前只保存 JSON 数据，不执行抓取到的网页脚本。统计来源和最后成功更新时间显示在页面及引用徽标中。
- 原网站部分论文的年份与 ORCID 的正式卷期年份不同；数据保留原网站记录，后续可按希望采用的 online-first / 正式卷期口径统一。

原博客中的 `blogs/NLP.pdf` 当前不在仓库内，因此索引保留笔记名称并标记暂不可用。恢复文件后，在 `blogs.md` 中补回链接即可。

## 本地预览（无需 Ruby）

先安装 [Node.js](https://nodejs.org/)，在仓库目录执行：

```powershell
npm ci
npm run check
npm run preview
```

访问 <http://127.0.0.1:4174/>。修改 Markdown、数据或样式后刷新浏览器即可；预览终端停止后链接失效。

这是使用 LiquidJS 和 Markdown-it 的本地辅助预览；GitHub Pages 的正式构建仍使用 Jekyll / Kramdown。主要页面、Liquid 组件和 CSS 共享，部分 Markdown 细节可能存在差别。

## Jekyll 构建

安装 Ruby 和 Bundler 后：

```powershell
bundle install
bundle exec jekyll serve --host 127.0.0.1 --port 4000
```

发布前可执行 `bundle exec jekyll build` 验证正式构建。统计脚本只在 production 环境加载。

`.preview/`、`_site/` 和 `node_modules/` 不应提交。无需删除旧备份；现有 `backup/` 文件保留。
