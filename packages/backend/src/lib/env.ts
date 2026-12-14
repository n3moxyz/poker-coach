import dotenv from 'dotenv';

// Load before modules that initialize API clients. Explicit environment values win.
dotenv.config({ path: ['.env.local', '.env'] });
