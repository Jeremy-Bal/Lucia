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
    private readonly _clientId: string;
    private readonly _client: OAuth2Client;
    private readonly _redirectUri: string;
    // private readonly _configService: ConfigService

    constructor(private readonly _configService: ConfigService) {
        this._clientId = this._configService.getOrThrow<string>('GOOGLE_CLIENT_ID');
        this._client = new OAuth2Client({
            clientId: this._clientId,
            clientSecret: this._configService.getOrThrow<string>('GOOGLE_CLIENT_SECRET'),
            redirectUri: this._configService.getOrThrow<string>('GOOGLE_REDIRECT_URI')
        });
        this._redirectUri = this._configService.getOrThrow<string>('GOOGLE_REDIRECT_URI')!;
    }

    async startLogin() {
        const { codeVerifier, codeChallenge } = await this._client.generateCodeVerifierAsync();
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

        return { attempt, url: this._client.generateAuthUrl(options) };
    }

    async completeLogin(code: string, attempt: GoogleLoginAttempt): Promise<GoogleUser> {
        const { tokens } = await this._client.getToken({
            code,
            codeVerifier: attempt.codeVerifier
        });

        if (!tokens.id_token) throw new UnauthorizedException('Missing Google ID token');

        const ticket = await this._client.verifyIdToken({
            idToken: tokens.id_token,
            audience: this._clientId
        });
        const claims: (TokenPayload & { nonce?: string }) | undefined = ticket.getPayload();

        if (!claims?.sub || claims.nonce !== attempt.nonce) {
            throw new UnauthorizedException('Invalid Google identity');
        }

        return { id: claims.sub, name: claims.name ?? null };
    }

    frontendUrl() {
        return new URL(this._configService.getOrThrow<string>('FRONTEND_URL'));
    }
}
