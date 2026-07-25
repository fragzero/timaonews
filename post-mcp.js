/**
 * Post Corinthians news to @timaonews using the Official X MCP Server
 *
 * This script uses the official X API MCP server (https://api.x.com/mcp)
 * hosted at https://api.x.com/mcp to post tweets.
 *
 * Usage:
 *   node post-mcp.js              # Post all scraped articles
 *   node post-mcp.js --list-tools # List available MCP tools and exit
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

  // Step 1: Connect to X MCP server
  let client;
  let postToolName;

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
  } catch (error) {
    console.error('❌ Failed to connect to X MCP server:', error.message);
    console.error('   Make sure your Bearer token is valid and has write permissions.');
    console.error('   Docs: https://docs.x.com/tools/mcp');
    process.exit(1);
  }

  // Step 2: Discover available tools
  const tools = await client.listTools();
  const toolNames = tools.tools.map(t => t.name);
  console.log(`Available MCP tools (${toolNames.length} total)`);

  // If --list-tools flag is passed, show all tools and exit
  if (process.argv.includes('--list-tools')) {
    console.log('\nAll available tools:');
    tools.tools.forEach(t => {
      console.log(`  • ${t.name}: ${(t.description || '').substring(0, 100)}`);
    });
    await client.close();
    process.exit(0);
  }

  // Find the correct tool name for creating posts
  // The official X MCP server derives tool names from OpenAPI operationIds
  const postToolCandidates = ['createPosts', 'createPost', 'create_posts', 'create_post', 'create_tweet', 'postsCreate'];
  postToolName = toolNames.find(name => postToolCandidates.includes(name));

  if (!postToolName) {
    // Broader search
    postToolName = toolNames.find(name =>
      name.toLowerCase().includes('createpost') ||
      name.toLowerCase().includes('create_post') ||
      name.toLowerCase().includes('createtweet') ||
      name.toLowerCase().includes('create_tweet')
    );
  }

  if (postToolName) {
    console.log(`✅ Post creation tool found: "${postToolName}"`);
  } else {
    // Show tools that might be relevant to help user identify the right one
    const relevantTools = toolNames.filter(name =>
      name.toLowerCase().includes('post') ||
      name.toLowerCase().includes('tweet') ||
      name.toLowerCase().includes('create')
    );
    console.log('\n⚠️  Could not auto-detect post tool.');
    console.log('Potentially relevant tools:');
    relevantTools.forEach(t => console.log(`  - ${t}`));
    if (relevantTools.length === 0) {
      console.log('  (none found)');
      console.log('\nAll tools:', toolNames.join(', '));
    }
    console.error('\n❌ Please run with --list-tools to see all available tools,');
    console.error('   then update the postToolCandidates array in this script.');
    await client.close();
    process.exit(1);
  }

  // Show the tool's expected input schema
  const toolSchema = tools.tools.find(t => t.name === postToolName);
  if (toolSchema && toolSchema.inputSchema) {
    console.log(`Tool input schema: ${JSON.stringify(toolSchema.inputSchema, null, 2).substring(0, 500)}`);
  }
  console.log('');

  // Step 3: Load the scraped articles
  const dataPath = path.join(__dirname, 'corinthians_news.json');

  if (!fs.existsSync(dataPath)) {
    console.error('Error: corinthians_news.json not found. Run "npm start" first to scrape articles.');
    await client.close();
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const articles = data.articles;

  if (!articles || articles.length === 0) {
    console.error('Error: No articles found in corinthians_news.json');
    await client.close();
    process.exit(1);
  }

  console.log(`Found ${articles.length} articles to post.\n`);

  // Step 4: Post each article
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

    console.log(`[${i + 1}/${articles.length}] Posting tweet via MCP (${postToolName}):`);
    console.log(`  "${tweetText.substring(0, 100)}..."`);
    console.log(`  Characters: ${tweetText.length}/280`);

    try {
      // Call the X MCP tool to create a post
      // The official X MCP server uses OpenAPI operationIds as tool names
      // Tool arguments match the X API v2 POST /2/tweets request body
      const result = await client.callTool({
        name: postToolName,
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

  // Step 5: Summary
  console.log('\n--- POSTING SUMMARY (via X MCP) ---');
  const successful = results.filter(r => r.status === 'success');
  const failed = results.filter(r => r.status === 'failed');

  console.log(`Total: ${results.length} | Success: ${successful.length} | Failed: ${failed.length}`);

  if (successful.length > 0) {
    console.log('\nPosted successfully:');
    successful.forEach(r => console.log(`  ✅ ${r.title.substring(0, 70)}`));
  }

  if (failed.length > 0) {
    console.log('\nFailed tweets:');
    failed.forEach(r => console.log(`  ❌ ${r.title.substring(0, 60)} - Error: ${r.error}`));
  }

  // Save posting log
  const logPath = path.join(__dirname, 'post_log.json');
  const log = {
    posted_at: new Date().toISOString(),
    account: '@timaonews',
    method: 'X MCP Server (https://api.x.com/mcp)',
    tool_used: postToolName,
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
