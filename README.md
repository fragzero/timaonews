# Timao News

Scrapes the latest Corinthians news from Google News and posts them to [@timaonews](https://x.com/timaonews) on Twitter/X using the **Official X MCP Server**.

## What is X MCP?

X provides an official [Model Context Protocol (MCP)](https://docs.x.com/tools/mcp) server hosted at `https://api.x.com/mcp`. This allows AI agents and scripts to interact with the X API through a standardized protocol.

- **Docs:** https://docs.x.com/tools/mcp
- **GitHub:** https://github.com/xdevplatform/xmcp

## Prerequisites

- Node.js 18+
- npm
- X/Twitter Developer Account with OAuth 2.0 User Access Token

## Setup

```bash
npm install
npm run install-browsers
```

### X MCP Authentication

1. Go to the [X Developer Portal](https://developer.x.com/en/portal/dashboard)
2. Create a project/app with **Read and Write** permissions
3. Generate an **OAuth 2.0 User Access Token** with `tweet.read` and `tweet.write` scopes for the `@timaonews` account
4. Create a `.env` file:

```bash
cp .env.example .env
```

5. Add your token:

```env
TWITTER_BEARER_TOKEN=your_oauth2_user_access_token_here
```

> **Important:** The token must have write permissions and be authorized for the `@timaonews` account.

## Usage

### Scrape news only

```bash
npm start
```

### Post scraped news to @timaonews via X MCP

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

### Posting via X MCP (`post-mcp.js`)

1. Connects to the official X MCP server at `https://api.x.com/mcp`
2. Authenticates with your OAuth 2.0 Bearer token
3. Lists available MCP tools from the server
4. For each article, calls the `create_tweet` tool with:
   - Article title
   - Original source URL
   - Hashtags: `#Corinthians #Timão #VaiCorinthians`
5. Handles 280 character limit by truncating titles if needed
6. Waits 2 seconds between tweets to avoid rate limiting
7. Saves a posting log to `post_log.json`

## Output Files

| File | Description |
|------|-------------|
| `corinthians_news.json` | Scraped articles with final redirect URLs |
| `post_log.json` | Log of posted tweets with status and responses |

## Example Tweet

```
📰 Corinthians vê gramado da Arena 'nível 2014' e projeta ampliação

🔗 https://www.cnnbrasil.com.br/esportes/futebol/corinthians/...

#Corinthians #Timão #VaiCorinthians
```

## Project Structure

```
timaonews/
├── scrape.js              # News scraper (Google News → final URLs)
├── post-mcp.js            # Twitter/X posting via Official X MCP Server
├── package.json           # Dependencies and scripts
├── .env.example           # Template for API credentials
├── .env                   # Your actual credentials (git-ignored)
├── corinthians_news.json  # Scraped articles output
└── post_log.json          # Posting results log
```

## References

- [X MCP Official Docs](https://docs.x.com/tools/mcp)
- [xdevplatform/xmcp on GitHub](https://github.com/xdevplatform/xmcp)
- [Model Context Protocol](https://modelcontextprotocol.io/)
- [X API Documentation](https://developer.x.com/en/docs/twitter-api)
