/**
 * Job queue setup
 *
 * TODO: Choose queue library (BullMQ, Bee-Queue, etc.)
 * TODO: Install bullmq: `npm install bullmq`
 * TODO: Define queues: scan-queue, execute-queue, treasury-queue, ledn-queue
 * TODO: Define worker processors per queue
 * TODO: Wire queue events to monitoring / alerting
 */

// import { Queue } from 'bullmq';

// export const scanQueue = new Queue('scan', { connection: redisConnection });
// export const executeQueue = new Queue('execute', { connection: redisConnection });

export const scanQueue = null;       // TODO: replace with BullMQ Queue
export const executeQueue = null;    // TODO: replace with BullMQ Queue
export const treasuryQueue = null;   // TODO: replace with BullMQ Queue
export const lednQueue = null;       // TODO: replace with BullMQ Queue
