require('dotenv').config();
const { TwitterApi } = require('twitter-api-v2');
const fs = require('fs');
const path = require('path');

// Twitter API credentials from environment variables
const client = new TwitterApi({
  appKey: process.env.TWITTER_APP_KEY,
  appSecret: process.env.TWITTER_APP_SECRET,
  accessToken: process.env.TWITTER_ACCESS_TOKEN,
  accessSecret: process.env.TWITTER_ACCESS_SECRET,
});

// Read-write client
const rwClient = client.readWrite;

async function postToTwitter() {
  console.log('Starting Twitter/X posting for @timaonews...\n');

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

  // Step 2: Post each article as a tweet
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
    const tweetText = `📰 ${article.title}\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;

    // Twitter character limit is 280. If over, truncate the title
    let finalTweet = tweetText;
    if (finalTweet.length > 280) {
      const maxTitleLength = 280 - (`📰 ...\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`).length;
      const truncatedTitle = article.title.substring(0, maxTitleLength - 3) + '...';
      finalTweet = `📰 ${truncatedTitle}\n\n🔗 ${url}\n\n#Corinthians #Timão #VaiCorinthians`;
    }

    console.log(`[${i + 1}/${articles.length}] Posting tweet:`);
    console.log(`  "${finalTweet.substring(0, 100)}..."`);
    console.log(`  Characters: ${finalTweet.length}/280`);

    try {
      const tweet = await rwClient.v2.tweet(finalTweet);
      const tweetId = tweet.data.id;
      const tweetUrl = `https://x.com/timaonews/status/${tweetId}`;

      console.log(`  ✅ Posted successfully! ${tweetUrl}\n`);
      results.push({
        title: article.title,
        tweet_id: tweetId,
        tweet_url: tweetUrl,
        status: 'success'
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

  // Step 3: Summary
  console.log('\n--- POSTING SUMMARY ---');
  const successful = results.filter(r => r.status === 'success');
  const failed = results.filter(r => r.status === 'failed');

  console.log(`Total: ${results.length} | Success: ${successful.length} | Failed: ${failed.length}`);

  if (successful.length > 0) {
    console.log('\nPosted tweets:');
    successful.forEach(r => console.log(`  • ${r.tweet_url}`));
  }

  if (failed.length > 0) {
    console.log('\nFailed tweets:');
    failed.forEach(r => console.log(`  • ${r.title.substring(0, 60)} - Error: ${r.error}`));
  }

  // Save posting log
  const logPath = path.join(__dirname, 'post_log.json');
  const log = {
    posted_at: new Date().toISOString(),
    account: '@timaonews',
    results
  };
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2));
  console.log(`\nPosting log saved to: ${logPath}`);
}

// Validate environment variables before running
function validateEnv() {
  const required = [
    'TWITTER_APP_KEY',
    'TWITTER_APP_SECRET',
    'TWITTER_ACCESS_TOKEN',
    'TWITTER_ACCESS_SECRET'
  ];

  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach(key => console.error(`   - ${key}`));
    console.error('\nCreate a .env file with your Twitter API credentials.');
    console.error('See .env.example for reference.');
    process.exit(1);
  }
}

validateEnv();
postToTwitter().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
