/**
 * start-agent.ts — Standalone agent process entry point
 *
 * Runs the HashrateBrokerAgent in a long-lived Node.js process,
 * outside of the Next.js server (for use with pm2, Docker, etc.)
 *
 * TODO: Load environment variables (dotenv)
 * TODO: Initialize DB connection (Prisma)
 * TODO: Initialize Redis / queue connections
 * TODO: Instantiate and start HashrateBrokerAgent
 * TODO: Handle SIGTERM / SIGINT for graceful shutdown
 */

async function main() {
    console.log('[agent] Starting HashrateBrokerAgent...');
    // TODO: import and start HashrateBrokerAgent
    throw new Error('Agent start script not implemented');
}

main().catch((err) => {
    console.error('[agent] Fatal error:', err);
    process.exit(1);
});
