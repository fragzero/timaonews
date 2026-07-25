/**
 * Post Corinthians news to @timaonews using the X API v2 (POST /2/tweets)
 *
 * Based on: https://docs.x.com/skill.md
 * Endpoint: POST https://api.x.com/2/tweets
 * Auth: OAuth 1.0a (user context required for posting)
 *
 * This script can work in two modes:
 *   1. Direct REST API (default) — calls POST /2/tweets with OAuth 1.0a
 *   2. MCP mode (--mcp flag) — connects to https://api.x.com/mcp and calls createPosts tool
 *
 * Usage:
 *   node post-mcp.js              # Post via direct REST API (OAuth 1.0a)
 *   node post-mcp.js --mcp        # Post via X MCP server
 *   node post-mcp.js --list-tools # List available MCP tools and exit
 *
 * Reference: https://docs.x.com/x-api/posts/create-post
 * MCP Docs: https://docs.x.com/tools/mcp
 */

require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// X API endpoint for creating posts
const CREATE_POST_URL = 'https://api.x.com/2/tweets';
const X_MCP_URL = 'https://api.x.com/mcp';

// ============================================================
// OAuth 1.0a Signature Generation (required for POST /2/tweets)
// ============================================================

function percentEncode(str) {
  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/\*/g, '%2A')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
}

function generateNonce() {
  return crypto.randomBytes(16).toString('hex');
}

function generateOAuthSignature(method, url, params, consumerSecret, tokenSecret) {
  // Sort parameters alphabetically
  const sortedParams = Object.keys(params).sort().map(key =>
    `${percentEncode(key)}=${percentEncode(params[key])}`
  ).join('&');

  // Create signature base string
  const signatureBase = [
    method.toUpperCase(),
    percentEncode(url),
    percentEncode(sortedParams)
  ].join('&');

  // Create signing key
  const signingKey = `${percentEncode(consumerSecret)}&${percentEncode(tokenSecret)}`;

  // Generate HMAC-SHA1 signature
  return crypto.createHmac('sha1', signingKey)
    .update(signatureBase)
    .digest('base64');
}

function buildOAuthHeader(method, url, consumerKey, consumerSecret, accessToken, accessSecret) {
  const oauthParams = {
    oauth_consumer_key: consumerKey,
    oauth_nonce: generateNonce(),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: accessToken,
    oauth_version: '1.0'
  };

  // Generate signature
  oauthParams.oauth_signature = generateOAuthSignature(
    method, url, oauthParams, consumerSecret, accessSecret
  );

  // Build Authorization header
  const headerParts = Object.keys(oauthParams).sort().map(key =>
    `${percentEncode(key)}="${percentEncode(oauthParams[key])}"`
  ).join(', ');

  return `OAuth ${headerParts}`;
}

// ============================================================
// Direct REST API posting (POST /2/tweets)
// ============================================================

async function postViaRestAPI(tweetText) {
  const consumerKey = process.env.TWITTER_APP_KEY;
  const consumerSecret = process.env.TWITTER_APP_SECRET;
  const accessToken = process.env.TWITTER_ACCESS_TOKEN;
  const accessSecret = process.env.TWITTER_ACCESS_SECRET;

  const authHeader = buildOAuthHeader(
    'POST', CREATE_POST_URL,
    consumerKey, consumerSecret, accessToken, accessSecret
  );

  const response = await fetch(CREATE_POST_URL, {
    method: 'POST',
    headers: {
      'Authorization': authHeader,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: tweetText })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`HTTP ${response.status}: ${errorBody}`);
  }

  return await response.json();
}

// ============================================================
// MCP Server posting (via https://api.x.com/mcp)
// ============================================================

async function postViaMCPServer(articles) {
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');

  const bearerToken = process.env.TWITTER_BEARER_TOKEN;
  if (!bearerToken) {
    console.error('❌ Missing TWITTER_BEARER_TOKEN for MCP mode.');
    console.error('   Note: Posting requires OAuth 2.0 User Access Token (not app-only Bearer Token).');
    console.error('   See: https://docs.x.com/tools/mcp');
    process.exit(1);
  }

  const transport = new StreamableHTTPClientTransport(
    new URL(X_MCP_URL),
    { requestInit: { headers: { 'Authorization': `Bearer ${bearerToken}` } } }
  );

  const client = new Client({ name: 'timaonews-poster', version: '1.0.0' });
  await client.connect(transport);
  console.log('✅ Connected to X MCP server\n');

  // Discover tools
  const tools = await client.listTools();
  const toolNames = tools.tools.map(t => t.name);
  console.log(`Available MCP tools (${toolNames.length} total)`);

  if (process.argv.includes('--list-tools')) {
    console.log('\nAll available tools:');
    tools.tools.forEach(t => {
      console.log(`  • ${t.name}: ${(t.description || '').substring(0, 100)}`);
    });
    await client.close();
    process.exit(0);
  }

  // Find the post creation tool (X MCP uses OpenAPI operationIds)
  const candidates = ['createPosts', 'createPost', 'create_posts', 'create_post', 'create_tweet'];
  let postToolName = toolNames.find(name => candidates.includes(name));
  if (!postToolName) {
    postToolName = toolNames.find(name =>
      name.toLowerCase().includes('createpost') || name.toLowerCase().includes('create_tweet')
    );
  }

  if (!postToolName) {
    const relevant = toolNames.filter(n =>
      n.toLowerCase().includes('post') || n.toLowerCase().includes('tweet') || n.toLowerCase().includes('create')
    );
    console.error('\n❌ Could not find post creation tool. Relevant tools:', relevant.join(', '));
    console.error('Run with --list-tools to see all available tools.');
    await client.close();
    process.exit(1);
  }

  console.log(`Post tool: "${postToolName}"\n`);
  return { client, postToolName };
}

