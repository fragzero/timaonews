/**
 * Post Corinthians news to @timaonews using the Official X MCP Server
 *
 * This script uses the official X API MCP server (https://docs.x.com/tools/mcp)
 * hosted at https://api.x.com/mcp to post tweets.
 *
 * Reference: https://docs.x.com/tools/mcp
 * GitHub: https://github.com/xdevplatform/xmcp
 */

require('dotenv').config();
const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
const fs = require('fs');
const path = require('path');

// X API MCP server endpoint
const X_MCP_URL = 'https://api.x.com/mcp';

async function postViaMCP() {
  console.log('Starting Twitter/X posting via Official X MCP Server...');
  console.log('MCP Endpoint:', X_MCP_URL);
  console.log('Docs: https://docs.x.com/tools/mcp\n');

  // Validate credentials
  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) {
    console.error('❌ Missing TWITTER_BEARER_TOKEN environment variable.');
    console.error('   For user-context (posting), you need OAuth 2.0 User Access Token.');
    console.error('   See: https://docs.x.com/tools/mcp');
    process.exit(1);
  }

  // Step 1: Load the scraped articles
  const dataPath = path.join(__dirname, 'corinthians_news.json');

  if (!fs.existsSync(dataPath)) {
    console.error('Error: corinthians_news.json not found. Run "npm start" first to scrape articles.');
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const articles = data.articles;

  if (!articles || articles.length === 0) {
    console.error('Error: No articles found in corinthians_news.json');
    process.exit(1);
  }

  console.log(`Found ${articles.length} articles to post.\n`);

  // Step 2: Connect to X MCP server
  let client;
  try {
    const transport = new StreamableHTTPClientTransport(
      new URL(X_MCP_URL),
      {
        requestInit: {
          headers: {
            'Authorization': `Bearer ${bearerToken}`,
          }
        }
      }
    );

    client = new Client({
      name: 'timaonews-poster',
      version: '1.0.0',
    });

    await client.connect(transport);
    console.log('✅ Connected to X MCP server\n');

    // List available tools
    const tools = await client.listTools();
    console.log('Available MCP tools:', tools.tools.map(t => t.name).join(', '));
    console.log('');

  } catch (error) {
    console.error('❌ Failed to connect to X MCP server:', error.message);
    console.error('   Make sure your Bearer token is valid and has write permissions.');
    console.error('   Docs: https://docs.x.com/tools/mcp');
    process.exit(1);
  }

  // Step 3: Post each article using the MCP create_tweet tool
  const results = [];

  for (let i = 0; i < articles.length; i++) {
    const article = articles[i];
    const url = article.final_redirect_url;

    // Skip articles with error URLs
    if (url.startsWith('ERROR:')) {
      console.log(`[${i + 1}/${articles.length}] Skipping (error URL): ${article.title.substring(0, 60)}`);
      continue;
    }

    // Compose the tweet text
    let tweetText = `📰 ${article.title}\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;

    // Handle 280 character limit
    if (tweetText.length > 280) {
      const maxTitleLength = 280 - (`📰 ...\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`).length;
      const truncatedTitle = article.title.substring(0, maxTitleLength - 3) + '...';
      tweetText = `📰 ${truncatedTitle}\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;
    }

    console.log(`[${i + 1}/${articles.length}] Posting tweet via MCP:`);
    console.log(`  "${tweetText.substring(0, 100)}..."`);
    console.log(`  Characters: ${tweetText.length}/280`);

    try {
      // Call the X MCP create_tweet tool
      const result = await client.callTool({
        name: 'create_tweet',
        arguments: {
          text: tweetText
        }
      });

      // Parse the response
      const responseText = result.content
        .filter(c => c.type === 'text')
        .map(c => c.text)
        .join('');

      console.log(`  ✅ Posted successfully!`);
      console.log(`  Response: ${responseText.substring(0, 200)}\n`);

      results.push({
        title: article.title,
        status: 'success',
        response: responseText
      });
    } catch (error) {
      console.error(`  ❌ Failed to post: ${error.message}\n`);
      results.push({
        title: article.title,
        status: 'failed',
        error: error.message
      });
    }

    // Wait 2 seconds between tweets to avoid rate limiting
    if (i < articles.length - 1) {
      console.log('  Waiting 2 seconds before next tweet...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  // Step 4: Summary
  console.log('\n--- POSTING SUMMARY (via X MCP) ---');
  const successful = results.filter(r => r.status === 'success');
  const failed = results.filter(r => r.status === 'failed');

  console.log(`Total: ${results.length} | Success: ${successful.length} | Failed: ${failed.length}`);

  if (failed.length > 0) {
    console.log('\nFailed tweets:');
    failed.forEach(r => console.log(`  • ${r.title.substring(0, 60)} - Error: ${r.error}`));
  }

  // Save posting log
  const logPath = path.join(__dirname, 'post_log.json');
  const log = {
    posted_at: new Date().toISOString(),
    account: '@timaonews',
    method: 'X MCP Server (https://api.x.com/mcp)',
    reference: 'https://docs.x.com/tools/mcp',
    results
  };
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`\nPosting log saved to: ${logPath}`);

  // Disconnect from MCP
  try {
    await client.close();
  } catch (e) {
    // ignore close errors
  }
}

postViaMCP().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
