import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodeChallengeMethod, OAuth2Client, type TokenPayload } from 'google-auth-library';
import { randomBytes } from 'node:crypto';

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

// declare module 'express-session' {
//     interface SessionData {
//         googleLoginAttempt?: GoogleLoginAttempt;
//         googleUser?: GoogleUser;
//     }
// }

@Injectable()
export class GoogleAuthService {
    private readonly clientId: string;
    private readonly client: OAuth2Client;

    constructor(private readonly config: ConfigService) {
        this.clientId = this.config.getOrThrow<string>('GOOGLE_CLIENT_ID');
        this.client = new OAuth2Client({
            clientId: this.clientId,
            clientSecret: this.config.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
            redirectUri: this.config.getOrThrow<string>('GOOGLE_REDIRECT_URI')
        });
    }

    async startLogin() {
        const { codeVerifier, codeChallenge } = await this.client.generateCodeVerifierAsync();
        const attempt: GoogleLoginAttempt = {
            state: randomBytes(32).toString('base64url'),
            nonce: randomBytes(32).toString('base64url'),
            codeVerifier,
            expiresAt: Date.now() + 10 * 60 * 1000
        };
        const options = {
            scope: ['openid', 'profile'],
            state: attempt.state,
            nonce: attempt.nonce,
            code_challenge: codeChallenge,
            code_challenge_method: CodeChallengeMethod.S256
        };

        return { attempt, url: this.client.generateAuthUrl(options) };
    }

    async completeLogin(code: string, attempt: GoogleLoginAttempt): Promise<GoogleUser> {
        const { tokens } = await this.client.getToken({
            code,
            codeVerifier: attempt.codeVerifier
        });

        if (!tokens.id_token) throw new UnauthorizedException('Missing Google ID token');

        const ticket = await this.client.verifyIdToken({
            idToken: tokens.id_token,
            audience: this.clientId
        });
        const claims: (TokenPayload & { nonce?: string }) | undefined = ticket.getPayload();

        if (!claims?.sub || claims.nonce !== attempt.nonce) {
            throw new UnauthorizedException('Invalid Google identity');
        }

        return { id: claims.sub, name: claims.name ?? null };
    }

    frontendUrl() {
        return new URL(this.config.getOrThrow<string>('FRONTEND_URL'));
    }
}
