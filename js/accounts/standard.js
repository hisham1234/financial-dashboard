// ============================================================
// accounts/standard.js — Generic account view (slsenfin / rakuten / medfun / custom)
// ============================================================

import { RAKUTEN_SYMBOLS } from '../data/rakuten-portfolio.js';

export async function searchRakutenSymbols(app, searchMarketSymbols) {
    const query = document.getElementById('rakutenTickerQuery').value.trim();
    app.rakutenSearchQuery = query;
    if (!app.rakutenApiKey) {
        app.rakutenSearchMessage = 'Save an Alpha Vantage key before searching.';
        app.render();
        return;
    }
    if (query.length < 2) {
        app.rakutenSearchMessage = 'Enter at least two characters to search.';
        app.render();
        return;
    }

    app.rakutenSearchResults = [];
    app.rakutenSearchMessage = 'Searching US-listed stocks and ETFs…';
    app.render();
    try {
        app.rakutenSearchResults = await searchMarketSymbols(query, app.rakutenApiKey);
        app.rakutenSelectedSearchIndex = 0;
        app.rakutenSearchMessage = app.rakutenSearchResults.length
            ? `${app.rakutenSearchResults.length} results. Select one, then choose where to use it.`
            : 'No US-listed USD stocks or ETFs matched that search.';
    } catch (error) {
        app.rakutenSearchMessage = error.message || 'Ticker search failed.';
        app.msg(`⚠️ ${app.rakutenSearchMessage}`, true);
    }
    app.render();
}

export function useRakutenSearchResult(app, target) {
    const result = app.rakutenSearchResults[app.rakutenSelectedSearchIndex];
    if (!result || !['opening', 'trade'].includes(target)) {
        app.msg('⚠️ Choose a ticker from the search results first.', true);
        return;
    }

    app.rakutenSymbolNames[result.symbol] = result.name;
    if (target === 'opening') {
        const input = document.getElementById('rakutenOpeningSymbol');
        input.value = result.symbol;
        populateRakutenOpeningHolding(app);
    } else {
        const input = document.getElementById('rakutenTradeSymbol');
        input.value = result.symbol;
        populateRakutenTradePrice(app);
    }
    app.rakutenSearchMessage = `${result.symbol} selected for ${target === 'opening' ? 'opening holdings' : 'the trade form'}.`;
    app.render();
}

