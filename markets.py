"""Public observations. The two columns are observation day and native value."""
import csv
import io
import json
import math
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from urllib.request import Request, urlopen

MARKETS = {}
SOURCES = {}
FEEDS = {
    'CNBC': 'https://www.cnbc.com/id/100003114/device/rss/rss.html',
    '美联储': 'https://www.federalreserve.gov/feeds/press_monetary.xml',
    '国际清算银行': 'https://www.bis.org/doclist/all_pressrels.rss',
    '纽约联储': 'https://libertystreeteconomics.newyorkfed.org/feed/',
    'CoinDesk': 'https://www.coindesk.com/arc/outboundfeeds/rss/',
    'Simon Willison': 'https://simonwillison.net/atom/everything/'
}


def add(name, group, source, url, unit, limit, digits=2):
    MARKETS[name] = dict(group=group, provider=source, unit=unit, digits=digits, limit=limit)
    SOURCES[name] = url


CN = {'沪深 300': 'sh000300', '恒生指数': 'hkHSI'}
for name, symbol in CN.items():
    add(name, '股指', '腾讯行情 · 日线', 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param='
        + symbol + ',day,,,365,qfq', '点', 2)

for name, symbol, group, unit, limit in [
    ('日经 225', 'NIKKEI225', '股指', '点', 2),
    ('标普 500', 'SP500', '股指', '点', 1.5),
    ('纳斯达克综合', 'NASDAQCOM', '股指', '点', 2),
    ('VIX', 'VIXCLS', '股指', '点', 10),
    ('美债 2Y', 'DGS2', '利率', '%', 10),
    ('美债 10Y', 'DGS10', '利率', '%', 10),
    ('美国 10Y 盈亏平衡通胀率', 'T10YIE', '利率', '%', 8),
    ('美国高收益债利差', 'BAMLH0A0HYM2', '利率', '%', 15),
    ('布伦特原油', 'DCOILBRENTEU', '商品', '美元/桶', 3),
    ('美国天然气', 'DHHNGSP', '商品', '美元/MMBtu', 5),
]:
    add(name, group, 'FRED · ' + symbol,
        'https://fred.stlouisfed.org/graph/fredgraph.csv?id=' + symbol, unit, limit)

FRED = {k: url.split('=')[-1] for k,url in SOURCES.items() if 'fred.stlouisfed.org' in url}
FX = ['USD/CNY', 'EUR/USD', 'USD/JPY', 'GBP/USD', 'USD/CHF', 'AUD/USD',
      'USD/INR', 'USD/BRL', 'USD/MXN', 'USD/ZAR']
for pair in FX:
    add(pair, '外汇', 'Frankfurter · 参考汇率', 'https://api.frankfurter.dev/v1/latest?base='
        + pair[:3] + '&symbols=' + pair[-3:], '汇率', 1, 4)

METALS = {'黄金': 'XAU', '白银': 'XAG'}
for name, symbol in METALS.items():
    add(name, '商品', 'Gold API · UTC 当日快照', 'https://api.gold-api.com/price/' + symbol, '美元/盎司', 2)
for name, symbol, limit in [('BTC', 'XBT', 3), ('ETH', 'ETH', 4)]:
    add(name, '数字资产', 'Kraken · UTC 日收盘',
        f'https://api.kraken.com/0/public/OHLC?pair={symbol}USD&interval=1440', '美元', limit)
add('美元稳定币', '数字资产', 'DefiLlama · 流通规模',
    'https://stablecoins.llama.fi/stablecoincharts/all', '十亿美元', 0.5)
SOURCES.update(FEEDS)
DEFAULT_WATCH = ['沪深 300', '恒生指数', '标普 500', '美债 10Y', 'USD/CNY', '黄金', 'BTC', '美元稳定币']


def download(url):
    req = Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; Meridian/2.0)'}) if url in FEEDS.values() else url
    with urlopen(req, timeout=22) as res:
        return res.read(6_000_000)