// ============================================================
// Main posting logic
// ============================================================

async function main() {
  const useMCP = process.argv.includes('--mcp') || process.argv.includes('--list-tools');

  console.log('=== @timaonews Post Publisher ===');
  console.log(`Mode: ${useMCP ? 'X MCP Server' : 'Direct REST API (POST /2/tweets)'}`);
  console.log(`Ref: https://docs.x.com/skill.md\n`);

  // Validate credentials
  if (!useMCP) {
    const required = ['TWITTER_APP_KEY', 'TWITTER_APP_SECRET', 'TWITTER_ACCESS_TOKEN', 'TWITTER_ACCESS_SECRET'];
    const missing = required.filter(key => !process.env[key]);
    if (missing.length > 0) {
      console.error('❌ Missing OAuth 1.0a credentials (required for posting):');
      missing.forEach(key => console.error(`   - ${key}`));
      console.error('\nPer X API skill.md: Creating posts requires OAuth 1.0a (user context).');
      console.error('App-only Bearer Tokens cannot post — they only read public data.');
      console.error('\nSee .env.example for setup instructions.');
      process.exit(1);
    }
  }

  // Load articles
  const dataPath = path.join(__dirname, 'corinthians_news.json');
  if (!fs.existsSync(dataPath)) {
    console.error('Error: corinthians_news.json not found. Run "npm start" first.');
    process.exit(1);
  }

  const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const articles = data.articles;

  if (!articles || articles.length === 0) {
    console.error('Error: No articles found in corinthians_news.json');
    process.exit(1);
  }

  // Connect to MCP if needed
  let mcpClient, mcpToolName;
  if (useMCP) {
    const mcp = await postViaMCPServer(articles);
    mcpClient = mcp.client;
    mcpToolName = mcp.postToolName;
  }

  console.log(`Found ${articles.length} articles to post.\n`);

  // Post each article
  const results = [];

  for (let i = 0; i < articles.length; i++) {
    const article = articles[i];
    const url = article.final_redirect_url;

    if (url.startsWith('ERROR:')) {
      console.log(`[${i + 1}/${articles.length}] Skipping (error URL): ${article.title.substring(0, 60)}`);
      continue;
    }

    // Compose tweet (280 char limit)
    let tweetText = `📰 ${article.title}\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;
    if (tweetText.length > 280) {
      const maxTitle = 280 - (`📰 ...\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`).length;
      tweetText = `📰 ${article.title.substring(0, maxTitle - 3)}...\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;
    }

    console.log(`[${i + 1}/${articles.length}] Posting:`);
    console.log(`  "${tweetText.substring(0, 100)}..."`);
    console.log(`  Characters: ${tweetText.length}/280`);

    try {
      let responseData;

      if (useMCP) {
        // Post via MCP
        const result = await mcpClient.callTool({
          name: mcpToolName,
          arguments: { text: tweetText }
        });
        responseData = result.content.filter(c => c.type === 'text').map(c => c.text).join('');
      } else {
        // Post via direct REST API (OAuth 1.0a)
        responseData = await postViaRestAPI(tweetText);
      }

      const tweetId = responseData?.data?.id;
      const tweetUrl = tweetId ? `https://x.com/timaonews/status/${tweetId}` : null;

      console.log(`  ✅ Posted successfully!`);
      if (tweetUrl) console.log(`  🔗 ${tweetUrl}`);
      console.log(`  Response: ${JSON.stringify(responseData).substring(0, 200)}\n`);

      results.push({
        title: article.title,
        tweet_id: tweetId || null,
        tweet_url: tweetUrl || null,
        status: 'success',
        response: responseData
      });
    } catch (error) {
      console.error(`  ❌ Failed: ${error.message}\n`);
      results.push({
        title: article.title,
        status: 'failed',
        error: error.message
      });
    }

    // Rate limit: wait 2 seconds between posts
    if (i < articles.length - 1) {
      console.log('  Waiting 2s...');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
  }

  // Summary
  console.log('\n--- POSTING SUMMARY ---');
  const successful = results.filter(r => r.status === 'success');
  const failed = results.filter(r => r.status === 'failed');
  console.log(`Total: ${results.length} | Success: ${successful.length} | Failed: ${failed.length}`);

  if (successful.length > 0) {
    console.log('\nPosted:');
    successful.forEach(r => console.log(`  ✅ ${r.tweet_url || r.title.substring(0, 60)}`));
  }
  if (failed.length > 0) {
    console.log('\nFailed:');
    failed.forEach(r => console.log(`  ❌ ${r.title.substring(0, 60)} — ${r.error}`));
  }

  // Save log
  const logPath = path.join(__dirname, 'post_log.json');
  fs.writeFileSync(logPath, JSON.stringify({
    posted_at: new Date().toISOString(),
    account: '@timaonews',
    method: useMCP ? 'X MCP Server' : 'Direct REST API (POST /2/tweets)',
    reference: 'https://docs.x.com/skill.md',
    results
  }, null, 2));
  console.log(`\nLog saved to: ${logPath}`);

  // Cleanup MCP
  if (mcpClient) {
    try { await mcpClient.close(); } catch (e) {}
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