export function renderStandardAccount(app, account) {
    const d       = app.data[app.month][account];
    const accName = _accountName(app, account);
    const balance = app.calculateStandardBalance(account);
    const isRakuten = account === 'rakuten';

    let html = `<div class="section"><div class="section-title">💼 ${accName}</div>`;
    if (isRakuten) {
        const totalValue = app.calculateRakutenBalance();
        const portfolio = app.getRakutenPortfolio();
        const stockValue = portfolio.marketValueJpy === null
            ? 'Stocks: unavailable'
            : `Stocks: ¥${app.fmt(portfolio.marketValueJpy)}`;
        html += `<div class="assets-banner" style="margin-bottom:20px;">
            <div class="assets-label">Total Rakuten Value (Cash + Stocks)</div>
            <div>¥${app.fmt(totalValue === null ? balance : totalValue)}</div>
            <div style="font-size:12px;font-weight:normal;margin-top:5px;">Cash: ¥${app.fmt(balance)} · ${stockValue}</div>
            ${totalValue === null ? '<div style="font-size:12px;font-weight:normal;margin-top:5px;">Cash shown; stock valuation is incomplete until quotes are available.</div>' : ''}
        </div>`;
        html += _renderRakutenPortfolio(app);
    } else {
        html += `<div class="assets-banner" style="margin-bottom:20px;">
            <div class="assets-label">Current Balance</div>
            <div>¥${app.fmt(balance)}</div>
        </div>`;
    }

    // ── Starting balance ──
    html += `<div class="section"><div class="section-title">💰 Initial Balance</div>
        <div class="table-container"><table><thead><tr><th>Type</th><th>Amount</th></tr></thead><tbody>
        <tr><td>${isRakuten ? 'Starting Cash Balance' : 'Starting Balance'}</td>
            <td>¥<span class="editable" onclick="app.editStandardAccountBalance('${account}',${d.balance||0})" title="Click to edit">
                ${app.fmt(d.balance||0)}</span>
            </td>
        </tr>
        </tbody></table></div></div>`;

    // ── Income ──
    html += `<div class="section"><div class="section-title">💰 Income</div>
        <div class="table-container"><table>
        <thead><tr><th>Date</th><th>Source</th><th>Amount</th><th>Description</th><th>Actions</th></tr></thead>
        <tbody>`;

    if (!d.income?.length) {
        html += '<tr><td colspan="5" style="text-align:center;color:#999">No income</td></tr>';
    } else {
        d.income.forEach((inc, idx) => {
            html += `<tr>
                <td><span class="editable" onclick="app.editStandardIncomeField(this,'${account}',${idx},'date','${inc.date}')">${inc.date}</span></td>
                <td><span class="editable" onclick="app.editStandardIncomeField(this,'${account}',${idx},'source','${(inc.source||'').replace(/'/g,"\\'")}')">${inc.source||'-'}</span></td>
                <td>¥<span class="editable" onclick="app.editStandardIncomeField(this,'${account}',${idx},'amount',${inc.amount})">${app.fmt(inc.amount)}</span></td>
                <td><span class="editable" onclick="app.editStandardIncomeField(this,'${account}',${idx},'desc','${(inc.desc||'').replace(/'/g,"\\'")}')">${inc.desc||'-'}</span></td>
                <td><button class="btn btn-delete btn-small" onclick="app.deleteStandardIncomeItem('${account}',${idx})">×</button></td>
            </tr>`;
        });
    }

    const totalIncome = d.income?.reduce((s, i) => s + i.amount, 0) || 0;
    html += `<tr class="total-row">
        <td colspan="2"><strong>Total Income</strong></td>
        <td><strong>¥${app.fmt(totalIncome)}</strong></td>
        <td colspan="2"></td>
    </tr>`;

    html += `<tr class="inline-add-row">
        <td><input type="date" id="newStdIncDate" value="${new Date().toISOString().split('T')[0]}"></td>
        <td><input type="text" id="newStdIncSource" placeholder="Source" style="width:120px;"></td>
        <td><input type="number" id="newStdIncAmt" placeholder="Amount" style="width:100px;"></td>
        <td style="display:flex;gap:10px;">
            <input type="text" id="newStdIncDesc" placeholder="Description" style="flex:1;">
            <button class="btn btn-success btn-small" onclick="app.addStandardIncome('${account}')">➕ Add</button>
        </td>
        <td></td>
    </tr>`;
    html += '</tbody></table></div></div>';

    // ── Expenses ──
    html += `<div class="section"><div class="section-title">📉 Expenses</div>
        <div class="table-container"><table>
        <thead><tr><th>Date</th><th>Amount</th><th>Description</th><th>Actions</th></tr></thead>
        <tbody>`;

    if (!d.expenses?.length) {
        html += '<tr><td colspan="4" style="text-align:center;color:#999">No expenses yet</td></tr>';
    } else {
        d.expenses.forEach((exp, idx) => {
            html += `<tr>
                <td><span class="editable" onclick="app.editStandardExpenseField(this,'${account}',${idx},'date','${exp.date}')">${exp.date}</span></td>
                <td>¥<span class="editable" onclick="app.editStandardExpenseField(this,'${account}',${idx},'amount',${exp.amount})">${app.fmt(exp.amount)}</span></td>
                <td>
                    <span class="editable" onclick="app.editStandardExpenseField(this,'${account}',${idx},'desc','${(exp.desc||'').replace(/'/g,"\\'")}')">${exp.desc||'-'}</span>
                </td>
                <td><button class="btn btn-delete btn-small" onclick="app.deleteStandardExpenseItem('${account}',${idx})">×</button></td>
            </tr>`;
        });
    }

    const totalExpenses = d.expenses?.reduce((s, e) => s + e.amount, 0) || 0;
    html += `<tr class="total-row">
        <td><strong>Total Expenses</strong></td>
        <td><strong>¥${app.fmt(totalExpenses)}</strong></td>
        <td colspan="2"></td>
    </tr>`;

    html += `<tr class="inline-add-row">
        <td><input type="date" id="newStdExpDate" value="${new Date().toISOString().split('T')[0]}"></td>
        <td><input type="number" id="newStdExpAmt" placeholder="Amount" style="width:100px;"></td>
        <td style="display:flex;gap:10px;">
            <input type="text" id="newStdExpDesc" placeholder="Description" style="flex:1;">
            <button class="btn btn-success btn-small" onclick="app.addStandardExpense('${account}')">➕ Add</button>
        </td>
        <td></td>
    </tr>`;
    html += '</tbody></table></div></div>';

    // ── Transfers ──
    html += `<div class="section"><div class="section-title">💸 Transfer History</div>
        <div class="table-container"><table>
        <thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>Account</th><th>Description</th><th>Actions</th></tr></thead>
        <tbody>`;

    if (!d.transfers?.length) {
        html += '<tr><td colspan="6" style="text-align:center;color:#999">No transfers yet</td></tr>';
    } else {
        d.transfers.forEach((t, idx) => {
            const isOut      = t.type === 'out';
            const otherAcct  = isOut ? t.toAccount : t.fromAccount;
            const otherName  = _accountName(app, otherAcct);

            html += `<tr style="background:${isOut ? '#fff3cd' : '#d4edda'};">
                <td>${t.date}</td>
                <td>${isOut ? '🔴 Out' : '🟢 In'}</td>
                <td>¥${app.fmt(t.amount)}</td>
                <td>${otherName}</td>
                <td>${t.desc||'-'}</td>
                <td style="white-space:nowrap;">
                    ${isOut && otherAcct === 'yucho'
                        ? `<button class="btn btn-small" onclick="app.editTransferFund('${account}',${idx})" style="margin-right:4px;" title="Edit fund">✏️</button>`
                        : ''}
                    <button class="btn btn-delete btn-small" onclick="app.deleteTransfer('${account}',${idx})">🗑️</button>
                </td>
            </tr>`;
        });
    }
    html += '</tbody></table></div></div></div>';

    document.getElementById('content').innerHTML = html;
    if (isRakuten) populateRakutenOpeningHolding(app);
}

