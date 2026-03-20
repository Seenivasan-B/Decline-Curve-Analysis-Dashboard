import fs from 'fs';
import path from 'path';
import { wellDatasets } from '../src/data/mockWellData';

const dataDir = path.join(process.cwd(), 'public', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

wellDatasets.forEach(dataset => {
  const csvLines = ['month,actual'];
  dataset.data.forEach(d => {
    csvLines.push(`${d.month},${d.actual !== null ? d.actual.toFixed(4) : ''}`);
  });
  fs.writeFileSync(path.join(dataDir, `${dataset.id}.csv`), csvLines.join('\n'));
});

console.log(`Successfully generated ${wellDatasets.length} CSV files in public/data/`);
