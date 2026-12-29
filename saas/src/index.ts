import { HOST, PORT } from './config.ts';
import { openDb } from './db.ts';
import { seedIfEmpty } from './seed.ts';
import { createApp } from './app.ts';

openDb();
if (seedIfEmpty()) console.log('Seeded demo tenants: yo-mama, dar-zitoun');

const app = createApp();
app.listen(PORT, HOST, () => {
  console.log(`Yo Mama Pizza SaaS on http://127.0.0.1:${PORT}`);
  console.log(`Storefronts: /s/yo-mama  and  /s/dar-zitoun`);
  console.log(`Admin: /admin    Platform: /platform`);
});