function _renderRakutenPortfolio(app) {
    const portfolio = app.getRakutenPortfolio();
    const snapshot = app.rakutenQuoteSnapshot;
    const hasTrades = Object.values(app.data).some(month => month.rakuten?.stockTrades?.length);
    const canInitializeScreenshotHoldings = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname) &&
        !app.rakutenHoldings.length && !hasTrades;
    const openingFieldsDisabled = hasTrades ? 'disabled' : '';
    const fmtUsd = amount => Number(amount).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    const selectedSymbol = document.getElementById('rakutenOpeningSymbol')?.value ||
        app.rakutenHoldings[0]?.symbol || RAKUTEN_SYMBOLS[0].symbol;
    const tradeSymbol = document.getElementById('rakutenTradeSymbol')?.value ||
        app.rakutenHoldings[0]?.symbol || RAKUTEN_SYMBOLS[0].symbol;
    const quoteStatus = app.rakutenQuotesError
        ? _escapeHtml(app.rakutenQuotesError)
        : snapshot?.updatedAt
            ? `Daily closing prices · updated ${_escapeHtml(snapshot.updatedAt)} · USD/JPY ${_escapeHtml(snapshot.fx?.date || 'unavailable')}`
            : 'Add an Alpha Vantage key to search tickers and load daily quotes.';

    let html = `<div class="section"><div class="section-title">📈 Rakuten Stock Portfolio</div>
        <p style="font-size:12px;color:#666;margin:8px 0;">${quoteStatus} Prices use daily closes, not intraday quotes. Search is for US-listed stocks and ETFs priced in USD.</p>
        <details ${app.rakutenApiKey ? '' : 'open'} style="margin:12px 0;padding:12px;background:#f8f9fa;border-radius:8px;">
            <summary style="cursor:pointer;font-weight:600;">Market-data key (saved in this browser only)</summary>
            <p style="font-size:12px;color:#666;">Enter your Alpha Vantage key to search tickers and fetch daily quotes. It is not saved to the app data, Drive, or exports. Free API request limits apply.</p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <input id="rakutenApiKey" type="password" autocomplete="new-password" value="${_escapeHtml(app.rakutenApiKey)}" placeholder="Alpha Vantage API key" style="padding:8px;min-width:240px;">
                <button class="btn btn-success" onclick="app.saveRakutenApiKey()">Save key</button>
                ${app.rakutenApiKey ? '<button class="btn" onclick="app.clearRakutenApiKey()">Remove key</button>' : ''}
                <button class="btn" onclick="app.refreshRakutenQuotes(true)">Refresh daily quotes</button>
            </div>
        </details>
        <div style="margin:12px 0;padding:15px;background:#f8f9fa;border-radius:8px;">
            <strong>Find a US stock or ETF</strong>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
                <input id="rakutenTickerQuery" type="search" value="${_escapeHtml(app.rakutenSearchQuery)}" placeholder="Ticker or company name" style="padding:8px;min-width:220px;">
                <button class="btn" onclick="app.searchRakutenSymbols()">Search</button>
                <select id="rakutenSearchResult" onchange="app.setRakutenSearchSelection(this.value)" style="padding:8px;min-width:260px;">
                    ${app.rakutenSearchResults.length
                        ? app.rakutenSearchResults.map((result, index) => `<option value="${index}" ${index === app.rakutenSelectedSearchIndex ? 'selected' : ''}>${_escapeHtml(result.symbol)} · ${_escapeHtml(result.name)} (${_escapeHtml(result.type)})</option>`).join('')
                        : '<option value="">No search results yet</option>'}
                </select>
                <button class="btn" onclick="app.useRakutenSearchResult('opening')" ${app.rakutenSearchResults.length ? '' : 'disabled'}>Use for opening holding</button>
                <button class="btn" onclick="app.useRakutenSearchResult('trade')" ${app.rakutenSearchResults.length ? '' : 'disabled'}>Use for trade</button>
            </div>
            ${app.rakutenSearchMessage ? `<div style="font-size:12px;color:#666;margin-top:6px;">${_escapeHtml(app.rakutenSearchMessage)}</div>` : ''}
        </div>`;
    if (portfolio.marketValueJpy === null && portfolio.positions.length) {
        const missing = portfolio.positions
            .filter(position => position.priceUsd === null)
            .map(position => position.symbol);
        const missingText = missing.length ? ` Missing prices: ${missing.join(', ')}.` : '';
        html += `<p style="font-size:12px;color:#c0392b;margin:8px 0;">Portfolio value is incomplete until every stock quote and the USD/JPY rate are available.${_escapeHtml(missingText)}</p>`;
    }

    html += `<div class="table-container"><table>
        <thead><tr><th>Symbol</th><th>Shares</th><th>Avg Cost / Share</th><th>Market Price</th><th>Market Value</th><th>Unrealized Gain / Loss</th></tr></thead><tbody>`;
    if (!portfolio.positions.length) {
        html += '<tr><td colspan="6" style="text-align:center;color:#999;">Add your opening holdings below to begin tracking.</td></tr>';
    } else {
        portfolio.positions.forEach(position => {
            const name = app.rakutenSymbolNames[position.symbol] || position.symbol;
            const plColor = position.profitLossJpy === null ? '#777'
                : position.profitLossJpy >= 0 ? '#43a047' : '#e74c3c';
            const avgCost = `¥${app.fmt(position.averageCostJpy)} / $${fmtUsd(position.averageCostUsd)}`;
            const currentPrice = position.priceUsd === null ? '—' : `$${fmtUsd(position.priceUsd)}`;
            const marketValue = position.valueUsd === null
                ? '—'
                : `$${fmtUsd(position.valueUsd)} / ${position.valueJpy === null ? '—' : `¥${app.fmt(position.valueJpy)}`}`;
            const profitLoss = position.profitLossJpy === null
                ? '—'
                : `¥${app.fmt(position.profitLossJpy)} / $${fmtUsd(position.profitLossUsd)}`;
            html += `<tr>
                <td><strong>${_escapeHtml(position.symbol)}</strong><div style="font-size:11px;color:#777;">${_escapeHtml(name)}</div></td>
                <td>${position.shares}</td>
                <td>${avgCost}</td>
                <td>${currentPrice}</td>
                <td>${marketValue}</td>
                <td style="color:${plColor};font-weight:600;">${profitLoss}</td>
            </tr>`;
        });
    }
    html += `</tbody></table></div>
        <div style="display:flex;flex-wrap:wrap;gap:15px;padding:12px;background:#f8f9fa;border-radius:8px;margin-top:10px;">
            <strong>Stocks: ${portfolio.marketValueUsd === null ? '—' : `$${fmtUsd(portfolio.marketValueUsd)}`}</strong>
            <strong>${portfolio.marketValueJpy === null ? '¥—' : `¥${app.fmt(portfolio.marketValueJpy)}`}</strong>
            <strong>Unrealized P/L: ${portfolio.profitLossJpy === null ? '—' : `¥${app.fmt(portfolio.profitLossJpy)}`}</strong>
            <span>USD/JPY: ${portfolio.fxRate === null ? '—' : fmtUsd(portfolio.fxRate)}</span>
        </div>
    </div>`;

    html += `<div class="section"><div class="section-title">🧾 Opening Holdings</div>
        <p style="font-size:12px;color:#666;margin:8px 0;">Enter your current shares and average purchase cost per share in both JPY and USD. This starting data is saved in your app/Drive data, not in the public quote file.</p>
        ${hasTrades ? '<p style="font-size:12px;color:#c0392b;margin:8px 0;">Opening holdings are locked after the first trade; use buy/sell transactions to update positions.</p>' : ''}
        <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;background:#f8f9fa;padding:15px;border-radius:8px;">
            <div><label for="rakutenOpeningAsOf">Holdings as of</label><br><input id="rakutenOpeningAsOf" type="date" value="${app.rakutenHoldingsAsOf || _todayLocalDate()}" style="padding:8px;" ${openingFieldsDisabled}></div>
            <div><label for="rakutenOpeningSymbol">Ticker</label><br><input id="rakutenOpeningSymbol" value="${_escapeHtml(selectedSymbol)}" readonly style="padding:8px;width:110px;" ${openingFieldsDisabled}></div>
            <div><label for="rakutenOpeningShares">Shares</label><br><input id="rakutenOpeningShares" type="number" min="0" step="any" style="padding:8px;width:110px;" ${openingFieldsDisabled}></div>
            <div><label for="rakutenOpeningCostUsd">Average cost / share (USD)</label><br><input id="rakutenOpeningCostUsd" type="number" min="0" step="any" style="padding:8px;width:160px;" ${openingFieldsDisabled}></div>
            <div><label for="rakutenOpeningCostJpy">Average cost / share (JPY)</label><br><input id="rakutenOpeningCostJpy" type="number" min="0" step="any" style="padding:8px;width:160px;" ${openingFieldsDisabled}></div>
            <button class="btn btn-success" onclick="app.saveRakutenOpeningHolding()" ${openingFieldsDisabled}>Save Position</button>
        </div>
        ${canInitializeScreenshotHoldings ? `<p style="font-size:12px;color:#666;margin:10px 0 0;">Temporary setup: load the private screenshot positions into Drive without changing Rakuten cash.</p>
            <button class="btn btn-secondary" onclick="app.initializeRakutenScreenshotHoldings()" ${app.rakutenSeedLoading ? 'disabled' : ''}>${app.rakutenSeedLoading ? 'Initializing…' : 'Initialize Screenshot Holdings'}</button>` : ''}
    </div>`;

    const defaultPrice = snapshot?.quotes?.[tradeSymbol]?.priceUsd || '';
    const defaultFx = snapshot?.fx?.rate || '';
    html += `    <div class="section"><div class="section-title">🔁 Record Stock Trade</div>
        <p style="font-size:12px;color:#666;margin:8px 0;">Trades move money between Rakuten cash and stocks; they are not recorded as expenses. Cash is grouped into financial months running from the 25th through the 24th, so a trade dated December 28 is counted in January. Enter the executed price and exchange rate from your trade confirmation when available.</p>
        <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;background:#f8f9fa;padding:15px;border-radius:8px;">
            <div><label for="rakutenTradeDate">Date</label><br><input id="rakutenTradeDate" type="date" value="${_todayLocalDate()}" style="padding:8px;"></div>
            <div><label for="rakutenTradeType">Action</label><br><select id="rakutenTradeType" style="padding:8px;"><option value="buy">Buy</option><option value="sell">Sell</option></select></div>
            <div><label for="rakutenTradeSymbol">Ticker</label><br><input id="rakutenTradeSymbol" value="${_escapeHtml(tradeSymbol)}" readonly style="padding:8px;width:110px;"></div>
            <div><label for="rakutenTradeShares">Shares</label><br><input id="rakutenTradeShares" type="number" min="0" step="any" style="padding:8px;width:100px;"></div>
            <div><label for="rakutenTradePriceUsd">Price / share (USD)</label><br><input id="rakutenTradePriceUsd" type="number" min="0" step="any" value="${defaultPrice}" style="padding:8px;width:150px;"></div>
            <div><label for="rakutenTradeFx">USD/JPY</label><br><input id="rakutenTradeFx" type="number" min="0" step="any" value="${defaultFx}" style="padding:8px;width:110px;"></div>
            <button class="btn btn-success" onclick="app.addRakutenTrade()">Record Trade</button>
        </div>`;

    const trades = (app.data[app.month].rakuten.stockTrades || []).map((trade, index) => ({ ...trade, index }))
        .sort((a, b) => a.date.localeCompare(b.date) || Number(a.id || 0) - Number(b.id || 0));
    html += `<div style="margin-top:15px;"><h4>Trades in ${app.month}</h4><div class="table-container"><table>
        <thead><tr><th>Date</th><th>Action</th><th>Symbol</th><th>Shares</th><th>Price / Share</th><th>Cash Movement</th><th></th></tr></thead><tbody>`;
    if (!trades.length) {
        html += '<tr><td colspan="7" style="text-align:center;color:#999;">No stock trades this month.</td></tr>';
    } else {
        trades.forEach(trade => {
            html += `<tr>
                <td>${_escapeHtml(trade.date)}</td><td>${trade.type === 'buy' ? 'Buy' : 'Sell'}</td>
                <td>${_escapeHtml(trade.symbol)}</td><td>${trade.shares}</td>
                <td>$${fmtUsd(trade.priceUsd)}</td><td>${trade.type === 'buy' ? '−' : '+'}¥${app.fmt(trade.amountJpy)}</td>
                <td><button class="btn btn-delete btn-small" onclick="app.deleteRakutenTrade(${trade.index})">×</button></td>
            </tr>`;
        });
    }
    html += '</tbody></table></div></div></div>';

    return html;
}

