# Timao News

Scrapes the latest Corinthians news from Google News and automatically posts them to [@timaonews](https://x.com/timaonews) on Twitter/X.

Supports two posting methods:
- **`post.js`** — Uses the `twitter-api-v2` library (OAuth 1.0a)
- **`post-mcp.js`** — Uses the **Official X MCP Server** (OAuth 2.0 Bearer Token)

## What is X MCP?

X provides an official [Model Context Protocol (MCP)](https://docs.x.com/tools/mcp) server hosted at `https://api.x.com/mcp`. This allows AI agents and scripts to interact with the X API through a standardized protocol.

- **Docs:** https://docs.x.com/tools/mcp
- **GitHub:** https://github.com/xdevplatform/xmcp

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

1. Go to the [X Developer Portal](https://developer.x.com/en/portal/dashboard)
2. Create a project/app with **Read and Write** permissions
3. Generate your API keys and access tokens
4. Create a `.env` file in the project root:

```bash
cp .env.example .env
```

5. Fill in your credentials in `.env`:

```env
# For post.js (twitter-api-v2)
TWITTER_APP_KEY=your_api_key_here
TWITTER_APP_SECRET=your_api_secret_here
TWITTER_ACCESS_TOKEN=your_access_token_here
TWITTER_ACCESS_SECRET=your_access_token_secret_here

# For post-mcp.js (Official X MCP Server)
TWITTER_BEARER_TOKEN=your_oauth2_user_access_token_here
```

> **Important:** The Access Token and Secret must be generated for the `@timaonews` account with Read and Write permissions. The Bearer Token needs `tweet.read` and `tweet.write` scopes.

## Usage

### Scrape news only

```bash
npm start
```

### Post via twitter-api-v2

```bash
npm run post
```

### Post via Official X MCP Server

```bash
npm run post-mcp
```

### Scrape and post in one step

```bash
npm run scrape-and-post        # uses twitter-api-v2
npm run scrape-and-post-mcp    # uses X MCP Server
```

## How it works

### Scraping (`scrape.js`)

1. Opens Google News Corinthians topic page using Playwright (headless Chromium)
2. Extracts all article links from the page
3. Takes the **last 3** articles
4. Navigates to each Google News link, which redirects to the original source website
5. Captures the final URL after all redirects complete
6. Saves the results to `corinthians_news.json`

### Posting via twitter-api-v2 (`post.js`)

1. Reads articles from `corinthians_news.json`
2. Composes a tweet for each article with:
   - Article title
   - Original source URL
   - Hashtags: `#Corinthians #Timão #VaiCorinthians`
3. Posts each tweet to `@timaonews` via the Twitter API v2
4. Waits 2 seconds between tweets to avoid rate limiting
5. Handles character limits (280 chars) by truncating titles if needed
6. Saves a posting log to `post_log.json`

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
| `post_log.json` | Log of posted tweets with status and tweet URLs |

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
├── post.js                # Twitter/X posting script (twitter-api-v2)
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
- [Twitter API v2 Documentation](https://developer.x.com/en/docs/twitter-api)
