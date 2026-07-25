# Timao News

Scrapes the latest Corinthians news from Google News, extracts the last 3 article links, follows them to get the final redirect URL (original website), and saves everything to a JSON file.

## Prerequisites

- Node.js 18+
- npm

## Setup

```bash
npm install
npm run install-browsers
```

## Usage

```bash
npm start
```

## Output

The script creates a `corinthians_news.json` file:

```json
{
  "scraped_at": "2026-07-25T03:20:00.000Z",
  "source": "https://news.google.com/topics/...",
  "description": "Last 3 Corinthians news articles from Google News with final redirect URLs",
  "articles": [
    {
      "title": "Article title from Google News",
      "google_news_url": "https://news.google.com/articles/...",
      "final_redirect_url": "https://original-website.com/article/...",
      "page_title": "Title from the original website"
    }
  ]
}
```

## How it works

1. Opens Google News Corinthians topic page using Playwright (headless Chromium)
2. Extracts all article links from the page
3. Takes the **last 3** articles
4. Navigates to each Google News link, which redirects to the original source website
5. Captures the final URL after all redirects complete
6. Saves the results to `corinthians_news.json`
