export declare const REQUIRED: Record<string, 'public' | 'server'>;
export declare function checkEnv(env: Record<string, string | undefined>): { level: 'error' | 'warn'; message: string }[];
export declare function requireEnv(name: string): string;
