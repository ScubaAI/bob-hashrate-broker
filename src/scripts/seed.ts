/**
 * seed.ts — Database seed script
 *
 * TODO: Seed initial admin user
 * TODO: Seed default reinvestment strategy config
 * TODO: Seed provider configurations (with dummy/test credentials)
 * TODO: Seed test hashrate offers for development
 */

async function seed() {
    console.log('[seed] Seeding database...');
    // TODO: implement seed logic using Prisma client
    throw new Error('Seed script not implemented');
}

seed().catch((err) => {
    console.error('[seed] Fatal error:', err);
    process.exit(1);
});
