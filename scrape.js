const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const GOOGLE_NEWS_URL = 'https://news.google.com/topics/CAAqJggKIiBDQkFTRWdvSkwyMHZNREU1YkhaMkVnVndkQzFDVWlnQVAB?hl=pt-BR&gl=BR&ceid=BR%3Apt-419';

(async () => {
  console.log('Starting Corinthians News Scraper...\n');

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox']
  });

  const context = await browser.newContext({
    locale: 'pt-BR',
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });

  const page = await context.newPage();

  try {
    // Step 1: Navigate to Google News Corinthians page
    console.log('Navigating to Google News Corinthians page...');
    await page.goto(GOOGLE_NEWS_URL, {
      waitUntil: 'networkidle',
      timeout: 60000
    });

    console.log('Page loaded. Title:', await page.title());

    // Wait for dynamic content to load
    await page.waitForTimeout(3000);

    // Step 2: Extract all article links from Google News
    const articles = await page.evaluate(() => {
      const links = [];

      // Google News uses <a> tags with href containing "./articles/" or "/articles/"
      const selectors = [
        'a[href*="./articles/"]',
        'a[href*="/articles/"]',
        'article a[href]',
        'c-wiz a[href*="./read/"]'
      ];

      for (const selector of selectors) {
        const elements = document.querySelectorAll(selector);
        for (const el of elements) {
          const title = el.textContent.trim();
          const href = el.href;
          if (title.length > 5 && href && !links.find(l => l.href === href)) {
            links.push({ title: title.substring(0, 200), href });
          }
        }
      }

      return links;
    });

    console.log(`Found ${articles.length} article links total`);

    if (articles.length === 0) {
      // Fallback: try broader link extraction
      console.log('No articles found with primary selectors, trying broader search...');

      const fallbackArticles = await page.evaluate(() => {
        const links = [];
        const allAnchors = document.querySelectorAll('a');
        for (const a of allAnchors) {
          const href = a.href;
          const text = a.textContent.trim();
          if (href && text.length > 20 &&
              (href.includes('article') || href.includes('read') || href.includes('news.google.com')) &&
              !href.includes('settings') && !href.includes('accounts') &&
              !links.find(l => l.href === href)) {
            links.push({ title: text.substring(0, 200), href });
          }
        }
        return links;
      });

      if (fallbackArticles.length > 0) {
        articles.push(...fallbackArticles);
        console.log(`Found ${fallbackArticles.length} articles with broader search`);
      } else {
        await page.screenshot({ path: 'debug_screenshot.png', fullPage: true });
        console.log('No articles found. Debug screenshot saved.');
        fs.writeFileSync('debug_page.html', await page.content());
        await browser.close();
        process.exit(1);
      }
    }

    // Remove duplicates
    const uniqueArticles = [];
    const seenHrefs = new Set();
    for (const article of articles) {
      if (!seenHrefs.has(article.href) && article.title.length > 5) {
        seenHrefs.add(article.href);
        uniqueArticles.push(article);
      }
    }

    console.log(`\nUnique articles found: ${uniqueArticles.length}`);
    uniqueArticles.forEach((a, i) => {
      console.log(`  ${i + 1}. ${a.title.substring(0, 80)}`);
    });

    // Step 3: Get the LAST 3 articles
    const last3 = uniqueArticles.slice(-3);
    console.log(`\nLast 3 articles to follow:`);
    last3.forEach((a, i) => console.log(`  ${i + 1}. ${a.title.substring(0, 80)}`));

    // Step 4: Follow each link to get the final redirect URL (original website)
    const results = [];
    for (let i = 0; i < last3.length; i++) {
      const article = last3[i];
      console.log(`\n[${i + 1}/3] Following: ${article.title.substring(0, 60)}...`);

      const newPage = await context.newPage();
      try {
        // Navigate and wait for redirects to complete
        await newPage.goto(article.href, {
          waitUntil: 'domcontentloaded',
          timeout: 30000
        });

        // Wait for any JS-based redirects
        await newPage.waitForTimeout(5000);

        const finalUrl = newPage.url();
        const pageTitle = await newPage.title();

        console.log(`  Final URL: ${finalUrl}`);
        console.log(`  Page title: ${pageTitle}`);

        results.push({
          title: article.title,
          google_news_url: article.href,
          final_redirect_url: finalUrl,
          page_title: pageTitle
        });
      } catch (err) {
        console.log(`  Error following link: ${err.message}`);
        results.push({
          title: article.title,
          google_news_url: article.href,
          final_redirect_url: 'ERROR: ' + err.message,
          page_title: null
        });
      }
      await newPage.close();
    }

    // Step 5: Save results to JSON
    const outputPath = path.join(__dirname, 'corinthians_news.json');
    const output = {
      scraped_at: new Date().toISOString(),
      source: GOOGLE_NEWS_URL,
      description: 'Last 3 Corinthians news articles from Google News with final redirect URLs',
      articles: results
    };

    fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`\nResults saved to: ${outputPath}`);
    console.log('\nOutput:');
    console.log(JSON.stringify(output, null, 2));

  } catch (error) {
    console.error('Fatal error:', error.message);
    await page.screenshot({ path: 'error_screenshot.png' }).catch(() => {});
    process.exit(1);
  } finally {
    await browser.close();
    console.log('\nBrowser closed. Done!');
  }
})();
