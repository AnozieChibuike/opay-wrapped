# OPay Wrapped

See your year in money. Upload a bank statement and get a Spotify Wrapped-style story about where your money went.

Works with **OPay**, **Kuda**, **PalmPay**, **Moniepoint** and **GTBank**. This is an unofficial project and is not made by any bank.

## What you get

- Your total money in and out, biggest month and wildest day
- Who you paid most, and who sent you the most
- What you spent on data, airtime, fees, POS and shops
- Badges and a share card for WhatsApp status
- A searchable page with every transaction the wrap uses
- Three looks: receipt, danfo and owambe

You can hide amounts or names. Betting and loan slides are marked private and have no share button. Betting and loan facts stay off your share card unless you add them.

## How to use it

1. Download your statement from your bank app.
2. Open the app and choose your bank.
3. Upload the file.

| Bank | Excel (.xlsx) | PDF |
|---|---|---|
| OPay | Yes | Yes |
| Kuda | Yes | Yes |
| PalmPay | No | Yes |
| Moniepoint | Yes (short and long layouts; the long one is not yet tested with real payments) | Short layout only |
| GTBank | No | Yes |

PDFs with a password cannot be read. Remove the password first.

### Joint wraps

Choose **Joint** to combine 2 to 20 statements, from one bank or several. If a payment appears in two files for the same account, it counts once.

## Your privacy

- **Your statement never leaves your device.** It is read in your browser.
- **It works offline.** Load the page, wait for the offline message, then turn off your data and try it.
- **Nothing is saved unless you choose.** You can save up to five wraps on your device. Anyone using that device can open them.
- **We only count simple events**, such as visits, wraps, shares and the look used. We never collect names, amounts or account numbers.

## How the numbers work

- **One year per wrap.** If your files cover more than one year, the app uses the year with the most transactions.
- **Transfers to yourself count**, both in and out. A transfer between two accounts in a joint wrap adds to both totals.
- **Savings moves do not count**, such as OWealth, CashBox and fixed savings. In GTBank statements, PiggyVest counts as savings.
- **Returned payments do not count.**
- **You are recognized by name.** If the app misses one of your accounts, tap it in the deep look and choose **This is my own account**.

## Run it on your computer

You need Node.js 20 or newer. There are no packages to install. These commands also use Python 3 as a simple web server.

```sh
git clone https://github.com/AnozieChibuike/opay-wrapped.git
cd opay-wrapped
npm run build
python3 -m http.server 8000 --directory dist
```

Open <http://localhost:8000>. The visitor counters will not work here, but everything else will.

Run `npm run build` again after each change. The build gives the offline copy a new version, so browsers know to update. Reload once or twice to see the change.

## Put it online

The project is set up for Vercel. Import the repo and deploy.

The counters are optional. To turn them on, connect an Upstash Redis database and set these values in Vercel:

| Setting | What it is for |
|---|---|
| `KV_REST_API_URL` or `UPSTASH_REDIS_REST_URL` | Database address |
| `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_TOKEN` | Database key |
| `STATS_PASSWORD` | Password for your private numbers page |

Redeploy, then open `/api/stats`. Use any username and your password.

## Where things are

| Path | What it does |
|---|---|
| `app/js/parse.js` | Reads Excel statements |
| `app/js/pdf.js` | Reads PDF statements |
| `app/js/table.js` | Finds and checks a PDF table using its running balance |
| `app/js/banks.js` | Handles Kuda, PalmPay, Moniepoint and GTBank wording, and joins statements |
| `app/js/stats.js` | Works out the numbers |
| `app/js/slides.js` | Writes the story slides |
| `app/js/card.js` | Draws the share images |
| `app/js/main.js` | Runs the screens and buttons |
| `api/` | Anonymous counters |
| `build.mjs` | Builds the app into `dist/` |

## Contributing

Found a bug or a statement that will not load? [Open an issue](https://github.com/AnozieChibuike/opay-wrapped/issues).

**Never post a real bank statement.** Remove names, account numbers and amounts from screenshots too.

## Made by

0xagbero: [X](https://x.com/0xagbero) · [GitHub](https://github.com/AnozieChibuike) · [LinkedIn](https://www.linkedin.com/in/anozie-chibuike-a56750284/)