// ── CRUD ─────────────────────────────────────────────────────
export function addStandardIncome(app, account) {
    const date   = document.getElementById('newStdIncDate').value;
    const source = document.getElementById('newStdIncSource').value.trim();
    const amount = parseFloat(document.getElementById('newStdIncAmt').value);
    const desc   = document.getElementById('newStdIncDesc').value.trim();

    if (!date || !source || !amount || isNaN(amount) || amount <= 0) {
        app.msg('⚠️ Please fill all required fields with valid data', true); return;
    }

    if (!app.data[app.month][account].income) app.data[app.month][account].income = [];
    app.data[app.month][account].income.push({ id: Date.now(), date, source, amount, desc });
    app.render();
    app.msg(`✅ Income added (¥${app.fmt(amount)})`);
    app.saveData();
}

export function addStandardExpense(app, account) {
    const date   = document.getElementById('newStdExpDate').value;
    const amount = parseFloat(document.getElementById('newStdExpAmt').value);
    const desc   = document.getElementById('newStdExpDesc').value.trim();

    if (!date || !amount || isNaN(amount) || amount <= 0) {
        app.msg('⚠️ Please fill all required fields with valid data', true); return;
    }

    if (!app.data[app.month][account].expenses) app.data[app.month][account].expenses = [];
    app.data[app.month][account].expenses.push({ id: Date.now(), date, amount, desc });
    app.render();
    app.msg(`✅ Expense added (¥${app.fmt(amount)})`);
    app.saveData();
}

