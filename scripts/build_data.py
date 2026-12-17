"""Build the offline dashboard payload from the official CSV and prototype map."""
import csv
import json
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
START = datetime(2020, 4, 6)
BUCKETS = 5 * 24 * 12 + 1  # official final report slot: Apr 11 00:00
series = [[[0] * 12 for _ in range(BUCKETS)] for _ in range(19)]
with (ROOT / 'data/mc1-reports-data.csv').open(encoding='utf-8-sig', newline='') as f:
    total = 0
    for row in csv.DictReader(f):
        minute = (datetime.fromisoformat(row['time']) - START).total_seconds() / 60
        loc = int(row['location'])
        if not (0 <= minute < BUCKETS * 5 and 1 <= loc <= 19):
            raise ValueError(f'Unexpected report: {row}')
        bucket = series[loc-1][int(minute)//5]
        bucket[0] += 1
        if row['power']:
            score = float(row['power'])
            if not (score.is_integer() and 0 <= score <= 10):
                raise ValueError(f'Unexpected power score: {score}')
            bucket[1 + int(score)] += 1
        total += 1
payload = dict(series=series, total=total, topology=json.loads((ROOT / 'data/StHimark.json').read_text(encoding='utf-8')))
out = ROOT / 'public/data/dashboard-data.js'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text('window.MC1_DATA = ' + json.dumps(payload, separators=(',', ':')) + ';\n', encoding='utf-8')
print(f'{total:,} reports; {len(series)} neighborhoods × {BUCKETS} buckets -> {out.relative_to(ROOT)}')
