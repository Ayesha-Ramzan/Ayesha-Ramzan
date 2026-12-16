const fs = require('fs');

// Pick the quote from the UTC date (not randomly) so every run on the same
// day is identical: re-runs never create extra commits, and the first run of
// each new UTC day always produces exactly one commit (keeps the streak alive).
function updateQuote() {
  try {
    const quotes = require('./quotes.json');
    const day = Math.floor(Date.now() / 86400000);
    const { quote, author } = quotes[day % quotes.length];

    const cardDesign = `
<!--STARTS_HERE_QUOTE_CARD-->
<p align="center">
    <img src="https://readme-daily-quotes.vercel.app/api?author=${encodeURIComponent(author)}&quote=${encodeURIComponent(quote)}&theme=dark&bg_color=3F3533&author_color=E9B49C&accent_color=F6D3C6">
</p>
<!--ENDS_HERE_QUOTE_CARD-->
`;

    const readmePath = './README.md';
    let readme = fs.readFileSync(readmePath, 'utf-8');
    // Cache-buster: GitHub's image proxy (camo) caches the streak card, which
    // made it show a stale number. A new ?v=<date> forces a fresh fetch daily.
    const today = new Date().toISOString().slice(0, 10);
    readme = readme.replace(/(streak-stats\.demolab\.com\/\?user=[^"]*?)(&v=\d{4}-\d{2}-\d{2})?"/, `$1&v=${today}"`);
    fs.writeFileSync(readmePath, readme.replace(/<!--STARTS_HERE_QUOTE_CARD-->[\s\S]*?<!--ENDS_HERE_QUOTE_CARD-->/, cardDesign.trim()));
  } catch (error) {
    console.error('Error updating quote:', error);
    process.exit(1);
  }
}

updateQuote();