export function deleteStandardIncomeItem(app, account, index) {
    const amount = app.data[app.month][account].income[index].amount;
    app.data[app.month][account].income.splice(index, 1);
    app.render();
    app.msg(`✅ Income deleted (¥${app.fmt(amount)})`);
    app.saveData();
}

export function deleteStandardExpenseItem(app, account, index) {
    const amount = app.data[app.month][account].expenses[index].amount;
    app.data[app.month][account].expenses.splice(index, 1);
    app.render();
    app.msg(`✅ Expense deleted (¥${app.fmt(amount)})`);
    app.saveData();
}

export function populateRakutenOpeningHolding(app) {
    const symbol = document.getElementById('rakutenOpeningSymbol').value;
    const holding = app.rakutenHoldings.find(position => position.symbol === symbol);
    document.getElementById('rakutenOpeningShares').value = holding?.shares || '';
    document.getElementById('rakutenOpeningCostUsd').value = holding?.averageCostUsd || '';
    document.getElementById('rakutenOpeningCostJpy').value = holding?.averageCostJpy || '';
}

export function saveRakutenOpeningHolding(app) {
    const asOfDate = document.getElementById('rakutenOpeningAsOf').value;
    const symbol = document.getElementById('rakutenOpeningSymbol').value.trim().toUpperCase();
    const name = app.rakutenSymbolNames[symbol];
    const shares = Number(document.getElementById('rakutenOpeningShares').value);
    const averageCostUsd = Number(document.getElementById('rakutenOpeningCostUsd').value);
    const averageCostJpy = Number(document.getElementById('rakutenOpeningCostJpy').value);

    if (Object.values(app.data).some(month => month.rakuten?.stockTrades?.length)) {
        app.msg('⚠️ Opening holdings are locked after the first stock trade.', true);
        return;
    }
    if (shares > 0 && !_isValidDate(asOfDate)) {
        app.msg('⚠️ Enter a valid opening holdings date.', true);
        return;
    }
    if (!/^[A-Z0-9.^-]{1,15}$/.test(symbol) || !name ||
        !Number.isFinite(shares) || shares < 0 ||
        (shares > 0 && (!Number.isFinite(averageCostUsd) || averageCostUsd <= 0 ||
            !Number.isFinite(averageCostJpy) || averageCostJpy <= 0))) {
        app.msg('⚠️ Enter a supported stock, non-negative shares, and valid average costs.', true);
        return;
    }

    const existingIndex = app.rakutenHoldings.findIndex(position => position.symbol === symbol);
    if (shares === 0) {
        if (existingIndex >= 0) app.rakutenHoldings.splice(existingIndex, 1);
    } else {
        const holding = { symbol, name, shares, averageCostUsd, averageCostJpy };
        if (existingIndex >= 0) app.rakutenHoldings[existingIndex] = holding;
        else app.rakutenHoldings.push(holding);
        app.rakutenHoldingsAsOf = asOfDate;
    }

    if (!app.rakutenHoldings.length) app.rakutenHoldingsAsOf = null;
    app.saveData();
    app.render();
    app.msg(`✅ ${symbol} opening position saved`);
    app.refreshRakutenQuotes();
}

