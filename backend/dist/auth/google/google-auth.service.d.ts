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
export declare class GoogleAuthService {
    private readonly _clientId;
    private readonly _client;
    private readonly _redirectUri;
    private readonly _configService;
    constructor();
    startLogin(): Promise<{
        attempt: GoogleLoginAttempt;
        url: string;
    }>;
    completeLogin(code: string, attempt: GoogleLoginAttempt): Promise<GoogleUser>;
    frontendUrl(): URL;
}
export {};