def fetch_fred():
    codes = ','.join(FRED.values())
    start = date.today().year - 1
    raw = download(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={codes}&cosd={start}-01-01')
    series = {}
    with zipfile.ZipFile(io.BytesIO(raw)) as files:
        if sum(i.file_size for i in files.infolist()) > 12_000_000:
            raise ValueError()
        for name in files.namelist():
            if not name.endswith('.csv'):
                continue
            reader = csv.reader(files.read(name).decode('utf-8-sig').splitlines())
            header = next(reader)
            for row in reader:
                for code, value in zip(header[1:], row[1:]):
                    if value not in ('', '.'):
                        series.setdefault(code, []).append((row[0], float(value)))
    return series


def fetch_fx():
    start = date.today() - timedelta(days=530)
    symbols = ','.join(pair.replace('USD', '').strip('/') for pair in FX)
    return json.loads(download(f'https://api.frankfurter.dev/v1/{start}..?base=USD&symbols={symbols}'))['rates']


def parse_feed(key, raw):
    root = ET.fromstring(raw)
    items = {}
    for x in (root.findall('.//{*}item') or root.findall('{*}entry'))[:50]:
        try:
            link = x.find('{*}link')
            href = (link.get('href') or link.text).strip()
            if not href.startswith('https://'):
                continue
            pub = x.findtext('{*}pubDate')
            dt = parsedate_to_datetime(pub) if pub else datetime.fromisoformat(
                x.findtext('{*}updated') or x.findtext('{*}date') or x.findtext('{*}published'))
            title = x.findtext('{*}title').strip()[:400]
            if title and dt.timestamp() <= datetime.now().timestamp() + 300:
                items[href] = dict(title=title, url=href, source=key,
                                   date=dt.astimezone().strftime('%Y-%m-%d %H:%M'))
        except (AttributeError, TypeError, ValueError, OverflowError):
            continue
    return sorted(items.values(), key=lambda i: i['date'], reverse=True)[:40]


def utc_day(timestamp):
    return datetime.fromtimestamp(int(timestamp), timezone.utc).date().isoformat()


def fetch(key, fx=None, fred=None):
    if key in FRED and fred:
        return fred.result()[FRED[key]]
    if key in FX:
        direct = key.startswith('USD/')
        code = key[-3:] if direct else key[:3]
        return [(day, r[code] if direct else 1/r[code]) for day, r in fx.result().items()
                if r.get(code) and r[code] > 0]
    raw = download(SOURCES[key])
    if key in FEEDS:
        return parse_feed(key, raw)
    if key in CN:
        rows = json.loads(raw)['data'][CN[key]]['day']
        # Do not label a still-trading intraday observation as the close.
        local = datetime.now(timezone(timedelta(hours=8)))
        return [(r[0], float(r[2])) for r in rows
                if r[0] < local.date().isoformat() or local.hour >= (17 if key == '恒生指数' else 16)]
    if key in METALS:
        row = json.loads(raw)
        if row['symbol'] != METALS[key] or row['currency'] != 'USD':
            raise ValueError()
        return [(datetime.fromisoformat(row['updatedAt']).astimezone(timezone.utc).date().isoformat(),
                 float(row['price']))]
    if key in ('BTC', 'ETH'):
        obj = json.loads(raw)['result']
        rows = next(v for k, v in obj.items() if k != 'last')
        return [(utc_day(r[0]), float(r[4])) for r in rows[:-1]]
    if key == '美元稳定币':
        return [(utc_day(r['date']), r['totalCirculatingUSD']['peggedUSD']/1e9)
                for r in json.loads(raw) if r.get('totalCirculatingUSD', {}).get('peggedUSD')]
    reader = csv.reader(raw.decode('utf-8-sig').splitlines())
    if next(reader)[1] != SOURCES[key].split('=')[-1]:
        raise ValueError()
    return [(r[0], float(r[1])) for r in reader if len(r) == 2 and r[1] not in ('', '.')]


def merge(key, old, incoming):
    if key in FEEDS:
        if not incoming:
            raise ValueError()
        items = {r['url']: r for r in old + incoming}
        return sorted(items.values(), key=lambda r: r['date'], reverse=True)[:100]
    today = date.today()
    clean = {d: v for d, v in incoming if date.fromisoformat(d) <= today and math.isfinite(v)
             and (v > 0 or MARKETS[key]['unit'] == '%')}
    if not clean or (old and max(clean) < old[-1][0]):
        raise ValueError()
    return [[d, v] for d, v in sorted((dict(old) | clean).items())[-730:]]


def change(key, rows):
    a, b = rows[-2][1], rows[-1][1]
    return (b-a)*100 if MARKETS[key]['unit'] == '%' else (b/a-1)*100
