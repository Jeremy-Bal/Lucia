var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var _a;
import { randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library';
let GoogleAuthService = class GoogleAuthService {
    config;
    clientId;
    client;
    constructor(config) {
        this.config = config;
        this.clientId = this.config.getOrThrow('GOOGLE_CLIENT_ID');
        this.client = new OAuth2Client({
            clientId: this.clientId,
            clientSecret: this.config.getOrThrow('GOOGLE_CLIENT_SECRET'),
            redirectUri: this.config.getOrThrow('GOOGLE_REDIRECT_URI')
        });
    }
    async startLogin() {
        const { codeVerifier, codeChallenge } = await this.client.generateCodeVerifierAsync();
        const attempt = {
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
    async completeLogin(code, attempt) {
        const { tokens } = await this.client.getToken({
            code,
            codeVerifier: attempt.codeVerifier
        });
        if (!tokens.id_token)
            throw new UnauthorizedException('Missing Google ID token');
        const ticket = await this.client.verifyIdToken({
            idToken: tokens.id_token,
            audience: this.clientId
        });
        const claims = ticket.getPayload();
        if (!claims?.sub || claims.nonce !== attempt.nonce) {
            throw new UnauthorizedException('Invalid Google identity');
        }
        return { id: claims.sub, name: claims.name ?? null };
    }
    frontendUrl() {
        return new URL(this.config.getOrThrow('FRONTEND_URL'));
    }
};
GoogleAuthService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [typeof (_a = typeof ConfigService !== "undefined" && ConfigService) === "function" ? _a : Object])
], GoogleAuthService);
export { GoogleAuthService };
//# sourceMappingURL=google-auth.service.js.map