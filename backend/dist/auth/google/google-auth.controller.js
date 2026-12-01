var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var GoogleAuthController_1;
var _a;
import { Controller, ForbiddenException, Get, Header, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import { GoogleAuthService } from './google-auth.service';
function saveSession(session) {
    return new Promise((resolve, reject) => {
        session.save(error => error ? reject(error) : resolve());
    });
}
let GoogleAuthController = GoogleAuthController_1 = class GoogleAuthController {
    googleAuth;
    logger = new Logger(GoogleAuthController_1.name);
    constructor(googleAuth) {
        this.googleAuth = googleAuth;
    }
    async login(req, res) {
        const { attempt, url } = await this.googleAuth.startLogin();
        req.session.googleLoginAttempt = attempt;
        await saveSession(req.session);
        return res.redirect(url);
    }
    async callback(req, res) {
        const { state, code, error } = req.query;
        const frontendUrl = this.googleAuth.frontendUrl();
        const attempt = req.session.googleLoginAttempt;
        if (!attempt || state !== attempt.state || Date.now() >= attempt.expiresAt) {
            frontendUrl.searchParams.set('googleAuth', 'expired');
            return res.redirect(frontendUrl.toString());
        }
        delete req.session.googleLoginAttempt;
        await saveSession(req.session);
        if (error === 'access_denied') {
            frontendUrl.searchParams.set('googleAuth', 'denied');
            return res.redirect(frontendUrl.toString());
        }
        if (error || typeof code !== 'string' || !code) {
            frontendUrl.searchParams.set('googleAuth', 'failed');
            return res.redirect(frontendUrl.toString());
        }
        try {
            const user = await this.googleAuth.completeLogin(code, attempt);
            await new Promise((resolve, reject) => {
                req.session.regenerate(error => error ? reject(error) : resolve());
            });
            req.session.googleUser = user;
            await saveSession(req.session);
        }
        catch {
            this.logger.warn('Google sign-in failed');
            frontendUrl.searchParams.set('googleAuth', 'failed');
        }
        return res.redirect(frontendUrl.toString());
    }
    me(req) {
        const user = req.session.googleUser;
        return user ? { authenticated: true, user } : { authenticated: false };
    }
    async logout(req) {
        if (req.get('origin') !== this.googleAuth.frontendUrl().origin) {
            throw new ForbiddenException();
        }
        if (req.session.googleUser || req.session.googleLoginAttempt) {
            delete req.session.googleUser;
            delete req.session.googleLoginAttempt;
            await saveSession(req.session);
        }
    }
};
__decorate([
    Get(),
    Header('Cache-Control', 'no-store'),
    __param(0, Req()),
    __param(1, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], GoogleAuthController.prototype, "login", null);
__decorate([
    Get('callback'),
    Header('Cache-Control', 'no-store'),
    Header('Referrer-Policy', 'no-referrer'),
    __param(0, Req()),
    __param(1, Res()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], GoogleAuthController.prototype, "callback", null);
__decorate([
    Get('me'),
    Header('Cache-Control', 'no-store'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], GoogleAuthController.prototype, "me", null);
__decorate([
    Post('logout'),
    HttpCode(204),
    Header('Cache-Control', 'no-store'),
    __param(0, Req()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], GoogleAuthController.prototype, "logout", null);
GoogleAuthController = GoogleAuthController_1 = __decorate([
    Controller('auth/google'),
    __metadata("design:paramtypes", [typeof (_a = typeof GoogleAuthService !== "undefined" && GoogleAuthService) === "function" ? _a : Object])
], GoogleAuthController);
export { GoogleAuthController };
//# sourceMappingURL=google-auth.controller.js.map