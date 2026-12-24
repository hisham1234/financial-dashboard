const API_URL = 'https://www.alphavantage.co/query';
const REQUEST_INTERVAL_MS = 12_100;
let lastRequestAt = 0;

export async function searchRakutenSymbols(query, apiKey) {
    const payload = await requestAlphaVantage({
        function: 'SYMBOL_SEARCH',
        keywords: query,
    }, apiKey);
    const matches = payload.bestMatches;
    if (!Array.isArray(matches)) {
        throw new Error('Ticker search returned no valid results.');
    }

    return matches
        .map(match => ({
            symbol: String(match['1. symbol'] || '').trim().toUpperCase(),
            name: String(match['2. name'] || '').trim(),
            type: String(match['3. type'] || '').trim(),
            region: String(match['4. region'] || '').trim(),
            currency: String(match['8. currency'] || '').trim().toUpperCase(),
            matchScore: Number(match['9. matchScore'] || 0),
        }))
        .filter(match =>
            match.symbol &&
            match.name &&
            /^(equity|stock|etf)$/i.test(match.type) &&
            match.region.toLowerCase() === 'united states' &&
            match.currency === 'USD'
        )
        .sort((a, b) => b.matchScore - a.matchScore)
        .slice(0, 10);
}

export async function fetchRakutenDailyQuote(symbol, apiKey) {
    const payload = await requestAlphaVantage({
        function: 'TIME_SERIES_DAILY',
        symbol,
        outputsize: 'compact',
    }, apiKey);
    const series = payload['Time Series (Daily)'];
    if (!series || typeof series !== 'object' || !Object.keys(series).length) {
        throw new Error(`No daily prices were returned for ${symbol}.`);
    }

    const date = Object.keys(series).sort().pop();
    const priceUsd = Number(series[date]?.['4. close']);
    if (!Number.isFinite(priceUsd) || priceUsd <= 0) {
        throw new Error(`The latest closing price for ${symbol} is invalid.`);
    }

    return { priceUsd, date, fetchedAt: new Date().toISOString() };
}

export async function fetchRakutenUsdJpy(apiKey) {
    const payload = await requestAlphaVantage({
        function: 'CURRENCY_EXCHANGE_RATE',
        from_currency: 'USD',
        to_currency: 'JPY',
    }, apiKey);
    const exchange = payload['Realtime Currency Exchange Rate'];
    const rate = Number(exchange?.['5. Exchange Rate']);
    if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error('The latest USD/JPY exchange rate is invalid.');
    }

    return {
        rate,
        date: exchange['6. Last Refreshed'] || new Date().toISOString(),
        provider: 'Alpha Vantage',
        fetchedAt: new Date().toISOString(),
    };
}

async function requestAlphaVantage(parameters, apiKey) {
    const url = new URL(API_URL);
    Object.entries({ ...parameters, apikey: apiKey }).forEach(([key, value]) => {
        url.searchParams.set(key, value);
    });

    const waitMs = Math.max(0, REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt));
    if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
    lastRequestAt = Date.now();

    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Market data request failed (${response.status}).`);
    }
    const payload = await response.json();
    const providerError = payload['Error Message'] || payload.Note || payload.Information;
    if (providerError) {
        throw new Error(`Alpha Vantage: ${providerError}`);
    }
    return payload;
}
