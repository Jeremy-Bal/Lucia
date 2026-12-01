import { ConfigService } from '@nestjs/config';
interface GoogleUser {
    id: string;
    name: string | null;
}
interface GoogleLoginAttempt {
    state: string;
    nonce: string;
    codeVerifier: string;
    expiresAt: number;
}
declare module 'express-session' {
    interface SessionData {
        googleLoginAttempt?: GoogleLoginAttempt;
        googleUser?: GoogleUser;
    }
}
export declare class GoogleAuthService {
    private readonly config;
    private readonly clientId;
    private readonly client;
    constructor(config: ConfigService);
    startLogin(): Promise<{
        attempt: GoogleLoginAttempt;
        url: any;
    }>;
    completeLogin(code: string, attempt: GoogleLoginAttempt): Promise<GoogleUser>;
    frontendUrl(): URL;
}
export {};
