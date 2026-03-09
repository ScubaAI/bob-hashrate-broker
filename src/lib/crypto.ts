import crypto from 'crypto';

/**
 * Hash a password using scrypt (NextAuth compatible).
 * @param password Raw password string
 * @param salt Optional salt (generated if not provided)
 */
export async function hashPassword(password: string, saltInput?: string): Promise<string> {
    const salt = saltInput || crypto.randomBytes(16).toString('hex');

    return new Promise((resolve, reject) => {
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) reject(err);
            // Format: salt:hash
            resolve(`${salt}:${derivedKey.toString('hex')}`);
        });
    });
}

/**
 * Verify a password against a stored scrypt hash.
 * @param password Raw password to check
 * @param hash Stored hash in "salt:hash" format
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
    const [salt, key] = hash.split(':');
    if (!salt || !key) return false;

    return new Promise((resolve, reject) => {
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) reject(err);
            resolve(key === derivedKey.toString('hex'));
        });
    });
}

/**
 * Generates a random secure token for CSRF or session IDs.
 */
export function generateRandomToken(bytes: number = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
}