export function populateRakutenTradePrice(app) {
    const symbol = document.getElementById('rakutenTradeSymbol').value;
    const quote = app.rakutenQuoteSnapshot?.quotes?.[symbol];
    const price = document.getElementById('rakutenTradePriceUsd');
    const fx = document.getElementById('rakutenTradeFx');
    if (quote?.priceUsd) price.value = quote.priceUsd;
    if (app.rakutenQuoteSnapshot?.fx?.rate) fx.value = app.rakutenQuoteSnapshot.fx.rate;
}

export function addRakutenTrade(app) {
    const date = document.getElementById('rakutenTradeDate').value;
    const type = document.getElementById('rakutenTradeType').value;
    const symbol = document.getElementById('rakutenTradeSymbol').value.trim().toUpperCase();
    const name = app.rakutenSymbolNames[symbol];
    const shares = Number(document.getElementById('rakutenTradeShares').value);
    const priceUsd = Number(document.getElementById('rakutenTradePriceUsd').value);
    const usdJpy = Number(document.getElementById('rakutenTradeFx').value);

    if (!_isValidDate(date) ||
        !['buy', 'sell'].includes(type) ||
        !/^[A-Z0-9.^-]{1,15}$/.test(symbol) || !name ||
        !Number.isFinite(shares) || shares <= 0 ||
        !Number.isFinite(priceUsd) || priceUsd <= 0 ||
        !Number.isFinite(usdJpy) || usdJpy <= 0) {
        app.msg('⚠️ Enter a valid date, stock, share amount, USD price, and exchange rate.', true);
        return;
    }
    if (app.rakutenHoldingsAsOf && date < app.rakutenHoldingsAsOf) {
        app.msg(`⚠️ Trade date must be on or after the opening holdings date (${app.rakutenHoldingsAsOf}).`, true);
        return;
    }

    const monthKey = _rakutenFinancialMonth(date);
    const position = app.getRakutenHoldings(date)
        .find(holding => holding.symbol === symbol);
    if (type === 'sell' && (!position || shares > position.shares)) {
        app.msg(`⚠️ You can sell up to ${position?.shares || 0} shares of ${symbol} on ${date}.`, true);
        return;
    }

    const amountJpy = Math.round(shares * priceUsd * usdJpy);
    const previousMonths = Object.keys(app.data).filter(month => month < monthKey).sort();
    const openingBalance = previousMonths.length
        ? app.calculateStandardBalanceForMonth(previousMonths[previousMonths.length - 1], 'rakuten')
        : 0;
    const cashBalance = app.data[monthKey]
        ? app.calculateStandardBalanceForMonth(monthKey, 'rakuten')
        : openingBalance;
    if (type === 'buy' && amountJpy > cashBalance) {
        app.msg(`⚠️ Not enough Rakuten cash for this buy (available: ¥${app.fmt(cashBalance)}).`, true);
        return;
    }

    if (!app.data[monthKey]) {
        app.data[monthKey] = {};
        app.validateMonthStructure(monthKey);
        app.data[monthKey].rakuten.balance = openingBalance;
    }
    const monthData = app.data[monthKey].rakuten;
    if (!monthData.stockTrades) monthData.stockTrades = [];
    monthData.stockTrades.push({
        id: Date.now(),
        date,
        type,
        symbol,
        name,
        shares,
        priceUsd,
        usdJpy,
        amountJpy,
    });
    if (!app.rakutenHoldingsAsOf) app.rakutenHoldingsAsOf = date;

    app.month = monthKey;
    app.saveData();
    app.render();
    app.msg(`✅ ${type === 'buy' ? 'Purchase' : 'Sale'} of ${shares} ${symbol} share${shares === 1 ? '' : 's'} recorded`);
    app.refreshRakutenQuotes();
}

