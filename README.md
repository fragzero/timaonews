# Timao News

Scrapes the latest Corinthians news from Google News and automatically posts them to [@timaonews](https://x.com/timaonews) on Twitter/X.

## Prerequisites

- Node.js 18+
- npm
- Twitter/X Developer Account with API access

## Setup

```bash
npm install
npm run install-browsers
```

### Twitter/X API Setup

1. Go to the [Twitter Developer Portal](https://developer.x.com/en/portal/dashboard)
2. Create a project/app with **Read and Write** permissions
3. Generate your API keys and access tokens
4. Create a `.env` file in the project root (copy from `.env.example`):

```bash
cp .env.example .env
```

5. Fill in your credentials in `.env`:

```env
TWITTER_APP_KEY=your_api_key_here
TWITTER_APP_SECRET=your_api_secret_here
TWITTER_ACCESS_TOKEN=your_access_token_here
TWITTER_ACCESS_SECRET=your_access_token_secret_here
```

> **Important:** The Access Token and Secret must be generated for the `@timaonews` account with Read and Write permissions.

## Usage

### Scrape news only

```bash
npm start
```

### Post scraped news to Twitter/X

```bash
npm run post
```

### Scrape and post in one step

```bash
npm run scrape-and-post
```

## How it works

### Scraping (`scrape.js`)

1. Opens Google News Corinthians topic page using Playwright (headless Chromium)
2. Extracts all article links from the page
3. Takes the **last 3** articles
4. Navigates to each Google News link, which redirects to the original source website
5. Captures the final URL after all redirects complete
6. Saves the results to `corinthians_news.json`

### Posting (`post.js`)

1. Reads articles from `corinthians_news.json`
2. Composes a tweet for each article with:
   - Article title
   - Original source URL
   - Hashtags: `#Corinthians #Timão #VaiCorinthians`
3. Posts each tweet to `@timaonews` via the Twitter API v2
4. Waits 2 seconds between tweets to avoid rate limiting
5. Handles character limits (280 chars) by truncating titles if needed
6. Saves a posting log to `post_log.json`

## Output Files

| File | Description |
|------|-------------|
| `corinthians_news.json` | Scraped articles with final redirect URLs |
| `post_log.json` | Log of posted tweets with status and tweet URLs |

## Example Tweet

```
📰 Corinthians vê gramado da Arena 'nível 2014' e projeta ampliação

🔗 https://www.cnnbrasil.com.br/esportes/futebol/corinthians/...

#Corinthians #Timão #VaiCorinthians
```

## Alternative: Official X MCP Server

X provides an official MCP (Model Context Protocol) server that allows AI agents to interact with the X API directly. See the official docs: **https://docs.x.com/tools/mcp**

The hosted server is available at `https://api.x.com/mcp` (protocol `2025-06-18`, serverInfo: `xmcp`). You can use it via the open-source [xurl MCP bridge](https://github.com/xdevplatform/xmcp), which handles OAuth and injects a fresh Bearer token on every call.

### Using the X MCP with this project

This project also includes `post-mcp.js` which uses the official X MCP server to post tweets:

```bash
npm run post-mcp
```

This approach uses the official `@xdevplatform/xmcp` package and is the recommended method by X for AI-agent integrations.

## Project Structure

```
timaonews/
├── scrape.js           # News scraper (Google News → final URLs)
├── post.js             # Twitter/X posting script (twitter-api-v2)
├── post-mcp.js         # Twitter/X posting via official X MCP server
├── package.json        # Dependencies and scripts
├── .env.example        # Template for API credentials
├── .env                # Your actual credentials (git-ignored)
├── corinthians_news.json  # Scraped articles output
└── post_log.json       # Posting results log
```

## References

- [X MCP Official Docs](https://docs.x.com/tools/mcp)
- [xdevplatform/xmcp on GitHub](https://github.com/xdevplatform/xmcp)
- [Twitter API v2 Documentation](https://developer.x.com/en/docs/twitter-api)
