# financial-dashboard
Personal Financial Dashboard with Google Drive Sync

## Rakuten portfolio

The Rakuten account combines cash with the market value of its USD-denominated US stock and ETF positions. Opening holdings and later buy/sell transactions are saved with app data and Google Drive; trades adjust cash but are not counted as expenses. Set the opening holdings date to when the starting quantities were accurate; trades earlier than that date are rejected.

Rakuten trades are assigned to financial months running from the 25th through the 24th of the following month. For example, a trade dated December 28 is included in January's cash balance.

Use the Rakuten page's ticker search to select US-listed stocks and ETFs. Quotes use daily closing prices, not intraday or real-time prices. Enter an Alpha Vantage API key in the Rakuten market-data settings to enable search and quote updates. The key is stored only in that browser's local storage; it is not included in app exports or Drive backups. Search and quote requests are subject to Alpha Vantage's free API limits. Each device needs its own key and local quote cache.

Share counts and purchase costs are private app data and must not be hard-coded in public source files.

For the one-time screenshot setup, place the private `rakuten-holdings-seed.local.json` file in `js/data/` and open the dashboard on localhost with Google Drive connected. The temporary initializer appears only when there are no opening holdings or stock trades; it leaves Rakuten cash unchanged. The local seed file is git-ignored and should never be committed. Confirm the Drive sync status after initializing.

## Project structure

financial-dashboard/
├── index.html                  ← pure HTML shell, no logic
├── css/styles.css              ← all styles extracted
└── js/
    ├── main.js                 ← orchestrator + app object
    ├── google-drive.js         ← all OAuth/sync logic
    ├── data/
    │   ├── calculations.js     ← pure math, no DOM, no side-effects
    │   └── carry-forward.js    ← month init, structure validation, cascading
    ├── accounts/
    │   ├── mizuho.js           ← Mizuho render + CRUD
    │   ├── yucho.js            ← Yucho funds render + CRUD
    │   └── standard.js         ← SLSenfin/Rakuten/medfun/custom
    ├── modals/
    │   ├── transfer.js
    │   ├── categories.js
    │   └── accounts.js
    └── reports/
        └── index.js            ← all 5 report views