export function deleteRakutenTrade(app, index) {
    const trades = app.data[app.month].rakuten.stockTrades || [];
    if (!trades[index]) return;
    const [trade] = trades.splice(index, 1);
    const hasTrades = Object.values(app.data).some(month => month.rakuten?.stockTrades?.length);
    if (!hasTrades && !app.rakutenHoldings.length) app.rakutenHoldingsAsOf = null;
    app.saveData();
    app.render();
    app.msg(`✅ ${trade.symbol} trade removed`);
}

// ── Inline edit ───────────────────────────────────────────────
export function editStandardIncomeField(app, element, account, index, field, currentValue) {
    _inlineEdit(app, element, field, currentValue,
        v => { app.data[app.month][account].income[index][field] = v; });
}

export function editStandardExpenseField(app, element, account, index, field, currentValue) {
    _inlineEdit(app, element, field, currentValue,
        v => { app.data[app.month][account].expenses[index][field] = v; });
}

export function editStandardAccountBalance(app, account, current) {
    let modal = document.getElementById('standardBalanceEditModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'standardBalanceEditModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width:400px;">
                <span class="close" onclick="app.closeStandardBalanceEditModal()">&times;</span>
                <div class="modal-header">💰 Edit Initial Balance</div>
                <div class="form-group">
                    <label id="standardBalanceLabel"></label>
                    <input type="number" id="standardBalanceEditValue" style="width:100%;padding:10px;font-size:16px;">
                </div>
                <button class="btn btn-success" onclick="app.saveStandardBalanceEdit()" style="margin-top:15px;">✅ Save</button>
                <button class="btn" onclick="app.closeStandardBalanceEditModal()">Cancel</button>
            </div>`;
        document.body.appendChild(modal);
    }

    document.getElementById('standardBalanceLabel').textContent = 'Initial balance for ' + _accountName(app, account) + ':';
    document.getElementById('standardBalanceEditValue').value = current;
    app._editingStandardAccount = account;
    modal.style.display = 'block';
    setTimeout(() => { const i = document.getElementById('standardBalanceEditValue'); i.focus(); i.select(); }, 100);
}

export function closeStandardBalanceEditModal(app) {
    const modal = document.getElementById('standardBalanceEditModal');
    if (modal) modal.style.display = 'none';
}

export function saveStandardBalanceEdit(app) {
    const value = parseFloat(document.getElementById('standardBalanceEditValue').value);
    if (!isNaN(value) && app._editingStandardAccount) {
        app.data[app.month][app._editingStandardAccount].balance = value;
        // mark this month's balance as manually set so carry-forward doesn't overwrite it
        app.data[app.month][app._editingStandardAccount]._manual = true;
        app.render();
        app.msg(`✅ Initial balance updated: ¥${app.fmt(value)}`);
        app.saveData();
        closeStandardBalanceEditModal(app);
    } else {
        app.msg('⚠️ Please enter a valid number', true);
    }
}

// ── Shared inline-edit helper ─────────────────────────────────
function _inlineEdit(app, element, field, currentValue, onSave) {
    if (app._editingCell) return;
    app._editingCell = element;

    let input;
    if (field === 'date') {
        input = Object.assign(document.createElement('input'), { type: 'date', value: currentValue });
    } else if (field === 'amount') {
        input = Object.assign(document.createElement('input'), { type: 'number', value: currentValue });
    } else {
        input = Object.assign(document.createElement('input'), { type: 'text', value: currentValue === '-' ? '' : currentValue });
    }
    Object.assign(input.style, { padding: '4px', fontSize: '14px', width: '100%' });

    const save = () => {
        const v = input.value;
        if (v) {
            onSave(field === 'amount' ? parseFloat(v) : v);
            app.saveData();
            app.render();
            app.msg('✅ Updated');
        } else {
            element.textContent = field === 'amount' ? app.fmt(currentValue) : (currentValue === '-' ? '-' : currentValue);
        }
        app._editingCell = null;
    };

    input.onblur = save;
    input.onkeypress = e => { if (e.key === 'Enter') save(); };
    element.textContent = '';
    element.appendChild(input);
    input.focus();
    input.select?.();
}

function _accountName(app, id) {
    const names = { mizuho: 'Mizuho', yucho: 'Yucho', slsenfin: 'SLSenfin', rakuten: 'Rakuten', medfun: '7-11 Account (Med & Fun)' };
    return names[id] || app.customAccounts?.find(a => a.id === id)?.name || id;
}

function _todayLocalDate() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function _isValidDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsedDate = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(parsedDate.getTime()) && parsedDate.toISOString().slice(0, 10) === date;
}

function _rakutenFinancialMonth(date) {
    const year = Number(date.slice(0, 4));
    const month = Number(date.slice(5, 7));
    const day = Number(date.slice(8, 10));
    const monthDate = new Date(Date.UTC(year, month - 1 + (day >= 25 ? 1 : 0), 1));
    return `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, '0')}`;
}

function _escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    })[char]);
}